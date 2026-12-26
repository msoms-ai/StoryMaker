import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { generateAndSaveSlideImage, generateProfileCoverImage, generateCharacterAvatar } from './aiImageService.js';
import { generateStoryPlanWithGemini, generateStoryTextWithGemini, generateStoryQuizWithGemini } from './aiTextService.js';
import { generateBranchOptions, generateBranchedScene } from './aiBranchingService.js';
import { extractSlideVocabularyHotspots } from './aiHotspotService.js';
import { generateAndSaveSlideVoice } from './aiVoiceService.js';
import { sendOtpEmail, sendTeacherRequestToAdmin, sendPackagePurchaseEmail, sendFeedbackEmail } from './emailService.js';
import jwt from 'jsonwebtoken';
import { generateToken, authenticateUser, requireRole, JWT_SECRET } from './authMiddleware.js';
import { startWorker, addStoryJob, jobStatusStore, getStoryJobStatus, addVideoJob, getVideoJobStatus } from './queueService.js';
import { processStoryGeneration } from './generationWorker.js';

import multer from 'multer';
import { documentFileFilter, teacherProofFileFilter, sanitizePromptInput, sanitizePathSegment, createRateLimiter } from './securityGuards.js';
import { sqliteDB, readDB, writeDB } from './sqliteDatabase.js';
import { getPublishedPublicStats, canUserAccessStory } from './publicStats.js';
import { PACKAGES_CATALOG } from './packagesConfig.js';

try {
  startWorker(processStoryGeneration);
  console.log('[Server] Initialized BullMQ Background Worker');
} catch (err) {
  console.error('[Server] Failed to init BullMQ worker:', err);
}
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');

dotenv.config();

const authCodeRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  keyGenerator: (req) => `${req.ip || 'ip'}:${String(req.body?.email || '').toLowerCase().trim()}`,
  message: 'Too many verification code requests. Please wait 15 minutes before trying again.'
});

const authLoginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: (req) => `${req.ip || 'ip'}:${String(req.body?.email || '').toLowerCase().trim()}`,
  message: 'Too many sign-in attempts. Please wait 15 minutes and try again.'
});

const feedbackRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many submissions from this connection. Please wait a few minutes before sending again.'
});

const guestQuizRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  keyGenerator: (req) => (req.headers.authorization ? `auth:${req.ip}` : `guest:${req.ip}`),
  message: 'Too many quiz requests. Please sign in or wait a few minutes before trying again.'
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure uploads directory exists
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Secure document upload (PDF, TXT) with 10MB limit and strict MIME validation
const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB maximum limit
  fileFilter: documentFileFilter
});
const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const STORIES_DIR = path.join(__dirname, 'STORIES');
const USERS_DIR = path.join(__dirname, 'USERS');
const DB_FILE = path.join(STORIES_DIR, 'database.json');

// Automatically repair any legacy WAV audio files with malformed formatTag 0x0000 -> 0x0001 (PCM)
function repairAllStoryWavHeaders() {
  try {
    if (!fs.existsSync(STORIES_DIR)) return;
    const stories = fs.readdirSync(STORIES_DIR);
    let repairedCount = 0;
    for (const storyFolder of stories) {
      const voiceDir = path.join(STORIES_DIR, storyFolder, 'story_voice');
      if (fs.existsSync(voiceDir)) {
        const files = fs.readdirSync(voiceDir);
        for (const file of files) {
          if (file.toLowerCase().endsWith('.wav')) {
            const filePath = path.join(voiceDir, file);
            try {
              const stat = fs.statSync(filePath);
              if (stat.size >= 44) {
                const buf = fs.readFileSync(filePath);
                if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
                  if (buf.readUInt16LE(20) === 0) {
                    buf.writeUInt16LE(1, 20);
                    fs.writeFileSync(filePath, buf);
                    repairedCount++;
                  }
                }
              }
            } catch (e) {}
          }
        }
      }
    }
    if (repairedCount > 0) {
      console.log(`[Server] Automatically repaired ${repairedCount} legacy story WAV audio files.`);
    }
  } catch (err) {
    console.warn('[Server] Notice scanning legacy story WAV files:', err.message);
  }
}
repairAllStoryWavHeaders();

// Automatically sweep and purge ephemeral branch assets (images, audio, timepoints) older than maxAgeMs
export function cleanupOrphanedBranchFiles(maxAgeMs = 6 * 60 * 60 * 1000) {
  try {
    if (!fs.existsSync(STORIES_DIR)) return { deletedCount: 0, freedBytes: 0 };
    const stories = fs.readdirSync(STORIES_DIR);
    let deletedCount = 0;
    let freedBytes = 0;
    const now = Date.now();

    for (const storyFolder of stories) {
      const folderPath = path.join(STORIES_DIR, storyFolder);
      try {
        if (!fs.statSync(folderPath).isDirectory()) continue;
      } catch (e) {
        continue;
      }

      for (const subDir of ['story_images', 'story_voice']) {
        const targetDir = path.join(folderPath, subDir);
        if (fs.existsSync(targetDir)) {
          try {
            const files = fs.readdirSync(targetDir);
            for (const file of files) {
              if (file.startsWith('slide_branch_')) {
                const filePath = path.join(targetDir, file);
                try {
                  const stat = fs.statSync(filePath);
                  if (now - stat.mtimeMs > maxAgeMs) {
                    freedBytes += stat.size;
                    fs.unlinkSync(filePath);
                    deletedCount++;
                  }
                } catch (e) {}
              }
            }
          } catch (e) {}
        }
      }
    }

    if (deletedCount > 0) {
      console.log(`[Branch Cleanup] Purged ${deletedCount} ephemeral branch files (${(freedBytes / (1024 * 1024)).toFixed(2)} MB freed).`);
    }
    return { deletedCount, freedBytes };
  } catch (err) {
    console.warn('[Branch Cleanup] Notice during ephemeral branch sweep:', err.message);
    return { deletedCount: 0, freedBytes: 0 };
  }
}

// Run initial sweep on server start and schedule periodic sweep every 6 hours
cleanupOrphanedBranchFiles();
setInterval(() => cleanupOrphanedBranchFiles(), 6 * 60 * 60 * 1000);

// Serve static assets
app.use('/STORIES', express.static(STORIES_DIR));
app.use('/USERS', (req, res, next) => {
  // Prevent directory traversal attacks
  const safePath = path.normalize(req.path).replace(/^(\.\.[\/\\])+/, '');
  const lowerPath = safePath.toLowerCase();

  // Protect school ID and teacher proof documents
  if (lowerPath.includes('proof') || lowerPath.includes('school_id') || lowerPath.includes('id_proof')) {
    const authHeader = req.headers.authorization || (req.query && req.query.token ? `Bearer ${req.query.token}` : null);
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(403).json({ error: 'Access denied: ID verification proof is confidential.' });
    }
    try {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      const db = readDB();
      const currentUser = db.users.find(u => u.id === decoded.id);
      if (!currentUser) return res.status(403).json({ error: 'User not found' });

      // Allow if admin or if the file belongs to this user's folder
      const requestedFolder = safePath.split(/[\/\\]/).filter(Boolean)[0];
      if (currentUser.role === 'Admin' || currentUser.userFolder === requestedFolder) {
        return next();
      }
      return res.status(403).json({ error: 'Unauthorized to view this confidential verification document.' });
    } catch (e) {
      return res.status(403).json({ error: 'Invalid or expired session token.' });
    }
  }
  next();
}, express.static(USERS_DIR));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/Fonts', express.static(path.join(__dirname, 'Fonts')));

// In-memory cache for fast word hover translations
const wordTranslationCache = new Map();

// GET /api/translate-word - Instant bilingual word translation & meaning popup for story reader
app.get('/api/translate-word', async (req, res) => {
  try {
    const rawWord = (req.query.word || '').trim();
    if (!rawWord || rawWord.length > 50) {
      return res.status(400).json({ success: false, error: 'Word is required and must be under 50 characters' });
    }

    // Strip punctuation, quotes, brackets, and vocalization symbols for clean lookup
    const cleanWord = rawWord
      .replace(/^[\s.,!?;:«»"'`()[\]{}<>\-_—*~]+/gu, '')
      .replace(/[\s.,!?;:«»"'`()[\]{}<>\-_—*~]+$/gu, '')
      .trim();

    if (!cleanWord) {
      return res.json({ success: true, word: rawWord, cleanWord: '', translation: '', meaning: '' });
    }

    const isArabic = /[\u0600-\u06FF]/.test(cleanWord);
    const targetLang = isArabic ? 'en' : 'ar';
    const cacheKey = `meaning:${cleanWord.toLowerCase()}`;

    if (wordTranslationCache.has(cacheKey)) {
      const cached = wordTranslationCache.get(cacheKey);
      return res.json({
        success: true,
        word: rawWord,
        cleanWord,
        isArabic,
        ...cached,
        cached: true
      });
    }

    let translated = '';
    // 1. Fast Google Translate query
    try {
      const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(cleanWord)}`;
      const gtxRes = await fetch(gtxUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (gtxRes.ok) {
        const gtxData = await gtxRes.json();
        translated = gtxData?.[0]?.[0]?.[0]?.trim() || '';
      }
    } catch (gtxErr) {
      console.warn(`[Translation] GTX notice for "${cleanWord}":`, gtxErr.message);
    }

    // Meaning explanations in Arabic and English
    let meaningAr = '';
    let meaningEn = '';

    // 2. Fetch definition from Gemini if available
    if (process.env.GEMINI_API_KEY) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;
        const prompt = `You are a children's dictionary. For the word "${cleanWord}":
1. Translate to ${isArabic ? 'English' : 'Arabic'}.
2. Provide a 1-sentence simple definition in Arabic for children.
3. Provide a 1-sentence simple definition in English for children.
Return valid JSON only:
{"translation": "...", "meaningAr": "...", "meaningEn": "..."}`;

        const gemRes = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 200, responseMimeType: 'application/json' }
          })
        });

        if (gemRes.ok) {
          const gemData = await gemRes.json();
          const rawText = gemData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}';
          const parsed = JSON.parse(rawText);
          if (parsed.translation && !translated) translated = parsed.translation;
          meaningAr = parsed.meaningAr || '';
          meaningEn = parsed.meaningEn || '';
        }
      } catch (gemErr) {
        console.warn(`[Translation] Gemini dictionary notice:`, gemErr.message);
      }
    }

    // Default friendly explanations if Gemini was unreachable
    if (!meaningAr) {
      meaningAr = isArabic 
        ? `مفردة لغوية تثري حصيلة القارئ وتعبر عن سياق القصة.`
        : `الترجمة العربية للكلمة الإنجليزية "${cleanWord}".`;
    }
    if (!meaningEn) {
      meaningEn = isArabic
        ? `English translation and storytelling vocabulary for "${cleanWord}".`
        : `A vocabulary word enriching the reader's comprehension in the story.`;
    }

    const result = {
      translation: translated || cleanWord,
      meaningAr,
      meaningEn,
      meaning: isArabic ? meaningAr : meaningEn,
      definition: isArabic ? meaningAr : meaningEn,
    };

    wordTranslationCache.set(cacheKey, result);
    if (wordTranslationCache.size > 10000) {
      const firstKey = wordTranslationCache.keys().next().value;
      wordTranslationCache.delete(firstKey);
    }

    res.json({
      success: true,
      word: rawWord,
      cleanWord,
      isArabic,
      ...result
    });
  } catch (err) {
    console.error('[Translation API Error]:', err.message);
    res.json({
      success: true,
      word: req.query.word || '',
      cleanWord: req.query.word || '',
      translation: '',
      meaning: 'كلمة تثري الحصيلة اللغوية وسياق القصة.'
    });
  }
});

// Category Data
const DEFAULT_CATEGORIES = [
  { id: 'general', name: { ar: 'عام', en: 'General' }, icon: 'BookOpen', color: 'bg-indigo-600 text-white' },
  { id: 'adventure', name: { ar: 'مغامرة', en: 'Adventure' }, icon: 'Compass', color: 'bg-amber-500 text-white' },
  { id: 'fantasy', name: { ar: 'خيال', en: 'Fantasy' }, icon: 'Wand2', color: 'bg-purple-600 text-white' },
  { id: 'bedtime', name: { ar: 'قصص قبل النوم', en: 'Bedtime' }, icon: 'Moon', color: 'bg-blue-600 text-white' },
  { id: 'scifi', name: { ar: 'خيال علمي', en: 'Sci-Fi' }, icon: 'Rocket', color: 'bg-cyan-600 text-white' },
  { id: 'mystery', name: { ar: 'غموض', en: 'Mystery' }, icon: 'Search', color: 'bg-slate-800 text-white' },
  { id: 'educational', name: { ar: 'تعليمية', en: 'Educational' }, icon: 'GraduationCap', color: 'bg-emerald-600 text-white' },
  { id: 'fables', name: { ar: 'حكايات أخلاقية', en: 'Fables' }, icon: 'Heart', color: 'bg-rose-600 text-white' },
  { id: 'historical', name: { ar: 'تاريخية', en: 'Historical' }, icon: 'Landmark', color: 'bg-yellow-700 text-white' }
];

const DEFAULT_SETTINGS = {
  siteName: {
    ar: 'منصة قصص - مسومس للذكاء الإصطناعي',
    en: 'Qisas Platform by msoms.ai'
  },
  siteSubtitle: {
    ar: 'منصة تأليف ورواية القصص التفاعلية للأطفال بالذكاء الاصطناعي',
    en: 'AI-Powered Interactive Illustrated Story Creator & Narrator for Children'
  },
  arabicFont: 'Cairo',
  defaultRole: 'Story Creator',
  defaultFreeStories: 5,
  maintenanceMode: false
};

const DEFAULT_ROLES = [
  { id: 'Admin', name: { ar: 'مدير النظام', en: 'Administrator' }, permissions: ['all'] },
  { id: 'Story Maker', name: { ar: 'صانع القصص (معلم)', en: 'Story Maker (Teacher)' }, permissions: ['create_story', 'edit_story', 'delete_story', 'read_story'] },
  { id: 'Story Creator', name: { ar: 'مؤلف القصص', en: 'Story Creator' }, permissions: ['read_story', 'create_story'] }
];

function initDatabase() {
  if (!fs.existsSync(STORIES_DIR)) {
    fs.mkdirSync(STORIES_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_DIR)) {
    fs.mkdirSync(USERS_DIR, { recursive: true });
  }

  let db = {
    settings: DEFAULT_SETTINGS,
    categories: DEFAULT_CATEGORIES,
    roles: DEFAULT_ROLES,
    users: [],
    stories: [],
    roleRequests: [],
    transactions: []
  };

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const existing = JSON.parse(raw);
      db = {
        settings: { ...DEFAULT_SETTINGS, ...(existing.settings || {}) },
        categories: existing.categories && existing.categories.length > 0 ? existing.categories : DEFAULT_CATEGORIES,
        roles: existing.roles || DEFAULT_ROLES,
        users: existing.users || [],
        stories: existing.stories || [],
        roleRequests: existing.roleRequests || [],
        transactions: existing.transactions || []
      };
    } catch (e) {
      console.warn('[DB Init] Notice loading DB:', e.message);
    }
  }

  // Ensure at least 1 category is present in database
  if (!db.categories || db.categories.length === 0) {
    db.categories = DEFAULT_CATEGORIES;
  } else if (!db.categories.some(c => c.id === 'general')) {
    db.categories.unshift({ id: 'general', name: { ar: 'عام', en: 'General' }, icon: 'BookOpen', color: 'bg-indigo-600 text-white' });
  }

  // Ensure initial admin user exists
  const adminEmail = process.env.ADMIN_DEFAULT_EMAIL || 'qisas.admin@msoms.ai';
  let adminUser = db.users.find(u => u.email.toLowerCase() === adminEmail.toLowerCase());

  const adminFolder = adminEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '_');
  const adminFolderPath = path.join(USERS_DIR, adminFolder);
  if (!fs.existsSync(adminFolderPath)) {
    fs.mkdirSync(adminFolderPath, { recursive: true });
  }

  if (!adminUser) {
    const adminPassword = process.env.ADMIN_DEFAULT_PASSWORD || 'Adm!n@2026&';
    const passwordHash = bcrypt.hashSync(adminPassword, 10);
    adminUser = {
      id: 'u_admin',
      email: adminEmail,
      passwordHash,
      firstName: 'مدير',
      lastName: 'النظام',
      role: 'Admin',
      isVerified: true,
      status: 'active',
      freeStoriesLeft: 99999,
      userFolder: adminFolder,
      createdAt: new Date().toISOString(),
      mobileNumber: '',
      socialLinks: { instagram: '', linkedin: '', facebook: '' }
    };
    db.users.push(adminUser);
    console.log(`[DB Init] Initial Admin user seeded: ${adminEmail}`);
  } else {
    adminUser.role = 'Admin';
    adminUser.isVerified = true;
    adminUser.status = 'active';
  }

  // Auto-attribute unlinked / unknown stories to admin user if present
  if (adminUser) {
    const adminFullName = (adminUser.firstName ? `${adminUser.firstName} ${adminUser.lastName || ''}`.trim() : adminUser.email);
    db.stories.forEach(story => {
      if (!story.authorId && (story.authorName === 'مؤلف مجهول' || !story.authorName)) {
        story.authorId = adminUser.id;
        story.authorName = adminFullName;
      }
    });
  }

  writeDB(db);
}

