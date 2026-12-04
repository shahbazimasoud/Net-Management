import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Trash2,
  BarChart3,
  PieChart,
  Hash,
  Table2,
  Network,
  Server,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Loader2,
  Save,
  Lock,
  CalendarClock,
  KeyRound,
  Search,
  Activity,
  Users,
  ShieldCheck,
  Clock,
  Gauge,
  Download,
  Settings2,
  Timer,
  GripVertical,
} from 'lucide-react';
import {
  AccessPolicy,
  AdLockedUsersWidgetData,
  AdPasswordExpiredWidgetData,
  AdPasswordExpiringWidgetData,
  DevicesStatusWidgetData,
  ForticlientTopDurationsWidgetData,
  ForticlientVpnUsersWidgetData,
  FortigateAuthUsersWidgetData,
  FortigatePortsWidgetData,
  FortigateTopBandwidthWidgetData,
  HomeDashboardPermissions,
  HomeFortigateConnectorOption,
  HomeWidgetChartMode,
  HomeWidgetConfig,
  HomeWidgetSize,
  HomeWidgetTelemetryResult,
  ServersFleetWidgetData,
  UserHomeDashboardLayout,
} from '../types';
import { AuthUser } from '../context/AuthContext';
import { useModalDock } from '../context/ModalDockContext';
import {
  fetchHomeDashboardLayout,
  fetchHomeDashboardTelemetry,
  fetchHomeFortigateConnectors,
  resetHomeDashboardLayout,
  saveHomeDashboardLayout,
} from '../services/api';
import { isTabAllowed } from '../services/settingsStorage';
import { ActiveTab } from './Sidebar';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import { HomeBarChart, HomeChartDatum, HomeDonutChart } from './home/HomeDashboardCharts';
import {
  HOME_WIDGET_CATALOG,
  HomeWidgetCatalogModal,
  HomeWidgetDefinition,
} from './home/HomeWidgetCatalogModal';

interface HomeDashboardViewProps {
  isActive?: boolean;
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateTab: (tab: ActiveTab) => void;
  onInvestigateAdUser?: (username: string) => void;
}

const DEFAULT_PERMS: HomeDashboardPermissions = {
  canViewHomeDashboard: true,
  canViewDevicesWidget: true,
  canViewServersWidget: true,
  canViewAdWidgets: false,
  canViewFortigateWidgets: false,
};

function formatDisplayTimestamp(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleTimeString(isEn ? 'en-US' : 'fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return d.toISOString().slice(11, 19);
  }
}

function formatBytesCompact(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

function formatDurationCompact(sec: number | null | undefined, isEn: boolean): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return '—';
  const s = Math.floor(sec);
  const days = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (days > 0) {
    return isEn ? `${days}d ${hrs}h` : `${days} روز ${hrs} ساعت`;
  }
  if (hrs > 0) {
    return isEn ? `${hrs}h ${mins}m` : `${hrs} ساعت ${mins} دقیقه`;
  }
  return isEn ? `${Math.max(1, mins)}m` : `${Math.max(1, mins)} دقیقه`;
}

