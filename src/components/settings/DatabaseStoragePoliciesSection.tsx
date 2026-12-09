import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Database,
  HardDrive,
  FolderOpen,
  Table2,
  Sliders,
  Search,
  RefreshCw,
  Save,
  Trash2,
  Shield,
  CheckCircle2,
  AlertTriangle,
  X,
  Minus,
  Maximize2,
  Minimize2,
  PhoneCall,
  Package,
  FileText,
  Headphones,
  Layers,
  MessageSquare,
  Server,
  Clock,
} from 'lucide-react';
import type {
  DatabaseDatasetCategory,
  DatabaseDatasetPolicy,
  DatabaseDatasetStorageInfo,
  DatabaseStorageInventoryResponse,
  DatasetPurgeResult,
} from '../../types';
import {
  fetchDatabaseStorageInventoryApi,
  saveDatabaseDatasetPoliciesApi,
  purgeDatabaseDatasetNowApi,
} from '../../services/api';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { useModalDock } from '../../context/ModalDockContext';

interface DatabaseStoragePoliciesSectionProps {
  isLightMode: boolean;
  isEn: boolean;
  refreshSignal?: number;
  onDataChanged?: () => void;
}

const CATEGORY_META: Record<
  DatabaseDatasetCategory,
  { en: string; fa: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  voip_imagicle: {
    en: 'Imagicle / VoIP',
    fa: 'ایمجیکل / VoIP',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    icon: PhoneCall,
  },
  assets_itsm: {
    en: 'Assets / ITSM',
    fa: 'دارایی‌ها / Assets',
    badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    icon: Package,
  },
  audit_logs: {
    en: 'Audit Logs',
    fa: 'لاگ‌های ممیزی',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    icon: FileText,
  },
  helpdesk: {
    en: 'HelpDesk & Bulk',
    fa: 'هلپ‌دسک و گزارش‌ها',
    badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    icon: Headphones,
  },
  system_cache: {
    en: 'Sessions & Cache',
    fa: 'نشست‌ها و کش',
    badgeClass: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
    icon: Layers,
  },
  comms: {
    en: 'Internal Comms',
    fa: 'پیام‌ها و اعلان‌ها',
    badgeClass: 'bg-pink-500/15 text-pink-400 border-pink-500/30',
    icon: MessageSquare,
  },
  core: {
    en: 'Core / Protected',
    fa: 'هسته / محافظت‌شده',
    badgeClass: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    icon: Shield,
  },
};

