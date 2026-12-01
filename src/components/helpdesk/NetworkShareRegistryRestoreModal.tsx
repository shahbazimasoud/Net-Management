import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DatabaseBackup,
  RotateCcw,
  Download,
  Upload,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  FileCode2,
  HardDrive,
  Lock,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { ModalHeaderControls } from '../common/ModalHeaderControls';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { DeleteConfirmModal, DeleteGenericTarget } from '../DeleteConfirmModal';
import {
  HelpdeskConnectionPayload,
  HelpdeskMappedShareRegistryBackupRecord,
  HelpdeskMappedShareRegistryEntry,
  HelpdeskMappedShareRestorePlanItem,
  HelpdeskShareRegistryRestoreResult,
  backupHelpdeskSharesRegistry,
  deleteHelpdeskSharesRegistryBackup,
  listHelpdeskSharesRegistryBackups,
  parseHelpdeskSharesRegistryImport,
  restoreHelpdeskSharesRegistry,
} from '../../services/api';
import { EndpointUserProfileItem } from './NetworkShareMapModal';

const DRIVE_LETTERS = [
  'Z:', 'Y:', 'X:', 'W:', 'V:', 'U:', 'T:', 'S:', 'R:', 'Q:', 'P:',
  'O:', 'N:', 'M:', 'L:', 'K:', 'J:', 'I:', 'H:', 'G:', 'F:', 'E:', 'D:',
];

const ACTIVE_USER_SID_SENTINEL = 'ACTIVE_USER';

interface NetworkShareRegistryRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize: () => void;
  isLightMode: boolean;
  isEn: boolean;
  canRunDiagnostics: boolean;
  canExecuteActions: boolean;
  buildPayload: () => HelpdeskConnectionPayload | null;
  workstationIp: string;
  hostname?: string;
  detectedLoggedInUser?: string;
  userProfiles: EndpointUserProfileItem[];
  usedDriveLetters?: string[];
  initialSelectedBackup?: HelpdeskMappedShareRegistryBackupRecord | null;
  onBackupsChanged?: (backups: HelpdeskMappedShareRegistryBackupRecord[]) => void;
  onRestored?: (result: HelpdeskShareRegistryRestoreResult) => void;
  onRateLimitUpdate?: (rl: any) => void;
}

function escapeRegSzClient(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n\0]/g, '');
}

function buildPlanEntriesFromEntries(
  entries: HelpdeskMappedShareRegistryEntry[]
): HelpdeskMappedShareRestorePlanItem[] {
  return [...entries]
    .sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0))
    .map((e, idx) => ({
      orderIndex: idx + 1,
      sid: e.sid,
      ownerUser: e.ownerUser || e.sid,
      originalDriveLetter: e.driveLetter,
      targetDriveLetter: e.driveLetter,
      remotePath: e.remotePath,
      userName: e.userName || '',
      providerName: e.providerName || 'Microsoft Windows Network',
      providerType: typeof e.providerType === 'number' ? e.providerType : 131072,
      connectionType: typeof e.connectionType === 'number' ? e.connectionType : 1,
      deferFlags: typeof e.deferFlags === 'number' ? e.deferFlags : 4,
      enabled: true,
    }));
}

