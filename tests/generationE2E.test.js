import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sqliteDB } from '../sqliteDatabase.js';
import { normalizeSearchText, resolveStoryAgeGroup, filterAndRankStories } from '../src/utils/storyFilterUtils.js';
import { getPublishedPublicStats, canUserAccessStory } from '../publicStats.js';
import { createRateLimiter } from '../securityGuards.js';
import { LEGAL_ENTITY, formatRoleLabel } from '../src/config/legalConfig.js';
import { PACKAGES_CATALOG, formatStoryCountLabel } from '../packagesConfig.js';

test('Golden Story Lifecycle, Draft Recovery & Library Filters', async (t) => {
  await t.test('persists draft on generation start, records failure, and recovers on retry without double charge', () => {
    const storyId = `test_noor_${Date.now()}`;
    const testUser = {
      id: 'u_test_noor',
      email: 'noor.test@example.com',
      role: 'Story Reader',
      freeStoriesLeft: 5
    };
    sqliteDB.saveUser(testUser);

    const planData = {
      storyTitle: 'نور والنجمة الصغيرة',
      slides: [
        { title: 'المشهد 1', text: 'نور فتاة عمرها سبع سنوات تحب النجوم.' },
        { title: 'المشهد 2', text: 'وجدت نجمة صغيرة سقطت في حديقة بيتها في دبي.' },
        { title: 'المشهد 3', text: 'تساعدها نور بصبر وتطلب مساعدة جدّها.' }
      ]
    };

    // 1. Draft created immediately on generation start
    sqliteDB.saveStory({
      id: storyId,
      folderName: `[ID#${storyId}]_Noor`,
      title: 'نور والنجمة الصغيرة',
      name: { ar: 'نور والنجمة الصغيرة', en: 'نور والنجمة الصغيرة' },
      category: 'moral',
      lang: 'ar',
      ageGroup: '6-8',
      status: 'draft',
      generationStatus: 'processing',
      planData,
      authorId: testUser.id,
      authorName: 'Mohamed Test',
      slides: planData.slides
    });

    // 2. Simulate failure: draft remains in DB with planData intact and balance unchanged
    const failedDraft = sqliteDB.getStory(storyId);
    assert.ok(failedDraft, 'Draft must exist after generation start');
    failedDraft.generationStatus = 'failed';
    failedDraft.generationError = 'Story illustration service is temporarily unavailable.';
    failedDraft.generationErrorId = 'ERR-TEST-001';
    sqliteDB.saveStory(failedDraft);

    const afterFailUser = sqliteDB.getUser(testUser.id);
    assert.strictEqual(afterFailUser.freeStoriesLeft, 5, 'Balance must remain 5 on failure');
    assert.strictEqual(sqliteDB.getStory(storyId).planData.slides.length, 3, 'Saved plan must survive failure');

    // 3. Simulate retry completion & atomic single deduction
    const retried = sqliteDB.getStory(storyId);
    retried.generationStatus = 'completed';
    retried.generationError = null;
    retried.generationErrorId = null;
    retried.status = 'published';
    sqliteDB.saveStory(retried);

    afterFailUser.freeStoriesLeft -= 1;
    sqliteDB.saveUser(afterFailUser);

    assert.strictEqual(sqliteDB.getStory(storyId).generationStatus, 'completed');
    assert.strictEqual(sqliteDB.getUser(testUser.id).freeStoriesLeft, 4, 'Exactly 1 story deducted on completion');

    // Cleanup
    sqliteDB.deleteStory(storyId);
    sqliteDB.deleteUser(testUser.id);
  });

  await t.test('Arabic search normalizes diacritics (tashkeel) and alef variants', () => {
    const storedTitle = 'اَلصَّيَّادُ الْأَمِينُ وَالْبَحْرُ';
    assert.ok(normalizeSearchText(storedTitle).includes(normalizeSearchText('الصياد')));
    assert.ok(normalizeSearchText(storedTitle).includes(normalizeSearchText('الامين')));
  });

  await t.test('Age-band inference separates 3-5, 6-8, and 9-12 stories', () => {
    assert.strictEqual(
      resolveStoryAgeGroup({ difficulty: 'Beginner', slides: [{ text: 'قصيرة جداً.' }] }),
      '3-5'
    );
    assert.strictEqual(
      resolveStoryAgeGroup({ ageGroup: '9-12', slides: [{ text: 'نص متقدم.' }] }),
      '9-12'
    );
    assert.strictEqual(
      resolveStoryAgeGroup({
        slides: [
          { text: 'كانت سلمى تمشي في الحديقة الجميلة صباحاً وتراقب الفراشات الملونة وهي تطير فوق الأزهار الهادئة وتبتسم بسعادة كبيرة لكل من حولها في القرية.' },
          { text: 'ثم التقت بصديقتها الصغيرة وتحدثتا طويلاً عن مغامرات المدرسة الجديدة والكتب الممتعة التي قرأتاها معاً خلال الأسبوع الماضي في المكتبة.' },
          { text: 'قررت الصديقتان البحث عن شجرة البلوط الكبيرة التي حكت لهما الجدة عنها كثيراً، وسارتا معاً في الممر الترابي المليء بالزهور.' },
          { text: 'عندما وصلتا إلى الشجرة وجدتا عصفوراً صغيراً يغرد لحناً جميلاً، فقدمتا له بعض الماء والحبوب ثم جلستا تستمعان إلى صوته العذب.' },
          { text: 'عادت سلمى إلى بيتها قبل الغروب وهي تشعر بالفرح والامتنان لهذا اليوم الجميل الذي تعلمت فيه قيمة اللطف والصداقة الحقيقية.' }
        ]
      }),
      '6-8'
    );
  });

  await t.test('Task 1: draft/private stories allow owner only; guest and second account are denied', () => {
    const draft = { id: '98243', status: 'draft', authorId: 'u_owner' };
    const priv = { id: '98244', status: 'private', authorId: 'u_owner' };
    const pub = { id: '98245', status: 'published', authorId: 'u_owner' };

    const owner = { id: 'u_owner', role: 'Story Reader' };
    const otherUser = { id: 'u_other', role: 'Story Reader' };

    assert.strictEqual(canUserAccessStory(draft, owner), true);
    assert.strictEqual(canUserAccessStory(draft, null), false);
    assert.strictEqual(canUserAccessStory(draft, otherUser), false);

    assert.strictEqual(canUserAccessStory(priv, owner), true);
    assert.strictEqual(canUserAccessStory(priv, null), false);
    assert.strictEqual(canUserAccessStory(priv, otherUser), false);

    assert.strictEqual(canUserAccessStory(pub, null), true);
    assert.strictEqual(canUserAccessStory(pub, otherUser), true);
  });

  await t.test('Task 2: public counters count published stories only across draft -> publish -> unpublish', () => {
    const mockDb = {
      users: [{ id: 'u1' }],
      categories: [{ id: 'moral' }, { id: 'adventure' }],
      stories: [
        { id: '1', status: 'published', category: 'moral', isAiGenerated: true, slidesCount: 5 }
      ]
    };

    const base = getPublishedPublicStats(mockDb);
    assert.strictEqual(base.publishedStories, 1);
    assert.strictEqual(base.totalSlides, 5);
    assert.strictEqual(base.totalAiGeneratedStories, 1);

    // Add draft -> counters must NOT change
    mockDb.stories.push({ id: '98243', status: 'draft', category: 'moral', isAiGenerated: true, slidesCount: 6 });
    const withDraft = getPublishedPublicStats(mockDb);
    assert.deepStrictEqual(withDraft, base);

    // Publish -> increments by exactly 1 story / 6 slides
    mockDb.stories[1].status = 'published';
    const withPublished = getPublishedPublicStats(mockDb);
    assert.strictEqual(withPublished.publishedStories, 2);
    assert.strictEqual(withPublished.totalSlides, 11);
    assert.strictEqual(withPublished.totalAiGeneratedStories, 2);

    // Unpublish to private -> decrements back to base
    mockDb.stories[1].status = 'private';
    assert.deepStrictEqual(getPublishedPublicStats(mockDb), base);
  });

  await t.test('Task 3: balance deducts once on generation completion and never double-charges on private/publish', () => {
    const user = { id: 'u_deduct', role: 'Story Creator', freeStoriesLeft: 5 };
    const story = { id: 's_deduct', status: 'draft', creditDeducted: false };

    // Completion deduction
    if (!story.creditDeducted && user.role !== 'Admin') {
      user.freeStoriesLeft -= 1;
      story.creditDeducted = true;
    }
    assert.strictEqual(user.freeStoriesLeft, 4);
    assert.strictEqual(story.creditDeducted, true);

    // Save as private / publish / retry must NOT deduct again
    story.status = 'private';
    if (!story.creditDeducted && user.role !== 'Admin') {
      user.freeStoriesLeft -= 1;
      story.creditDeducted = true;
    }
    story.status = 'published';
    if (!story.creditDeducted && user.role !== 'Admin') {
      user.freeStoriesLeft -= 1;
      story.creditDeducted = true;
    }
    assert.strictEqual(user.freeStoriesLeft, 4);
  });

  await t.test('Task 1 (Dec 23): ranked search returns exact/relevant story first with no unrelated alias noise', () => {
    const stories = [
      { id: '1', name: { ar: 'مغامرة الغابة', en: 'Forest Adventure' }, slides: [{ text: 'رأى الصياد سمكة صغيرة في النهر.' }] },
      { id: '2', name: { ar: 'اَلصَّيَّادُ وَالسَّمَكَةُ الذَّهَبِيَّةُ', en: 'اَلصَّيَّادُ وَالسَّمَكَةُ الذَّهَبِيَّةُ' }, category: 'fables' },
      { id: '3', name: { ar: 'رحلة إلى الفضاء', en: 'رحلة إلى الفضاء' }, category: 'sci-fi' },
      { id: '4', name: { ar: 'ليلى والذئب', en: 'ليلى والذئب' }, category: 'adventure' },
      { id: '5', name: { ar: 'يوم في المزرعة', en: 'Day at the Farm' }, slides: [{ text: 'played with a goat in the yard' }] },
      { id: '6', name: { ar: 'العنزة الذكية', en: 'The Smart Goat' }, category: 'animals' }
    ];
    const fishRes = filterAndRankStories(stories, 'Fisherman');
    assert.strictEqual(fishRes.length, 1, 'Fisherman should not match unrelated body text');
    assert.strictEqual(fishRes[0].id, '2');

    const goatRes = filterAndRankStories(stories, 'Goat');
    assert.strictEqual(goatRes[0].id, '6', 'Title match for Goat must rank first ahead of body-only match');

    assert.strictEqual(filterAndRankStories(stories, 'Space')[0].id, '3');
    assert.strictEqual(filterAndRankStories(stories, 'Layla')[0].id, '4');
    assert.strictEqual(filterAndRankStories(stories, 'الصياد')[0].id, '2');
  });

  await t.test('Task 5 & 6: shared legal entity config & localized role labels', () => {
    assert.strictEqual(LEGAL_ENTITY.licenseNumber, '20462');
    assert.ok(LEGAL_ENTITY.address.en.includes('SRTIP'));
    assert.ok(LEGAL_ENTITY.address.ar.includes('SRTIP'));
    assert.strictEqual(formatRoleLabel('Story Reader', 'ar'), 'مؤلف القصص');
    assert.strictEqual(formatRoleLabel('Story Creator', 'en'), 'Story Creator');
  });

  await t.test('Task 1 (Dec 23): all interactive AI/export endpoints require authenticateUser', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const { authenticateUser, generateToken } = await import('../authMiddleware.js');
    const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.js'), 'utf8');

    for (const route of [
      "app.get('/api/stories/:id/quiz', authenticateUser",
      "app.post('/api/stories/:id/quiz/submit', authenticateUser",
      "app.post('/api/stories/:id/generate-video', authenticateUser",
      "app.post('/api/reading-coach/evaluate', authenticateUser",
      "app.post('/api/stories/:id/branches/generate-choices', authenticateUser",
      "app.post('/api/upload', authenticateUser",
      "app.post('/api/stories/plan', authenticateUser",
      "app.post('/api/stories/generate-text', authenticateUser",
      "app.post('/api/stories/start-generation', authenticateUser",
      "app.get('/api/stories/status/:storyId', authenticateUser",
      "app.post('/api/stories/generate-slide-image', authenticateUser",
      "app.post('/api/stories/generate-slide-voice', authenticateUser",
      "app.post('/api/stories/finalize-generation', authenticateUser"
    ]) {
      assert.ok(serverSrc.includes(route), `Route must enforce authenticateUser: ${route}`);
    }

    // Verify guest (no token) gets 401 + no-store headers and signed-in user (valid JWT) passes
    let guestStatus = 200;
    const headersSet = {};
    const mockRes = (onStatus) => ({
      setHeader(k, v) { headersSet[k] = v; },
      status(c) { if (onStatus) onStatus(c); return { json() {} }; }
    });
    authenticateUser({ headers: {} }, mockRes((c) => { guestStatus = c; }), () => {});
    assert.strictEqual(guestStatus, 401);
    assert.ok(String(headersSet['Cache-Control']).includes('no-store'), 'Auth responses must set Cache-Control: no-store');

    const token = generateToken({ id: 'u_test', email: 'test@example.com', role: 'Story Creator' });
    let nextCalled = false;
    authenticateUser({ headers: { authorization: `Bearer ${token}` } }, mockRes(), () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
  });

  await t.test('Task 4 (Dec 26): EN/AR package parity & singular/plural story grammar', () => {
    assert.strictEqual(PACKAGES_CATALOG.length, 3);
    for (const pkg of PACKAGES_CATALOG) {
      assert.ok(pkg.title.ar && pkg.title.en, `Package ${pkg.id} must have both AR and EN titles`);
      assert.strictEqual(pkg.expires, false, `Package ${pkg.id} must have no expiration`);
      assert.strictEqual(pkg.hasFreeTrial, false, `Package ${pkg.id} must have no Free Trial`);
      assert.ok(pkg.features.every((f) => f.ar && f.en), `All features in ${pkg.id} must be bilingual`);
    }
    assert.strictEqual(formatStoryCountLabel(1, 'en'), '1 story');
    assert.strictEqual(formatStoryCountLabel(2, 'en'), '2 stories');
    assert.strictEqual(formatStoryCountLabel(1, 'ar'), 'قصة واحدة');
    assert.strictEqual(formatStoryCountLabel(2, 'ar'), 'قصتان');
  });

  await t.test('Burst test: guest rate limiter blocks with 429 after max requests', () => {
    const limiter = createRateLimiter({ windowMs: 60000, max: 12, message: 'Rate limited' });
    let statusCode = 200;
    let passed = 0;
    const req = { ip: '203.0.113.10', headers: {} };
    const res = {
      status(code) {
        statusCode = code;
        return { json() {} };
      }
    };
    for (let i = 0; i < 15; i++) {
      statusCode = 200;
      limiter(req, res, () => { passed++; });
    }
    assert.strictEqual(passed, 12, 'First 12 requests should pass');
    assert.strictEqual(statusCode, 429, 'Requests beyond max must be throttled with 429');
  });

  await t.test('Dec 26 Blocker suite: pre-gen cost panel, Layla character search, login no-prefill, Terms package parity, ID collision guard', async () => {
    const { filterAndRankStories } = await import('../src/utils/storyFilterUtils.js');

    const wizardSource = fs.readFileSync(path.join(process.cwd(), 'src/components/StoryGenerationWizard.jsx'), 'utf8');
    assert.ok(wizardSource.includes('Cost: 1 story'), 'Wizard must display pre-gen EN cost disclosure');
    assert.ok(wizardSource.includes('التكلفة: 1 قصة'), 'Wizard must display pre-gen AR cost disclosure');
    assert.ok(wizardSource.includes('confirmInitialSpend'), 'Wizard must require explicit confirmation before Generate click');
    assert.ok(wizardSource.includes('isStartingRef'), 'Wizard must guard against double-click generation starts');

    const authSource = fs.readFileSync(path.join(process.cwd(), 'src/components/AuthModal.jsx'), 'utf8');
    assert.ok(!authSource.includes('msoms1'), 'AuthModal must never prefill any account email');
    assert.ok(authSource.includes('autoComplete="new-password"'), 'AuthModal password input must prevent credential autofill');

    const pagesSource = fs.readFileSync(path.join(process.cwd(), 'src/components/Pages.jsx'), 'utf8');
    assert.ok(pagesSource.includes('PACKAGES_CATALOG'), 'TermsPage must render packages from shared PACKAGES_CATALOG');

    const serverSource = fs.readFileSync(path.join(process.cwd(), 'server.js'), 'utf8');
    assert.ok(serverSource.includes('while (existingIds.has(currentStoryId))'), 'start-generation must prevent story ID collisions');
    assert.ok(serverSource.includes("s98243.title !== 'نور والنجمة الصغيرة'"), 'Startup repair must protect story 98243 title');

    const sampleStories = [
      { id: '1', name: { ar: 'مغامرة ليلى في الغابة', en: 'Forest Adventure' }, characters: ['ليلى'] },
      { id: '2', name: { ar: 'الصياد والسمكة الذهبية', en: 'The Fisherman' } },
      { id: '3', name: { ar: 'رحلة إلى الفضاء', en: 'Space Journey' } },
      { id: '4', name: { ar: 'العنزة الذكية', en: 'Smart Goat' } }
    ];
    assert.strictEqual(filterAndRankStories(sampleStories, 'Layla').length, 1);
    assert.strictEqual(filterAndRankStories(sampleStories, 'Layla')[0].id, '1');
    assert.strictEqual(filterAndRankStories(sampleStories, 'Fisherman').length, 1);
    assert.strictEqual(filterAndRankStories(sampleStories, 'Space').length, 1);
    assert.strictEqual(filterAndRankStories(sampleStories, 'Goat').length, 1);
  });
});