export const DatabaseStoragePoliciesSection: React.FC<DatabaseStoragePoliciesSectionProps> = ({
  isLightMode,
  isEn,
  refreshSignal = 0,
  onDataChanged,
}) => {
  const { dockModal, undockModal } = useModalDock();

  const [inventory, setInventory] = useState<DatabaseStorageInventoryResponse | null>(null);
  const [draftPolicies, setDraftPolicies] = useState<Record<string, DatabaseDatasetPolicy>>({});
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [savingAll, setSavingAll] = useState<boolean>(false);
  const [savingDatasetId, setSavingDatasetId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<'datasets' | 'tables'>('datasets');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DatabaseDatasetCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [highlightedDatasetId, setHighlightedDatasetId] = useState<string | null>(null);

  // Per-dataset manual purge modal state
  const [purgeTarget, setPurgeTarget] = useState<DatabaseDatasetStorageInfo | null>(null);
  const [purgeDays, setPurgeDays] = useState<number>(90);
  const [purgeMaxRows, setPurgeMaxRows] = useState<number>(0);
  const [purgeInactiveOnly, setPurgeInactiveOnly] = useState<boolean>(true);
  const [purgeConfirmText, setPurgeConfirmText] = useState<string>('');
  const [isPurging, setIsPurging] = useState<boolean>(false);
  const [isPurgeModalMaximized, setIsPurgeModalMaximized] = useState<boolean>(false);
  const [lastPurgeResult, setLastPurgeResult] = useState<DatasetPurgeResult | null>(null);

  const loadInventory = useCallback(
    async (asRefresh = false) => {
      if (asRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchDatabaseStorageInventoryApi();
        setInventory(res);
        const map: Record<string, DatabaseDatasetPolicy> = {};
        for (const ds of res.datasets || []) {
          map[ds.datasetId] = { ...ds.policy };
        }
        setDraftPolicies(map);
        setDirtyIds(new Set());
      } catch (err: any) {
        setErrorMsg(
          isEn
            ? `Failed to inspect database storage: ${err?.message || 'Connection error'}`
            : `خطا در دریافت وضعیت فضای پایگاه داده: ${err?.message || 'خطای ارتباط با سرور'}`
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isEn]
  );

  useEffect(() => {
    void loadInventory(false);
  }, [loadInventory, refreshSignal]);

  const updateDraft = (datasetId: string, patch: Partial<DatabaseDatasetPolicy>) => {
    setDraftPolicies((prev) => {
      const current = prev[datasetId] || {
        datasetId,
        autoPurgeEnabled: false,
        retentionDays: 0,
        maxRows: 0,
      };
      return {
        ...prev,
        [datasetId]: { ...current, ...patch },
      };
    });
    setDirtyIds((prev) => {
      const next = new Set(prev);
      next.add(datasetId);
      return next;
    });
  };

  const handleSavePolicies = async (singleDatasetId?: string) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    if (singleDatasetId) setSavingDatasetId(singleDatasetId);
    else setSavingAll(true);

    try {
      const payload: Record<string, Partial<DatabaseDatasetPolicy>> = singleDatasetId
        ? { [singleDatasetId]: draftPolicies[singleDatasetId] }
        : draftPolicies;

      const res = await saveDatabaseDatasetPoliciesApi(payload);
      if (res.datasetPolicies) {
        setDraftPolicies((prev) => ({ ...prev, ...res.datasetPolicies }));
      }
      setDirtyIds((prev) => {
        if (!singleDatasetId) return new Set();
        const next = new Set(prev);
        next.delete(singleDatasetId);
        return next;
      });
      setNoticeMsg(
        isEn
          ? singleDatasetId
            ? 'Dataset retention policy saved in PostgreSQL.'
            : 'All per-dataset retention policies saved in PostgreSQL.'
          : singleDatasetId
          ? 'سیاست نگهداری این مجموعه داده با موفقیت در PostgreSQL ذخیره شد.'
          : 'تمامی سیاست‌های نگهداری مجزای پایگاه داده با موفقیت در PostgreSQL ذخیره شدند.'
      );
      setTimeout(() => setNoticeMsg(null), 5000);
      await loadInventory(true);
      onDataChanged?.();
    } catch (err: any) {
      setErrorMsg(
        isEn
          ? `Failed to save policy: ${err?.message || 'Server error'}`
          : `خطا در ذخیره سیاست نگهداری: ${err?.message || 'خطای سرور'}`
      );
    } finally {
      setSavingAll(false);
      setSavingDatasetId(null);
    }
  };

  const openDatasetPurgeModal = (ds: DatabaseDatasetStorageInfo) => {
    const pol = draftPolicies[ds.datasetId] || ds.policy;
    setPurgeTarget(ds);
    setPurgeDays(pol.retentionDays > 0 ? pol.retentionDays : 90);
    setPurgeMaxRows(pol.maxRows || 0);
    setPurgeInactiveOnly(ds.supportsInactiveOnly ? pol.inactiveOnly !== false : false);
    setPurgeConfirmText('');
    setIsPurgeModalMaximized(false);
    undockModal('db-dataset-purge-modal');
  };

  const handleMinimizePurgeModal = () => {
    if (!purgeTarget) return;
    const targetSnapshot = purgeTarget;
    dockModal({
      id: 'db-dataset-purge-modal',
      labelEn: `Purge: ${targetSnapshot.titleEn}`,
      labelFa: `پاکسازی: ${targetSnapshot.titleFa}`,
      category: 'system',
      keepCurrentTab: true,
      onRestore: () => {
        setPurgeTarget(targetSnapshot);
        undockModal('db-dataset-purge-modal');
      },
      onClose: () => {
        setPurgeTarget(null);
      },
    });
    setPurgeTarget(null);
  };

  const handleExecuteDatasetPurge = async () => {
    if (!purgeTarget) return;
    setIsPurging(true);
    setErrorMsg(null);
    try {
      const res = await purgeDatabaseDatasetNowApi(purgeTarget.datasetId, {
        retentionDays: purgeDays,
        maxRows: purgeMaxRows,
        ...(purgeTarget.supportsInactiveOnly ? { inactiveOnly: purgeInactiveOnly } : {}),
      });
      setLastPurgeResult(res.result);
      setNoticeMsg(
        isEn
          ? `Cleaned "${purgeTarget.titleEn}": ${res.result.deletedTotal.toLocaleString()} records deleted in ${res.result.durationMs}ms.`
          : `پاکسازی «${purgeTarget.titleFa}» انجام شد: ${res.result.deletedTotal.toLocaleString()} رکورد در ${res.result.durationMs} میلی‌ثانیه حذف گردید.`
      );
      setPurgeTarget(null);
      setPurgeConfirmText('');
      await loadInventory(true);
      onDataChanged?.();
    } catch (err: any) {
      setErrorMsg(
        isEn
          ? `Dataset cleanup failed: ${err?.message || 'Database error'}`
          : `خطا در پاکسازی مجموعه داده: ${err?.message || 'خطای پایگاه داده'}`
      );
    } finally {
      setIsPurging(false);
    }
  };

  const formatDateCompact = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const filteredDatasets = useMemo(() => {
    const list = inventory?.datasets || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((ds) => {
      if (categoryFilter !== 'all' && ds.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        ds.titleEn.toLowerCase().includes(q) ||
        ds.titleFa.toLowerCase().includes(q) ||
        ds.datasetId.toLowerCase().includes(q) ||
        ds.tables.some((t) => t.tableName.toLowerCase().includes(q))
      );
    });
  }, [inventory?.datasets, categoryFilter, searchQuery]);

  const filteredTables = useMemo(() => {
    const list = inventory?.allTables || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((t) => {
      if (categoryFilter !== 'all' && t.moduleKey !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.tableName.toLowerCase().includes(q) ||
        t.fullName.toLowerCase().includes(q) ||
        t.tablespace.toLowerCase().includes(q) ||
        (t.datasetId || '').toLowerCase().includes(q)
      );
    });
  }, [inventory?.allTables, categoryFilter, searchQuery]);

  const cardSurface = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/80 border-slate-800 shadow-slate-950/30';
  const subSurface = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800/80';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-white';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const loc = inventory?.location;

  return (
    <section className={`p-5 sm:p-6 rounded-2xl border space-y-5 transition-all ${cardSurface}`}>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-base sm:text-lg font-extrabold ${textPrimary}`}>
                {isEn
                  ? 'Database Storage Explorer & Per-Dataset Retention Policies'
                  : 'مشاهده حجم، محل ذخیره‌سازی و سیاست‌های مجزای دیتابیس (ایمجیکل، دارایی‌ها و جداول)'}
              </h2>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                title={
                  isEn
                    ? 'Live PostgreSQL Storage & Per-Dataset Policies'
                    : 'فضای واقعی PostgreSQL و سیاست مجزای هر دیتاست'
                }
                infoWhatEn="Reads real table sizes (data + indexes), exact row counts, database path, and tablespaces directly from PostgreSQL, and lets you configure separate retention rules for Imagicle, ManageEngine Assets, Audit Logs, HelpDesk, and Cache tables."
                infoWhatFa="حجم واقعی جداول (داده + ایندکس)، تعداد دقیق رکوردها، مسیر فیزیکی دیتابیس و Tablespace را مستقیماً از PostgreSQL می‌خواند و امکان تعریف سیاست نگهداری جداگانه برای ایمجیکل، دارایی‌ها (Assets)، لاگ‌ها و کش را می‌دهد."
                infoWhyEn="Lets you see exactly how much space Imagicle call history or Assets data consumes and apply different retention lifetimes without affecting core configurations."
                infoWhyFa="مشخص می‌کند داده‌های ایمجیکل یا Assets دقیقاً چقدر فضا گرفته‌اند و کجا ذخیره شده‌اند تا بدون آسیب به تنظیمات اصلی، برای هر کدام بازه نگهداری مجزا تعریف کنید."
                infoExampleEn="Keep Imagicle Call Records for 365 days, Assets Custody History for 180 days, and Dashboard Cache for 14 days."
                infoExampleFa="مثلاً: نگهداری سوابق تماس ایمجیکل ۳۶۵ روز، تاریخچه دارایی‌ها ۱۸۰ روز و کش داشبورد ۱۴ روز."
              />
            </div>
            <p className={`text-xs mt-1 leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Inspect exact PostgreSQL disk footprint and physical location of Imagicle, Assets, Audit, and System tables, and manage independent cleanup policies for each dataset.'
                : 'بررسی حجم دقیق اشغال‌شده، تعداد رکورد و محل فیزیکی ذخیره داده‌های ایمجیکل، دارایی‌ها (Assets)، لاگ‌ها و سایر جداول در پایگاه داده همراه با تعریف پالیسی مستقل برای هر بخش.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadInventory(true)}
            disabled={refreshing}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition cursor-pointer ${
              isLightMode
                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-400' : ''}`} />
            <span>{isEn ? 'Scan DB' : 'اسکن زنده دیتابیس'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSavePolicies()}
            disabled={savingAll || dirtyIds.size === 0}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 transition flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            {savingAll ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>
              {isEn
                ? `Save All Policies${dirtyIds.size > 0 ? ` (${dirtyIds.size})` : ''}`
                : `ذخیره سیاست‌های مجزا${dirtyIds.size > 0 ? ` (${dirtyIds.size})` : ''}`}
            </span>
          </button>
        </div>
      </div>

      {/* Alerts */}
      {errorMsg && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {noticeMsg && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            isLightMode
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="flex-1">{noticeMsg}</span>
          <button type="button" onClick={() => setNoticeMsg(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {lastPurgeResult && (
        <div className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${subSurface}`}>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className={textPrimary}>
              {isEn
                ? `Last dataset cleanup (${lastPurgeResult.datasetId}): deleted ${lastPurgeResult.deletedTotal.toLocaleString()} rows in ${lastPurgeResult.durationMs}ms.`
                : `آخرین پاکسازی (${lastPurgeResult.datasetId}): ${lastPurgeResult.deletedTotal.toLocaleString()} رکورد در ${lastPurgeResult.durationMs} میلی‌ثانیه حذف شد.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLastPurgeResult(null)}
            className={`text-[11px] cursor-pointer ${textMuted}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Database Physical Location & Live Footprint Summary */}
      {loc && (
        <div className={`rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 ${subSurface}`}>
          <div className="space-y-1 min-w-0">
            <div className={`text-[11px] flex items-center gap-1.5 ${textMuted}`}>
              <Server className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>{isEn ? 'Database Engine & Host' : 'موتور و آدرس دیتابیس'}</span>
            </div>
            <div className={`text-xs font-mono font-bold truncate ${textPrimary}`}>
              {loc.databaseName} ({loc.schemaName})
            </div>
            <div className={`text-[11px] font-mono truncate ${textMuted}`}>
              {loc.host}:{loc.port} · {loc.connected ? (isEn ? 'Live PG' : 'متصل به PG') : (isEn ? 'Offline Fallback' : 'حالت آفلاین')}
            </div>
          </div>

          <div className="space-y-1 min-w-0">
            <div className={`text-[11px] flex items-center gap-1.5 ${textMuted}`}>
              <FolderOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{isEn ? 'Storage Path & Tablespace' : 'مسیر فیزیکی و Tablespace'}</span>
            </div>
            <div
              className={`text-xs font-mono font-semibold truncate ${textPrimary}`}
              title={loc.dataDirectory}
            >
              {loc.dataDirectory}
            </div>
            <div className={`text-[11px] font-mono truncate ${textMuted}`}>
              {isEn ? 'Tablespace:' : 'فضای جدول:'} {loc.defaultTablespace} · {loc.serverVersion}
            </div>
          </div>

          <div className="space-y-1">
            <div className={`text-[11px] flex items-center gap-1.5 ${textMuted}`}>
              <HardDrive className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>{isEn ? 'Total Database Size' : 'حجم کل پایگاه داده'}</span>
            </div>
            <div className={`text-lg font-extrabold font-mono ${textPrimary}`}>
              {loc.totalDatabaseSizeFormatted}
            </div>
            <div className={`text-[11px] font-mono ${textMuted}`}>
              {loc.totalDatabaseSizeBytes.toLocaleString()} B
            </div>
          </div>

          <div className="space-y-1">
            <div className={`text-[11px] flex items-center gap-1.5 ${textMuted}`}>
              <Table2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{isEn ? 'Tables & Stored Records' : 'تعداد جداول و رکوردها'}</span>
            </div>
            <div className={`text-lg font-extrabold font-mono ${textPrimary}`}>
              {loc.totalTablesCount} {isEn ? 'tables' : 'جدول'}
            </div>
            <div className={`text-[11px] font-mono ${textMuted}`}>
              {loc.totalLiveRows.toLocaleString()} {isEn ? 'stored rows' : 'رکورد ذخیره‌شده'}
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tabs + Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSubTab('datasets')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer ${
              activeSubTab === 'datasets'
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>
              {isEn
                ? `Per-Dataset Policies (${inventory?.datasets?.length || 0})`
                : `سیاست‌های مجزای دیتاست‌ها (${inventory?.datasets?.length || 0})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('tables')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer ${
              activeSubTab === 'tables'
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>
              {isEn
                ? `All Physical Tables (${inventory?.allTables?.length || 0})`
                : `همه جداول فیزیکی دیتابیس (${inventory?.allTables?.length || 0})`}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[190px] flex-1 sm:flex-initial">
            <Search
              className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-2.5' : 'right-2.5'} ${textMuted}`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn ? 'Search imagicle, assets, table...' : 'جستجو: imagicle، assets، نام جدول...'
              }
              className={`w-full ${isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-1.5 rounded-lg border text-xs outline-none ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                  : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-indigo-400'
              }`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', en: 'All', fa: 'همه' },
                { id: 'voip_imagicle', en: 'Imagicle', fa: 'ایمجیکل' },
                { id: 'assets_itsm', en: 'Assets', fa: 'دارایی‌ها' },
                { id: 'audit_logs', en: 'Audit Logs', fa: 'لاگ‌ها' },
                { id: 'helpdesk', en: 'HelpDesk', fa: 'هلپ‌دسک' },
                { id: 'system_cache', en: 'Cache/Sessions', fa: 'کش و نشست' },
                { id: 'comms', en: 'Comms', fa: 'پیام‌ها' },
                ...(activeSubTab === 'tables'
                  ? [{ id: 'core' as const, en: 'Protected Core', fa: 'هسته محافظت‌شده' }]
                  : []),
              ] as Array<{ id: 'all' | DatabaseDatasetCategory; en: string; fa: string }>
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                  categoryFilter === cat.id
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : isLightMode
                    ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {isEn ? cat.en : cat.fa}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && !inventory ? (
        <div className="py-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
          <span>{isEn ? 'Scanning PostgreSQL tables and storage footprint...' : 'در حال اسکن جداول و حجم فیزیکی پایگاه داده...'}</span>
        </div>
      ) : activeSubTab === 'datasets' ? (
        /* TAB 1: Per-Dataset Storage & Independent Retention Policies */
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredDatasets.map((ds) => {
            const meta = CATEGORY_META[ds.category] || CATEGORY_META.core;
            const CatIcon = meta.icon;
            const pol = draftPolicies[ds.datasetId] || ds.policy;
            const isDirty = dirtyIds.has(ds.datasetId);
            const isHighlighted = highlightedDatasetId === ds.datasetId;

            return (
              <div
                key={ds.datasetId}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3.5 transition-all ${
                  isHighlighted
                    ? 'ring-2 ring-indigo-500 border-indigo-500/60'
                    : isDirty
                    ? isLightMode
                      ? 'border-indigo-400 bg-indigo-50/30'
                      : 'border-indigo-500/50 bg-indigo-950/20'
                    : subSurface
                }`}
              >
                {/* Top: Identity + Live Footprint */}
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${meta.badgeClass}`}>
                        <CatIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className={`text-sm font-bold ${textPrimary}`}>
                            {isEn ? ds.titleEn : ds.titleFa}
                          </h3>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${meta.badgeClass}`}>
                            {isEn ? meta.en : meta.fa}
                          </span>
                          {isDirty && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                              {isEn ? 'Unsaved' : 'ذخیره‌نشده'}
                            </span>
                          )}
                        </div>
                        <p className={`text-[11px] mt-0.5 leading-relaxed ${textMuted}`}>
                          {isEn ? ds.descriptionEn : ds.descriptionFa}
                        </p>
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <div className={`text-base font-extrabold font-mono ${textPrimary}`}>
                        {ds.totalFormatted}
                      </div>
                      <div className="text-[11px] font-mono text-sky-400 font-semibold">
                        {ds.totalRows.toLocaleString()} {isEn ? 'rows' : 'رکورد'}
                      </div>
                      <div className={`text-[10px] font-mono ${textMuted}`}>
                        {ds.shareOfDbPct}% {isEn ? 'of DB' : 'از کل DB'}
                      </div>
                    </div>
                  </div>

                  {/* Physical Table Location Chips (Where is it stored?) */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ds.tables.map((t) => (
                      <span
                        key={t.tableName}
                        title={`${t.fullName} · tablespace: ${t.tablespace} · timestamp: ${t.timestampColumn}`}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-mono ${
                          isLightMode
                            ? 'bg-white border-slate-200 text-slate-700'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        <Database className="w-3 h-3 text-indigo-400 shrink-0" />
                        <span>{t.fullName}</span>
                        <span className={textMuted}>({t.totalFormatted} · {t.rowCount.toLocaleString()})</span>
                      </span>
                    ))}
                  </div>

                  {/* Date Horizon & Share Bar */}
                  <div className="space-y-1">
                    <div className={`h-1.5 w-full rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all"
                        style={{ width: `${Math.min(100, Math.max(ds.totalBytes > 0 ? 3 : 0, ds.shareOfDbPct))}%` }}
                      />
                    </div>
                    <div className={`flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono ${textMuted}`}>
                      <span>
                        {isEn ? 'Oldest:' : 'قدیمی‌ترین:'} {formatDateCompact(ds.oldestTimestamp)}
                      </span>
                      <span>
                        {isEn ? 'Newest:' : 'جدیدترین:'} {formatDateCompact(ds.newestTimestamp)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Policy Configuration Controls */}
                <div
                  className={`pt-3 border-t space-y-2.5 ${
                    isLightMode ? 'border-slate-200' : 'border-slate-800/80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(pol.autoPurgeEnabled)}
                        onChange={(e) =>
                          updateDraft(ds.datasetId, { autoPurgeEnabled: e.target.checked })
                        }
                        className="w-4 h-4 rounded text-indigo-600 cursor-pointer"
                      />
                      <span className={`font-semibold ${textPrimary}`}>
                        {isEn ? 'Enable Nightly Auto-Purge' : 'فعال‌سازی پاکسازی خودکار شبانه'}
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-1">
                      {[0, 30, 60, 90, 180, 365].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => updateDraft(ds.datasetId, { retentionDays: days })}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold cursor-pointer transition ${
                            Number(pol.retentionDays) === days
                              ? 'bg-sky-600 border-sky-600 text-white'
                              : isLightMode
                              ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {days === 0 ? '∞' : `${days}d`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className={textMuted}>
                        {isEn ? 'Retention Days (0=∞):' : 'بازه نگهداری (روز، ۰=دائمی):'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={3650}
                        value={pol.retentionDays}
                        onChange={(e) =>
                          updateDraft(ds.datasetId, {
                            retentionDays: Math.max(0, Math.min(3650, parseInt(e.target.value, 10) || 0)),
                          })
                        }
                        className={`w-24 px-2 py-1 rounded-lg border text-xs font-mono font-bold outline-none ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                            : 'bg-slate-900 border-slate-700 text-white focus:border-indigo-400'
                        }`}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className={textMuted}>
                        {isEn ? 'Max Rows Cap (0=∞):' : 'سقف تعداد رکورد (۰=نامحدود):'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={50000000}
                        step={1000}
                        value={pol.maxRows || 0}
                        onChange={(e) =>
                          updateDraft(ds.datasetId, {
                            maxRows: Math.max(0, Math.min(50000000, parseInt(e.target.value, 10) || 0)),
                          })
                        }
                        className={`w-28 px-2 py-1 rounded-lg border text-xs font-mono font-bold outline-none ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                            : 'bg-slate-900 border-slate-700 text-white focus:border-indigo-400'
                        }`}
                      />
                    </div>
                  </div>

                  {ds.supportsInactiveOnly && (
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={pol.inactiveOnly !== false}
                        onChange={(e) =>
                          updateDraft(ds.datasetId, { inactiveOnly: e.target.checked })
                        }
                        className="w-3.5 h-3.5 rounded text-violet-600 cursor-pointer"
                      />
                      <span className={textMuted}>
                        {isEn
                          ? 'Only clean retired / inactive cached assets (preserve active inventory)'
                          : 'فقط پاکسازی دارایی‌های غیرفعال/خارج‌شده از رده (حفظ کامل دارایی‌های فعال)'}
                      </span>
                    </label>
                  )}

                  {/* Footer: Last Run + Per-Dataset Save / Purge Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className={`text-[10px] font-mono flex items-center gap-1.5 ${textMuted}`}>
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>
                        {pol.lastCleanupTimestamp
                          ? isEn
                            ? `Last: ${formatDateCompact(pol.lastCleanupTimestamp)} (${(pol.lastCleanupDeletedCount || 0).toLocaleString()} del)`
                            : `آخرین پاکسازی: ${formatDateCompact(pol.lastCleanupTimestamp)} (${(pol.lastCleanupDeletedCount || 0).toLocaleString()} حذف)`
                          : isEn
                          ? 'Never purged independently'
                          : 'تاکنون پاکسازی مجزا اجرا نشده'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSavePolicies(ds.datasetId)}
                        disabled={savingDatasetId === ds.datasetId}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition cursor-pointer ${
                          isDirty
                            ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-500'
                            : isLightMode
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {savingDatasetId === ds.datasetId ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Save className="w-3 h-3" />
                        )}
                        <span>{isEn ? 'Save' : 'ذخیره'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openDatasetPurgeModal(ds)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition cursor-pointer ${
                          isLightMode
                            ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                            : 'bg-rose-500/15 border-rose-500/30 text-rose-300 hover:bg-rose-500/25'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{isEn ? 'Purge Now' : 'پاکسازی'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TAB 2: Complete Physical PostgreSQL Tables Inspector */
        <div className={`rounded-xl border overflow-hidden ${subSurface}`}>
          {filteredTables.length === 0 ? (
            <div className={`p-8 text-center text-xs ${textMuted}`}>
              {loc?.connected === false
                ? isEn
                  ? 'PostgreSQL is currently offline — table-level physical metrics require an active PostgreSQL connection.'
                  : 'اتصال PostgreSQL در حال حاضر برقرار نیست — مشاهده جدول‌به‌جدول نیازمند اتصال فعال به PostgreSQL است.'
                : isEn
                ? 'No PostgreSQL tables matched your filter.'
                : 'جدولی متناسب با جستجو یا فیلتر انتخابی یافت نشد.'}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead
                  className={`sticky top-0 z-10 ${
                    isLightMode ? 'bg-slate-100 text-slate-600' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  <tr className={`border-b ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
                    <th className="py-2.5 px-3 text-start font-semibold">
                      {isEn ? 'Table (Schema.Name)' : 'نام و مسیر جدول'}
                    </th>
                    <th className="py-2.5 px-3 text-start font-semibold">
                      {isEn ? 'Module' : 'ماژول'}
                    </th>
                    <th className="py-2.5 px-3 text-start font-semibold">
                      {isEn ? 'Tablespace' : 'Tablespace'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isEn ? 'Rows' : 'رکورد'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isEn ? 'Data / Index' : 'داده / ایندکس'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isEn ? 'Total Size' : 'حجم کل'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isEn ? 'Policy' : 'سیاست نگهداری'}
                    </th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLightMode ? 'divide-slate-200/70' : 'divide-slate-800/70'}`}>
                  {filteredTables.map((tbl) => {
                    const meta = CATEGORY_META[tbl.moduleKey] || CATEGORY_META.core;
                    return (
                      <tr
                        key={tbl.fullName}
                        className={isLightMode ? 'hover:bg-white' : 'hover:bg-slate-900/60'}
                      >
                        <td className="py-2.5 px-3 font-mono font-semibold">
                          <div className={textPrimary}>{tbl.fullName}</div>
                          {tbl.deadTuples > 0 && (
                            <div className={`text-[10px] ${textMuted}`}>
                              {isEn ? `dead tuples: ${tbl.deadTuples.toLocaleString()}` : `ردیف مرده: ${tbl.deadTuples.toLocaleString()}`}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${meta.badgeClass}`}>
                            {isEn ? meta.en : meta.fa}
                          </span>
                        </td>
                        <td className={`py-2.5 px-3 font-mono text-[11px] ${textMuted}`}>
                          {tbl.tablespace}
                        </td>
                        <td className={`py-2.5 px-3 text-end font-mono tabular-nums font-semibold ${textPrimary}`}>
                          {tbl.rowCount.toLocaleString()}
                        </td>
                        <td className={`py-2.5 px-3 text-end font-mono tabular-nums text-[11px] ${textMuted}`}>
                          {tbl.tableFormatted} / {tbl.indexFormatted}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                          <div className={`font-bold ${textPrimary}`}>{tbl.totalFormatted}</div>
                          <div className={`text-[10px] ${textMuted}`}>{tbl.shareOfDbPct}%</div>
                        </td>
                        <td className="py-2.5 px-3 text-end">
                          {tbl.datasetId ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCategoryFilter('all');
                                setSearchQuery('');
                                setActiveSubTab('datasets');
                                setHighlightedDatasetId(tbl.datasetId || null);
                                setTimeout(() => setHighlightedDatasetId(null), 4000);
                              }}
                              className="px-2 py-1 rounded-md text-[11px] font-semibold bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/25 cursor-pointer"
                            >
                              {isEn ? 'Configure Policy' : 'تنظیم پالیسی'}
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border ${
                                isLightMode
                                  ? 'bg-slate-100 border-slate-200 text-slate-600'
                                  : 'bg-slate-800 border-slate-700 text-slate-400'
                              }`}
                            >
                              <Shield className="w-3 h-3" />
                              <span>{isEn ? 'Protected' : 'محافظت‌شده'}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Targeted Dataset Manual Purge Confirmation Modal (Portal + Footer Clearance bottom-8 + 3 Header Controls) */}
      {purgeTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={isEn ? 'ltr' : 'rtl'}
            className="fixed top-0 left-0 right-0 bottom-8 z-[999990] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setPurgeTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`flex flex-col border overflow-hidden transition-all ${
                isPurgeModalMaximized
                  ? 'w-full h-full rounded-none'
                  : 'w-full max-w-lg max-h-full rounded-2xl shadow-2xl'
              } ${
                isLightMode
                  ? 'bg-white border-rose-300 text-slate-900'
                  : 'bg-slate-900 border-rose-500/40 text-slate-100'
              }`}
            >
              {/* Modal Header with mandatory 3 controls (Minimize, Fullscreen, Close) */}
              <div
                className={`flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0 ${
                  isLightMode ? 'bg-rose-50/70 border-rose-200' : 'bg-slate-950/80 border-rose-500/25'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-rose-500 truncate">
                      {isEn ? 'Targeted Dataset Cleanup' : 'پاکسازی هدفمند مجموعه داده'}
                    </h3>
                    <p className={`text-[11px] truncate ${textMuted}`}>
                      {isEn ? purgeTarget.titleEn : purgeTarget.titleFa}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleMinimizePurgeModal}
                    title={isEn ? 'Minimize to Dock' : 'مینیمایز به نوار پایین'}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPurgeModalMaximized((p) => !p)}
                    title={isPurgeModalMaximized ? (isEn ? 'Exit Fullscreen' : 'خروج از تمام‌صفحه') : (isEn ? 'Fullscreen' : 'تمام‌صفحه')}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {isPurgeModalMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurgeTarget(null)}
                    title={isEn ? 'Close' : 'بستن'}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-600 hover:bg-rose-50 hover:text-rose-600'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar text-xs">
                <div
                  className={`p-3 rounded-xl border leading-relaxed ${
                    isLightMode
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-rose-950/40 border-rose-800/60 text-rose-200'
                  }`}
                >
                  <p className="font-semibold">
                    {isEn
                      ? 'This will permanently delete matching rows from the following PostgreSQL table(s):'
                      : 'این عملیات رکوردهای منطبق را به‌صورت دائمی از جداول زیر در PostgreSQL حذف می‌کند:'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
                    {purgeTarget.tables.map((t) => (
                      <span
                        key={t.tableName}
                        className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30"
                      >
                        {t.fullName} ({t.rowCount.toLocaleString()} / {t.totalFormatted})
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className={`font-semibold block ${textMuted}`}>
                      {isEn ? 'Delete older than (days, 0=skip):' : 'حذف قدیمی‌تر از (روز، ۰=غیرفعال):'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={3650}
                      value={purgeDays}
                      onChange={(e) => setPurgeDays(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className={`w-full px-3 py-2 rounded-lg border font-mono font-bold outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-white'
                      }`}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className={`font-semibold block ${textMuted}`}>
                      {isEn ? 'Keep max newest rows (0=skip):' : 'سقف نگهداری جدیدترین رکوردها (۰=غیرفعال):'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50000000}
                      step={1000}
                      value={purgeMaxRows}
                      onChange={(e) =>
                        setPurgeMaxRows(Math.max(0, parseInt(e.target.value, 10) || 0))
                      }
                      className={`w-full px-3 py-2 rounded-lg border font-mono font-bold outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-white'
                      }`}
                    />
                  </div>
                </div>

                {purgeTarget.supportsInactiveOnly && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={purgeInactiveOnly}
                      onChange={(e) => setPurgeInactiveOnly(e.target.checked)}
                      className="w-4 h-4 rounded text-violet-600 cursor-pointer"
                    />
                    <span className={textPrimary}>
                      {isEn
                        ? 'Restrict cleanup to inactive / retired asset rows only'
                        : 'محدود کردن پاکسازی فقط به دارایی‌های غیرفعال/خارج‌شده از رده'}
                    </span>
                  </label>
                )}

                <div className="space-y-1.5">
                  <label className={`font-semibold block ${textMuted}`}>
                    {isEn ? 'Type "PURGE" to confirm:' : 'برای تایید نهایی عبارت "PURGE" را وارد کنید:'}
                  </label>
                  <input
                    type="text"
                    value={purgeConfirmText}
                    onChange={(e) => setPurgeConfirmText(e.target.value)}
                    placeholder="PURGE"
                    className={`w-full px-3 py-2 rounded-lg border font-mono tracking-wider outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-rose-500'
                        : 'bg-slate-950 border-slate-700 text-white focus:border-rose-400'
                    }`}
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div
                className={`flex items-center justify-end gap-2 px-4 py-3 border-t shrink-0 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPurgeTarget(null)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="button"
                  onClick={handleExecuteDatasetPurge}
                  disabled={
                    isPurging ||
                    purgeConfirmText.trim().toUpperCase() !== 'PURGE' ||
                    (purgeDays <= 0 && purgeMaxRows <= 0)
                  }
                  className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
                >
                  {isPurging ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isEn ? 'Execute Dataset Cleanup' : 'اجرای پاکسازی دیتاست'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
};
