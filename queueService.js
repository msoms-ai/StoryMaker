import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import fs from 'fs';
import path from 'path';
import { generateStoryVideo } from './videoService.js';
import { readDB, writeDB } from './sqliteDatabase.js';

function createErrorId() {
  return `ERR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function toUserFriendlyError(err) {
  const msg = String(err?.message || err || '');
  if (/quota|429|rate limit/i.test(msg)) {
    return 'AI service is temporarily busy. Please try again in a moment.';
  }
  if (/timeout|timed out|ETIMEDOUT|ECONNRESET/i.test(msg)) {
    return 'The AI generation request timed out. Please retry from your saved draft.';
  }
  if (/GEMINI_API_KEY|API key/i.test(msg)) {
    return 'Story illustration service is temporarily unavailable.';
  }
  return 'Story generation could not be completed. Please retry from your saved draft.';
}

function markDraftFailedInDB(storyId, folderName, errorMessage, errorId) {
  try {
    const db = readDB();
    const story = (db.stories || []).find(
      (s) => s.id === storyId || (folderName && s.folderName === folderName)
    );
    if (story) {
      story.generationStatus = 'failed';
      story.generationError = errorMessage;
      story.generationErrorId = errorId;
      writeDB(db);
    }
  } catch (e) {
    console.warn('[Queue] Failed to persist draft error state:', e.message);
  }
}

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

let isRedisConnected = false;

const connection = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: false,
  enableOfflineQueue: true,
  connectTimeout: 5000,
  retryStrategy(times) {
    if (times > 3) {
      // Don't flood logs if redis isn't running
      return 30000;
    }
    return Math.min(times * 300, 2000);
  }
});

let lastRedisNotice = 0;
connection.on('ready', () => {
  isRedisConnected = true;
  console.log('[Redis] Connected and ready on', REDIS_URL);
});

connection.on('error', (err) => {
  isRedisConnected = false;
  if (Date.now() - lastRedisNotice > 60000) {
    console.warn('[Redis] Connection notice: Redis server is offline. Local in-process background worker is active.');
    lastRedisNotice = Date.now();
  }
});

export const storyQueue = new Queue('story-generation', { connection });
export const videoQueue = new Queue('story-video-generation', { connection });

// Initialize queue progress tracking in memory (persisted via job progress)
export const jobStatusStore = new Map();
export const jobVideoStatusStore = new Map();

let registeredWorkerCallback = null;

// In-process fallback queue if Redis is not running or temporarily down
const localJobQueue = [];
let localWorkerRunning = 0;
const MAX_LOCAL_CONCURRENCY = 2;

async function processLocalQueue() {
  if (localWorkerRunning >= MAX_LOCAL_CONCURRENCY || localJobQueue.length === 0) return;
  if (!registeredWorkerCallback) return;

  const nextJob = localJobQueue.shift();
  if (!nextJob) return;

  localWorkerRunning++;
  const { storyId, folderName, planData, settings } = nextJob;
  console.log(`[Local Fallback Worker] Processing story: ${storyId} (${folderName})`);

  try {
    const updateProgress = (progressData) => {
      const payload = { status: 'processing', ...progressData };
      jobStatusStore.set(storyId, payload);
      jobStatusStore.set(folderName, payload);
    };

    updateProgress({ progress: 5, stage: 'text', slideIndex: 0 });

    const fakeJob = {
      data: { storyId, folderName, planData, settings },
      updateProgress
    };

    const createdStory = await registeredWorkerCallback(fakeJob, folderName, planData, settings, updateProgress);
    
    const completedPayload = { status: 'completed', progress: 100, story: createdStory, stage: 'finalize' };
    jobStatusStore.set(storyId, completedPayload);
    jobStatusStore.set(folderName, completedPayload);
    console.log(`[Local Fallback Worker] Completed story: ${storyId}`);
  } catch (err) {
    const errorId = createErrorId();
    console.error(`[Local Fallback Worker][${errorId}] Failed story: ${storyId}:`, err);
    const friendlyError = toUserFriendlyError(err);
    const failedPayload = {
      status: 'failed',
      error: friendlyError,
      errorId,
      creditDeducted: false
    };
    jobStatusStore.set(storyId, failedPayload);
    jobStatusStore.set(folderName, failedPayload);
    markDraftFailedInDB(storyId, folderName, failedPayload.error, errorId);
  } finally {
    localWorkerRunning--;
    setImmediate(processLocalQueue);
  }
}

export async function addStoryJob(storyId, folderName, planData, settings) {
  // Store initial queued state under both clean storyId and folderName
  const initialStatus = { status: 'queued', progress: 0, stage: 'text', storyId, folderName };
  jobStatusStore.set(storyId, initialStatus);
  jobStatusStore.set(folderName, initialStatus);

  // If Redis is connected, add to BullMQ queue
  if (isRedisConnected) {
    try {
      // Use clean alphanumeric ID for Redis BullMQ jobId (e.g. storyId '69132')
      const cleanJobId = String(storyId).replace(/[^a-zA-Z0-9_-]/g, '') || `job_${Date.now()}`;
      const job = await storyQueue.add('generate-story', {
        storyId,
        folderName,
        planData,
        settings
      }, {
        jobId: cleanJobId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { age: 24 * 3600, count: 500 },
        removeOnFail: { age: 7 * 24 * 3600 }
      });
      return job;
    } catch (err) {
      console.warn('[Queue] BullMQ add failed, falling back to local worker queue:', err?.message || err);
    }
  }

  // Fallback: Queue directly in local in-memory worker
  console.log(`[Queue] Adding ${storyId} to in-process background worker queue.`);
  localJobQueue.push({ storyId, folderName, planData, settings });
  setImmediate(processLocalQueue);
  return { id: storyId };
}

export function startWorker(generateLogicCallback) {
  registeredWorkerCallback = generateLogicCallback;

  // Start BullMQ Worker
  const worker = new Worker('story-generation', async (job) => {
    const { storyId, folderName, planData, settings } = job.data;
    const activeTarget = folderName || storyId;
    console.log(`[Worker] Started processing story: ${storyId} (${activeTarget})`);
    
    try {
      const updateProgress = (progressData) => {
        job.updateProgress(progressData);
        const payload = { status: 'processing', ...progressData };
        jobStatusStore.set(storyId, payload);
        if (folderName) jobStatusStore.set(folderName, payload);
      };

      updateProgress({ progress: 5, stage: 'text', slideIndex: 0 });
      
      const createdStory = await generateLogicCallback(job, activeTarget, planData, settings, updateProgress);
      
      const completedPayload = { status: 'completed', progress: 100, story: createdStory, stage: 'finalize' };
      jobStatusStore.set(storyId, completedPayload);
      if (folderName) jobStatusStore.set(folderName, completedPayload);
      
      console.log(`[Worker] Completed story: ${storyId}`);
      return createdStory;
    } catch (err) {
      const errorId = createErrorId();
      console.error(`[Worker][${errorId}] Failed story: ${storyId}`, err);
      const friendlyError = toUserFriendlyError(err);
      const failedPayload = {
        status: 'failed',
        error: friendlyError,
        errorId,
        creditDeducted: false
      };
      jobStatusStore.set(storyId, failedPayload);
      if (folderName) jobStatusStore.set(folderName, failedPayload);
      markDraftFailedInDB(storyId, folderName, failedPayload.error, errorId);
      throw err;
    }
  }, { 
    connection,
    concurrency: 2,
    lockDuration: 300000,
    stalledInterval: 30000,
    maxStalledCount: 3
  });

  worker.on('completed', (job, returnvalue) => {
    console.log(`[Worker] Job ${job?.id} completed successfully.`);
    const sId = job?.data?.storyId;
    const fName = job?.data?.folderName;
    const payload = { status: 'completed', progress: 100, story: returnvalue, stage: 'finalize' };
    if (sId) jobStatusStore.set(sId, payload);
    if (fName) jobStatusStore.set(fName, payload);
  });

  worker.on('failed', (job, err) => {
    const sId = job?.data?.storyId;
    const fName = job?.data?.folderName;
    const existing = (sId && jobStatusStore.get(sId)) || (fName && jobStatusStore.get(fName));
    const errorId = existing?.errorId || createErrorId();
    console.error(`[Worker][${errorId}] Job ${job?.id} has failed: ${err?.message || err}`);
    const payload = {
      status: 'failed',
      error: existing?.error || toUserFriendlyError(err),
      errorId,
      creditDeducted: false
    };
    if (sId) jobStatusStore.set(sId, payload);
    if (fName) jobStatusStore.set(fName, payload);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[Worker] Job ${jobId} was detected stalled after restart and will be reprocessed.`);
  });

  let lastWorkerErrorLog = 0;
  worker.on('error', (err) => {
    if (Date.now() - lastWorkerErrorLog > 60000) {
      console.warn(`[Worker] Worker redis connection notice (in-process fallback active):`, err?.message || err);
      lastWorkerErrorLog = Date.now();
    }
  });

  // Re-sync pending or active jobs from Redis on startup
  storyQueue.getJobs(['active', 'waiting', 'delayed']).then(jobs => {
    if (jobs && jobs.length > 0) {
      console.log(`[Queue Recovery] Recovered ${jobs.length} active/pending jobs from Redis.`);
      for (const j of jobs) {
        const sId = j.data?.storyId || j.id;
        const fName = j.data?.folderName;
        if (sId && !jobStatusStore.has(sId)) {
          const progressVal = typeof j.progress === 'number' ? j.progress : (j.progress?.progress || 0);
          const stageVal = (j.progress && typeof j.progress === 'object' && j.progress.stage) ? j.progress.stage : 'text';
          const payload = {
            status: 'processing',
            progress: progressVal,
            stage: stageVal
          };
          jobStatusStore.set(sId, payload);
          if (fName) jobStatusStore.set(fName, payload);
        }
      }
    }
  }).catch(err => {
    // Redis might be offline on startup
  });

  // BullMQ Video Generation Worker
  try {
    const videoWorker = new Worker('story-video-generation', async (job) => {
      const { story, storiesDir, motionMode } = job.data;
      const storyId = story.id || story.folderName;
      console.log(`[BullMQ Video Worker] Rendering story video for: ${storyId} (motionMode: ${motionMode || 'kenburns'})`);

      const updateProgress = (progress, stage) => {
        job.updateProgress({ progress, stage });
        const payload = { status: 'processing', progress, stage, storyId };
        jobVideoStatusStore.set(storyId, payload);
        if (story.folderName) jobVideoStatusStore.set(story.folderName, payload);
      };

      updateProgress(5, 'Starting video rendering...');
      const videoUrl = await generateStoryVideo({ story, storiesDir, onProgress: updateProgress, motionMode });

      // Save videoUrl to database
      try {
        const db = readDB();
        const dbStory = (db.stories || []).find(s => s.id === story.id || s.folderName === story.folderName);
        if (dbStory) {
          dbStory.videoUrl = videoUrl;
          writeDB(db);
        }
      } catch (e) {}

      return videoUrl;
    }, { connection, concurrency: 1, lockDuration: 600000 });

    videoWorker.on('completed', (job, returnvalue) => {
      const sId = job?.data?.story?.id || job?.data?.story?.folderName;
      const fName = job?.data?.story?.folderName;
      const cleanId = String(sId || '').replace(/^\[ID#/, '').replace(/\]$/, '').trim();
      const payload = { status: 'completed', progress: 100, stage: 'done', videoUrl: returnvalue };
      if (sId) jobVideoStatusStore.set(sId, payload);
      if (cleanId) jobVideoStatusStore.set(cleanId, payload);
      if (fName) jobVideoStatusStore.set(fName, payload);
      console.log(`[BullMQ Video Worker] Video completed for ${sId}: ${returnvalue}`);
    });

    videoWorker.on('failed', (job, err) => {
      const sId = job?.data?.story?.id || job?.data?.story?.folderName;
      const fName = job?.data?.story?.folderName;
      const cleanId = String(sId || '').replace(/^\[ID#/, '').replace(/\]$/, '').trim();
      const payload = { status: 'failed', error: err.message };
      if (sId) jobVideoStatusStore.set(sId, payload);
      if (cleanId) jobVideoStatusStore.set(cleanId, payload);
      if (fName) jobVideoStatusStore.set(fName, payload);
      console.error(`[BullMQ Video Worker] Video failed for ${sId}:`, err.message);
    });

    let lastVideoWorkerErrorLog = 0;
    videoWorker.on('error', (err) => {
      if (Date.now() - lastVideoWorkerErrorLog > 60000) {
        console.warn('[BullMQ Video Worker] Notice (in-process fallback active):', err?.message || err);
        lastVideoWorkerErrorLog = Date.now();
      }
    });
  } catch (err) {
    console.warn('[Queue] Video worker init notice:', err.message);
  }

  return worker;
}

export async function getStoryJobStatus(queryId) {
  if (!queryId) return { success: false, message: 'Invalid query ID' };

  // 1. Direct check in jobStatusStore
  if (jobStatusStore.has(queryId)) {
    return { success: true, ...jobStatusStore.get(queryId) };
  }

  // 2. Fuzzy match in jobStatusStore (handles ID vs FolderName vs [ID#123] differences)
  for (const [key, val] of jobStatusStore.entries()) {
    if (
      key === queryId || 
      key.includes(queryId) || 
      queryId.includes(key) ||
      (val.storyId && (val.storyId === queryId || queryId.includes(val.storyId))) ||
      (val.folderName && (val.folderName === queryId || queryId.includes(val.folderName)))
    ) {
      return { success: true, ...val };
    }
  }

  // 3. Query Redis BullMQ if available
  if (isRedisConnected) {
    try {
      const cleanJobId = String(queryId).replace(/[^a-zA-Z0-9_-]/g, '');
      let job = await storyQueue.getJob(cleanJobId);
      if (!job) {
        const jobs = await storyQueue.getJobs(['active', 'waiting', 'delayed', 'completed', 'failed']);
        job = jobs.find(j => 
          j.id === queryId || 
          j.id === cleanJobId ||
          j.data?.storyId === queryId || 
          j.data?.folderName === queryId ||
          (typeof j.id === 'string' && j.id.includes(queryId))
        );
      }

      if (job) {
        const state = await job.getState();
        if (state === 'completed') {
          const result = { success: true, status: 'completed', progress: 100, story: job.returnvalue, stage: 'finalize' };
          jobStatusStore.set(queryId, result);
          return result;
        }
        if (state === 'failed') {
          const result = { success: true, status: 'failed', error: job.failedReason };
          jobStatusStore.set(queryId, result);
          return result;
        }
        if (state === 'active' || state === 'waiting' || state === 'delayed') {
          const progressVal = typeof job.progress === 'number' ? job.progress : (job.progress?.progress || 0);
          const stageVal = (job.progress && typeof job.progress === 'object' && job.progress.stage) ? job.progress.stage : 'image';
          const extra = (job.progress && typeof job.progress === 'object') ? job.progress : {};
          const result = {
            success: true,
            status: 'processing',
            ...extra,
            progress: progressVal,
            stage: stageVal
          };
          jobStatusStore.set(queryId, result);
          return result;
        }
      }
    } catch (err) {
      console.warn(`[Queue] Error querying job ${queryId} from Redis:`, err?.message || err);
    }
  }

  // 4. Fallback: Check STORIES/database.json to see if story completed and saved to disk
  try {
    const dbFile = path.join(process.cwd(), 'STORIES', 'database.json');
    if (fs.existsSync(dbFile)) {
      const raw = fs.readFileSync(dbFile, 'utf-8');
      const db = JSON.parse(raw);
      const dbStory = (db.stories || []).find(s => 
        s.id === queryId || 
        s.folderName === queryId || 
        (s.folderName && s.folderName.includes(queryId)) ||
        (s.id && queryId.includes(s.id))
      );
      if (dbStory) {
        const result = { success: true, status: 'completed', progress: 100, story: dbStory, stage: 'finalize' };
        jobStatusStore.set(queryId, result);
        return result;
      }
    }
  } catch (err) {
    console.warn(`[Queue] Error reading database for story ${queryId}:`, err?.message || err);
  }

  return { success: false, message: 'Job not found' };
}

// -------------------------------------------------------------
// VIDEO GENERATION QUEUE & LOCAL WORKERS
// -------------------------------------------------------------
const localVideoJobQueue = [];
let localVideoWorkerRunning = 0;

async function processLocalVideoQueue() {
  if (localVideoWorkerRunning >= 1 || localVideoJobQueue.length === 0) return;
  const nextJob = localVideoJobQueue.shift();
  if (!nextJob) return;

  localVideoWorkerRunning++;
  const { story, storiesDir, motionMode } = nextJob;
  const storyId = story.id || story.folderName;
  const cleanId = String(story.id || '').replace(/^\[ID#/, '').replace(/\]$/, '').trim();
  console.log(`[Local Video Worker] Rendering story video for: ${storyId} (motionMode: ${motionMode || 'kenburns'})`);

  try {
    const updateProgress = (progress, stage) => {
      const payload = { status: 'processing', progress, stage, storyId };
      jobVideoStatusStore.set(storyId, payload);
      if (cleanId) jobVideoStatusStore.set(cleanId, payload);
      if (story.folderName) jobVideoStatusStore.set(story.folderName, payload);
    };

    updateProgress(5, 'Starting video rendering...');
    const videoUrl = await generateStoryVideo({ story, storiesDir, onProgress: updateProgress, motionMode });

    // Update story record in database
    try {
      const db = readDB();
      const dbStory = (db.stories || []).find(s => s.id === story.id || s.folderName === story.folderName);
      if (dbStory) {
        dbStory.videoUrl = videoUrl;
        writeDB(db);
      }
    } catch (e) {
      console.warn('[Video Queue] DB update notice:', e.message);
    }

    const completedPayload = { status: 'completed', progress: 100, stage: 'done', videoUrl };
    jobVideoStatusStore.set(storyId, completedPayload);
    if (cleanId) jobVideoStatusStore.set(cleanId, completedPayload);
    if (story.folderName) jobVideoStatusStore.set(story.folderName, completedPayload);
    console.log(`[Local Video Worker] Completed video for ${storyId}: ${videoUrl}`);
  } catch (err) {
    console.error(`[Local Video Worker] Failed video for story ${storyId}:`, err);
    const failedPayload = { status: 'failed', error: err.message };
    jobVideoStatusStore.set(storyId, failedPayload);
    if (cleanId) jobVideoStatusStore.set(cleanId, failedPayload);
    if (story.folderName) jobVideoStatusStore.set(story.folderName, failedPayload);
  } finally {
    localVideoWorkerRunning--;
    setImmediate(processLocalVideoQueue);
  }
}

export async function addVideoJob(story, storiesDir, motionMode = 'kenburns') {
  const storyId = story.id || story.folderName;
  const cleanId = String(story.id || '').replace(/^\[ID#/, '').replace(/\]$/, '').trim();
  const initialStatus = { status: 'queued', progress: 5, stage: 'Queued for video rendering...', storyId };
  jobVideoStatusStore.set(storyId, initialStatus);
  if (cleanId) jobVideoStatusStore.set(cleanId, initialStatus);
  if (story.folderName) jobVideoStatusStore.set(story.folderName, initialStatus);

  if (isRedisConnected) {
    try {
      const cleanJobId = `video_${String(storyId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
      await videoQueue.add('generate-video', { story, storiesDir, motionMode }, {
        jobId: cleanJobId,
        removeOnComplete: 100,
        removeOnFail: 200,
        attempts: 2
      });
      return { success: true, queued: true, type: 'bullmq', jobId: cleanJobId };
    } catch (err) {
      console.warn('[Queue] Failed adding video job to Redis, using local fallback:', err.message);
    }
  }

  localVideoJobQueue.push({ story, storiesDir, motionMode });
  setImmediate(processLocalVideoQueue);
  return { success: true, queued: true, type: 'local', jobId: storyId };
}

export async function getVideoJobStatus(queryId, storiesDir) {
  if (!queryId) return { success: false, message: 'Invalid query ID' };

  const rawQuery = String(queryId).trim();
  const cleanQuery = rawQuery.replace(/^\[ID#/, '').replace(/\]$/, '').trim();

  // 1. Direct check in jobVideoStatusStore
  if (jobVideoStatusStore.has(rawQuery)) {
    return { success: true, ...jobVideoStatusStore.get(rawQuery) };
  }
  if (cleanQuery && jobVideoStatusStore.has(cleanQuery)) {
    return { success: true, ...jobVideoStatusStore.get(cleanQuery) };
  }

  // 2. Fuzzy match in jobVideoStatusStore
  for (const [key, val] of jobVideoStatusStore.entries()) {
    if (
      key === rawQuery ||
      key === cleanQuery ||
      key.includes(rawQuery) ||
      rawQuery.includes(key) ||
      (val.storyId && (val.storyId === rawQuery || val.storyId === cleanQuery || rawQuery.includes(val.storyId)))
    ) {
      return { success: true, ...val };
    }
  }

  // 3. Query Redis BullMQ if available
  if (isRedisConnected) {
    try {
      const cleanJobId = `video_${cleanQuery.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const job = await videoQueue.getJob(cleanJobId);
      if (job) {
        const state = await job.getState();
        if (state === 'completed') {
          const result = { success: true, status: 'completed', progress: 100, videoUrl: job.returnvalue, stage: 'done' };
          jobVideoStatusStore.set(rawQuery, result);
          return result;
        }
        if (state === 'failed') {
          const result = { success: true, status: 'failed', error: job.failedReason };
          jobVideoStatusStore.set(rawQuery, result);
          return result;
        }
        if (state === 'active' || state === 'waiting' || state === 'delayed') {
          const progressVal = typeof job.progress === 'number' ? job.progress : (job.progress?.progress || 10);
          const stageVal = (job.progress && typeof job.progress === 'object' && job.progress.stage) ? job.progress.stage : 'Rendering video...';
          const result = { success: true, status: 'processing', progress: progressVal, stage: stageVal };
          jobVideoStatusStore.set(rawQuery, result);
          return result;
        }
      }
    } catch (err) {
      console.warn(`[Video Queue] Error querying video job ${rawQuery} from Redis:`, err?.message || err);
    }
  }

  // 4. Check STORIES/database.json or video file on disk
  try {
    const sDir = storiesDir || path.join(process.cwd(), 'STORIES');
    const dbFile = path.join(sDir, 'database.json');
    if (fs.existsSync(dbFile)) {
      const db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
      const dbStory = (db.stories || []).find(s => 
        s.id === rawQuery || 
        s.folderName === rawQuery || 
        (cleanQuery && (s.id === cleanQuery || s.id?.replace(/^\[ID#/, '').replace(/\]$/, '') === cleanQuery)) ||
        (s.folderName && s.folderName.includes(rawQuery)) ||
        (cleanQuery && s.folderName && s.folderName.includes(cleanQuery))
      );
      if (dbStory) {
        // Check if video file actually exists on disk
        const safeFolder = path.basename(dbStory.folderName);
        const videoDiskPath = path.join(sDir, safeFolder, 'story_video.mp4');
        if (fs.existsSync(videoDiskPath) && fs.statSync(videoDiskPath).size > 1000) {
          const videoUrl = dbStory.videoUrl || `/STORIES/${encodeURIComponent(safeFolder)}/story_video.mp4`;
          const result = { success: true, status: 'completed', progress: 100, videoUrl };
          jobVideoStatusStore.set(rawQuery, result);
          return result;
        }
      }
    }
  } catch (err) {
    console.warn(`[Video Queue] Error reading database for story ${rawQuery}:`, err?.message || err);
  }

  return { success: false, status: 'idle', message: 'No video generation active' };
}
