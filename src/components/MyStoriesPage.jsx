import React, { useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { BookOpen, Sparkles, Trash2, Share2, Globe, Lock, FileText, RefreshCw } from 'lucide-react';
import ShareStoryModal from './ShareStoryModal';

export default function MyStoriesPage({ setCurrentView, setSelectedStoryId }) {
  const { lang } = useLanguage();
  const { user, loading: authLoading, token, openAuthModal } = useAuth();
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [shareStory, setShareStory] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);

  const loadMyStories = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/my-stories', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.stories)) {
        setStories(data.stories);
      }
    } catch (e) {
      console.warn('Failed to load my stories:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyStories();
  }, [token]);

  if (authLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3].map((n) => (
          <div key={n} className="glass-panel rounded-3xl p-5 space-y-3 animate-pulse">
            <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>
    );
  }

  if (!user) {
    return (
      <div className={`max-w-md mx-auto my-16 p-8 text-center glass-panel rounded-3xl ${lang === 'ar' ? 'font-arabic' : ''}`}>
        <BookOpen className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">
          {lang === 'ar' ? 'يرجى تسجيل الدخول' : 'Please Sign In'}
        </h2>
        <p className="text-sm text-slate-500 mb-6">
          {lang === 'ar' ? 'سجّل الدخول لعرض قصصك ومسوداتك وإدارتها.' : 'Sign in to view and manage your drafts, private, and published stories.'}
        </p>
        <button
          onClick={() => openAuthModal('login')}
          className="px-6 py-2.5 rounded-xl bg-amber-500 text-white font-bold text-sm shadow-md"
        >
          {lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
        </button>
      </div>
    );
  }

  const handleSetStatus = async (story, nextStatus) => {
    setBusyId(story.id);
    try {
      const res = await fetch(`/api/stories/${encodeURIComponent(story.id)}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: nextStatus })
      });
      const data = await res.json();
      if (data.success) {
        setStories((prev) => prev.map((s) => (s.id === story.id ? { ...s, status: nextStatus } : s)));
      } else {
        alert(data.message || 'Failed to update status');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleEditPlan = (story) => {
    if (story.planData) {
      sessionStorage.setItem('wizard_planData', JSON.stringify(story.planData));
    }
    sessionStorage.setItem('wizard_storyName', story.title || '');
    sessionStorage.setItem('wizard_step', '4');
    setCurrentView('wizard');
  };

  const handleDelete = async (story) => {
    setBusyId(story.id);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/stories/${encodeURIComponent(story.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setStories((prev) => prev.filter((s) => s.id !== story.id));
        setConfirmDeleteId(null);
        setActionNotice({
          type: 'success',
          text: lang === 'ar' ? 'تم حذف القصة نهائياً.' : 'Story permanently deleted.'
        });
      } else {
        setActionNotice({
          type: 'error',
          text: data.message || (lang === 'ar' ? 'تعذر حذف القصة.' : 'Failed to delete story.')
        });
      }
    } catch (e) {
      setActionNotice({
        type: 'error',
        text: e.message || (lang === 'ar' ? 'تعذر الاتصال بالخادم.' : 'Network error deleting story.')
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryGeneration = async (story) => {
    setBusyId(story.id);
    try {
      const res = await fetch(`/api/stories/${encodeURIComponent(story.id)}/retry-generation`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        sessionStorage.setItem('wizard_resumeStoryId', data.storyId);
        sessionStorage.setItem('wizard_resumeFolderName', data.folderName || '');
        if (story.planData) {
          sessionStorage.setItem('wizard_planData', JSON.stringify(story.planData));
        }
        sessionStorage.setItem('wizard_storyName', story.title || '');
        sessionStorage.setItem('wizard_step', '5');
        setCurrentView('wizard');
      } else {
        alert(data.message || 'Failed to retry generation');
      }
    } finally {
      setBusyId(null);
    }
  };

  const filteredStories = stories.filter((s) => {
    if (statusFilter === 'ALL') return true;
    return (s.status || 'draft') === statusFilter;
  });

  const statusBadge = (status) => {
    if (status === 'published') {
      return {
        label: lang === 'ar' ? 'منشورة' : 'Published',
        cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
        Icon: Globe
      };
    }
    if (status === 'private') {
      return {
        label: lang === 'ar' ? 'خاصة' : 'Private',
        cls: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
        Icon: Lock
      };
    }
    return {
      label: lang === 'ar' ? 'مسودة' : 'Draft',
      cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      Icon: FileText
    };
  };

  return (
    <div className={`max-w-6xl mx-auto px-4 py-8 space-y-6 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            {lang === 'ar' ? 'قصصي ومسوداتي' : 'My Stories'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'ar'
              ? 'إدارة القصص المنشورة والخاصة والمسودات الخاصة بك.'
              : 'Manage your draft, private, and published stories.'}
          </p>
        </div>

        <button
          onClick={() => setCurrentView('wizard')}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-md flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>{lang === 'ar' ? 'إنشاء قصة جديدة' : 'Create New Story'}</span>
        </button>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'ALL', ar: 'الكل', en: 'All' },
          { id: 'published', ar: 'منشورة', en: 'Published' },
          { id: 'private', ar: 'خاصة', en: 'Private' },
          { id: 'draft', ar: 'مسودة', en: 'Drafts' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setStatusFilter(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              statusFilter === tab.id
                ? 'bg-amber-500 text-white shadow'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {tab[lang]} ({loading ? '...' : (tab.id === 'ALL' ? stories.length : stories.filter((s) => (s.status || 'draft') === tab.id).length)})
          </button>
        ))}
      </div>

      {actionNotice && (
        <div className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between ${
          actionNotice.type === 'success'
            ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            : 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300'
        }`}>
          <span>{actionNotice.text}</span>
          <button type="button" onClick={() => setActionNotice(null)} className="px-2 font-black">✕</button>
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="glass-panel rounded-3xl p-5 space-y-3 animate-pulse">
              <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : filteredStories.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
          <BookOpen className="w-12 h-12 text-slate-400 mx-auto" />
          <p className="text-slate-600 dark:text-slate-300 font-bold">
            {lang === 'ar' ? 'لا توجد قصص في هذا القسم بعد.' : 'No stories found in this section yet.'}
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredStories.map((story) => {
            const title = story.name?.[lang] || story.title || story.name?.ar || story.name?.en || 'Untitled';
            const badge = statusBadge(story.status || 'draft');
            const BadgeIcon = badge.Icon;

            return (
              <div key={story.id} className="glass-panel rounded-3xl overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800">
                <div className="relative h-44 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  {story.coverImage ? (
                    <img src={story.coverImage} alt={title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <BookOpen className="w-10 h-10" />
                    </div>
                  )}
                  <span className={`absolute top-3 ${lang === 'ar' ? 'right-3' : 'left-3'} px-2.5 py-1 rounded-full text-[11px] font-black flex items-center gap-1 backdrop-blur-md ${badge.cls}`}>
                    <BadgeIcon className="w-3 h-3" />
                    <span>{badge.label}</span>
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="font-black text-base text-slate-900 dark:text-white line-clamp-2">{title}</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {story.slidesCount || story.slides?.length || 0} {lang === 'ar' ? 'مشاهد' : 'scenes'}
                    </p>
                    {story.generationStatus === 'failed' && (
                      <div className="mt-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-600 dark:text-rose-400 space-y-1">
                        <p className="font-bold">
                          {lang === 'ar' ? 'فشل التوليد — يمكنك إعادة المحاولة بدون خصم قصة إضافية' : 'Generation failed — retry without extra charge'}
                        </p>
                        {story.generationError && <p className="line-clamp-2">{story.generationError}</p>}
                        {story.generationErrorId && <p className="font-mono text-[10px]">ID: {story.generationErrorId}</p>}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    {story.generationStatus === 'failed' ? (
                      <button
                        disabled={busyId === story.id}
                        onClick={() => handleRetryGeneration(story)}
                        className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs text-center flex items-center justify-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${busyId === story.id ? 'animate-spin' : ''}`} />
                        <span>{lang === 'ar' ? 'إعادة التوليد' : 'Retry Generation'}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setSelectedStoryId(story.id);
                            setCurrentView('reader');
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs text-center"
                        >
                          {lang === 'ar' ? 'قراءة' : 'Read'}
                        </button>

                        <button
                          disabled={busyId === story.id}
                          onClick={() => handleSetStatus(story, story.status === 'published' ? 'private' : 'published')}
                          className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
                        >
                          {busyId === story.id ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : story.status === 'published' ? (
                            lang === 'ar' ? 'تحويل لخاصة' : 'Unpublish'
                          ) : (
                            lang === 'ar' ? 'نشر' : 'Publish'
                          )}
                        </button>

                        {(story.status === 'draft' || !story.status) && (
                          <button
                            disabled={busyId === story.id}
                            onClick={() => handleSetStatus(story, 'private')}
                            className="py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 font-bold text-xs"
                          >
                            {lang === 'ar' ? 'حفظ كخاصة' : 'Make Private'}
                          </button>
                        )}

                        {story.planData && (
                          <button
                            onClick={() => handleEditPlan(story)}
                            className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
                          >
                            {lang === 'ar' ? 'تعديل الخطة' : 'Edit'}
                          </button>
                        )}
                      </>
                    )}

                    {story.status === 'published' && (
                      <button
                        onClick={() => setShareStory(story)}
                        aria-label={lang === 'ar' ? 'مشاركة القصة' : 'Share story'}
                        className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                    )}

                    {confirmDeleteId === story.id ? (
                      <div className="w-full pt-2 space-y-2">
                        <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                          {lang === 'ar'
                            ? 'هل أنت متأكد؟ سيتم حذف القصة نهائياً ولا يمكن التراجع.'
                            : 'Are you sure? Permanent deletion — cannot be undone.'}
                        </p>
                        <div className="flex items-center gap-1.5 w-full">
                          <button
                            type="button"
                            disabled={busyId === story.id}
                            onClick={() => handleDelete(story)}
                            className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
                          >
                            {busyId === story.id ? '...' : (lang === 'ar' ? 'تأكيد الحذف النهائي' : 'Confirm Permanent Delete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="py-2 px-3 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
                          >
                            {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === story.id}
                        onClick={() => setConfirmDeleteId(story.id)}
                        aria-label={lang === 'ar' ? 'حذف القصة' : 'Delete story'}
                        className="p-2 rounded-xl bg-rose-500/10 text-rose-600 hover:bg-rose-500/20"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {shareStory && (
        <ShareStoryModal isOpen={Boolean(shareStory)} story={shareStory} lang={lang} onClose={() => setShareStory(null)} />
      )}
    </div>
  );
}
