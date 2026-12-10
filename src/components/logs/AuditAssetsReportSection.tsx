import React, { useEffect, useState } from 'react';
import {
  Package,
  Filter,
  CheckSquare,
  Square,
  RefreshCw,
  FileCode2,
  FileSpreadsheet,
  AlertCircle,
  Sparkles,
  Search,
  Database,
  ShieldAlert,
  Building2,
} from 'lucide-react';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import {
  AuditEmailAssetsConfig,
  AuditEmailAssetsSections,
  SdpConnectorSummary,
  SdpAssetFacetItem,
} from '../../types';
import {
  fetchManageEngineSdpConnectors,
  fetchManageEngineSdpAssetsOverview,
} from '../../services/api';

export const DEFAULT_ASSETS_EMAIL_CONFIG: AuditEmailAssetsConfig = {
  connectorId: '',
  connectorName: '',
  dataSourceMode: 'auto',
  assetTypes: [],
  states: [],
  departments: [],
  sites: [],
  assignedUsers: [],
  assignmentFilter: 'all',
  warrantyFilter: 'all',
  search: '',
  maxAssetRows: 100,
  attachHtml: true,
  attachCsv: false,
  notes: '',
  sections: {
    executiveKpis: true,
    stateBreakdown: true,
    assetTypesBreakdown: true,
    departmentBreakdown: true,
    topAssetHolders: true,
    warrantyAlerts: true,
    assetsInventoryTable: true,
  },
};

interface AuditAssetsReportSectionProps {
  value?: AuditEmailAssetsConfig;
  onChange: (next: AuditEmailAssetsConfig) => void;
  isEn: boolean;
  isLightMode?: boolean;
}

const SECTION_ITEMS: {
  key: keyof AuditEmailAssetsSections;
  en: string;
  fa: string;
  descEn: string;
  descFa: string;
}[] = [
  {
    key: 'executiveKpis',
    en: 'Executive Inventory KPIs',
    fa: 'شاخص‌های کلیدی موجودی (KPI)',
    descEn: 'Total assets, In Use, In Store, Assigned/Unassigned, Warranty & Repair counts',
    descFa: 'مجموع دارایی‌ها، در حال استفاده، انبار، تحویل‌شده/آزاد، گارانتی و تعمیرات',
  },
  {
    key: 'stateBreakdown',
    en: 'Lifecycle State Breakdown',
    fa: 'تفکیک وضعیت چرخه حیات',
    descEn: 'Counts & percentages by asset state (In Use, In Store, Repair, Disposed)',
    descFa: 'تعداد و سهم هر وضعیت دارایی (در حال استفاده، انبار، تعمیر، اسقاط)',
  },
  {
    key: 'assetTypesBreakdown',
    en: 'Asset Types Distribution',
    fa: 'توزیع بر اساس نوع دارایی',
    descEn: 'Breakdown across Laptops, Desktops, Monitors, Servers, Switches, etc.',
    descFa: 'تفکیک دارایی‌ها بر اساس نوع تجهیز (لپ‌تاپ، کیس، مانیتور، سرور و...)',
  },
  {
    key: 'departmentBreakdown',
    en: 'Department Distribution',
    fa: 'توزیع بر اساس واحد سازمانی',
    descEn: 'Asset counts allocated per organizational department',
    descFa: 'تعداد دارایی‌های تخصیص‌یافته به هر واحد سازمانی',
  },
  {
    key: 'topAssetHolders',
    en: 'Top Asset Holders',
    fa: 'بیشترین دارندگان دارایی',
    descEn: 'Users holding the highest number of assigned IT assets',
    descFa: 'کاربرانی که بیشترین تعداد تجهیزات تحویلی را در اختیار دارند',
  },
  {
    key: 'warrantyAlerts',
    en: 'Warranty Expiry Alerts',
    fa: 'هشدارهای انقضای گارانتی',
    descEn: 'Lists assets with expired or soon-expiring warranty coverage',
    descFa: 'فهرست تجهیزاتی که گارانتی آن‌ها منقضی شده یا رو به اتمام است',
  },
  {
    key: 'assetsInventoryTable',
    en: 'Detailed Assets Inventory Table',
    fa: 'جدول کامل موجودی دارایی‌ها',
    descEn: 'Asset name, type/model, asset tag, state, holder & department',
    descFa: 'نام دارایی، نوع/مدل، کد اموال، وضعیت، تحویل‌گیرنده و واحد',
  },
];

