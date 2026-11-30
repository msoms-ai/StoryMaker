# StoryMaker / Qisas (قصص) - Next-Gen Interactive AI Storytelling Platform 📚✨

[![Node.js](https://img.shields.io/badge/Node.js-22%20LTS-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-2.5_%2F_3.8_Flash-4285F4?logo=google&logoColor=white)](https://ai.google.dev/)
[![Google Cloud TTS](https://img.shields.io/badge/Google_Cloud-Chirp3--HD-EA4335?logo=google-cloud&logoColor=white)](https://cloud.google.com/text-to-speech)
[![Tests](https://img.shields.io/badge/Tests-30%20Passing-brightgreen?logo=github-actions&logoColor=white)](https://github.com/msoms-ai/StoryMaker/actions)
[![License](https://img.shields.io/badge/License-Proprietary-blue.svg)](LICENSE)

**StoryMaker (قصص)** is a state-of-the-art, fully bilingual (Arabic & English) interactive storytelling and educational platform designed for children, youth, and educators. Powered by Google's Gemini models and Google Cloud's Chirp3-HD voice models, StoryMaker transforms simple prompts, pedagogical guidelines, or PDF documents into living, animated stories equipped with synchronized voice narration, visual vocabulary hotspots, interactive reading coaching, digital coloring book extraction, cinematic motion video, and dynamic branching pathways.

---

## 🌐 Language Navigation / دليل اللغات
- [English Documentation](#-english-documentation)
  - [What's New in v1.4.0](#-whats-new-in-v140)
  - [Key Platform Features](#-key-platform-features)
  - [Architecture & Reliability](#-architecture--production-hardening)
  - [Installation & Local Setup](#-installation--local-development)
  - [Production Deployment (Plesk / Node.js)](#-production-deployment-plesk--shared-vps)
- [الدليل باللغة العربية](#-الدليل-باللغة-العربية)
  - [ما الجديد في الإصدار v1.4.0](#-ما-الجديد-في-الإصدار-v140)
  - [أبرز مميزات وقدرات المنصة](#-أبرز-مميزات-وقدرات-المنصة)
  - [البنية الهندسية والأمان](#-البنية-الهندسية-والأمان)
  - [دليل التثبيت والتشغيل المحلي](#-دليل-التثبيت-والتشغيل-المحلي)
  - [دليل النشر على خوادم بليسك (Plesk)](#-دليل-النشر-على-استضافة-بليسك-plesk)

---

# 📖 English Documentation

## 🚀 What's New in v1.4.0

The **v1.4.0** release marks a milestone evolution from a static story reader into an immersive, intelligent educational operating system:

1. **Interactive "Choose-Your-Own-Adventure" Branching**:
   - Readers can divert the narrative at critical moments.
   - Instant AI generation of fresh narrative scenes, unique illustrations, synthesized Chirp3-HD voices, and visual vocabulary hotspots.
   - Dynamic ending replacement seamlessly updates the reader session without corrupting the author's master copy.
   - Two-tier ephemeral asset lifecycle: instant beacon deletion on exit/refresh + automated 6-hour background server sweep.
2. **AI Reading Coach & Pronunciation Evaluation**:
   - In-browser microphone voice evaluation comparing student speech against slide text phonemes.
   - Real-time scoring, word-level accuracy diagnosis, and pedagogical guidance in Arabic and English.
3. **Visual Vocabulary Hotspots (Points of Interest)**:
   - Interactive clickable pins on illustrations that pronounce words, display definitions, and play sound effects.
   - 3-tier z-index isolated stacking layer (Pins, Backdrop, Popover) preventing clipping or pin collision.
4. **Interactive Digital Coloring Book & Printable Booklet Center**:
   - Algorithmic line-art extraction using Bilateral Surface Smoothing, RGB Blur, and XDoG (Extended Difference of Gaussians).
   - In-browser digital coloring canvas with brush tools, color palettes, undo/redo, and PNG export.
   - Instant printable A4/Letter multi-page PDF activity booklet generator.
5. **Cinematic Veo Motion Video Engine**:
   - Dynamic Ken Burns panning, smooth scene cross-fades, and frame-accurate synchronized karaoke subtitles.
6. **Expressive Ambient Soundscape Audio Engine**:
   - Multi-channel procedural background soundscapes (Nature, Ocean, Forest, Rain, Campfire, Library) blended dynamically with narration.
7. **Zero-Dependency Production Architecture**:
   - Replaced native C++ compiled database drivers with a high-concurrency pure-JavaScript memory engine backed by atomic JSON persistence and Node 22 native SQLite support. Guaranteed zero compiler failures on Plesk or minimal containers.
8. **Automated Test Suite & GitHub Actions CI/CD**:
   - 30 comprehensive unit tests covering authentication, security guards, prompt injection defense, path traversal prevention, SSML generation, and database integrity.

---

## ✨ Key Platform Features

```
┌────────────────────────────────────────────────────────────────────────────┐
│                             STORYMAKER (QISAS)                             │
├───────────────────┬───────────────────────────┬────────────────────────────┤
│   AI GENERATION   │    INTERACTIVE READER     │   EDUCATIONAL ACTIVITIES   │
├───────────────────┼───────────────────────────┼────────────────────────────┤
│ • Wizard Pipeline │ • Chirp3-HD Voice Sync    │ • AI Reading Coach         │
│ • Character Studio│ • Visual Vocabulary Pins  │ • Digital Coloring Studio  │
│ • Topic / PDF Gen │ • Dynamic Branching Path  │ • Comprehension Quizzes    │
│ • Multi-Art Styles│ • Ambient Soundscapes     │ • Printable PDF Booklets   │
│ • Bilingual AR/EN │ • Responsive Mobile Dock  │ • Veo Motion Video MP4     │
└───────────────────┴───────────────────────────┴────────────────────────────┘
```

### 1. Pedagogical Story Generation Wizard
- **Prompt, Topic, or Document Conversion**: Generate stories from a title, custom topic outline, or uploaded educational PDF.
- **Character Studio**: Define character names, ages, visual descriptions, and generate consistent AI character portraits before generating full stories.
- **Pedagogical Constraints**: Dictate target audience age, moral lessons, specific vocabulary to teach, and grammar rules.
- **Art Styles**: Choose from *Colored Pencil, 3D Pixar Animation, Anime/Manga, Watercolor,* or *Oil Painting*.

### 2. Expressive Chirp3-HD Narration & Word Highlighting
- Powered by Google Cloud's cutting-edge **Chirp3-HD** LLM-driven voice models.
- Enhanced with expressive SSML prosody, punctuation pauses, and pitch-shifted character dialogue.
- Sub-second synchronization metadata (`_timepoints.json`) enables real-time, word-by-word karaoke highlighting.

### 3. Interactive Reading Experience
- **Fluid Reader**: Full-screen, distraction-free reader with keyboard navigation, speed-reading prevention, and reading time estimation.
- **Bilingual Interface**: Seamless switching between Arabic (Right-to-Left with Dubai typography) and English (Left-to-Right).
- **Interactive Quizzes**: Auto-generated 4-choice comprehension quizzes with instant explanations, scoring, and confetti rewards.
- **User Progress Isolation**: Per-user reading progress, completion tracking, and quiz score history.

---

## 🛡️ Architecture & Production Hardening

- **Zero-Compiler Database Engine**: Pure-JavaScript high-performance in-memory indexing engine with atomic writes (`atomic-write`) and optional Node 22 `node:sqlite` fallback. No `g++`, `node-gyp`, or `python` build tools required.
- **Security Guards**:
  - Prompt injection neutralization against jailbreaks and delimiter bypasses.
  - Strict path traversal sanitization on all file and asset endpoints.
  - Safe MIME-type and extension validation for user uploads.
  - Automatic credential stripping from client responses (passwords, tokens).
- **Resource Management**:
  - Ephemeral assets (`slide_branch_*`) tracked and auto-purged on user departure via `navigator.sendBeacon` and a 6-hour cron sweep.
  - Automatic `chmod +x` permissions on bundled Linux FFmpeg binaries for Plesk environments.

---

## 💻 Tech Stack

- **Frontend**: React 18, Vite 6, Tailwind CSS 3, Lucide React, Canvas API, KaTeX.
- **Backend**: Node.js 22 LTS, Express 4.
- **AI Models**: Google Gemini 2.5 / 3.8 Flash (Text & Vision), Gemini Image Generation, Google Cloud Text-to-Speech (Chirp3-HD).
- **Media Processing**: Fluent-FFmpeg, PDFKit, Canvas, Sharp, XDoG Line-Art Filtering.
- **Testing**: Node.js Native Test Runner (`node:test`, `node:assert/strict`).

---

## ⚙️ Installation & Local Development

### Prerequisites
- **Node.js**: v20.x or v22.x LTS recommended.
- **NPM**: v10.x+
- **Google Gemini API Key**: [Get one from Google AI Studio](https://aistudio.google.com/)
- **Google Cloud Service Account JSON**: With Cloud Text-to-Speech API enabled.

### Step-by-Step Setup

1. **Clone the repository**:
   ```bash
   git clone https://github.com/msoms-ai/StoryMaker.git
   cd StoryMaker
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Create a `.env` file in the project root:
   ```env
   PORT=3001
   GEMINI_API_KEY=your_gemini_api_key_here
   JWT_SECRET=your_secure_jwt_secret_key_here
   GOOGLE_APPLICATION_CREDENTIALS=./google-credentials.json
   ADMIN_EMAIL=admin@qisas.ai
   ADMIN_PASSWORD=your_secure_admin_password
   ```

4. **Add Google Cloud Credentials**:
   Place your `google-credentials.json` service account file in the project root directory.

5. **Build Frontend**:
   ```bash
   npm run build
   ```

6. **Run Unit Tests**:
   ```bash
   npm test
   ```

7. **Start the Application**:
   - **Production Mode**:
     ```bash
     node server.js
     ```
   - **Development Mode** (Backend + Vite HMR):
     ```bash
     # Terminal 1 (Backend)
     node server.js

     # Terminal 2 (Frontend)
     npm run dev
     ```
   Open your browser at `http://localhost:5173` (Dev) or `http://localhost:3001` (Production).

---

## 🚀 Production Deployment (Plesk / Shared VPS)

StoryMaker includes universal startup wrappers (`app.js` and `server.js`) specifically optimized for **Phusion Passenger** on Plesk:

1. In Plesk **Node.js Settings**:
   - **Node.js Version**: Select `20.x` or `22.x`.
   - **Application Mode**: `production`.
   - **Application Startup File**: `app.js` (or `server.js`).
2. Add your environment variables in Plesk's Environment Variables manager.
3. Deploy updates via terminal or Plesk Git:
   ```bash
   git pull origin main
   npm install --omit=dev
   npm run build
   touch tmp/restart.txt
   ```

---
---

# 📖 الدليل باللغة العربية

## 🚀 ما الجديد في الإصدار v1.4.0

يمثل الإصدار **v1.4.0** نقلة نوعية كبرى لمنصة **قصص (StoryMaker)**، حيث تحولت من قارئ قصص تقليدي إلى منظومة تعليمية تفاعلية شاملة:

1. **مسارات القصة التفاعلية (اختر مسارك - Choose Your Own Adventure)**:
   - إمكانية توجيه أحداث القصة وتغيير مسارها عند محطات مصيرية يختارها القارئ.
   - توليد فوري بالذكاء الاصطناعي للنص الجديد، وصورة مخصصة متناسقة الشخصيات، ونطق صوتي جديد، ونقاط مفردات بصرية تفاعلية.
   - استبدال ديناميكي للنهايات القديمة في جلسة القراءة دون المساس بالقصة الأصلية المخزنة في قاعدة البيانات.
   - نظام تنظيف تلقائي ذكي مزدوج لحذف الملفات المؤقتة فور إغلاق القارئ أو تحديث الصفحة مع مسح دوري بالخادم كل 6 ساعات.
2. **مرشد القراءة الصوتي الذكي (AI Reading Coach)**:
   - تقييم القراءة الجهرية عبر الميكروفون ومقارنة صوت الطالب بنص المشهد.
   - تحليل مخارج الكلمات ودقة النطق وتقديم درجات وتوجيهات تربوية تشجيعية باللغتين العربية والإنجليزية.
3. **المفردات البصرية التفاعلية (Visual Hotspots)**:
   - نقاط تفاعلية فوق عناصر الصورة تتيح الاستماع للنطق الصحيح مع بطاقة معاني الكلمات والمؤثرات البيئية.
   - هندسة عزل ثلاثية الطبقات للطبقات البصرية تمنع تداخل الأيقونات مع بطاقة الشرح.
4. **مركز التلوين الرقمي ودفاتر الأنشطة القابلة للطباعة**:
   - استخراج الخطوط العريضة لرسومات القصة بخوارزميات XDoG والتنعيم السطحي المتطور.
   - لوحة تلوين رقمية تفاعلية مع أدوات الفرشاة، الألوان، التراجع، وحفظ اللوحة.
   - تصدير دفاتر أنشطة كاملة جاهزة للطباعة بصيغة PDF بجودة عالية.
5. **إنتاج الفيديو الحركي السينمائي (Veo Motion Video)**:
   - تحريك المشاهد بحركات كاميرا كين بيرنز (Ken Burns)، وتأثيرات الانتقال، وترجمة كاريوكي فورية متزامنة مع الصوت كلمة بكلمة.
6. **محرك المؤثرات الصوتية البيئية (Ambient Soundscapes)**:
   - أصوات خلفية إجرائية طبيعية (بحر، غابة، مطر، مكتبة هادئة) تندمج بسلاسة مع الراوي الصوتي.
7. **محرك بيانات نقي خالي من الاعتماديات المعقدة**:
   - محرك ذاكرة فائق السرعة بلغة جافاسكربت الصافية مع حفظ ذري في JSON ودعم SQLite المدمج في Node 22 دون الحاجة لمترجمات C++‎ أو g++‎، مما يضمن عمل المنصة على خوادم Plesk دون أي أخطاء تثبيت.
8. **حزمة اختبارات مؤتمتة وتكامل مستمر (CI/CD)**:
   - 30 اختباراً برمجياً شاملاً يغطي الحماية من حقن الأوامر، مسارات الملفات، تشفير كلمات المرور، وسلامة قاعدة البيانات.

---

## ✨ أبرز مميزات وقدرات المنصة

- **مُنشئ القصص التربوي الذكي**: توليد قصص كاملة متعددة المشاهد من فكرة، عنوان، أو مستند PDF مرفوع مع تحديد الفئة العمرية والدروس المستفادة.
- **أستوديو الشخصيات وتوليد الأفاتار**: تصميم شخصيات القصة وتحديد ملامحها وتوليد صور رمزية متناسقة تظهر في كافة مشاهد القصة.
- **أنماط رسم فنية متعددة**: تلوين خشبي، رسوم ثلاثية الأبعاد بأسلوب بيكسار، أنمي/مانجا، ألوان مائية، ورسم زيتي.
- **أصوات Chirp3-HD الواقعية الفائقة**: أحدث نماذج النطق الصوتي من Google Cloud بنبرات تعبيرية وتشكيل دقيق للغة العربية والإنجليزية.
- **تظليل الكلمات المتزامن (Karaoke)**: تمييز الكلمات بالمللي ثانية تزامناً مع النطق الصوتي لتعزيز مهارات القراءة والاستيعاب.
- **اختبارات الفهم والاستيعاب**: اختبارات اختيار من متعدد تلقائية مع شروحات تعليمية وعداد نقاط وألعاب نارية رقمية.
- **واجهة ثنائية اللغة متكاملة**: دعم أصلي للخطوط العربية (خط دبي الرسمي) مع محاذاة RTL كاملة والتحويل الفوري بين اللغتين.

---

## 🛡️ البنية الهندسية والأمان

- **حماية متقدمة من الاختراق**: صد محاولات Prompt Injection ومنع التلاعب بموجهات الذكاء الاصطناعي.
- **حماية مسارات الملفات**: منع ثغرات Path Traversal عند تصفح المستندات والتحقق من امتدادات ونوعية الملفات المرفوعة.
- **أمان البيانات**: تشفير الجلسات عبر JWT وتجريد كلمات المرور والرموز من أي استجابة مرسلة للمتصفح.
- **تنظيف الموارد المؤقتة**: إدارة مساحة الخادم عبر حذف ملفات المسارات المتفرعة تلقائياً عند المغادرة ومن خلال فحص دوري بالخادم.

---

## ⚙️ دليل التثبيت والتشغيل المحلي

### المتطلبات الأساسية
- **Node.js**: الإصدار 20 أو 22 LTS (موصى به).
- **NPM**: الإصدار 10 وما فوق.
- **مفتاح Google Gemini API**: من خلال [Google AI Studio](https://aistudio.google.com/).
- **ملف اعتماد Google Cloud Service Account**: مفعل عليه Cloud Text-to-Speech API.

### خطوات التثبيت

1. **استنساخ المستودع**:
   ```bash
   git clone https://github.com/msoms-ai/StoryMaker.git
   cd StoryMaker
   ```

2. **تثبيت الحزم البرمجية**:
   ```bash
   npm install
   ```

3. **إعداد ملف البيئة (`.env`)**:
   قم بإنشاء ملف `.env` في المجلد الرئيسي:
   ```env
   PORT=3001
   GEMINI_API_KEY=ضع_مفتاح_جيميني_هنا
   JWT_SECRET=رمز_تشفير_عشوائي_آمن
   GOOGLE_APPLICATION_CREDENTIALS=./google-credentials.json
   ADMIN_EMAIL=admin@qisas.ai
   ADMIN_PASSWORD=كلمة_مرور_المسؤول
   ```

4. **إضافة ملف مفاتيح جوجل**:
   انسخ ملف `google-credentials.json` إلى المجلد الرئيسي للمشروع.

5. **بناء واجهة المستخدم**:
   ```bash
   npm run build
   ```

6. **تشغيل الاختبارات التوكيدية**:
   ```bash
   npm test
   ```

7. **بدء تشغيل الخادم**:
   - **نمط الإنتاج**:
     ```bash
     node server.js
     ```
   - **نمط التطوير المباشر**:
     ```bash
     # الطرفية الأولى
     node server.js

     # الطرفية الثانية
     npm run dev
     ```

افتح المتصفح على الرابط: `http://localhost:3001` (أو `http://localhost:5173` في نمط التطوير).

---

## 🚀 دليل النشر على استضافة بليسك (Plesk)

تم تزويد المنصة بملفات تشغيل موحدة (`app.js` و `server.js`) متوافقة بنسبة 100% مع بيئة **Phusion Passenger** على Plesk:

1. في لوحة تحكم **Plesk > Node.js**:
   - اختر إصدار Node.js `20.x` أو `22.x`.
   - حدد Application Mode إلى `production`.
   - حدد Application Startup File إلى `app.js` (أو `server.js`).
2. قم بإدخال متغيرات البيئة في مدير المتغيرات (Environment Variables).
3. لسحب التحديثات وتطبيقها مباشرة:
   ```bash
   git pull origin main
   npm install --omit=dev
   npm run build
   touch tmp/restart.txt
   ```

---

## 📄 الترخيص (License)
جميع الحقوق محفوظة © StoryMaker / Qisas. منتج برمجيات خاص (Proprietary).
