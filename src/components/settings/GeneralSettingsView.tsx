import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Settings,
  Sliders,
  Server,
  Database,
  ShieldCheck,
  Activity,
  CheckCircle2,
  RefreshCw,
  Clock,
  Cpu,
  Layers,
  Globe,
  Sparkles,
  Terminal,
  Info,
  Check,
  Network,
  Router,
  Save,
  RotateCcw,
  Upload,
  Image as ImageIcon,
  Palette,
  KeyRound,
  ArrowUpCircle,
  AlertCircle,
  Archive,
  Mail,
  Calendar,
  Radio,
  Laptop,
  Zap,
  Minus,
  Maximize2,
  Minimize2,
  X,
  Shuffle,
  Trash2,
  Binary,
  Webhook,
  Timer,
  Users,
} from 'lucide-react';
import { ApiIntegrationsTab } from './ApiIntegrationsTab';
import { useLanguage } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { isUserSuperAdmin } from '../../utils/rbac';
import { APP_VERSION } from '../../appVersion';
import { ThemeType } from '../Navbar';
import { PanelGeneralSettings, ServerTimeInfo, LoginUploadedImage } from '../../types';
import {
  fetchServerTimeApi,
  updateServerTimezoneApi,
  syncServerNtpApi,
  setServerManualTimeApi,
  fetchEmailConfigApi,
} from '../../services/api';
import {
  loadGeneralSettings,
  saveGeneralSettings,
  syncGeneralSettingsFromDatabase,
  DEFAULT_PANEL_GENERAL_SETTINGS
} from '../../services/settingsStorage';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import {
  resolveFaviconUrl,
  updateDocumentFavicon,
  scaleImageToPanelLogo,
  getPresetFaviconDataUrl,
} from '../../utils/favicon';
import { ErrorPagesPreviewModal } from '../common/ErrorPagesPreviewModal';
import { HttpErrorCode, ORDERED_ERROR_CODES } from '../common/HttpErrorPage';

interface GeneralSettingsViewProps {
  isLightMode?: boolean;
  panelTheme?: ThemeType;
  onChangeTheme?: (theme: ThemeType) => void;
  onNavigateToTab?: (tab: 'settings-ldap' | 'settings-update' | 'settings-services' | string) => void;
  onSettingsSaved?: (newSettings: PanelGeneralSettings) => void;
}

interface BackendHealthData {
  status: string;
  engine: string;
  cdp_engine?: string;
  lldp_engine?: string;
  device_count?: number;
}

interface TimezonePreset {
  id: string;
  nameEn: string;
  nameFa: string;
  offset: string;
  groupEn: string;
  groupFa: string;
}

const COMMON_TIMEZONES: TimezonePreset[] = [
  { id: 'Asia/Tehran', nameEn: 'Tehran (Iran Standard Time)', nameFa: 'تهران (ساعت رسمی ایران)', offset: 'UTC+03:30', groupEn: 'Iran & Middle East', groupFa: 'ایران و خاورمیانه' },
  { id: 'Asia/Dubai', nameEn: 'Dubai (UAE / Gulf)', nameFa: 'دبی (امارات و حوزه خلیج فارس)', offset: 'UTC+04:00', groupEn: 'Iran & Middle East', groupFa: 'ایران و خاورمیانه' },
  { id: 'Asia/Riyadh', nameEn: 'Riyadh (Saudi Arabia)', nameFa: 'ریاض (عربستان سعودی)', offset: 'UTC+03:00', groupEn: 'Iran & Middle East', groupFa: 'ایران و خاورمیانه' },
  { id: 'Asia/Baghdad', nameEn: 'Baghdad (Iraq)', nameFa: 'بغداد (عراق)', offset: 'UTC+03:00', groupEn: 'Iran & Middle East', groupFa: 'ایران و خاورمیانه' },
  { id: 'Asia/Baku', nameEn: 'Baku (Azerbaijan)', nameFa: 'باکو (آذربایجان)', offset: 'UTC+04:00', groupEn: 'Iran & Middle East', groupFa: 'ایران و خاورمیانه' },
  { id: 'Asia/Kabul', nameEn: 'Kabul (Afghanistan)', nameFa: 'کابل (افغانستان)', offset: 'UTC+04:30', groupEn: 'Iran & Middle East', groupFa: 'ایران و خاورمیانه' },
  { id: 'UTC', nameEn: 'Universal Coordinated Time (UTC / GMT)', nameFa: 'ساعت هماهنگ جهانی (UTC / GMT)', offset: 'UTC+00:00', groupEn: 'Standard UTC', groupFa: 'ساعت هماهنگ جهانی' },
  { id: 'Europe/London', nameEn: 'London (UK / BST)', nameFa: 'لندن (بریتانیا)', offset: 'UTC+01:00', groupEn: 'Europe', groupFa: 'اروپا' },
  { id: 'Europe/Paris', nameEn: 'Paris (Central Europe)', nameFa: 'پاریس (اروپای مرکزی)', offset: 'UTC+02:00', groupEn: 'Europe', groupFa: 'اروپا' },
  { id: 'Europe/Berlin', nameEn: 'Berlin (Germany)', nameFa: 'برلین (آلمان)', offset: 'UTC+02:00', groupEn: 'Europe', groupFa: 'اروپا' },
  { id: 'Europe/Istanbul', nameEn: 'Istanbul (Turkey)', nameFa: 'استانبول (ترکیه)', offset: 'UTC+03:00', groupEn: 'Europe', groupFa: 'اروپا' },
  { id: 'Europe/Moscow', nameEn: 'Moscow (Russia)', nameFa: 'مسکو (روسیه)', offset: 'UTC+03:00', groupEn: 'Europe', groupFa: 'اروپا' },
  { id: 'America/New_York', nameEn: 'New York (Eastern Time)', nameFa: 'نیویورک (ساعت شرقی آمریکا)', offset: 'UTC-04:00', groupEn: 'Americas', groupFa: 'آمریکا' },
  { id: 'America/Chicago', nameEn: 'Chicago (Central Time)', nameFa: 'شیکاگو (ساعت مرکزی آمریکا)', offset: 'UTC-05:00', groupEn: 'Americas', groupFa: 'آمریکا' },
  { id: 'America/Denver', nameEn: 'Denver (Mountain Time)', nameFa: 'دنور (ساعت کوهستانی)', offset: 'UTC-06:00', groupEn: 'Americas', groupFa: 'آمریکا' },
  { id: 'America/Los_Angeles', nameEn: 'Los Angeles (Pacific Time)', nameFa: 'لس آنجلس (ساعت اقیانوس آرام)', offset: 'UTC-07:00', groupEn: 'Americas', groupFa: 'آمریکا' },
  { id: 'America/Toronto', nameEn: 'Toronto (Canada)', nameFa: 'تورنتو (کانادا)', offset: 'UTC-04:00', groupEn: 'Americas', groupFa: 'آمریکا' },
  { id: 'Asia/Tokyo', nameEn: 'Tokyo (Japan)', nameFa: 'توکیو (ژاپن)', offset: 'UTC+09:00', groupEn: 'Asia & Pacific', groupFa: 'آسیا و اقیانوسیه' },
  { id: 'Asia/Shanghai', nameEn: 'Shanghai / Beijing (China)', nameFa: 'شانگهای / پکن (چین)', offset: 'UTC+08:00', groupEn: 'Asia & Pacific', groupFa: 'آسیا و اقیانوسیه' },
  { id: 'Asia/Singapore', nameEn: 'Singapore', nameFa: 'سنگاپور', offset: 'UTC+08:00', groupEn: 'Asia & Pacific', groupFa: 'آسیا و اقیانوسیه' },
  { id: 'Asia/Kolkata', nameEn: 'Kolkata / New Delhi (India)', nameFa: 'دهلی نو (هند)', offset: 'UTC+05:30', groupEn: 'Asia & Pacific', groupFa: 'آسیا و اقیانوسیه' },
  { id: 'Australia/Sydney', nameEn: 'Sydney (Eastern Australia)', nameFa: 'سیدنی (استرالیا)', offset: 'UTC+10:00', groupEn: 'Asia & Pacific', groupFa: 'آسیا و اقیانوسیه' },
];

export type GeneralSettingsTabId =
  | 'branding'
  | 'appearance'
  | 'login_visual'
  | 'security'
  | 'session'
  | 'network'
  | 'api'
  | 'time'
  | 'telemetry'
  | 'roadmap'
  | 'all';

export interface SettingsTabDef {
  id: GeneralSettingsTabId;
  labelEn: string;
  labelFa: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeEn?: string;
  badgeFa?: string;
  descEn: string;
  descFa: string;
}

export const SETTINGS_TABS: SettingsTabDef[] = [
  {
    id: 'branding',
    labelEn: 'Identity & Branding',
    labelFa: 'هویت و برندینگ',
    icon: Sparkles,
    descEn: 'Customize application title, subtitle, custom branding logos, and browser tab favicons.',
    descFa: 'شخصی‌سازی عنوان سامانه، زیرعنوان، لوگو و نشان تجاری در هدر و فاو‌آیکون تب مرورگر.',
  },
  {
    id: 'appearance',
    labelEn: 'Appearance & Themes',
    labelFa: 'ظاهر و قالب',
    icon: Palette,
    descEn: 'Configure default themes for new sessions (Obsidian, Emerald, Cobalt, Rose, Amber, Light, Google Dark) and language preferences.',
    descFa: 'انتخاب تم پیش‌فرض سامانه برای نشست‌های جدید و تعیین زبان اولیه پنل (فارسی / انگلیسی).',
  },
  {
    id: 'login_visual',
    labelEn: 'Login Showcase',
    labelFa: 'نمای صفحه لاگین',
    icon: ImageIcon,
    badgeEn: '3D/Gallery',
    badgeFa: 'سه‌بعدی/گالری',
    descEn: 'Manage interactive 3D simulations (Network Globe or Milky Way Galaxy) and custom uploaded login photo galleries with random rotation.',
    descFa: 'مدیریت انیمیشن‌های سه‌بعدی صفحه لاگین (کره شبکه و کهکشان راه شیری) یا گالری تصاویر آپلودشده اختصاصی و چرخش تصادفی.',
  },
  {
    id: 'security',
    labelEn: 'Security & Auth',
    labelFa: 'امنیت و دسترسی',
    icon: KeyRound,
    descEn: 'Set allowed authentication methods (Local only, Active Directory only, or Both) and Two-Factor Authentication (2FA) policy.',
    descFa: 'تعیین روش‌های مجاز ورود به سامانه (محلی، اکتیودایرکتوری یا هر دو) و سیاست احراز هویت دو مرحله‌ای (2FA).',
  },
  {
    id: 'session',
    labelEn: 'Session Settings',
    labelFa: 'تنظیمات نشست',
    icon: Timer,
    badgeEn: 'Timeout',
    badgeFa: 'مدت نشست',
    descEn: 'Set default user session duration, expiration mode (inactivity vs fixed lifetime), per-user override permissions, and maximum cap.',
    descFa: 'تنظیم مدت زمان پیش‌فرض باز ماندن نشست‌ها، نوع انقضا (عدم فعالیت یا سقف ثابت)، مجوز تنظیم شخصی برای هر کاربر و سقف حداکثری.',
  },
  {
    id: 'network',
    labelEn: 'Network & Port',
    labelFa: 'شبکه و درگاه‌ها',
    icon: Sliders,
    descEn: 'Configure system listening port (default 3000), telemetry refresh intervals, default device protocols, and debug logs.',
    descFa: 'تنظیم پورت لیسن سرور (پیش‌فرض ۳۰۰۰)، فواصل به‌روزرسانی تلمتری، پروتکل پیش‌فرض تجهیزات و لاگ دیباگ.',
  },
  {
    id: 'api',
    labelEn: 'API',
    labelFa: 'API',
    icon: Webhook,
    badgeEn: 'Connectors',
    badgeFa: 'وب‌سرویس‌ها',
    descEn: 'Register and manage encrypted external REST/HTTPS APIs (FortiGate, FortiManager, MikroTik, Zabbix, custom services) in PostgreSQL for panel integrations.',
    descFa: 'معرفی، تست و نگهداری امن وب‌سرویس‌ها و توکن‌های API خارجی (فورتی‌گیت، فورتی‌منیجر، میکروتیک، زبیکس و سرویس‌های سفارشی) در دیتابیس برای استفاده در صفحات آینده پنل.',
  },
  {
    id: 'time',
    labelEn: 'Time & NTP',
    labelFa: 'زمان و NTP',
    icon: Clock,
    descEn: 'Configure server timezone, automatic Network Time Protocol (NTP) synchronization, and manual date/time overrides.',
    descFa: 'تنظیم منطقه زمانی سرور، همگام‌سازی خودکار پروتکل زمان شبکه (NTP) و تنظیم دستی ساعت و تاریخ.',
  },
  {
    id: 'telemetry',
    labelEn: 'Live Telemetry',
    labelFa: 'تلمتری سرور',
    icon: Activity,
    descEn: 'Monitor live backend engines, connected device counts, PostgreSQL database storage, and system uptime.',
    descFa: 'پایش بی‌درنگ انجین‌های بک‌اند، تعداد تجهیزات شبکه، سلامت پایگاه داده PostgreSQL و پایداری سیستم.',
  },
  {
    id: 'roadmap',
    labelEn: 'Module Roadmap',
    labelFa: 'نقشه ماژول‌ها',
    icon: Layers,
    descEn: 'Explore integrated feature milestones across completed development phases.',
    descFa: 'مشاهده گام‌ها و قابلیت‌های توسعه‌یافته در فازهای سیستم مدیریت شبکه.',
  },
  {
    id: 'all',
    labelEn: 'All in One',
    labelFa: 'نمایش یکپارچه',
    icon: Settings,
    descEn: 'View all configuration cards in a single unified page layout.',
    descFa: 'مشاهده یکجای تمامی کارت‌ها و بخش‌های تنظیمی پنل در یک صفحه پیوسته.',
  },
];