function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const NetworkShareRegistryRestoreModal: React.FC<NetworkShareRegistryRestoreModalProps> = ({
  isOpen,
  onClose,
  onMinimize,
  isLightMode,
  isEn,
  canRunDiagnostics,
  canExecuteActions,
  buildPayload,
  workstationIp,
  hostname = '',
  detectedLoggedInUser = '',
  userProfiles,
  usedDriveLetters = [],
  initialSelectedBackup = null,
  onBackupsChanged,
  onRestored,
  onRateLimitUpdate,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [hostFilterMode, setHostFilterMode] = useState<'current' | 'all'>('current');
  const [backups, setBackups] = useState<HelpdeskMappedShareRegistryBackupRecord[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [backingUpNow, setBackingUpNow] = useState(false);
  const [includeOfflineProfiles, setIncludeOfflineProfiles] = useState(true);

  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [importedBackupMeta, setImportedBackupMeta] = useState<{
    filename: string;
    format: 'json' | 'reg';
    hostname?: string;
    targetIp?: string;
    entries: HelpdeskMappedShareRegistryEntry[];
  } | null>(null);

  const [planItems, setPlanItems] = useState<HelpdeskMappedShareRestorePlanItem[]>([]);
  const [overwriteExisting, setOverwriteExisting] = useState(true);
  const [cleanupOldLetterOnRename, setCleanupOldLetterOnRename] = useState(true);
  const [showRegPreview, setShowRegPreview] = useState(false);

  const [submittingRestore, setSubmittingRestore] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [restoreResult, setRestoreResult] = useState<HelpdeskShareRegistryRestoreResult | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteGenericTarget | null>(null);
  const [deletingBackupId, setDeletingBackupId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadBackups = async (preferBackup?: HelpdeskMappedShareRegistryBackupRecord | null) => {
    if (!canRunDiagnostics) return;
    setLoadingBackups(true);
    setModalError(null);
    try {
      const targetFilter =
        hostFilterMode === 'current' && workstationIp.trim() ? workstationIp.trim() : undefined;
      const res = await listHelpdeskSharesRegistryBackups({
        targetIp: targetFilter,
        limit: 100,
      });
      const list = Array.isArray(res.backups) ? res.backups : [];
      setBackups(list);
      if (onBackupsChanged && hostFilterMode === 'current') {
        onBackupsChanged(list);
      }

      if (preferBackup && preferBackup.entries?.length > 0) {
        setImportedBackupMeta(null);
        setSelectedSourceId(preferBackup.id);
        setPlanItems(buildPlanEntriesFromEntries(preferBackup.entries));
      } else if (!importedBackupMeta) {
        const existing = list.find((b) => b.id === selectedSourceId) || list[0] || null;
        if (existing) {
          setSelectedSourceId(existing.id);
          setPlanItems(buildPlanEntriesFromEntries(existing.entries || []));
        } else {
          setSelectedSourceId('');
          setPlanItems([]);
        }
      }
    } catch (err: any) {
      setModalError(
        err?.message ||
          (isEn
            ? 'Failed to load mapped drive registry backups.'
            : 'دریافت لیست بکاپ‌های رجیستری درایوهای اشتراکی ناموفق بود.')
      );
    } finally {
      setLoadingBackups(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setRestoreResult(null);
    setModalError(null);
    loadBackups(initialSelectedBackup || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, hostFilterMode, initialSelectedBackup?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleteTarget) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, deleteTarget]);

  const activeSavedBackup = useMemo(
    () => backups.find((b) => b.id === selectedSourceId) || null,
    [backups, selectedSourceId]
  );

  const usedDriveSet = useMemo(() => {
    const s = new Set<string>();
    for (const d of usedDriveLetters) {
      const clean = String(d || '').trim().toUpperCase();
      if (/^[A-Z]:$/.test(clean)) s.add(clean);
    }
    return s;
  }, [usedDriveLetters]);

  const duplicateLetterKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of planItems) {
      if (!item.enabled) continue;
      const k = `${item.sid}|${item.targetDriveLetter}`;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const dups = new Set<string>();
    for (const [k, count] of counts.entries()) {
      if (count > 1) dups.add(k);
    }
    return dups;
  }, [planItems]);

  const enabledItems = useMemo(() => planItems.filter((p) => p.enabled), [planItems]);

  const invalidUncCount = useMemo(
    () =>
      enabledItems.filter(
        (p) => !/^\\\\[^\\\s]+\\[^\\]+/.test(String(p.remotePath || '').trim().replace(/\//g, '\\'))
      ).length,
    [enabledItems]
  );

  const liveRegPreview = useMemo(() => {
    const lines: string[] = [
      'Windows Registry Editor Version 5.00',
      '; Preview - Strictly HKEY_USERS\\<SID>\\Network\\<DriveLetter> ONLY',
      '',
    ];
    for (const item of enabledItems) {
      const letterOnly = item.targetDriveLetter.replace(':', '');
      const keyPath =
        item.sid === ACTIVE_USER_SID_SENTINEL
          ? `HKEY_CURRENT_USER\\Network\\${letterOnly}`
          : `HKEY_USERS\\${item.sid}\\Network\\${letterOnly}`;
      lines.push(`; #${item.orderIndex} | ${item.ownerUser || item.sid} | ${item.targetDriveLetter} -> ${item.remotePath}`);
      lines.push(`[${keyPath}]`);
      lines.push(`"RemotePath"="${escapeRegSzClient(item.remotePath)}"`);
      lines.push(`"UserName"="${escapeRegSzClient(item.userName || '')}"`);
      lines.push(`"ProviderName"="${escapeRegSzClient(item.providerName || 'Microsoft Windows Network')}"`);
      lines.push(`"ProviderType"=dword:${((item.providerType ?? 131072) >>> 0).toString(16).padStart(8, '0')}`);
      lines.push(`"ConnectionType"=dword:${((item.connectionType ?? 1) >>> 0).toString(16).padStart(8, '0')}`);
      lines.push(`"DeferFlags"=dword:${((item.deferFlags ?? 4) >>> 0).toString(16).padStart(8, '0')}`);
      lines.push('');
    }
    return lines.join('\r\n');
  }, [enabledItems]);

  if (!isOpen) return null;

  const surfaceBg = isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900/90 border-slate-800';
  const subSurfaceBg = isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const inputCls = isLightMode
    ? 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-sky-500'
    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-sky-400';

  const handleSelectBackupRecord = (rec: HelpdeskMappedShareRegistryBackupRecord) => {
    setImportedBackupMeta(null);
    setSelectedSourceId(rec.id);
    setPlanItems(buildPlanEntriesFromEntries(rec.entries || []));
    setRestoreResult(null);
    setModalError(null);
  };

  const handleTakeBackupNow = async () => {
    const payload = buildPayload();
    if (!payload) {
      setModalError(
        isEn
          ? 'Enter the workstation IP and session credentials in the HelpDesk header first.'
          : 'ابتدا آدرس IP و مشخصات ورود سیستم کاربر را در نوار بالای صفحه HelpDesk وارد کنید.'
      );
      return;
    }
    setBackingUpNow(true);
    setModalError(null);
    setRestoreResult(null);
    try {
      const res = await backupHelpdeskSharesRegistry({
        ...payload,
        includeOfflineProfiles,
      });
      if (res.rateLimit && onRateLimitUpdate) onRateLimitUpdate(res.rateLimit);
      const created = res.data;
      setImportedBackupMeta(null);
      setSelectedSourceId(created.id);
      setPlanItems(buildPlanEntriesFromEntries(created.entries || []));
      await loadBackups(created);
    } catch (err: any) {
      setModalError(
        err?.message ||
          (isEn
            ? 'Failed to capture registry backup from workstation.'
            : 'دریافت بکاپ رجیستری از سیستم کاربر ناموفق بود.')
      );
    } finally {
      setBackingUpNow(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setModalError(null);
    setRestoreResult(null);
    try {
      const rawText = await file.text();
      const parsed = await parseHelpdeskSharesRegistryImport(rawText);
      const entries = parsed.data.entries || [];
      setSelectedSourceId('imported');
      setImportedBackupMeta({
        filename: file.name,
        format: parsed.data.format,
        hostname: parsed.data.hostname,
        targetIp: parsed.data.targetIp,
        entries,
      });
      setPlanItems(buildPlanEntriesFromEntries(entries));
    } catch (err: any) {
      setModalError(
        err?.message ||
          (isEn
            ? 'Invalid backup file. Only HKEY_USERS\\<SID>\\Network entries are accepted.'
            : 'فایل بکاپ معتبر نیست. فقط کلیدهای مربوط به درایوهای اشتراکی (Network) مجاز هستند.')
      );
    }
  };

  const handleMoveItem = (index: number, delta: -1 | 1) => {
    setPlanItems((prev) => {
      const targetIdx = index + delta;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return copy.map((item, idx) => ({ ...item, orderIndex: idx + 1 }));
    });
  };

  const handleUpdateItem = (
    index: number,
    patch: Partial<HelpdeskMappedShareRestorePlanItem>
  ) => {
    setPlanItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handleResetPlanEdits = () => {
    if (importedBackupMeta) {
      setPlanItems(buildPlanEntriesFromEntries(importedBackupMeta.entries));
    } else if (activeSavedBackup) {
      setPlanItems(buildPlanEntriesFromEntries(activeSavedBackup.entries || []));
    }
    setRestoreResult(null);
    setModalError(null);
  };

  const handleExecuteRestore = async () => {
    if (!canExecuteActions) return;
    const payload = buildPayload();
    if (!payload) {
      setModalError(
        isEn
          ? 'Enter the workstation IP and session credentials in the HelpDesk header first.'
          : 'ابتدا آدرس IP و مشخصات ورود سیستم کاربر را در نوار بالای صفحه HelpDesk وارد کنید.'
      );
      return;
    }
    if (enabledItems.length === 0) {
      setModalError(
        isEn
          ? 'Select at least one mapped drive entry to restore.'
          : 'حداقل یک درایو اشتراکی را برای بازگردانی انتخاب کنید.'
      );
      return;
    }
    if (duplicateLetterKeys.size > 0) {
      setModalError(
        isEn
          ? 'Duplicate target drive letters detected for the same user profile. Assign unique drive letters before restoring.'
          : 'حرف درایو تکراری برای یک کاربر انتخاب شده است. لطفاً حروف درایو یکتا انتخاب کنید.'
      );
      return;
    }
    if (invalidUncCount > 0) {
      setModalError(
        isEn
          ? 'One or more enabled entries have an invalid UNC path (must match \\\\Server\\Share).'
          : 'مسیر شبکه (UNC) یکی از ردیف‌های فعال نامعتبر است (باید به شکل \\\\Server\\Share باشد).'
      );
      return;
    }

    setSubmittingRestore(true);
    setModalError(null);
    setRestoreResult(null);
    try {
      const res = await restoreHelpdeskSharesRegistry({
        ...payload,
        items: planItems.map((p, idx) => ({ ...p, orderIndex: idx + 1 })),
        overwriteExisting,
        cleanupOldLetterOnRename,
        backupId: activeSavedBackup?.id,
      });
      setRestoreResult(res.data);
      if (res.rateLimit && onRateLimitUpdate) onRateLimitUpdate(res.rateLimit);
      if (onRestored) onRestored(res.data);
      await loadBackups();
    } catch (err: any) {
      setModalError(
        err?.message ||
          (isEn
            ? 'Failed to restore mapped network drives registry on workstation.'
            : 'بازگردانی رجیستری درایوهای اشتراکی روی سیستم کاربر ناموفق بود.')
      );
    } finally {
      setSubmittingRestore(false);
    }
  };

  const handleConfirmDeleteBackup = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    setDeletingBackupId(id);
    try {
      await deleteHelpdeskSharesRegistryBackup(id);
      if (selectedSourceId === id) {
        setSelectedSourceId('');
        setPlanItems([]);
      }
      await loadBackups();
    } catch (err: any) {
      setModalError(
        err?.message ||
          (isEn ? 'Failed to delete saved backup.' : 'حذف بکاپ ذخیره شده ناموفق بود.')
      );
    } finally {
      setDeletingBackupId(null);
    }
  };

  const canSubmit =
    canExecuteActions &&
    !submittingRestore &&
    enabledItems.length > 0 &&
    duplicateLetterKeys.size === 0 &&
    invalidUncCount === 0;

  const modalContent = (
    <>
      <div
        dir={isEn ? 'ltr' : 'rtl'}
        className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex flex-col items-center justify-center transition-all duration-200 ${
          isMaximized ? 'p-0' : 'p-3 sm:p-5 bg-black/75 backdrop-blur-sm'
        }`}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className={`flex flex-col overflow-hidden transition-all duration-200 ${
            isMaximized
              ? 'w-full h-full max-w-none max-h-full rounded-none border-none'
              : 'w-full max-w-6xl max-h-[89vh] rounded-2xl border shadow-2xl'
          } ${
            isLightMode
              ? 'bg-slate-50 border-slate-200 text-slate-900'
              : 'bg-slate-950 border-slate-800 text-slate-100'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b shrink-0 ${
              isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`p-2 rounded-xl border shrink-0 ${
                  isLightMode
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                    : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
                }`}
              >
                <DatabaseBackup className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className={`text-sm font-bold truncate ${textPrimary}`}>
                    {isEn
                      ? 'Network Drives Registry Backup & Ordered Restore'
                      : 'بکاپ و ریستور ترتیبی رجیستری درایوهای اشتراکی'}
                  </h3>
                  <FieldInfoTooltip
                    title={isEn ? 'Registry Scope (Network Drives Only)' : 'محدوده بکاپ و ریستور رجیستری'}
                    whatIsIt={
                      isEn
                        ? 'Backs up and restores ONLY persistent mapped network drive keys under HKEY_USERS\\<SID>\\Network\\<DriveLetter>.'
                        : 'این ابزار منحصراً کلیدهای مربوط به درایوهای شبکه (Mapped Network Drives) در مسیر رجیستری HKEY_USERS\\<SID>\\Network\\<DriveLetter> را بکاپ و بازیابی می‌کند.'
                    }
                    whyNeeded={
                      isEn
                        ? 'Preserves the exact drive letters, UNC paths, and order before workstation rebuilds or profile migrations without touching any other Windows registry branch.'
                        : 'قبل از تعویض ویندوز، جابجایی پروفایل یا تغییرات سیستمی، آرایش و ترتیب درایوهای اشتراکی را بدون دستکاری سایر بخش‌های رجیستری ویندوز حفظ و بازیابی می‌کند.'
                    }
                    example={
                      isEn
                        ? 'HKEY_USERS\\S-1-5-21-...\\Network\\Z -> \\\\fileserver\\Finance'
                        : 'HKEY_USERS\\S-1-5-21-...\\Network\\Z -> \\\\fileserver\\Finance'
                    }
                    isLightMode={isLightMode}
                    isEn={isEn}
                  />
                </div>
                <p className={`text-[11px] truncate ${textMuted}`}>
                  {isEn
                    ? `Target: ${hostname || workstationIp || 'Not specified'}${detectedLoggedInUser ? ` · Active User: ${detectedLoggedInUser}` : ''} · Strictly HKU\\<SID>\\Network Only`
                    : `سیستم مقصد: ${hostname || workstationIp || 'نامشخص'}${detectedLoggedInUser ? ` · کاربر فعال: ${detectedLoggedInUser}` : ''} · محدود به کلید HKU\\<SID>\\Network`}
                </p>
              </div>
            </div>

            <ModalHeaderControls
              onClose={onClose}
              onMinimize={onMinimize}
              onMaximizeToggle={() => setIsMaximized((v) => !v)}
              isMaximized={isMaximized}
              isLightMode={isLightMode}
              isEn={isEn}
            />
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Strict Scope Banner & Backup Actions */}
            <div className={`rounded-xl border p-3.5 space-y-3 ${surfaceBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                      isLightMode
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? 'Strict Scope: Only HKEY_USERS\\<SID>\\Network\\<Letter> is read or modified'
                        : 'محدوده امن و اختصاصی: فقط کلید HKEY_USERS\\<SID>\\Network\\<Letter> خوانده و نوشته می‌شود'}
                    </span>
                  </span>

                  <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeOfflineProfiles}
                      onChange={(e) => setIncludeOfflineProfiles(e.target.checked)}
                      className="rounded border-slate-400"
                    />
                    <span className={textMuted}>
                      {isEn ? 'Include offline user hives' : 'شامل پروفایل‌های آفلاین سیستم'}
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTakeBackupNow}
                    disabled={!canRunDiagnostics || backingUpNow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    {backingUpNow ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <DatabaseBackup className="w-3.5 h-3.5" />
                    )}
                    <span>{isEn ? 'Backup Registry Now' : 'گرفتن بکاپ جدید از رجیستری'}</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".reg,.json,.txt"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={!canRunDiagnostics}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                      isLightMode
                        ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Import .reg / .json' : 'بارگذاری فایل .reg / .json'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => loadBackups()}
                    disabled={loadingBackups || !canRunDiagnostics}
                    className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-50 ${
                      isLightMode
                        ? 'bg-white hover:bg-slate-100 text-slate-600 border-slate-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                    }`}
                    title={isEn ? 'Refresh Saved Backups' : 'بروزرسانی لیست بکاپ‌ها'}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingBackups ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Saved Backups Selector Strip */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className={`font-bold ${textPrimary}`}>
                    {isEn ? `Saved Registry Backups (${backups.length})` : `بکاپ‌های ذخیره شده (${backups.length})`}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setHostFilterMode('current')}
                      className={`px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                        hostFilterMode === 'current'
                          ? 'bg-sky-600 text-white border-sky-500 font-semibold'
                          : isLightMode
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {isEn ? `This Host (${workstationIp || 'All'})` : `همین سیستم (${workstationIp || 'همه'})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHostFilterMode('all')}
                      className={`px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                        hostFilterMode === 'all'
                          ? 'bg-sky-600 text-white border-sky-500 font-semibold'
                          : isLightMode
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {isEn ? 'All Hosts (Migration)' : 'همه سیستم‌ها (انتقال به سیستم دیگر)'}
                    </button>
                  </div>
                </div>

                {backups.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto pe-1">
                    {backups.map((b) => {
                      const isSelected = !importedBackupMeta && selectedSourceId === b.id;
                      const letterSummary = (b.entries || []).map((e) => e.driveLetter).join(', ');
                      return (
                        <div
                          key={b.id}
                          onClick={() => handleSelectBackupRecord(b)}
                          className={`rounded-xl border p-2.5 text-xs transition cursor-pointer flex flex-col justify-between gap-2 ${
                            isSelected
                              ? isLightMode
                                ? 'bg-indigo-50 border-indigo-400 ring-1 ring-indigo-400'
                                : 'bg-indigo-500/15 border-indigo-500 ring-1 ring-indigo-500/50'
                              : isLightMode
                              ? 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                              : 'bg-slate-950/70 hover:bg-slate-900 border-slate-800'
                          }`}
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span dir="ltr" className={`font-mono font-bold truncate ${textPrimary}`}>
                                {b.hostname || b.targetIp} ({b.targetIp})
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  isLightMode
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {b.entryCount}
                              </span>
                            </div>
                            <div className={`text-[10px] truncate font-mono ${textMuted}`} dir="ltr">
                              {letterSummary || (isEn ? 'Empty backup' : 'بکاپ خالی')}
                            </div>
                            <div className={`text-[10px] truncate ${textMuted}`}>
                              {new Date(b.createdAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')} · {b.actorName}
                            </div>
                          </div>

                          <div
                            className="flex items-center justify-end gap-1 pt-1 border-t border-slate-200/60 dark:border-slate-800"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                triggerTextDownload(
                                  `network-drives-${(b.hostname || b.targetIp).replace(/[^a-zA-Z0-9._-]/g, '_')}-${b.id}.reg`,
                                  b.regContent
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                                isLightMode
                                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                              }`}
                              title={isEn ? 'Download .reg file' : 'دانلود فایل .reg'}
                            >
                              <Download className="w-3 h-3" />
                              <span>.reg</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                triggerTextDownload(
                                  `network-drives-${(b.hostname || b.targetIp).replace(/[^a-zA-Z0-9._-]/g, '_')}-${b.id}.json`,
                                  JSON.stringify(b, null, 2),
                                  'application/json;charset=utf-8'
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                                isLightMode
                                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                              }`}
                              title={isEn ? 'Download .json backup' : 'دانلود فایل .json'}
                            >
                              <Download className="w-3 h-3" />
                              <span>.json</span>
                            </button>
                            {canExecuteActions && (
                              <button
                                type="button"
                                disabled={deletingBackupId === b.id}
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'generic',
                                    id: b.id,
                                    name: `${b.hostname || b.targetIp} (${b.entryCount})`,
                                    category: isEn ? 'Registry Backup' : 'بکاپ رجیستری',
                                    description: isEn
                                      ? `Delete saved mapped drives registry backup (${letterSummary || b.id})?`
                                      : `آیا بکاپ رجیستری درایوهای اشتراکی (${letterSummary || b.id}) حذف شود؟`,
                                  })
                                }
                                className="p-1 rounded border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 cursor-pointer disabled:opacity-50"
                                title={isEn ? 'Delete Backup' : 'حذف بکاپ'}
                              >
                                {deletingBackupId === b.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className={`p-3 rounded-xl border text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                    {loadingBackups
                      ? isEn
                        ? 'Loading backups...'
                        : 'در حال بارگذاری بکاپ‌ها...'
                      : isEn
                      ? 'No saved backups found yet. Click "Backup Registry Now" or import a .reg/.json file.'
                      : 'هنوز بکاپی ذخیره نشده است. روی «گرفتن بکاپ جدید از رجیستری» کلیک کنید یا فایل .reg/.json بارگذاری نمایید.'}
                  </div>
                )}

                {importedBackupMeta && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      isLightMode
                        ? 'bg-sky-50 border-sky-200 text-sky-900'
                        : 'bg-sky-500/15 border-sky-500/30 text-sky-200'
                    }`}
                  >
                    <span>
                      {isEn
                        ? `Loaded imported file: "${importedBackupMeta.filename}" (${importedBackupMeta.format.toUpperCase()}, ${importedBackupMeta.entries.length} drive(s))`
                        : `فایل بارگذاری شده: «${importedBackupMeta.filename}» (${importedBackupMeta.format.toUpperCase()}، ${importedBackupMeta.entries.length} درایو)`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setImportedBackupMeta(null);
                        const first = backups[0] || null;
                        setSelectedSourceId(first ? first.id : '');
                        setPlanItems(first ? buildPlanEntriesFromEntries(first.entries || []) : []);
                      }}
                      className="text-[11px] font-semibold underline cursor-pointer"
                    >
                      {isEn ? 'Clear Import' : 'لغو فایل'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs flex items-start gap-2 text-rose-500">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className={isLightMode ? 'text-rose-800' : 'text-rose-200'}>{modalError}</span>
              </div>
            )}

            {/* Ordered Assignment Review & Letter Editor */}
            <div className={`rounded-xl border p-4 space-y-3.5 ${surfaceBg}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-sky-500" />
                    <h4 className={`text-xs sm:text-sm font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Ordered Drive Assignments to Restore'
                        : 'ترتیب و حروف درایو برای ریستور (تأیید یا ویرایش قبل از اعمال)'}
                    </h4>
                    <FieldInfoTooltip
                      title={isEn ? 'Pre-Restore Letter Review' : 'بررسی حروف درایو پیش از ریستور'}
                      whatIsIt={
                        isEn
                          ? 'Displays the exact ordered list of network drives and their target drive letters (D:-Z:) before writing them to the Windows Registry.'
                          : 'لیست دقیق و ترتیبی پوشه‌های اشتراکی و حرف درایو اختصاصی هرکدام (D: تا Z:) را قبل از ثبت در رجیستری نمایش می‌دهد.'
                      }
                      whyNeeded={
                        isEn
                          ? 'Prevents letter collisions and lets you reassign any drive letter, target user profile, UNC path, or restore order—or click OK immediately to restore untouched.'
                          : 'اجازه می‌دهد قبل از ریستور مطمئن شوید چه حروفی قرار است اساین شوند، در صورت نیاز حرف یا مسیر هر درایو را تغییر دهید یا بدون تغییر دکمه تأیید را بزنید.'
                      }
                      example={
                        isEn
                          ? 'Change Z: -> M: if Z: is already taken, or leave Z: -> Z: and click OK.'
                          : 'مثلاً در صورت اشغال بودن درایو Z: آن را به M: تغییر دهید یا با همان Z: تأیید کنید.'
                      }
                      isLightMode={isLightMode}
                      isEn={isEn}
                    />
                  </div>
                  <p className={`text-xs ${textMuted}`}>
                    {isEn
                      ? 'These shared folders are about to be restored with the drive letters and order shown below. You can change any drive letter, UNC path, target user, or order—or simply click OK to restore as-is.'
                      : 'این پوشه‌های اشتراکی قرار است دقیقاً با همین ترتیب و حروف درایو زیر در رجیستری اساین شوند. اگر نیاز به تغییر حرف درایو، مسیر، کاربر یا ترتیب دارید اصلاح کنید؛ در غیر این صورت روی «تأیید و ریستور به همین شکل و ترتیب» بزنید.'}
                  </p>
                </div>

                {planItems.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowRegPreview((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                        showRegPreview
                          ? 'bg-sky-600 text-white border-sky-500'
                          : isLightMode
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Preview .reg' : 'پیش‌نمایش .reg'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetPlanEdits}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                        isLightMode
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Reset Edits' : 'بازگردانی به اصل بکاپ'}</span>
                    </button>
                  </div>
                )}
              </div>

              {planItems.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs border-collapse">
                    <thead className={isLightMode ? 'bg-slate-50 text-slate-600' : 'bg-slate-900/90 text-slate-400'}>
                      <tr className="border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2 px-2.5 text-center w-10">{isEn ? 'On' : 'فعال'}</th>
                        <th className="py-2 px-2.5 text-center w-24">{isEn ? 'Order' : 'ترتیب'}</th>
                        <th className="py-2 px-2.5 text-start w-20">{isEn ? 'Saved' : 'حرف قبلی'}</th>
                        <th className="py-2 px-2.5 text-start w-44">{isEn ? 'Assign Letter' : 'حرف جدید (اساین)'}</th>
                        <th className="py-2 px-2.5 text-start min-w-[210px]">{isEn ? 'UNC Share Path' : 'مسیر پوشه اشتراکی (UNC)'}</th>
                        <th className="py-2 px-2.5 text-start min-w-[200px]">{isEn ? 'Target User / SID' : 'کاربر / SID مقصد'}</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
                      {planItems.map((item, idx) => {
                        const isLetterChanged = item.originalDriveLetter !== item.targetDriveLetter;
                        const hasDup =
                          item.enabled &&
                          duplicateLetterKeys.has(`${item.sid}|${item.targetDriveLetter}`);
                        const isOccupiedOnHost = usedDriveSet.has(item.targetDriveLetter);
                        const isUncValid = /^\\\\[^\\\s]+\\[^\\]+/.test(
                          String(item.remotePath || '').trim().replace(/\//g, '\\')
                        );
                        const hasBackupSidInProfiles = userProfiles.some((u) => u.sid === item.sid);

                        return (
                          <tr
                            key={`${item.originalDriveLetter}-${idx}`}
                            className={!item.enabled ? 'opacity-50' : ''}
                          >
                            <td className="py-2 px-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={item.enabled}
                                onChange={(e) =>
                                  handleUpdateItem(idx, { enabled: e.target.checked })
                                }
                                className="rounded border-slate-400 cursor-pointer"
                              />
                            </td>

                            <td className="py-2 px-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <span
                                  className={`px-1.5 py-0.5 rounded font-mono font-bold text-[11px] ${
                                    isLightMode
                                      ? 'bg-slate-200 text-slate-800'
                                      : 'bg-slate-800 text-slate-200'
                                  }`}
                                >
                                  #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveItem(idx, -1)}
                                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                                  title={isEn ? 'Move Up' : 'انتقال به بالا'}
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === planItems.length - 1}
                                  onClick={() => handleMoveItem(idx, 1)}
                                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                                  title={isEn ? 'Move Down' : 'انتقال به پایین'}
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                            </td>

                            <td className="py-2 px-2.5 font-mono font-bold whitespace-nowrap">
                              <span
                                dir="ltr"
                                className={`inline-flex items-center px-2 py-0.5 rounded border ${
                                  isLightMode
                                    ? 'bg-slate-100 border-slate-200 text-slate-700'
                                    : 'bg-slate-800 border-slate-700 text-slate-300'
                                }`}
                              >
                                {item.originalDriveLetter}
                              </span>
                            </td>

                            <td className="py-2 px-2.5">
                              <div className="space-y-1">
                                <select
                                  dir="ltr"
                                  value={item.targetDriveLetter}
                                  disabled={!item.enabled}
                                  onChange={(e) =>
                                    handleUpdateItem(idx, { targetDriveLetter: e.target.value })
                                  }
                                  className={`w-full px-2 py-1.5 rounded-lg border text-xs font-mono font-bold outline-none transition ${
                                    hasDup
                                      ? 'border-rose-500 bg-rose-500/10 text-rose-500'
                                      : inputCls
                                  }`}
                                >
                                  {DRIVE_LETTERS.map((dl) => {
                                    const occupied = usedDriveSet.has(dl);
                                    return (
                                      <option key={dl} value={dl}>
                                        {dl}
                                        {occupied
                                          ? isEn
                                            ? ' (in use)'
                                            : ' (در حال استفاده)'
                                          : ''}
                                      </option>
                                    );
                                  })}
                                </select>
                                <div className="flex flex-wrap gap-1 text-[10px]">
                                  {isLetterChanged && (
                                    <span className="text-amber-500 font-semibold">
                                      {isEn ? 'Changed' : 'تغییر یافته'}
                                    </span>
                                  )}
                                  {hasDup && (
                                    <span className="text-rose-500 font-semibold">
                                      {isEn ? 'Duplicate letter!' : 'حرف تکراری!'}
                                    </span>
                                  )}
                                  {!hasDup && isOccupiedOnHost && (
                                    <span className={textMuted}>
                                      {isEn ? 'Currently mounted' : 'هم‌اکنون متصل است'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="py-2 px-2.5">
                              <input
                                type="text"
                                dir="ltr"
                                value={item.remotePath}
                                disabled={!item.enabled}
                                onChange={(e) =>
                                  handleUpdateItem(idx, { remotePath: e.target.value })
                                }
                                className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none transition ${
                                  item.enabled && !isUncValid
                                    ? 'border-rose-500 bg-rose-500/10'
                                    : inputCls
                                }`}
                              />
                              <div className={`text-[10px] mt-0.5 truncate ${textMuted}`}>
                                {item.providerName || 'Microsoft Windows Network'}
                                {item.userName ? ` · UserName: ${item.userName}` : ''}
                              </div>
                            </td>

                            <td className="py-2 px-2.5">
                              <select
                                dir="ltr"
                                value={item.sid}
                                disabled={!item.enabled}
                                onChange={(e) => {
                                  const nextSid = e.target.value;
                                  const matchedProf = userProfiles.find((u) => u.sid === nextSid);
                                  handleUpdateItem(idx, {
                                    sid: nextSid,
                                    ownerUser:
                                      nextSid === ACTIVE_USER_SID_SENTINEL
                                        ? detectedLoggedInUser || 'Active Logged-In User'
                                        : matchedProf?.username || item.ownerUser || nextSid,
                                  });
                                }}
                                className={`w-full px-2 py-1.5 rounded-lg border text-xs font-mono outline-none transition ${inputCls}`}
                              >
                                {item.sid === ACTIVE_USER_SID_SENTINEL && (
                                  <option value={ACTIVE_USER_SID_SENTINEL}>
                                    {isEn
                                      ? `Active User (${detectedLoggedInUser || 'HKCU'})`
                                      : `کاربر فعال سیستم (${detectedLoggedInUser || 'HKCU'})`}
                                  </option>
                                )}
                                {item.sid !== ACTIVE_USER_SID_SENTINEL && !hasBackupSidInProfiles && (
                                  <option value={item.sid}>
                                    {item.ownerUser || item.sid} ({item.sid})
                                  </option>
                                )}
                                {userProfiles.map((u) => (
                                  <option key={u.sid} value={u.sid}>
                                    {u.username}
                                    {u.isActiveLoggedIn ? (isEn ? ' [Active]' : ' [فعال]') : ''} ({u.sid})
                                  </option>
                                ))}
                                {item.sid !== ACTIVE_USER_SID_SENTINEL && (
                                  <option value={ACTIVE_USER_SID_SENTINEL}>
                                    {isEn
                                      ? `Current Active User (${detectedLoggedInUser || 'Auto SID'})`
                                      : `کاربر فعال فعلی سیستم (${detectedLoggedInUser || 'خودکار'})`}
                                  </option>
                                )}
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className={`p-5 rounded-xl border text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                  {isEn
                    ? 'Select a saved backup above, click "Backup Registry Now", or import a .reg/.json file to preview and restore mapped drives.'
                    : 'یک بکاپ ذخیره شده را از بالا انتخاب کنید، بکاپ جدید بگیرید یا یک فایل .reg/.json بارگذاری کنید تا لیست درایوها برای بررسی و ریستور نمایش داده شود.'}
                </div>
              )}

              {/* Options */}
              {planItems.length > 0 && (
                <div className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${subSurfaceBg}`}>
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={overwriteExisting}
                        onChange={(e) => setOverwriteExisting(e.target.checked)}
                        className="rounded border-slate-400"
                      />
                      <span className={textPrimary}>
                        {isEn
                          ? 'Overwrite if drive letter already exists in Network registry'
                          : 'بازنویسی کلید درایو در رجیستری Network در صورت وجود'}
                      </span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={cleanupOldLetterOnRename}
                        onChange={(e) => setCleanupOldLetterOnRename(e.target.checked)}
                        className="rounded border-slate-400"
                      />
                      <span className={textPrimary}>
                        {isEn
                          ? 'Remove old letter key in Network registry when letter is changed'
                          : 'حذف کلید حرف قبلی از رجیستری Network هنگام تغییر حرف درایو'}
                      </span>
                    </label>
                  </div>

                  <FieldInfoTooltip
                    title={isEn ? 'Registry Restore Safety Options' : 'تنظیمات ایمنی بازگردانی رجیستری'}
                    whatIsIt={
                      isEn
                        ? 'Controls whether existing subkeys inside HKU\\<SID>\\Network are overwritten and whether renamed drive letters clean up their previous Network subkey.'
                        : 'مشخص می‌کند که آیا کلیدهای هم‌نام داخل HKU\\<SID>\\Network بازنویسی شوند و هنگام تغییر حرف درایو، حرف قبلی از زیرشاخه Network پاک شود یا خیر.'
                    }
                    whyNeeded={
                      isEn
                        ? 'Cleanly supports swapping or reassigning drive letters (e.g. Z: -> Y:) without leaving stale duplicate Network entries or touching anything outside Network.'
                        : 'هنگام جابجایی یا تغییر حروف درایو (مثلاً Z: به Y:) از باقی ماندن ورودی تکراری جلوگیری می‌کند بدون آنکه به جای دیگری از رجیستری دست بزند.'
                    }
                    example={
                      isEn
                        ? 'Keep both enabled for clean exact-state restoration.'
                        : 'برای بازگردانی تمیز و دقیق، فعال بودن هر دو گزینه پیشنهاد می‌شود.'
                    }
                    isLightMode={isLightMode}
                    isEn={isEn}
                  />
                </div>
              )}

              {/* Live .reg preview */}
              {showRegPreview && planItems.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={`font-semibold ${textMuted}`}>
                      {isEn
                        ? 'Generated .reg Preview (Strictly HKEY_USERS\\<SID>\\Network ONLY)'
                        : 'پیش‌نمایش فایل .reg (منحصراً شاخه HKEY_USERS\\<SID>\\Network)'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        triggerTextDownload(
                          `network-drives-restore-preview.reg`,
                          liveRegPreview
                        )
                      }
                      className="inline-flex items-center gap-1 text-sky-500 hover:underline font-semibold cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>{isEn ? 'Download Preview .reg' : 'دانلود همین پیش‌نمایش (.reg)'}</span>
                    </button>
                  </div>
                  <pre
                    dir="ltr"
                    className={`p-3 rounded-xl border text-[11px] font-mono overflow-x-auto max-h-52 ${
                      isLightMode
                        ? 'bg-slate-900 text-emerald-300 border-slate-300'
                        : 'bg-black text-emerald-300 border-slate-800'
                    }`}
                  >
                    {liveRegPreview}
                  </pre>
                </div>
              )}
            </div>

            {/* Restore Execution Result */}
            {restoreResult && (
              <div
                className={`rounded-xl border p-4 space-y-2.5 text-xs ${
                  restoreResult.failedCount === 0
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-amber-500/40 bg-amber-500/10'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {restoreResult.failedCount === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span className={textPrimary}>
                    {isEn ? restoreResult.message : restoreResult.messageFa}
                  </span>
                </div>
                <p className={`text-[11px] ${textMuted}`}>
                  {isEn
                    ? 'Note: Windows Explorer loads HKU\\<SID>\\Network keys when the user signs in (or after Explorer/session reconnect). Click "Refresh Shares" to verify the restored registry keys.'
                    : 'نکته: ویندوز اکسپلورر کلیدهای HKU\\<SID>\\Network را در ورود کاربر (یا پس از اتصال مجدد) بارگذاری می‌کند. لیست شیرفولدرها هم‌اکنون بروزرسانی می‌شود تا کلیدهای رجیستری را مشاهده کنید.'}
                </p>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {restoreResult.results.map((r, i) => (
                    <div
                      key={i}
                      dir="ltr"
                      className={`px-2.5 py-1.5 rounded-lg border font-mono text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                        isLightMode
                          ? 'bg-white/90 border-slate-200 text-slate-800'
                          : 'bg-slate-950/80 border-slate-800 text-slate-200'
                      }`}
                    >
                      <span>
                        #{r.orderIndex} · {r.targetDriveLetter} → {r.remotePath} ({r.registryPath})
                      </span>
                      <span
                        className={`font-bold ${
                          r.status === 'restored'
                            ? 'text-emerald-500'
                            : r.status === 'skipped_exists'
                            ? 'text-amber-500'
                            : 'text-rose-500'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t shrink-0 ${
              isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}
          >
            <div className={`text-xs ${textMuted}`}>
              {planItems.length > 0 ? (
                duplicateLetterKeys.size > 0 ? (
                  <span className="text-rose-500 font-semibold">
                    {isEn
                      ? 'Resolve duplicate target drive letters to enable restore.'
                      : 'برای فعال شدن ریستور، حروف درایو تکراری را برطرف کنید.'}
                  </span>
                ) : (
                  <span>
                    {isEn
                      ? `${enabledItems.length} of ${planItems.length} share(s) selected in order #1 → #${planItems.length}`
                      : `${enabledItems.length} مورد از ${planItems.length} پوشه اشتراکی به ترتیب شماره ۱ تا ${planItems.length} آماده ریستور است`}
                  </span>
                )
              ) : (
                <span>
                  {isEn ? 'No restore entries loaded' : 'هیچ موردی برای ریستور بارگذاری نشده است'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
              >
                {isEn ? 'Cancel' : 'انصراف / بستن'}
              </button>

              <button
                type="button"
                disabled={!canSubmit}
                onClick={handleExecuteRestore}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg transition cursor-pointer"
              >
                {submittingRestore ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : !canExecuteActions ? (
                  <Lock className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {isEn
                    ? 'OK & Restore Registry in Order'
                    : 'تأیید و ریستور به همین شکل و ترتیب'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        target={deleteTarget}
        onConfirm={handleConfirmDeleteBackup}
        isLightMode={isLightMode}
      />
    </>
  );

  return createPortal(modalContent, document.body);
};