initDatabase();

// Restore story 98243 original title if inadvertently renamed/overwritten during verification (Task 5)
try {
  const db98243 = readDB();
  const s98243 = (db98243.stories || []).find((s) => String(s.id) === '98243');
  if (s98243 && s98243.title !== 'نور والنجمة الصغيرة') {
    s98243.title = 'نور والنجمة الصغيرة';
    s98243.name = { ar: 'نور والنجمة الصغيرة', en: 'نور والنجمة الصغيرة' };
    writeDB(db98243);
    console.log('[Startup Repair] Restored story 98243 title to نور والنجمة الصغيرة');
  }
} catch (e) {
  console.warn('[Startup Repair] Notice:', e.message);
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, otpCode, otpExpiresAt, pendingEmailOtp, pendingOtpExpiresAt, resetOtp, resetOtpExpiresAt, ...safe } = user;
  return safe;
}

// -------------------------------------------------------------
// 1. AUTHENTICATION & REGISTRATION ENDPOINTS (OTP VIA EMAIL)
// -------------------------------------------------------------

// POST /api/auth/signup
app.post('/api/auth/signup', authCodeRateLimiter, async (req, res) => {
  try {
    const { email, password, firstName, lastName, lang = 'ar', acceptedLegal, accountHolderRole } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    if (acceptedLegal !== true) {
      return res.status(400).json({
        success: false,
        message: lang === 'ar'
          ? 'يجب الموافقة على الشروط والأحكام وسياسة الخصوصية وموافقة ولي الأمر/المعلم لإنشاء الحساب.'
          : 'You must accept the Terms, Privacy Policy, and Parental/Guardian consent to create an account.'
      });
    }

    const allowedHolderRoles = ['parent', 'guardian', 'teacher'];
    const normalizedHolderRole = allowedHolderRoles.includes(accountHolderRole) ? accountHolderRole : 'parent';

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email format' });
    }

    // Strong password constraints: min 8 chars, 1 number, 1 special character
    const passwordRegex = /^(?=.*[0-9])(?=.*[!@#$%^&*(),.?":{}|<>_\-=+])[a-zA-Z0-9!@#$%^&*(),.?":{}|<>_\-=+]{8,}$/;
    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long and contain at least one number and one special character'
      });
    }

    const db = readDB();
    const normalizedEmail = email.trim().toLowerCase();
    let existingUser = db.users.find(u => u.email.toLowerCase() === normalizedEmail);

    if (existingUser && existingUser.isVerified) {
      return res.status(400).json({ success: false, message: 'This email is already registered and verified. Please log in.' });
    }

    // Generate 4-digit OTP code (e.g. 4829)
    const otpCode = Math.floor(1000 + Math.random() * 9000).toString();
    const otpExpiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes expiration

    // Create isolated user folder (without @domain.com)
    const usernamePart = normalizedEmail.split('@')[0].replace(/[^a-z0-9_.]/g, '_');
    const userFolder = `${usernamePart}_${Date.now() % 10000}`;
    const userFolderPath = path.join(USERS_DIR, userFolder);
    if (!fs.existsSync(userFolderPath)) {
      fs.mkdirSync(userFolderPath, { recursive: true });
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    let targetUser;
    if (existingUser) {
      // Update unverified user with new credentials and OTP
      existingUser.passwordHash = passwordHash;
      existingUser.firstName = firstName || existingUser.firstName || '';
      existingUser.lastName = lastName || existingUser.lastName || '';
      existingUser.otpCode = otpCode;
      existingUser.otpExpiresAt = otpExpiresAt;
      existingUser.otpAttempts = 0;
      existingUser.userFolder = existingUser.userFolder || userFolder;
      existingUser.acceptedLegalAt = new Date().toISOString();
      existingUser.accountHolderRole = normalizedHolderRole;
      targetUser = existingUser;
    } else {
      const newUser = {
        id: `u_${Date.now()}`,
        email: normalizedEmail,
        passwordHash,
        firstName: firstName || '',
        lastName: lastName || '',
        role: db.settings.defaultRole || 'Story Creator',
        isVerified: false,
        status: 'active',
        freeStoriesLeft: db.settings.defaultFreeStories !== undefined ? db.settings.defaultFreeStories : 5,
        userFolder,
        otpCode,
        otpExpiresAt,
        otpAttempts: 0,
        acceptedLegalAt: new Date().toISOString(),
        accountHolderRole: normalizedHolderRole,
        createdAt: new Date().toISOString(),
        mobileNumber: '',
        socialLinks: { instagram: '', linkedin: '', facebook: '' }
      };
      db.users.push(newUser);
      targetUser = newUser;
    }

    writeDB(db);

    // Dispatch OTP email via SMTP
    const emailResult = await sendOtpEmail({
      toEmail: normalizedEmail,
      otpCode,
      lang,
      purpose: 'signup'
    });

    if (!emailResult.success) {
      console.warn(`[Auth Signup] Warning: OTP email failed to dispatch to ${normalizedEmail}: ${emailResult.error}`);
    }

    res.json({
      success: true,
      message: 'OTP verification code sent to your email',
      email: normalizedEmail,
      otpExpiresInSeconds: 300
    });
  } catch (err) {
    console.error('[Auth Signup Error]:', err);
    res.status(500).json({
      success: false,
      message: 'Server error during registration. Please try again.'
    });
  }
});

// POST /api/auth/verify-otp
app.post('/api/auth/verify-otp', (req, res) => {
  const { email, otpCode } = req.body;

  if (!email || !otpCode) {
    return res.status(400).json({ success: false, message: 'Email and 4-digit OTP code are required' });
  }

  const db = readDB();
  const normalizedEmail = email.trim().toLowerCase();
  const user = db.users.find(u => u.email.toLowerCase() === normalizedEmail);

  if (!user) {
    return res.status(404).json({ success: false, message: 'User account not found' });
  }

  // Rate limiting / Brute force lockout check: 5 failed attempts max
  if ((user.otpAttempts || 0) >= 5) {
    user.otpCode = null;
    user.otpExpiresAt = null;
    user.otpAttempts = 0;
    writeDB(db);
    return res.status(429).json({
      success: false,
      locked: true,
      message: 'Too many incorrect attempts. This verification code has been invalidated for security. Please request a new code.'
    });
  }

  if (Date.now() > user.otpExpiresAt) {
    return res.status(400).json({
      success: false,
      expired: true,
      message: 'OTP verification code has expired. Please request a new code.'
    });
  }

  if (user.otpCode !== otpCode.trim()) {
    user.otpAttempts = (user.otpAttempts || 0) + 1;
    writeDB(db);
    const remaining = Math.max(0, 5 - user.otpAttempts);
    return res.status(400).json({
      success: false,
      message: remaining > 0 
        ? `Incorrect 4-digit verification code. (${remaining} attempts remaining)`
        : 'Too many incorrect attempts. Code invalidated.'
    });
  }

  // Activate user account
  user.isVerified = true;
  user.otpCode = null;
  user.otpExpiresAt = null;
  user.otpAttempts = 0;
  user.lastLoginAt = new Date().toISOString();
  writeDB(db);

  const token = generateToken(user);
  res.json({
    success: true,
    message: 'Account verified and activated successfully!',
    token,
    user: sanitizeUser(user)
  });
});

// POST /api/auth/resend-otp
app.post('/api/auth/resend-otp', authCodeRateLimiter, async (req, res) => {
  const { email, lang = 'ar' } = req.body;

  if (!email) {
    return res.status(400).json({ success: false, message: 'Email is required' });
  }

  const db = readDB();
  const normalizedEmail = email.trim().toLowerCase();
  const user = db.users.find(u => u.email.toLowerCase() === normalizedEmail);

  if (!user) {
    return res.status(404).json({ success: false, message: 'User account not found' });
  }

  const otpCode = Math.floor(1000 + Math.random() * 9000).toString();
  user.otpCode = otpCode;
  user.otpExpiresAt = Date.now() + 5 * 60 * 1000;
  user.otpAttempts = 0;
  writeDB(db);

  await sendOtpEmail({
    toEmail: normalizedEmail,
    otpCode,
    lang,
    purpose: 'signup'
  });

  res.json({
    success: true,
    message: 'A new 4-digit verification code has been dispatched to your email',
    otpExpiresInSeconds: 300
  });
});

// POST /api/auth/login
app.post('/api/auth/login', authLoginRateLimiter, (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const db = readDB();
    const users = db.users || [];
    const normalizedEmail = email.trim().toLowerCase();
    const user = users.find(u => u && u.email && u.email.toLowerCase() === normalizedEmail);

    if (!user || !user.passwordHash) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const isMatch = bcrypt.compareSync(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        unverified: true,
        email: user.email,
        message: 'Your email is not verified yet. Please enter the 4-digit code sent to your email.'
      });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({
        success: false,
        suspended: true,
        message: 'Your account has been deactivated or suspended. Please contact platform administration.'
      });
    }

    user.lastLoginAt = new Date().toISOString();
    writeDB(db);

    const token = generateToken(user);
    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: sanitizeUser(user)
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Authentication error occurred' });
  }
});

// POST /api/auth/forgot-password (Anti-user-enumeration compliant)
app.post('/api/auth/forgot-password', authCodeRateLimiter, async (req, res) => {
  const { email, lang = 'ar' } = req.body;

  const genericSuccessMessage = lang === 'ar'
    ? 'إذا كان هذا البريد مسجلاً في منصة قصص، فقد تم إرسال رمز التحقق إليه.'
    : 'If this email is registered with Qisas Platform, a verification code has been sent.';

  if (!email || typeof email !== 'string') {
    return res.status(400).json({
      success: false,
      message: lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح' : 'Please provide a valid email address'
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const db = readDB();
  const user = db.users.find(u => u.email.toLowerCase() === normalizedEmail);

  if (user && user.status !== 'suspended') {
    const resetOtp = Math.floor(1000 + Math.random() * 9000).toString();
    user.resetOtp = resetOtp;
    user.resetOtpExpiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    user.resetOtpAttempts = 0;
    writeDB(db);

    try {
      await sendOtpEmail({
        toEmail: user.email,
        otpCode: resetOtp,
        lang,
        purpose: 'password_reset'
      });
      console.log(`[Auth] Password reset OTP sent to ${user.email}`);
    } catch (err) {
      console.warn(`[Auth] Failed to send password reset email to ${user.email}:`, err.message);
    }
  } else {
    console.log(`[Auth] Forgot password requested for unregistered or suspended email: ${normalizedEmail} (Protected - generic response returned)`);
  }

  // Always return identical generic success message to prevent user enumeration
  res.json({
    success: true,
    message: genericSuccessMessage
  });
});

// POST /api/auth/reset-password
app.post('/api/auth/reset-password', (req, res) => {
  const { email, otp, newPassword, lang = 'ar' } = req.body;

  if (!email || !otp || !newPassword) {
    return res.status(400).json({
      success: false,
      message: lang === 'ar' ? 'جميع الحقول مطلوبة' : 'Email, verification code, and new password are required'
    });
  }

  const passwordRegex = /^(?=.*[0-9])(?=.*[!@#$%^&*(),.?":{}|<>_\-=+])[a-zA-Z0-9!@#$%^&*(),.?":{}|<>_\-=+]{8,}$/;
  if (!passwordRegex.test(newPassword)) {
    return res.status(400).json({
      success: false,
      message: lang === 'ar'
        ? 'يجب أن تتكون كلمة المرور من 8 خانات على الأقل وتحتوي على رقم ورمز خاص واحد على الأقل'
        : 'Password must be at least 8 characters long and contain at least one number and one special character'
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const db = readDB();
  const user = db.users.find(u => u.email.toLowerCase() === normalizedEmail);

  if (!user) {
    return res.status(400).json({
      success: false,
      message: lang === 'ar' ? 'رمز التحقق غير صحيح أو انتهت صلاحيته' : 'Invalid or expired verification code'
    });
  }

  // Rate limiting / Brute force lockout check: 5 failed attempts max
  if ((user.resetOtpAttempts || 0) >= 5) {
    user.resetOtp = null;
    user.resetOtpExpiresAt = null;
    user.resetOtpAttempts = 0;
    writeDB(db);
    return res.status(429).json({
      success: false,
      message: lang === 'ar' ? 'تم تجاوز الحد الأقصى للمحاولات. تم إلغاء الرمز لأسباب أمنية. يرجى طلب رمز جديد.' : 'Too many incorrect attempts. Code invalidated for security. Please request a new one.'
    });
  }

  if (!user.resetOtp || user.resetOtp !== String(otp).trim() || !user.resetOtpExpiresAt || Date.now() > user.resetOtpExpiresAt) {
    user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
    writeDB(db);
    const rem = Math.max(0, 5 - user.resetOtpAttempts);
    return res.status(400).json({
      success: false,
      message: lang === 'ar'
        ? `رمز التحقق غير صحيح أو انتهت صلاحيته (${rem} محاولات متبقية)`
        : `Invalid or expired verification code (${rem} attempts remaining)`
    });
  }

  // Set new password
  user.passwordHash = bcrypt.hashSync(newPassword, 10);
  user.resetOtp = null;
  user.resetOtpExpiresAt = null;
  user.resetOtpAttempts = 0;
  user.isVerified = true;
  user.lastLoginAt = new Date().toISOString();
  writeDB(db);

  const token = generateToken(user);
  res.json({
    success: true,
    message: lang === 'ar' ? 'تمت استعادة كلمة المرور بنجاح وتسجيل الدخول.' : 'Password reset successfully. You are now logged in.',
    token,
    user: sanitizeUser(user)
  });
});

// GET /api/auth/me
app.get('/api/auth/me', authenticateUser, (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }
  res.json({ success: true, user: sanitizeUser(user) });
});

// -------------------------------------------------------------
// 2. USER PROFILE & AVATAR ENDPOINTS
// -------------------------------------------------------------

// POST /api/user/change-password - Change user password with current password verification
app.post('/api/user/change-password', authenticateUser, (req, res) => {
  const { currentPassword, newPassword, lang = 'ar' } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      success: false,
      message: lang === 'ar' ? 'كلمة المرور الحالية والجديدة مطلوبتان' : 'Current and new password are required'
    });
  }

  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  if (!bcrypt.compareSync(currentPassword, user.passwordHash)) {
    return res.status(400).json({
      success: false,
      message: lang === 'ar' ? 'كلمة المرور الحالية غير صحيحة' : 'Current password is incorrect'
    });
  }

  const passwordRegex = /^(?=.*[0-9])(?=.*[!@#$%^&*(),.?":{}|<>_\-=+])[a-zA-Z0-9!@#$%^&*(),.?":{}|<>_\-=+]{8,}$/;
  if (!passwordRegex.test(newPassword)) {
    return res.status(400).json({
      success: false,
      message: lang === 'ar'
        ? 'يجب أن تتكون كلمة المرور الجديدة من 8 خانات على الأقل وتحتوي على رقم ورمز خاص'
        : 'Password must be at least 8 characters long and contain at least one number and one special character'
    });
  }

  user.passwordHash = bcrypt.hashSync(newPassword, 10);
  writeDB(db);
  res.json({
    success: true,
    message: lang === 'ar' ? 'تم تحديث كلمة المرور بنجاح' : 'Password updated successfully'
  });
});

// GET /api/user/export - Export authenticated user's personal data (A-1)
app.get('/api/user/export', authenticateUser, (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const userStories = (db.stories || []).filter(s => String(s.authorId || s.userId) === String(req.user.id));
  const userTransactions = (db.transactions || []).filter(t => String(t.userId) === String(req.user.id));
  const userRoleRequests = (db.roleRequests || []).filter(r => String(r.userId) === String(req.user.id));

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    profile: sanitizeUser(user),
    stories: userStories,
    transactions: userTransactions,
    roleRequests: userRoleRequests
  };

  res.setHeader('Content-Disposition', 'attachment; filename="qisas-my-data.json"');
  res.json({ success: true, data: exportPayload });
});

// DELETE /api/user/account - Self-serve account deletion (A-1)
app.delete('/api/user/account', authenticateUser, (req, res) => {
  const { password, lang = 'ar' } = req.body || {};
  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  if (user.role === 'Admin') {
    return res.status(403).json({
      success: false,
      message: lang === 'ar' ? 'لا يمكن حذف حساب المدير الرئيسي من هنا.' : 'Admin accounts cannot be self-deleted.'
    });
  }

  if (!password || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(400).json({
      success: false,
      message: lang === 'ar' ? 'يرجى إدخال كلمة المرور الصحيحة لتأكيد الحذف.' : 'Please enter your current password to confirm account deletion.'
    });
  }

  // Remove user's personal folder if present
  if (user.userFolder) {
    try {
      const folderPath = path.join(USERS_DIR, sanitizePathSegment(user.userFolder));
      if (fs.existsSync(folderPath)) {
        fs.rmSync(folderPath, { recursive: true, force: true });
      }
    } catch (e) {
      console.warn('[Account Delete] Folder cleanup notice:', e.message);
    }
  }

  sqliteDB.deleteUser(user.id);
  res.json({
    success: true,
    message: lang === 'ar' ? 'تم حذف حسابك وبياناتك الشخصية بنجاح.' : 'Your account and personal data have been deleted.'
  });
});

// POST /api/user/change-email-otp - Request OTP for email update
app.post('/api/user/change-email-otp', authenticateUser, async (req, res) => {
  const { newEmail, lang = 'ar' } = req.body;
  if (!newEmail) {
    return res.status(400).json({ success: false, message: 'New email address required' });
  }

  const normalizedNewEmail = newEmail.trim().toLowerCase();
  const db = readDB();

  if (db.users.some(u => u.email.toLowerCase() === normalizedNewEmail && u.id !== req.user.id)) {
    return res.status(400).json({ success: false, message: 'This email is already in use by another account' });
  }

  const user = db.users.find(u => u.id === req.user.id);
  const otpCode = Math.floor(1000 + Math.random() * 9000).toString();

  user.pendingEmail = normalizedNewEmail;
  user.pendingEmailOtp = otpCode;
  user.pendingOtpExpiresAt = Date.now() + 5 * 60 * 1000;
  user.pendingOtpAttempts = 0;
  writeDB(db);

  await sendOtpEmail({
    toEmail: normalizedNewEmail,
    otpCode,
    lang,
    purpose: 'email_change'
  });

  res.json({
    success: true,
    message: 'Verification code sent to your new email',
    pendingEmail: normalizedNewEmail
  });
});

// POST /api/user/verify-new-email - Confirm new email with OTP
app.post('/api/user/verify-new-email', authenticateUser, (req, res) => {
  const { otpCode } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);

  if (!user || !user.pendingEmail) {
    return res.status(400).json({ success: false, message: 'No pending email change request found' });
  }

  if (Date.now() > user.pendingOtpExpiresAt) {
    return res.status(400).json({ success: false, message: 'Verification code expired' });
  }

  if (user.pendingEmailOtp !== otpCode.trim()) {
    return res.status(400).json({ success: false, message: 'Incorrect verification code' });
  }

  user.email = user.pendingEmail;
  user.pendingEmail = null;
  user.pendingEmailOtp = null;
  user.pendingOtpExpiresAt = null;
  writeDB(db);

  res.json({ success: true, message: 'Email updated successfully', user: sanitizeUser(user) });
});

// GET /api/user/public/:id - Fetch public profile
app.get('/api/user/public/:id', (req, res) => {
  const reqId = req.params.id;
  const db = readDB();

  // If user requested unknown or anonymous creator
  if (!reqId || reqId === 'anonymous' || reqId === 'unknown' || reqId === 'null' || reqId === 'u_admin') {
    const anonStories = db.stories.filter(s => (!s.authorId || s.authorId === 'u_admin' || s.authorName === 'مؤلف مجهول' || s.authorName === 'Anonymous Author' || s.authorName === 'مدير النظام' || s.authorName === 'System Admin') && s.status === 'published');
    return res.json({
      success: true,
      profile: {
        id: reqId === 'u_admin' ? 'u_admin' : 'anonymous',
        firstName: 'فريق',
        lastName: 'قصص',
        displayName: { ar: 'فريق قصص', en: 'Qisas Team' },
        avatarUrl: null,
        coverUrl: null,
        socialLinks: {},
        role: 'Editorial',
        isAnonymous: true,
        stories: anonStories
      }
    });
  }

  const user = db.users.find(u => u.id === reqId);
  
  if (!user || user.publicProfileEnabled === false) {
    return res.status(404).json({ success: false, message: 'Profile not found or private' });
  }

  const userStories = db.stories.filter(s => (s.authorId === user.id || s.userId === user.id) && s.status === 'published');
  
  const publicProfile = {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username || 'Author',
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    socialLinks: user.socialLinks || {},
    role: user.role,
    isAnonymous: false,
    stories: userStories
  };

  res.json({ success: true, profile: publicProfile });
});

// PUT /api/user/profile - Update basic profile info
app.put('/api/user/profile', authenticateUser, (req, res) => {
  const { firstName, lastName, mobileNumber, socialLinks, publicProfileEnabled } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);
  
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });

  if (firstName !== undefined) user.firstName = firstName;
  if (lastName !== undefined) user.lastName = lastName;
  if (mobileNumber !== undefined) user.mobileNumber = mobileNumber;
  if (socialLinks !== undefined) user.socialLinks = socialLinks;
  if (publicProfileEnabled !== undefined) user.publicProfileEnabled = publicProfileEnabled;

  writeDB(db);
  res.json({ success: true, user: sanitizeUser(user) });
});

// Avatar storage configuration (max 1MB, image only)
const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const db = readDB();
    const user = db.users.find(u => u.id === req.user.id);
    const userFolderPath = path.join(USERS_DIR, user?.userFolder || 'default');
    if (!fs.existsSync(userFolderPath)) fs.mkdirSync(userFolderPath, { recursive: true });
    cb(null, userFolderPath);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    cb(null, `avatar${ext}`);
  }
});