export const AuditAssetsReportSection: React.FC<AuditAssetsReportSectionProps> = ({
  value,
  onChange,
  isEn,
  isLightMode = false,
}) => {
  const cfg: AuditEmailAssetsConfig = {
    ...DEFAULT_ASSETS_EMAIL_CONFIG,
    ...(value || {}),
    sections: {
      ...DEFAULT_ASSETS_EMAIL_CONFIG.sections,
      ...(value?.sections || {}),
    },
  };

  const [connectors, setConnectors] = useState<SdpConnectorSummary[]>([]);
  const [isLoadingConnectors, setIsLoadingConnectors] = useState(false);
  const [connectorsError, setConnectorsError] = useState<string | null>(null);

  const [facets, setFacets] = useState<{
    types: SdpAssetFacetItem[];
    states: SdpAssetFacetItem[];
    departments: SdpAssetFacetItem[];
    sites: SdpAssetFacetItem[];
    users: SdpAssetFacetItem[];
  }>({ types: [], states: [], departments: [], sites: [], users: [] });
  const [isLoadingFacets, setIsLoadingFacets] = useState(false);
  const [facetsWarning, setFacetsWarning] = useState<string | null>(null);
  const [holderSearch, setHolderSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    setIsLoadingConnectors(true);
    setConnectorsError(null);
    fetchManageEngineSdpConnectors()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.connectors) ? res.connectors : [];
        setConnectors(list);
        if (!cfg.connectorId && list.length > 0) {
          const primary = list.find((c) => c.lastTestStatus === 'ok') || list[0];
          onChange({
            ...cfg,
            connectorId: primary.id,
            connectorName: primary.name,
          });
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setConnectorsError(
          err?.message ||
            (isEn
              ? 'Could not load ManageEngine ServiceDesk Plus connectors.'
              : 'دریافت فهرست اتصال‌دهنده‌های ServiceDesk Plus با خطا مواجه شد.')
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingConnectors(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadAssetFacets = async (connectorId: string) => {
    if (!connectorId) return;
    setIsLoadingFacets(true);
    setFacetsWarning(null);
    try {
      const res = await fetchManageEngineSdpAssetsOverview({
        connectorId,
        maxAssets: 500,
      });
      const f = res?.overview?.facets;
      setFacets({
        types: Array.isArray(f?.types) ? f.types : [],
        states: Array.isArray(f?.states) ? f.states : [],
        departments: Array.isArray(f?.departments) ? f.departments : [],
        sites: Array.isArray(f?.sites) ? f.sites : [],
        users: Array.isArray(f?.users) ? f.users : [],
      });
    } catch {
      setFacetsWarning(
        isEn
          ? 'Live assets facets could not be loaded right now. Leave filters empty to report the full inventory.'
          : 'فهرست زنده انواع دارایی و واحدها هم‌اکنون دریافت نشد. در صورت خالی گذاشتن فیلترها، کل موجودی دارایی‌ها گزارش می‌شود.'
      );
    } finally {
      setIsLoadingFacets(false);
    }
  };

  useEffect(() => {
    if (cfg.connectorId) {
      loadAssetFacets(cfg.connectorId);
    }
  }, [cfg.connectorId]);

  const toggleMultiItem = (
    field: 'assetTypes' | 'states' | 'departments' | 'sites' | 'assignedUsers',
    itemValue: string
  ) => {
    const list = Array.isArray(cfg[field]) ? cfg[field]! : [];
    const exists = list.includes(itemValue);
    onChange({
      ...cfg,
      [field]: exists ? list.filter((x) => x !== itemValue) : [...list, itemValue],
    });
  };

  const applyPreset = (preset: 'executive' | 'warranty' | 'full_inventory') => {
    if (preset === 'executive') {
      onChange({
        ...cfg,
        assignmentFilter: 'all',
        warrantyFilter: 'all',
        attachHtml: true,
        attachCsv: false,
        sections: {
          executiveKpis: true,
          stateBreakdown: true,
          assetTypesBreakdown: true,
          departmentBreakdown: true,
          topAssetHolders: true,
          warrantyAlerts: true,
          assetsInventoryTable: false,
        },
      });
    } else if (preset === 'warranty') {
      onChange({
        ...cfg,
        assignmentFilter: 'all',
        warrantyFilter: 'expired_or_soon',
        attachHtml: true,
        attachCsv: true,
        sections: {
          executiveKpis: true,
          stateBreakdown: false,
          assetTypesBreakdown: true,
          departmentBreakdown: false,
          topAssetHolders: false,
          warrantyAlerts: true,
          assetsInventoryTable: true,
        },
      });
    } else {
      onChange({
        ...cfg,
        assignmentFilter: 'all',
        warrantyFilter: 'all',
        attachHtml: true,
        attachCsv: true,
        sections: {
          executiveKpis: true,
          stateBreakdown: true,
          assetTypesBreakdown: true,
          departmentBreakdown: true,
          topAssetHolders: true,
          warrantyAlerts: true,
          assetsInventoryTable: true,
        },
      });
    }
  };

  const filteredHolderFacets = facets.users.filter((u) =>
    holderSearch.trim()
      ? u.name.toLowerCase().includes(holderSearch.trim().toLowerCase()) ||
        String(u.department || '')
          .toLowerCase()
          .includes(holderSearch.trim().toLowerCase())
      : true
  );

  const cardClass = `p-4 rounded-xl border space-y-3.5 ${
    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900/50 border-slate-800'
  }`;

  const inputClass = `w-full px-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
    isLightMode
      ? 'bg-slate-50 border-slate-300 text-slate-900'
      : 'bg-slate-950 border-slate-700 text-slate-100'
  }`;

  return (
    <div className="space-y-4">
      {/* 1. Connector & Data Source */}
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-teal-400" />
            <h3 className="font-bold text-sm">
              {isEn ? 'ServiceDesk Assets Connector & Source' : 'کانکتور دارایی‌ها و منبع داده'}
            </h3>
            <FieldInfoTooltip
              title={isEn ? 'Assets Source & Sync Mode' : 'منبع داده دارایی‌ها'}
              whatIsIt={
                isEn
                  ? 'Selects the ManageEngine ServiceDesk Plus server and whether to read from the synced PostgreSQL cache or query SDP live.'
                  : 'سرور ServiceDesk Plus و نحوه خواندن داده‌ها (اسنپ‌شات همگام‌شده دیتابیس یا استعلام زنده مستقیم) را مشخص می‌کند.'
              }
              whyNeeded={
                isEn
                  ? 'Auto mode uses the complete synced database snapshot with custody counts and automatically falls back to live SDP API if empty.'
                  : 'حالت خودکار از نسخه کامل همگام‌شده در PostgreSQL استفاده می‌کند و در صورت نبود آن به صورت زنده از ServiceDesk Plus استعلام می‌گیرد.'
              }
              example={
                isEn
                  ? 'Auto (PostgreSQL Sync + Live Fallback)'
                  : 'خودکار (دیتابیس همگام‌شده + استعلام زنده)'
              }
              isEn={isEn}
              isLightMode={isLightMode}
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <button
              type="button"
              onClick={() => applyPreset('executive')}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-teal-500/15 hover:bg-teal-500/25 text-teal-400 border border-teal-500/30 cursor-pointer"
            >
              {isEn ? 'Executive Summary' : 'خلاصه مدیریتی'}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('warranty')}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 cursor-pointer"
            >
              {isEn ? 'Warranty Alerts' : 'هشدار گارانتی'}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('full_inventory')}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 cursor-pointer"
            >
              {isEn ? 'Full Inventory + CSV' : 'کل موجودی + CSV'}
            </button>
          </div>
        </div>

        {connectorsError && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{connectorsError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">
              {isEn ? 'ServiceDesk Plus Connector' : 'اتصال‌دهنده ServiceDesk Plus'}
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={cfg.connectorId || ''}
                onChange={(e) => {
                  const found = connectors.find((c) => c.id === e.target.value);
                  onChange({
                    ...cfg,
                    connectorId: e.target.value,
                    connectorName: found?.name || '',
                  });
                }}
                disabled={isLoadingConnectors}
                className={inputClass}
              >
                <option value="">
                  {isEn ? 'Auto (Primary Healthy SDP)' : 'خودکار (اتصال اصلی سالم)'}
                </option>
                {connectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.lastTestStatus === 'error' ? (isEn ? '(Error)' : '(خطا)') : ''}
                  </option>
                ))}
              </select>
              {cfg.connectorId && (
                <button
                  type="button"
                  onClick={() => loadAssetFacets(cfg.connectorId!)}
                  disabled={isLoadingFacets}
                  className={`p-2 rounded-lg border cursor-pointer shrink-0 ${
                    isLightMode
                      ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                  title={isEn ? 'Refresh asset facets' : 'بروزرسانی فهرست انواع و واحدهای دارایی'}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFacets ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 flex items-center gap-1">
              <Database className="w-3.5 h-3.5 text-teal-400" />
              <span>{isEn ? 'Data Source Mode' : 'حالت دریافت داده'}</span>
            </label>
            <select
              value={cfg.dataSourceMode}
              onChange={(e) =>
                onChange({
                  ...cfg,
                  dataSourceMode: e.target.value as AuditEmailAssetsConfig['dataSourceMode'],
                })
              }
              className={inputClass}
            >
              <option value="auto">
                {isEn ? 'Auto (Synced DB + Live Fallback)' : 'خودکار (دیتابیس همگام‌شده + زنده)'}
              </option>
              <option value="live_sdp">
                {isEn ? 'Live ServiceDesk Plus API Only' : 'فقط استعلام زنده از ServiceDesk Plus'}
              </option>
              <option value="database_cache">
                {isEn ? 'PostgreSQL Synced Snapshot Only' : 'فقط اسنپ‌شات دیتابیس PostgreSQL'}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              {isEn ? 'Max Assets in Attachment' : 'حداکثر ردیف دارایی در پیوست'}
            </label>
            <input
              type="number"
              min={10}
              max={500}
              value={cfg.maxAssetRows ?? 100}
              onChange={(e) =>
                onChange({
                  ...cfg,
                  maxAssetRows: Math.min(500, Math.max(10, Number(e.target.value) || 100)),
                })
              }
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* 2. Asset Scope & Filters */}
      <div className={cardClass}>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-cyan-400" />
          <h3 className="font-bold text-sm">
            {isEn ? 'Asset Filters & Target Scope' : 'فیلترها و محدوده دارایی‌ها'}
          </h3>
        </div>

        {facetsWarning && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px]">
            {facetsWarning}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">
              {isEn ? 'Assignment Filter' : 'وضعیت تحویل به کاربر'}
            </label>
            <select
              value={cfg.assignmentFilter || 'all'}
              onChange={(e) =>
                onChange({
                  ...cfg,
                  assignmentFilter: e.target.value as AuditEmailAssetsConfig['assignmentFilter'],
                })
              }
              className={inputClass}
            >
              <option value="all">{isEn ? 'All Assets' : 'همه دارایی‌ها'}</option>
              <option value="assigned">{isEn ? 'Assigned to Users Only' : 'فقط تحویل‌شده به کاربران'}</option>
              <option value="unassigned">{isEn ? 'Unassigned / Free Only' : 'فقط آزاد / بدون تحویل‌گیرنده'}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              <span>{isEn ? 'Warranty Status Filter' : 'فیلتر وضعیت گارانتی'}</span>
            </label>
            <select
              value={cfg.warrantyFilter || 'all'}
              onChange={(e) =>
                onChange({
                  ...cfg,
                  warrantyFilter: e.target.value as AuditEmailAssetsConfig['warrantyFilter'],
                })
              }
              className={inputClass}
            >
              <option value="all">{isEn ? 'All Warranties' : 'همه وضعیت‌های گارانتی'}</option>
              <option value="expired_or_soon">
                {isEn ? 'Expired or Expiring Soon' : 'منقضی‌شده یا رو به اتمام'}
              </option>
              <option value="expired">{isEn ? 'Expired Only' : 'فقط گارانتی منقضی‌شده'}</option>
              <option value="expiring_soon">{isEn ? 'Expiring Soon Only' : 'فقط گارانتی رو به اتمام'}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              {isEn ? 'Search Keyword (Tag / Serial / Name)' : 'جستجو (کد اموال / سریال / نام)'}
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={cfg.search || ''}
                onChange={(e) => onChange({ ...cfg, search: e.target.value })}
                placeholder={isEn ? 'e.g. Dell, HP, Switch...' : 'مثلاً: Dell، لپ‌تاپ، کد اموال...'}
                className={`${inputClass} ps-8`}
              />
            </div>
          </div>
        </div>

        {/* Asset Types & States */}
        {facets.types.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold">
                {isEn
                  ? `Asset Types (${(cfg.assetTypes || []).length || 'All'})`
                  : `انواع دارایی (${(cfg.assetTypes || []).length || 'همه'})`}
              </label>
              {(cfg.assetTypes || []).length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange({ ...cfg, assetTypes: [] })}
                  className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                >
                  {isEn ? 'Clear' : 'پاک کردن'}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap max-h-28 overflow-y-auto p-2 rounded-lg border border-slate-800/60 bg-black/15">
              {facets.types.map((tp) => {
                const sel = (cfg.assetTypes || []).includes(tp.name);
                return (
                  <button
                    key={tp.id || tp.name}
                    type="button"
                    onClick={() => toggleMultiItem('assetTypes', tp.name)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                      sel
                        ? 'bg-teal-600 text-white border-teal-400'
                        : isLightMode
                        ? 'bg-white border-slate-200 text-slate-700'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    {tp.name} ({tp.count})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {facets.states.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold block">
                {isEn
                  ? `States (${(cfg.states || []).length || 'All'})`
                  : `وضعیت‌ها (${(cfg.states || []).length || 'همه'})`}
              </label>
              <div className="flex items-center gap-1.5 flex-wrap max-h-24 overflow-y-auto p-2 rounded-lg border border-slate-800/60 bg-black/15">
                {facets.states.map((st) => {
                  const sel = (cfg.states || []).includes(st.name);
                  return (
                    <button
                      key={st.id || st.name}
                      type="button"
                      onClick={() => toggleMultiItem('states', st.name)}
                      className={`px-2 py-0.5 rounded-md text-[11px] border cursor-pointer ${
                        sel
                          ? 'bg-emerald-600 text-white border-emerald-400'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {st.name} ({st.count})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {facets.departments.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-teal-400" />
                <span>
                  {isEn
                    ? `Departments (${(cfg.departments || []).length || 'All'})`
                    : `واحدهای سازمانی (${(cfg.departments || []).length || 'همه'})`}
                </span>
              </label>
              <div className="flex items-center gap-1.5 flex-wrap max-h-24 overflow-y-auto p-2 rounded-lg border border-slate-800/60 bg-black/15">
                {facets.departments.map((dp) => {
                  const sel = (cfg.departments || []).includes(dp.name);
                  return (
                    <button
                      key={dp.id || dp.name}
                      type="button"
                      onClick={() => toggleMultiItem('departments', dp.name)}
                      className={`px-2 py-0.5 rounded-md text-[11px] border cursor-pointer ${
                        sel
                          ? 'bg-cyan-600 text-white border-cyan-400'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {dp.name} ({dp.count})
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Specific Holders Filter */}
        {facets.users.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold">
                {isEn
                  ? `Assigned Holders (${(cfg.assignedUsers || []).length || 'All'})`
                  : `تحویل‌گیرندگان منتخب (${(cfg.assignedUsers || []).length || 'همه'})`}
              </label>
              <input
                type="text"
                value={holderSearch}
                onChange={(e) => setHolderSearch(e.target.value)}
                placeholder={isEn ? 'Filter users...' : 'فیلتر نام کاربر...'}
                className={`px-2.5 py-1 rounded-lg border text-[11px] w-44 ${
                  isLightMode
                    ? 'bg-slate-50 border-slate-300 text-slate-900'
                    : 'bg-slate-950 border-slate-700 text-slate-100'
                }`}
              />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap max-h-24 overflow-y-auto p-2 rounded-lg border border-slate-800/60 bg-black/15">
              {filteredHolderFacets.slice(0, 60).map((u) => {
                const sel = (cfg.assignedUsers || []).includes(u.name);
                return (
                  <button
                    key={u.id || u.name}
                    type="button"
                    onClick={() => toggleMultiItem('assignedUsers', u.name)}
                    className={`px-2 py-0.5 rounded-md text-[11px] border cursor-pointer ${
                      sel
                        ? 'bg-indigo-600 text-white border-indigo-400'
                        : isLightMode
                        ? 'bg-white border-slate-200 text-slate-700'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    {u.name} ({u.count})
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 3. Report Sections & Attachments */}
      <div className={cardClass}>
        <h3 className="font-bold text-sm">
          {isEn ? 'Included Report Sections & Attachments' : 'بخش‌های گزارش و فایل‌های پیوست'}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {SECTION_ITEMS.map((item) => {
            const active = Boolean(cfg.sections[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  onChange({
                    ...cfg,
                    sections: { ...cfg.sections, [item.key]: !active },
                  })
                }
                className={`p-3 rounded-xl border text-start flex items-start gap-2.5 transition cursor-pointer ${
                  active
                    ? isLightMode
                      ? 'bg-teal-50 border-teal-300 text-teal-950'
                      : 'bg-teal-950/30 border-teal-500/45 text-white'
                    : isLightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-slate-950/40 border-slate-800 text-slate-400'
                }`}
              >
                {active ? (
                  <CheckSquare className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold">{isEn ? item.en : item.fa}</div>
                  <div className="text-[11px] opacity-75 mt-0.5">{isEn ? item.descEn : item.descFa}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/50">
          <button
            type="button"
            onClick={() => onChange({ ...cfg, attachHtml: !(cfg.attachHtml !== false) })}
            className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold cursor-pointer ${
              cfg.attachHtml !== false
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950/40 border-slate-800 text-slate-400'
            }`}
          >
            <FileCode2 className="w-4 h-4 shrink-0" />
            <span>
              {isEn ? 'Attach Standalone HTML Report' : 'پیوست فایل گزارش کامل HTML'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...cfg, attachCsv: !cfg.attachCsv })}
            className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold cursor-pointer ${
              cfg.attachCsv
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950/40 border-slate-800 text-slate-400'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>
              {isEn ? 'Attach Excel-Compatible CSV' : 'پیوست فایل اکسل / CSV دارایی‌ها'}
            </span>
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {isEn ? 'Executive Note in Email Header (Optional)' : 'یادداشت مدیریتی در ابتدای ایمیل (اختیاری)'}
          </label>
          <textarea
            rows={2}
            value={cfg.notes || ''}
            onChange={(e) => onChange({ ...cfg, notes: e.target.value })}
            placeholder={
              isEn
                ? 'Optional context note for IT / Finance recipients...'
                : 'یادداشت توضیحی اختیاری جهت نمایش در بالای گزارش ایمیل...'
            }
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
};
