import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  Ban,
  BarChart3,
  CheckCircle2,
  Clock,
  Crosshair,
  Download,
  ExternalLink,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Globe,
  Loader2,
  Lock,
  Network,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  exportFortigateMonitorReport,
  FortigateMonitorAuthUser,
  FortigateMonitorSnapshot,
  FortigateMonitorTopUser,
  FortigateMonitorTopWebsite,
  FortigateMonitorTrafficHistoryPoint,
  FortigateMonitorVpnUser,
  FortigateMonitorWanLink,
  FortigateMonitorWindow,
  triggerFortigateMonitorDeauth,
} from '../services/api';
import { bindHelpdeskRamOwner, patchHelpdeskRamSnapshot } from '../services/helpdeskRamSession';
import {
  getHelpdeskFortigateRamSnapshot,
  patchHelpdeskFortigateRamSnapshot,
} from '../services/helpdeskFortigateRamSession';
import {
  bindFortigateMonitorCacheOwner,
  ensureFortigateMonitorConnectors,
  fetchFortigateMonitorBucket,
  FortigateLiveTrendPoint,
  FortigateMonitorPollInterval,
  getFortigateMonitorSessionSnapshot,
  makeFortigateMonitorBucketKey,
  setFortigateMonitorSelection,
  subscribeFortigateMonitorCache,
} from '../services/fortigateMonitorSessionCache';
import { isTabAllowed } from '../services/settingsStorage';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';
import { useModalDock } from '../context/ModalDockContext';
import {
  consumePendingInterfaceChartRestore,
  FortigateInterfaceChartModal,
  setPendingInterfaceChartRestore,
} from './helpdesk/FortigateInterfaceChartModal';
import { ReportExportMenuButton } from './common/ReportExportMenuButton';

interface HelpDeskFortigateMonitorViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToApiSettings?: () => void;
  onNavigateToEndpointHelpdesk?: () => void;
  onNavigateToFortigateInspector?: () => void;
}

type TimeRangeMode = FortigateMonitorWindow;
type LivePollInterval = FortigateMonitorPollInterval;
type LiveTrendPoint = FortigateLiveTrendPoint;

const EMPTY_TREND: LiveTrendPoint[] = [];
const EMPTY_USER_SERIES: Record<string, LiveTrendPoint[]> = {};
const EMPTY_IFACE_SERIES: Record<string, FortigateMonitorTrafficHistoryPoint[]> = {};

const IPV4_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

function formatBytes(bytes: number | null | undefined): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = n;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

function formatBps(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return '—';
  if (bps < 1000) return `${Math.round(bps)} bps`;
  if (bps < 1_000_000) return `${(bps / 1000).toFixed(1)} Kbps`;
  if (bps < 1_000_000_000) return `${(bps / 1_000_000).toFixed(2)} Mbps`;
  return `${(bps / 1_000_000_000).toFixed(2)} Gbps`;
}

function formatDuration(sec: number | null | undefined, isEn: boolean): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return '—';
  const s = Math.floor(sec);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const remS = s % 60;
  if (d > 0) return isEn ? `${d}d ${h}h` : `${d} روز ${h} ساعت`;
  if (h > 0) return isEn ? `${h}h ${m}m` : `${h} ساعت ${m} دقیقه`;
  if (m > 0) return isEn ? `${m}m ${remS}s` : `${m} دقیقه ${remS} ثانیه`;
  return isEn ? `${s}s` : `${s} ثانیه`;
}

function formatShortTime(iso: string, isEn: boolean, includeDate = false): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      ...(includeDate ? { month: 'short', day: 'numeric' } : {}),
      hour: '2-digit',
      minute: '2-digit',
      second: includeDate ? undefined : '2-digit',
    });
  } catch {
    return d.toISOString().slice(11, 19);
  }
}

function normalizeUserKey(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.includes('\\')) return clean.split('\\').pop()!.trim().toLowerCase();
  if (clean.includes('@')) return clean.split('@')[0].trim().toLowerCase();
  return clean.toLowerCase();
}