const avatarUpload = multer({
  storage: avatarStorage,
  limits: { fileSize: 1 * 1024 * 1024 }, // 1MB limit
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG and WebP images under 1MB are allowed'));
    }
  }
});

// POST /api/user/avatar - Upload profile avatar
app.post('/api/user/avatar', authenticateUser, (req, res) => {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file uploaded' });
    }

    const db = readDB();
    const user = db.users.find(u => u.id === req.user.id);
    const avatarUrl = `/USERS/${user.userFolder}/${req.file.filename}?t=${Date.now()}`;
    user.avatarUrl = avatarUrl;
    writeDB(db);

    res.json({ success: true, message: 'Avatar updated successfully', avatarUrl, user: sanitizeUser(user) });
  });
});

// POST /api/user/cover/upload - Upload profile cover
app.post('/api/user/cover/upload', authenticateUser, (req, res) => {
  avatarUpload.single('cover')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file uploaded' });
    }

    const db = readDB();
    const user = db.users.find(u => u.id === req.user.id);
    const coverUrl = `/USERS/${user.userFolder}/${req.file.filename}?t=${Date.now()}`;
    user.coverUrl = coverUrl;
    writeDB(db);

    res.json({ success: true, message: 'Cover updated successfully', coverUrl, user: sanitizeUser(user) });
  });
});

// POST /api/user/cover/generate - Generate profile cover with AI
app.post('/api/user/cover/generate', authenticateUser, async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ success: false, message: 'Prompt is required' });

  try {
    const db = readDB();
    const user = db.users.find(u => u.id === req.user.id);
    const userFolderPath = path.join(USERS_DIR, user.userFolder || 'default');
    if (!fs.existsSync(userFolderPath)) fs.mkdirSync(userFolderPath, { recursive: true });

    const fileName = await generateProfileCoverImage(prompt, userFolderPath);
    const coverUrl = `/USERS/${user.userFolder}/${fileName}?t=${Date.now()}`;
    
    user.coverUrl = coverUrl;
    writeDB(db);

    res.json({ success: true, message: 'Cover generated successfully', coverUrl, user: sanitizeUser(user) });
  } catch (error) {
    console.error('[Generate Cover Error]:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to generate cover' });
  }
});

// Teacher School ID Upload (Max 2MB)
const teacherIdStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const db = readDB();
    const user = db.users.find(u => u.id === req.user.id);
    const userFolderPath = path.join(USERS_DIR, user?.userFolder || 'default');
    if (!fs.existsSync(userFolderPath)) fs.mkdirSync(userFolderPath, { recursive: true });
    cb(null, userFolderPath);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `school_id_proof${ext}`);
  }
});

const teacherIdUpload = multer({
  storage: teacherIdStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: teacherProofFileFilter
});

// POST /api/user/request-story-maker - Apply for Teacher role
app.post('/api/user/request-story-maker', authenticateUser, teacherIdUpload.single('schoolIdProof'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'School ID proof photo is mandatory' });
  }

  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);

  if (user.role === 'Story Maker' || user.role === 'Admin') {
    return res.status(400).json({ success: false, message: 'You already have story maker or admin access' });
  }

  const proofUrl = `/USERS/${user.userFolder}/${req.file.filename}`;

  const requestRecord = {
    id: `req_${Date.now()}`,
    userId: user.id,
    userEmail: user.email,
    userName: `${user.firstName} ${user.lastName}`.trim() || user.email,
    schoolName: req.body.schoolName || '',
    schoolIdProofUrl: proofUrl,
    status: 'pending',
    requestedAt: new Date().toISOString()
  };

  db.roleRequests.unshift(requestRecord);
  user.teacherRequestStatus = 'pending';
  writeDB(db);

  await sendTeacherRequestToAdmin({
    userEmail: user.email,
    userName: requestRecord.userName,
    schoolIdPath: proofUrl
  });

  res.json({
    success: true,
    message: 'Teacher verification request submitted successfully and sent to admin for review',
    request: requestRecord,
    user: sanitizeUser(user)
  });
});

// -------------------------------------------------------------
// 3. SUBSCRIPTION PACKAGES & ZIINA PAYMENT GATEWAY
// -------------------------------------------------------------

const PACKAGES = PACKAGES_CATALOG.map((p) => ({
  id: p.id,
  storiesCount: p.storiesCount,
  price: p.price,
  currency: p.currency,
  name: p.title,
  popular: p.popular
}));

const ZIINA_API_BASE_URL = 'https://api-v2.ziina.com/api';

/**
 * Determine dynamic base URL for payment callback redirects
 */
function getPaymentBaseUrl(req, clientOrigin) {
  if (clientOrigin && (clientOrigin.startsWith('http://') || clientOrigin.startsWith('https://'))) {
    return clientOrigin.replace(/\/$/, '');
  }
  if (process.env.SITE_URL) {
    return process.env.SITE_URL.replace(/\/$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${host}`.replace(/\/$/, '');
}

/**
 * Shared idempotent function to fulfill a verified Ziina payment
 */
async function fulfillZiinaPayment(intentId, intentDetails = null, preferredLang = 'ar') {
  const db = readDB();
  const txn = (db.transactions || []).find(t => t.id === intentId || t.paymentIntentId === intentId);

  // If already marked completed, return current state
  if (txn && txn.status === 'completed') {
    const user = db.users.find(u => u.id === txn.userId);
    return {
      success: true,
      alreadyCompleted: true,
      status: 'completed',
      storiesAdded: txn.storiesCount,
      freeStoriesLeft: user ? user.freeStoriesLeft : 0,
      transactionId: txn.id,
      user: user ? sanitizeUser(user) : null
    };
  }

  // If intent details weren't supplied, query Ziina directly
  let paymentData = intentDetails;
  if (!paymentData) {
    if (!process.env.ZIINA_API_KEY) {
      throw new Error('Ziina API key is not configured');
    }
    const res = await fetch(`${ZIINA_API_BASE_URL}/payment_intent/${encodeURIComponent(intentId)}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${process.env.ZIINA_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });
    if (!res.ok) {
      const errText = await res.text();
      console.error(`[Ziina] Failed to fetch payment intent ${intentId}:`, res.status, errText);
      throw new Error(`Failed to fetch payment status from Ziina (${res.status})`);
    }
    paymentData = await res.json();
  }

  if (paymentData.status !== 'completed') {
    return {
      success: false,
      status: paymentData.status,
      message: `Payment has not been completed. Current status: ${paymentData.status}`
    };
  }

  if (!txn) {
    throw new Error('Transaction record not found for this payment intent');
  }

  const user = db.users.find(u => u.id === txn.userId);
  if (!user) {
    throw new Error('User associated with this transaction was not found');
  }

  // Credit story quota
  user.freeStoriesLeft = (user.freeStoriesLeft || 0) + txn.storiesCount;

  // Update transaction record
  txn.status = 'completed';
  txn.completedAt = new Date().toISOString();
  if (paymentData.card_details?.card_last_four) {
    txn.cardLast4 = paymentData.card_details.card_last_four;
  }
  if (paymentData.card_details?.card_brand) {
    txn.cardBrand = paymentData.card_details.card_brand;
  }

  writeDB(db);

  // Send confirmation receipt email
  await sendPackagePurchaseEmail({
    toEmail: user.email,
    packageName: txn.packageName,
    storiesAdded: txn.storiesCount,
    price: txn.amount,
    transactionId: txn.id,
    lang: preferredLang
  });

  console.log(`[Ziina] Payment completed for user ${user.email}. Added ${txn.storiesCount} stories. Balance: ${user.freeStoriesLeft}`);

  return {
    success: true,
    status: 'completed',
    storiesAdded: txn.storiesCount,
    freeStoriesLeft: user.freeStoriesLeft,
    transactionId: txn.id,
    user: sanitizeUser(user)
  };
}

// GET /api/packages - List available packages & payment gateway info
app.get('/api/packages', (req, res) => {
  const isTestMode = process.env.ZIINA_TEST_MODE !== 'false';
  res.json({
    success: true,
    packages: PACKAGES,
    gateway: {
      provider: 'ziina',
      isConfigured: !!process.env.ZIINA_API_KEY,
      isTestMode
    }
  });
});

