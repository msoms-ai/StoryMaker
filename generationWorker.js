import fs from 'fs';
import path from 'path';
import { generateAndSaveSlideImage } from './aiImageService.js';
import { generateAndSaveSlideVoice } from './aiVoiceService.js';
import { readDB, writeDB } from './sqliteDatabase.js';

function withStageTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)), ms);
    })
  ]).finally(() => clearTimeout(timer));
}

export async function processStoryGeneration(job, storyId, planData, settings, updateProgress) {
  const { title, isAiGenerated, narratorVoice, artStyle, lang, userId, authorName } = settings;
  const folderName = storyId;
  const STORIES_DIR = path.join(process.cwd(), 'STORIES');
  
  // 1. Create Directories
  const imgDir = path.join(STORIES_DIR, folderName, 'story_images');
  const voiceDir = path.join(STORIES_DIR, folderName, 'story_voice');
  if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });
  if (!fs.existsSync(voiceDir)) fs.mkdirSync(voiceDir, { recursive: true });

  const totalSlides = planData.slides ? planData.slides.length : 0;
  const isArabic = lang === 'ar' || /[\u0600-\u06FF]/.test(title);

  let effectiveAuthorName = authorName;
  if (userId) {
    try {
      const db = readDB();
      const u = db.users && db.users.find(user => user.id === userId);
      if (u) {
        effectiveAuthorName = (u.firstName ? `${u.firstName} ${u.lastName || ''}`.trim() : (u.username || u.email?.split('@')[0])) || effectiveAuthorName;
      }
    } catch (e) {}
  }

  const stableStoryId = job?.data?.storyId || (Date.now() % 100000).toString().padStart(4, '0');
  const draftStory = {
    id: stableStoryId,
    folderName,
    name: {
      ar: title,
      en: title
    },
    title,
    category: settings.category || 'general',
    lang: isArabic ? 'ar' : 'en',
    ageGroup: settings.ageGroup || '6-8',
    readTimeMinutes: Math.ceil(totalSlides * 0.8),
    slidesCount: totalSlides,
    isAiGenerated: Boolean(isAiGenerated === true || isAiGenerated === 'true'),
    status: 'draft',
    generationStatus: 'completed',
    generationError: null,
    generationErrorId: null,
    planData,
    settings: {
      category: settings.category || 'general',
      narratorVoice: narratorVoice || 'male',
      artStyle: artStyle || 'Colored Pencil',
      lang: isArabic ? 'ar' : 'en',
      ageGroup: settings.ageGroup || '6-8'
    },
    authorId: userId || null,
    authorName: effectiveAuthorName || (isArabic ? 'فريق قصص' : 'Qisas Team'),
    readProgress: { currentSlide: 0, completed: false },
    createdAt: new Date().toISOString(),
    comments: '',
    viewCount: 0,
    likes: 0,
    likedBy: [],
    completedBy: [],
    coverImage: '',
    slides: []
  };

  // 2. Loop through slides
  for (let i = 0; i < totalSlides; i++) {
    const slideProgress = Math.round((i / totalSlides) * 90);
    updateProgress({ slideIndex: i, totalSlides, stage: 'image', progress: slideProgress });
    
    let currentSlide = planData.slides[i];
    let slideText = currentSlide.text;
    
    // B. Generate Image (bounded by 120s stage timeout)
    const imgFilename = await withStageTimeout(
      generateAndSaveSlideImage({
        folderName, 
        slideIndex: i, 
        slideText, 
        storyTitle: title, 
        category: settings.category, 
        characters: planData.characters || [], 
        outputDir: imgDir,
        lang, 
        userFeedback: '', 
        artStyle
      }),
      120000,
      `Slide ${i + 1} illustration`
    );

    // C. Generate Voice (bounded by 60s stage timeout)
    const voiceProgress = Math.round(((i + 0.8) / totalSlides) * 90);
    updateProgress({ slideIndex: i, totalSlides, stage: 'voice', progress: voiceProgress });
    const voiceFilename = await withStageTimeout(
      generateAndSaveSlideVoice({
        outputDir: voiceDir, 
        slideIndex: i, 
        slideText, 
        lang,
        voiceGender: narratorVoice || 'male',
        voiceRole: currentSlide.voiceRole || currentSlide.speakerRole || null
      }),
      60000,
      `Slide ${i + 1} narration`
    );

    const encodedFolder = encodeURIComponent(folderName);
    draftStory.slides.push({
      index: i,
      title: currentSlide.title || (isArabic ? `الشريحة ${i + 1}` : `Slide ${i + 1}`),
      text: slideText,
      imageFile: `/STORIES/${encodedFolder}/story_images/${imgFilename}`,
      voiceFile: `/STORIES/${encodedFolder}/story_voice/${voiceFilename}`,
      timestamp: 0 
    });
  }

  updateProgress({ slideIndex: totalSlides, totalSlides, stage: 'voice', progress: 95 });

  // 3. Set Cover Image
  if (draftStory.slides.length > 0) {
    draftStory.coverImage = draftStory.slides[0].imageFile;
  }

  // 4. Save/Update in Database & Idempotently Deduct 1 Story on Successful Completion
  const db = readDB();
  const existingIdx = (db.stories || []).findIndex(s => s.id === draftStory.id || s.folderName === draftStory.folderName);
  const existingStory = existingIdx >= 0 ? db.stories[existingIdx] : null;
  let creditDeducted = Boolean(existingStory?.creditDeducted);

  if (!creditDeducted && userId) {
    const dbUser = (db.users || []).find(u => u.id === userId);
    if (dbUser && dbUser.role !== 'Admin') {
      if ((dbUser.freeStoriesLeft || 0) > 0) {
        dbUser.freeStoriesLeft -= 1;
      }
      creditDeducted = true;
      draftStory.creditDeductedAt = new Date().toISOString();
      console.log(`[Worker] Deducted 1 story from ${dbUser.email} on completion. Remaining balance: ${dbUser.freeStoriesLeft}`);
    }
  }
  draftStory.creditDeducted = creditDeducted;

  if (existingIdx >= 0) {
    db.stories[existingIdx] = {
      ...existingStory,
      ...draftStory,
      createdAt: existingStory.createdAt || draftStory.createdAt
    };
  } else {
    db.stories.unshift(draftStory);
  }
  writeDB(db);

  return draftStory;
}
