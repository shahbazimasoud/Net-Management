import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  KeyRound,
  RefreshCw,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Search,
  Lock,
  Unlock,
  UserX,
  Clock,
  Server,
  Monitor,
  AppWindow,
  FolderKey,
  Sparkles,
  Copy,
  Check,
  X,
  Eraser,
} from 'lucide-react';
import {
  HelpdeskCredentialsInspectResult,
  HelpdeskCredentialEntry,
  HelpdeskCredentialCategory,
  HelpdeskCredentialActionPayload,
  HelpdeskCredentialActionResult,
} from '../../services/api';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';

export interface CredentialManagerTabProps {
  isLightMode: boolean;
  isEn: boolean;
  targetIp: string;
  hasCredentials: boolean;
  canManageCredentials: boolean;
  data: HelpdeskCredentialsInspectResult | null;
  loading: boolean;
  error: string | null;
  actionResult: HelpdeskCredentialActionResult | null;
  actionError: string | null;
  busyKey: string | null;
  onInspect: () => void;
  onExecuteAction: (payload: HelpdeskCredentialActionPayload, busyToken: string) => Promise<void>;
}

type ConfirmDialogState = {
  title: string;
  subtitle: string;
  actionPayload: HelpdeskCredentialActionPayload;
  busyToken: string;
  previewTargets: string[];
  hasSensitiveWarning?: boolean;
  runKlistPurge?: boolean;
  includeSensitive?: boolean;
  dangerTone?: 'rose' | 'amber';
};