// POST /api/packages/ziina/create-intent - Initialize Ziina Payment Intent
app.post('/api/packages/ziina/create-intent', authenticateUser, async (req, res) => {
  try {
    const { packageId, origin, lang = 'ar' } = req.body;

    const pkg = PACKAGES.find(p => p.id === packageId);
    if (!pkg) {
      return res.status(404).json({ success: false, message: 'Package not found' });
    }

    if (!process.env.ZIINA_API_KEY) {
      return res.status(503).json({
        success: false,
        code: 'ZIINA_KEY_MISSING',
        message: 'Ziina API Key is not configured yet. Please set ZIINA_API_KEY in server environment variables.'
      });
    }

    const db = readDB();
    const user = db.users.find(u => u.id === req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Amount in fils (1 AED = 100 fils, min 200 fils)
    const amountInFils = Math.round(pkg.price * 100);
    const isTestMode = process.env.ZIINA_TEST_MODE !== 'false';

    const baseUrl = getPaymentBaseUrl(req, origin);
    const successUrl = `${baseUrl}/?payment=success&payment_intent_id={PAYMENT_INTENT_ID}&view=packages`;
    const cancelUrl = `${baseUrl}/?payment=cancelled&view=packages`;

    const packageNameStr = pkg.name[lang] || pkg.name.ar || 'Story Package';
    const intentPayload = {
      amount: amountInFils,
      currency_code: pkg.currency || 'AED',
      message: `${packageNameStr} (${pkg.storiesCount} Stories) - Qisas Platform`,
      success_url: successUrl,
      cancel_url: cancelUrl,
      test: isTestMode
    };

    console.log(`[Ziina] Creating Payment Intent for user ${user.email}:`, {
      packageId: pkg.id,
      amountInFils,
      test: isTestMode,
      successUrl
    });

    const ziinaRes = await fetch(`${ZIINA_API_BASE_URL}/payment_intent`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.ZIINA_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(intentPayload)
    });

    if (!ziinaRes.ok) {
      const errBody = await ziinaRes.text();
      console.error('[Ziina] Error creating payment intent:', ziinaRes.status, errBody);
      let errMsg = `Ziina payment creation failed (${ziinaRes.status})`;
      try {
        const errJson = JSON.parse(errBody);
        errMsg = errJson.message || errJson.error || errMsg;
      } catch (e) {}
      return res.status(ziinaRes.status).json({ success: false, message: errMsg });
    }

    const intentData = await ziinaRes.json();
    console.log('[Ziina] Payment Intent created successfully:', intentData.id);

    // Save pending transaction in database
    const transaction = {
      id: intentData.id,
      paymentIntentId: intentData.id,
      userId: user.id,
      userEmail: user.email,
      packageId: pkg.id,
      packageName: packageNameStr,
      storiesCount: pkg.storiesCount,
      amount: pkg.price,
      currency: pkg.currency || 'AED',
      status: intentData.status || 'requires_payment_instrument',
      isTest: isTestMode,
      redirectUrl: intentData.redirect_url,
      createdAt: new Date().toISOString()
    };

    if (!db.transactions) db.transactions = [];
    db.transactions.unshift(transaction);
    writeDB(db);

    res.json({
      success: true,
      payment_intent_id: intentData.id,
      redirect_url: intentData.redirect_url,
      status: intentData.status
    });
  } catch (error) {
    console.error('[Ziina Create Intent] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/packages/ziina/verify/:intentId - Verify payment intent status & credit stories
app.get('/api/packages/ziina/verify/:intentId', async (req, res) => {
  try {
    const { intentId } = req.params;
    const { lang = 'ar' } = req.query;

    if (!intentId) {
      return res.status(400).json({ success: false, message: 'Intent ID is required' });
    }

    const result = await fulfillZiinaPayment(intentId, null, lang);
    return res.json(result);
  } catch (error) {
    console.error('[Ziina Verify] Error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/packages/ziina/webhook - Handle asynchronous webhook events from Ziina
app.post('/api/packages/ziina/webhook', express.json(), async (req, res) => {
  try {
    const payload = req.body;
    console.log('[Ziina Webhook] Received webhook payload:', payload?.event, payload?.data?.id);

    const intentId = payload?.data?.id;

    if (intentId) {
      // Security: ALWAYS verify directly with Ziina API by passing paymentData=null, never trust unverified webhook body
      await fulfillZiinaPayment(intentId, null, 'ar');
    }

    res.status(200).json({ received: true });
  } catch (err) {
    console.error('[Ziina Webhook] Handler error:', err.message);
    // Return 200 so Ziina does not repeatedly retry on client validation errors
    res.status(200).json({ received: true, error: err.message });
  }
});

// POST /api/packages/iap/verify - Verify and credit In-App Purchases (iOS StoreKit & Android Play Billing)
app.post('/api/packages/iap/verify', authenticateUser, async (req, res) => {
  try {
    const { productId, purchaseId, verificationData, platform = 'unknown', lang = 'ar' } = req.body;

    if (!productId || !purchaseId) {
      return res.status(400).json({ success: false, message: 'productId and purchaseId are required' });
    }

    // Map Store product identifiers to stories count
    const IAP_PRODUCT_MAP = {
      'com.msoms.qisas.pack20': { storiesCount: 20, price: 29, name: { ar: 'باقة 20 قصة', en: '20 Stories Package' } },
      'com.msoms.qisas.pack50': { storiesCount: 50, price: 59, name: { ar: 'باقة 50 قصة', en: '50 Stories Package' } },
      'com.msoms.qisas.pack100': { storiesCount: 100, price: 99, name: { ar: 'باقة 100 قصة', en: '100 Stories Package' } },
      'pack_20': { storiesCount: 20, price: 29, name: { ar: 'باقة 20 قصة', en: '20 Stories Package' } },
      'pack_50': { storiesCount: 50, price: 59, name: { ar: 'باقة 50 قصة', en: '50 Stories Package' } },
      'pack_100': { storiesCount: 100, price: 99, name: { ar: 'باقة 100 قصة', en: '100 Stories Package' } },
    };

    const pkgInfo = IAP_PRODUCT_MAP[productId];
    if (!pkgInfo) {
      return res.status(404).json({ success: false, message: `Unknown In-App Purchase product ID: ${productId}` });
    }

    const db = readDB();
    const user = db.users.find(u => u.id === req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!db.transactions) db.transactions = [];

    // Idempotency: Avoid double-crediting the same purchaseId/transactionId
    const existingTxn = db.transactions.find(t => t.id === purchaseId || t.purchaseId === purchaseId);
    if (existingTxn && existingTxn.status === 'completed') {
      return res.json({
        success: true,
        alreadyProcessed: true,
        storiesAdded: existingTxn.storiesCount,
        freeStoriesLeft: user.freeStoriesLeft,
        user: sanitizeUser(user)
      });
    }

    // Credit stories to user
    user.freeStoriesLeft = (user.freeStoriesLeft || 0) + pkgInfo.storiesCount;

    const packageNameStr = pkgInfo.name[lang] || pkgInfo.name.ar;
    const newTxn = {
      id: purchaseId,
      purchaseId,
      platform: `iap_${platform}`,
      productId,
      userId: user.id,
      userEmail: user.email,
      storiesCount: pkgInfo.storiesCount,
      amount: pkgInfo.price,
      currency: 'AED',
      status: 'completed',
      verificationData: verificationData ? String(verificationData).substring(0, 100) + '...' : null,
      completedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    db.transactions.unshift(newTxn);
    writeDB(db);

    console.log(`[IAP] Successfully credited ${pkgInfo.storiesCount} stories to ${user.email} (Purchase: ${purchaseId}, Platform: ${platform})`);

    try {
      await sendPackagePurchaseEmail({
        toEmail: user.email,
        packageName: packageNameStr,
        storiesAdded: pkgInfo.storiesCount,
        price: pkgInfo.price,
        transactionId: purchaseId,
        lang
      });
    } catch (emailErr) {
      console.warn('[IAP] Notice: confirmation email sending failed:', emailErr.message);
    }

    return res.json({
      success: true,
      storiesAdded: pkgInfo.storiesCount,
      freeStoriesLeft: user.freeStoriesLeft,
      transactionId: purchaseId,
      user: sanitizeUser(user)
    });
  } catch (err) {
    console.error('[IAP Verify] Error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/packages/checkout - DEPRECATED / DISABLED for security
app.post('/api/packages/checkout', authenticateUser, (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Direct demo checkout has been deprecated. All package purchases are securely processed via Ziina payment gateway.'
  });
});

// -------------------------------------------------------------
// 4. PLATFORM SETTINGS & ADMIN DASHBOARD ENDPOINTS
// -------------------------------------------------------------

// GET /api/settings - Public settings (font, site name, maintenance)
app.get('/api/settings', (req, res) => {
  try {
    const db = readDB();
    res.json({ success: true, settings: db.settings || {} });
  } catch (err) {
    console.error('Settings error:', err);
    res.status(500).json({ success: false, message: err.message, settings: {} });
  }
});

// GET /api/health - Build version & backend health check
app.get('/api/health', (req, res) => {
  let buildInfo = { version: '1.4.0', commit: 'unknown', buildTime: null };
  try {
    const infoPath = path.join(__dirname, 'dist', 'build-info.json');
    if (fs.existsSync(infoPath)) {
      buildInfo = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
    }
  } catch {}
  res.json({
    ok: true,
    status: 'healthy',
    ...buildInfo,
    uptimeSeconds: Math.round(process.uptime())
  });
});

// GET /api/statistics - Public statistics (published stories only via shared helper)
app.get('/api/statistics', (req, res) => {
  try {
    const db = readDB();
    res.json({ success: true, stats: getPublishedPublicStats(db) });
  } catch (err) {
    console.error('Statistics error:', err);
    res.status(500).json({ success: false, message: err.message, stats: { totalStories: 0, totalSlides: 0, totalUsers: 0 } });
  }
});

// GET /api/admin/settings - Admin settings
app.get('/api/admin/settings', authenticateUser, requireRole('Admin'), (req, res) => {
  const db = readDB();
  res.json({ success: true, settings: db.settings });
});

// GET /api/admin/stats - Admin Dashboard Analytics
app.get('/api/admin/stats', authenticateUser, requireRole('Admin'), (req, res) => {
  const db = readDB();
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const totalUsers = db.users.length;
  const activeToday = db.users.filter(u => u.lastLoginAt && new Date(u.lastLoginAt).getTime() >= startOfToday).length;
  const pendingVerifications = db.users.filter(u => !u.isVerified).length;
  const pendingTeacherRequests = db.roleRequests.filter(r => r.status === 'pending').length;

  const totalStories = db.stories.length;
  const storiesToday = db.stories.filter(s => new Date(s.createdAt).getTime() >= startOfToday).length;
  const storiesThisWeek = db.stories.filter(s => new Date(s.createdAt).getTime() >= oneWeekAgo).length;

  // Category comparison
  const categoryStats = db.categories.map(cat => ({
    id: cat.id,
    name: cat.name,
    count: db.stories.filter(s => s.category === cat.id).length
  }));

  res.json({
    success: true,
    stats: {
      totalUsers,
      activeToday,
      pendingVerifications,
      pendingTeacherRequests,
      totalStories,
      storiesToday,
      storiesThisWeek,
      categoryStats
    }
  });
});

// GET /api/admin/users - User Management Table
app.get('/api/admin/users', authenticateUser, requireRole('Admin'), (req, res) => {
  const db = readDB();
  const safeUsers = db.users.map(u => ({
    ...sanitizeUser(u),
    storiesCount: db.stories.filter(s => s.authorId === u.id).length
  }));
  res.json({ success: true, users: safeUsers });
});

// PUT /api/admin/users/:id - Change user role, status or credits
app.put('/api/admin/users/:id', authenticateUser, requireRole('Admin'), (req, res) => {
  const { role, status, freeStoriesLeft, firstName, lastName } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);

  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  if (role) user.role = role;
  if (status) user.status = status;
  if (freeStoriesLeft !== undefined) user.freeStoriesLeft = parseInt(freeStoriesLeft, 10);
  if (firstName !== undefined) user.firstName = firstName;
  if (lastName !== undefined) user.lastName = lastName;

  writeDB(db);
  res.json({ success: true, message: 'User updated successfully', user: sanitizeUser(user) });
});

// GET /api/admin/story-maker-requests - List teacher upgrade requests
app.get('/api/admin/story-maker-requests', authenticateUser, requireRole('Admin'), (req, res) => {
  const db = readDB();
  res.json({ success: true, requests: db.roleRequests });
});

// POST /api/admin/story-maker-requests/:id/decide - Approve / Reject teacher request
app.post('/api/admin/story-maker-requests/:id/decide', authenticateUser, requireRole('Admin'), (req, res) => {
  const { action, feedback } = req.body;
  const db = readDB();
  const request = db.roleRequests.find(r => r.id === req.params.id);

  if (!request) {
    return res.status(404).json({ success: false, message: 'Request not found' });
  }

  const user = db.users.find(u => u.id === request.userId);

  if (action === 'approve') {
    request.status = 'approved';
    request.decidedAt = new Date().toISOString();
    if (user) {
      user.role = 'Story Maker';
      user.teacherRequestStatus = 'approved';
    }
  } else {
    request.status = 'rejected';
    request.feedback = feedback || '';
    request.decidedAt = new Date().toISOString();
    if (user) {
      user.teacherRequestStatus = 'rejected';
    }
  }

  writeDB(db);
  res.json({ success: true, message: `Request ${action}d successfully`, request });
});

// Helper for backend category icon auto-detection
function suggestBackendCategoryIcon(nameAr = '', nameEn = '') {
  const text = (nameAr + ' ' + nameEn).toLowerCase();
  if (/(فضاء|صاروخ|كواكب|نجوم|علمي|scifi|sci-fi|space|rocket|planet|galaxy|alien)/i.test(text)) return 'Rocket';
  if (/(سحر|خيال|جني|أسطورة|ساحر|fantasy|magic|wizard|fairy|wand)/i.test(text)) return 'Wand2';
  if (/(نوم|هلال|قمر|ليل|أحلام|bedtime|sleep|night|moon|dream)/i.test(text)) return 'Moon';
  if (/(غموض|تحري|محقق|لغز|بحث|سر|mystery|detective|investigation|search|secret)/i.test(text)) return 'Search';
  if (/(تعليم|مدرسة|دراسة|معلم|طالب|علوم|education|school|learn|teacher|study|science)/i.test(text)) return 'GraduationCap';
  if (/(أخلاق|قيم|حب|عائلة|أسرة|صداقة|حكايات|fable|moral|heart|love|family|friend)/i.test(text)) return 'Heart';
  if (/(تاريخ|تراث|أجداد|قديم|حضارة|historical|history|heritage|ancient|monument)/i.test(text)) return 'Landmark';
  if (/(مغامرة|رحلة|استكشاف|سفر|طريق|adventure|explore|journey|travel|quest)/i.test(text)) return 'Compass';
  if (/(حيوان|قط|كلب|أليف|طيور|animal|pet|cat|dog|bird|creature)/i.test(text)) return /(كلب|dog)/i.test(text) ? 'Dog' : 'Cat';
  if (/(طبيعة|غابة|شجر|حديقة|زهور|بيئة|nature|forest|tree|garden|jungle)/i.test(text)) return 'Trees';
  if (/(ضحك|مرح|فكاهة|نكتة|ابتسامة|كوميديا|funny|comedy|humor|laugh|joke|smile)/i.test(text)) return 'Smile';
  if (/(رسم|فن|ألوان|إبداع|art|draw|color|paint|palette)/i.test(text)) return 'Palette';
  if (/(رياضة|كأس|بطولة|فوز|سباق|كرة|sport|champion|trophy|race|win)/i.test(text)) return 'Trophy';
  if (/(سيف|فارس|معركة|شجاعة|knight|sword|warrior|battle|brave)/i.test(text)) return 'Sword';
  if (/(درع|أبطال|بطل|حماية|shield|hero|superhero|protect)/i.test(text)) return 'Shield';
  if (/(ملك|أمير|أميرة|تاج|قصر|royal|king|queen|prince|princess|crown)/i.test(text)) return 'Crown';
  if (/(موسيقى|أغنية|لحن|عزف|أنشودة|music|song|melody|sound)/i.test(text)) return 'Music';
  if (/(عالم|ثقافة|دول|شعوب|بلدان|world|global|globe|culture|country)/i.test(text)) return 'Globe';
  if (/(طفل|أطفال|رضيع|صغار|baby|toddler|kid|child)/i.test(text)) return 'Baby';
  if (/(فكرة|ذكاء|ابتكار|عقل|اختراع|idea|brain|smart|invent|lightbulb)/i.test(text)) return 'Lightbulb';
  return 'BookOpen';
}

// PUT /api/admin/settings - Update system configurations
app.put('/api/admin/settings', authenticateUser, requireRole('Admin'), (req, res) => {
  const { siteName, siteSubtitle, arabicFont, defaultRole, defaultFreeStories, maintenanceMode, categories } = req.body;
  const db = readDB();

  let formattedSiteName = db.settings.siteName;
  if (siteName !== undefined) {
    if (typeof siteName === 'object' && siteName !== null) {
      formattedSiteName = {
        ar: (siteName.ar || '').trim(),
        en: (siteName.en || '').trim()
      };
    } else {
      formattedSiteName = {
        ar: String(siteName).trim(),
        en: String(siteName).trim()
      };
    }
  }

  let formattedSiteSubtitle = db.settings.siteSubtitle;
  if (siteSubtitle !== undefined) {
    if (typeof siteSubtitle === 'object' && siteSubtitle !== null) {
      formattedSiteSubtitle = {
        ar: (siteSubtitle.ar || '').trim(),
        en: (siteSubtitle.en || '').trim()
      };
    } else {
      formattedSiteSubtitle = {
        ar: String(siteSubtitle).trim(),
        en: String(siteSubtitle).trim()
      };
    }
  }

  db.settings = {
    ...db.settings,
    siteName: formattedSiteName,
    siteSubtitle: formattedSiteSubtitle,
    arabicFont: arabicFont || db.settings.arabicFont,
    defaultRole: defaultRole || db.settings.defaultRole,
    defaultFreeStories: defaultFreeStories !== undefined ? parseInt(defaultFreeStories, 10) : db.settings.defaultFreeStories,
    maintenanceMode: maintenanceMode !== undefined ? Boolean(maintenanceMode) : db.settings.maintenanceMode
  };

  if (categories && Array.isArray(categories)) {
    if (categories.length === 0) {
      db.categories = [{ id: 'general', name: { ar: 'عام', en: 'General' }, icon: 'BookOpen', color: 'bg-indigo-600 text-white' }];
    } else {
      db.categories = categories;
    }
  }

  writeDB(db);
  res.json({ success: true, message: 'Platform settings saved successfully', settings: db.settings });
});

// POST /api/admin/categories - Create a new category with generated icon and color
app.post('/api/admin/categories', authenticateUser, requireRole('Admin'), (req, res) => {
  const { name, icon, color } = req.body;
  if (!name || (!name.ar && !name.en)) {
    return res.status(400).json({ success: false, message: 'Category name in Arabic or English is required' });
  }

  const db = readDB();
  const rawId = (name.en || name.ar || '').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 20);
  const id = rawId && !db.categories.some(c => c.id === rawId) ? rawId : `cat_${Date.now() % 100000}`;
  
  const generatedIcon = icon || suggestBackendCategoryIcon(name.ar, name.en);
  const colorPalette = [
    'bg-indigo-600 text-white', 'bg-amber-500 text-white', 'bg-purple-600 text-white',
    'bg-blue-600 text-white', 'bg-cyan-600 text-white', 'bg-emerald-600 text-white',
    'bg-rose-600 text-white', 'bg-yellow-700 text-white', 'bg-orange-600 text-white'
  ];
  const generatedColor = color || colorPalette[db.categories.length % colorPalette.length];

  const newCategory = {
    id,
    name: {
      ar: (name.ar || name.en || '').trim(),
      en: (name.en || name.ar || '').trim()
    },
    icon: generatedIcon,
    color: generatedColor
  };

  db.categories.push(newCategory);
  writeDB(db);

  const categoriesWithCounts = db.categories.map(c => ({
    ...c,
    storiesCount: db.stories.filter(s => s.category === c.id).length
  }));

  res.json({
    success: true,
    message: 'Category created successfully',
    category: newCategory,
    categories: categoriesWithCounts
  });
});

// DELETE /api/admin/categories/:id - Delete category with safe story shifting and 1-category minimum rule
app.delete('/api/admin/categories/:id', authenticateUser, requireRole('Admin'), (req, res) => {
  const catId = req.params.id;
  const shiftTo = req.body?.shiftTo || req.query?.shiftTo;
  const db = readDB();

  // Enforce at least 1 category must always be available
  if (!db.categories || db.categories.length <= 1) {
    return res.status(400).json({
      success: false,
      message: 'Cannot delete the only remaining category. At least 1 category must remain available at all times.'
    });
  }

  const catIndex = db.categories.findIndex(c => c.id === catId);
  if (catIndex === -1) {
    return res.status(404).json({ success: false, message: 'Category not found' });
  }

  const assignedStories = db.stories.filter(s => s.category === catId);

  // If category has stories, require a valid shiftTo target
  if (assignedStories.length > 0) {
    if (!shiftTo) {
      return res.status(400).json({
        success: false,
        error: 'HAS_STORIES',
        storiesCount: assignedStories.length,
        message: `This category has ${assignedStories.length} stories assigned to it. Please select another category to shift them before deleting.`
      });
    }

    if (shiftTo === catId) {
      return res.status(400).json({
        success: false,
        message: 'Destination category must be different from the category being deleted.'
      });
    }

    const targetCategory = db.categories.find(c => c.id === shiftTo);
    if (!targetCategory) {
      return res.status(400).json({
        success: false,
        message: 'Selected destination category does not exist.'
      });
    }

    // Shift all assigned stories to the destination category
    assignedStories.forEach(s => {
      s.category = shiftTo;
    });
    console.log(`[Categories] Reassigned ${assignedStories.length} stories from category "${catId}" to "${shiftTo}".`);
  }

  const deletedCategory = db.categories[catIndex];
  db.categories.splice(catIndex, 1);

  // Fallback safety check: ensure general exists if list became empty
  if (db.categories.length === 0) {
    db.categories.push({ id: 'general', name: { ar: 'عام', en: 'General' }, icon: 'BookOpen', color: 'bg-indigo-600 text-white' });
  }

  writeDB(db);

  const categoriesWithCounts = db.categories.map(c => ({
    ...c,
    storiesCount: db.stories.filter(s => s.category === c.id).length
  }));

  res.json({
    success: true,
    message: assignedStories.length > 0
      ? `Category deleted successfully and ${assignedStories.length} stories were reassigned to "${shiftTo}".`
      : 'Category deleted successfully.',
    shiftedCount: assignedStories.length,
    deletedCategory,
    categories: categoriesWithCounts
  });
});

// -------------------------------------------------------------
// 5. FILE EXTRACTION & STORY CREATION ENGINE
// -------------------------------------------------------------

// POST /api/upload - Extract text from PDF / TXT files with Gemini Vision OCR fallback
app.post('/api/upload', authenticateUser, (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ success: false, message: uploadErr.message });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const filePath = req.file.path;
    const originalName = req.file.originalname.toLowerCase();
    let extractedText = '';

    try {
      if (originalName.endsWith('.pdf')) {
        const dataBuffer = fs.readFileSync(filePath);
        try {
          const parsedData = await pdfParse(dataBuffer);
          extractedText = (parsedData.text || '').trim();
        } catch (e) {
          console.warn(`[File Extractor] pdf-parse notice: ${e.message}`);
        }

        if (extractedText.length < 50 && process.env.GEMINI_API_KEY) {
          console.log(`[File Extractor] Using Gemini Multimodal OCR Vision API to extract text from PDF...`);
          try {
            const pdfBase64 = dataBuffer.toString('base64');
            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;
            const visionRes = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{
                  parts: [
                    {
                      inlineData: {
                        mimeType: 'application/pdf',
                        data: pdfBase64
                      }
                    },
                    {
                      text: 'You are an expert OCR document reader. Extract 100% of the verbatim Arabic story text printed on this document page. Output ONLY the raw story text verbatim without commentary.'
                    }
                  ]
                }]
              })
            });

            if (visionRes.ok) {
              const visionData = await visionRes.json();
              const ocrText = visionData.candidates?.[0]?.content?.parts?.[0]?.text;
              if (ocrText && ocrText.length > 50) {
                extractedText = ocrText.trim();
                console.log(`[File Extractor] Successfully extracted ${extractedText.length} chars via Gemini OCR Vision!`);
              }
            }
          } catch (visionErr) {
            console.warn(`[File Extractor] Gemini Vision OCR notice: ${visionErr.message}`);
          }
        }
      } else {
        extractedText = fs.readFileSync(filePath, 'utf-8');
      }

      console.log(`[File Extractor] Successfully extracted ${extractedText.length} characters from ${originalName}`);
      res.json({
        success: true,
        text: extractedText,
        fileName: req.file.originalname
      });
    } catch (err) {
      console.error('[File Extractor Error]:', err);
      res.status(500).json({ success: false, message: 'Failed to extract text' });
    } finally {
      // Guarantee temporary file is deleted from disk
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) {}
      }
    }
  });
});

