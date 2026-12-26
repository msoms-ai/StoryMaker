import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('qisas_token') || null);
  const [loading, setLoading] = useState(true);
  
  // Auth Modal State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState('login'); // 'login' | 'signup' | 'otp'
  const [otpEmail, setOtpEmail] = useState('');
  const [otpNotice, setOtpNotice] = useState('');

  // Platform Settings State
  const [settings, setSettings] = useState(null);

  // Apply dynamic font to document root whenever settings are loaded/changed
  useEffect(() => {
    if (settings?.arabicFont) {
      document.documentElement.style.setProperty('--story-font', `'${settings.arabicFont}', 'Cairo', 'Tajawal', sans-serif`);
      document.documentElement.setAttribute('data-story-font', settings.arabicFont);
    }
  }, [settings?.arabicFont]);

  // Re-validate session on bfcache restore (Back/Forward) or cross-tab sign-out (Task 3)
  useEffect(() => {
    const syncAuthFromStorage = () => {
      const storedToken = localStorage.getItem('qisas_token') || null;
      if (!storedToken) {
        setToken(null);
        setUser(null);
      } else if (storedToken !== token) {
        setToken(storedToken);
      }
    };
    const onPageShow = (e) => {
      if (e.persisted) syncAuthFromStorage();
    };
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('storage', syncAuthFromStorage);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('storage', syncAuthFromStorage);
    };
  }, [token]);

  // Fetch current user from token on mount
  useEffect(() => {
    fetchSettings();
    if (token) {
      fetchCurrentUser(token);
    } else {
      setLoading(false);
    }
  }, [token]);

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.success && data.settings) {
        setSettings(data.settings);
        if (data.settings.arabicFont) {
          document.documentElement.style.setProperty('--story-font', `'${data.settings.arabicFont}', 'Cairo', 'Tajawal', sans-serif`);
          document.documentElement.setAttribute('data-story-font', data.settings.arabicFont);
        }
      }
    } catch (e) {
      console.warn('[AuthContext] Settings notice:', e.message);
    }
  };

  const fetchCurrentUser = async (authToken) => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) {
        // Keep session token on transient 5xx/gateway errors
        return;
      }
      const data = await res.json();
      if (data.success && data.user) {
        setUser(data.user);
      } else if (data.message && /expired|invalid|unauthorized/i.test(data.message)) {
        logout();
      }
    } catch (err) {
      console.error('[AuthContext] Transient error fetching current user (keeping token):', err);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      if (!res.ok && res.headers.get('content-type')?.includes('text/html')) {
        return { success: false, message: 'تعذر الاتصال بالخدمة حالياً. يرجى المحاولة مرة أخرى لاحقاً. (Service temporarily unavailable. Please try again shortly.)' };
      }
      const data = await res.json();
      if (data.success && data.token) {
        localStorage.setItem('qisas_token', data.token);
        setToken(data.token);
        setUser(data.user);
        setAuthModalOpen(false);
        return { success: true };
      }
      if (data.unverified) {
        setOtpEmail(email);
        setOtpNotice(data.message);
        setAuthModalTab('otp');
        return { success: false, unverified: true, message: data.message };
      }
      return { success: false, message: data.message || 'Login failed' };
    } catch (err) {
      console.error(err);
      return { success: false, message: 'تعذر الاتصال بالخادم. يرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً. (Unable to connect to server. Please check your internet connection.)' };
    }
  };

  const signup = async ({ email, password, firstName, lastName, lang = 'ar', acceptedLegal, accountHolderRole }) => {
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, firstName, lastName, lang, acceptedLegal, accountHolderRole })
      });
      if (!res.ok && res.headers.get('content-type')?.includes('text/html')) return { success: false, message: 'Server Configuration Error.' };
      const data = await res.json();
      if (data.success) {
        setOtpEmail(email);
        setOtpNotice(data.message);
        setAuthModalTab('otp');
        return { success: true, devOtp: data.devOtp };
      }
      return { success: false, message: data.message || 'Signup failed' };
    } catch (err) { return { success: false, message: 'Network error.' }; }
  };

  const verifyOtp = async (otpCode) => {
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail, otpCode })
      });
      if (!res.ok && res.headers.get('content-type')?.includes('text/html')) return { success: false, message: 'Server Configuration Error.' };
      const data = await res.json();
      if (data.success && data.token) {
        localStorage.setItem('qisas_token', data.token);
        setToken(data.token);
        setUser(data.user);
        setAuthModalOpen(false);
        return { success: true };
      }
      return { success: false, message: data.message || 'Verification failed' };
    } catch (err) { return { success: false, message: 'Network error.' }; }
  };

  const resendOtp = async (lang = 'ar') => {
    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail, lang })
      });
      if (!res.ok && res.headers.get('content-type')?.includes('text/html')) return { success: false, message: 'Server Configuration Error.' };
      const data = await res.json();
      return data;
    } catch (err) { return { success: false, message: 'Network error.' }; }
  };

  const logout = () => {
    localStorage.removeItem('qisas_token');
    try {
      Object.keys(sessionStorage).forEach((k) => {
        if (k.startsWith('wizard_')) sessionStorage.removeItem(k);
      });
    } catch {}
    setToken(null);
    setUser(null);
  };

  const updateProfile = (updatedUser) => {
    setUser(updatedUser);
  };

  const forgotPassword = async (email, lang = 'ar') => {
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, lang })
      });
      const data = await res.json();
      return data;
    } catch (err) {
      return {
        success: false,
        message: lang === 'ar' ? 'تعذر الاتصال بالخادم. يرجى المحاولة لاحقاً.' : 'Network error. Please try again later.'
      };
    }
  };

  const resetPassword = async ({ email, otp, newPassword, lang = 'ar' }) => {
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp, newPassword, lang })
      });
      const data = await res.json();
      if (data.success && data.token && data.user) {
        localStorage.setItem('qisas_token', data.token);
        setToken(data.token);
        setUser(data.user);
        setAuthModalOpen(false);
      }
      return data;
    } catch (err) {
      return {
        success: false,
        message: lang === 'ar' ? 'تعذر الاتصال بالخادم. يرجى المحاولة لاحقاً.' : 'Network error. Please try again later.'
      };
    }
  };

  const openAuthModal = (tab = 'login', email = '') => {
    setAuthModalTab(tab);
    if (email) setOtpEmail(email);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
  };

  // Role & Permissions Helper Getters
  const isAdmin = user?.role === 'Admin';
  const isStoryMaker = user?.role === 'Story Maker' || isAdmin;
  const isStoryReader = user?.role === 'Story Creator' || user?.role === 'Story Reader';
  const freeStoriesCount = user?.freeStoriesLeft ?? 0;
  const canCreateStory = isAdmin || isStoryMaker || freeStoriesCount > 0;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        settings,
        fetchSettings,
        authModalOpen,
        authModalTab,
        otpEmail,
        otpNotice,
        openAuthModal,
        closeAuthModal,
        setAuthModalTab,
        login,
        signup,
        verifyOtp,
        resendOtp,
        logout,
        updateProfile,
        forgotPassword,
        resetPassword,
        refreshUser: () => token && fetchCurrentUser(token),
        isAdmin,
        isStoryMaker,
        isStoryReader,
        freeStoriesCount,
        canCreateStory
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