function formatDateTime(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function getCategoryMeta(
  cat: HelpdeskCredentialCategory,
  isEn: boolean,
  isLightMode: boolean
): { label: string; badgeClass: string } {
  switch (cat) {
    case 'network_smb':
      return {
        label: isEn ? 'Network / SMB' : 'شبکه و شیرفولدر (SMB)',
        badgeClass: isLightMode
          ? 'bg-sky-50 text-sky-800 border-sky-200'
          : 'bg-sky-500/15 text-sky-300 border-sky-500/30',
      };
    case 'rdp':
      return {
        label: isEn ? 'Remote Desktop (RDP)' : 'ریموت دسکتاپ (RDP)',
        badgeClass: isLightMode
          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
          : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
      };
    case 'office_m365':
      return {
        label: isEn ? 'Office / M365 / Teams' : 'آفیس / M365 / Teams',
        badgeClass: isLightMode
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      };
    case 'system_sensitive':
      return {
        label: isEn ? 'System / Protected' : 'سیستمی (حساس)',
        badgeClass: isLightMode
          ? 'bg-rose-50 text-rose-800 border-rose-200'
          : 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      };
    default:
      return {
        label: isEn ? 'App / Generic' : 'اپلیکیشن / عمومی',
        badgeClass: isLightMode
          ? 'bg-slate-100 text-slate-700 border-slate-200'
          : 'bg-slate-800 text-slate-300 border-slate-700',
      };
  }
}

export const CredentialManagerTab: React.FC<CredentialManagerTabProps> = ({
  isLightMode,
  isEn,
  targetIp,
  hasCredentials,
  canManageCredentials,
  data,
  loading,
  error,
  actionResult,
  actionError,
  busyKey,
  onInspect,
  onExecuteAction,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | HelpdeskCredentialCategory>('all');
  const [staleOnly, setStaleOnly] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);

  useEffect(() => {
    if (!confirmState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyKey) {
        setConfirmState(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmState, busyKey]);

  const cardBg = isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-slate-800';
  const subCardBg = isLightMode ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-950/60 border-slate-800';
  const textMain = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const entries = data?.entries || [];

  const categoryCounts = useMemo(() => {
    const counts: Record<HelpdeskCredentialCategory, number> = {
      network_smb: 0,
      office_m365: 0,
      rdp: 0,
      app_generic: 0,
      system_sensitive: 0,
    };
    for (const e of entries) {
      counts[e.category] = (counts[e.category] || 0) + 1;
    }
    return counts;
  }, [entries]);

  const safeStaleEntries = useMemo(
    () => entries.filter((e) => e.isStale && !e.isProtectedSystem),
    [entries]
  );
  const allStaleEntries = useMemo(() => entries.filter((e) => e.isStale), [entries]);
  const networkSmbEntries = useMemo(
    () => entries.filter((e) => e.category === 'network_smb'),
    [entries]
  );
  const officeEntries = useMemo(
    () => entries.filter((e) => e.category === 'office_m365'),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (staleOnly && !e.isStale) return false;
      if (!q) return true;
      return (
        e.targetName.toLowerCase().includes(q) ||
        e.userName.toLowerCase().includes(q) ||
        e.targetAlias.toLowerCase().includes(q) ||
        e.comment.toLowerCase().includes(q) ||
        e.typeLabel.toLowerCase().includes(q)
      );
    });
  }, [entries, categoryFilter, staleOnly, search]);

  const handleCopyTarget = (entry: HelpdeskCredentialEntry) => {
    try {
      navigator.clipboard?.writeText(entry.targetName);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1400);
    } catch {}
  };

  const openDeleteSingleConfirm = (entry: HelpdeskCredentialEntry) => {
    setConfirmState({
      title: isEn ? 'Delete Cached Windows Credential?' : 'حذف کرندشیال کش‌شده ویندوز؟',
      subtitle: isEn
        ? `This removes only the saved credential target "${entry.targetName}" from user ${data?.loggedInUser || 'session'}. Windows will prompt for their current password on next access.`
        : `فقط کرندشیال ذخیره‌شده با هدف «${entry.targetName}» از نشست کاربر ${data?.loggedInUser || 'جاری'} حذف می‌شود و سیستم در اتصال بعدی رمز جدید کاربر را درخواست خواهد کرد.`,
      actionPayload: { action: 'delete_single', targetName: entry.targetName },
      busyToken: `del:${entry.id}`,
      previewTargets: [entry.targetName],
      hasSensitiveWarning: entry.isProtectedSystem,
      dangerTone: entry.isProtectedSystem ? 'rose' : 'amber',
    });
  };

  const openPresetConfirm = (preset: 'purge_stale' | 'purge_network_auth' | 'purge_office_m365') => {
    if (preset === 'purge_stale') {
      const targets = safeStaleEntries.map((e) => e.targetName);
      setConfirmState({
        title: isEn ? 'Clear Stale Cached Credentials' : 'پاک‌سازی کرندشیال‌های قدیمی (Stale)',
        subtitle: isEn
          ? `Removes cached credentials created before the user's last password change (${formatDateTime(data?.pwdLastSetIso, isEn)}). Protected system tokens are excluded by default.`
          : `کرندشیال‌هایی که پیش از آخرین تغییر رمز کاربر (${formatDateTime(data?.pwdLastSetIso, isEn)}) ذخیره شده‌اند را حذف می‌کند. توکن‌های حساس سیستم‌عامل به‌طور پیش‌فرض مستثنی هستند.`,
        actionPayload: { action: 'purge_stale', includeSensitive: false },
        busyToken: 'preset:purge_stale',
        previewTargets: targets,
        includeSensitive: false,
        dangerTone: 'amber',
      });
    } else if (preset === 'purge_network_auth') {
      const targets = networkSmbEntries.map((e) => e.targetName);
      setConfirmState({
        title: isEn ? 'Reset Network & SMB Authentication Cache' : 'بازنشانی کش احراز هویت شبکه و شیرفولدر (SMB + Kerberos)',
        subtitle: isEn
          ? 'Deletes cached Domain/SMB credentials (file/print servers) and flushes Kerberos tickets (klist purge) so the workstation re-authenticates cleanly with the latest AD password.'
          : 'کرندشیال‌های کش‌شده دامین و پوشه‌های اشتراکی (SMB/Print) را حذف کرده و تیکت‌های Kerberos کاربر را با دستور klist purge بازنشانی می‌کند تا اتصال بعدی با رمز جدید برقرار شود.',
        actionPayload: { action: 'purge_network_auth', runKlistPurge: true },
        busyToken: 'preset:purge_network_auth',
        previewTargets: targets,
        runKlistPurge: true,
        dangerTone: 'amber',
      });
    } else {
      const targets = officeEntries.map((e) => e.targetName);
      setConfirmState({
        title: isEn ? 'Clear Office / M365 / Teams Cached Credentials' : 'پاک‌سازی کش کرندشیال آفیس، Outlook و Teams',
        subtitle: isEn
          ? 'Removes cached Microsoft Office, Outlook, OneDrive, and Teams entries from Windows Credential Manager to resolve repeated password prompts after a password reset.'
          : 'ورودی‌های ذخیره‌شده Microsoft Office، Outlook، OneDrive و Teams را از Credential Manager حذف می‌کند تا مشکل پنجره تکراری درخواست رمز پس از تغییر پسورد برطرف شود.',
        actionPayload: { action: 'purge_office_m365' },
        busyToken: 'preset:purge_office_m365',
        previewTargets: targets,
        dangerTone: 'amber',
      });
    }
  };

  const handleConfirmExecute = async () => {
    if (!confirmState) return;
    const payload: HelpdeskCredentialActionPayload = {
      ...confirmState.actionPayload,
      ...(confirmState.actionPayload.action === 'purge_stale'
        ? { includeSensitive: Boolean(confirmState.includeSensitive) }
        : {}),
      ...(confirmState.actionPayload.action === 'purge_network_auth'
        ? { runKlistPurge: confirmState.runKlistPurge !== false }
        : {}),
    };
    const token = confirmState.busyToken;
    setConfirmState(null);
    await onExecuteAction(payload, token);
  };

  const canConnect = Boolean(targetIp.trim() && hasCredentials);

  return (
    <div className="space-y-4">
      {/* Header & Zero-Password Security Banner */}
      <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${cardBg}`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500">
                <KeyRound className="w-4 h-4" />
              </div>
              <h3 className={`text-sm sm:text-base font-bold ${textMain}`}>
                {isEn
                  ? 'Windows Credential Manager (Zero-Password Metadata & Cache Cleanup)'
                  : 'مدیریت کرندشیال ویندوز (بررسی متادیتا بدون افشای رمز و پاک‌سازی کش)'}
              </h3>
              <FieldInfoTooltip
                isLightMode={isLightMode}
                isEn={isEn}
                whatIsIt={
                  isEn
                    ? 'Inspects cached Credential Manager entries (TargetName, UserName, Persistence, LastWritten) inside the active user session while strictly excluding password secrets.'
                    : 'فهرست کرندشیال‌های ذخیره‌شده در نشست کاربر فعال (نام هدف، یوزرنیم، نوع ذخیره و تاریخ آخرین تغییر) را بدون خواندن یا نمایش رمز عبور بررسی می‌کند.'
                }
                whyNeeded={
                  isEn
                    ? 'When users change their Windows/AD password, stale cached credentials for file shares, printers, RDP, or Office can cause auth failures and AD account lockouts.'
                    : 'پس از تغییر پسورد کاربر در دامین یا ویندوز، کرندشیال‌های قدیمیِ باقی‌مانده برای شیرفولدر، پرینتر، ریموت دسکتاپ یا آفیس باعث خطای احراز هویت و قفل شدن اکانت (Account Lockout) می‌شوند.'
                }
                example={
                  isEn
                    ? 'Entries with LastWritten older than AD pwdLastSet are highlighted as Stale for safe targeted removal.'
                    : 'آیتم‌هایی که تاریخ LastWritten آن‌ها قدیمی‌تر از آخرین تغییر رمز کاربر (pwdLastSet) باشد به‌صورت «قدیمی / Stale» علامت‌گذاری می‌شوند.'
                }
              />
            </div>
            <p className={`text-xs ${textMuted}`}>
              {isEn
                ? 'Diagnose and remove stale saved credentials causing post-password-change errors or AD lockouts without ever reading or exposing user passwords.'
                : 'شناسایی و حذف کرندشیال‌های تاریخ‌گذشته عامل خطا یا قفل‌شدن اکانت پس از تغییر رمز عبور — بدون دسترسی، استخراج یا نمایش پسورد کاربر.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canConnect || loading || Boolean(busyKey)}
              onClick={onInspect}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isLightMode
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
              }`}
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              {loading
                ? isEn
                  ? 'Scanning Vault...'
                  : 'در حال بررسی...'
                : isEn
                ? 'Inspect Credential Vault'
                : 'بررسی زنده کرندشیال‌ها'}
            </button>
          </div>
        </div>

        {/* Zero-Password Security Assurance Bar */}
        <div
          className={`rounded-lg border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs ${
            isLightMode
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
              : 'bg-emerald-950/35 border-emerald-500/30 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              {isEn
                ? 'Zero-Password Architecture Active: Credential secrets (CredentialBlob) are never read, decrypted, transmitted, or logged. Only target metadata and timestamps are retrieved.'
                : 'حفاظت Zero-Password فعال است: مقادیر رمز عبور (CredentialBlob) به هیچ عنوان خوانده، رمزگشایی، ارسال یا ذخیره نمی‌شوند و فقط متادیتای هدف، نام کاربری و زمان تغییر نمایش داده می‌شود.'}
            </span>
          </div>
          {!canManageCredentials && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold shrink-0 ${
                isLightMode
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
              }`}
            >
              <Lock className="w-3 h-3" />
              {isEn ? 'Read-Only RBAC Mode' : 'حالت فقط‌خواندنی (RBAC)'}
            </span>
          )}
        </div>
      </div>

      {/* Feedback & Errors */}
      {error && (
        <div
          className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/40 border-rose-500/30 text-rose-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="whitespace-pre-wrap">{error}</div>
        </div>
      )}

      {actionError && (
        <div
          className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/40 border-rose-500/30 text-rose-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="whitespace-pre-wrap">{actionError}</div>
        </div>
      )}

      {actionResult && (
        <div
          className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
            actionResult.success
              ? isLightMode
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-emerald-950/35 border-emerald-500/30 text-emerald-200'
              : isLightMode
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-950/35 border-amber-500/30 text-amber-200'
          }`}
        >
          {actionResult.success ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 flex-1 min-w-0">
            <div className="font-semibold">{isEn ? actionResult.message : actionResult.messageFa}</div>
            {actionResult.deletedTargets.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {actionResult.deletedTargets.slice(0, 8).map((dt) => (
                  <span
                    key={dt}
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                      isLightMode
                        ? 'bg-white border-emerald-200 text-emerald-800'
                        : 'bg-slate-900/70 border-emerald-500/30 text-emerald-300'
                    }`}
                  >
                    {dt}
                  </span>
                ))}
                {actionResult.deletedTargets.length > 8 && (
                  <span className="text-[11px] opacity-80">
                    +{actionResult.deletedTargets.length - 8} {isEn ? 'more' : 'مورد دیگر'}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Initial Empty State */}
      {!data && !loading && !error && (
        <div className={`rounded-xl border p-8 text-center space-y-3 ${cardBg}`}>
          <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500">
            <FolderKey className="w-6 h-6" />
          </div>
          <div className={`text-sm font-bold ${textMain}`}>
            {isEn ? 'No Credential Vault Snapshot Loaded Yet' : 'هنوز اطلاعات کرندشیال سیستم دریافت نشده است'}
          </div>
          <p className={`text-xs max-w-lg mx-auto ${textMuted}`}>
            {canConnect
              ? isEn
                ? 'Click "Inspect Credential Vault" to safely list cached Credential Manager targets for the active user session and compare timestamps against their last password change.'
                : 'روی دکمه «بررسی زنده کرندشیال‌ها» کلیک کنید تا فهرست کرندشیال‌های ذخیره‌شده نشست کاربر فعال و موارد قدیمیِ ناشی از تغییر پسورد به‌صورت ایمن بررسی شوند.'
              : isEn
              ? 'Enter the target workstation IP and ephemeral admin credentials above first.'
              : 'ابتدا آدرس IP سیستم کاربر و مشخصات احراز هویت نشست را در بخش بالا وارد کنید.'}
          </p>
        </div>
      )}

      {/* Loaded Telemetry */}
      {data && (
        <>
          {/* Session & Password Baseline KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* KPI 1: Logged-on User & Session State */}
            <div className={`rounded-xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Interactive User Session' : 'نشست کاربری فعال'}</span>
                {data.sessionState === 'active' ? (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                    {isEn ? 'Active' : 'فعال'}
                  </span>
                ) : data.sessionState === 'locked' ? (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold">
                    {isEn ? 'Locked (Accessible)' : 'قفل‌شده (قابل دسترسی)'}
                  </span>
                ) : data.sessionState === 'linux' ? (
                  <span className="px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-400 text-[10px] font-bold">
                    Linux
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold">
                    {isEn ? 'Signed Out' : 'خارج‌شده (Logoff)'}
                  </span>
                )}
              </div>
              <div className={`mt-1.5 text-sm font-bold font-mono truncate ${textMain}`}>
                {data.loggedInUser || (isEn ? 'No active user' : 'بدون کاربر لاگین‌شده')}
              </div>
              <div className={`mt-1 text-[11px] truncate ${textMuted}`}>
                {isEn ? 'Host:' : 'هاست:'} <span className="font-mono">{data.hostname}</span>
              </div>
            </div>

            {/* KPI 2: Password Last Set Baseline */}
            <div className={`rounded-xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Password Last Changed' : 'آخرین تغییر رمز عبور کاربر'}</span>
                <Clock className="w-3.5 h-3.5 text-sky-500" />
              </div>
              <div className={`mt-1.5 text-sm font-bold font-mono tabular-nums ${textMain}`}>
                {formatDateTime(data.pwdLastSetIso, isEn)}
              </div>
              <div className={`mt-1 text-[11px] ${textMuted}`}>
                {data.accountSource === 'ad_domain'
                  ? isEn
                    ? 'Source: Active Directory (pwdLastSet)'
                    : 'منبع: اکتیو دایرکتوری (pwdLastSet)'
                  : data.accountSource === 'local_sam'
                  ? isEn
                    ? 'Source: Local SAM Account'
                    : 'منبع: اکانت محلی سیستم (Local)'
                  : isEn
                  ? 'Baseline timestamp unavailable'
                  : 'تاریخ تغییر رمز در دسترس نیست'}
              </div>
            </div>

            {/* KPI 3: Cached Entries & Stale Count */}
            <div className={`rounded-xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Cached Credentials / Stale' : 'کل کرندشیال‌ها / موارد قدیمی'}</span>
                <KeyRound className={`w-3.5 h-3.5 ${data.staleCount > 0 ? 'text-amber-500' : 'text-indigo-500'}`} />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className={`text-xl font-bold font-mono tabular-nums ${textMain}`}>{data.totalCount}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    data.staleCount > 0
                      ? isLightMode
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                      : isLightMode
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  {data.staleCount} {isEn ? 'Stale' : 'قدیمی'}
                </span>
              </div>
              <div className={`mt-1 text-[11px] ${textMuted}`}>
                {data.enumerationMethod === 'cred_enumerate_api'
                  ? isEn
                    ? 'Method: CredEnumerateW Metadata API'
                    : 'روش: API متادیتای CredEnumerateW'
                  : data.enumerationMethod === 'cmdkey_fallback'
                  ? isEn
                    ? 'Method: cmdkey /list Fallback (no timestamps)'
                    : 'روش جایگزین: cmdkey /list'
                  : isEn
                  ? 'Method: Offline profile file metadata'
                  : 'روش: متادیتای آفلاین پروفایل'}
              </div>
            </div>

            {/* KPI 4: Kerberos Tickets & SMB Connections */}
            <div className={`rounded-xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Kerberos Tickets & SMB' : 'تیکت Kerberos و اتصالات SMB'}</span>
                <Server className="w-3.5 h-3.5 text-cyan-500" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-3">
                <span className={`text-sm font-bold font-mono tabular-nums ${textMain}`}>
                  {data.kerberosTicketCount} {isEn ? 'Tickets' : 'تیکت'}
                </span>
                <span className={`text-xs font-mono ${textMuted}`}>•</span>
                <span className={`text-sm font-bold font-mono tabular-nums ${textMain}`}>
                  {data.smbConnections.length} SMB
                </span>
              </div>
              <div className={`mt-1 text-[11px] ${textMuted}`}>
                {isEn ? 'Active logon cache telemetry' : 'تلمتری کش احراز هویت نشست'}
              </div>
            </div>
          </div>

          {/* Non-Fatal Warnings */}
          {data.warnings.length > 0 && (
            <div
              className={`rounded-xl border p-3.5 space-y-1 text-xs ${
                isLightMode
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-950/35 border-amber-500/30 text-amber-200'
              }`}
            >
              {data.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Signed-Out Offline Vault Summary (if no interactive session) */}
          {data.sessionState === 'signed_out' && data.offlineProfiles.length > 0 && (
            <div className={`rounded-xl border p-4 space-y-2.5 ${cardBg}`}>
              <div className="flex items-center gap-2 text-xs font-bold">
                <UserX className="w-4 h-4 text-amber-500" />
                <span className={textMain}>
                  {isEn
                    ? 'Offline Profile Credential Stores (No User Signed In)'
                    : 'انبار کرندشیال پروفایل‌های آفلاین (کاربر لاگین نیست)'}
                </span>
              </div>
              <p className={`text-xs ${textMuted}`}>
                {isEn
                  ? 'Windows encrypts Credential Manager entries per user session using DPAPI. Have the user sign in (even locked screen is enough) and re-scan to list and clean individual entries safely.'
                  : 'ویندوز کرندشیال‌های هر کاربر را با DPAPI در نشست فعال رمزنگاری می‌کند. برای مشاهده لیست دقیق و حذف هدفمند، کاربر باید وارد ویندوز شود (حتی در حالت Lock صفحه کافی است).'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {data.offlineProfiles.map((op) => (
                  <div key={op.osUser} className={`rounded-lg border p-2.5 text-xs ${subCardBg}`}>
                    <div className={`font-semibold font-mono ${textMain}`}>{op.osUser}</div>
                    <div className={`mt-1 text-[11px] ${textMuted}`}>
                      {isEn
                        ? `Local blobs: ${op.localFileCount} | Roaming: ${op.roamingFileCount}`
                        : `فایل‌های Local: ${op.localFileCount} | Roaming: ${op.roamingFileCount}`}
                    </div>
                    <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                      {isEn ? 'Last modified:' : 'آخرین تغییر:'} {formatDateTime(op.latestModifiedIso, isEn)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Targeted Quick Recovery Presets */}
          {data.sessionState !== 'signed_out' && data.sessionState !== 'linux' && (
            <div className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <h4 className={`text-xs sm:text-sm font-bold ${textMain}`}>
                    {isEn ? 'Safe Targeted Cleanup Presets' : 'سناریوهای پاک‌سازی سریع و ایمن هلپ‌دسک'}
                  </h4>
                  <FieldInfoTooltip
                    isLightMode={isLightMode}
                    isEn={isEn}
                    whatIsIt={
                      isEn
                        ? 'One-click recovery presets targeting the exact credentials most often responsible for auth errors after password changes.'
                        : 'ابزارهای پاک‌سازی هدفمند برای سناریوهای رایج خطای رمز قدیمی پس از تغییر پسورد کاربر.'
                    }
                    whyNeeded={
                      isEn
                        ? 'Avoids wiping healthy Windows/SSO tokens by narrowing cleanup strictly to stale entries, Domain/SMB + Kerberos, or Office/M365 cache.'
                        : 'به‌جای پاک کردن کورکورانه همه کرندشیال‌ها و آسیب زدن به توکن‌های سیستمی، فقط بخش عامل خطا را با پیش‌نمایش و تایید پاک‌سازی می‌کند.'
                    }
                    example={
                      isEn
                        ? 'Use "Reset Network & Kerberos Auth" when shared folders or printers fail right after a domain password change.'
                        : 'هنگام خطای دسترسی به شیرفولدر یا پرینتر پس از تغییر رمز دامین، از گزینه «پاک‌سازی کش شبکه و Kerberos» استفاده کنید.'
                    }
                  />
                </div>
                {!canManageCredentials && (
                  <span className={`text-[11px] ${textMuted}`}>
                    {isEn
                      ? 'Cleanup actions require canManageHelpdeskCredentials permission.'
                      : 'اجرای پاک‌سازی نیازمند مجوز canManageHelpdeskCredentials در پالیسی است.'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {/* Preset 1: Clear Stale Entries */}
                <button
                  type="button"
                  disabled={!canManageCredentials || Boolean(busyKey) || allStaleEntries.length === 0}
                  onClick={() => openPresetConfirm('purge_stale')}
                  className={`flex items-start justify-between gap-2 p-3 rounded-xl border text-start transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    safeStaleEntries.length > 0
                      ? isLightMode
                        ? 'bg-amber-50/70 hover:bg-amber-100/80 border-amber-300 text-amber-950'
                        : 'bg-amber-950/35 hover:bg-amber-900/45 border-amber-500/40 text-amber-100'
                      : `${subCardBg} ${textMain} hover:border-slate-400/50`
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {busyKey === 'preset:purge_stale' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                      ) : (
                        <Eraser className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )}
                      <span>{isEn ? 'Clear Stale Credentials' : 'حذف کرندشیال‌های قدیمی (Stale)'}</span>
                    </div>
                    <p className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? 'Saved before last password change (safe targets)'
                        : 'ذخیره‌شده قبل از آخرین تغییر پسورد (موارد ایمن)'}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold shrink-0 ${
                      safeStaleEntries.length > 0
                        ? 'bg-amber-500 text-white'
                        : isLightMode
                        ? 'bg-slate-200 text-slate-600'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {safeStaleEntries.length}
                  </span>
                </button>

                {/* Preset 2: Reset Network Auth Cache */}
                <button
                  type="button"
                  disabled={
                    !canManageCredentials ||
                    Boolean(busyKey) ||
                    (networkSmbEntries.length === 0 && data.kerberosTicketCount === 0)
                  }
                  onClick={() => openPresetConfirm('purge_network_auth')}
                  className={`flex items-start justify-between gap-2 p-3 rounded-xl border text-start transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${subCardBg} ${textMain} hover:border-sky-500/50`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {busyKey === 'preset:purge_network_auth' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                      ) : (
                        <Server className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      )}
                      <span>{isEn ? 'Reset Network & Kerberos Auth' : 'پاک‌سازی کش شبکه و Kerberos'}</span>
                    </div>
                    <p className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? 'Clears Domain/SMB cache + runs klist purge'
                        : 'حذف کش شیرفولدر/دامین + اجرای klist purge'}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold shrink-0 ${
                      isLightMode ? 'bg-sky-100 text-sky-800' : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {networkSmbEntries.length}
                  </span>
                </button>

                {/* Preset 3: Clear Office / M365 / Teams */}
                <button
                  type="button"
                  disabled={!canManageCredentials || Boolean(busyKey) || officeEntries.length === 0}
                  onClick={() => openPresetConfirm('purge_office_m365')}
                  className={`flex items-start justify-between gap-2 p-3 rounded-xl border text-start transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${subCardBg} ${textMain} hover:border-indigo-500/50`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {busyKey === 'preset:purge_office_m365' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                      ) : (
                        <AppWindow className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      )}
                      <span>{isEn ? 'Clear Office / M365 / Teams' : 'پاک‌سازی کش آفیس و Teams'}</span>
                    </div>
                    <p className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? 'Fixes Outlook/Teams repeated password prompts'
                        : 'رفع خطای پنجره مکرر پسورد در آفیس و Teams'}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold shrink-0 ${
                      isLightMode ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/20 text-indigo-300'
                    }`}
                  >
                    {officeEntries.length}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Filters & Credentials Table */}
          {data.sessionState !== 'signed_out' && data.sessionState !== 'linux' && (
            <div className={`rounded-xl border p-4 space-y-4 ${cardBg}`}>
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                {/* Category Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: isEn ? `All (${entries.length})` : `همه (${entries.length})` },
                      {
                        id: 'network_smb',
                        label: isEn
                          ? `Network / SMB (${categoryCounts.network_smb})`
                          : `شبکه / SMB (${categoryCounts.network_smb})`,
                      },
                      {
                        id: 'office_m365',
                        label: isEn
                          ? `Office / M365 (${categoryCounts.office_m365})`
                          : `آفیس / M365 (${categoryCounts.office_m365})`,
                      },
                      {
                        id: 'rdp',
                        label: isEn ? `RDP (${categoryCounts.rdp})` : `ریموت RDP (${categoryCounts.rdp})`,
                      },
                      {
                        id: 'app_generic',
                        label: isEn
                          ? `App / Generic (${categoryCounts.app_generic})`
                          : `اپلیکیشن (${categoryCounts.app_generic})`,
                      },
                      {
                        id: 'system_sensitive',
                        label: isEn
                          ? `System (${categoryCounts.system_sensitive})`
                          : `سیستمی (${categoryCounts.system_sensitive})`,
                      },
                    ] as Array<{ id: 'all' | HelpdeskCredentialCategory; label: string }>
                  ).map((pill) => {
                    const active = categoryFilter === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setCategoryFilter(pill.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                            : isLightMode
                            ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            : 'bg-slate-950/60 text-slate-300 border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>

                {/* Search + Stale Toggle */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setStaleOnly((p) => !p)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      staleOnly
                        ? 'bg-amber-600 text-white border-amber-500'
                        : isLightMode
                        ? 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                        : 'bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {isEn ? `Stale Only (${data.staleCount})` : `فقط قدیمی‌ها (${data.staleCount})`}
                  </button>

                  <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                    <Search className={`w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 ${textMuted}`} />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={isEn ? 'Filter target or username...' : 'جستجو در نام هدف یا یوزرنیم...'}
                      className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none transition ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-indigo-500'
                          : 'bg-slate-950 border-slate-800 text-slate-100 focus:border-indigo-500'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Entries Table */}
              {filteredEntries.length === 0 ? (
                <div className={`rounded-xl border p-6 text-center text-xs ${subCardBg} ${textMuted}`}>
                  {entries.length === 0
                    ? isEn
                      ? 'Credential Manager vault is currently empty for this user session.'
                      : 'هیچ کرندشیال ذخیره‌شده‌ای در Credential Manager این نشست یافت نشد.'
                    : isEn
                    ? 'No cached credentials match the current filter.'
                    : 'هیچ موردی مطابق فیلتر انتخابی یافت نشد.'}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-start border-collapse text-xs">
                    <thead>
                      <tr
                        className={`border-b text-[11px] font-semibold ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-600'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400'
                        }`}
                      >
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Target' : 'هدف (Target)'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Category' : 'دسته‌بندی'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Saved User' : 'نام کاربری'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Type / Persistence' : 'نوع و ماندگاری'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Last Written / Status' : 'آخرین تغییر / وضعیت'}</th>
                        <th className="py-2.5 px-3 text-end">{isEn ? 'Action' : 'عملیات'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {filteredEntries.map((entry) => {
                        const catMeta = getCategoryMeta(entry.category, isEn, isLightMode);
                        const isBusy = busyKey === `del:${entry.id}`;
                        return (
                          <tr
                            key={entry.id}
                            className={`transition ${
                              entry.isStale
                                ? isLightMode
                                  ? 'bg-amber-50/45 hover:bg-amber-50/80'
                                  : 'bg-amber-950/15 hover:bg-amber-950/30'
                                : isLightMode
                                ? 'hover:bg-slate-50'
                                : 'hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="py-2.5 px-3 max-w-[300px]">
                              <div className="flex items-start gap-1.5">
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`font-mono font-semibold break-all ${textMain}`}
                                    title={entry.targetName}
                                  >
                                    {entry.targetName}
                                  </div>
                                  {entry.targetAlias && entry.targetAlias !== entry.targetName && (
                                    <div className={`text-[10px] font-mono truncate ${textMuted}`}>
                                      {isEn ? 'Alias:' : 'نام مستعار:'} {entry.targetAlias}
                                    </div>
                                  )}
                                  {entry.comment && (
                                    <div className={`text-[10px] truncate ${textMuted}`}>{entry.comment}</div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleCopyTarget(entry)}
                                  title={isEn ? 'Copy Target Name' : 'کپی نام هدف'}
                                  className={`p-1 rounded transition shrink-0 cursor-pointer ${
                                    isLightMode ? 'hover:bg-slate-200 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {copiedId === entry.id ? (
                                    <Check className="w-3 h-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </td>

                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${catMeta.badgeClass}`}
                              >
                                {entry.isProtectedSystem && <ShieldAlert className="w-3 h-3 shrink-0" />}
                                {catMeta.label}
                              </span>
                            </td>

                            <td className="py-2.5 px-3">
                              <span className={`font-mono ${entry.userName ? textMain : textMuted}`}>
                                {entry.userName || '—'}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className={textMain}>{entry.typeLabel}</div>
                              <div className={`text-[10px] ${textMuted}`}>{entry.persistLabel}</div>
                            </td>

                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className={`font-mono tabular-nums ${textMain}`}>
                                {formatDateTime(entry.lastWrittenIso, isEn)}
                              </div>
                              {entry.isStale ? (
                                <span
                                  className={`mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    isLightMode
                                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                  }`}
                                >
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  {isEn ? 'Stale (Older than pwd change)' : 'قدیمی (پیش از تغییر رمز)'}
                                </span>
                              ) : entry.lastWrittenIso && data.pwdLastSetIso ? (
                                <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-emerald-500">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  {isEn ? 'Current' : 'به‌روز'}
                                </span>
                              ) : null}
                            </td>

                            <td className="py-2.5 px-3 text-end whitespace-nowrap">
                              <button
                                type="button"
                                disabled={!canManageCredentials || Boolean(busyKey)}
                                onClick={() => openDeleteSingleConfirm(entry)}
                                title={
                                  canManageCredentials
                                    ? isEn
                                      ? 'Remove this cached credential'
                                      : 'حذف این کرندشیال کش‌شده'
                                    : isEn
                                    ? 'Requires canManageHelpdeskCredentials permission'
                                    : 'نیازمند مجوز حذف کرندشیال'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                  entry.isProtectedSystem
                                    ? isLightMode
                                      ? 'border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700'
                                      : 'border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300'
                                    : isLightMode
                                    ? 'border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-300 text-slate-700 hover:text-rose-700'
                                    : 'border-slate-700 bg-slate-900 hover:bg-rose-500/15 hover:border-rose-500/40 text-slate-200 hover:text-rose-300'
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3 h-3" />
                                )}
                                {isEn ? 'Delete' : 'حذف'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Active SMB Connections Strip (if any) */}
              {data.smbConnections.length > 0 && (
                <div className={`rounded-xl border p-3 space-y-2 ${subCardBg}`}>
                  <div className={`text-[11px] font-bold flex items-center gap-1.5 ${textMain}`}>
                    <Monitor className="w-3.5 h-3.5 text-sky-500" />
                    {isEn
                      ? `Active User SMB / Mapped Connections (${data.smbConnections.length})`
                      : `اتصالات فعال شبکه کاربر (${data.smbConnections.length})`}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {data.smbConnections.map((smb, i) => (
                      <div
                        key={`${smb.remote}-${i}`}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono ${
                          isLightMode
                            ? 'bg-white border-slate-200 text-slate-700'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        {smb.local ? `${smb.local} → ` : ''}
                        {smb.remote}{' '}
                        <span className="text-[10px] opacity-75">({smb.status})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Portal Confirmation Dialog (Constrained above footer bottom-8) */}
      {confirmState &&
        createPortal(
          <div
            className="fixed top-0 left-0 right-0 bottom-8 z-[99990] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
            onClick={() => !busyKey && setConfirmState(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
            >
              <div
                className={`px-5 py-3.5 border-b flex items-center justify-between ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className={`w-4 h-4 ${confirmState.dangerTone === 'rose' ? 'text-rose-500' : 'text-amber-500'}`}
                  />
                  <h4 className="text-sm font-bold">{confirmState.title}</h4>
                </div>
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => setConfirmState(null)}
                  className={`p-1 rounded-lg transition cursor-pointer ${
                    isLightMode ? 'hover:bg-slate-200 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs max-h-[65vh] overflow-y-auto">
                <p className={isLightMode ? 'text-slate-600' : 'text-slate-300'}>{confirmState.subtitle}</p>

                {confirmState.hasSensitiveWarning && (
                  <div
                    className={`rounded-xl border p-3 flex items-start gap-2 ${
                      isLightMode
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>
                      {isEn
                        ? 'Caution: This is a protected OS/Microsoft/SSO token. Deleting it may require the user to sign back into Windows Hello, OneAuth, or Microsoft 365.'
                        : 'هشدار ایمنی: این مورد یک توکن سیستمی/مایکروسافت (SSO / WindowsLive / NGC) است و حذف آن ممکن است نیازمند ورود مجدد کاربر به حساب مایکروسافت یا Windows Hello شود.'}
                    </span>
                  </div>
                )}

                {confirmState.previewTargets.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className={`font-semibold text-[11px] ${textMuted}`}>
                      {isEn
                        ? `Target(s) to remove (${confirmState.previewTargets.length}):`
                        : `اهداف انتخاب‌شده برای حذف (${confirmState.previewTargets.length} مورد):`}
                    </div>
                    <div
                      className={`max-h-40 overflow-y-auto rounded-lg border p-2 space-y-1 font-mono text-[11px] ${
                        isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      {confirmState.previewTargets.map((t) => (
                        <div key={t} className="break-all">
                          • {t}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`rounded-lg border p-3 ${
                      isLightMode ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {confirmState.actionPayload.action === 'purge_network_auth'
                      ? isEn
                        ? 'No Domain/SMB credential targets found, but Kerberos ticket cache (klist purge) will be refreshed.'
                        : 'کرندشیال دامین/SMB یافت نشد، اما تیکت‌های Kerberos نشست با دستور klist purge بازنشانی می‌شوند.'
                      : isEn
                      ? 'No matching credential entries to remove.'
                      : 'موردی برای حذف یافت نشد.'}
                  </div>
                )}

                {confirmState.actionPayload.action === 'purge_network_auth' && (
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={confirmState.runKlistPurge !== false}
                      onChange={(e) =>
                        setConfirmState((prev) => (prev ? { ...prev, runKlistPurge: e.target.checked } : null))
                      }
                      className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>
                      {isEn
                        ? 'Also purge Kerberos tickets in active user session (klist purge)'
                        : 'تیکت‌های Kerberos نشست کاربر را نیز با دستور klist purge پاک‌سازی کن'}
                    </span>
                  </label>
                )}

                {confirmState.actionPayload.action === 'purge_stale' &&
                  allStaleEntries.length > safeStaleEntries.length && (
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(confirmState.includeSensitive)}
                        onChange={(e) =>
                          setConfirmState((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  includeSensitive: e.target.checked,
                                  previewTargets: (e.target.checked ? allStaleEntries : safeStaleEntries).map(
                                    (x) => x.targetName
                                  ),
                                }
                              : null
                          )
                        }
                        className="rounded border-slate-400 text-rose-600 focus:ring-rose-500"
                      />
                      <span className="text-amber-500 font-semibold">
                        {isEn
                          ? `Include ${allStaleEntries.length - safeStaleEntries.length} stale System/Protected entry(ies)`
                          : `شامل ${allStaleEntries.length - safeStaleEntries.length} مورد قدیمیِ سیستمی/حساس نیز بشود`}
                      </span>
                    </label>
                  )}
              </div>

              <div
                className={`px-5 py-3 border-t flex items-center justify-end gap-2 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => setConfirmState(null)}
                  className={`px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={handleConfirmExecute}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer ${
                    confirmState.dangerTone === 'rose'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {isEn ? 'Confirm & Execute' : 'تایید و اجرا'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