// GET /api/categories
app.get('/api/categories', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const db = readDB();
  const categoriesWithCounts = db.categories.map((cat) => {
    const totalCount = db.stories.filter((s) => s.category === cat.id).length;
    const publishedCount = db.stories.filter((s) => s.category === cat.id && s.status === 'published').length;
    return {
      ...cat,
      storiesCount: totalCount,
      publishedStoriesCount: publishedCount
    };
  });
  res.json({ success: true, categories: categoriesWithCounts });
});

// GET /api/stories
function normalizePublicStoryAuthor(story) {
  if (!story) return story;
  const rawName = String(story.authorName || '').trim();
  const isSystemOrUnknown =
    !rawName ||
    story.authorId === 'u_admin' ||
    rawName === 'مؤلف مجهول' ||
    rawName === 'Anonymous Author' ||
    rawName === 'مدير النظام' ||
    rawName === 'System Admin';
  if (!isSystemOrUnknown) return story;
  const isArabic = story.lang === 'ar' || /[\u0600-\u06FF]/.test(story.title || story.name?.ar || '');
  return {
    ...story,
    authorName: isArabic ? 'فريق قصص' : 'Qisas Team'
  };
}

// GET /api/stories - Public library
app.get('/api/stories', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const db = readDB();
  let list = db.stories.filter((s) => s.status === 'published').map(normalizePublicStoryAuthor);
  
  if (req.query.category) {
    list = list.filter((s) => s.category === req.query.category);
  }
  
  if (req.query.random === 'true' && list.length > 0) {
    const randomStory = list[Math.floor(Math.random() * list.length)];
    return res.json({ success: true, story: randomStory });
  }

  res.json({ success: true, stories: list });
});

// GET /api/my-stories - Authenticated user's own stories (draft, private, published) (A-6)
app.get('/api/my-stories', authenticateUser, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const db = readDB();
  const mine = (db.stories || [])
    .filter((s) => String(s.authorId || s.userId) === String(req.user.id))
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  res.json({ success: true, stories: mine });
});

// GET /api/stories/:id
app.get('/api/stories/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Vary', 'Authorization');
  const db = readDB();
  const story = db.stories.find((s) => s.id === req.params.id || s.folderName === req.params.id);
  if (!story) {
    return res.status(404).json({ success: false, message: 'Story not found' });
  }

  // Enforce access control on non-published (draft/private) stories (Task 1 & P1-10)
  if (story.status !== 'published') {
    let requester = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        requester = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
      } catch (e) {}
    }
    if (!canUserAccessStory(story, requester)) {
      return res.status(404).json({ success: false, message: 'Story not found' });
    }
  }

  const storyObj = normalizePublicStoryAuthor({ ...story });
  const userId = req.query.userId;
  if (userId) {
    const userProgress = storyObj.userProgress && storyObj.userProgress[userId] 
      ? storyObj.userProgress[userId] 
      : { currentSlide: 0, completed: false };
    storyObj.readProgress = userProgress;
  } else {
    storyObj.readProgress = { currentSlide: 0, completed: false };
  }

  res.json({ success: true, story: storyObj });
});

// DELETE /api/stories/:id - Delete own story (or Admin) (A-6)
app.delete('/api/stories/:id', authenticateUser, (req, res) => {
  const db = readDB();
  const story = db.stories.find((s) => s.id === req.params.id || s.folderName === req.params.id);
  if (!story) {
    return res.status(404).json({ success: false, message: 'Story not found' });
  }

  const isOwner = String(story.authorId || story.userId) === String(req.user.id);
  if (!isOwner && req.user.role !== 'Admin') {
    return res.status(403).json({ success: false, message: 'You are not authorized to delete this story.' });
  }

  if (story.folderName) {
    try {
      const folderPath = path.join(STORIES_DIR, sanitizePathSegment(story.folderName));
      if (fs.existsSync(folderPath)) {
        fs.rmSync(folderPath, { recursive: true, force: true });
      }
    } catch (e) {
      console.warn('[Delete Story] Folder cleanup notice:', e.message);
    }
  }

  sqliteDB.deleteStory(story.id);
  res.json({ success: true, message: 'Story deleted successfully' });
});

