import React, { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { Compass, Wand2, Moon, Rocket, Search, GraduationCap, Heart, Landmark, Upload, FileText, Link as LinkIcon, Check, CheckCircle2, Trash2, RotateCcw, ArrowRight, ArrowLeft, Sparkles, FolderPlus, Image as ImageIcon, Volume2, VolumeX, Users, Palette, Mic, BookOpen, RefreshCw, User, Edit2, Save, X, Plus, Info, Lock } from 'lucide-react';
import EnhancedAudioPlayer from './EnhancedAudioPlayer';
import { getCategoryIconComponent } from '../categoryIcons';

export default function StoryGenerationWizard({ setCurrentView, setSelectedStoryId }) {
  const { lang, t } = useLanguage();
  const { user, token, loading: authLoading, refreshUser, updateProfile, openAuthModal } = useAuth();
  
  const [step, setStep] = useState(() => parseInt(sessionStorage.getItem('wizard_step')) || 0);
  const [wizardMode, setWizardMode] = useState(() => sessionStorage.getItem('wizard_mode') || '');
  const [charactersList, setCharactersList] = useState([]);
  const [mainIdea, setMainIdea] = useState('');
  const [eventsText, setEventsText] = useState('');
  const [locationText, setLocationText] = useState('');
  const [timePeriod, setTimePeriod] = useState('');
  const [moralText, setMoralText] = useState('');
  const [outcomeText, setOutcomeText] = useState('');
  const [languageDifficulty, setLanguageDifficulty] = useState('Normal');
  const [grammarFocus, setGrammarFocus] = useState('');
  const [vocabList, setVocabList] = useState('');
  const [fixedLines, setFixedLines] = useState('');
  const [isGeneratingText, setIsGeneratingText] = useState(false);

  const [storyName, setStoryName] = useState(() => sessionStorage.getItem('wizard_storyName') || '');
  const [categories, setCategories] = useState([]);
  const [categoriesError, setCategoriesError] = useState('');
  const [categoryValidationError, setCategoryValidationError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(() => sessionStorage.getItem('wizard_category') || '');
  const [targetAgeBand, setTargetAgeBand] = useState('6-8');
  const [storyLang, setStoryLang] = useState(lang || 'ar');
  const [isRefreshingCategories, setIsRefreshingCategories] = useState(false);
  const [inputMethod, setInputMethod] = useState('paste');
  const [pastedText, setPastedText] = useState(() => sessionStorage.getItem('wizard_pastedText') || '');
  const [fileName, setFileName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  
  const [planData, setPlanData] = useState(() => {
    const p = sessionStorage.getItem('wizard_planData');
    return p ? JSON.parse(p) : null;
  });
  const [isPlanning, setIsPlanning] = useState(false);
  const [planError, setPlanError] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  
  // Generation & Progress Tracker State
  const [genStage, setGenStage] = useState('text');
  const [genProgressIndex, setGenProgressIndex] = useState(0);
  const [totalGenSlides, setTotalGenSlides] = useState(5);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState(null);
  const [confirmSpend, setConfirmSpend] = useState(false);
  const [confirmInitialSpend, setConfirmInitialSpend] = useState(false);
  const isStartingRef = useRef(false);
  const pollIntervalRef = useRef(null);
  const [draftStory, setDraftStory] = useState(() => {
    const d = sessionStorage.getItem('wizard_draftStory');
    return d ? JSON.parse(d) : null;
  });
  const [draftSlideIdx, setDraftSlideIdx] = useState(() => parseInt(sessionStorage.getItem('wizard_draftIdx')) || 0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const audioRef = useRef(null);
  const [redoComments, setRedoComments] = useState('');
  const [outcomeStatus, setOutcomeStatus] = useState('');
  const [artStyle, setArtStyle] = useState('Colored Pencil');
  const [editingCharIndex, setEditingCharIndex] = useState(null);
  const [editingCharText, setEditingCharText] = useState('');
  const [narratorVoice, setNarratorVoice] = useState('male');

  const [textGenProgress, setTextGenProgress] = useState(10);
  const [planningProgress, setPlanningProgress] = useState(10);

  const ART_STYLE_NAMES = {
    'Colored Pencil': { ar: 'أقلام خشبية ملونة', en: 'Colored Pencil' },
    'Watercolor Painting': { ar: 'ألوان مائية ساحرة', en: 'Watercolor Painting' },
    '3D Pixar Animation': { ar: 'رسوم ثلاثية الأبعاد (3D)', en: '3D Animation' },
    'Anime / Manga': { ar: 'أنمي ومانغا', en: 'Anime / Manga' },
    'Oil Painting': { ar: 'لوحة زيتية كلاسيكية', en: 'Oil Painting' }
  };

  // Smoothly increment text generation progress while on Step 11
  useEffect(() => {
    if (step !== 11) {
      setTextGenProgress(10);
      return;
    }
    const interval = setInterval(() => {
      setTextGenProgress((prev) => {
        if (prev >= 92) return prev;
        const jump = Math.floor(Math.random() * 8) + 4;
        return Math.min(92, prev + jump);
      });
    }, 1200);
    return () => clearInterval(interval);
  }, [step]);

  // Smoothly increment planning progress while isPlanning on Step 4
  useEffect(() => {
    if (!isPlanning) {
      setPlanningProgress(10);
      return;
    }
    const interval = setInterval(() => {
      setPlanningProgress((prev) => {
        if (prev >= 90) return prev;
        const jump = Math.floor(Math.random() * 9) + 4;
        return Math.min(90, prev + jump);
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlanning]);

  // Persist state to sessionStorage on change
  useEffect(() => {
    if (step >= 8 && step < 10) {
      sessionStorage.removeItem('wizard_step');
      sessionStorage.removeItem('wizard_mode');
      sessionStorage.removeItem('wizard_storyName');
      sessionStorage.removeItem('wizard_category');
      sessionStorage.removeItem('wizard_pastedText');
      sessionStorage.removeItem('wizard_draftIdx');
      sessionStorage.removeItem('wizard_planData');
      sessionStorage.removeItem('wizard_draftStory');
      return;
    }

    sessionStorage.setItem('wizard_step', step);
    sessionStorage.setItem('wizard_mode', wizardMode);
    sessionStorage.setItem('wizard_storyName', storyName);
    sessionStorage.setItem('wizard_category', selectedCategory);
    sessionStorage.setItem('wizard_pastedText', pastedText);
    sessionStorage.setItem('wizard_draftIdx', draftSlideIdx);
    
    if (planData) sessionStorage.setItem('wizard_planData', JSON.stringify(planData));
    else sessionStorage.removeItem('wizard_planData');
    
    if (draftStory) sessionStorage.setItem('wizard_draftStory', JSON.stringify(draftStory));
    else sessionStorage.removeItem('wizard_draftStory');
  }, [step, storyName, selectedCategory, pastedText, planData, draftStory, draftSlideIdx]);

  // Fetch dynamic categories from server (fresh with cache-busting)
  const fetchCategories = async () => {
    setIsRefreshingCategories(true);
    setCategoriesError('');
    try {
      const res = await fetch(`/api/categories?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.success && Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
        setSelectedCategory(prev => {
          if (prev && data.categories.some(c => c.id === prev)) return prev;
          return data.categories[0].id;
        });
      } else {
        setCategoriesError(lang === 'ar' ? 'تعذر تحميل التصنيفات.' : 'Could not load categories.');
      }
    } catch (err) {
      console.warn('Failed to fetch categories:', err);
      setCategoriesError(lang === 'ar' ? 'تعذر الاتصال لتحميل التصنيفات.' : 'Network error loading categories.');
    } finally {
      setIsRefreshingCategories(false);
    }
  };

  // Load dynamic categories on mount & check if resuming a retried draft
  useEffect(() => {
    fetchCategories();
    const resumeId = sessionStorage.getItem('wizard_resumeStoryId');
    const resumeFolder = sessionStorage.getItem('wizard_resumeFolderName');
    if (resumeId) {
      sessionStorage.removeItem('wizard_resumeStoryId');
      sessionStorage.removeItem('wizard_resumeFolderName');
      startPollingJob(resumeId, resumeFolder || resumeId);
    }
    return () => {
      stopAllAudio();
    };
  }, []);

  const handleStep1 = (e) => {
    e.preventDefault();
    if (!storyName.trim()) return;
    fetchCategories();
    setStep(2);
  };

  const handleAnalyzeText = async (overrideComments = '') => {
    setIsPlanning(true);
    setPlanError(null);
    setConfirmSpend(false);
    setStep(4);
    setPlanData(null); // Clear previous plan data
    
    const actualSourceText = (pastedText && pastedText.trim().length > 5) ? pastedText.trim() : storyName.trim();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 110000);

    try {
      const authToken = token || localStorage.getItem('qisas_token');
      const res = await fetch('/api/stories/plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        signal: controller.signal,
        body: JSON.stringify({
          title: storyName,
          category: selectedCategory,
          sourceText: actualSourceText,
          lang,
          comments: overrideComments || redoComments,
          userId: user?.id
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.plan) {
        setPlanData(data.plan);
        // Preserve user-entered title; only fill if user left title blank
        if (!storyName.trim() && data.plan.storyTitle) {
          setStoryName(data.plan.storyTitle);
        }
        if (data.plan.slides) setTotalGenSlides(data.plan.slides.length);
      } else {
        setPlanError({
          message: data.message || (lang === 'ar' ? 'تعذر إعداد خطة المشاهد. يرجى المحاولة مرة أخرى.' : 'Failed to prepare scene plan. Please try again.'),
          errorId: data.errorId || null
        });
      }
    } catch (err) {
      console.error(err);
      setPlanError({
        message: err?.name === 'AbortError'
          ? (lang === 'ar' ? 'انتهت مهلة إعداد خطة المشاهد. يرجى إعادة المحاولة.' : 'Scene planning timed out. Please retry.')
          : (lang === 'ar' ? 'تعذر الاتصال بالخادم لإعداد الخطة.' : 'Network error while preparing scene plan.'),
        errorId: null
      });
    } finally {
      clearTimeout(timeoutId);
      setIsPlanning(false);
    }
  };

  const getAuthorDisplayName = () => {
    if (!user) return lang === 'ar' ? 'فريق قصص' : 'Qisas Team';
    if (user.firstName) {
      return `${user.firstName} ${user.lastName || ''}`.trim();
    }
    return user.username || (user.email ? user.email.split('@')[0] : (lang === 'ar' ? 'فريق قصص' : 'Qisas Team'));
  };

  // Clean up any active polling interval on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, []);

  const startPollingJob = (storyId, folderName) => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    setGenError(null);
    setStep(5);
    setIsGenerating(true);
    setGenStage('text');
    setGenProgressIndex(0);
    if (storyId) {
      sessionStorage.setItem('wizard_resumeStoryId', storyId);
      sessionStorage.setItem('wizard_resumeFolderName', folderName || storyId);
    }

    const pollQueryId = encodeURIComponent(storyId || folderName);
    let consecutiveFailures = 0;

    pollIntervalRef.current = setInterval(async () => {
      try {
        const authToken = token || localStorage.getItem('qisas_token');
        const statusRes = await fetch(`/api/stories/status/${pollQueryId}`, {
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
        });
        const statusData = await statusRes.json().catch(() => ({}));

        if (!statusRes.ok || !statusData.success) {
          consecutiveFailures += 1;
          if (consecutiveFailures >= 5) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
            setIsGenerating(false);
            setGenError({
              message: statusData.message || (lang === 'ar' ? 'انقطع الاتصال بحالة التوليد أو تعذر العثور على المهمة.' : 'Lost connection to generation job or job not found.'),
              errorId: statusData.errorId || null,
              creditDeducted: false
            });
          }
          return;
        }

        consecutiveFailures = 0;

        if (statusData.status === 'processing' || statusData.status === 'queued') {
          if (statusData.stage) {
            const s = String(statusData.stage).toLowerCase();
            if (s.includes('voice')) setGenStage('voice');
            else if (s.includes('image')) setGenStage('image');
            else setGenStage('text');
          }
          if (statusData.slideIndex !== undefined) {
            setGenProgressIndex(statusData.slideIndex);
          }
          if (statusData.totalSlides && statusData.totalSlides > 0) {
            setTotalGenSlides(statusData.totalSlides);
          }
        } else if (statusData.status === 'completed') {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
          sessionStorage.removeItem('wizard_resumeStoryId');
          sessionStorage.removeItem('wizard_resumeFolderName');
          setGenStage('finalize');
          if (statusData.story) {
            setDraftStory(statusData.story);
          }
          setStep(6);
          setIsGenerating(false);
          setSelectedStoryId(storyId || folderName);
          if (refreshUser) refreshUser();
        } else if (statusData.status === 'failed') {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
          sessionStorage.removeItem('wizard_resumeStoryId');
          sessionStorage.removeItem('wizard_resumeFolderName');
          setIsGenerating(false);
          setGenError({
            message: statusData.error || (lang === 'ar' ? 'حدث خطأ غير متوقع أثناء توليد الصور أو الصوت.' : 'An unexpected error occurred while generating art or voice.'),
            errorId: statusData.errorId || null,
            creditDeducted: statusData.creditDeducted === true
          });
        }
      } catch (err) {
        console.error("Polling error", err);
        consecutiveFailures += 1;
        if (consecutiveFailures >= 5) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
          setIsGenerating(false);
          setGenError({
            message: lang === 'ar' ? 'تعذر الاتصال بالخادم لمتابعة التوليد.' : 'Unable to reach server while checking generation progress.',
            errorId: null,
            creditDeducted: false
          });
        }
      }
    }, 2000);
  };

  const handleApprovePlanStartFullGeneration = async () => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    setGenError(null);
    setStep(5);
    setIsGenerating(true);
    setGenStage('text');
    setGenProgressIndex(0);

    const slides = planData ? planData.slides : [];
    const slidesCount = slides.length || 5;
    setTotalGenSlides(slidesCount);

    try {
      const authorDisplayName = getAuthorDisplayName();
      const token = localStorage.getItem('qisas_token');

      // 1. Send all data to start-generation to queue the job
      const startRes = await fetch('/api/stories/start-generation', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ 
          title: storyName.trim() || (planData ? planData.storyTitle : 'New Story'),
          planData: planData,
          settings: {
            category: selectedCategory || 'general',
            isAiGenerated: wizardMode === 'make' || sessionStorage.getItem('wizard_wasAiMade') === 'true',
            narratorVoice: narratorVoice,
            artStyle: artStyle,
            lang: wizardMode === 'make' ? storyLang : lang,
            ageGroup: targetAgeBand,
            userId: user?.id,
            authorName: authorDisplayName
          }
        })
      });
      const startData = await startRes.json();
      
      if (!startRes.ok || !startData.success) {
        setIsGenerating(false);
        setGenError({
          message: startData.message || (lang === 'ar' ? 'تعذر بدء إنشاء القصة.' : 'Failed to start story generation.'),
          errorId: startData.errorId || null,
          creditDeducted: false
        });
        return;
      }
      
      const { storyId, folderName } = startData;
      startPollingJob(storyId, folderName);

    } catch (err) {
      console.error(err);
      setIsGenerating(false);
      setGenError({
        message: err.message || (lang === 'ar' ? 'فشل بدء التوليد.' : 'Failed to start generation.'),
        errorId: null,
        creditDeducted: false
      });
    } finally {
      isStartingRef.current = false;
    }
  };

  const playDraftAudio = () => {
    if (!draftStory) return;
    const currentSlide = draftStory.slides[draftSlideIdx];
    if (!currentSlide) return;

    stopAllAudio();

    if (currentSlide.voiceFile) {
      const audio = new Audio(currentSlide.voiceFile);
      audioRef.current = audio;
      setIsPlayingAudio(true);

      audio.play().catch(() => {
        speakTextFallback(currentSlide.text);
      });

      audio.onended = () => setIsPlayingAudio(false);
    } else {
      speakTextFallback(currentSlide.text);
    }
  };

  const speakTextFallback = (text) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    utterance.onend = () => setIsPlayingAudio(false);
    utterance.onerror = () => setIsPlayingAudio(false);
    setIsPlayingAudio(true);
    window.speechSynthesis.speak(utterance);
  };

  const stopAllAudio = () => {
    if (audioRef.current) audioRef.current.pause();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    setIsPlayingAudio(false);
  };

  const handleDecision = async (action) => {
    stopAllAudio();
    if (!draftStory) return;

    const token = localStorage.getItem('qisas_token');
    const authorDisplayName = getAuthorDisplayName();

    if (action === 'approve') {
      const isAi = wizardMode === 'make' || sessionStorage.getItem('wizard_wasAiMade') === 'true' || draftStory.isAiGenerated === true;
      try {
        const res = await fetch(`/api/stories/${draftStory.id}/status`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ 
            status: 'published',
            userId: user?.id || null,
            authorName: authorDisplayName,
            isAiGenerated: isAi
          })
        });
        const data = await res.json().catch(() => ({}));
        if (data && data.user && updateProfile) {
          updateProfile(data.user);
        } else if (refreshUser) {
          refreshUser();
        }
      } catch (e) {
        console.warn('Story status update error:', e);
      }
      sessionStorage.removeItem('wizard_wasAiMade');
      setDraftStory(null);
      setPlanData(null);
      setOutcomeStatus('saved');
      setStep(8);
    } else if (action === 'private') {
      const isAi = wizardMode === 'make' || sessionStorage.getItem('wizard_wasAiMade') === 'true' || draftStory.isAiGenerated === true;
      try {
        await fetch(`/api/stories/${draftStory.id}/status`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ 
            status: 'private',
            userId: user?.id || null,
            authorName: authorDisplayName,
            isAiGenerated: isAi
          })
        });
      } catch (e) {
        console.warn('Private save error:', e);
      }
      sessionStorage.removeItem('wizard_wasAiMade');
      setDraftStory(null);
      setPlanData(null);
      setOutcomeStatus('saved-private');
      setStep(8);
    } else if (action === 'reject') {
      await fetch(`/api/stories/${draftStory.id}/status`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ status: 'deleted' })
      });
      setDraftStory(null);
      setPlanData(null);
      setOutcomeStatus('deleted');
      setStep(8);
    } else if (action === 'redo') {
      setDraftStory(null);
      setOutcomeStatus('redo');
      setStep(8);
      setTimeout(() => {
        handleAnalyzeText(redoComments);
      }, 1500);
    }
  };

  const isAdminUser = user?.role === 'Admin';
  const currentBalance = user?.freeStoriesLeft ?? 0;
  const remainingAfterGen = Math.max(0, currentBalance - 1);
  const hasZeroBalance = !isAdminUser && currentBalance <= 0;

  const renderPreGenerationCostPanel = () => (
    <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3 mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-bold text-slate-800 dark:text-slate-200">
          {isAdminUser
            ? (lang === 'ar'
                ? 'التكلفة: 1 قصة · قصصك المتاحة: غير محدود'
                : 'Cost: 1 story · Your balance: Unlimited')
            : (lang === 'ar'
                ? `التكلفة: 1 قصة · قصصك المتاحة: ${currentBalance} · المتبقي بعد الإنشاء: ${remainingAfterGen}`
                : `Cost: 1 story · Your balance: ${currentBalance} · Remaining after: ${remainingAfterGen}`)}
        </span>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {lang === 'ar'
          ? 'تُخصم قصة واحدة مرة واحدة فقط عند اكتمال التوليد بنجاح. في حال الفشل أو الإلغاء لا يتم خصم أي قصة.'
          : '1 story is deducted once upon successful completion. No story is deducted on failure or cancellation.'}
      </p>
      {hasZeroBalance ? (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-between gap-2">
          <span>
            {lang === 'ar'
              ? 'لا توجد قصص متاحة في حسابك (0). يرجى شراء باقة للمتابعة.'
              : 'You have 0 stories remaining. Please purchase a story pack to continue.'}
          </span>
          <button
            type="button"
            onClick={() => setCurrentView('pricing')}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold shrink-0"
          >
            {lang === 'ar' ? 'عرض الباقات' : 'View Packages'}
          </button>
        </div>
      ) : (
        <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={confirmInitialSpend}
            onChange={(e) => setConfirmInitialSpend(e.target.checked)}
            className="w-4 h-4 accent-amber-500 rounded"
          />
          <span>
            {lang === 'ar'
              ? 'أفهم أنه سيتم خصم قصة واحدة عند اكتمال الإنشاء بنجاح'
              : 'I understand 1 story will be deducted on successful completion'}
          </span>
        </label>
      )}
    </div>
  );

  const progressPercent = Math.round((genProgressIndex / totalGenSlides) * 100);

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <div className="glass-panel p-10 rounded-3xl space-y-4 animate-pulse">
          <div className="h-8 w-56 rounded bg-slate-200 dark:bg-slate-800 mx-auto" />
          <div className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className={`max-w-md mx-auto my-16 p-8 text-center glass-panel rounded-3xl space-y-5 ${lang === 'ar' ? 'font-arabic' : ''}`}>
        <Lock className="w-12 h-12 text-amber-500 mx-auto" />
        <h2 className="text-2xl font-black text-slate-900 dark:text-white">
          {lang === 'ar' ? 'يرجى تسجيل الدخول لإنشاء قصة' : 'Sign In Required to Create Stories'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? 'إنشاء القصص بالذكاء الاصطناعي متاح للمستخدمين المسجلين فقط بموافقة ولي الأمر أو المعلم.'
            : 'AI story creation is available exclusively to signed-in adult account holders (parents, guardians, and teachers).'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => openAuthModal && openAuthModal('login')}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-md"
          >
            {lang === 'ar' ? 'تسجيل الدخول / إنشاء حساب' : 'Sign In / Sign Up'}
          </button>
          <button
            type="button"
            onClick={() => setCurrentView('landing')}
            className="px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold text-sm"
          >
            {lang === 'ar' ? 'العودة للرئيسية' : 'Go Home'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      
      {/* Header Progress Bar (Synchronized 8 Total Steps) */}
      {step > 0 && step < 10 && (
      <div className="glass-panel p-6 rounded-3xl mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className={`text-xl font-black text-slate-900 dark:text-white ${lang === 'ar' ? 'font-arabic' : ''} flex items-center gap-2`}>
            <Sparkles className="w-5 h-5 text-amber-500" />
            {t('wizardTitle')}
          </h2>
          <span className={`${lang === 'ar' ? 'font-arabic' : ''} font-bold text-sm px-3.5 py-1.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400`}>
            {lang === 'ar' ? `الخطوة ${step} من 8` : `Step ${step} of 8`}
          </span>
        </div>
        <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
          <div
            className="bg-gradient-to-r from-amber-500 via-indigo-600 to-emerald-500 h-full transition-all duration-500"
            style={{ width: `${(step / 8) * 100}%` }}
          ></div>
        </div>
      </div>
      )}

      {/* STEP 0: Mode Selection */}
      {step === 0 && (
        <div className="glass-panel p-8 rounded-3xl space-y-8 animate-fade-in text-center">
          <h3 className={`text-3xl font-black text-slate-900 dark:text-white ${lang === 'ar' ? 'font-arabic' : ''}`}>
            {lang === 'ar' ? 'مرحباً بك في صانع القصص' : 'Welcome to Story Maker'}
          </h3>
          <p className="text-slate-600 dark:text-slate-300 text-lg">
            {lang === 'ar' ? 'كيف تود إنشاء قصتك اليوم؟' : 'How would you like to create your story today?'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
            <button
              onClick={() => { 
                sessionStorage.setItem('wizard_wasAiMade', 'true');
                setWizardMode('make'); 
                fetchCategories();
                setStep(10); 
              }}
              className="p-8 rounded-3xl border-4 border-transparent bg-gradient-to-br from-amber-400/20 to-amber-600/20 hover:from-amber-400 hover:to-amber-600 hover:text-white transition-all group flex flex-col items-center gap-4 shadow-lg hover:shadow-amber-500/50"
            >
              <div className="w-20 h-20 rounded-full bg-amber-500 flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                <Wand2 className="w-10 h-10" />
              </div>
              <h4 className={`text-2xl font-black ${lang === 'ar' ? 'font-arabic' : ''}`}>
                {lang === 'ar' ? 'تأليف قصة جديدة بالذكاء الاصطناعي' : 'Make a Story'}
              </h4>
              <p className="text-sm opacity-80">
                {lang === 'ar' ? 'دع الذكاء الاصطناعي يكتب لك القصة من الصفر بناءً على أفكارك وشخصياتك.' : 'Let AI write a story from scratch based on your ideas.'}
              </p>
            </button>
            <button
              onClick={() => { 
                sessionStorage.removeItem('wizard_wasAiMade');
                setWizardMode('convert'); 
                setStep(1); 
              }}
              className="p-8 rounded-3xl border-4 border-transparent bg-gradient-to-br from-indigo-400/20 to-indigo-600/20 hover:from-indigo-400 hover:to-indigo-600 hover:text-white transition-all group flex flex-col items-center gap-4 shadow-lg hover:shadow-indigo-500/50"
            >
              <div className="w-20 h-20 rounded-full bg-indigo-500 flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                <FileText className="w-10 h-10" />
              </div>
              <h4 className={`text-2xl font-black ${lang === 'ar' ? 'font-arabic' : ''}`}>
                {lang === 'ar' ? 'تحويل نص جاهز إلى قصة مصورة ومسموعة' : 'Convert a Story'}
              </h4>
              <p className="text-sm opacity-80">
                {lang === 'ar' ? 'تحويل نص جاهز أو ملف أو مقال إلى قصة مصورة ومسموعة مع استخراج المشاهد.' : 'Convert existing text, files, or links into an illustrated & voiced story.'}
              </p>
            </button>
          </div>
        </div>
      )}

      {/* MAKE A STORY - Step 10: Form */}
      {step === 10 && (
        <div className="glass-panel p-8 rounded-3xl space-y-6 animate-fade-in">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4 mb-6">
            <h3 className={`text-2xl font-black text-slate-900 dark:text-white ${lang === 'ar' ? 'font-arabic' : ''}`}>
              {lang === 'ar' ? 'بناء قصة جديدة' : 'Make a New Story'}
            </h3>
            <button onClick={() => setStep(0)} className="px-4 py-2 bg-slate-200 dark:bg-slate-700 rounded-lg text-sm font-bold">
              {lang === 'ar' ? 'عودة' : 'Back'}
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'عنوان القصة' : 'Story Title'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'مثال: مغامرة الفارس الشجاع' : 'Example: The Brave Knight Adventure'}</div></div>
              </label>
              <input type="text" value={storyName} onChange={e => setStoryName(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'أدخل العنوان...' : 'Enter title...'}/>
            </div>
            
            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'التصنيف' : 'Category'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'اختر تصنيف القصة' : 'Choose story category'}</div></div>
              </label>
              {isRefreshingCategories && categories.length === 0 ? (
                <div className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border text-sm text-slate-500">
                  {lang === 'ar' ? 'جاري تحميل التصنيفات...' : 'Loading categories...'}
                </div>
              ) : categoriesError && categories.length === 0 ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-rose-500 font-bold">{categoriesError}</span>
                  <button type="button" onClick={fetchCategories} className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold">
                    {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                  </button>
                </div>
              ) : (
                <select
                  value={selectedCategory}
                  onChange={e => { setSelectedCategory(e.target.value); setCategoryValidationError(''); }}
                  aria-label={lang === 'ar' ? 'التصنيف' : 'Category'}
                  className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border"
                >
                  <option value="" disabled>{lang === 'ar' ? 'اختر تصنيف القصة...' : 'Select a category...'}</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name?.[lang] || cat.name?.en || cat.name?.ar || cat.id}</option>
                  ))}
                </select>
              )}
              {categoryValidationError && (
                <p className="text-xs text-rose-600 font-bold">{categoryValidationError}</p>
              )}
            </div>

            {/* Target Age Band & Story Language (P2-6) */}
            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 block">
                {lang === 'ar' ? 'الفئة العمرية المستهدفة' : 'Target Reader Age'}
              </label>
              <select
                value={targetAgeBand}
                onChange={e => setTargetAgeBand(e.target.value)}
                aria-label={lang === 'ar' ? 'الفئة العمرية المستهدفة' : 'Target Reader Age'}
                className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border"
              >
                <option value="3-5">{lang === 'ar' ? '3–5 سنوات (بسيط جداً)' : 'Ages 3–5 (Early Reader)'}</option>
                <option value="6-8">{lang === 'ar' ? '6–8 سنوات (متوسط)' : 'Ages 6–8 (Developing)'}</option>
                <option value="9-12">{lang === 'ar' ? '9–12 سنة (متقدم)' : 'Ages 9–12 (Fluent)'}</option>
              </select>
            </div>

            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 block">
                {lang === 'ar' ? 'لغة القصة' : 'Story Language'}
              </label>
              <select
                value={storyLang}
                onChange={e => setStoryLang(e.target.value)}
                aria-label={lang === 'ar' ? 'لغة القصة' : 'Story Language'}
                className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border"
              >
                <option value="ar">{lang === 'ar' ? 'العربية' : 'Arabic'}</option>
                <option value="en">{lang === 'ar' ? 'الإنجليزية' : 'English'}</option>
              </select>
            </div>

            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'الفكرة الرئيسية' : 'Main Idea'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'عن ماذا تتحدث القصة بكلمات قليلة؟' : 'What is the story about in a few words?'}</div></div>
              </label>
              <input type="text" value={mainIdea} onChange={e => setMainIdea(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'مثال: فتى يجد سيفاً سحرياً' : 'e.g. A boy finding a magical sword'}/>
            </div>
            
            <div className="space-y-2 relative md:col-span-2">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'أحداث القصة' : 'Story Events'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'اكتب باختصار الأحداث التي تريدها في القصة' : 'Briefly describe the events you want to happen'}</div></div>
              </label>
              <textarea rows="3" value={eventsText} onChange={e => setEventsText(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'مثال: يتجول الفتى في الغابة ويقابل جنية ويحل لغزاً...' : 'e.g. The boy wanders into the forest, meets a fairy, and solves a riddle...'}></textarea>
            </div>
            
            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'المكان' : 'Location'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'مثال: غابة سحرية، مدينة حديثة' : 'Example: Magical Forest, Modern City'}</div></div>
              </label>
              <input type="text" value={locationText} onChange={e => setLocationText(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'المكان...' : 'Location...'}/>
            </div>
            
            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'الزمان' : 'Time Period'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'مثال: في العصور الوسطى، المستقبل' : 'Example: Middle Ages, Future'}</div></div>
              </label>
              <input type="text" value={timePeriod} onChange={e => setTimePeriod(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'الزمان...' : 'Time Period...'}/>
            </div>

            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'العبرة (الهدف)' : 'Moral'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'الدرس المستفاد من القصة' : 'The lesson learned'}</div></div>
              </label>
              <input type="text" value={moralText} onChange={e => setMoralText(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'مثال: كن صادقاً دائماً' : 'e.g. Always be honest'}/>
            </div>

            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'النهاية' : 'Outcome'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'كيف تنتهي القصة؟ سعيد؟ غامض؟' : 'How does it end? Happy? Mysterious?'}</div></div>
              </label>
              <input type="text" value={outcomeText} onChange={e => setOutcomeText(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'النهاية...' : 'Outcome...'}/>
            </div>

            <div className="space-y-2 relative md:col-span-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  {lang === 'ar' ? 'الشخصيات' : 'Characters'}
                  <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'أضف شخصيات القصة وتفاصيلهم' : 'Add story characters and their details'}</div></div>
                </label>
                <button onClick={() => setCharactersList([...charactersList, { name: '', gender: '', age: '', clothes: '', visuals: '' }])} className="px-3 py-1.5 bg-amber-500 text-white rounded-lg text-xs font-bold flex items-center gap-1">
                  <Plus className="w-4 h-4"/> {lang === 'ar' ? 'إضافة شخصية' : 'Add Character'}
                </button>
              </div>
              <div className="space-y-3">
                {charactersList.map((c, i) => (
                  <div key={i} className="p-4 bg-slate-50 dark:bg-slate-800 rounded-xl border flex flex-col gap-3">
                    <div className="flex justify-between items-center">
                      <h4 className="font-bold text-sm">{lang === 'ar' ? `الشخصية ${i+1}` : `Character ${i+1}`}</h4>
                      <button onClick={() => setCharactersList(charactersList.filter((_, idx) => idx !== i))} className="text-red-500 hover:text-red-700">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <input type="text" placeholder={lang === 'ar' ? 'الاسم' : 'Name'} value={c.name} onChange={e => { const n = [...charactersList]; n[i].name = e.target.value; setCharactersList(n); }} className="p-2 border rounded-lg text-sm bg-white dark:bg-slate-900"/>
                      <select value={c.gender} onChange={e => { const n = [...charactersList]; n[i].gender = e.target.value; setCharactersList(n); }} className="p-2 border rounded-lg text-sm bg-white dark:bg-slate-900 text-slate-500">
                        <option value="">{lang === 'ar' ? 'الجنس' : 'Gender'}</option>
                        <option value="Male">{lang === 'ar' ? 'ذكر' : 'Male'}</option>
                        <option value="Female">{lang === 'ar' ? 'أنثى' : 'Female'}</option>
                      </select>
                      <input type="text" placeholder={lang === 'ar' ? 'العمر' : 'Age'} value={c.age} onChange={e => { const n = [...charactersList]; n[i].age = e.target.value; setCharactersList(n); }} className="p-2 border rounded-lg text-sm bg-white dark:bg-slate-900"/>
                      <input type="text" placeholder={lang === 'ar' ? 'الملابس' : 'Clothes'} value={c.clothes} onChange={e => { const n = [...charactersList]; n[i].clothes = e.target.value; setCharactersList(n); }} className="p-2 border rounded-lg text-sm bg-white dark:bg-slate-900"/>
                    </div>
                    <input type="text" placeholder={lang === 'ar' ? 'تفاصيل مرئية (مثل عيون خضراء، طويل)' : 'Visual details (e.g. green eyes, tall)'} value={c.visuals} onChange={e => { const n = [...charactersList]; n[i].visuals = e.target.value; setCharactersList(n); }} className="w-full p-2 border rounded-lg text-sm bg-white dark:bg-slate-900"/>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'مستوى اللغة' : 'Language Difficulty'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'اختر مستوى اللغة للقصة' : 'Choose the language level for the story'}</div></div>
              </label>
              <select value={languageDifficulty} onChange={e => setLanguageDifficulty(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border">
                <option value="Beginner">{lang === 'ar' ? 'مبتدئ' : 'Beginner'}</option>
                <option value="Normal">{lang === 'ar' ? 'عادي' : 'Normal'}</option>
                <option value="Advanced">{lang === 'ar' ? 'متقدم' : 'Advanced'}</option>
              </select>
            </div>

            <div className="space-y-2 relative">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'التركيز النحوي' : 'Grammar Focus'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'مثال: أفعال الماضي، الصفات' : 'Example: Past tense, Adjectives'}</div></div>
              </label>
              <input type="text" value={grammarFocus} onChange={e => setGrammarFocus(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'مثال: أفعال الماضي' : 'e.g. Past tense verbs'}/>
            </div>

            <div className="space-y-2 relative md:col-span-2">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'قائمة المفردات' : 'Vocab List'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'اكتب كلمات مفصولة بفاصلة لدمجها في القصة' : 'Comma-separated words to include in the story'}</div></div>
              </label>
              <input type="text" value={vocabList} onChange={e => setVocabList(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'مثال: سيف، قديم، شجاعة' : 'e.g. sword, ancient, bravery'}/>
            </div>

            <div className="space-y-2 relative md:col-span-2">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                {lang === 'ar' ? 'جمل ثابتة' : 'Fixed Lines'}
                <div className="group relative cursor-pointer"><Info className="w-4 h-4 text-amber-500"/><div className="hidden group-hover:block absolute bottom-full mb-2 w-64 p-2 bg-black text-white text-xs rounded z-10">{lang === 'ar' ? 'جمل يجب أن تذكر كما هي' : 'Sentences that must appear exactly as written'}</div></div>
              </label>
              <textarea rows="2" value={fixedLines} onChange={e => setFixedLines(e.target.value)} className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border" placeholder={lang === 'ar' ? 'مثال: "أنا سيد السيف!"' : 'e.g. \'I am the master of the sword!\''}></textarea>
            </div>
          </div>
          
          {/* Child-safety & moderation notice (A-4) */}
          <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5 mt-4">
            <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <span>
              {lang === 'ar' ? (
                <>سلامة الأطفال أولاً: يرجى التأكد من ملاءمة الفكرة والشخصيات للأطفال (3–12 سنة) وخلوها من العنف أو المحتوى غير اللائق. يمكنك الإبلاغ عن أي محتوى غير مناسب عبر <span dir="ltr" className="inline-block font-mono">support@msoms.ai</span>.</>
              ) : (
                <>Child Safety First: Please ensure your story idea and characters are appropriate for children (ages 3–12) and free from violence or unsuitable themes. Report any unsafe output via <span dir="ltr" className="inline-block font-mono">support@msoms.ai</span>.</>
              )}
            </span>
          </div>

          {renderPreGenerationCostPanel()}

          <div className="flex justify-end pt-4 mt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              onClick={async () => {
                if (!selectedCategory) {
                  setCategoryValidationError(lang === 'ar' ? 'يرجى اختيار تصنيف القصة أولاً.' : 'Please select a story category first.');
                  return;
                }
                if (hasZeroBalance || !confirmInitialSpend) return;
                setCategoryValidationError('');
                setIsGeneratingText(true);
                setStep(11);
                try {
                  const authToken = token || localStorage.getItem('qisas_token');
                  const res = await fetch('/api/stories/generate-text', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
                    },
                    body: JSON.stringify({
                      title: storyName, category: selectedCategory, characters: charactersList,
                      mainIdea, events: eventsText, location: locationText, timePeriod,
                      moral: moralText, outcome: outcomeText, languageDifficulty,
                      grammarFocus, vocabList, fixedLines, lang: storyLang, ageGroup: targetAgeBand
                    })
                  });
                  const data = await res.json();
                  if (data.success && data.storyText) {
                    setPastedText(data.storyText);
                    setStep(12);
                  } else {
                    setStep(10);
                    alert("Failed to generate text.");
                  }
                } catch (err) {
                  console.error(err);
                  setStep(10);
                } finally {
                  setIsGeneratingText(false);
                }
              }}
              disabled={isGeneratingText || !storyName || !confirmInitialSpend || hasZeroBalance}
              className={`px-8 py-3.5 rounded-xl text-white font-bold transition-all shadow-lg flex items-center gap-2 ${
                isGeneratingText || !storyName || !confirmInitialSpend || hasZeroBalance
                  ? 'bg-slate-400 cursor-not-allowed opacity-60'
                  : 'bg-amber-500 hover:bg-amber-600'
              }`}
            >
              <Wand2 className="w-5 h-5"/>
              <span>{lang === 'ar' ? 'توليد القصة بالذكاء الاصطناعي' : 'Generate Story with AI'}</span>
            </button>
          </div>
        </div>
      )}

      {/* MAKE A STORY - Step 11: Loading Text */}
      {step === 11 && (
        <div className={`glass-panel p-10 sm:p-14 rounded-3xl text-center space-y-8 animate-fade-in ${lang === 'ar' ? 'font-arabic' : ''}`}>
          <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-4 border-amber-500/20 border-t-amber-500 animate-spin"></div>
            <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-amber-500 to-indigo-600 flex items-center justify-center text-white shadow-xl">
              <Wand2 className="w-8 h-8 animate-pulse text-amber-200" />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-2xl font-black text-slate-900 dark:text-white">
              {textGenProgress < 30
                ? (lang === 'ar' ? 'تحليل الأفكار وتجهيز شخصيات القصة... 💡' : 'Analyzing ideas and preparing story characters... 💡')
                : textGenProgress < 60
                ? (lang === 'ar' ? 'نسج الحبكة وبناء أحداث القصة المشوقة... ✍️📖' : 'Crafting narrative plot and events... ✍️📖')
                : textGenProgress < 85
                ? (lang === 'ar' ? 'ضبط الفصاحة اللغوية والتشكيل الكامل للحركات... ✨' : 'Polishing language and complete vowelization... ✨')
                : (lang === 'ar' ? 'المراجعة النهائية وتجهيز نص القصة... 🌟' : 'Final review and preparing story text... 🌟')}
            </h3>
            <p className="text-sm font-bold text-amber-600 dark:text-amber-400">
              {lang === 'ar'
                ? 'جاري تأليف حكاية ممتعة وملهمة تناسب الأطفال وفق معطياتك...'
                : 'Composing an engaging, educational story tailored to your inputs...'}
            </p>
          </div>

          {/* Progress Bar */}
          <div className="max-w-md mx-auto space-y-2 pt-2">
            <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
              <span>{lang === 'ar' ? 'جاري التأليف والكتابة...' : 'Writing in progress...'}</span>
              <span>{textGenProgress}%</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-700 h-3 rounded-full overflow-hidden p-0.5">
              <div
                className="bg-gradient-to-r from-amber-500 via-orange-500 to-indigo-600 h-full rounded-full transition-all duration-500"
                style={{ width: `${textGenProgress}%` }}
              ></div>
            </div>
          </div>
        </div>
      )}

      {/* MAKE A STORY - Step 12: Review Text */}
      {step === 12 && (
        <div className={`glass-panel p-8 rounded-3xl space-y-6 animate-fade-in ${lang === 'ar' ? 'font-arabic' : ''}`}>
          <div className="flex items-center justify-between border-b pb-4">
            <h3 className="text-2xl font-black text-slate-900 dark:text-white">
              {lang === 'ar' ? 'مراجعة النص المولد' : 'Review Generated Text'}
            </h3>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600">
              {lang === 'ar' ? 'يمكنك قراءة وتعديل أي جزء من النص قبل المتابعة' : 'You can review and edit text before proceeding'}
            </span>
          </div>
          <textarea
            rows="10"
            value={pastedText}
            onChange={e => setPastedText(e.target.value)}
            className="w-full p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border text-base font-medium leading-relaxed focus:ring-2 focus:ring-amber-500 outline-none"
          ></textarea>
          
          <div className="flex items-center justify-between pt-4 border-t">
            <button
              onClick={() => setStep(10)}
              className="px-6 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-sm transition-colors"
            >
              {lang === 'ar' ? 'تعديل المدخلات' : 'Modify Story'}
            </button>
            <button
              onClick={() => {
                sessionStorage.setItem('wizard_wasAiMade', 'true');
                setWizardMode('convert');
                setInputMethod('paste');
                setStep(4);
                handleAnalyzeText();
              }}
              className="px-8 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center gap-2 shadow-lg hover:shadow-indigo-500/30 transition-all hover:scale-105 active:scale-95"
            >
              <span>{lang === 'ar' ? 'تحويل النص إلى قصة مصورة ومسموعة' : 'Convert to Story'}</span>
              {lang === 'ar' ? <ArrowLeft className="w-5 h-5"/> : <ArrowRight className="w-5 h-5"/>}
            </button>
          </div>
        </div>
      )}



      {/* STEP 1: Story Name Input */}
      {step === 1 && (
        <form onSubmit={handleStep1} className="glass-panel p-8 rounded-3xl space-y-6 animate-fade-in">
          <h3 className={`text-2xl font-black text-slate-900 dark:text-white ${lang === 'ar' ? 'font-arabic' : ''}`}>
            {lang === 'ar' ? 'الخطوة 1: اسم القصة ورسالتها' : 'Step 1: Story Title & Topic'}
          </h3>
          <div>
            <input
              type="text"
              required
              value={storyName}
              onChange={(e) => setStoryName(e.target.value)}
              placeholder={t('step1Placeholder')}
              className={`w-full px-5 py-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-lg font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white ${lang === 'ar' ? 'font-arabic' : ''}`}
            />
          </div>
          <div className={`flex justify-between`}>
            <button
              type="button"
              onClick={() => setStep(0)}
              className="px-6 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold"
            >
              {lang === 'ar' ? 'عودة (Back)' : 'Back'}
            </button>
            <button
              type="submit"
              disabled={!storyName.trim()}
              className={`px-8 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-bold transition-all shadow-lg flex items-center gap-2 ${lang === 'ar' ? 'font-arabic' : ''}`}
            >
              <span>{lang === 'ar' ? 'التالي: اختيار التصنيف' : 'Next: Choose Category'}</span>
              {lang === 'ar' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </form>
      )}

      {/* STEP 2: Category Selection */}
      {step === 2 && (
        <div className="glass-panel p-8 rounded-3xl space-y-6 animate-fade-in">
          <div className="flex items-center justify-between">
            <h3 className={`text-2xl font-black text-slate-900 dark:text-white ${lang === 'ar' ? 'font-arabic' : ''}`}>
              {lang === 'ar' ? 'الخطوة 2: اختيار تصنيف القصة' : 'Step 2: Select Story Category'}
            </h3>
            {user?.role === 'Admin' && (
              <button
                type="button"
                onClick={fetchCategories}
                disabled={isRefreshingCategories}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-all flex items-center gap-1.5 text-xs font-bold shadow-sm"
                title={lang === 'ar' ? 'تحديث قائمة التصنيفات' : 'Refresh categories list'}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCategories ? 'animate-spin text-amber-500' : ''}`} />
                <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {categories.map((cat) => {
              const IconComp = getCategoryIconComponent(cat.icon);
              const isSelected = selectedCategory === cat.id;
              const colorClass = cat.color || 'bg-indigo-600 text-white';
              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex flex-col items-center justify-center text-center gap-3 ${
                    isSelected
                      ? 'border-amber-500 bg-amber-500/10 shadow-lg scale-105'
                      : 'border-slate-200 dark:border-slate-800 hover:border-amber-500/50'
                  }`}
                >
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colorClass}`}>
                    <IconComp className="w-6 h-6" />
                  </div>
                  <span className={`font-bold text-sm text-slate-900 dark:text-white ${lang === 'ar' ? 'font-arabic' : ''}`}>
                    {cat.name[lang] || cat.name.en || cat.name.ar}
                  </span>
                </div>
              );
            })}
          </div>
          <div className={`flex justify-between pt-4 ${lang === 'ar' ? 'font-arabic' : ''}`}>
            <button
              onClick={() => setStep(1)}
              className="px-6 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold"
            >
              {lang === 'ar' ? 'السابق' : 'Previous'}
            </button>
            <button
              onClick={() => setStep(3)}
              className="px-8 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition-all shadow-lg flex items-center gap-2"
            >
              <span>{lang === 'ar' ? 'التالي: مصدر القصة' : 'Next: Content Source'}</span>
              {lang === 'ar' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Content Source Option */}
      {step === 3 && (
        <div className={`glass-panel p-8 rounded-3xl space-y-6 animate-fade-in ${lang === 'ar' ? 'font-arabic' : ''}`}>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white">
            {lang === 'ar' ? 'الخطوة 3: تحديد مصدر نص القصة' : 'Step 3: Choose Story Text Source'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              onClick={() => { setInputMethod('paste'); setPlanData(null); }}
              className={`p-4 rounded-2xl border-2 font-bold text-sm flex flex-col items-center gap-2 ${
                inputMethod === 'paste' ? 'border-amber-500 bg-amber-500/10 text-amber-600' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <FileText className="w-6 h-6" />
              {lang === 'ar' ? 'كتابة / لصق النص' : 'Type / Paste Text'}
            </button>
            <button
              onClick={() => { setInputMethod('upload'); setPlanData(null); }}
              className={`p-4 rounded-2xl border-2 font-bold text-sm flex flex-col items-center gap-2 ${
                inputMethod === 'upload' ? 'border-amber-500 bg-amber-500/10 text-amber-600' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <Upload className="w-6 h-6" />
              {lang === 'ar' ? 'رفع ملف PDF / Word' : 'Upload PDF / Word'}
            </button>
            <button
              onClick={() => { setInputMethod('link'); setPlanData(null); }}
              className={`p-4 rounded-2xl border-2 font-bold text-sm flex flex-col items-center gap-2 ${
                inputMethod === 'link' ? 'border-amber-500 bg-amber-500/10 text-amber-600' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <LinkIcon className="w-6 h-6" />
              {lang === 'ar' ? 'رابط موقع' : 'Web Link'}
            </button>
          </div>

          {inputMethod === 'paste' && (
            <textarea
              rows="5"
              value={pastedText}
              onChange={(e) => { setPastedText(e.target.value); setPlanData(null); }}
              placeholder={lang === 'ar' ? 'اكتب أو الصق نص القصة هنا بالكامل...' : 'Type or paste the full story text here...'}
              className="w-full p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
            ></textarea>
          )}

          {inputMethod === 'upload' && (
            <div className="p-8 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-center space-y-4">
              <Upload className="w-10 h-10 mx-auto text-amber-500 mb-2" />
              <input
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;

                  // IMMEDIATELY CLEAR OLD STORY STATE
                  setPastedText('');
                  setPlanData(null);
                  setDraftStory(null);
                  setIsUploading(true);
                  setFileName(lang === 'ar' ? `جاري قراءة واستخراج النص بالذكاء الاصطناعي من ${file.name}...` : `Extracting text with AI from ${file.name}...`);
                  
                  const formData = new FormData();
                  formData.append('file', file);

                  try {
                    const authToken = token || localStorage.getItem('qisas_token');
                    const res = await fetch('/api/upload', {
                      method: 'POST',
                      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
                      body: formData
                    });
                    const data = await res.json();
                    if (data.success && data.text) {
                      setPastedText(data.text);
                      setFileName(lang === 'ar' ? `تم رفع الملف واستخراج نص القصة بنجاح ✓ (${data.text.length} حرف)` : `File uploaded & story text extracted ✓ (${data.text.length} chars)`);
                    } else {
                      setFileName(lang === 'ar' ? `فشل الاستخراج من ${file.name}` : `Extraction failed for ${file.name}`);
                    }
                  } catch (err) {
                    console.error('File upload error:', err);
                    setFileName(lang === 'ar' ? `حدث خطأ أثناء رفع ${file.name}` : `Error uploading ${file.name}`);
                  } finally {
                    setIsUploading(false);
                  }
                }}
                className="hidden"
                id="file-upload"
              />
              <label htmlFor="file-upload" className="cursor-pointer font-bold text-amber-600 hover:underline block text-base">
                {lang === 'ar' ? 'اضغط هنا لاختيار ملف PDF أو TXT أو Word (الحد الأقصى 10 ميجابايت)' : 'Click here to choose a PDF, TXT, or Word file (Max 10 MB)'}
              </label>

              {fileName && (
                <div className={`p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm font-bold ${lang === 'ar' ? 'font-arabic' : ''} text-center flex items-center justify-center gap-2`}>
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  <span>{fileName}</span>
                </div>
              )}
            </div>
          )}

          {inputMethod === 'link' && (
            <div className="space-y-2">
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com/story.pdf"
                className="w-full p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                {lang === 'ar'
                  ? 'تنبيه: استخدم فقط روابط عامة موثوقة ومناسبة للأطفال.'
                  : 'Warning: Only paste trusted public URLs with child-safe content.'}
              </p>
            </div>
          )}

          {/* Child-safety & moderation notice (A-4) */}
          <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <span>
              {lang === 'ar'
                ? 'إرشاد السلامة: تأكد من ملاءمة النص المرفوع للأطفال (3–12 سنة) وخلوه من العنف أو المحتوى غير اللائق. للإبلاغ عن أي مخالفة: support@msoms.ai.'
                : 'Safety Notice: Ensure uploaded text is suitable for children (ages 3–12) and free from violence or inappropriate themes. Report issues to support@msoms.ai.'}
            </span>
          </div>

          {renderPreGenerationCostPanel()}

          <div className="flex justify-between pt-4">
            <button
              onClick={() => setStep(2)}
              className="px-6 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold"
            >
              {lang === 'ar' ? 'السابق' : 'Previous'}
            </button>
            <button
              onClick={() => handleAnalyzeText()}
              disabled={isUploading || !confirmInitialSpend || hasZeroBalance || (inputMethod === 'paste' && !pastedText.trim()) || (inputMethod === 'upload' && !pastedText.trim())}
              className={`px-8 py-3.5 rounded-xl text-white font-bold transition-all shadow-lg flex items-center gap-2 ${
                isUploading || !confirmInitialSpend || hasZeroBalance || (inputMethod === 'paste' && !pastedText.trim()) || (inputMethod === 'upload' && !pastedText.trim())
                  ? 'bg-amber-300 cursor-not-allowed opacity-50'
                  : 'bg-amber-500 hover:bg-amber-600'
              }`}
            >
              <Wand2 className={`w-5 h-5 ${isUploading ? 'animate-spin' : ''}`} />
              <span>{isUploading ? (lang === 'ar' ? 'جاري الاستخراج...' : 'Extracting...') : (lang === 'ar' ? 'دراسة النص وإعداد الخطة' : 'Analyze Text & Plan')}</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Character & Verbatim Slide Breakdown Review */}
      {step === 4 && (
        <div className={`glass-panel p-8 rounded-3xl space-y-6 animate-fade-in ${lang === 'ar' ? 'font-arabic' : ''}`}>
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
            <h3 className="text-2xl font-black text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الخطوة 4: مراجعة وتقسيم المشاهد وقائمة الشخصيات' : 'Step 4: Review Scenes & Character List'}
            </h3>
            <span className="font-bold text-xs px-3 py-1 rounded-full bg-amber-500/20 text-amber-600">
              {lang === 'ar' ? 'تدقيق النص الأصلي 🔍' : 'Original Text Breakdown 🔍'}
            </span>
          </div>

          {planError && !isPlanning ? (
            <div className="p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center">
                <X className="w-7 h-7" />
              </div>
              <h4 className="text-xl font-black text-slate-900 dark:text-white">
                {lang === 'ar' ? 'تعذر إعداد خطة المشاهد' : 'Scene Planning Could Not Complete'}
              </h4>
              <p className="text-sm text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 max-w-md mx-auto">
                {planError.message}
              </p>
              {planError.errorId && (
                <p dir="ltr" className="text-xs font-mono text-slate-500">
                  {planError.errorId}
                </p>
              )}
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {lang === 'ar' ? 'لم يتم خصم أي قصة من حسابك، وتم الاحتفاظ بالنص.' : 'No story was deducted from your account, and your text is preserved.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleAnalyzeText()}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow"
                >
                  {lang === 'ar' ? 'إعادة المحاولة' : 'Retry Planning'}
                </button>
                <button
                  type="button"
                  onClick={() => { setPlanError(null); setStep(3); }}
                  className="px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm"
                >
                  {lang === 'ar' ? 'العودة إلى النص' : 'Back to Source Text'}
                </button>
              </div>
            </div>
          ) : isPlanning || !planData ? (
            <div className="p-10 sm:p-14 text-center space-y-6 animate-fade-in">
              <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-amber-500/20 border-t-amber-500 animate-spin"></div>
                <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-amber-500 to-indigo-600 flex items-center justify-center text-white shadow-xl">
                  <Wand2 className="w-8 h-8 animate-pulse text-amber-200" />
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  {planningProgress < 35
                    ? (lang === 'ar' ? 'تحليل فصول وأحداث القصة واستخراج السياق الدرامي... 📖' : 'Analyzing story structure and sequence of events... 📖')
                    : planningProgress < 70
                    ? (lang === 'ar' ? 'تحديد الشخصيات وتوليد الأفاتار والملامح البصرية الثابتة... 🎨' : 'Extracting characters & generating visual consistency profiles... 🎨')
                    : (lang === 'ar' ? 'تقسيم المشاهد حرفياً وصياغة التوجيهات الفنية للرسام... ✨' : 'Segmenting scenes into verbatim slides ready for production... ✨')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 font-medium max-w-md mx-auto">
                  {lang === 'ar'
                    ? 'يقوم الذكاء الاصطناعي بدراسة النص بدون أي اختصار، وبناء الخطة الفنية الكاملة للشخصيات والمشاهد...'
                    : 'AI is analyzing the verbatim text to extract characters and segment all story scenes...'}
                </p>
              </div>

              {/* Dynamic Progress Bar */}
              <div className="max-w-md mx-auto space-y-2">
                <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
                  <span>{lang === 'ar' ? 'جاري إعداد الخطة الفنية' : 'Preparing Story Plan'}</span>
                  <span className="text-amber-600 dark:text-amber-400">{planningProgress}%</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-3 rounded-full overflow-hidden p-0.5">
                  <div
                    className="bg-gradient-to-r from-amber-500 via-orange-500 to-indigo-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${planningProgress}%` }}
                  ></div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              
              {/* Characters List Section & Visual Consistency Dossier */}
              <div className="p-5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="font-black text-indigo-700 dark:text-indigo-300 text-base flex items-center gap-2">
                    <Users className="w-5 h-5" />
                    <span>{lang === 'ar' ? 'دليل الشخصيات وتوحيد المظهر البصري (Character Consistency Model Sheet):' : 'Character Consistency Model Sheet:'}</span>
                  </h4>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 shrink-0">
                    {lang === 'ar' ? 'ضمان ثبات المظهر عبر كافة المشاهد 🎨' : 'Cross-slide visual consistency 🎨'}
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  {planData.characters && planData.characters.map((c, i) => (
                    <div key={i} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-800 space-y-2 shadow-sm">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-12 h-12 rounded-full overflow-hidden bg-indigo-100 dark:bg-indigo-900 flex items-center justify-center shrink-0">
                            {c.avatarUrl ? (
                              <img src={c.avatarUrl} alt={c.name} className="w-full h-full object-cover" />
                            ) : (
                              <User className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                            )}
                          </div>
                          <span className="font-bold text-slate-900 dark:text-white text-sm">
                            {c.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                            {c.role}
                          </span>
                          <button
                            onClick={() => {
                              setEditingCharIndex(i);
                              setEditingCharText(c.visualProfile || '');
                            }}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
                            title="Edit Character"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      
                      {editingCharIndex === i && (
                        <div className="mt-2 space-y-2 animate-fade-in">
                          <textarea
                            value={editingCharText}
                            onChange={(e) => setEditingCharText(e.target.value)}
                            className="w-full text-xs p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            rows="3"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setEditingCharIndex(null)}
                              className="px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center gap-1"
                            >
                              <X className="w-3 h-3" /> {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button
                              onClick={() => {
                                const newPlan = { ...planData };
                                newPlan.characters[i].visualProfile = editingCharText;
                                setPlanData(newPlan);
                                setEditingCharIndex(null);
                              }}
                              className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1"
                            >
                              <Save className="w-3 h-3" /> {lang === 'ar' ? 'حفظ' : 'Save'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Narrator Voice Selector */}
              <div className="p-5 rounded-2xl bg-blue-500/10 border border-blue-500/30 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="font-black text-blue-700 dark:text-blue-300 text-base flex items-center gap-2">
                    <Mic className="w-5 h-5" />
                    <span>{lang === 'ar' ? 'صوت الراوي:' : 'Narrator Voice:'}</span>
                  </h4>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { id: 'male', label: lang === 'ar' ? 'ذكر' : 'Male', icon: '👦' },
                    { id: 'female', label: lang === 'ar' ? 'أنثى' : 'Female', icon: '👧' },
                  ].map((voice) => (
                    <button
                      key={voice.id}
                      onClick={() => setNarratorVoice(voice.id)}
                      className={`p-3 rounded-xl border-2 font-bold text-sm transition-all text-center flex flex-col items-center gap-1 ${
                        narratorVoice === voice.id
                          ? 'border-blue-500 bg-blue-500 text-white shadow-md'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-500/50'
                      }`}
                    >
                      <span className="text-2xl">{voice.icon}</span>
                      <span>{voice.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Art Style Selector */}
              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="font-black text-amber-700 dark:text-amber-300 text-base flex items-center gap-2">
                    <Palette className="w-5 h-5" />
                    <span>{lang === 'ar' ? 'نمط الرسم الفني:' : 'Art Style:'}</span>
                  </h4>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { id: 'Colored Pencil', label: lang === 'ar' ? 'أقلام خشبية' : 'Colored Pencil', icon: '✏️' },
                    { id: 'Watercolor Painting', label: lang === 'ar' ? 'ألوان مائية' : 'Watercolor Painting', icon: '🎨' },
                    { id: '3D Pixar Animation', label: lang === 'ar' ? 'رسوم ثلاثية الأبعاد' : '3D Pixar Animation', icon: '🧸' },
                    { id: 'Anime / Manga', label: lang === 'ar' ? 'أنمي / مانغا' : 'Anime / Manga', icon: '🌸' },
                    { id: 'Oil Painting', label: lang === 'ar' ? 'رسم زيتي' : 'Oil Painting', icon: '🖼️' },
                  ].map((style) => (
                    <button
                      key={style.id}
                      onClick={() => setArtStyle(style.id)}
                      className={`p-3 rounded-xl border-2 font-bold text-sm transition-all text-center flex flex-col items-center gap-1 ${
                        artStyle === style.id
                          ? 'border-amber-500 bg-amber-500 text-white shadow-md'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-amber-500/50'
                      }`}
                    >
                      <span className="text-2xl">{style.icon}</span>
                      <span>{style.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Slide Counts Summary */}
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-bold text-center">
                {lang === 'ar' ? (
                  <>إجمالي عدد مشاهد القصة: <span className="text-xl font-black text-amber-600 mx-1">{planData.slideCount}</span> مشاهد.</>
                ) : (
                  <>Total Story Scenes: <span className="text-xl font-black text-amber-600 mx-1">{planData.slideCount}</span> scenes.</>
                )}
              </div>

              {/* Detailed Verbatim Slides Breakdown */}
              <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                {planData.slides.map((s, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
                    <span className="w-7 h-7 rounded-full bg-amber-500 text-white font-black text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm">{s.title}</h4>
                      <p className="text-xs text-slate-700 dark:text-slate-200 mt-1 leading-relaxed font-medium">{s.text}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Cost & Balance Confirmation Box (A-3) */}
              <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {lang === 'ar' ? 'تكلفة التوليد: 1 قصة (تُخصم مرة واحدة عند اكتمال التوليد بنجاح)' : 'Generation Cost: 1 story (deducted once upon successful generation completion)'}
                  </span>
                  <span className="font-black text-indigo-600 dark:text-indigo-400">
                    {user?.role === 'Admin'
                      ? (lang === 'ar' ? 'القصص المتاحة: غير محدود' : 'Available Stories: Unlimited')
                      : (lang === 'ar'
                          ? `القصص المتاحة: ${user?.freeStoriesLeft ?? 0} | المتبقي بعد التوليد: ${Math.max(0, (user?.freeStoriesLeft ?? 0) - 1)}`
                          : `Available Stories: ${user?.freeStoriesLeft ?? 0} | Remaining After: ${Math.max(0, (user?.freeStoriesLeft ?? 0) - 1)}`)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'القصص المجانية الترحيبية (5 قصص) وباقات القصص لا تنتهي صلاحيتها. في حال فشل التوليد لا يتم خصم أي قصة.'
                    : 'Starter free stories (5 stories) and purchased story packs do not expire. Failed generations never deduct from your balance.'}
                </p>
                {user?.role !== 'Admin' && (user?.freeStoriesLeft ?? 0) <= 0 ? (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-between gap-2">
                    <span>{lang === 'ar' ? 'عدد القصص المتاح لديك 0. يرجى شراء باقة للمتابعة.' : 'You have 0 stories remaining. Please purchase a story pack to continue.'}</span>
                    <button
                      type="button"
                      onClick={() => setCurrentView('pricing')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold shrink-0"
                    >
                      {lang === 'ar' ? 'عرض الباقات' : 'View Packages'}
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={confirmSpend}
                      onChange={(e) => setConfirmSpend(e.target.checked)}
                      className="w-4 h-4 accent-amber-500 rounded"
                    />
                    <span>
                      {lang === 'ar'
                        ? 'أؤكد استخدام قصة واحدة من حسابي لبدء توليد الصور والأصوات.'
                        : 'I confirm using 1 story from my account to generate AI art & voice.'}
                    </span>
                  </label>
                )}
              </div>

              <div className="flex justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setStep(3)}
                  className="px-6 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-sm"
                >
                  {lang === 'ar' ? 'تعديل المصدر' : 'Edit Source'}
                </button>
                <button
                  onClick={handleApprovePlanStartFullGeneration}
                  disabled={!confirmSpend || (user?.role !== 'Admin' && (user?.freeStoriesLeft ?? 0) <= 0)}
                  className={`px-8 py-3.5 rounded-xl text-white font-black text-sm sm:text-base transition-all shadow-lg flex items-center gap-2 ${
                    !confirmSpend || (user?.role !== 'Admin' && (user?.freeStoriesLeft ?? 0) <= 0)
                      ? 'bg-slate-400 cursor-not-allowed opacity-60'
                      : 'bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-600 hover:to-indigo-700'
                  }`}
                >
                  <Check className="w-5 h-5 sm:w-6 sm:h-6" />
                  <span className="hidden sm:inline">{lang === 'ar' ? 'تأكيد الخطة وتوليد كافة الصور والأصوات بالذكاء الاصطناعي 🚀' : 'Confirm Plan & Generate AI Art & Voice 🚀'}</span>
                  <span className="sm:hidden">{lang === 'ar' ? 'تأكيد وبدء التوليد 🚀' : 'Confirm & Generate 🚀'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 5: Creative AI Drawing & Voice Loading Screen with Completion Bar & Error Recovery */}
      {step === 5 && (
        <div className={`glass-panel p-12 rounded-3xl text-center space-y-8 animate-fade-in ${lang === 'ar' ? 'font-arabic' : ''}`}>
          {genError ? (
            <div className="max-w-lg mx-auto space-y-5 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center">
                <X className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                {lang === 'ar' ? 'تعذر إكمال توليد القصة' : 'Story Generation Could Not Complete'}
              </h3>
              <p className="text-sm font-medium text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                {genError.message}
              </p>
              {genError.errorId && (
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? `مرجع الخطأ للدعم الفني: ${genError.errorId}` : `Support Reference ID: ${genError.errorId}`}
                </p>
              )}
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {lang === 'ar'
                  ? 'لم يتم خصم أي قصة من حسابك، وتم الاحتفاظ بنص القصة وخطتها للمحاولة مرة أخرى.'
                  : 'No story was deducted from your balance. Your reviewed text and scene plan have been preserved.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleApprovePlanStartFullGeneration}
                  className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-lg"
                >
                  {lang === 'ar' ? 'إعادة المحاولة الآن' : 'Retry Generation'}
                </button>
                <button
                  type="button"
                  onClick={() => { setGenError(null); setStep(4); }}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm"
                >
                  {lang === 'ar' ? 'العودة إلى خطة المشاهد' : 'Back to Scene Plan'}
                </button>
                <button
                  type="button"
                  onClick={() => { setGenError(null); setStep(3); }}
                  className="px-5 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 font-bold text-sm"
                >
                  {lang === 'ar' ? 'تعديل النص' : 'Edit Source Text'}
                </button>
              </div>
            </div>
          ) : (
            <>
          <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-4 border-amber-500/20 border-t-amber-500 animate-spin"></div>
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-500 to-indigo-600 flex items-center justify-center text-white shadow-xl">
              {genStage === 'image' ? (
                <Palette className="w-10 h-10 animate-bounce" />
              ) : genStage === 'voice' ? (
                <Mic className="w-10 h-10 animate-pulse" />
              ) : (
                <FileText className="w-10 h-10 animate-pulse" />
              )}
            </div>
          </div>

          <div className="space-y-4">
            {genStage === 'text' && (
              <>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'المرحلة الأولى: تهيئة مجلدات القصة وبنيتها...' : 'Stage 1: Initializing story folders & structure...'}
                </h3>
                <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {lang === 'ar' ? 'جاري إنشاء مجلدات الصور والأصوات المخصصة للقصة وبدء المعالجة...' : 'Creating dedicated folders and initiating the AI generation pipeline...'}
                </p>
              </>
            )}

            {genStage === 'image' && (
              <>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'المرحلة الثانية: الرسام المبدع يرسم المشاهد السحرية للقصة الآن... 🎨✨' : 'Stage 2: Illustrating magical story scenes now... 🎨✨'}
                </h3>
                <p className="text-sm font-bold text-amber-600 dark:text-amber-400">
                  {lang === 'ar'
                    ? `جاري رسم وتجسيد المشهد ${Math.min(genProgressIndex + 1, totalGenSlides)} من ${totalGenSlides} بنمط (${ART_STYLE_NAMES[artStyle]?.[lang] || artStyle})...`
                    : `Drawing scene ${Math.min(genProgressIndex + 1, totalGenSlides)} of ${totalGenSlides} in (${ART_STYLE_NAMES[artStyle]?.[lang] || artStyle}) style...`}
                </p>
              </>
            )}

            {genStage === 'voice' && (
              <>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'المرحلة الثالثة: تسجيل وتأليف السرد الصوتي المعبر للمشاهد... 🎙️🎶' : 'Stage 3: Recording expressive narration for scenes... 🎙️🎶'}
                </h3>
                <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
                  {lang === 'ar'
                    ? `جاري توليد السرد الصوتي المعبر للمشهد ${Math.min(genProgressIndex + 1, totalGenSlides)} من ${totalGenSlides}...`
                    : `Generating expressive narration for scene ${Math.min(genProgressIndex + 1, totalGenSlides)} of ${totalGenSlides}...`}
                </p>
              </>
            )}

            {genStage !== 'text' && genStage !== 'image' && genStage !== 'voice' && (
              <>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'جاري العمل في قائمة الانتظار... ⏳' : 'Processing story in queue... ⏳'}
                </h3>
                <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {lang === 'ar' ? 'جاري الاتصال بخوادم الذكاء الاصطناعي وبدء إنشاء المشاهد...' : 'Connecting to AI services and generating scenes...'}
                </p>
              </>
            )}

            {/* Universal Progress Bar */}
            <div className="max-w-md mx-auto space-y-2 pt-2">
              <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>
                  {lang === 'ar'
                    ? (genStage === 'image' 
                        ? `تم رسم ${genProgressIndex} من ${totalGenSlides} مشاهد` 
                        : (genStage === 'voice' ? `تم تسجيل ${genProgressIndex} من ${totalGenSlides} أصوات` : `جاري المعالجة...`))
                    : (genStage === 'image' 
                        ? `Drawn ${genProgressIndex} of ${totalGenSlides} scenes` 
                        : (genStage === 'voice' ? `Voiced ${genProgressIndex} of ${totalGenSlides} scenes` : `Processing in progress...`))}
                </span>
                <span>{progressPercent}%</span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-800 h-3 rounded-full overflow-hidden p-0.5">
                <div
                  className="bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(5, progressPercent)}%` }}
                ></div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 max-w-lg mx-auto">
            <div className={`p-4 rounded-2xl border transition-all flex flex-col items-center gap-2 ${genStage === 'text' ? 'bg-indigo-500/10 border-indigo-500 text-indigo-600 scale-105' : 'bg-slate-100 dark:bg-slate-900 border-slate-200 opacity-60'}`}>
              <FolderPlus className="w-6 h-6" />
              <span className="text-xs font-bold">{lang === 'ar' ? '1. المجلدات والقصة' : '1. Structure'}</span>
            </div>

            <div className={`p-4 rounded-2xl border transition-all flex flex-col items-center gap-2 ${genStage === 'image' ? 'bg-amber-500/10 border-amber-500 text-amber-600 scale-105' : 'bg-slate-100 dark:bg-slate-900 border-slate-200 opacity-60'}`}>
              <Palette className="w-6 h-6" />
              <span className="text-xs font-bold">{lang === 'ar' ? '2. رسم الصور' : '2. Illustrations'}</span>
            </div>

            <div className={`p-4 rounded-2xl border transition-all flex flex-col items-center gap-2 ${genStage === 'voice' ? 'bg-rose-500/10 border-rose-500 text-rose-600 scale-105' : 'bg-slate-100 dark:bg-slate-900 border-slate-200 opacity-60'}`}>
              <Mic className="w-6 h-6" />
              <span className="text-xs font-bold">{lang === 'ar' ? '3. السرد الصوتي' : '3. Narration'}</span>
            </div>
          </div>
            </>
          )}
        </div>
      )}

      {/* STEP 6: Full Draft Preview Deck */}
      {step === 6 && draftStory && (
        <div className={`glass-panel p-8 rounded-3xl space-y-6 animate-fade-in ${lang === 'ar' ? 'font-arabic' : ''}`}>
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
            <h3 className="text-2xl font-black text-slate-900 dark:text-white">
              {lang === 'ar'
                ? `الخطوة 6: معاينة المسودة الكاملة - ${draftStory.name[lang] || draftStory.name.ar}`
                : `Step 6: Full Draft Preview - ${draftStory.name[lang] || draftStory.name.en || draftStory.name.ar}`}
            </h3>
            <span className="font-bold text-xs px-3 py-1 rounded-full bg-indigo-600 text-white">
              {lang === 'ar'
                ? `المشهد ${draftSlideIdx + 1} من ${draftStory.slides.length}`
                : `Scene ${draftSlideIdx + 1} of ${draftStory.slides.length}`}
            </span>
          </div>

          <div className="space-y-4">
            <div className="w-full h-80 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center justify-center p-2 shadow-inner">
              <img
                src={draftStory.slides[draftSlideIdx].imageFile}
                alt={`Slide ${draftSlideIdx + 1}`}
                className="w-full h-full object-contain rounded-xl"
              />
            </div>

            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-3 font-story">
              <h4 className="font-black text-amber-700 dark:text-amber-300 text-base font-story">
                {draftStory.slides[draftSlideIdx].title}
              </h4>

              <EnhancedAudioPlayer
                audioUrl={draftStory.slides[draftSlideIdx].voiceFile}
                text={draftStory.slides[draftSlideIdx].text}
                lang={lang}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                disabled={draftSlideIdx === 0}
                onClick={() => { stopAllAudio(); setDraftSlideIdx((prev) => Math.max(0, prev - 1)); }}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 disabled:opacity-40 font-bold text-sm"
              >
                {lang === 'ar' ? 'المشهد السابق' : 'Previous Scene'}
              </button>
              
              <div className="flex gap-1.5">
                {draftStory.slides.map((_, i) => (
                  <div
                    key={i}
                    onClick={() => { stopAllAudio(); setDraftSlideIdx(i); }}
                    className={`w-3 h-3 rounded-full cursor-pointer transition-all ${
                      draftSlideIdx === i ? 'bg-amber-500 w-6' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  ></div>
                ))}
              </div>

              <button
                disabled={draftSlideIdx === draftStory.slides.length - 1}
                onClick={() => { stopAllAudio(); setDraftSlideIdx((prev) => Math.min(draftStory.slides.length - 1, prev + 1)); }}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 disabled:opacity-40 font-bold text-sm"
              >
                {lang === 'ar' ? 'المشهد التالي' : 'Next Scene'}
              </button>
            </div>
          </div>

          <div className={`flex ${lang === 'ar' ? 'justify-end' : 'justify-start'} pt-4 border-t border-slate-200 dark:border-slate-800`}>
            <button
              onClick={() => { stopAllAudio(); setStep(7); }}
              className="px-8 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition-all shadow-lg flex items-center gap-2 text-base"
            >
              <span>{lang === 'ar' ? 'الخطوة 7: اتخاذ القرار والتأكيد النهائي' : 'Step 7: Final Decision & Review'}</span>
              {lang === 'ar' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* STEP 7: Final Decision & Approval */}
      {step === 7 && (
        <div className={`glass-panel p-8 rounded-3xl space-y-6 animate-fade-in ${lang === 'ar' ? 'font-arabic' : ''}`}>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white">
            {lang === 'ar' ? 'الخطوة 7: اتخاذ القرار والتأكيد النهائي' : 'Step 7: Final Decision & Confirmation'}
          </h3>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => handleDecision('approve')}
              className="p-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-all shadow-lg flex flex-col items-center gap-3 text-center"
            >
              <CheckCircle2 className="w-10 h-10" />
              <span>{lang === 'ar' ? 'اعتماد ونشر القصة 🌟' : 'Approve & Publish Story 🌟'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDecision('private')}
              className="p-6 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition-all shadow-lg flex flex-col items-center gap-3 text-center"
            >
              <Lock className="w-10 h-10" />
              <span>{lang === 'ar' ? 'حفظ كقصة خاصة 🔒' : 'Save as Private 🔒'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDecision('reject')}
              className="p-6 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition-all shadow-lg flex flex-col items-center gap-3 text-center"
            >
              <Trash2 className="w-10 h-10" />
              <span>{lang === 'ar' ? 'رفض وحذف الملفات ❌' : 'Reject & Delete Files ❌'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDecision('redo')}
              className="p-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all shadow-lg flex flex-col items-center gap-3 text-center"
            >
              <RotateCcw className="w-10 h-10" />
              <span>{lang === 'ar' ? 'إعادة التفكير مع ملاحظات 🔄' : 'Redo with Notes 🔄'}</span>
            </button>
          </div>

          <div className="space-y-2 pt-2">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'ملاحظات وتوجيهات الذكاء الاصطناعي للتعديل:' : 'Notes & instructions for AI revision:'}
            </label>
            <textarea
              rows="3"
              value={redoComments}
              onChange={(e) => setRedoComments(e.target.value)}
              placeholder={lang === 'ar' ? 'اكتب ملاحظاتك...' : 'Enter your revision notes or feedback...'}
              className="w-full p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
            ></textarea>
          </div>
        </div>
      )}

      {/* STEP 8: Outcome & Save Page */}
      {step === 8 && (
        <div className={`glass-panel p-12 rounded-3xl text-center space-y-6 animate-fade-in ${lang === 'ar' ? 'font-arabic' : ''}`}>
          {outcomeStatus === 'saved' && (
            <div className="space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
                <CheckCircle2 className="w-12 h-12" />
              </div>
              <h3 className="text-3xl font-black text-slate-900 dark:text-white">
                {lang === 'ar' ? 'الخطوة 8: تم حفظ القصة ونشرها بنجاح في المكتبة! 🎉' : 'Step 8: Story published successfully in library! 🎉'}
              </h3>
            </div>
          )}

          {outcomeStatus === 'saved-private' && (
            <div className="space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center">
                <Lock className="w-12 h-12" />
              </div>
              <h3 className="text-3xl font-black text-slate-900 dark:text-white">
                {lang === 'ar' ? 'الخطوة 8: تم حفظ القصة كقصة خاصة في «قصصي»! 🔒' : 'Step 8: Story saved privately to My Stories! 🔒'}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'يمكنك قراءتها أو نشرها للمكتبة العامة في أي وقت من صفحة «قصصي».'
                  : 'Only you can open it. You can publish it to the public library anytime from My Stories.'}
              </p>
            </div>
          )}

          {outcomeStatus === 'deleted' && (
            <div className="space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full bg-rose-500/20 text-rose-500 flex items-center justify-center">
                <Trash2 className="w-12 h-12" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                {lang === 'ar' ? 'الخطوة 8: تم إلغاء وحذف كافة الملفات بنجاح.' : 'Step 8: All generated files were canceled and deleted.'}
              </h3>
            </div>
          )}

          {outcomeStatus === 'redo' && (
            <div className="space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full bg-indigo-500/20 text-indigo-500 flex items-center justify-center animate-spin">
                <RotateCcw className="w-12 h-12" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                {lang === 'ar' ? 'الخطوة 8: جاري إعادة تحليلات القصة بناءً على ملاحظاتك...' : 'Step 8: Re-analyzing story based on your feedback...'}
              </h3>
            </div>
          )}

          <div className="pt-6">
            <button
              onClick={() => setCurrentView('landing')}
              className="px-10 py-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-lg shadow-xl shadow-amber-500/30 transition-all flex items-center gap-2 mx-auto"
            >
              <span>{lang === 'ar' ? 'العودة للصفحة الرئيسية' : 'Return to Home'}</span>
              {lang === 'ar' ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
