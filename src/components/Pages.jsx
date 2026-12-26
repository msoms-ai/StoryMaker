import React, { useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import HumanCheck from './HumanCheck';
import { LEGAL_ENTITY } from '../config/legalConfig';
import { PACKAGES_CATALOG } from '../../packagesConfig';
import { Info, ShieldCheck, HeartHandshake, PhoneCall, ArrowRight, ArrowLeft, Send, CheckCircle2, BookOpen, Users, Sparkles, AlertTriangle } from 'lucide-react';

function EmailBadge({ email, className = '' }) {
  return (
    <span
      dir="ltr"
      style={{ unicodeBidi: 'isolate', direction: 'ltr' }}
      className={`inline-block font-sans tracking-normal ${className}`}
    >
      {email}
    </span>
  );
}

export function AboutPage({ setCurrentView }) {
  const { lang, t } = useLanguage();
  const [liveStats, setLiveStats] = useState(null);

  useEffect(() => {
    let active = true;
    const loadStats = async (attempt = 0) => {
      try {
        const res = await fetch('/api/statistics', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (active && data.success && data.stats) {
          setLiveStats(data.stats);
          return;
        }
      } catch {
        if (active && attempt < 2) {
          setTimeout(() => loadStats(attempt + 1), 1500);
        }
      }
    };
    loadStats(0);
    return () => { active = false; };
  }, []);

  return (
    <div className={`max-w-4xl mx-auto px-4 py-8 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <button
        onClick={() => setCurrentView('landing')}
        className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 mb-6 hover:underline"
      >
        {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        {t('backToHomeBtn')}
      </button>

      <div className="glass-panel p-8 rounded-3xl space-y-8">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/30">
            <Info className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {t('aboutPageTitle')}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'ar' ? 'أنشئ واستمتع بأروع القصص التفاعلية' : 'Create and enjoy wonderful interactive stories'}
            </p>
          </div>
        </div>

        <div className="prose dark:prose-invert max-w-none space-y-4 text-slate-700 dark:text-slate-300 leading-relaxed">
          {lang === 'ar' ? (
            <>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                منصة "قصص" (Qisas) هي إحدى منصات شركة {LEGAL_ENTITY.name.ar} المرخصة في مجمع الشارقة للبحوث والتكنولوجيا والابتكار (رخصة المنطقة الحرة رقم {LEGAL_ENTITY.licenseNumber})، وتهدف إلى تطوير أدب وقصص الأطفال بالذكاء الاصطناعي.
              </p>
              <p>
                تجمع المنصة بين السرد القصصي المشوق، والرسومات التوضيحية، والسرد الصوتي الطبيعي الذكي لتوفير تجربة قراءة تفاعلية ممتعة وشاملة. العنوان المسجل: {LEGAL_ENTITY.address.ar}.
              </p>
            </>
          ) : (
            <>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                "Qisas" is an interactive AI storytelling platform developed and operated by {LEGAL_ENTITY.name.en}, an officially licensed UAE enterprise in Sharjah Research Technology & Innovation Park (SRTIP Free Zone License No. {LEGAL_ENTITY.licenseNumber}).
              </p>
              <p>
                The platform fuses engaging storytelling, character-consistent illustrations, and expressive speech synthesis into a safe educational experience. Registered Office: {LEGAL_ENTITY.address.en}.
              </p>
            </>
          )}
        </div>

        {/* Live Platform Statistics Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 text-center">
            <BookOpen className="w-6 h-6 mx-auto mb-2 text-amber-500" />
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {liveStats ? (liveStats.publishedStories ?? liveStats.totalStories ?? 0) : <span className="text-xs text-slate-400 animate-pulse">{lang === 'ar' ? 'جاري التحميل...' : 'Loading...'}</span>}
            </div>
            <div className="text-xs text-slate-500 font-bold">{lang === 'ar' ? 'قصة منشورة' : 'Stories Published'}</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 text-center">
            <Users className="w-6 h-6 mx-auto mb-2 text-indigo-500" />
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {liveStats ? (liveStats.totalUsers ?? 0) : <span className="text-xs text-slate-400 animate-pulse">{lang === 'ar' ? 'جاري التحميل...' : 'Loading...'}</span>}
            </div>
            <div className="text-xs text-slate-500 font-bold">{lang === 'ar' ? 'حساب مسجل' : 'Registered Accounts'}</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 text-center">
            <Sparkles className="w-6 h-6 mx-auto mb-2 text-rose-500" />
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {liveStats ? (liveStats.categoriesCount ?? 0) : <span className="text-xs text-slate-400 animate-pulse">{lang === 'ar' ? 'جاري التحميل...' : 'Loading...'}</span>}
            </div>
            <div className="text-xs text-slate-500 font-bold">{lang === 'ar' ? 'تصنيفات عالمية' : 'Curated Categories'}</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 text-center">
            <CheckCircle2 className="w-6 h-6 mx-auto mb-2 text-emerald-500" />
            <div className="text-2xl font-black text-slate-900 dark:text-white">2</div>
            <div className="text-xs text-slate-500 font-bold">{lang === 'ar' ? 'لغتان (عربي/إنجليزي)' : 'Languages (AR/EN)'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RulesPage({ setCurrentView }) {
  const { lang, t } = useLanguage();

  return (
    <div className={`max-w-4xl mx-auto px-4 py-8 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <button
        onClick={() => setCurrentView('landing')}
        className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 mb-6 hover:underline"
      >
        {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        {t('backToHomeBtn')}
      </button>

      <div className="glass-panel p-8 rounded-3xl space-y-8">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/30">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {t('rulesPageTitle')}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'ar' ? 'معايير السلامة والأمان للأطفال واليافعين' : 'Safety & community guidelines for young minds'}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
              {lang === 'ar'
                ? 'منصة قصص مصممة خصيصاً للأطفال والناشئة حتى عمر 15 عاماً. يُرجى الالتزام التام بالإرشادات التالية أثناء إنشاء أو تحميل القصص.'
                : 'Qisas is strictly dedicated to children and adolescents up to 15 years old. Please adhere to the following guidelines when authoring or uploading story materials.'}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="p-5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                {lang === 'ar' ? 'الفئة العمرية واللغات' : 'Target Age & Languages'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {lang === 'ar'
                  ? 'المنصة مخصصة للأعمار حتى 15 سنة فقط، باللغتين العربية (RTL) والإنجليزية (LTR).'
                  : 'The platform serves ages up to 15 years, fully supporting both Arabic (RTL) and English (LTR).'}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                {lang === 'ar' ? 'صيغ الملفات المقبولة' : 'Accepted Source Formats'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {lang === 'ar'
                  ? 'يُسمح فقط بإدخال النصوص المباشرة، أو تحميل ملفات بصيغة PDF و WORD، أو روابط المواقع الموثوقة.'
                  : 'We accept direct text input, PDF and Word documents, or links to trusted online reading sources.'}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-rose-500/5 dark:bg-rose-950/20 border border-rose-500/20 space-y-2 sm:col-span-2">
              <h3 className="text-base font-black text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
                {lang === 'ar' ? 'حظر المحتوى المخل والمخالف' : 'Prohibited Content & Moderation'}
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {lang === 'ar'
                  ? 'يُمنع منعاً باتاً رفع أو إنشاء أي نصوص تحتوي على مشاهد غير أخلاقية، إباحية، عنف، كراهية، أو وثائق غير قانونية. يتم فحص وتصفية النصوص آلياً وبدقة.'
                  : 'All violent, offensive, discriminatory, or inappropriate adult content is strictly prohibited. Automated AI filters scan and moderate all story plans and texts.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FeedbackPage({ setCurrentView }) {
  const { lang, t } = useLanguage();
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', type: 'suggestion', message: '' });

  const [isSending, setIsSending] = useState(false);
  const [feedbackHumanOk, setFeedbackHumanOk] = useState(false);
  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSending(true);
    try {
      await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      setSubmitted(true);
    } catch(err) {
      console.error(err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className={`max-w-3xl mx-auto px-4 py-8 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <button
        onClick={() => setCurrentView('landing')}
        className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 mb-6 hover:underline"
      >
        {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        {t('backToHomeBtn')}
      </button>

      <div className="glass-panel p-8 rounded-3xl space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30">
            <HeartHandshake className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {t('feedbackPageTitle')}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'ar' ? 'أرسل ملاحظاتك وشراكات المدارس إلى' : 'Send feedback and school partnerships to'}{' '}
              <EmailBadge email={LEGAL_ENTITY.emails.feedback} className="text-indigo-500" />
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="p-8 text-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
            <h3 className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {lang === 'ar' ? 'شامخون باقتراحاتكم!' : 'Thank you for your feedback!'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? <>تم إرسال رسالتكم بنجاح إلى فريق <EmailBadge email={LEGAL_ENTITY.emails.support} /> وسنتواصل معكم قريباً.</>
                : <>Your message has been sent to <EmailBadge email={LEGAL_ENTITY.emails.support} />. Our team will get back to you shortly.</>}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-bold mb-1">
                {lang === 'ar' ? 'الاسم الكريم' : 'Full Name'}
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder={lang === 'ar' ? 'اكتب اسمك هنا...' : 'Enter your name...'}
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">
                {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="example@domain.com"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">
                {lang === 'ar' ? 'نوع الرسالة' : 'Feedback Category'}
              </label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 font-bold"
              >
                <option value="suggestion">{lang === 'ar' ? 'اقتراح وتطوير' : 'Feature Suggestion'}</option>
                <option value="school">{lang === 'ar' ? 'تعاون وشراكة مدارس' : 'School Partnership'}</option>
                <option value="general">{lang === 'ar' ? 'ملاحظات عامة' : 'General Inquiries'}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">
                {lang === 'ar' ? 'نص الملاحظة أو الاقتراح' : 'Your Message'}
              </label>
              <textarea
                rows="4"
                required
                value={formData.message}
                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder={lang === 'ar' ? 'اكتب اقتراحك بالتفصيل...' : 'Describe your suggestion or feedback in detail...'}
              ></textarea>
            </div>
            <HumanCheck lang={lang} onVerifyChange={setFeedbackHumanOk} />

            <button
              type="submit"
              disabled={isSending || !feedbackHumanOk}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-5 h-5" />
              <span>{lang === 'ar' ? <>إرسال إلى <EmailBadge email={LEGAL_ENTITY.emails.feedback} /></> : <>Send to <EmailBadge email={LEGAL_ENTITY.emails.feedback} /></>}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ContactPage({ setCurrentView }) {
  const { lang, t } = useLanguage();
  const [submitted, setSubmitted] = useState(false);
  const [contactHumanOk, setContactHumanOk] = useState(false);

  return (
    <div className={`max-w-3xl mx-auto px-4 py-8 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <button
        onClick={() => setCurrentView('landing')}
        className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 mb-6 hover:underline"
      >
        {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        {t('backToHomeBtn')}
      </button>

      <div className="glass-panel p-8 rounded-3xl space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/30">
            <PhoneCall className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {t('contactPageTitle')}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'ar' ? (
                <>للإعلانات والاستفسارات التجارية: <span dir="ltr" className="inline-block font-mono text-amber-500">{LEGAL_ENTITY.emails.contact}</span> — {LEGAL_ENTITY.name.ar}، رخصة SRTIP رقم {LEGAL_ENTITY.licenseNumber}، {LEGAL_ENTITY.address.ar}.</>
              ) : (
                <>For sponsorships & commercial inquiries: <span dir="ltr" className="inline-block font-mono text-amber-500">{LEGAL_ENTITY.emails.contact}</span> — {LEGAL_ENTITY.name.en}, SRTIP License No. {LEGAL_ENTITY.licenseNumber}, {LEGAL_ENTITY.address.en}.</>
              )}
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="p-8 text-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
            <h3 className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {lang === 'ar' ? 'تم استلام طلبكم!' : 'Message Received!'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? <>سوف يقدم فريق الإعلانات والدعم في <EmailBadge email={LEGAL_ENTITY.emails.support} /> الرد في أقرب وقت.</>
                : <>Our sponsorship and technical support team at <EmailBadge email={LEGAL_ENTITY.emails.support} /> will reach back out soon.</>}
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => { }} className="space-y-4">
            <div>
              <label className="block text-sm font-bold mb-1">
                {lang === 'ar' ? 'الجهة / اسم التواصل' : 'Organization / Contact Name'}
              </label>
              <input
                type="text"
                required
                className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder={lang === 'ar' ? 'اسم الشركة أو المؤسسة...' : 'Company or institution name...'}
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">
                {lang === 'ar' ? 'البريد الإلكتروني الرسمي' : 'Official Email'}
              </label>
              <input
                type="email"
                required
                className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="contact@company.com"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">
                {lang === 'ar' ? 'نوع الاستفسار' : 'Inquiry Type'}
              </label>
              <select className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 font-bold">
                <option value="ads">{lang === 'ar' ? 'حملات إعلانية وتغطية' : 'Advertising & Sponsorship'}</option>
                <option value="press">{lang === 'ar' ? 'صحافة وإعلام' : 'Press & Media'}</option>
                <option value="other">{lang === 'ar' ? 'استفسار عام' : 'General Inquiry'}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">
                {lang === 'ar' ? 'تفاصيل الرسالة' : 'Message Details'}
              </label>
              <textarea
                rows="4"
                required
                className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder={lang === 'ar' ? 'اكتب تفاصيل الاستفسار...' : 'Provide details about your inquiry...'}
              ></textarea>
            </div>
            <HumanCheck lang={lang} onVerifyChange={setContactHumanOk} />

            <button
              type="submit"
              disabled={!contactHumanOk}
              className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-5 h-5" />
              <span>{lang === 'ar' ? <>إرسال إلى <EmailBadge email={LEGAL_ENTITY.emails.contact} /></> : <>Send to <EmailBadge email={LEGAL_ENTITY.emails.contact} /></>}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
export function UpdatesPage({ setCurrentView }) {
  const { lang, t } = useLanguage();
  return (
    <div className={`max-w-4xl mx-auto px-4 py-8 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <button
        onClick={() => setCurrentView('landing')}
        className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 mb-6 hover:underline"
      >
        {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        {t('backToHomeBtn')}
      </button>

      <div className="glass-panel p-8 rounded-3xl space-y-8">
        <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center shadow-lg">
            <Sparkles className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {lang === 'ar' ? 'التحديثات والإصدارات' : 'Platform Updates & Releases'}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'ar' ? 'تعرف على أحدث الميزات المضافة لمنصة قصص' : 'Discover the latest features added to the Qisas platform'}
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-amber-500/40 relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-amber-500 text-white text-xs font-bold px-3 py-1 rounded-bl-xl">v1.4.0</div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
              {lang === 'ar' ? 'تحديث الخصوصية، التوجيه الذكي، وإدارة القصص' : 'Legal Compliance, Real Routing, My Stories & Generation Recovery'}
            </h3>
            <p className="text-sm text-slate-500 mb-4">December 2026</p>
            <ul className="list-disc list-inside space-y-2 text-slate-700 dark:text-slate-300">
              <li>{lang === 'ar' ? 'إضافة صفحات الخصوصية وموافقة ولي الأمر والشروط وسياسة الاسترجاع بالعربية والإنجليزية.' : 'Published bilingual Privacy & Parental Consent, Terms of Service, and Refund Policy pages.'}</li>
              <li>{lang === 'ar' ? 'دعم الروابط المباشرة للقصص والصفحات، وحفظ المسودات وإعادة المحاولة عند فشل التوليد.' : 'Added real URL routing with shareable story links, My Stories library, and recoverable generation drafts.'}</li>
              <li>{lang === 'ar' ? 'توفير تصدير البيانات وحذف الحساب وتغيير كلمة المرور، مع فلاتر البحث والعمر واللغة في المكتبة.' : 'Added self-serve data export, account deletion, password change, and library search/age/language filters.'}</li>
            </ul>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-indigo-500 text-white text-xs font-bold px-3 py-1 rounded-bl-xl">v1.1.0</div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
              {lang === 'ar' ? 'تحديث القصص بالذكاء الاصطناعي والصوتيات المتقدمة' : 'AI Story Wizard & Advanced Audio Update'}
            </h3>
            <p className="text-sm text-slate-500 mb-4">October 2026</p>
            <ul className="list-disc list-inside space-y-2 text-slate-700 dark:text-slate-300">
              <li>{lang === 'ar' ? 'إضافة معالج بناء القصص (Make a Story) لإنشاء قصص من الصفر بتفاصيل دقيقة.' : 'Added the "Make a Story" Wizard to build stories from scratch with deep details.'}</li>
              <li>{lang === 'ar' ? 'تحديث أصوات الذكاء الاصطناعي إلى نماذج Google Cloud Chirp3-HD فائقة الدقة.' : 'Upgraded AI Voices to ultra-realistic Google Cloud Chirp3-HD models.'}</li>
              <li>{lang === 'ar' ? 'تزامن مثالي للنصوص (Word-level Timestamps) باستخدام تقنية SSML.' : 'Perfect Word-level Timestamp synchronization using SSML tags.'}</li>
              <li>{lang === 'ar' ? 'دعم أنماط فنية متعددة للصور (أنمي، ألوان مائية، إلخ).' : 'Support for multiple image art styles (Anime, Watercolor, etc).'}</li>
              <li>{lang === 'ar' ? 'تحديث شامل لصفحة الإحصائيات ومركز المساعدة.' : 'Comprehensive overhaul of the Statistics page and Help Center.'}</li>
            </ul>
          </div>
          
          <div className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-2xl border border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
              {lang === 'ar' ? 'الإصدار 1.0.0 (الإطلاق الأولي)' : 'Version 1.0.0 (Initial Release)'}
            </h3>
            <p className="text-sm text-slate-500 mb-4">September 2026</p>
            <ul className="list-disc list-inside space-y-2 text-slate-700 dark:text-slate-300">
              <li>{lang === 'ar' ? 'إطلاق منصة قصص الأساسية لتحويل النصوص إلى شرائح مسموعة.' : 'Launched the core Qisas platform for text-to-slide conversion.'}</li>
              <li>{lang === 'ar' ? 'دعم توليد الصور باستخدام نماذج Gemini.' : 'Support for image generation using Gemini models.'}</li>
              <li>{lang === 'ar' ? 'نظام العضويات، الباقات، ولوحة تحكم المشرفين.' : 'Membership system, packages, and admin dashboard.'}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage({ setCurrentView }) {
  const { lang, t } = useLanguage();

  return (
    <div className={`max-w-4xl mx-auto px-4 py-8 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <button
        onClick={() => setCurrentView('landing')}
        className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 mb-6 hover:underline"
      >
        {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        {t('backToHomeBtn')}
      </button>

      <div className="glass-panel p-8 rounded-3xl space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {lang === 'ar' ? 'سياسة الخصوصية وموافقة ولي الأمر' : 'Privacy Policy & Parental Consent'}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'ar' ? 'آخر تحديث: ديسمبر 2026 — منصة قصص (msoms.ai)' : 'Last updated: December 2026 — Qisas (msoms.ai)'}
            </p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {lang === 'ar' ? (
            <>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">1. الحسابات للبالغين وموافقة ولي الأمر (دون 13 عاماً)</h3>
              <p>
                حسابات منصة قصص مخصصة للآباء والأوصياء القانونيين والمعلمين (18 عاماً فأكثر) لإدارة تجربة الأطفال (3–12 سنة). لا نجمع بيانات شخصية من الأطفال دون موافقة واضحة من ولي الأمر، ويمكن سحب هذه الموافقة في أي وقت عبر حذف الحساب أو مراسلتنا على <EmailBadge email={LEGAL_ENTITY.emails.support} />.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">2. البيانات التي نجمعها وكيفية استخدامها</h3>
              <p>
                نجمع بيانات الحساب الأساسية (الاسم، البريد الإلكتروني، الدور، وعدد القصص المتاحة)، والقصص التي ينشئها المستخدمون، وسجلات الدفع عبر بوابة Ziina المعتمدة. لا نستخدم بيانات الأطفال أو أولياء الأمور للإعلانات المستهدفة أو البيع لأطراف ثالثة.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">3. معالجة الذكاء الاصطناعي والمدفوعات</h3>
              <p>
                تُعالج طلبات توليد النصوص والصور والأصوات عبر مزودي الذكاء الاصطناعي المعتمدين (مثل Google Gemini وGoogle Cloud Text-to-Speech) لتقديم الخدمة فقط. تتم معالجة المدفوعات حصرياً عبر بوابة Ziina المرخصة في دولة الإمارات العربية المتحدة، ولا نخزن بيانات البطاقات البنكية على خوادمنا.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">4. حقوقك: التصدير والحذف وملفات الارتباط</h3>
              <p>
                يمكنك في أي وقت تصدير نسخة من بياناتك أو حذف حسابك نهائياً من صفحة «ملفي الشخصي»، أو التواصل معنا عبر <EmailBadge email={LEGAL_ENTITY.emails.support} />. لا نستخدم ملفات تعريف ارتباط إعلانية أو تتبع خارجي؛ نستخدم فقط التخزين المحلي الضروري لحفظ الجلسة وتفضيل اللغة.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">5. الجهة القانونية المشغلة</h3>
              <p>
                تُشغَّل منصة قصص بواسطة شركة <strong>{LEGAL_ENTITY.name.ar}</strong>، المرخصة في المنطقة الحرة لمجمع الشارقة للبحوث والتكنولوجيا والابتكار (SRTIP) برقم رخصة <strong>{LEGAL_ENTITY.licenseNumber}</strong> ({LEGAL_ENTITY.decree.ar})، {LEGAL_ENTITY.address.ar}.
              </p>
            </>
          ) : (
            <>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">1. Adult Account Holders & Parental Consent (Under-13)</h3>
              <p>
                Qisas accounts are intended exclusively for parents, legal guardians, and educators (18+) supervising children (ages 3–12). We do not knowingly collect personal data directly from children under 13 without clear parental/guardian consent. Consent can be withdrawn at any time by deleting your account or contacting support@msoms.ai.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">2. Data We Collect & How We Use It</h3>
              <p>
                We collect account details (name, email, role, story balance), user-created stories/uploads, and Ziina payment transaction references strictly to operate Qisas. We never use children's or parents' data for targeted advertising or sell personal data to third parties.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">3. AI & Payment Processors</h3>
              <p>
                Story prompts and narration requests are processed via Google Gemini and Google Cloud Text-to-Speech solely to generate your requested stories. Payments are processed exclusively via Ziina (UAE); Qisas does not store payment card numbers on its servers.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">4. Your Rights: Data Export, Deletion & Cookies</h3>
              <p>
                You may export your data (JSON) or permanently delete your account at any time from your Profile page, or email <span dir="ltr" className="inline-block font-mono">support@msoms.ai</span> for assistance. Qisas does not use third-party advertising or tracking cookies; only essential browser storage is used to maintain your session and language preference.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">5. Legal Entity & Operator</h3>
              <p>
                Qisas is operated by <strong>{LEGAL_ENTITY.name.en}</strong>, licensed at Sharjah Research Technology & Innovation Park (SRTIP Free Zone License No. <strong>{LEGAL_ENTITY.licenseNumber}</strong>, {LEGAL_ENTITY.decree.en}), {LEGAL_ENTITY.address.en}.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function TermsPage({ setCurrentView }) {
  const { lang, t } = useLanguage();

  return (
    <div className={`max-w-4xl mx-auto px-4 py-8 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <button
        onClick={() => setCurrentView('landing')}
        className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 mb-6 hover:underline"
      >
        {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        {t('backToHomeBtn')}
      </button>

      <div className="glass-panel p-8 rounded-3xl space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg">
            <HeartHandshake className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الشروط والأحكام' : 'Terms of Service'}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'ar' ? 'آخر تحديث: ديسمبر 2026 — منصة قصص (msoms.ai)' : 'Last updated: December 2026 — Qisas (msoms.ai)'}
            </p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {lang === 'ar' ? (
            <>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">1. الأهلية وإشراف البالغين</h3>
              <p>
                بإنشاء حساب على منصة قصص، فإنك تقر بأنك بالغ (18 سنة فأكثر) بصفتك ولي أمر أو وصي قانوني أو معلم، وأنك مسؤول عن الإشراف على استخدام الأطفال للمنصة ومراجعة القصص قبل نشرها.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">2. سلامة المحتوى والاستخدام المقبول</h3>
              <p>
                يجب أن تكون جميع النصوص والملفات المرفوعة مناسبة للأطفال (3–12 سنة) وخالية من العنف أو الكراهية أو المحتوى غير اللائق. تحتفظ إدارة قصص بحق إزالة أي محتوى مخالف أو تعليق الحسابات المخالفة. للإبلاغ عن أي محتوى: support@msoms.ai.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">3. باقات القصص والقصص المتاحة</h3>
              <p>
                تُباع الباقات بعدد القصص:{' '}
                {PACKAGES_CATALOG.map((p, i) => (
                  <React.Fragment key={p.id}>
                    {i > 0 && (i === PACKAGES_CATALOG.length - 1 ? '، و' : '، ')}
                    {`${p.title.ar} (${p.storiesCount} قصة / ${p.price} درهم)`}
                  </React.Fragment>
                ))}{' '}
                كشراء لمرة واحدة بدون انتهاء صلاحية، عبر بوابة Ziina. تُخصم قصة واحدة مرة واحدة فقط عند اكتمال التوليد بنجاح (سواء حفظتها كمسودة أو خاصة أو نشرتها)؛ ولا يتم خصم أي قصة عند فشل التوليد.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">4. الجهة المشغلة والقانون الواجب التطبيق</h3>
              <p>
                تخضع هذه الشروط لقوانين {LEGAL_ENTITY.governingLaw.ar}. المشغّل: {LEGAL_ENTITY.name.ar}، رخصة رقم {LEGAL_ENTITY.licenseNumber}، {LEGAL_ENTITY.address.ar}.
              </p>
            </>
          ) : (
            <>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">1. Eligibility & Adult Supervision</h3>
              <p>
                By creating a Qisas account, you confirm you are an adult (18+) acting as a parent, legal guardian, or educator, and that you supervise children's use of the platform and review generated stories before sharing.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">2. Child Safety & Acceptable Use</h3>
              <p>
                All prompts, uploads, and published stories must be age-appropriate for children (ages 3–12) and free from violence, hate, or unsafe content. Qisas reserves the right to remove violating content or suspend accounts. Report concerns to support@msoms.ai.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">3. Story Packs & Balance</h3>
              <p>
                Story packs —{' '}
                {PACKAGES_CATALOG.map((p, i) => (
                  <React.Fragment key={p.id}>
                    {i > 0 && (i === PACKAGES_CATALOG.length - 1 ? ', and ' : ', ')}
                    {`${p.title.en} (${p.storiesCount} stories / ${p.currency} ${p.price})`}
                  </React.Fragment>
                ))}{' '}
                — are one-time purchases with no expiration, processed via Ziina. One story is deducted once upon successful generation completion (whether kept as draft, saved as private, or published); failed generations never deduct from your balance.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">4. Operator & Governing Law</h3>
              <p>
                These Terms are governed by the laws of {LEGAL_ENTITY.governingLaw.en}. Operated by {LEGAL_ENTITY.name.en}, SRTIP Free Zone License No. {LEGAL_ENTITY.licenseNumber}, {LEGAL_ENTITY.address.en}.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function RefundsPage({ setCurrentView }) {
  const { lang, t } = useLanguage();

  return (
    <div className={`max-w-4xl mx-auto px-4 py-8 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <button
        onClick={() => setCurrentView('landing')}
        className="inline-flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400 mb-6 hover:underline"
      >
        {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        {t('backToHomeBtn')}
      </button>

      <div className="glass-panel p-8 rounded-3xl space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {lang === 'ar' ? 'سياسة الاسترجاع والإلغاء' : 'Refund & Cancellation Policy'}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'ar' ? 'آخر تحديث: ديسمبر 2026 — الدفع عبر Ziina' : 'Last updated: December 2026 — Payments via Ziina'}
            </p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {lang === 'ar' ? (
            <>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">1. الأهلية للاسترجاع</h3>
              <p>
                يمكن طلب استرجاع كامل المبلغ خلال 14 يوماً من تاريخ الشراء عبر Ziina إذا لم يتم استخدام أي قصة من الباقة المشتراة. في حال حدوث خصم متكرر أو خطأ تقني، يتم استرداد المبلغ أو تعويض الرصيد فوراً.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">2. إخفاقات التوليد</h3>
              <p>
                إذا فشل توليد أي قصة بسبب خطأ تقني، لا تُخصم القصة من حسابك. وفي حال خصمها بالخطأ، يرجى تزويدنا برقم مرجع الخطأ عبر <EmailBadge email={LEGAL_ENTITY.emails.support} /> لإعادتها فوراً.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">3. كيفية طلب الاسترجاع</h3>
              <p>
                تواصل معنا على <EmailBadge email={LEGAL_ENTITY.emails.support} /> مع ذكر البريد الإلكتروني المسجل وتاريخ العملية، وسيتم الرد ومعالجة الطلب خلال 3–5 أيام عمل إلى وسيلة الدفع الأصلية عبر Ziina. الجهة المشغلة: {LEGAL_ENTITY.name.ar}، رخصة SRTIP رقم {LEGAL_ENTITY.licenseNumber}، {LEGAL_ENTITY.address.ar}.
              </p>
            </>
          ) : (
            <>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">1. Refund Eligibility</h3>
              <p>
                Full refunds are available within 14 days of purchase via Ziina if no stories from the purchased pack have been used. Duplicate charges or technical billing errors are refunded in full.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">2. Failed Generations</h3>
              <p>
                Failed story generations do not deduct from your story balance. If a technical error ever causes an unintended deduction, contact <EmailBadge email={LEGAL_ENTITY.emails.support} /> with your error reference ID for immediate restoration.
              </p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">3. How to Request a Refund</h3>
              <p>
                Email <EmailBadge email={LEGAL_ENTITY.emails.support} /> with your registered email and transaction date. Approved refunds are processed back to your original payment method via Ziina within 3–5 business days. Operated by {LEGAL_ENTITY.name.en}, SRTIP Free Zone License No. {LEGAL_ENTITY.licenseNumber}, {LEGAL_ENTITY.address.en}.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage({ setCurrentView }) {
  const { lang } = useLanguage();

  return (
    <div className={`max-w-xl mx-auto px-4 py-16 text-center ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <div className="glass-panel p-10 rounded-3xl space-y-6">
        <div className="text-6xl font-black text-amber-500">404</div>
        <h2 className="text-2xl font-black text-slate-900 dark:text-white">
          {lang === 'ar' ? 'الصفحة غير موجودة' : 'Page Not Found'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? 'عذراً، الرابط الذي تحاول زيارته غير متوفر أو تم نقله.'
            : 'Sorry, the page you are looking for does not exist or has been moved.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => setCurrentView('landing')}
            className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-lg"
          >
            {lang === 'ar' ? 'العودة للرئيسية' : 'Go Home'}
          </button>
          <button
            onClick={() => setCurrentView('stories-list')}
            className="px-6 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm"
          >
            {lang === 'ar' ? 'تصفح المكتبة' : 'Browse Library'}
          </button>
        </div>
      </div>
    </div>
  );
}
