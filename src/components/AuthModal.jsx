import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import HumanCheck from './HumanCheck';
import { 
  X, 
  Lock, 
  Mail, 
  User, 
  ShieldCheck, 
  ArrowRight, 
  ArrowLeft, 
  AlertCircle, 
  CheckCircle2, 
  RefreshCw, 
  KeyRound, 
  Sparkles 
} from 'lucide-react';

export default function AuthModal() {
  const { 
    authModalOpen, 
    authModalTab, 
    setAuthModalTab, 
    closeAuthModal, 
    login, 
    signup, 
    verifyOtp, 
    resendOtp, 
    otpEmail, 
    otpNotice,
    forgotPassword,
    resetPassword
  } = useAuth();
  
  const { lang, dir, t } = useLanguage();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [accountHolderRole, setAccountHolderRole] = useState('parent');
  const [otpCode, setOtpCode] = useState('');
  
  // Forgot / Reset Password States
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [forgotSuccessNotice, setForgotSuccessNotice] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [humanVerified, setHumanVerified] = useState(false);

  // OTP Expiration Countdown (300s = 5 mins)
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(300);

  useEffect(() => {
    if (authModalTab === 'otp') {
      setOtpSecondsLeft(300);
      setResendCooldown(60);
      setOtpCode('');
    }
    if (authModalTab === 'forgot-password') {
      setForgotEmail(email);
    }
    setHumanVerified(false);
    setError('');
  }, [authModalTab]);

  useEffect(() => {
    if (authModalTab !== 'otp' || otpSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setOtpSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [authModalTab, otpSecondsLeft]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!authModalOpen) return;
    setEmail('');
    setPassword('');
    setError('');
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  // Password Strength Validations (Signup)
  const hasMinLength = password.length >= 8;
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>_\-=+]/.test(password);
  const isPasswordValid = hasMinLength && hasNumber && hasSpecialChar;

  // Password Strength Validations (New Password for Reset)
  const hasNewMinLength = newPassword.length >= 8;
  const hasNewNumber = /[0-9]/.test(newPassword);
  const hasNewSpecialChar = /[!@#$%^&*(),.?":{}|<>_\-=+]/.test(newPassword);
  const isNewPasswordValid = hasNewMinLength && hasNewNumber && hasNewSpecialChar;

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);
    if (!res.success && !res.unverified) {
      setError(res.message);
    }
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    if (!isPasswordValid) {
      setError(lang === 'ar' ? 'يرجى استيفاء كافة شروط كلمة المرور القوية' : 'Please meet all strong password requirements');
      return;
    }
    if (!acceptedLegal) {
      setError(lang === 'ar'
        ? 'يرجى الموافقة على الشروط والأحكام وسياسة الخصوصية وإقرار ولي الأمر/المعلم.'
        : 'Please accept the Terms, Privacy Policy, and Parent/Guardian/Teacher declaration.');
      return;
    }
    setError('');
    setLoading(true);
    const res = await signup({ email, password, firstName, lastName, lang, acceptedLegal, accountHolderRole });
    setLoading(false);
    if (!res.success) {
      setError(res.message);
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    if (otpCode.trim().length !== 4) {
      setError(lang === 'ar' ? 'يرجى إدخال رمز التحقق المكون من 4 أرقام' : 'Please enter the 4-digit code');
      return;
    }
    setError('');
    setLoading(true);
    const res = await verifyOtp(otpCode.trim());
    setLoading(false);
    if (!res.success) {
      setError(res.message);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setError('');
    setOtpCode('');
    setResendCooldown(60);
    setOtpSecondsLeft(300);
    await resendOtp(lang);
  };

  // Forgot Password Submit (Anti-User-Enumeration Compliant)
  const handleForgotPasswordSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!forgotEmail || !forgotEmail.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال البريد الإلكتروني' : 'Please enter your email address');
      return;
    }
    setError('');
    setLoading(true);
    const res = await forgotPassword(forgotEmail.trim(), lang);
    setLoading(false);
    
    // Always show generic message and move to reset step
    setForgotSuccessNotice(res.message || (lang === 'ar' 
      ? 'إذا كان هذا البريد مسجلاً في منصة قصص، فقد تم إرسال رمز التحقق إليه.' 
      : 'If this email is registered with Qisas Platform, a verification code has been sent.'));
    setResendCooldown(60);
    setAuthModalTab('reset-password');
  };

  // Reset Password Submit
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetOtpCode || resetOtpCode.trim().length !== 4) {
      setError(lang === 'ar' ? 'يرجى إدخال رمز التحقق المكون من 4 أرقام' : 'Please enter the 4-digit verification code');
      return;
    }
    if (!isNewPasswordValid) {
      setError(lang === 'ar' ? 'يرجى استيفاء شروط كلمة المرور الجديدة القوية' : 'Please satisfy all new password requirements');
      return;
    }
    setError('');
    setLoading(true);
    const res = await resetPassword({
      email: forgotEmail.trim(),
      otp: resetOtpCode.trim(),
      newPassword,
      lang
    });
    setLoading(false);
    if (!res.success) {
      setError(res.message);
    }
  };

  const formatCountdown = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'تسجيل الدخول أو إنشاء حساب' : 'Sign In or Sign Up'}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in overflow-y-auto ${lang === 'ar' ? 'font-arabic' : ''}`}
    >
      <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto p-6 sm:p-8 rounded-3xl glass-panel bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl my-auto">
        
        {/* Close Modal Button */}
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label={lang === 'ar' ? 'إغلاق النافذة' : 'Close dialog'}
          className={`sticky top-0 z-10 float-${lang === 'ar' ? 'left' : 'right'} p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors`}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center mb-6">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-gradient-to-tr from-amber-500 to-indigo-600 flex items-center justify-center text-white shadow-lg">
            {authModalTab === 'forgot-password' || authModalTab === 'reset-password' ? (
              <KeyRound className="w-7 h-7" />
            ) : (
              <Sparkles className="w-7 h-7" />
            )}
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white">
            {authModalTab === 'otp'
              ? (lang === 'ar' ? 'تأكيد الحساب برمز OTP' : 'Verify Email with OTP')
              : authModalTab === 'forgot-password'
              ? (lang === 'ar' ? 'استعادة كلمة المرور' : 'Forgot Password')
              : authModalTab === 'reset-password'
              ? (lang === 'ar' ? 'تعيين كلمة المرور الجديدة' : 'Reset Password')
              : (lang === 'ar' ? 'مرحباً بك في منصة قصص' : 'Welcome to Qisas Platform')}
          </h2>
          <p className="text-xs font-bold text-slate-500 mt-1">
            {authModalTab === 'otp'
              ? (lang === 'ar' ? `تم إرسال رمز التحقق إلى ${otpEmail}` : `Verification code sent to ${otpEmail}`)
              : authModalTab === 'forgot-password'
              ? (lang === 'ar' ? 'أدخل بريدك الإلكتروني المسجل لاستلام رمز التحقق' : 'Enter your registered email to receive a reset code')
              : authModalTab === 'reset-password'
              ? (lang === 'ar' ? 'أدخل رمز التحقق (4 أرقام) وكلمة المرور الجديدة' : 'Enter the 4-digit code and your new password')
              : (lang === 'ar' ? 'بوابتك الإبداعية لتأليف ورواية القصص' : 'Your gateway to interactive story creation')}
          </p>
        </div>

        {/* Tabs Switcher (Only visible for Login / Signup) */}
        {(authModalTab === 'login' || authModalTab === 'signup') && (
          <div className="grid grid-cols-2 p-1 mb-6 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-bold">
            <button
              onClick={() => { setAuthModalTab('login'); setError(''); }}
              className={`py-2.5 rounded-xl transition-all ${
                authModalTab === 'login'
                  ? 'bg-white dark:bg-slate-900 text-amber-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
            </button>
            <button
              onClick={() => { setAuthModalTab('signup'); setError(''); }}
              className={`py-2.5 rounded-xl transition-all ${
                authModalTab === 'signup'
                  ? 'bg-white dark:bg-slate-900 text-amber-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'ar' ? 'حساب جديد' : 'Sign Up'}
            </button>
          </div>
        )}

        {/* Error Alert Box */}
        {error && (
          <div className="mb-4 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* TAB 1: LOGIN FORM */}
        {authModalTab === 'login' && (
          <form onSubmit={handleLoginSubmit} autoComplete="off" className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
              </label>
              <div className="relative">
                <input
                  type="email"
                  name="qisas_login_email"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.com"
                  className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                />
                <Mail className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'ar' ? 'كلمة المرور' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type="password"
                  name="qisas_login_password"
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                />
                <Lock className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
              </div>
            </div>

            {/* Forgot Password Link */}
            <div className="flex items-center justify-end -mt-1 mb-1">
              <button
                type="button"
                onClick={() => {
                  setForgotEmail(email);
                  setAuthModalTab('forgot-password');
                  setError('');
                }}
                className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline"
              >
                {lang === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot Password?'}
              </button>
            </div>

            <HumanCheck lang={lang} onVerifyChange={setHumanVerified} />

            <button
              type="submit"
              disabled={loading || !humanVerified}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white font-black text-sm transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>{lang === 'ar' ? 'دخول' : 'Sign In'}</span>
                  {lang === 'ar' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                </>
              )}
            </button>
          </form>
        )}

        {/* TAB 2: SIGNUP FORM */}
        {authModalTab === 'signup' && (
          <form onSubmit={handleSignupSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'الاسم الأول' : 'First Name'}
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder={lang === 'ar' ? 'محمد' : 'John'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'اسم العائلة' : 'Last Name'}
                </label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder={lang === 'ar' ? 'المنصور' : 'Doe'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                />
                <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'كلمة المرور' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type="password"
                  name="qisas_login_password"
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                />
                <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>

            {/* Password Validation Requirements */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
              <div className={`flex items-center gap-1.5 ${hasMinLength ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? '8 خانات على الأقل' : 'At least 8 characters'}</span>
              </div>
              <div className={`flex items-center gap-1.5 ${hasNumber ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'يحتوي على رقم واحد على الأقل' : 'At least one number'}</span>
              </div>
              <div className={`flex items-center gap-1.5 ${hasSpecialChar ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'يحتوي على رمز خاص واحد على الأقل (!@#$...)' : 'At least one special character'}</span>
              </div>
            </div>

            {/* Account-holder age/role & Parental Consent (A-2) */}
            <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {lang === 'ar' ? 'صفة صاحب الحساب (18+ سنة فقط):' : 'Account Holder Role (Adults 18+ only):'}
                </label>
                <select
                  value={accountHolderRole}
                  onChange={(e) => setAccountHolderRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium"
                >
                  <option value="parent">{lang === 'ar' ? 'ولي أمر (أب / أم)' : 'Parent'}</option>
                  <option value="guardian">{lang === 'ar' ? 'وصي قانوني' : 'Legal Guardian'}</option>
                  <option value="teacher">{lang === 'ar' ? 'معلم / مؤسسة تعليمية' : 'Teacher / Educator'}</option>
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {lang === 'ar'
                    ? 'الحسابات مخصصة للبالغين فقط لإدارة تجربة الأطفال (3–12 سنة) بموافقة ولي الأمر.'
                    : 'Accounts are for adults (18+) supervising children (ages 3–12), with parental consent.'}
                </p>
              </div>

              <label className="flex items-start gap-2 cursor-pointer text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
                <input
                  type="checkbox"
                  checked={acceptedLegal}
                  onChange={(e) => setAcceptedLegal(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-amber-500 rounded shrink-0"
                />
                <span>
                  {lang === 'ar' ? (
                    <>
                      أقر بأنني بالغ (18+) وأوافق على{' '}
                      <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-amber-600 dark:text-amber-400 underline font-bold">الشروط والأحكام</a>
                      {' '}و{' '}
                      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-amber-600 dark:text-amber-400 underline font-bold">سياسة الخصوصية وموافقة ولي الأمر</a>
                      {' '}و{' '}
                      <a href="/refunds" target="_blank" rel="noopener noreferrer" className="text-amber-600 dark:text-amber-400 underline font-bold">سياسة الاسترجاع</a>.
                    </>
                  ) : (
                    <>
                      I confirm I am an adult (18+) and accept the{' '}
                      <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-amber-600 dark:text-amber-400 underline font-bold">Terms of Service</a>
                      {', '}
                      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-amber-600 dark:text-amber-400 underline font-bold">Privacy Policy & Parental Consent</a>
                      {', and '}
                      <a href="/refunds" target="_blank" rel="noopener noreferrer" className="text-amber-600 dark:text-amber-400 underline font-bold">Refund Policy</a>.
                    </>
                  )}
                </span>
              </label>
            </div>

            <HumanCheck lang={lang} onVerifyChange={setHumanVerified} />

            <button
              type="submit"
              disabled={loading || !isPasswordValid || !acceptedLegal || !humanVerified}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white font-black text-sm transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>{lang === 'ar' ? 'إنشاء حساب وإرسال رمز التحقق' : 'Sign Up & Send Code'}</span>
                  {lang === 'ar' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                </>
              )}
            </button>
          </form>
        )}

        {/* TAB 3: FORGOT PASSWORD REQUEST FORM */}
        {authModalTab === 'forgot-password' && (
          <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'ar' ? 'البريد الإلكتروني المسجل' : 'Registered Email Address'}
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="name@domain.com"
                  className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                />
                <Mail className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
              </div>
            </div>

            <HumanCheck lang={lang} onVerifyChange={setHumanVerified} />

            <button
              type="submit"
              disabled={loading || !humanVerified}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white font-black text-sm transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>{lang === 'ar' ? 'إرسال رمز التحقق' : 'Send Reset Code'}</span>
                  {lang === 'ar' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                </>
              )}
            </button>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => { setAuthModalTab('login'); setError(''); }}
                className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:underline"
              >
                {lang === 'ar' ? '← العودة لتسجيل الدخول' : '← Back to Sign In'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 4: RESET PASSWORD WITH OTP */}
        {authModalTab === 'reset-password' && (
          <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
            {/* Generic Safe Notice (Anti-Enumeration Compliant) */}
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <span className="leading-relaxed">
                {forgotSuccessNotice || (lang === 'ar'
                  ? 'إذا كان هذا البريد مسجلاً في منصة قصص، فقد تم إرسال رمز التحقق إليه.'
                  : 'If this email is registered with Qisas Platform, a verification code has been sent.')}
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
              </label>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'رمز التحقق (4 أرقام)' : '4-Digit Verification Code'}
              </label>
              <input
                type="text"
                required
                maxLength={4}
                value={resetOtpCode}
                onChange={(e) => setResetOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-mono text-xl font-black tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'كلمة المرور الجديدة' : 'New Password'}
              </label>
              <div className="relative">
                <input
                  type="password"
                  name="qisas_login_password"
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                />
                <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>

            {/* Password Validation Checklist */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
              <div className={`flex items-center gap-1.5 ${hasNewMinLength ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? '8 خانات على الأقل' : 'At least 8 characters'}</span>
              </div>
              <div className={`flex items-center gap-1.5 ${hasNewNumber ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'يحتوي على رقم واحد على الأقل' : 'At least one number'}</span>
              </div>
              <div className={`flex items-center gap-1.5 ${hasNewSpecialChar ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'يحتوي على رمز خاص واحد على الأقل (!@#$...)' : 'At least one special character'}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !isNewPasswordValid || resetOtpCode.length !== 4}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white font-black text-sm transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <span>{lang === 'ar' ? 'تحديث كلمة المرور والدخول' : 'Reset Password & Sign In'}</span>
              )}
            </button>

            <div className="flex items-center justify-between text-xs pt-2">
              <button
                type="button"
                onClick={() => { setAuthModalTab('login'); setError(''); }}
                className="font-bold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:underline"
              >
                {lang === 'ar' ? '← العودة لتسجيل الدخول' : '← Back to Sign In'}
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0}
                onClick={handleForgotPasswordSubmit}
                className="font-bold text-amber-600 dark:text-amber-400 disabled:opacity-50 hover:underline"
              >
                {resendCooldown > 0
                  ? (lang === 'ar' ? `إعادة الإرسال بعد (${resendCooldown}s)` : `Resend in (${resendCooldown}s)`)
                  : (lang === 'ar' ? 'إعادة إرسال الرمز' : 'Resend Code')}
              </button>
            </div>
          </form>
        )}

        {/* TAB 5: 4-DIGIT SIGNUP OTP VERIFICATION SCREEN */}
        {authModalTab === 'otp' && (
          <form onSubmit={handleOtpSubmit} className="space-y-6 text-center">
            
            {otpNotice && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold">
                {otpNotice}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-3">
                {lang === 'ar' ? 'أدخل رمز التحقق المكون من 4 أرقام:' : 'Enter the 4-digit code:'}
              </label>

              {/* 4-Digit Numeric Box */}
              <input
                type="text"
                maxLength={4}
                autoFocus
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-48 mx-auto px-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border-2 border-amber-500 text-center text-3xl font-mono font-black tracking-[12px] focus:outline-none focus:ring-4 focus:ring-amber-500/20 text-slate-900 dark:text-white"
              />
            </div>

            {/* Countdown Expiry Timer */}
            <div className="flex flex-col items-center justify-center gap-1.5 text-xs font-bold">
              <div className="flex items-center gap-2">
                <span className="text-slate-500">
                  {lang === 'ar' ? 'صلاحية الرمز:' : 'Code expires in:'}
                </span>
                <span className={`font-mono px-2 py-0.5 rounded-md ${otpSecondsLeft < 60 ? 'bg-rose-500/20 text-rose-600' : 'bg-amber-500/20 text-amber-600'}`}>
                  {formatCountdown(otpSecondsLeft)}
                </span>
              </div>
              {otpSecondsLeft <= 0 && (
                <p className="text-rose-600 dark:text-rose-400 font-bold">
                  {lang === 'ar' ? 'انتهت صلاحية الرمز. يرجى الضغط على "إعادة إرسال رمز جديد" أدناه.' : 'Verification code expired. Please click "Resend new code" below.'}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length !== 4 || otpSecondsLeft <= 0}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-indigo-600 hover:from-emerald-600 hover:to-indigo-700 text-white font-black text-sm transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <ShieldCheck className="w-5 h-5" />
                  <span>{lang === 'ar' ? 'تأكيد الرمز وتفعيل الحساب' : 'Verify & Activate Account'}</span>
                </>
              )}
            </button>

            {/* Resend Code Button */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={resendCooldown > 0}
                onClick={handleResend}
                className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline disabled:opacity-50"
              >
                {resendCooldown > 0
                  ? (lang === 'ar' ? `إعادة الإرسال بعد (${resendCooldown} ثانية)` : `Resend available in (${resendCooldown}s)`)
                  : (lang === 'ar' ? 'لم يصلك الرمز؟ إعادة إرسال رمز جديد' : 'Didn\'t get the code? Resend new code')}
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
}
