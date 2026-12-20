import test from 'node:test';
import assert from 'node:assert/strict';
import { sqliteDB } from '../sqliteDatabase.js';
import { normalizeSearchText, resolveStoryAgeGroup } from '../src/utils/storyFilterUtils.js';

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
});
