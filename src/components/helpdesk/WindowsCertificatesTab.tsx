import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  RefreshCw,
  Loader2,
  Plus,
  Search,
  MoreVertical,
  Eye,
  EyeOff,
  Download,
  Copy,
  Check,
  Trash2,
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Upload,
  FileText,
  X,
  ChevronLeft,
  ChevronRight,
  Info,
} from 'lucide-react';
import {
  HelpdeskCertificateItem,
  HelpdeskCertificatesListResult,
} from '../../services/api';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';

export interface WindowsCertificatesTabProps {
  isLightMode: boolean;
  isEn: boolean;
  targetIp: string;
  hasCredentials: boolean;
  canManageCertificates: boolean;
  data: HelpdeskCertificatesListResult | null;
  loading: boolean;
  error: string | null;
  actionResult: any | null;
  actionError: string | null;
  busyKey: string | null;
  onClearActionBanner: () => void;
  onRefresh: () => void;
  onInstallCertificate: (params: {
    scope: 'LocalMachine' | 'CurrentUser';
    storeName: 'My' | 'Root' | 'CA' | 'AuthRoot' | 'TrustedPeople' | 'TrustedPublisher' | 'Disallowed';
    fileName?: string;
    fileContentBase64?: string;
    pemContent?: string;
    pfxPassword?: string;
    exportable?: boolean;
    friendlyName?: string;
  }) => Promise<void>;
  onRequestDeleteCertificate: (cert: HelpdeskCertificateItem) => void;
  onExportCertificate: (cert: HelpdeskCertificateItem) => Promise<void>;
}

const PAGE_SIZE = 25;

const STORE_OPTIONS: Array<{
  id: 'My' | 'Root' | 'CA' | 'AuthRoot' | 'TrustedPeople' | 'TrustedPublisher' | 'Disallowed';
  labelEn: string;
  labelFa: string;
}> = [
  { id: 'Root', labelEn: 'Root — Trusted Root CAs', labelFa: 'Root — مراجع ریشه مورد اعتماد' },
  { id: 'CA', labelEn: 'CA — Intermediate CAs', labelFa: 'CA — مراجع میانی (Intermediate)' },
  { id: 'My', labelEn: 'My — Personal (User/Computer)', labelFa: 'My — گواهی‌های شخصی / سیستم' },
  { id: 'TrustedPublisher', labelEn: 'TrustedPublisher — Code Signing', labelFa: 'TrustedPublisher — ناشران نرم‌افزار مورد اعتماد' },
  { id: 'TrustedPeople', labelEn: 'TrustedPeople — Direct Peer Trust', labelFa: 'TrustedPeople — افراد / کلاینت‌های مورد اعتماد' },
  { id: 'AuthRoot', labelEn: 'AuthRoot — Third-Party Root CAs', labelFa: 'AuthRoot — ریشه‌های تاییدشده شخص ثالث' },
  { id: 'Disallowed', labelEn: 'Disallowed — Untrusted / Blocked', labelFa: 'Disallowed — گواهی‌های مسدودشده / غیرمعتبر' },
];

