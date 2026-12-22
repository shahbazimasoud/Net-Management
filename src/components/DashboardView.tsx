import React, { useEffect, useMemo, useState } from 'react';
import {
  Server,
  Router as RouterIcon,
  Wifi,
  Activity,
  Layers,
  Map,
  Cable,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Plus,
  RefreshCw,
  Building2,
  ShieldCheck,
  ArrowUpRight,
  LayoutGrid,
  Table2,
  Grid3x3,
  List,
  Search,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { Device, TopologyData } from '../types';
import { useLanguage } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { isDeviceActionPermitted } from '../utils/rbac';

type TelemetryViewMode = 'cards' | 'table' | 'tiles' | 'list';
type TelemetryStatusFilter = 'all' | 'online' | 'offline';
type TelemetryTypeFilter = 'all' | 'switch' | 'router' | 'access_point';
type TelemetrySortField = 'status' | 'name' | 'ip' | 'latency' | 'type';

const TELEMETRY_VIEW_STORAGE_KEY = 'nettopology.dashboard.telemetryViewMode';

function readStoredViewMode(): TelemetryViewMode {
  try {
    const raw = window.localStorage.getItem(TELEMETRY_VIEW_STORAGE_KEY);
    if (raw === 'cards' || raw === 'table' || raw === 'tiles' || raw === 'list') {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'cards';
}

function ipToNumeric(ip: string): number {
  const parts = String(ip || '').split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) {
    return 0;
  }
  return ((parts[0] << 24) >>> 0) + ((parts[1] << 16) >>> 0) + ((parts[2] << 8) >>> 0) + (parts[3] >>> 0);
}

function getLatencyTier(dev: Device): 'offline' | 'fast' | 'medium' | 'slow' | 'unknown' {
  if (!dev.is_online) return 'offline';
  if (dev.latency_ms === null || dev.latency_ms === undefined || !Number.isFinite(dev.latency_ms)) {
    return 'unknown';
  }
  if (dev.latency_ms <= 20) return 'fast';
  if (dev.latency_ms <= 80) return 'medium';
  return 'slow';
}

function formatDeviceLocation(dev: Device, isEn: boolean): string {
  const parts = [
    dev.building ? dev.building.replace('(Central Bldg)', '').replace('(Engineering Bldg)', '').trim() : '',
    dev.floor ? dev.floor.trim() : '',
    dev.unit ? dev.unit.trim() : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : isEn ? 'Unassigned Location' : 'موقعیت نامشخص';
}

function formatPacketLossText(dev: Device, isEn: boolean): string {
  if (!dev.is_online) return isEn ? '100%' : '۱۰۰٪';
  if (typeof dev.packet_loss === 'number' && Number.isFinite(dev.packet_loss)) {
    return `${dev.packet_loss}%`;
  }
  return '—';
}

interface DashboardViewProps {
  devices: Device[];
  topology: TopologyData | null;
  onNavigate: (tab: any) => void;
  onOpenAddModal: () => void;
  onScanCdpLldp: () => void;
  isScanning: boolean;
  onInspectPorts: (device: Device) => void;
  onRefreshAll: () => void;
  onPingDevice?: (id: string) => Promise<void>;
  isRefreshing: boolean;
  isLightMode?: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  devices,
  topology,
  onNavigate,
  onOpenAddModal,
  onScanCdpLldp,
  isScanning,
  onInspectPorts,
  onRefreshAll,
  onPingDevice,
  isRefreshing,
  isLightMode: isLightModeProp,
}) => {
  const { t, isRtl, isEn } = useLanguage();
  const { user, effectivePolicy } = useAuth();
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<TelemetryViewMode>(() => readStoredViewMode());
  const [statusFilter, setStatusFilter] = useState<TelemetryStatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TelemetryTypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<TelemetrySortField>('status');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const isLightMode =
    isLightModeProp !== undefined
      ? isLightModeProp
      : typeof document !== 'undefined' && document.documentElement.classList.contains('theme-light');

  useEffect(() => {
    try {
      window.localStorage.setItem(TELEMETRY_VIEW_STORAGE_KEY, viewMode);
    } catch {
      // Ignore storage write errors
    }
  }, [viewMode]);

  const handleCardPing = async (deviceId: string) => {
    if (!onPingDevice) return;
    try {
      setPingingId(deviceId);
      await onPingDevice(deviceId);
    } finally {
      setPingingId(null);
    }
  };
  const isSuperAdmin = Boolean(
    user &&
    ((user.username || '').toLowerCase() === 'admin' ||
      (user.role || '').toLowerCase().includes('super admin'))
  );
  const canIntroduceDevice = isSuperAdmin || !effectivePolicy || (
    effectivePolicy.canAddDevice !== undefined
      ? Boolean(effectivePolicy.canAddDevice)
      : effectivePolicy.defaultDevicePermissions?.add_device !== undefined
      ? Boolean(effectivePolicy.defaultDevicePermissions.add_device)
      : effectivePolicy.canManageDevices !== false
  );
  const onlineDevices = devices.filter((d) => d.is_online);
  const offlineDevices = devices.filter((d) => !d.is_online);
  const switches = devices.filter((d) => d.type === 'switch');
  const routers = devices.filter((d) => d.type === 'router');
  const aps = devices.filter((d) => d.type === 'access_point');

  const avgLatencyMs = useMemo(() => {
    const samples = onlineDevices
      .map((d) => d.latency_ms)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0);
    if (samples.length === 0) return null;
    const sum = samples.reduce((acc, v) => acc + v, 0);
    return Math.round((sum / samples.length) * 10) / 10;
  }, [onlineDevices]);

  const maxObservedLatencyMs = useMemo(() => {
    const samples = onlineDevices
      .map((d) => d.latency_ms)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
    if (samples.length === 0) return 100;
    return Math.max(40, ...samples);
  }, [onlineDevices]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = devices.filter((dev) => {
      if (statusFilter === 'online' && !dev.is_online) return false;
      if (statusFilter === 'offline' && dev.is_online) return false;
      if (typeFilter !== 'all' && dev.type !== typeFilter) return false;
      if (q) {
        const hay = [
          dev.name,
          dev.ip,
          dev.model,
          dev.role,
          dev.vendor || '',
          dev.building,
          dev.floor,
          dev.unit,
          dev.rack || '',
          dev.mac || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'status': {
          // Offline first on asc so issues surface immediately
          const av = a.is_online ? 1 : 0;
          const bv = b.is_online ? 1 : 0;
          cmp = av - bv;
          if (cmp === 0) {
            const al = a.latency_ms ?? -1;
            const bl = b.latency_ms ?? -1;
            cmp = bl - al;
          }
          break;
        }
        case 'ip':
          cmp = ipToNumeric(a.ip) - ipToNumeric(b.ip);
          break;
        case 'latency': {
          const av = a.is_online
            ? typeof a.latency_ms === 'number'
              ? a.latency_ms
              : Number.MAX_SAFE_INTEGER - 1
            : Number.MAX_SAFE_INTEGER;
          const bv = b.is_online
            ? typeof b.latency_ms === 'number'
              ? b.latency_ms
              : Number.MAX_SAFE_INTEGER - 1
            : Number.MAX_SAFE_INTEGER;
          cmp = av - bv;
          break;
        }
        case 'type':
          cmp = String(a.type).localeCompare(String(b.type));
          break;
        case 'name':
        default:
          cmp = String(a.name).localeCompare(String(b.name));
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [devices, statusFilter, typeFilter, searchQuery, sortField, sortDir]);

  const handleSort = (field: TelemetrySortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'latency' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: TelemetrySortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 opacity-45" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-indigo-400" />
    ) : (
      <ArrowDown className="w-3 h-3 text-indigo-400" />
    );
  };

  const hasActiveTelemetryFilters =
    statusFilter !== 'all' || typeFilter !== 'all' || searchQuery.trim().length > 0;

  const resetTelemetryFilters = () => {
    setStatusFilter('all');
    setTypeFilter('all');
    setSearchQuery('');
  };

  const renderDeviceTypeIcon = (type: Device['type'], sizeClass = 'w-3.5 h-3.5') => {
    if (type === 'switch') return <Server className={sizeClass} />;
    if (type === 'router') return <RouterIcon className={sizeClass} />;
    return <Wifi className={sizeClass} />;
  };

  const getDeviceTypeWrapCls = (type: Device['type']) => {
    if (type === 'switch') {
      return isLightMode
        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
        : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30';
    }
    if (type === 'router') {
      return isLightMode
        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
    }
    return isLightMode
      ? 'bg-violet-50 text-violet-700 border border-violet-200'
      : 'bg-violet-500/15 text-violet-300 border border-violet-500/30';
  };

  const getLatencyColorClasses = (tier: ReturnType<typeof getLatencyTier>) => {
    switch (tier) {
      case 'fast':
        return {
          text: isLightMode ? 'text-emerald-700' : 'text-emerald-300',
          bar: 'bg-emerald-500',
          dot: 'bg-emerald-500',
        };
      case 'medium':
        return {
          text: isLightMode ? 'text-amber-700' : 'text-amber-300',
          bar: 'bg-amber-500',
          dot: 'bg-amber-500',
        };
      case 'slow':
        return {
          text: isLightMode ? 'text-rose-700' : 'text-rose-300',
          bar: 'bg-rose-500',
          dot: 'bg-rose-500',
        };
      case 'offline':
        return {
          text: isLightMode ? 'text-rose-700' : 'text-rose-400',
          bar: 'bg-rose-500',
          dot: 'bg-rose-500',
        };
      default:
        return {
          text: isLightMode ? 'text-slate-600' : 'text-slate-300',
          bar: 'bg-slate-400/50',
          dot: 'bg-emerald-500',
        };
    }
  };

  const getBarWidthPct = (dev: Device) => {
    if (!dev.is_online) return 100;
    if (dev.latency_ms === null || dev.latency_ms === undefined || !Number.isFinite(dev.latency_ms)) {
      return 0;
    }
    return Math.min(100, Math.max(8, Math.round((dev.latency_ms / maxObservedLatencyMs) * 100)));
  };

  const viewModeOptions: Array<{
    id: TelemetryViewMode;
    label: string;
    title: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'cards',
      label: isEn ? 'Cards' : 'کارت‌ها',
      title: isEn ? 'Cards Grid View' : 'نمای کارتی',
      icon: <LayoutGrid className="w-3.5 h-3.5" />,
    },
    {
      id: 'tiles',
      label: isEn ? 'Tiles' : 'کاشی متراکم',
      title: isEn ? 'Compact NOC Wallboard Tiles' : 'نمای کاشی متراکم (Wallboard)',
      icon: <Grid3x3 className="w-3.5 h-3.5" />,
    },
    {
      id: 'list',
      label: isEn ? 'Rows' : 'فهرستی',
      title: isEn ? 'Horizontal Telemetry Rows' : 'نمای فهرستی افقی',
      icon: <List className="w-3.5 h-3.5" />,
    },
    {
      id: 'table',
      label: isEn ? 'Table' : 'جدول',
      title: isEn ? 'Sortable Operations Table' : 'نمای جدولی عملیاتی',
      icon: <Table2 className="w-3.5 h-3.5" />,
    },
  ];

  // Theme tokens for telemetry sub-surfaces
  const textStrong = isLightMode ? 'text-slate-900' : 'text-white';
  const textBody = isLightMode ? 'text-slate-700' : 'text-slate-200';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const dividerCls = isLightMode ? 'border-slate-200/90' : 'border-white/10';
  const controlShellCls = isLightMode
    ? 'bg-slate-100 border border-slate-200'
    : 'bg-slate-950/60 border border-white/10';
  const controlBtnIdleCls = isLightMode
    ? 'text-slate-600 hover:text-slate-900'
    : 'text-slate-400 hover:text-slate-100';
  const controlBtnActiveCls = isLightMode
    ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
    : 'bg-indigo-600/25 text-white border border-indigo-400/40';
  const inputCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
    : 'bg-slate-950/60 border-white/10 text-slate-100 placeholder:text-slate-500 focus:border-indigo-400/60';
  const surfaceItemCls = isLightMode
    ? 'bg-white border-slate-200 hover:border-indigo-300 shadow-xs'
    : 'bg-slate-900/55 border-white/10 hover:border-indigo-400/40';
  const offlineItemCls = isLightMode
    ? 'bg-rose-50/70 border-rose-300 hover:border-rose-400'
    : 'bg-rose-950/25 border-rose-500/45 hover:border-rose-400/70';

  return (
    <div className={`p-4 sm:p-6 space-y-5 max-w-7xl mx-auto ${isRtl ? 'text-right' : 'text-left'} text-slate-100`}>
      {/* Top Welcome & Health Banner */}
      <div className="spatial-glass rounded-2xl border border-white/10 shadow-2xl p-5 flex flex-wrap items-center justify-between gap-4 backdrop-blur-xl relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-2.5 mb-2">
            <span className="px-2.5 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-[10px] font-mono font-bold uppercase tracking-wider shadow-[0_0_10px_rgba(99,102,241,0.2)]">
              {t('dashboard_header_tag')}
            </span>
            <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
              {t('dashboard_header_status')}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight glow-text-cyan">
            {t('dashboard_header_title')}
          </h2>
          <p className="text-xs text-slate-300/80 mt-1 max-w-2xl leading-relaxed">
            {t('dashboard_header_desc')}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2.5 relative z-10">
          {canIntroduceDevice && (
            <button
              onClick={onOpenAddModal}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-medium text-xs shadow-[0_0_20px_rgba(99,102,241,0.35)] transition border border-white/15 active:scale-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('dashboard_btn_add_device')}</span>
            </button>
          )}

          <button
            onClick={() => onNavigate('schematic')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-xs font-medium shadow-xs transition active:scale-95 cursor-pointer"
          >
            <Map className="w-3.5 h-3.5 text-indigo-400" />
            <span>{isEn ? 'Schematic Map' : 'نقشه شماتیک'}</span>
          </button>

          <button
            onClick={onScanCdpLldp}
            disabled={isScanning}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-xs font-medium transition disabled:opacity-50 active:scale-95 shadow-xs cursor-pointer"
          >
            <Zap className={`w-3.5 h-3.5 text-cyan-400 ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? t('action_quick_scan_active') : t('dashboard_btn_scan_neighbors')}</span>
          </button>
        </div>
      </div>

      {/* Spatial KPI Metrics (4 columns) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0">
        {/* Total Devices */}
        <div
          onClick={() => onNavigate('devices')}
          className="spatial-glass spatial-glass-hover spatial-depth-card p-4 rounded-xl border border-white/10 shadow-xl cursor-pointer transition group"
        >
          <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-2">
            <span>{t('dashboard_kpi_total_devices')}</span>
            <Server className="w-4 h-4 text-slate-400 group-hover:text-indigo-400 transition" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-white font-mono glow-text-cyan">{devices.length}</div>
          <div className="text-[11px] text-slate-400 mt-2 flex flex-wrap items-center gap-1.5 font-mono">
            <span>{switches.length} {isEn ? 'Switches' : 'سوییچ'}</span> • <span>{routers.length} {isEn ? 'Routers' : 'روتر'}</span> •{' '}
            <span>{aps.length} {isEn ? 'APs' : 'AP'}</span>
          </div>
        </div>

        {/* Online Status */}
        <div className="spatial-glass spatial-glass-hover spatial-depth-card p-4 rounded-xl border border-white/10 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-2">
            <span>{t('dashboard_kpi_online_devices')}</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-emerald-400 font-mono shadow-[0_0_15px_rgba(52,211,153,0.3)]">
              {onlineDevices.length}
            </span>
            <span className="text-slate-400 text-xs font-mono">
              ({devices.length > 0 ? Math.round((onlineDevices.length / devices.length) * 100) : 0}%)
            </span>
            {offlineDevices.length > 0 && (
              <span className={`text-rose-400 text-xs font-mono font-bold ${isRtl ? 'mr-auto' : 'ml-auto'} px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/30`}>
                {offlineDevices.length} {isEn ? 'Offline' : 'آفلاین'}
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-2">
            {isEn ? 'Network Uptime SLA: ' : 'پایداری اتصالات شبکه: '}
            <span className="font-mono text-emerald-400 font-bold">99.4%</span>
          </div>
        </div>

        {/* Schematic Topology Links */}
        <div
          onClick={() => onNavigate('schematic')}
          className="spatial-glass spatial-glass-hover spatial-depth-card p-4 rounded-xl border border-white/10 shadow-xl cursor-pointer transition group"
        >
          <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-2">
            <span>{isEn ? 'CDP/LLDP Discovered Links' : 'اتصالات همسایگی CDP/LLDP'}</span>
            <Cable className="w-4 h-4 text-slate-400 group-hover:text-cyan-400 transition" />
          </div>
          <div className="text-3xl font-bold text-indigo-400 font-mono glow-text-purple">
            {topology?.links.length || 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-2">
            {isEn ? 'Trunk (802.1Q) & Access Matrix' : 'پیوندهای Trunk (802.1Q) و Access'}
          </div>
        </div>

        {/* Buildings & Locations */}
        <div
          onClick={() => onNavigate('schematic')}
          className="spatial-glass spatial-glass-hover spatial-depth-card p-4 rounded-xl border border-white/10 shadow-xl cursor-pointer transition group"
        >
          <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-2">
            <span>{isEn ? 'Facility Sites & Buildings' : 'سایت‌های ساختمانی'}</span>
            <Building2 className="w-4 h-4 text-slate-400 group-hover:text-indigo-400 transition" />
          </div>
          <div className="text-3xl font-bold text-white font-mono">
            {topology?.buildings.length || 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-2">
            {isEn ? 'Central & Engineering Campus' : 'ساختمان مرکزی و مهندسی'}
          </div>
        </div>
      </div>

      {/* Real-time Ping Latency & Telemetry Console */}
      <div className="spatial-glass border border-white/10 rounded-2xl p-5 shadow-2xl space-y-4 backdrop-blur-xl">
        {/* Header Row */}
        <div className={`flex flex-wrap items-start justify-between gap-3 border-b pb-3.5 ${dividerCls}`}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className={`font-bold text-sm flex items-center gap-2 ${textStrong}`}>
                <Activity className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>
                  {isEn
                    ? 'Real-Time Ping & Equipment Telemetry'
                    : 'پایش لحظه‌ای تجهیزات و وضعیت پینگ (Real-Time Ping & Telemetry)'}
                </span>
              </h3>
              {/* Clean unboxed live summary metrics */}
              <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums ${textMuted}`}>
                <span className={isLightMode ? 'text-emerald-700 font-semibold' : 'text-emerald-400 font-semibold'}>
                  {onlineDevices.length} {isEn ? 'online' : 'آنلاین'}
                </span>
                <span aria-hidden="true">·</span>
                <span className={offlineDevices.length > 0 ? (isLightMode ? 'text-rose-700 font-semibold' : 'text-rose-400 font-semibold') : ''}>
                  {offlineDevices.length} {isEn ? 'offline' : 'آفلاین'}
                </span>
                {avgLatencyMs !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isEn ? 'Avg' : 'میانگین'} {avgLatencyMs} ms
                    </span>
                  </>
                )}
              </div>
            </div>
            <p className={`text-[11px] mt-1 ${textMuted}`}>
              {isEn
                ? 'Live ICMP & management-port reachability monitoring, round-trip latency, and packet loss.'
                : 'آزمایش زنده وضعیت برخط تجهیزات، زمان پاسخ‌دهی واقعی (Latency) و میزان پکت‌لاس (ICMP / TCP)'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshAll}
              disabled={isRefreshing || devices.length === 0}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition disabled:opacity-50 active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                isLightMode
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-100'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
              <span>
                {isRefreshing
                  ? isEn
                    ? 'Pinging All...'
                    : 'در حال پینگ همه...'
                  : isEn
                    ? 'Ping All'
                    : 'پینگ همه'}
              </span>
            </button>
          </div>
        </div>

        {/* Sleek Controls Toolbar: Search · Status/Type Filters · View Switcher */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Search */}
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 pointer-events-none ${isRtl ? 'right-2.5' : 'left-2.5'} ${textMuted}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isEn ? 'Search name, IP, location...' : 'جستجو نام، IP، موقعیت...'}
                className={`w-full rounded-lg border py-1.5 text-xs outline-none transition ${
                  isRtl ? 'pr-8 pl-7' : 'pl-8 pr-7'
                } ${inputCls}`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={isEn ? 'Clear search' : 'پاک کردن جستجو'}
                  className={`absolute top-1/2 -translate-y-1/2 p-0.5 rounded cursor-pointer ${isRtl ? 'left-2' : 'right-2'} ${textMuted} hover:text-indigo-400`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Status Segmented Filter */}
            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg ${controlShellCls}`}>
              {(
                [
                  { id: 'all', label: isEn ? `All (${devices.length})` : `همه (${devices.length})` },
                  { id: 'online', label: isEn ? `Online (${onlineDevices.length})` : `آنلاین (${onlineDevices.length})` },
                  { id: 'offline', label: isEn ? `Offline (${offlineDevices.length})` : `آفلاین (${offlineDevices.length})` },
                ] as Array<{ id: TelemetryStatusFilter; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition cursor-pointer font-mono tabular-nums ${
                    statusFilter === opt.id ? controlBtnActiveCls : `${controlBtnIdleCls} border border-transparent`
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Type Filter */}
            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg ${controlShellCls}`}>
              {(
                [
                  { id: 'all', label: isEn ? 'All Types' : 'همه انواع' },
                  { id: 'switch', label: isEn ? 'Switch' : 'سوییچ' },
                  { id: 'router', label: isEn ? 'Router' : 'روتر' },
                  { id: 'access_point', label: 'AP' },
                ] as Array<{ id: TelemetryTypeFilter; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTypeFilter(opt.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                    typeFilter === opt.id ? controlBtnActiveCls : `${controlBtnIdleCls} border border-transparent`
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {hasActiveTelemetryFilters && (
              <button
                type="button"
                onClick={resetTelemetryFilters}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition ${
                  isLightMode
                    ? 'text-indigo-700 hover:bg-indigo-50'
                    : 'text-indigo-300 hover:bg-indigo-500/15'
                }`}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isEn ? 'Reset' : 'بازنشانی'}</span>
              </button>
            )}
          </div>

          {/* 4-Mode View Switcher */}
          <div
            role="tablist"
            aria-label={isEn ? 'Telemetry layout mode' : 'حالت نمایش پایش تجهیزات'}
            className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg self-start xl:self-auto shrink-0 ${controlShellCls}`}
          >
            {viewModeOptions.map((opt) => {
              const active = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={opt.title}
                  onClick={() => setViewMode(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    active ? controlBtnActiveCls : `${controlBtnIdleCls} border border-transparent`
                  }`}
                >
                  {opt.icon}
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Empty / No Match State */}
        {devices.length === 0 ? (
          <div className={`rounded-xl border border-dashed py-12 px-4 text-center space-y-2.5 ${dividerCls}`}>
            <Server className={`w-8 h-8 mx-auto opacity-50 ${textMuted}`} />
            <div className={`text-sm font-semibold ${textStrong}`}>
              {isEn ? 'No network devices registered yet' : 'هنوز هیچ تجهیز شبکه‌ای ثبت نشده است'}
            </div>
            <p className={`text-xs max-w-md mx-auto ${textMuted}`}>
              {isEn
                ? 'Add switches, routers, or access points to monitor live ping reachability and round-trip latency.'
                : 'برای شروع پایش زنده پینگ و وضعیت دسترسی، اولین سوییچ، روتر یا اکسس‌پوینت خود را اضافه کنید.'}
            </p>
            {canIntroduceDevice && (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer mt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('dashboard_btn_add_device')}</span>
              </button>
            )}
          </div>
        ) : filteredDevices.length === 0 ? (
          <div className={`rounded-xl border border-dashed py-10 px-4 text-center space-y-2 ${dividerCls}`}>
            <Search className={`w-7 h-7 mx-auto opacity-50 ${textMuted}`} />
            <div className={`text-sm font-semibold ${textStrong}`}>
              {isEn ? 'No devices match your filters' : 'تجهیزی مطابق فیلترهای انتخابی یافت نشد'}
            </div>
            <button
              type="button"
              onClick={resetTelemetryFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isEn ? 'Reset Filters' : 'بازنشانی فیلترها'}</span>
            </button>
          </div>
        ) : viewMode === 'cards' ? (
          /* ===================== MODE 1: REFINED CARDS GRID ===================== */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredDevices.map((dev) => {
              const canPingCard =
                Boolean(onPingDevice) &&
                (isSuperAdmin || isDeviceActionPermitted(effectivePolicy, dev.id, 'ping_keepalive'));
              const isCardPinging = pingingId === dev.id;
              const tier = getLatencyTier(dev);
              const lc = getLatencyColorClasses(tier);
              const barPct = getBarWidthPct(dev);
              const locationText = formatDeviceLocation(dev, isEn);

              return (
                <div
                  key={dev.id}
                  className={`p-4 rounded-xl border transition duration-150 text-xs flex flex-col justify-between ${
                    dev.is_online ? surfaceItemCls : offlineItemCls
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`p-2 rounded-lg shrink-0 ${getDeviceTypeWrapCls(dev.type)}`}>
                          {renderDeviceTypeIcon(dev.type, 'w-4 h-4')}
                        </div>
                        <div className="min-w-0">
                          <div className={`font-bold font-mono text-xs truncate ${textStrong}`}>
                            {dev.name}
                          </div>
                          <div className={`text-[11px] font-mono tabular-nums truncate mt-0.5 ${isLightMode ? 'text-indigo-700' : 'text-indigo-300'}`}>
                            {dev.ip}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold whitespace-nowrap ${
                            dev.is_online
                              ? isLightMode
                                ? 'text-emerald-700'
                                : 'text-emerald-400'
                              : isLightMode
                              ? 'text-rose-700'
                              : 'text-rose-400'
                          }`}
                        >
                          {dev.is_online ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{dev.is_online ? 'ONLINE' : 'OFFLINE'}</span>
                        </span>

                        {canPingCard && (
                          <button
                            type="button"
                            onClick={() => handleCardPing(dev.id)}
                            disabled={isCardPinging || isRefreshing}
                            title={isEn ? 'Ping device now' : 'پینگ لحظه‌ای تجهیز'}
                            className={`p-1 rounded-md border transition disabled:opacity-50 cursor-pointer ${
                              isLightMode
                                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                                : 'bg-white/5 hover:bg-white/15 border-white/10 text-slate-300 hover:text-white'
                            }`}
                          >
                            <RefreshCw className={`w-3 h-3 ${isCardPinging ? 'animate-spin text-indigo-400' : ''}`} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Latency & Packet Loss Bar */}
                    <div className="space-y-1.5 mb-2.5">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className={`font-semibold ${lc.text}`}>
                          {dev.is_online
                            ? dev.latency_ms !== null && dev.latency_ms !== undefined
                              ? `${dev.latency_ms} ms`
                              : isEn
                              ? 'Reachable'
                              : 'در دسترس'
                            : isEn
                            ? 'Unreachable'
                            : 'غیرقابل دسترس'}
                        </span>
                        <span className={`text-[10px] ${textMuted}`}>
                          {isEn ? 'Loss:' : 'پکت‌لاس:'} {formatPacketLossText(dev, isEn)}
                        </span>
                      </div>
                      <div
                        className={`h-1.5 w-full rounded-full overflow-hidden ${
                          isLightMode ? 'bg-slate-200/80' : 'bg-white/10'
                        }`}
                      >
                        {barPct > 0 && (
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${lc.bar}`}
                            style={{ width: `${barPct}%` }}
                          />
                        )}
                      </div>
                    </div>

                    {/* Unboxed Metadata */}
                    <div className={`text-[10px] truncate flex items-center gap-1.5 ${textMuted}`}>
                      <span className="truncate">{locationText}</span>
                      {dev.role && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono shrink-0">{dev.role}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className={`mt-3 pt-2.5 border-t flex items-center justify-between text-[11px] ${dividerCls}`}>
                    <button
                      type="button"
                      onClick={() => onInspectPorts(dev)}
                      className={`font-medium flex items-center gap-1 text-[11px] transition hover:underline cursor-pointer ${
                        isLightMode ? 'text-indigo-700 hover:text-indigo-800' : 'text-indigo-400 hover:text-indigo-300'
                      }`}
                    >
                      <Cable className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">
                        {isEn
                          ? `Inspect Ports (${dev.total_ports || 24})`
                          : `بررسی پورت‌ها (${dev.total_ports || 24})`}
                      </span>
                    </button>
                    {dev.model ? (
                      <span className={`text-[10px] font-mono truncate max-w-[120px] ${textMuted}`} title={dev.model}>
                        {dev.model}
                      </span>
                    ) : dev.last_seen ? (
                      <span className={`text-[10px] font-mono inline-flex items-center gap-1 ${textMuted}`}>
                        <Clock className="w-3 h-3" />
                        <span>{dev.last_seen}</span>
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'tiles' ? (
          /* ===================== MODE 2: COMPACT NOC WALLBOARD TILES ===================== */
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5">
            {filteredDevices.map((dev) => {
              const canPingCard =
                Boolean(onPingDevice) &&
                (isSuperAdmin || isDeviceActionPermitted(effectivePolicy, dev.id, 'ping_keepalive'));
              const isCardPinging = pingingId === dev.id;
              const tier = getLatencyTier(dev);
              const lc = getLatencyColorClasses(tier);
              const barPct = getBarWidthPct(dev);

              return (
                <div
                  key={dev.id}
                  onClick={() => onInspectPorts(dev)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onInspectPorts(dev);
                    }
                  }}
                  title={`${dev.name} (${dev.ip}) · ${formatDeviceLocation(dev, isEn)}`}
                  className={`group rounded-xl border p-3 text-xs transition duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    dev.is_online ? surfaceItemCls : offlineItemCls
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-2">
                    <span className={`inline-flex items-center gap-1 min-w-0 ${textMuted}`}>
                      {renderDeviceTypeIcon(dev.type, 'w-3.5 h-3.5 shrink-0')}
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          dev.is_online
                            ? isLightMode
                              ? 'text-emerald-700'
                              : 'text-emerald-400'
                            : isLightMode
                            ? 'text-rose-700'
                            : 'text-rose-400'
                        }`}
                      >
                        {dev.is_online ? 'UP' : 'DOWN'}
                      </span>
                    </span>
                    {canPingCard && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCardPing(dev.id);
                        }}
                        disabled={isCardPinging || isRefreshing}
                        title={isEn ? 'Ping device now' : 'پینگ لحظه‌ای تجهیز'}
                        className={`p-1 rounded transition disabled:opacity-50 cursor-pointer ${
                          isLightMode
                            ? 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
                            : 'hover:bg-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <RefreshCw className={`w-3 h-3 ${isCardPinging ? 'animate-spin text-indigo-400' : ''}`} />
                      </button>
                    )}
                  </div>

                  <div className={`font-mono font-bold text-lg leading-none tabular-nums mb-1.5 ${lc.text}`}>
                    {dev.is_online
                      ? dev.latency_ms !== null && dev.latency_ms !== undefined
                        ? `${dev.latency_ms} ms`
                        : '—'
                      : 'OFF'}
                  </div>

                  <div className={`font-bold text-[11px] font-mono truncate ${textStrong}`}>
                    {dev.name}
                  </div>
                  <div className={`text-[10px] font-mono tabular-nums truncate mt-0.5 ${textMuted}`}>
                    {dev.ip}
                  </div>

                  <div
                    className={`mt-2 h-1 w-full rounded-full overflow-hidden ${
                      isLightMode ? 'bg-slate-200/80' : 'bg-white/10'
                    }`}
                  >
                    {barPct > 0 && (
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${lc.bar}`}
                        style={{ width: `${barPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'list' ? (
          /* ===================== MODE 3: HORIZONTAL TELEMETRY ROWS ===================== */
          <div className={`rounded-xl border divide-y overflow-hidden ${dividerCls} ${isLightMode ? 'bg-white divide-slate-200/80' : 'bg-slate-950/35 divide-white/10'}`}>
            {filteredDevices.map((dev) => {
              const canPingCard =
                Boolean(onPingDevice) &&
                (isSuperAdmin || isDeviceActionPermitted(effectivePolicy, dev.id, 'ping_keepalive'));
              const isCardPinging = pingingId === dev.id;
              const tier = getLatencyTier(dev);
              const lc = getLatencyColorClasses(tier);
              const barPct = getBarWidthPct(dev);
              const locationText = formatDeviceLocation(dev, isEn);

              return (
                <div
                  key={dev.id}
                  className={`px-3.5 py-2.5 flex flex-wrap lg:flex-nowrap items-center gap-3 text-xs transition ${
                    !dev.is_online
                      ? isLightMode
                        ? 'bg-rose-50/70 hover:bg-rose-50'
                        : 'bg-rose-950/20 hover:bg-rose-950/30'
                      : isLightMode
                      ? 'hover:bg-slate-50'
                      : 'hover:bg-white/[0.04]'
                  }`}
                >
                  {/* Identity */}
                  <div className="flex items-center gap-2.5 min-w-[200px] flex-1">
                    <div className={`p-1.5 rounded-lg shrink-0 ${getDeviceTypeWrapCls(dev.type)}`}>
                      {renderDeviceTypeIcon(dev.type, 'w-3.5 h-3.5')}
                    </div>
                    <div className="min-w-0">
                      <div className={`font-bold font-mono text-xs truncate ${textStrong}`}>
                        {dev.name}
                      </div>
                      <div className={`text-[10px] truncate flex items-center gap-1.5 ${textMuted}`}>
                        <span>{locationText}</span>
                        {dev.role && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{dev.role}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* IP */}
                  <div className={`font-mono tabular-nums text-[11px] font-semibold w-[130px] shrink-0 ${isLightMode ? 'text-indigo-700' : 'text-indigo-300'}`}>
                    {dev.ip}
                  </div>

                  {/* Status Text + Icon */}
                  <div className="w-[90px] shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold whitespace-nowrap ${
                        dev.is_online
                          ? isLightMode
                            ? 'text-emerald-700'
                            : 'text-emerald-400'
                          : isLightMode
                          ? 'text-rose-700'
                          : 'text-rose-400'
                      }`}
                    >
                      {dev.is_online ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{dev.is_online ? 'ONLINE' : 'OFFLINE'}</span>
                    </span>
                  </div>

                  {/* Inline Latency Bar Gauge */}
                  <div className="flex items-center gap-2.5 w-[195px] shrink-0">
                    <div
                      className={`h-1.5 flex-1 rounded-full overflow-hidden ${
                        isLightMode ? 'bg-slate-200/80' : 'bg-white/10'
                      }`}
                    >
                      {barPct > 0 && (
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${lc.bar}`}
                          style={{ width: `${barPct}%` }}
                        />
                      )}
                    </div>
                    <span className={`font-mono tabular-nums text-[11px] font-semibold min-w-[68px] whitespace-nowrap text-end shrink-0 ${lc.text}`}>
                      {dev.is_online
                        ? dev.latency_ms !== null && dev.latency_ms !== undefined
                          ? `${dev.latency_ms} ms`
                          : isEn
                          ? 'OK'
                          : 'برقرار'
                        : isEn
                        ? '100% loss'
                        : '۱۰۰٪ اتلاف'}
                    </span>
                  </div>

                  {/* Packet Loss */}
                  <div className={`hidden sm:block font-mono tabular-nums text-[11px] w-[72px] text-end shrink-0 ${textMuted}`}>
                    {isEn ? 'Loss ' : 'اتلاف '}
                    {formatPacketLossText(dev, isEn)}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0 ms-auto">
                    {canPingCard && (
                      <button
                        type="button"
                        onClick={() => handleCardPing(dev.id)}
                        disabled={isCardPinging || isRefreshing}
                        title={isEn ? 'Ping device now' : 'پینگ لحظه‌ای تجهیز'}
                        className={`p-1.5 rounded-lg border transition disabled:opacity-50 cursor-pointer ${
                          isLightMode
                            ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                            : 'bg-white/5 hover:bg-white/15 border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isCardPinging ? 'animate-spin text-indigo-400' : ''}`} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspectPorts(dev)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                        isLightMode
                          ? 'bg-white hover:bg-indigo-50 border-slate-200 text-indigo-700 hover:border-indigo-300'
                          : 'bg-white/5 hover:bg-indigo-500/15 border-white/10 text-indigo-300 hover:border-indigo-400/40'
                      }`}
                    >
                      <Cable className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">{dev.total_ports || 24}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* ===================== MODE 4: SORTABLE OPERATIONS TABLE ===================== */
          <div className={`rounded-xl border overflow-x-auto ${dividerCls} ${isLightMode ? 'bg-white' : 'bg-slate-950/35'}`}>
            <table className="w-full text-xs">
              <thead>
                <tr
                  className={`border-b text-[11px] font-semibold ${dividerCls} ${
                    isLightMode ? 'bg-slate-50 text-slate-600' : 'bg-white/[0.03] text-slate-400'
                  }`}
                >
                  <th className="py-2.5 px-3 text-start whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-indigo-400 transition"
                    >
                      <span>{isEn ? 'Device' : 'تجهیز'}</span>
                      {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-start whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('type')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-indigo-400 transition"
                    >
                      <span>{isEn ? 'Type / Role' : 'نوع / نقش'}</span>
                      {renderSortIcon('type')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-start whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('ip')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-indigo-400 transition"
                    >
                      <span>{isEn ? 'IP Address' : 'نشانی IP'}</span>
                      {renderSortIcon('ip')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-start whitespace-nowrap">
                    {isEn ? 'Location' : 'موقعیت'}
                  </th>
                  <th className="py-2.5 px-3 text-start whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-indigo-400 transition"
                    >
                      <span>{isEn ? 'Status' : 'وضعیت'}</span>
                      {renderSortIcon('status')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-end whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('latency')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-indigo-400 transition"
                    >
                      <span>{isEn ? 'Latency' : 'تاخیر (ms)'}</span>
                      {renderSortIcon('latency')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-end whitespace-nowrap">
                    {isEn ? 'Packet Loss' : 'پکت‌لاس'}
                  </th>
                  <th className="py-2.5 px-3 text-end whitespace-nowrap">
                    {isEn ? 'Ports' : 'پورت‌ها'}
                  </th>
                  <th className="py-2.5 px-3 text-end whitespace-nowrap">
                    {isEn ? 'Actions' : 'عملیات'}
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLightMode ? 'divide-slate-200/80' : 'divide-white/10'}`}>
                {filteredDevices.map((dev) => {
                  const canPingCard =
                    Boolean(onPingDevice) &&
                    (isSuperAdmin || isDeviceActionPermitted(effectivePolicy, dev.id, 'ping_keepalive'));
                  const isCardPinging = pingingId === dev.id;
                  const tier = getLatencyTier(dev);
                  const lc = getLatencyColorClasses(tier);
                  const barPct = getBarWidthPct(dev);

                  return (
                    <tr
                      key={dev.id}
                      onClick={() => onInspectPorts(dev)}
                      className={`cursor-pointer transition h-11 ${
                        !dev.is_online
                          ? isLightMode
                            ? 'bg-rose-50/60 hover:bg-rose-50'
                            : 'bg-rose-950/20 hover:bg-rose-950/30'
                          : isLightMode
                          ? 'hover:bg-slate-50'
                          : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold font-mono ${textStrong}`}>{dev.name}</span>
                          {dev.model && (
                            <span className={`text-[10px] font-mono truncate max-w-[120px] ${textMuted}`}>
                              · {dev.model}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`py-2 px-3 whitespace-nowrap ${textBody}`}>
                        <span className="inline-flex items-center gap-1.5">
                          {renderDeviceTypeIcon(dev.type, 'w-3.5 h-3.5 opacity-80')}
                          <span className="font-mono text-[11px]">
                            {dev.role || (dev.type === 'access_point' ? 'AP' : dev.type)}
                          </span>
                        </span>
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums whitespace-nowrap font-semibold ${isLightMode ? 'text-indigo-700' : 'text-indigo-300'}`}>
                        {dev.ip}
                      </td>
                      <td className={`py-2 px-3 max-w-[200px] truncate text-[11px] ${textMuted}`}>
                        {formatDeviceLocation(dev, isEn)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold ${
                            dev.is_online
                              ? isLightMode
                                ? 'text-emerald-700'
                                : 'text-emerald-400'
                              : isLightMode
                              ? 'text-rose-700'
                              : 'text-rose-400'
                          }`}
                        >
                          {dev.is_online ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{dev.is_online ? 'ONLINE' : 'OFFLINE'}</span>
                        </span>
                      </td>
                      <td className="py-2 px-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <div
                            className={`hidden sm:block w-14 h-1.5 rounded-full overflow-hidden ${
                              isLightMode ? 'bg-slate-200/80' : 'bg-white/10'
                            }`}
                          >
                            {barPct > 0 && (
                              <div className={`h-full rounded-full ${lc.bar}`} style={{ width: `${barPct}%` }} />
                            )}
                          </div>
                          <span className={`font-mono tabular-nums font-semibold min-w-[50px] text-end ${lc.text}`}>
                            {dev.is_online
                              ? dev.latency_ms !== null && dev.latency_ms !== undefined
                                ? `${dev.latency_ms} ms`
                                : '—'
                              : '—'}
                          </span>
                        </div>
                      </td>
                      <td className={`py-2 px-3 text-end font-mono tabular-nums whitespace-nowrap ${textMuted}`}>
                        {formatPacketLossText(dev, isEn)}
                      </td>
                      <td className={`py-2 px-3 text-end font-mono tabular-nums whitespace-nowrap ${textBody}`}>
                        {dev.total_ports || 24}
                      </td>
                      <td className="py-2 px-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {canPingCard && (
                            <button
                              type="button"
                              onClick={() => handleCardPing(dev.id)}
                              disabled={isCardPinging || isRefreshing}
                              title={isEn ? 'Ping device now' : 'پینگ لحظه‌ای تجهیز'}
                              className={`p-1.5 rounded-md border transition disabled:opacity-50 cursor-pointer ${
                                isLightMode
                                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                                  : 'bg-white/5 hover:bg-white/15 border-white/10 text-slate-300 hover:text-white'
                              }`}
                            >
                              <RefreshCw className={`w-3 h-3 ${isCardPinging ? 'animate-spin text-indigo-400' : ''}`} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onInspectPorts(dev)}
                            title={isEn ? 'Inspect Ports' : 'بررسی پورت‌ها'}
                            className={`p-1.5 rounded-md border transition cursor-pointer ${
                              isLightMode
                                ? 'bg-white hover:bg-indigo-50 border-slate-200 text-indigo-700'
                                : 'bg-white/5 hover:bg-indigo-500/15 border-white/10 text-indigo-300'
                            }`}
                          >
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
