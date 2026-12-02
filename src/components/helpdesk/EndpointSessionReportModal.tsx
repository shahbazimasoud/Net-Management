import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FileText,
  FileCode2,
  Printer,
  CheckSquare,
  Square,
  Loader2,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Server,
} from 'lucide-react';
import { ModalHeaderControls } from '../common/ModalHeaderControls';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import {
  HELPDESK_REPORT_CATEGORIES,
  HELPDESK_REPORT_SECTIONS_CATALOG,
  HelpdeskReportSectionId,
  HelpdeskSessionReportSnapshot,
  downloadHelpdeskSessionHtmlReport,
  getHelpdeskReportSectionStatus,
  printHelpdeskSessionPdfReport,
} from '../../utils/helpdeskSessionReportExport';

interface EndpointSessionReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize: () => void;
  isLightMode: boolean;
  isEn: boolean;
  snapshot: HelpdeskSessionReportSnapshot;
  canFetchRemote: boolean;
  canViewEventViewer: boolean;
  canViewCredentials: boolean;
  canViewBrowserHistory: boolean;
  canViewCertificatesTab?: boolean;
  onFetchSection: (sectionId: HelpdeskReportSectionId) => Promise<void>;
  getLatestSnapshot?: () => HelpdeskSessionReportSnapshot;
}