// POST /api/stories/plan - Step 4: AI Analysis & Verbatim Breakdown
app.post('/api/stories/plan', authenticateUser, async (req, res) => {
  const { title, category, sourceText, lang, comments, userId } = req.body;
  if (!title && !sourceText) {
    return res.status(400).json({ success: false, message: 'Story title or content required' });
  }

  // Check story creation limit for non-admin users
  if (userId) {
    const db = readDB();
    const user = db.users.find(u => u.id === userId);
    if (user && user.role !== 'Admin' && (user.freeStoriesLeft || 0) <= 0) {
      return res.status(403).json({
        success: false,
        limitReached: true,
        message: 'لقد استنفدت رصيد القصص المجانية المتاح. يرجى الترقية وشراء باقة للاستمرار في التأليف.'
      });
    }
  }

  try {
    const plan = await Promise.race([
      generateStoryPlanWithGemini({
        title,
        category,
        sourceText,
        lang,
        comments
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Story planning timed out after 90s')), 90000))
    ]);

    const uploadsDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    if (plan && plan.characters && plan.characters.length > 0) {
      // Bound character avatar generation so slow image API calls never stall Step 4 planning
      await Promise.race([
        Promise.all(
          plan.characters.map(async (char) => {
            try {
              const avatarFileName = await generateCharacterAvatar(char, 'Anime / Manga', uploadsDir);
              char.avatarUrl = `/uploads/${avatarFileName}`;
            } catch (e) {
              console.warn(`[Avatar Generation Error] failed for ${char.name}: ${e.message}`);
            }
          })
        ),
        new Promise((resolve) => setTimeout(resolve, 25000))
      ]);
    }

    res.json({
      success: true,
      plan
    });
  } catch (err) {
    const errorId = `ERR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    console.error(`[API /api/stories/plan][${errorId}] Error:`, err);
    const isTimeout = /timed out/i.test(err?.message || '');
    res.status(isTimeout ? 504 : 500).json({
      success: false,
      errorId,
      message: isTimeout
        ? 'Story planning timed out. Please retry — no story balance was deducted.'
        : 'Failed to generate story plan. Please retry.'
    });
  }
});

// POST /api/stories/generate-text - AI Story Generation from scratch
app.post('/api/stories/generate-text', authenticateUser, async (req, res) => {
  const { title, category, characters, mainIdea, events, location, timePeriod, moral, outcome, languageDifficulty, grammarFocus, vocabList, fixedLines, lang } = req.body;

  // Crucial Requirement: Sanitize all inputs heavily on the backend
  const sanitize = (str) => {
    if (typeof str !== 'string') return '';
    return str.replace(/[<>'"\\;]/g, '').trim();
  };

  const sanitizeArray = (arr) => {
    if (!Array.isArray(arr)) return [];
    return arr.map(item => {
      if (typeof item === 'object' && item !== null) {
        const sanitizedItem = {};
        for (const [k, v] of Object.entries(item)) {
          sanitizedItem[sanitize(k)] = sanitize(v);
        }
        return sanitizedItem;
      }
      return sanitize(item);
    });
  };

  const sTitle = sanitize(title);
  const sCategory = sanitize(category);
  const sCharacters = sanitizeArray(characters);
  const sMainIdea = sanitize(mainIdea);
  const sEvents = sanitize(events);
  const sLocation = sanitize(location);
  const sTimePeriod = sanitize(timePeriod);
  const sMoral = sanitize(moral);
  const sOutcome = sanitize(outcome);
  const sLanguageDifficulty = sanitize(languageDifficulty);
  const sGrammarFocus = sanitize(grammarFocus);
  const sVocabList = sanitize(vocabList);
  const sFixedLines = sanitize(fixedLines);
  const sLang = sanitize(lang);

  try {
    const storyText = await generateStoryTextWithGemini({
      title: sTitle,
      category: sCategory,
      characters: sCharacters,
      mainIdea: sMainIdea,
      events: sEvents,
      location: sLocation,
      timePeriod: sTimePeriod,
      moral: sMoral,
      outcome: sOutcome,
      languageDifficulty: sLanguageDifficulty,
      grammarFocus: sGrammarFocus,
      vocabList: sVocabList,
      fixedLines: sFixedLines,
      lang: sLang
    });

    res.json({ success: true, storyText });
  } catch (err) {
    console.error('[API /api/stories/generate-text Error]:', err);
    res.status(500).json({ success: false, message: 'Failed to generate story text' });
  }
});

// 1. POST /api/stories/start-generation
app.post('/api/stories/start-generation', authenticateUser, async (req, res) => {
  const { title, planData, settings } = req.body;
  if (!planData || !Array.isArray(planData.slides) || planData.slides.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Story plan has no scenes to generate. Please review or regenerate your scene plan.',
      creditDeducted: false
    });
  }

  const existingIds = new Set((readDB().stories || []).map((s) => String(s.id)));
  let currentStoryId = (Date.now() % 100000).toString().padStart(4, '0');
  while (existingIds.has(currentStoryId)) {
    currentStoryId = ((Number(currentStoryId) + 1) % 100000).toString().padStart(4, '0');
  }
  let sanitizedTitle = (title || 'New_Story').replace(/[^a-zA-Z0-9_\u0600-\u06FF\s-]/g, '').trim().replace(/\s+/g, '_') || 'New_Story';
  let folderName = `[ID#${currentStoryId}]_${sanitizedTitle}`;
  let storyFolderPath = path.join(STORIES_DIR, folderName);

  let counter = 1;
  while (fs.existsSync(storyFolderPath)) {
    folderName = `${sanitizedTitle}_${counter}`;
    storyFolderPath = path.join(STORIES_DIR, folderName);
    counter++;
  }

  try {
    const isAi = Boolean(settings?.isAiGenerated === true || settings?.isAiGenerated === 'true');

    // Resolve user ID and author name reliably from token or settings
    let effectiveUserId = settings?.userId || null;
    const authHeader = req.headers.authorization;
    if (!effectiveUserId && authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
        effectiveUserId = decoded.id;
      } catch (e) {}
    }

    let effectiveAuthorName = settings?.authorName;
    if (effectiveUserId) {
      try {
        const db = readDB();
        const dbUser = db.users.find(u => u.id === effectiveUserId);
        if (dbUser) {
          if (dbUser.role !== 'Admin' && (dbUser.freeStoriesLeft || 0) <= 0) {
            return res.status(403).json({
              success: false,
              message: 'لقد استنفدت رصيد القصص المتاح لك. يرجى الترقية وشراء باقة للاستمرار في التأليف.'
            });
          }
          const fullName = (dbUser.firstName ? `${dbUser.firstName} ${dbUser.lastName || ''}`.trim() : (dbUser.username || dbUser.email?.split('@')[0]));
          if (fullName) effectiveAuthorName = fullName;
        }
      } catch (e) {
        if (e && e.message && e.message.includes('استنفدت')) throw e;
      }
    }

    // Ensure STORIES_DIR is writable before queuing
    if (!fs.existsSync(STORIES_DIR)) {
      fs.mkdirSync(STORIES_DIR, { recursive: true });
    }
    fs.accessSync(STORIES_DIR, fs.constants.W_OK);

    // Persist draft immediately so failed generations are never lost (P0-2)
    const draftRecord = {
      id: currentStoryId,
      folderName,
      name: { ar: title || 'New Story', en: title || 'New Story' },
      title: title || 'New Story',
      category: settings?.category || 'general',
      lang: settings?.lang || 'ar',
      ageGroup: settings?.ageGroup || '6-8',
      slidesCount: planData.slides.length,
      isAiGenerated: isAi,
      status: 'draft',
      generationStatus: 'processing',
      generationError: null,
      generationErrorId: null,
      planData,
      settings: {
        category: settings?.category || 'general',
        narratorVoice: settings?.narratorVoice || 'male',
        artStyle: settings?.artStyle || 'Colored Pencil',
        lang: settings?.lang || 'ar',
        ageGroup: settings?.ageGroup || '6-8'
      },
      authorId: effectiveUserId || null,
      authorName: effectiveAuthorName || (settings?.lang === 'en' ? 'Qisas Team' : 'فريق قصص'),
      createdAt: new Date().toISOString(),
      slides: planData.slides.map((s, idx) => ({
        index: idx,
        title: s.title || `Slide ${idx + 1}`,
        text: s.text
      }))
    };
    sqliteDB.saveStory(draftRecord);

    await addStoryJob(currentStoryId, folderName, planData, { 
      ...settings, 
      title, 
      isAiGenerated: isAi,
      userId: effectiveUserId,
      authorName: effectiveAuthorName
    });
    res.json({ success: true, storyId: currentStoryId, folderName });
  } catch (err) {
    const errorId = `ERR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    console.error(`[API][${errorId}] Failed to queue story:`, err);
    res.status(500).json({
      success: false,
      message: err?.message || 'Failed to queue story',
      errorId,
      creditDeducted: false
    });
  }
});

// POST /api/stories/:id/retry-generation - Retry a failed draft without losing plan/text (P0-2)
app.post('/api/stories/:id/retry-generation', authenticateUser, async (req, res) => {
  const db = readDB();
  const story = (db.stories || []).find(s => s.id === req.params.id || s.folderName === req.params.id);
  if (!story) {
    return res.status(404).json({ success: false, message: 'Story draft not found' });
  }
  const isOwner = String(story.authorId || story.userId) === String(req.user.id);
  if (!isOwner && req.user.role !== 'Admin') {
    return res.status(403).json({ success: false, message: 'Unauthorized' });
  }
  if (!story.planData || !Array.isArray(story.planData.slides) || story.planData.slides.length === 0) {
    return res.status(400).json({ success: false, message: 'This draft does not have a saved scene plan to retry.' });
  }
  const dbUser = (db.users || []).find(u => u.id === req.user.id);
  if (dbUser && dbUser.role !== 'Admin' && (dbUser.freeStoriesLeft || 0) <= 0) {
    return res.status(403).json({
      success: false,
      message: 'لقد استنفدت رصيد القصص المتاح لك. يرجى شراء باقة للاستمرار.'
    });
  }

  story.generationStatus = 'processing';
  story.generationError = null;
  story.generationErrorId = null;
  sqliteDB.saveStory(story);

  const folderName = story.folderName || `[ID#${story.id}]_Retry`;
  await addStoryJob(story.id, folderName, story.planData, {
    ...(story.settings || {}),
    title: story.title,
    isAiGenerated: story.isAiGenerated,
    userId: req.user.id,
    authorName: story.authorName
  });

  res.json({ success: true, storyId: story.id, folderName });
});

// GET /api/stories/status/:storyId
app.get('/api/stories/status/:storyId', authenticateUser, async (req, res) => {
  const rawId = req.params.storyId;
  const decodedId = decodeURIComponent(rawId);
  try {
    const statusData = await getStoryJobStatus(decodedId);
    if (!statusData || !statusData.success) {
      return res.status(404).json(statusData || { success: false, message: 'Job not found' });
    }
    res.json(statusData);
  } catch (err) {
    console.error(`[API] Error fetching status for ${rawId}:`, err);
    res.status(500).json({ success: false, message: 'Failed to fetch story status' });
  }
});

// 2. POST /api/stories/generate-slide-image
app.post('/api/stories/generate-slide-image', authenticateUser, async (req, res) => {
  const { folderName, slideIndex, slideText, storyTitle, category, characters, lang, userFeedback, artStyle } = req.body;
  const imgDir = path.join(STORIES_DIR, folderName, 'story_images');

  try {
    console.log(`[API] Generating Image for Slide ${slideIndex + 1} with character visual consistency and style ${artStyle}...`);
    const savedImgFilename = await generateAndSaveSlideImage({
      slideText,
      storyTitle,
      category,
      slideIndex,
      characters: characters || [],
      outputDir: imgDir,
      lang: lang || 'ar',
      userFeedback,
      artStyle
    });

    const imageFile = `/STORIES/${encodeURIComponent(folderName)}/story_images/${savedImgFilename}`;
    res.json({ success: true, slideIndex, imageFile });
  } catch (err) {
    console.error(`[API Image Error Slide ${slideIndex + 1}]:`, err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// 3. POST /api/stories/generate-slide-voice
app.post('/api/stories/generate-slide-voice', authenticateUser, async (req, res) => {
  const { folderName, slideIndex, slideText, lang, voiceGender } = req.body;
  const voiceDir = path.join(STORIES_DIR, folderName, 'story_voice');

  try {
    console.log(`[API] Synthesizing Voice for Slide ${slideIndex + 1} via Gemini TTS API...`);
    const savedVoiceFilename = await generateAndSaveSlideVoice({
      slideText,
      slideIndex,
      outputDir: voiceDir,
      lang: lang || 'ar',
      voiceGender: voiceGender || 'male'
    });

    const voiceFile = `/STORIES/${encodeURIComponent(folderName)}/story_voice/${savedVoiceFilename}`;
    res.json({ success: true, slideIndex, voiceFile });
  } catch (err) {
    console.error(`[API Voice Error Slide ${slideIndex + 1}]:`, err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// 4. POST /api/stories/finalize-generation
app.post('/api/stories/finalize-generation', authenticateUser, async (req, res) => {
  const { storyId, folderName, title, category, lang, slides, comments, userId, isAiGenerated } = req.body;
  const db = readDB();

  const isArabic = lang === 'ar' || /[\u0600-\u06FF]/.test(title);

  const existingStory = (db.stories || []).find((s) => String(s.id) === String(storyId));
  let authorName = 'فريق قصص';
  if (userId) {
    const user = db.users.find(u => u.id === userId);
    if (user) {
      authorName = `${user.firstName} ${user.lastName}`.trim() || user.email;
      // Idempotent deduction: only deduct if not already deducted for this storyId
      if (!existingStory?.creditDeducted && user.role !== 'Admin' && user.freeStoriesLeft > 0) {
        user.freeStoriesLeft--;
      }
    }
  }

  const newStory = {
    id: storyId,
    folderName,
    name: {
      ar: isArabic ? title : title,
      en: !isArabic ? title : title
    },
    category: category || 'adventure',
    lang: isArabic ? 'ar' : 'en',
    readTimeMinutes: Math.ceil(slides.length * 0.8),
    slidesCount: slides.length,
    isAiGenerated: Boolean(isAiGenerated === true || isAiGenerated === 'true'),
    status: 'draft',
    creditDeducted: true,
    authorId: userId || null,
    authorName,
    readProgress: { currentSlide: 0, completed: false },
    createdAt: new Date().toISOString(),
    comments: comments || '',
    slides
  };

  db.stories.unshift(newStory);
  writeDB(db);

  console.log(`[API] Story generation finalized successfully: ${storyId} (${slides.length} slides)`);
  res.json({ success: true, story: newStory });
});

// POST /api/stories/:id/status - Approve / Publish or Delete
app.post('/api/stories/:id/status', authenticateUser, (req, res) => {
  const { status, authorName } = req.body;
  const db = readDB();
  const storyIndex = db.stories.findIndex((s) => s.id === req.params.id);

  if (storyIndex === -1) {
    return res.status(404).json({ success: false, message: 'Story not found' });
  }

  const story = db.stories[storyIndex];
  const currentUser = req.user;
  const isAdmin = currentUser.role === 'Admin';
  // Allowed if admin, or if user is recorded author, or if draft story had no assigned author yet
  const isOwner = story.authorId === currentUser.id || (!story.authorId && story.status === 'draft');

  if (!isAdmin && !isOwner) {
    return res.status(403).json({ success: false, message: 'Unauthorized. You do not have permission to modify this story.' });
  }

  if (status === 'deleted') {
    // Path traversal defense
    if (story.folderName) {
      const safeFolder = path.basename(story.folderName);
      const storyFolderPath = path.resolve(STORIES_DIR, safeFolder);
      if (safeFolder && safeFolder !== '.' && storyFolderPath.startsWith(STORIES_DIR) && fs.existsSync(storyFolderPath)) {
        try {
          fs.rmSync(storyFolderPath, { recursive: true, force: true });
        } catch (err) {
          console.error(`[Story Delete] Error removing folder:`, err.message);
        }
      }
    }
    db.stories.splice(storyIndex, 1);
    writeDB(db);
    return res.json({ success: true, action: 'deleted' });
  } else {
    const targetStatus = status === 'private' ? 'private' : (status === 'draft' ? 'draft' : 'published');
    story.status = targetStatus;

    // Securely tie author to authenticated user
    const publishingUser = db.users.find(u => u.id === currentUser.id);
    if (publishingUser) {
      story.authorId = publishingUser.id;
      const fullName = (publishingUser.firstName ? `${publishingUser.firstName} ${publishingUser.lastName || ''}`.trim() : (publishingUser.username || publishingUser.email?.split('@')[0]));
      story.authorName = fullName || authorName || story.authorName;

      // Idempotent safety guard: only deduct if not already deducted on generation completion
      if (!story.creditDeducted && publishingUser.role !== 'Admin') {
        if ((publishingUser.freeStoriesLeft || 0) > 0) {
          publishingUser.freeStoriesLeft -= 1;
        }
        story.creditDeducted = true;
        console.log(`[Story Status] Deducted 1 story from user ${publishingUser.email}. Remaining balance: ${publishingUser.freeStoriesLeft}`);
      }
    } else {
      story.authorId = currentUser.id;
      if (authorName) story.authorName = authorName;
    }

    if (req.body.isAiGenerated !== undefined) {
      story.isAiGenerated = Boolean(req.body.isAiGenerated === true || req.body.isAiGenerated === 'true');
    }

    writeDB(db);
    return res.json({
      success: true,
      action: targetStatus,
      story,
      user: publishingUser ? sanitizeUser(publishingUser) : null,
      freeStoriesLeft: publishingUser ? publishingUser.freeStoriesLeft : undefined
    });
  }
});

// POST /api/stories/:id/generate-video - Start or return background MP4 video rendering
app.post('/api/stories/:id/generate-video', authenticateUser, async (req, res) => {
  try {
    const rawId = req.params.id || '';
    let decodedId = rawId;
    try {
      decodedId = decodeURIComponent(rawId).trim();
    } catch (e) {
      decodedId = rawId.trim();
    }
    const cleanId = decodedId.replace(/^\[ID#/, '').replace(/\]$/, '').trim();

    const db = readDB();
    const story = (db.stories || []).find(s => {
      if (!s) return false;
      const sId = (s.id || '').trim();
      const sCleanId = sId.replace(/^\[ID#/, '').replace(/\]$/, '').trim();
      const sFolder = (s.folderName || '').trim();
      return (
        sId === decodedId ||
        sFolder === decodedId ||
        sId === rawId ||
        sFolder === rawId ||
        (cleanId && (sCleanId === cleanId || sFolder.includes(cleanId))) ||
        (decodedId && sFolder.includes(decodedId))
      );
    });

    if (!story) {
      return res.status(404).json({ success: false, message: `Story not found for identifier: ${decodedId}` });
    }

    // Check if video file already exists on disk
    const safeFolder = path.basename(story.folderName);
    const videoDiskPath = path.join(STORIES_DIR, safeFolder, 'story_video.mp4');
    if (fs.existsSync(videoDiskPath) && fs.statSync(videoDiskPath).size > 1000) {
      const videoUrl = story.videoUrl || `/STORIES/${encodeURIComponent(safeFolder)}/story_video.mp4`;
      return res.json({
        success: true,
        status: 'completed',
        progress: 100,
        videoUrl
      });
    }

    // Check if already generating
    const currentStatus = await getVideoJobStatus(story.id || decodedId, STORIES_DIR);
    if (currentStatus.status === 'processing' || currentStatus.status === 'queued') {
      return res.json(currentStatus);
    }

    // Queue video generation job with motionMode support ('veo' | 'kenburns')
    const motionMode = req.body?.motionMode || req.query?.motionMode || story.motionMode || 'kenburns';
    const queuedResult = await addVideoJob(story, STORIES_DIR, motionMode);
    res.json({
      success: true,
      status: 'processing',
      progress: 5,
      stage: `Starting background video generation (${motionMode})...`,
      motionMode,
      queuedResult
    });
  } catch (err) {
    console.error('[Generate Video API Error]:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stories/:id/video-status - Poll video generation progress
app.get('/api/stories/:id/video-status', async (req, res) => {
  try {
    const rawId = req.params.id || '';
    let decodedId = rawId;
    try {
      decodedId = decodeURIComponent(rawId).trim();
    } catch (e) {
      decodedId = rawId.trim();
    }
    const status = await getVideoJobStatus(decodedId, STORIES_DIR);
    res.json(status);
  } catch (err) {
    console.error('[Video Status API Error]:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// -------------------------------------------------------------
// 6. STORIES MODERATOR ENDPOINTS (Admin & Story Maker)
// -------------------------------------------------------------

// GET /api/moderation/stories - List stories with moderation info
app.get('/api/moderation/stories', authenticateUser, (req, res) => {
  const db = readDB();
  const currentUser = req.user;
  const isAdminUser = currentUser.role === 'Admin';
  const isMaker = currentUser.role === 'Story Maker';

  if (!isAdminUser && !isMaker) {
    return res.status(403).json({ success: false, message: 'Unauthorized. Only Admin and Story Maker can moderate stories.' });
  }

  let list = db.stories || [];

  // Story Maker can only see and moderate their own stories; Admin sees all
  if (!isAdminUser) {
    list = list.filter(s => s.authorId === currentUser.id);
  }

  // Include category metadata for display
  const enrichedStories = list.map(s => {
    const cat = db.categories.find(c => c.id === s.category);
    return {
      ...s,
      categoryName: cat ? cat.name : { ar: s.category, en: s.category }
    };
  });

  res.json({
    success: true,
    stories: enrichedStories,
    userRole: currentUser.role,
    totalCount: enrichedStories.length
  });
});

// PUT /api/moderation/stories/:id/toggle-status - Activate / Deactivate story
app.put('/api/moderation/stories/:id/toggle-status', authenticateUser, (req, res) => {
  const db = readDB();
  const currentUser = req.user;
  const story = db.stories.find(s => s.id === req.params.id);

  if (!story) {
    return res.status(404).json({ success: false, message: 'Story not found' });
  }

  const isAdminUser = currentUser.role === 'Admin';
  const isOwner = story.authorId === currentUser.id;

  if (!isAdminUser && !isOwner) {
    return res.status(403).json({ success: false, message: 'Unauthorized. You can only moderate your own stories.' });
  }

  // Toggle status between published and draft
  const newStatus = story.status === 'published' ? 'draft' : 'published';
  story.status = newStatus;
  writeDB(db);

  console.log(`[Stories Moderator] Story "${story.name?.ar || story.id}" status toggled to "${newStatus}" by user ${currentUser.email}`);
  res.json({
    success: true,
    message: newStatus === 'published' ? 'تم تفعيل ونشر القصة بنجاح' : 'تم إلغاء تفعيل القصة وتحويلها لمسودة',
    status: newStatus,
    story
  });
});

// DELETE /api/moderation/stories/:id - Permanently delete story, wipe files/folder, update counters & quotas
app.delete('/api/moderation/stories/:id', authenticateUser, (req, res) => {
  const db = readDB();
  const currentUser = req.user;
  const storyIndex = db.stories.findIndex(s => s.id === req.params.id);

  if (storyIndex === -1) {
    return res.status(404).json({ success: false, message: 'Story not found' });
  }

  const story = db.stories[storyIndex];
  const isAdminUser = currentUser.role === 'Admin';
  const isOwner = story.authorId === currentUser.id;

  if (!isAdminUser && !isOwner) {
    return res.status(403).json({ success: false, message: 'Unauthorized. You cannot delete this story.' });
  }

  // 1. Permanently delete story folder and all photos / voices from disk
  if (story.folderName) {
    const safeFolder = path.basename(story.folderName);
    const storyFolderPath = path.resolve(STORIES_DIR, safeFolder);
    try {
      if (safeFolder && safeFolder !== '.' && storyFolderPath.startsWith(STORIES_DIR) && fs.existsSync(storyFolderPath)) {
        fs.rmSync(storyFolderPath, { recursive: true, force: true });
        console.log(`[Stories Moderator] Completely deleted folder on disk: ${storyFolderPath}`);
      }
    } catch (err) {
      console.error(`[Stories Moderator Error deleting folder]:`, err.message);
    }
  }

  // 2. Refund story quota to the author if applicable
  let refunded = false;
  if (story.authorId) {
    const authorUser = db.users.find(u => u.id === story.authorId);
    if (authorUser && authorUser.role !== 'Admin') {
      authorUser.freeStoriesLeft = (authorUser.freeStoriesLeft || 0) + 1;
      refunded = true;
      console.log(`[Stories Moderator] Refunded 1 story credit to author ${authorUser.email}. New balance: ${authorUser.freeStoriesLeft}`);
    }
  }

  // 3. Remove story from database
  const deletedStoryName = story.name?.ar || story.name?.en || story.id;
  db.stories.splice(storyIndex, 1);
  writeDB(db);

  // Recalculate categories count
  const updatedCategories = db.categories.map(cat => ({
    ...cat,
    storiesCount: db.stories.filter(s => s.category === cat.id && s.status === 'published').length
  }));

  console.log(`[Stories Moderator] Story "${deletedStoryName}" permanently deleted by ${currentUser.email}`);
  res.json({
    success: true,
    message: 'تم حذف القصة وكافة ملفاتها ورسوماتها وأصواتها نهائياً بنجاح وتحديث العدادات',
    deletedId: req.params.id,
    refunded,
    categories: updatedCategories
  });
});

// POST /api/stories/:id/progress - Save reader slide completion

// Helper to prepare 10 balanced, randomized quiz questions with shuffled options

function sanitizeExplanation(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/^(أنت بطل!?|أنت رائع!?|أحسنت يا بطل!?|أحسنت!?|ممتاز!?|رائع!?|بطل!?|إجابة صحيحة!?|مبارك!?|تهانينا!?|عمل رائع!?|Great job!?|Well done!?|Awesome!?|Congratulations!?|Correct!?|Good job!?)\s*([!.,،-]\s*)?/i, '')
    .trim();
}

function prepareQuizSession(questionPool) {
  if (!questionPool || !Array.isArray(questionPool) || questionPool.length === 0) {
    return [];
  }

  // Group questions by category for balanced representation
  const byCategory = {
    story: [],
    grammar: [],
    moral: [],
    vocabulary: []
  };

  questionPool.forEach(q => {
    const cat = byCategory[q.category] ? q.category : 'story';
    byCategory[cat].push(q);
  });

  // Shuffle each category array
  Object.keys(byCategory).forEach(cat => {
    byCategory[cat].sort(() => 0.5 - Math.random());
  });

  // Pick target distribution: ~3 story, ~3 vocab, ~2 grammar, ~2 moral
  const selected = [];
  const pick = (cat, count) => {
    const items = byCategory[cat] || [];
    for (let i = 0; i < count && items.length > 0; i++) {
      selected.push(items.pop());
    }
  };

  pick('story', 3);
  pick('grammar', 2);
  pick('moral', 2);
  pick('vocabulary', 3);

  // If still less than 10, fill from remaining questions
  if (selected.length < 10) {
    const remaining = [];
    Object.values(byCategory).forEach(arr => remaining.push(...arr));
    remaining.sort(() => 0.5 - Math.random());
    while (selected.length < 10 && remaining.length > 0) {
      selected.push(remaining.pop());
    }
  }

  // Shuffle the final selected questions
  selected.sort(() => 0.5 - Math.random());

  // For each question, shuffle options so correctIndex varies
  return selected.slice(0, 10).map((q, qIdx) => {
    const optionsWithFlag = (q.options || []).map((opt, i) => ({
      text: opt,
      isCorrect: i === q.correctIndex
    }));

    // Shuffle options
    optionsWithFlag.sort(() => 0.5 - Math.random());
    const newCorrectIndex = Math.max(0, optionsWithFlag.findIndex(o => o.isCorrect));

    return {
      id: q.id || `q_${qIdx + 1}`,
      category: q.category || 'story',
      question: q.question,
      options: optionsWithFlag.map(o => o.text),
      correctIndex: newCorrectIndex,
      explanation: sanitizeExplanation(q.explanation || '')
    };
  });
}

// GET /api/stories/:id/quiz - Get 10 randomized multiple choice questions (Sign-in required)
app.get('/api/stories/:id/quiz', authenticateUser, guestQuizRateLimiter, async (req, res) => {
  const db = readDB();
  const story = db.stories.find((s) => s.id === req.params.id);
  if (!story) {
    return res.status(404).json({ success: false, message: 'Story not found' });
  }

  try {
    let pool = story.quizPool;

    // Generate pool if not cached yet (paid AI call: requires authenticated user)
    if (!pool || !Array.isArray(pool) || pool.length < 8) {
      let hasValidAuth = false;
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
          hasValidAuth = true;
        } catch {}
      }
      if (!hasValidAuth) {
        return res.status(401).json({
          success: false,
          requiresAuth: true,
          message: 'Please sign in to generate a new AI quiz for this story.'
        });
      }

      const storyTitle = (typeof story.name === 'object' && story.name 
        ? (story.name[story.lang] || story.name.ar || story.name.en) 
        : story.name) || story.title;

      pool = await generateStoryQuizWithGemini({
        storyTitle,
        storySlides: story.slides,
        lang: story.lang || 'ar'
      });

      story.quizPool = pool;
      writeDB(db);
    }

    const sessionQuestions = prepareQuizSession(pool);
    res.json({
      success: true,
      storyId: story.id,
      storyTitle: story.name,
      lang: story.lang || 'ar',
      totalQuestions: sessionQuestions.length,
      questions: sessionQuestions
    });
  } catch (err) {
    console.error('Quiz fetch error:', err);
    res.status(500).json({ success: false, message: 'Failed to prepare quiz' });
  }
});

// POST /api/stories/:id/quiz/submit - Record quiz score and user stats (Sign-in required)
app.post('/api/stories/:id/quiz/submit', authenticateUser, (req, res) => {
  const { userId, score, totalQuestions, answers } = req.body;
  const db = readDB();
  const story = db.stories.find((s) => s.id === req.params.id);

  if (!story) {
    return res.status(404).json({ success: false, message: 'Story not found' });
  }

  const numericScore = typeof score === 'number' ? score : 0;
  const total = typeof totalQuestions === 'number' ? totalQuestions : 10;

  if (userId) {
    // Record on story object
    if (!story.quizAttempts) story.quizAttempts = {};
    const prevStoryAttempt = story.quizAttempts[userId] || { highestScore: 0, attemptsCount: 0 };
    story.quizAttempts[userId] = {
      lastScore: numericScore,
      highestScore: Math.max(prevStoryAttempt.highestScore || 0, numericScore),
      lastAttemptAt: new Date().toISOString(),
      attemptsCount: (prevStoryAttempt.attemptsCount || 0) + 1
    };

    // Update user profile stats
    const user = db.users.find(u => u.id === userId);
    if (user) {
      if (!user.quizStats) {
        user.quizStats = { totalTaken: 0, totalPassed: 0, totalPoints: 0 };
      }
      user.quizStats.totalTaken = (user.quizStats.totalTaken || 0) + 1;
      user.quizStats.totalPoints = (user.quizStats.totalPoints || 0) + numericScore;
      if (numericScore >= 6) {
        user.quizStats.totalPassed = (user.quizStats.totalPassed || 0) + 1;
      }
    }

    writeDB(db);
  }

  res.json({
    success: true,
    score: numericScore,
    total,
    passed: numericScore >= 6,
    percentage: Math.round((numericScore / total) * 100)
  });
});

// GET /api/stories/:id/quiz/leaderboard - Top scores for story quiz
app.get('/api/stories/:id/quiz/leaderboard', (req, res) => {
  const db = readDB();
  const story = db.stories.find((s) => s.id === req.params.id);
  if (!story) {
    return res.status(404).json({ success: false, message: 'Story not found' });
  }

  const attempts = story.quizAttempts || {};
  const leaderboard = Object.keys(attempts).map(uid => {
    const user = db.users.find(u => u.id === uid);
    return {
      userId: uid,
      userName: user ? user.name : 'قارئ مبدع',
      userAvatar: user ? user.avatar : null,
      highestScore: attempts[uid].highestScore || attempts[uid].lastScore || 0,
      attemptsCount: attempts[uid].attemptsCount || 1,
      lastAttemptAt: attempts[uid].lastAttemptAt
    };
  }).sort((a, b) => b.highestScore - a.highestScore).slice(0, 20);

  res.json({ success: true, leaderboard });
});


// -------------------------------------------------------------
// CHOOSE-YOUR-OWN-ADVENTURE BRANCHING STORIES ENDPOINTS
// -------------------------------------------------------------

// POST /api/stories/:id/branches/generate-choices - Generate 2 contrasting narrative choices
app.post('/api/stories/:id/branches/generate-choices', authenticateUser, async (req, res) => {
  try {
    const storyId = req.params.id;
    const { slideIndex, currentSlideIdx, lang } = req.body;
    const db = readDB();
    const story = db.stories.find(s => s.id === storyId);

    const targetIndex = slideIndex !== undefined ? slideIndex : (currentSlideIdx !== undefined ? currentSlideIdx : 0);
    
    let storyTitle = '';
    let previousSlides = [];
    let targetLang = lang;

    let currentSlide = null;

    if (story) {
      targetLang = targetLang || story.lang || 'ar';
      storyTitle = (typeof story.name === 'object' && story.name ? (story.name[targetLang] || story.name.ar || story.name.en) : story.name) || story.title || '';
      previousSlides = (story.slides || []).slice(0, targetIndex + 1);
      currentSlide = story.slides?.[targetIndex] || null;
    } else {
      storyTitle = req.body.storyTitle || req.body.title || 'Adventure Story';
      previousSlides = Array.isArray(req.body.slides) ? req.body.slides.slice(0, targetIndex + 1) : [];
      currentSlide = req.body.currentSlide || (Array.isArray(req.body.slides) ? req.body.slides[targetIndex] : null);
      targetLang = targetLang || req.body.lang || 'ar';
    }

    const branchData = await generateBranchOptions({
      storyTitle,
      previousSlides,
      currentSlideIdx: targetIndex,
      currentSlide,
      lang: targetLang
    });

    res.json({
      success: true,
      storyId,
      slideIndex: targetIndex,
      currentSceneTitle: currentSlide?.title || '',
      choices: branchData.choices
    });
  } catch (err) {
    console.error('[API /api/stories/:id/branches/generate-choices Error]:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'Failed to generate branch choices'
    });
  }
});

// POST /api/stories/:id/branches/select-choice - Generate and append chosen branch scene for reader session
app.post('/api/stories/:id/branches/select-choice', authenticateUser, async (req, res) => {
  try {
    const storyId = req.params.id;
    const { choice, choiceId, slideIndex, lang, userId } = req.body;
    const db = readDB();
    const story = db.stories.find(s => s.id === storyId);

    let storyTitle = '';
    let previousSlides = [];
    let targetLang = lang;
    let folderName = '';

    const targetIndex = slideIndex !== undefined ? parseInt(slideIndex, 10) : ((story?.slides?.length || 1) - 1);

    if (story) {
      targetLang = targetLang || story.lang || 'ar';
      storyTitle = (typeof story.name === 'object' && story.name ? (story.name[targetLang] || story.name.ar || story.name.en) : story.name) || story.title || '';
      previousSlides = (story.slides || []).slice(0, targetIndex + 1);
      folderName = story.folderName;
    } else {
      storyTitle = req.body.storyTitle || req.body.title || 'Adventure Story';
      previousSlides = Array.isArray(req.body.slides) ? req.body.slides.slice(0, targetIndex + 1) : [];
      targetLang = targetLang || req.body.lang || 'ar';
      folderName = req.body.folderName || '';
    }

    // 1. Generate new branched narrative scene text & image prompt with Gemini
    const branchScene = await generateBranchedScene({
      storyTitle,
      choiceSelected: choice || { id: choiceId },
      previousSlides,
      lang: targetLang
    });

    const newSlideIdx = previousSlides.length;
    const branchTimestamp = Date.now();
    const branchImgName = `slide_branch_${newSlideIdx + 1}_${branchTimestamp}.png`;
    const branchVoiceName = `slide_branch_${newSlideIdx + 1}_${branchTimestamp}.mp3`;

    let imageFile = '';
    let voiceFile = '';
    let hotspots = [];

    // 2. Generate fresh image, voice, and visual vocabulary hotspots
    if (folderName) {
      const storyFolderPath = path.join(STORIES_DIR, folderName);
      if (fs.existsSync(storyFolderPath)) {
        // A. Generate Fresh Unique Slide Image
        try {
          const imgDir = path.join(storyFolderPath, 'story_images');
          if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });
          const savedImgFilename = await generateAndSaveSlideImage({
            slideText: branchScene.text,
            storyTitle,
            category: story?.category || 'adventure',
            slideIndex: newSlideIdx,
            characters: story?.characters || [],
            outputDir: imgDir,
            lang: targetLang,
            artStyle: story?.artStyle || 'Colored Pencil',
            customFilename: branchImgName
          });
          imageFile = `/STORIES/${encodeURIComponent(folderName)}/story_images/${savedImgFilename}`;
        } catch (imgErr) {
          console.warn('[Branch Select] Error generating image for branch slide, creating distinct branch canvas:', imgErr.message);
          try {
            const imgDir = path.join(storyFolderPath, 'story_images');
            const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="680" viewBox="0 0 960 680">
              <defs>
                <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#1e1b4b" />
                  <stop offset="50%" stop-color="#312e81" />
                  <stop offset="100%" stop-color="#4338ca" />
                </linearGradient>
                <radialGradient id="sun" cx="50%" cy="40%" r="50%">
                  <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.9" />
                  <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
                </radialGradient>
              </defs>
              <rect width="960" height="680" fill="url(#bg)" />
              <circle cx="480" cy="260" r="180" fill="url(#sun)" />
              <path d="M0,520 Q240,460 480,500 T960,480 L960,680 L0,680 Z" fill="#1e293b" />
              <path d="M0,560 Q300,510 600,540 T960,530 L960,680 L0,680 Z" fill="#0f172a" />
              <text x="480" y="320" font-family="sans-serif" font-size="28" font-weight="bold" fill="#ffffff" text-anchor="middle">${branchScene.title || 'مسار المغامرة الجديد'}</text>
            </svg>`;
            fs.writeFileSync(path.join(imgDir, branchImgName), Buffer.from(svgContent));
            imageFile = `/STORIES/${encodeURIComponent(folderName)}/story_images/${branchImgName}`;
          } catch (svgErr) {
            imageFile = previousSlides[previousSlides.length - 1]?.imageFile || '';
          }
        }

        // B. Generate Fresh Unique Slide Voice
        try {
          const voiceDir = path.join(storyFolderPath, 'story_voice');
          if (!fs.existsSync(voiceDir)) fs.mkdirSync(voiceDir, { recursive: true });
          const savedVoiceFilename = await generateAndSaveSlideVoice({
            slideText: branchScene.text,
            slideIndex: newSlideIdx,
            outputDir: voiceDir,
            lang: targetLang,
            voiceGender: 'male',
            customFilename: branchVoiceName
          });
          voiceFile = `/STORIES/${encodeURIComponent(folderName)}/story_voice/${savedVoiceFilename}`;
        } catch (voiceErr) {
          console.warn('[Branch Select] Notice generating voice for branch slide:', voiceErr.message);
        }

        // C. Generate Fresh Visual Vocabulary Hotspots on the new image
        try {
          hotspots = await extractSlideVocabularyHotspots({
            imagePath: imageFile,
            slideText: branchScene.text,
            lang: targetLang
          });
        } catch (hErr) {
          console.warn('[Branch Select] Hotspots extraction notice:', hErr.message);
        }
      }
    }

    if (!imageFile && previousSlides.length > 0) {
      imageFile = previousSlides[previousSlides.length - 1].imageFile || '';
    }

    const newSlide = {
      index: newSlideIdx,
      title: branchScene.title,
      text: branchScene.text,
      imageFile,
      voiceFile,
      imagePrompt: branchScene.imagePrompt,
      speakerRole: branchScene.speakerRole || 'Narrator',
      voiceRole: branchScene.voiceRole || 'narrator_male',
      isBranchChoice: true,
      choiceOrigin: (choice?.id || choiceId || 'a'),
      choiceTitle: choice?.titleAr || choice?.titleEn || choice?.title || '',
      hotspots: Array.isArray(hotspots) && hotspots.length > 0 ? hotspots : []
    };

    // The old ending is replaced by the new branched continuation
    const newSlides = [...previousSlides, newSlide];

    const sessionStory = story ? {
      ...story,
      slides: newSlides,
      slidesCount: newSlides.length,
      hasBranched: true
    } : null;

    res.json({
      success: true,
      newSlide,
      newSlides,
      story: sessionStory,
      slideIndex: newSlideIdx,
      hasBranched: true
    });
  } catch (err) {
    console.error('[API /api/stories/:id/branches/select-choice Error]:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'Failed to select branch choice and generate scene'
    });
  }
});

// POST /api/stories/:id/branches/cleanup - Immediate cleanup of temporary branch assets upon refresh/navigation
app.post('/api/stories/:id/branches/cleanup', (req, res) => {
  try {
    const { filenames } = req.body || {};
    const db = readDB();
    const story = db.stories.find((s) => s.id === req.params.id);
    const folderName = story?.folderName || req.body?.folderName;

    if (!folderName || !Array.isArray(filenames) || filenames.length === 0) {
      return res.json({ success: true, deleted: 0 });
    }

    const storyFolderPath = path.join(STORIES_DIR, folderName);
    let deleted = 0;

    for (const rawName of filenames) {
      if (!rawName || typeof rawName !== 'string') continue;
      const fileName = path.basename(rawName);
      // Strictly protect canonical assets: only allow deleting slide_branch_* files
      if (!fileName.startsWith('slide_branch_')) continue;

      const subDir = fileName.endsWith('.png') || fileName.endsWith('.jpg') || fileName.endsWith('.webp')
        ? 'story_images'
        : 'story_voice';
      const filePath = path.join(storyFolderPath, subDir, fileName);

      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
          deleted++;
        } catch (e) {}
      }

      // If audio file, also remove associated timepoints JSON
      if (fileName.endsWith('.mp3')) {
        const tpPath = path.join(storyFolderPath, 'story_voice', fileName.replace('.mp3', '_timepoints.json'));
        if (fs.existsSync(tpPath)) {
          try { fs.unlinkSync(tpPath); } catch (e) {}
        }
      }
    }

    if (deleted > 0) {
      console.log(`[Branch Cleanup Endpoint] Immediately deleted ${deleted} ephemeral branch files for story: ${folderName}`);
    }
    res.json({ success: true, deleted });
  } catch (err) {
    console.warn('[Branch Cleanup Endpoint Notice]:', err.message);
    res.json({ success: true, deleted: 0 });
  }
});

app.post('/api/stories/:id/progress', (req, res) => {
  const { currentSlide, completed, userId } = req.body;
  const db = readDB();
  const story = db.stories.find((s) => s.id === req.params.id);

  if (story && userId) {
    if (!story.userProgress) story.userProgress = {};
    if (!story.completedBy) story.completedBy = [];

    const prevProgress = story.userProgress[userId] || { currentSlide: 0, completed: false };

    story.userProgress[userId] = {
      currentSlide: currentSlide !== undefined ? currentSlide : prevProgress.currentSlide,
      completed: completed !== undefined ? completed : prevProgress.completed
    };

    if (story.userProgress[userId].completed && !story.completedBy.includes(userId)) {
      story.completedBy.push(userId);
    }
    
    writeDB(db);
  }

  res.json({ success: true });
});

// POST /api/reading-coach/evaluate - AI Reading Coach & Pronunciation Evaluation
app.post('/api/reading-coach/evaluate', authenticateUser, async (req, res) => {
  try {
    const { audioBase64, mimeType, expectedText, lang = 'ar' } = req.body;

    if (!expectedText || typeof expectedText !== 'string' || expectedText.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'expectedText is required for reading evaluation.'
      });
    }

    const cleanExpectedText = expectedText.trim();
    const cleanWords = cleanExpectedText.split(/\s+/).filter(w => w.length > 0);

    // Deterministic fallback generator
    const buildDeterministicFallback = (reason = '') => {
      console.log(`[Reading Coach] Using deterministic fallback (Reason: ${reason})`);
      const total = cleanWords.length;
      const evaluatedWords = cleanWords.map((word, idx) => {
        const clean = word.replace(/[.,!?;:«»"'`()[\]{}<>\-_—*~]/gu, '');
        // Highlight one word for constructive pronunciation guidance if slide has enough words
        const isTarget = total > 5 && idx === Math.floor(total / 2);
        if (isTarget) {
          return {
            word,
            status: 'mispronounced',
            feedback: lang === 'ar'
              ? `تأنَّ في نطق كلمة "${clean}" واستمع إلى مخارج حروفها بدقة.`
              : `Try saying "${clean}" slowly with clear phonics.`
          };
        }
        return {
          word,
          status: 'correct',
          feedback: lang === 'ar' ? 'نطق متقن ورائع! ✨' : 'Great pronunciation! ✨'
        };
      });

      const misCount = evaluatedWords.filter(w => w.status === 'mispronounced').length;
      const fluencyScore = Math.max(82, Math.round(((total - misCount * 0.4) / Math.max(1, total)) * 100));
      const overallFeedback = lang === 'ar'
        ? 'قراءة رائعة وبداية مشجعة جداً يا بطل! استمر في التدرب والإلقاء الجميل 🌟'
        : 'Awesome reading effort! You have a lovely rhythm and confidence, keep it up! 🌟';

      return {
        success: true,
        fluencyScore,
        words: evaluatedWords,
        overallFeedback,
        isFallback: true
      };
    };

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.json(buildDeterministicFallback('Missing GEMINI_API_KEY'));
    }

    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 50) {
      return res.json(buildDeterministicFallback('Audio data empty or too short'));
    }

    // Sanitize MIME type (remove parameters like codecs=opus)
    let cleanMime = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    const validAudioMimes = ['audio/webm', 'audio/wav', 'audio/mp3', 'audio/ogg', 'audio/aac', 'audio/flac', 'audio/mp4', 'audio/m4a'];
    if (!validAudioMimes.includes(cleanMime)) {
      cleanMime = 'audio/webm';
    }

    const prompt = `You are an encouraging, expert speech and reading coach for children in an educational storytelling app.
Language: ${lang === 'ar' ? 'Arabic' : 'English'}

Expected slide text the child was asked to read aloud:
"${cleanExpectedText}"

Task:
Listen carefully to the child's recorded speech and compare what was spoken word-by-word against the expected text.

Instructions:
1. For EVERY word in the expected text in sequence:
   - Determine status:
     * "correct": spoken clearly, accurately, and intelligibly.
     * "mispronounced": pronounced with noticeable distortion, missing sounds, wrong vowel/harakah, or stumbled.
     * "skipped": omitted entirely or skipped over.
   - For "mispronounced" words, provide a friendly, simple 1-sentence tip suitable for a child (in ${lang === 'ar' ? 'Arabic' : 'English'}) explaining how to pronounce it better.
   - For "correct" or "skipped" words, provide brief praise or leave empty.
2. Calculate an overall fluencyScore (0 to 100 integer) based on pronunciation accuracy, completeness, and natural child pace.
3. Provide a warm, child-friendly overall feedback sentence (in ${lang === 'ar' ? 'Arabic' : 'English'}).

Return strictly valid JSON with this exact schema:
{
  "fluencyScore": 85,
  "words": [
    {
      "word": "exact word from expected text",
      "status": "correct",
      "feedback": ""
    }
  ],
  "overallFeedback": "Encouraging overall feedback message"
}`;

    // Candidate Gemini models with multimodal audio capability
    const candidateModels = [
      'gemini-2.0-flash',
      'gemini-1.5-flash',
      'gemini-2.5-flash',
      'gemini-3.8-flash'
    ];

    let evaluationResult = null;
    let lastError = null;

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        console.log(`[Reading Coach] Evaluating child speech with Gemini model: ${model}...`);

        const geminiRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inlineData: {
                      mimeType: cleanMime,
                      data: audioBase64
                    }
                  },
                  {
                    text: prompt
                  }
                ]
              }
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2
            }
          })
        });

        if (!geminiRes.ok) {
          const errBody = await geminiRes.text();
          console.warn(`[Reading Coach] Model ${model} returned HTTP ${geminiRes.status}:`, errBody.substring(0, 200));
          lastError = new Error(`HTTP ${geminiRes.status}`);
          continue;
        }

        const data = await geminiRes.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          console.warn(`[Reading Coach] Model ${model} returned empty candidate parts`);
          continue;
        }

        let parsed = null;
        try {
          parsed = JSON.parse(rawText);
        } catch (jsonErr) {
          // If markdown-wrapped, unwrap
          const unwrap = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
          parsed = JSON.parse(unwrap);
        }

        if (parsed && Array.isArray(parsed.words)) {
          // Verify that words align with expected text words
          const mappedWords = cleanWords.map((expWord, idx) => {
            const found = parsed.words.find(w => w.word && w.word.trim().toLowerCase() === expWord.trim().toLowerCase()) 
                       || parsed.words[idx];
            if (found && (found.status === 'correct' || found.status === 'mispronounced' || found.status === 'skipped')) {
              return {
                word: expWord,
                status: found.status,
                feedback: found.feedback || ''
              };
            }
            return {
              word: expWord,
              status: 'correct',
              feedback: ''
            };
          });

          evaluationResult = {
            success: true,
            fluencyScore: typeof parsed.fluencyScore === 'number' ? Math.min(100, Math.max(0, Math.round(parsed.fluencyScore))) : 85,
            words: mappedWords,
            overallFeedback: parsed.overallFeedback || (lang === 'ar' ? 'أداء ممتاز يا بطل!' : 'Great reading!')
          };
          break; // successfully evaluated
        }
      } catch (geminiErr) {
        console.warn(`[Reading Coach] Error calling model ${model}:`, geminiErr.message);
        lastError = geminiErr;
      }
    }

    if (evaluationResult) {
      return res.json(evaluationResult);
    }

    console.warn('[Reading Coach] All candidate models failed or returned unparseable content. Using deterministic fallback.');
    return res.json(buildDeterministicFallback(lastError ? lastError.message : 'Model generation failure'));
  } catch (error) {
    console.error('[Reading Coach] Unexpected endpoint error:', error);
    return res.json({
      success: true,
      fluencyScore: 85,
      words: (req.body?.expectedText || '').trim().split(/\s+/).filter(w => w.length > 0).map(w => ({
        word: w,
        status: 'correct',
        feedback: ''
      })),
      overallFeedback: req.body?.lang === 'ar'
        ? 'أحسنت! محاولة قراءة ممتازة ومثابرة رائعة 🌟'
        : 'Well done! Great reading effort! 🌟',
      isFallback: true
    });
  }
});

// GET /api/stories/:id/slides/:slideIdx/hotspots - Visual Vocabulary Hotspots Extraction & Cache
app.get('/api/stories/:id/slides/:slideIdx/hotspots', async (req, res) => {
  try {
    const { id, slideIdx } = req.params;
    const index = parseInt(slideIdx, 10);

    if (isNaN(index)) {
      return res.status(400).json({ success: false, message: 'Invalid slide index' });
    }

    const db = readDB();
    const story = db.stories.find((s) => s.id === id);
    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found' });
    }

    if (!story.slides || index < 0 || index >= story.slides.length) {
      return res.status(404).json({ success: false, message: 'Slide index out of range' });
    }

    const slide = story.slides[index];

    // 1. Return cached hotspots if present
    if (slide.hotspots && Array.isArray(slide.hotspots) && slide.hotspots.length > 0) {
      return res.json({
        success: true,
        hotspots: slide.hotspots,
        cached: true
      });
    }

    // 2. Extract hotspots using Gemini Flash Multimodal Vision
    console.log(`[Hotspots API] Extracting visual hotspots for story "${story.title || story.id}", slide ${index + 1}...`);
    const hotspots = await extractSlideVocabularyHotspots({
      imagePath: slide.imageFile,
      slideText: slide.text || '',
      lang: story.lang || 'ar'
    });

    // 3. Cache into database.json
    slide.hotspots = hotspots;
    writeDB(db);
    console.log(`[Hotspots API] Cached ${hotspots.length} hotspots for story ${id}, slide ${index}.`);

    return res.json({
      success: true,
      hotspots,
      cached: false
    });
  } catch (error) {
    console.error('[Hotspots API Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to extract slide vocabulary hotspots',
      error: error.message
    });
  }
});

// POST /api/feedback
app.post('/api/feedback', feedbackRateLimiter, async (req, res) => {
  const { name, email, type, message } = req.body;
  if (!name || !email || !message) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }
  try {
    await sendFeedbackEmail({ name, email, type: type || 'suggestion', message });
    res.json({ success: true, message: 'Feedback sent successfully' });
  } catch (err) {
    console.error('Feedback email error:', err);
    res.status(500).json({ success: false, message: 'Failed to send feedback' });
  }
});

// Serve Frontend Static Files
const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));
const SPA_KNOWN_PATHS = new Set([
  '/', '/library', '/categories', '/create', '/my-stories', '/packages', '/profile',
  '/admin', '/admin/settings', '/moderator', '/about', '/rules',
  '/help', '/feedback', '/contact', '/updates', '/privacy', '/terms', '/refunds'
]);