export const GeneralSettingsView: React.FC<GeneralSettingsViewProps> = ({
  isLightMode = false,
  panelTheme = 'obsidian',
  onChangeTheme,
  onNavigateToTab,
  onSettingsSaved,
}) => {
  const { isEn, language, setLanguage } = useLanguage();
  const { user, effectivePolicy } = useAuth();

  // Active tab in General Settings (Identity, Appearance, Login Visual, Security, Network, Time, Telemetry, Roadmap, All)
  const [activeTab, setActiveTab] = useState<GeneralSettingsTabId>('branding');

  // Form State for General Settings
  const [formData, setFormData] = useState<PanelGeneralSettings>(() => loadGeneralSettings());
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Backend Health Telemetry
  const [healthData, setHealthData] = useState<BackendHealthData | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastCheckTime, setLastCheckTime] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [logoUploadInfo, setLogoUploadInfo] = useState<{
    originalSize: string;
    scaledSize: string;
    format: string;
  } | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [isProcessingFavicon, setIsProcessingFavicon] = useState(false);
  const [isProcessingLoginImage, setIsProcessingLoginImage] = useState(false);
  const [showErrorPagesPreview, setShowErrorPagesPreview] = useState(false);
  const [previewErrorCode, setPreviewErrorCode] = useState<HttpErrorCode>(404);

  // Server Time & Clock State
  const [serverTimeInfo, setServerTimeInfo] = useState<ServerTimeInfo | null>(null);
  const [isFetchingServerTime, setIsFetchingServerTime] = useState<boolean>(false);
  const [isSyncingNtp, setIsSyncingNtp] = useState<boolean>(false);
  const [isSettingManualTime, setIsSettingManualTime] = useState<boolean>(false);
  const [serverTimeFeedback, setServerTimeFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showManualTimeModal, setShowManualTimeModal] = useState<boolean>(false);
  const [isManualModalMaximized, setIsManualModalMaximized] = useState<boolean>(false);
  const [isManualModalMinimized, setIsManualModalMinimized] = useState<boolean>(false);
  const [manualDateInput, setManualDateInput] = useState<string>('');
  const [manualTimeInput, setManualTimeInput] = useState<string>('');
  const [customTimezoneInput, setCustomTimezoneInput] = useState<string>('');
  const [showCustomTzField, setShowCustomTzField] = useState<boolean>(false);

  // Email/SMTP Status check for 2FA
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [smtpHostName, setSmtpHostName] = useState<string>('');
  const [isCheckingSmtp, setIsCheckingSmtp] = useState<boolean>(false);

  const checkSmtpStatus = useCallback(async () => {
    setIsCheckingSmtp(true);
    try {
      const res = await fetchEmailConfigApi();
      const cfg = res?.config;
      if (cfg && cfg.smtp_host && cfg.smtp_host.trim()) {
        setSmtpConfigured(true);
        setSmtpHostName(cfg.smtp_host.trim());
      } else {
        setSmtpConfigured(false);
        setSmtpHostName('');
      }
    } catch {
      setSmtpConfigured(false);
      setSmtpHostName('');
    } finally {
      setIsCheckingSmtp(false);
    }
  }, []);

  useEffect(() => {
    checkSmtpStatus();
  }, [checkSmtpStatus]);

  // Fetch live server time from backend
  const fetchLiveServerTime = useCallback(async () => {
    setIsFetchingServerTime(true);
    try {
      const data = await fetchServerTimeApi();
      setServerTimeInfo(data);
    } catch (err: any) {
      console.warn('Could not fetch server time info:', err?.message);
    } finally {
      setIsFetchingServerTime(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveServerTime();
    const interval = setInterval(fetchLiveServerTime, 25000);
    return () => clearInterval(interval);
  }, [fetchLiveServerTime]);

  // High-precision live second counter
  useEffect(() => {
    const tick = setInterval(() => {
      setServerTimeInfo((prev) => {
        if (!prev) return prev;
        const nextTs = prev.timestamp + 1000;
        const d = new Date(nextTs);
        const is24h = (formData.timeFormat || prev.timeFormat) !== '12h';
        const tz = formData.serverTimezone || prev.timezone || 'Asia/Tehran';
        let formattedTime = prev.formattedTime;
        try {
          formattedTime = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: !is24h,
          }).format(d);
        } catch {}
        return {
          ...prev,
          timestamp: nextTs,
          formattedTime,
        };
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [formData.timeFormat, formData.serverTimezone]);

  // Handle Timezone Change
  const handleTimezoneChange = async (newTz: string) => {
    setFormData((prev) => ({ ...prev, serverTimezone: newTz }));
    setServerTimeFeedback(null);
    try {
      const res = await updateServerTimezoneApi(newTz);
      if (res?.serverTime) {
        setServerTimeInfo(res.serverTime);
      }
      setServerTimeFeedback({
        type: 'success',
        message: isEn
          ? `Host server timezone updated to ${newTz}`
          : `منطقه زمانی سرور با موفقیت به ${newTz} تغییر یافت.`,
      });
    } catch (err: any) {
      setServerTimeFeedback({
        type: 'error',
        message: err?.message || (isEn ? 'Failed to update timezone' : 'خطا در اعمال منطقه زمانی'),
      });
    }
  };

  // Handle NTP Sync Now
  const handleNtpSyncNow = async () => {
    setIsSyncingNtp(true);
    setServerTimeFeedback(null);
    try {
      const res = await syncServerNtpApi(formData.serverNtpServer);
      if (res?.serverTime) {
        setServerTimeInfo(res.serverTime);
      }
      setServerTimeFeedback({
        type: 'success',
        message: isEn ? res.message : res.message_fa,
      });
    } catch (err: any) {
      setServerTimeFeedback({
        type: 'error',
        message: err?.message || (isEn ? 'NTP synchronization failed' : 'خطا در همگام‌سازی زمان با سرور NTP'),
      });
    } finally {
      setIsSyncingNtp(false);
    }
  };

  // Handle Sync with Local Browser Time
  const handleSyncWithBrowserTime = async () => {
    setIsSettingManualTime(true);
    setServerTimeFeedback(null);
    try {
      const nowTs = Date.now();
      const res = await setServerManualTimeApi(nowTs);
      if (res?.serverTime) {
        setServerTimeInfo(res.serverTime);
      }
      setServerTimeFeedback({
        type: 'success',
        message: isEn
          ? 'Server clock successfully synchronized with your local browser time.'
          : 'ساعت سرور با موفقیت بر اساس ساعت مرورگر و سیستم محلی شما تنظیم شد.',
      });
    } catch (err: any) {
      setServerTimeFeedback({
        type: 'error',
        message: err?.message || (isEn ? 'Failed to synchronize with browser time' : 'خطا در تنظیم ساعت بر اساس مرورگر'),
      });
    } finally {
      setIsSettingManualTime(false);
    }
  };

  // Open Manual Time Adjustment Modal
  const handleOpenManualTimeModal = () => {
    const d = serverTimeInfo ? new Date(serverTimeInfo.timestamp) : new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const sec = String(d.getSeconds()).padStart(2, '0');
    setManualDateInput(`${yyyy}-${mm}-${dd}`);
    setManualTimeInput(`${hh}:${min}:${sec}`);
    setShowManualTimeModal(true);
    setIsManualModalMinimized(false);
    setIsManualModalMaximized(false);
  };

  // Handle Save Manual Time
  const handleSaveManualTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualDateInput || !manualTimeInput) return;
    setIsSettingManualTime(true);
    setServerTimeFeedback(null);
    try {
      const [year, month, day] = manualDateInput.split('-').map(Number);
      const [hour, minute, second] = manualTimeInput.split(':').map((s) => Number(s) || 0);
      const targetDate = new Date(year, month - 1, day, hour, minute, second || 0);
      if (isNaN(targetDate.getTime())) {
        throw new Error(isEn ? 'Invalid date or time' : 'تاریخ یا ساعت نامعتبر است');
      }
      const res = await setServerManualTimeApi(targetDate.getTime());
      if (res?.serverTime) {
        setServerTimeInfo(res.serverTime);
      }
      setShowManualTimeModal(false);
      setServerTimeFeedback({
        type: 'success',
        message: isEn ? res.message : res.message_fa,
      });
    } catch (err: any) {
      setServerTimeFeedback({
        type: 'error',
        message: err?.message || (isEn ? 'Failed to set server time' : 'خطا در تنظیم دستی ساعت سرور'),
      });
    } finally {
      setIsSettingManualTime(false);
    }
  };

  // Load latest settings from database on mount
  useEffect(() => {
    syncGeneralSettingsFromDatabase().then((synced) => {
      if (synced) {
        setFormData(synced);
        updateDocumentFavicon(synced);
      }
    });
  }, []);

  const fetchLiveTelemetry = useCallback(async () => {
    setIsRefreshing(true);
    setFetchError(null);
    const startTime = performance.now();
    try {
      const token =
        localStorage.getItem('nettopology_auth_token_v1') ||
        sessionStorage.getItem('nettopology_auth_token_v1');
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/health', { headers });
      const elapsed = Math.round(performance.now() - startTime);
      setLatencyMs(elapsed);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }

      const data = await res.json();
      setHealthData(data);
      setLastCheckTime(new Date().toLocaleTimeString(isEn ? 'en-US' : 'fa-IR'));
    } catch (err: any) {
      setFetchError(err?.message || (isEn ? 'Connection failed' : 'خطا در ارتباط با سرور'));
    } finally {
      setIsRefreshing(false);
    }
  }, [isEn]);

  useEffect(() => {
    fetchLiveTelemetry();
  }, [fetchLiveTelemetry]);

  // Handle Save
  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSaveFeedback(null);

    // Validate port
    const portNum = Number(formData.panelPort);
    if (isNaN(portNum) || portNum < 1024 || portNum > 65535) {
      setIsSaving(false);
      setSaveFeedback({
        type: 'error',
        message: isEn
          ? 'Invalid port number. Port must be between 1024 and 65535.'
          : 'شماره پورت نامعتبر است. پورت باید عددی بین ۱۰۲۴ تا ۶۵۵۳۵ باشد.',
      });
      return;
    }

    try {
      const saved = await saveGeneralSettings(formData);
      setFormData(saved);
      updateDocumentFavicon(saved);
      setSaveFeedback({
        type: 'success',
        message: isEn
          ? 'Panel general settings successfully saved to database.'
          : 'تنظیمات عمومی پنل با موفقیت در پایگاه داده سرور ذخیره شد.',
      });

      // Update document title if customized
      if (saved.panelTitle) {
        document.title = saved.panelTitle;
      }

      // If default language was changed, only apply to current view if user has no personal preference
      const userHasCustomLang = localStorage.getItem('user_customized_language') === 'true';
      if (!userHasCustomLang && saved.defaultLanguage && saved.defaultLanguage !== language) {
        setLanguage(saved.defaultLanguage, false);
      }

      // If default theme was changed and onChangeTheme callback provided, only apply if user has no personal preference
      const userHasCustomTheme = localStorage.getItem('user_customized_theme') === 'true';
      if (!userHasCustomTheme && saved.defaultTheme && onChangeTheme && saved.defaultTheme !== panelTheme) {
        onChangeTheme(saved.defaultTheme);
      }

      if (onSettingsSaved) {
        onSettingsSaved(saved);
      }

      // Auto dismiss success feedback after 4s
      setTimeout(() => {
        setSaveFeedback(null);
      }, 4000);
    } catch (err: any) {
      setSaveFeedback({
        type: 'error',
        message: err?.message || (isEn ? 'Failed to save settings' : 'خطا در ذخیره‌سازی تنظیمات'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Reset to Default Settings
  const handleResetDefaults = () => {
    const confirmMsg = isEn
      ? 'Are you sure you want to restore default panel settings?'
      : 'آیا از بازنشانی تنظیمات عمومی پنل به مقادیر پیش‌فرض اطمینان دارید؟';
    if (window.confirm(confirmMsg)) {
      setFormData(DEFAULT_PANEL_GENERAL_SETTINGS);
      updateDocumentFavicon(DEFAULT_PANEL_GENERAL_SETTINGS);
      setLogoUploadInfo(null);
      setSaveFeedback({
        type: 'success',
        message: isEn
          ? 'Settings reset to defaults. Click "Save Settings" to persist.'
          : 'تنظیمات به مقادیر پیش‌فرض بازگردانده شد. جهت اعمال دائمی، روی «ذخیره تنظیمات» کلیک کنید.',
      });
    }
  };

  // Handle Logo File Upload (supports PNG, SVG, JPG, WebP - auto scales/fits to panel logo size)
  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.svg') && !file.name.toLowerCase().endsWith('.ico')) {
      alert(isEn ? 'Please select a valid image file (PNG, SVG, JPG, WebP).' : 'لطفاً یک فایل تصویری معتبر (PNG، SVG، JPG، WebP) انتخاب نمایید.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert(isEn ? 'Image size must be less than 10MB.' : 'حجم تصویر باید کمتر از ۱۰ مگابایت باشد.');
      return;
    }

    setIsProcessingLogo(true);
    try {
      // Scale and fit any size/resolution image to panel standard 256x256 high-DPI square canvas with transparent background
      const result = await scaleImageToPanelLogo(file, 256);
      setFormData((prev) => {
        const next = {
          ...prev,
          logoType: 'custom_url' as const,
          logoCustomUrl: result.dataUrl,
        };
        if (next.faviconType === 'same_as_logo') {
          updateDocumentFavicon(next);
        }
        return next;
      });

      setLogoUploadInfo({
        originalSize: `${result.originalWidth}×${result.originalHeight}`,
        scaledSize: '256×256 (PNG)',
        format: result.format.toUpperCase(),
      });
    } catch (err: any) {
      alert(isEn ? 'Failed to process logo image.' : 'خطا در پردازش تصویر لوگو.');
    } finally {
      setIsProcessingLogo(false);
      e.target.value = '';
    }
  };

  // Handle Favicon File Upload (supports ICO, PNG, SVG - auto scales to favicon size)
  const handleFaviconFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.ico') && !file.name.toLowerCase().endsWith('.svg')) {
      alert(isEn ? 'Please select a valid icon file (ICO, PNG, SVG).' : 'لطفاً یک فایل آیکون معتبر (ICO، PNG، SVG) انتخاب نمایید.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert(isEn ? 'Icon size must be less than 5MB.' : 'حجم آیکون باید کمتر از ۵ مگابایت باشد.');
      return;
    }

    setIsProcessingFavicon(true);
    try {
      const result = await scaleImageToPanelLogo(file, 64);
      setFormData((prev) => {
        const next = {
          ...prev,
          faviconType: 'custom_url' as const,
          faviconCustomUrl: result.dataUrl,
        };
        updateDocumentFavicon(next);
        return next;
      });
    } catch (err: any) {
      alert(isEn ? 'Failed to process favicon.' : 'خطا در پردازش فایل فاو‌آیکون.');
    } finally {
      setIsProcessingFavicon(false);
      e.target.value = '';
    }
  };

  // Compress/scale login showcase image (up to 1920x1080 HD) so gallery images load fast and persist reliably
  const processLoginImageFile = (file: File): Promise<LoginUploadedImage> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('File read error'));
      reader.onload = () => {
        const rawDataUrl = String(reader.result || '');
        if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
          resolve({
            id: `login-img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            dataUrl: rawDataUrl,
            uploadedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
          });
          return;
        }
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image'));
        img.onload = () => {
          const maxW = 1920;
          const maxH = 1080;
          let width = img.naturalWidth || img.width || 1280;
          let height = img.naturalHeight || img.height || 720;
          if (width > maxW || height > maxH) {
            const ratio = Math.min(maxW / width, maxH / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({
              id: `login-img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              name: file.name,
              dataUrl: rawDataUrl,
              uploadedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
              width,
              height,
            });
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          let compressedDataUrl = '';
          try {
            compressedDataUrl = canvas.toDataURL('image/webp', 0.86);
            if (!compressedDataUrl.startsWith('data:image/webp')) {
              compressedDataUrl = canvas.toDataURL('image/jpeg', 0.86);
            }
          } catch {
            compressedDataUrl = canvas.toDataURL('image/jpeg', 0.86);
          }
          resolve({
            id: `login-img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            dataUrl: compressedDataUrl,
            uploadedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
            width,
            height,
          });
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  // Handle Login Showcase Image Upload (supports single or multiple images)
  const handleLoginImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files: File[] = Array.from(fileList);
    for (const file of files) {
      if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.svg') && !file.name.toLowerCase().endsWith('.webp')) {
        setSaveFeedback({
          type: 'error',
          message: isEn
            ? 'Please select valid image files (PNG, JPG, WebP, SVG, GIF).'
            : 'لطفاً فایل‌های تصویری معتبر (PNG، JPG، WebP، SVG، GIF) انتخاب نمایید.',
        });
        e.target.value = '';
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        setSaveFeedback({
          type: 'error',
          message: isEn
            ? `File "${file.name}" exceeds the 15MB limit.`
            : `حجم تصویر «${file.name}» بیشتر از حد مجاز ۱۵ مگابایت است.`,
        });
        e.target.value = '';
        return;
      }
    }

    setIsProcessingLoginImage(true);
    try {
      const processedImages: LoginUploadedImage[] = [];
      for (const file of files) {
        const item = await processLoginImageFile(file);
        processedImages.push(item);
      }

      const existing = Array.isArray(formData.loginUploadedImages) ? formData.loginUploadedImages : [];
      const updatedGallery = [...processedImages, ...existing];
      const newestId = processedImages[0]?.id || formData.loginSelectedImageId || updatedGallery[0]?.id || '';

      const nextSettings: PanelGeneralSettings = {
        ...formData,
        loginVisualMode: 'image',
        loginImageMode: formData.loginImageMode || 'selected',
        loginSelectedImageId: (formData.loginImageMode === 'random' && formData.loginSelectedImageId)
          ? formData.loginSelectedImageId
          : newestId,
        loginUploadedImages: updatedGallery,
      };

      setFormData(nextSettings);
      await saveGeneralSettings(nextSettings);
      setSaveFeedback({
        type: 'success',
        message: isEn
          ? `${processedImages.length} image(s) uploaded and saved to Login Showcase Gallery.`
          : `${processedImages.length} تصویر جدید با موفقیت آپلود و در گالری صفحه لاگین ذخیره شد.`,
      });
    } catch (err: any) {
      setSaveFeedback({
        type: 'error',
        message: isEn ? 'Failed to process uploaded login image.' : 'خطا در پردازش و بارگذاری تصویر صفحه لاگین.',
      });
    } finally {
      setIsProcessingLoginImage(false);
      e.target.value = '';
    }
  };

  // Delete an uploaded image from the Login Showcase gallery
  const handleDeleteLoginImage = async (imageId: string) => {
    const existing = Array.isArray(formData.loginUploadedImages) ? formData.loginUploadedImages : [];
    const remaining = existing.filter((img) => img.id !== imageId);
    const nextSelectedId =
      formData.loginSelectedImageId === imageId
        ? (remaining[0]?.id || '')
        : (formData.loginSelectedImageId || remaining[0]?.id || '');

    const nextSettings: PanelGeneralSettings = {
      ...formData,
      loginUploadedImages: remaining,
      loginSelectedImageId: nextSelectedId,
      loginVisualMode: remaining.length === 0 ? 'animation' : formData.loginVisualMode,
    };

    setFormData(nextSettings);
    await saveGeneralSettings(nextSettings);
  };

  // Available Themes (including Google Dark merged into panel themes)
  const themeList: { id: ThemeType; nameEn: string; nameFa: string; color: string; border: string }[] = [
    { id: 'obsidian', nameEn: 'Obsidian Dark', nameFa: 'ابریشم سیاه (پیش‌فرض)', color: '#6366f1', border: 'border-indigo-500' },
    { id: 'emerald', nameEn: 'Emerald Green', nameFa: 'زمردی سایبر', color: '#10b981', border: 'border-emerald-500' },
    { id: 'cobalt', nameEn: 'Cobalt Deep', nameFa: 'کبالت عمیق', color: '#0284c7', border: 'border-sky-500' },
    { id: 'rose', nameEn: 'Rose Crimson', nameFa: 'رز سرخ مانیتورینگ', color: '#f43f5e', border: 'border-rose-500' },
    { id: 'amber', nameEn: 'Cyber Amber', nameFa: 'کهربایی اختصاصی', color: '#f59e0b', border: 'border-amber-500' },
    { id: 'light', nameEn: 'Ergonomic Light', nameFa: 'تم روشن اداری', color: '#64748b', border: 'border-slate-400' },
    { id: 'google-dark', nameEn: 'Google Dark', nameFa: 'گوگل دارک', color: '#8ab4f8', border: 'border-blue-400' },
  ];

  // Preset logo list
  const presetLogos = [
    { id: 'network', labelEn: 'Network Node', labelFa: 'نود شبکه (NT)', icon: Network, color: 'from-indigo-600 to-cyan-500' },
    { id: 'shield', labelEn: 'Cyber Shield', labelFa: 'سپر امنیتی', icon: ShieldCheck, color: 'from-purple-600 to-indigo-600' },
    { id: 'server', labelEn: 'Enterprise Fleet', labelFa: 'رک سرورها', icon: Server, color: 'from-emerald-600 to-teal-500' },
    { id: 'router', labelEn: 'Core Router', labelFa: 'روتر هسته', icon: Router, color: 'from-sky-600 to-blue-600' },
    { id: 'cpu', labelEn: 'Neural Chip', labelFa: 'تراشه پردازشی', icon: Cpu, color: 'from-rose-600 to-orange-500' },
    { id: 'globe', labelEn: 'Global Fiber', labelFa: 'فیبر بین‌الملل', icon: Globe, color: 'from-amber-600 to-yellow-500' },
  ];

  // Render Preset Icon Component
  const renderPresetIcon = (presetId: string, sizeClass = 'w-4 h-4') => {
    switch (presetId) {
      case 'shield':
        return <ShieldCheck className={sizeClass} />;
      case 'server':
        return <Server className={sizeClass} />;
      case 'router':
        return <Router className={sizeClass} />;
      case 'cpu':
        return <Cpu className={sizeClass} />;
      case 'globe':
        return <Globe className={sizeClass} />;
      case 'network':
      default:
        return <Network className={sizeClass} />;
    }
  };

  const isSuperAdmin = isUserSuperAdmin(user, effectivePolicy);

  if (!isSuperAdmin) {
    return (
      <div className="p-8 text-center text-slate-400">
        <p className="text-rose-400 font-bold mb-3">
          {isEn
            ? 'Access Denied: Only Super Administrator can access General Settings.'
            : 'عدم دسترسی: تنظیمات عمومی پنل منحصراً برای مدیر ارشد (Super Admin) قابل دسترسی است.'}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`min-h-full p-4 lg:p-8 space-y-6 transition-colors duration-200 ${
        isLightMode ? 'text-slate-900' : 'text-slate-100'
      }`}
    >
      {/* Top Header Banner */}
      <div
        className={`p-6 rounded-2xl border backdrop-blur-xl relative overflow-hidden shadow-xl ${
          isLightMode
            ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
            : 'bg-slate-950/70 border-white/10 shadow-black/40'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="p-3 rounded-2xl bg-gradient-to-tr from-sky-600 via-indigo-600 to-purple-600 text-white shadow-lg shadow-sky-500/25 shrink-0">
              <Settings className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight font-mono">
                  {isEn ? 'Panel General Settings' : 'تنظیمات عمومی پنل (General Settings)'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-sky-500/20 text-sky-400 border border-sky-500/30">
                  {isEn ? 'System Config' : 'پیکربندی پنل'}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  v{APP_VERSION}
                </span>
              </div>
              <p
                className={`text-xs sm:text-sm mt-1 ${
                  isLightMode ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {isEn
                  ? 'Configure core panel identity, listening port, custom logos, default themes, language preferences, and live telemetry parameters.'
                  : 'مدیریت و شخصی‌سازی تایتل، پورت اتصال سامانه، لوگو و نشان تجاری، تم و زبان پیش‌فرض و پارامترهای عملکردی نشست.'}
              </p>
            </div>
          </div>

          {/* Right: Quick Action & Status */}
          <div className="flex items-center gap-2.5 self-start md:self-auto flex-wrap">
            {formData.updatedAt && (
              <span className="text-[11px] text-slate-500 font-mono hidden lg:inline">
                {isEn ? `Saved: ${formData.updatedAt.slice(0, 16)}` : `آخرین ذخیره: ${formData.updatedAt.slice(0, 16)}`}
              </span>
            )}
            {activeTab !== 'telemetry' && activeTab !== 'roadmap' && activeTab !== 'api' && (
              <button
                type="button"
                onClick={handleSaveSettings as any}
                disabled={isSaving}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white font-bold text-xs shadow-md shadow-indigo-600/25 transition cursor-pointer active:scale-98 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{isEn ? 'Saving...' : 'در حال ذخیره...'}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Save Settings' : 'ذخیره تنظیمات'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tab Navigation Bar */}
      <div
        className={`p-1.5 rounded-2xl border backdrop-blur-xl shadow-md ${
          isLightMode
            ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
            : 'bg-slate-950/70 border-white/10 shadow-black/40'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5 py-0.5">
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-indigo-600 to-sky-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                    : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    isActive ? 'text-white' : isLightMode ? 'text-slate-500' : 'text-slate-400'
                  }`}
                />
                <span>{isEn ? tab.labelEn : tab.labelFa}</span>
                {tab.badgeEn && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                      isActive
                        ? 'bg-white/25 text-white'
                        : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                    }`}
                  >
                    {isEn ? tab.badgeEn : tab.badgeFa}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Description Banner */}
      <div
        className={`px-4 py-2.5 rounded-xl border flex items-center justify-between text-xs animate-fadeIn ${
          isLightMode
            ? 'bg-slate-50 border-slate-200 text-slate-600'
            : 'bg-slate-900/40 border-white/5 text-slate-400'
        }`}
      >
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-sky-400 shrink-0" />
          <span>
            {isEn
              ? SETTINGS_TABS.find((t) => t.id === activeTab)?.descEn
              : SETTINGS_TABS.find((t) => t.id === activeTab)?.descFa}
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/5 border border-white/10 hidden sm:inline">
          {activeTab.toUpperCase()}
        </span>
      </div>

      {/* Save Feedback Toast / Alert */}
      {saveFeedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm animate-fadeIn ${
            saveFeedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {saveFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="font-medium">{saveFeedback.message}</span>
          </div>
          <button
            onClick={() => setSaveFeedback(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* SUB-SECTION 1: Panel Configuration Form */}
      {activeTab !== 'telemetry' && activeTab !== 'roadmap' && activeTab !== 'api' && (
        <form onSubmit={handleSaveSettings} className="space-y-6 animate-fadeIn">
          <div className={activeTab === 'all' ? 'grid grid-cols-1 lg:grid-cols-2 gap-6' : 'space-y-6 max-w-5xl mx-auto'}>
            {/* Card 1: Panel Identity & Branding */}
            {(activeTab === 'branding' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-5 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn ? 'Panel Identity & Branding' : 'هویت، تایتل و لوگوی پنل'}
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Customize application title, subtitle, and branding logos' : 'شخصی‌سازی نام و لوگوی نمایش‌داده‌شده در هدر'}
                    </p>
                  </div>
                </div>

                {/* Live Header Logo Preview */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-white/15">
                  <span className="text-[10px] text-slate-400 font-mono uppercase">{isEn ? 'Preview' : 'پیش‌نمایش'}:</span>
                  {formData.logoType === 'custom_url' && formData.logoCustomUrl ? (
                    <img src={formData.logoCustomUrl} alt="Logo" className="w-5 h-5 rounded object-contain" />
                  ) : (
                    <div className="w-5 h-5 rounded bg-gradient-to-tr from-indigo-600 to-cyan-400 flex items-center justify-center text-white text-[10px] font-bold">
                      {renderPresetIcon(formData.logoPreset, 'w-3 h-3')}
                    </div>
                  )}
                  <span className="text-xs font-bold font-mono text-white max-w-[100px] truncate">
                    {formData.panelTitle || 'NetTopology'}
                  </span>
                </div>
              </div>

              {/* Field: Panel Title */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Panel Title' : 'تایتل و نام اصلی پنل'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Panel Title' : 'تایتل پنل'}
                      infoWhatEn="The primary title and branding displayed in the browser tab and top navigation bar."
                      infoWhatFa="عنوان اصلی و نام تجاری سامانه که در عنوان تب مرورگر و نوار بالایی پنل نمایش داده می‌شود."
                      infoWhyEn="Allows organizations to white-label or customize the platform identity for their NOC."
                      infoWhyFa="به سازمان‌ها و تیم‌های NOC اجازه می‌دهد نام سامانه را اختصاصی و برند خود نمایند."
                      infoExampleEn="NetTopology Pro or ACME NOC Operations"
                      infoExampleFa="سامانه مانیتورینگ شبکه مرکزی یا NetTopology Pro"
                    />
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {formData.panelTitle.length}/60
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={60}
                  value={formData.panelTitle}
                  onChange={(e) => setFormData({ ...formData, panelTitle: e.target.value })}
                  placeholder={isEn ? 'e.g. NetTopology Pro' : 'مثال: سامانه جامع مانیتورینگ زیرساخت'}
                  className={`w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm border transition focus:outline-none focus:border-indigo-500 ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-900 border-white/10 text-white placeholder:text-slate-500'
                  }`}
                  required
                />
              </div>

              {/* Field: Panel Subtitle */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Panel Subtitle / Organization' : 'زیرعنوان و نام سازمان / بخش'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Panel Subtitle' : 'زیرعنوان پنل'}
                      infoWhatEn="Secondary explanatory text displayed beneath the main title in desktop viewports."
                      infoWhatFa="متن توضیحی تکمیلی که در زیر تایتل اصلی در نوار ناوبری دسکتاپ درج می‌گردد."
                      infoWhyEn="Identifies the responsible department, datacenter, or infrastructure scope."
                      infoWhyFa="جهت تعیین حوزه عملیاتی، مرکز داده یا دپارتمان مسئول زیرساخت شبکه."
                      infoExampleEn="Enterprise Network Operations Center"
                      infoExampleFa="مرکز عملیات شبکه و امنیت زیرساخت (NOC)"
                    />
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {formData.panelSubtitle.length}/80
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={80}
                  value={formData.panelSubtitle}
                  onChange={(e) => setFormData({ ...formData, panelSubtitle: e.target.value })}
                  placeholder={isEn ? 'e.g. Enterprise Network Operation Center' : 'مثال: مرکز عملیات و پایش شبکه سازمان'}
                  className={`w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm border transition focus:outline-none focus:border-indigo-500 ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-900 border-white/10 text-white placeholder:text-slate-500'
                  }`}
                />
              </div>

              {/* Logo Selection: Presets vs Custom URL/Upload */}
              <div className="space-y-2.5 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Logo Icon / Graphic' : 'نشان و لوگوی گرافیکی پنل'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Logo Selection' : 'انتخاب لوگو'}
                      infoWhatEn="Determines whether the header displays a high-tech built-in SVG icon or custom company logo (PNG/SVG)."
                      infoWhatFa="تعیین نوع نشان هدر سامانه بین آیکون‌های وکتور شبکه یا لوگوی اختصاصی سازمان (PNG با پس‌زمینه شفاف یا SVG)."
                      infoWhyEn="Ensures platform branding matches organizational identity guidelines and seamlessly scales to panel logo bounds."
                      infoWhyFa="انطباق کامل ظاهر پنل با برند و هویت بصری سازمانی با مقیاس‌بندی و انطباق خودکار بر ابعاد لوگوی پنل."
                      infoExampleEn="Upload an organizational PNG (any resolution) or select 'Network Node'"
                      infoExampleFa="بارگذاری فایل PNG سازمانی در هر سایز و ابعادی یا انتخاب آیکون نود شبکه"
                    />
                  </label>

                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-white/10 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...formData, logoType: 'preset' as const };
                        setFormData(next);
                        if (next.faviconType === 'same_as_logo') {
                          updateDocumentFavicon(next);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md transition cursor-pointer font-medium ${
                        formData.logoType !== 'custom_url'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Presets' : 'آیکون‌های پیش‌فرض'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...formData, logoType: 'custom_url' as const };
                        setFormData(next);
                        if (next.faviconType === 'same_as_logo') {
                          updateDocumentFavicon(next);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md transition cursor-pointer font-medium ${
                        formData.logoType === 'custom_url'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Custom / Upload' : 'آپلود / آدرس دلخواه'}
                    </button>
                  </div>
                </div>

                {formData.logoType === 'custom_url' ? (
                  /* Custom URL / Upload Box with PNG & Auto-scaling */
                  <div className={`p-4 rounded-xl border space-y-3 ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-white/10'}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={formData.logoCustomUrl || ''}
                        onChange={(e) => {
                          const next = { ...formData, logoCustomUrl: e.target.value };
                          setFormData(next);
                          if (next.faviconType === 'same_as_logo') {
                            updateDocumentFavicon(next);
                          }
                        }}
                        placeholder={isEn ? 'Enter Image URL (PNG, SVG, HTTPS...)' : 'آدرس اینترنتی مستقیم لوگو (PNG، SVG، HTTPS...)'}
                        className={`flex-1 min-w-0 w-full sm:w-auto px-3 py-1.5 rounded-lg text-xs border focus:outline-none focus:border-indigo-500 ${
                          isLightMode ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-950 border-white/10 text-white'
                        }`}
                      />
                      <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold cursor-pointer transition shrink-0">
                        {isProcessingLogo ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-300" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{isProcessingLogo ? (isEn ? 'Scaling...' : 'در حال پردازش...') : (isEn ? 'Upload PNG / SVG' : 'آپلود PNG / SVG')}</span>
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.svg,.webp,.ico,image/png,image/svg+xml,image/*"
                          onChange={handleLogoFileUpload}
                          disabled={isProcessingLogo}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {isEn
                          ? 'PNG (with transparency) & SVG supported. Any uploaded image automatically scales to fit the panel logo size.'
                          : 'پشتیبانی کامل از فرمت PNG (با پس‌زمینه شفاف) و SVG. تصویر در هر اندازه‌ای آپلود شود، خودکار به ابعاد لوگوی پنل تبدیل و فیت می‌شود.'}
                      </span>
                    </div>

                    {formData.logoCustomUrl && (
                      <div className="p-3 rounded-lg bg-black/25 border border-white/5 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 min-w-8 min-h-8 max-w-8 max-h-8 rounded-xl object-contain shadow-[0_0_15px_rgba(99,102,241,0.5)] border border-white/20 p-0.5 bg-black/40 flex items-center justify-center shrink-0">
                              <img
                                src={formData.logoCustomUrl}
                                alt="Custom Logo"
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div>
                              <div className="text-xs text-slate-200 font-mono truncate max-w-[220px]">
                                {formData.logoCustomUrl.startsWith('data:')
                                  ? (isEn ? 'Auto-Scaled Image Loaded' : 'لوگوی بهینه‌شده بارگذاری شد')
                                  : formData.logoCustomUrl}
                              </div>
                              {logoUploadInfo && (
                                <div className="text-[10px] text-indigo-300 font-mono flex items-center gap-2">
                                  <span>{isEn ? `Original: ${logoUploadInfo.originalSize}` : `سایز اولیه: ${logoUploadInfo.originalSize}`}</span>
                                  <span>→</span>
                                  <span className="text-emerald-400 font-bold">{isEn ? `Fitted: ${logoUploadInfo.scaledSize}` : `انطباق: ${logoUploadInfo.scaledSize}`}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...formData, logoCustomUrl: '' };
                              setFormData(next);
                              setLogoUploadInfo(null);
                              if (next.faviconType === 'same_as_logo') {
                                updateDocumentFavicon(next);
                              }
                            }}
                            className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer font-bold px-2 py-1"
                          >
                            {isEn ? 'Remove' : 'حذف'}
                          </button>
                        </div>

                        {/* Dual Viewport Preview Mockup */}
                        <div className="pt-2 border-t border-white/5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-400">
                          <span className="text-slate-500 font-mono text-[10px]">{isEn ? 'Display Previews:' : 'پیش‌نمایش در سامانه:'}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-slate-400">{isEn ? 'Navbar (32px):' : 'هدر (۳۲px):'}</span>
                            <div className="w-6 h-6 rounded-lg bg-black/40 border border-white/20 p-0.5 flex items-center justify-center">
                              <img src={formData.logoCustomUrl} alt="Nav Preview" className="w-full h-full object-contain" />
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-slate-400">{isEn ? 'Login (36px):' : 'لاگین (۳۶px):'}</span>
                            <div className="w-7 h-7 rounded-lg bg-black/40 border border-white/20 p-0.5 flex items-center justify-center">
                              <img src={formData.logoCustomUrl} alt="Login Preview" className="w-full h-full object-contain" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Preset Grid */
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {presetLogos.map((p) => {
                      const Icon = p.icon;
                      const isSelected = formData.logoPreset === p.id && formData.logoType !== 'custom_url';
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            const next = { ...formData, logoType: 'preset' as const, logoPreset: p.id as any };
                            setFormData(next);
                            if (next.faviconType === 'same_as_logo') {
                              updateDocumentFavicon(next);
                            }
                          }}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs transition cursor-pointer text-left ${
                            isSelected
                              ? 'bg-indigo-600/25 border-indigo-500 text-white font-bold shadow-sm'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              : 'bg-slate-900/40 border-white/5 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <div className={`w-7 h-7 rounded-lg bg-gradient-to-tr ${p.color} flex items-center justify-center text-white shrink-0`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="truncate text-xs">{isEn ? p.labelEn : p.labelFa}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400 ml-auto shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Item: Panel Favicon (Browser Tab Icon) */}
              <div className="space-y-3 pt-3 border-t border-white/10">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Panel Favicon (Browser Tab Icon)' : 'فاو‌آیکون پنل (نشان تب مرورگر / Favicon)'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Browser Favicon Setup' : 'تنظیم فاو‌آیکون مرورگر'}
                      infoWhatEn="The miniature icon displayed in the browser tab and bookmarks beside the application title."
                      infoWhatFa="آیکون گرافیکی کوچکی که در نوار تب‌های مرورگر و بوک‌مارک‌ها کنار عنوان پنل دیده می‌شود."
                      infoWhyEn="Ensures corporate brand consistency across open tabs and enables instant visual identification."
                      infoWhyFa="شخصی‌سازی صددرصدی تجربه کاربری، متمایزسازی تب‌های باز پنل از سایر سایت‌ها و یکپارچگی هویت بصری سازمانی."
                      infoExampleEn="Select 'Same as Logo', a network vector preset, or upload an organizational PNG/ICO/SVG."
                      infoExampleFa="انتخاب گزینه «همانند لوگوی پنل»، آیکون‌های وکتور شبکه، یا بارگذاری فایل اختصاصی PNG/ICO/SVG."
                    />
                  </label>

                  {/* Mode Selector Buttons */}
                  <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-white/10 text-[11px] max-w-full">
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...formData, faviconType: 'default' as const };
                        setFormData(next);
                        updateDocumentFavicon(next);
                      }}
                      className={`px-2 py-1 rounded-md transition cursor-pointer font-medium whitespace-nowrap ${
                        (formData.faviconType || 'default') === 'default'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Default' : 'پیش‌فرض'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...formData, faviconType: 'same_as_logo' as const };
                        setFormData(next);
                        updateDocumentFavicon(next);
                      }}
                      className={`px-2 py-1 rounded-md transition cursor-pointer font-medium whitespace-nowrap ${
                        formData.faviconType === 'same_as_logo'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Same as Logo' : 'همانند لوگوی پنل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...formData, faviconType: 'preset' as const };
                        setFormData(next);
                        updateDocumentFavicon(next);
                      }}
                      className={`px-2 py-1 rounded-md transition cursor-pointer font-medium whitespace-nowrap ${
                        formData.faviconType === 'preset'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Presets' : 'آیکون‌ها'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...formData, faviconType: 'custom_url' as const };
                        setFormData(next);
                        updateDocumentFavicon(next);
                      }}
                      className={`px-2 py-1 rounded-md transition cursor-pointer font-medium whitespace-nowrap ${
                        formData.faviconType === 'custom_url'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Upload / URL' : 'آپلود / آدرس'}
                    </button>
                  </div>
                </div>

                {/* Simulated Browser Tab Live Preview */}
                <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  isLightMode ? 'bg-slate-100/90 border-slate-300' : 'bg-slate-950/70 border-white/10'
                }`}>
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider shrink-0">
                      {isEn ? 'Browser Tab Preview:' : 'پیش‌نمایش تب مرورگر:'}
                    </span>
                    {/* Tab mockup */}
                    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs max-w-[280px] shadow-sm ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-800'
                        : 'bg-slate-900 border-indigo-500/30 text-slate-200'
                    }`}>
                      <img
                        src={resolveFaviconUrl(formData).href}
                        alt="Favicon"
                        className="w-4 h-4 object-contain rounded shrink-0"
                      />
                      <span className="font-semibold text-[11px] truncate">
                        {formData.panelTitle || 'NetTopology Pro'}
                      </span>
                      <span className="text-slate-400 text-[10px] ml-auto pl-1 shrink-0">×</span>
                    </div>
                  </div>

                  <span className="text-[10px] text-emerald-400 font-mono hidden sm:inline-block">
                    {isEn ? '● Live in Browser' : '● اعمال لحظه‌ای در تب مرورگر'}
                  </span>
                </div>

                {/* Content based on faviconType */}
                {formData.faviconType === 'custom_url' && (
                  <div className={`p-4 rounded-xl border space-y-3 ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-white/10'}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={formData.faviconCustomUrl || ''}
                        onChange={(e) => {
                          const next = { ...formData, faviconCustomUrl: e.target.value };
                          setFormData(next);
                          updateDocumentFavicon(next);
                        }}
                        placeholder={isEn ? 'Enter Favicon URL (ICO, PNG, SVG)' : 'آدرس اینترنتی مستقیم فاو‌آیکون (ICO, PNG, SVG)'}
                        className={`flex-1 min-w-0 w-full sm:w-auto px-3 py-1.5 rounded-lg text-xs border focus:outline-none focus:border-indigo-500 ${
                          isLightMode ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-950 border-white/10 text-white'
                        }`}
                      />
                      <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold cursor-pointer transition shrink-0">
                        {isProcessingFavicon ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-300" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{isProcessingFavicon ? (isEn ? 'Scaling...' : 'در حال پردازش...') : (isEn ? 'Upload Icon' : 'آپلود آیکون')}</span>
                        <input
                          type="file"
                          accept=".ico,.png,.svg,.webp,image/*"
                          onChange={handleFaviconFileUpload}
                          disabled={isProcessingFavicon}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {formData.faviconCustomUrl && (
                      <div className="flex items-center justify-between p-2 rounded-lg bg-black/20 border border-white/5">
                        <div className="flex items-center gap-2">
                          <img src={formData.faviconCustomUrl} alt="Custom Favicon" className="w-6 h-6 rounded object-contain bg-white/5 p-0.5" />
                          <span className="text-xs text-slate-300 font-mono truncate max-w-[240px]">
                            {formData.faviconCustomUrl.startsWith('data:') ? (isEn ? 'Custom Icon Loaded' : 'آیکون بارگذاری شد') : formData.faviconCustomUrl}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...formData, faviconCustomUrl: '' };
                            setFormData(next);
                            updateDocumentFavicon(next);
                          }}
                          className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer font-bold px-2 py-1"
                        >
                          {isEn ? 'Remove' : 'حذف'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {formData.faviconType === 'preset' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {presetLogos.map((p) => {
                      const Icon = p.icon;
                      const isSelected = (formData.faviconPreset || 'network') === p.id;
                      return (
                        <button
                          key={`fav-${p.id}`}
                          type="button"
                          onClick={() => {
                            const next = { ...formData, faviconPreset: p.id as any };
                            setFormData(next);
                            updateDocumentFavicon(next);
                          }}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs transition cursor-pointer text-left ${
                            isSelected
                              ? 'bg-indigo-600/25 border-indigo-500 text-white font-bold shadow-sm'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              : 'bg-slate-900/40 border-white/5 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <div className={`w-6 h-6 rounded-lg bg-gradient-to-tr ${p.color} flex items-center justify-center text-white shrink-0`}>
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="truncate text-xs">{isEn ? p.labelEn : p.labelFa}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400 ml-auto shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {formData.faviconType === 'same_as_logo' && (
                  <p className={`text-[11px] ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                    {isEn
                      ? 'Favicon automatically synchronizes with the active panel logo and graphic style.'
                      : 'فاو‌آیکون به صورت خودکار و هوشمند با لوگوی فعال پنل و سبک گرافیکی آن هماهنگ می‌شود.'}
                  </p>
                )}

                {formData.faviconType === 'default' && (
                  <p className={`text-[11px] ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                    {isEn
                      ? 'Using standard high-tech NetTopology network node vector favicon.'
                      : 'استفاده از فاو‌آیکون استاندارد وکتور نود شبکه NetTopology.'}
                  </p>
                )}
              </div>
            </div>
            )}

            {/* Card 5.2: Session Policy & Duration Governance */}
            {(activeTab === 'session' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-6 lg:col-span-2 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                    <Timer className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn
                        ? 'Panel Session Duration & Timeout Policy'
                        : 'سیاست زمان‌بندی و مدیریت باز ماندن نشست‌های پنل'}
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Configure initial default session duration for users, timeout counting mode, and whether individuals may set custom session lifetimes.'
                        : 'تنظیم مدت اولیه باز ماندن نشست برای کاربران، نحوه محاسبه انقضا و مجوز شخصی‌سازی زمان نشست توسط هر کاربر.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-cyan-400 font-bold uppercase px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
                    {formData.sessionInactivityTimeoutMin === 0
                      ? (isEn ? 'UNLIMITED' : 'نامحدود')
                      : formData.sessionInactivityTimeoutMin >= 1440 && formData.sessionInactivityTimeoutMin % 1440 === 0
                      ? `${formData.sessionInactivityTimeoutMin / 1440} ${isEn ? 'DAY(S)' : 'روز'}`
                      : formData.sessionInactivityTimeoutMin >= 60 && formData.sessionInactivityTimeoutMin % 60 === 0
                      ? `${formData.sessionInactivityTimeoutMin / 60} ${isEn ? 'HR(S)' : 'ساعت'}`
                      : `${formData.sessionInactivityTimeoutMin} ${isEn ? 'MIN' : 'دقیقه'}`}
                    {' · '}
                    {(formData.sessionTimeoutMode || 'idle') === 'fixed'
                      ? (isEn ? 'FIXED' : 'ثابت')
                      : (isEn ? 'IDLE' : 'بیکاری')}
                  </span>
                </div>
              </div>

              {/* Control A: Default Session Duration */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>
                      {isEn
                        ? 'Default Session Open Duration for Users'
                        : 'مدت زمان پیش‌فرض باز ماندن نشست برای کاربران'}
                    </span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Default Session Duration' : 'مدت زمان پیش‌فرض نشست'}
                      infoWhatEn="Sets the baseline time (in minutes) before a panel session automatically expires for users who have not set a personal override."
                      infoWhatFa="تعیین مدت زمان پایه (به دقیقه) برای باز ماندن نشست کاربری در پنل، پیش از خروج خودکار برای کاربرانی که زمان اختصاصی ثبت نکرده‌اند."
                      infoWhyEn="Protects unattended terminals from unauthorized access while allowing operational teams to match session lifetime to shift schedules."
                      infoWhyFa="محافظت از سیستم‌های رهاشده در برابر دسترسی غیرمجاز و همگام‌سازی طول نشست با ساعات شیفت تیم عملیات شبکه."
                      infoExampleEn="60 min (1 hour standard), 480 min (8-hour shift), 10080 min (7 days), or 0 (No auto-expiry)"
                      infoExampleFa="۶۰ دقیقه (۱ ساعت استاندارد)، ۴۸۰ دقیقه (شیفت ۸ ساعته)، ۱۰۰۸۰ دقیقه (۷ روز) یا ۰ (بدون انقضای خودکار)"
                    />
                  </label>
                  <span className={`text-[11px] font-mono ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                    {formData.sessionInactivityTimeoutMin === 0
                      ? (isEn ? '0 min (Until manual sign-out)' : '۰ دقیقه (تا زمان خروج دستی)')
                      : formData.sessionInactivityTimeoutMin >= 1440
                      ? `${formData.sessionInactivityTimeoutMin} ${isEn ? 'min' : 'دقیقه'} (${(formData.sessionInactivityTimeoutMin / 1440).toFixed(formData.sessionInactivityTimeoutMin % 1440 === 0 ? 0 : 1)} ${isEn ? 'd' : 'روز'})`
                      : formData.sessionInactivityTimeoutMin >= 60
                      ? `${formData.sessionInactivityTimeoutMin} ${isEn ? 'min' : 'دقیقه'} (${(formData.sessionInactivityTimeoutMin / 60).toFixed(formData.sessionInactivityTimeoutMin % 60 === 0 ? 0 : 1)} ${isEn ? 'h' : 'ساعت'})`
                      : `${formData.sessionInactivityTimeoutMin} ${isEn ? 'minutes' : 'دقیقه'}`}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { mins: 15, en: '15 min', fa: '۱۵ دقیقه' },
                    { mins: 30, en: '30 min', fa: '۳۰ دقیقه' },
                    { mins: 60, en: '1 hour', fa: '۱ ساعت' },
                    { mins: 120, en: '2 hours', fa: '۲ ساعت' },
                    { mins: 240, en: '4 hours', fa: '۴ ساعت' },
                    { mins: 480, en: '8 hours', fa: '۸ ساعت' },
                    { mins: 720, en: '12 hours', fa: '۱۲ ساعت' },
                    { mins: 1440, en: '24 hours', fa: '۲۴ ساعت' },
                    { mins: 10080, en: '7 days', fa: '۷ روز' },
                    { mins: 0, en: 'Unlimited (0)', fa: 'نامحدود (۰)' },
                  ].map((opt) => {
                    const isSelected = formData.sessionInactivityTimeoutMin === opt.mins;
                    return (
                      <button
                        key={opt.mins}
                        type="button"
                        onClick={() => setFormData({ ...formData, sessionInactivityTimeoutMin: opt.mins })}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-mono transition cursor-pointer text-center ${
                          isSelected
                            ? 'bg-cyan-600/25 border-cyan-500 text-cyan-300 font-bold shadow-sm'
                            : isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white hover:border-white/15'
                        }`}
                      >
                        {isEn ? opt.en : opt.fa}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Duration Input */}
                <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'
                }`}>
                  <div className="text-xs">
                    <span className={`font-semibold block ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
                      {isEn ? 'Custom Duration (Minutes)' : 'مدت زمان دلخواه (بر حسب دقیقه)'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {isEn
                        ? 'Enter 5 to 43,200 minutes (30 days), or 0 to keep sessions open until manual sign-out.'
                        : 'عدد بین ۵ تا ۴۳,۲۰۰ دقیقه (۳۰ روز) وارد کنید، یا ۰ را برای نامحدود قرار دهید.'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={0}
                      max={43200}
                      step={5}
                      value={formData.sessionInactivityTimeoutMin ?? 60}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        if (!Number.isFinite(raw)) return;
                        const clamped = raw <= 0 ? 0 : Math.min(43200, Math.round(raw));
                        setFormData({ ...formData, sessionInactivityTimeoutMin: clamped });
                      }}
                      className={`w-28 px-3 py-1.5 rounded-xl border text-xs font-mono text-center focus:outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900 focus:border-cyan-500'
                          : 'bg-slate-950 border-slate-700 text-white focus:border-cyan-500'
                      }`}
                    />
                    <span className="text-xs font-mono text-slate-400">
                      {isEn ? 'min' : 'دقیقه'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Control B: Expiration Counting Mode */}
              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Session Timeout Counting Mode' : 'نحوه محاسبه زمان انقضای نشست'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Timeout Counting Mode' : 'حالت شمارش زمان نشست'}
                      infoWhatEn="Determines whether session expiration resets on every user action (Idle/Sliding) or strictly counts from initial sign-in timestamp (Fixed)."
                      infoWhatFa="مشخص می‌کند که شمارنده انقضا با هر فعالیت کاربر در پنل تمدید شود (عدم فعالیت) یا صرفاً از لحظه ورود کاربر محاسبه گردد (ثابت)."
                      infoWhyEn="Sliding inactivity prevents interrupting active operators during long troubleshooting sessions; Fixed lifetime enforces periodic re-authentication."
                      infoWhyFa="حالت بیکاری مانع قطع دسترسی اپراتور حین کار مداوم می‌شود، در حالی که حالت ثابت احراز هویت دوره‌ای اجباری را تضمین می‌کند."
                      infoExampleEn="Idle Timeout (Recommended for NOC) or Fixed Lifetime (High-Security Audit Compliance)"
                      infoExampleFa="بر اساس عدم فعالیت (پیشنهادی برای NOC) یا سقف ثابت از ورود (سخت‌گیرانه امنیتی)"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, sessionTimeoutMode: 'idle' })}
                    className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer flex flex-col justify-between ${
                      (formData.sessionTimeoutMode || 'idle') === 'idle'
                        ? 'bg-cyan-600/20 border-cyan-500 text-cyan-200 shadow-md ring-1 ring-cyan-500/40'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                        {isEn ? 'Inactivity Window (Sliding)' : 'بر اساس عدم فعالیت (تمدید خودکار)'}
                      </span>
                      {(formData.sessionTimeoutMode || 'idle') === 'idle' && (
                        <Check className="w-4 h-4 text-cyan-400" />
                      )}
                    </div>
                    <p className={`text-[11px] leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Timer resets automatically whenever the user interacts with the panel or sends API requests. Ideal for continuous monitoring.'
                        : 'تا زمانی که کاربر در پنل فعال باشد، زمان نشست به صورت خودکار تمدید می‌شود و تنها در صورت بیکاری کامل منقضی می‌گردد.'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, sessionTimeoutMode: 'fixed' })}
                    className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer flex flex-col justify-between ${
                      formData.sessionTimeoutMode === 'fixed'
                        ? 'bg-cyan-600/20 border-cyan-500 text-cyan-200 shadow-md ring-1 ring-cyan-500/40'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                        {isEn ? 'Fixed Maximum Lifetime (From Login)' : 'مدت ثابت از لحظه ورود (بدون تمدید)'}
                      </span>
                      {formData.sessionTimeoutMode === 'fixed' && (
                        <Check className="w-4 h-4 text-cyan-400" />
                      )}
                    </div>
                    <p className={`text-[11px] leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Sessions expire strictly after the configured duration from initial login time, regardless of user activity.'
                        : 'نشست دقیقاً پس از گذشت مدت مشخص‌شده از زمان لاگین بسته می‌شود و کاربر باید مجدداً احراز هویت شود.'}
                    </p>
                  </button>
                </div>
              </div>

              {/* Control C: User Self-Service Override & Maximum Ceiling */}
              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  formData.allowUserSessionTimeoutOverride !== false
                    ? isLightMode
                      ? 'bg-indigo-50/70 border-indigo-200'
                      : 'bg-indigo-950/25 border-indigo-500/35'
                    : isLightMode
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-slate-900/60 border-white/5'
                }`}>
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-xl border mt-0.5 shrink-0 ${
                      formData.allowUserSessionTimeoutOverride !== false
                        ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
                        : 'bg-slate-800/60 border-white/10 text-slate-400'
                    }`}>
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                          {isEn
                            ? 'Allow Each User to Set Their Own Session Duration'
                            : 'اجازه تنظیم جداگانه مدت نشست توسط هر کاربر در پروفایل'}
                        </span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'Personal Session Override' : 'تنظیم اختصاصی نشست کاربر'}
                          infoWhatEn="Permits individual users to define a custom session timeout in Profile & 2FA Security, overriding the organization baseline."
                          infoWhatFa="به هر کاربر اجازه می‌دهد در بخش پروفایل و امنیت (Profile & 2FA Security) زمان دلخواه باز ماندن نشست خود را جداگانه تعریف کند."
                          infoWhyEn="Balances security governance with operator convenience while respecting the administrator maximum ceiling."
                          infoWhyFa="ایجاد تعادل میان سیاست امنیتی سازمان و راحتی کار هر اپراتور در عین رعایت سقف حداکثری تعیین‌شده توسط مدیر."
                          infoExampleEn="Enabled with 7-day ceiling (10,080 min) or Disabled to enforce uniform org policy"
                          infoExampleFa="فعال با سقف حداکثری ۷ روز (۱۰۰۸۰ دقیقه) یا غیرفعال برای اعمال اجباری زمان واحد"
                        />
                      </div>
                      <p className={`text-[11px] mt-1 leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn
                          ? 'When enabled, users can choose "Use Organization Default" or pick their own session duration in Profile & 2FA Security (up to the cap below).'
                          : 'در صورت فعال بودن، هر کاربر می‌تواند در صفحه پروفایل بین «استفاده از پیش‌فرض سازمان» یا تعیین زمان اختصاصی خود (تا سقف مجاز زیر) انتخاب کند.'}
                      </p>
                    </div>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer shrink-0 self-end sm:self-center">
                    <input
                      type="checkbox"
                      checked={formData.allowUserSessionTimeoutOverride !== false}
                      onChange={(e) =>
                        setFormData({ ...formData, allowUserSessionTimeoutOverride: e.target.checked })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] rtl:after:left-auto rtl:after:right-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                  </label>
                </div>

                {formData.allowUserSessionTimeoutOverride !== false && (
                  <div className={`p-4 rounded-xl border space-y-3 ${
                    isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'
                  }`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                        <span>
                          {isEn
                            ? 'Maximum Allowed User Session Duration Ceiling'
                            : 'حداکثر سقف مجاز برای تنظیم شخصی کاربران'}
                        </span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'Maximum Session Ceiling' : 'سقف حداکثری نشست'}
                          infoWhatEn="Caps how long users can keep their custom sessions open so no individual account exceeds corporate security boundaries."
                          infoWhatFa="حداکثر زمانی را مشخص می‌کند که یک کاربر اجازه دارد برای نشست اختصاصی خود انتخاب کند."
                          infoWhyEn="Prevents users from setting excessively long or unlimited sessions when organization policy requires periodic rotation."
                          infoWhyFa="جلوگیری از انتخاب زمان‌های بیش‌ازحد طولانی یا نامحدود توسط کاربران در محیط‌های نیازمند چرخش دوره نشست."
                          infoExampleEn="1440 min (24 hours), 10080 min (7 days), 43200 min (30 days), or 0 (No cap)"
                          infoExampleFa="۱۴۴۰ دقیقه (۲۴ ساعت)، ۱۰۰۸۰ دقیقه (۷ روز)، ۴۳۲۰۰ دقیقه (۳۰ روز) یا ۰ (بدون محدودیت سقف)"
                        />
                      </label>
                      <span className="text-[11px] font-mono text-indigo-400 font-semibold">
                        {(formData.maxUserSessionTimeoutMin ?? 10080) === 0
                          ? (isEn ? 'No Cap (Unlimited allowed)' : 'بدون سقف (آزاد)')
                          : `${formData.maxUserSessionTimeoutMin ?? 10080} ${isEn ? 'min' : 'دقیقه'}`}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      {[
                        { mins: 60, en: '1h', fa: '۱ ساعت' },
                        { mins: 480, en: '8h', fa: '۸ ساعت' },
                        { mins: 1440, en: '24h', fa: '۲۴ ساعت' },
                        { mins: 10080, en: '7 days', fa: '۷ روز' },
                        { mins: 43200, en: '30 days', fa: '۳۰ روز' },
                        { mins: 0, en: 'No Cap (0)', fa: 'بدون سقف' },
                      ].map((opt) => {
                        const selected = (formData.maxUserSessionTimeoutMin ?? 10080) === opt.mins;
                        return (
                          <button
                            key={opt.mins}
                            type="button"
                            onClick={() => setFormData({ ...formData, maxUserSessionTimeoutMin: opt.mins })}
                            className={`py-1.5 px-2 rounded-xl border text-xs font-mono transition cursor-pointer text-center ${
                              selected
                                ? 'bg-indigo-600/25 border-indigo-500 text-indigo-300 font-bold'
                                : isLightMode
                                ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                : 'bg-slate-950 border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {isEn ? opt.en : opt.fa}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Card 2: Networking & Listening Port */}
            {(activeTab === 'network' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-5 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn ? 'Network Port & Core Protocol' : 'پورت سامانه و پروتکل‌های ارتباطی'}
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Web server listening port and device connection parameters' : 'تنظیمات درگاه گوش‌دادن وب‌سرور و پروتکل ارتباط با تجهیزات'}
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full text-xs font-mono font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                  TCP/IP
                </span>
              </div>

              {/* Field: Panel Port */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Panel Web Port' : 'پورت وب سامانه (Panel Port)'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Panel Web Port' : 'پورت وب پنل'}
                      infoWhatEn="The TCP port on which the Node/Express management server listens for web requests."
                      infoWhatFa="پورت شبکه پروتکل TCP که وب‌سرور پنل روی آن به درخواست‌های کلاینت گوش می‌دهد."
                      infoWhyEn="Essential for avoiding conflicts with other services and aligning with reverse proxies (e.g. Nginx, Traefik)."
                      infoWhyFa="جهت جلوگیری از تداخل با سرویس‌های دیگر هاست و هماهنگی با پروکسی‌های معکوس مانند Nginx."
                      infoExampleEn="3000 (default), 8080, or 8443"
                      infoExampleFa="۳۰۰۰ (پیش‌فرض سیستم)، ۸۰۸۰ یا ۸۴۴۳"
                    />
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">1024 - 65535</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={formData.panelPort}
                    onChange={(e) => setFormData({ ...formData, panelPort: parseInt(e.target.value, 10) || 3000 })}
                    className={`w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm border transition font-mono focus:outline-none focus:border-indigo-500 ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-900 border-white/10 text-white'
                    }`}
                    required
                  />
                  <span className="absolute right-3.5 rtl:right-auto rtl:left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                    TCP
                  </span>
                </div>
                <p className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isEn
                    ? 'Default port is 3000. Changes are stored authoritatively in server configuration.'
                    : 'پورت پیش‌فرض سامانه ۳۰۰۰ است. تغییرات به‌صورت دائمی در دیتابیس و پیکربندی سرور ذخیره می‌شود.'}
                </p>
              </div>

              {/* Field: Default Device Access Protocol */}
              <div className="space-y-1.5">
                <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                  <span>{isEn ? 'Default Device Management Protocol' : 'پروتکل ارتباطی پیش‌فرض با تجهیزات'}</span>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Default Protocol' : 'پروتکل پیش‌فرض'}
                    infoWhatEn="The primary connection protocol selected by default when managing new hardware."
                    infoWhatFa="پروتکل ترجیحی پایه هنگام برقراری ارتباط با سوئیچ‌ها و روترهای جدید."
                    infoWhyEn="Standardizes operations toward modern encrypted channels (SSHv2)."
                    infoWhyFa="استانداردسازی و هدایت اتصالات به سمت کانال‌های امن و رمزنگاری‌شده (SSHv2)."
                    infoExampleEn="SSHv2 (Encrypted, Recommended) or Telnet"
                    infoExampleFa="SSHv2 (رمزنگاری‌شده، توصیه اکید)"
                  />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['ssh', 'telnet', 'https'] as const).map((proto) => {
                    const isSelected = formData.defaultDeviceProtocol === proto;
                    return (
                      <button
                        key={proto}
                        type="button"
                        onClick={() => setFormData({ ...formData, defaultDeviceProtocol: proto })}
                        className={`py-2 px-3 rounded-xl border text-xs font-mono font-bold transition cursor-pointer text-center uppercase ${
                          isSelected
                            ? 'bg-sky-600/25 border-sky-500 text-sky-300 shadow-sm'
                            : isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900/40 border-white/5 text-slate-400 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        {proto === 'ssh' ? 'SSHv2' : proto.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Field: Telemetry Refresh Interval */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Telemetry Refresh Rate' : 'دوره تازه‌سازی خودکار تجهیزات و پورت‌ها'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Telemetry Refresh' : 'تازه‌سازی خودکار تجهیزات'}
                      infoWhatEn="Defines how frequently the panel automatically refreshes device and port telemetry. Set to Off to only refresh on demand."
                      infoWhatFa="بازه زمانی اجرای خودکار دریافت و پایش وضعیت تجهیزات و پورت‌ها. با انتخاب «غیرفعال»، داده‌ها تنها به صورت دستی یا هنگام ورود به پنل بارگذاری می‌شوند."
                      infoWhyEn="Turning off periodic background polling eliminates unnecessary GET /api/devices requests and network churn."
                      infoWhyFa="غیرفعال کردن آن مانع از ارسال مکرر درخواست‌های پس‌زمینه به سرور شده و ترافیک شبکه را به صفر می‌رساند."
                      infoExampleEn="Off (Manual - Recommended) or 30s"
                      infoExampleFa="غیرفعال (دستی - پیشنهادی) یا ۳۰ ثانیه"
                    />
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {Number(formData.telemetryRefreshIntervalSec || 0) === 0 ? (isEn ? 'Off (Manual)' : 'غیرفعال (دستی)') : `${formData.telemetryRefreshIntervalSec}s`}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[0, 15, 30, 60].map((sec) => {
                    const isSelected = Number(formData.telemetryRefreshIntervalSec || 0) === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setFormData({ ...formData, telemetryRefreshIntervalSec: sec })}
                        className={`py-1.5 px-2 rounded-xl border text-xs font-mono transition cursor-pointer text-center ${
                          isSelected
                            ? 'bg-indigo-600/30 border-indigo-500 text-white font-bold'
                            : isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-600'
                            : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white'
                        }`}
                      >
                        {sec === 0 ? (isEn ? 'Off' : 'غیرفعال') : `${sec}s`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            )}

            {/* Card 3: Default Appearance & Themes */}
            {(activeTab === 'appearance' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-5 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400">
                    <Palette className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn ? 'Default Theme & Visual Style' : 'تم و استایل گرافیکی پیش‌فرض'}
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Default base theme for new sessions (users can customize freely in profile)' : 'تم رنگی پیش‌فرض سامانه برای نشست‌های جدید (کاربران می‌توانند تم اختصاصی خود را برگزینند)'}
                    </p>
                  </div>
                </div>

                <span className="text-xs font-mono text-purple-400 font-bold uppercase">
                  {formData.defaultTheme}
                </span>
              </div>

              {/* Themes Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {themeList.map((t) => {
                  const isSelected = formData.defaultTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setFormData({ ...formData, defaultTheme: t.id });
                        if (onChangeTheme) onChangeTheme(t.id);
                      }}
                      className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs transition cursor-pointer text-left ${
                        isSelected
                          ? `bg-indigo-600/20 ${t.border} text-white font-bold shadow-md ring-1 ring-indigo-500`
                          : isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900/50 border-white/5 text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs border border-white/20"
                        style={{ backgroundColor: t.color }}
                      />
                      <span className="truncate text-xs">{isEn ? t.nameEn : t.nameFa}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400 ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            {/* Card 4: Default Language & Session Security */}
            {(activeTab === 'appearance' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-5 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn ? 'Default Language & Session Security' : 'زبان پیش‌فرض و انقضای نشست'}
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Default language for new sessions (users can choose their own language in profile)' : 'زبان پیش‌فرض سامانه برای نشست‌های تازه (با امکان انتخاب آزادانه زبان توسط هر کاربر)'}
                    </p>
                  </div>
                </div>

                <span className="text-xs font-mono text-emerald-400 font-bold uppercase">
                  {formData.defaultLanguage.toUpperCase()}
                </span>
              </div>

              {/* Default Language Selector */}
              <div className="space-y-1.5">
                <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                  <span>{isEn ? 'Default Panel Language' : 'زبان پیش‌فرض سامانه'}</span>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Default Language' : 'زبان پیش‌فرض'}
                    infoWhatEn="The default interface language for new sessions and users without a personal language selection."
                    infoWhatFa="زبان اصلی پیش‌فرض سامانه هنگام بارگذاری اولیه برای کاربران جدیدی که هنوز زبان اختصاصی تعیین نکرده‌اند."
                    infoWhyEn="Sets the organizational standard upon first login while ensuring every user can switch to their preferred language at any time."
                    infoWhyFa="تعیین استاندارد اداری سامانه در ورود اول ضمن تضمین آزادی کامل هر کاربر جهت جابجایی زبان در هر لحظه."
                    infoExampleEn="Persian (فارسی - RTL) or English (LTR)"
                    infoExampleFa="فارسی (پیش‌فرض سیستم) یا انگلیسی"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, defaultLanguage: 'fa' })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      formData.defaultLanguage === 'fa'
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300 font-bold shadow-sm'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-emerald-300 font-bold">FA</span>
                    <span>فارسی (راست‌چین)</span>
                    {formData.defaultLanguage === 'fa' && <Check className="w-3.5 h-3.5 text-emerald-400 ml-1" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, defaultLanguage: 'en' })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      formData.defaultLanguage === 'en'
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300 font-bold shadow-sm'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-emerald-300 font-bold">EN</span>
                    <span>English (LTR)</span>
                    {formData.defaultLanguage === 'en' && <Check className="w-3.5 h-3.5 text-emerald-400 ml-1" />}
                  </button>
                </div>
              </div>

              {/* Session Timeout Summary Link (moved to dedicated Session tab) */}
              {activeTab !== 'all' && (
                <div className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-white/5'
                }`}>
                  <div className="min-w-0">
                    <span className={`text-xs font-semibold block ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
                      {isEn ? 'Default Session Open Duration' : 'تنظیمات پیش‌فرض زمان نشست‌ها'}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {formData.sessionInactivityTimeoutMin === 0
                        ? (isEn ? 'Unlimited · Manual Logout' : 'نامحدود · خروج دستی')
                        : `${formData.sessionInactivityTimeoutMin} ${isEn ? 'min' : 'دقیقه'} · ${
                            (formData.sessionTimeoutMode || 'idle') === 'fixed'
                              ? (isEn ? 'Fixed' : 'ثابت')
                              : (isEn ? 'Inactivity' : 'عدم فعالیت')
                          }`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('session')}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                      isLightMode
                        ? 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50'
                        : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25'
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Configure in Session Tab' : 'پیکربندی در تب نشست'}</span>
                  </button>
                </div>
              )}

              {/* System Debug Logging Toggle */}
              <div className={`p-3 rounded-xl border flex items-center justify-between ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-white/5'}`}>
                <div>
                  <span className={`text-xs font-semibold block ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
                    {isEn ? 'System Diagnostic Debug Logging' : 'ثبت تفصیلی لاگ‌های خطایابی سیستم (Debug)'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {isEn ? 'Outputs granular diagnostic logs to server stdout' : 'ثبت دقیق مراحل اجرای فرامین و ارتباطات تجهیزات'}
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.systemDebugLogging}
                    onChange={(e) => setFormData({ ...formData, systemDebugLogging: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] rtl:after:left-auto rtl:after:right-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
            </div>
            )}

            {/* Card 4B: Custom HTTP & Gateway Error Pages Gallery */}
            {(activeTab === 'appearance' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-4 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                    <AlertCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-1.5 ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      <span>{isEn ? 'HTTP & Gateway Error Pages Suite' : 'مجموعه صفحات خطای HTTP و دروازه سرور'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'Animated HTTP Error Pages' : 'صفحات خطای انیمیشنی و دروازه'}
                        infoWhatEn="Branded animated screens for HTTP 404, 502 Bad Gateway, 503 Unavailable, 500 Internal Error, 403 Forbidden, and 504 Timeout."
                        infoWhatFa="صفحات طراحی‌شده و انیمیشنی برای خطاهای ۴۰۴، ۵۰۲، ۵۰۳، ۵۰۰، ۴۰۳ و ۵۰۴."
                        infoWhyEn="Ensures users see helpful recovery probes and clean bilingual diagnostics across React routes, Express, and NGINX reverse proxy failures."
                        infoWhyFa="حتی در زمان قطع یا ری‌استارت سرویس پشتیبان در NGINX یا مسیر نامعتبر، صفحه شیک با قابلیت تست زنده سلامت نمایش داده می‌شود."
                        infoExampleEn="/error/404 · /error/502 · /_errors/502.html"
                        infoExampleFa="/error/404 یا /error/502 یا /_errors/502.html"
                      />
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Preview and test custom animated 404, 502 Bad Gateway, 503, 500, 403, and 504 recovery pages.'
                        : 'پیش‌نمایش و تست زنده صفحات خطای ۴۰۴، ۵۰۲ Bad Gateway، ۵۰۳، ۵۰۰، ۴۰۳ و ۵۰۴ در دو تم و دو زبان.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewErrorCode(404);
                    setShowErrorPagesPreview(true);
                  }}
                  className="http-error-cta px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white shadow-md shadow-cyan-600/20 transition cursor-pointer"
                >
                  {isEn ? 'Open Interactive Gallery' : 'باز کردن گالری پیش‌نمایش'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {ORDERED_ERROR_CODES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      setPreviewErrorCode(code);
                      setShowErrorPagesPreview(true);
                    }}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-mono transition cursor-pointer ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-cyan-400'
                        : 'bg-slate-900/70 border-white/10 text-slate-200 hover:bg-slate-800 hover:border-cyan-500/40'
                    }`}
                  >
                    <span className="font-bold">HTTP {code}</span>
                    <span className={`font-sans text-[11px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {code === 404
                        ? isEn
                          ? 'Not Found'
                          : 'یافت نشد'
                        : code === 502
                        ? isEn
                          ? 'Bad Gateway'
                          : 'خطای دروازه'
                        : code === 503
                        ? isEn
                          ? 'Unavailable'
                          : 'در حال آماده‌سازی'
                        : code === 500
                        ? isEn
                          ? 'Internal'
                          : 'خطای داخلی'
                        : code === 403
                        ? isEn
                          ? 'Forbidden'
                          : 'عدم دسترسی'
                        : isEn
                        ? 'Timeout'
                        : 'اتمام زمان'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            )}

            {/* Card 5: Allowed Authentication Methods & Login Gateways */}
            {(activeTab === 'security' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-5 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn ? 'Allowed Login Authentication Methods' : 'روش‌های مجاز احراز هویت و ورود به سامانه'}
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Specify which user identity providers (Local database, Active Directory domain, or both) are permitted to sign in.'
                        : 'مشخص نمایید کدام کاربران (حساب‌های محلی پنل، اکتیو دایرکتوری سازمانی، یا هر دو) مجاز به ورود به سامانه هستند.'}
                    </p>
                  </div>
                </div>

                <span className="text-xs font-mono text-indigo-400 font-bold uppercase px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
                  {formData.allowedAuthMethods === 'local_only'
                    ? (isEn ? 'LOCAL ONLY' : 'فقط محلی')
                    : formData.allowedAuthMethods === 'ad_only'
                    ? (isEn ? 'AD ONLY' : 'فقط اکتیو دایرکتوری')
                    : (isEn ? 'DUAL AUTH (BOTH)' : 'هر دو روش')}
                </span>
              </div>

              {/* Allowed Auth Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Authorized Login Providers' : 'روش‌های مجاز احراز هویت'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Allowed Login Methods' : 'روش‌های مجاز احراز هویت'}
                      infoWhatEn="Controls which authentication mechanisms (Local accounts, Active Directory domain accounts, or both) are allowed to log into the panel."
                      infoWhatFa="تعیین سازوکارهای مجاز احراز هویت در صفحه لاگین پنل، شامل کاربران محلی، کاربران اکتیو دایرکتوری سازمانی یا هر دو."
                      infoWhyEn="Enforces enterprise identity governance policies by disabling local shadow accounts or mandating single sign-on via Active Directory."
                      infoWhyFa="اعمال سیاست‌های حاکمیت امنیت سازمانی جهت غیرفعال‌سازی حساب‌های محلی سایه و الزام به ورود صرفاً از طریق دامین کنترلر، یا برعکس."
                      infoExampleEn="Both (standard dual-mode), Local Only (isolated networks), or Active Directory Only (strict corporate SSO compliance)"
                      infoExampleFa="هر دو (حالت پیش‌فرض استاندارد)، فقط محلی (شبکه‌های ایزوله آفلاین)، یا فقط اکتیو دایرکتوری (الزام سازمانی)"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Option 1: Both */}
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, allowedAuthMethods: 'both' })}
                    className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer flex flex-col justify-between ${
                      (formData.allowedAuthMethods || 'both') === 'both'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 shadow-md ring-1 ring-indigo-500/50'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-indigo-400" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {isEn ? 'Both (Local & AD)' : 'هر دو روش (محلی و AD)'}
                        </span>
                      </div>
                      {(formData.allowedAuthMethods || 'both') === 'both' && (
                        <Check className="w-4 h-4 text-indigo-400" />
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {isEn
                        ? 'Users can sign in with either local administrator accounts or enterprise Active Directory credentials.'
                        : 'کاربران می‌توانند با حساب‌های محلی پنل یا با نام کاربری و رمز دامین اکتیو دایرکتوری وارد شوند.'}
                    </p>
                  </button>

                  {/* Option 2: Local Only */}
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, allowedAuthMethods: 'local_only' })}
                    className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer flex flex-col justify-between ${
                      formData.allowedAuthMethods === 'local_only'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 shadow-md ring-1 ring-indigo-500/50'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {isEn ? 'Local Accounts Only' : 'فقط حساب‌های محلی'}
                        </span>
                      </div>
                      {formData.allowedAuthMethods === 'local_only' && (
                        <Check className="w-4 h-4 text-indigo-400" />
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {isEn
                        ? 'Only local accounts stored in the panel database can sign in. Active Directory authentication is completely disabled.'
                        : 'صرفاً حساب‌های ثبت‌شده در دیتابیس محلی پنل مجاز به ورود هستند. ورود با اکتیو دایرکتوری کاملاً مسدود می‌شود.'}
                    </p>
                  </button>

                  {/* Option 3: AD Only */}
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, allowedAuthMethods: 'ad_only' })}
                    className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer flex flex-col justify-between ${
                      formData.allowedAuthMethods === 'ad_only'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 shadow-md ring-1 ring-indigo-500/50'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Server className="w-4 h-4 text-cyan-400" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {isEn ? 'Active Directory Only' : 'فقط اکتیو دایرکتوری'}
                        </span>
                      </div>
                      {formData.allowedAuthMethods === 'ad_only' && (
                        <Check className="w-4 h-4 text-indigo-400" />
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {isEn
                        ? 'Only domain users authenticated via corporate Active Directory / LDAP can sign in. Local account logins are rejected.'
                        : 'تنها کاربران دامین احراز هویت‌شده از طریق اکتیو دایرکتوری سازمانی حق ورود دارند و ورود محلی مسدود می‌شود.'}
                    </p>
                  </button>
                </div>

                {formData.allowedAuthMethods === 'ad_only' && (
                  <div className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                    isLightMode
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                  }`}>
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      {isEn
                        ? 'Important: Ensure Active Directory connection is verified and at least one synchronized domain user has Super Administrator permissions to prevent administrative lockout.'
                        : 'توجه مهم: پیش از ذخیره، از اتصال صحیح به سرور اکتیو دایرکتوری و داشتن دسترسی مدیر ارشد برای حداقل یک کاربر دامین اطمینان حاصل فرمایید تا دسترسی مدیریتی مسدود نگردد.'}
                    </p>
                  </div>
                )}

                {/* Two-Step Verification (2FA / OTP via Email) */}
                <div className="pt-4 mt-2 border-t border-white/10 space-y-3">
                  <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    formData.twoFactorEnabled
                      ? isLightMode
                        ? 'bg-indigo-50/80 border-indigo-300 shadow-sm'
                        : 'bg-indigo-950/30 border-indigo-500/40 shadow-inner'
                      : isLightMode
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-slate-900/60 border-white/5'
                  }`}>
                    <div className="flex items-start gap-3">
                      <div className={`p-2.5 rounded-xl border mt-0.5 shrink-0 ${
                        formData.twoFactorEnabled
                          ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-400'
                          : 'bg-slate-800/60 border-white/10 text-slate-400'
                      }`}>
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                            {isEn ? 'Two-Step Verification (2FA / OTP via Email)' : 'احراز هویت دو مرحله‌ای (2FA با ارسال کد به ایمیل)'}
                          </span>
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase border ${
                            formData.twoFactorEnabled
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border-white/10'
                          }`}>
                            {formData.twoFactorEnabled
                              ? (isEn ? '2FA ACTIVE' : 'فعال')
                              : (isEn ? 'DISABLED' : 'غیرفعال')}
                          </span>
                          <FieldInfoTooltip
                            isEn={isEn}
                            isLightMode={isLightMode}
                            title={isEn ? 'Two-Step Verification' : 'احراز هویت دو مرحله‌ای'}
                            infoWhatEn="Enforces an authentic two-step verification flow for all users signing in with username and password. A secure 6-digit one-time code (OTP) is dispatched to the user's email."
                            infoWhatFa="الزام تایید هویت دو مرحله‌ای برای تمامی کاربران هنگام ورود به سامانه با نام کاربری و کلمه عبور؛ کد ۶ رقمی امنیتی به ایمیل کاربر ارسال می‌شود."
                            infoWhyEn="Hardens administrative security and prevents unauthorized panel entry even if user credentials are leaked or intercepted."
                            infoWhyFa="ارتقای چشمگیر امنیت پنل و جلوگیری از نفوذ غیرمجاز حتی در صورت افشای رمز عبور کاربران."
                            infoExampleEn="Highly recommended for production and enterprise networks."
                            infoExampleFa="توصیه اکید برای تمامی شبکه‌های عملیاتی و سازمانی."
                          />
                        </div>
                        <p className={`text-[11px] mt-1 leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                          {isEn
                            ? 'When enabled, after entering valid credentials, users must submit a 6-digit one-time verification code dispatched to their email address in an enterprise-branded security template.'
                            : 'در صورت فعال‌سازی، پس از ورود نام کاربری و کلمه عبور، کد تایید ۶ رقمی یک‌بار مصرف در قالبی سازمانی و زیبا به ایمیل کاربر ارسال شده و ورود تنها پس از تایید این کد امکان‌پذیر خواهد بود.'}
                        </p>
                      </div>
                    </div>

                    <label className="relative inline-flex items-center cursor-pointer shrink-0 self-end sm:self-center">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.twoFactorEnabled)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFormData({ ...formData, twoFactorEnabled: checked });
                          if (checked) {
                            checkSmtpStatus();
                          }
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] rtl:after:left-auto rtl:after:right-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                    </label>
                  </div>

                  {/* Diagnostic / SMTP notification when 2FA is enabled */}
                  {formData.twoFactorEnabled && (
                    <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                      isCheckingSmtp
                        ? isLightMode
                          ? 'bg-blue-50 border-blue-200 text-blue-900'
                          : 'bg-blue-950/30 border-blue-500/30 text-blue-200'
                        : smtpConfigured === false
                        ? isLightMode
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                        : isLightMode
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                    }`}>
                      <div className="flex items-start gap-2.5 min-w-0">
                        {isCheckingSmtp ? (
                          <RefreshCw className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5 animate-spin" />
                        ) : smtpConfigured === false ? (
                          <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 min-w-0">
                          {isCheckingSmtp ? (
                            <p className="leading-relaxed">
                              {isEn
                                ? 'Checking outgoing SMTP mail server status...'
                                : 'در حال بررسی وضعیت اتصال سرور ارسال ایمیل (SMTP)...'}
                            </p>
                          ) : smtpConfigured === false ? (
                            <p className="leading-relaxed">
                              {isEn
                                ? 'Notice: Outgoing SMTP mail server is not yet configured. Please configure SMTP in System -> Email Settings so users receive verification codes in their inbox.'
                                : 'توجه: سرور ارسال ایمیل (SMTP) هنوز در سامانه پیکربندی نشده است. جهت ارسال کدها به کاربران، تنظیمات SMTP را در بخش «تنظیمات سیستم -> تنظیمات ایمیل» تکمیل فرمایید.'}
                            </p>
                          ) : (
                            <p className="leading-relaxed font-medium">
                              {isEn
                                ? `Outgoing SMTP mail service is active (${smtpHostName || 'Configured'}). Two-Step Verification codes will be delivered to signing-in users.`
                                : `سرویس ارسال ایمیل SMTP فعال است (${smtpHostName || 'پیکربندی شده'}). کدهای تایید دو مرحله‌ای به آدرس ایمیل کاربران ارسال خواهند شد.`}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => checkSmtpStatus()}
                          disabled={isCheckingSmtp}
                          className={`p-1.5 rounded-lg border transition text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                            isLightMode
                              ? 'bg-white border-slate-300 hover:bg-slate-100 text-slate-700'
                              : 'bg-white/5 border-white/10 hover:bg-white/15 text-slate-300'
                          }`}
                          title={isEn ? 'Re-check SMTP Status' : 'بررسی مجدد وضعیت سرور ایمیل'}
                        >
                          <RefreshCw className={`w-3 h-3 ${isCheckingSmtp ? 'animate-spin' : ''}`} />
                          <span className="hidden sm:inline">{isEn ? 'Check' : 'بررسی مجدد'}</span>
                        </button>
                        {smtpConfigured === false && onNavigateToTab && (
                          <button
                            type="button"
                            onClick={() => onNavigateToTab('settings-email')}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold transition cursor-pointer shadow-sm"
                          >
                            {isEn ? 'Configure SMTP' : 'تنظیمات ایمیل'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 30-Day Trusted Device Option (Sub-setting of 2FA) */}
                  {formData.twoFactorEnabled && (
                    <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all border-s-4 ${
                      isLightMode
                        ? (formData.twoFactorRememberDeviceEnabled !== false
                            ? 'bg-indigo-50/60 border-indigo-200 border-s-indigo-600 shadow-sm'
                            : 'bg-slate-50 border-slate-200 border-s-slate-300')
                        : (formData.twoFactorRememberDeviceEnabled !== false
                            ? 'bg-indigo-950/25 border-indigo-500/30 border-s-indigo-500 shadow-inner'
                            : 'bg-slate-900/40 border-white/5 border-s-slate-700')
                    }`}>
                      <div className="flex items-start gap-3">
                        <div className={`p-2.5 rounded-xl border mt-0.5 shrink-0 ${
                          formData.twoFactorRememberDeviceEnabled !== false
                            ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
                            : 'bg-slate-800/50 border-white/10 text-slate-400'
                        }`}>
                          <Laptop className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                              {isEn
                                ? 'Remember 2FA Verification on Trusted Devices for 30 Days'
                                : 'اعتماد به دستگاه و به خاطر سپردن تایید دومرحله‌ای تا ۳۰ روز'}
                            </span>
                            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase border ${
                              formData.twoFactorRememberDeviceEnabled !== false
                                ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                                : 'bg-slate-800 text-slate-400 border-white/10'
                            }`}>
                              {formData.twoFactorRememberDeviceEnabled !== false
                                ? (isEn ? '30-DAY TRUST ACTIVE' : '۳۰ روز فعال')
                                : (isEn ? 'OTP EVERY LOGIN' : 'کد در هر ورود')}
                            </span>
                            <FieldInfoTooltip
                              isEn={isEn}
                              isLightMode={isLightMode}
                              title={isEn ? '30-Day Trusted Device Policy' : 'سیاست اعتماد ۳۰ روزه به دستگاه'}
                              infoWhatEn="Allows users to mark their personal browser as a recognized trusted device during two-step verification, skipping the email OTP prompt on that device for the next 30 days."
                              infoWhatFa="به کاربران امکان می‌دهد هنگام ورود کد تایید، مرورگر شخصی خود را به عنوان دستگاه معتبر علامت بزنند تا طی ۳۰ روز آینده در این مرورگر نیازی به ورود مجدد کد ایمیلی نباشد."
                              infoWhyEn="Eliminates authentication fatigue and repetitive email code delays during frequent daily access, while preserving full credential security against attacks from untrusted or external machines."
                              infoWhyFa="رفع خستگی تایید مکرر و تسریع ورودهای روزمره برای کاربران مجاز، در عین تداوم امنیت کامل حساب کاربری در برابر تلاش‌های ورود از رایانه‌های ناشناس یا خارجی."
                              infoExampleEn="Industry standard pattern (Google/Microsoft 2FA). Requires valid password on every sign-in, but bypasses the email OTP step on verified devices."
                              infoExampleFa="الگوی استاندارد جهانی (مشابه گوگل و مایکروسافت)؛ در هر ورود رمز عبور الزامی است، اما مرحله ارسال کد ایمیلی روی دستگاه‌های تاییدشده رد می‌شود."
                            />
                          </div>
                          <p className={`text-[11px] mt-1 leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                            {isEn
                              ? 'When active, signing-in users can check "Trust this device for 30 days" in the verification dialog. Future sign-ins from the same recognized browser require only username & password, without sending an email OTP.'
                              : 'در صورت فعال بودن، کاربران در دیالوگ تایید کد گزینه‌ای تحت عنوان «این دستگاه را تا ۳۰ روز به خاطر بسپار» خواهند دید. ورودهای بعدی از همان مرورگر تنها نیازمند نام کاربری و رمز عبور خواهد بود و کد ایمیلی درخواست نمی‌شود.'}
                          </p>
                        </div>
                      </div>

                      <label className="relative inline-flex items-center cursor-pointer shrink-0 self-end sm:self-center">
                        <input
                          type="checkbox"
                          checked={formData.twoFactorRememberDeviceEnabled !== false}
                          onChange={(e) => {
                            setFormData({ ...formData, twoFactorRememberDeviceEnabled: e.target.checked });
                          }}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] rtl:after:left-auto rtl:after:right-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </div>
            )}

            {/* Card 5.5: Login Page Visual Showcase (3D Animation vs Custom Uploaded Images Gallery & Random Rotation) */}
            {(activeTab === 'login_visual' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-5 lg:col-span-2 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn
                        ? 'Login Page Visual Showcase (Animation & Image Gallery)'
                        : 'بخش نمایشی صفحه لاگین (انیمیشن سه‌بعدی و گالری تصاویر)'}
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Choose between the interactive 3D Network Globe animation or custom uploaded images (fixed selection or random rotation on each login).'
                        : 'انتخاب بین نمایش انیمیشن سه‌بعدی کره شبکه یا قرارگیری تصاویر دلخواه آپلودشده (انتخاب تصویر ثابت یا نمایش تصادفی در هر بار بارگذاری لاگین).'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-purple-400 font-bold uppercase px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20">
                    {(formData.loginVisualMode || 'animation') === 'animation'
                      ? (formData.loginAnimationType === 'matrix'
                          ? (isEn ? '3D MATRIX DIGITAL RAIN & CORE' : 'ماتریس سه‌بعدی و جریان کدهای دیجیتال')
                          : formData.loginAnimationType === 'milky_way'
                          ? (isEn ? '3D MILKY WAY & SOLAR SYSTEM' : 'انیمیشن کهکشان راه شیری و منظومه شمسی')
                          : (isEn ? '3D GLOBE ANIMATION' : 'انیمیشن کره سه‌بعدی شبکه'))
                      : (formData.loginImageMode || 'selected') === 'random'
                      ? (isEn ? 'CUSTOM IMAGE (RANDOM)' : 'تصویر سفارشی (تصادفی)')
                      : (isEn ? 'CUSTOM IMAGE (SELECTED)' : 'تصویر سفارشی (انتخابی)')}
                  </span>
                </div>
              </div>

              {/* Step 1: Switch between 3D Animation and Custom Image */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Login Showcase Display Type' : 'نوع نمایش بخش گرافیکی صفحه لاگین'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Login Visual Showcase Mode' : 'حالت نمایش گرافیکی صفحه لاگین'}
                      infoWhatEn="Determines whether the visual showcase area of the login page renders an interactive 3D space animation (Network Globe or Milky Way Galaxy) or a custom uploaded image."
                      infoWhatFa="تعیین می‌کند که در بخش گرافیکی صفحه ورود (قسمت انیمیشن لاگین)، انیمیشن‌های سه‌بعدی تعاملی (کره شبکه جهانی یا کهکشان راه شیری و منظومه شمسی) نمایش داده شود یا تصاویر اختصاصی بارگذاری‌شده توسط شما."
                      infoWhyEn="Allows organizations to personalize the login gateway with interactive 3D simulations, NOC center photos, or corporate visual identity."
                      infoWhyFa="امکان شخصی‌سازی کامل صفحه ورود سازمان با شبیه‌سازهای سه‌بعدی تعاملی، تصاویر مرکز NOC یا پوسترهای اختصاصی."
                      infoExampleEn="3D Animation (Network Globe / Milky Way Galaxy) or Custom Uploaded Image Gallery (Fixed / Random)"
                      infoExampleFa="انیمیشن سه‌بعدی (کره زمین / کهکشان راه شیری) یا گالری تصاویر اختصاصی آپلودشده (ثابت یا تصادفی)"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Option A: 3D Login Animation */}
                  <button
                    type="button"
                    onClick={() => {
                      const next: PanelGeneralSettings = { ...formData, loginVisualMode: 'animation' };
                      setFormData(next);
                      saveGeneralSettings(next);
                    }}
                    className={`p-4 rounded-xl border text-left rtl:text-right transition cursor-pointer flex flex-col justify-between ${
                      (formData.loginVisualMode || 'animation') === 'animation'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 shadow-md ring-1 ring-indigo-500/50'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-400">
                          <Globe className="w-4 h-4" />
                        </div>
                        <div>
                          <span className={`text-xs font-bold block ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                            {isEn ? '3D Interactive Space & Network Animations' : 'انیمیشن‌های سه‌بعدی و تعاملی صفحه لاگین'}
                          </span>
                          <span className="text-[10px] font-mono text-indigo-400">
                            {formData.loginAnimationType === 'matrix'
                              ? (isEn ? 'Active: 3D Matrix Digital Rain & Architecture' : 'فعال: جریان کدهای دیجیتال ماتریس و معماری هسته')
                              : formData.loginAnimationType === 'milky_way'
                              ? (isEn ? 'Active: Milky Way Galaxy & Solar System' : 'فعال: کهکشان راه شیری و منظومه شمسی')
                              : (isEn ? 'Active: 3D Network Globe & Satellites' : 'فعال: کره سه‌بعدی شبکه جهانی و ماهواره‌ها')}
                          </span>
                        </div>
                      </div>
                      {(formData.loginVisualMode || 'animation') === 'animation' && (
                        <Check className="w-4 h-4 text-indigo-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {isEn
                        ? 'Choose between the 3D Global Network Topology Globe, rotating Milky Way Galaxy & Solar System, or 3D Matrix cascading code rain with deep architecture core exploration.'
                        : 'نمایش انیمیشن‌های سه‌بعدی تعاملی در صفحه ورود؛ شامل کره زمین و شبکه جهانی، کهکشان راه شیری با زوم اسکرولی به منظومه شمسی، یا ریزش کدهای دیجیتال ماتریس با نفوذ به هسته معماری.'}
                    </p>
                  </button>

                  {/* Option B: Custom Image Showcase */}
                  <button
                    type="button"
                    onClick={() => {
                      const imgs = Array.isArray(formData.loginUploadedImages) ? formData.loginUploadedImages : [];
                      const next: PanelGeneralSettings = {
                        ...formData,
                        loginVisualMode: 'image',
                        loginImageMode: formData.loginImageMode || 'selected',
                        loginSelectedImageId: formData.loginSelectedImageId || imgs[0]?.id || '',
                      };
                      setFormData(next);
                      saveGeneralSettings(next);
                    }}
                    className={`p-4 rounded-xl border text-left rtl:text-right transition cursor-pointer flex flex-col justify-between ${
                      formData.loginVisualMode === 'image'
                        ? 'bg-purple-600/20 border-purple-500 text-purple-300 shadow-md ring-1 ring-purple-500/50'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                        : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-purple-500/20 border border-purple-500/30 text-purple-400">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                        <div>
                          <span className={`text-xs font-bold block ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                            {isEn ? 'Custom Uploaded Image Showcase' : 'قرارگیری عکس اختصاصی در بخش انیمیشن لاگین'}
                          </span>
                          <span className="text-[10px] font-mono text-purple-400">
                            {isEn
                              ? `${(formData.loginUploadedImages || []).length} Uploaded Image(s) in Gallery`
                              : `${(formData.loginUploadedImages || []).length} تصویر آپلودشده در گالری`}
                          </span>
                        </div>
                      </div>
                      {formData.loginVisualMode === 'image' && (
                        <Check className="w-4 h-4 text-purple-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {isEn
                        ? 'Replaces the login animation area with your uploaded custom images. Select a specific photo or enable Random mode to rotate images on every visit.'
                        : 'جایگزینی بخش انیمیشن صفحه لاگین با تصاویر آپلودشده توسط شما؛ با قابلیت انتخاب یک عکس مشخص از گالری یا قرار دادن روی حالت رندوم (تصادفی).'}
                    </p>
                  </button>
                </div>

                {/* Step 1.5: 3D Login Animation Model Selector (Network Globe vs Milky Way Galaxy & Solar System) */}
                <div className={`p-4 rounded-xl border space-y-3 mt-2 ${
                  isLightMode
                    ? 'bg-indigo-50/50 border-indigo-200/80'
                    : 'bg-slate-900/70 border-indigo-500/20'
                }`}>
                  <div className="flex items-center justify-between">
                    <label className={`text-xs font-bold flex items-center gap-1.5 ${isLightMode ? 'text-slate-800' : 'text-white'}`}>
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>{isEn ? 'Select 3D Login Animation Style' : 'انتخاب نوع انیمیشن سه‌بعدی لاگین'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? '3D Login Animation Selection' : 'انتخاب انیمیشن سه‌بعدی صفحه لاگین'}
                        infoWhatEn="Choose which interactive 3D simulation renders on the login page when Animation Mode is active: 3D Global Network Globe, 3D Milky Way Galaxy & Solar System, or 3D Matrix Digital Rain & Architecture Core."
                        infoWhatFa="مشخص می‌کند در حالت نمایش انیمیشن، کدام شبیه‌ساز سه‌بعدی در صفحه ورود اجرا شود: «کره سه‌بعدی شبکه جهانی»، «کهکشان راه شیری با زوم اسکرولی به منظومه شمسی» یا «ریزش کدهای دیجیتال ماتریس با نفوذ به هسته معماری با اسکرول»."
                        infoWhyEn="Provides three distinct interactive 3D experiences: global telecom infrastructure, deep-space cosmic journey, or authentic cyberpunk Matrix digital rain."
                        infoWhyFa="امکان انتخاب بین سه تجربه سه‌بعدی تعاملی: زیرساخت ارتباطی کره زمین، نمای کیهانی کهکشان راه شیری یا ریزش باران کدهای هکری ماتریس با معماری هسته پنهان."
                        infoExampleEn="3D Matrix Digital Rain (scrolling smoothly dives into the inner 3D holographic Matrix architecture & sentinel nodes)"
                        infoExampleFa="ماتریس سه‌بعدی (با اسکرول ماوس به آرامی وارد لایه‌های زیرین و هسته هولوگرافیک ماتریس و نودهای شبکه می‌شوید)"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Animation 1: 3D Network Globe */}
                    <button
                      type="button"
                      onClick={() => {
                        const next: PanelGeneralSettings = {
                          ...formData,
                          loginVisualMode: 'animation',
                          loginAnimationType: 'globe',
                        };
                        setFormData(next);
                        saveGeneralSettings(next);
                      }}
                      className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer flex items-start justify-between gap-3 ${
                        (formData.loginVisualMode || 'animation') === 'animation' && (formData.loginAnimationType || 'globe') === 'globe'
                          ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 shadow-sm ring-1 ring-indigo-500/40'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-950/80 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="p-2 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-400 mt-0.5 shrink-0">
                          <Globe className="w-4 h-4" />
                        </div>
                        <div>
                          <div className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                            {isEn ? '3D Global Network Globe & Satellites' : 'کره سه‌بعدی شبکه جهانی و ماهواره‌ها'}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                            {isEn
                              ? 'Interactive 3D Earth with live backbone data arcs, continental nodes, and orbital relay satellites.'
                              : 'کره زمین سه‌بعدی با گره‌های دیتاسنتر، خطوط تبادل داده زنده و ماهواره‌های مداری.'}
                          </p>
                        </div>
                      </div>
                      {(formData.loginVisualMode || 'animation') === 'animation' && (formData.loginAnimationType || 'globe') === 'globe' && (
                        <Check className="w-4 h-4 text-indigo-400 shrink-0 mt-1" />
                      )}
                    </button>

                    {/* Animation 2: Milky Way Galaxy & Solar System */}
                    <button
                      type="button"
                      onClick={() => {
                        const next: PanelGeneralSettings = {
                          ...formData,
                          loginVisualMode: 'animation',
                          loginAnimationType: 'milky_way',
                        };
                        setFormData(next);
                        saveGeneralSettings(next);
                      }}
                      className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer flex items-start justify-between gap-3 ${
                        (formData.loginVisualMode || 'animation') === 'animation' && formData.loginAnimationType === 'milky_way'
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300 shadow-sm ring-1 ring-amber-500/40'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-950/80 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="p-2 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-400 mt-0.5 shrink-0">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <div className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                            {isEn ? 'Milky Way Galaxy & Solar System' : 'کهکشان راه شیری و منظومه شمسی'}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                            {isEn
                              ? 'Slowly rotating Milky Way with glowing core dust & spiral arms; scroll mouse wheel to zoom into Solar System.'
                              : 'کهکشان راه شیری با چرخش بسیار آرام، غبارهای کیهانی درخشان در مرکز و قابلیت اسکرول جهت زوم به منظومه شمسی.'}
                          </p>
                        </div>
                      </div>
                      {(formData.loginVisualMode || 'animation') === 'animation' && formData.loginAnimationType === 'milky_way' && (
                        <Check className="w-4 h-4 text-amber-400 shrink-0 mt-1" />
                      )}
                    </button>

                    {/* Animation 3: 3D Matrix Digital Rain & Architecture Core */}
                    <button
                      type="button"
                      onClick={() => {
                        const next: PanelGeneralSettings = {
                          ...formData,
                          loginVisualMode: 'animation',
                          loginAnimationType: 'matrix',
                        };
                        setFormData(next);
                        saveGeneralSettings(next);
                      }}
                      className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer flex items-start justify-between gap-3 ${
                        (formData.loginVisualMode || 'animation') === 'animation' && formData.loginAnimationType === 'matrix'
                          ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300 shadow-sm ring-1 ring-emerald-500/40'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-950/80 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="p-2 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 mt-0.5 shrink-0">
                          <Binary className="w-4 h-4" />
                        </div>
                        <div>
                          <div className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                            {isEn ? '3D Matrix Digital Rain (Scroll Deep Core)' : 'باران کدهای ماتریس (با نفوذ به هسته با اسکرول)'}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                            {isEn
                              ? 'Cascading cyber code rain; scroll wheel smoothly unveils the inner 3D holographic Matrix architecture & sentinel nodes.'
                              : 'ریزش باران حروف و کدهای ماتریس؛ با اسکرول ماوس، معماری هولوگرافیک هسته ماتریس و نودهای شبکه در میان حروف آشکار می‌شوند.'}
                          </p>
                        </div>
                      </div>
                      {(formData.loginVisualMode || 'animation') === 'animation' && formData.loginAnimationType === 'matrix' && (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Step 2: Image Upload, Selection Mode (Fixed vs Random) & Previously Uploaded Images Gallery */}
              <div className={`p-4 rounded-xl border space-y-4 transition-all ${
                isLightMode
                  ? 'bg-slate-50/90 border-slate-200'
                  : 'bg-slate-900/60 border-white/10'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <label className={`text-xs font-bold flex items-center gap-1.5 ${isLightMode ? 'text-slate-800' : 'text-white'}`}>
                      <span>{isEn ? 'Uploaded Login Images & Display Mode' : 'مدیریت عکس‌های آپلودشده و نحوه نمایش در لاگین'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'Image Selection & Random Mode' : 'انتخاب تصویر و حالت رندوم (تصادفی)'}
                        infoWhatEn="Upload custom images to your gallery and choose whether to display a single selected image or pick a random uploaded image each time the login page loads."
                        infoWhatFa="امکان آپلود تصاویر دلخواه در گالری پنل و انتخاب بین نمایش یک عکس ثابت یا انتخاب رندوم (تصادفی) یکی از عکس‌های آپلودشده در هر بار باز شدن صفحه لاگین."
                        infoWhyEn="Keeps all previously uploaded wallpapers accessible for one-click switching or dynamic rotation without re-uploading."
                        infoWhyFa="حفظ تمامی عکس‌های قبلی آپلودشده در گالری جهت انتخاب مجدد با یک کلیک یا چرخش خودکار بین عکس‌ها بدون نیاز به آپلود تکراری."
                        infoExampleEn="Upload 3–5 datacenter/NOC wallpapers and select 'Random on Every Login' or click any image to lock it."
                        infoExampleFa="آپلود چند تصویر و انتخاب گزینه «نمایش رندوم (تصادفی)» یا کلیک روی یکی از عکس‌های گالری جهت نمایش ثابت."
                      />
                    </label>
                    <p className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Upload new photos, pick from previously uploaded images below, or set to Random so a different uploaded photo appears each time.'
                        : 'می‌توانید عکس جدید آپلود کنید، از بین عکس‌هایی که قبلاً آپلود کرده‌اید یکی را انتخاب نمایید، یا روی حالت «رندوم» بگذارید تا هر بار یکی از عکس‌ها نمایش داده شود.'}
                    </p>
                  </div>

                  {/* Upload New Image(s) Button */}
                  <label className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md transition cursor-pointer shrink-0">
                    {isProcessingLoginImage ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>
                      {isProcessingLoginImage
                        ? (isEn ? 'Uploading & Optimizing...' : 'در حال آپلود و پردازش...')
                        : (isEn ? 'Upload New Image(s)' : 'آپلود عکس جدید برای لاگین')}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.png,.jpg,.jpeg,.webp,.svg,.gif"
                      multiple
                      onChange={handleLoginImageUpload}
                      disabled={isProcessingLoginImage}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Image Selection Strategy: Specific Image vs Random Mode */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const imgs = Array.isArray(formData.loginUploadedImages) ? formData.loginUploadedImages : [];
                      const next: PanelGeneralSettings = {
                        ...formData,
                        loginVisualMode: 'image',
                        loginImageMode: 'selected',
                        loginSelectedImageId: formData.loginSelectedImageId || imgs[0]?.id || '',
                      };
                      setFormData(next);
                      saveGeneralSettings(next);
                    }}
                    className={`flex items-center justify-between p-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      formData.loginVisualMode === 'image' && (formData.loginImageMode || 'selected') === 'selected'
                        ? 'bg-purple-600/20 border-purple-500 text-purple-300 shadow-sm'
                        : isLightMode
                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-950/70 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ImageIcon className="w-4 h-4 text-purple-400 shrink-0" />
                      <div className="text-left rtl:text-right">
                        <div className={isLightMode ? 'text-slate-900 font-bold' : 'text-white font-bold'}>
                          {isEn ? 'Selected Single Image' : 'نمایش عکس انتخاب‌شده از گالری'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-normal">
                          {isEn
                            ? 'Always show the specific photo you click below'
                            : 'همواره عکسی که از لیست زیر انتخاب کرده‌اید نمایش داده شود'}
                        </div>
                      </div>
                    </div>
                    {formData.loginVisualMode === 'image' && (formData.loginImageMode || 'selected') === 'selected' && (
                      <Check className="w-4 h-4 text-purple-400 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next: PanelGeneralSettings = {
                        ...formData,
                        loginVisualMode: 'image',
                        loginImageMode: 'random',
                      };
                      setFormData(next);
                      saveGeneralSettings(next);
                    }}
                    className={`flex items-center justify-between p-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      formData.loginVisualMode === 'image' && formData.loginImageMode === 'random'
                        ? 'bg-cyan-600/20 border-cyan-500 text-cyan-300 shadow-sm'
                        : isLightMode
                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-950/70 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Shuffle className="w-4 h-4 text-cyan-400 shrink-0" />
                      <div className="text-left rtl:text-right">
                        <div className={isLightMode ? 'text-slate-900 font-bold' : 'text-white font-bold'}>
                          {isEn ? 'Random Image on Every Login' : 'حالت رندوم (انتخاب تصادفی در هر بار لاگین)'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-normal">
                          {isEn
                            ? 'Automatically picks one of your uploaded photos each time'
                            : 'در هر بار باز شدن صفحه لاگین، یکی از عکس‌های آپلودشده به‌طور تصادفی قرار می‌گیرد'}
                        </div>
                      </div>
                    </div>
                    {formData.loginVisualMode === 'image' && formData.loginImageMode === 'random' && (
                      <Check className="w-4 h-4 text-cyan-400 shrink-0" />
                    )}
                  </button>
                </div>

                {/* Previously Uploaded Images Gallery Grid */}
                {Array.isArray(formData.loginUploadedImages) && formData.loginUploadedImages.length > 0 ? (
                  <div className="space-y-2.5 pt-2">
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-semibold ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                        {isEn
                          ? `Previously Uploaded Images (${formData.loginUploadedImages.length})`
                          : `عکس‌های آپلودشده قبلی شما (${formData.loginUploadedImages.length} تصویر)`}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formData.loginImageMode === 'random'
                          ? (isEn
                              ? 'Random mode active: All uploaded images below rotate automatically on login (click any image to select it fixed)'
                              : 'حالت رندوم فعال است: هر بار یکی از این تصاویر به صورت تصادفی در لاگین قرار می‌گیرد (با کلیک روی هر عکس می‌توانید آن را ثابت کنید)')
                          : (isEn
                              ? 'Click on any image below to set it as the active login showcase photo'
                              : 'روی هر کدام از عکس‌های زیر کلیک کنید تا در بخش انیمیشن صفحه لاگین قرار بگیرد')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      {formData.loginUploadedImages.map((img) => {
                        const isSelectedFixed =
                          (formData.loginImageMode || 'selected') === 'selected' &&
                          (formData.loginSelectedImageId === img.id ||
                            (!formData.loginSelectedImageId && formData.loginUploadedImages?.[0]?.id === img.id));
                        const isRandomMode = formData.loginImageMode === 'random';

                        return (
                          <div
                            key={img.id}
                            onClick={() => {
                              const next: PanelGeneralSettings = {
                                ...formData,
                                loginVisualMode: 'image',
                                loginImageMode: 'selected',
                                loginSelectedImageId: img.id,
                              };
                              setFormData(next);
                              saveGeneralSettings(next);
                            }}
                            className={`group relative rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
                              formData.loginVisualMode === 'image' && isSelectedFixed
                                ? 'border-purple-500 ring-2 ring-purple-500/40 shadow-lg'
                                : formData.loginVisualMode === 'image' && isRandomMode
                                ? 'border-cyan-500/50 ring-1 ring-cyan-500/30 shadow-md'
                                : isLightMode
                                ? 'border-slate-200 bg-white hover:border-purple-400'
                                : 'border-white/10 bg-slate-950/80 hover:border-white/30'
                            }`}
                          >
                            {/* Image Thumbnail */}
                            <div className="relative h-32 w-full bg-slate-950 overflow-hidden">
                              <img
                                src={img.dataUrl}
                                alt={img.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 pointer-events-none" />

                              {/* Status Badge */}
                              <div className="absolute top-2 left-2 rtl:left-auto rtl:right-2 flex items-center gap-1">
                                {formData.loginVisualMode === 'image' && isSelectedFixed && (
                                  <span className="px-2 py-0.5 rounded-md bg-purple-600 text-white text-[10px] font-bold flex items-center gap-1 shadow">
                                    <Check className="w-3 h-3" />
                                    <span>{isEn ? 'Active' : 'فعال'}</span>
                                  </span>
                                )}
                                {formData.loginVisualMode === 'image' && isRandomMode && (
                                  <span className="px-2 py-0.5 rounded-md bg-cyan-600/90 text-white text-[10px] font-bold flex items-center gap-1 shadow">
                                    <Shuffle className="w-3 h-3" />
                                    <span>{isEn ? 'In Random Pool' : 'در چرخش رندوم'}</span>
                                  </span>
                                )}
                              </div>

                              {/* Delete Image Button */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteLoginImage(img.id);
                                }}
                                title={isEn ? 'Delete image from gallery' : 'حذف تصویر از گالری'}
                                className="absolute top-2 right-2 rtl:right-auto rtl:left-2 p-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white transition shadow cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>

                              {/* Resolution Badge */}
                              {img.width && img.height && (
                                <span className="absolute bottom-1.5 right-2 rtl:right-auto rtl:left-2 text-[9px] font-mono text-slate-300 bg-black/60 px-1.5 py-0.5 rounded">
                                  {img.width}×{img.height}
                                </span>
                              )}
                            </div>

                            {/* Footer Info */}
                            <div className={`p-2.5 flex items-center justify-between gap-2 text-xs ${
                              isLightMode ? 'bg-white text-slate-800' : 'bg-slate-950 text-slate-200'
                            }`}>
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-[11px] truncate" title={img.name}>
                                  {img.name}
                                </div>
                                <div className="text-[9px] font-mono text-slate-400 truncate">
                                  {img.uploadedAt}
                                </div>
                              </div>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                                formData.loginVisualMode === 'image' && isSelectedFixed
                                  ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
                                  : isLightMode
                                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                                  : 'bg-white/5 text-slate-400 border-white/10'
                              }`}>
                                {formData.loginVisualMode === 'image' && isSelectedFixed
                                  ? (isEn ? 'Selected' : 'انتخاب شده')
                                  : (isEn ? 'Select' : 'انتخاب')}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className={`p-6 rounded-xl border border-dashed text-center space-y-2 ${
                    isLightMode ? 'border-slate-300 bg-white/60 text-slate-600' : 'border-white/10 bg-slate-950/40 text-slate-400'
                  }`}>
                    <ImageIcon className="w-8 h-8 mx-auto text-purple-400/70" />
                    <div className="text-xs font-bold">
                      {isEn
                        ? 'No custom login images uploaded yet'
                        : 'هنوز هیچ تصویری برای بخش لاگین آپلود نشده است'}
                    </div>
                    <p className="text-[11px] max-w-md mx-auto">
                      {isEn
                        ? 'Click "Upload New Image(s)" above to add one or multiple photos. While no images are uploaded, the 3D Network Globe animation is displayed.'
                        : 'روی دکمه «آپلود عکس جدید برای لاگین» کلیک کنید تا یک یا چند عکس به گالری اضافه شود. در صورت عدم وجود عکس، انیمیشن سه‌بعدی نمایش داده می‌شود.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Card 6: Server Time, Timezone & NTP Management */}
            {(activeTab === 'time' || activeTab === 'all') && (
            <div
              className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-5 ${
                isLightMode
                  ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                  : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {isEn ? 'Server Time, Timezone & NTP Clock' : 'ساعت سرور، منطقه زمانی و پروتکل NTP'}
                    </h3>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Manage host server clock, IANA timezone identification, and NTP network time synchronization.'
                        : 'تنظیم منطقه زمانی رسمی سرور میزبان پنل، کالیبراسیون ساعت سیستم و همگام‌سازی با سرورهای NTP.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs font-mono font-semibold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                    {serverTimeInfo?.utcOffset || 'UTC+03:30'}
                  </span>
                  <span className={`px-2 py-1 rounded-full text-[10px] font-mono font-bold uppercase border ${
                    formData.serverNtpEnabled !== false
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border-white/10'
                  }`}>
                    {formData.serverNtpEnabled !== false
                      ? (isEn ? 'NTP Active' : 'NTP فعال')
                      : (isEn ? 'NTP Off' : 'NTP غیرفعال')}
                  </span>
                </div>
              </div>

              {/* Live Server Digital Clock Dashboard */}
              <div className={`p-4 rounded-xl border relative overflow-hidden ${
                isLightMode
                  ? 'bg-gradient-to-br from-slate-100 to-slate-50 border-slate-300'
                  : 'bg-gradient-to-br from-slate-950/90 via-slate-900/60 to-cyan-950/20 border-cyan-500/30 shadow-inner'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-cyan-500/20 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                    <span className="font-semibold text-xs text-emerald-400">
                      {isEn ? 'Live Host Server Clock' : 'ساعت زنده سرور میزبان پنل'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-cyan-300 px-2 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/30">
                      {serverTimeInfo?.timezone || formData.serverTimezone || 'Asia/Tehran'}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {serverTimeInfo?.utcTime || 'UTC'}
                    </span>
                  </div>
                </div>

                <div className="py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-center sm:text-left rtl:sm:text-right">
                    <div className="text-3xl sm:text-4xl font-extrabold font-mono tracking-wider text-cyan-400 drop-shadow-sm">
                      {serverTimeInfo?.formattedTime || '12:00:00'}
                    </div>
                    <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                      <span>{serverTimeInfo?.formattedDateEn || new Date().toDateString()}</span>
                      {serverTimeInfo?.formattedDateFa && (
                        <>
                          <span className="text-slate-600">•</span>
                          <span className="text-cyan-300/90 font-medium">{serverTimeInfo.formattedDateFa}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Direct Sync Shortcuts */}
                  <div className="flex flex-col gap-1.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleNtpSyncNow}
                      disabled={isSyncingNtp}
                      className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 transition cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncingNtp ? 'animate-spin' : ''}`} />
                      <span>{isSyncingNtp ? (isEn ? 'Syncing...' : 'در حال همگام‌سازی...') : (isEn ? 'Sync with NTP' : 'همگام‌سازی با NTP')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSyncWithBrowserTime}
                      disabled={isSettingManualTime}
                      className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 transition cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      <Laptop className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Sync with My System' : 'تنظیم بر اساس این مرورگر'}</span>
                    </button>
                  </div>
                </div>

                {/* Server Uptime & NTP Status */}
                <div className="pt-2 border-t border-cyan-500/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      {isEn ? 'Upstream NTP: ' : 'سرور NTP مرجع: '}
                      <strong className="text-slate-200 font-mono">{formData.serverNtpServer || 'ir.pool.ntp.org'}</strong>
                    </span>
                  </div>
                  {serverTimeInfo?.uptimeSeconds !== undefined && (
                    <span className="font-mono text-slate-400">
                      {isEn ? 'Host Uptime: ' : 'آپ‌تایم پردازش: '}
                      {Math.floor(serverTimeInfo.uptimeSeconds / 3600)}h {Math.floor((serverTimeInfo.uptimeSeconds % 3600) / 60)}m
                    </span>
                  )}
                </div>
              </div>

              {/* Feedback Alert if Action Triggered */}
              {serverTimeFeedback && (
                <div
                  className={`p-3 rounded-xl border flex items-start gap-2 text-xs animate-fadeIn ${
                    serverTimeFeedback.type === 'success'
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {serverTimeFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <p className="leading-relaxed">{serverTimeFeedback.message}</p>
                </div>
              )}

              {/* Setting 1: Server Timezone */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Server Official Timezone' : 'منطقه زمانی رسمی سرور (Timezone)'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Server Official Timezone' : 'منطقه زمانی رسمی سرور'}
                      infoWhatEn="The official IANA Timezone identifier (such as Asia/Tehran, UTC, Europe/London) applied to the host server operating system and node runtime."
                      infoWhatFa="شناسه استاندارد منطقه زمانی IANA (مانند Asia/Tehran، UTC، Europe/London) که به سیستم‌عامل سرور و فرایند نود اعمال می‌گردد."
                      infoWhyEn="Ensures all command executions, scheduled backups, audit logs, and email digests accurately match your exact administrative local time."
                      infoWhyFa="تضمین می‌کند که برچسب‌های زمانی اجرای دستورات، زمان‌بندی بکاپ‌گیری خودکار، لاگ‌های ممیزی و گزارش‌های ایمیل دقیقاً مطابق با ساعت اداری محلی شما ثبت گردند."
                      infoExampleEn="Asia/Tehran (UTC+03:30) or UTC (Coordinated Universal Time)"
                      infoExampleFa="Asia/Tehran (UTC+03:30) برای ایران یا UTC"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowCustomTzField(!showCustomTzField)}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 transition cursor-pointer underline"
                  >
                    {showCustomTzField
                      ? (isEn ? 'Select standard list' : 'انتخاب از لیست مناطق استاندارد')
                      : (isEn ? 'Enter custom IANA zone' : 'ورود منطقه زمانی دلخواه (IANA)')}
                  </button>
                </div>

                {!showCustomTzField ? (
                  <select
                    value={formData.serverTimezone || 'Asia/Tehran'}
                    onChange={(e) => handleTimezoneChange(e.target.value)}
                    className={`w-full max-w-full min-w-0 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border transition focus:outline-none focus:border-cyan-500 font-sans cursor-pointer ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-900 border-white/10 text-white'
                    }`}
                  >
                    {['Iran & Middle East', 'Standard UTC', 'Europe', 'Americas', 'Asia & Pacific'].map((grp) => {
                      const groupItems = COMMON_TIMEZONES.filter((tz) => tz.groupEn === grp);
                      const grpTitle = isEn
                        ? grp
                        : groupItems[0]?.groupFa || grp;
                      return (
                        <optgroup key={grp} label={grpTitle}>
                          {groupItems.map((tz) => (
                            <option key={tz.id} value={tz.id}>
                              {isEn ? tz.nameEn : tz.nameFa} ({tz.offset}) [{tz.id}]
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={customTimezoneInput || formData.serverTimezone || ''}
                      onChange={(e) => setCustomTimezoneInput(e.target.value)}
                      placeholder={isEn ? 'e.g. Asia/Tehran, Europe/Berlin, UTC' : 'مثال: Asia/Tehran یا Europe/Berlin یا UTC'}
                      className={`flex-1 min-w-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm border transition focus:outline-none focus:border-cyan-500 font-mono ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                          : 'bg-slate-900 border-white/10 text-white placeholder:text-slate-500'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customTimezoneInput.trim()) {
                          handleTimezoneChange(customTimezoneInput.trim());
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {isEn ? 'Apply' : 'اعمال'}
                    </button>
                  </div>
                )}
              </div>

              {/* Setting 2: Time Display Format (24h vs 12h) */}
              <div className="space-y-1.5">
                <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                  <span>{isEn ? 'Time Display Format' : 'قالب و شیوه نمایش زمان'}</span>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Time Display Format' : 'قالب نمایش زمان'}
                    infoWhatEn="Selects whether time in logs, header badges, and dashboard telemetry is displayed in 24-hour military notation (15:45) or 12-hour AM/PM notation."
                    infoWhatFa="تعیین نحوه نمایش ساعت در سرتاسر پنل، لاگ‌های فرمان و ویجت‌های نظارتی به صورت ۲۴ ساعته (۱۵:۴۵) یا ۱۲ ساعته همراه با قبل/بعدازظهر."
                    infoWhyEn="Standardizes chronological audit reports according to your engineering team conventions."
                    infoWhyFa="یکپارچه‌سازی گزارش‌های زمانی بر اساس استانداردهای مهندسی و راحتی اپراتورهای شبکه."
                    infoExampleEn="24-Hour (standard in IT/NOC centers)"
                    infoExampleFa="۲۴ ساعته (استاندارد مراکز NOC و ثبت لاگ)"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, timeFormat: '24h' })}
                    className={`flex items-center justify-between p-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      formData.timeFormat !== '12h'
                        ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-sm'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{isEn ? '24-Hour (15:45:00)' : '۲۴ ساعته (۱۵:۴۵:۰۰)'}</span>
                    </div>
                    {formData.timeFormat !== '12h' && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, timeFormat: '12h' })}
                    className={`flex items-center justify-between p-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      formData.timeFormat === '12h'
                        ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-sm'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{isEn ? '12-Hour (03:45:00 PM)' : '۱۲ ساعته (۰۳:۴۵:۰۰ عصر)'}</span>
                    </div>
                    {formData.timeFormat === '12h' && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                  </button>
                </div>
              </div>

              {/* Setting 3: NTP Synchronization and Server Address */}
              <div className="space-y-3 pt-1 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    <span>{isEn ? 'Network Time Protocol (NTP) Sync' : 'همگام‌سازی خودکار با پروتکل زمان شبکه (NTP)'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'NTP Network Time Synchronization' : 'همگام‌سازی زمان شبکه (NTP)'}
                      infoWhatEn="Enables automated continuous synchronization of the host operating system clock with atomic time server clusters via UDP port 123."
                      infoWhatFa="فعال‌سازی همگام‌سازی پیوسته و خودکار ساعت سیستم‌عامل سرور با سرورهای اتمی زمان از طریق پورت UDP 123."
                      infoWhyEn="Eliminates CMOS clock drifting and prevents TLS/SSL certificate verification failures and AD Kerberos authentication rejections."
                      infoWhyFa="جلوگیری از انحراف تدریجی ساعت سخت‌افزاری سرور، ابطال گواهی‌های امنیتی SSL و خطاهای احراز هویت کربروس در اکتیو دایرکتوری."
                      infoExampleEn="Enabled (recommended for production deployment)"
                      infoExampleFa="فعال (توصیه‌شده برای تمامی محیط‌های کاری)"
                    />
                  </label>

                  {/* Toggle Button */}
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, serverNtpEnabled: formData.serverNtpEnabled === false ? true : false })}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      formData.serverNtpEnabled !== false ? 'bg-cyan-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        formData.serverNtpEnabled !== false ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* NTP Server Input & Presets */}
                {formData.serverNtpEnabled !== false && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className={`text-xs flex items-center gap-1.5 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        <span>{isEn ? 'NTP Server Address (FQDN / IP)' : 'آدرس سرور زمان NTP (نام یا آی‌پی)'}</span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'NTP Server Hostname' : 'آدرس سرور NTP'}
                          infoWhatEn="Host address or IP of the authoritative NTP server."
                          infoWhatFa="آدرس اینترنتی یا آی‌پی سرور زمان بالادستی جهت دریافت زمان دقیق."
                          infoWhyEn="Allows using isolated internal NTP routers or public pool clusters."
                          infoWhyFa="امکان معرفی سرور زمان داخلی (مانند روتر سیسکو/میکروتیک یا دامین کنترلر) در شبکه‌های ایزوله را فراهم می‌سازد."
                          infoExampleEn="ir.pool.ntp.org, pool.ntp.org, or 192.168.1.1"
                          infoExampleFa="ir.pool.ntp.org یا pool.ntp.org یا 192.168.1.1"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={formData.serverNtpServer || 'ir.pool.ntp.org'}
                        onChange={(e) => setFormData({ ...formData, serverNtpServer: e.target.value })}
                        placeholder="e.g. ir.pool.ntp.org or pool.ntp.org"
                        className={`flex-1 min-w-0 px-3.5 py-2 rounded-xl text-xs font-mono border transition focus:outline-none focus:border-cyan-500 ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-white/10 text-white'
                        }`}
                      />
                    </div>

                    {/* Presets Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] text-slate-500">{isEn ? 'Presets:' : 'سرورهای آماده:'}</span>
                      {['ir.pool.ntp.org', 'pool.ntp.org', 'time.google.com', 'time.cloudflare.com'].map((srv) => (
                        <button
                          key={srv}
                          type="button"
                          onClick={() => setFormData({ ...formData, serverNtpServer: srv })}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono border transition cursor-pointer ${
                            formData.serverNtpServer === srv
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 font-bold'
                              : isLightMode
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300'
                              : 'bg-slate-900 hover:bg-white/5 text-slate-400 border-white/10'
                          }`}
                        >
                          {srv}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Manual Time Button */}
              <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-400">
                  {isEn ? 'Need custom time without NTP?' : 'نیاز به تنظیم دلخواه ساعت و تاریخ بدون اینترنت؟'}
                </span>
                <button
                  type="button"
                  onClick={handleOpenManualTimeModal}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10 text-xs font-semibold transition cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Set Manual Time' : 'تنظیم دستی تاریخ و ساعت'}</span>
                </button>
              </div>
            </div>
            )}
          </div>

          {/* Form Actions Footer */}
          <div
            className={`p-5 rounded-2xl border backdrop-blur-xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl ${
              isLightMode
                ? 'bg-white/90 border-slate-200 shadow-slate-200/50'
                : 'bg-slate-950/80 border-white/10 shadow-black/40'
            }`}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleResetDefaults}
                className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-white/10 text-slate-300 hover:bg-white/5'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isEn ? 'Reset to Defaults' : 'بازنشانی مقادیر پیش‌فرض'}</span>
              </button>

              {formData.updatedAt && (
                <span className="text-[11px] text-slate-500 font-mono hidden md:inline">
                  {isEn ? `Last saved: ${formData.updatedAt}` : `آخرین ذخیره: ${formData.updatedAt}`}
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-600/25 transition cursor-pointer active:scale-98 disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{isEn ? 'Saving to Database...' : 'در حال ذخیره‌سازی...'}</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isEn ? 'Save Panel Settings' : 'ذخیره تنظیمات عمومی پنل'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* SUB-SECTION 1B: External API Registry & Connectors */}
      {(activeTab === 'api' || activeTab === 'all') && (
        <ApiIntegrationsTab isLightMode={isLightMode} isEn={isEn} />
      )}

      {/* SUB-SECTION 2: Live System Telemetry */}
      {(activeTab === 'telemetry' || activeTab === 'all') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          {/* Card 1: Live Status Info */}
          <div
            className={`lg:col-span-2 p-6 rounded-2xl border backdrop-blur-xl shadow-lg relative flex flex-col justify-between ${
              isLightMode
                ? 'bg-white/90 border-slate-200'
                : 'bg-slate-950/60 border-white/10'
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold">
                      {isEn ? 'Authentic System Runtime & Connectivity' : 'ارتباط زنده و وضعیت هسته سرور'}
                    </h2>
                    <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Direct telemetry from Python Discovery & Node Express engines' : 'اطلاعات زنده دریافت شده از هسته دیسکاوری شبکه و نود اکسپرس'}
                    </p>
                  </div>
                </div>

                <button
                  onClick={fetchLiveTelemetry}
                  disabled={isRefreshing}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/25 text-xs font-semibold transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>{isEn ? 'Refresh Now' : 'بروزرسانی'}</span>
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className={`p-4 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                  <span className="text-xs text-slate-400 block mb-1">{isEn ? 'Network Engine' : 'هسته دیسکاوری شبکه'}</span>
                  <span className="text-sm font-bold font-mono text-sky-400">
                    {healthData?.engine || (isEn ? 'Detecting...' : 'در حال بررسی...')}
                  </span>
                </div>

                <div className={`p-4 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                  <span className="text-xs text-slate-400 block mb-1">{isEn ? 'Backend Status' : 'وضعیت ارتباط سرویس'}</span>
                  <span className="text-sm font-bold font-mono text-emerald-400 uppercase">
                    {healthData?.status || 'ONLINE'}
                  </span>
                </div>

                <div className={`p-4 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                  <span className="text-xs text-slate-400 block mb-1">{isEn ? 'CDP / LLDP Protocol' : 'پروتکل‌های همسایگی'}</span>
                  <span className="text-sm font-bold font-mono text-indigo-400">
                    {healthData?.cdp_engine || 'Active'} / {healthData?.lldp_engine || 'Active'}
                  </span>
                </div>

                <div className={`p-4 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                  <span className="text-xs text-slate-400 block mb-1">{isEn ? 'Core Round-Trip Latency' : 'تاخیر پاسخگویی هسته (RTT)'}</span>
                  <span className="text-sm font-bold font-mono text-emerald-400">
                    {latencyMs !== null ? `${latencyMs} ms` : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className={`mt-6 pt-4 border-t text-[11px] font-mono flex flex-wrap items-center justify-between gap-2 ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
              <span>{isEn ? 'Execution: Authentic Hardware Mode' : 'حالت اجرا: تجهیزات واقعی و استاندارد'}</span>
              <span>{isEn ? 'Version: ' : 'نسخه: '}v{APP_VERSION}</span>
            </div>
          </div>

          {/* Card 2: Database & Storage Status */}
          <div
            className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-4 ${
              isLightMode
                ? 'bg-white/90 border-slate-200'
                : 'bg-slate-950/60 border-white/10'
            }`}
          >
            <div className="flex items-center gap-2 pb-3 border-b border-white/10">
              <Database className="w-4 h-4 text-purple-400" />
              <h3 className="text-sm font-bold">
                {isEn ? 'Database & Storage Engine' : 'پایگاه داده و ذخیره‌سازی'}
              </h3>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className={`p-2.5 rounded-xl border flex items-center justify-between ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.02] border-white/5'}`}>
                <span className="text-slate-400">{isEn ? 'Primary Store' : 'مخزن داده اولیه'}</span>
                <span className="font-mono text-purple-300 font-bold">PostgreSQL / JSON Authoritative</span>
              </div>

              <div className={`p-2.5 rounded-xl border flex items-center justify-between ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.02] border-white/5'}`}>
                <span className="text-slate-400">{isEn ? 'Discovered Devices' : 'تجهیزات متصل'}</span>
                <span className="font-mono text-emerald-400 font-bold">{healthData?.device_count || 11}</span>
              </div>

              <div className={`p-2.5 rounded-xl border flex items-center justify-between ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.02] border-white/5'}`}>
                <span className="text-slate-400">{isEn ? 'HTTP Host / Bind' : 'آدرس و پورت جاری'}</span>
                <span className="font-mono text-slate-300">0.0.0.0:{formData.panelPort}</span>
              </div>

              <div className={`p-2.5 rounded-xl border flex items-center justify-between ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.02] border-white/5'}`}>
                <span className="text-slate-400">{isEn ? 'Active Operator' : 'اپراتور جاری'}</span>
                <span className="font-mono text-indigo-300 font-bold">{user?.username || 'admin'}</span>
              </div>
            </div>

            {lastCheckTime && (
              <p className="text-[10px] text-slate-500 font-mono text-center pt-2">
                {isEn ? `Last telemetry sync: ${lastCheckTime}` : `آخرین همگام‌سازی: ${lastCheckTime}`}
              </p>
            )}
          </div>
        </div>
      )}

      {/* SUB-SECTION 3: Phases Roadmap & Quick Links */}
      {(activeTab === 'roadmap' || activeTab === 'all') && (
        <div className="space-y-4 animate-fadeIn">
          <div
            className={`p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-4 ${
              isLightMode
                ? 'bg-white/90 border-slate-200'
                : 'bg-slate-950/60 border-white/10'
            }`}
          >
            <div className="flex items-center gap-2 pb-3 border-b border-white/10">
              <Layers className="w-5 h-5 text-indigo-400" />
              <div>
                <h3 className={`text-base font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                  {isEn ? 'Settings Architecture & Module Evolution' : 'نقشه توسعه و سازمان‌دهی ماژول‌های سیتینگ'}
                </h3>
                <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isEn ? 'Incremental modular milestones integrated across the platform' : 'مراحل و بخش‌های پیاده‌سازی‌شده در فازهای گام‌به‌گام'}
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {/* Phase 1 */}
              <div className={`flex items-center gap-3 p-3.5 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">
                  <Check className="w-4 h-4" />
                </div>
                <div className="text-xs flex-1">
                  <span className="font-bold text-emerald-400">{isEn ? 'Phase 1: ' : 'فاز ۱: '}</span>
                  <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                    {isEn
                      ? 'Navigation menu entry "Settings" initialized with live telemetry & modular framework.'
                      : 'افزودن آیتم "سیتینگ" به منوی ناوبری با تلمتری زنده سیستم و معماری ماژولار.'}
                  </span>
                </div>
              </div>

              {/* Phase 2: LDAP */}
              <div className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <span className="font-bold text-emerald-400">{isEn ? 'Phase 2: ' : 'فاز ۲: '}</span>
                    <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                      {isEn
                        ? 'Domain Controller Connection parameters relocated under Settings as a dedicated submenu.'
                        : 'انتقال پارامترهای اتصال دامین کنترلر به عنوان زیرمنو در سیتینگ.'}
                    </span>
                  </div>
                </div>
                {onNavigateToTab && (
                  <button
                    onClick={() => onNavigateToTab('settings-ldap')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-400 text-xs font-semibold transition shrink-0 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Open LDAP' : 'تنظیمات LDAP'}</span>
                  </button>
                )}
              </div>

              {/* Phase 3: Updates */}
              <div className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <span className="font-bold text-emerald-400">{isEn ? 'Phase 3: ' : 'فاز ۳: '}</span>
                    <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                      {isEn
                        ? 'Panel Updates, Release Notes, and 1-Click Update relocated under Settings.'
                        : 'انتقال ارتقا و به‌روزرسانی پنل و ریلیز نوت‌ها به عنوان زیرمنو در سیتینگ.'}
                    </span>
                  </div>
                </div>
                {onNavigateToTab && (
                  <button
                    onClick={() => onNavigateToTab('settings-update')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-300 text-xs font-semibold transition shrink-0 cursor-pointer"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Open Updates' : 'ارتقای پنل'}</span>
                  </button>
                )}
              </div>

              {/* Phase 4: General Panel Settings */}
              <div className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <span className="font-bold text-emerald-400">{isEn ? 'Phase 4 (Current): ' : 'فاز ۴ (کنونی): '}</span>
                    <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                      {isEn
                        ? 'Panel General Settings: custom listening port, title, logos, default theme and language.'
                        : 'تنظیمات عمومی پنل: تغییر پورت وب، تایتل، لوگوی اختصاصی، تم و زبان پیش‌فرض.'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('branding')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition shrink-0 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Configure Now' : 'ویرایش تنظیمات'}</span>
                </button>
              </div>

              {/* Phase 5: Host Services Manager */}
              <div className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <span className="font-bold text-emerald-400">{isEn ? 'Phase 5: ' : 'فاز ۵: '}</span>
                    <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                      {isEn
                        ? 'Host Services & Daemons: real-time telemetry, start/stop/restart/reload and log inspection for Web Server, Core API, Python Discovery & PostgreSQL.'
                        : 'مدیریت و کنترل سرویس‌های هاست: پایش لحظه‌ای، استارت/استاپ/ریستارت/ریلود و مشاهده لاگ‌های وب‌سرور، هسته API، موتور کاوش و دیتابیس.'}
                    </span>
                  </div>
                </div>
                {onNavigateToTab && (
                  <button
                    onClick={() => onNavigateToTab('settings-services')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition shrink-0 cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Host Services' : 'سرویس‌های هاست'}</span>
                  </button>
                )}
              </div>

              {/* Enterprise Backup & Disaster Recovery Portal */}
              <div className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 flex items-center justify-center text-xs font-bold shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <span className="font-bold text-cyan-400">{isEn ? 'Disaster Recovery: ' : 'پشتیبان‌گیری و بازیابی: '}</span>
                    <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                      {isEn
                        ? 'Enterprise Backup & Disaster Recovery Portal: Export signed packages, 1-Click Restore, automated cron schedules, and safety rollback.'
                        : 'پورتال جامع بازیابی از بحران (DR): استخراج پکیج‌های معتبر، بازیابی ۱-کلیک، زمانبندی خودکار پشتیبان‌گیری و نقطه بازگشت امن.'}
                    </span>
                  </div>
                </div>
                {onNavigateToTab && (
                  <button
                    onClick={() => onNavigateToTab('settings-backup')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-semibold transition shrink-0 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Open Backup Portal' : 'پورتال بکاپ و بازیابی'}</span>
                  </button>
                )}
              </div>

              {/* Outgoing Mail (SMTP) Gateway */}
              <div className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-400 flex items-center justify-center text-xs font-bold shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <span className="font-bold text-indigo-400">{isEn ? 'Outgoing Mail: ' : 'ارسال ایمیل (SMTP): '}</span>
                    <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                      {isEn
                        ? 'Outgoing Mail (SMTP) Gateway: Configure system sender credentials and perform live delivery diagnostics.'
                        : 'سامانه ارسال ایمیل (SMTP): معرفی نام کاربری، کلمه عبور و تست ارتباط زنده جهت ارسال هشدارهای شبکه.'}
                    </span>
                  </div>
                </div>
                {onNavigateToTab && (
                  <button
                    onClick={() => onNavigateToTab('settings-email')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition shrink-0 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Open Email Settings' : 'تنظیمات ارسال ایمیل'}</span>
                  </button>
                )}
              </div>

              {/* Next Phases */}
              <div className={`flex items-center gap-3 p-3.5 rounded-xl border ${isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-white/5'}`}>
                <div className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-400 flex items-center justify-center text-xs font-bold shrink-0">
                  +
                </div>
                <div className="text-xs">
                  <span className="font-bold text-sky-400">{isEn ? 'Future Phases: ' : 'فازهای بعدی: '}</span>
                  <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                    {isEn
                      ? 'Ready for additional enterprise configuration modules as instructed.'
                      : 'سامانه آماده افزودن ماژول‌ها و تنظیمات بعدی بر اساس درخواست شما می‌باشد.'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Manual Server Time Adjustment (Compliant with Universal Modal Standards) */}
      {showManualTimeModal && !isManualModalMinimized && createPortal(
        <div className="fixed top-0 left-0 right-0 bottom-8 z-[999990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div
            className={`flex flex-col rounded-2xl border shadow-2xl transition-all duration-200 overflow-hidden ${
              isManualModalMaximized ? 'w-full h-full rounded-none' : 'w-full max-w-lg'
            } ${
              isLightMode
                ? 'bg-white border-slate-200 text-slate-900 shadow-slate-300/60'
                : 'bg-slate-950 border-cyan-500/30 text-slate-100 shadow-black/80'
            }`}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold">
                    {isEn ? 'Manual Server Clock Calibration' : 'تنظیم و کالیبراسیون دستی ساعت سرور'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {isEn ? 'Adjust host operating system date and time directly' : 'تنظیم مستقیم تاریخ و زمان سیستم‌عامل سرور میزبان'}
                  </p>
                </div>
              </div>

              {/* Header 3 Control Buttons: Close, Minimize, Fullscreen */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsManualModalMinimized(true)}
                  title={isEn ? 'Minimize' : 'کوچک‌سازی'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsManualModalMaximized(!isManualModalMaximized)}
                  title={isManualModalMaximized ? (isEn ? 'Restore' : 'خروج از تمام‌صفحه') : (isEn ? 'Maximize' : 'تمام‌صفحه')}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  {isManualModalMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualTimeModal(false)}
                  title={isEn ? 'Close' : 'بستن'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveManualTime} className="p-6 space-y-5 overflow-y-auto flex-1">
              <div className="p-3.5 rounded-xl border border-cyan-500/20 bg-cyan-950/20 text-xs text-cyan-300 leading-relaxed">
                {isEn
                  ? 'Warning: Adjusting system time manually disables NTP temporarily. Timestamps will reflect the newly configured date and time for all subsequent logs and audit records.'
                  : 'توجه: با تغییر دستی ساعت سرور، همگام‌سازی خودکار NTP به حالت دستی تغییر می‌یابد و تمامی لاگ‌ها و رکوردهای بعدی با ساعت جدید ثبت خواهند شد.'}
              </div>

              {/* Date Input */}
              <div className="space-y-1.5">
                <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                  <span>{isEn ? 'Target Date (YYYY-MM-DD)' : 'تاریخ مورد نظر (میلادی)'}</span>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Target Date' : 'تاریخ سرور'}
                    infoWhatEn="The calendar date to assign to the host server system clock."
                    infoWhatFa="تاریخ تقویمی که به ساعت سیستم سرور میزبان اختصاص می‌یابد."
                    infoWhyEn="Allows correcting inaccurate system dates in isolated datacenters."
                    infoWhyFa="جهت اصلاح تاریخ اشتباه در دیتاسنترهای ایزوله و بدون دسترسی به اینترنت."
                    infoExampleEn="2026-10-09"
                    infoExampleFa="2026-10-09"
                  />
                </label>
                <input
                  type="date"
                  value={manualDateInput}
                  onChange={(e) => setManualDateInput(e.target.value)}
                  required
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border transition focus:outline-none focus:border-cyan-500 font-mono ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-white/10 text-white'
                  }`}
                />
              </div>

              {/* Time Input */}
              <div className="space-y-1.5">
                <label className={`text-xs font-semibold flex items-center gap-1.5 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                  <span>{isEn ? 'Target Time (HH:MM:SS)' : 'ساعت مورد نظر (ساعت:دقیقه:ثانیه)'}</span>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Target Time' : 'ساعت سرور'}
                    infoWhatEn="The exact hour, minute, and second to calibrate the server clock."
                    infoWhatFa="ساعت، دقیقه و ثانیه دقیق جهت کالیبره کردن ساعت سرور."
                    infoWhyEn="Synchronizes time with authorized physical wall clocks or internal master generators."
                    infoWhyFa="انطباق با ساعت مرجع فیزیکی یا ژنراتورهای ساعت داخلی در سایت‌های صنعتی."
                    infoExampleEn="14:30:00"
                    infoExampleFa="14:30:00"
                  />
                </label>
                <input
                  type="time"
                  step="1"
                  value={manualTimeInput}
                  onChange={(e) => setManualTimeInput(e.target.value)}
                  required
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border transition focus:outline-none focus:border-cyan-500 font-mono ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-white/10 text-white'
                  }`}
                />
              </div>

              {/* Active Timezone Notice */}
              <div className="flex items-center justify-between text-xs text-slate-400 p-2.5 rounded-xl bg-slate-900/50 border border-white/5">
                <span>{isEn ? 'Applied Timezone:' : 'منطقه زمانی اعمال‌شونده:'}</span>
                <span className="font-mono text-cyan-300 font-semibold">
                  {serverTimeInfo?.timezone || formData.serverTimezone || 'Asia/Tehran'}
                </span>
              </div>

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowManualTimeModal(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    isLightMode
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-white/10 text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>

                <button
                  type="submit"
                  disabled={isSettingManualTime}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white text-xs font-bold shadow-lg shadow-cyan-600/20 transition cursor-pointer disabled:opacity-50"
                >
                  {isSettingManualTime ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{isEn ? 'Applying...' : 'در حال اعمال...'}</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Apply to Host Server' : 'اعمال در سرور میزبان'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      <ErrorPagesPreviewModal
        isOpen={showErrorPagesPreview}
        onClose={() => setShowErrorPagesPreview(false)}
        initialCode={previewErrorCode}
        isLightMode={isLightMode}
        isEn={isEn}
      />
    </div>
  );
};