export const EndpointSessionReportModal: React.FC<EndpointSessionReportModalProps> = ({
  isOpen,
  onClose,
  onMinimize,
  isLightMode,
  isEn,
  snapshot,
  canFetchRemote,
  canViewEventViewer,
  canViewCredentials,
  canViewBrowserHistory,
  canViewCertificatesTab = true,
  onFetchSection,
  getLatestSnapshot,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [detailMode, setDetailMode] = useState<'standard' | 'full'>('standard');
  const [autoFetchMissing, setAutoFetchMissing] = useState<boolean>(true);
  const [reportTitle, setReportTitle] = useState('');
  const [operatorNotes, setOperatorNotes] = useState('');
  const [selectedSections, setSelectedSections] = useState<HelpdeskReportSectionId[]>([]);
  const [fetchProgress, setFetchProgress] = useState<{
    active: boolean;
    done: number;
    total: number;
    currentLabel: string;
  } | null>(null);
  const [exportNotice, setExportNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const permittedCatalog = useMemo(() => {
    return HELPDESK_REPORT_SECTIONS_CATALOG.filter((sec) => {
      if (sec.rbacGate === 'events' && !canViewEventViewer) return false;
      if (sec.rbacGate === 'credentials' && !canViewCredentials) return false;
      if (sec.rbacGate === 'browser_history' && !canViewBrowserHistory) return false;
      if (sec.rbacGate === 'certificates' && !canViewCertificatesTab) return false;
      return true;
    });
  }, [canViewEventViewer, canViewCredentials, canViewBrowserHistory, canViewCertificatesTab]);

  const sectionStatuses = useMemo(() => {
    const map = new Map<HelpdeskReportSectionId, ReturnType<typeof getHelpdeskReportSectionStatus>>();
    for (const sec of permittedCatalog) {
      map.set(sec.id, getHelpdeskReportSectionStatus(sec.id, snapshot));
    }
    return map;
  }, [permittedCatalog, snapshot]);

  // Initialize default selection when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setExportNotice(null);
    const loadedIds = permittedCatalog
      .filter((sec) => sectionStatuses.get(sec.id)?.hasData)
      .map((sec) => sec.id);
    if (loadedIds.length > 0) {
      setSelectedSections(loadedIds);
    } else {
      setSelectedSections(['health']);
    }
    // Only reset on initial open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !fetchProgress?.active) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, fetchProgress?.active]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return permittedCatalog;
    return permittedCatalog.filter((sec) => {
      const hay = `${sec.labelEn} ${sec.labelFa} ${sec.descEn} ${sec.descFa} ${sec.id}`.toLowerCase();
      return hay.includes(q);
    });
  }, [permittedCatalog, searchQuery]);

  const loadedCount = useMemo(
    () => permittedCatalog.filter((sec) => sectionStatuses.get(sec.id)?.hasData).length,
    [permittedCatalog, sectionStatuses]
  );

  const selectedUnloadedIds = useMemo(
    () =>
      selectedSections.filter((id) => {
        const st = sectionStatuses.get(id);
        return st ? !st.hasData : false;
      }),
    [selectedSections, sectionStatuses]
  );

  if (!isOpen) return null;

  const selectedSet = new Set(selectedSections);

  const toggleSection = (id: HelpdeskReportSectionId) => {
    setSelectedSections((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      const nextSet = new Set([...prev, id]);
      return permittedCatalog.map((s) => s.id).filter((sid) => nextSet.has(sid));
    });
  };

  const selectLoadedOnly = () => {
    const loaded = permittedCatalog
      .filter((sec) => sectionStatuses.get(sec.id)?.hasData)
      .map((sec) => sec.id);
    setSelectedSections(loaded);
  };

  const selectAllPermitted = () => {
    setSelectedSections(permittedCatalog.map((sec) => sec.id));
  };

  const clearSelection = () => {
    setSelectedSections([]);
  };

  const toggleCategory = (catId: string) => {
    const catIds = permittedCatalog.filter((s) => s.category === catId).map((s) => s.id);
    const allIn = catIds.every((id) => selectedSet.has(id));
    setSelectedSections((prev) => {
      const next = new Set(prev);
      for (const id of catIds) {
        if (allIn) next.delete(id);
        else next.add(id);
      }
      return permittedCatalog.map((s) => s.id).filter((sid) => next.has(sid));
    });
  };

  const runFetchMissingSections = async (idsToFetch: HelpdeskReportSectionId[]) => {
    if (!canFetchRemote || idsToFetch.length === 0) return;
    const catMap = new Map(permittedCatalog.map((c) => [c.id, c]));
    setFetchProgress({
      active: true,
      done: 0,
      total: idsToFetch.length,
      currentLabel: '',
    });
    try {
      for (let i = 0; i < idsToFetch.length; i += 1) {
        const id = idsToFetch[i];
        const meta = catMap.get(id);
        setFetchProgress({
          active: true,
          done: i,
          total: idsToFetch.length,
          currentLabel: isEn ? meta?.labelEn || id : meta?.labelFa || id,
        });
        try {
          await onFetchSection(id);
        } catch {
          // Section-level errors stay recorded in RAM error states for authentic report rendering
        }
      }
    } finally {
      setFetchProgress(null);
    }
  };

  const handleExport = async (format: 'html' | 'pdf') => {
    if (selectedSections.length === 0) {
      setExportNotice({
        ok: false,
        text: isEn
          ? 'Please select at least one report section before exporting.'
          : 'لطفاً حداقل یک بخش را برای تولید گزارش انتخاب کنید.',
      });
      return;
    }

    setExportNotice(null);

    if (autoFetchMissing && canFetchRemote && selectedUnloadedIds.length > 0) {
      await runFetchMissingSections(selectedUnloadedIds);
    }

    const activeSnapshot = getLatestSnapshot ? getLatestSnapshot() : snapshot;

    try {
      if (format === 'html') {
        const { filename } = downloadHelpdeskSessionHtmlReport({
          isEn,
          selectedSections,
          snapshot: activeSnapshot,
          detailMode,
          reportTitle,
          operatorNotes,
        });
        setExportNotice({
          ok: true,
          text: isEn
            ? `Standalone HTML report downloaded: ${filename}`
            : `گزارش HTML با موفقیت دانلود شد: ${filename}`,
        });
      } else {
        printHelpdeskSessionPdfReport({
          isEn,
          selectedSections,
          snapshot: activeSnapshot,
          detailMode,
          reportTitle,
          operatorNotes,
        });
        setExportNotice({
          ok: true,
          text: isEn
            ? 'Formatted PDF print dialog opened. Choose "Save as PDF" to export.'
            : 'پنجره استاندارد خروجی/چاپ PDF باز شد؛ گزینه Save as PDF را انتخاب کنید.',
        });
      }
    } catch (err: any) {
      setExportNotice({
        ok: false,
        text:
          err?.message ||
          (isEn ? 'Failed to generate endpoint report.' : 'خطا در تولید گزارش خروجی سیستم.'),
      });
    }
  };

  const surfaceCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900 border-slate-800 text-slate-100';
  const subSurfaceCls = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/70 border-slate-800 text-slate-200';
  const inputCls = isLightMode
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-500';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const hostBadgeText =
    snapshot.healthData?.hostname ||
    snapshot.sysInfoData?.hostname ||
    snapshot.targetIp ||
    (isEn ? 'No Target Connected' : 'بدون سیستم هدف');

  return createPortal(
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !fetchProgress?.active) {
          onClose();
        }
      }}
    >
      <div
        className={`relative flex flex-col border shadow-2xl overflow-hidden transition-all duration-200 ${surfaceCls} ${
          isMaximized
            ? 'w-full h-full rounded-xl'
            : 'w-full max-w-5xl max-h-full rounded-2xl'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b shrink-0 ${
            isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                isLightMode
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
              }`}
            >
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold truncate">
                  {isEn
                    ? 'Agentless Endpoint Session Report Builder'
                    : 'سازنده گزارش جامع نشست سیستم کاربر (HTML / PDF)'}
                </h3>
                <span
                  dir="ltr"
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-semibold ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <Server className="w-3 h-3 inline me-1 text-sky-500" />
                  {hostBadgeText}
                </span>
              </div>
              <p className={`text-[11px] mt-0.5 truncate ${textMuted}`}>
                {isEn
                  ? 'Select the inspected HelpDesk tabs to include and export a standalone HTML report or print-ready PDF.'
                  : 'بخش‌ها و تب‌های مورد نظر از اطلاعات سیستم را انتخاب کرده و خروجی استاندارد HTML یا PDF دریافت کنید.'}
              </p>
            </div>
          </div>

          <ModalHeaderControls
            onClose={onClose}
            onMinimize={onMinimize}
            isMaximized={isMaximized}
            onMaximizeToggle={() => setIsMaximized((v) => !v)}
            isLightMode={isLightMode}
            isEn={isEn}
          />
        </div>

        {/* Top Configuration & Filter Strip */}
        <div
          className={`px-4 sm:px-5 py-3 border-b space-y-3 shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className={`flex items-center gap-1.5 text-[11px] font-semibold mb-1 ${textMuted}`}>
                <span>{isEn ? 'Report Title (Optional)' : 'عنوان گزارش (اختیاری)'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  fieldName={isEn ? 'Report Title' : 'عنوان گزارش'}
                  whatIsIt={
                    isEn
                      ? 'Custom headline printed in the report hero header and browser document title.'
                      : 'تیتر اختصاصی که در بالای گزارش HTML/PDF و عنوان سند نمایش داده می‌شود.'
                  }
                  whyNeeded={
                    isEn
                      ? 'Helps identify tickets, incidents, or audit tasks when archiving multiple reports.'
                      : 'برای دسته‌بندی بهتر گزارش‌ها هنگام پیوست به تیکت پشتیبانی یا آرشیو ماهانه کاربرد دارد.'
                  }
                  example={
                    isEn
                      ? 'Incident #4821 — Workstation Slow Performance Audit'
                      : 'تیکت ۴۸۲۱ — گزارش بررسی کندی سیستم مالی'
                  }
                />
              </label>
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder={
                  isEn
                    ? `Agentless Endpoint HelpDesk Report — ${hostBadgeText}`
                    : `گزارش وضعیت سیستم کاربر — ${hostBadgeText}`
                }
                className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none transition ${inputCls}`}
              />
            </div>

            <div className="md:col-span-3">
              <label className={`flex items-center gap-1.5 text-[11px] font-semibold mb-1 ${textMuted}`}>
                <span>{isEn ? 'Table Detail Level' : 'حجم جزئیات جداول'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  fieldName={isEn ? 'Table Detail Level' : 'سطح جزئیات گزارش'}
                  whatIsIt={
                    isEn
                      ? 'Controls maximum rows rendered inside large tables (processes, programs, services, logs).'
                      : 'حداکثر تعداد ردیف‌های جدول‌های بزرگ (پروسس‌ها، نرم‌افزارها، سرویس‌ها و لاگ‌ها) را مشخص می‌کند.'
                  }
                  whyNeeded={
                    isEn
                      ? 'Standard mode keeps PDF exports crisp and compact; Full List preserves deep audit tables.'
                      : 'حالت استاندارد فایل PDF را سبک و خوش‌خوان نگه می‌دارد و حالت کامل تا ۱۰۰۰ ردیف را خروجی می‌دهد.'
                  }
                  example={isEn ? 'Standard (60 rows) vs Full (1000 rows)' : 'استاندارد (۶۰ ردیف) یا کامل (۱۰۰۰ ردیف)'}
                />
              </label>
              <select
                value={detailMode}
                onChange={(e) => setDetailMode(e.target.value as 'standard' | 'full')}
                className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none transition ${inputCls}`}
              >
                <option value="standard">
                  {isEn ? 'Standard Summary (Up to 60 rows/table)' : 'خلاصه استاندارد (حداکثر ۶۰ ردیف در هر جدول)'}
                </option>
                <option value="full">
                  {isEn ? 'Full Audit Tables (Up to 1,000 rows/table)' : 'جزئیات کامل (تا ۱۰۰۰ ردیف در هر جدول)'}
                </option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                {isEn ? 'Filter Sections' : 'جستجو در بخش‌های گزارش'}
              </label>
              <div className="relative">
                <Search className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 ${textMuted}`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isEn ? 'Search tabs (e.g. hardware, security, GPO)...' : 'فیلتر تب‌ها (مثلاً شبکه، سخت‌افزار، آنتی‌ویروس)...'}
                  className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none transition ${inputCls}`}
                />
              </div>
            </div>
          </div>

          {/* Selection Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectLoadedOnly}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                }`}
              >
                {isEn ? `Select Loaded Only (${loadedCount})` : `فقط بخش‌های دارای داده (${loadedCount})`}
              </button>
              <button
                type="button"
                onClick={selectAllPermitted}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {isEn ? `Select All (${permittedCatalog.length})` : `انتخاب همه (${permittedCatalog.length})`}
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-800'
                }`}
              >
                {isEn ? 'Clear' : 'پاک کردن انتخاب'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {canFetchRemote && (
                <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoFetchMissing}
                    onChange={(e) => setAutoFetchMissing(e.target.checked)}
                    className="rounded border-slate-400 text-sky-600 focus:ring-sky-500"
                  />
                  <span className={isLightMode ? 'text-slate-700 font-medium' : 'text-slate-300 font-medium'}>
                    {isEn
                      ? 'Auto-fetch unloaded sections before export'
                      : 'دریافت خودکار بخش‌های دریافت‌نشده قبل از خروجی'}
                  </span>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    fieldName={isEn ? 'Auto-Fetch Missing Sections' : 'دریافت خودکار داده‌های ناقص'}
                    whatIsIt={
                      isEn
                        ? 'Automatically queries the connected workstation for any checked tab not yet loaded in RAM.'
                        : 'بخش‌های تیک‌خورده‌ای که هنوز از سیستم دریافت نشده‌اند را پیش از ساخت گزارش به‌صورت خودکار واکشی می‌کند.'
                    }
                    whyNeeded={
                      isEn
                        ? 'Saves manually clicking every HelpDesk tab before exporting a complete endpoint report.'
                        : 'نیاز به باز کردن تک‌تک تب‌ها قبل از گزارش‌گیری را برطرف کرده و گزارش کامل تحویل می‌دهد.'
                    }
                    example={
                      isEn
                        ? 'Checked: Hardware + Programs + Security -> Fetched live then exported'
                        : 'انتخاب سخت‌افزار + برنامه‌ها + امنیت -> دریافت لحظه‌ای و سپس خروجی'
                    }
                  />
                </label>
              )}

              {canFetchRemote && selectedUnloadedIds.length > 0 && (
                <button
                  type="button"
                  disabled={Boolean(fetchProgress?.active)}
                  onClick={() => runFetchMissingSections(selectedUnloadedIds)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[11px] font-semibold transition cursor-pointer"
                >
                  {fetchProgress?.active ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  <span>
                    {isEn
                      ? `Fetch ${selectedUnloadedIds.length} Missing Now`
                      : `دریافت فوری ${selectedUnloadedIds.length} بخش`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {fetchProgress?.active && (
            <div
              className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-3 text-xs ${
                isLightMode
                  ? 'bg-sky-50 border-sky-200 text-sky-900'
                  : 'bg-sky-950/30 border-sky-500/30 text-sky-200'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 className="w-3.5 h-3.5 text-sky-500 animate-spin shrink-0" />
                <span className="truncate">
                  {isEn
                    ? `Fetching live data (${fetchProgress.done + 1}/${fetchProgress.total}): ${fetchProgress.currentLabel}`
                    : `در حال دریافت اطلاعات واقعی (${fetchProgress.done + 1} از ${fetchProgress.total}): ${fetchProgress.currentLabel}`}
                </span>
              </div>
              <span className="font-mono text-[11px] shrink-0">
                {Math.round(((fetchProgress.done + 1) / Math.max(1, fetchProgress.total)) * 100)}%
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Body: Grouped Section Selection + Optional Operator Notes */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {HELPDESK_REPORT_CATEGORIES.map((cat) => {
            const items = filteredCatalog.filter((s) => s.category === cat.id);
            if (items.length === 0) return null;
            const catAllSelected = items.every((item) => selectedSet.has(item.id));
            return (
              <div key={cat.id} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-sky-500 inline-block" />
                    <span>{isEn ? cat.labelEn : cat.labelFa}</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className="text-[11px] font-semibold text-sky-500 hover:underline cursor-pointer"
                  >
                    {catAllSelected
                      ? isEn
                        ? 'Deselect Group'
                        : 'لغو انتخاب گروه'
                      : isEn
                      ? 'Select Group'
                      : 'انتخاب کل گروه'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {items.map((sec) => {
                    const checked = selectedSet.has(sec.id);
                    const st = sectionStatuses.get(sec.id);
                    const hasData = Boolean(st?.hasData);
                    const hasError = Boolean(st?.hasError);
                    return (
                      <div
                        key={sec.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleSection(sec.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSection(sec.id);
                          }
                        }}
                        className={`rounded-xl border p-3 transition cursor-pointer select-none flex flex-col justify-between gap-2 ${
                          checked
                            ? isLightMode
                              ? 'bg-sky-50/90 border-sky-400 shadow-sm'
                              : 'bg-sky-950/35 border-sky-500/60 shadow-sm'
                            : isLightMode
                            ? 'bg-white border-slate-200 hover:border-slate-300'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                            ) : (
                              <Square className={`w-4 h-4 shrink-0 mt-0.5 ${textMuted}`} />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold leading-snug flex items-center gap-1.5 flex-wrap">
                                <span>{isEn ? sec.labelEn : sec.labelFa}</span>
                                <span
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center"
                                >
                                  <FieldInfoTooltip
                                    isEn={isEn}
                                    isLightMode={isLightMode}
                                    fieldName={isEn ? sec.labelEn : sec.labelFa}
                                    whatIsIt={isEn ? sec.whatEn : sec.whatFa}
                                    whyNeeded={isEn ? sec.whyEn : sec.whyFa}
                                    example={isEn ? sec.exampleEn : sec.exampleFa}
                                  />
                                </span>
                              </div>
                              <p className={`text-[11px] mt-1 leading-relaxed ${textMuted}`}>
                                {isEn ? sec.descEn : sec.descFa}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-dashed border-slate-500/20">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              hasData
                                ? isLightMode
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-emerald-500/15 text-emerald-300'
                                : hasError
                                ? isLightMode
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-rose-500/15 text-rose-300'
                                : isLightMode
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {hasData ? (
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                            ) : hasError ? (
                              <AlertCircle className="w-3 h-3 shrink-0" />
                            ) : (
                              <Clock className="w-3 h-3 shrink-0" />
                            )}
                            <span>{isEn ? st?.badgeEn : st?.badgeFa}</span>
                          </span>
                          <span className={`text-[10px] font-mono ${textMuted}`} dir="ltr">
                            {sec.id}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {filteredCatalog.length === 0 && (
            <div className={`p-8 rounded-xl border text-center text-xs ${subSurfaceCls} ${textMuted}`}>
              {isEn
                ? 'No report sections match your search filter.'
                : 'هیچ بخشی مطابق با عبارت جستجوی شما یافت نشد.'}
            </div>
          )}

          {/* Optional Operator Notes */}
          <div className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceCls}`}>
            <label className={`flex items-center gap-1.5 text-xs font-semibold ${textMuted}`}>
              <span>{isEn ? 'Support Engineer Notes (Optional)' : 'توضیحات و جمع‌بندی کارشناس پشتیبانی (اختیاری)'}</span>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                fieldName={isEn ? 'Operator Notes' : 'توضیحات کارشناس'}
                whatIsIt={
                  isEn
                    ? 'Free-text summary block included at the top of the exported HTML or PDF report.'
                    : 'متن جمع‌بندی و توضیحات کارشناس که در ابتدای گزارش خروجی چاپ و درج می‌شود.'
                }
                whyNeeded={
                  isEn
                    ? 'Allows documenting troubleshooting actions taken, ticket ID, or escalation conclusions.'
                    : 'برای ثبت اقدامات انجام‌شده، شماره تیکت یا نتیجه ارجاع روی گزارش مستند کاربرد دارد.'
                }
                example={
                  isEn
                    ? 'Cleared stale SMB cache, ran gpupdate /force, verified VLAN 20 link speed 1 Gbps.'
                    : 'حذف کش قدیمی SMB، اجرای gpupdate و تایید اتصال با سرعت 1 Gbps روی VLAN 20.'
                }
              />
            </label>
            <textarea
              rows={2}
              value={operatorNotes}
              onChange={(e) => setOperatorNotes(e.target.value)}
              placeholder={
                isEn
                  ? 'Add optional technician findings, root-cause notes, or ticket reference...'
                  : 'توضیحات فنی، شماره تیکت یا جمع‌بندی بررسی را وارد کنید...'
              }
              className={`w-full px-3 py-2 rounded-lg border text-xs outline-none transition ${inputCls}`}
            />
          </div>
        </div>

        {/* Notice & Footer */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-t space-y-2.5 shrink-0 ${
            isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
          }`}
        >
          {exportNotice && (
            <div
              className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                exportNotice.ok
                  ? isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
                  : isLightMode
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-rose-950/35 border-rose-500/40 text-rose-300'
              }`}
            >
              {exportNotice.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              )}
              <span>{exportNotice.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className={`text-xs flex items-center gap-2 flex-wrap ${textMuted}`}>
              <Sparkles className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span>
                {isEn
                  ? `${selectedSections.length} section(s) selected · ${
                      selectedSections.length - selectedUnloadedIds.length
                    } ready in RAM`
                  : `${selectedSections.length} بخش انتخاب‌شده · ${
                      selectedSections.length - selectedUnloadedIds.length
                    } بخش آماده در حافظه`}
              </span>
              {selectedUnloadedIds.length > 0 && (
                <span className="text-amber-500 font-medium">
                  ·{' '}
                  {canFetchRemote
                    ? isEn
                      ? `${selectedUnloadedIds.length} not fetched yet`
                      : `${selectedUnloadedIds.length} بخش هنوز دریافت نشده`
                    : isEn
                    ? `${selectedUnloadedIds.length} not fetched (enter session credentials to auto-fetch)`
                    : `${selectedUnloadedIds.length} بخش دریافت‌نشده (برای دریافت خودکار اتصال نشست برقرار کنید)`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={Boolean(fetchProgress?.active)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {isEn ? 'Close' : 'بستن'}
              </button>

              <button
                type="button"
                disabled={selectedSections.length === 0 || Boolean(fetchProgress?.active)}
                onClick={() => handleExport('html')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                {fetchProgress?.active ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileCode2 className="w-3.5 h-3.5" />
                )}
                <span>{isEn ? 'Export HTML Report' : 'دریافت گزارش HTML'}</span>
              </button>

              <button
                type="button"
                disabled={selectedSections.length === 0 || Boolean(fetchProgress?.active)}
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                {fetchProgress?.active ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Printer className="w-3.5 h-3.5" />
                )}
                <span>{isEn ? 'Export / Print PDF' : 'خروجی / چاپ PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