function escapeHtmlStr(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function exportHomeDashboardHtmlReport(params: {
  isEn: boolean;
  greetingName: string;
  lastCollectedAt: string | null;
  layout: UserHomeDashboardLayout;
  telemetry: Record<string, HomeWidgetTelemetryResult>;
}) {
  const { isEn, greetingName, lastCollectedAt, layout, telemetry } = params;
  const dir = isEn ? 'ltr' : 'rtl';
  const lang = isEn ? 'en' : 'fa';

  const widgetSections = layout.widgets
    .map((w) => {
      const def = HOME_WIDGET_CATALOG.find((c) => c.widgetId === w.widgetId);
      const title = w.titleOverride || (def ? (isEn ? def.titleEn : def.titleFa) : w.widgetId);
      const res = telemetry[w.instanceId];

      let bodyHtml = `<p class="muted">${escapeHtmlStr(
        isEn ? 'Telemetry unavailable.' : 'داده‌ای دریافت نشده است.'
      )}</p>`;

      if (res && res.status !== 'ok') {
        bodyHtml = `<p class="warn">${escapeHtmlStr(isEn ? res.errorEn : res.errorFa || res.errorEn)}</p>`;
      } else if (res && res.data) {
        const d: any = res.data;
        if (w.widgetId === 'devices_status') {
          bodyHtml = `<p>${isEn ? 'Total' : 'کل'}: <strong>${d.total}</strong> · ${
            isEn ? 'Online' : 'آنلاین'
          }: <strong style="color:#16a34a">${d.online}</strong> · ${
            isEn ? 'Offline' : 'آفلاین'
          }: <strong style="color:#dc2626">${d.offline}</strong> (${d.availabilityPct}%)</p>`;
        } else if (w.widgetId === 'servers_fleet') {
          bodyHtml = `<p>${isEn ? 'Total Servers' : 'کل سرورها'}: <strong>${
            d.total
          }</strong> · Windows: <strong>${d.windowsCount}</strong> · Linux: <strong>${
            d.linuxCount
          }</strong></p>`;
        } else if (w.widgetId === 'ad_locked_users') {
          const rows = (d.users || [])
            .slice(0, 20)
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.samAccountName)}</td><td>${escapeHtmlStr(
                  u.displayName
                )}</td><td>${escapeHtmlStr(u.department || '—')}</td><td>${u.badPwdCount}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${isEn ? 'Locked Out' : 'قفل‌شده فعلی'}: <strong>${
            d.lockedCount
          }</strong> · ${isEn ? 'Imminent Risk' : 'آستانه قفل'}: <strong>${
            d.imminentRiskCount
          }</strong></p>${
            rows
              ? `<table><thead><tr><th>SAM</th><th>${isEn ? 'Name' : 'نام'}</th><th>${
                  isEn ? 'Dept' : 'دپارتمان'
                }</th><th>Bad Pwd</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'ad_password_expiring') {
          bodyHtml = `<p>${isEn ? '≤ 3 Days' : '≤ ۳ روز'}: <strong>${
            d.within3DaysCount
          }</strong> · ${isEn ? '≤ 7 Days' : '≤ ۷ روز'}: <strong>${
            d.within7DaysCount
          }</strong> · ${isEn ? '≤ 30 Days' : '≤ ۳۰ روز'}: <strong>${d.within30DaysCount}</strong></p>`;
        } else if (w.widgetId === 'ad_password_expired') {
          const rows = (d.users || [])
            .slice(0, 25)
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.samAccountName)}</td><td>${escapeHtmlStr(
                  u.displayName
                )}</td><td>${escapeHtmlStr(u.department || '—')}</td><td>${escapeHtmlStr(
                  u.reasonType === 'must_change_next_logon'
                    ? isEn
                      ? 'Must change'
                      : 'تغییر اجباری'
                    : `${u.expiredDaysAgo ?? '—'}d`
                )}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${isEn ? 'Total Expired' : 'کل منقضی‌شده'}: <strong>${
            d.totalExpired
          }</strong></p>${
            rows
              ? `<table><thead><tr><th>SAM</th><th>${isEn ? 'Name' : 'نام'}</th><th>${
                  isEn ? 'Dept' : 'دپارتمان'
                }</th><th>${isEn ? 'Status' : 'وضعیت'}</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'fortigate_ports') {
          const rows = (d.interfaces || [])
            .slice(0, 20)
            .map(
              (i: any) =>
                `<tr><td>${escapeHtmlStr(i.name)}</td><td>${escapeHtmlStr(
                  i.status.toUpperCase()
                )}</td><td>${
                  i.rxMbps !== null ? `${i.rxMbps} Mbps` : formatBytesCompact(i.rxBytes)
                }</td><td>${
                  i.txMbps !== null ? `${i.txMbps} Mbps` : formatBytesCompact(i.txBytes)
                }</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.hostname)} · Up: <strong>${d.upCount}</strong> / ${
            d.monitoredCount
          }</p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'Port' : 'پورت'}</th><th>${
                  isEn ? 'Link' : 'لینک'
                }</th><th>Rx</th><th>Tx</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'fortigate_auth_users') {
          bodyHtml = `<p>${escapeHtmlStr(d.hostname)} · ${
            isEn ? 'Authenticated Users' : 'کاربران احرازهویت‌شده'
          }: <strong>${d.totalAuthenticated}</strong> (Firewall: ${
            d.firewallAuthCount
          } · FSSO: ${d.fssoCount})</p>`;
        } else if (w.widgetId === 'forticlient_vpn_users') {
          bodyHtml = `<p>${escapeHtmlStr(d.hostname)} · ${
            isEn ? 'Connected VPN' : 'کاربران متصل VPN'
          }: <strong>${d.totalVpnUsers}</strong> (SSL: ${d.sslVpnUsers} · IPsec: ${
            d.ipsecVpnUsers
          })</p>`;
        } else if (w.widgetId === 'forticlient_top_durations') {
          const rows = (d.users || [])
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.username)}</td><td>${escapeHtmlStr(
                  u.vpnType
                )}</td><td>${escapeHtmlStr(
                  formatDurationCompact(u.durationSec, isEn)
                )}</td><td>${escapeHtmlStr(formatBytesCompact(u.totalBytes))}</td></tr>`
            )
            .join('');
          bodyHtml = rows
            ? `<table><thead><tr><th>${isEn ? 'User' : 'کاربر'}</th><th>VPN</th><th>${
                isEn ? 'Duration' : 'مدت اتصال'
              }</th><th>${isEn ? 'Volume' : 'حجم'}</th></tr></thead><tbody>${rows}</tbody></table>`
            : `<p class="muted">${isEn ? 'No active VPN sessions.' : 'نشست فعالی ثبت نشده است.'}</p>`;
        } else if (w.widgetId === 'fortigate_top_bandwidth') {
          const rows = (d.users || [])
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.username)}</td><td>${escapeHtmlStr(
                  u.primaryIp || '—'
                )}</td><td>${escapeHtmlStr(formatBytesCompact(u.rxBytes))}</td><td>${escapeHtmlStr(
                  formatBytesCompact(u.txBytes)
                )}</td><td><strong>${escapeHtmlStr(
                  formatBytesCompact(u.totalBytes)
                )}</strong></td></tr>`
            )
            .join('');
          bodyHtml = rows
            ? `<table><thead><tr><th>${isEn ? 'User' : 'کاربر'}</th><th>IP</th><th>Rx</th><th>Tx</th><th>${
                isEn ? 'Total' : 'کل'
              }</th></tr></thead><tbody>${rows}</tbody></table>`
            : `<p class="muted">${isEn ? 'No active user traffic recorded.' : 'مصرف ترافیکی ثبت نشده است.'}</p>`;
        }
      }

      return `<section class="card"><h2>${escapeHtmlStr(title)}</h2>${bodyHtml}</section>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtmlStr(isEn ? 'Home Dashboard Summary Report' : 'گزارش جامع داشبورد خانه')}</title>
<style>
  body { font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; margin: 24px; color: #0f172a; background: #f8fafc; }
  .toolbar { display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #cbd5e1; border-radius:10px; padding:12px 16px; margin-bottom:18px; }
  .btn { background:#4f46e5; color:#fff; border:none; border-radius:8px; padding:8px 14px; font-size:13px; font-weight:600; cursor:pointer; }
  .card { background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:16px; margin-bottom:14px; page-break-inside: avoid; }
  h1 { margin:0; font-size:20px; }
  h2 { margin:0 0 10px 0; font-size:15px; border-bottom:1px solid #e2e8f0; padding-bottom:6px; }
  .muted { color:#475569; font-size:12px; }
  .warn { color:#b45309; font-size:12px; }
  table { width:100%; border-collapse:collapse; font-size:12px; margin-top:8px; }
  th, td { border:1px solid #e2e8f0; padding:6px 8px; text-align:start; }
  th { background:#f1f5f9; font-weight:600; }
  @media print { .toolbar { display:none; } body { margin:0; background:#fff; } }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <h1>${escapeHtmlStr(
        isEn ? `Home Dashboard Report — ${greetingName}` : `گزارش داشبورد خانه — ${greetingName}`
      )}</h1>
      <div class="muted">${escapeHtmlStr(
        isEn
          ? `Collected: ${lastCollectedAt || new Date().toISOString()}`
          : `زمان جمع‌آوری: ${lastCollectedAt || new Date().toISOString()}`
      )}</div>
    </div>
    <button class="btn" onclick="window.print()">${escapeHtmlStr(
      isEn ? 'Print / Save PDF' : 'چاپ / ذخیره PDF'
    )}</button>
  </div>
  ${widgetSections}
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `home-dashboard-report-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  isActive = true,
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateTab,
  onInvestigateAdUser,
}) => {
  const { dockModal, undockModal } = useModalDock();
  const [layout, setLayout] = useState<UserHomeDashboardLayout | null>(null);
  const [permissions, setPermissions] = useState<HomeDashboardPermissions>(DEFAULT_PERMS);
  const [telemetry, setTelemetry] = useState<Record<string, HomeWidgetTelemetryResult>>({});
  const [lastCollectedAt, setLastCollectedAt] = useState<string | null>(null);
  const [loadingLayout, setLoadingLayout] = useState(true);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [deviceFilterText, setDeviceFilterText] = useState('');
  const [serverFilterText, setServerFilterText] = useState('');
  const [widgetSearchMap, setWidgetSearchMap] = useState<Record<string, string>>({});
  const [fortigateConnectors, setFortigateConnectors] = useState<HomeFortigateConnectorOption[]>([]);
  const [openConfigInstanceId, setOpenConfigInstanceId] = useState<string | null>(null);
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);
  const [dragOverWidgetId, setDragOverWidgetId] = useState<string | null>(null);
  const [resizePreview, setResizePreview] = useState<{
    instanceId: string;
    size: HomeWidgetSize;
    minHeightPx?: number;
  } | null>(null);

  const hasLoadedInitialRef = React.useRef(false);
  const telemetryInFlightRef = React.useRef(false);
  const latestWidgetsRef = React.useRef<HomeWidgetConfig[]>([]);
  const lastFetchedMsRef = React.useRef<number>(0);
  const gridContainerRef = React.useRef<HTMLDivElement | null>(null);
  const activeResizeSnapshotRef = React.useRef<{
    size: HomeWidgetSize;
    minHeightPx?: number;
  } | null>(null);

  useEffect(() => {
    latestWidgetsRef.current = layout?.widgets || [];
  }, [layout?.widgets]);

  const canAccessHome =
    !effectivePolicy || isTabAllowed('home', effectivePolicy, currentUser);

  const loadTelemetry = useCallback(async (widgets: HomeWidgetConfig[]) => {
    if (!widgets || widgets.length === 0) {
      setTelemetry({});
      return;
    }
    if (telemetryInFlightRef.current) return;
    telemetryInFlightRef.current = true;
    setLoadingTelemetry(true);
    try {
      const resp = await fetchHomeDashboardTelemetry(widgets);
      setTelemetry(resp.results || {});
      setLastCollectedAt(resp.collectedAt || new Date().toISOString());
      lastFetchedMsRef.current = Date.now();
      if (resp.permissions) {
        setPermissions(resp.permissions);
      }
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || (isEn ? 'Failed to fetch live telemetry.' : 'خطا در دریافت داده‌های زنده داشبورد.'));
    } finally {
      telemetryInFlightRef.current = false;
      setLoadingTelemetry(false);
    }
  }, [isEn]);

  const loadInitial = useCallback(async () => {
    if (!canAccessHome) {
      setLoadingLayout(false);
      return;
    }
    setLoadingLayout(true);
    setErrorMsg(null);
    try {
      const resp = await fetchHomeDashboardLayout();
      setLayout(resp.layout);
      latestWidgetsRef.current = resp.layout.widgets || [];
      setPermissions(resp.permissions || DEFAULT_PERMS);
      await loadTelemetry(resp.layout.widgets);
      hasLoadedInitialRef.current = true;
    } catch (err: any) {
      setErrorMsg(err?.message || (isEn ? 'Failed to load custom dashboard.' : 'خطا در بارگذاری چیدمان داشبورد خانه.'));
    } finally {
      setLoadingLayout(false);
    }
  }, [canAccessHome, isEn, loadTelemetry]);

  useEffect(() => {
    if (!canAccessHome) {
      setLoadingLayout(false);
      return;
    }
    if (hasLoadedInitialRef.current) return;
    void loadInitial();
  }, [canAccessHome, loadInitial]);

  useEffect(() => {
    if (!canAccessHome || !permissions.canViewFortigateWidgets) return;
    let active = true;
    fetchHomeFortigateConnectors()
      .then((resp) => {
        if (active) setFortigateConnectors(resp.connectors || []);
      })
      .catch(() => {
        if (active) setFortigateConnectors([]);
      });
    return () => {
      active = false;
    };
  }, [canAccessHome, permissions.canViewFortigateWidgets]);

  const autoRefreshSeconds = layout?.autoRefreshSeconds ?? 0;
  const widgetCount = layout?.widgets?.length ?? 0;

  useEffect(() => {
    if (
      !canAccessHome ||
      !autoRefreshSeconds ||
      autoRefreshSeconds <= 0 ||
      widgetCount === 0 ||
      isEditMode ||
      isCatalogOpen
    ) {
      return;
    }
    const intervalMs = autoRefreshSeconds * 1000;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      const elapsed = Date.now() - lastFetchedMsRef.current;
      if (elapsed + 500 < intervalMs) {
        return;
      }
      if (latestWidgetsRef.current.length > 0) {
        void loadTelemetry(latestWidgetsRef.current);
      }
    }, Math.min(intervalMs, 5000));
    return () => window.clearInterval(timer);
  }, [canAccessHome, isActive, autoRefreshSeconds, widgetCount, isEditMode, isCatalogOpen, loadTelemetry]);

  const persistUpdatedLayout = useCallback(
    async (nextLayout: UserHomeDashboardLayout, shouldFetchTelemetry = false) => {
      setLayout(nextLayout);
      setSavingLayout(true);
      try {
        const saved = await saveHomeDashboardLayout(nextLayout);
        setLayout(saved.layout);
        if (saved.permissions) setPermissions(saved.permissions);
        if (shouldFetchTelemetry) {
          await loadTelemetry(saved.layout.widgets);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || (isEn ? 'Failed to save layout.' : 'خطا در ذخیره چیدمان در پایگاه‌داده.'));
      } finally {
        setSavingLayout(false);
      }
    },
    [isEn, loadTelemetry]
  );

  const handleAddWidget = (
    def: HomeWidgetDefinition,
    chartMode: HomeWidgetChartMode,
    size: HomeWidgetSize,
    extras?: { connectorId?: string }
  ) => {
    if (!layout) return;
    const newWidget: HomeWidgetConfig = {
      instanceId: `w-${def.widgetId}-${Date.now().toString(36)}`,
      widgetId: def.widgetId,
      chartMode,
      size,
      ...(extras?.connectorId ? { connectorId: extras.connectorId } : {}),
    };
    const nextLayout: UserHomeDashboardLayout = {
      ...layout,
      widgets: [...layout.widgets, newWidget],
      updatedAt: new Date().toISOString(),
    };
    void persistUpdatedLayout(nextLayout, true);
  };

  const handleUpdateWidget = (
    instanceId: string,
    patch: Partial<HomeWidgetConfig>,
    refetchTelemetry = false
  ) => {
    if (!layout) return;
    const nextWidgets = layout.widgets.map((w) =>
      w.instanceId === instanceId ? { ...w, ...patch } : w
    );
    void persistUpdatedLayout(
      {
        ...layout,
        widgets: nextWidgets,
        updatedAt: new Date().toISOString(),
      },
      refetchTelemetry
    );
  };

  const handleAutoRefreshChange = (seconds: number) => {
    if (!layout) return;
    void persistUpdatedLayout({
      ...layout,
      autoRefreshSeconds: seconds,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleMoveWidget = (index: number, delta: -1 | 1) => {
    if (!layout) return;
    const target = index + delta;
    if (target < 0 || target >= layout.widgets.length) return;
    const next = [...layout.widgets];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    void persistUpdatedLayout({
      ...layout,
      widgets: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleReorderWidgetById = (sourceInstanceId: string, targetInstanceId: string) => {
    if (!layout || !sourceInstanceId || !targetInstanceId || sourceInstanceId === targetInstanceId) {
      return;
    }
    const fromIdx = layout.widgets.findIndex((item) => item.instanceId === sourceInstanceId);
    const toIdx = layout.widgets.findIndex((item) => item.instanceId === targetInstanceId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const next = [...layout.widgets];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void persistUpdatedLayout({
      ...layout,
      widgets: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleStartWidgetResize = (
    e: React.PointerEvent<HTMLElement>,
    w: HomeWidgetConfig,
    direction: 'left' | 'right' | 'bottom' | 'corner'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const cardEl = (e.currentTarget as HTMLElement).closest(
      '[data-home-widget-card]'
    ) as HTMLElement | null;
    if (!cardEl) return;

    const cardRect = cardEl.getBoundingClientRect();
    const gridRect = gridContainerRef.current?.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = cardRect.width;
    const startHeight = cardRect.height;
    const gridWidth = gridRect?.width || startWidth * 3;
    const singleColWidth = Math.max(200, (gridWidth - 32) / 3);
    const horizontalEdge: 'left' | 'right' =
      direction === 'corner' ? (isEn ? 'right' : 'left') : direction === 'left' ? 'left' : 'right';
    const allowHorizontal = direction === 'left' || direction === 'right' || direction === 'corner';
    const allowVertical = direction === 'bottom' || direction === 'corner';

    const initialSnapshot = {
      size: w.size,
      minHeightPx: w.minHeightPx,
    };
    activeResizeSnapshotRef.current = { ...initialSnapshot };
    setResizePreview({ instanceId: w.instanceId, ...initialSnapshot });

    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';

    const onPointerMove = (moveEv: PointerEvent) => {
      const prev = activeResizeSnapshotRef.current || initialSnapshot;
      let nextSize: HomeWidgetSize = prev.size;
      let nextHeight = prev.minHeightPx;

      if (allowHorizontal) {
        const expandDx =
          horizontalEdge === 'right'
            ? moveEv.clientX - startX
            : startX - moveEv.clientX;
        const projectedWidth = Math.max(180, startWidth + expandDx);
        const colRatio = projectedWidth / singleColWidth;
        nextSize = colRatio >= 2.4 ? '3' : colRatio >= 1.42 ? '2' : '1';
      }

      if (allowVertical) {
        const dy = moveEv.clientY - startY;
        nextHeight = Math.min(960, Math.max(200, Math.round(startHeight + dy)));
      }

      activeResizeSnapshotRef.current = { size: nextSize, minHeightPx: nextHeight };
      setResizePreview({ instanceId: w.instanceId, size: nextSize, minHeightPx: nextHeight });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.body.style.userSelect = prevUserSelect;
    };

    const onPointerUp = () => {
      cleanup();
      const finalSnap = activeResizeSnapshotRef.current;
      activeResizeSnapshotRef.current = null;
      setResizePreview(null);
      if (!finalSnap) return;
      if (finalSnap.size !== w.size || finalSnap.minHeightPx !== w.minHeightPx) {
        handleUpdateWidget(
          w.instanceId,
          {
            size: finalSnap.size,
            minHeightPx: finalSnap.minHeightPx,
          },
          false
        );
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const handleRemoveWidget = (instanceId: string) => {
    if (!layout) return;
    const next = layout.widgets.filter((w) => w.instanceId !== instanceId);
    void persistUpdatedLayout({
      ...layout,
      widgets: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleResetLayout = async () => {
    setSavingLayout(true);
    try {
      const resp = await resetHomeDashboardLayout();
      setLayout(resp.layout);
      if (resp.permissions) setPermissions(resp.permissions);
      await loadTelemetry(resp.layout.widgets);
    } catch (err: any) {
      setErrorMsg(err?.message || (isEn ? 'Failed to reset dashboard layout.' : 'خطا در بازنشانی چیدمان داشبورد.'));
    } finally {
      setSavingLayout(false);
    }
  };

  const handleOpenCatalog = () => {
    undockModal('home-widget-catalog');
    setIsCatalogOpen(true);
  };

  const handleMinimizeCatalog = () => {
    setIsCatalogOpen(false);
    dockModal({
      id: 'home-widget-catalog',
      labelEn: 'Widget Catalog',
      labelFa: 'کاتالوگ ویجت‌های خانه',
      badge: 'HOME',
      category: 'tools',
      onRestore: () => setIsCatalogOpen(true),
      onClose: () => setIsCatalogOpen(false),
    });
  };

  const widgetIdsInUse = useMemo(
    () => (layout?.widgets || []).map((w) => w.widgetId),
    [layout?.widgets]
  );

  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200'
    : 'bg-slate-900 border-slate-800';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/75 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  if (!canAccessHome || !permissions.canViewHomeDashboard) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10" dir={isEn ? 'ltr' : 'rtl'}>
        <div className={`rounded-xl border p-8 text-center max-w-2xl mx-auto space-y-3 ${surfaceBg}`}>
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn ? 'Access Denied — Home Dashboard' : 'عدم دسترسی — داشبورد خانه'}
          </h2>
          <p className={`text-xs leading-relaxed ${textMuted}`}>
            {isEn
              ? 'Your PostgreSQL RBAC policy does not permit viewing Home Dashboard (canViewHomeDashboard).'
              : 'پالیسی دسترسی شما در PostgreSQL مجوز مشاهده صفحه خانه (canViewHomeDashboard) را ندارد.'}
          </p>
        </div>
      </div>
    );
  }

  const greetingName = currentUser?.fullName || currentUser?.username || (isEn ? 'Operator' : 'کاربر');

  const renderWidgetBody = (w: HomeWidgetConfig) => {
    const res = telemetry[w.instanceId];

    if (loadingTelemetry && !res) {
      return (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
          <span>{isEn ? 'Loading live telemetry...' : 'در حال دریافت داده‌های زنده...'}</span>
        </div>
      );
    }

    if (!res) {
      return (
        <div className={`py-8 text-center text-xs ${textMuted}`}>
          {isEn ? 'Click Refresh to fetch latest data.' : 'برای دریافت اطلاعات روی بروزرسانی کلیک کنید.'}
        </div>
      );
    }

    if (res.status !== 'ok' || !res.data) {
      const isAdWidget =
        w.widgetId === 'ad_locked_users' ||
        w.widgetId === 'ad_password_expiring' ||
        w.widgetId === 'ad_password_expired';
      const isFgWidget = w.widgetId.startsWith('forti');
      return (
        <div
          className={`rounded-lg border p-4 text-xs space-y-2.5 ${
            res.status === 'forbidden'
              ? isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : isLightMode
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{isEn ? res.errorEn : res.errorFa || res.errorEn}</span>
          </div>
          {(isAdWidget || isFgWidget) &&
            res.status === 'unconfigured' &&
            isTabAllowed('settings', effectivePolicy, currentUser) && (
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-semibold cursor-pointer"
              >
                <span>
                  {isFgWidget
                    ? isEn
                      ? 'Open External API Settings'
                      : 'تنظیمات کانکتور FortiGate'
                    : isEn
                    ? 'Open AD Settings'
                    : 'تنظیمات اکتیودایرکتوری'}
                </span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
        </div>
      );
    }

    if (w.widgetId === 'devices_status') {
      const d = res.data as DevicesStatusWidgetData;
      const chartItems: HomeChartDatum[] = [
        {
          key: 'online',
          labelEn: 'Online Devices',
          labelFa: 'تجهیزات آنلاین',
          value: d.online,
          color: '#16A34A',
        },
        {
          key: 'offline',
          labelEn: 'Offline Devices',
          labelFa: 'تجهیزات آفلاین',
          value: d.offline,
          color: '#DC2626',
        },
      ];
      const byTypeItems: HomeChartDatum[] = [
        { key: 'switch', labelEn: 'Switches', labelFa: 'سوییچ‌ها', value: d.byType.switch, color: '#4F46E5' },
        { key: 'router', labelEn: 'Routers', labelFa: 'روترها', value: d.byType.router, color: '#0891B2' },
        { key: 'ap', labelEn: 'Access Points', labelFa: 'اکسس‌پوینت‌ها', value: d.byType.access_point, color: '#16A34A' },
        { key: 'fw', labelEn: 'Firewalls', labelFa: 'فایروال‌ها', value: d.byType.firewall, color: '#D97706' },
      ].filter((x) => x.value > 0 || d.total === 0);

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>{isEn ? 'Total Enrolled' : 'کل تجهیزات'}</div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {d.total.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-emerald-500 font-medium">
                  {isEn ? 'Online' : 'آنلاین'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-emerald-500">
                  {d.online.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-rose-500 font-medium">
                  {isEn ? 'Offline' : 'آفلاین'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-rose-500">
                  {d.offline.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
            </div>
            <div className={`flex flex-wrap items-center justify-between gap-2 text-xs ${textMuted}`}>
              <span className="font-mono tabular-nums">
                {isEn ? 'Availability:' : 'دسترس‌پذیری:'} {d.availabilityPct}% · {isEn ? 'Switches' : 'سوییچ'}: {d.byType.switch} · {isEn ? 'Routers' : 'روتر'}: {d.byType.router} · AP: {d.byType.access_point}
              </span>
              {isTabAllowed('devices', effectivePolicy, currentUser) && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('devices')}
                  className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-medium cursor-pointer"
                >
                  <span>{isEn ? 'Open Devices' : 'مدیریت تجهیزات'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            <HomeDonutChart
              items={chartItems}
              centerValue={`${d.online}/${d.total}`}
              centerLabelEn="Online"
              centerLabelFa="آنلاین از کل"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={() => {
                if (isTabAllowed('devices', effectivePolicy, currentUser)) {
                  onNavigateTab('devices');
                }
              }}
            />
            <div className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${isLightMode ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'}`}>
              <span>
                {isEn ? 'Switches' : 'سوییچ'}: {d.byType.switch} · {isEn ? 'Routers' : 'روتر'}: {d.byType.router} · AP: {d.byType.access_point} · FW: {d.byType.firewall}
              </span>
              <span>{d.availabilityPct}% {isEn ? 'Up' : 'برخط'}</span>
            </div>
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={[...chartItems, ...byTypeItems]}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={() => {
              if (isTabAllowed('devices', effectivePolicy, currentUser)) {
                onNavigateTab('devices');
              }
            }}
          />
        );
      }

      const q = deviceFilterText.trim().toLowerCase();
      const filteredDevs = d.devices.filter(
        (dev) => !q || dev.name.toLowerCase().includes(q) || dev.ip.toLowerCase().includes(q)
      );

      return (
        <div className="space-y-2.5">
          <input
            type="text"
            value={deviceFilterText}
            onChange={(e) => setDeviceFilterText(e.target.value)}
            placeholder={isEn ? 'Search device name or IP...' : 'جستجوی نام یا IP تجهیز...'}
            className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
              isLightMode
                ? 'bg-slate-50 border-slate-300 text-slate-900'
                : 'bg-slate-950 border-slate-700 text-slate-100'
            }`}
          />
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Device' : 'تجهیز'}</th>
                    <th className="py-2 px-3 font-semibold">IP</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Status' : 'وضعیت'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredDevs.slice(0, 25).map((dev) => (
                    <tr
                      key={dev.id}
                      onClick={() => isTabAllowed('devices', effectivePolicy, currentUser) && onNavigateTab('devices')}
                      className={`cursor-pointer ${isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'}`}
                    >
                      <td className={`py-2 px-3 font-medium ${textPrimary}`}>{dev.name}</td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>{dev.ip}</td>
                      <td className="py-2 px-3">
                        <span className={`inline-flex items-center gap-1 font-medium ${dev.isOnline ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {dev.isOnline ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                          <span>{dev.isOnline ? (isEn ? 'Online' : 'آنلاین') : (isEn ? 'Offline' : 'آفلاین')}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredDevs.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${textMuted}`}>
                        {isEn ? 'No devices found.' : 'تجهیزی یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'servers_fleet') {
      const s = res.data as ServersFleetWidgetData;
      const chartItems: HomeChartDatum[] = [
        {
          key: 'windows',
          labelEn: 'Windows Servers',
          labelFa: 'سرورهای ویندوزی',
          value: s.windowsCount,
          color: '#0284C7',
        },
        {
          key: 'linux',
          labelEn: 'Linux Servers',
          labelFa: 'سرورهای لینوکسی',
          value: s.linuxCount,
          color: '#16A34A',
        },
      ];
      if (s.otherCount > 0) {
        chartItems.push({
          key: 'other',
          labelEn: 'Other Servers',
          labelFa: 'سایر سرورها',
          value: s.otherCount,
          color: '#D97706',
        });
      }

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>{isEn ? 'Total Servers' : 'کل سرورها'}</div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {s.total.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-sky-500 font-medium">Windows</div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-sky-500">
                  {s.windowsCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-emerald-500 font-medium">Linux</div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-emerald-500">
                  {s.linuxCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
            </div>
            <div className={`flex items-center justify-between text-xs ${textMuted}`}>
              <span>
                {isEn
                  ? 'Click to manage SSH/RDP sessions'
                  : 'مدیریت مستقیم سرورهای لینوکس و ویندوز'}
              </span>
              {isTabAllowed('remote-servers', effectivePolicy, currentUser) && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('remote-windows')}
                    className="text-sky-500 hover:underline font-medium cursor-pointer"
                  >
                    Windows
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('remote-linux')}
                    className="text-emerald-500 hover:underline font-medium cursor-pointer"
                  >
                    Linux
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={chartItems}
            centerValue={s.total}
            centerLabelEn="Servers"
            centerLabelFa="کل سرورها"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={(item) => {
              if (!isTabAllowed('remote-servers', effectivePolicy, currentUser)) return;
              onNavigateTab(item.key === 'windows' ? 'remote-windows' : 'remote-linux');
            }}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={chartItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={(item) => {
              if (!isTabAllowed('remote-servers', effectivePolicy, currentUser)) return;
              onNavigateTab(item.key === 'windows' ? 'remote-windows' : 'remote-linux');
            }}
          />
        );
      }

      const q = serverFilterText.trim().toLowerCase();
      const filteredSrvs = s.servers.filter(
        (srv) => !q || srv.name.toLowerCase().includes(q) || srv.ip.toLowerCase().includes(q)
      );

      return (
        <div className="space-y-2.5">
          <input
            type="text"
            value={serverFilterText}
            onChange={(e) => setServerFilterText(e.target.value)}
            placeholder={isEn ? 'Search server name or IP...' : 'جستجوی نام یا IP سرور...'}
            className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
              isLightMode
                ? 'bg-slate-50 border-slate-300 text-slate-900'
                : 'bg-slate-950 border-slate-700 text-slate-100'
            }`}
          />
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Server' : 'سرور'}</th>
                    <th className="py-2 px-3 font-semibold">IP</th>
                    <th className="py-2 px-3 font-semibold">OS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredSrvs.slice(0, 25).map((srv) => (
                    <tr
                      key={srv.id}
                      onClick={() =>
                        isTabAllowed('remote-servers', effectivePolicy, currentUser) &&
                        onNavigateTab(srv.osType === 'windows' ? 'remote-windows' : 'remote-linux')
                      }
                      className={`cursor-pointer ${isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'}`}
                    >
                      <td className={`py-2 px-3 font-medium ${textPrimary}`}>{srv.name}</td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>{srv.ip}:{srv.port}</td>
                      <td className={`py-2 px-3 font-medium ${srv.osType === 'windows' ? 'text-sky-500' : 'text-emerald-500'}`}>
                        {srv.osType === 'windows' ? 'Windows' : 'Linux'}
                      </td>
                    </tr>
                  ))}
                  {filteredSrvs.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${textMuted}`}>
                        {isEn ? 'No servers found.' : 'سروری یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'ad_locked_users') {
      const ad = res.data as AdLockedUsersWidgetData;
      const healthyCount = Math.max(0, ad.enabledUsers - ad.enabledLockedCount - ad.imminentRiskCount);
      const donutItems: HomeChartDatum[] = [
        {
          key: 'locked',
          labelEn: 'Locked Out',
          labelFa: 'قفل‌شده',
          value: ad.lockedCount,
          color: '#DC2626',
        },
        {
          key: 'imminent',
          labelEn: 'Pre-Lockout Risk',
          labelFa: 'در آستانه قفل',
          value: ad.imminentRiskCount,
          color: '#D97706',
        },
        {
          key: 'healthy',
          labelEn: 'Normal Enabled',
          labelFa: 'سالم و فعال',
          value: healthyCount,
          color: '#16A34A',
        },
      ];

      const barItems: HomeChartDatum[] = [
        {
          key: 'locked',
          labelEn: 'Locked Accounts',
          labelFa: 'اکانت‌های قفل‌شده',
          value: ad.lockedCount,
          color: '#DC2626',
        },
        {
          key: 'imminent',
          labelEn: 'Imminent Risk',
          labelFa: 'در آستانه قفل',
          value: ad.imminentRiskCount,
          color: '#D97706',
        },
        ...ad.byDepartment.slice(0, 4).map((dept, i) => ({
          key: `dept-${i}`,
          labelEn: dept.department,
          labelFa: dept.department === 'Unassigned' ? 'بدون دپارتمان' : dept.department,
          value: dept.lockedCount,
          color: '#4F46E5',
        })),
      ];

      const canJumpInvestigator = Boolean(onInvestigateAdUser);
      const canJumpAudit = isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-rose-500 font-medium">
                  {isEn ? 'Locked Now' : 'قفل‌شده فعلی'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-rose-500">
                  {ad.lockedCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-amber-500 font-medium">
                  {isEn ? 'Imminent Risk' : 'آستانه قفل'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-amber-500">
                  {ad.imminentRiskCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn ? 'Enabled AD Users' : 'کاربران فعال AD'}
                </div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {ad.enabledUsers.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
            </div>
            <div className={`flex flex-wrap items-center justify-between gap-2 text-xs ${textMuted}`}>
              <span className="font-mono tabular-nums">
                {ad.domainName || ad.domainController} · {isEn ? 'Threshold:' : 'آستانه:'}{' '}
                {ad.lockoutThreshold ?? '—'}
              </span>
              {(canJumpInvestigator || canJumpAudit) && (
                <button
                  type="button"
                  onClick={() => {
                    if (ad.users[0] && onInvestigateAdUser) {
                      onInvestigateAdUser(ad.users[0].samAccountName);
                    } else if (canJumpAudit) {
                      onNavigateTab('helpdesk-ad-audit');
                    }
                  }}
                  className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-medium cursor-pointer"
                >
                  <span>{isEn ? 'Trace Lockouts (4740)' : 'ردیابی منشأ قفل (4740)'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            <HomeDonutChart
              items={donutItems}
              centerValue={ad.lockedCount}
              centerLabelEn="Locked"
              centerLabelFa="کاربر قفل"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={() => {
                if (ad.users[0] && onInvestigateAdUser) {
                  onInvestigateAdUser(ad.users[0].samAccountName);
                } else if (canJumpAudit) {
                  onNavigateTab('helpdesk-ad-audit');
                }
              }}
            />
            <div className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${isLightMode ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'}`}>
              <span>DC: {ad.domainController}</span>
              <span>
                {isEn ? 'Scanned:' : 'اسکن‌شده:'} {ad.totalUsersScanned.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </span>
            </div>
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={barItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={() => {
              if (canJumpAudit) onNavigateTab('helpdesk-ad-audit');
            }}
          />
        );
      }

      const q = (widgetSearchMap[w.instanceId] || '').trim().toLowerCase();
      const filteredLocked = ad.users.filter(
        (u) =>
          !q ||
          u.samAccountName.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          u.department.toLowerCase().includes(q) ||
          u.ouPath.toLowerCase().includes(q)
      );

      return (
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${
                isLightMode ? 'text-slate-400' : 'text-slate-500'
              }`}
            />
            <input
              type="text"
              value={widgetSearchMap[w.instanceId] || ''}
              onChange={(e) =>
                setWidgetSearchMap((prev) => ({ ...prev, [w.instanceId]: e.target.value }))
              }
              placeholder={isEn ? 'Search locked AD user or department...' : 'جستجوی کاربر قفل‌شده یا دپارتمان...'}
              className={`w-full ${isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-1.5 rounded-lg border text-xs outline-none ${
                isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-slate-950 border-slate-700 text-slate-100'
              }`}
            />
          </div>
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Department' : 'دپارتمان'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Bad Pwd' : 'تلاش ناموفق'}</th>
                    {canJumpInvestigator && (
                      <th className="py-2 px-3 font-semibold">{isEn ? 'Action' : 'ردیابی'}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredLocked.slice(0, 30).map((u) => (
                    <tr
                      key={u.samAccountName}
                      className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'}
                    >
                      <td className="py-2 px-3">
                        <div className={`font-medium ${textPrimary}`}>{u.displayName}</div>
                        <div className={`text-[11px] font-mono ${textMuted}`}>{u.samAccountName}</div>
                      </td>
                      <td className={`py-2 px-3 ${textMuted}`}>{u.department || '—'}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-rose-500 font-semibold">
                        {u.badPwdCount}
                      </td>
                      {canJumpInvestigator && (
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => onInvestigateAdUser?.(u.samAccountName)}
                            className="text-indigo-500 hover:underline font-medium cursor-pointer whitespace-nowrap"
                          >
                            {isEn ? 'Event 4740' : 'ردیابی ۴۷۴۰'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {filteredLocked.length === 0 && (
                    <tr>
                      <td
                        colSpan={canJumpInvestigator ? 4 : 3}
                        className={`py-6 text-center ${textMuted}`}
                      >
                        {ad.lockedCount === 0
                          ? isEn
                            ? 'No accounts are currently locked out in Active Directory.'
                            : 'هم‌اکنون هیچ کاربری در Active Directory قفل نیست.'
                          : isEn
                          ? 'No matching locked users.'
                          : 'کاربر قفل‌شده‌ای با این فیلتر یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'ad_password_expiring') {
      const exp = res.data as AdPasswordExpiringWidgetData;
      const activeWindow: 3 | 7 | 30 = w.expiryDays || 30;
      const canJumpAudit = isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);

      const filteredUsersByWindow = exp.users.filter((u) => u.daysRemaining <= activeWindow);
      const q = (widgetSearchMap[w.instanceId] || '').trim().toLowerCase();
      const filteredUsers = filteredUsersByWindow.filter(
        (u) =>
          !q ||
          u.samAccountName.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          u.department.toLowerCase().includes(q)
      );

      const cumulativeBarItems: HomeChartDatum[] = [
        {
          key: '3d',
          labelEn: '≤ 3 Days',
          labelFa: 'تا ۳ روز آینده',
          value: exp.within3DaysCount,
          color: '#DC2626',
        },
        {
          key: '7d',
          labelEn: '≤ 7 Days',
          labelFa: 'تا ۷ روز آینده',
          value: exp.within7DaysCount,
          color: '#D97706',
        },
        {
          key: '30d',
          labelEn: '≤ 30 Days',
          labelFa: 'تا ۳۰ روز آینده',
          value: exp.within30DaysCount,
          color: '#0891B2',
        },
      ];

      const exclusiveDonutItems: HomeChartDatum[] = [
        {
          key: '0_3',
          labelEn: '1–3 Days',
          labelFa: '۱ تا ۳ روز',
          value: exp.bucket0To3Count,
          color: '#DC2626',
        },
        {
          key: '4_7',
          labelEn: '4–7 Days',
          labelFa: '۴ تا ۷ روز',
          value: exp.bucket4To7Count,
          color: '#D97706',
        },
        {
          key: '8_30',
          labelEn: '8–30 Days',
          labelFa: '۸ تا ۳۰ روز',
          value: exp.bucket8To30Count,
          color: '#0891B2',
        },
      ];

      const windowPills = (
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1">
            {([3, 7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => handleUpdateWidget(w.instanceId, { expiryDays: days })}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono border cursor-pointer transition ${
                  activeWindow === days
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {isEn ? `≤ ${days}d` : `≤ ${days} روز`}
              </button>
            ))}
          </div>
          <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
            {exp.maxPwdAgeDays
              ? isEn
                ? `Policy: ${exp.maxPwdAgeDays}d`
                : `سیاست دامنه: ${exp.maxPwdAgeDays} روز`
              : exp.domainName}
          </span>
        </div>
      );

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => handleUpdateWidget(w.instanceId, { expiryDays: 3, chartMode: 'table' })}
                className={`rounded-lg border p-3 text-start cursor-pointer transition ${subSurfaceBg} hover:border-rose-500/50`}
              >
                <div className="text-[11px] text-rose-500 font-medium">
                  {isEn ? 'Within 3 Days' : 'در ۳ روز آینده'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-rose-500">
                  {exp.within3DaysCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleUpdateWidget(w.instanceId, { expiryDays: 7, chartMode: 'table' })}
                className={`rounded-lg border p-3 text-start cursor-pointer transition ${subSurfaceBg} hover:border-amber-500/50`}
              >
                <div className="text-[11px] text-amber-500 font-medium">
                  {isEn ? 'Within 7 Days' : 'در ۷ روز آینده'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-amber-500">
                  {exp.within7DaysCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleUpdateWidget(w.instanceId, { expiryDays: 30, chartMode: 'table' })}
                className={`rounded-lg border p-3 text-start cursor-pointer transition ${subSurfaceBg} hover:border-cyan-500/50`}
              >
                <div className="text-[11px] text-cyan-500 font-medium">
                  {isEn ? 'Within 30 Days' : 'در ۳۰ روز آینده'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-cyan-500">
                  {exp.within30DaysCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </button>
            </div>
            <div className={`flex flex-wrap items-center justify-between gap-2 text-xs ${textMuted}`}>
              <span className="font-mono tabular-nums">
                {exp.domainName} · {isEn ? 'Click tile to view list' : 'برای مشاهده لیست روی کارت کلیک کنید'}
              </span>
              {canJumpAudit && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('helpdesk-ad-audit')}
                  className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-medium cursor-pointer"
                >
                  <span>{isEn ? 'Open AD Audit' : 'ممیزی کامل AD'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-3">
            {windowPills}
            <HomeBarChart
              items={cumulativeBarItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={(item) => {
                const win = item.key === '3d' ? 3 : item.key === '7d' ? 7 : 30;
                handleUpdateWidget(w.instanceId, { expiryDays: win, chartMode: 'table' });
              }}
            />
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            {windowPills}
            <HomeDonutChart
              items={exclusiveDonutItems}
              centerValue={exp.within30DaysCount}
              centerLabelEn="≤ 30 Days"
              centerLabelFa="تا ۳۰ روز"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={(item) => {
                const win = item.key === '0_3' ? 3 : item.key === '4_7' ? 7 : 30;
                handleUpdateWidget(w.instanceId, { expiryDays: win, chartMode: 'table' });
              }}
            />
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          {windowPills}
          <div className="relative">
            <Search
              className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${
                isLightMode ? 'text-slate-400' : 'text-slate-500'
              }`}
            />
            <input
              type="text"
              value={widgetSearchMap[w.instanceId] || ''}
              onChange={(e) =>
                setWidgetSearchMap((prev) => ({ ...prev, [w.instanceId]: e.target.value }))
              }
              placeholder={isEn ? 'Search user or department...' : 'جستجوی نام کاربر یا دپارتمان...'}
              className={`w-full ${isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-1.5 rounded-lg border text-xs outline-none ${
                isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-slate-950 border-slate-700 text-slate-100'
              }`}
            />
          </div>
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Department' : 'دپارتمان'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Expires In' : 'مانده تا انقضا'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredUsers.slice(0, 40).map((u) => (
                    <tr
                      key={u.samAccountName}
                      onClick={() => onInvestigateAdUser && onInvestigateAdUser(u.samAccountName)}
                      className={`${onInvestigateAdUser ? 'cursor-pointer' : ''} ${
                        isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className={`font-medium ${textPrimary}`}>{u.displayName}</div>
                        <div className={`text-[11px] font-mono ${textMuted}`}>{u.samAccountName}</div>
                      </td>
                      <td className={`py-2 px-3 ${textMuted}`}>{u.department || '—'}</td>
                      <td className="py-2 px-3 font-mono tabular-nums font-semibold">
                        <span
                          className={
                            u.daysRemaining <= 3
                              ? 'text-rose-500'
                              : u.daysRemaining <= 7
                              ? 'text-amber-500'
                              : 'text-cyan-500'
                          }
                        >
                          {u.daysRemaining} {isEn ? 'days' : 'روز'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${textMuted}`}>
                        {isEn
                          ? `No active user passwords expiring within ${activeWindow} days.`
                          : `هیچ رمز عبوری ظرف ${activeWindow} روز آینده منقضی نمی‌شود.`}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'ad_password_expired') {
      const ed = res.data as AdPasswordExpiredWidgetData;
      const canJumpAudit = isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);

      const chartItems: HomeChartDatum[] = [
        {
          key: 'aged_out',
          labelEn: 'Aged Out (Policy)',
          labelFa: 'انقضای دوره زمانی',
          value: ed.agedOutCount,
          color: '#DC2626',
        },
        {
          key: 'must_change',
          labelEn: 'Must Change Next Logon',
          labelFa: 'تغییر اجباری در ورود بعدی',
          value: ed.mustChangeAtNextLogonCount,
          color: '#D97706',
        },
      ];

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-rose-500 font-medium">
                  {isEn ? 'Expired Total' : 'کل منقضی‌شده'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-rose-500">
                  {ed.totalExpired.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn ? 'Aged Out' : 'گذشت مهلت'}
                </div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {ed.agedOutCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-amber-500 font-medium">
                  {isEn ? 'Force Change' : 'تغییر اجباری'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-amber-500">
                  {ed.mustChangeAtNextLogonCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
            </div>
            <div className={`flex flex-wrap items-center justify-between gap-2 text-xs ${textMuted}`}>
              <span className="font-mono tabular-nums">
                {isEn ? 'Human:' : 'کاربری:'} {ed.humanCount} · {isEn ? 'Service:' : 'سرویس:'} {ed.serviceCount}
              </span>
              {canJumpAudit && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('helpdesk-ad-audit')}
                  className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-medium cursor-pointer"
                >
                  <span>{isEn ? 'Open AD Audit' : 'ممیزی کامل AD'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={chartItems}
            centerValue={ed.totalExpired}
            centerLabelEn="Expired"
            centerLabelFa="رمز منقضی"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={() => {
              if (canJumpAudit) onNavigateTab('helpdesk-ad-audit');
            }}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={[
              ...chartItems,
              {
                key: 'human',
                labelEn: 'Human Accounts',
                labelFa: 'حساب‌های کاربری',
                value: ed.humanCount,
                color: '#4F46E5',
              },
              {
                key: 'service',
                labelEn: 'Service Accounts',
                labelFa: 'حساب‌های سرویسی',
                value: ed.serviceCount,
                color: '#0891B2',
              },
            ]}
            isLightMode={isLightMode}
            isEn={isEn}
          />
        );
      }

      const q = (widgetSearchMap[w.instanceId] || '').trim().toLowerCase();
      const filteredExpired = ed.users.filter(
        (u) =>
          !q ||
          u.samAccountName.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          u.department.toLowerCase().includes(q) ||
          u.ouPath.toLowerCase().includes(q)
      );

      return (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            <span className={textMuted}>
              {isEn
                ? `${ed.totalExpired} active account(s) with expired password`
                : `${ed.totalExpired} کاربر فعال با رمز منقضی‌شده`}
            </span>
            {canJumpAudit && (
              <button
                type="button"
                onClick={() => onNavigateTab('helpdesk-ad-audit')}
                className="text-indigo-500 hover:underline font-sans font-medium cursor-pointer"
              >
                {isEn ? 'Full AD Audit' : 'ممیزی کامل AD'}
              </button>
            )}
          </div>
          <div className="relative">
            <Search
              className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${
                isLightMode ? 'text-slate-400' : 'text-slate-500'
              }`}
            />
            <input
              type="text"
              value={widgetSearchMap[w.instanceId] || ''}
              onChange={(e) =>
                setWidgetSearchMap((prev) => ({ ...prev, [w.instanceId]: e.target.value }))
              }
              placeholder={isEn ? 'Search user, OU, or department...' : 'جستجوی کاربر، OU یا دپارتمان...'}
              className={`w-full ${isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-1.5 rounded-lg border text-xs outline-none ${
                isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-slate-950 border-slate-700 text-slate-100'
              }`}
            />
          </div>
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Department' : 'دپارتمان'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Status / Age' : 'وضعیت انقضا'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredExpired.slice(0, 50).map((u) => (
                    <tr
                      key={u.samAccountName}
                      onClick={() => onInvestigateAdUser && onInvestigateAdUser(u.samAccountName)}
                      className={`${onInvestigateAdUser ? 'cursor-pointer' : ''} ${
                        isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className={`font-medium ${textPrimary}`}>{u.displayName}</div>
                        <div className={`text-[11px] font-mono ${textMuted}`}>{u.samAccountName}</div>
                      </td>
                      <td className={`py-2 px-3 ${textMuted}`}>{u.department || '—'}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`text-[11px] font-medium ${
                            u.reasonType === 'aged_out' ? 'text-rose-500' : 'text-amber-500'
                          }`}
                        >
                          {u.reasonType === 'must_change_next_logon'
                            ? isEn
                              ? 'Must change at logon'
                              : 'تغییر اجباری در ورود'
                            : u.expiredDaysAgo !== null
                            ? isEn
                              ? `Expired ${u.expiredDaysAgo}d ago`
                              : `${u.expiredDaysAgo} روز پیش منقضی`
                            : isEn
                            ? 'Expired'
                            : 'منقضی‌شده'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredExpired.length === 0 && (
                    <tr>
                      <td colSpan={3} className={`py-6 text-center ${textMuted}`}>
                        {ed.totalExpired === 0
                          ? isEn
                            ? 'No enabled users currently have an expired password.'
                            : 'هیچ کاربر فعالی با رمز عبور منقضی‌شده وجود ندارد.'
                          : isEn
                          ? 'No matching users.'
                          : 'کاربری با این عبارت یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'fortigate_ports') {
      const fg = res.data as FortigatePortsWidgetData;
      const canJumpFg = isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser);
      const hasRate = fg.totalRxMbps !== null || fg.totalTxMbps !== null;
      const palette = ['#4F46E5', '#0891B2', '#16A34A', '#D97706', '#DC2626', '#7C3AED'];

      const barItems: HomeChartDatum[] = fg.interfaces.slice(0, 10).map((iface, i) => ({
        key: iface.name,
        labelEn: `${iface.name}${iface.status === 'down' ? ' (DOWN)' : ''}`,
        labelFa: `${iface.name}${iface.status === 'down' ? ' (قطع)' : ''}`,
        value: hasRate
          ? Number((iface.totalMbps ?? 0).toFixed(2))
          : Math.round((iface.totalBytes / 1048576) * 10) / 10,
        color: iface.status === 'down' ? '#DC2626' : palette[i % palette.length],
      }));

      const donutItems: HomeChartDatum[] = hasRate
        ? fg.interfaces.slice(0, 6).map((iface, i) => ({
            key: iface.name,
            labelEn: iface.name,
            labelFa: iface.name,
            value: Number((iface.totalMbps ?? 0).toFixed(2)),
            color: palette[i % palette.length],
          }))
        : [
            {
              key: 'up',
              labelEn: 'Links Up',
              labelFa: 'پورت‌های متصل (Up)',
              value: fg.upCount,
              color: '#16A34A',
            },
            {
              key: 'down',
              labelEn: 'Links Down',
              labelFa: 'پورت‌های قطع (Down)',
              value: fg.downCount,
              color: '#DC2626',
            },
          ];

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-emerald-500 font-medium">
                  {isEn ? 'Links Up' : 'پورت‌های فعال'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-emerald-500">
                  {fg.upCount}/{fg.monitoredCount}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>Rx {hasRate ? '(Mbps)' : '(GB)'}</div>
                <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {hasRate
                    ? (fg.totalRxMbps ?? 0).toFixed(2)
                    : (
                        fg.interfaces.reduce((a, b) => a + b.rxBytes, 0) /
                        1024 ** 3
                      ).toFixed(2)}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>Tx {hasRate ? '(Mbps)' : '(GB)'}</div>
                <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {hasRate
                    ? (fg.totalTxMbps ?? 0).toFixed(2)
                    : (
                        fg.interfaces.reduce((a, b) => a + b.txBytes, 0) /
                        1024 ** 3
                      ).toFixed(2)}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {fg.interfaces.slice(0, 8).map((iface) => (
                <span
                  key={iface.name}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums ${
                    iface.status === 'up'
                      ? isLightMode
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : isLightMode
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {iface.name} · {iface.totalMbps !== null ? `${iface.totalMbps}M` : iface.status.toUpperCase()}
                </span>
              ))}
            </div>
            <div className={`flex flex-wrap items-center justify-between gap-2 text-xs ${textMuted}`}>
              <span className="font-mono tabular-nums">
                {fg.hostname} ({fg.connectorName})
              </span>
              {canJumpFg && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('helpdesk-fortigate-monitor')}
                  className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-medium cursor-pointer"
                >
                  <span>{isEn ? 'Live Monitor' : 'مانیتور کامل فورتی'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            <HomeDonutChart
              items={donutItems}
              centerValue={
                hasRate
                  ? `${((fg.totalRxMbps ?? 0) + (fg.totalTxMbps ?? 0)).toFixed(1)}`
                  : `${fg.upCount}/${fg.monitoredCount}`
              }
              centerLabelEn={hasRate ? 'Mbps Total' : 'Links Up'}
              centerLabelFa={hasRate ? 'مگابیت/ثانیه' : 'پورت متصل'}
              unitLabel={hasRate ? 'Mbps' : ''}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${isLightMode ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'}`}>
              <span>{fg.hostname}</span>
              <span>
                {fg.selectedInterfaces.length > 0
                  ? `${fg.selectedInterfaces.length} ${isEn ? 'selected' : 'انتخابی'}`
                  : `${fg.monitoredCount}/${fg.totalInterfacesCount} ${isEn ? 'ports' : 'پورت'}`}
              </span>
            </div>
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-2.5">
            <div className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${textMuted}`}>
              <span>{fg.hostname}</span>
              <span>
                {hasRate
                  ? isEn
                    ? 'Unit: Live Mbps'
                    : 'واحد: پهنای باند لحظه‌ای (Mbps)'
                  : isEn
                  ? 'Unit: Transferred MB (refresh for live Mbps)'
                  : 'واحد: حجم تبادل (MB)'}
              </span>
            </div>
            <HomeBarChart
              items={barItems}
              unitLabel={hasRate ? ' Mbps' : ' MB'}
              isLightMode={isLightMode}
              isEn={isEn}
            />
          </div>
        );
      }

      const q = (widgetSearchMap[w.instanceId] || '').trim().toLowerCase();
      const filteredPorts = fg.interfaces.filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.alias.toLowerCase().includes(q) ||
          p.ip.toLowerCase().includes(q)
      );

      return (
        <div className="space-y-2.5">
          <input
            type="text"
            value={widgetSearchMap[w.instanceId] || ''}
            onChange={(e) =>
              setWidgetSearchMap((prev) => ({ ...prev, [w.instanceId]: e.target.value }))
            }
            placeholder={isEn ? 'Search port name, alias, or IP...' : 'جستجوی پورت، نام مستعار یا IP...'}
            className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
              isLightMode ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-slate-100'
            }`}
          />
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Port' : 'پورت'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Link' : 'لینک'}</th>
                    <th className="py-2 px-3 font-semibold">Rx / Tx</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Volume' : 'حجم'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredPorts.map((p) => (
                    <tr key={p.name} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'}>
                      <td className="py-2 px-3">
                        <div className={`font-mono font-semibold ${textPrimary}`}>{p.name}</div>
                        {p.alias && <div className={`text-[11px] ${textMuted}`}>{p.alias}</div>}
                      </td>
                      <td className="py-2 px-3">
                        <span className={`font-semibold ${p.status === 'up' ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {p.status === 'up' ? (isEn ? 'UP' : 'متصل') : isEn ? 'DOWN' : 'قطع'}
                        </span>
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>
                        {p.rxMbps !== null || p.txMbps !== null
                          ? `${p.rxMbps ?? 0} / ${p.txMbps ?? 0} Mbps`
                          : '—'}
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textPrimary}`}>
                        {formatBytesCompact(p.totalBytes)}
                      </td>
                    </tr>
                  ))}
                  {filteredPorts.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${textMuted}`}>
                        {isEn ? 'No ports match filter.' : 'پورتی یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'fortigate_auth_users') {
      const au = res.data as FortigateAuthUsersWidgetData;
      const canJumpFg = isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser);
      const palette = ['#4F46E5', '#0891B2', '#16A34A', '#D97706', '#7C3AED'];

      const methodItems: HomeChartDatum[] =
        au.byMethod.length > 0
          ? au.byMethod.map((m, i) => ({
              key: m.method,
              labelEn: m.method,
              labelFa: m.method,
              value: m.count,
              color: palette[i % palette.length],
            }))
          : [
              {
                key: 'fw',
                labelEn: 'Firewall Auth',
                labelFa: 'احراز فایروال',
                value: au.firewallAuthCount,
                color: '#4F46E5',
              },
              {
                key: 'fsso',
                labelEn: 'FSSO',
                labelFa: 'FSSO دایرکتوری',
                value: au.fssoCount,
                color: '#0891B2',
              },
            ];

      const groupItems: HomeChartDatum[] =
        au.byGroup.length > 0
          ? au.byGroup.slice(0, 7).map((g, i) => ({
              key: g.group,
              labelEn: g.group,
              labelFa: g.group === 'Ungrouped' ? 'بدون گروه' : g.group,
              value: g.count,
              color: palette[i % palette.length],
            }))
          : methodItems;

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn ? 'Total Authenticated' : 'کل کاربران فعال'}
                </div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {au.totalAuthenticated.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-indigo-500 font-medium">Firewall Auth</div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-indigo-500">
                  {au.firewallAuthCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-cyan-500 font-medium">FSSO</div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-cyan-500">
                  {au.fssoCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
            </div>
            <div className={`flex items-center justify-between text-xs ${textMuted}`}>
              <span className="font-mono">{au.hostname}</span>
              {canJumpFg && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('helpdesk-fortigate-monitor')}
                  className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-medium cursor-pointer"
                >
                  <span>{isEn ? 'Open FortiGate Monitor' : 'مانیتور کامل FortiGate'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={methodItems}
            centerValue={au.totalAuthenticated}
            centerLabelEn="Authenticated"
            centerLabelFa="کاربر متصل"
            isLightMode={isLightMode}
            isEn={isEn}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return <HomeBarChart items={groupItems} isLightMode={isLightMode} isEn={isEn} />;
      }

      const q = (widgetSearchMap[w.instanceId] || '').trim().toLowerCase();
      const filteredUsers = au.users.filter(
        (u) =>
          !q ||
          u.username.toLowerCase().includes(q) ||
          u.ipAddress.toLowerCase().includes(q) ||
          u.groups.some((g) => g.toLowerCase().includes(q))
      );

      return (
        <div className="space-y-2.5">
          <input
            type="text"
            value={widgetSearchMap[w.instanceId] || ''}
            onChange={(e) =>
              setWidgetSearchMap((prev) => ({ ...prev, [w.instanceId]: e.target.value }))
            }
            placeholder={isEn ? 'Search user, IP, or group...' : 'جستجوی کاربر، IP یا گروه...'}
            className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
              isLightMode ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-slate-100'
            }`}
          />
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-2 px-3 font-semibold">IP</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Method' : 'روش'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Group' : 'گروه'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredUsers.slice(0, 40).map((u) => (
                    <tr key={u.key} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'}>
                      <td className={`py-2 px-3 font-medium ${textPrimary}`}>{u.username}</td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>{u.ipAddress || '—'}</td>
                      <td className={`py-2 px-3 ${textMuted}`}>{u.method || '—'}</td>
                      <td className={`py-2 px-3 ${textMuted}`}>{u.groups[0] || '—'}</td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${textMuted}`}>
                        {isEn ? 'No authenticated users found.' : 'کاربر احرازهویت‌شده‌ای یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'forticlient_vpn_users') {
      const vpn = res.data as ForticlientVpnUsersWidgetData;
      const canJumpFg = isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser);
      const donutItems: HomeChartDatum[] = [
        {
          key: 'ssl',
          labelEn: 'SSL-VPN (FortiClient)',
          labelFa: 'تونل SSL-VPN',
          value: vpn.sslVpnUsers,
          color: '#0891B2',
        },
        {
          key: 'ipsec',
          labelEn: 'IPsec VPN',
          labelFa: 'تونل IPsec',
          value: vpn.ipsecVpnUsers,
          color: '#4F46E5',
        },
      ];

      const barItems: HomeChartDatum[] = [
        ...donutItems,
        ...vpn.byGroup.slice(0, 4).map((g) => ({
          key: `g-${g.group}`,
          labelEn: g.group,
          labelFa: g.group === 'Default' ? 'پیش‌فرض' : g.group,
          value: g.count,
          color: '#16A34A',
        })),
      ];

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn ? 'Total VPN Connected' : 'کل متصلین VPN'}
                </div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {vpn.totalVpnUsers.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-cyan-500 font-medium">SSL-VPN</div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-cyan-500">
                  {vpn.sslVpnUsers.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-indigo-500 font-medium">IPsec</div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-indigo-500">
                  {vpn.ipsecVpnUsers.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
            </div>
            <div className={`flex items-center justify-between text-xs ${textMuted}`}>
              <span className="font-mono">{vpn.hostname}</span>
              {canJumpFg && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('helpdesk-fortigate-monitor')}
                  className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-medium cursor-pointer"
                >
                  <span>{isEn ? 'Inspect Tunnels' : 'مدیریت تونل‌ها'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={donutItems}
            centerValue={vpn.totalVpnUsers}
            centerLabelEn="VPN Active"
            centerLabelFa="کاربر VPN"
            isLightMode={isLightMode}
            isEn={isEn}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return <HomeBarChart items={barItems} isLightMode={isLightMode} isEn={isEn} />;
      }

      const q = (widgetSearchMap[w.instanceId] || '').trim().toLowerCase();
      const filteredVpn = vpn.users.filter(
        (u) =>
          !q ||
          u.username.toLowerCase().includes(q) ||
          u.assignedTunnelIp.toLowerCase().includes(q) ||
          u.remotePublicIp.toLowerCase().includes(q) ||
          u.userGroup.toLowerCase().includes(q)
      );

      return (
        <div className="space-y-2.5">
          <input
            type="text"
            value={widgetSearchMap[w.instanceId] || ''}
            onChange={(e) =>
              setWidgetSearchMap((prev) => ({ ...prev, [w.instanceId]: e.target.value }))
            }
            placeholder={isEn ? 'Search VPN user, tunnel IP, or public IP...' : 'جستجوی کاربر، IP تونل یا IP عمومی...'}
            className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
              isLightMode ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-slate-100'
            }`}
          />
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Tunnel IP' : 'آی‌پی تونل'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Duration' : 'مدت اتصال'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Volume' : 'حجم'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredVpn.slice(0, 40).map((u) => (
                    <tr key={u.key} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'}>
                      <td className="py-2 px-3">
                        <div className={`font-medium ${textPrimary}`}>{u.username}</div>
                        <div className={`text-[11px] ${textMuted}`}>{u.vpnType}</div>
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>
                        <div>{u.assignedTunnelIp || '—'}</div>
                        {u.remotePublicIp && <div className="text-[10px]">{u.remotePublicIp}</div>}
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textPrimary}`}>
                        {formatDurationCompact(u.durationSec, isEn)}
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>
                        {formatBytesCompact(u.totalBytes)}
                      </td>
                    </tr>
                  ))}
                  {filteredVpn.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${textMuted}`}>
                        {isEn ? 'No connected FortiClient VPN users.' : 'کاربر متصلی در VPN یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'forticlient_top_durations') {
      const td = res.data as ForticlientTopDurationsWidgetData;
      const palette = ['#DC2626', '#D97706', '#4F46E5', '#0891B2', '#16A34A', '#7C3AED'];

      const barItems: HomeChartDatum[] = td.users.map((u, i) => ({
        key: u.key,
        labelEn: `${u.username} (${formatDurationCompact(u.durationSec, true)})`,
        labelFa: `${u.username} (${formatDurationCompact(u.durationSec, false)})`,
        value: u.durationSec ? Math.max(1, Math.round(u.durationSec / 60)) : 0,
        color: palette[i % palette.length],
      }));

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn ? 'Active Sessions' : 'نشست‌های فعال'}
                </div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {td.totalActiveVpnUsers.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-rose-500 font-medium">
                  {isEn ? 'Longest Session' : 'طولانی‌ترین اتصال'}
                </div>
                <div className="text-lg font-bold font-mono tabular-nums mt-1 text-rose-500">
                  {formatDurationCompact(td.longestDurationSec, isEn)}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn ? 'Average Time' : 'میانگین زمان'}
                </div>
                <div className={`text-lg font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {formatDurationCompact(td.averageDurationSec, isEn)}
                </div>
              </div>
            </div>
            {td.users.length > 0 && (
              <div className={`rounded-lg border divide-y divide-slate-200 dark:divide-slate-800 ${subSurfaceBg}`}>
                {td.users.slice(0, 3).map((u, idx) => (
                  <div key={u.key} className="px-3 py-2 flex items-center justify-between text-xs">
                    <span className={`font-medium ${textPrimary}`}>
                      #{idx + 1} {u.username}
                    </span>
                    <span className="font-mono tabular-nums text-amber-500 font-semibold">
                      {formatDurationCompact(u.durationSec, isEn)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={barItems.slice(0, 6)}
            centerValue={formatDurationCompact(td.longestDurationSec, isEn)}
            centerLabelEn="Longest"
            centerLabelFa="طولانی‌ترین"
            unitLabel={isEn ? 'min' : 'دقیقه'}
            isLightMode={isLightMode}
            isEn={isEn}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-2.5">
            <div className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${textMuted}`}>
              <span>{td.hostname}</span>
              <span>{isEn ? 'Duration (minutes)' : 'مدت اتصال (دقیقه)'}</span>
            </div>
            <HomeBarChart
              items={barItems}
              unitLabel={isEn ? 'm' : ' دقیقه'}
              isLightMode={isLightMode}
              isEn={isEn}
            />
          </div>
        );
      }

      const q = (widgetSearchMap[w.instanceId] || '').trim().toLowerCase();
      const filteredDur = td.users.filter(
        (u) => !q || u.username.toLowerCase().includes(q) || u.userGroup.toLowerCase().includes(q)
      );

      return (
        <div className="space-y-2.5">
          <input
            type="text"
            value={widgetSearchMap[w.instanceId] || ''}
            onChange={(e) =>
              setWidgetSearchMap((prev) => ({ ...prev, [w.instanceId]: e.target.value }))
            }
            placeholder={isEn ? 'Search user or group...' : 'جستجوی نام کاربر یا گروه...'}
            className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
              isLightMode ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-slate-100'
            }`}
          />
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">#</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Duration' : 'مدت اتصال'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Volume' : 'حجم'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredDur.map((u, idx) => (
                    <tr key={u.key} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'}>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>{idx + 1}</td>
                      <td className="py-2 px-3">
                        <div className={`font-medium ${textPrimary}`}>{u.username}</div>
                        <div className={`text-[11px] ${textMuted}`}>{u.userGroup || u.vpnType}</div>
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums font-semibold text-amber-500">
                        {formatDurationCompact(u.durationSec, isEn)}
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>
                        {formatBytesCompact(u.totalBytes)}
                      </td>
                    </tr>
                  ))}
                  {filteredDur.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${textMuted}`}>
                        {isEn ? 'No active FortiClient VPN sessions.' : 'هیچ نشست فعال FortiClient وجود ندارد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'fortigate_top_bandwidth') {
      const bw = res.data as FortigateTopBandwidthWidgetData;
      const palette = ['#4F46E5', '#0891B2', '#DC2626', '#D97706', '#16A34A', '#7C3AED'];

      const barItems: HomeChartDatum[] = bw.users.map((u, i) => ({
        key: u.key,
        labelEn: `${u.username} (${formatBytesCompact(u.totalBytes)})`,
        labelFa: `${u.username} (${formatBytesCompact(u.totalBytes)})`,
        value: Math.round((u.totalBytes / 1048576) * 10) / 10,
        color: palette[i % palette.length],
      }));

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn ? `Top ${bw.topLimit} Volume` : `حجم ${bw.topLimit} کاربر برتر`}
                </div>
                <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {formatBytesCompact(bw.totalTopBytes)}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className="text-[11px] text-cyan-500 font-medium">
                  {isEn ? 'Live Rate' : 'سرعت لحظه‌ای'}
                </div>
                <div className="text-xl font-bold font-mono tabular-nums mt-1 text-cyan-500">
                  {bw.totalTopMbps !== null ? `${bw.totalTopMbps} Mbps` : '—'}
                </div>
              </div>
              <div className={`rounded-lg border p-3 ${subSurfaceBg}`}>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn ? 'Tracked Users' : 'کاربران رصدشده'}
                </div>
                <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                  {bw.totalTrackedUsers.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
              </div>
            </div>
            {bw.users.length > 0 && (
              <div className={`rounded-lg border divide-y divide-slate-200 dark:divide-slate-800 ${subSurfaceBg}`}>
                {bw.users.slice(0, 3).map((u, idx) => (
                  <div key={u.key} className="px-3 py-2 flex items-center justify-between text-xs">
                    <span className={`font-medium ${textPrimary}`}>
                      #{idx + 1} {u.username}
                    </span>
                    <span className="font-mono tabular-nums text-indigo-500 font-semibold">
                      {formatBytesCompact(u.totalBytes)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={barItems.slice(0, 6)}
            centerValue={formatBytesCompact(bw.totalTopBytes)}
            centerLabelEn="Top Traffic"
            centerLabelFa="مجموع ترافیک"
            unitLabel="MB"
            isLightMode={isLightMode}
            isEn={isEn}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-2.5">
            <div className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${textMuted}`}>
              <span>{bw.hostname}</span>
              <span>{isEn ? 'Total Traffic (MB)' : 'حجم ترافیک (MB)'}</span>
            </div>
            <HomeBarChart items={barItems} unitLabel=" MB" isLightMode={isLightMode} isEn={isEn} />
          </div>
        );
      }

      const q = (widgetSearchMap[w.instanceId] || '').trim().toLowerCase();
      const filteredBw = bw.users.filter(
        (u) =>
          !q ||
          u.username.toLowerCase().includes(q) ||
          u.primaryIp.toLowerCase().includes(q) ||
          u.groups.some((g) => g.toLowerCase().includes(q))
      );

      return (
        <div className="space-y-2.5">
          <input
            type="text"
            value={widgetSearchMap[w.instanceId] || ''}
            onChange={(e) =>
              setWidgetSearchMap((prev) => ({ ...prev, [w.instanceId]: e.target.value }))
            }
            placeholder={isEn ? 'Search user or IP...' : 'جستجوی کاربر یا IP...'}
            className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
              isLightMode ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-slate-100'
            }`}
          />
          <div className={`rounded-lg border overflow-hidden ${subSurfaceBg}`}>
            <div className="max-h-56 overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b text-start ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-2 px-3 font-semibold">Rx / Tx</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Rate' : 'نرخ لحظه‌ای'}</th>
                    <th className="py-2 px-3 font-semibold">{isEn ? 'Total' : 'مجموع'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredBw.map((u) => (
                    <tr key={u.key} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'}>
                      <td className="py-2 px-3">
                        <div className={`font-medium ${textPrimary}`}>{u.username}</div>
                        <div className={`text-[11px] font-mono ${textMuted}`}>{u.primaryIp || '—'}</div>
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>
                        {formatBytesCompact(u.rxBytes)} / {formatBytesCompact(u.txBytes)}
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums ${textMuted}`}>
                        {u.totalMbps !== null ? `${u.totalMbps} Mbps` : '—'}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums font-semibold text-indigo-500">
                        {formatBytesCompact(u.totalBytes)}
                      </td>
                    </tr>
                  ))}
                  {filteredBw.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center ${textMuted}`}>
                        {isEn ? 'No bandwidth data available.' : 'اطلاعات مصرف پهنای باندی ثبت نشده است.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div dir={isEn ? 'ltr' : 'rtl'} className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5 pb-10">
      {/* Workspace Header */}
      <div className={`rounded-xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${surfaceBg}`}>
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500 shrink-0">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${textPrimary}`}>
              {isEn ? `Home Dashboard — ${greetingName}` : `داشبورد خانه — ${greetingName}`}
            </h1>
            <FieldInfoTooltip
              isLightMode={isLightMode}
              isEn={isEn}
              title={isEn ? 'Per-User Customizable Dashboard' : 'داشبورد شخصی‌سازی‌شده کاربر'}
              infoWhatEn="Your personal operational landing workspace stored specifically for your user account in PostgreSQL."
              infoWhatFa="صفحه اصلی اختصاصی شما که چیدمان، نوع نمودارها و ویجت‌های انتخابی آن منحصراً برای اکانت شما در PostgreSQL ذخیره می‌شود."
              infoWhyEn="Lets each engineer or helpdesk operator monitor only the infrastructure, AD, and firewall metrics relevant to their role."
              infoWhyFa="هر کاربر با حساب کاربری خود می‌تواند ویجت‌ها و نوع نمایش (عددی/میله‌ای/دایره‌ای) دلخواهش را تنظیم و از هر سیستمی مشاهده کند."
              infoExampleEn="Click Add Widget to select metrics, then toggle between Bar, Donut, Numeric KPI, or Table."
              infoExampleFa="دکمه افزودن ویجت را بزنید و پس از اضافه کردن ویجت، بین حالت عددی، میله‌ای و دایره‌ای جابجا شوید."
            />
          </div>
          <div className={`text-xs flex flex-wrap items-center gap-2 ${textMuted}`}>
            <span>
              {isEn ? 'Synced per user in PostgreSQL' : 'ذخیره‌سازی اختصاصی هر کاربر در PostgreSQL'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {isEn ? 'Last update:' : 'آخرین بروزرسانی:'} {formatDisplayTimestamp(lastCollectedAt, isEn)}
            </span>
            {savingLayout && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-indigo-500 font-medium">
                  <Save className="w-3 h-3" />
                  {isEn ? 'Saving layout...' : 'در حال ذخیره چیدمان...'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {layout && (
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${
                isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-700'
                  : 'bg-slate-950 border-slate-700 text-slate-300'
              }`}
              title={isEn ? 'Auto-refresh interval saved in PostgreSQL' : 'بازه بروزرسانی خودکار ذخیره‌شده در PostgreSQL'}
            >
              <Timer className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
              <select
                value={layout.autoRefreshSeconds}
                onChange={(e) => handleAutoRefreshChange(Number(e.target.value))}
                className="bg-transparent outline-none text-xs font-mono cursor-pointer"
              >
                <option value={0} className="text-slate-900">
                  {isEn ? 'Auto: Off' : 'خودکار: خاموش'}
                </option>
                <option value={15} className="text-slate-900">
                  15s
                </option>
                <option value={30} className="text-slate-900">
                  30s
                </option>
                <option value={60} className="text-slate-900">
                  60s
                </option>
                <option value={120} className="text-slate-900">
                  2m
                </option>
                <option value={300} className="text-slate-900">
                  5m
                </option>
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={handleOpenCatalog}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add Widget' : 'افزودن ویجت'}</span>
          </button>

          <button
            type="button"
            onClick={() => layout && void loadTelemetry(layout.widgets)}
            disabled={loadingTelemetry || loadingLayout}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
              isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingTelemetry ? 'animate-spin text-indigo-400' : ''}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>

          {layout && layout.widgets.length > 0 && (
            <button
              type="button"
              onClick={() =>
                exportHomeDashboardHtmlReport({
                  isEn,
                  greetingName,
                  lastCollectedAt,
                  layout,
                  telemetry,
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
              title={isEn ? 'Download HTML / Print PDF summary' : 'خروجی HTML / چاپ PDF داشبورد'}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export Report' : 'خروجی گزارش'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsEditMode((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
              isEditMode
                ? 'bg-cyan-600 border-cyan-600 text-white'
                : isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{isEditMode ? (isEn ? 'Done Editing' : 'پایان چیدمان') : (isEn ? 'Customize Layout' : 'چیدمان و ویرایش')}</span>
          </button>

          {isEditMode && (
            <button
              type="button"
              onClick={handleResetLayout}
              disabled={savingLayout}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                isLightMode
                  ? 'bg-white border-rose-200 text-rose-700 hover:bg-rose-50'
                  : 'bg-slate-800 border-rose-500/30 text-rose-300 hover:bg-rose-500/15'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isEn ? 'Reset Default' : 'بازنشانی پیش‌فرض'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-2 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
          }`}
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            {isEn ? 'Dismiss' : 'بستن'}
          </button>
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {loadingLayout ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className={`rounded-xl border p-5 h-56 animate-pulse ${surfaceBg}`}
            />
          ))}
        </div>
      ) : !layout || layout.widgets.length === 0 ? (
        <div className={`rounded-xl border p-10 text-center space-y-4 ${surfaceBg}`}>
          <div className="w-12 h-12 mx-auto rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500">
            <LayoutDashboard className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className={`text-base font-bold ${textPrimary}`}>
              {isEn ? 'Your Custom Home Dashboard Is Empty' : 'داشبورد شخصی شما هنوز ویجتی ندارد'}
            </h2>
            <p className={`text-xs ${textMuted}`}>
              {isEn
                ? 'Add live infrastructure, Active Directory, or firewall widgets tailored to your workflow.'
                : 'با زدن دکمه افزودن ویجت، کارت‌ها و نمودارهای دلخواه خود را به صفحه اصلی اضافه کنید.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCatalog}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add Your First Widget' : 'افزودن اولین ویجت'}</span>
          </button>
        </div>
      ) : (
        <div
          ref={gridContainerRef}
          className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch"
        >
          {layout.widgets.map((w, idx) => {
            const def = HOME_WIDGET_CATALOG.find((c) => c.widgetId === w.widgetId);
            const fallbackIcon =
              w.widgetId === 'servers_fleet'
                ? Server
                : w.widgetId === 'ad_locked_users'
                ? Lock
                : w.widgetId === 'ad_password_expiring'
                ? CalendarClock
                : w.widgetId === 'ad_password_expired'
                ? KeyRound
                : w.widgetId === 'fortigate_ports'
                ? Activity
                : w.widgetId === 'fortigate_auth_users'
                ? Users
                : w.widgetId === 'forticlient_vpn_users'
                ? ShieldCheck
                : w.widgetId === 'forticlient_top_durations'
                ? Clock
                : w.widgetId === 'fortigate_top_bandwidth'
                ? Gauge
                : Network;
            const WidgetIcon = def?.icon || fallbackIcon;
            const title =
              w.titleOverride ||
              (def ? (isEn ? def.titleEn : def.titleFa) : w.widgetId);
            const supportedModes = def?.supportedModes || ['number', 'bar', 'donut', 'table'];
            const isFortiWidget = w.widgetId.startsWith('forti');
            const isConfigOpen = openConfigInstanceId === w.instanceId;
            const portsData =
              w.widgetId === 'fortigate_ports'
                ? (telemetry[w.instanceId]?.data as FortigatePortsWidgetData | undefined)
                : undefined;

            const isActivelyResizing = resizePreview?.instanceId === w.instanceId;
            const activeSize: HomeWidgetSize = isActivelyResizing
              ? resizePreview.size
              : w.size;
            const activeMinHeightPx = isActivelyResizing
              ? resizePreview.minHeightPx
              : w.minHeightPx;

            const colSpanClass =
              activeSize === '3'
                ? 'lg:col-span-3'
                : activeSize === '2'
                ? 'lg:col-span-2'
                : 'lg:col-span-1';

            const modeButtons: Array<{ mode: HomeWidgetChartMode; icon: any; titleEn: string; titleFa: string }> = [
              { mode: 'number', icon: Hash, titleEn: 'Numeric', titleFa: 'عددی' },
              { mode: 'bar', icon: BarChart3, titleEn: 'Bar Chart', titleFa: 'نمودار میله‌ای' },
              { mode: 'donut', icon: PieChart, titleEn: 'Donut Chart', titleFa: 'نمودار دایره‌ای' },
              { mode: 'table', icon: Table2, titleEn: 'List / Table', titleFa: 'جدول' },
            ];

            const isBeingDragged = draggedWidgetId === w.instanceId;
            const isDropTarget =
              draggedWidgetId !== null &&
              draggedWidgetId !== w.instanceId &&
              dragOverWidgetId === w.instanceId;

            return (
              <section
                key={w.instanceId}
                data-home-widget-card={w.instanceId}
                style={activeMinHeightPx ? { minHeight: `${activeMinHeightPx}px` } : undefined}
                onDragOver={(e) => {
                  if (!draggedWidgetId || draggedWidgetId === w.instanceId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverWidgetId !== w.instanceId) {
                    setDragOverWidgetId(w.instanceId);
                  }
                }}
                onDragLeave={(e) => {
                  const related = e.relatedTarget as Node | null;
                  if (related && e.currentTarget.contains(related)) return;
                  if (dragOverWidgetId === w.instanceId) {
                    setDragOverWidgetId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sourceId =
                    e.dataTransfer.getData('text/plain') || draggedWidgetId || '';
                  setDraggedWidgetId(null);
                  setDragOverWidgetId(null);
                  if (sourceId && sourceId !== w.instanceId) {
                    handleReorderWidgetById(sourceId, w.instanceId);
                  }
                }}
                className={`${colSpanClass} relative group/card rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all duration-150 ${surfaceBg} ${
                  isBeingDragged ? 'opacity-45 scale-[0.98] ring-2 ring-indigo-500/50' : ''
                } ${
                  isDropTarget
                    ? 'ring-2 ring-cyan-500 border-cyan-500 shadow-lg shadow-cyan-500/15 scale-[1.01]'
                    : ''
                } ${
                  isActivelyResizing
                    ? 'ring-2 ring-indigo-500 border-indigo-500 shadow-xl z-20 transition-none'
                    : ''
                }`}
              >
                {/* Card Header (Drag Handle + Title + Controls) */}
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div
                    draggable
                    onDragStart={(e) => {
                      setDraggedWidgetId(w.instanceId);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', w.instanceId);
                      const cardEl = e.currentTarget.closest('[data-home-widget-card]');
                      if (cardEl && e.dataTransfer.setDragImage) {
                        e.dataTransfer.setDragImage(cardEl, 24, 24);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedWidgetId(null);
                      setDragOverWidgetId(null);
                    }}
                    title={isEn ? 'Drag & drop to reorder widget' : 'برای تغییر مکان، بکشید و رها کنید'}
                    className="flex items-center gap-2 min-w-0 cursor-grab active:cursor-grabbing select-none group/drag"
                  >
                    <span
                      className={`p-1 rounded-md transition-colors ${
                        isEditMode
                          ? isLightMode
                            ? 'bg-indigo-50 text-indigo-600'
                            : 'bg-indigo-500/15 text-indigo-300'
                          : isLightMode
                          ? 'text-slate-400 group-hover/drag:text-slate-700 group-hover/drag:bg-slate-100'
                          : 'text-slate-500 group-hover/drag:text-slate-200 group-hover/drag:bg-slate-800'
                      }`}
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-500 shrink-0">
                      <WidgetIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className={`text-sm font-bold truncate ${textPrimary}`}>{title}</h2>
                      <div className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                        {def?.category === 'infra'
                          ? isEn
                            ? 'Infrastructure Telemetry'
                            : 'تلمتری زیرساخت'
                          : def?.category === 'ad'
                          ? 'Active Directory'
                          : 'FortiGate'}
                        {telemetry[w.instanceId]?.collectedAt && (
                          <>
                            {' · '}
                            {formatDisplayTimestamp(telemetry[w.instanceId].collectedAt, isEn)}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Inline Chart Mode Switcher + Settings + Edit Controls */}
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <div
                      className={`flex items-center gap-0.5 p-0.5 rounded-lg border ${
                        isLightMode
                          ? 'bg-slate-100 border-slate-200'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      {modeButtons
                        .filter((mb) => supportedModes.includes(mb.mode))
                        .map((mb) => {
                          const Icon = mb.icon;
                          const active = w.chartMode === mb.mode;
                          return (
                            <button
                              key={mb.mode}
                              type="button"
                              title={isEn ? mb.titleEn : mb.titleFa}
                              onClick={() => handleUpdateWidget(w.instanceId, { chartMode: mb.mode })}
                              className={`p-1.5 rounded-md transition cursor-pointer ${
                                active
                                  ? isLightMode
                                    ? 'bg-white text-indigo-600 shadow-xs'
                                    : 'bg-indigo-600 text-white'
                                  : isLightMode
                                  ? 'text-slate-500 hover:text-slate-800'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                    </div>

                    {isFortiWidget && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenConfigInstanceId((prev) =>
                            prev === w.instanceId ? null : w.instanceId
                          )
                        }
                        title={
                          isEn
                            ? 'Configure connector, ports, or limit'
                            : 'تنظیم کانکتور، پورت‌ها یا تعداد نمایش'
                        }
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isConfigOpen
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : isLightMode
                            ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {isEditMode && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateWidget(w.instanceId, {
                              size: w.size === '1' ? '2' : w.size === '2' ? '3' : '1',
                            })
                          }
                          title={isEn ? 'Cycle widget width' : 'تغییر عرض ویجت'}
                          className={`px-2 py-1 rounded-md border text-[11px] font-mono cursor-pointer ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-700'
                              : 'bg-slate-800 border-slate-700 text-slate-200'
                          }`}
                        >
                          {w.size === '3' ? '3x' : w.size === '2' ? '2x' : '1x'}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveWidget(idx, -1)}
                          title={isEn ? 'Move earlier' : 'انتقال به قبل'}
                          className={`p-1 rounded-md border disabled:opacity-40 cursor-pointer ${
                            isLightMode ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          {isEn ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={idx === layout.widgets.length - 1}
                          onClick={() => handleMoveWidget(idx, 1)}
                          title={isEn ? 'Move later' : 'انتقال به بعد'}
                          className={`p-1 rounded-md border disabled:opacity-40 cursor-pointer ${
                            isLightMode ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          {isEn ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveWidget(w.instanceId)}
                          title={isEn ? 'Remove widget' : 'حذف ویجت'}
                          className={`p-1 rounded-md border cursor-pointer ${
                            isLightMode
                              ? 'bg-white border-rose-200 text-rose-600 hover:bg-rose-50'
                              : 'bg-slate-800 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Per-Widget FortiGate Connector / Port / Limit Drawer */}
                {isFortiWidget && isConfigOpen && (
                  <div className={`rounded-lg border p-3 space-y-2.5 text-xs ${subSurfaceBg}`}>
                    {fortigateConnectors.length > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className={textMuted}>
                          {isEn ? 'FortiGate Firewall:' : 'فایروال FortiGate:'}
                        </span>
                        <select
                          value={w.connectorId || fortigateConnectors[0]?.id || ''}
                          onChange={(e) =>
                            handleUpdateWidget(
                              w.instanceId,
                              { connectorId: e.target.value, selectedInterfaces: [] },
                              true
                            )
                          }
                          className={`px-2 py-1 rounded border text-xs outline-none ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-800'
                              : 'bg-slate-900 border-slate-700 text-slate-200'
                          }`}
                        >
                          {fortigateConnectors.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {(w.widgetId === 'forticlient_top_durations' ||
                      w.widgetId === 'fortigate_top_bandwidth') && (
                      <div className="flex items-center justify-between gap-2">
                        <span className={textMuted}>
                          {isEn ? 'Show Top Users:' : 'تعداد نفرات برتر:'}
                        </span>
                        <div className="flex items-center gap-1">
                          {[5, 10, 15, 20].map((lim) => (
                            <button
                              key={lim}
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(w.instanceId, { topLimit: lim }, true)
                              }
                              className={`px-2 py-0.5 rounded border font-mono text-[11px] cursor-pointer ${
                                (w.topLimit || 10) === lim
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-700'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              Top {lim}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {w.widgetId === 'fortigate_ports' &&
                      portsData?.availableInterfaces &&
                      portsData.availableInterfaces.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className={textMuted}>
                              {isEn ? 'Select Ports to Monitor:' : 'پورت‌های انتخابی برای مانیتور:'}
                            </span>
                            {(w.selectedInterfaces || []).length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateWidget(w.instanceId, { selectedInterfaces: [] }, true)
                                }
                                className="text-[11px] text-indigo-500 hover:underline cursor-pointer"
                              >
                                {isEn ? 'Auto Top 12' : 'پورت‌های خودکار'}
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar pt-1">
                            {portsData.availableInterfaces.map((iface) => {
                              const currentSel = w.selectedInterfaces || [];
                              const checked = currentSel.some(
                                (n) => n.toLowerCase() === iface.name.toLowerCase()
                              );
                              return (
                                <button
                                  key={iface.name}
                                  type="button"
                                  onClick={() => {
                                    const nextSel = checked
                                      ? currentSel.filter(
                                          (n) => n.toLowerCase() !== iface.name.toLowerCase()
                                        )
                                      : [...currentSel, iface.name];
                                    handleUpdateWidget(
                                      w.instanceId,
                                      { selectedInterfaces: nextSel },
                                      true
                                    );
                                  }}
                                  className={`px-2 py-1 rounded border text-[11px] font-mono cursor-pointer transition ${
                                    checked
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : isLightMode
                                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  {iface.name} ({iface.status})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                  </div>
                )}

                {/* Live Telemetry Body */}
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">{renderWidgetBody(w)}</div>

                {/* Live Mouse Resize Indicator */}
                {isActivelyResizing && (
                  <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-2.5 py-1 rounded-md bg-indigo-600 text-white text-[11px] font-mono tabular-nums shadow-md">
                    {activeSize}x{activeMinHeightPx ? ` · ${activeMinHeightPx}px` : ''}
                  </div>
                )}

                {/* Mouse Edge & Corner Resize Handles */}
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onPointerDown={(e) => handleStartWidgetResize(e, w, 'right')}
                  title={isEn ? 'Drag edge horizontally to resize width' : 'لبه کناری را بکشید تا عرض ویجت تغییر کند'}
                  className="hidden lg:flex items-center justify-center absolute top-10 bottom-4 right-0 w-2.5 cursor-ew-resize group/hrz z-10"
                >
                  <span className="w-1 h-10 rounded-sm bg-transparent group-hover/hrz:bg-indigo-500/70 transition-colors" />
                </div>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onPointerDown={(e) => handleStartWidgetResize(e, w, 'left')}
                  title={isEn ? 'Drag edge horizontally to resize width' : 'لبه کناری را بکشید تا عرض ویجت تغییر کند'}
                  className="hidden lg:flex items-center justify-center absolute top-10 bottom-4 left-0 w-2.5 cursor-ew-resize group/hlz z-10"
                >
                  <span className="w-1 h-10 rounded-sm bg-transparent group-hover/hlz:bg-indigo-500/70 transition-colors" />
                </div>
                <div
                  role="separator"
                  aria-orientation="horizontal"
                  onPointerDown={(e) => handleStartWidgetResize(e, w, 'bottom')}
                  onDoubleClick={() => {
                    if (w.minHeightPx) {
                      handleUpdateWidget(w.instanceId, { minHeightPx: undefined }, false);
                    }
                  }}
                  title={
                    isEn
                      ? 'Drag bottom edge to resize height (double-click to reset)'
                      : 'لبه پایینی را بکشید تا ارتفاع تغییر کند (دابل‌کلیک برای بازنشانی)'
                  }
                  className="flex items-center justify-center absolute bottom-0 left-4 right-4 h-2.5 cursor-ns-resize group/hbz z-10"
                >
                  <span className="h-1 w-12 rounded-sm bg-transparent group-hover/hbz:bg-indigo-500/70 transition-colors" />
                </div>
                <div
                  onPointerDown={(e) => handleStartWidgetResize(e, w, 'corner')}
                  title={
                    isEn
                      ? 'Drag corner to resize width & height'
                      : 'گوشه را بکشید تا عرض و ارتفاع تغییر کند'
                  }
                  className={`hidden lg:flex items-end justify-center absolute bottom-0.5 ${
                    isEn ? 'right-0.5 cursor-nwse-resize' : 'left-0.5 cursor-nesw-resize'
                  } w-4 h-4 z-20 opacity-40 group-hover/card:opacity-100 transition-opacity`}
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 10 10"
                    className={`${isLightMode ? 'text-slate-500' : 'text-slate-400'} ${isEn ? '' : '-scale-x-100'}`}
                    aria-hidden="true"
                  >
                    <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Universal Modal-Compliant Widget Catalog */}
      <HomeWidgetCatalogModal
        isOpen={isCatalogOpen}
        isLightMode={isLightMode}
        isEn={isEn}
        permissions={permissions}
        existingWidgetIds={widgetIdsInUse}
        fortigateConnectors={fortigateConnectors}
        onAddWidget={handleAddWidget}
        onClose={() => setIsCatalogOpen(false)}
        onMinimize={handleMinimizeCatalog}
      />
    </div>
  );
};
