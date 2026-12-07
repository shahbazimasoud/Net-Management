import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Timer,
  Trash2,
  User,
  UserCog,
} from 'lucide-react';
import { useLanguage } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import {
  TotpEnrollmentPayload,
  TrustedDeviceEntry,
  TwoFactorMethod,
  UserEmailNotifyPrefs,
  UserNotifyChannelPrefs,
  UserPanelSessionItem,
  UserPanelSessionsSummary,
  UserQuietHours,
  UserSecurityProfile,
} from '../../types';
import {
  beginTotpSetup,
  changeOwnPassword,
  fetchUserPanelSessions,
  fetchUserSecurityProfile,
  regenerateBackupCodes,
  revokeAllOtherUserPanelSessionsApi,
  revokeAllTrustedDevices,
  revokeSingleTrustedDevice,
  revokeUserPanelSession,
  updateTwoFactorPreference,
  updateUserSecurityProfile,
  verifyTotpSetup,
} from '../../services/profileApi';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { ModalHeaderControls } from '../common/ModalHeaderControls';
import { HelpdeskNotificationSettingsCard } from '../settings/HelpdeskNotificationSettingsCard';

interface UserProfileSecurityViewProps {
  isLightMode?: boolean;
  onNavigateToCommunications?: () => void;
  initialSubTab?: ProfileSubTab | null;
  onConsumeInitialSubTab?: () => void;
}

export type ProfileSubTab = 'profile' | 'security' | 'sessions' | 'devices' | 'notifications';

const COMMON_TIMEZONES = [
  'Asia/Tehran',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'America/New_York',
];

function summarizeUserAgent(ua?: string | null, isEn = true): string {
  if (!ua || !ua.trim()) return isEn ? 'Unknown Browser / Device' : 'مرورگر / دستگاه نامشخص';
  const browser = /Edg\//i.test(ua)
    ? 'Microsoft Edge'
    : /Chrome\//i.test(ua) && !/Chromium/i.test(ua)
    ? 'Google Chrome'
    : /Firefox\//i.test(ua)
    ? 'Mozilla Firefox'
    : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
    ? 'Apple Safari'
    : 'HTTP Client';
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X|Macintosh/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad/i.test(ua)
    ? 'iOS'
    : 'OS';
  return `${browser} · ${os}`;
}

function formatSessionMinutesLabel(mins: number, isEn: boolean): string {
  if (!Number.isFinite(mins) || mins <= 0) {
    return isEn ? 'Unlimited (Until Manual Logout)' : 'نامحدود (تا خروج دستی)';
  }
  if (mins >= 1440 && mins % 1440 === 0) {
    const days = mins / 1440;
    return isEn ? `${days} day${days > 1 ? 's' : ''} (${mins} min)` : `${days} روز (${mins} دقیقه)`;
  }
  if (mins >= 60 && mins % 60 === 0) {
    const hrs = mins / 60;
    return isEn ? `${hrs} hour${hrs > 1 ? 's' : ''} (${mins} min)` : `${hrs} ساعت (${mins} دقیقه)`;
  }
  return isEn ? `${mins} minutes` : `${mins} دقیقه`;
}

function formatDurationSeconds(totalSec: number, isEn: boolean): string {
  const sec = Math.max(0, Math.floor(totalSec || 0));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (days > 0) {
    return isEn ? `${days}d ${hours}h ${mins}m` : `${days} روز و ${hours} ساعت و ${mins} دقیقه`;
  }
  if (hours > 0) {
    return isEn ? `${hours}h ${mins}m` : `${hours} ساعت و ${mins} دقیقه`;
  }
  if (mins > 0) {
    return isEn ? `${mins}m ${remSec}s` : `${mins} دقیقه و ${remSec} ثانیه`;
  }
  return isEn ? `${remSec}s` : `${remSec} ثانیه`;
}

