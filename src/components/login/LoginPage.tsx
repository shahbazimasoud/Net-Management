import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../../i18n';
import { useAuth, AuthUser } from '../../context/AuthContext';
import { NetworkGlobe3D, GlobeThemeType } from './NetworkGlobe3D';
import { MilkyWayGalaxy3D } from './MilkyWayGalaxy3D';
import { MatrixRain3D } from './MatrixRain3D';
import { APP_VERSION } from '../../appVersion';
import { loadGeneralSettings, STORAGE_KEYS } from '../../services/settingsStorage';
import { PanelGeneralSettings } from '../../types';
import {
  ShieldCheck,
  Server,
  User,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  LogIn,
  Globe,
  Layers,
  Palette,
  Sun,
  Moon,
  Network,
  Router,
  Cpu,
  Mail,
  Clock,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Laptop,
  Smartphone,
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess?: (user: AuthUser) => void;
  currentTheme?: GlobeThemeType;
  onThemeChange?: (theme: GlobeThemeType) => void;
  initialSettings?: PanelGeneralSettings;
}

const THEME_OPTIONS: { id: GlobeThemeType; name: string; nameFa: string; color: string; isLight?: boolean }[] = [
  { id: 'obsidian', name: 'Obsidian Space', nameFa: 'فضایی آبسیدین', color: '#6366f1' },
  { id: 'emerald', name: 'Emerald Cyber', nameFa: 'زمردی سایبر', color: '#10b981' },
  { id: 'cobalt', name: 'Cobalt Blue', nameFa: 'کبالت پررنگ', color: '#0284c7' },
  { id: 'rose', name: 'Rose Red', nameFa: 'زرشکی نئون', color: '#f43f5e' },
  { id: 'amber', name: 'Amber Gold', nameFa: 'کهربایی طلایی', color: '#f59e0b' },
  { id: 'light', name: 'Clean Light', nameFa: 'تم روشن و شفاف', color: '#ffffff', isLight: true },
  { id: 'google-dark', name: 'Google Dark', nameFa: 'گوگل دارک', color: '#8ab4f8' },
];

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  currentTheme: propTheme,
  onThemeChange,
  initialSettings: propSettings,
}) => {
  const { isEn, language, setLanguage, isRtl } = useLanguage();
  const { login } = useAuth();
  const [generalSettings, setGeneralSettings] = useState<PanelGeneralSettings>(() => propSettings || loadGeneralSettings());

  useEffect(() => {
    if (propSettings) {
      setGeneralSettings(propSettings);
    }
  }, [propSettings]);

  // Local or propagated theme state (respect user preference if customized, fallback to system default)
  const [theme, setTheme] = useState<GlobeThemeType>(() => {
    if (propTheme) return propTheme;
    const userCustomized = localStorage.getItem('user_customized_theme') === 'true';
    const saved = localStorage.getItem('panel_theme') as GlobeThemeType;
    if (userCustomized && saved) return saved;
    const initialSettings = propSettings || loadGeneralSettings();
    return (initialSettings?.defaultTheme as GlobeThemeType) || saved || 'obsidian';
  });

  useEffect(() => {
    if (propTheme && propTheme !== theme) {
      setTheme(propTheme);
    }
  }, [propTheme, theme]);

  const [showThemePicker, setShowThemePicker] = useState(false);

  const isLight = theme === 'light';

  // Apply theme to HTML documentElement
  const handleSelectTheme = (newTheme: GlobeThemeType, isUserAction: boolean = true) => {
    setTheme(newTheme);
    const isNewThemeLight = newTheme === 'light';
    localStorage.setItem('panel_theme', newTheme);
    localStorage.setItem('theme_mode', isNewThemeLight ? 'light' : 'dark');
    if (isUserAction) {
      localStorage.setItem('user_customized_theme', 'true');
    }

    if (typeof document !== 'undefined') {
      // Remove previous theme classes
      THEME_OPTIONS.forEach((t) => {
        document.documentElement.classList.remove(`theme-${t.id}`);
      });
      document.documentElement.classList.add(`theme-${newTheme}`);

      if (isNewThemeLight) {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
      } else {
        document.documentElement.classList.add('dark');
        document.documentElement.classList.remove('light');
      }
    }

    if (onThemeChange) {
      onThemeChange(newTheme);
    }
    setShowThemePicker(false);
  };

  useEffect(() => {
    // Initial sync of theme on mount
    handleSelectTheme(theme, false);

    const handleSettingsChange = (e: Event) => {
      const customEvt = e as CustomEvent<{ settings?: PanelGeneralSettings }>;
      if (customEvt.detail?.settings) {
        setGeneralSettings(customEvt.detail.settings);
      } else {
        setGeneralSettings(loadGeneralSettings());
      }
    };
    window.addEventListener('nettopology_general_settings_changed', handleSettingsChange);
    return () => window.removeEventListener('nettopology_general_settings_changed', handleSettingsChange);
  }, []);

  // Random image selection seed per LoginPage mount / session visit
  const [randomSeed] = useState<number>(() => Math.random());

  const activeShowcaseImage = React.useMemo(() => {
    if (generalSettings?.loginVisualMode !== 'image') return null;
    const imgs = Array.isArray(generalSettings?.loginUploadedImages)
      ? generalSettings.loginUploadedImages.filter((i) => i && i.dataUrl)
      : [];
    if (imgs.length === 0) {
      if (typeof window !== 'undefined') {
        try {
          const cachedRaw = localStorage.getItem(STORAGE_KEYS.LOGIN_ACTIVE_IMAGE_CACHE);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed && parsed.dataUrl) return parsed;
          }
        } catch (e) {}
      }
      return null;
    }

    if (generalSettings?.loginImageMode === 'random') {
      const idx = Math.floor(randomSeed * imgs.length) % imgs.length;
      return imgs[idx] || imgs[0];
    }

    if (generalSettings?.loginSelectedImageId) {
      const found = imgs.find((i) => i.id === generalSettings.loginSelectedImageId);
      if (found) return found;
    }
    return imgs[0];
  }, [
    generalSettings?.loginVisualMode,
    generalSettings?.loginImageMode,
    generalSettings?.loginSelectedImageId,
    generalSettings?.loginUploadedImages,
    randomSeed,
  ]);

  const allowedAuth = generalSettings?.allowedAuthMethods || 'both';

  const [authType, setAuthType] = useState<'local' | 'ad'>(() => {
    const initial = propSettings || loadGeneralSettings();
    return initial?.allowedAuthMethods === 'ad_only' ? 'ad' : 'local';
  });
  const autoSwitchedFromLocalRef = useRef(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [domain, setDomain] = useState('corp.internal');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const handleUsernameChange = (nextValue: string) => {
    setUsername(nextValue);
    if (allowedAuth === 'both') {
      const hasDomainSyntax = nextValue.includes('@') || nextValue.includes('\\');
      if (hasDomainSyntax && authType === 'local') {
        autoSwitchedFromLocalRef.current = true;
        setAuthType('ad');
        setErrorMsg(null);
      } else if (!hasDomainSyntax && autoSwitchedFromLocalRef.current && authType === 'ad') {
        autoSwitchedFromLocalRef.current = false;
        setAuthType('local');
        setErrorMsg(null);
      }
    }
  };

  // Sync authType if allowedAuth changes
  useEffect(() => {
    if (allowedAuth === 'ad_only') {
      autoSwitchedFromLocalRef.current = false;
      setAuthType('ad');
    } else if (allowedAuth === 'local_only') {
      autoSwitchedFromLocalRef.current = false;
      setAuthType('local');
    }
  }, [allowedAuth]);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [lockedRemaining, setLockedRemaining] = useState<number | null>(null);

  // 2-Step Verification (2FA) State
  const [requires2FA, setRequires2FA] = useState(false);
  const [twoFactorMethod, setTwoFactorMethod] = useState<'email' | 'totp'>('email');
  const [backupCodesAvailable, setBackupCodesAvailable] = useState(false);
  const [emailFallbackAvailable, setEmailFallbackAvailable] = useState(true);
  const [usingBackupCode, setUsingBackupCode] = useState(false);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');
  const [otpExpiresIn, setOtpExpiresIn] = useState<number>(300);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [resending, setResending] = useState(false);
  const [verifying2FA, setVerifying2FA] = useState(false);
  const [allowRememberDevice, setAllowRememberDevice] = useState<boolean>(true);
  const [trustDevice, setTrustDevice] = useState<boolean>(true);
  const [emailSentNotice, setEmailSentNotice] = useState<boolean>(true);
  const [emailErrorMessage, setEmailErrorMessage] = useState<string | null>(null);
  const [successFeedback, setSuccessFeedback] = useState<string | null>(null);

  // Countdown timers for 2FA OTP validity and Resend Cooldown
  useEffect(() => {
    if (!requires2FA) return;
    const interval = setInterval(() => {
      setOtpExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [requires2FA]);

  // Countdown timer for lockout
  useEffect(() => {
    if (!lockedRemaining || lockedRemaining <= 0) return;
    const timer = setInterval(() => {
      setLockedRemaining((prev) => {
        if (!prev || prev <= 1) {
          setErrorMsg(null);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedRemaining]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setErrorMsg(isEn ? 'Please enter both username and password.' : 'لطفاً نام کاربری و کلمه عبور را وارد فرمایید.');
      return;
    }

    const trimmedUsername = username.trim();
    const hasDomainInUsername = trimmedUsername.includes('@') || trimmedUsername.includes('\\');
    let extractedDomain = '';
    if (trimmedUsername.includes('@')) {
      extractedDomain = trimmedUsername.split('@')[1]?.trim() || '';
    } else if (trimmedUsername.includes('\\')) {
      extractedDomain = trimmedUsername.split('\\')[0]?.trim() || '';
    }

    // Automatically classify domain (UPN / NetBIOS) vs local account without blocking on the active tab
    const effectiveAuthType: 'local' | 'ad' =
      allowedAuth === 'ad_only'
        ? 'ad'
        : allowedAuth === 'local_only'
        ? 'local'
        : hasDomainInUsername
        ? 'ad'
        : authType;

    if (effectiveAuthType !== authType && allowedAuth === 'both') {
      autoSwitchedFromLocalRef.current = effectiveAuthType === 'ad';
      setAuthType(effectiveAuthType);
    }

    const effectiveDomain = extractedDomain || domain.trim() || 'corp.internal';

    if (effectiveAuthType === 'ad' && !hasDomainInUsername && !domain.trim()) {
      setErrorMsg(
        isEn
          ? 'Please enter your domain name or include it in your username (e.g. user@domain.com).'
          : 'لطفاً نام دامین را وارد کنید یا در قالب user@domain.com در نام کاربری درج فرمایید.'
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuccessFeedback(null);

    try {
      const cleanUsername = trimmedUsername.toLowerCase();
      const userSpecificToken = cleanUsername
        ? localStorage.getItem(`nettopology_trusted_device_${cleanUsername}`)
        : null;
      const globalTrustedToken = localStorage.getItem('nettopology_trusted_device_token');
      const candidateTrustedDeviceToken = userSpecificToken || globalTrustedToken || '';

      // Ensure safe ASCII header or fallback to body payload only
      const isAsciiToken = Boolean(candidateTrustedDeviceToken && /^[A-Za-z0-9_\-.:+=]+$/.test(candidateTrustedDeviceToken));
      const reqHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      };
      if (isAsciiToken) {
        reqHeaders['X-Trusted-Device-Token'] = candidateTrustedDeviceToken;
      }

      const loginPayload = JSON.stringify({
        username: trimmedUsername,
        password: password.trim(),
        authType: effectiveAuthType,
        domain: effectiveDomain,
        rememberMe,
        trustedDeviceToken: candidateTrustedDeviceToken,
      });

      let res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: reqHeaders,
        body: loginPayload,
      });

      let contentType = res.headers.get('content-type') || '';
      let data: any = null;

      // Resilient recovery: if gateway was cold-starting or proxy gave a transient non-JSON response, retry once
      if (!contentType.includes('application/json')) {
        await new Promise((r) => setTimeout(r, 600));
        res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: reqHeaders,
          body: loginPayload,
        });
        contentType = res.headers.get('content-type') || '';
      }

      if (contentType.includes('application/json')) {
        data = await res.json();
      } else {
        const textResponse = await res.text().catch(() => '');
        console.warn('[Login non-JSON response]', res.status, textResponse.slice(0, 150));
        throw new Error(
          isEn
            ? `Authentication service is currently warming up (${res.status} ${res.statusText || 'Gateway Handshake'}). Please wait a few seconds and try again.`
            : `سرویس احراز هویت در حال راه‌اندازی است (${res.status}). لطفاً چند لحظه دیگر مجدداً تلاش فرمایید.`
        );
      }

      if (res.ok && data.success) {
        if (data.requires2FA) {
          // Intercept and launch Two-Step Verification challenge
          const method: 'email' | 'totp' = data.twoFactorMethod === 'totp' ? 'totp' : 'email';
          setRequires2FA(true);
          setTwoFactorMethod(method);
          setBackupCodesAvailable(Boolean(data.backupCodesAvailable));
          setEmailFallbackAvailable(data.emailFallbackAvailable !== false);
          setUsingBackupCode(false);
          setChallengeToken(data.challengeToken);
          setMaskedEmail(data.emailMasked || '');
          setOtpExpiresIn(data.expiresIn || 300);
          setAllowRememberDevice(data.allowRememberDevice !== false);
          setTrustDevice(true);
          setResendCooldown(method === 'totp' ? 0 : 45);
          setEmailSentNotice(method === 'totp' ? true : data.emailSent !== false);
          setEmailErrorMessage(data.emailError || null);
          setOtpCode('');
          setErrorMsg(null);
          setSuccessFeedback(
            isEn
              ? (data.message_en || data.message || 'Two-Step Verification code required.')
              : (data.message || 'کد تایید دو مرحله‌ای الزامی است.')
          );
          return;
        }

        login(data.token, data.user, rememberMe, data.effectivePolicy, {
          sessionTimeoutMinutes: data.sessionTimeoutMinutes,
          sessionTimeoutMode: data.sessionTimeoutMode,
          sessionExpiresAt: data.sessionExpiresAt,
        });
        if (onLoginSuccess) {
          onLoginSuccess(data.user);
        }
      } else {
        if (data.locked && data.remainingSec) {
          setLockedRemaining(data.remainingSec);
          setErrorMsg(
            isEn
              ? `Security Lockout: Account locked for ${data.remainingSec}s due to multiple failed attempts.`
              : `قفل امنیتی: به دلیل تلاش‌های مکرر، ورود تا ${data.remainingSec} ثانیه دیگر مسدود شد.`
          );
        } else {
          setErrorMsg(
            isEn
              ? data.error || 'Authentication failed. Please check credentials.'
              : data.message || 'نام کاربری یا کلمه عبور نادرست است.'
          );
          if (data.attemptsLeft !== undefined) {
            setAttemptsLeft(data.attemptsLeft);
          }
        }
      }
    } catch (err: any) {
      setErrorMsg(
        isEn
          ? `Authentication error: ${err.message || 'Service temporarily unavailable'}`
          : `خطای احراز هویت: ${err.message || 'سرویس در دسترس نیست'}`
      );
    } finally {
      setLoading(false);
    }
  };

  // Submit and verify 2FA OTP code
  const triggerVerify2FA = async (codeToVerify: string) => {
    if (!challengeToken || !codeToVerify.trim()) return;
    setVerifying2FA(true);
    setErrorMsg(null);
    try {
      const willTrustDevice = Boolean(allowRememberDevice && trustDevice);
      const res = await fetch('/api/auth/verify-2fa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': language,
        },
        body: JSON.stringify({
          challengeToken,
          code: codeToVerify.trim(),
          trustDevice: willTrustDevice,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        if (data.trustedDeviceToken) {
          try {
            localStorage.setItem('nettopology_trusted_device_token', data.trustedDeviceToken);
            const uname = (data.user?.username || username || '').trim().toLowerCase();
            if (uname) {
              localStorage.setItem(`nettopology_trusted_device_${uname}`, data.trustedDeviceToken);
            }
          } catch (e) {
            console.warn('[Trusted Device Storage Warning]', e);
          }
        } else if (!willTrustDevice) {
          // If the user deliberately unchecks "Trust this device", revoke local token
          try {
            localStorage.removeItem('nettopology_trusted_device_token');
            const uname = (data.user?.username || username || '').trim().toLowerCase();
            if (uname) {
              localStorage.removeItem(`nettopology_trusted_device_${uname}`);
            }
          } catch {}
        }

        login(data.token, data.user, rememberMe, data.effectivePolicy, {
          sessionTimeoutMinutes: data.sessionTimeoutMinutes,
          sessionTimeoutMode: data.sessionTimeoutMode,
          sessionExpiresAt: data.sessionExpiresAt,
        });
        if (onLoginSuccess) {
          onLoginSuccess(data.user);
        }
      } else {
        setErrorMsg(
          isEn
            ? (data.error || 'Invalid verification code. Please check your email.')
            : (data.message || 'کد تایید وارد شده نامعتبر است.')
        );
        if (data.attemptsLeft !== undefined) {
          setAttemptsLeft(data.attemptsLeft);
        }
        if (data.locked) {
          // If locked or max attempts exceeded, reset back to login
          setTimeout(() => {
            setRequires2FA(false);
            setChallengeToken(null);
          }, 3500);
        }
      }
    } catch (err: any) {
      setErrorMsg(
        isEn
          ? `Verification error: ${err.message || 'Network error'}`
          : `خطا در اعتبارسنجی کد: ${err.message || 'خطای شبکه'}`
      );
    } finally {
      setVerifying2FA(false);
    }
  };

  const handleVerify2FASubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.trim();
    if (usingBackupCode) {
      if (cleaned.length < 6) {
        setErrorMsg(
          isEn
            ? 'Please enter a valid 8-character recovery backup code.'
            : 'لطفاً کد پشتیبان ۸ کاراکتری را به صورت کامل وارد نمایید.'
        );
        return;
      }
      triggerVerify2FA(cleaned);
      return;
    }
    if (!cleaned || cleaned.length !== 6) {
      setErrorMsg(
        isEn
          ? 'Please enter the complete 6-digit verification code.'
          : 'لطفاً کد تایید ۶ رقمی را به طور کامل وارد نمایید.'
      );
      return;
    }
    triggerVerify2FA(cleaned);
  };

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (usingBackupCode) {
      const cleaned = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9);
      setOtpCode(cleaned);
      setErrorMsg(null);
      return;
    }
    const numeric = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtpCode(numeric);
    setErrorMsg(null);
    if (numeric.length === 6) {
      triggerVerify2FA(numeric);
    }
  };

  const handleResend2FA = async () => {
    if (!challengeToken || resendCooldown > 0 || resending) return;
    setResending(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/resend-2fa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': language,
        },
        body: JSON.stringify({ challengeToken }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTwoFactorMethod('email');
        setUsingBackupCode(false);
        setOtpCode('');
        setOtpExpiresIn(data.expiresIn || 300);
        setResendCooldown(45);
        if (data.emailMasked) setMaskedEmail(data.emailMasked);
        setSuccessFeedback(
          isEn
            ? (data.message_en || data.message || 'Fresh verification code dispatched to your email.')
            : (data.message || 'کد تایید جدید به ایمیل شما ارسال شد.')
        );
      } else {
        setErrorMsg(
          isEn
            ? (data.error || 'Failed to resend verification code.')
            : (data.message || 'خطا در ارسال مجدد کد تایید.')
        );
      }
    } catch (err: any) {
      setErrorMsg(
        isEn
          ? `Failed to resend code: ${err.message}`
          : `خطا در ارسال مجدد کد: ${err.message}`
      );
    } finally {
      setResending(false);
    }
  };

  const handleCancel2FA = () => {
    setRequires2FA(false);
    setTwoFactorMethod('email');
    setUsingBackupCode(false);
    setChallengeToken(null);
    setOtpCode('');
    setErrorMsg(null);
    setSuccessFeedback(null);
  };

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className={`w-screen h-screen flex flex-col md:flex-row overflow-hidden transition-colors duration-500 font-sans ${
        isLight ? 'bg-slate-100 text-slate-900' : 'bg-slate-950 text-slate-100'
      } ${isRtl ? 'rtl' : 'ltr'}`}
    >
      {/* ------------------------------------------------------------- */}
      {/* LEFT 1/4 (25-30%): Modern Security Login Card */}
      {/* ------------------------------------------------------------- */}
      <div
        className={`w-full md:w-[380px] lg:w-[420px] xl:w-[440px] shrink-0 h-full flex flex-col justify-between p-6 sm:p-8 z-30 shadow-2xl backdrop-blur-2xl overflow-y-auto transition-colors duration-500 ${
          isLight
            ? 'bg-white/95 border-r border-slate-200/80 text-slate-800'
            : 'bg-slate-900/95 border-r border-white/10 text-slate-100'
        }`}
      >
        {/* Top Header: Brand, Language Toggle, and Theme Menu */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-6">
            <div className="flex items-center gap-3">
              {generalSettings.logoType === 'custom_url' && generalSettings.logoCustomUrl ? (
                <img
                  src={generalSettings.logoCustomUrl}
                  alt="Logo"
                  className="w-9 h-9 min-w-9 min-h-9 max-w-9 max-h-9 rounded-xl object-contain shadow-[0_0_15px_rgba(99,102,241,0.5)] border border-white/20 p-0.5 bg-black/40 shrink-0"
                />
              ) : generalSettings.logoType === 'preset' ? (
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(99,102,241,0.5)] text-xs border border-white/20 shrink-0">
                  {generalSettings.logoPreset === 'shield' ? (
                    <ShieldCheck className="w-5 h-5 text-white" />
                  ) : generalSettings.logoPreset === 'server' ? (
                    <Server className="w-5 h-5 text-white" />
                  ) : generalSettings.logoPreset === 'router' ? (
                    <Router className="w-5 h-5 text-white" />
                  ) : generalSettings.logoPreset === 'cpu' ? (
                    <Cpu className="w-5 h-5 text-white" />
                  ) : generalSettings.logoPreset === 'globe' ? (
                    <Globe className="w-5 h-5 text-white" />
                  ) : (
                    <Network className="w-5 h-5 text-white" />
                  )}
                </div>
              ) : (
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(99,102,241,0.5)] text-xs font-mono border border-white/20">
                  {(() => {
                    const title = (generalSettings.panelTitle || 'NetTopology').trim();
                    const words = title.split(/\s+/).filter(Boolean);
                    return (words.length >= 2 ? (words[0][0] + words[1][0]) : title.slice(0, 2)).toUpperCase();
                  })()}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`font-bold text-base tracking-tight font-mono ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {generalSettings.panelTitle || 'NetTopology'}
                  </span>
                </div>
                <p className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {generalSettings.panelSubtitle || (isEn ? 'Enterprise Operations Center' : 'مرکز عملیات و امنیت شبکه')}
                </p>
              </div>
            </div>

            {/* Language & Theme Controls */}
            <div className="flex items-center gap-1.5 relative">
              {/* Theme Switcher Button */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowThemePicker(!showThemePicker)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-xs transition cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                  }`}
                  title={isEn ? 'Change Panel Theme' : 'تغییر تم پنل'}
                >
                  {isLight ? (
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <Palette className="w-3.5 h-3.5 text-indigo-400" />
                  )}
                  <span className="hidden sm:inline font-mono text-[10px] uppercase font-bold">
                    {theme}
                  </span>
                </button>

                {/* Theme Selector Dropdown Popover */}
                {showThemePicker && (
                  <div
                    className={`absolute ${
                      isRtl ? 'left-0' : 'right-0'
                    } top-full mt-2 w-48 p-2 rounded-xl shadow-2xl border z-50 animate-in fade-in zoom-in-95 duration-150 ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-800'
                        : 'bg-slate-900 border-slate-700 text-slate-100'
                    }`}
                  >
                    <div
                      className={`text-[10px] font-mono font-bold uppercase px-2 py-1 mb-1 border-b ${
                        isLight
                          ? 'text-slate-500 border-slate-100'
                          : 'text-slate-400 border-slate-800'
                      }`}
                    >
                      {isEn ? 'Panel Themes' : 'تم‌های نرم‌افزار'}
                    </div>
                    <div className="space-y-1">
                      {THEME_OPTIONS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectTheme(item.id)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                            theme === item.id
                              ? isLight
                                ? 'bg-indigo-50 text-indigo-700 font-bold'
                                : 'bg-indigo-600/30 text-cyan-300 font-bold'
                              : isLight
                              ? 'hover:bg-slate-100 text-slate-700'
                              : 'hover:bg-white/5 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span>{isEn ? item.name : item.nameFa}</span>
                          </div>
                          {item.isLight ? (
                            <Sun className="w-3 h-3 text-amber-500" />
                          ) : (
                            <Moon className="w-3 h-3 text-indigo-400" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Language Switcher */}
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'fa' : 'en')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs transition cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                }`}
                title={isEn ? 'Switch Language' : 'تغییر زبان'}
              >
                <Globe className="w-3.5 h-3.5 text-cyan-500" />
                <span className="font-mono text-[11px] font-semibold uppercase">
                  {language === 'en' ? 'FA' : 'EN'}
                </span>
              </button>
            </div>
          </div>

          {requires2FA ? (
            /* ----------------------------------------------------------- */
            /* TWO-STEP VERIFICATION (2FA) INTERFACE                       */
            /* ----------------------------------------------------------- */
            <div className="space-y-5 animate-in fade-in duration-300">
              {/* Form Title & Badge */}
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 mb-2.5">
                  {twoFactorMethod === 'totp' ? <Smartphone className="w-3.5 h-3.5" /> : <KeyRound className="w-3.5 h-3.5" />}
                  <span>
                    {twoFactorMethod === 'totp'
                      ? isEn ? 'AUTHENTICATOR APP (TOTP)' : 'برنامه احراز هویت (TOTP)'
                      : isEn ? '2-STEP VERIFICATION' : 'احراز هویت دو مرحله‌ای'}
                  </span>
                </div>
                <h2
                  className={`text-xl font-bold mb-1 tracking-tight ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {usingBackupCode
                    ? isEn ? 'Enter Recovery Backup Code' : 'کد پشتیبان بازیابی را وارد کنید'
                    : twoFactorMethod === 'totp'
                    ? isEn ? 'Enter Authenticator Code' : 'کد برنامه احراز هویت را وارد کنید'
                    : isEn ? 'Security Code Required' : 'کد تایید امنیتی را وارد کنید'}
                </h2>
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {usingBackupCode
                    ? isEn
                      ? 'Enter one of your single-use 8-character recovery codes saved during setup.'
                      : 'یکی از کدهای پشتیبان ۸ کاراکتری یک‌بارمصرف خود را وارد فرمایید.'
                    : twoFactorMethod === 'totp'
                    ? isEn
                      ? 'Open your Authenticator app (Google/Microsoft Authenticator) and enter the current 6-digit code.'
                      : 'برنامه Authenticator خود را باز کرده و کد ۶ رقمی فعلی را وارد فرمایید.'
                    : isEn
                    ? 'A 6-digit one-time passcode was dispatched to your registered email. Enter it below to complete sign-in.'
                    : 'کد تایید ۶ رقمی یک‌بار مصرف به آدرس ایمیل شما ارسال شد. جهت تکمیل ورود آن را وارد فرمایید.'}
                </p>
              </div>

              {/* Channel Indicator Card */}
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                  isLight
                    ? 'bg-slate-50 border-slate-300'
                    : 'bg-slate-950/70 border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 shrink-0">
                    {twoFactorMethod === 'totp' ? <Smartphone className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-mono block text-slate-400">
                      {twoFactorMethod === 'totp'
                        ? isEn ? 'Verification Channel:' : 'کانال تایید هویت:'
                        : isEn ? 'Dispatched to:' : 'ارسال به آدرس ایمیل:'}
                    </span>
                    <span className={`font-mono text-xs font-bold truncate block ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      {twoFactorMethod === 'totp'
                        ? (usingBackupCode
                            ? isEn ? 'Single-Use Recovery Code' : 'کد پشتیبان بازیابی'
                            : isEn ? 'RFC 6238 TOTP Authenticator' : 'اپلیکیشن احراز هویت (TOTP)')
                        : maskedEmail}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold shrink-0">
                  {twoFactorMethod === 'totp' ? 'TOTP Active' : 'OTP Active'}
                </span>
              </div>

              {/* SMTP Warning Notice if mail sending had issue */}
              {twoFactorMethod === 'email' && !emailSentNotice && (
                <div className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                  isLight
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-amber-950/50 border-amber-500/40 text-amber-200'
                }`}>
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <p className="font-semibold">{isEn ? 'Notice on Email Delivery' : 'توجه در خصوص تحویل ایمیل'}</p>
                    <p className="text-[11px] mt-0.5">
                      {isEn
                        ? (emailErrorMessage || 'Outgoing mail server had an issue. The security code has also been logged to server terminal for administrative access.')
                        : 'ارسال به سرور ایمیل با هشدار مواجه شد. در صورت عدم دریافت ایمیل، کد تایید در ترمینال سرور نیز با برچسب امنیتی ثبت شده است.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Success Feedback Alert */}
              {successFeedback && (
                <div className={`p-3 rounded-xl border flex items-center gap-2 text-xs ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                }`}>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{successFeedback}</span>
                </div>
              )}

              {/* Error Alert */}
              {errorMsg && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    isLight
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium leading-relaxed">{errorMsg}</p>
                    {attemptsLeft !== null && attemptsLeft > 0 && (
                      <p className="text-[10px] mt-1 font-mono text-rose-300">
                        {isEn
                          ? `Verification attempts remaining: ${attemptsLeft}`
                          : `فرصت‌های باقی‌مانده برای ورود کد: ${attemptsLeft}`}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* 2FA Form */}
              <form onSubmit={handleVerify2FASubmit} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label
                      className={`block text-[11px] font-semibold uppercase tracking-wider font-mono ${
                        isLight ? 'text-slate-700' : 'text-slate-300'
                      }`}
                    >
                      {usingBackupCode
                        ? isEn ? 'Recovery Backup Code (XXXX-XXXX)' : 'کد پشتیبان بازیابی (XXXX-XXXX)'
                        : twoFactorMethod === 'totp'
                        ? isEn ? '6-Digit Authenticator Code' : 'کد ۶ رقمی Authenticator'
                        : isEn ? '6-Digit Verification Code' : 'کد تایید ۶ رقمی یک‌بار مصرف'}
                    </label>
                    <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-400">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{formatTimer(otpExpiresIn)}</span>
                    </div>
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      inputMode={usingBackupCode ? 'text' : 'numeric'}
                      pattern={usingBackupCode ? undefined : '[0-9]*'}
                      maxLength={usingBackupCode ? 9 : 6}
                      autoFocus
                      value={otpCode}
                      onChange={handleOtpChange}
                      placeholder={usingBackupCode ? 'XXXX-XXXX' : '••••••'}
                      disabled={verifying2FA || otpExpiresIn <= 0}
                      className={`w-full py-3.5 px-4 text-center font-mono font-bold rounded-xl border transition focus:outline-none ${
                        usingBackupCode ? 'text-xl tracking-[0.2em] uppercase' : 'text-3xl tracking-[0.4em]'
                      } ${
                        isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-indigo-600 focus:bg-white focus:ring-2 focus:ring-indigo-600/20'
                          : 'bg-slate-950/80 border-indigo-500/40 text-cyan-300 placeholder-slate-600 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/30'
                      }`}
                    />
                  </div>
                  {twoFactorMethod === 'totp' && backupCodesAvailable && (
                    <div className="flex justify-end mt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setUsingBackupCode((prev) => !prev);
                          setOtpCode('');
                          setErrorMsg(null);
                        }}
                        className={`text-[11px] font-medium underline cursor-pointer ${
                          isLight ? 'text-indigo-600 hover:text-indigo-800' : 'text-cyan-400 hover:text-cyan-300'
                        }`}
                      >
                        {usingBackupCode
                          ? isEn ? 'Use 6-digit Authenticator code instead' : 'استفاده از کد ۶ رقمی برنامه Authenticator'
                          : isEn ? 'Use a single-use backup recovery code' : 'استفاده از کد پشتیبان یک‌بارمصرف'}
                      </button>
                    </div>
                  )}
                  {otpExpiresIn <= 0 && (
                    <p className="text-[11px] text-rose-400 font-mono mt-1 text-center">
                      {isEn ? 'Session expired. Please sign in again.' : 'مهلت نشست تایید منقضی شده است. لطفاً مجدداً وارد شوید.'}
                    </p>
                  )}
                </div>

                {/* 30-Day Trusted Device Checkbox Option */}
                {allowRememberDevice && (
                  <div
                    onClick={() => setTrustDevice((prev) => !prev)}
                    className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer select-none transition-all ${
                      trustDevice
                        ? isLight
                          ? 'bg-indigo-50/90 border-indigo-300 shadow-sm'
                          : 'bg-indigo-950/40 border-indigo-500/50 shadow-inner'
                        : isLight
                        ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        : 'bg-slate-950/40 border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <input
                      type="checkbox"
                      id="trustDevice30Days"
                      checked={trustDevice}
                      onChange={(e) => setTrustDevice(e.target.checked)}
                      onClick={(e) => e.stopPropagation()}
                      className={`mt-0.5 rounded h-4 w-4 cursor-pointer transition ${
                        isLight
                          ? 'border-slate-300 text-indigo-600 focus:ring-indigo-500'
                          : 'border-white/20 bg-slate-900 text-cyan-400 focus:ring-cyan-500'
                      }`}
                    />
                    <label
                      htmlFor="trustDevice30Days"
                      className="cursor-pointer flex-1 min-w-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                          {isEn ? 'Trust this device for 30 days' : 'این دستگاه را تا ۳۰ روز به خاطر بسپار'}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 font-bold">
                          {isEn ? '30-DAY TRUST' : '۳۰ روز'}
                        </span>
                      </div>
                      <p className={`text-[11px] mt-0.5 leading-relaxed ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {isEn
                          ? "Don't ask for a verification code again on this browser for the next 30 days."
                          : 'عدم نیاز به دریافت و ورود مجدد کد تایید در این مرورگر به مدت ۳۰ روز.'}
                      </p>
                    </label>
                  </div>
                )}

                {/* Verify Submit Button */}
                <button
                  type="submit"
                  disabled={
                    verifying2FA ||
                    otpExpiresIn <= 0 ||
                    (usingBackupCode ? otpCode.trim().length < 6 : otpCode.trim().length !== 6)
                  }
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white font-bold text-xs shadow-[0_0_20px_rgba(99,102,241,0.4)] transition active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                >
                  {verifying2FA ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>
                    {verifying2FA
                      ? isEn
                        ? 'Verifying Code...'
                        : 'در حال اعتبارسنجی کد...'
                      : isEn
                      ? 'Verify & Enter Panel'
                      : 'تایید کد و ورود به پنل'}
                  </span>
                </button>

                {/* Resend / Email Fallback & Cancel / Back actions */}
                <div className="flex items-center justify-between pt-2">
                  {(twoFactorMethod === 'email' || emailFallbackAvailable) ? (
                    <button
                      type="button"
                      onClick={handleResend2FA}
                      disabled={resendCooldown > 0 || resending}
                      className={`flex items-center gap-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isLight
                          ? 'text-indigo-600 hover:text-indigo-800'
                          : 'text-indigo-400 hover:text-indigo-300'
                      }`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                      <span>
                        {resending
                          ? isEn
                            ? 'Sending...'
                            : 'در حال ارسال...'
                          : resendCooldown > 0
                          ? isEn
                            ? `Resend Code (${resendCooldown}s)`
                            : `ارسال مجدد (${resendCooldown} ثانیه)`
                          : twoFactorMethod === 'totp'
                          ? isEn
                            ? 'Send Code to Email'
                            : 'ارسال کد به ایمیل'
                          : isEn
                          ? 'Resend Code'
                          : 'ارسال مجدد کد'}
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <button
                    type="button"
                    onClick={handleCancel2FA}
                    className={`flex items-center gap-1 text-xs transition cursor-pointer ${
                      isLight
                        ? 'text-slate-500 hover:text-slate-800'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                    <span>{isEn ? 'Change Account' : 'تغییر نام کاربری'}</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* ----------------------------------------------------------- */
            /* STANDARD CREDENTIALS LOGIN INTERFACE                       */
            /* ----------------------------------------------------------- */
            <div>
              {/* Form Title */}
              <div className="mb-6">
                <h2
                  className={`text-xl font-bold mb-1 tracking-tight ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {isEn ? 'System Authentication' : 'احراز هویت و ورود به سامانه'}
                </h2>
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {allowedAuth === 'local_only'
                    ? isEn
                      ? 'Sign in with your local administrator credentials.'
                      : 'با حساب محلی مدیر سیستم وارد شوید.'
                    : allowedAuth === 'ad_only'
                    ? isEn
                      ? 'Sign in with your corporate Active Directory domain account.'
                      : 'با حساب سازمانی اکتیو دایرکتوری وارد شوید.'
                    : isEn
                    ? 'Sign in with your local administrator credentials or Active Directory domain account.'
                    : 'با حساب محلی مدیر سیستم یا حساب سازمانی اکتیو دایرکتوری وارد شوید.'}
                </p>
              </div>

              {/* Segmented Auth Mode Switcher */}
              {allowedAuth === 'both' ? (
                <div
                  className={`p-1 rounded-xl border flex items-center mb-5 ${
                    isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/80 border-white/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      autoSwitchedFromLocalRef.current = false;
                      setAuthType('local');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-2 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer ${
                      authType === 'local'
                        ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md'
                        : isLight
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{isEn ? 'Local Account' : 'حساب محلی'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      autoSwitchedFromLocalRef.current = false;
                      setAuthType('ad');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-2 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer ${
                      authType === 'ad'
                        ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md'
                        : isLight
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Server className="w-4 h-4" />
                    <span>{isEn ? 'Active Directory' : 'اکتیو دایرکتوری'}</span>
                  </button>
                </div>
              ) : allowedAuth === 'ad_only' ? (
                <div
                  className={`p-2.5 rounded-xl border flex items-center justify-between mb-5 ${
                    isLight ? 'bg-cyan-50 border-cyan-200' : 'bg-cyan-950/40 border-cyan-500/20'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                    <Server className="w-4 h-4" />
                    <span>{isEn ? 'Active Directory Domain Authentication' : 'احراز هویت دامین اکتیو دایرکتوری'}</span>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-500 border border-cyan-500/20">
                    {isEn ? 'AD Mode' : 'حالت دامین'}
                  </span>
                </div>
              ) : (
                <div
                  className={`p-2.5 rounded-xl border flex items-center justify-between mb-5 ${
                    isLight ? 'bg-indigo-50 border-indigo-200' : 'bg-indigo-950/40 border-indigo-500/20'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{isEn ? 'Local Account Authentication' : 'احراز هویت با حساب محلی'}</span>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                    {isEn ? 'Local Mode' : 'حالت محلی'}
                  </span>
                </div>
              )}

              {/* Alert / Error Banner */}
              {errorMsg && (
                <div
                  className={`p-3 rounded-xl mb-4 border text-xs flex items-start gap-2.5 ${
                    lockedRemaining
                      ? 'bg-rose-950/60 border-rose-500/50 text-rose-200 animate-pulse'
                      : isLight
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-amber-950/50 border-amber-500/40 text-amber-200'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium leading-relaxed">{errorMsg}</p>
                    {attemptsLeft !== null && attemptsLeft > 0 && !lockedRemaining && (
                      <p
                        className={`text-[10px] mt-1 font-mono ${
                          isLight ? 'text-amber-800' : 'text-amber-300/80'
                        }`}
                      >
                        {isEn
                          ? `Attempts remaining before security lockout: ${attemptsLeft}`
                          : `تعداد تلاش‌های مجاز باقی‌مانده تا قفل سیستم: ${attemptsLeft}`}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Username / UPN Input */}
                <div>
                  <label
                    className={`block text-[11px] font-semibold uppercase tracking-wider mb-1.5 font-mono ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    {allowedAuth === 'both'
                      ? isEn
                        ? 'Username or Domain UPN'
                        : 'نام کاربری یا نام کاربری دامین (UPN)'
                      : authType === 'local'
                      ? isEn
                        ? 'Username'
                        : 'نام کاربری'
                      : isEn
                      ? 'UPN / Domain Username'
                      : 'نام کاربری دامین (UPN)'}
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-3 pointer-events-none text-slate-400">
                      <User className="w-4 h-4 text-indigo-500" />
                    </div>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      placeholder={
                        allowedAuth === 'both' && authType === 'local'
                          ? isEn
                            ? 'admin or user@domain.com'
                            : 'admin یا user@domain.com'
                          : authType === 'local'
                          ? 'admin'
                          : isEn
                          ? 'user@domain.com or username'
                          : 'user@domain.com یا نام کاربری'
                      }
                      className={`w-full rounded-xl py-2.5 pl-10 pr-3 text-xs transition font-mono focus:outline-none ${
                        isLight
                          ? 'bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 focus:border-indigo-600 focus:bg-white focus:ring-1 focus:ring-indigo-600'
                          : 'bg-slate-950/60 border border-white/10 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500'
                      }`}
                      autoComplete="username"
                      required
                    />
                  </div>

                  {/* Show auto-detected domain confirmation when @ or \ is used */}
                  {allowedAuth !== 'local_only' && (username.includes('@') || username.includes('\\')) && (
                    <div
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono mt-1.5 ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isEn
                          ? `Domain detected (${
                              username.includes('@')
                                ? username.split('@')[1]?.trim() || '...'
                                : username.split('\\')[0]?.trim() || '...'
                            }) — Active Directory authentication selected`
                          : `دامین تشخیص داده شد (${
                              username.includes('@')
                                ? username.split('@')[1]?.trim() || '...'
                                : username.split('\\')[0]?.trim() || '...'
                            }) — احراز هویت اکتیو دایرکتوری انتخاب شد`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Active Directory Domain Selector (Only shown if username does NOT include domain) */}
                {authType === 'ad' && !username.includes('@') && !username.includes('\\') && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        className={`block text-[11px] font-semibold uppercase tracking-wider font-mono ${
                          isLight ? 'text-slate-700' : 'text-slate-300'
                        }`}
                      >
                        {isEn ? 'Domain Name / Kerberos Realm' : 'نام دامین / اکتیو دایرکتوری'}
                      </label>
                      <span className={`text-[10px] font-mono ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                        {isEn ? '(Required without @domain in username)' : '(الزامی در صورت عدم درج دامین در نام کاربری)'}
                      </span>
                    </div>
                    <div className="relative flex items-center">
                      <div className="absolute left-3 pointer-events-none text-slate-400">
                        <Layers className="w-4 h-4 text-cyan-500" />
                      </div>
                      <input
                        type="text"
                        value={domain}
                        onChange={(e) => setDomain(e.target.value)}
                        placeholder="corp.internal"
                        className={`w-full rounded-xl py-2.5 pl-10 pr-3 text-xs transition font-mono focus:outline-none ${
                          isLight
                            ? 'bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 focus:border-indigo-600 focus:bg-white focus:ring-1 focus:ring-indigo-600'
                            : 'bg-slate-950/60 border border-white/10 text-white placeholder-slate-500 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500'
                        }`}
                        required
                      />
                    </div>
                  </div>
                )}

                {/* Password Input */}
                <div>
                  <label
                    className={`block text-[11px] font-semibold uppercase tracking-wider mb-1.5 font-mono ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    {isEn ? 'Password' : 'رمز عبور'}
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-3 pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4 text-indigo-500" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className={`w-full rounded-xl py-2.5 pl-10 pr-10 text-xs transition font-mono focus:outline-none ${
                        isLight
                          ? 'bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 focus:border-indigo-600 focus:bg-white focus:ring-1 focus:ring-indigo-600'
                          : 'bg-slate-950/60 border border-white/10 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500'
                      }`}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className={`absolute right-3 transition cursor-pointer ${
                        isLight
                          ? 'text-slate-400 hover:text-slate-700'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Remember Me Option */}
                <div className="flex items-center justify-between pt-1">
                  <label
                    className={`flex items-start gap-2.5 text-xs cursor-pointer select-none ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className={`mt-0.5 rounded h-4 w-4 cursor-pointer ${
                        isLight
                          ? 'border-slate-300 text-indigo-600 focus:ring-indigo-500'
                          : 'border-white/20 bg-slate-950 text-indigo-600 focus:ring-indigo-500'
                      }`}
                    />
                    <div>
                      <span className="font-semibold block">
                        {isEn ? 'Keep me signed in on this device' : 'مرا به خاطر بسپار (نشست پایدار)'}
                      </span>
                      <span className={`text-[10px] block mt-0.5 leading-normal ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {isEn
                          ? 'Preserves your active login session across browser restarts.'
                          : 'حفظ نشست ورود فعال در این مرورگر حتی پس از بستن و بازگشایی مجدد.'}
                      </span>
                    </div>
                  </label>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loading || (lockedRemaining !== null && lockedRemaining > 0)}
                  className="w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white font-bold text-xs shadow-[0_0_20px_rgba(99,102,241,0.4)] transition active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>
                    {loading
                      ? isEn
                        ? 'Authenticating...'
                        : 'در حال اعتبارسنجی...'
                      : isEn
                      ? 'Authenticate & Enter'
                      : 'احراز هویت و ورود به سامانه'}
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Footer Panel Version & Security Status */}
        <div
          className={`pt-6 border-t flex items-center justify-between text-[11px] font-mono ${
            isLight ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded border font-mono font-semibold text-[10px] ${
                isLight
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
              }`}
            >
              v{APP_VERSION}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="font-sans font-medium text-[10px]">
              {isEn ? 'Encrypted Session' : 'نشست رمزنگاری‌شده'}
            </span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* RIGHT 3/4 (70-75%): Interactive 3D Network Globe Animation or Custom Uploaded Image */}
      {/* Animation section preserves authentic dark cyber aesthetic */}
      {/* ------------------------------------------------------------- */}
      <div className="flex-1 h-full relative overflow-hidden hidden md:block bg-slate-950 login-showcase-panel">
        {(generalSettings?.loginVisualMode || 'animation') === 'image' ? (
          activeShowcaseImage ? (
            <div className="relative w-full h-full bg-slate-950 overflow-hidden login-showcase-image-wrap">
              <img
                src={activeShowcaseImage.dataUrl}
                alt={activeShowcaseImage.name || 'Login Showcase'}
                className="w-full h-full object-cover object-center select-none"
                draggable={false}
              />
              {!isLight && (
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/30 pointer-events-none" />
              )}
            </div>
          ) : (
            <div className="relative w-full h-full bg-slate-950 overflow-hidden flex items-center justify-center">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,#1e1b4b_0%,#020617_100%)] opacity-80" />
              <div className="relative flex flex-col items-center gap-3">
                <div className="w-8 h-8 rounded-full border-2 border-purple-500/30 border-t-purple-400 animate-spin" />
                <span className="text-[11px] font-mono text-purple-300/80">
                  {isEn ? 'Loading visual showcase...' : 'در حال بارگذاری تصویر انتخابی...'}
                </span>
              </div>
            </div>
          )
        ) : generalSettings?.loginAnimationType === 'matrix' ? (
          <MatrixRain3D theme={theme === 'light' ? 'obsidian' : theme} />
        ) : generalSettings?.loginAnimationType === 'milky_way' ? (
          <MilkyWayGalaxy3D theme={theme === 'light' ? 'obsidian' : theme} />
        ) : (
          <NetworkGlobe3D theme={theme === 'light' ? 'obsidian' : theme} />
        )}
      </div>
    </div>
  );
};
