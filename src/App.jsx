import React, { useState } from 'react';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header from './components/Header';
import LandingPage from './components/LandingPage';
import StoryGenerationWizard from './components/StoryGenerationWizard';
import StoryCategoriesPage from './components/StoryCategoriesPage';
import GeneratedStoriesPage from './components/GeneratedStoriesPage';
import MyStoriesPage from './components/MyStoriesPage';
import StoryReaderPage from './components/StoryReaderPage';
import UserProfilePage from './components/UserProfilePage';
import PublicProfilePage from './components/PublicProfilePage';
import PackagesPricingPage from './components/PackagesPricingPage';
import AdminDashboardPage from './components/AdminDashboardPage';
import AdminSettingsPage from './components/AdminSettingsPage';
import StoriesModeratorPage from './components/StoriesModeratorPage';
import AuthModal from './components/AuthModal';
import { AboutPage, RulesPage, FeedbackPage, ContactPage, UpdatesPage, PrivacyPage, TermsPage, RefundsPage, NotFoundPage } from './components/Pages';
import HelpPage from './components/HelpPage';
import ErrorBoundary from './components/ErrorBoundary';
import { Wrench, ShieldCheck, Lock } from 'lucide-react';
import { LEGAL_ENTITY } from './config/legalConfig';

export const UserViewContext = React.createContext();

const VIEW_TO_PATH = {
  landing: '/',
  'stories-list': '/library',
  categories: '/categories',
  wizard: '/create',
  'my-stories': '/my-stories',
  packages: '/packages',
  profile: '/profile',
  'admin-dashboard': '/admin',
  'admin-settings': '/admin/settings',
  'stories-moderator': '/moderator',
  about: '/about',
  rules: '/rules',
  help: '/help',
  feedback: '/feedback',
  contact: '/contact',
  updates: '/updates',
  privacy: '/privacy',
  terms: '/terms',
  refunds: '/refunds'
};

function parseLocationToRoute() {
  const pathname = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const storyQuery = params.get('story');
  const paymentQuery = params.get('payment');
  const viewQuery = params.get('view');

  if (storyQuery) {
    return { view: 'reader', storyId: storyQuery };
  }
  if (paymentQuery || viewQuery === 'packages') {
    return { view: 'packages' };
  }
  if (pathname.startsWith('/story/')) {
    const id = decodeURIComponent(pathname.slice('/story/'.length));
    return id ? { view: 'reader', storyId: id } : { view: 'not-found' };
  }
  if (pathname.startsWith('/author/')) {
    const id = decodeURIComponent(pathname.slice('/author/'.length));
    return id ? { view: 'publicProfile', userId: id } : { view: 'not-found' };
  }

  for (const [view, routePath] of Object.entries(VIEW_TO_PATH)) {
    if (routePath === pathname) return { view };
  }
  return { view: 'not-found' };
}