export const HelpDeskFortigateMonitorView: React.FC<HelpDeskFortigateMonitorViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToApiSettings,
  onNavigateToEndpointHelpdesk,
  onNavigateToFortigateInspector,
}) => {
  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const isDomAdmin = isUserDomainAdmin(currentUser);
  const hasFull = isSuper || isDomAdmin;
  const canAccessMonitor =
    hasFull ||
    (effectivePolicy?.canViewHelpdeskFortigateMonitor !== undefined
      ? effectivePolicy.canViewHelpdeskFortigateMonitor === true
      : effectivePolicy?.canViewHelpdeskFortigate === true) ||
    isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy || undefined, currentUser);

  const ownerUserKey = currentUser?.id || currentUser?.username || null;
  const [sessionState, setSessionState] = useState(() => {
    bindFortigateMonitorCacheOwner(ownerUserKey);
    return getFortigateMonitorSessionSnapshot();
  });

  useEffect(() => {
    bindFortigateMonitorCacheOwner(ownerUserKey);
    setSessionState(getFortigateMonitorSessionSnapshot());
    return subscribeFortigateMonitorCache(() => {
      setSessionState(getFortigateMonitorSessionSnapshot());
    });
  }, [ownerUserKey]);

  const connectors = sessionState.connectors;
  const selectedConnectorId = sessionState.selectedConnectorId;
  const selectedVdom = sessionState.selectedVdom;
  const timeRange = sessionState.timeRange;
  const pollIntervalMs = sessionState.pollIntervalMs;
  const focusUser = sessionState.focusUser;
  const serverCanExportReports = sessionState.canExportReports;

  const setSelectedConnectorId = useCallback((id: string) => {
    setFortigateMonitorSelection({ selectedConnectorId: id });
  }, []);
  const setSelectedVdom = useCallback((vdom: string) => {
    setFortigateMonitorSelection({ selectedVdom: vdom });
  }, []);
  const setTimeRange = useCallback((mode: TimeRangeMode) => {
    setFortigateMonitorSelection({ timeRange: mode });
  }, []);
  const setPollIntervalMs = useCallback((ms: LivePollInterval) => {
    setFortigateMonitorSelection({ pollIntervalMs: ms });
  }, []);
  const setFocusUser = useCallback((usr: string) => {
    setFortigateMonitorSelection({ focusUser: usr });
  }, []);

  const activeBucketKey = useMemo(
    () => makeFortigateMonitorBucketKey(selectedConnectorId, selectedVdom, timeRange),
    [selectedConnectorId, selectedVdom, timeRange]
  );
  const activeBucket = activeBucketKey ? sessionState.buckets[activeBucketKey] : undefined;

  const liveSnapshot = activeBucket?.snapshot ?? null;
  const liveSeries = activeBucket?.liveSeries ?? EMPTY_TREND;
  const perUserLiveSeries = activeBucket?.perUserLiveSeries ?? EMPTY_USER_SERIES;
  const perInterfaceLiveSeries = activeBucket?.perInterfaceLiveSeries ?? EMPTY_IFACE_SERIES;

  const { dockModal } = useModalDock();

  // Per-Interface Bandwidth Modal state
  const [interfaceChartTarget, setInterfaceChartTarget] = useState<FortigateMonitorWanLink | null>(null);
  const [interfaceChartInitWindow, setInterfaceChartInitWindow] = useState<FortigateMonitorWindow>('live');
  const [interfaceChartInitSeries, setInterfaceChartInitSeries] = useState<
    FortigateMonitorTrafficHistoryPoint[]
  >([]);

  // De-authenticate states
  const [deauthPendingRow, setDeauthPendingRow] = useState<FortigateMonitorAuthUser | null>(null);
  const [deauthOpUsername, setDeauthOpUsername] = useState<string>(() => {
    const ram = getHelpdeskFortigateRamSnapshot();
    return ram.operatorUsername || currentUser?.username || '';
  });
  const [deauthOpPassword, setDeauthOpPassword] = useState<string>(() => {
    const ram = getHelpdeskFortigateRamSnapshot();
    return ram.operatorPassword || '';
  });
  const [deauthBusyKey, setDeauthBusyKey] = useState<string | null>(null);
  const [deauthNotice, setDeauthNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const loading = Boolean(
    (sessionState.connectorsLoading && connectors.length === 0) ||
      (activeBucketKey && sessionState.initialLoadKeys.includes(activeBucketKey) && !liveSnapshot)
  );
  const refreshing = Boolean(
    activeBucketKey && sessionState.inFlightKeys.includes(activeBucketKey) && Boolean(liveSnapshot)
  );
  const errorMsg = isEn
    ? activeBucket?.errorEn || sessionState.connectorsErrorEn
    : activeBucket?.errorFa || sessionState.connectorsErrorFa;

  // Filters inside tables
  const [authSearch, setAuthSearch] = useState<string>('');
  const [vpnSearch, setVpnSearch] = useState<string>('');
  const [siteSearch, setSiteSearch] = useState<string>('');
  const [userSearch, setUserSearch] = useState<string>('');
  const [showAllInterfaces, setShowAllInterfaces] = useState<boolean>(false);
  const [showAllAuthUsers, setShowAllAuthUsers] = useState<boolean>(false);
  const [showAllVpnUsers, setShowAllVpnUsers] = useState<boolean>(false);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);

  // RBAC-gated HTML & PDF export states
  const [exportingFormat, setExportingFormat] = useState<'html' | 'pdf' | null>(null);
  const [exportNotice, setExportNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Chart hover index & document visibility trigger
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [visibilityTick, setVisibilityTick] = useState<number>(0);

  const canExportReports = useMemo(() => {
    if (!canAccessMonitor) return false;
    if (serverCanExportReports !== null) return serverCanExportReports;
    return hasFull || effectivePolicy?.canExportHelpdeskFortigateReports === true;
  }, [canAccessMonitor, serverCanExportReports, hasFull, effectivePolicy?.canExportHelpdeskFortigateReports]);

  // Styling tokens (strict dark / light mode contrast)
  const cardBg = isLightMode
    ? 'bg-white border border-slate-200 shadow-xs'
    : 'bg-slate-900/90 border border-slate-800';
  const subSurface = isLightMode
    ? 'bg-slate-50 border border-slate-200/80'
    : 'bg-slate-950/70 border border-slate-800/80';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textSecondary = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none'
    : 'bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500 focus:border-teal-400 focus:outline-none';
  const tableRowHover = isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/50';
  const dividerCls = isLightMode ? 'border-slate-200' : 'border-slate-800';

  // Jump helper to Endpoint HelpDesk
  const handleJumpToEndpointHelpdesk = useCallback(
    (ipRaw: string) => {
      const cleanIp = String(ipRaw || '').trim();
      if (!cleanIp || !IPV4_REGEX.test(cleanIp) || !onNavigateToEndpointHelpdesk) return;
      bindHelpdeskRamOwner(currentUser?.id || currentUser?.username || null);
      const fgRam = getHelpdeskFortigateRamSnapshot();
      const opUser = String(fgRam?.operatorUsername || currentUser?.username || '').trim();
      const opPass = String(fgRam?.operatorPassword || '');
      patchHelpdeskRamSnapshot({
        targetIp: cleanIp,
        ...(opUser ? { username: opUser } : {}),
        ...(opPass ? { password: opPass } : {}),
        activeSubTab: 'health',
        healthError: null,
      });
      onNavigateToEndpointHelpdesk();
    },
    [currentUser?.id, currentUser?.username, onNavigateToEndpointHelpdesk]
  );

  // Ensure connectors are loaded (instant no-op if already prefetched at login)
  useEffect(() => {
    if (!canAccessMonitor) return;
    if (sessionState.connectorsLoaded && sessionState.connectors.length > 0) return;
    if (sessionState.connectorsLoading) return;
    void ensureFortigateMonitorConnectors(false);
  }, [canAccessMonitor, sessionState.connectorsLoaded, sessionState.connectors.length, sessionState.connectorsLoading]);

  // Restore minimized Interface Chart Modal if user returns via ToolsDock
  useEffect(() => {
    const restored = consumePendingInterfaceChartRestore();
    if (restored) {
      if (restored.connectorId || restored.vdom) {
        setFortigateMonitorSelection({
          ...(restored.connectorId ? { selectedConnectorId: restored.connectorId } : {}),
          ...(restored.vdom ? { selectedVdom: restored.vdom } : {}),
        });
      }
      setInterfaceChartInitWindow(restored.windowMode);
      setInterfaceChartInitSeries(restored.liveSeries);
      setInterfaceChartTarget(restored.iface);
    }
  }, []);

  // Resume timer smoothly if browser tab was hidden and returns to foreground
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setVisibilityTick((n) => n + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // FortiGate-native telemetry runner (writes directly into persistent RAM cache)
  const runMonitorFetch = useCallback(
    async (opts?: { isInitial?: boolean; force?: boolean }) => {
      if (!canAccessMonitor || !selectedConnectorId) return;
      await fetchFortigateMonitorBucket({
        connectorId: selectedConnectorId,
        vdom: selectedVdom,
        window: timeRange,
        isInitial: opts?.isInitial,
        force: opts?.force ?? !opts?.isInitial,
      });
    },
    [canAccessMonitor, selectedConnectorId, selectedVdom, timeRange]
  );

  // Trigger initial fetch ONLY when the selected bucket has no cached snapshot yet
  // (returning from another tab renders cached data immediately without reloading from scratch)
  const hasCachedSnapshotForSelection = Boolean(activeBucket?.snapshot);
  useEffect(() => {
    if (!canAccessMonitor || !selectedConnectorId) return;
    if (hasCachedSnapshotForSelection) return;
    void fetchFortigateMonitorBucket({
      connectorId: selectedConnectorId,
      vdom: selectedVdom,
      window: timeRange,
      isInitial: true,
      force: false,
    });
  }, [canAccessMonitor, selectedConnectorId, selectedVdom, timeRange, hasCachedSnapshotForSelection]);

  // Auto-poll interval in Live mode anchored to lastFetchedAtMs
  // Strictly honors the interval configured on this page (5s / 10s / 30s / Manual Only)
  const needsBaselineDelta = useMemo(() => {
    if (!liveSnapshot || timeRange !== 'live') return false;
    return liveSnapshot.wanSummary.totalTxBps === null && liveSeries.length <= 1;
  }, [liveSnapshot, liveSeries.length, timeRange]);

  const lastFetchedAtMs = activeBucket?.lastFetchedAtMs ?? 0;
  useEffect(() => {
    if (!canAccessMonitor || !selectedConnectorId || timeRange !== 'live') return;
    if (!hasCachedSnapshotForSelection) return;
    if (!pollIntervalMs && !needsBaselineDelta) return;

    const targetInterval = needsBaselineDelta ? 1600 : pollIntervalMs;
    if (!targetInterval) return;

    const elapsedMs = lastFetchedAtMs ? Math.max(0, Date.now() - lastFetchedAtMs) : 0;
    const delay = Math.max(0, targetInterval - elapsedMs);

    const timer = window.setTimeout(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchFortigateMonitorBucket({
        connectorId: selectedConnectorId,
        vdom: selectedVdom,
        window: 'live',
        isInitial: false,
        force: false,
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    canAccessMonitor,
    selectedConnectorId,
    selectedVdom,
    timeRange,
    pollIntervalMs,
    needsBaselineDelta,
    hasCachedSnapshotForSelection,
    lastFetchedAtMs,
    visibilityTick,
  ]);

  const handleExportCsvSnapshot = () => {
    if (!canExportReports || !activeSnapshot) return;
    const escCsv = (val: unknown) => {
      let s = val === undefined || val === null ? '' : String(val);
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = activeSnapshot.topUsers || [];
    const headers = [
      'Username',
      'Display Name',
      'Primary IP',
      'Hostname',
      'OS',
      'MAC Address',
      'Auth Method',
      'VPN Connected',
      'VPN Type',
      'Sessions',
      'TX Bytes',
      'RX Bytes',
      'Total Bytes',
      'Blocked Events',
    ];
    const body = rows.map((u) => [
      u.username || u.key,
      u.displayName || '',
      u.primaryIp || '',
      u.hostname || '',
      u.osName || '',
      u.macAddress || '',
      u.authMethod || '',
      u.isVpnConnected ? 'Yes' : 'No',
      u.vpnType || '',
      u.sessionCount ?? 0,
      u.txBytes ?? 0,
      u.rxBytes ?? 0,
      u.totalBytes ?? 0,
      u.blockedCount ?? 0,
    ]);
    const csv = '\uFEFF' + [headers, ...body].map((r) => r.map(escCsv).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fortigate-monitor-${timeRange}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice({
      type: 'success',
      text: isEn
        ? 'CSV traffic & users report downloaded.'
        : 'فایل اکسل CSV کاربران و ترافیک فورتی‌گیت با موفقیت دانلود شد.',
    });
  };

  const handleExportJsonSnapshot = () => {
    if (!canExportReports || !activeSnapshot) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      timeRange,
      vdom: selectedVdom || activeSnapshot.system.vdom,
      focusUser: focusUser || null,
      snapshot: activeSnapshot,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fortigate-monitor-${timeRange}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice({
      type: 'success',
      text: isEn
        ? 'JSON live monitor snapshot downloaded.'
        : 'فایل JSON اسنپ‌شات مانیتور زنده با موفقیت دانلود شد.',
    });
  };

  // RBAC-gated HTML & PDF export runner (hidden print iframe avoids window.open blockers)
  const handleExportReport = async (format: 'html' | 'pdf') => {
    if (!canExportReports || exportingFormat) return;
    setExportingFormat(format);
    setExportNotice(null);
    try {
      const res = await exportFortigateMonitorReport({
        format,
        language: isEn ? 'en' : 'fa',
        timeRange,
        connectorId: selectedConnectorId || undefined,
        vdom: selectedVdom || undefined,
        focusUser: focusUser || null,
        snapshot: liveSnapshot,
        liveSeries: timeRange === 'live' ? liveSeries : undefined,
      });

      if (format === 'html') {
        const blob = new Blob([res.html], { type: 'text/html;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${res.filenameBase}.html`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        setExportNotice({
          type: 'success',
          text: isEn
            ? `Standalone HTML report downloaded (${res.filenameBase}.html).`
            : `گزارش HTML با موفقیت دانلود شد (${res.filenameBase}.html).`,
        });
      } else {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.style.visibility = 'hidden';
        iframe.setAttribute('aria-hidden', 'true');
        document.body.appendChild(iframe);

        const cleanup = () => {
          window.setTimeout(() => {
            try {
              iframe.remove();
            } catch {
              // ignore
            }
          }, 1500);
        };

        iframe.onload = () => {
          try {
            const win = iframe.contentWindow;
            if (win) {
              win.focus();
              win.print();
            }
          } catch {
            // ignore
          } finally {
            cleanup();
          }
        };
        iframe.srcdoc = res.html;
        setExportNotice({
          type: 'success',
          text: isEn
            ? 'Formatted print-ready PDF report opened in system print dialog.'
            : 'گزارش استاندارد PDF در پنجره چاپ/ذخیره PDF آماده شد.',
        });
      }
    } catch (err: any) {
      setExportNotice({
        type: 'error',
        text: isEn
          ? err?.message || 'Failed to generate report.'
          : err?.errorFa || err?.message || 'خطا در تولید گزارش خروجی.',
      });
    } finally {
      setExportingFormat(null);
    }
  };

  // Active FortiGate snapshot
  const activeSnapshot: FortigateMonitorSnapshot | null = liveSnapshot;

  // All selectable users for Single-User Focus dropdown
  const availableFocusUsers = useMemo(() => {
    const list = activeSnapshot?.topUsers || [];
    const seen = new Set<string>();
    const out: Array<{ key: string; label: string; ip: string }> = [];
    for (const u of list) {
      if (!u.username || seen.has(u.key)) continue;
      seen.add(u.key);
      out.push({
        key: u.username,
        label: u.hostname ? `${u.username} (${u.hostname})` : u.username,
        ip: u.primaryIp,
      });
    }
    return out;
  }, [activeSnapshot]);

  // Focused user resolved object
  const focusedUserKey = useMemo(() => normalizeUserKey(focusUser), [focusUser]);

  const focusedLiveUser: FortigateMonitorTopUser | null = useMemo(() => {
    if (!focusedUserKey) return null;
    const pool = activeSnapshot?.topUsers || [];
    return (
      pool.find(
        (u) =>
          u.key === focusedUserKey ||
          normalizeUserKey(u.username) === focusedUserKey ||
          u.primaryIp === focusUser ||
          (u.allIps || []).includes(focusUser)
      ) || null
    );
  }, [focusedUserKey, focusUser, activeSnapshot]);

  // Filtered Auth Users, VPN Users, Top Users, Top Websites
  const filteredAuthUsers = useMemo(() => {
    const base: FortigateMonitorAuthUser[] = activeSnapshot?.authenticatedUsers || [];
    const q = authSearch.trim().toLowerCase();
    return base.filter((u) => {
      if (focusedUserKey && normalizeUserKey(u.username) !== focusedUserKey && !u.allIps.includes(focusUser)) {
        return false;
      }
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.ipAddress.toLowerCase().includes(q) ||
        u.hostname.toLowerCase().includes(q) ||
        u.method.toLowerCase().includes(q) ||
        u.groups.some((g) => g.toLowerCase().includes(q))
      );
    });
  }, [activeSnapshot, authSearch, focusedUserKey, focusUser]);

  const filteredVpnUsers = useMemo(() => {
    const base: FortigateMonitorVpnUser[] = activeSnapshot?.vpnUsers || [];
    const q = vpnSearch.trim().toLowerCase();
    return base.filter((u) => {
      if (
        focusedUserKey &&
        normalizeUserKey(u.username) !== focusedUserKey &&
        u.assignedTunnelIp !== focusUser &&
        u.remotePublicIp !== focusUser
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.assignedTunnelIp.toLowerCase().includes(q) ||
        u.remotePublicIp.toLowerCase().includes(q) ||
        u.tunnelName.toLowerCase().includes(q) ||
        u.userGroup.toLowerCase().includes(q)
      );
    });
  }, [activeSnapshot, vpnSearch, focusedUserKey, focusUser]);

  const displayedTopUsers = useMemo(() => {
    const base: FortigateMonitorTopUser[] = activeSnapshot?.topUsers || [];
    const q = userSearch.trim().toLowerCase();
    return base.filter((u) => {
      if (focusedUserKey && normalizeUserKey(u.username) !== focusedUserKey && u.primaryIp !== focusUser) {
        return false;
      }
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.primaryIp.toLowerCase().includes(q) ||
        u.hostname.toLowerCase().includes(q) ||
        u.vpnTunnelIp.toLowerCase().includes(q)
      );
    });
  }, [activeSnapshot, userSearch, focusedUserKey, focusUser]);

  const displayedTopWebsites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    if (focusedUserKey) {
      const mergedMap = new Map<string, FortigateMonitorTopWebsite>();
      const userSites = focusedLiveUser?.topSites || [];
      for (const s of userSites) {
        mergedMap.set(s.domain, {
          domain: s.domain,
          category: s.category,
          hits: s.hits,
          blockedCount: s.blocked,
          txBytes: Math.round(s.bytes / 2),
          rxBytes: Math.round(s.bytes / 2),
          totalBytes: s.bytes,
          uniqueUsersCount: 1,
          users: [focusedLiveUser?.username || focusUser],
          lastSeen: s.lastSeen,
          actionSummary:
            s.blocked === 0 ? 'allowed' : s.blocked >= s.hits ? 'blocked' : 'mixed',
        });
      }
      const userAliases = new Set<string>(
        [
          focusedUserKey,
          normalizeUserKey(focusedLiveUser?.username || ''),
          focusedLiveUser?.primaryIp || '',
          ...(focusedLiveUser?.allIps || []),
        ].filter(Boolean)
      );
      for (const site of activeSnapshot?.topWebsites || []) {
        if (mergedMap.has(site.domain)) continue;
        const matched = (site.users || []).some((u) => {
          const norm = normalizeUserKey(u);
          return userAliases.has(norm) || userAliases.has(u);
        });
        if (matched) {
          mergedMap.set(site.domain, site);
        }
      }
      return Array.from(mergedMap.values()).filter(
        (s) => !q || s.domain.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
      );
    }

    const base: FortigateMonitorTopWebsite[] = activeSnapshot?.topWebsites || [];
    return base.filter(
      (s) =>
        !q ||
        s.domain.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.users.some((u) => u.toLowerCase().includes(q))
    );
  }, [focusedUserKey, focusUser, focusedLiveUser, activeSnapshot, siteSearch]);

  const displayedTopApps = useMemo(() => {
    if (focusedUserKey) {
      const uApps = focusedLiveUser?.topApps || [];
      return uApps.map((a) => ({
        name: a.name,
        category: a.category,
        sessionCount: a.sessions,
        txBytes: Math.round(a.bytes / 2),
        rxBytes: Math.round(a.bytes / 2),
        totalBytes: a.bytes,
        uniqueUsersCount: 1,
        destinations: a.destinations || [],
        srcIps: focusedLiveUser?.primaryIp ? [focusedLiveUser.primaryIp] : [],
      }));
    }
    return activeSnapshot?.topApplications || [];
  }, [focusedUserKey, focusedLiveUser, activeSnapshot]);

  const displayedInterfaces = useMemo(() => {
    const list = activeSnapshot?.interfaces || [];
    if (showAllInterfaces) return list;
    const wans = list.filter((i) => i.isWan);
    return wans.length > 0 ? wans : list.slice(0, 6);
  }, [activeSnapshot, showAllInterfaces]);

  const displayedBlocks = useMemo(() => {
    const blocks = activeSnapshot?.security?.recentBlocks || [];
    if (!focusedUserKey) return blocks;
    return blocks.filter(
      (b) =>
        normalizeUserKey(b.username) === focusedUserKey ||
        b.srcIp === focusUser ||
        (focusedLiveUser?.allIps || []).includes(b.srcIp)
    );
  }, [activeSnapshot, focusedUserKey, focusUser, focusedLiveUser]);

  // Open Interface Chart Modal & wire ToolsDock Minimize/Restore
  const openInterfaceChartModal = useCallback(
    (iface: FortigateMonitorWanLink) => {
      setInterfaceChartInitWindow(timeRange);
      setInterfaceChartInitSeries(perInterfaceLiveSeries[iface.name] || []);
      setInterfaceChartTarget(iface);
    },
    [timeRange, perInterfaceLiveSeries]
  );

  const handleMinimizeInterfaceChart = useCallback(
    (currentWin: FortigateMonitorWindow, modalSeries: FortigateMonitorTrafficHistoryPoint[]) => {
      if (!interfaceChartTarget) return;
      const savedIface = interfaceChartTarget;
      const savedConn = selectedConnectorId;
      const savedVdom = selectedVdom;
      dockModal({
        id: 'fortigate_iface_chart',
        labelEn: `Interface: ${savedIface.name}`,
        labelFa: `اینترفیس: ${savedIface.name}`,
        badge: savedIface.isWan ? 'WAN' : 'IFACE',
        category: 'device',
        ownerTab: 'helpdesk-fortigate-monitor',
        keepCurrentTab: false,
        onRestore: () => {
          setPendingInterfaceChartRestore({
            iface: savedIface,
            connectorId: savedConn,
            vdom: savedVdom,
            windowMode: currentWin,
            liveSeries: modalSeries,
          });
          setInterfaceChartInitWindow(currentWin);
          setInterfaceChartInitSeries(modalSeries);
          setInterfaceChartTarget(savedIface);
        },
        onClose: () => {
          setPendingInterfaceChartRestore(null);
          setInterfaceChartTarget(null);
        },
      });
      setInterfaceChartTarget(null);
    },
    [interfaceChartTarget, selectedConnectorId, selectedVdom, dockModal]
  );

  // Version-aware De-authenticate runner
  const executeMonitorDeauth = useCallback(
    async (row: FortigateMonitorAuthUser, opUser: string, opPass: string) => {
      if (!selectedConnectorId) return;
      const rowKey = `${row.key}|${row.ipAddress}`;
      setDeauthBusyKey(rowKey);
      setDeauthNotice(null);
      try {
        const res = await triggerFortigateMonitorDeauth({
          connectorId: selectedConnectorId,
          targetIp: row.ipAddress && row.ipAddress !== '-' ? row.ipAddress : '',
          username: row.username && row.username !== '-' ? row.username : '',
          authId: row.id ?? null,
          userType: row.method.toLowerCase().includes('fsso') ? 'fsso' : 'firewall',
          vdom: selectedVdom || row.vdom || activeSnapshot?.system?.vdom || 'root',
          operatorUsername: opUser.trim(),
          operatorPassword: opPass,
        });
        patchHelpdeskFortigateRamSnapshot({
          operatorUsername: opUser.trim(),
          operatorPassword: opPass,
        });
        setDeauthPendingRow(null);
        setDeauthNotice({
          ok: true,
          text: isEn ? res.message : res.messageFa || res.message,
        });
        await runMonitorFetch({ isInitial: false });
      } catch (err: any) {
        setDeauthNotice({
          ok: false,
          text: isEn
            ? String(err?.message || 'FortiGate de-authentication failed.')
            : String(err?.errorFa || err?.message || 'لغو احراز هویت کاربر در فورتی‌گیت ناموفق بود.'),
        });
      } finally {
        setDeauthBusyKey(null);
      }
    },
    [selectedConnectorId, selectedVdom, activeSnapshot?.system?.vdom, isEn, runMonitorFetch]
  );

  const handleRequestDeauthRow = useCallback(
    (row: FortigateMonitorAuthUser) => {
      const fgRam = getHelpdeskFortigateRamSnapshot();
      const opUser = String(deauthOpUsername || fgRam.operatorUsername || currentUser?.username || '').trim();
      const opPass = String(deauthOpPassword || fgRam.operatorPassword || '');
      if (opUser && opPass) {
        void executeMonitorDeauth(row, opUser, opPass);
      } else {
        setDeauthOpUsername(opUser || currentUser?.username || '');
        setDeauthOpPassword('');
        setDeauthPendingRow(row);
      }
    },
    [deauthOpUsername, deauthOpPassword, currentUser?.username, executeMonitorDeauth]
  );

  // Build Chart Series points (either Live sliding window or FortiGate-native history / focused user activity timeline)
  const chartSeries: Array<{
    timestamp: string;
    txBps: number | null;
    rxBps: number | null;
    authUsers: number;
    vpnUsers: number;
  }> = useMemo(() => {
    if (timeRange === 'live') {
      if (focusedUserKey) {
        const seriesForUser =
          perUserLiveSeries[focusedLiveUser?.key || ''] ||
          perUserLiveSeries[focusedUserKey] ||
          (focusedLiveUser?.primaryIp ? perUserLiveSeries[focusedLiveUser.primaryIp] : undefined) ||
          [];
        if (seriesForUser.length > 0) return seriesForUser;
        if (focusedLiveUser && (focusedLiveUser.txBps !== null || focusedLiveUser.rxBps !== null)) {
          return [
            {
              timestamp: activeSnapshot?.collectedAt || new Date().toISOString(),
              txBps: focusedLiveUser.txBps,
              rxBps: focusedLiveUser.rxBps,
              authUsers: focusedLiveUser.isAuthenticated ? 1 : 0,
              vpnUsers: focusedLiveUser.isVpnConnected ? 1 : 0,
            },
          ];
        }
        return [];
      }
      return liveSeries;
    }
    if (focusedUserKey) {
      return (focusedLiveUser?.activityTimeline || []).map((pt) => ({
        timestamp: pt.timestamp,
        txBps: pt.txBps,
        rxBps: pt.rxBps,
        authUsers: focusedLiveUser?.isAuthenticated ? 1 : 0,
        vpnUsers: focusedLiveUser?.isVpnConnected ? 1 : 0,
      }));
    }
    return (activeSnapshot?.trafficHistory || []).map((pt) => ({
      timestamp: pt.timestamp,
      txBps: pt.txBps,
      rxBps: pt.rxBps,
      authUsers: activeSnapshot?.counts?.authenticatedUsers ?? 0,
      vpnUsers: activeSnapshot?.counts?.vpnUsers ?? 0,
    }));
  }, [timeRange, liveSeries, perUserLiveSeries, activeSnapshot, focusedUserKey, focusedLiveUser]);

  // Windowed average / latest rate fallback when viewing historical windows (1H / 24H / 7D)
  const windowRateFallback = useMemo(() => {
    const valid = chartSeries.filter((p) => p.rxBps !== null || p.txBps !== null);
    if (valid.length === 0) return { avgRx: null as number | null, avgTx: null as number | null, latestRx: null as number | null, latestTx: null as number | null };
    let sumRx = 0;
    let sumTx = 0;
    let cntRx = 0;
    let cntTx = 0;
    for (const pt of valid) {
      if (pt.rxBps !== null && Number.isFinite(pt.rxBps)) {
        sumRx += pt.rxBps;
        cntRx++;
      }
      if (pt.txBps !== null && Number.isFinite(pt.txBps)) {
        sumTx += pt.txBps;
        cntTx++;
      }
    }
    const last = valid[valid.length - 1];
    return {
      avgRx: cntRx > 0 ? sumRx / cntRx : null,
      avgTx: cntTx > 0 ? sumTx / cntTx : null,
      latestRx: last?.rxBps ?? null,
      latestTx: last?.txBps ?? null,
    };
  }, [chartSeries]);

  // Render clickable IP helper
  const renderIpButton = (ipRaw: string | null | undefined, subtle = false) => {
    const ip = String(ipRaw || '').trim();
    if (!ip || ip === '-' || ip === '0.0.0.0' || !IPV4_REGEX.test(ip) || !onNavigateToEndpointHelpdesk) {
      return (
        <span className="font-mono tabular-nums text-xs" dir="ltr">
          {ip || '—'}
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleJumpToEndpointHelpdesk(ip);
        }}
        title={
          isEn
            ? `Open ${ip} in Endpoint Troubleshooting HelpDesk`
            : `باز کردن ${ip} در بخش عیب‌یابی سیستم کاربر (HelpDesk)`
        }
        className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs underline decoration-dotted underline-offset-2 transition cursor-pointer ${
          subtle
            ? isLightMode
              ? 'text-teal-700 hover:text-teal-900'
              : 'text-teal-300 hover:text-teal-200'
            : isLightMode
            ? 'text-sky-700 hover:text-sky-900 font-semibold'
            : 'text-sky-300 hover:text-sky-200 font-semibold'
        }`}
        dir="ltr"
      >
        <span>{ip}</span>
        <ExternalLink className="w-3 h-3 opacity-70" />
      </button>
    );
  };

  // RBAC Access Denied screen
  if (!canAccessMonitor) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className={`rounded-xl p-6 text-center ${cardBg}`}>
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h2 className={`text-lg font-bold mb-2 ${textPrimary}`}>
            {isEn ? 'Access Denied — FortiGate Monitor' : 'عدم دسترسی به مانیتور فورتی‌گیت'}
          </h2>
          <p className={`text-sm ${textSecondary}`}>
            {isEn
              ? 'Your Access Policy does not grant permission to view the FortiGate Monitor Dashboard (canViewHelpdeskFortigateMonitor). Please contact a Super Administrator.'
              : 'پالیسی دسترسی حساب کاربری شما فاقد مجوز مشاهده داشبورد مانیتور فورتی‌گیت (canViewHelpdeskFortigateMonitor) است. لطفاً با مدیر ارشد سیستم هماهنگ کنید.'}
          </p>
        </div>
      </div>
    );
  }

  // SVG Throughput Chart geometry
  const chartW = 760;
  const chartH = 220;
  const padL = 58;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const validRatePoints = chartSeries.filter((p) => p.txBps !== null || p.rxBps !== null);
  const maxBpsVal = Math.max(
    1_000_000,
    ...chartSeries.map((p) => Math.max(p.txBps || 0, p.rxBps || 0))
  );

  const buildPolyline = (getter: (p: (typeof chartSeries)[number]) => number | null): string => {
    if (chartSeries.length < 2) return '';
    const pts: string[] = [];
    chartSeries.forEach((p, i) => {
      const val = getter(p);
      if (val === null) return;
      const x = padL + (i / Math.max(1, chartSeries.length - 1)) * innerW;
      const y = padT + innerH - Math.min(1, Math.max(0, val / maxBpsVal)) * innerH;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    });
    return pts.join(' ');
  };

  const rxPolyline = buildPolyline((p) => p.rxBps);
  const txPolyline = buildPolyline((p) => p.txBps);
  const maxUserBytes = Math.max(1, ...displayedTopUsers.slice(0, 8).map((u) => u.totalBytes));

  return (
    <div className="space-y-5 pb-10">
      {/* Top Header & Controls */}
      <div className={`rounded-xl p-4 ${cardBg}`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Activity className="w-5 h-5 text-teal-500 shrink-0" />
              <h1 className={`text-lg font-bold tracking-tight ${textPrimary}`}>
                {isEn ? 'FortiGate Live Monitor' : 'مانیتور زنده فورتی‌گیت'}
              </h1>
              {activeSnapshot?.system?.hostname && (
                <span className={`text-xs font-mono ${textSecondary}`}>
                  {activeSnapshot.system.hostname}
                  {activeSnapshot.system.model ? ` · ${activeSnapshot.system.model}` : ''}
                  {activeSnapshot.system.version ? ` · FortiOS ${activeSnapshot.system.version}` : ''}
                  {activeSnapshot.system.vdom ? ` · VDOM: ${activeSnapshot.system.vdom}` : ''}
                </span>
              )}
            </div>
            <p className={`text-xs ${textSecondary}`}>
              {isEn
                ? 'Real-time WAN bandwidth, authenticated & VPN users directory, top visited websites, and single-user focus drilldown directly from FortiOS REST API.'
                : 'نمایش زنده پهنای باند اینترنت، کاربران اتن‌تیکیت و VPN با IP قابل کلیک، پربازدیدترین سایت‌ها و تمرکز روی تک‌کاربر مستقیماً از REST API فورتی‌گیت.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Connector selector */}
            <select
              value={selectedConnectorId}
              onChange={(e) => setSelectedConnectorId(e.target.value)}
              className={`px-3 py-2 rounded-lg text-xs font-medium min-w-[190px] ${inputCls}`}
              aria-label={isEn ? 'FortiGate Connector' : 'کانکتور فورتی‌گیت'}
            >
              {connectors.length === 0 ? (
                <option value="">
                  {isEn ? 'No FortiGate connector configured' : 'کانکتور فورتی‌گیت یافت نشد'}
                </option>
              ) : (
                connectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.baseUrl}
                    {c.username ? ` · ${c.username}` : ''})
                  </option>
                ))
              )}
            </select>

            {/* Optional VDOM selector */}
            {activeSnapshot?.system?.availableVdoms && activeSnapshot.system.availableVdoms.length > 1 && (
              <select
                value={selectedVdom}
                onChange={(e) => setSelectedVdom(e.target.value)}
                className={`px-2.5 py-2 rounded-lg text-xs font-mono ${inputCls}`}
                aria-label="VDOM"
              >
                <option value="">{isEn ? 'Default VDOM' : 'VDOM پیش‌فرض'}</option>
                {activeSnapshot.system.availableVdoms.map((vd) => (
                  <option key={vd} value={vd}>
                    {vd}
                  </option>
                ))}
              </select>
            )}

            {/* Auto-poll interval when in Live mode */}
            {timeRange === 'live' && (
              <select
                value={pollIntervalMs}
                onChange={(e) => setPollIntervalMs(Number(e.target.value) as LivePollInterval)}
                className={`px-2.5 py-2 rounded-lg text-xs font-medium ${inputCls}`}
                aria-label={isEn ? 'Live Refresh Interval' : 'بازه بروزرسانی زنده'}
              >
                <option value={5000}>{isEn ? 'Live · 5s' : 'زنده · ۵ ثانیه'}</option>
                <option value={10000}>{isEn ? 'Live · 10s' : 'زنده · ۱۰ ثانیه'}</option>
                <option value={30000}>{isEn ? 'Live · 30s' : 'زنده · ۳۰ ثانیه'}</option>
                <option value={0}>{isEn ? 'Manual Only' : 'دستی'}</option>
              </select>
            )}

            {/* Manual refresh */}
            <button
              type="button"
              onClick={() => void runMonitorFetch({ isInitial: false })}
              disabled={loading || refreshing || !selectedConnectorId}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
            </button>

            {/* RBAC-gated Unified Report Export Menu (Rule #24) */}
            {canExportReports ? (
              <ReportExportMenuButton
                label={isEn ? 'Export' : 'خروجی'}
                busyLabel={
                  exportingFormat === 'pdf'
                    ? isEn
                      ? 'Preparing PDF...'
                      : 'در حال آماده‌سازی...'
                    : isEn
                      ? 'Exporting...'
                      : 'در حال تولید...'
                }
                menuTitle={isEn ? 'Select Export Format' : 'انتخاب نوع خروجی گزارش'}
                statusBadge={
                  focusUser
                    ? isEn
                      ? 'Focused User'
                      : 'نمای کاربر انتخابی'
                    : isEn
                      ? `Window: ${timeRange}`
                      : `بازه: ${timeRange}`
                }
                isLightMode={isLightMode}
                isRtl={!isEn}
                disabled={!activeSnapshot}
                busy={Boolean(exportingFormat)}
                options={[
                  {
                    id: 'html',
                    label: isEn ? 'Interactive HTML Report' : 'گزارش تعاملی HTML',
                    description: isEn
                      ? 'Standalone formatted FortiGate report (Global or Focused User)'
                      : 'گزارش شکیل و مستقل HTML مطابق نمای کلی یا کاربر انتخاب‌شده',
                    icon: <FileCode2 className="w-4 h-4" />,
                    tone: 'sky',
                    badge: 'HTML',
                    onSelect: () => handleExportReport('html'),
                  },
                  {
                    id: 'pdf',
                    label: isEn ? 'Print / Save as PDF' : 'چاپ / ذخیره PDF',
                    description: isEn
                      ? 'Formatted A4 print-ready report via hidden print frame'
                      : 'نسخه استاندارد A4 آماده چاپ یا ذخیره PDF از طریق فریم مخفی',
                    icon: <Printer className="w-4 h-4" />,
                    tone: 'violet',
                    badge: 'PDF',
                    onSelect: () => handleExportReport('pdf'),
                  },
                  {
                    id: 'csv',
                    label: isEn ? 'Users & Traffic CSV' : 'فایل اکسل / CSV کاربران و ترافیک',
                    description: isEn
                      ? 'UTF-8 spreadsheet of active users, sessions, bandwidth & blocks'
                      : 'خروجی اکسل کاربران فعال، سشن‌ها، مصرف ترافیک و رویدادهای مسدودشده',
                    icon: <FileSpreadsheet className="w-4 h-4" />,
                    tone: 'emerald',
                    badge: 'CSV',
                    onSelect: handleExportCsvSnapshot,
                  },
                  {
                    id: 'json',
                    label: isEn ? 'Live Snapshot JSON' : 'داده کامل JSON',
                    description: isEn
                      ? 'Full FortiGate telemetry, WAN links, VPN, websites & apps JSON'
                      : 'خروجی ساختاریافته JSON شامل ترافیک، WAN، VPN، وب‌سایت‌ها و اپلیکیشن‌ها',
                    icon: <FileJson className="w-4 h-4" />,
                    tone: 'amber',
                    badge: 'JSON',
                    onSelect: handleExportJsonSnapshot,
                  },
                ]}
              />
            ) : (
              <span
                title={
                  isEn
                    ? 'Export disabled by Access Policy (requires canExportHelpdeskFortigateReports)'
                    : 'دریافت خروجی گزارش توسط پالیسی دسترسی محدود شده است (نیازمند مجوز canExportHelpdeskFortigateReports)'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 opacity-75 ${
                  isLightMode
                    ? 'border-slate-200 bg-slate-100 text-slate-500'
                    : 'border-slate-800 bg-slate-950 text-slate-500'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isEn ? 'Export Locked' : 'خروجی محدود (RBAC)'}</span>
              </span>
            )}

            {onNavigateToFortigateInspector && (
              <button
                type="button"
                onClick={onNavigateToFortigateInspector}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition cursor-pointer whitespace-nowrap shrink-0 ${
                  isLightMode
                    ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                    : 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-orange-400" />
                <span>{isEn ? 'User/IP Inspector' : 'بازرس تک‌کاربر/IP'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: FortiGate-Native Window Switcher + Single-User Focus Mode */}
        <div className={`mt-4 pt-3 border-t ${dividerCls} flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3`}>
          {/* Segmented FortiGate-Native Time Window */}
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs font-medium flex items-center gap-1 ${textSecondary}`}>
              <Clock className="w-3.5 h-3.5" />
              <span>{isEn ? 'Window:' : 'بازه زمانی:'}</span>
            </span>
            <div className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-lg ${isLightMode ? 'bg-slate-100' : 'bg-slate-950 border border-slate-800'}`}>
              {(
                [
                  { id: 'live', labelEn: 'Live', labelFa: 'زنده' },
                  { id: '1h', labelEn: '1H', labelFa: '۱ ساعت' },
                  { id: '24h', labelEn: '24H', labelFa: '۲۴ ساعت' },
                  { id: '7d', labelEn: '7D', labelFa: '۷ روز' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTimeRange(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    timeRange === opt.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : isLightMode
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {isEn ? opt.labelEn : opt.labelFa}
                </button>
              ))}
            </div>

            {timeRange !== 'live' && activeSnapshot && (
              <span className={`text-xs font-mono tabular-nums ${textSecondary}`}>
                {(() => {
                  const pts = activeSnapshot.trafficHistory?.length || 0;
                  const meta = activeSnapshot.windowMeta;
                  const src = activeSnapshot.trafficHistorySource;
                  if (src === 'fortios_traffic_logs') {
                    return isEn
                      ? `FortiOS traffic logs (${pts} buckets · ${meta?.logRowsScanned ?? 0} logs${meta?.fortiviewRecordsUsed ? ` · ${meta.fortiviewRecordsUsed} FortiView` : ''})`
                      : `لاگ ترافیک فورتی‌گیت (${pts} بازه · ${meta?.logRowsScanned ?? 0} لاگ${meta?.fortiviewRecordsUsed ? ` · ${meta.fortiviewRecordsUsed} FortiView` : ''})`;
                  }
                  if (src === 'fortios_interface_history' || pts > 0) {
                    return isEn
                      ? `FortiOS traffic-history (${pts} pts${meta?.logRowsScanned ? ` · ${meta.logRowsScanned} logs` : ''}${meta?.fortiviewRecordsUsed ? ` · ${meta.fortiviewRecordsUsed} FortiView` : ''})`
                      : `تاریخچه بومی فورتی‌گیت (${pts} نقطه${meta?.logRowsScanned ? ` · ${meta.logRowsScanned} لاگ` : ''}${meta?.fortiviewRecordsUsed ? ` · ${meta.fortiviewRecordsUsed} FortiView` : ''})`;
                  }
                  return isEn
                    ? `0 chart pts · ${meta?.logRowsScanned ?? 0} logs · ${meta?.fortiviewRecordsUsed ?? 0} FortiView`
                    : `۰ نقطه نمودار · ${meta?.logRowsScanned ?? 0} لاگ · ${meta?.fortiviewRecordsUsed ?? 0} FortiView`;
                })()}
              </span>
            )}
          </div>

          {/* Single-User Focus Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs font-medium flex items-center gap-1 ${textSecondary}`}>
              <Crosshair className="w-3.5 h-3.5 text-amber-500" />
              <span>{isEn ? 'Focus Dashboard on User:' : 'تمرکز کل داشبورد روی یک کاربر:'}</span>
            </span>
            <select
              value={focusUser}
              onChange={(e) => setFocusUser(e.target.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium min-w-[210px] ${inputCls}`}
            >
              <option value="">
                {isEn ? 'All Users (Global Firewall Overview)' : 'همه کاربران (نمای کلی فایروال)'}
              </option>
              {availableFocusUsers.map((u) => (
                <option key={u.key} value={u.key}>
                  {u.label} {u.ip && u.ip !== '-' ? `— ${u.ip}` : ''}
                </option>
              ))}
            </select>
            {focusUser && (
              <button
                type="button"
                onClick={() => setFocusUser('')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isEn ? 'Exit User Focus' : 'بازگشت به نمای کلی'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Empty Connectors State */}
      {connectors.length === 0 && !loading && (
        <div className={`rounded-xl p-8 text-center ${cardBg}`}>
          <Network className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h3 className={`text-base font-bold mb-1 ${textPrimary}`}>
            {isEn ? 'No Enabled FortiGate API Connectors' : 'هیچ کانکتور فعال فورتی‌گیت تعریف نشده است'}
          </h3>
          <p className={`text-xs max-w-xl mx-auto mb-4 ${textSecondary}`}>
            {isEn
              ? 'Please add and test a FortiGate REST API connector in Settings -> API Integrations first so live bandwidth, users, VPN tunnels, and websites can be monitored.'
              : 'ابتدا در بخش تنظیمات عمومی -> یکپارچه‌سازی API یک کانکتور فورتی‌گیت (FortiGate REST API) اضافه و تست کنید تا ترافیک، کاربران، VPN و سایت‌ها پایش شوند.'}
          </p>
          {onNavigateToApiSettings && (
            <button
              type="button"
              onClick={onNavigateToApiSettings}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white cursor-pointer"
            >
              {isEn ? 'Open API Settings' : 'ورود به تنظیمات API'}
            </button>
          )}
        </div>
      )}

      {/* Explicit Error Alert */}
      {errorMsg && (
        <div className="rounded-xl p-4 border border-rose-500/40 bg-rose-500/10 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className={`text-xs leading-relaxed ${isLightMode ? 'text-rose-800' : 'text-rose-200'}`}>
            <div className={`font-bold mb-0.5 ${isLightMode ? 'text-rose-900' : 'text-rose-300'}`}>
              {isEn ? 'FortiGate API Connection Notice' : 'خطا در ارتباط با API فورتی‌گیت'}
            </div>
            <div>{errorMsg}</div>
          </div>
        </div>
      )}

      {/* De-authentication Result Feedback Banner */}
      {deauthNotice && (
        <div
          className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 text-xs ${
            deauthNotice.ok
              ? isLightMode
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : isLightMode
              ? 'bg-rose-50 border-rose-300 text-rose-800'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {deauthNotice.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{deauthNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setDeauthNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Report Export Feedback Banner */}
      {exportNotice && (
        <div
          className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 text-xs ${
            exportNotice.type === 'success'
              ? isLightMode
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : isLightMode
              ? 'bg-rose-50 border-rose-300 text-rose-800'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {exportNotice.type === 'success' ? (
              <Download className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{exportNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Single-User Focus Active Banner */}
      {focusedUserKey && (
        <div
          className={`rounded-xl p-4 border ${
            isLightMode ? 'bg-amber-50 border-amber-300' : 'bg-amber-500/10 border-amber-500/30'
          } flex flex-col md:flex-row md:items-center md:justify-between gap-3`}
        >
          <div className="flex items-start gap-3">
            <UserCheck className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <div className={`text-sm font-bold ${textPrimary}`}>
                {isEn
                  ? `Single-User Focus Mode: ${focusedLiveUser?.displayName || focusUser}`
                  : `حالت تمرکز تک‌کاربر: ${focusedLiveUser?.displayName || focusUser}`}
              </div>
              <div className={`text-xs mt-1 flex flex-wrap items-center gap-3 ${textSecondary}`}>
                <span>
                  {isEn ? 'Primary IP:' : 'IP اصلی:'}{' '}
                  {renderIpButton(focusedLiveUser?.primaryIp || '-')}
                </span>
                {focusedLiveUser?.vpnTunnelIp && (
                  <span>
                    {isEn ? 'VPN Tunnel IP:' : 'IP تونل VPN:'}{' '}
                    {renderIpButton(focusedLiveUser.vpnTunnelIp)}
                  </span>
                )}
                {focusedLiveUser?.authMethod && (
                  <span>
                    {isEn ? 'Auth:' : 'احراز هویت:'}{' '}
                    <strong className={textPrimary}>
                      {focusedLiveUser.authMethod}
                    </strong>
                  </span>
                )}
                {focusedLiveUser?.groups && focusedLiveUser.groups.length > 0 && (
                  <span>
                    {isEn ? 'Groups:' : 'گروه‌ها:'} {focusedLiveUser.groups.join(', ')}
                  </span>
                )}
                {(focusedLiveUser?.authDurationSec ?? focusedLiveUser?.durationSec) !== null &&
                  (focusedLiveUser?.authDurationSec ?? focusedLiveUser?.durationSec) !== undefined && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[11px] ${
                        isLightMode
                          ? 'bg-sky-50 border-sky-200 text-sky-800'
                          : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {isEn ? 'Auth Duration:' : 'مدت Auth:'}{' '}
                      {formatDuration(
                        focusedLiveUser?.authDurationSec ?? focusedLiveUser?.durationSec,
                        isEn
                      )}
                    </span>
                  )}
                {focusedLiveUser?.vpnDurationSec !== null &&
                  focusedLiveUser?.vpnDurationSec !== undefined && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[11px] ${
                        isLightMode
                          ? 'bg-violet-50 border-violet-200 text-violet-800'
                          : 'bg-violet-500/15 border-violet-500/30 text-violet-300'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {isEn ? 'VPN Uptime:' : 'مدت اتصال VPN:'}{' '}
                      {formatDuration(focusedLiveUser.vpnDurationSec, isEn)}
                    </span>
                  )}
              </div>
            </div>
          </div>
          <div className="text-xs font-mono tabular-nums text-amber-400">
            {isEn
              ? 'Dashboard metrics & sites scoped to this user'
              : 'تمام نمودارها، سایت‌ها و جدول‌ها برای این کاربر فیلتر شدند'}
          </div>
        </div>
      )}

      {/* Primary KPI Strip */}
      {(activeSnapshot || loading) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* KPI 1: Internet / User Bandwidth */}
          <div className={`rounded-xl p-4 ${cardBg}`}>
            <div className={`text-xs font-medium mb-2 flex items-center justify-between ${textSecondary}`}>
              <span>
                {focusedUserKey
                  ? isEn
                    ? 'User Bandwidth & Volume'
                    : 'پهنای باند و حجم کاربر'
                  : isEn
                  ? 'Internet / WAN Bandwidth'
                  : 'پهنای باند کل اینترنت (WAN)'}
              </span>
              <Activity className="w-4 h-4 text-teal-500" />
            </div>
            {focusedUserKey ? (
              <div className="space-y-1.5">
                <div className={`text-xl font-bold font-mono tabular-nums ${textPrimary}`} dir="ltr">
                  {formatBytes(focusedLiveUser?.totalBytes ?? 0)}
                </div>
                <div className={`text-xs font-mono tabular-nums flex items-center gap-3 ${textSecondary}`} dir="ltr">
                  <span className="text-emerald-400">
                    ↓ {formatBps(focusedLiveUser?.rxBps ?? (timeRange !== 'live' ? windowRateFallback.avgRx : null))}
                  </span>
                  <span className="text-sky-400">
                    ↑ {formatBps(focusedLiveUser?.txBps ?? (timeRange !== 'live' ? windowRateFallback.avgTx : null))}
                  </span>
                  {timeRange !== 'live' && focusedLiveUser?.rxBps === null && windowRateFallback.avgRx !== null && (
                    <span className="text-[10px] opacity-80">
                      ({isEn ? `${timeRange.toUpperCase()} avg` : `میانگین ${timeRange.toUpperCase()}`})
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                {(() => {
                  const displayRx =
                    activeSnapshot?.wanSummary?.totalRxBps ??
                    (timeRange !== 'live' ? windowRateFallback.avgRx : null);
                  const displayTx =
                    activeSnapshot?.wanSummary?.totalTxBps ??
                    (timeRange !== 'live' ? windowRateFallback.avgTx : null);
                  const usingWindowAvg =
                    timeRange !== 'live' &&
                    activeSnapshot?.wanSummary?.totalRxBps === null &&
                    windowRateFallback.avgRx !== null;
                  return (
                    <>
                      <div className={`text-xl font-bold font-mono tabular-nums flex flex-wrap items-center gap-2 ${textPrimary}`} dir="ltr">
                        <span className="text-emerald-400">
                          ↓ {formatBps(displayRx)}
                        </span>
                        <span className={textSecondary}>/</span>
                        <span className="text-sky-400">
                          ↑ {formatBps(displayTx)}
                        </span>
                        {usingWindowAvg && (
                          <span className={`text-[10px] font-normal ${textSecondary}`}>
                            ({isEn ? `${timeRange.toUpperCase()} avg` : `میانگین ${timeRange.toUpperCase()}`})
                          </span>
                        )}
                      </div>
                      <div className={`text-xs ${textSecondary} flex items-center justify-between`}>
                        <span>
                          {isEn ? 'WAN Links:' : 'لینک‌های اینترنت:'}{' '}
                          <strong className={`font-mono tabular-nums ${textPrimary}`}>
                            {activeSnapshot?.wanSummary?.upWanCount ?? 0}/
                            {activeSnapshot?.wanSummary?.totalWanCount ?? 0}
                          </strong>{' '}
                          {isEn ? 'UP' : 'فعال'}
                        </span>
                        <span className="font-mono tabular-nums" dir="ltr">
                          {formatBytes(
                            (activeSnapshot?.wanSummary?.totalTxBytes || 0) +
                              (activeSnapshot?.wanSummary?.totalRxBytes || 0)
                          )}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          {/* KPI 2: Authenticated Users */}
          <div className={`rounded-xl p-4 ${cardBg}`}>
            <div className={`text-xs font-medium mb-2 flex items-center justify-between ${textSecondary}`}>
              <span>{isEn ? 'Authenticated Users Now' : 'کاربران احرازهویت‌شده (Auth)'}</span>
              <UserCheck className="w-4 h-4 text-sky-500" />
            </div>
            <div className={`text-2xl font-bold font-mono tabular-nums ${textPrimary}`}>
              {focusedUserKey
                ? (focusedLiveUser?.isAuthenticated
                    ? isEn
                      ? 'Authenticated'
                      : 'متصل (Auth)'
                    : isEn
                    ? 'Unauthenticated'
                    : 'بدون Auth')
                : activeSnapshot?.counts?.authenticatedUsers ?? 0}
            </div>
            <div className={`text-xs mt-1.5 flex flex-wrap items-center justify-between gap-1.5 ${textSecondary}`}>
              {focusedUserKey ? (
                <>
                  <span>{`${isEn ? 'Method:' : 'روش:'} ${focusedLiveUser?.authMethod || '—'}`}</span>
                  {focusedLiveUser?.authDurationSec !== null &&
                    focusedLiveUser?.authDurationSec !== undefined && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-400">
                        <Clock className="w-3 h-3" />
                        {formatDuration(focusedLiveUser.authDurationSec, isEn)}
                      </span>
                    )}
                </>
              ) : (
                <span>
                  {isEn
                    ? `FSSO: ${activeSnapshot?.counts?.fssoUsers ?? 0} · Firewall Auth: ${activeSnapshot?.counts?.firewallAuthUsers ?? 0}`
                    : `FSSO: ${activeSnapshot?.counts?.fssoUsers ?? 0} · فایروال: ${activeSnapshot?.counts?.firewallAuthUsers ?? 0}`}
                </span>
              )}
            </div>
          </div>

          {/* KPI 3: VPN Connected Users */}
          <div className={`rounded-xl p-4 ${cardBg}`}>
            <div className={`text-xs font-medium mb-2 flex items-center justify-between ${textSecondary}`}>
              <span>{isEn ? 'VPN Connected Users' : 'کاربران متصل به VPN'}</span>
              <Lock className="w-4 h-4 text-violet-500" />
            </div>
            <div className={`text-2xl font-bold font-mono tabular-nums ${textPrimary}`}>
              {focusedUserKey
                ? (focusedLiveUser?.isVpnConnected
                    ? isEn
                      ? 'VPN Active'
                      : 'متصل به VPN'
                    : isEn
                    ? 'Offline'
                    : 'عدم اتصال VPN')
                : activeSnapshot?.counts?.vpnUsers ?? 0}
            </div>
            <div className={`text-xs mt-1.5 flex flex-wrap items-center justify-between gap-1.5 ${textSecondary}`}>
              {focusedUserKey ? (
                <>
                  <span>{`${isEn ? 'Tunnel IP:' : 'IP تونل:'} ${focusedLiveUser?.vpnTunnelIp || '—'}`}</span>
                  {focusedLiveUser?.vpnDurationSec !== null &&
                    focusedLiveUser?.vpnDurationSec !== undefined && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-violet-400">
                        <Clock className="w-3 h-3" />
                        {formatDuration(focusedLiveUser.vpnDurationSec, isEn)}
                      </span>
                    )}
                </>
              ) : (
                <span>
                  {`SSL-VPN: ${activeSnapshot?.counts?.sslVpnUsers ?? 0} · IPsec: ${activeSnapshot?.counts?.ipsecVpnUsers ?? 0}`}
                </span>
              )}
            </div>
          </div>

          {/* KPI 4: Firewall Load / Sessions & Blocks */}
          <div className={`rounded-xl p-4 ${cardBg}`}>
            <div className={`text-xs font-medium mb-2 flex items-center justify-between ${textSecondary}`}>
              <span>{isEn ? 'Sessions, System & Blocks' : 'نشست‌ها، منابع فایروال و بلاک‌ها'}</span>
              <ShieldAlert className="w-4 h-4 text-amber-500" />
            </div>
            <div className={`text-xl font-bold font-mono tabular-nums flex items-center gap-3 ${textPrimary}`}>
              <span>
                {focusedUserKey
                  ? focusedLiveUser?.sessionCount ?? 0
                  : activeSnapshot?.system?.sessionCount ?? activeSnapshot?.counts?.activeSessions ?? 0}{' '}
                <span className={`text-xs font-normal ${textSecondary}`}>
                  {isEn ? 'sessions' : 'نشست'}
                </span>
              </span>
              <span className="text-rose-400 text-sm">
                {focusedUserKey
                  ? focusedLiveUser?.blockedCount ?? 0
                  : activeSnapshot?.counts?.blockedEvents ?? 0}{' '}
                <span className="text-xs font-normal">{isEn ? 'blocked' : 'مسدود'}</span>
              </span>
            </div>
            <div className={`text-xs mt-1.5 font-mono tabular-nums ${textSecondary}`}>
              {isEn ? 'CPU' : 'پردازنده'}:{' '}
              {activeSnapshot?.system?.cpuPct !== null && activeSnapshot?.system?.cpuPct !== undefined
                ? `${activeSnapshot.system.cpuPct}%`
                : '—'}{' '}
              · {isEn ? 'RAM' : 'حافظه'}:{' '}
              {activeSnapshot?.system?.memoryPct !== null && activeSnapshot?.system?.memoryPct !== undefined
                ? `${activeSnapshot.system.memoryPct}%`
                : '—'}{' '}
              · {isEn ? 'Banned' : 'بن‌شده'}: {activeSnapshot?.counts?.bannedIps ?? 0}
            </div>
          </div>
        </div>
      )}

      {/* Charts Row: Bandwidth Time-Series + Top Bandwidth Users */}
      {activeSnapshot && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Chart 1: WAN / Focused User Bandwidth Line Chart (7 cols) */}
          <div className={`xl:col-span-7 rounded-xl p-4 flex flex-col justify-between ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className={`text-sm font-bold ${textPrimary}`}>
                  {focusedUserKey
                    ? isEn
                      ? `Bandwidth Timeline — ${focusedLiveUser?.username || focusUser}`
                      : `نمودار پهنای باند کاربر — ${focusedLiveUser?.username || focusUser}`
                    : isEn
                    ? 'Internet / WAN Bandwidth Utilization (TX / RX)'
                    : 'نمودار مصرف پهنای باند اینترنت (ارسال / دریافت)'}
                </h2>
                <p className={`text-xs ${textSecondary}`}>
                  {timeRange === 'live'
                    ? validRatePoints.length === 0
                      ? isEn
                        ? 'Collecting consecutive FortiOS byte-counter samples to calculate authentic Mbps rate...'
                        : 'در حال دریافت دومین نمونه شمارنده واقعی فورتی‌گیت برای محاسبه نرخ دقیق Mbps...'
                      : validRatePoints.length === 1
                      ? isEn
                        ? '1 live sample recorded — next poll extends curve (counter-delta verified)'
                        : '۱ نمونه زنده ثبت شد — در نمونه‌برداری بعدی منحنی تکمیل می‌شود'
                      : isEn
                      ? `${validRatePoints.length} live samples (counter-delta verified)`
                      : `${validRatePoints.length} نمونه زنده واقعی (محاسبه از اختلاف شمارنده)`
                    : focusedUserKey
                    ? isEn
                      ? `${validRatePoints.length} user activity timeline buckets from FortiOS logs (${timeRange})`
                      : `${validRatePoints.length} بازه ترافیک واقعی کاربر از لاگ‌های فورتی‌گیت (${timeRange})`
                    : activeSnapshot?.trafficHistorySource === 'fortios_traffic_logs'
                    ? isEn
                      ? `${validRatePoints.length} intervals aggregated from FortiOS forward traffic logs (${timeRange.toUpperCase()})`
                      : `${validRatePoints.length} بازه زمانی استخراج‌شده از لاگ‌های ترافیک فورتی‌گیت (${timeRange.toUpperCase()})`
                    : isEn
                    ? `${validRatePoints.length} FortiGate native traffic-history points (${timeRange.toUpperCase()})`
                    : `${validRatePoints.length} نقطه مستقیم از تاریخچه فورتی‌گیت (${timeRange.toUpperCase()})`}
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400 inline-block" />
                  <span>{isEn ? 'Download (RX)' : 'دریافت (RX)'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-sky-400">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 inline-block" />
                  <span>{isEn ? 'Upload (TX)' : 'ارسال (TX)'}</span>
                </span>
              </div>
            </div>

            {validRatePoints.length === 0 ? (
              <div className={`h-[220px] rounded-lg px-4 text-center flex items-center justify-center text-xs ${subSurface} ${textSecondary}`}>
                {loading || refreshing
                  ? isEn
                    ? 'Sampling real FortiGate interface counters & historical telemetry...'
                    : 'در حال دریافت شمارنده‌ها و داده‌های بازه زمانی از فورتی‌گیت...'
                  : timeRange === 'live'
                  ? focusedUserKey
                    ? isEn
                      ? 'Waiting for live session delta samples for this user (no simulated curves shown).'
                      : 'در انتظار دریافت نمونه زنده ترافیک برای این کاربر (داده ساختگی نمایش داده نمی‌شود).'
                    : isEn
                    ? 'Waiting for next sample pair (no simulated curves shown).'
                    : 'در انتظار دریافت نمونه بعدی برای رسم نمودار واقعی (داده ساختگی نمایش داده نمی‌شود).'
                  : focusedUserKey
                  ? isEn
                    ? 'No time-bucketed traffic log samples found for this user in this window.'
                    : 'هیچ داده زمانی ترافیک برای این کاربر در لاگ‌های این بازه یافت نشد.'
                  : isEn
                  ? `FortiGate returned 0 traffic-history points (${activeSnapshot?.windowMeta?.logRowsScanned ?? 0} traffic logs scanned) for ${timeRange.toUpperCase()}. Enable "set monitor-bandwidth enable" on WAN interfaces or verify FortiOS disk/memory logging, or switch Window to Live.`
                  : `فورتی‌گیت برای بازه ${timeRange.toUpperCase()} نقطه‌ای در traffic-history برنگرداند (${activeSnapshot?.windowMeta?.logRowsScanned ?? 0} لاگ بررسی شد). گزینه «set monitor-bandwidth enable» را روی اینترفیس WAN یا لاگ‌گیری دیسک/حافظه فورتی‌گیت بررسی کنید یا از حالت زنده استفاده کنید.`}
              </div>
            ) : (
              <div className="relative" dir="ltr">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-[220px] select-none overflow-visible"
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  {/* Grid lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padT + innerH * (1 - ratio);
                    const tickVal = maxBpsVal * ratio;
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={chartW - padR}
                          y2={y}
                          stroke={isLightMode ? '#e2e8f0' : '#1e293b'}
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className={`text-[10px] font-mono ${isLightMode ? 'fill-slate-500' : 'fill-slate-400'}`}
                        >
                          {formatBps(tickVal).replace(' Mbps', 'M').replace(' Kbps', 'K')}
                        </text>
                      </g>
                    );
                  })}

                  {/* RX & TX lines */}
                  {rxPolyline && (
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={rxPolyline}
                    />
                  )}
                  {txPolyline && (
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={txPolyline}
                    />
                  )}

                  {/* Single valid point dots */}
                  {chartSeries.length === 1 && (
                    <>
                      {chartSeries[0].rxBps !== null && (
                        <circle
                          cx={padL + innerW / 2}
                          cy={padT + innerH - Math.min(1, Math.max(0, (chartSeries[0].rxBps || 0) / maxBpsVal)) * innerH}
                          r="4"
                          fill="#10b981"
                        />
                      )}
                      {chartSeries[0].txBps !== null && (
                        <circle
                          cx={padL + innerW / 2}
                          cy={padT + innerH - Math.min(1, Math.max(0, (chartSeries[0].txBps || 0) / maxBpsVal)) * innerH}
                          r="4"
                          fill="#38bdf8"
                        />
                      )}
                    </>
                  )}

                  {/* Hover vertical slices */}
                  {chartSeries.map((pt, idx) => {
                    const x =
                      chartSeries.length === 1
                        ? padL + innerW / 2
                        : padL + (idx / Math.max(1, chartSeries.length - 1)) * innerW;
                    const sliceW = Math.max(8, innerW / Math.max(1, chartSeries.length));
                    return (
                      <g key={pt.timestamp + idx} onMouseEnter={() => setHoverIdx(idx)}>
                        <rect
                          x={x - sliceW / 2}
                          y={padT}
                          width={sliceW}
                          height={innerH}
                          fill="transparent"
                        />
                        {hoverIdx === idx && (
                          <line
                            x1={x}
                            y1={padT}
                            x2={x}
                            y2={padT + innerH}
                            stroke={isLightMode ? '#64748b' : '#94a3b8'}
                            strokeDasharray="2 2"
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* Start / Mid / End X-axis labels */}
                  {[0, Math.floor(chartSeries.length / 2), chartSeries.length - 1]
                    .filter((i, pos, arr) => chartSeries[i] && arr.indexOf(i) === pos)
                    .map((idx) => {
                      const x =
                        chartSeries.length === 1
                          ? padL + innerW / 2
                          : padL + (idx / Math.max(1, chartSeries.length - 1)) * innerW;
                      return (
                        <text
                          key={idx}
                          x={x}
                          y={chartH - 6}
                          textAnchor={
                            chartSeries.length === 1
                              ? 'middle'
                              : idx === 0
                              ? 'start'
                              : idx === chartSeries.length - 1
                              ? 'end'
                              : 'middle'
                          }
                          className={`text-[10px] font-mono ${isLightMode ? 'fill-slate-500' : 'fill-slate-400'}`}
                        >
                          {formatShortTime(
                            chartSeries[idx].timestamp,
                            true,
                            timeRange === '7d' || timeRange === '24h'
                          )}
                        </text>
                      );
                    })}
                </svg>

                {hoverIdx !== null && chartSeries[hoverIdx] && (
                  <div
                    className={`mt-1 px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums flex flex-wrap items-center justify-between gap-3 ${subSurface}`}
                  >
                    <span className={textSecondary}>
                      {formatShortTime(chartSeries[hoverIdx].timestamp, isEn, true)}
                    </span>
                    <span className="text-emerald-400">
                      RX: {formatBps(chartSeries[hoverIdx].rxBps)}
                    </span>
                    <span className="text-sky-400">
                      TX: {formatBps(chartSeries[hoverIdx].txBps)}
                    </span>
                    <span className={textSecondary}>
                      Auth: {chartSeries[hoverIdx].authUsers} · VPN: {chartSeries[hoverIdx].vpnUsers}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Chart 2: Top Bandwidth Users Bar Visualization (5 cols) */}
          <div className={`xl:col-span-5 rounded-xl p-4 flex flex-col justify-between ${cardBg}`}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className={`text-sm font-bold ${textPrimary}`}>
                  {focusedUserKey
                    ? isEn
                      ? 'Top Sites Visited by Selected User'
                      : 'پربازدیدترین سایت‌های این کاربر'
                    : isEn
                    ? 'Top Bandwidth Consumers'
                    : 'کاربران دارای بیشترین مصرف پهنای باند'}
                </h2>
                <p className={`text-xs ${textSecondary}`}>
                  {focusedUserKey
                    ? isEn
                      ? 'Ranked by hits and observed byte volume'
                      : 'مرتب‌شده بر اساس تعداد درخواست و حجم ترافیک'
                    : isEn
                    ? 'Click username to focus · Click IP for Endpoint HelpDesk'
                    : 'کلیک روی نام برای تمرکز · کلیک روی IP برای عیب‌یابی سیستم'}
                </p>
              </div>
            </div>

            {focusedUserKey ? (
              displayedTopWebsites.length === 0 ? (
                <div className={`h-[220px] rounded-lg flex items-center justify-center text-xs ${subSurface} ${textSecondary}`}>
                  {isEn ? 'No website records captured for this user yet.' : 'رکورد بازدید وب‌سایتی برای این کاربر در این بازه یافت نشد.'}
                </div>
              ) : (
                <div className="space-y-2.5 overflow-y-auto max-h-[240px] pr-1">
                  {displayedTopWebsites.slice(0, 7).map((site) => {
                    const maxHits = Math.max(1, displayedTopWebsites[0]?.hits || 1);
                    const pct = Math.max(6, Math.round((site.hits / maxHits) * 100));
                    return (
                      <div key={site.domain} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={`font-mono truncate ${textPrimary}`} dir="ltr">
                            {site.domain}
                          </span>
                          <span className={`font-mono tabular-nums shrink-0 ${textSecondary}`}>
                            {site.hits} {isEn ? 'hits' : 'بازدید'} · {formatBytes(site.totalBytes)}
                          </span>
                        </div>
                        <div className={`h-2 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-100' : 'bg-slate-800'}`}>
                          <div
                            className={`h-full rounded-full ${
                              site.blockedCount > 0 ? 'bg-rose-500' : 'bg-teal-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : displayedTopUsers.length === 0 ? (
              <div className={`h-[220px] rounded-lg flex items-center justify-center text-xs ${subSurface} ${textSecondary}`}>
                {isEn ? 'No active user bandwidth data available.' : 'داده مصرف پهنای باند کاربران هنوز دریافت نشده است.'}
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto max-h-[240px] pr-1">
                {displayedTopUsers.slice(0, 7).map((u) => {
                  const pct = Math.max(6, Math.round((u.totalBytes / maxUserBytes) * 100));
                  const userDurationSec = u.durationSec ?? u.vpnDurationSec ?? u.authDurationSec ?? null;
                  return (
                    <div key={u.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => setFocusUser(u.username)}
                            className={`font-semibold truncate hover:text-teal-400 transition cursor-pointer ${textPrimary}`}
                            title={isEn ? 'Focus dashboard on this user' : 'تمرکز داشبورد روی این کاربر'}
                          >
                            {u.username}
                          </button>
                          {renderIpButton(u.primaryIp, true)}
                          {userDurationSec !== null && (
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono tabular-nums shrink-0 ${
                                isLightMode
                                  ? 'bg-slate-100 border-slate-200 text-slate-700'
                                  : 'bg-slate-800/80 border-slate-700 text-slate-300'
                              }`}
                              title={
                                isEn
                                  ? `Connected duration: ${formatDuration(userDurationSec, true)}`
                                  : `مدت زمان اتصال: ${formatDuration(userDurationSec, false)}`
                              }
                            >
                              <Clock className="w-2.5 h-2.5 text-teal-500" />
                              {formatDuration(userDurationSec, isEn)}
                            </span>
                          )}
                        </div>
                        <span className={`font-mono tabular-nums shrink-0 ${textSecondary}`} dir="ltr">
                          {formatBytes(u.totalBytes)}
                          {u.rxBps !== null || u.txBps !== null
                            ? ` (${formatBps((u.rxBps || 0) + (u.txBps || 0))})`
                            : ''}
                        </span>
                      </div>
                      <div className={`h-2 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-100' : 'bg-slate-800'}`}>
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* WAN / Internet Links Status Grid */}
      {activeSnapshot && (
        <div className={`rounded-xl p-4 ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-500" />
              <h2 className={`text-sm font-bold ${textPrimary}`}>
                {isEn ? 'Internet / WAN Links & Interface Bandwidth' : 'وضعیت لینک‌های اینترنت (WAN) و پهنای باند اینترفیس‌ها'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAllInterfaces((v) => !v)}
              className={`text-xs font-medium underline decoration-dotted cursor-pointer ${textSecondary} hover:text-teal-400`}
            >
              {showAllInterfaces
                ? isEn
                  ? 'Show WAN Links Only'
                  : 'نمایش فقط لینک‌های اینترنت (WAN)'
                : isEn
                ? `Show All Interfaces (${activeSnapshot.interfaces.length})`
                : `نمایش تمام اینترفیس‌ها (${activeSnapshot.interfaces.length})`}
            </button>
          </div>

          {displayedInterfaces.length === 0 ? (
            <p className={`text-xs ${textSecondary}`}>
              {isEn ? 'No interface telemetry returned by FortiGate.' : 'اطلاعات اینترفیس از فورتی‌گیت دریافت نشد.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {displayedInterfaces.map((iface: FortigateMonitorWanLink) => (
                <div key={iface.name} className={`rounded-lg p-3 ${subSurface}`}>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="min-w-0">
                      <div className={`text-xs font-bold font-mono truncate ${textPrimary}`}>
                        {iface.name}
                        {iface.alias ? ` · ${iface.alias}` : ''}
                      </div>
                      <div className={`text-[11px] font-mono ${textSecondary}`} dir="ltr">
                        {iface.ip || iface.role.toUpperCase()}
                        {iface.speedMbps ? ` · ${iface.speedMbps} Mbps` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openInterfaceChartModal(iface);
                        }}
                        title={
                          isEn
                            ? `Open traffic chart for ${iface.name}`
                            : `نمایش نمودار پهنای باند اینترفیس ${iface.name}`
                        }
                        className={`p-1 rounded-md border transition cursor-pointer ${
                          isLightMode
                            ? 'bg-white border-slate-200 text-teal-700 hover:bg-teal-50 hover:border-teal-300'
                            : 'bg-slate-900 border-slate-700 text-teal-400 hover:bg-teal-500/15 hover:border-teal-500/40'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className={`text-[11px] font-bold font-mono ${
                          iface.linkUp ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {iface.linkUp ? 'UP' : 'DOWN'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums mt-2" dir="ltr">
                    <div>
                      <div className={`text-[10px] ${textSecondary}`}>RX ↓</div>
                      <div className="text-emerald-400 font-semibold">{formatBps(iface.rxBps)}</div>
                      <div className={`text-[10px] ${textSecondary}`}>{formatBytes(iface.rxBytes)}</div>
                    </div>
                    <div>
                      <div className={`text-[10px] ${textSecondary}`}>TX ↑</div>
                      <div className="text-sky-400 font-semibold">{formatBps(iface.txBps)}</div>
                      <div className={`text-[10px] ${textSecondary}`}>{formatBytes(iface.txBytes)}</div>
                    </div>
                  </div>

                  {iface.sdwanHealth && (
                    <div className={`mt-2 pt-2 border-t ${dividerCls} text-[11px] font-mono tabular-nums flex items-center justify-between ${textSecondary}`}>
                      <span>SD-WAN SLA:</span>
                      <span>
                        {iface.sdwanHealth.latencyMs !== null ? `${iface.sdwanHealth.latencyMs.toFixed(1)}ms` : '—'} ·{' '}
                        {iface.sdwanHealth.packetLossPct !== null ? `${iface.sdwanHealth.packetLossPct}% loss` : '0% loss'}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Authenticated Users & VPN Connected Users Directory (Side-by-Side) */}
      {activeSnapshot && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
          {/* Panel A: Authenticated Users with Clickable IPs -> HelpDesk */}
          <div className={`rounded-xl p-4 flex flex-col ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className={`text-sm font-bold flex items-center gap-2 ${textPrimary}`}>
                  <UserCheck className="w-4 h-4 text-sky-500" />
                  <span>
                    {isEn
                      ? `Authenticated Users (${filteredAuthUsers.length})`
                      : `کاربران احرازهویت‌شده (${filteredAuthUsers.length})`}
                  </span>
                </h2>
                <p className={`text-xs ${textSecondary}`}>
                  {isEn
                    ? 'Click any IP address to jump directly to Endpoint Troubleshooting HelpDesk.'
                    : 'روی آدرس IP هر کاربر کلیک کنید تا مستقیماً وارد صفحه عیب‌یابی سیستم کاربر (HelpDesk) شوید.'}
                </p>
              </div>
              <div className="relative">
                <Search className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-2.5' : 'right-2.5'} ${textSecondary}`} />
                <input
                  type="text"
                  value={authSearch}
                  onChange={(e) => setAuthSearch(e.target.value)}
                  placeholder={isEn ? 'Filter user / IP...' : 'جستجوی کاربر / IP...'}
                  className={`py-1.5 rounded-lg text-xs w-44 ${isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'} ${inputCls}`}
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
              {filteredAuthUsers.length === 0 ? (
                <div className={`py-10 text-center text-xs ${textSecondary}`}>
                  {isEn
                    ? 'No currently authenticated firewall/FSSO users matched.'
                    : 'هیچ کاربر اتن‌تیکیت‌شده‌ای در این لحظه یافت نشد.'}
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className={`border-b ${dividerCls} ${textSecondary}`}>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'Username' : 'نام کاربری'}
                      </th>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'IP Address' : 'آدرس IP'}
                      </th>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'Method / Group' : 'روش / گروه'}
                      </th>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'Duration' : 'مدت اتصال'}
                      </th>
                      <th className={`py-2 font-semibold ${isEn ? 'text-right' : 'text-left'}`}>
                        {isEn ? 'Traffic / Action' : 'ترافیک / عملیات'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${dividerCls}`}>
                    {(showAllAuthUsers ? filteredAuthUsers : filteredAuthUsers.slice(0, 200)).map((u) => {
                      const rowKey = `${u.key}|${u.ipAddress}`;
                      const isRowBusy = deauthBusyKey === rowKey;
                      return (
                        <tr key={rowKey} className={tableRowHover}>
                          <td className="py-2 pr-2">
                            <button
                              type="button"
                              onClick={() => setFocusUser(u.username)}
                              className={`font-semibold hover:text-teal-400 transition cursor-pointer ${textPrimary}`}
                              title={isEn ? 'Focus dashboard on this user' : 'تمرکز داشبورد روی این کاربر'}
                            >
                              {u.username}
                            </button>
                            {u.hostname && (
                              <div className={`text-[11px] font-mono ${textSecondary}`}>{u.hostname}</div>
                            )}
                          </td>
                          <td className="py-2">
                            <div className="flex flex-col gap-0.5">
                              {u.allIps.length > 0
                                ? u.allIps.map((ip) => <div key={ip}>{renderIpButton(ip)}</div>)
                                : renderIpButton(u.ipAddress)}
                            </div>
                          </td>
                          <td className={`py-2 ${textSecondary}`}>
                            <div>{u.method}</div>
                            {u.groups.length > 0 && (
                              <div className="text-[11px] truncate max-w-[160px]" title={u.groups.join(', ')}>
                                {u.groups.join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="py-2">
                            {u.durationSec !== null && u.durationSec !== undefined ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[11px] tabular-nums ${
                                  isLightMode
                                    ? 'bg-sky-50 border-sky-200 text-sky-800'
                                    : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                {formatDuration(u.durationSec, isEn)}
                              </span>
                            ) : (
                              <span className={`font-mono ${textSecondary}`}>—</span>
                            )}
                            {u.expirySec !== null && u.expirySec !== undefined && u.expirySec > 0 && (
                              <div className={`text-[10px] font-mono mt-0.5 ${textSecondary}`}>
                                {isEn ? 'TTL:' : 'انقضا:'} {formatDuration(u.expirySec, isEn)}
                              </div>
                            )}
                          </td>
                          <td className={`py-2 ${isEn ? 'text-right' : 'text-left'}`}>
                            <div className={`font-mono tabular-nums ${textPrimary}`} dir="ltr">
                              {formatBytes(u.totalBytes)}
                            </div>
                            <button
                              type="button"
                              disabled={Boolean(deauthBusyKey)}
                              onClick={() => handleRequestDeauthRow(u)}
                              title={
                                isEn
                                  ? 'De-authenticate user from FortiGate (auto-detects FortiOS version & ?vdom=root)'
                                  : 'لغو احراز هویت کاربر در فورتی‌گیت (متناسب با نسخه فورتی‌اواس و ?vdom=root)'
                              }
                              className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                                isLightMode
                                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                  : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30'
                              }`}
                            >
                              {isRowBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <UserX className="w-3 h-3" />
                              )}
                              <span>{isEn ? 'De-auth' : 'قطع Auth'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {filteredAuthUsers.length > 200 && (
                <div className={`pt-2 mt-2 border-t ${dividerCls} flex items-center justify-between text-[11px] ${textSecondary}`}>
                  <span>
                    {showAllAuthUsers
                      ? isEn
                        ? `Showing all ${filteredAuthUsers.length} authenticated users`
                        : `نمایش تمام ${filteredAuthUsers.length} کاربر احرازهویت‌شده`
                      : isEn
                      ? `Showing 200 of ${filteredAuthUsers.length} authenticated users`
                      : `نمایش ۲۰۰ از ${filteredAuthUsers.length} کاربر احرازهویت‌شده`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllAuthUsers((p) => !p)}
                    className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                  >
                    {showAllAuthUsers
                      ? isEn
                        ? 'Collapse to 200'
                        : 'نمایش ۲۰۰ مورد اول'
                      : isEn
                      ? `Show all ${filteredAuthUsers.length}`
                      : `نمایش همه (${filteredAuthUsers.length})`}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Panel B: VPN Connected Users with Visible & Clickable Tunnel/Remote IPs */}
          <div className={`rounded-xl p-4 flex flex-col ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className={`text-sm font-bold flex items-center gap-2 ${textPrimary}`}>
                  <Lock className="w-4 h-4 text-violet-500" />
                  <span>
                    {isEn
                      ? `VPN Connected Users (${filteredVpnUsers.length})`
                      : `کاربران متصل به VPN (${filteredVpnUsers.length})`}
                  </span>
                </h2>
                <p className={`text-xs ${textSecondary}`}>
                  {isEn
                    ? 'Active SSL-VPN & IPsec users with assigned tunnel IP (clickable) and remote public IP.'
                    : 'کاربران فعال SSL-VPN و IPsec همراه با IP تونل داخلی (قابل کلیک) و IP عمومی مبدا.'}
                </p>
              </div>
              <div className="relative">
                <Search className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-2.5' : 'right-2.5'} ${textSecondary}`} />
                <input
                  type="text"
                  value={vpnSearch}
                  onChange={(e) => setVpnSearch(e.target.value)}
                  placeholder={isEn ? 'Filter VPN user / IP...' : 'جستجوی کاربر / IP...'}
                  className={`py-1.5 rounded-lg text-xs w-44 ${isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'} ${inputCls}`}
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
              {filteredVpnUsers.length === 0 ? (
                <div className={`py-10 text-center text-xs ${textSecondary}`}>
                  {isEn
                    ? 'No active VPN users detected right now.'
                    : 'در حال حاضر کاربری به VPN متصل نیست.'}
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className={`border-b ${dividerCls} ${textSecondary}`}>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'User & Tunnel' : 'کاربر و تونل'}
                      </th>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'Tunnel IP' : 'IP تونل'}
                      </th>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'Remote Public IP' : 'IP عمومی مبدا'}
                      </th>
                      <th className={`py-2 font-semibold ${isEn ? 'text-right' : 'text-left'}`}>
                        {isEn ? 'Traffic / Uptime' : 'ترافیک / مدت'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${dividerCls}`}>
                    {(showAllVpnUsers ? filteredVpnUsers : filteredVpnUsers.slice(0, 200)).map((v, idx) => (
                      <tr key={`${v.key}|${v.assignedTunnelIp}|${idx}`} className={tableRowHover}>
                        <td className="py-2 pr-2">
                          <button
                            type="button"
                            onClick={() => setFocusUser(v.username)}
                            className={`font-semibold hover:text-teal-400 transition cursor-pointer ${textPrimary}`}
                          >
                            {v.username}
                          </button>
                          <div className={`text-[11px] ${textSecondary}`}>
                            {v.tunnelName}
                            {v.userGroup ? ` · ${v.userGroup}` : ''}
                          </div>
                        </td>
                        <td className="py-2">{renderIpButton(v.assignedTunnelIp)}</td>
                        <td className={`py-2 font-mono tabular-nums ${textSecondary}`} dir="ltr">
                          {v.remotePublicIp || '—'}
                          {v.remotePort ? `:${v.remotePort}` : ''}
                        </td>
                        <td className={`py-2 font-mono tabular-nums ${isEn ? 'text-right' : 'text-left'}`} dir="ltr">
                          <div className={textPrimary}>{formatBytes(v.totalBytes)}</div>
                          <div className="mt-0.5 inline-flex items-center justify-end gap-1">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] ${
                                v.durationSec !== null && v.durationSec !== undefined
                                  ? isLightMode
                                    ? 'bg-violet-50 border-violet-200 text-violet-800'
                                    : 'bg-violet-500/15 border-violet-500/30 text-violet-300'
                                  : isLightMode
                                  ? 'bg-slate-100 border-slate-200 text-slate-500'
                                  : 'bg-slate-800/60 border-slate-700 text-slate-400'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              {formatDuration(v.durationSec, isEn)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {filteredVpnUsers.length > 200 && (
                <div className={`pt-2 mt-2 border-t ${dividerCls} flex items-center justify-between text-[11px] ${textSecondary}`}>
                  <span>
                    {showAllVpnUsers
                      ? isEn
                        ? `Showing all ${filteredVpnUsers.length} VPN connections`
                        : `نمایش تمام ${filteredVpnUsers.length} اتصال VPN`
                      : isEn
                      ? `Showing 200 of ${filteredVpnUsers.length} VPN connections`
                      : `نمایش ۲۰۰ از ${filteredVpnUsers.length} اتصال VPN`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllVpnUsers((p) => !p)}
                    className="text-violet-400 hover:text-violet-300 font-semibold cursor-pointer"
                  >
                    {showAllVpnUsers
                      ? isEn
                        ? 'Collapse to 200'
                        : 'نمایش ۲۰۰ مورد اول'
                      : isEn
                      ? `Show all ${filteredVpnUsers.length}`
                      : `نمایش همه (${filteredVpnUsers.length})`}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Visited Websites + Top Bandwidth Users Full Table */}
      {activeSnapshot && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Top Visited Websites (7 cols) */}
          <div className={`xl:col-span-7 rounded-xl p-4 flex flex-col ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className={`text-sm font-bold flex items-center gap-2 ${textPrimary}`}>
                  <Globe className="w-4 h-4 text-emerald-500" />
                  <span>
                    {focusedUserKey
                      ? isEn
                        ? `Websites Visited by ${focusedLiveUser?.username || focusUser} (${displayedTopWebsites.length})`
                        : `سایت‌های دیده‌شده توسط ${focusedLiveUser?.username || focusUser} (${displayedTopWebsites.length})`
                      : isEn
                      ? `Top Visited / Seen Websites (${displayedTopWebsites.length})`
                      : `بیشترین سایت‌ها و دامنه‌های دیده‌شده (${displayedTopWebsites.length})`}
                  </span>
                </h2>
                <p className={`text-xs ${textSecondary}`}>
                  {isEn
                    ? 'Aggregated from FortiGate WebFilter, DNS UTM logs, Forward Traffic SNI/HTTP hosts, and live sessions.'
                    : 'استخراج واقعی از لاگ‌های WebFilter، DNS، ترافیک HTTP/SNI و نشست‌های فعال فورتی‌گیت.'}
                </p>
              </div>
              <div className="relative">
                <Search className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-2.5' : 'right-2.5'} ${textSecondary}`} />
                <input
                  type="text"
                  value={siteSearch}
                  onChange={(e) => setSiteSearch(e.target.value)}
                  placeholder={isEn ? 'Search domain / category...' : 'جستجوی دامنه / دسته...'}
                  className={`py-1.5 rounded-lg text-xs w-48 ${isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'} ${inputCls}`}
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              {displayedTopWebsites.length === 0 ? (
                <div className={`py-10 text-center text-xs ${textSecondary}`}>
                  {isEn
                    ? 'No website domains logged in FortiGate WebFilter/DNS logs for this scope.'
                    : 'هیچ نام دامنه یا وب‌سایتی در لاگ‌های WebFilter/DNS فورتی‌گیت برای این محدوده یافت نشد.'}
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className={`border-b ${dividerCls} ${textSecondary}`}>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'Domain / Host' : 'دامنه / سایت'}
                      </th>
                      <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                        {isEn ? 'Category' : 'دسته‌بندی'}
                      </th>
                      <th className={`py-2 font-semibold text-right`}>{isEn ? 'Hits' : 'تعداد'}</th>
                      <th className={`py-2 font-semibold text-right`}>{isEn ? 'Blocked' : 'مسدود'}</th>
                      <th className={`py-2 font-semibold text-right`}>{isEn ? 'Volume' : 'حجم'}</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${dividerCls}`}>
                    {displayedTopWebsites.map((site) => (
                      <tr key={site.domain} className={tableRowHover}>
                        <td className="py-2 pr-2">
                          <div className={`font-mono font-semibold ${textPrimary}`} dir="ltr">
                            {site.domain}
                          </div>
                          {site.users.length > 0 && !focusedUserKey && (
                            <div className={`text-[11px] flex flex-wrap gap-1.5 mt-0.5 ${textSecondary}`}>
                              {site.users.slice(0, 4).map((usr) => (
                                <button
                                  key={usr}
                                  type="button"
                                  onClick={() => setFocusUser(usr)}
                                  className="hover:text-teal-400 underline decoration-dotted cursor-pointer"
                                >
                                  {usr}
                                </button>
                              ))}
                              {site.uniqueUsersCount > 4 && <span>+{site.uniqueUsersCount - 4}</span>}
                            </div>
                          )}
                        </td>
                        <td className={`py-2 ${textSecondary}`}>{site.category}</td>
                        <td className={`py-2 text-right font-mono tabular-nums ${textPrimary}`}>
                          {site.hits}
                        </td>
                        <td
                          className={`py-2 text-right font-mono tabular-nums ${
                            site.blockedCount > 0 ? 'text-rose-400 font-bold' : textSecondary
                          }`}
                        >
                          {site.blockedCount}
                        </td>
                        <td className={`py-2 text-right font-mono tabular-nums ${textPrimary}`} dir="ltr">
                          {formatBytes(site.totalBytes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Top Applications & Security Alerts (5 cols) */}
          <div className={`xl:col-span-5 rounded-xl p-4 flex flex-col gap-4 ${cardBg}`}>
            <div>
              <h2 className={`text-sm font-bold flex items-center gap-2 mb-2 ${textPrimary}`}>
                <Sliders className="w-4 h-4 text-indigo-400" />
                <span>
                  {focusedUserKey
                    ? isEn
                      ? 'Top Applications (Selected User)'
                      : 'پرمصرف‌ترین برنامه‌های این کاربر'
                    : isEn
                    ? 'Top Network Applications & Services'
                    : 'پرمصرف‌ترین برنامه‌ها و سرویس‌ها'}
                </span>
              </h2>
              {displayedTopApps.length === 0 ? (
                <p className={`text-xs ${textSecondary}`}>
                  {isEn ? 'No application data captured yet.' : 'اطلاعات برنامه/سرویس ثبت نشده است.'}
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {displayedTopApps.slice(0, 10).map((app) => (
                    <div
                      key={app.name}
                      className={`text-xs py-1.5 border-b last:border-b-0 space-y-1 ${dividerCls}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className={`font-semibold ${textPrimary}`}>{app.name}</span>
                          {app.category && (
                            <span className={`text-[11px] ml-1.5 ${textSecondary}`}>· {app.category}</span>
                          )}
                        </div>
                        <span className={`font-mono tabular-nums shrink-0 ${textSecondary}`} dir="ltr">
                          {app.sessionCount}s · {formatBytes(app.totalBytes)}
                        </span>
                      </div>

                      {app.destinations && app.destinations.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]" dir="ltr">
                          <span className={textSecondary}>{isEn ? 'Dst:' : 'مقصد:'}</span>
                          {app.destinations.slice(0, 4).map((dst, dIdx) => (
                            <span
                              key={`${app.name}|dst|${dst.ip}|${dst.port ?? ''}|${dIdx}`}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono ${
                                isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-800/80 text-slate-300'
                              }`}
                            >
                              {dst.hostname && (
                                <span className="text-teal-500 font-semibold truncate max-w-[130px]">
                                  {dst.hostname}
                                </span>
                              )}
                              {dst.ip && renderIpButton(dst.ip, true)}
                              {dst.port !== null && dst.port !== undefined && (
                                <span className={textSecondary}>:{dst.port}</span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {app.srcIps && app.srcIps.length > 0 && !focusedUserKey && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]" dir="ltr">
                          <span className={textSecondary}>{isEn ? 'Src:' : 'مبدا:'}</span>
                          {app.srcIps.slice(0, 4).map((sip) => (
                            <span key={`${app.name}|src|${sip}`}>{renderIpButton(sip, true)}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`pt-3 border-t ${dividerCls}`}>
              <h2 className={`text-sm font-bold flex items-center gap-2 mb-2 ${textPrimary}`}>
                <Ban className="w-4 h-4 text-rose-500" />
                <span>
                  {isEn
                    ? `Security Blocks & Quarantined IPs (${displayedBlocks.length + (activeSnapshot.security?.bannedIps?.length || 0)})`
                    : `هشدارهای امنیتی، مسدودسازی و IPهای قرنطینه (${displayedBlocks.length + (activeSnapshot.security?.bannedIps?.length || 0)})`}
                </span>
              </h2>
              {activeSnapshot.security?.bannedIps && activeSnapshot.security.bannedIps.length > 0 && !focusedUserKey && (
                <div className="mb-2 space-y-1">
                  {activeSnapshot.security.bannedIps.slice(0, 5).map((b) => (
                    <div
                      key={b.ip}
                      className="text-xs flex items-center justify-between text-rose-400 font-mono"
                    >
                      <span>BANNED: {renderIpButton(b.ip)}</span>
                      <span className="truncate max-w-[180px]">{b.cause}</span>
                    </div>
                  ))}
                </div>
              )}
              {displayedBlocks.length === 0 ? (
                <p className={`text-xs ${textSecondary}`}>
                  {isEn ? 'No recent WebFilter or Policy deny blocks.' : 'مورد مسدودسازی اخیری در این بازه ثبت نشده است.'}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                  {displayedBlocks.slice(0, 12).map((blk, idx) => (
                    <div key={`${blk.timestamp}|${idx}`} className={`text-xs py-1 border-b last:border-b-0 ${dividerCls}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-semibold ${textPrimary}`}>{blk.username}</span>
                        <span className="text-[11px] font-mono text-rose-400">{blk.utmAction || blk.action}</span>
                      </div>
                      <div className={`text-[11px] font-mono flex items-center justify-between gap-2 ${textSecondary}`} dir="ltr">
                        <span className="truncate">{blk.domain !== '-' ? blk.domain : blk.dstIp}</span>
                        <span>{formatShortTime(blk.timestamp, true)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full Top Users Directory Table */}
      {activeSnapshot && (
        <div className={`rounded-xl p-4 ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className={`text-sm font-bold flex items-center gap-2 ${textPrimary}`}>
                <Users className="w-4 h-4 text-teal-500" />
                <span>
                  {isEn
                    ? `All Active & Top Bandwidth Users (${displayedTopUsers.length})`
                    : `جدول کامل کاربران فعال و مصرف‌کنندگان پهنای باند (${displayedTopUsers.length})`}
                </span>
              </h2>
              <p className={`text-xs ${textSecondary}`}>
                {isEn
                  ? 'Click any user to switch the entire dashboard into Single-User Focus mode, or click their IP to jump into Endpoint HelpDesk.'
                  : 'با کلیک روی نام هر کاربر کل داشبورد به اطلاعات همان کاربر تغییر می‌یابد و با کلیک روی IP وارد هلپ‌دسک سیستم کاربر می‌شوید.'}
              </p>
            </div>
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-2.5' : 'right-2.5'} ${textSecondary}`} />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={isEn ? 'Filter users...' : 'فیلتر کاربران...'}
                className={`py-1.5 rounded-lg text-xs w-52 ${isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'} ${inputCls}`}
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            {displayedTopUsers.length === 0 ? (
              <div className={`py-8 text-center text-xs ${textSecondary}`}>
                {isEn ? 'No active user telemetry found.' : 'هیچ کاربری در این فیلتر یافت نشد.'}
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b ${dividerCls} ${textSecondary}`}>
                    <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                      {isEn ? 'User' : 'کاربر'}
                    </th>
                    <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                      {isEn ? 'IP Address' : 'آدرس IP'}
                    </th>
                    <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                      {isEn ? 'Auth / VPN Status' : 'وضعیت Auth / VPN'}
                    </th>
                    <th className={`py-2 font-semibold ${isEn ? 'text-left' : 'text-right'}`}>
                      {isEn ? 'Duration' : 'مدت اتصال'}
                    </th>
                    <th className={`py-2 font-semibold text-right`}>{isEn ? 'Sessions' : 'نشست‌ها'}</th>
                    <th className={`py-2 font-semibold text-right`}>{isEn ? 'Download ↓' : 'دریافت ↓'}</th>
                    <th className={`py-2 font-semibold text-right`}>{isEn ? 'Upload ↑' : 'ارسال ↑'}</th>
                    <th className={`py-2 font-semibold text-right`}>{isEn ? 'Total Volume' : 'حجم کل'}</th>
                    <th className={`py-2 font-semibold text-right`}>{isEn ? 'Focus' : 'تمرکز'}</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${dividerCls}`}>
                  {displayedTopUsers.map((u) => (
                    <tr key={u.key} className={tableRowHover}>
                      <td className="py-2 pr-2">
                        <button
                          type="button"
                          onClick={() => setFocusUser(u.username)}
                          className={`font-semibold hover:text-teal-400 transition cursor-pointer ${textPrimary}`}
                        >
                          {u.username}
                        </button>
                        {u.hostname && (
                          <div className={`text-[11px] font-mono ${textSecondary}`}>{u.hostname}</div>
                        )}
                      </td>
                      <td className="py-2">{renderIpButton(u.primaryIp)}</td>
                      <td className={`py-2 ${textSecondary}`}>
                        <div>
                          <span>{u.isAuthenticated ? u.authMethod || 'Auth' : isEn ? 'No Auth' : 'بدون Auth'}</span>
                          {' · '}
                          <span className={u.isVpnConnected ? 'text-violet-400 font-semibold' : ''}>
                            {u.isVpnConnected ? `VPN (${u.vpnTunnelIp || u.vpnType})` : isEn ? 'Local' : 'داخلی'}
                          </span>
                        </div>
                        {u.groups && u.groups.length > 0 && (
                          <div className="text-[11px] truncate max-w-[180px]" title={u.groups.join(', ')}>
                            {u.groups.slice(0, 3).join(', ')}
                            {u.groups.length > 3 ? ` +${u.groups.length - 3}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2">
                        {(() => {
                          const mainDur = u.durationSec ?? u.vpnDurationSec ?? u.authDurationSec ?? null;
                          if (mainDur === null && u.authDurationSec == null && u.vpnDurationSec == null) {
                            return <span className={`font-mono ${textSecondary}`}>—</span>;
                          }
                          return (
                            <div className="flex flex-col gap-0.5 items-start">
                              {mainDur !== null && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[11px] tabular-nums ${
                                    u.isVpnConnected
                                      ? isLightMode
                                        ? 'bg-violet-50 border-violet-200 text-violet-800'
                                        : 'bg-violet-500/15 border-violet-500/30 text-violet-300'
                                      : isLightMode
                                      ? 'bg-teal-50 border-teal-200 text-teal-800'
                                      : 'bg-teal-500/10 border-teal-500/30 text-teal-300'
                                  }`}
                                >
                                  <Clock className="w-3 h-3 shrink-0" />
                                  {formatDuration(mainDur, isEn)}
                                </span>
                              )}
                              {u.authDurationSec !== null &&
                                u.authDurationSec !== undefined &&
                                u.vpnDurationSec !== null &&
                                u.vpnDurationSec !== undefined && (
                                  <span className={`text-[10px] font-mono ${textSecondary}`}>
                                    {`Auth: ${formatDuration(u.authDurationSec, isEn)} · VPN: ${formatDuration(u.vpnDurationSec, isEn)}`}
                                  </span>
                                )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className={`py-2 text-right font-mono tabular-nums ${textPrimary}`}>{u.sessionCount}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-emerald-400" dir="ltr">
                        {u.rxBps !== null ? formatBps(u.rxBps) : formatBytes(u.rxBytes)}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-sky-400" dir="ltr">
                        {u.txBps !== null ? formatBps(u.txBps) : formatBytes(u.txBytes)}
                      </td>
                      <td className={`py-2 text-right font-mono tabular-nums font-semibold ${textPrimary}`} dir="ltr">
                        {formatBytes(u.totalBytes)}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setFocusUser(focusUser === u.username ? '' : u.username)}
                          className={`px-2 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${
                            focusedUserKey === u.key
                              ? 'bg-amber-600 text-white'
                              : isLightMode
                              ? 'bg-slate-100 hover:bg-teal-100 text-slate-700'
                              : 'bg-slate-800 hover:bg-teal-600/30 text-slate-200'
                          }`}
                        >
                          {focusedUserKey === u.key
                            ? isEn
                              ? 'Focused'
                              : 'متمرکز'
                            : isEn
                            ? 'Inspect'
                            : 'نمایش'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Diagnostics Toggle Footer (FortiOS API health verification) */}
      {activeSnapshot && activeSnapshot.diagnostics && activeSnapshot.diagnostics.length > 0 && (
        <div className={`rounded-xl p-3 ${cardBg}`}>
          <button
            type="button"
            onClick={() => setShowDiagnostics((v) => !v)}
            className={`w-full flex items-center justify-between text-xs font-medium cursor-pointer ${textSecondary}`}
          >
            <span>
              {isEn
                ? `FortiOS REST API Module Diagnostics (${activeSnapshot.diagnostics.filter((d) => d.ok).length}/${activeSnapshot.diagnostics.length} OK · collected in ${activeSnapshot.durationMs}ms)`
                : `وضعیت واقعی ماژول‌های REST API فورتی‌گیت (${activeSnapshot.diagnostics.filter((d) => d.ok).length} از ${activeSnapshot.diagnostics.length} موفق · زمان جمع‌آوری ${activeSnapshot.durationMs}ms)`}
            </span>
            <span>{showDiagnostics ? '▲' : '▼'}</span>
          </button>
          {showDiagnostics && (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {activeSnapshot.diagnostics.map((d, idx) => (
                <div
                  key={`${d.module}|${idx}`}
                  className={`rounded-lg px-3 py-2 text-[11px] font-mono flex items-center justify-between gap-2 ${subSurface}`}
                >
                  <div className="min-w-0">
                    <div className={d.ok ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {d.module} {d.cached ? '(cached)' : ''}
                    </div>
                    <div className={`truncate ${textSecondary}`}>{d.endpoint}</div>
                    {d.error && <div className="text-rose-400 truncate">{d.error}</div>}
                  </div>
                  <div className={`text-right shrink-0 tabular-nums ${textSecondary}`}>
                    <div>HTTP {d.httpCode ?? '—'}</div>
                    <div>
                      {d.recordCount} rows · {d.latencyMs}ms
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Per-Interface Bandwidth Chart Modal */}
      <FortigateInterfaceChartModal
        isOpen={Boolean(interfaceChartTarget)}
        iface={interfaceChartTarget}
        connectorId={selectedConnectorId}
        vdom={selectedVdom || activeSnapshot?.system?.vdom || 'root'}
        initialWindow={interfaceChartInitWindow}
        initialLiveSeries={interfaceChartInitSeries}
        isLightMode={isLightMode}
        isEn={isEn}
        onClose={() => setInterfaceChartTarget(null)}
        onMinimize={handleMinimizeInterfaceChart}
      />

      {/* Operator Credentials Confirmation Modal for De-authenticate */}
      {deauthPendingRow &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center p-4 ${
              isLightMode ? 'bg-slate-900/45' : 'bg-black/70'
            } backdrop-blur-xs`}
            onClick={() => !deauthBusyKey && setDeauthPendingRow(null)}
            dir={isEn ? 'ltr' : 'rtl'}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (!deauthPendingRow || !deauthOpUsername.trim() || !deauthOpPassword) return;
                void executeMonitorDeauth(deauthPendingRow, deauthOpUsername, deauthOpPassword);
              }}
              className={`w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4 ${
                isLightMode
                  ? 'bg-white border border-slate-200 text-slate-900'
                  : 'bg-slate-950 border border-slate-800 text-slate-100'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-rose-500/15 text-rose-500">
                    <UserX className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-bold ${textPrimary}`}>
                      {isEn ? 'Confirm FortiGate User De-authentication' : 'تایید لغو احراز هویت در فورتی‌گیت'}
                    </h3>
                    <p className={`text-xs font-mono ${textSecondary}`} dir="ltr">
                      {deauthPendingRow.username} ({deauthPendingRow.ipAddress}) ·{' '}
                      {selectedVdom || activeSnapshot?.system?.vdom || 'root'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(deauthBusyKey)}
                  onClick={() => setDeauthPendingRow(null)}
                  className={`p-1 rounded-lg cursor-pointer ${textSecondary} hover:text-rose-400`}
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className={`block text-xs font-medium mb-1 ${textSecondary}`}>
                    {isEn ? 'Operator Username' : 'نام کاربری اپراتور (تایید امنیتی)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={deauthOpUsername}
                    onChange={(e) => setDeauthOpUsername(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${textSecondary}`}>
                    {isEn ? 'Operator Password' : 'رمز عبور اپراتور'}
                  </label>
                  <input
                    type="password"
                    required
                    autoFocus
                    value={deauthOpPassword}
                    onChange={(e) => setDeauthOpPassword(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={Boolean(deauthBusyKey)}
                  onClick={() => setDeauthPendingRow(null)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="submit"
                  disabled={Boolean(deauthBusyKey) || !deauthOpUsername.trim() || !deauthOpPassword}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white cursor-pointer"
                >
                  {deauthBusyKey ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserX className="w-3.5 h-3.5" />}
                  <span>{isEn ? 'De-authenticate User' : 'لغو احراز هویت کاربر'}</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