export const UserProfileSecurityView: React.FC<UserProfileSecurityViewProps> = ({
  isLightMode = false,
  onNavigateToCommunications,
  initialSubTab = null,
  onConsumeInitialSubTab,
}) => {
  const { isEn, isRtl } = useLanguage();
  const { user, refreshSessionStatus, logout } = useAuth();

  const [subTab, setSubTab] = useState<ProfileSubTab>(initialSubTab || 'profile');
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserSecurityProfile | null>(null);
  const [trustedDevices, setTrustedDevices] = useState<TrustedDeviceEntry[]>([]);

  // Panel Sessions & Personal Timeout State
  const [sessions, setSessions] = useState<UserPanelSessionItem[]>([]);
  const [sessionsSummary, setSessionsSummary] = useState<UserPanelSessionsSummary>({
    totalCount: 0,
    activeCount: 0,
    onlineNowCount: 0,
    openTabsCount: 0,
    uniqueIpsCount: 0,
  });
  const [sessionsLoading, setSessionsLoading] = useState<boolean>(false);
  const [sessionFilter, setSessionFilter] = useState<'all' | 'active' | 'history'>('all');
  const [sessionSearchQuery, setSessionSearchQuery] = useState<string>('');
  const [personalTimeoutMode, setPersonalTimeoutMode] = useState<'org_default' | 'custom'>('org_default');
  const [personalTimeoutMin, setPersonalTimeoutMin] = useState<number>(60);
  const [savingSessionTimeout, setSavingSessionTimeout] = useState<boolean>(false);

  // Editable Profile Metadata
  const [displayTitle, setDisplayTitle] = useState<string>('');
  const [phoneExt, setPhoneExt] = useState<string>('');

  // Editable Notification Preferences, Email Forwarding & Quiet Hours
  const [notifyChannels, setNotifyChannels] = useState<UserNotifyChannelPrefs>({
    system_alert: true,
    security_2fa: true,
    direct_message: true,
    channel_message: true,
    announcement: true,
    approval_request: true,
    desktop_sound: true,
  });
  const [emailChannels, setEmailChannels] = useState<UserEmailNotifyPrefs>({
    system_alert: true,
    security_2fa: true,
    direct_message: true,
    channel_message: true,
    announcement: true,
    approval_request: true,
  });
  const [quietHours, setQuietHours] = useState<UserQuietHours>({
    enabled: false,
    startHour: '22:00',
    endHour: '07:00',
    timezone: 'Asia/Tehran',
  });

  // Self-Service Password Change (Local Users)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // TOTP Enrollment Flow
  const [totpEnrollment, setTotpEnrollment] = useState<TotpEnrollmentPayload | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Backup Codes Modal (One-time display)
  const [backupCodesModalOpen, setBackupCodesModalOpen] = useState(false);
  const [backupCodesModalMinimized, setBackupCodesModalMinimized] = useState(false);
  const [backupCodesModalMaximized, setBackupCodesModalMaximized] = useState(false);
  const [generatedBackupCodes, setGeneratedBackupCodes] = useState<string[]>([]);
  const [copiedBackupCodes, setCopiedBackupCodes] = useState(false);

  // Verification / Confirmation Dialog (for disabling TOTP, regenerating backup codes, revoking trusted devices, or closing active sessions)
  const [securityPrompt, setSecurityPrompt] = useState<{
    kind:
      | 'disable_totp'
      | 'switch_to_email'
      | 'regen_backup'
      | 'revoke_one'
      | 'revoke_all'
      | 'close_session'
      | 'close_other_sessions';
    deviceId?: string;
    deviceLabel?: string;
    sessionId?: string;
    sessionLabel?: string;
    isCurrentSession?: boolean;
  } | null>(null);
  const [securityPromptInput, setSecurityPromptInput] = useState('');
  const [securityPromptMinimized, setSecurityPromptMinimized] = useState(false);
  const [securityPromptMaximized, setSecurityPromptMaximized] = useState(false);

  const clearAlerts = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const loadSessions = useCallback(async (passive: boolean = false) => {
    if (!passive) setSessionsLoading(true);
    try {
      const res = await fetchUserPanelSessions(passive);
      setSessions(res.sessions || []);
      if (res.summary) {
        setSessionsSummary(res.summary);
      }
    } catch {
      // Non-fatal if background poll
    } finally {
      if (!passive) setSessionsLoading(false);
    }
  }, []);

  const loadProfileData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchUserSecurityProfile(user?.username);
      setProfile(res.profile);
      setTrustedDevices(res.trustedDevices || []);
      setDisplayTitle(res.profile.displayTitle || '');
      setPhoneExt(res.profile.phoneExt || '');
      setNotifyChannels(res.profile.notifyChannels);
      setEmailChannels(
        res.profile.emailChannels || {
          system_alert: true,
          security_2fa: true,
          direct_message: true,
          channel_message: true,
          announcement: true,
          approval_request: true,
        }
      );
      setQuietHours(res.profile.quietHours);

      if (res.profile.sessionTimeoutMinutes !== null && res.profile.sessionTimeoutMinutes !== undefined) {
        setPersonalTimeoutMode('custom');
        setPersonalTimeoutMin(res.profile.sessionTimeoutMinutes);
      } else {
        setPersonalTimeoutMode('org_default');
        setPersonalTimeoutMin(res.profile.globalSessionTimeoutMinutes ?? 60);
      }
      await loadSessions(true);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn ? 'Failed to load profile settings' : 'خطا در بارگذاری اطلاعات پروفایل و امنیت')
      );
    } finally {
      setLoading(false);
    }
  }, [user?.username, isEn, loadSessions]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  // Background refresh every 15s while user is inspecting the Sessions tab
  useEffect(() => {
    if (subTab !== 'sessions') return;
    void loadSessions(true);
    const id = setInterval(() => {
      void loadSessions(true);
    }, 15_000);
    return () => clearInterval(id);
  }, [subTab, loadSessions]);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onConsumeInitialSubTab?.();
    }
  }, [initialSubTab, onConsumeInitialSubTab]);

  const handleSaveProfileMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSaving(true);
    try {
      const res = await updateUserSecurityProfile({ displayTitle, phoneExt });
      setProfile(res.profile);
      setSuccessMsg(
        isEn
          ? 'Profile metadata saved to database.'
          : 'مشخصات پروفایل با موفقیت در دیتابیس ذخیره شد.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || (isEn ? 'Failed to save profile' : 'خطا در ذخیره پروفایل'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSaving(true);
    try {
      const res = await updateUserSecurityProfile({ notifyChannels, emailChannels, quietHours });
      setProfile(res.profile);
      setNotifyChannels(res.profile.notifyChannels);
      setEmailChannels(res.profile.emailChannels);
      setQuietHours(res.profile.quietHours);
      setSuccessMsg(
        isEn
          ? 'Inbox, email notification channels & quiet hours saved.'
          : 'تنظیمات صندوق اعلانات، ارسال ایمیل و ساعات سکوت با موفقیت ذخیره شد.'
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn ? 'Failed to update notification preferences' : 'خطا در ذخیره ترجیحات اعلان')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    if (newPassword.trim().length < 8) {
      setErrorMsg(
        isEn
          ? 'New password must be at least 8 characters.'
          : 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg(
        isEn
          ? 'New password and confirmation do not match.'
          : 'رمز عبور جدید با تکرار آن مطابقت ندارد.'
      );
      return;
    }
    setChangingPassword(true);
    try {
      await changeOwnPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg(
        isEn
          ? 'Your account password was updated securely.'
          : 'رمز عبور حساب شما با موفقیت تغییر یافت.'
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message || (isEn ? 'Password update failed' : 'تغییر رمز عبور ناموفق بود')
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const handleBeginTotp = async () => {
    clearAlerts();
    setTotpBusy(true);
    try {
      const res = await beginTotpSetup();
      setTotpEnrollment(res.enrollment);
      setProfile(res.profile);
      setTotpVerifyCode('');
    } catch (err: any) {
      setErrorMsg(
        err?.message || (isEn ? 'Failed to generate QR setup key' : 'خطا در ایجاد کلید راه‌اندازی TOTP')
      );
    } finally {
      setTotpBusy(false);
    }
  };

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    if (!/^\d{6}$/.test(totpVerifyCode.trim())) {
      setErrorMsg(
        isEn
          ? 'Enter the exact 6-digit code shown in your Authenticator app.'
          : 'لطفاً کد ۶ رقمی فعلی برنامه احراز هویت را وارد نمایید.'
      );
      return;
    }
    setTotpBusy(true);
    try {
      const res = await verifyTotpSetup(totpVerifyCode.trim());
      setProfile(res.profile);
      setTotpEnrollment(null);
      setTotpVerifyCode('');
      setGeneratedBackupCodes(res.backupCodes || []);
      setBackupCodesModalMinimized(false);
      setBackupCodesModalOpen(true);
      setSuccessMsg(
        isEn
          ? 'Authenticator App (TOTP) 2FA is now active on your account.'
          : 'احراز هویت دو مرحله‌ای با اپلیکیشن (TOTP) با موفقیت برای حساب شما فعال شد.'
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message || (isEn ? 'Invalid 6-digit code' : 'کد تایید وارد شده نادرست است')
      );
    } finally {
      setTotpBusy(false);
    }
  };

  const handleSelect2faMethod = async (targetMethod: TwoFactorMethod) => {
    clearAlerts();
    if (profile?.totpVerified && targetMethod !== 'totp') {
      setSecurityPromptInput('');
      setSecurityPromptMinimized(false);
      setSecurityPrompt({
        kind: targetMethod === 'none' ? 'disable_totp' : 'switch_to_email',
      });
      return;
    }
    if (targetMethod === 'totp' && !profile?.totpVerified) {
      await handleBeginTotp();
      return;
    }
    setTotpBusy(true);
    try {
      const res = await updateTwoFactorPreference({ method: targetMethod });
      setProfile(res.profile);
      setSuccessMsg(
        isEn
          ? `2FA preference set to "${targetMethod}".`
          : `روش ترجیحی احراز هویت دو مرحله‌ای روی "${targetMethod}" تنظیم شد.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || (isEn ? 'Failed to update method' : 'خطا در تغییر روش ۲ مرحله‌ای'));
    } finally {
      setTotpBusy(false);
    }
  };

  const handleConfirmSecurityPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!securityPrompt) return;
    clearAlerts();
    setTotpBusy(true);
    try {
      if (securityPrompt.kind === 'disable_totp') {
        const res = await updateTwoFactorPreference({
          method: 'none',
          verificationInput: securityPromptInput.trim(),
          resetTotpSecret: true,
        });
        setProfile(res.profile);
        setTotpEnrollment(null);
        setSuccessMsg(
          isEn
            ? 'Personal TOTP Authenticator 2FA has been disabled.'
            : 'احراز هویت دو مرحله‌ای TOTP با موفقیت غیرفعال شد.'
        );
      } else if (securityPrompt.kind === 'switch_to_email') {
        const res = await updateTwoFactorPreference({
          method: 'email',
          verificationInput: securityPromptInput.trim(),
          resetTotpSecret: false,
        });
        setProfile(res.profile);
        setSuccessMsg(
          isEn
            ? 'Switched 2FA preference to Email OTP.'
            : 'روش احراز هویت دو مرحله‌ای به کد ایمیل تغییر یافت.'
        );
      } else if (securityPrompt.kind === 'regen_backup') {
        const res = await regenerateBackupCodes(securityPromptInput.trim());
        setProfile(res.profile);
        setGeneratedBackupCodes(res.backupCodes || []);
        setBackupCodesModalMinimized(false);
        setBackupCodesModalOpen(true);
        setSuccessMsg(
          isEn
            ? 'Generated 8 fresh single-use recovery backup codes.'
            : '۸ کد پشتیبان یک‌بارمصرف جدید با موفقیت تولید شد.'
        );
      } else if (securityPrompt.kind === 'revoke_one' && securityPrompt.deviceId) {
        const res = await revokeSingleTrustedDevice(securityPrompt.deviceId, user?.username);
        setTrustedDevices(res.trustedDevices || []);
        setSuccessMsg(
          isEn ? 'Trusted device token revoked.' : 'دستگاه مورد اعتماد با موفقیت لغو شد.'
        );
      } else if (securityPrompt.kind === 'revoke_all') {
        const res = await revokeAllTrustedDevices();
        setTrustedDevices(res.trustedDevices || []);
        try {
          localStorage.removeItem('nettopology_trusted_device_token');
          if (user?.username) {
            localStorage.removeItem(
              `nettopology_trusted_device_${user.username.trim().toLowerCase()}`
            );
          }
        } catch {}
        setSuccessMsg(
          isEn
            ? 'All trusted devices revoked across your account.'
            : 'تمامی دستگاه‌های مورد اعتماد حساب شما لغو شدند.'
        );
      } else if (securityPrompt.kind === 'close_session' && securityPrompt.sessionId) {
        const res = await revokeUserPanelSession(securityPrompt.sessionId);
        setSessions(res.sessions || []);
        if (res.summary) setSessionsSummary(res.summary);
        if (res.terminatedCurrent) {
          setSecurityPrompt(null);
          setSecurityPromptInput('');
          await logout();
          return;
        }
        setSuccessMsg(
          isEn
            ? 'Selected session terminated and disconnected.'
            : 'نشست انتخاب‌شده با موفقیت بسته شد و ارتباط آن قطع گردید.'
        );
      } else if (securityPrompt.kind === 'close_other_sessions') {
        const res = await revokeAllOtherUserPanelSessionsApi(false);
        setSessions(res.sessions || []);
        if (res.summary) setSessionsSummary(res.summary);
        setSuccessMsg(
          isEn
            ? `Closed ${res.closedCount} other active session(s).`
            : `تعداد ${res.closedCount} نشست فعال دیگر با موفقیت بسته شد.`
        );
      }
      setSecurityPrompt(null);
      setSecurityPromptInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || (isEn ? 'Action failed' : 'عملیات ناموفق بود'));
    } finally {
      setTotpBusy(false);
    }
  };

  const handleSavePersonalSessionTimeout = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSavingSessionTimeout(true);
    try {
      const payloadVal =
        personalTimeoutMode === 'org_default' ? null : Math.max(0, Math.round(personalTimeoutMin));
      const res = await updateUserSecurityProfile({
        sessionTimeoutMinutes: payloadVal,
      });
      setProfile(res.profile);
      if (res.profile.sessionTimeoutMinutes !== null && res.profile.sessionTimeoutMinutes !== undefined) {
        setPersonalTimeoutMode('custom');
        setPersonalTimeoutMin(res.profile.sessionTimeoutMinutes);
      } else {
        setPersonalTimeoutMode('org_default');
        setPersonalTimeoutMin(res.profile.globalSessionTimeoutMinutes ?? 60);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nettopology_user_session_prefs_changed'));
      }
      await Promise.all([refreshSessionStatus(), loadSessions(true)]);
      setSuccessMsg(
        isEn
          ? 'Your personal session duration preference has been saved.'
          : 'تنظیمات شخصی مدت باز ماندن نشست شما با موفقیت ذخیره و اعمال شد.'
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn ? 'Failed to save personal session duration' : 'خطا در ذخیره مدت زمان نشست')
      );
    } finally {
      setSavingSessionTimeout(false);
    }
  };

  const filteredSessions = useMemo(() => {
    const q = sessionSearchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (sessionFilter === 'active' && s.status !== 'active') return false;
      if (sessionFilter === 'history' && s.status === 'active') return false;
      if (!q) return true;
      return (
        (s.ipAddress || '').toLowerCase().includes(q) ||
        (s.browserLabel || '').toLowerCase().includes(q) ||
        (s.osLabel || '').toLowerCase().includes(q) ||
        (s.deviceType || '').toLowerCase().includes(q)
      );
    });
  }, [sessions, sessionFilter, sessionSearchQuery]);

  const handleCopyText = (val: string, kind: 'secret' | 'backup') => {
    navigator.clipboard?.writeText(val).then(() => {
      if (kind === 'secret') {
        setCopiedSecret(true);
        setTimeout(() => setCopiedSecret(false), 2000);
      } else {
        setCopiedBackupCodes(true);
        setTimeout(() => setCopiedBackupCodes(false), 2000);
      }
    });
  };

  const handleDownloadBackupCodes = () => {
    const content = [
      `NetTopology Recovery Backup Codes (${profile?.username || user?.username || 'user'})`,
      `Generated: ${new Date().toISOString()}`,
      `Each code can be used ONCE if your Authenticator app is unavailable.`,
      '',
      ...generatedBackupCodes.map((c, idx) => `${idx + 1}. ${c}`),
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nettopology-2fa-backup-codes-${profile?.username || 'account'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cardSurface = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-xs'
    : 'bg-slate-900/85 border-slate-800 text-slate-100';

  const inputSurface = isLightMode
    ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white'
    : 'bg-slate-950/80 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-cyan-500';

  const subTabs: { id: ProfileSubTab; labelEn: string; labelFa: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'profile', labelEn: 'Account & Profile', labelFa: 'پروفایل و رمز عبور', icon: UserCog },
    { id: 'security', labelEn: '2FA & Authenticator', labelFa: 'احراز هویت دو مرحله‌ای', icon: ShieldCheck },
    { id: 'sessions', labelEn: 'Active Sessions & Timeout', labelFa: 'مدیریت نشست‌ها و زمان خروج', icon: Timer },
    { id: 'devices', labelEn: 'Trusted Devices', labelFa: 'دستگاه‌های مورد اعتماد', icon: Laptop },
    { id: 'notifications', labelEn: 'Notifications & Quiet Hours', labelFa: 'اعلانات و ساعات سکوت', icon: Bell },
  ];

  const isAdUser = profile?.userType === 'ad';

  return (
    <div
      className={`max-w-6xl mx-auto px-3 sm:px-6 py-5 space-y-5 ${
        isRtl ? 'text-right' : 'text-left'
      }`}
    >
      {/* Top Identity Header */}
      <div className={`rounded-2xl border p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${cardSurface}`}>
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-500 flex items-center justify-center text-white font-bold text-lg shrink-0 shadow-md">
            {(profile?.fullName || user?.fullName || user?.username || 'U').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold truncate">
                {profile?.fullName || user?.fullName || user?.username}
              </h1>
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded-lg border ${
                  isLightMode
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                }`}
              >
                {profile?.role || user?.role}
              </span>
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded-lg border ${
                  isAdUser
                    ? isLightMode
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    : isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                }`}
              >
                {isAdUser
                  ? isEn ? 'Active Directory' : 'اکتیو دایرکتوری'
                  : isEn ? 'Local Account' : 'حساب محلی'}
              </span>
            </div>
            <p className={`text-xs font-mono mt-1 truncate ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
              {profile?.username || user?.username} · {profile?.email || user?.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onNavigateToCommunications && (
            <button
              type="button"
              onClick={onNavigateToCommunications}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                isLightMode
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Bell className="w-3.5 h-3.5 text-cyan-500" />
              <span>{isEn ? 'Inbox Center' : 'مرکز پیام‌ها'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadProfileData}
            disabled={loading}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              isLightMode
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
                : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className={`rounded-2xl border p-1.5 flex items-center gap-1.5 overflow-x-auto ${cardSurface}`}>
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                clearAlerts();
                setSubTab(tab.id);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                active
                  ? isLightMode
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : isLightMode
                  ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{isEn ? tab.labelEn : tab.labelFa}</span>
              {tab.id === 'sessions' && sessionsSummary.activeCount > 0 && (
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
                    active
                      ? 'bg-white/20 text-white'
                      : isLightMode
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {sessionsSummary.activeCount}
                </span>
              )}
              {tab.id === 'devices' && trustedDevices.length > 0 && (
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
                    active
                      ? 'bg-white/20 text-white'
                      : isLightMode
                      ? 'bg-slate-200 text-slate-700'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {trustedDevices.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Alerts */}
      {errorMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
            isLightMode
              ? 'bg-rose-50 border-rose-300 text-rose-800'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
            isLightMode
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="flex-1">{successMsg}</span>
        </div>
      )}

      {((backupCodesModalOpen && backupCodesModalMinimized) ||
        (securityPrompt && securityPromptMinimized)) && (
        <div className="flex flex-wrap items-center gap-2">
          {backupCodesModalOpen && backupCodesModalMinimized && (
            <button
              type="button"
              onClick={() => setBackupCodesModalMinimized(false)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                isLightMode
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-800 hover:bg-indigo-100'
                  : 'bg-indigo-950/50 border-indigo-500/40 text-indigo-200 hover:bg-indigo-900/50'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
              <span>{isEn ? 'Restore Recovery Backup Codes Window' : 'بازگردانی پنجره کدهای پشتیبان 2FA'}</span>
            </button>
          )}
          {securityPrompt && securityPromptMinimized && (
            <button
              type="button"
              onClick={() => setSecurityPromptMinimized(false)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                isLightMode
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  : 'bg-amber-950/50 border-amber-500/40 text-amber-200 hover:bg-amber-900/50'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
              <span>{isEn ? 'Restore Security Confirmation Window' : 'بازگردانی پنجره تایید امنیتی'}</span>
            </button>
          )}
        </div>
      )}

      {loading && !profile ? (
        <div className={`rounded-2xl border p-12 text-center ${cardSurface}`}>
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-cyan-500" />
          <p className={`text-xs ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
            {isEn ? 'Loading profile and security state...' : 'در حال بارگذاری اطلاعات پروفایل و امنیت...'}
          </p>
        </div>
      ) : (
        <>
          {/* TAB 1: ACCOUNT & PROFILE */}
          {subTab === 'profile' && profile && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Personal Metadata Card */}
              <form onSubmit={handleSaveProfileMeta} className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-700/20">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-indigo-500" />
                    <h2 className="text-sm font-bold">
                      {isEn ? 'Personal Operational Identity' : 'مشخصات سازمانی و تماس'}
                    </h2>
                  </div>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Operational Profile' : 'پروفایل عملیاتی'}
                    infoWhatEn="Additional operational title and internal extension shown to team members in Inbox & Channels."
                    infoWhatFa="عنوان شغلی عملیاتی و شماره داخلی که در مرکز پیام‌ها و کانال‌های تیمی به همکاران نمایش داده می‌شود."
                    infoWhyEn="Helps shift engineers quickly identify the on-call owner or escalation contact during incidents."
                    infoWhyFa="به کارشناسان شیفت کمک می‌کند در زمان بروز رخداد، مسئول مربوطه و داخلی تماس وی را سریع‌تر بشناسند."
                    infoExampleEn="Title: Senior NOC Engineer | Ext: 4120"
                    infoExampleFa="عنوان: راهبر ارشد شبکه | داخلی: ۴۱۲۰"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {isEn ? 'Job / Shift Title' : 'عنوان شغلی / سمت عملیاتی'}
                  </label>
                  <input
                    type="text"
                    value={displayTitle}
                    onChange={(e) => setDisplayTitle(e.target.value)}
                    placeholder={isEn ? 'e.g. Core Infrastructure Lead' : 'مثلاً: راهبر ارشد زیرساخت و امنیت'}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${inputSurface}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-cyan-500" />
                    <span>{isEn ? 'Internal Extension / Contact Number' : 'شماره داخلی / تماس اضطراری'}</span>
                  </label>
                  <input
                    type="text"
                    value={phoneExt}
                    onChange={(e) => setPhoneExt(e.target.value)}
                    placeholder={isEn ? 'e.g. Ext 405 / +98-912-...' : 'مثلاً: داخلی ۴۰۵'}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono focus:outline-none ${inputSurface}`}
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    {saving
                      ? isEn ? 'Saving...' : 'در حال ذخیره...'
                      : isEn ? 'Save Profile Info' : 'ذخیره مشخصات'}
                  </button>
                </div>
              </form>

              {/* Password Change Card */}
              <div className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-700/20">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-emerald-500" />
                    <h2 className="text-sm font-bold">
                      {isEn ? 'Account Password Management' : 'تغییر رمز عبور حساب'}
                    </h2>
                  </div>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Password Security' : 'امنیت رمز عبور'}
                    infoWhatEn="Self-service credential update stored with PBKDF2-SHA512 hashing on PostgreSQL."
                    infoWhatFa="تغییر رمز عبور حساب محلی که با الگوریتم رمزنگاری PBKDF2-SHA512 در دیتابیس ذخیره می‌شود."
                    infoWhyEn="Enforces strong credential hygiene without requiring Super Admin intervention."
                    infoWhyFa="امکان تغییر دوره‌ای رمز عبور توسط خود کاربر بدون نیاز به ادمین ارشد را فراهم می‌کند."
                    infoExampleEn="Minimum 8 characters mixing letters, digits & symbols."
                    infoExampleFa="حداقل ۸ کاراکتر ترکیبی از حروف، اعداد و کاراکترهای خاص"
                  />
                </div>

                {isAdUser ? (
                  <div
                    className={`p-4 rounded-xl border text-xs space-y-2 ${
                      isLightMode
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
                    }`}
                  >
                    <p className="font-bold">
                      {isEn
                        ? 'Managed by Active Directory Domain Controller'
                        : 'مدیریت‌شده توسط اکتیو دایرکتوری (Domain Controller)'}
                    </p>
                    <p className="leading-relaxed opacity-90">
                      {isEn
                        ? 'Your account authenticates against your corporate LDAP / Active Directory domain. Please update your password through your domain workstation or AD self-service portal.'
                        : 'حساب شما از طریق دامین اکتیو دایرکتوری احراز هویت می‌شود. تغییر رمز عبور باید از طریق سیستم ویندوز دامین یا مدیر شبکه انجام شود.'}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleChangePassword} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isEn ? 'Current Password' : 'رمز عبور فعلی'}
                      </label>
                      <div className="relative">
                        <input
                          type={showPasswords ? 'text' : 'password'}
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          required
                          className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${inputSurface}`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isEn ? 'New Password (min 8 chars)' : 'رمز عبور جدید (حداقل ۸ کاراکتر)'}
                      </label>
                      <input
                        type={showPasswords ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        minLength={8}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${inputSurface}`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isEn ? 'Confirm New Password' : 'تکرار رمز عبور جدید'}
                      </label>
                      <input
                        type={showPasswords ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        minLength={8}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${inputSurface}`}
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => setShowPasswords((p) => !p)}
                        className={`text-xs flex items-center gap-1.5 cursor-pointer ${
                          isLightMode ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showPasswords ? (isEn ? 'Hide Passwords' : 'مخفی کردن') : (isEn ? 'Show Passwords' : 'نمایش رمزها')}</span>
                      </button>

                      <button
                        type="submit"
                        disabled={changingPassword}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                      >
                        {changingPassword
                          ? isEn ? 'Updating...' : 'در حال تغییر...'
                          : isEn ? 'Update Password' : 'تغییر رمز عبور'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: TWO-FACTOR AUTHENTICATION & TOTP */}
          {subTab === 'security' && profile && (
            <div className="space-y-5">
              {/* Method Selection & Current Posture */}
              <div className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-700/20">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-cyan-500" />
                    <h2 className="text-sm font-bold">
                      {isEn ? 'Two-Factor Authentication (2FA) Policy & Method' : 'پیکربندی احراز هویت دو مرحله‌ای (2FA)'}
                    </h2>
                  </div>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Personal 2FA & TOTP' : 'احراز هویت دو مرحله‌ای شخصی'}
                    infoWhatEn="Adds a second verification step (Authenticator TOTP app or Email OTP) during sign-in."
                    infoWhatFa="لایه امنیتی دوم هنگام ورود به سامانه با استفاده از برنامه Authenticator یا کد یک‌بارمصرف ایمیل."
                    infoWhyEn="Protects infrastructure credentials and audit controls even if your password is compromised."
                    infoWhyFa="حتی در صورت افشای رمز عبور، از ورود غیرمجاز به پنل زیرساخت شبکه جلوگیری می‌کند."
                    infoExampleEn="Recommended: Enable TOTP with Google or Microsoft Authenticator and store your 8 backup codes offline."
                    infoExampleFa="پیشنهاد: فعال‌سازی TOTP با Google Authenticator و نگهداری ۸ کد پشتیبان در جای امن."
                  />
                </div>

                {profile.globalTwoFactorEnabled && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                      isLightMode
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                        : 'bg-indigo-950/40 border-indigo-500/30 text-indigo-200'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>
                      {isEn
                        ? 'Organization-wide 2FA enforcement is active: if personal TOTP is not enabled, Email OTP is automatically required at sign-in.'
                        : 'سیاست اجباری 2FA در سطح سازمان فعال است: در صورت غیرفعال بودن Authenticator، کد ایمیل هنگام ورود الزامی خواهد بود.'}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Option 1: TOTP Authenticator */}
                  <div
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      profile.preferred2faMethod === 'totp' && profile.totpVerified
                        ? isLightMode
                          ? 'bg-emerald-50/70 border-emerald-400'
                          : 'bg-emerald-950/30 border-emerald-500/50'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-xs">
                          <Smartphone className="w-4 h-4 text-emerald-500" />
                          <span>{isEn ? 'Authenticator App (TOTP)' : 'برنامه Authenticator'}</span>
                        </span>
                        {profile.totpVerified && profile.preferred2faMethod === 'totp' && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500 text-white">
                            {isEn ? 'Active' : 'فعال'}
                          </span>
                        )}
                      </div>
                      <p className={`text-[11px] leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn
                          ? 'Offline 6-digit RFC 6238 codes via Google/Microsoft Authenticator + 8 backup codes.'
                          : 'تولید کد ۶ رقمی آفلاین روی موبایل مطابق استاندارد RFC 6238 به همراه ۸ کد پشتیبان بازیابی.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={totpBusy}
                      onClick={
                        profile.totpVerified && profile.preferred2faMethod === 'totp'
                          ? handleBeginTotp
                          : () => handleSelect2faMethod('totp')
                      }
                      className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                        profile.totpVerified && profile.preferred2faMethod === 'totp'
                          ? isLightMode
                            ? 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-100'
                            : 'bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {profile.totpVerified
                        ? profile.preferred2faMethod === 'totp'
                          ? isEn ? 'Rotate TOTP Secret' : 'تعویض کلید QR'
                          : isEn ? 'Switch to TOTP' : 'تغییر به TOTP'
                        : isEn ? 'Setup Authenticator' : 'راه‌اندازی Authenticator'}
                    </button>
                  </div>

                  {/* Option 2: Email OTP */}
                  <div
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      profile.preferred2faMethod === 'email'
                        ? isLightMode
                          ? 'bg-cyan-50/70 border-cyan-400'
                          : 'bg-cyan-950/30 border-cyan-500/50'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-xs">
                          <Mail className="w-4 h-4 text-cyan-500" />
                          <span>{isEn ? 'Email One-Time Code' : 'کد یک‌بارمصرف ایمیل'}</span>
                        </span>
                        {profile.preferred2faMethod === 'email' && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-600 text-white">
                            {isEn ? 'Active' : 'فعال'}
                          </span>
                        )}
                      </div>
                      <p className={`text-[11px] leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn
                          ? 'Requires 6-digit verification code dispatched to your account email on sign-in.'
                          : 'ارسال خودکار کد ۶ رقمی به آدرس ایمیل ثبت‌شده حساب هنگام هر ورود جدید.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={totpBusy || profile.preferred2faMethod === 'email'}
                      onClick={() => handleSelect2faMethod('email')}
                      className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                        profile.preferred2faMethod === 'email'
                          ? isLightMode
                            ? 'bg-white border border-slate-300 text-slate-700'
                            : 'bg-slate-800 border border-slate-700 text-slate-300'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      }`}
                    >
                      {profile.preferred2faMethod === 'email'
                        ? isEn ? 'Currently Active' : 'در حال استفاده'
                        : isEn ? 'Use Email 2FA' : 'انتخاب کد ایمیل'}
                    </button>
                  </div>

                  {/* Option 3: Disabled / Global Default */}
                  <div
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      profile.preferred2faMethod === 'none'
                        ? isLightMode
                          ? 'bg-slate-100 border-slate-400'
                          : 'bg-slate-800/70 border-slate-600'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-xs">
                          <KeyRound className="w-4 h-4 text-slate-500" />
                          <span>{isEn ? 'Follow Global Policy' : 'پیروی از سیاست عمومی'}</span>
                        </span>
                        {profile.preferred2faMethod === 'none' && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-600 text-white">
                            {isEn ? 'Selected' : 'انتخاب‌شده'}
                          </span>
                        )}
                      </div>
                      <p className={`text-[11px] leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn
                          ? 'No personal 2FA override. Applies only when organization-wide 2FA is enabled.'
                          : 'بدون اجبار شخصی؛ فقط در صورتی که تایید دو مرحله‌ای عمومی سیستم روشن باشد اجرا می‌شود.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={totpBusy || profile.preferred2faMethod === 'none'}
                      onClick={() => handleSelect2faMethod('none')}
                      className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                        profile.preferred2faMethod === 'none'
                          ? isLightMode
                            ? 'bg-white border border-slate-300 text-slate-600'
                            : 'bg-slate-800 border border-slate-700 text-slate-400'
                          : isLightMode
                          ? 'bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700'
                          : 'bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300'
                      }`}
                    >
                      {profile.preferred2faMethod === 'none'
                        ? isEn ? 'Default Active' : 'حالت پیش‌فرض'
                        : isEn ? 'Disable Personal 2FA' : 'غیرفعال‌سازی 2FA شخصی'}
                    </button>
                  </div>
                </div>

                {/* Active TOTP Backup Codes Controls */}
                {profile.totpVerified && (
                  <div
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold">
                        {isEn
                          ? `Recovery Backup Codes: ${profile.backupCodesRemaining} remaining`
                          : `کدهای پشتیبان یک‌بارمصرف: ${profile.backupCodesRemaining} کد باقی‌مانده`}
                      </p>
                      <p className={`text-[11px] mt-0.5 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn
                          ? 'Backup codes are hashed with SHA-256 on the server and allow emergency access if your phone is unavailable.'
                          : 'کدهای پشتیبان به صورت هش‌شده روی سرور ذخیره شده‌اند و در زمان عدم دسترسی به گوشی کاربرد دارند.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        clearAlerts();
                        setSecurityPromptInput('');
                        setSecurityPromptMinimized(false);
                        setSecurityPrompt({ kind: 'regen_backup' });
                      }}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-bold shrink-0 cursor-pointer transition ${
                        isLightMode
                          ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                      }`}
                    >
                      {isEn ? 'Regenerate Backup Codes' : 'تولید مجدد کدهای پشتیبان'}
                    </button>
                  </div>
                )}
              </div>

              {/* Interactive TOTP Enrollment Wizard */}
              {totpEnrollment && (
                <div className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-700/20">
                    <div>
                      <h3 className="text-sm font-bold">
                        {isEn ? 'Scan QR Code with Your Authenticator App' : 'اسکن کد QR با برنامه Authenticator'}
                      </h3>
                      <p className={`text-xs mt-0.5 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn
                          ? 'Scan the QR image below, then enter the 6-digit code generated by your app to confirm activation.'
                          : 'تصویر QR زیر را با اپلیکیشن موبایل اسکن کرده و سپس کد ۶ رقمی نمایش‌داده‌شده را برای تایید نهایی وارد کنید.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTotpEnrollment(null)}
                      className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {isEn ? 'Cancel Setup' : 'انصراف'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-5 items-center">
                    <div className="bg-white p-3 rounded-2xl border border-slate-200 w-fit mx-auto shadow-xs">
                      <div
                        className="w-[200px] h-[200px] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                        dangerouslySetInnerHTML={{ __html: totpEnrollment.qrSvg }}
                      />
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5">
                          {isEn ? 'Manual Setup Key (Base32)' : 'کلید ورود دستی (Base32)'}
                        </label>
                        <div className="flex items-center gap-2">
                          <code
                            className={`flex-1 px-3 py-2.5 rounded-xl border text-xs font-mono tracking-wider break-all ${
                              isLightMode
                                ? 'bg-slate-50 border-slate-300 text-slate-900'
                                : 'bg-slate-950 border-slate-700 text-cyan-300'
                            }`}
                          >
                            {totpEnrollment.secretBase32}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyText(totpEnrollment.secretBase32, 'secret')}
                            className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                              isLightMode
                                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                            }`}
                          >
                            {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedSecret ? (isEn ? 'Copied' : 'کپی شد') : (isEn ? 'Copy' : 'کپی')}</span>
                          </button>
                        </div>
                      </div>

                      <form onSubmit={handleVerifyTotp} className="space-y-2.5">
                        <label className="block text-xs font-semibold">
                          {isEn ? '6-Digit Verification Code' : 'کد تایید ۶ رقمی جهت تکمیل فعال‌سازی'}
                        </label>
                        <div className="flex items-center gap-2.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={totpVerifyCode}
                            onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="123456"
                            className={`w-44 px-4 py-2.5 rounded-xl border text-center text-lg font-mono font-bold tracking-[0.3em] focus:outline-none ${inputSurface}`}
                          />
                          <button
                            type="submit"
                            disabled={totpBusy || totpVerifyCode.length !== 6}
                            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                          >
                            {totpBusy
                              ? isEn ? 'Verifying...' : 'در حال تایید...'
                              : isEn ? 'Verify & Activate' : 'تایید و فعال‌سازی'}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: TRUSTED DEVICES */}
          {subTab === 'devices' && (
            <div className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-700/20">
                <div className="flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-indigo-500" />
                  <h2 className="text-sm font-bold">
                    {isEn ? 'Active 30-Day Trusted Browsers & Devices' : 'دستگاه‌ها و مرورگرهای مورد اعتماد فعال'}
                  </h2>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Trusted Devices' : 'دستگاه‌های مورد اعتماد'}
                    infoWhatEn="Browsers that passed 2FA verification and opted into 30-day device trust."
                    infoWhatFa="مرورگرهایی که پس از احراز هویت دو مرحله‌ای با گزینه اعتماد ۳۰ روزه ثبت شده‌اند."
                    infoWhyEn="Allows revoking stolen or shared workstations immediately from your account."
                    infoWhyFa="امکان لغو آنی دسترسی مرورگرهای گم‌شده یا اشتراکی از راه دور را فراهم می‌کند."
                    infoExampleEn="Revoke any unrecognized IP address immediately."
                    infoExampleFa="در صورت مشاهده آی‌پی ناشناس، فوراً دکمه لغو دسترسی را بزنید."
                  />
                </div>
                {trustedDevices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearAlerts();
                      setSecurityPromptMinimized(false);
                      setSecurityPrompt({ kind: 'revoke_all' });
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                      isLightMode
                        ? 'bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-700'
                        : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/30 text-rose-300'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Revoke All Devices' : 'لغو تمام دستگاه‌ها'}</span>
                  </button>
                )}
              </div>

              {trustedDevices.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Laptop className={`w-8 h-8 mx-auto ${isLightMode ? 'text-slate-400' : 'text-slate-600'}`} />
                  <p className={`text-xs font-semibold ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    {isEn ? 'No active trusted devices registered.' : 'هیچ دستگاه مورد اعتماد فعالی برای حساب شما ثبت نشده است.'}
                  </p>
                  <p className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                    {isEn
                      ? 'When you verify 2FA with "Trust this device for 30 days" checked, that browser appears here.'
                      : 'هنگام ورود با تایید دو مرحله‌ای و تیک گزینه «اعتماد ۳۰ روزه»، مرورگر مربوطه در این بخش نمایش داده می‌شود.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {trustedDevices.map((dev) => (
                    <div
                      key={dev.id}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold">
                            {summarizeUserAgent(dev.userAgent, isEn)}
                          </span>
                          {dev.isCurrent && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 font-bold">
                              {isEn ? 'Current Browser' : 'مرورگر فعلی'}
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] font-mono flex flex-wrap gap-x-4 gap-y-1 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                          <span>IP: {dev.ip || '-'}</span>
                          <span>
                            {isEn ? 'Last Used:' : 'آخرین استفاده:'}{' '}
                            {new Date(dev.lastUsedAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                          </span>
                          <span>
                            {isEn ? 'Expires:' : 'انقضا:'}{' '}
                            {new Date(dev.expiresAt).toLocaleDateString(isEn ? 'en-US' : 'fa-IR')}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          clearAlerts();
                          setSecurityPromptMinimized(false);
                          setSecurityPrompt({
                            kind: 'revoke_one',
                            deviceId: dev.id,
                            deviceLabel: `${summarizeUserAgent(dev.userAgent, isEn)} (${dev.ip || '-'})`,
                          });
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold shrink-0 cursor-pointer ${
                          isLightMode
                            ? 'bg-white hover:bg-rose-50 border-slate-300 hover:border-rose-300 text-rose-700'
                            : 'bg-slate-800 hover:bg-rose-500/20 border-slate-700 hover:border-rose-500/40 text-rose-300'
                        }`}
                      >
                        {isEn ? 'Revoke' : 'لغو دسترسی'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2.5: ACTIVE SESSIONS & PERSONAL SESSION DURATION */}
          {subTab === 'sessions' && profile && (
            <div className="space-y-5">
              {/* Card A: Personal Session Duration Override */}
              <form onSubmit={handleSavePersonalSessionTimeout} className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-700/20">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-500">
                      <Timer className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold flex items-center gap-1.5">
                        <span>{isEn ? 'My Session Open Duration' : 'مدت زمان باز ماندن نشست من'}</span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'Personal Session Timeout' : 'مدت زمان نشست شخصی'}
                          infoWhatEn="Configures how long your own browser sessions remain open before automatic logout, overriding the organization baseline if allowed."
                          infoWhatFa="مدت زمانی را تعیین می‌کند که نشست‌های مرورگر خودتان پیش از خروج خودکار باز می‌مانند و در صورت مجاز بودن، پیش‌فرض سازمان را شخصی‌سازی می‌کند."
                          infoWhyEn="Lets you keep sessions open during long shifts or tighten auto-logout on shared workstations."
                          infoWhyFa="به شما امکان می‌دهد متناسب با محیط کاری خود (سیستم شخصی امن یا سیستم مشترک) مدت باز ماندن نشست را دقیقاً کنترل کنید."
                          infoExampleEn="Organization Default (60 min) or Custom (e.g. 240 min / 8 hours)"
                          infoExampleFa="پیش‌فرض سازمان (۶۰ دقیقه) یا زمان دلخواه شخصی (مثلاً ۲۴۰ دقیقه / ۸ ساعت)"
                        />
                      </h2>
                      <p className={`text-[11px] ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn
                          ? 'Follow organization policy or set a custom duration for your account.'
                          : 'پیروی از تنظیمات پیش‌فرض سازمان یا تعیین مدت زمان اختصاصی برای حساب کاربری شما.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[11px] font-mono px-2.5 py-1 rounded-lg border font-semibold ${
                        isLightMode
                          ? 'bg-cyan-50 border-cyan-200 text-cyan-800'
                          : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                      }`}
                    >
                      {isEn ? 'Effective:' : 'موثر فعلی:'}{' '}
                      {formatSessionMinutesLabel(profile.effectiveSessionTimeoutMinutes ?? 60, isEn)}
                      {' · '}
                      {(profile.globalSessionTimeoutMode || 'idle') === 'fixed'
                        ? isEn ? 'Fixed' : 'ثابت'
                        : isEn ? 'Idle' : 'بیکاری'}
                    </span>
                  </div>
                </div>

                {profile.allowUserSessionTimeoutOverride === false ? (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                      isLightMode
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-amber-950/35 border-amber-500/30 text-amber-200'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">
                        {isEn
                          ? 'Session duration is locked by Organization Policy'
                          : 'مدت زمان نشست توسط سیاست مدیر سیستم قفل شده است'}
                      </p>
                      <p className="opacity-90 leading-relaxed">
                        {isEn
                          ? `Super Administrator enforces ${formatSessionMinutesLabel(profile.globalSessionTimeoutMinutes ?? 60, true)} (${profile.globalSessionTimeoutMode === 'fixed' ? 'fixed lifetime' : 'inactivity timeout'}) across all accounts.`
                          : `مدیر ارشد سیستم زمان ${formatSessionMinutesLabel(profile.globalSessionTimeoutMinutes ?? 60, false)} (${profile.globalSessionTimeoutMode === 'fixed' ? 'مدت ثابت از ورود' : 'بر اساس عدم فعالیت'}) را به صورت سراسری اعمال کرده است.`}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPersonalTimeoutMode('org_default')}
                        className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer ${
                          personalTimeoutMode === 'org_default'
                            ? isLightMode
                              ? 'bg-indigo-50 border-indigo-400 text-indigo-900'
                              : 'bg-indigo-950/40 border-indigo-500/60 text-indigo-100'
                            : isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold">
                            {isEn ? 'Use Organization Default' : 'استفاده از پیش‌فرض سازمان'}
                          </span>
                          {personalTimeoutMode === 'org_default' && <Check className="w-4 h-4 text-indigo-500" />}
                        </div>
                        <p className={`text-[11px] ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                          {isEn
                            ? `Currently ${formatSessionMinutesLabel(profile.globalSessionTimeoutMinutes ?? 60, true)}`
                            : `مقدار فعلی سازمان: ${formatSessionMinutesLabel(profile.globalSessionTimeoutMinutes ?? 60, false)}`}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPersonalTimeoutMode('custom')}
                        className={`p-3.5 rounded-xl border text-left rtl:text-right transition cursor-pointer ${
                          personalTimeoutMode === 'custom'
                            ? isLightMode
                              ? 'bg-cyan-50 border-cyan-400 text-cyan-900'
                              : 'bg-cyan-950/40 border-cyan-500/60 text-cyan-100'
                            : isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold">
                            {isEn ? 'Set My Personal Duration' : 'تنظیم زمان اختصاصی برای من'}
                          </span>
                          {personalTimeoutMode === 'custom' && <Check className="w-4 h-4 text-cyan-500" />}
                        </div>
                        <p className={`text-[11px] ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                          {(profile.maxUserSessionTimeoutMin ?? 10080) > 0
                            ? isEn
                              ? `Maximum allowed by org: ${formatSessionMinutesLabel(profile.maxUserSessionTimeoutMin ?? 10080, true)}`
                              : `حداکثر سقف مجاز سازمان: ${formatSessionMinutesLabel(profile.maxUserSessionTimeoutMin ?? 10080, false)}`
                            : isEn
                            ? 'Any custom duration (5 min up to unlimited)'
                            : 'تنظیم دلخواه از ۵ دقیقه تا نامحدود'}
                        </p>
                      </button>
                    </div>

                    {personalTimeoutMode === 'custom' && (
                      <div className="space-y-3">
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
                            { mins: 0, en: 'Unlimited', fa: 'نامحدود' },
                          ].map((opt) => {
                            const maxCap = profile.maxUserSessionTimeoutMin ?? 10080;
                            const isDisabledByCap =
                              maxCap > 0 && (opt.mins === 0 || opt.mins > maxCap);
                            const isSelected = personalTimeoutMin === opt.mins;
                            return (
                              <button
                                key={opt.mins}
                                type="button"
                                disabled={isDisabledByCap}
                                onClick={() => setPersonalTimeoutMin(opt.mins)}
                                className={`py-2 px-2.5 rounded-xl border text-xs font-mono transition text-center ${
                                  isDisabledByCap
                                    ? 'opacity-35 cursor-not-allowed border-slate-700/30 text-slate-500'
                                    : isSelected
                                    ? 'bg-cyan-600/25 border-cyan-500 text-cyan-400 font-bold cursor-pointer'
                                    : isLightMode
                                    ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer'
                                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600 cursor-pointer'
                                }`}
                              >
                                {isEn ? opt.en : opt.fa}
                              </button>
                            );
                          })}
                        </div>

                        <div
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                          }`}
                        >
                          <div className="text-xs">
                            <span className="font-semibold block">
                              {isEn ? 'Exact Duration in Minutes' : 'مقدار دقیق بر حسب دقیقه'}
                            </span>
                            <span className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                              {(profile.maxUserSessionTimeoutMin ?? 10080) > 0
                                ? isEn
                                  ? `Enter 5 to ${profile.maxUserSessionTimeoutMin} minutes`
                                  : `عددی بین ۵ تا ${profile.maxUserSessionTimeoutMin} دقیقه وارد نمایید`
                                : isEn
                                ? 'Enter 5 to 43,200 minutes, or 0 for unlimited'
                                : 'عددی بین ۵ تا ۴۳,۲۰۰ دقیقه، یا ۰ برای نامحدود وارد کنید'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="number"
                              min={(profile.maxUserSessionTimeoutMin ?? 10080) > 0 ? 5 : 0}
                              max={
                                (profile.maxUserSessionTimeoutMin ?? 10080) > 0
                                  ? profile.maxUserSessionTimeoutMin
                                  : 43200
                              }
                              value={personalTimeoutMin}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                if (!Number.isFinite(raw)) return;
                                const maxCap = profile.maxUserSessionTimeoutMin ?? 10080;
                                if (maxCap > 0) {
                                  setPersonalTimeoutMin(Math.min(maxCap, Math.max(5, Math.round(raw))));
                                } else {
                                  setPersonalTimeoutMin(raw <= 0 ? 0 : Math.min(43200, Math.round(raw)));
                                }
                              }}
                              className={`w-28 px-3 py-1.5 rounded-xl border text-xs font-mono text-center focus:outline-none ${inputSurface}`}
                            />
                            <span className="text-xs font-mono text-slate-400">
                              {isEn ? 'min' : 'دقیقه'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={savingSessionTimeout}
                        className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                      >
                        {savingSessionTimeout
                          ? isEn ? 'Saving...' : 'در حال ذخیره...'
                          : isEn ? 'Save My Session Duration' : 'ذخیره مدت زمان نشست'}
                      </button>
                    </div>
                  </div>
                )}
              </form>

              {/* Card B: Active & Historical Sessions Manager */}
              <div className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-700/20">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold flex items-center gap-1.5">
                        <span>{isEn ? 'My Sessions & Live Connections' : 'نشست‌های من و مدیریت اتصالات آنلاین'}</span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'Live Session Management' : 'مدیریت نشست‌های فعال'}
                          infoWhatEn="Displays every active and recent login session on your account with IP address, browser/OS, open duration, live tab count, and instant remote close."
                          infoWhatFa="تمامی نشست‌های فعال و اخیر حساب شما را به همراه آدرس IP، مرورگر/سیستم‌عامل، مدت باز بودن، تب‌های آنلاین و دکمه بستن فوری نمایش می‌دهد."
                          infoWhyEn="Enables immediate detection and termination of forgotten or unrecognized logins from other computers or mobile devices."
                          infoWhyFa="امکان شناسایی فوری و بستن از راه دور نشست‌های فراموش‌شده یا مشکوک در سیستم‌های دیگر را فراهم می‌کند."
                          infoExampleEn="Close a session opened from a secondary workstation or mobile browser immediately."
                          infoExampleFa="بستن فوری نشست بازمانده روی کامپیوتر دفتر یا مرورگر موبایل."
                        />
                      </h2>
                      <p className={`text-[11px] ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn
                          ? 'Inspect source IPs, connection duration, and terminate any online session instantly.'
                          : 'مشاهده آدرس‌های IP، زمان و مدت اتصال و بستن آنی هر نشست آنلاین.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void loadSessions(false)}
                      disabled={sessionsLoading}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                        isLightMode
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                      }`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${sessionsLoading ? 'animate-spin' : ''}`} />
                      <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
                    </button>
                    {sessions.some((s) => s.status === 'active' && !s.isCurrentSession) && (
                      <button
                        type="button"
                        onClick={() => {
                          clearAlerts();
                          setSecurityPromptMinimized(false);
                          setSecurityPrompt({ kind: 'close_other_sessions' });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Close All Other Sessions' : 'بستن سایر نشست‌های فعال'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    {
                      labelEn: 'Online Now',
                      labelFa: 'آنلاین هم‌اکنون',
                      value: sessionsSummary.onlineNowCount,
                      colorClass: isLightMode ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-emerald-300 bg-emerald-950/30 border-emerald-500/30',
                    },
                    {
                      labelEn: 'Open Sessions',
                      labelFa: 'نشست‌های باز',
                      value: sessionsSummary.activeCount,
                      colorClass: isLightMode ? 'text-cyan-700 bg-cyan-50 border-cyan-200' : 'text-cyan-300 bg-cyan-950/30 border-cyan-500/30',
                    },
                    {
                      labelEn: 'Open Browser Tabs',
                      labelFa: 'تب‌های باز مرورگر',
                      value: sessionsSummary.openTabsCount,
                      colorClass: isLightMode ? 'text-indigo-700 bg-indigo-50 border-indigo-200' : 'text-indigo-300 bg-indigo-950/30 border-indigo-500/30',
                    },
                    {
                      labelEn: 'Unique Source IPs',
                      labelFa: 'آدرس‌های IP یکتا',
                      value: sessionsSummary.uniqueIpsCount,
                      colorClass: isLightMode ? 'text-amber-800 bg-amber-50 border-amber-200' : 'text-amber-300 bg-amber-950/30 border-amber-500/30',
                    },
                  ].map((kpi) => (
                    <div key={kpi.labelEn} className={`p-3 rounded-xl border ${kpi.colorClass}`}>
                      <span className="text-[11px] font-semibold block opacity-85">
                        {isEn ? kpi.labelEn : kpi.labelFa}
                      </span>
                      <span className="text-lg font-mono font-bold mt-0.5 block">{kpi.value}</span>
                    </div>
                  ))}
                </div>

                {/* Filter & Search Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        { id: 'all', en: 'All Sessions', fa: 'همه نشست‌ها' },
                        { id: 'active', en: 'Active & Online', fa: 'فعال و آنلاین' },
                        { id: 'history', en: 'Closed & Expired', fa: 'بسته‌شده و منقضی' },
                      ] as { id: 'all' | 'active' | 'history'; en: string; fa: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSessionFilter(f.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                          sessionFilter === f.id
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {isEn ? f.en : f.fa}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                    <input
                      type="text"
                      value={sessionSearchQuery}
                      onChange={(e) => setSessionSearchQuery(e.target.value)}
                      placeholder={isEn ? 'Search IP, browser, OS...' : 'جستجوی IP، مرورگر یا سیستم...'}
                      className={`w-full ps-8 pe-3 py-1.5 rounded-xl border text-xs focus:outline-none ${inputSurface}`}
                    />
                  </div>
                </div>

                {/* Sessions List */}
                {sessionsLoading && sessions.length === 0 ? (
                  <div className="py-10 text-center">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-cyan-500" />
                    <p className={`text-xs ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                      {isEn ? 'Loading session history...' : 'در حال بارگذاری نشست‌های کاربری...'}
                    </p>
                  </div>
                ) : filteredSessions.length === 0 ? (
                  <div className="py-10 text-center space-y-1.5">
                    <Monitor className={`w-8 h-8 mx-auto ${isLightMode ? 'text-slate-400' : 'text-slate-600'}`} />
                    <p className={`text-xs font-semibold ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                      {isEn ? 'No sessions match the selected filter.' : 'نشستی مطابق با فیلتر انتخاب‌شده یافت نشد.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredSessions.map((sess) => {
                      const DeviceIcon =
                        sess.deviceType === 'mobile'
                          ? Smartphone
                          : sess.deviceType === 'tablet'
                          ? Tablet
                          : sess.deviceType === 'desktop'
                          ? Monitor
                          : Globe;
                      const isActive = sess.status === 'active';
                      const isOnline = isActive && sess.livePresence === 'online';

                      return (
                        <div
                          key={sess.sessionId}
                          className={`p-4 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition ${
                            sess.isCurrentSession && isActive
                              ? isLightMode
                                ? 'bg-emerald-50/60 border-emerald-300'
                                : 'bg-emerald-950/20 border-emerald-500/40'
                              : isActive
                              ? isLightMode
                                ? 'bg-slate-50 border-slate-200'
                                : 'bg-slate-950/65 border-slate-800'
                              : isLightMode
                              ? 'bg-slate-50/50 border-slate-200/70 opacity-85'
                              : 'bg-slate-950/40 border-slate-800/60 opacity-85'
                          }`}
                        >
                          <div className="flex items-start gap-3.5 min-w-0 flex-1">
                            <div
                              className={`p-2.5 rounded-xl border shrink-0 mt-0.5 ${
                                isOnline
                                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                                  : isActive
                                  ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-500'
                                  : isLightMode
                                  ? 'bg-slate-200/70 border-slate-300 text-slate-500'
                                  : 'bg-slate-800 border-slate-700 text-slate-400'
                              }`}
                            >
                              <DeviceIcon className="w-5 h-5" />
                            </div>

                            <div className="space-y-2 min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold">
                                  {sess.browserLabel} · {sess.osLabel}
                                </span>

                                {sess.isCurrentSession && isActive && (
                                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-500 border border-emerald-500/40 font-bold">
                                    {isEn ? 'Current Session' : 'نشست فعلی شما'}
                                  </span>
                                )}

                                {isOnline ? (
                                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 font-bold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    {isEn
                                      ? `Online Now${sess.activeTabsCount > 0 ? ` (${sess.activeTabsCount} tab${sess.activeTabsCount > 1 ? 's' : ''})` : ''}`
                                      : `آنلاین هم‌اکنون${sess.activeTabsCount > 0 ? ` (${sess.activeTabsCount} تب)` : ''}`}
                                  </span>
                                ) : isActive ? (
                                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30 font-bold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                    {isEn ? 'Active (Idle)' : 'باز (بیکار)'}
                                  </span>
                                ) : sess.status === 'revoked' ? (
                                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 border border-rose-500/30 font-bold">
                                    {isEn ? 'Closed by User' : 'بسته‌شده توسط کاربر'}
                                  </span>
                                ) : sess.status === 'expired' ? (
                                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-500/15 text-orange-500 border border-orange-500/30 font-bold">
                                    {isEn ? 'Expired' : 'منقضی‌شده'}
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-500/15 text-slate-400 border border-slate-500/30 font-bold">
                                    {isEn ? 'Signed Out' : 'خروج دستی'}
                                  </span>
                                )}

                                <span
                                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                    isLightMode
                                      ? 'bg-white border-slate-300 text-slate-600'
                                      : 'bg-slate-900 border-slate-700 text-slate-400'
                                  }`}
                                >
                                  {sess.authMethod === 'ad' ? 'AD' : 'LOCAL'}
                                </span>
                              </div>

                              <div
                                className={`text-[11px] font-mono grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-4 gap-y-1.5 ${
                                  isLightMode ? 'text-slate-600' : 'text-slate-400'
                                }`}
                              >
                                <div>
                                  <span className="opacity-70">{isEn ? 'IP:' : 'آدرس IP:'}</span>{' '}
                                  <span className={isLightMode ? 'text-slate-900 font-semibold' : 'text-slate-200 font-semibold'}>
                                    {sess.ipAddress}
                                  </span>
                                </div>
                                <div>
                                  <span className="opacity-70">{isEn ? 'Signed In:' : 'زمان ورود:'}</span>{' '}
                                  <span>{new Date(sess.loggedInAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')}</span>
                                </div>
                                <div>
                                  <span className="opacity-70">{isEn ? 'Open Duration:' : 'مدت اتصال:'}</span>{' '}
                                  <span className={isLightMode ? 'text-cyan-700 font-semibold' : 'text-cyan-300 font-semibold'}>
                                    {formatDurationSeconds(sess.durationSec, isEn)}
                                  </span>
                                </div>
                                <div>
                                  <span className="opacity-70">{isEn ? 'Last Activity:' : 'آخرین فعالیت:'}</span>{' '}
                                  <span>{new Date(sess.lastActivityAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')}</span>
                                </div>
                              </div>

                              <div className={`text-[11px] font-mono flex flex-wrap gap-x-4 gap-y-1 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                {isActive ? (
                                  <span>
                                    {isEn ? 'Policy:' : 'سیاست نشست:'}{' '}
                                    {sess.timeoutMinutes <= 0
                                      ? isEn
                                        ? 'Unlimited'
                                        : 'نامحدود'
                                      : `${sess.timeoutMinutes} ${isEn ? 'min' : 'دقیقه'} (${
                                          sess.timeoutMode === 'fixed'
                                            ? isEn ? 'Fixed' : 'ثابت'
                                            : isEn ? 'Idle' : 'بیکاری'
                                        })`}
                                    {sess.expiresAt
                                      ? ` · ${isEn ? 'Expires:' : 'انقضا:'} ${new Date(sess.expiresAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')}`
                                      : ''}
                                  </span>
                                ) : (
                                  <span>
                                    {sess.closedAt
                                      ? `${isEn ? 'Closed:' : 'زمان بسته شدن:'} ${new Date(sess.closedAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')}`
                                      : ''}
                                    {sess.closeReason ? ` · ${sess.closeReason}` : ''}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {isActive && (
                            <div className="shrink-0 flex items-center justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  clearAlerts();
                                  setSecurityPromptMinimized(false);
                                  setSecurityPrompt({
                                    kind: 'close_session',
                                    sessionId: sess.sessionId,
                                    sessionLabel: `${sess.browserLabel} · ${sess.osLabel} (${sess.ipAddress})`,
                                    isCurrentSession: sess.isCurrentSession,
                                  });
                                }}
                                className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                                  isLightMode
                                    ? 'bg-white hover:bg-rose-50 border-rose-300 text-rose-700'
                                    : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-300'
                                }`}
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>{isEn ? 'Close Session' : 'بستن نشست'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: NOTIFICATIONS, EMAIL ALERTS & QUIET HOURS */}
          {subTab === 'notifications' && (
            <div className="space-y-5">
            <form onSubmit={handleSaveNotifications} className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Inbox Notification Category Toggles */}
                <div className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-700/20">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-cyan-500" />
                      <h2 className="text-sm font-bold">
                        {isEn ? 'Inbox Category Preferences' : 'تنظیمات دریافت دسته‌بندی اعلانات'}
                      </h2>
                    </div>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Notification Channels' : 'دسته‌بندی اعلانات'}
                      infoWhatEn="Controls which non-critical alert feeds generate Inbox notifications for your account."
                      infoWhatFa="تعیین می‌کند کدام یک از رویدادهای غیربحرانی برای حساب شما اعلان صندوق بسازند."
                      infoWhyEn="Reduces alert fatigue while keeping critical security and approval notices guaranteed."
                      infoWhyFa="از شلوغی صندوق اعلانات جلوگیری کرده و هم‌زمان هشدارهای حیاتی و امنیتی را همیشه حفظ می‌کند."
                      infoExampleEn="Keep System Alerts and Security 2FA enabled for infrastructure engineers."
                      infoExampleFa="برای کارشناسان شبکه، فعال بودن هشدارهای سیستمی و امنیتی توصیه می‌شود."
                    />
                  </div>

                  <div className="space-y-2.5">
                    {(
                      [
                        {
                          key: 'system_alert',
                          labelEn: 'System & Daemon Operational Alerts (Non-Critical)',
                          labelFa: 'هشدارهای عملیاتی سرویس‌ها (بکاپ، لایسنس و سیستم)',
                        },
                        {
                          key: 'direct_message',
                          labelEn: '1:1 Direct Message Inbox Notifications',
                          labelFa: 'اعلان صندوق پیام‌های مستقیم (1:1)',
                        },
                        {
                          key: 'channel_message',
                          labelEn: 'Team Channel Message Notifications',
                          labelFa: 'اعلان پیام‌های کانال‌های تیمی',
                        },
                        {
                          key: 'announcement',
                          labelEn: 'Standard Team Announcements (Non-Mandatory)',
                          labelFa: 'اطلاعیه‌های عمومی تیمی (غیرالزامی)',
                        },
                        {
                          key: 'desktop_sound',
                          labelEn: 'Live Audio Chime for Incoming Alerts',
                          labelFa: 'پخش صدای هشدار هنگام دریافت اعلان جدید',
                        },
                      ] as { key: keyof UserNotifyChannelPrefs; labelEn: string; labelFa: string }[]
                    ).map((item) => (
                      <label
                        key={item.key}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer ${
                          isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                        }`}
                      >
                        <span className="text-xs font-medium">{isEn ? item.labelEn : item.labelFa}</span>
                        <input
                          type="checkbox"
                          checked={notifyChannels[item.key] !== false}
                          onChange={(e) =>
                            setNotifyChannels((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                        />
                      </label>
                    ))}
                    <p className={`text-[11px] pt-1 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Note: Critical severity alerts, 2FA security events, and mandatory read-receipt announcements are always delivered for audit compliance.'
                        : 'نکته: هشدارهای سطح بحرانی (Critical)، رویدادهای امنیتی 2FA و اطلاعیه‌های نیازمند تایید رسمی (Acknowledge) همیشه ارسال می‌شوند.'}
                    </p>
                  </div>
                </div>

                {/* Email Notification Category Toggles */}
                <div className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-700/20">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-indigo-500" />
                      <h2 className="text-sm font-bold">
                        {isEn ? 'Email Notification Preferences' : 'تنظیمات ارسال ایمیل اعلانات'}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const allOn = Object.values(emailChannels).every((v) => v !== false);
                          const nextVal = !allOn;
                          setEmailChannels({
                            system_alert: nextVal,
                            security_2fa: nextVal,
                            direct_message: nextVal,
                            channel_message: nextVal,
                            announcement: nextVal,
                            approval_request: nextVal,
                          });
                        }}
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer transition ${
                          isLightMode
                            ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                        }`}
                      >
                        {Object.values(emailChannels).every((v) => v !== false)
                          ? isEn
                            ? 'Uncheck All'
                            : 'لغو همه'
                          : isEn
                          ? 'Enable All'
                          : 'انتخاب همه'}
                      </button>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'Email Notifications' : 'ارسال ایمیل اعلانات'}
                        infoWhatEn="Controls which notification categories automatically forward an email copy to your registered account email."
                        infoWhatFa="تعیین می‌کند برای کدام دسته‌بندی‌ها علاوه بر صندوق داخلی، یک نسخه ایمیل نیز به آدرس ایمیل ثبت‌شده شما ارسال شود."
                        infoWhyEn="Delivers important team chats, system alerts, and approval requests directly to your inbox via the Outgoing Mail Server & SMTP Account."
                        infoWhyFa="پیام‌های تیمی، هشدارهای سیستم و درخواست‌های تایید را مستقیماً از طریق تنظیمات سرور ایمیل خروجی (SMTP) به ایمیل شما می‌فرستد."
                        infoExampleEn="All categories default to enabled; uncheck Chat Channels if you only want email for Critical Alerts and Approvals."
                        infoExampleFa="به‌صورت پیش‌فرض همه موارد فعال است؛ در صورت نیاز می‌توانید ارسال ایمیل برای چت‌ها یا سایر بخش‌ها را غیرفعال کنید."
                      />
                    </div>
                  </div>

                  {/* Recipient & SMTP Gateway Readiness Indicator */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11px] ${
                      isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Mail className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                        {isEn ? 'Target Email:' : 'ایمیل مقصد:'}
                      </span>
                      <span className="font-mono font-semibold truncate">{profile?.email || '-'}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10px] border ${
                        profile?.smtpConfigured
                          ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                      }`}
                    >
                      {profile?.smtpConfigured
                        ? isEn
                          ? 'SMTP Configured'
                          : 'سرور SMTP آماده است'
                        : isEn
                        ? 'SMTP Not Configured'
                        : 'SMTP پیکربندی نشده'}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {(
                      [
                        {
                          key: 'system_alert',
                          labelEn: 'Email for System & Daemon Operational Alerts',
                          labelFa: 'ایمیل هشدارهای عملیاتی سرویس‌ها (بکاپ، لایسنس و سیستم)',
                        },
                        {
                          key: 'security_2fa',
                          labelEn: 'Email for Security, Audit & Authentication Alerts',
                          labelFa: 'ایمیل هشدارهای امنیتی، ممیزی و رویدادهای ورود',
                        },
                        {
                          key: 'direct_message',
                          labelEn: 'Email for 1:1 Direct Chat Messages',
                          labelFa: 'ایمیل پیام‌های چت مستقیم (1:1)',
                        },
                        {
                          key: 'channel_message',
                          labelEn: 'Email for Team Channel Chat Messages',
                          labelFa: 'ایمیل پیام‌های گفتگو و کانال‌های تیمی',
                        },
                        {
                          key: 'announcement',
                          labelEn: 'Email for Team Announcements & Broadcasts',
                          labelFa: 'ایمیل اطلاعیه‌های عمومی و سازمانی تیم',
                        },
                        {
                          key: 'approval_request',
                          labelEn: 'Email for Approval Requests & Change Decisions',
                          labelFa: 'ایمیل درخواست‌ها و نتایج تاییدیه‌های دو مرحله‌ای',
                        },
                      ] as { key: keyof UserEmailNotifyPrefs; labelEn: string; labelFa: string }[]
                    ).map((item) => (
                      <label
                        key={item.key}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer ${
                          isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                        }`}
                      >
                        <span className="text-xs font-medium">{isEn ? item.labelEn : item.labelFa}</span>
                        <input
                          type="checkbox"
                          checked={emailChannels[item.key] !== false}
                          onChange={(e) =>
                            setEmailChannels((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                        />
                      </label>
                    ))}
                    <p className={`text-[11px] pt-1 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Emails are delivered using the Outgoing Mail Server & SMTP Account settings. Ensure your account uses a valid routable email address.'
                        : 'ایمیل‌ها از طریق تنظیمات «Outgoing Mail Server & SMTP Account» ارسال می‌شوند. برای دریافت، باید آدرس ایمیل معتبر (غیرداخلی) در پروفایل شما ثبت شده باشد.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Quiet Hours & Save Bar */}
              <div className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-700/20">
                  <div className="flex items-center gap-2">
                    <Moon className="w-4 h-4 text-indigo-500" />
                    <h2 className="text-sm font-bold">
                      {isEn ? 'Quiet Hours Schedule' : 'زمان‌بندی ساعات سکوت (Quiet Hours)'}
                    </h2>
                  </div>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Quiet Hours' : 'ساعات سکوت'}
                    infoWhatEn="Suppresses notification chimes during off-shift hours while preserving full Inbox records."
                    infoWhatFa="پخش صدای هشدار و حواس‌پرتی در ساعات غیرکاری را متوقف می‌کند بدون آنکه پیام‌ها حذف شوند."
                    infoWhyEn="Respects shift rotation boundaries for NOC/IT engineers."
                    infoWhyFa="به کارشناسان شیفت و تیم IT کمک می‌کند در ساعات استراحت مزاحمت صوتی نداشته باشند."
                    infoExampleEn="22:00 to 07:00 (Asia/Tehran)"
                    infoExampleFa="از ۲۲:۰۰ تا ۰۷:۰۰ (منطقه زمانی Asia/Tehran)"
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                  <div className="lg:col-span-5">
                    <label
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer ${
                        isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <div>
                        <span className="text-xs font-bold block">
                          {isEn ? 'Enable Scheduled Quiet Hours' : 'فعال‌سازی زمان‌بندی ساعات سکوت'}
                        </span>
                        <span className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                          {isEn
                            ? 'Notifications stay archived/unread in Inbox with audio muted.'
                            : 'پیام‌ها در صندوق ذخیره می‌شوند ولی صدای اعلان در این بازه غیرفعال است.'}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={quietHours.enabled}
                        onChange={(e) => setQuietHours((prev) => ({ ...prev, enabled: e.target.checked }))}
                        className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{isEn ? 'Start Time' : 'ساعت شروع'}</span>
                    </label>
                    <input
                      type="time"
                      value={quietHours.startHour}
                      disabled={!quietHours.enabled}
                      onChange={(e) => setQuietHours((prev) => ({ ...prev, startHour: e.target.value }))}
                      className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-none disabled:opacity-50 ${inputSurface}`}
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{isEn ? 'End Time' : 'ساعت پایان'}</span>
                    </label>
                    <input
                      type="time"
                      value={quietHours.endHour}
                      disabled={!quietHours.enabled}
                      onChange={(e) => setQuietHours((prev) => ({ ...prev, endHour: e.target.value }))}
                      className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-none disabled:opacity-50 ${inputSurface}`}
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Schedule Timezone' : 'منطقه زمانی (Timezone)'}
                    </label>
                    <select
                      value={quietHours.timezone}
                      disabled={!quietHours.enabled}
                      onChange={(e) => setQuietHours((prev) => ({ ...prev, timezone: e.target.value }))}
                      className={`w-full px-3 py-2.5 rounded-xl border text-xs font-mono focus:outline-none disabled:opacity-50 ${inputSurface}`}
                    >
                      {COMMON_TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full sm:w-auto py-2.5 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    {saving
                      ? isEn
                        ? 'Saving Preferences...'
                        : 'در حال ذخیره...'
                      : isEn
                      ? 'Save Notification & Email Preferences'
                      : 'ذخیره تنظیمات اعلانات و ایمیل'}
                  </button>
                </div>
              </div>
            </form>

            {/* HelpDesk Failure & Alert Email Routing Controls (Default OFF + Recipient Picker) */}
            <HelpdeskNotificationSettingsCard isEn={isEn} isLightMode={isLightMode} />
            </div>
          )}
        </>
      )}

      {/* ONE-TIME BACKUP RECOVERY CODES MODAL (MODAL_GUIDELINES.md Compliant) */}
      {backupCodesModalOpen &&
        !backupCodesModalMinimized &&
        createPortal(
          <div className="fixed top-0 left-0 right-0 bottom-8 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div
              className={`border rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
                backupCodesModalMaximized ? 'w-full h-full max-w-none max-h-none' : 'w-full max-w-lg max-h-[88vh]'
              } ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
              dir={isRtl ? 'rtl' : 'ltr'}
            >
              <div
                className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 shrink-0 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <KeyRound className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-sm font-bold truncate">
                    {isEn ? 'Save Your 2FA Recovery Backup Codes' : 'ذخیره کدهای پشتیبان بازیابی 2FA'}
                  </span>
                </div>
                <ModalHeaderControls
                  isEn={isEn}
                  isLightMode={isLightMode}
                  isMaximized={backupCodesModalMaximized}
                  onMaximizeToggle={() => setBackupCodesModalMaximized((p) => !p)}
                  onMinimize={() => setBackupCodesModalMinimized(true)}
                  onClose={() => setBackupCodesModalOpen(false)}
                />
              </div>

              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                <div
                  className={`p-3 rounded-xl border text-xs leading-relaxed ${
                    isLightMode
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-amber-950/40 border-amber-500/30 text-amber-200'
                  }`}
                >
                  {isEn
                    ? 'Store these single-use codes securely. For security, they are hashed on the server and will NOT be shown again after closing this window.'
                    : 'این کدهای یک‌بارمصرف را در جای امن نگهداری کنید. به دلایل امنیتی، صرفاً هش آن‌ها در سرور ذخیره شده و پس از بستن این پنجره مجدداً نمایش داده نخواهند شد.'}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {generatedBackupCodes.map((code) => (
                    <div
                      key={code}
                      className={`px-3 py-2 rounded-xl border font-mono text-sm font-bold text-center tracking-wider ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-cyan-300'
                      }`}
                    >
                      {code}
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2.5 pt-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleCopyText(generatedBackupCodes.join('\n'), 'backup')}
                    className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      isLightMode
                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                  >
                    {copiedBackupCodes ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedBackupCodes ? (isEn ? 'Copied All' : 'همه کپی شدند') : (isEn ? 'Copy All' : 'کپی همه')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadBackupCodes}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Download .TXT' : 'دانلود فایل .TXT'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* SECURITY VERIFICATION / CONFIRMATION MODAL (MODAL_GUIDELINES.md Compliant) */}
      {securityPrompt &&
        !securityPromptMinimized &&
        createPortal(
          <div className="fixed top-0 left-0 right-0 bottom-8 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={handleConfirmSecurityPrompt}
              className={`border rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
                securityPromptMaximized ? 'w-full h-full max-w-none max-h-none' : 'w-full max-w-md max-h-[85vh]'
              } ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
              dir={isRtl ? 'rtl' : 'ltr'}
            >
              <div
                className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 shrink-0 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="text-sm font-bold truncate">
                    {securityPrompt.kind === 'revoke_one'
                      ? isEn ? 'Revoke Trusted Device' : 'لغو دستگاه مورد اعتماد'
                      : securityPrompt.kind === 'revoke_all'
                      ? isEn ? 'Revoke All Trusted Devices' : 'لغو همه دستگاه‌های مورد اعتماد'
                      : securityPrompt.kind === 'close_session'
                      ? isEn ? 'Close Active Panel Session' : 'بستن نشست فعال پنل'
                      : securityPrompt.kind === 'close_other_sessions'
                      ? isEn ? 'Close All Other Active Sessions' : 'بستن سایر نشست‌های فعال'
                      : securityPrompt.kind === 'regen_backup'
                      ? isEn ? 'Confirm Backup Code Regeneration' : 'تایید تولید مجدد کدهای پشتیبان'
                      : isEn ? 'Confirm Security Change' : 'تایید تغییر تنظیمات امنیتی'}
                  </span>
                </div>
                <ModalHeaderControls
                  isEn={isEn}
                  isLightMode={isLightMode}
                  isMaximized={securityPromptMaximized}
                  onMaximizeToggle={() => setSecurityPromptMaximized((p) => !p)}
                  onMinimize={() => setSecurityPromptMinimized(true)}
                  onClose={() => {
                    setSecurityPrompt(null);
                    setSecurityPromptInput('');
                  }}
                />
              </div>

              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {securityPrompt.kind === 'revoke_one' ? (
                  <p className="text-xs leading-relaxed">
                    {isEn
                      ? `Revoke 30-day trust for "${securityPrompt.deviceLabel}"? That browser will require 2FA verification on next login.`
                      : `آیا دسترسی ۳۰ روزه دستگاه «${securityPrompt.deviceLabel}» لغو شود؟ مرورگر مربوطه در ورود بعدی ملزم به تایید دو مرحله‌ای خواهد شد.`}
                  </p>
                ) : securityPrompt.kind === 'revoke_all' ? (
                  <p className="text-xs leading-relaxed">
                    {isEn
                      ? 'Revoke ALL trusted devices across your account? Every browser will require 2FA verification on next sign-in.'
                      : 'آیا تمام دستگاه‌های مورد اعتماد حساب شما لغو شوند؟ همه مرورگرها در ورود بعدی نیازمند کد تایید دو مرحله‌ای خواهند بود.'}
                  </p>
                ) : securityPrompt.kind === 'close_session' ? (
                  <p className="text-xs leading-relaxed">
                    {securityPrompt.isCurrentSession
                      ? isEn
                        ? `Close your CURRENT active session ("${securityPrompt.sessionLabel}")? This browser tab will be signed out immediately.`
                        : `آیا نشست فعلی خود («${securityPrompt.sessionLabel}») را می‌بندید؟ همین مرورگر بلافاصله از پنل خارج خواهد شد.`
                      : isEn
                      ? `Close active session "${securityPrompt.sessionLabel}"? Its live connection and bearer token will be terminated immediately.`
                      : `آیا نشست فعال «${securityPrompt.sessionLabel}» بسته شود؟ اتصال زنده و توکن آن بلافاصله باطل و قطع خواهد شد.`}
                  </p>
                ) : securityPrompt.kind === 'close_other_sessions' ? (
                  <p className="text-xs leading-relaxed">
                    {isEn
                      ? 'Close ALL other active sessions on your account while keeping this current browser signed in?'
                      : 'آیا تمامی نشست‌های فعال دیگر در سایر مرورگرها و دستگاه‌ها بسته شوند و فقط همین نشست فعلی باز بماند؟'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs leading-relaxed">
                      {securityPrompt.kind === 'regen_backup'
                        ? isEn
                          ? 'Previous unused backup codes will be permanently invalidated. Enter your current 6-digit Authenticator code or account password to continue.'
                          : 'کدهای پشتیبان قبلی باطل خواهند شد. لطفاً کد ۶ رقمی Authenticator یا رمز عبور فعلی خود را وارد نمایید.'
                        : isEn
                        ? 'Enter your current 6-digit Authenticator code, a recovery backup code, or your account password to confirm changing your 2FA method.'
                        : 'جهت تایید تغییر یا غیرفعال‌سازی TOTP، کد ۶ رقمی Authenticator، کد پشتیبان یا رمز عبور فعلی حساب خود را وارد کنید.'}
                    </p>
                    <input
                      type="text"
                      autoFocus
                      required
                      value={securityPromptInput}
                      onChange={(e) => setSecurityPromptInput(e.target.value)}
                      placeholder={isEn ? '6-digit code or current password' : 'کد ۶ رقمی یا رمز عبور فعلی'}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono focus:outline-none ${inputSurface}`}
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSecurityPrompt(null);
                      setSecurityPromptInput('');
                    }}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {isEn ? 'Cancel' : 'انصراف'}
                  </button>
                  <button
                    type="submit"
                    disabled={totpBusy}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {totpBusy
                      ? isEn ? 'Processing...' : 'در حال پردازش...'
                      : isEn ? 'Confirm' : 'تایید و اجرا'}
                  </button>
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