function MainRouter() {
  const initialRoute = React.useMemo(() => parseLocationToRoute(), []);
  const [currentView, setCurrentView] = useState(initialRoute.view);
  const [selectedStoryId, setSelectedStoryId] = useState(initialRoute.storyId || null);
  const selectedStoryIdRef = React.useRef(initialRoute.storyId || null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState(null);
  const [viewingUserId, setViewingUserId] = useState(initialRoute.userId || null);

  const { user, isAdmin, canCreateStory, settings, openAuthModal } = useAuth();
  const { lang } = useLanguage();

  const [profileSourceView, setProfileSourceView] = useState('stories-list');
  const [buildInfo, setBuildInfo] = useState(null);

  React.useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && d.ok) setBuildInfo(d); })
      .catch(() => {});
  }, []);

  // Sync browser Back/Forward buttons with view state
  React.useEffect(() => {
    const onPopState = () => {
      const route = parseLocationToRoute();
      setCurrentView(route.view);
      if (route.storyId) setSelectedStoryId(route.storyId);
      if (route.userId) setViewingUserId(route.userId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Update document title per view
  React.useEffect(() => {
    const titles = {
      landing: lang === 'ar' ? 'قصص — عالم الحكايات التفاعلية الذكية للأطفال' : 'Qisas — AI Interactive Stories for Kids',
      'stories-list': lang === 'ar' ? 'مكتبة القصص | قصص' : 'Story Library | Qisas',
      categories: lang === 'ar' ? 'التصنيفات | قصص' : 'Categories | Qisas',
      reader: lang === 'ar' ? 'قارئ القصص | قصص' : 'Story Reader | Qisas',
      wizard: lang === 'ar' ? 'ابتكر قصة | قصص' : 'Create a Story | Qisas',
      'my-stories': lang === 'ar' ? 'قصصي | قصص' : 'My Stories | Qisas',
      packages: lang === 'ar' ? 'الباقات والأسعار | قصص' : 'Packages & Pricing | Qisas',
      profile: lang === 'ar' ? 'ملفي الشخصي | قصص' : 'My Profile | Qisas',
      about: lang === 'ar' ? 'عن قصص | قصص' : 'About | Qisas',
      rules: lang === 'ar' ? 'قوانين المنصة | قصص' : 'Platform Rules | Qisas',
      help: lang === 'ar' ? 'مركز المساعدة | قصص' : 'Help Center | Qisas',
      feedback: lang === 'ar' ? 'الآراء والملاحظات | قصص' : 'Feedback | Qisas',
      contact: lang === 'ar' ? 'اتصل بنا | قصص' : 'Contact | Qisas',
      updates: lang === 'ar' ? 'التحديثات | قصص' : 'Updates | Qisas',
      privacy: lang === 'ar' ? 'سياسة الخصوصية | قصص' : 'Privacy Policy | Qisas',
      terms: lang === 'ar' ? 'الشروط والأحكام | قصص' : 'Terms of Service | Qisas',
      refunds: lang === 'ar' ? 'سياسة الاسترجاع | قصص' : 'Refund Policy | Qisas',
      'not-found': lang === 'ar' ? 'الصفحة غير موجودة | قصص' : 'Page Not Found | Qisas'
    };
    document.title = titles[currentView] || titles.landing;
  }, [currentView, lang]);

  // Keep URL synced when opening a story or author profile
  const handleSelectStoryId = (storyId) => {
    selectedStoryIdRef.current = storyId;
    setSelectedStoryId(storyId);
    if (storyId) {
      const targetUrl = `/story/${encodeURIComponent(storyId)}`;
      if (window.location.pathname !== targetUrl) {
        window.history.pushState({ view: 'reader', storyId }, '', targetUrl);
      }
    }
  };

  const handleSetViewingUserId = (uid) => {
    setViewingUserId(uid);
    if (uid) {
      const targetUrl = `/author/${encodeURIComponent(uid)}`;
      if (window.location.pathname !== targetUrl) {
        window.history.pushState({ view: 'publicProfile', userId: uid }, '', targetUrl);
      }
    }
  };

  // Route navigation wrapper enforcing story creation permissions & limits
  const handleNavigate = (view) => {
    if (view === 'publicProfile') {
      setProfileSourceView(currentView);
    }
    
    if (view === 'wizard') {
      const savedStep = parseInt(sessionStorage.getItem('wizard_step'));
      if (savedStep > 0) {
        const msg = lang === 'ar' 
          ? 'لديك قصة قيد الإنشاء لم تكتمل.\n\nاضغط (موافق / OK) لإكمالها، أو (إلغاء / Cancel) للبدء من جديد واختيار نوع القصة.' 
          : 'You have an unfinished story.\n\nPress OK to resume, or Cancel to start over and choose the story type.';
        if (!window.confirm(msg)) {
          sessionStorage.removeItem('wizard_step');
          sessionStorage.removeItem('wizard_mode');
          sessionStorage.removeItem('wizard_planData');
          sessionStorage.removeItem('wizard_draftStory');
        }
      }

      if (!user) {
        openAuthModal('login');
        return;
      }
      if (!canCreateStory) {
        alert(lang === 'ar'
          ? 'لقد استنفدت حصة القصص المجانية المتاحة (5 قصص). يرجى الترقية وشراء إحدى الباقات للاستمرار في التأليف.'
          : 'You have used all your free stories quota (5 stories). Please purchase a package to craft more stories.');
        view = 'packages';
      }
    }

    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'instant' });

    let nextPath = VIEW_TO_PATH[view];
    const activeStoryId = selectedStoryIdRef.current || selectedStoryId;
    if (view === 'reader' && activeStoryId) {
      nextPath = `/story/${encodeURIComponent(activeStoryId)}`;
    } else if (view === 'publicProfile' && viewingUserId) {
      nextPath = `/author/${encodeURIComponent(viewingUserId)}`;
    }
    if (nextPath && window.location.pathname !== nextPath) {
      window.history.pushState({ view }, '', nextPath);
    }
  };

  // Maintenance Mode Gate: Blocks platform for non-admins if active
  if (settings?.maintenanceMode && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-900 text-white font-arabic text-center">
        <div className="max-w-md p-8 rounded-3xl glass-panel border border-slate-800 space-y-6 shadow-2xl">
          <div className="w-20 h-20 mx-auto rounded-3xl bg-rose-500/20 text-rose-500 flex items-center justify-center animate-bounce">
            <Wrench className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <h2 className="text-3xl font-black text-white">المنصة في وضع الصيانة حالياً ⏳</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              نقوم حالياً بإجراء بعض التحسينات والتحديثات الهامة لتقديم أفضل تجربة لتأليف ورواية القصص. سنعود للعمل قريباً جداً!
            </p>
          </div>
          <div className="pt-4 border-t border-slate-800">
            <button
              onClick={() => openAuthModal('login')}
              className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition-colors flex items-center gap-2 mx-auto"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>دخول مدير النظام (Admin Login)</span>
            </button>
          </div>
        </div>
        <AuthModal />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      
      {/* Top Header */}
      <Header currentView={currentView} setCurrentView={handleNavigate} />

      {/* View Router */}
      <main className="flex-1">
        <ErrorBoundary onReset={() => handleNavigate('landing')}>
          {currentView === 'landing' && (
            <LandingPage
              setCurrentView={handleNavigate}
              setSelectedStoryId={handleSelectStoryId}
            />
          )}

          {currentView === 'wizard' && (
            <StoryGenerationWizard
              setCurrentView={handleNavigate}
              setSelectedStoryId={handleSelectStoryId}
            />
          )}

          {currentView === 'categories' && (
            <StoryCategoriesPage
              setCurrentView={handleNavigate}
              setSelectedCategoryFilter={setSelectedCategoryFilter}
            />
          )}

          {currentView === 'stories-list' && (
            <GeneratedStoriesPage
              setCurrentView={handleNavigate}
              selectedCategoryFilter={selectedCategoryFilter}
              setSelectedStoryId={handleSelectStoryId}
              setViewingUserId={handleSetViewingUserId}
            />
          )}

          {currentView === 'reader' && (
            <StoryReaderPage
              storyId={selectedStoryId}
              setCurrentView={handleNavigate}
              setViewingUserId={handleSetViewingUserId}
            />
          )}

          {currentView === 'profile' && (
            <UserProfilePage setCurrentView={handleNavigate} />
          )}

          {currentView === 'my-stories' && (
            <MyStoriesPage
              setCurrentView={handleNavigate}
              setSelectedStoryId={handleSelectStoryId}
            />
          )}

          {currentView === 'packages' && (
            <PackagesPricingPage setCurrentView={handleNavigate} />
          )}

          {currentView === 'admin-dashboard' && (
            <AdminDashboardPage setCurrentView={handleNavigate} />
          )}

          {currentView === 'admin-settings' && (
            <AdminSettingsPage setCurrentView={handleNavigate} />
          )}

          {currentView === 'stories-moderator' && (
            <StoriesModeratorPage
              setCurrentView={handleNavigate}
              setSelectedStoryId={setSelectedStoryId}
            />
          )}

          {currentView === 'about' && <AboutPage setCurrentView={handleNavigate} />}
          {currentView === 'rules' && <RulesPage setCurrentView={handleNavigate} />}
          {currentView === 'contact' && <ContactPage setCurrentView={handleNavigate} />}
          {currentView === 'feedback' && <FeedbackPage setCurrentView={handleNavigate} />}
          {currentView === 'updates' && <UpdatesPage setCurrentView={handleNavigate} />}
          {currentView === 'privacy' && <PrivacyPage setCurrentView={handleNavigate} />}
          {currentView === 'terms' && <TermsPage setCurrentView={handleNavigate} />}
          {currentView === 'refunds' && <RefundsPage setCurrentView={handleNavigate} />}
          {currentView === 'not-found' && <NotFoundPage setCurrentView={handleNavigate} />}
          {currentView === 'help' && <HelpPage />}

          {currentView === 'publicProfile' && (
            <PublicProfilePage
              userId={viewingUserId}
              setCurrentView={handleNavigate}
              setViewingStoryId={handleSelectStoryId}
              sourceView={profileSourceView}
            />
          )}
        </ErrorBoundary>
      </main>

      {/* Global Site Footer (P1-2 & P0-2) */}
      <footer className={`border-t border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md py-6 px-4 text-xs text-slate-500 dark:text-slate-400 ${lang === 'ar' ? 'font-arabic' : ''}`}>
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center gap-4 font-bold">
            <button onClick={() => handleNavigate('about')} className="hover:text-amber-500 transition-colors">
              {lang === 'ar' ? 'عن قصص' : 'About'}
            </button>
            <button onClick={() => handleNavigate('rules')} className="hover:text-amber-500 transition-colors">
              {lang === 'ar' ? 'قوانين المنصة' : 'Rules'}
            </button>
            <button onClick={() => handleNavigate('help')} className="hover:text-amber-500 transition-colors">
              {lang === 'ar' ? 'المساعدة' : 'Help'}
            </button>
            <button onClick={() => handleNavigate('contact')} className="hover:text-amber-500 transition-colors">
              {lang === 'ar' ? 'اتصل بنا' : 'Contact'}
            </button>
            <button onClick={() => handleNavigate('privacy')} className="hover:text-amber-500 transition-colors">
              {lang === 'ar' ? 'الخصوصية وموافقة ولي الأمر' : 'Privacy & Parental Consent'}
            </button>
            <button onClick={() => handleNavigate('terms')} className="hover:text-amber-500 transition-colors">
              {lang === 'ar' ? 'الشروط والأحكام' : 'Terms'}
            </button>
            <button onClick={() => handleNavigate('refunds')} className="hover:text-amber-500 transition-colors">
              {lang === 'ar' ? 'سياسة الاسترجاع' : 'Refund Policy'}
            </button>
          </div>
          <div className="text-center sm:text-end flex flex-wrap items-center justify-center gap-3">
            <a href="https://msoms.ai" target="_blank" rel="noopener noreferrer" className="hover:text-amber-500 font-bold transition-colors">
              © 2026 {LEGAL_ENTITY.name[lang]} · SRTIP #{LEGAL_ENTITY.licenseNumber}
            </a>
            {buildInfo?.commit && (
              <span dir="ltr" className="font-mono text-[11px] text-slate-400">
                v{buildInfo.version || '1.4.0'} · {buildInfo.commit}
              </span>
            )}
          </div>
        </div>
      </footer>

      {/* Global Auth Modal for Login, Registration & OTP */}
      <AuthModal />

    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <MainRouter />
      </AuthProvider>
    </LanguageProvider>
  );
}