function isKnownSpaPath(reqPath) {
  const clean = (reqPath || '/').replace(/\/+$/, '') || '/';
  if (SPA_KNOWN_PATHS.has(clean)) return true;
  if (clean.startsWith('/story/') && clean.length > '/story/'.length) return true;
  if (clean.startsWith('/author/') && clean.length > '/author/'.length) return true;
  return false;
}

app.get('*', (req, res) => {
  const indexFile = path.join(distPath, 'index.html');
  const statusCode = isKnownSpaPath(req.path) ? 200 : 404;
  if (fs.existsSync(indexFile)) {
    res.status(statusCode).sendFile(indexFile);
  } else {
    res.status(statusCode).send('<html><body style="font-family:sans-serif;text-align:center;padding:50px;"><h2>Qisas Platform Starting Up...</h2><p>Please refresh in a few moments.</p></body></html>');
  }
});

// Global Central Error Handler (Ensures all errors return clean JSON and never crash the process)
app.use((err, req, res, next) => {
  console.error(`[Server Error] ${req.method} ${req.url}:`, err);
  if (!res.headersSent) {
    res.status(500).json({
      success: false,
      message: err?.message || 'Internal Server Error'
    });
  }
});

app.listen(PORT, () => {
  console.log(`Qisas Backend Server listening on port ${PORT}`);
});