export const WindowsCertificatesTab: React.FC<WindowsCertificatesTabProps> = ({
  isLightMode,
  isEn,
  targetIp,
  hasCredentials,
  canManageCertificates,
  data,
  loading,
  error,
  actionResult,
  actionError,
  busyKey,
  onClearActionBanner,
  onRefresh,
  onInstallCertificate,
  onRequestDeleteCertificate,
  onExportCertificate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'LocalMachine' | 'CurrentUser' | 'System'>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'expired' | 'critical' | 'expiring_60' | 'healthy'>('all');
  const [privateKeyOnly, setPrivateKeyOnly] = useState(false);
  const [page, setPage] = useState(1);

  // Install drawer state
  const [showInstallForm, setShowInstallForm] = useState(false);
  const [installInputMode, setInstallInputMode] = useState<'file' | 'pem'>('file');
  const [installScope, setInstallScope] = useState<'LocalMachine' | 'CurrentUser'>('LocalMachine');
  const [installStore, setInstallStore] = useState<
    'My' | 'Root' | 'CA' | 'AuthRoot' | 'TrustedPeople' | 'TrustedPublisher' | 'Disallowed'
  >('Root');
  const [installFileName, setInstallFileName] = useState('');
  const [installFileBase64, setInstallFileBase64] = useState('');
  const [installPemText, setInstallPemText] = useState('');
  const [installPfxPassword, setInstallPfxPassword] = useState('');
  const [showPfxPassword, setShowPfxPassword] = useState(false);
  const [installExportable, setInstallExportable] = useState(true);
  const [installFriendlyName, setInstallFriendlyName] = useState('');
  const [installLocalError, setInstallLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Portal row menu (Rule 17)
  const [rowMenuState, setRowMenuState] = useState<{
    cert: HelpdeskCertificateItem;
    top?: number;
    bottom?: number;
    left: number;
  } | null>(null);

  // Detail modal
  const [inspectedCert, setInspectedCert] = useState<HelpdeskCertificateItem | null>(null);
  const [copiedThumbprint, setCopiedThumbprint] = useState<string | null>(null);

  const isPfxFile = useMemo(() => /\.(pfx|p12)$/i.test(installFileName.trim()), [installFileName]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, scopeFilter, storeFilter, expiryFilter, privateKeyOnly, data?.collectedAtIso]);

  useEffect(() => {
    if (!rowMenuState) return;
    const close = () => setRowMenuState(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [rowMenuState]);

  useEffect(() => {
    if (!inspectedCert) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedCert(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [inspectedCert]);

  const handleSelectCertFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInstallLocalError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setInstallLocalError(
        isEn
          ? 'Certificate file exceeds 4 MB limit.'
          : 'حجم فایل گواهی‌نامه بیش از ۴ مگابایت است.'
      );
      return;
    }
    setInstallFileName(file.name);
    if (/\.(pfx|p12)$/i.test(file.name) && installStore === 'Root') {
      setInstallStore('My');
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      const b64 = idx >= 0 ? res.slice(idx + 1) : res;
      setInstallFileBase64(b64);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    setInstallLocalError(null);
    onClearActionBanner();

    if (installInputMode === 'file') {
      if (!installFileBase64) {
        setInstallLocalError(
          isEn ? 'Please select a certificate file (.cer, .crt, .pem, .der, .pfx, .p12).' : 'لطفاً فایل گواهی‌نامه (.cer، .crt، .pem، .der یا .pfx/.p12) را انتخاب کنید.'
        );
        return;
      }
    } else {
      if (!installPemText.trim()) {
        setInstallLocalError(
          isEn ? 'Please paste a PEM or Base64 certificate block.' : 'لطفاً متن گواهی (PEM یا Base64) را وارد کنید.'
        );
        return;
      }
    }

    try {
      await onInstallCertificate({
        scope: installScope,
        storeName: installStore,
        fileName: installInputMode === 'file' ? installFileName : undefined,
        fileContentBase64: installInputMode === 'file' ? installFileBase64 : undefined,
        pemContent: installInputMode === 'pem' ? installPemText.trim() : undefined,
        pfxPassword: isPfxFile && installPfxPassword ? installPfxPassword : undefined,
        exportable: installExportable,
        friendlyName: installFriendlyName.trim() || undefined,
      });
      // Clear sensitive PFX password immediately from React state
      setInstallPfxPassword('');
      setInstallFileBase64('');
      setInstallFileName('');
      setInstallPemText('');
      setInstallFriendlyName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setInstallPfxPassword('');
    }
  };

  const handleCopyThumbprint = (thumbprint: string) => {
    try {
      navigator.clipboard.writeText(thumbprint);
      setCopiedThumbprint(thumbprint);
      window.setTimeout(() => {
        setCopiedThumbprint((prev) => (prev === thumbprint ? null : prev));
      }, 1800);
    } catch {}
  };

  const certificates = data?.certificates || [];

  const filteredCerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return certificates.filter((c) => {
      if (scopeFilter !== 'all' && c.scope !== scopeFilter) return false;
      if (storeFilter !== 'all' && c.storeName !== storeFilter) return false;
      if (privateKeyOnly && !c.hasPrivateKey) return false;
      if (expiryFilter === 'expired' && c.expiryStatus !== 'expired') return false;
      if (expiryFilter === 'critical' && c.expiryStatus !== 'critical') return false;
      if (expiryFilter === 'expiring_60' && !(c.expiryStatus === 'critical' || c.expiryStatus === 'warning')) return false;
      if (expiryFilter === 'healthy' && c.expiryStatus !== 'healthy') return false;
      if (!q) return true;
      const haystack = [
        c.subjectCn,
        c.subject,
        c.issuerCn,
        c.issuer,
        c.friendlyName,
        c.thumbprint,
        c.serialNumber,
        c.storeName,
        c.scope,
        c.purposeTitleEn,
        c.purposeTitleFa,
        c.purposeDescriptionEn,
        c.purposeDescriptionFa,
        ...(c.sanList || []),
        ...(c.enhancedKeyUsages || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [certificates, searchQuery, scopeFilter, storeFilter, expiryFilter, privateKeyOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredCerts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCerts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCerts.slice(start, start + PAGE_SIZE);
  }, [filteredCerts, safePage]);

  const formatDate = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toISOString().slice(0, 10);
  };

  const renderExpiryBadge = (cert: HelpdeskCertificateItem) => {
    const d = cert.daysRemaining;
    if (cert.expiryStatus === 'expired') {
      const ago = Math.abs(d);
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLightMode
              ? 'bg-rose-50 text-rose-800 border-rose-300'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
          }`}
        >
          <ShieldAlert className="w-3 h-3 shrink-0" />
          <span>
            {isEn
              ? ago === 0
                ? 'Expired today'
                : `Expired ${ago}d ago`
              : ago === 0
              ? 'امروز منقضی شده'
              : `${ago} روز گذشته (منقضی)`}
          </span>
        </span>
      );
    }
    if (cert.expiryStatus === 'not_yet_valid') {
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLightMode
              ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
              : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40'
          }`}
        >
          <Clock className="w-3 h-3 shrink-0" />
          <span>{isEn ? 'Not valid yet' : 'هنوز شروع نشده'}</span>
        </span>
      );
    }
    if (cert.expiryStatus === 'critical') {
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLightMode
              ? 'bg-rose-50 text-rose-700 border-rose-300'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
          }`}
        >
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>{isEn ? `${d}d remaining` : `${d} روز باقی‌مانده`}</span>
        </span>
      );
    }
    if (cert.expiryStatus === 'warning') {
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLightMode
              ? 'bg-amber-50 text-amber-800 border-amber-300'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
          }`}
        >
          <Clock className="w-3 h-3 shrink-0" />
          <span>{isEn ? `${d}d remaining` : `${d} روز باقی‌مانده`}</span>
        </span>
      );
    }
    const years = d >= 730 ? ` (~${Math.round(d / 365)}y)` : '';
    const yearsFa = d >= 730 ? ` (~${Math.round(d / 365)} سال)` : '';
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
          isLightMode
            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
        }`}
      >
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>
          {isEn ? `${d}d left${years}` : `${d} روز مانده${yearsFa}`}
        </span>
      </span>
    );
  };

  const renderScopeStoreChip = (cert: HelpdeskCertificateItem) => {
    const isMachine = cert.scope === 'LocalMachine' || cert.scope === 'System';
    return (
      <div className="flex flex-col gap-1">
        <span
          className={`inline-flex w-fit items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
            isMachine
              ? isLightMode
                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
              : isLightMode
              ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
              : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
          }`}
        >
          {cert.scope}
        </span>
        <span
          className={`inline-flex w-fit items-center px-2 py-0.5 rounded text-[11px] font-mono font-semibold ${
            cert.storeName === 'Root' || cert.storeName === 'AuthRoot'
              ? isLightMode
                ? 'bg-amber-100 text-amber-900'
                : 'bg-amber-500/20 text-amber-200'
              : cert.storeName === 'Disallowed'
              ? isLightMode
                ? 'bg-rose-100 text-rose-800'
                : 'bg-rose-500/20 text-rose-300'
              : isLightMode
              ? 'bg-slate-100 text-slate-800'
              : 'bg-slate-800 text-slate-200'
          }`}
        >
          {cert.storeName}
        </span>
      </div>
    );
  };

  const cardSurface = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/80 border-slate-800 shadow-lg';

  const subSurface = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800';

  const summary = data?.summary;

  return (
    <div id="helpdesk-sec-certificates" className="space-y-4">
      {/* Header Bar */}
      <div className={`p-4 rounded-2xl border ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl border ${
                isLightMode
                  ? 'bg-teal-50 border-teal-200 text-teal-700'
                  : 'bg-teal-500/15 border-teal-500/30 text-teal-300'
              }`}
            >
              <Award className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                  {isEn
                    ? 'Windows Certificates & PKI Store Management'
                    : 'مدیریت گواهی‌نامه‌های ویندوز و مخزن PKI سیستم کاربر'}
                </h2>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  infoWhatEn="Inspects all Machine and Current-User X.509 certificate stores (Personal/My, Trusted Root CAs, Intermediate CAs, Trusted Publishers, Disallowed) on the remote workstation."
                  infoWhatFa="تمام مخازن گواهی‌نامه سیستم (LocalMachine) و کاربر لاگین‌شده (CurrentUser) شامل Root، CA، Personal/My و TrustedPublisher را به‌صورت زنده بررسی می‌کند."
                  infoWhyEn="Identifies expired VPN/802.1X client certificates, untrusted internal HTTPS/LDAPS Root CAs, or missing code-signing certificates, with exact expiration countdowns and plain-language purpose explanations."
                  infoWhyFa="برای شناسایی گواهی‌های منقضی‌شده VPN و احراز هویت شبکه، نصب Root CAهای داخلی سازمان (جهت رفع خطای HTTPS) و بررسی کاربرد هر گواهی با شمارش دقیق روزهای باقی‌مانده ضروری است."
                  infoExampleEn="Install Corporate-Root-CA.cer to LocalMachine\\Root or inspect 12d-remaining VPN client cert."
                  infoExampleFa="نصب Corporate-Root-CA.cer در LocalMachine\\Root یا شناسایی گواهی VPN با ۱۲ روز باقی‌مانده به انقضا."
                />
              </div>
              <p className={`text-xs mt-0.5 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn
                  ? 'Live certificate inventory, days-until-expiry tracking, X.509 purpose analysis, PEM export, and remote install/removal.'
                  : 'فهرست زنده گواهی‌نامه‌ها، محاسبه دقیق روزهای باقی‌مانده تا انقضا، تحلیل کاربرد هر گواهی، خروجی PEM و نصب یا حذف از راه دور.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageCertificates ? (
              <button
                type="button"
                onClick={() => setShowInstallForm((prev) => !prev)}
                disabled={!hasCredentials || busyKey === 'cert:install'}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                  showInstallForm
                    ? isLightMode
                      ? 'bg-slate-200 text-slate-900 border-slate-300'
                      : 'bg-slate-800 text-white border-slate-600'
                    : 'bg-teal-600 hover:bg-teal-500 text-white border-teal-500/40 shadow-sm'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Install Certificate' : 'نصب گواهی‌نامه جدید'}</span>
              </button>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border ${
                  isLightMode
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-slate-800/70 text-slate-400 border-slate-700'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isEn ? 'Read-Only RBAC (Install/Delete Locked)' : 'دسترسی فقط‌خواندنی (نصب و حذف محدود است)'}</span>
              </span>
            )}

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading || !hasCredentials || !targetIp.trim()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
              }`}
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>{isEn ? 'Scan Certificates' : 'اسکن گواهی‌نامه‌ها'}</span>
            </button>
          </div>
        </div>

        {/* User Store Context Notice */}
        {data && (
          <div
            className={`mt-3 px-3 py-2 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${subSurface}`}
          >
            <div className="flex items-center gap-2">
              <Info className={`w-3.5 h-3.5 shrink-0 ${isLightMode ? 'text-teal-700' : 'text-teal-400'}`} />
              <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                {data.userStoreNote ||
                  (data.osFamily === 'linux'
                    ? isEn
                      ? 'Linux system CA trust anchor stores inspected.'
                      : 'مخازن گواهی ریشه سیستم لینوکس (Linux CA Trust) بررسی شد.'
                    : data.userStoreAvailable
                    ? isEn
                      ? `Machine & Active User (${data.interactiveUserName || 'CurrentUser'}) certificate stores scanned.`
                      : `مخزن سیستم (LocalMachine) و کاربر فعال (${data.interactiveUserName || 'CurrentUser'}) هر دو اسکن شدند.`
                    : isEn
                    ? 'Machine stores scanned (no active user desktop session detected for CurrentUser).'
                    : 'مخازن سیستم (LocalMachine) اسکن شد (نشست کاربری فعالی برای CurrentUser شناسایی نشد).')}
              </span>
            </div>
            <span className={`font-mono text-[10px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
              {data.hostname || targetIp} · {data.protocolUsed} · {formatDate(data.collectedAtIso)}
            </span>
          </div>
        )}
      </div>

      {/* Action Success / Error Banners */}
      {(actionResult || actionError) && (
        <div
          className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 text-xs ${
            actionError
              ? isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
              : isLightMode
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {actionError ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
            )}
            <span>
              {actionError ||
                (isEn ? actionResult?.message : actionResult?.messageFa || actionResult?.message)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearActionBanner}
            className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Install Certificate Collapsible Panel */}
      {showInstallForm && canManageCertificates && (
        <form onSubmit={handleSubmitInstall} className={`p-4 rounded-2xl border space-y-4 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Upload className={`w-4 h-4 ${isLightMode ? 'text-teal-700' : 'text-teal-400'}`} />
              <h3 className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {isEn
                  ? 'Install Certificate to Endpoint Windows Store'
                  : 'نصب گواهی‌نامه جدید روی مخزن ویندوز سیستم کاربر'}
              </h3>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                infoWhatEn="Uploads and imports an X.509 certificate (.cer, .crt, .pem, .der) or PKCS#12 bundle (.pfx, .p12 with private key) into the selected Windows store."
                infoWhatFa="فایل گواهی‌نامه (.cer، .crt، .pem، .der) یا پکیج کلید خصوصی (.pfx/.p12) را از سیستم شما ارسال و در مخزن انتخاب‌شده ویندوز مقصد نصب می‌کند."
                infoWhyEn="Used to push internal company Root CAs, intermediate CAs, code-signing publishers, or VPN/Wi-Fi client PFX certificates without touching the user's keyboard."
                infoWhyFa="برای نصب گواهی Root CA داخلی سازمان (جهت تایید سایت‌های HTTPS داخلی) یا نصب گواهی PFX کلاینت برای VPN و Wi-Fi بدون نیاز به حضور فیزیکی کاربرد دارد."
                infoExampleEn="LocalMachine \\ Root + OrgRootCA.cer   OR   CurrentUser \\ My + user-vpn.pfx"
                infoExampleFa="LocalMachine \\ Root + OrgRootCA.cer   یا   CurrentUser \\ My + user-vpn.pfx"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowInstallForm(false)}
              className={`p-1 rounded-lg transition cursor-pointer ${
                isLightMode ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Scope */}
            <div>
              <label className={`flex items-center gap-1.5 text-[11px] font-bold mb-1 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                <span>{isEn ? 'Target Scope' : 'دامنه نصب (Scope)'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  infoWhatEn="Determines whether the certificate applies machine-wide (LocalMachine) or only to the currently logged-in user (CurrentUser)."
                  infoWhatFa="مشخص می‌کند گواهی برای کل سیستم و همه کاربران (LocalMachine) نصب شود یا فقط در پروفایل کاربر لاگین‌شده فعلی (CurrentUser)."
                  infoWhyEn="Root CAs and IIS/server certs belong in LocalMachine; personal user VPN/S/MIME certificates usually belong in CurrentUser."
                  infoWhyFa="گواهی‌های Root CA سازمانی معمولاً در LocalMachine و گواهی‌های شخصی VPN یا امضای ایمیل کاربر در CurrentUser نصب می‌شوند."
                  infoExampleEn="LocalMachine (All Users) or CurrentUser (Logged-in Profile)"
                  infoExampleFa="LocalMachine (کل سیستم) یا CurrentUser (کاربر فعال)"
                />
              </label>
              <select
                value={installScope}
                onChange={(e) => setInstallScope(e.target.value as 'LocalMachine' | 'CurrentUser')}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-medium ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-900'
                    : 'bg-slate-950 border-slate-700 text-slate-100'
                }`}
              >
                <option value="LocalMachine">
                  {isEn ? 'LocalMachine (System-Wide)' : 'LocalMachine (کل سیستم / همه کاربران)'}
                </option>
                <option value="CurrentUser">
                  {isEn ? 'CurrentUser (Active User Profile)' : 'CurrentUser (پروفایل کاربر لاگین‌شده)'}
                </option>
              </select>
            </div>

            {/* Store */}
            <div>
              <label className={`flex items-center gap-1.5 text-[11px] font-bold mb-1 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                <span>{isEn ? 'Certificate Store' : 'مخزن مقصد (Store)'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  infoWhatEn="The Windows certificate container folder where the certificate will be placed."
                  infoWhatFa="پوشه یا مخزن منطقی ویندوز که گواهی در آن قرار می‌گیرد."
                  infoWhyEn="Installing a Root CA in 'My' will NOT make browsers trust it; Root CAs must go into 'Root', while client/PFX certs go into 'My'."
                  infoWhyFa="نصب یک گواهی Root CA در پوشه My باعث اعتماد مرورگر نمی‌شود؛ ریشه‌ها باید در Root و گواهی‌های دارای کلید خصوصی کلاینت در My نصب شوند."
                  infoExampleEn="Root (for CAs) / My (for Personal PFX)"
                  infoExampleFa="Root (برای گواهی‌های ریشه) / My (برای گواهی‌های شخصی PFX)"
                />
              </label>
              <select
                value={installStore}
                onChange={(e) => setInstallStore(e.target.value as any)}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-medium ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-900'
                    : 'bg-slate-950 border-slate-700 text-slate-100'
                }`}
              >
                {STORE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {isEn ? opt.labelEn : opt.labelFa}
                  </option>
                ))}
              </select>
            </div>

            {/* Input Mode */}
            <div>
              <label className={`block text-[11px] font-bold mb-1 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                {isEn ? 'Source Method' : 'روش ورود گواهی'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setInstallInputMode('file')}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    installInputMode === 'file'
                      ? 'bg-teal-600 text-white border-teal-500'
                      : isLightMode
                      ? 'bg-slate-100 text-slate-700 border-slate-200'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {isEn ? 'Upload File' : 'آپلود فایل'}
                </button>
                <button
                  type="button"
                  onClick={() => setInstallInputMode('pem')}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    installInputMode === 'pem'
                      ? 'bg-teal-600 text-white border-teal-500'
                      : isLightMode
                      ? 'bg-slate-100 text-slate-700 border-slate-200'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {isEn ? 'Paste PEM' : 'متن PEM'}
                </button>
              </div>
            </div>

            {/* Friendly Name */}
            <div>
              <label className={`block text-[11px] font-bold mb-1 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                {isEn ? 'Friendly Name (Optional)' : 'نام دلخواه (Friendly Name - اختیاری)'}
              </label>
              <input
                type="text"
                value={installFriendlyName}
                onChange={(e) => setInstallFriendlyName(e.target.value)}
                placeholder={isEn ? 'e.g. Corp Internal Root CA' : 'مثلاً: Corp Internal Root CA'}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500'
                }`}
              />
            </div>
          </div>

          {installInputMode === 'file' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                  {isEn
                    ? 'Certificate File (.cer, .crt, .pem, .der, .pfx, .p12)'
                    : 'انتخاب فایل گواهی‌نامه (.cer، .crt، .pem، .der، .pfx، .p12)'}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".cer,.crt,.pem,.der,.pfx,.p12"
                  onChange={handleSelectCertFile}
                  className={`w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-teal-600 file:text-white hover:file:bg-teal-500 p-1.5 rounded-xl border ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-300 text-slate-800'
                      : 'bg-slate-950 border-slate-700 text-slate-200'
                  }`}
                />
                {installFileName && (
                  <p className={`text-[11px] mt-1 font-mono ${isLightMode ? 'text-teal-700' : 'text-teal-300'}`}>
                    {installFileName}
                  </p>
                )}
              </div>

              {isPfxFile && (
                <div className="space-y-2">
                  <label className={`block text-[11px] font-bold ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                    {isEn ? 'PFX / P12 Password (RAM-Only)' : 'رمز فایل PFX / P12 (فقط در حافظه لحظه‌ای)'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPfxPassword ? 'text' : 'password'}
                      value={installPfxPassword}
                      onChange={(e) => setInstallPfxPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder={isEn ? 'Leave empty if no PFX password' : 'در صورت نداشتن رمز خالی بگذارید'}
                      className={`w-full px-3 py-2 rounded-xl border text-xs pr-9 ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-slate-100'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPfxPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPfxPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={installExportable}
                      onChange={(e) => setInstallExportable(e.target.checked)}
                      className="rounded border-slate-400"
                    />
                    <span className={isLightMode ? 'text-slate-700' : 'text-slate-300'}>
                      {isEn ? 'Mark private key as exportable' : 'اجازه Export شدن کلید خصوصی (Exportable)'}
                    </span>
                  </label>
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className={`block text-[11px] font-bold mb-1 ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                {isEn ? 'Paste PEM Certificate (-----BEGIN CERTIFICATE-----)' : 'متن گواهی PEM را جای‌گذاری کنید (-----BEGIN CERTIFICATE-----)'}
              </label>
              <textarea
                rows={4}
                dir="ltr"
                value={installPemText}
                onChange={(e) => setInstallPemText(e.target.value)}
                placeholder={'-----BEGIN CERTIFICATE-----\nMII...\n-----END CERTIFICATE-----'}
                className={`w-full px-3 py-2 rounded-xl border font-mono text-[11px] ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-900'
                    : 'bg-slate-950 border-slate-700 text-slate-100'
                }`}
              />
            </div>
          )}

          {installLocalError && (
            <div
              className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                isLightMode
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-rose-950/30 border-rose-500/40 text-rose-300'
              }`}
            >
              {installLocalError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowInstallForm(false)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
              }`}
            >
              {isEn ? 'Cancel' : 'انصراف'}
            </button>
            <button
              type="submit"
              disabled={busyKey === 'cert:install'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {busyKey === 'cert:install' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{isEn ? 'Install Certificate on Endpoint' : 'نصب گواهی‌نامه روی سیستم'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Error State */}
      {error && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* Empty Prompt before First Fetch */}
      {!data && !loading && !error && (
        <div className={`p-8 rounded-2xl border text-center space-y-2 ${cardSurface}`}>
          <Award className={`w-10 h-10 mx-auto ${isLightMode ? 'text-teal-600' : 'text-teal-400'}`} />
          <p className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
            {isEn
              ? 'No Certificate Inventory Loaded Yet'
              : 'هنوز لیست گواهی‌نامه‌های سیستم دریافت نشده است'}
          </p>
          <p className={`text-xs max-w-md mx-auto ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
            {hasCredentials
              ? isEn
                ? 'Click "Scan Certificates" above to inspect LocalMachine & CurrentUser stores, expiration countdowns, and certificate purposes.'
                : 'برای مشاهده گواهی‌نامه‌های سیستم و کاربر، محاسبه روزهای باقی‌مانده تا انقضا و کاربرد هر گواهی روی «اسکن گواهی‌نامه‌ها» کلیک کنید.'
              : isEn
              ? 'Enter workstation target IP and administrator credentials at the top first.'
              : 'ابتدا در نوار اتصال بالای صفحه، آدرس IP و نام کاربری و رمز عبور ادمین سیستم کاربر را وارد کنید.'}
          </p>
        </div>
      )}

      {/* Summary KPI Strip & Filters */}
      {data && summary && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setExpiryFilter('all');
                setStoreFilter('all');
                setPrivateKeyOnly(false);
              }}
              className={`p-3 rounded-xl border text-start transition cursor-pointer ${
                expiryFilter === 'all' && storeFilter === 'all' && !privateKeyOnly
                  ? isLightMode
                    ? 'bg-teal-50 border-teal-400 text-teal-950'
                    : 'bg-teal-500/15 border-teal-500/50 text-white'
                  : cardSurface
              }`}
            >
              <div className={`text-[11px] font-semibold ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn ? 'Total Certificates' : 'کل گواهی‌نامه‌ها'}
              </div>
              <div className={`text-xl font-black mt-0.5 ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {summary.total}
              </div>
              <div className={`text-[10px] mt-0.5 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn
                  ? `${summary.machineCount} Machine · ${summary.userCount} User`
                  : `${summary.machineCount} سیستم · ${summary.userCount} کاربر`}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setExpiryFilter(expiryFilter === 'expired' ? 'all' : 'expired')}
              className={`p-3 rounded-xl border text-start transition cursor-pointer ${
                expiryFilter === 'expired'
                  ? isLightMode
                    ? 'bg-rose-50 border-rose-400'
                    : 'bg-rose-500/20 border-rose-500/60'
                  : cardSurface
              }`}
            >
              <div className={`text-[11px] font-semibold ${isLightMode ? 'text-rose-700' : 'text-rose-300'}`}>
                {isEn ? 'Expired' : 'منقضی‌شده'}
              </div>
              <div className={`text-xl font-black mt-0.5 ${isLightMode ? 'text-rose-700' : 'text-rose-300'}`}>
                {summary.expired}
              </div>
              <div className={`text-[10px] mt-0.5 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn ? 'Past NotAfter date' : 'تاریخ انقضا گذشته'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setExpiryFilter(expiryFilter === 'critical' ? 'all' : 'critical')}
              className={`p-3 rounded-xl border text-start transition cursor-pointer ${
                expiryFilter === 'critical'
                  ? isLightMode
                    ? 'bg-rose-50 border-rose-400'
                    : 'bg-rose-500/20 border-rose-500/60'
                  : cardSurface
              }`}
            >
              <div className={`text-[11px] font-semibold ${isLightMode ? 'text-rose-700' : 'text-rose-300'}`}>
                {isEn ? 'Critical (<= 14d)' : 'بحرانی (<= ۱۴ روز)'}
              </div>
              <div className={`text-xl font-black mt-0.5 ${isLightMode ? 'text-rose-700' : 'text-rose-300'}`}>
                {summary.critical}
              </div>
              <div className={`text-[10px] mt-0.5 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn ? 'Expiring within 14 days' : 'انقضا تا ۱۴ روز دیگر'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setExpiryFilter(expiryFilter === 'expiring_60' ? 'all' : 'expiring_60')}
              className={`p-3 rounded-xl border text-start transition cursor-pointer ${
                expiryFilter === 'expiring_60'
                  ? isLightMode
                    ? 'bg-amber-50 border-amber-400'
                    : 'bg-amber-500/20 border-amber-500/60'
                  : cardSurface
              }`}
            >
              <div className={`text-[11px] font-semibold ${isLightMode ? 'text-amber-700' : 'text-amber-300'}`}>
                {isEn ? 'Expiring <= 60d' : 'هشدار <= ۶۰ روز'}
              </div>
              <div className={`text-xl font-black mt-0.5 ${isLightMode ? 'text-amber-700' : 'text-amber-300'}`}>
                {summary.critical + summary.warning}
              </div>
              <div className={`text-[10px] mt-0.5 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn ? 'Need upcoming renewal' : 'نیازمند تمدید زودهنگام'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStoreFilter(storeFilter === 'Root' ? 'all' : 'Root')}
              className={`p-3 rounded-xl border text-start transition cursor-pointer ${
                storeFilter === 'Root'
                  ? isLightMode
                    ? 'bg-amber-50 border-amber-400'
                    : 'bg-amber-500/20 border-amber-500/60'
                  : cardSurface
              }`}
            >
              <div className={`text-[11px] font-semibold ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn ? 'Trusted Root CAs' : 'مراجع ریشه (Root CA)'}
              </div>
              <div className={`text-xl font-black mt-0.5 ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {summary.caRoots}
              </div>
              <div className={`text-[10px] mt-0.5 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn ? 'Trust chain anchors' : 'زنجیره اعتماد HTTPS/PKI'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPrivateKeyOnly((v) => !v)}
              className={`p-3 rounded-xl border text-start transition cursor-pointer ${
                privateKeyOnly
                  ? isLightMode
                    ? 'bg-indigo-50 border-indigo-400'
                    : 'bg-indigo-500/20 border-indigo-500/60'
                  : cardSurface
              }`}
            >
              <div className={`text-[11px] font-semibold ${isLightMode ? 'text-indigo-700' : 'text-indigo-300'}`}>
                {isEn ? 'With Private Key' : 'دارای کلید خصوصی'}
              </div>
              <div className={`text-xl font-black mt-0.5 ${isLightMode ? 'text-indigo-700' : 'text-indigo-300'}`}>
                {summary.withPrivateKey}
              </div>
              <div className={`text-[10px] mt-0.5 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn ? 'Client / Server Auth Keys' : 'هویت کلاینت، VPN و رمزنگاری'}
              </div>
            </button>
          </div>

          {/* Search & Filter Toolbar */}
          <div className={`p-3 rounded-2xl border flex flex-wrap items-center gap-2.5 ${cardSurface}`}>
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search CN, issuer, thumbprint, purpose, SAN...'
                    : 'جستجو در نام گواهی، صادرکننده، Thumbprint، کاربرد یا دامنه...'
                }
                className={`w-full pl-8 pr-3 py-2 rounded-xl border text-xs ${
                  isLightMode
                    ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500'
                }`}
              />
            </div>

            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as any)}
              className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-slate-950 border-slate-700 text-slate-100'
              }`}
            >
              <option value="all">{isEn ? 'All Scopes' : 'همه دامنه‌ها (Scope)'}</option>
              <option value="LocalMachine">LocalMachine</option>
              <option value="CurrentUser">CurrentUser</option>
              {data.osFamily === 'linux' && <option value="System">System (Linux CA)</option>}
            </select>

            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-slate-950 border-slate-700 text-slate-100'
              }`}
            >
              <option value="all">{isEn ? 'All Stores' : 'همه مخازن (Store)'}</option>
              <option value="My">My (Personal)</option>
              <option value="Root">Root (Trusted Root CAs)</option>
              <option value="CA">CA (Intermediate)</option>
              <option value="TrustedPublisher">TrustedPublisher</option>
              <option value="TrustedPeople">TrustedPeople</option>
              <option value="AuthRoot">AuthRoot</option>
              <option value="Disallowed">Disallowed</option>
              {data.osFamily === 'linux' && <option value="LinuxCA">LinuxCA</option>}
            </select>

            <select
              value={expiryFilter}
              onChange={(e) => setExpiryFilter(e.target.value as any)}
              className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-slate-950 border-slate-700 text-slate-100'
              }`}
            >
              <option value="all">{isEn ? 'All Expiry States' : 'همه وضعیت‌های انقضا'}</option>
              <option value="expired">{isEn ? 'Expired Only' : 'فقط منقضی‌شده‌ها'}</option>
              <option value="critical">{isEn ? 'Critical (<= 14 days)' : 'بحرانی (<= ۱۴ روز)'}</option>
              <option value="expiring_60">{isEn ? 'Expiring <= 60 days' : 'انقضا <= ۶۰ روز'}</option>
              <option value="healthy">{isEn ? 'Healthy (> 60 days)' : 'سالم (> ۶۰ روز)'}</option>
            </select>

            <span className={`text-[11px] font-semibold px-2 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
              {isEn
                ? `${filteredCerts.length} shown`
                : `${filteredCerts.length} مورد`}
            </span>
          </div>

          {/* Certificates Table */}
          <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead
                  className={
                    isLightMode
                      ? 'bg-slate-50 text-slate-700 border-b border-slate-200'
                      : 'bg-slate-950/70 text-slate-300 border-b border-slate-800'
                  }
                >
                  <tr>
                    <th className="py-2.5 px-3 font-bold text-start">
                      {isEn ? 'Certificate / Subject' : 'نام گواهی‌نامه (Subject)'}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-start">
                      {isEn ? 'Scope & Store' : 'مخزن و دامنه'}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-start">
                      {isEn ? 'What Is This Certificate For?' : 'این گواهی برای چیست؟ (کاربرد)'}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-start">
                      {isEn ? 'Expiration & Countdown' : 'تاریخ انقضا و روز باقی‌مانده'}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-start">
                      {isEn ? 'Issuer & Thumbprint' : 'صادرکننده و اثر انگشت'}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center w-14">
                      {isEn ? 'Actions' : 'عملیات'}
                    </th>
                  </tr>
                </thead>
                <tbody className={isLightMode ? 'divide-y divide-slate-200' : 'divide-y divide-slate-800'}>
                  {pagedCerts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                        {isEn
                          ? 'No certificates match the active filters.'
                          : 'هیچ گواهی‌نامه‌ای با فیلترهای انتخابی یافت نشد.'}
                      </td>
                    </tr>
                  ) : (
                    pagedCerts.map((cert) => {
                      const isRowBusy = busyKey === `cert:${cert.thumbprint}`;
                      return (
                        <tr
                          key={cert.id}
                          className={
                            isLightMode ? 'hover:bg-slate-50/90 transition' : 'hover:bg-slate-800/40 transition'
                          }
                        >
                          {/* Subject */}
                          <td className="py-2.5 px-3 align-top max-w-[240px]">
                            <div className={`font-bold break-words ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                              {cert.subjectCn || cert.friendlyName || cert.thumbprint}
                            </div>
                            {cert.friendlyName && cert.friendlyName !== cert.subjectCn && (
                              <div className={`text-[11px] truncate ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                                {cert.friendlyName}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                              {cert.hasPrivateKey && (
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    isLightMode
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  }`}
                                >
                                  <KeyRound className="w-2.5 h-2.5" />
                                  {isEn ? 'Private Key' : 'کلید خصوصی'}
                                </span>
                              )}
                              {cert.isCa && (
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    isLightMode
                                      ? 'bg-sky-50 text-sky-800 border-sky-200'
                                      : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                  }`}
                                >
                                  <ShieldCheck className="w-2.5 h-2.5" />
                                  CA
                                </span>
                              )}
                              {Boolean(cert.keySizeBits) && (
                                <span className={`text-[10px] font-mono ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                  {cert.publicKeyAlgorithm} {cert.keySizeBits}b
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Scope & Store */}
                          <td className="py-2.5 px-3 align-top">{renderScopeStoreChip(cert)}</td>

                          {/* Purpose */}
                          <td className="py-2.5 px-3 align-top max-w-[300px]">
                            <div className={`font-bold ${isLightMode ? 'text-slate-800' : 'text-slate-100'}`}>
                              {isEn ? cert.purposeTitleEn : cert.purposeTitleFa}
                            </div>
                            <p className={`text-[11px] leading-relaxed mt-0.5 line-clamp-2 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                              {isEn ? cert.purposeDescriptionEn : cert.purposeDescriptionFa}
                            </p>
                          </td>

                          {/* Expiry & Countdown */}
                          <td className="py-2.5 px-3 align-top whitespace-nowrap">
                            <div>{renderExpiryBadge(cert)}</div>
                            <div className={`text-[11px] font-mono mt-1 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                              {formatDate(cert.notAfterIso)}
                            </div>
                          </td>

                          {/* Issuer & Thumbprint */}
                          <td className="py-2.5 px-3 align-top max-w-[210px]">
                            <div className={`text-[11px] font-semibold truncate ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}>
                              {cert.issuerCn || cert.issuer || '—'}
                            </div>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className={`font-mono text-[10px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                {cert.thumbprint ? `${cert.thumbprint.slice(0, 14)}…` : '—'}
                              </span>
                              {cert.thumbprint && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyThumbprint(cert.thumbprint)}
                                  title={isEn ? 'Copy Thumbprint' : 'کپی اثر انگشت'}
                                  className={`p-0.5 rounded cursor-pointer ${
                                    isLightMode ? 'text-slate-400 hover:text-slate-700' : 'text-slate-500 hover:text-slate-200'
                                  }`}
                                >
                                  {copiedThumbprint === cert.thumbprint ? (
                                    <Check className="w-3 h-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Single 3-Dots Portal Actions Menu Button (Rule 17) */}
                          <td className="py-2.5 px-3 align-top text-center">
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                const menuHeight = 165;
                                const menuWidth = 228;
                                const openUp = window.innerHeight - rect.bottom < menuHeight + 48;
                                const rawLeft = isEn ? rect.right - menuWidth : rect.left;
                                const clampedLeft = Math.max(
                                  12,
                                  Math.min(rawLeft, window.innerWidth - menuWidth - 12)
                                );
                                setRowMenuState({
                                  cert,
                                  top: openUp ? undefined : rect.bottom + 4,
                                  bottom: openUp ? window.innerHeight - rect.top + 4 : undefined,
                                  left: clampedLeft,
                                });
                              }}
                              className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-50 ${
                                isLightMode
                                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                              }`}
                              aria-label={isEn ? 'Certificate Actions' : 'منوی عملیات گواهی'}
                            >
                              {isRowBusy ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <MoreVertical className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div
                className={`px-4 py-2.5 border-t flex items-center justify-between text-xs ${
                  isLightMode ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950/60 border-slate-800 text-slate-300'
                }`}
              >
                <span>
                  {isEn
                    ? `Page ${safePage} of ${totalPages} (${filteredCerts.length} certificates)`
                    : `صفحه ${safePage} از ${totalPages} (مجموع ${filteredCerts.length} گواهی)`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-40 ${
                      isLightMode ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-40 ${
                      isLightMode ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'
                    }`}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Portal 3-Dots Context Menu (Rule 17) */}
      {rowMenuState &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={isEn ? 'ltr' : 'rtl'}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: rowMenuState.top !== undefined ? `${rowMenuState.top}px` : undefined,
              bottom: rowMenuState.bottom !== undefined ? `${rowMenuState.bottom}px` : undefined,
              left: `${rowMenuState.left}px`,
              width: '228px',
            }}
            className={`z-[999990] rounded-xl border shadow-2xl p-1.5 space-y-0.5 ${
              isLightMode
                ? 'bg-white border-slate-200 text-slate-800'
                : 'bg-slate-900 border-slate-700 text-slate-100'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                const target = rowMenuState.cert;
                setRowMenuState(null);
                setInspectedCert(target);
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-start cursor-pointer ${
                isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-teal-500 shrink-0" />
              <span>{isEn ? 'Inspect Purpose & X.509 Details' : 'مشاهده جزئیات و کاربرد گواهی'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const target = rowMenuState.cert;
                setRowMenuState(null);
                onExportCertificate(target);
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-start cursor-pointer ${
                isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
              }`}
            >
              <Download className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span>{isEn ? 'Export Public Cert (.cer)' : 'دانلود گواهی عمومی (.cer PEM)'}</span>
            </button>

            {rowMenuState.cert.thumbprint && (
              <button
                type="button"
                onClick={() => {
                  handleCopyThumbprint(rowMenuState.cert.thumbprint);
                  setRowMenuState(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-start cursor-pointer ${
                  isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                }`}
              >
                <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{isEn ? 'Copy Thumbprint' : 'کپی اثر انگشت (Thumbprint)'}</span>
              </button>
            )}

            <div className={`my-1 border-t ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`} />

            <button
              type="button"
              disabled={!canManageCertificates}
              onClick={() => {
                const target = rowMenuState.cert;
                setRowMenuState(null);
                onRequestDeleteCertificate(target);
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-start cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isLightMode
                  ? 'text-rose-700 hover:bg-rose-50'
                  : 'text-rose-400 hover:bg-rose-950/50'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'Delete Certificate' : 'حذف گواهی‌نامه'}</span>
            </button>
          </div>,
          document.body
        )}

      {/* Portal X.509 Purpose & Technical Details Modal */}
      {inspectedCert &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed top-0 left-0 right-0 bottom-8 z-[999990] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) setInspectedCert(null);
            }}
          >
            <div
              dir={isEn ? 'ltr' : 'rtl'}
              className={`w-full max-w-2xl max-h-full flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div
                className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`p-2 rounded-xl border shrink-0 ${
                      isLightMode
                        ? 'bg-teal-50 border-teal-200 text-teal-700'
                        : 'bg-teal-500/15 border-teal-500/30 text-teal-300'
                    }`}
                  >
                    <Award className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold truncate">
                      {inspectedCert.subjectCn || inspectedCert.friendlyName || inspectedCert.thumbprint}
                    </h3>
                    <p className={`text-[11px] font-mono truncate ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {inspectedCert.scope}\{inspectedCert.storeName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedCert(null)}
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                {/* Purpose & Impact Explanation */}
                <div
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    isLightMode
                      ? 'bg-teal-50/70 border-teal-200 text-slate-800'
                      : 'bg-teal-950/25 border-teal-500/30 text-slate-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`font-bold text-xs ${isLightMode ? 'text-teal-800' : 'text-teal-300'}`}>
                      {isEn ? 'What Is This Certificate For?' : 'این گواهی‌نامه برای چیست؟'} —{' '}
                      {isEn ? inspectedCert.purposeTitleEn : inspectedCert.purposeTitleFa}
                    </span>
                    {renderExpiryBadge(inspectedCert)}
                  </div>
                  <p className="leading-relaxed">
                    {isEn ? inspectedCert.purposeDescriptionEn : inspectedCert.purposeDescriptionFa}
                  </p>
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] leading-relaxed ${
                      isLightMode
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
                    }`}
                  >
                    <strong className="block mb-0.5">
                      {isEn ? 'Impact if Deleted or Expired:' : 'در صورت حذف یا انقضا چه اتفاقی می‌افتد؟'}
                    </strong>
                    {isEn ? inspectedCert.impactIfRemovedEn : inspectedCert.impactIfRemovedFa}
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className={`p-3 rounded-xl border ${subSurface}`}>
                    <div className={`text-[10px] font-bold uppercase ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Validity Window' : 'بازه اعتبار زمانی'}
                    </div>
                    <div className="font-mono text-xs mt-1">
                      {formatDate(inspectedCert.notBeforeIso)} → {formatDate(inspectedCert.notAfterIso)}
                    </div>
                  </div>
                  <div className={`p-3 rounded-xl border ${subSurface}`}>
                    <div className={`text-[10px] font-bold uppercase ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Cryptography & Private Key' : 'الگوریتم کلید و کلید خصوصی'}
                    </div>
                    <div className="font-mono text-xs mt-1">
                      {inspectedCert.publicKeyAlgorithm || '—'}{' '}
                      {inspectedCert.keySizeBits ? `${inspectedCert.keySizeBits} bits` : ''} ·{' '}
                      {inspectedCert.signatureAlgorithm || '—'} ·{' '}
                      {inspectedCert.hasPrivateKey
                        ? isEn ? 'Private Key Present' : 'دارای کلید خصوصی'
                        : isEn ? 'Public Cert Only' : 'فقط گواهی عمومی'}
                    </div>
                  </div>
                  <div className={`p-3 rounded-xl border sm:col-span-2 ${subSurface}`}>
                    <div className={`text-[10px] font-bold uppercase ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Subject Distinguished Name (DN)' : 'نام کامل موضوع (Subject DN)'}
                    </div>
                    <div dir="ltr" className="font-mono text-[11px] mt-1 break-all">
                      {inspectedCert.subject || '—'}
                    </div>
                  </div>
                  <div className={`p-3 rounded-xl border sm:col-span-2 ${subSurface}`}>
                    <div className={`text-[10px] font-bold uppercase ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Issuer Distinguished Name (DN)' : 'نام کامل صادرکننده (Issuer DN)'}
                    </div>
                    <div dir="ltr" className="font-mono text-[11px] mt-1 break-all">
                      {inspectedCert.issuer || '—'}
                    </div>
                  </div>
                  <div className={`p-3 rounded-xl border ${subSurface}`}>
                    <div className={`text-[10px] font-bold uppercase ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'SHA-1 Thumbprint' : 'اثر انگشت (SHA-1 Thumbprint)'}
                    </div>
                    <div dir="ltr" className="font-mono text-[11px] mt-1 break-all">
                      {inspectedCert.thumbprint || '—'}
                    </div>
                  </div>
                  <div className={`p-3 rounded-xl border ${subSurface}`}>
                    <div className={`text-[10px] font-bold uppercase ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Serial Number' : 'شماره سریال'}
                    </div>
                    <div dir="ltr" className="font-mono text-[11px] mt-1 break-all">
                      {inspectedCert.serialNumber || '—'}
                    </div>
                  </div>
                </div>

                {/* EKUs & SANs */}
                {(inspectedCert.enhancedKeyUsages?.length > 0 || inspectedCert.sanList?.length > 0 || inspectedCert.keyUsage) && (
                  <div className={`p-3 rounded-xl border space-y-2 ${subSurface}`}>
                    {inspectedCert.keyUsage && (
                      <div>
                        <span className={`text-[10px] font-bold uppercase ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                          {isEn ? 'Key Usage: ' : 'محدوده استفاده کلید: '}
                        </span>
                        <span className="font-mono text-[11px]">{inspectedCert.keyUsage}</span>
                      </div>
                    )}
                    {inspectedCert.enhancedKeyUsages?.length > 0 && (
                      <div>
                        <div className={`text-[10px] font-bold uppercase mb-1 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                          {isEn ? 'Enhanced Key Usages (EKU)' : 'کاربردهای توسعه‌یافته (EKU OIDs)'}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {inspectedCert.enhancedKeyUsages.map((eku, idx) => (
                            <span
                              key={`${eku}-${idx}`}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                                isLightMode
                                  ? 'bg-white border-slate-200 text-slate-700'
                                  : 'bg-slate-900 border-slate-700 text-slate-200'
                              }`}
                            >
                              {eku}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {inspectedCert.sanList?.length > 0 && (
                      <div>
                        <div className={`text-[10px] font-bold uppercase mb-1 ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                          {isEn ? 'Subject Alternative Names (SAN)' : 'نام‌های جایگزین (SAN)'}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {inspectedCert.sanList.map((san, idx) => (
                            <span
                              key={`${san}-${idx}`}
                              dir="ltr"
                              className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                                isLightMode
                                  ? 'bg-white border-slate-200 text-slate-700'
                                  : 'bg-slate-900 border-slate-700 text-slate-200'
                              }`}
                            >
                              {san}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div
                className={`px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onExportCertificate(inspectedCert)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      isLightMode
                        ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Export .cer (PEM)' : 'خروجی .cer (PEM)'}</span>
                  </button>
                  {canManageCertificates && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = inspectedCert;
                        setInspectedCert(null);
                        onRequestDeleteCertificate(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Delete Certificate' : 'حذف گواهی‌نامه'}</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedCert(null)}
                  className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                  }`}
                >
                  {isEn ? 'Close' : 'بستن'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
