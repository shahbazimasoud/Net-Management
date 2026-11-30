import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Globe,
  History,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Monitor,
  Network,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';
import { isTabAllowed } from '../services/settingsStorage';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import {
  HelpdeskFortigateAuthRecord,
  HelpdeskFortigateHistoryItem,
  HelpdeskFortigateHistoryResponse,
  clearHelpdeskFortigateHistory,
  deleteHelpdeskFortigateHistoryItem,
  fetchHelpdeskFortigateConnectors,
  fetchHelpdeskFortigateHistory,
  fetchHelpdeskStatus,
  triggerHelpdeskFortigateFirewallAuth,
} from '../services/api';
import {
  HelpdeskFortigateSubTab,
  bindHelpdeskFortigateRamOwner,
  getHelpdeskFortigateRamSnapshot,
  patchHelpdeskFortigateRamSnapshot,
  runHelpdeskFortigateAdUserSearch,
  runHelpdeskFortigateInspect,
  setHelpdeskFortigateAutoPoll,
  subscribeHelpdeskFortigateRam,
  wipeHelpdeskFortigateRamSession,
} from '../services/helpdeskFortigateRamSession';
import {
  bindHelpdeskRamOwner,
  patchHelpdeskRamSnapshot,
} from '../services/helpdeskRamSession';
import {
  FortigateTrafficCharts,
  formatBitrateHuman,
  formatBytesHuman,
} from './helpdesk/FortigateTrafficCharts';

const IPV4_REGEX = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

function isDeniedLogEntry(action?: string, utmAction?: string): boolean {
  const act = String(action || '').toLowerCase();
  const utm = String(utmAction || '').toLowerCase();
  return (
    act.includes('deny') ||
    act.includes('block') ||
    act.includes('drop') ||
    utm.includes('block') ||
    utm.includes('deny') ||
    utm.includes('drop')
  );
}

interface HelpDeskFortigateViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToApiSettings?: () => void;
  onNavigateToEndpointHelpdesk?: () => void;
}

function formatDateDisplay(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return d.toISOString().replace('T', ' ').slice(0, 19);
  }
}

function formatDurationHuman(sec: number | null | undefined, isEn: boolean): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return '-';
  const s = Math.floor(sec);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (d > 0) {
    return isEn ? `${d}d ${h}h ${pad(m)}m` : `${d} روز و ${h} ساعت و ${m} دقیقه`;
  }
  if (h > 0) {
    return isEn ? `${h}h ${pad(m)}m ${pad(rem)}s` : `${h} ساعت و ${m} دقیقه و ${rem} ثانیه`;
  }
  if (m > 0) {
    return isEn ? `${m}m ${pad(rem)}s` : `${m} دقیقه و ${rem} ثانیه`;
  }
  return isEn ? `${rem}s` : `${rem} ثانیه`;
}

export const HelpDeskFortigateView: React.FC<HelpDeskFortigateViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToApiSettings,
  onNavigateToEndpointHelpdesk,
}) => {
  const ram = useSyncExternalStore(
    subscribeHelpdeskFortigateRam,
    getHelpdeskFortigateRamSnapshot
  );

  const [showPassword, setShowPassword] = useState(false);
  const [showUserBrowser, setShowUserBrowser] = useState(false);
  const [adBrowserQuery, setAdBrowserQuery] = useState('');
  const [showAdSearchPassword, setShowAdSearchPassword] = useState(false);
  const [connectorsLoading, setConnectorsLoading] = useState(false);
  const [connectorsError, setConnectorsError] = useState<string | null>(null);
  const [sessionSearch, setSessionSearch] = useState('');
  const [sessionScopeFilter, setSessionScopeFilter] = useState<'all' | 'vpn' | 'wan' | 'internal'>('all');
  const [policiesSubView, setPoliciesSubView] = useState<'live' | 'retained'>('live');
  const [vpnPathsViewMode, setVpnPathsViewMode] = useState<'live' | 'retained'>('live');
  const [retainedLogSearch, setRetainedLogSearch] = useState('');
  const [retainedActionFilter, setRetainedActionFilter] = useState<'all' | 'allowed' | 'denied'>('all');
  const [adGroupSearch, setAdGroupSearch] = useState('');

  // Firewall / Captive Auth & De-auth action panel state
  const [authPanelOpen, setAuthPanelOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'authenticate' | 'deauthenticate'>('authenticate');
  const [authTargetIp, setAuthTargetIp] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authUserPassword, setAuthUserPassword] = useState('');
  const [authServerName, setAuthServerName] = useState('');
  const [authUserGroup, setAuthUserGroup] = useState('');
  const [showAuthUserPassword, setShowAuthUserPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{
    ok: boolean;
    text: string;
    warnings?: string[];
    createdRecord?: HelpdeskFortigateAuthRecord | null;
    effectiveAccessLikely?: boolean;
    sessionClearStatus?: string;
  } | null>(null);

  // History sub-tab state
  const [historyScope, setHistoryScope] = useState<'all' | 'own'>('own');
  const [historyItems, setHistoryItems] = useState<HelpdeskFortigateHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyStats, setHistoryStats] = useState<
    HelpdeskFortigateHistoryResponse['stats'] | null
  >(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(15);
  const [historySearch, setHistorySearch] = useState('');
  const [historySearchInput, setHistorySearchInput] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<
    'all' | 'success' | 'not_found' | 'failed'
  >('all');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyNotice, setHistoryNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyHistoryId, setBusyHistoryId] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  // Bind RAM owner cleanly on account change
  useEffect(() => {
    bindHelpdeskFortigateRamOwner(
      currentUser?.id || currentUser?.username || null,
      currentUser?.username || null
    );
  }, [currentUser?.id, currentUser?.username]);

  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const isDomAdmin = isUserDomainAdmin(currentUser);
  const hasFull = isSuper || isDomAdmin;
  const canAccessFortigate =
    hasFull ||
    (effectivePolicy?.canViewHelpdeskFortigate !== undefined
      ? effectivePolicy.canViewHelpdeskFortigate === true
      : effectivePolicy?.canViewHelpdesk === true &&
        effectivePolicy?.canRunHelpdeskDiagnostics === true) ||
    isTabAllowed('helpdesk-fortigate', effectivePolicy || undefined, currentUser);

  const loadConnectors = useCallback(async () => {
    if (!canAccessFortigate) return;
    setConnectorsLoading(true);
    setConnectorsError(null);
    try {
      const res = await fetchHelpdeskFortigateConnectors();
      const list = Array.isArray(res.connectors) ? res.connectors : [];
      patchHelpdeskFortigateRamSnapshot((prev) => ({
        connectors: list,
        connectorId:
          prev.connectorId && list.some((c) => c.id === prev.connectorId)
            ? prev.connectorId
            : list[0]?.id || '',
      }));
    } catch (err: any) {
      setConnectorsError(err?.message || 'Failed to load FortiGate API connectors');
    } finally {
      setConnectorsLoading(false);
    }
  }, [canAccessFortigate]);

  useEffect(() => {
    if (!canAccessFortigate) return;
    loadConnectors();
    fetchHelpdeskStatus()
      .then((res) => {
        if (res?.rateLimit) {
          patchHelpdeskFortigateRamSnapshot({ rateLimit: res.rateLimit });
        }
        if (typeof res?.permissions?.canViewAllConnectionHistory === 'boolean') {
          setHistoryScope(res.permissions.canViewAllConnectionHistory ? 'all' : 'own');
        } else {
          setHistoryScope(isSuper ? 'all' : 'own');
        }
      })
      .catch(() => {
        setHistoryScope(isSuper ? 'all' : 'own');
      });
  }, [canAccessFortigate, loadConnectors, isSuper]);

  const hasLoadedData = Boolean(ram.data);
  const isBaselinePairPending = ram.bandwidthSamples.length === 1;

  // Sequential, visibility-aware auto-poll scheduler (runs 1 quick ~1.5s baseline pair after first scan, then follows selected interval e.g. 5s)
  useEffect(() => {
    if (!ram.autoPollMs || !hasLoadedData || !ram.operatorPassword || !ram.connectorId) return;
    let cancelled = false;
    let timerId: number | undefined;

    const scheduleNext = (delayOverrideMs?: number) => {
      if (cancelled) return;
      const snap0 = getHelpdeskFortigateRamSnapshot();
      const baseDelay = snap0.autoPollMs;
      if (!baseDelay) return;
      const waitMs = delayOverrideMs ?? baseDelay;
      timerId = window.setTimeout(async () => {
        if (cancelled) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          scheduleNext(baseDelay);
          return;
        }
        const snap = getHelpdeskFortigateRamSnapshot();
        if (!snap.loading && !snap.polling && snap.autoPollMs > 0) {
          await runHelpdeskFortigateInspect({ isLivePoll: true });
        }
        scheduleNext(getHelpdeskFortigateRamSnapshot().autoPollMs);
      }, waitMs);
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const snap = getHelpdeskFortigateRamSnapshot();
        if (!snap.loading && !snap.polling && snap.autoPollMs > 0 && !timerId) {
          scheduleNext(snap.autoPollMs);
        }
      }
    };

    scheduleNext(isBaselinePairPending ? Math.min(1500, ram.autoPollMs) : ram.autoPollMs);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [ram.autoPollMs, hasLoadedData, isBaselinePairPending, ram.operatorPassword, ram.connectorId]);

  const loadFortigateHistory = useCallback(
    async (overrides?: {
      page?: number;
      pageSize?: number;
      search?: string;
      status?: 'all' | 'success' | 'not_found' | 'failed';
    }) => {
      if (!canAccessFortigate) return;
      setLoadingHistory(true);
      setHistoryError(null);
      try {
        const res = await fetchHelpdeskFortigateHistory({
          page: overrides?.page ?? historyPage,
          pageSize: overrides?.pageSize ?? historyPageSize,
          search: overrides?.search ?? historySearch,
          status: overrides?.status ?? historyStatusFilter,
        });
        setHistoryScope(res.scope || 'own');
        setHistoryItems(res.items || []);
        setHistoryTotal(res.total || 0);
        setHistoryStats(res.stats || null);
      } catch (err: any) {
        setHistoryError(err?.message || 'Failed to load FortiGate inspection history');
      } finally {
        setLoadingHistory(false);
      }
    },
    [canAccessFortigate, historyPage, historyPageSize, historySearch, historyStatusFilter]
  );

  useEffect(() => {
    if (ram.activeSubTab === 'history' && canAccessFortigate) {
      loadFortigateHistory();
    }
  }, [ram.activeSubTab, canAccessFortigate, loadFortigateHistory]);

  const handleSubmitInspect = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canAccessFortigate || ram.loading) return;
    if (ram.activeSubTab === 'history') {
      patchHelpdeskFortigateRamSnapshot({ activeSubTab: 'overview' });
    }
    const res = await runHelpdeskFortigateInspect({ isLivePoll: false });
    if (res && ram.activeSubTab === 'history') {
      loadFortigateHistory({ page: 1 });
    }
  };

  const canUseAdSearchCreds = ram.adUseSeparateCreds
    ? Boolean(ram.adSearchUsername.trim() && ram.adSearchPassword)
    : Boolean(ram.operatorUsername.trim() && ram.operatorPassword);

  const handleSearchDirectoryUsers = async () => {
    await runHelpdeskFortigateAdUserSearch(adBrowserQuery);
  };

  const handleDeleteHistoryItem = async (id: string) => {
    setBusyHistoryId(id);
    setHistoryNotice(null);
    try {
      await deleteHelpdeskFortigateHistoryItem(id);
      setHistoryNotice({
        ok: true,
        text: isEn ? 'Inspection history entry removed.' : 'رکورد تاریخچه با موفقیت حذف شد.',
      });
      await loadFortigateHistory();
    } catch (err: any) {
      setHistoryNotice({
        ok: false,
        text: err?.message || (isEn ? 'Failed to delete entry' : 'حذف رکورد ناموفق بود.'),
      });
    } finally {
      setBusyHistoryId(null);
    }
  };

  const handleClearHistory = async () => {
    setConfirmClearHistory(false);
    setLoadingHistory(true);
    setHistoryNotice(null);
    try {
      const res = await clearHelpdeskFortigateHistory();
      setHistoryNotice({
        ok: true,
        text: isEn
          ? `Cleared ${res.clearedCount} history record(s).`
          : `${res.clearedCount} رکورد تاریخچه پاک‌سازی شد.`,
      });
      await loadFortigateHistory({ page: 1 });
    } catch (err: any) {
      setHistoryNotice({
        ok: false,
        text: err?.message || (isEn ? 'Failed to clear history' : 'خطا در پاک‌سازی تاریخچه'),
      });
    } finally {
      setLoadingHistory(false);
    }
  };

  const filteredSessions = useMemo(() => {
    const list = ram.data?.sessions || [];
    const q = sessionSearch.trim().toLowerCase();
    return list.filter((s) => {
      if (sessionScopeFilter === 'vpn' && !s.isVpnTraffic) return false;
      if (sessionScopeFilter === 'wan' && s.isInternalDestination) return false;
      if (sessionScopeFilter === 'internal' && !s.isInternalDestination) return false;
      if (!q) return true;
      return (
        s.srcIp.toLowerCase().includes(q) ||
        s.dstIp.toLowerCase().includes(q) ||
        s.dstHostname.toLowerCase().includes(q) ||
        (s.dstAddressLabel || '').toLowerCase().includes(q) ||
        s.policyName.toLowerCase().includes(q) ||
        String(s.policyId ?? '').includes(q) ||
        s.application.toLowerCase().includes(q) ||
        s.service.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q)
      );
    });
  }, [ram.data?.sessions, sessionSearch, sessionScopeFilter]);

  const liveMatchedPolicies = useMemo(
    () => (ram.data?.matchedPolicies || []).filter((p) => p.sessionCount > 0),
    [ram.data?.matchedPolicies]
  );

  const retainedMatchedPolicies = useMemo(
    () =>
      (ram.data?.matchedPolicies || []).filter(
        (p) =>
          p.historicalSessionCount > 0 ||
          p.sessionCount > 0 ||
          (p.blockedCount || 0) > 0 ||
          p.matchSource === 'historical' ||
          p.matchSource === 'both'
      ),
    [ram.data?.matchedPolicies]
  );

  const retainedActionStats = useMemo(() => {
    const list = ram.data?.retainedTrafficLogs || [];
    let denied = 0;
    let allowed = 0;
    let liveCaptured = 0;
    for (const l of list) {
      if (l.logSource === 'live_session') liveCaptured += 1;
      if (isDeniedLogEntry(l.action, l.utmAction)) denied += 1;
      else allowed += 1;
    }
    return { total: list.length, denied, allowed, liveCaptured };
  }, [ram.data?.retainedTrafficLogs]);

  const filteredRetainedLogs = useMemo(() => {
    const list = ram.data?.retainedTrafficLogs || [];
    const q = retainedLogSearch.trim().toLowerCase();
    return list.filter((l) => {
      const isDeny = isDeniedLogEntry(l.action, l.utmAction);
      if (retainedActionFilter === 'allowed' && isDeny) return false;
      if (retainedActionFilter === 'denied' && !isDeny) return false;
      if (!q) return true;
      return (
        l.srcIp.toLowerCase().includes(q) ||
        l.dstIp.toLowerCase().includes(q) ||
        l.dstHostname.toLowerCase().includes(q) ||
        (l.dstAddressLabel || '').toLowerCase().includes(q) ||
        l.url.toLowerCase().includes(q) ||
        l.policyName.toLowerCase().includes(q) ||
        String(l.policyId ?? '').includes(q) ||
        l.application.toLowerCase().includes(q) ||
        l.service.toLowerCase().includes(q) ||
        l.username.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q)
      );
    });
  }, [ram.data?.retainedTrafficLogs, retainedLogSearch, retainedActionFilter]);

  const openFirewallAuthPanel = (mode: 'authenticate' | 'deauthenticate') => {
    setAuthFeedback(null);
    const firstRec = ram.data?.internetAuth.records?.[0];
    setAuthTargetIp(
      (firstRec?.ipAddress && firstRec.ipAddress !== '-' ? firstRec.ipAddress : '') ||
        ram.data?.resolvedIdentity.primaryIp ||
        ram.targetIp ||
        ''
    );
    setAuthUsername(
      (firstRec?.username && firstRec.username !== '-' ? firstRec.username : '') ||
        ram.data?.resolvedIdentity.primaryUsername ||
        ram.targetUsername ||
        ''
    );
    setAuthUserPassword('');
    setAuthServerName(ram.data?.authServers?.[0]?.name || '');
    const firstFirewallGroup = ram.data?.authGroups?.find(
      (g) => !g.groupType.toLowerCase().includes('fsso')
    );
    setAuthUserGroup(firstFirewallGroup?.name || '');
    if (authPanelOpen && authMode === mode) {
      setAuthPanelOpen(false);
    } else {
      setAuthMode(mode);
      setAuthPanelOpen(true);
    }
  };

  const handleSubmitFirewallAuth = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!ram.connectorId || !ram.operatorUsername || !ram.operatorPassword) {
      setAuthFeedback({
        ok: false,
        text: isEn
          ? 'Operator credentials and FortiGate connector are required.'
          : 'نام کاربری و رمز عبور اپراتور و انتخاب کانکتور فورتی‌گیت الزامی است.',
      });
      return;
    }
    setAuthBusy(true);
    setAuthFeedback(null);
    try {
      const matchedRec = ram.data?.internetAuth.records?.find(
        (r) =>
          (authTargetIp.trim() && r.ipAddress === authTargetIp.trim()) ||
          (authUsername.trim() && r.username.toLowerCase() === authUsername.trim().toLowerCase())
      );
      const res = await triggerHelpdeskFortigateFirewallAuth({
        connectorId: ram.connectorId,
        action: authMode,
        targetIp: authTargetIp.trim(),
        username: authUsername.trim(),
        ...(authMode === 'authenticate'
          ? {
              userPassword: authUserPassword,
              authServer: authServerName.trim() || undefined,
              userGroup: authUserGroup.trim() || undefined,
            }
          : {
              authId: matchedRec?.id ?? null,
              userType: matchedRec?.method.toLowerCase().includes('fsso') ? 'fsso' : 'firewall',
            }),
        vdom: ram.vdom.trim() || ram.data?.firewallSystem.vdom || undefined,
        operatorUsername: ram.operatorUsername.trim(),
        operatorPassword: ram.operatorPassword,
      });
      setAuthUserPassword('');
      setAuthFeedback({
        ok: true,
        text: isEn ? res.message : res.messageFa || res.message,
        warnings: isEn ? res.warnings : res.warningsFa || res.warnings,
        createdRecord: res.createdRecord ?? null,
        effectiveAccessLikely: res.effectiveAccessLikely,
        sessionClearStatus: res.sessionClearStatus,
      });
      await runHelpdeskFortigateInspect({ isLivePoll: false });
    } catch (err: any) {
      setAuthUserPassword('');
      const msg = isEn
        ? String(
            err?.message ||
              (authMode === 'deauthenticate'
                ? 'FortiGate de-authentication failed.'
                : 'FortiGate authentication failed.')
          )
        : String(
            err?.errorFa ||
              err?.message ||
              (authMode === 'deauthenticate'
                ? 'لغو احراز هویت کاربر در فورتی‌گیت ناموفق بود.'
                : 'احراز هویت کاربر در فورتی‌گیت ناموفق بود.')
          );
      setAuthFeedback({ ok: false, text: msg });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDeauthRow = async (rec: {
    id?: number | string | null;
    ipAddress: string;
    username: string;
    method: string;
    vdom: string;
  }) => {
    if (!ram.connectorId) {
      setAuthFeedback({
        ok: false,
        text: isEn
          ? 'Please select a FortiGate API connector first.'
          : 'لطفاً ابتدا کانکتور فورتی‌گیت را انتخاب کنید.',
      });
      return;
    }
    if (!ram.operatorUsername.trim() || !ram.operatorPassword) {
      setAuthFeedback({
        ok: false,
        text: isEn
          ? 'Operator username and password (in the inspection form above) are required to execute FortiGate De-authenticate.'
          : 'برای اجرای لغو احراز هویت (De-authenticate)، وارد کردن نام کاربری و رمز عبور اپراتور در فرم بالا الزامی است.',
      });
      return;
    }
    setAuthBusy(true);
    setAuthFeedback(null);
    try {
      const res = await triggerHelpdeskFortigateFirewallAuth({
        connectorId: ram.connectorId,
        action: 'deauthenticate',
        targetIp: rec.ipAddress !== '-' ? rec.ipAddress : '',
        username: rec.username !== '-' ? rec.username : '',
        authId: rec.id ?? null,
        userType: rec.method.toLowerCase().includes('fsso') ? 'fsso' : 'firewall',
        vdom: rec.vdom || ram.vdom.trim() || undefined,
        operatorUsername: ram.operatorUsername.trim(),
        operatorPassword: ram.operatorPassword,
      });
      setAuthFeedback({
        ok: true,
        text: isEn ? res.message : res.messageFa || res.message,
      });
      await runHelpdeskFortigateInspect({ isLivePoll: false });
    } catch (err: any) {
      const msg = isEn
        ? String(err?.message || 'FortiGate de-authentication failed.')
        : String(err?.errorFa || err?.message || 'لغو احراز هویت در فورتی‌گیت ناموفق بود.');
      setAuthFeedback({ ok: false, text: msg });
    } finally {
      setAuthBusy(false);
    }
  };

  const latestRateSample = useMemo(() => {
    for (let i = ram.bandwidthSamples.length - 1; i >= 0; i--) {
      if (ram.bandwidthSamples[i].txBps !== null) return ram.bandwidthSamples[i];
    }
    return null;
  }, [ram.bandwidthSamples]);

  const handleOpenIpInEndpointHelpdesk = useCallback(
    (ipRaw: string) => {
      const cleanIp = String(ipRaw || '').trim();
      if (!cleanIp || cleanIp === '0.0.0.0' || !IPV4_REGEX.test(cleanIp) || !onNavigateToEndpointHelpdesk) {
        return;
      }
      bindHelpdeskRamOwner(currentUser?.id || currentUser?.username || null);
      const opUser = String(ram.operatorUsername || '').trim();
      const opPass = String(ram.operatorPassword || '');
      patchHelpdeskRamSnapshot({
        targetIp: cleanIp,
        ...(opUser ? { username: opUser } : {}),
        ...(opPass ? { password: opPass } : {}),
        activeSubTab: 'health',
        healthError: null,
      });
      onNavigateToEndpointHelpdesk();
    },
    [currentUser?.id, currentUser?.username, onNavigateToEndpointHelpdesk, ram.operatorPassword, ram.operatorUsername]
  );

  const renderClickableIp = (
    ipRaw: string | null | undefined,
    extraClassName = '',
    prefixText?: string
  ) => {
    const clean = String(ipRaw || '').trim();
    if (!clean || clean === '-' || clean === '0.0.0.0' || !IPV4_REGEX.test(clean) || !onNavigateToEndpointHelpdesk) {
      return (
        <span className={extraClassName} dir="ltr">
          {prefixText ? `${prefixText}${clean || '-'}` : clean || '-'}
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => handleOpenIpInEndpointHelpdesk(clean)}
        title={
          isEn
            ? `Click to open ${clean} in On-Demand Target Workstation Session (uses operator username & password)`
            : `برای ارسال ${clean} به صفحه On-Demand Target Workstation Session با نام کاربری و رمز اپراتور کلیک کنید`
        }
        className={`inline-flex items-center gap-1 underline decoration-dotted underline-offset-2 hover:text-sky-400 transition cursor-pointer ${extraClassName}`}
        dir="ltr"
      >
        <span>{prefixText ? `${prefixText}${clean}` : clean}</span>
        <ExternalLink className="w-2.5 h-2.5 opacity-70 shrink-0" />
      </button>
    );
  };

  // Consistent theme styling tokens
  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/90 border-slate-800 shadow-lg';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/70 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-teal-500'
    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-teal-500';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textSecondary = isLightMode ? 'text-slate-600' : 'text-slate-300';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  if (!canAccessFortigate) {
    return (
      <div
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10"
        dir={isEn ? 'ltr' : 'rtl'}
      >
        <div className={`rounded-2xl border p-8 text-center space-y-3 ${surfaceBg}`}>
          <ShieldAlert className="w-12 h-12 mx-auto text-rose-500" />
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn
              ? 'Access Denied — FortiGate User & Traffic Inspector'
              : 'عدم دسترسی — پایش کاربر و ترافیک فورتی‌گیت'}
          </h2>
          <p className={`text-sm max-w-xl mx-auto ${textMuted}`}>
            {isEn
              ? 'Your active RBAC policy does not grant permission to inspect FortiGate user sessions, policies, or VPN paths (canViewHelpdeskFortigate).'
              : 'پالیسی دسترسی فعلی شما فاقد مجوز مشاهده و استعلام وضعیت کاربران از فورتی‌گیت (canViewHelpdeskFortigate) است.'}
          </p>
        </div>
      </div>
    );
  }

  const subTabs: Array<{
    id: HelpdeskFortigateSubTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: string | number;
  }> = [
    {
      id: 'overview',
      label: isEn ? 'Overview & Internet Auth' : 'نمای کلی و احراز هویت اینترنت',
      icon: UserCheck,
    },
    {
      id: 'bandwidth',
      label: isEn ? 'Bandwidth & Speed Charts' : 'پهنای‌باند و نمودار سرعت',
      icon: Activity,
      badge: ram.bandwidthSamples.length > 0 ? ram.bandwidthSamples.length : undefined,
    },
    {
      id: 'policies_sessions',
      label: isEn ? 'Matched Policies & Sessions' : 'پالیسی‌ها و نشست‌های فعال',
      icon: Flame,
      badge: ram.data ? ram.data.matchedPolicies.length : undefined,
    },
    {
      id: 'vpn_paths',
      label: isEn ? 'VPN & FortiClient Internal Paths' : 'VPN و مسیرهای داخلی فورتی‌کلاینت',
      icon: Network,
      badge:
        ram.data &&
        (ram.data.vpnStatus.hasActiveVpn ||
          ram.data.vpnStatus.internalPaths.length > 0 ||
          ram.data.vpnStatus.tunnels.length > 0)
          ? ram.data.vpnStatus.internalPaths.length || ram.data.vpnStatus.tunnels.length
          : undefined,
    },
    {
      id: 'history',
      label: isEn ? 'Inspection History' : 'تاریخچه استعلام‌ها',
      icon: History,
      badge: historyTotal > 0 ? historyTotal : undefined,
    },
  ];

  const totalHistoryPages = Math.max(1, Math.ceil(historyTotal / historyPageSize));

  return (
    <div
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6 pb-10"
      dir={isEn ? 'ltr' : 'rtl'}
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-teal-500 shrink-0" />
            <h1 className={`text-xl font-bold tracking-tight ${textPrimary}`}>
              {isEn
                ? 'FortiGate User, Bandwidth, Policy & VPN Inspector'
                : 'فورتی‌گیت: پایش کاربر، اینترنت، پهنای‌باند، پالیسی و فورتی‌کلاینت'}
            </h1>
          </div>
          <p className={`mt-1 text-xs ${textMuted}`}>
            {isEn
              ? 'Live FortiOS REST API Inspection · Internet Auth & FSSO · Real-Time TX/RX Speed Charts · Matched Policies · FortiClient Internal Routes'
              : 'استعلام زنده از REST API فورتی‌گیت · وضعیت احراز هویت اینترنت · نمودار سرعت ارسال/دریافت · پالیسی‌های مچ‌شده · مسیرهای داخلی FortiClient'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${surfaceBg}`}
          >
            <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className={textSecondary}>
              {isEn ? 'Operator Password: RAM-Only' : 'رمز اپراتور: فقط در حافظه موقت RAM'}
            </span>
          </div>
          {ram.rateLimit && (
            <div
              className={`px-3 py-2 rounded-lg border text-xs font-mono tabular-nums flex items-center gap-2 ${surfaceBg}`}
            >
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span className={textPrimary}>
                {isEn
                  ? `Quota: ${ram.rateLimit.remainingWriteActions}/${ram.rateLimit.maxWriteActions}`
                  : `سهمیه: ${ram.rateLimit.remainingWriteActions}/${ram.rateLimit.maxWriteActions}`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* No Connector Banner */}
      {!connectorsLoading && ram.connectors.length === 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className={`font-bold ${textPrimary}`}>
                {isEn
                  ? 'No Enabled FortiGate API Connector Configured'
                  : 'هیچ کانکتور فورتی‌گیت فعالی در تنظیمات API تعریف نشده است'}
              </div>
              <p className={textSecondary}>
                {isEn
                  ? 'Add and test a FortiGate REST API connector in Panel General Settings -> API first, then return here to inspect users.'
                  : 'ابتدا از مسیر تنظیمات عمومی پنل -> تب API یک اتصال فورتی‌گیت ایجاد و تست کنید تا در لیست فایروال‌ها ظاهر شود.'}
              </p>
            </div>
          </div>
          {isSuper && onNavigateToApiSettings && (
            <button
              type="button"
              onClick={onNavigateToApiSettings}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{isEn ? 'Open API Settings' : 'باز کردن تنظیمات API'}</span>
            </button>
          )}
        </div>
      )}

      {/* Top Operator Verification + Target Lookup Card */}
      <form
        onSubmit={handleSubmitInspect}
        className={`rounded-xl border p-4 sm:p-5 space-y-4 overflow-hidden ${surfaceBg}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold min-w-0">
            <KeyRound className="w-4 h-4 text-teal-500 shrink-0" />
            <span className={`truncate ${textPrimary}`}>
              {isEn
                ? 'Operator Verification & Live FortiGate User/IP Lookup'
                : 'احراز هویت اپراتور و استعلام زنده کاربر / IP از فورتی‌گیت'}
            </span>
            <FieldInfoTooltip
              isEn={isEn}
              isLightMode={isLightMode}
              fieldName={
                isEn ? 'FortiGate Live Inspection Form' : 'فرم استعلام زنده از فورتی‌گیت'
              }
              whatIsIt={
                isEn
                  ? 'Verifies your own HelpDesk operator credentials (in RAM only) and queries live FortiGate REST APIs by User IP and/or Username across FortiOS 6.x and 7.x.'
                  : 'ابتدا نام کاربری و رمز عبور خود کارشناس هلپ‌دسک را (صرفاً در حافظه RAM) تایید کرده و سپس با استفاده از کلید امن API فورتی‌گیت، وضعیت اینترنت، پهنای‌باند، پالیسی‌ها و تونل FortiClient کاربر یا IP هدف را به صورت زنده واکشی می‌کند.'
              }
              whyNeeded={
                isEn
                  ? 'Ensures accountability per HelpDesk operator while correlating LAN IPs, AD/Captive usernames, and dynamic FortiClient VPN tunnel IPs in one unified diagnostic screen.'
                  : 'امنیت و ثبت ردپای کارشناس را تضمین کرده و هم‌زمان آی‌پی سیستم، یوزرنیم دامین/فایروال و آی‌پی تونل FortiClient را با نشست‌ها و پالیسی‌های فورتی‌گیت تطبیق می‌دهد.'
              }
              example={
                isEn
                  ? 'Enter your username & password + Target IP (10.10.20.45) and/or Username (a.rezaei)'
                  : 'نام کاربری و رمز خودتان را وارد کنید + IP هدف (10.10.20.45) و/یا نام کاربری (a.rezaei)'
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className={`text-[11px] flex flex-wrap items-center gap-2 ${textMuted}`}>
              <span>
                {isEn
                  ? 'Domain credentials stay in RAM only'
                  : 'رمز عبور دامین فقط در حافظه موقت (RAM) می‌ماند'}
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setShowUserBrowser((p) => !p)}
                className="text-sky-500 hover:underline font-medium cursor-pointer"
              >
                {showUserBrowser
                  ? isEn
                    ? 'Hide AD User Browser'
                    : 'بستن مرورگر کاربران دامین'
                  : isEn
                  ? 'Browse / Find AD Users'
                  : 'جستجو در لیست کاربران دامین'}
              </button>
            </div>

            <button
              type="button"
              onClick={loadConnectors}
              disabled={connectorsLoading}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                isLightMode
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
              }`}
            >
              <RefreshCw className={`w-3 h-3 ${connectorsLoading ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Reload Firewalls' : 'بروزرسانی لیست فایروال‌ها'}</span>
            </button>
          </div>
        </div>

        {/* Row 1: HelpDesk Operator Credentials + FortiGate Connector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end">
          {/* Operator Username */}
          <div className="min-w-0">
            <label className={`block text-xs font-medium mb-1.5 ${textMuted}`}>
              {isEn ? 'Operator Username' : 'نام کاربری اپراتور'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={ram.operatorUsername}
              onChange={(e) =>
                patchHelpdeskFortigateRamSnapshot({ operatorUsername: e.target.value })
              }
              placeholder={currentUser?.username || 'helpdesk_op'}
              className={`w-full min-w-0 h-[38px] px-3 py-2 rounded-lg border text-xs font-mono outline-none transition ${inputCls}`}
              required
            />
          </div>

          {/* Operator Password */}
          <div className="min-w-0">
            <label className={`block text-xs font-medium mb-1.5 ${textMuted}`}>
              {isEn ? 'Operator Password (RAM)' : 'رمز عبور اپراتور (RAM)'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                value={ram.operatorPassword}
                onChange={(e) =>
                  patchHelpdeskFortigateRamSnapshot({ operatorPassword: e.target.value })
                }
                placeholder="••••••••"
                className={`w-full min-w-0 h-[38px] px-3 py-2 pe-9 rounded-lg border text-xs font-mono outline-none transition ${inputCls}`}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={isEn ? 'Toggle password visibility' : 'نمایش/مخفی کردن رمز'}
                className={`absolute inset-y-0 end-0 px-2.5 flex items-center cursor-pointer ${textMuted}`}
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* FortiGate Connector Selector */}
          <div className="min-w-0">
            <label className={`block text-xs font-medium mb-1.5 ${textMuted}`}>
              {isEn ? 'FortiGate Firewall (API)' : 'فایروال فورتی‌گیت (API)'}
            </label>
            <select
              value={ram.connectorId}
              onChange={(e) =>
                patchHelpdeskFortigateRamSnapshot({ connectorId: e.target.value })
              }
              className={`w-full min-w-0 h-[38px] px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
            >
              {ram.connectors.length === 0 ? (
                <option value="">
                  {isEn ? 'No FortiGate API connectors found' : 'فورتی‌گیتی تعریف نشده'}
                </option>
              ) : (
                ram.connectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.baseUrl.replace(/^https?:\/\//i, '')}
                    {c.username ? ` · ${c.username}` : ''})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Row 2: Target IP, Target Username, Optional VDOM, and Spacious Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          {/* Target User IP */}
          <div className="lg:col-span-4 min-w-0">
            <label className={`block text-xs font-medium mb-1.5 ${textMuted}`}>
              {isEn ? 'Target IP Address' : 'آی‌پی سیستم / کاربر'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={ram.targetIp}
              onChange={(e) => patchHelpdeskFortigateRamSnapshot({ targetIp: e.target.value })}
              placeholder="10.10.20.45"
              className={`w-full min-w-0 h-[38px] px-3 py-2 rounded-lg border text-xs font-mono outline-none transition ${inputCls}`}
            />
          </div>

          {/* Target Username */}
          <div className="lg:col-span-3 min-w-0">
            <label className={`block text-xs font-medium mb-1.5 ${textMuted}`}>
              {isEn ? 'Target Username' : 'نام کاربری هدف'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={ram.targetUsername}
              onChange={(e) =>
                patchHelpdeskFortigateRamSnapshot({ targetUsername: e.target.value })
              }
              placeholder="a.rezaei"
              className={`w-full min-w-0 h-[38px] px-3 py-2 rounded-lg border text-xs font-mono outline-none transition ${inputCls}`}
            />
          </div>

          {/* Optional VDOM */}
          <div className="lg:col-span-2 min-w-0">
            <label className={`block text-xs font-medium mb-1.5 ${textMuted}`}>
              {isEn ? 'VDOM (Optional)' : 'VDOM (اختیاری)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={ram.vdom}
              onChange={(e) => patchHelpdeskFortigateRamSnapshot({ vdom: e.target.value })}
              placeholder={ram.data?.firewallSystem.vdom || 'root'}
              className={`w-full min-w-0 h-[38px] px-3 py-2 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
            />
          </div>

          {/* Spacious Action Buttons inside bounds */}
          <div className="sm:col-span-2 lg:col-span-3 min-w-0 flex items-center justify-end gap-2">
            <button
              type="submit"
              disabled={ram.loading || !ram.connectorId}
              className="flex-1 min-w-[130px] h-[38px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition whitespace-nowrap cursor-pointer"
            >
              {ram.loading ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Search className="w-4 h-4 shrink-0" />
              )}
              <span>{isEn ? 'Inspect User' : 'بررسی کاربر'}</span>
            </button>
            <button
              type="button"
              onClick={() => wipeHelpdeskFortigateRamSession()}
              title={
                isEn
                  ? 'Clear password, target query & results from RAM'
                  : 'پاک‌سازی رمز اپراتور و نتایج از حافظه RAM'
              }
              aria-label={isEn ? 'Wipe RAM session' : 'پاک‌سازی حافظه موقت'}
              className={`shrink-0 h-[38px] w-[38px] flex items-center justify-center rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
              }`}
            >
              <Eraser className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* AD User Directory Browser / Quick Finder */}
        {showUserBrowser && (
          <div className={`rounded-xl border p-3.5 space-y-3 ${subSurfaceBg}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Search className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span className={textPrimary}>
                    {isEn
                      ? 'Active Directory User Directory Finder'
                      : 'جستجو و انتخاب کاربر از Active Directory'}
                  </span>
                </div>
                <p className={`mt-1 text-[11px] ${textMuted}`}>
                  {isEn
                    ? 'Uses your Operator Username & Password above (or custom AD credentials below, RAM-only) to find a domain account and fill Target Username.'
                    : 'برای جستجوی کاربران Active Directory و قرارگرفتن خودکار در «نام کاربری هدف»، از نام کاربری و رمز اپراتور بالا (یا حساب دامین مجزا در زیر، صرفاً در RAM) استفاده می‌شود.'}
                </p>
              </div>
              {ram.adSearchMeta && (
                <span className={`text-[11px] font-mono ${textMuted}`} dir="ltr">
                  {ram.adSearchMeta.domainName} ({ram.adSearchMeta.domainController})
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <div className="flex items-center gap-2 min-w-[210px]">
                <label className={`whitespace-nowrap ${textMuted}`}>
                  {isEn ? 'DC (Optional):' : 'دامین کنترلر (اختیاری):'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={ram.adDomainController}
                  onChange={(e) =>
                    patchHelpdeskFortigateRamSnapshot({ adDomainController: e.target.value })
                  }
                  placeholder="dc01.corp.local"
                  className={`flex-1 min-w-[140px] px-2.5 py-1 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                />
              </div>

              <label className={`inline-flex items-center gap-1.5 cursor-pointer select-none ${textSecondary}`}>
                <input
                  type="checkbox"
                  checked={ram.adUseSeparateCreds}
                  onChange={(e) =>
                    patchHelpdeskFortigateRamSnapshot({
                      adUseSeparateCreds: e.target.checked,
                      adSearchError: null,
                      adSearchErrorFa: null,
                    })
                  }
                  className="rounded border-slate-400 text-sky-600 focus:ring-sky-500"
                />
                <span>
                  {isEn
                    ? 'Use separate AD credentials for directory search (RAM only)'
                    : 'استفاده از نام کاربری/رمز دامین مجزا برای جستجو (فقط در RAM)'}
                </span>
              </label>
            </div>

            {ram.adUseSeparateCreds && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  dir="ltr"
                  autoComplete="off"
                  value={ram.adSearchUsername}
                  onChange={(e) =>
                    patchHelpdeskFortigateRamSnapshot({ adSearchUsername: e.target.value })
                  }
                  placeholder={isEn ? 'AD Username (CORP\\helpdesk)' : 'نام کاربری دامین (CORP\\helpdesk)'}
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                />
                <div className="relative">
                  <input
                    type={showAdSearchPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    value={ram.adSearchPassword}
                    onChange={(e) =>
                      patchHelpdeskFortigateRamSnapshot({ adSearchPassword: e.target.value })
                    }
                    placeholder={isEn ? 'AD Password (RAM only)' : 'رمز عبور دامین (فقط RAM)'}
                    className={`w-full px-3 py-1.5 pe-8 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdSearchPassword((v) => !v)}
                    aria-label={isEn ? 'Toggle AD password visibility' : 'نمایش/مخفی کردن رمز AD'}
                    className={`absolute inset-y-0 end-2 flex items-center cursor-pointer ${textMuted}`}
                  >
                    {showAdSearchPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                dir="ltr"
                value={adBrowserQuery}
                onChange={(e) => setAdBrowserQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSearchDirectoryUsers();
                  }
                }}
                placeholder={
                  isEn
                    ? 'Type part of username, display name, email, or department (leave empty for top 50 users)'
                    : 'بخشی از نام کاربری، نام کامل، ایمیل یا دپارتمان را بنویسید (یا برای ۵۰ کاربر اول خالی بگذارید)'
                }
                className={`flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
              />
              <button
                type="button"
                disabled={ram.adSearching || !canUseAdSearchCreds}
                onClick={() => void handleSearchDirectoryUsers()}
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {ram.adSearching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>{isEn ? 'Search AD Users' : 'جستجوی کاربران'}</span>
              </button>
            </div>

            {ram.adSearchError && (
              <div className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                {isEn ? ram.adSearchError : ram.adSearchErrorFa || ram.adSearchError}
              </div>
            )}

            {ram.adSearchResults.length > 0 && (
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/30 border border-slate-700/30 rounded-lg">
                {ram.adSearchResults.map((u) => (
                  <button
                    key={u.distinguishedName || u.samAccountName}
                    type="button"
                    onClick={() => {
                      patchHelpdeskFortigateRamSnapshot({ targetUsername: u.samAccountName });
                      setShowUserBrowser(false);
                    }}
                    className={`w-full text-start px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs transition cursor-pointer ${
                      isLightMode ? 'hover:bg-sky-50' : 'hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-semibold ${textPrimary}`}>
                          {u.displayName || u.samAccountName}
                        </span>
                        <span className="font-mono text-[11px] text-teal-500" dir="ltr">
                          @{u.samAccountName}
                        </span>
                        {u.accountLocked && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-semibold">
                            {isEn ? 'Locked' : 'قفل‌شده'}
                          </span>
                        )}
                        {!u.accountEnabled && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-semibold">
                            {isEn ? 'Disabled' : 'غیرفعال'}
                          </span>
                        )}
                        {(u.department || u.jobTitle) && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded border ${subSurfaceBg} ${textMuted}`}>
                            {[u.jobTitle, u.department].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                      <div className={`text-[11px] truncate ${textMuted}`}>
                        {u.email ? `${u.email} · ` : ''}
                        {u.organizationalUnit || u.distinguishedName}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-sky-500 shrink-0">
                      {isEn ? 'Select User' : 'انتخاب کاربر'}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {!ram.adSearching &&
              ram.adSearchMeta &&
              ram.adSearchResults.length === 0 &&
              !ram.adSearchError && (
                <div className={`text-xs px-3 py-2 rounded-lg border ${subSurfaceBg} ${textMuted}`}>
                  {isEn
                    ? 'No Active Directory users matched your query.'
                    : 'هیچ کاربری در اکتیو دایرکتوری با این عبارت یافت نشد.'}
                </div>
              )}
          </div>
        )}

        {/* VDOM quick selector & Hint Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {ram.data && ram.data.firewallSystem.availableVdoms.length > 1 && (
              <>
                <span className={textMuted}>{isEn ? 'Quick VDOM:' : 'انتخاب سریع VDOM:'}</span>
                {ram.data.firewallSystem.availableVdoms.slice(0, 6).map((vd) => (
                  <button
                    key={vd}
                    type="button"
                    onClick={() => patchHelpdeskFortigateRamSnapshot({ vdom: vd })}
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                      ram.vdom === vd
                        ? 'bg-teal-600 text-white border-teal-600'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {vd}
                  </button>
                ))}
              </>
            )}
          </div>
          <span className={textMuted}>
            {isEn
              ? 'Tip: Enter Target IP, Target Username, or both for cross-referenced FortiGate & FortiClient telemetry.'
              : 'نکته: می‌توانید IP کاربر، نام کاربری، یا هر دو را هم‌زمان وارد کنید تا ترافیک عادی و ترافیک VPN با هم تطبیق داده شوند.'}
          </span>
        </div>
      </form>

      {/* Connector Error or Inspection Error */}
      {(connectorsError || ram.error) && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 flex items-start gap-3 text-rose-500">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-1 text-xs">
            <div className="font-bold">
              {isEn ? 'FortiGate Inspection Error' : 'خطا در استعلام از فورتی‌گیت'}
            </div>
            <div className="leading-relaxed">
              {connectorsError || (isEn ? ram.error : ram.errorFa || ram.error)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setConnectorsError(null);
              patchHelpdeskFortigateRamSnapshot({ error: null, errorFa: null });
            }}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Loaded Identity & Firewall Summary Banner */}
      {ram.data && (
        <div className={`rounded-xl border p-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 ${surfaceBg}`}>
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                ram.data.resolvedIdentity.isQuarantinedOrBanned
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                  : ram.data.internetAuth.isAuthenticated || ram.data.trafficSummary.activeSessionCount > 0
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-500'
              }`}
            >
              {ram.data.resolvedIdentity.isQuarantinedOrBanned ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-sm font-bold font-mono ${textPrimary}`} dir="ltr">
                  {ram.data.resolvedIdentity.primaryUsername ||
                    ram.data.resolvedIdentity.primaryIp ||
                    ram.data.query.targetUsername ||
                    ram.data.query.targetIp}
                </span>
                {ram.data.resolvedIdentity.primaryIp && (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-mono ${subSurfaceBg} ${textPrimary}`}
                    dir="ltr"
                  >
                    {renderClickableIp(ram.data.resolvedIdentity.primaryIp, 'font-semibold', 'IP: ')}
                  </span>
                )}
                {ram.data.resolvedIdentity.vpnTunnelIps.map((vip) => (
                  <span
                    key={vip}
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-mono ${
                      isLightMode
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                        : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                    }`}
                    dir="ltr"
                  >
                    {renderClickableIp(vip, 'font-semibold', 'VPN IP: ')}
                  </span>
                ))}
                {ram.data.resolvedIdentity.isQuarantinedOrBanned && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-bold">
                    {isEn ? 'QUARANTINED / BANNED' : 'قرنطینه / مسدودشده'}
                  </span>
                )}
              </div>

              <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${textMuted}`}>
                <span>
                  {isEn ? 'Firewall:' : 'فایروال:'}{' '}
                  <strong className={textPrimary}>
                    {ram.data.firewallSystem.hostname || ram.data.connector.name}
                  </strong>
                </span>
                <span>·</span>
                <span dir="ltr">
                  {ram.data.firewallSystem.model || 'FortiGate'}{' '}
                  {ram.data.firewallSystem.version
                    ? `(${ram.data.firewallSystem.version}${
                        ram.data.firewallSystem.build ? ` b${ram.data.firewallSystem.build}` : ''
                      })`
                    : ''}
                </span>
                <span>·</span>
                <span dir="ltr">VDOM: {ram.data.firewallSystem.vdom}</span>
                <span>·</span>
                <span dir="ltr">{ram.data.durationMs}ms</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={ram.loading || ram.polling}
              onClick={() => void runHelpdeskFortigateInspect({ isLivePoll: true })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
                  : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-100'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-teal-500 ${
                  ram.loading || ram.polling ? 'animate-spin' : ''
                }`}
              />
              <span>{isEn ? 'Live Refresh' : 'بروزرسانی زنده'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div
        className={`flex flex-wrap gap-1.5 p-1.5 rounded-xl border ${
          isLightMode ? 'bg-slate-100/90 border-slate-200' : 'bg-slate-900/90 border-slate-800'
        }`}
      >
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = ram.activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => patchHelpdeskFortigateRamSnapshot({ activeSubTab: tab.id })}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-teal-600 text-white shadow-sm'
                  : isLightMode
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-mono tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : isLightMode
                      ? 'bg-slate-200 text-slate-700'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Empty Initial Prompt */}
      {!ram.data && ram.activeSubTab !== 'history' && (
        <div className={`rounded-2xl border p-8 text-center space-y-3 ${surfaceBg}`}>
          <ShieldCheck className="w-10 h-10 mx-auto text-teal-500 opacity-85" />
          <h3 className={`text-sm font-bold ${textPrimary}`}>
            {isEn
              ? 'Ready to Inspect FortiGate User Session, Policies & VPN'
              : 'آماده استعلام زنده کاربر، اینترنت، پالیسی و VPN از فورتی‌گیت'}
          </h3>
          <p className={`text-xs max-w-2xl mx-auto leading-relaxed ${textMuted}`}>
            {isEn
              ? 'Enter your HelpDesk operator username & password above, select a FortiGate firewall connector, provide a target IP and/or username, and click Inspect.'
              : 'نام کاربری و رمز خودتان را در فرم بالا وارد کنید، فایروال فورتی‌گیت را انتخاب کرده، IP سیستم یا نام کاربری هدف را بنویسید و روی دکمه «بررسی» کلیک کنید.'}
          </p>
        </div>
      )}

      {/* TAB 1: Overview & Internet Auth */}
      {ram.data && ram.activeSubTab === 'overview' && (() => {
        const authDurations = (ram.data.internetAuth.records || [])
          .map((r) => r.durationSec)
          .filter((d): d is number => d !== null && d !== undefined && Number.isFinite(d) && d >= 0);
        const primaryAuthDuration = authDurations.length > 0 ? Math.max(...authDurations) : null;
        const authExpiries = (ram.data.internetAuth.records || [])
          .map((r) => r.expirySec)
          .filter((d): d is number => d !== null && d !== undefined && Number.isFinite(d) && d >= 0);
        const primaryAuthExpiry = authExpiries.length > 0 ? Math.max(...authExpiries) : null;
        const vpnDurations = (ram.data.vpnStatus.tunnels || [])
          .map((t) => t.durationSec)
          .filter((d): d is number => d !== null && d !== undefined && Number.isFinite(d) && d >= 0);
        const primaryVpnDuration = vpnDurations.length > 0 ? Math.max(...vpnDurations) : null;
        const sessionDurations = (ram.data.sessions || [])
          .map((s) => s.durationSec)
          .filter((d): d is number => d !== null && d !== undefined && Number.isFinite(d) && d >= 0);
        const maxSessionDuration = sessionDurations.length > 0 ? Math.max(...sessionDurations) : null;

        const adProfile = ram.data.adDirectoryProfile;
        const fgGroupSet = new Set(
          (ram.data.internetAuth.primaryGroups || []).map((g) => g.trim().toLowerCase())
        );
        const filteredAdGroups = (adProfile?.groups || []).filter((g) =>
          !adGroupSearch.trim()
            ? true
            : g.cn.toLowerCase().includes(adGroupSearch.trim().toLowerCase()) ||
              g.dn.toLowerCase().includes(adGroupSearch.trim().toLowerCase())
        );

        return (
        <div className="space-y-5">
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Internet Authentication Card */}
            <div className={`rounded-xl border p-4 space-y-2 ${surfaceBg}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium ${textMuted}`}>
                  {isEn ? 'Internet Authentication' : 'وضعیت احراز هویت اینترنت'}
                </span>
                <UserCheck
                  className={`w-4 h-4 ${
                    ram.data.internetAuth.status === 'authenticated'
                      ? 'text-emerald-500'
                      : ram.data.internetAuth.status === 'unavailable'
                      ? 'text-amber-500'
                      : 'text-rose-500'
                  }`}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-base font-bold ${
                    ram.data.internetAuth.status === 'authenticated'
                      ? 'text-emerald-500'
                      : ram.data.internetAuth.status === 'unavailable'
                      ? 'text-amber-500'
                      : 'text-rose-500'
                  }`}
                >
                  {ram.data.internetAuth.status === 'authenticated'
                    ? isEn
                      ? 'Authenticated'
                      : 'احراز هویت شده'
                    : ram.data.internetAuth.status === 'unavailable'
                    ? isEn
                      ? 'API Read Limited'
                      : 'محدودیت خواندن API'
                    : isEn
                    ? 'Not Authenticated'
                    : 'احراز هویت نشده'}
                </span>
                {primaryAuthDuration !== null && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono tabular-nums font-semibold ${
                      isLightMode
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    }`}
                    dir="ltr"
                  >
                    <Clock className="w-3 h-3 shrink-0" />
                    {formatDurationHuman(primaryAuthDuration, isEn)}
                  </span>
                )}
              </div>
              <div className={`text-[11px] truncate ${textMuted}`}>
                {isEn ? 'Method:' : 'روش:'} {ram.data.internetAuth.primaryMethod}
                {ram.data.internetAuth.primaryGroups.length > 0
                  ? ` · ${ram.data.internetAuth.primaryGroups.slice(0, 2).join(', ')}`
                  : ''}
              </div>
            </div>

            {/* Bandwidth & Speed Card */}
            <div className={`rounded-xl border p-4 space-y-2 ${surfaceBg}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium ${textMuted}`}>
                  {isEn ? 'Bandwidth & Speed (TX / RX)' : 'مصرف پهنای‌باند و سرعت'}
                </span>
                <Activity className="w-4 h-4 text-sky-500" />
              </div>
              <div className={`text-base font-bold font-mono tabular-nums ${textPrimary}`} dir="ltr">
                {formatBytesHuman(ram.data.trafficSummary.totalBytes)}
              </div>
              <div className={`text-[11px] font-mono tabular-nums ${textMuted}`} dir={latestRateSample ? 'ltr' : undefined}>
                {latestRateSample
                  ? `TX ${formatBitrateHuman(latestRateSample.txBps)} · RX ${formatBitrateHuman(
                      latestRateSample.rxBps
                    )}`
                  : ram.autoPollMs > 0 || ram.polling || ram.loading
                  ? isEn
                    ? 'Measuring live TX/RX speed (~1.5s)...'
                    : 'در حال محاسبه سرعت لحظه‌ای (~۱.۵ ثانیه)...'
                  : `TX ${formatBytesHuman(ram.data.trafficSummary.totalTxBytes)} · RX ${formatBytesHuman(
                      ram.data.trafficSummary.totalRxBytes
                    )}`}
              </div>
            </div>

            {/* Matched Firewall Policies Card */}
            <div className={`rounded-xl border p-4 space-y-2 ${surfaceBg}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium ${textMuted}`}>
                  {isEn ? 'Matched Firewall Policies' : 'پالیسی‌های مچ‌شده فایروال'}
                </span>
                <Flame className="w-4 h-4 text-orange-500" />
              </div>
              <div className={`text-base font-bold font-mono tabular-nums ${textPrimary}`}>
                {ram.data.matchedPolicies.length}{' '}
                <span className={`text-xs font-normal ${textMuted}`}>
                  ({ram.data.trafficSummary.activeSessionCount}{' '}
                  {isEn ? 'sessions' : 'سشن فعال'})
                </span>
              </div>
              <div className={`text-[11px] truncate ${textMuted}`}>
                {ram.data.matchedPolicies[0]
                  ? `#${ram.data.matchedPolicies[0].policyId} · ${ram.data.matchedPolicies[0].name}`
                  : isEn
                  ? 'No active policy sessions'
                  : 'سشن فعالی یافت نشد'}
              </div>
            </div>

            {/* VPN / FortiClient Card */}
            <div className={`rounded-xl border p-4 space-y-2 ${surfaceBg}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium ${textMuted}`}>
                  {isEn ? 'VPN & FortiClient Status' : 'وضعیت VPN و فورتی‌کلاینت'}
                </span>
                <Wifi
                  className={`w-4 h-4 ${
                    ram.data.vpnStatus.hasActiveVpn ? 'text-indigo-500' : textMuted
                  }`}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-base font-bold ${
                    ram.data.vpnStatus.hasActiveVpn ? 'text-indigo-500' : textPrimary
                  }`}
                >
                  {ram.data.vpnStatus.hasActiveVpn
                    ? ram.data.vpnStatus.isFortiClientActive
                      ? isEn
                        ? 'FortiClient Connected'
                        : 'فورتی‌کلاینت متصل است'
                      : isEn
                      ? 'VPN Connected'
                      : 'VPN فعال است'
                    : isEn
                    ? 'No Active VPN'
                    : 'بدون اتصال VPN'}
                </span>
                {ram.data.vpnStatus.hasActiveVpn && primaryVpnDuration !== null && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono tabular-nums font-semibold ${
                      isLightMode
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300'
                    }`}
                    dir="ltr"
                  >
                    <Clock className="w-3 h-3 shrink-0" />
                    {formatDurationHuman(primaryVpnDuration, isEn)}
                  </span>
                )}
              </div>
              <div className={`text-[11px] truncate ${textMuted}`}>
                {ram.data.vpnStatus.hasActiveVpn
                  ? `${ram.data.vpnStatus.primaryVpnType} · ${ram.data.vpnStatus.internalPaths.length} ${
                      isEn ? 'internal paths' : 'مسیر داخلی'
                    }`
                  : isEn
                  ? 'Checked SSL-VPN & IPsec tables'
                  : 'بررسی در جداول SSL-VPN و IPsec انجام شد'}
              </div>
            </div>
          </div>

          {/* Sleek Session Duration & Active Directory / FortiGate Groups Showcase */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Card: Session & Connection Duration */}
            <div className={`lg:col-span-5 rounded-xl border p-4 space-y-3.5 ${surfaceBg}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isLightMode ? 'bg-teal-50 text-teal-600' : 'bg-teal-500/15 text-teal-400'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className={`text-xs font-bold truncate ${textPrimary}`}>
                      {isEn
                        ? 'Session & Connection Duration'
                        : 'مدت زمان اتصال و سشن کاربر (Duration)'}
                    </h3>
                    <p className={`text-[11px] truncate ${textMuted}`}>
                      {isEn
                        ? 'Live FortiGate auth age, expiration & VPN uptime'
                        : 'زمان سپری‌شده احراز هویت، انقضای سشن و مدت اتصال VPN'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                {/* Firewall / FSSO Auth Duration Tile */}
                <div
                  className={`rounded-lg border p-3 flex items-center justify-between gap-3 ${
                    primaryAuthDuration !== null
                      ? isLightMode
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-emerald-500/10 border-emerald-500/25'
                      : subSurfaceBg
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                      <UserCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>
                        {isEn ? 'Internet / FSSO Auth Duration' : 'مدت زمان احراز هویت اینترنت / FSSO'}
                      </span>
                    </div>
                    <div className={`text-[11px] truncate ${textMuted}`}>
                      {ram.data.internetAuth.records.length > 0
                        ? `${ram.data.internetAuth.primaryMethod}${
                            ram.data.internetAuth.records[0]?.server &&
                            ram.data.internetAuth.records[0].server !== '-'
                              ? ` · ${ram.data.internetAuth.records[0].server}`
                              : ''
                          }`
                        : isEn
                        ? 'No active Firewall/FSSO auth entry'
                        : 'رکورد فعال احراز هویت فایروال ثبت نشده است'}
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div
                      className={`text-sm font-bold font-mono tabular-nums ${
                        primaryAuthDuration !== null ? 'text-emerald-500' : textMuted
                      }`}
                    >
                      {formatDurationHuman(primaryAuthDuration, isEn)}
                    </div>
                    {primaryAuthExpiry !== null && (
                      <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
                        {isEn ? 'TTL:' : 'باقی‌مانده:'} {formatDurationHuman(primaryAuthExpiry, isEn)}
                      </div>
                    )}
                  </div>
                </div>

                {/* VPN / FortiClient Connected Duration Tile */}
                <div
                  className={`rounded-lg border p-3 flex items-center justify-between gap-3 ${
                    ram.data.vpnStatus.hasActiveVpn
                      ? isLightMode
                        ? 'bg-indigo-50/80 border-indigo-200'
                        : 'bg-indigo-500/10 border-indigo-500/30'
                      : subSurfaceBg
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                      <Wifi className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>
                        {isEn ? 'VPN / FortiClient Uptime' : 'مدت زمان اتصال به FortiVPN'}
                      </span>
                    </div>
                    <div className={`text-[11px] truncate ${textMuted}`}>
                      {ram.data.vpnStatus.hasActiveVpn
                        ? `${ram.data.vpnStatus.primaryVpnType}${
                            ram.data.vpnStatus.tunnels[0]?.assignedTunnelIp &&
                            ram.data.vpnStatus.tunnels[0].assignedTunnelIp !== '-'
                              ? ` · VIP ${ram.data.vpnStatus.tunnels[0].assignedTunnelIp}`
                              : ''
                          }`
                        : isEn
                        ? 'Not currently connected via SSL-VPN or IPsec'
                        : 'در حال حاضر متصل به VPN نیست'}
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div
                      className={`text-sm font-bold font-mono tabular-nums ${
                        ram.data.vpnStatus.hasActiveVpn && primaryVpnDuration !== null
                          ? 'text-indigo-500'
                          : textMuted
                      }`}
                    >
                      {ram.data.vpnStatus.hasActiveVpn
                        ? formatDurationHuman(primaryVpnDuration, isEn)
                        : '-'}
                    </div>
                    {ram.data.vpnStatus.hasActiveVpn && (
                      <div className={`text-[10px] font-mono ${textMuted}`}>
                        {ram.data.vpnStatus.tunnels.length}{' '}
                        {isEn ? 'tunnel(s)' : 'تونل فعال'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Longest Live Firewall Session Tile */}
                <div className={`rounded-lg border p-3 flex items-center justify-between gap-3 ${subSurfaceBg}`}>
                  <div className="min-w-0 space-y-0.5">
                    <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                      <Activity className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span>
                        {isEn ? 'Longest Active Session Age' : 'بیشترین عمر سشن ترافیکی فعال'}
                      </span>
                    </div>
                    <div className={`text-[11px] truncate ${textMuted}`}>
                      {isEn
                        ? `Across ${ram.data.trafficSummary.activeSessionCount} live session(s)`
                        : `در میان ${ram.data.trafficSummary.activeSessionCount} سشن فعال فایروال`}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                      maxSessionDuration !== null ? 'text-sky-500' : textMuted
                    }`}
                  >
                    {formatDurationHuman(maxSessionDuration, isEn)}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Active Directory & FortiGate User Groups */}
            <div className={`lg:col-span-7 rounded-xl border p-4 space-y-3.5 ${surfaceBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isLightMode ? 'bg-indigo-50 text-indigo-600' : 'bg-indigo-500/15 text-indigo-400'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className={`text-xs font-bold truncate ${textPrimary}`}>
                      {isEn
                        ? 'Active Directory & FortiGate User Groups'
                        : 'گروه‌های اکتیو دایرکتوری و فورتی‌گیت کاربر'}
                    </h3>
                    <p className={`text-[11px] truncate ${textMuted}`}>
                      {adProfile?.available
                        ? `${adProfile.displayName || adProfile.username}${
                            adProfile.department ? ` · ${adProfile.department}` : ''
                          }${adProfile.title ? ` (${adProfile.title})` : ''}${
                            adProfile.domainName ? ` · ${adProfile.domainName}` : ''
                          }`
                        : isEn
                        ? 'Groups reported by FortiGate Auth / FSSO / VPN and Active Directory LDAP'
                        : 'گروه‌های دریافتی از احراز هویت فورتی‌گیت (Auth/FSSO/VPN) و اکتیو دایرکتوری (LDAP)'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {adProfile?.available && adProfile.groups.length > 6 && (
                    <div className="relative">
                      <Search
                        className={`w-3 h-3 absolute top-2 ${isEn ? 'left-2' : 'right-2'} ${textMuted}`}
                      />
                      <input
                        type="text"
                        value={adGroupSearch}
                        onChange={(e) => setAdGroupSearch(e.target.value)}
                        placeholder={isEn ? 'Filter groups...' : 'فیلتر گروه...'}
                        className={`py-1 rounded-md border text-[11px] w-36 outline-none ${
                          isEn ? 'pl-6 pr-2' : 'pr-6 pl-2'
                        } ${inputCls}`}
                      />
                    </div>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-mono tabular-nums font-semibold ${
                      isLightMode
                        ? 'bg-slate-100 border-slate-200 text-slate-700'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {adProfile?.available
                      ? `AD: ${adProfile.groups.length}`
                      : `FG: ${ram.data.internetAuth.primaryGroups.length}`}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {/* Active Directory Groups (LDAP) */}
                <div className={`rounded-lg border p-3 space-y-2 ${subSurfaceBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold flex items-center gap-1.5 ${textPrimary}`}>
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>
                        {isEn
                          ? 'Active Directory Security Groups (LDAP)'
                          : 'گروه‌های امنیتی اکتیو دایرکتوری (Active Directory)'}
                      </span>
                    </span>
                    {adProfile?.sourceDc && (
                      <span className={`text-[10px] font-mono ${textMuted}`} dir="ltr">
                        DC: {adProfile.sourceDc}
                      </span>
                    )}
                  </div>

                  {!adProfile ? (
                    <div className={`text-[11px] ${textMuted}`}>
                      {ram.data.resolvedIdentity.primaryUsername
                        ? isEn
                          ? 'Click Inspect to query Active Directory LDAP groups for this user.'
                          : 'برای دریافت لیست گروه‌های اکتیو دایرکتوری، استعلام کامل (بررسی) را بزنید.'
                        : isEn
                        ? 'No username resolved for this IP yet to query Active Directory.'
                        : 'هنوز نام کاربری برای این IP جهت استعلام از اکتیو دایرکتوری شناسایی نشده است.'}
                    </div>
                  ) : !adProfile.available ? (
                    <div className={`text-[11px] ${textMuted}`}>
                      {adProfile.error ||
                        (isEn
                          ? 'Active Directory group lookup unavailable.'
                          : 'امکان استعلام گروه‌های اکتیو دایرکتوری در دسترس نیست.')}
                    </div>
                  ) : filteredAdGroups.length === 0 ? (
                    <div className={`text-[11px] ${textMuted}`}>
                      {adProfile.groups.length === 0
                        ? isEn
                          ? 'No Active Directory group memberships found.'
                          : 'عضویت در هیچ گروه اکتیو دایرکتوری یافت نشد.'
                        : isEn
                        ? 'No group matched your filter.'
                        : 'گروهی با این عبارت یافت نشد.'}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1" dir="ltr">
                      {filteredAdGroups.map((grp, gIdx) => {
                        const isMatchedOnFg = fgGroupSet.has(grp.cn.toLowerCase());
                        return (
                          <span
                            key={`${grp.dn}-${gIdx}`}
                            title={grp.dn}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition ${
                              grp.isPrimary
                                ? isLightMode
                                  ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold'
                                  : 'bg-amber-500/15 border-amber-500/35 text-amber-300 font-semibold'
                                : isMatchedOnFg
                                ? isLightMode
                                  ? 'bg-teal-50 border-teal-300 text-teal-800 font-semibold'
                                  : 'bg-teal-500/15 border-teal-500/35 text-teal-300 font-semibold'
                                : isLightMode
                                ? 'bg-white border-slate-200 text-slate-800'
                                : 'bg-slate-900 border-slate-700 text-slate-200'
                            }`}
                          >
                            {isMatchedOnFg && <CheckCircle2 className="w-3 h-3 text-teal-500 shrink-0" />}
                            <span>{grp.cn}</span>
                            {grp.isPrimary && (
                              <span className="text-[9px] uppercase tracking-wide opacity-80">
                                {isEn ? 'Primary' : 'اصلی'}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* FortiGate Auth / FSSO / VPN Matched Groups */}
                <div className={`rounded-lg border p-3 space-y-2 ${subSurfaceBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold flex items-center gap-1.5 ${textPrimary}`}>
                      <Layers className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                      <span>
                        {isEn
                          ? 'FortiGate Active Session Groups (Auth / FSSO / VPN)'
                          : 'گروه‌های فعال شناسایی‌شده روی فورتی‌گیت (Auth / FSSO / VPN)'}
                      </span>
                    </span>
                    <span className={`text-[10px] font-mono ${textMuted}`}>
                      {ram.data.internetAuth.primaryGroups.length}
                    </span>
                  </div>

                  {ram.data.internetAuth.primaryGroups.length === 0 ? (
                    <div className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? 'No explicit user group tag returned by FortiGate Auth / FSSO / VPN tables.'
                        : 'گروه مستقیمی در رکورد احراز هویت/VPN فورتی‌گیت ثبت نشده است.'}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5" dir="ltr">
                      {ram.data.internetAuth.primaryGroups.map((g) => (
                        <span
                          key={g}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-mono font-semibold ${
                            isLightMode
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                          <span>{g}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Internet / Firewall Auth Details + Detected Endpoint Hardware */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Authenticated User Records */}
            <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe className="w-4 h-4 text-emerald-500 shrink-0" />
                  <h3 className={`text-xs font-bold truncate ${textPrimary}`}>
                    {isEn
                      ? 'Firewall / Captive / FSSO User Authentication Records'
                      : 'جزئیات احراز هویت اینترنت و فایروال (Auth / FSSO)'}
                  </h3>
                  <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                    ({ram.data.internetAuth.records.length})
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openFirewallAuthPanel('authenticate')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                      authPanelOpen && authMode === 'authenticate'
                        ? isLightMode
                          ? 'bg-slate-200 text-slate-800'
                          : 'bg-slate-800 text-slate-200'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {authPanelOpen && authMode === 'authenticate'
                        ? isEn
                          ? 'Close Form'
                          : 'بستن فرم'
                        : isEn
                        ? 'Authenticate'
                        : 'احراز هویت'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openFirewallAuthPanel('deauthenticate')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                      authPanelOpen && authMode === 'deauthenticate'
                        ? isLightMode
                          ? 'bg-slate-200 text-slate-800'
                          : 'bg-slate-800 text-slate-200'
                        : 'bg-rose-600 hover:bg-rose-500 text-white'
                    }`}
                  >
                    <UserX className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {authPanelOpen && authMode === 'deauthenticate'
                        ? isEn
                          ? 'Close Form'
                          : 'بستن فرم'
                        : isEn
                        ? 'De-authenticate'
                        : 'لغو احراز هویت'}
                    </span>
                  </button>
                </div>
              </div>

              {authFeedback && (
                <div
                  className={`rounded-lg border p-3 text-xs space-y-2 ${
                    authFeedback.ok
                      ? authFeedback.effectiveAccessLikely === false
                        ? 'bg-amber-500/10 border-amber-500/35 text-amber-500'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {authFeedback.ok ? (
                        authFeedback.effectiveAccessLikely === false ? (
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        )
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span className="leading-relaxed break-words" dir={isEn ? 'ltr' : 'rtl'}>
                        {authFeedback.text}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAuthFeedback(null)}
                      className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {authFeedback.createdRecord && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono pt-1" dir="ltr">
                      <span className="px-1.5 py-0.5 rounded bg-slate-500/15">
                        User: {authFeedback.createdRecord.username}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-500/15">
                        IP: {authFeedback.createdRecord.ipAddress}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-500/15">
                        Method: {authFeedback.createdRecord.method}
                      </span>
                      {authFeedback.createdRecord.server && authFeedback.createdRecord.server !== '-' && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-500/15">
                          Server: {authFeedback.createdRecord.server}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold ${
                          authFeedback.createdRecord.groups.length > 0
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/20 text-amber-500'
                        }`}
                      >
                        Groups:{' '}
                        {authFeedback.createdRecord.groups.length > 0
                          ? authFeedback.createdRecord.groups.join(', ')
                          : 'NONE (Empty)'}
                      </span>
                      {authFeedback.sessionClearStatus === 'cleared' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                          Stale Sessions Cleared
                        </span>
                      )}
                    </div>
                  )}

                  {authFeedback.warnings && authFeedback.warnings.length > 0 && (
                    <div
                      className={`rounded-md border p-2 space-y-1 text-[11px] leading-relaxed ${
                        isLightMode
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-amber-950/35 border-amber-500/35 text-amber-200'
                      }`}
                      dir={isEn ? 'ltr' : 'rtl'}
                    >
                      {authFeedback.warnings.map((w, wi) => (
                        <div key={wi} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {authPanelOpen && (
                <form
                  onSubmit={handleSubmitFirewallAuth}
                  className={`rounded-lg border p-3.5 space-y-3 ${subSurfaceBg}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className={`inline-flex items-center rounded-lg border p-0.5 text-[11px] font-semibold ${
                        isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setAuthMode('authenticate')}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          authMode === 'authenticate'
                            ? 'bg-emerald-600 text-white'
                            : textMuted
                        }`}
                      >
                        {isEn ? 'Authenticate User' : 'ثبت احراز هویت'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthMode('deauthenticate')}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          authMode === 'deauthenticate'
                            ? 'bg-rose-600 text-white'
                            : textMuted
                        }`}
                      >
                        {isEn ? 'De-authenticate User' : 'لغو احراز هویت (Kick)'}
                      </button>
                    </div>
                    <span className={`text-[10px] font-mono ${textMuted}`} dir="ltr">
                      {authMode === 'authenticate'
                        ? `POST /api/v2/monitor/user/firewall/auth?vdom=${ram.vdom.trim() || ram.data.firewallSystem.vdom || 'root'}`
                        : `POST /api/v2/monitor/user/firewall/deauth?vdom=${ram.vdom.trim() || ram.data.firewallSystem.vdom || 'root'}`}
                      {ram.data.firewallSystem.version ? ` · FortiOS ${ram.data.firewallSystem.version}` : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                        {authMode === 'authenticate'
                          ? isEn
                            ? 'Target IP Address'
                            : 'آی‌پی سیستم کاربر'
                          : isEn
                          ? 'Target IP Address (or leave empty if Username given)'
                          : 'آی‌پی سیستم کاربر (یا خالی بگذارید اگر نام کاربری وارد شد)'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        required={authMode === 'authenticate' || !authUsername.trim()}
                        value={authTargetIp}
                        onChange={(e) => setAuthTargetIp(e.target.value)}
                        placeholder="10.10.20.45"
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                        {authMode === 'authenticate'
                          ? isEn
                            ? 'Target Username'
                            : 'نام کاربری'
                          : isEn
                          ? 'Target Username (Optional)'
                          : 'نام کاربری (اختیاری)'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        required={authMode === 'authenticate'}
                        value={authUsername}
                        onChange={(e) => setAuthUsername(e.target.value)}
                        placeholder="a.rezaei"
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                      />
                    </div>
                    {authMode === 'authenticate' && (
                      <>
                        <div>
                          <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                            {isEn ? 'User Password (RAM only, if required)' : 'رمز کاربر هدف (فقط RAM در صورت نیاز)'}
                          </label>
                          <div className="relative">
                            <input
                              type={showAuthUserPassword ? 'text' : 'password'}
                              dir="ltr"
                              value={authUserPassword}
                              onChange={(e) => setAuthUserPassword(e.target.value)}
                              placeholder="••••••••"
                              className={`w-full px-2.5 py-1.5 pe-8 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowAuthUserPassword((v) => !v)}
                              className={`absolute inset-y-0 end-2 flex items-center cursor-pointer ${textMuted}`}
                            >
                              {showAuthUserPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                            {isEn ? 'LDAP / RADIUS Server (Optional)' : 'نام سرور LDAP / RADIUS (اختیاری)'}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            list="fg-auth-servers-list"
                            value={authServerName}
                            onChange={(e) => setAuthServerName(e.target.value)}
                            placeholder={ram.data.authServers?.[0]?.name || 'AD-LDAP'}
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                          />
                          {ram.data.authServers && ram.data.authServers.length > 0 && (
                            <datalist id="fg-auth-servers-list">
                              {ram.data.authServers.map((s) => (
                                <option key={`${s.type}-${s.name}`} value={s.name}>
                                  {s.type.toUpperCase()} {s.serverHost ? `(${s.serverHost})` : ''}
                                </option>
                              ))}
                            </datalist>
                          )}
                        </div>
                        <div className="sm:col-span-2">
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <label className={`block text-[11px] font-medium ${textMuted}`}>
                              {isEn
                                ? 'Firewall User Group (Recommended when policy uses User Groups)'
                                : 'گروه کاربری فایروال (پیشنهادی در صورت استفاده پالیسی از User Group)'}
                            </label>
                            <FieldInfoTooltip
                              isEn={isEn}
                              isLightMode={isLightMode}
                              fieldName={isEn ? 'Firewall User Group & Password' : 'گروه کاربری فایروال و رمز عبور'}
                              whatIsIt={
                                isEn
                                  ? 'Specifies the FortiGate Firewall User Group (from /cmdb/user/group) to associate with the authenticated IP session.'
                                  : 'نام گروه کاربری فایروال در فورتی‌گیت (/cmdb/user/group) را مشخص می‌کند تا نشست IP به پالیسی‌های مجاز متصل شود.'
                              }
                              whyNeeded={
                                isEn
                                  ? 'If a firewall policy requires a User Group and the user is added without password verification or a bound group (Groups: Empty), FortiGate displays the entry yet the client PC remains blocked by the policy.'
                                  : 'اگر پالیسی فورتی‌گیت روی User Group تنظیم شده باشد و کاربر بدون احراز رمز/سرور یا بدون گروه ثبت شود (Groups: خالی)، در لیست ظاهر می‌شود اما ترافیک سیستم کاربر همچنان مسدود می‌ماند.'
                              }
                              example="Internet-Users (with AD-LDAP server + user password)"
                            />
                          </div>
                          <input
                            type="text"
                            dir="ltr"
                            list="fg-auth-groups-list"
                            value={authUserGroup}
                            onChange={(e) => setAuthUserGroup(e.target.value)}
                            placeholder={
                              ram.data.authGroups?.find((g) => !g.groupType.toLowerCase().includes('fsso'))?.name ||
                              'Firewall-Users'
                            }
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                          />
                          {ram.data.authGroups && ram.data.authGroups.length > 0 && (
                            <datalist id="fg-auth-groups-list">
                              {ram.data.authGroups.map((g) => (
                                <option key={g.name} value={g.name}>
                                  {g.groupType} {g.memberServers.length > 0 ? `· ${g.memberServers.join(', ')}` : ''}
                                </option>
                              ))}
                            </datalist>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAuthPanelOpen(false)}
                      className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-700'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {isEn ? 'Cancel' : 'انصراف'}
                    </button>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg disabled:opacity-50 text-white text-xs font-semibold cursor-pointer ${
                        authMode === 'deauthenticate'
                          ? 'bg-rose-600 hover:bg-rose-500'
                          : 'bg-emerald-600 hover:bg-emerald-500'
                      }`}
                    >
                      {authBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : authMode === 'deauthenticate' ? (
                        <UserX className="w-3.5 h-3.5" />
                      ) : (
                        <UserCheck className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {authMode === 'deauthenticate'
                          ? isEn
                            ? 'De-authenticate on FortiGate'
                            : 'لغو احراز هویت در فورتی‌گیت'
                          : isEn
                          ? 'Authenticate on FortiGate'
                          : 'ثبت احراز هویت روی فورتی‌گیت'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {ram.data.internetAuth.records.length === 0 ? (
                <div className={`rounded-lg border p-4 text-xs ${subSurfaceBg} ${textMuted}`}>
                  {isEn
                    ? 'No active Firewall/Captive/FSSO authentication entry matched this IP or username.'
                    : 'هیچ رکورد احراز هویت فعالی (Captive / FSSO / Firewall Auth) برای این کاربر یا IP ثبت نشده است.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] ${isLightMode ? 'border-slate-200' : 'border-slate-800'} ${textMuted}`}>
                        <th className="py-2 text-start font-medium">{isEn ? 'Username' : 'نام کاربری'}</th>
                        <th className="py-2 text-start font-medium">{isEn ? 'IP / Intf' : 'IP / اینترفیس'}</th>
                        <th className="py-2 text-start font-medium">{isEn ? 'Method' : 'روش احراز'}</th>
                        <th className="py-2 text-start font-medium">{isEn ? 'Groups' : 'گروه‌ها'}</th>
                        <th className="py-2 text-end font-medium">{isEn ? 'Duration / Action' : 'مدت / عملیات'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/30">
                      {ram.data.internetAuth.records.map((rec, i) => (
                        <tr key={`${rec.username}-${rec.ipAddress}-${i}`}>
                          <td className={`py-2 font-mono font-semibold ${textPrimary}`} dir="ltr">
                            {rec.username}
                          </td>
                          <td className={`py-2 font-mono ${textSecondary}`} dir="ltr">
                            {renderClickableIp(rec.ipAddress)} ({rec.sourceInterface})
                          </td>
                          <td className="py-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                isLightMode
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              {rec.method}
                            </span>
                          </td>
                          <td className={`py-2 ${textMuted}`}>
                            {rec.groups.length > 0 ? (
                              <div className="flex flex-wrap gap-1 max-w-[220px]" dir="ltr">
                                {rec.groups.slice(0, 4).map((grp) => (
                                  <span
                                    key={grp}
                                    className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                                      isLightMode
                                        ? 'bg-slate-100 border-slate-200 text-slate-700'
                                        : 'bg-slate-800 border-slate-700 text-slate-200'
                                    }`}
                                  >
                                    {grp}
                                  </span>
                                ))}
                                {rec.groups.length > 4 && (
                                  <span
                                    title={rec.groups.join(', ')}
                                    className="px-1.5 py-0.5 rounded bg-slate-500/15 text-[10px] font-mono"
                                  >
                                    +{rec.groups.length - 4}
                                  </span>
                                )}
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className={`py-2 text-end font-mono tabular-nums ${textMuted}`}>
                            <div className="inline-flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                                <Clock className="w-3 h-3 text-teal-500 shrink-0" />
                                <span>{formatDurationHuman(rec.durationSec, isEn)}</span>
                              </span>
                              {(rec.ipAddress !== '-' || rec.id !== null) && (
                                <button
                                  type="button"
                                  disabled={authBusy}
                                  onClick={() => void handleDeauthRow(rec)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-500/40 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-[10px] font-semibold cursor-pointer disabled:opacity-40"
                                >
                                  <UserX className="w-3 h-3" />
                                  <span>{isEn ? 'De-auth' : 'لغو Auth'}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Detected Endpoint Hardware & OS */}
            <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-sky-500" />
                  <h3 className={`text-xs font-bold ${textPrimary}`}>
                    {isEn
                      ? 'FortiGate Detected Endpoint & MAC Identity'
                      : 'مشخصات دستگاه و سیستم‌عامل شناسایی‌شده توسط فورتی‌گیت'}
                  </h3>
                </div>
                <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                  {ram.data.endpointDevices.length}
                </span>
              </div>

              {ram.data.endpointDevices.length === 0 ? (
                <div className={`rounded-lg border p-4 text-xs ${subSurfaceBg} ${textMuted}`}>
                  {isEn
                    ? 'No device inventory record returned by FortiGate device detection for this query.'
                    : 'اطلاعات شناسایی سخت‌افزار/MAC در جدول Device Inventory فورتی‌گیت برای این مورد یافت نشد.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {ram.data.endpointDevices.map((dev, idx) => (
                    <div
                      key={`${dev.ipAddress}-${dev.macAddress}-${idx}`}
                      className={`rounded-lg border p-3 flex flex-wrap items-center justify-between gap-3 ${subSurfaceBg}`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-xs font-bold font-mono ${textPrimary}`} dir="ltr">
                            {dev.hostname || dev.ipAddress}
                          </span>
                          <span className={`text-[11px] font-mono ${textMuted}`} dir="ltr">
                            MAC: {dev.macAddress}
                          </span>
                          {dev.isOnline && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-500">
                              {isEn ? 'Online' : 'آنلاین'}
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] ${textMuted}`}>
                          {[
                            dev.osName ? `${dev.osName} ${dev.osVersion}`.trim() : '',
                            dev.hardwareVendor,
                            dev.detectedInterface ? `Intf: ${dev.detectedInterface}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || '-'}
                        </div>
                      </div>
                      <div className={`text-xs font-mono ${textSecondary}`} dir="ltr">
                        {renderClickableIp(dev.ipAddress, 'font-semibold')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* API Module Probe Transparency Diagnostics */}
          <div className={`rounded-xl border p-4 space-y-2.5 ${surfaceBg}`}>
            <div className={`text-xs font-bold ${textPrimary}`}>
              {isEn
                ? 'Live FortiGate REST API Module Diagnostics'
                : 'وضعیت واقعی ماژول‌های فراخوانی‌شده از API فورتی‌گیت'}
            </div>
            <div className="flex flex-wrap gap-2">
              {ram.data.moduleDiagnostics.map((m, idx) => (
                <div
                  key={`${m.module}-${idx}`}
                  title={m.error || `${m.endpoint} (${m.latencyMs}ms)`}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono flex items-center gap-1.5 ${
                    m.ok
                      ? isLightMode
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : isLightMode
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  }`}
                  dir="ltr"
                >
                  <span>{m.module}</span>
                  <span className="opacity-75">
                    {m.ok ? `OK (${m.recordCount})` : m.httpCode ? `HTTP ${m.httpCode}` : 'ERR'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
        );
      })()}

      {/* TAB 2: Bandwidth & Live Speed Charts */}
      {ram.data && ram.activeSubTab === 'bandwidth' && (
        <FortigateTrafficCharts
          data={ram.data}
          samples={ram.bandwidthSamples}
          isLightMode={isLightMode}
          isEn={isEn}
          autoPollMs={ram.autoPollMs}
          busy={ram.loading || ram.polling}
          onMeasureNow={() => void runHelpdeskFortigateInspect({ isLivePoll: true })}
          onSetAutoPoll={(ms) => setHelpdeskFortigateAutoPoll(ms)}
          onOpenIpInEndpointHelpdesk={
            onNavigateToEndpointHelpdesk ? handleOpenIpInEndpointHelpdesk : undefined
          }
        />
      )}

      {/* TAB 3: Matched Firewall Policies & Active / Retained Sessions */}
      {ram.data && ram.activeSubTab === 'policies_sessions' && (
        <div className="space-y-4">
          {/* Sub-tabs Bar: Live Now vs FortiGate Retained History */}
          <div className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${surfaceBg}`}>
            <div
              className={`inline-flex items-center rounded-lg border p-0.5 text-xs font-semibold ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setPoliciesSubView('live')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                  policiesSubView === 'live'
                    ? 'bg-teal-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{isEn ? 'Live Active Sessions & Policies' : 'نمای لایو (سشن‌ها و پالیسی‌های فعال هم‌اکنون)'}</span>
                <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-black/15">
                  {ram.data.sessions.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPoliciesSubView('retained')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                  policiesSubView === 'retained'
                    ? 'bg-indigo-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>{isEn ? 'FortiGate Retained History (Logs & Hits)' : 'تاریخچه نگهداری‌شده در فورتی‌گیت (لاگ‌ها و آمار پالیسی)'}</span>
                <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-black/15">
                  {ram.data.retainedTrafficLogs?.length || 0}
                </span>
              </button>
            </div>

            <div className={`text-[11px] ${textMuted}`}>
              {policiesSubView === 'live'
                ? isEn
                  ? 'Showing live active firewall sessions open right now.'
                  : 'نمایش سشن‌های فعال باز در همین لحظه روی فایروال.'
                : isEn
                ? `FortiGate log store: ${ram.data.retainedLogsMeta?.source || 'none'} (${ram.data.retainedTrafficLogs?.length || 0} entries retained)`
                : `منبع تاریخچه فورتی‌گیت: ${ram.data.retainedLogsMeta?.source || 'none'} (${ram.data.retainedTrafficLogs?.length || 0} رکورد)`}
            </div>
          </div>

          {policiesSubView === 'live' ? (
            <div className="space-y-5">
              {/* Live-Matched Policies */}
              <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-orange-500" />
                    <h3 className={`text-sm font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Live-Matched Firewall Policies (Active Flows Now)'
                        : 'پالیسی‌های مچ‌شده در سشن‌های فعال هم‌اکنون'}
                    </h3>
                  </div>
                  <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                    {liveMatchedPolicies.length}
                  </span>
                </div>

                {liveMatchedPolicies.length === 0 ? (
                  <div className={`rounded-lg border p-5 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                    {isEn
                      ? 'No live active firewall sessions matched any policy right now. Switch to "FortiGate Retained History" above to check past traffic logs.'
                      : 'در این لحظه هیچ سشن فعالی برای این کاربر باز نیست. برای بررسی ترافیک‌های قبلی از تب «تاریخچه نگهداری‌شده در فورتی‌گیت» در بالا استفاده کنید.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr
                          className={`border-b text-[11px] ${
                            isLightMode ? 'border-slate-200' : 'border-slate-800'
                          } ${textMuted}`}
                        >
                          <th className="py-2 text-start font-medium">ID</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Policy Name' : 'نام پالیسی'}</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Interfaces' : 'اینترفیس‌ها'}</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Security Profiles / NAT' : 'پروفایل امنیتی / NAT'}</th>
                          <th className="py-2 text-end font-medium">{isEn ? 'Live Sessions' : 'سشن لایو'}</th>
                          <th className="py-2 text-end font-medium">{isEn ? 'Live TX / RX' : 'حجم لایو (TX/RX)'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/30">
                        {liveMatchedPolicies.map((pol) => {
                          const activeProfiles = [
                            pol.profiles.webFilter ? `WF:${pol.profiles.webFilter}` : '',
                            pol.profiles.appControl ? `App:${pol.profiles.appControl}` : '',
                            pol.profiles.av ? `AV:${pol.profiles.av}` : '',
                            pol.profiles.ips ? `IPS:${pol.profiles.ips}` : '',
                            pol.profiles.sslInspection ? `SSL:${pol.profiles.sslInspection}` : '',
                          ].filter(Boolean);

                          return (
                            <tr key={pol.policyId}>
                              <td className={`py-2.5 font-mono font-bold text-teal-500`} dir="ltr">
                                #{pol.policyId}
                              </td>
                              <td className="py-2.5">
                                <div className={`font-semibold ${textPrimary}`}>{pol.name}</div>
                                {pol.comments && (
                                  <div className={`text-[11px] ${textMuted}`}>{pol.comments}</div>
                                )}
                              </td>
                              <td className={`py-2.5 font-mono text-[11px] ${textSecondary}`} dir="ltr">
                                {pol.srcInterfaces.join(',') || '*'} → {pol.dstInterfaces.join(',') || '*'}
                              </td>
                              <td className="py-2.5">
                                <div className="flex flex-wrap gap-1">
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold ${
                                      pol.action === 'accept'
                                        ? 'bg-emerald-500/15 text-emerald-500'
                                        : 'bg-rose-500/15 text-rose-500'
                                    }`}
                                  >
                                    {pol.action}
                                  </span>
                                  {pol.natEnabled !== null && (
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                                        isLightMode
                                          ? 'bg-slate-100 text-slate-700'
                                          : 'bg-slate-800 text-slate-300'
                                      }`}
                                    >
                                      {pol.natEnabled ? 'NAT:ON' : 'NAT:OFF'}
                                    </span>
                                  )}
                                  {activeProfiles.map((prof) => (
                                    <span
                                      key={prof}
                                      className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                                        isLightMode
                                          ? 'bg-sky-50 text-sky-700'
                                          : 'bg-sky-500/15 text-sky-300'
                                      }`}
                                      dir="ltr"
                                    >
                                      {prof}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className={`py-2.5 text-end font-mono tabular-nums font-bold ${textPrimary}`}>
                                {pol.sessionCount}
                              </td>
                              <td className={`py-2.5 text-end font-mono tabular-nums ${textSecondary}`} dir="ltr">
                                {formatBytesHuman(pol.txBytes)} / {formatBytesHuman(pol.rxBytes)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Searchable Live Active Sessions Table */}
              <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-sky-500" />
                    <h3 className={`text-sm font-bold ${textPrimary}`}>
                      {isEn ? 'Live Active Firewall Sessions' : 'جدول نشست‌های فعال هم‌اکنون (Live Active Sessions)'}
                    </h3>
                    <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                      ({filteredSessions.length}/{ram.data.sessions.length})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={sessionScopeFilter}
                      onChange={(e) => setSessionScopeFilter(e.target.value as any)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                    >
                      <option value="all">{isEn ? 'All Flows' : 'همه ترافیک‌ها'}</option>
                      <option value="vpn">{isEn ? 'VPN / FortiClient Only' : 'فقط VPN / FortiClient'}</option>
                      <option value="internal">{isEn ? 'Internal LAN Only' : 'فقط مسیرهای داخلی'}</option>
                      <option value="wan">{isEn ? 'Internet / WAN Only' : 'فقط اینترنت / WAN'}</option>
                    </select>
                    <input
                      type="text"
                      value={sessionSearch}
                      onChange={(e) => setSessionSearch(e.target.value)}
                      placeholder={isEn ? 'Search IP, domain, app, policy...' : 'جستجوی IP، آدرس، سرویس یا پالیسی...'}
                      className={`w-56 px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                    />
                  </div>
                </div>

                {filteredSessions.length === 0 ? (
                  <div className={`rounded-lg border p-5 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                    {isEn
                      ? 'No live active firewall sessions match the current filter.'
                      : 'هیچ نشست فعال لحظه‌ای مطابق با فیلتر فعلی یافت نشد.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[500px]">
                    <table className="w-full text-xs">
                      <thead>
                        <tr
                          className={`border-b text-[11px] ${
                            isLightMode ? 'border-slate-200' : 'border-slate-800'
                          } ${textMuted}`}
                        >
                          <th className="py-2 text-start font-medium">{isEn ? 'Source -> Destination Address & IP' : 'مبدا -> آدرس و IP مقصد'}</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'App / Service' : 'سرویس / اپلیکیشن'}</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Policy' : 'پالیسی'}</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Interfaces' : 'اینترفیس'}</th>
                          <th className="py-2 text-end font-medium">{isEn ? 'TX / RX' : 'ارسال / دریافت'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/30">
                        {filteredSessions.slice(0, 120).map((s) => {
                          const destDisplay = s.dstHostname || s.dstAddressLabel || '';
                          return (
                            <tr key={s.sessionId}>
                              <td className="py-2 font-mono text-[11px]" dir="ltr">
                                {destDisplay && (
                                  <div className="font-bold text-teal-500 truncate max-w-[340px]">
                                    {destDisplay}
                                  </div>
                                )}
                                <div className={`font-semibold flex flex-wrap items-center gap-1 ${textPrimary}`} dir="ltr">
                                  <span>
                                    {renderClickableIp(s.srcIp)}
                                    {s.srcPort ? `:${s.srcPort}` : ''}
                                  </span>
                                  <span>→</span>
                                  <span>
                                    {renderClickableIp(s.dstIp)}
                                    {s.dstPort ? `:${s.dstPort}` : ''}
                                  </span>
                                </div>
                                {s.isNat && (
                                  <div className={`text-[10px] ${textMuted}`}>
                                    NAT: {s.natIp}
                                  </div>
                                )}
                              </td>
                              <td className="py-2">
                                <span className={`font-mono font-semibold ${textPrimary}`} dir="ltr">
                                  {s.application}
                                </span>
                                <div className={`text-[10px] font-mono ${textMuted}`} dir="ltr">
                                  {s.protocol}
                                  {s.dstPort ? `/${s.dstPort}` : ''}
                                </div>
                              </td>
                              <td className="py-2">
                                <span className={`font-mono text-teal-500 font-semibold`} dir="ltr">
                                  #{s.policyId ?? '-'}
                                </span>{' '}
                                <span className={textSecondary}>{s.policyName}</span>
                              </td>
                              <td className={`py-2 font-mono text-[11px] ${textMuted}`} dir="ltr">
                                {s.srcInterface} → {s.dstInterface}
                              </td>
                              <td className={`py-2 text-end font-mono tabular-nums ${textPrimary}`} dir="ltr">
                                {formatBytesHuman(s.txBytes)} / {formatBytesHuman(s.rxBytes)}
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
          ) : (
            <div className="space-y-5">
              {/* Retained / Cumulative Matched Firewall Policies */}
              <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-indigo-500" />
                    <h3 className={`text-sm font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Policies Matched in FortiGate Retained History & Cumulative Appliance Hit Counters'
                        : 'پالیسی‌های مچ‌شده در تاریخچه نگهداری‌شده فورتی‌گیت و آمار کلی برخورد (Hit Count)'}
                    </h3>
                  </div>
                  <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                    {retainedMatchedPolicies.length}
                  </span>
                </div>

                {retainedMatchedPolicies.length === 0 ? (
                  <div className={`rounded-lg border p-5 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                    {ram.data.retainedLogsMeta?.available
                      ? isEn
                        ? 'No historical traffic log entries matched any policy for this user/IP in the retained FortiGate log window.'
                        : 'هیچ رکوردی در تاریخچه فعلی لاگ‌های فورتی‌گیت برای این کاربر/IP ثبت نشده است.'
                      : isEn
                      ? `FortiGate retained traffic logs unavailable (${ram.data.retainedLogsMeta?.error || 'Logging disabled or REST admin lacks loggrp read privilege'}).`
                      : `دسترسی به لاگ‌های تاریخی فورتی‌گیت امکان‌پذیر نشد (${ram.data.retainedLogsMeta?.error || 'لاگ‌گیری دیسک/حافظه غیرفعال یا ادمین API فاقد دسترسی loggrp است'}).`}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr
                          className={`border-b text-[11px] ${
                            isLightMode ? 'border-slate-200' : 'border-slate-800'
                          } ${textMuted}`}
                        >
                          <th className="py-2 text-start font-medium">ID</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Policy Name' : 'نام پالیسی'}</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Source' : 'وضعیت تطبیق'}</th>
                          <th className="py-2 text-end font-medium">{isEn ? 'User Retained Logs' : 'لاگ‌های کاربر'}</th>
                          <th className="py-2 text-end font-medium">{isEn ? 'Retained TX / RX' : 'حجم در تاریخچه'}</th>
                          <th className="py-2 text-end font-medium">{isEn ? 'Global Policy Hits / Last Used' : 'آمار کل پالیسی / آخرین مصرف'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/30">
                        {retainedMatchedPolicies.map((pol) => (
                          <tr key={pol.policyId}>
                            <td className={`py-2.5 font-mono font-bold text-indigo-500`} dir="ltr">
                              #{pol.policyId}
                            </td>
                            <td className="py-2.5">
                              <div className={`font-semibold flex flex-wrap items-center gap-1.5 ${textPrimary}`}>
                                <span>{pol.name}</span>
                                {(pol.blockedCount || 0) > 0 && (
                                  <span className="px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-500 text-[10px] font-mono font-bold">
                                    {pol.blockedCount} {isEn ? 'blocked' : 'مسدودی'}
                                  </span>
                                )}
                              </div>
                              <div className={`text-[11px] font-mono ${textMuted}`} dir="ltr">
                                {pol.srcInterfaces.join(',') || '*'} → {pol.dstInterfaces.join(',') || '*'} (
                                <span className={pol.action.toLowerCase().includes('deny') ? 'text-rose-500 font-bold' : ''}>
                                  {pol.action}
                                </span>
                                )
                              </div>
                            </td>
                            <td className="py-2.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  pol.matchSource === 'both'
                                    ? 'bg-emerald-500/15 text-emerald-500'
                                    : 'bg-indigo-500/15 text-indigo-400'
                                }`}
                              >
                                {pol.matchSource === 'both'
                                  ? isEn
                                    ? 'Live + History'
                                    : 'لایو + تاریخچه'
                                  : isEn
                                  ? 'Retained History'
                                  : 'تاریخچه / ثبت‌شده'}
                              </span>
                            </td>
                            <td className={`py-2.5 text-end font-mono tabular-nums font-bold ${textPrimary}`}>
                              {pol.historicalSessionCount}
                            </td>
                            <td className={`py-2.5 text-end font-mono tabular-nums ${textSecondary}`} dir="ltr">
                              {formatBytesHuman(pol.historicalTxBytes)} / {formatBytesHuman(pol.historicalRxBytes)}
                            </td>
                            <td className={`py-2.5 text-end font-mono text-[11px] ${textMuted}`} dir="ltr">
                              <div>
                                {pol.fortigateHitCount !== null
                                  ? `${pol.fortigateHitCount.toLocaleString()} hits (${formatBytesHuman(pol.fortigateTotalBytes)})`
                                  : '-'}
                              </div>
                              {pol.lastHistoricalTimestamp && (
                                <div className="text-[10px] opacity-80">
                                  {pol.lastHistoricalTimestamp}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* FortiGate Retained Traffic Logs & Live-Captured History Table */}
              <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Clock className="w-4 h-4 text-indigo-500" />
                      <h3 className={`text-sm font-bold ${textPrimary}`}>
                        {isEn
                          ? 'Retained Traffic History & Blocked Policy Attempts'
                          : 'تاریخچه ترافیک نگهداری‌شده (نشست‌های ثبت‌شده از لایو + لاگ مسدودیت و دیسک)'}
                      </h3>
                      <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                        ({filteredRetainedLogs.length}/{retainedActionStats.total})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setRetainedActionFilter('all')}
                        className={`px-2 py-0.5 rounded border font-medium transition cursor-pointer ${
                          retainedActionFilter === 'all'
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : `${subSurfaceBg} ${textSecondary}`
                        }`}
                      >
                        {isEn ? `All (${retainedActionStats.total})` : `همه (${retainedActionStats.total})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRetainedActionFilter('allowed')}
                        className={`px-2 py-0.5 rounded border font-medium transition cursor-pointer ${
                          retainedActionFilter === 'allowed'
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : `${subSurfaceBg} text-emerald-500`
                        }`}
                      >
                        {isEn ? `Allowed (${retainedActionStats.allowed})` : `مجاز (${retainedActionStats.allowed})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRetainedActionFilter('denied')}
                        className={`px-2 py-0.5 rounded border font-medium transition cursor-pointer ${
                          retainedActionFilter === 'denied'
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : retainedActionStats.denied > 0
                            ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                            : `${subSurfaceBg} ${textMuted}`
                        }`}
                      >
                        {isEn
                          ? `Blocked by Policy / UTM (${retainedActionStats.denied})`
                          : `مسدودشده توسط پالیسی (${retainedActionStats.denied})`}
                      </button>
                      {retainedActionStats.liveCaptured > 0 && (
                        <span className="px-2 py-0.5 rounded border border-teal-500/30 bg-teal-500/10 text-teal-500 font-mono text-[10px]">
                          {isEn
                            ? `${retainedActionStats.liveCaptured} preserved from live`
                            : `${retainedActionStats.liveCaptured} ذخیره از لایو`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={retainedActionFilter}
                      onChange={(e) => setRetainedActionFilter(e.target.value as any)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                    >
                      <option value="all">{isEn ? 'All Actions' : 'همه وضعیت‌ها'}</option>
                      <option value="allowed">{isEn ? 'Allowed / Accept' : 'مجاز (Accept / Close)'}</option>
                      <option value="denied">{isEn ? 'Denied / Blocked / UTM' : 'مسدودشده (Deny / Block)'}</option>
                    </select>
                    <input
                      type="text"
                      value={retainedLogSearch}
                      onChange={(e) => setRetainedLogSearch(e.target.value)}
                      placeholder={isEn ? 'Search URL, address, IP, policy...' : 'جستجوی آدرس، URL، IP یا پالیسی...'}
                      className={`w-56 px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                    />
                  </div>
                </div>

                {!ram.data.retainedLogsMeta?.available && retainedActionStats.total === 0 ? (
                  <div className={`rounded-lg border border-amber-500/30 bg-amber-500/5 p-5 text-xs space-y-1.5`}>
                    <div className="font-bold text-amber-500">
                      {isEn
                        ? 'FortiGate Retained Traffic Logs Not Readable'
                        : 'لاگ‌های داخلی فورتی‌گیت در دسترس نیست'}
                    </div>
                    <div className={textSecondary}>
                      {ram.data.retainedLogsMeta?.error ||
                        (isEn
                          ? 'This FortiGate returned HTTP 404/403 or empty log storage on /api/v2/log/disk|memory/traffic/forward. Verify Forward Traffic logging is enabled on policies and the API admin has Log & Report (loggrp) read access.'
                          : 'این فورتی‌گیت برای مسیرهای /api/v2/log/disk و /memory پاسخی برنگرداند. فعال‌بودن Log Traffic در پالیسی‌ها و داشتن مجوز خواندن Log & Report (loggrp) در پروفایل REST API را بررسی کنید.')}
                    </div>
                  </div>
                ) : (
                  <>
                    {ram.data.retainedLogsMeta?.error && (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-500">
                        {isEn
                          ? `FortiGate disk/memory log note: ${ram.data.retainedLogsMeta.error} (showing sessions captured during live observation)`
                          : `نکته لاگ فورتی‌گیت: ${ram.data.retainedLogsMeta.error} (نشست‌های ثبت‌شده در پایش لایو همچنان نمایش داده می‌شوند)`}
                      </div>
                    )}
                    {filteredRetainedLogs.length === 0 ? (
                      <div className={`rounded-lg border p-5 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                        {retainedActionFilter === 'denied'
                          ? isEn
                            ? 'No policy-denied or UTM-blocked log entries were found for this user/IP in the retained FortiGate log window.'
                            : 'در تاریخچه فعلی فورتی‌گیت، ترافیک مسدودشده‌ای (Deny / Block) برای این کاربر/IP ثبت نشده است (مطمئن شوید Log Violation Traffic / Implicit Deny روی پالیسی‌ها فعال است).'
                          : isEn
                          ? 'No retained traffic log rows matched this query/filter.'
                          : 'رکورد ترافیکی مطابق با فیلتر جستجوی شما یافت نشد.'}
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-[520px]">
                        <table className="w-full text-xs">
                          <thead>
                            <tr
                              className={`border-b text-[11px] ${
                                isLightMode ? 'border-slate-200' : 'border-slate-800'
                              } ${textMuted}`}
                            >
                              <th className="py-2 text-start font-medium">{isEn ? 'Time / Action' : 'زمان / اکشن'}</th>
                              <th className="py-2 text-start font-medium">{isEn ? 'Source -> Destination Address / URL & IP' : 'مبدا -> آدرس مقصد / URL و IP'}</th>
                              <th className="py-2 text-start font-medium">{isEn ? 'App / Service' : 'سرویس / اپلیکیشن'}</th>
                              <th className="py-2 text-start font-medium">{isEn ? 'Policy / Intf' : 'پالیسی / اینترفیس'}</th>
                              <th className="py-2 text-end font-medium">{isEn ? 'TX / RX' : 'ارسال / دریافت'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/30">
                            {filteredRetainedLogs.slice(0, 180).map((log, lIdx) => {
                              const isDeny = isDeniedLogEntry(log.action, log.utmAction);
                              const addrTitle = log.dstHostname || log.dstAddressLabel || '';
                              return (
                                <tr
                                  key={`${log.logId}-${lIdx}`}
                                  className={isDeny ? 'bg-rose-500/5' : ''}
                                >
                                  <td className="py-2 font-mono text-[11px]" dir="ltr">
                                    <div className={textPrimary}>{log.timestamp}</div>
                                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                      <span
                                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                                          isDeny
                                            ? 'bg-rose-500/15 text-rose-500'
                                            : 'bg-emerald-500/15 text-emerald-500'
                                        }`}
                                      >
                                        {isDeny ? `${log.action} · BLOCKED` : log.action}
                                      </span>
                                      {log.utmAction && (
                                        <span className="px-1 py-0.2 rounded bg-amber-500/15 text-amber-500 text-[9px] font-mono uppercase">
                                          UTM:{log.utmAction}
                                        </span>
                                      )}
                                      <span
                                        className={`px-1 py-0.2 rounded text-[9px] uppercase ${
                                          log.logSource === 'live_session'
                                            ? 'bg-teal-500/15 text-teal-500 font-semibold'
                                            : textMuted
                                        }`}
                                      >
                                        {log.logSource === 'live_session'
                                          ? isEn
                                            ? 'LIVE-CAPTURED'
                                            : 'ثبت از لایو'
                                          : log.logSource}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2 font-mono text-[11px]" dir="ltr">
                                    {addrTitle && (
                                      <div className="font-bold text-indigo-400 truncate max-w-[320px]">
                                        {addrTitle}
                                      </div>
                                    )}
                                    <div className={`font-semibold flex flex-wrap items-center gap-1 ${textPrimary}`}>
                                      <span>
                                        {renderClickableIp(log.srcIp)}
                                        {log.srcPort ? `:${log.srcPort}` : ''}
                                      </span>
                                      <span>→</span>
                                      <span>
                                        {renderClickableIp(log.dstIp)}
                                        {log.dstPort ? `:${log.dstPort}` : ''}
                                      </span>
                                    </div>
                                    {log.url && (
                                      <div className={`text-[10px] truncate max-w-[320px] ${textMuted}`}>
                                        {log.url}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2">
                                    <div className={`font-mono font-semibold ${textPrimary}`} dir="ltr">
                                      {log.application}
                                    </div>
                                    <div className={`text-[10px] font-mono ${textMuted}`} dir="ltr">
                                      {log.service}
                                    </div>
                                  </td>
                                  <td className="py-2 text-[11px]">
                                    <div>
                                      <span
                                        className={`font-mono font-semibold ${
                                          isDeny ? 'text-rose-500' : 'text-indigo-400'
                                        }`}
                                        dir="ltr"
                                      >
                                        #{log.policyId ?? '-'}
                                      </span>{' '}
                                      <span className={isDeny ? 'text-rose-400 font-semibold' : textSecondary}>
                                        {log.policyName}
                                      </span>
                                    </div>
                                    <div className={`text-[10px] font-mono ${textMuted}`} dir="ltr">
                                      {log.srcInterface} → {log.dstInterface}
                                    </div>
                                  </td>
                                  <td className={`py-2 text-end font-mono tabular-nums ${textPrimary}`} dir="ltr">
                                    <div>
                                      {formatBytesHuman(log.txBytes)} / {formatBytesHuman(log.rxBytes)}
                                    </div>
                                    {log.durationSec !== null && (
                                      <div className={`text-[10px] ${textMuted}`}>
                                        {formatDurationHuman(log.durationSec, isEn)}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: VPN & FortiClient Internal Paths */}
      {ram.data && ram.activeSubTab === 'vpn_paths' && (
        <div className="space-y-5">
          {/* Active VPN Tunnels */}
          <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-indigo-500" />
                <h3 className={`text-sm font-bold ${textPrimary}`}>
                  {isEn
                    ? 'Active VPN & FortiClient Connections'
                    : 'اتصالات فعال VPN و فورتی‌کلاینت (SSL-VPN / IPsec)'}
                </h3>
              </div>
              <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                {ram.data.vpnStatus.tunnels.length}
              </span>
            </div>

            {ram.data.vpnStatus.tunnels.length === 0 ? (
              <div className={`rounded-lg border p-5 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                {isEn
                  ? 'No active SSL-VPN or IPsec VPN tunnel was found for this user or IP.'
                  : 'در حال حاضر هیچ اتصال فعال SSL-VPN یا IPsec برای این کاربر یا IP روی فورتی‌گیت وجود ندارد.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {ram.data.vpnStatus.tunnels.map((tun, idx) => (
                  <div
                    key={`${tun.vpnType}-${tun.assignedTunnelIp}-${idx}`}
                    className={`rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            tun.isFortiClientLikely
                              ? 'bg-indigo-600 text-white'
                              : 'bg-sky-600 text-white'
                          }`}
                        >
                          {tun.tunnelName}
                        </span>
                        <span className={`text-xs font-mono font-bold ${textPrimary}`} dir="ltr">
                          {tun.username}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono tabular-nums font-bold ${
                            tun.durationSec !== null && tun.durationSec !== undefined
                              ? isLightMode
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300'
                              : isLightMode
                              ? 'bg-slate-100 border-slate-200 text-slate-600'
                              : 'bg-slate-900 border-slate-700 text-slate-400'
                          }`}
                          title={isEn ? 'Connected Duration' : 'مدت زمان اتصال به VPN'}
                        >
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            {isEn ? 'Connected:' : 'مدت اتصال:'}{' '}
                            {formatDurationHuman(tun.durationSec, isEn)}
                          </span>
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-mono font-bold uppercase">
                          {tun.status}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      <div
                        className={`col-span-2 sm:col-span-3 rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${
                          isLightMode
                            ? 'bg-indigo-50/60 border-indigo-200'
                            : 'bg-indigo-500/10 border-indigo-500/25'
                        }`}
                      >
                        <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                          <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span>
                            {isEn ? 'VPN Connection Duration' : 'مدت زمان اتصال فعال به VPN'}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold font-mono tabular-nums text-indigo-500">
                          {formatDurationHuman(tun.durationSec, isEn)}
                        </div>
                      </div>
                      <div>
                        <div className={`text-[10px] ${textMuted}`}>
                          {isEn ? 'Assigned Tunnel IP' : 'آی‌پی تونل (Internal VIP)'}
                        </div>
                        <div className={`font-mono font-bold ${textPrimary}`} dir="ltr">
                          {renderClickableIp(tun.assignedTunnelIp)}
                        </div>
                      </div>
                      <div>
                        <div className={`text-[10px] ${textMuted}`}>
                          {isEn ? 'Remote Public IP' : 'آی‌پی مبدا اینترنت کاربر'}
                        </div>
                        <div className={`font-mono ${textSecondary}`} dir="ltr">
                          {renderClickableIp(tun.remotePublicIp)}
                          {tun.remotePort ? `:${tun.remotePort}` : ''}
                        </div>
                      </div>
                      <div>
                        <div className={`text-[10px] ${textMuted}`}>
                          {isEn ? 'Volume (TX / RX)' : 'حجم تبادل (ارسال / دریافت)'}
                        </div>
                        <div className={`font-mono tabular-nums ${textSecondary}`} dir="ltr">
                          {formatBytesHuman(tun.txBytes)} / {formatBytesHuman(tun.rxBytes)}
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-3">
                        <div className={`text-[10px] mb-1 ${textMuted}`}>
                          {isEn ? 'User Group / 2FA' : 'گروه کاربری / تایید دو مرحله‌ای'}
                        </div>
                        <div className={`flex flex-wrap items-center gap-1.5 ${textSecondary}`}>
                          {tun.userGroups && tun.userGroups.length > 0 ? (
                            tun.userGroups.map((grp) => (
                              <span
                                key={grp}
                                className={`px-2 py-0.5 rounded border text-[10px] font-mono ${
                                  isLightMode
                                    ? 'bg-white border-slate-200 text-slate-700'
                                    : 'bg-slate-900 border-slate-700 text-slate-200'
                                }`}
                              >
                                {grp}
                              </span>
                            ))
                          ) : (
                            <span>{tun.userGroup || '-'}</span>
                          )}
                          {tun.twoFactorAuth !== null && (
                            <span className="text-[11px]">
                              · 2FA: {tun.twoFactorAuth ? (isEn ? 'Yes' : 'بله') : isEn ? 'No' : 'خیر'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {tun.phase2Selectors.length > 0 && (
                      <div className="pt-2 border-t border-slate-800/30 space-y-1">
                        <div className={`text-[10px] font-semibold ${textMuted}`}>
                          {isEn ? 'IPsec Phase 2 Selectors:' : 'مسیرهای Phase 2 تونل:'}
                        </div>
                        {tun.phase2Selectors.map((p2, sIdx) => (
                          <div key={`${p2.name}-${sIdx}`} className={`text-[11px] font-mono ${textSecondary}`} dir="ltr">
                            {p2.name} [{p2.status}]: {p2.srcSubnet} → {p2.dstSubnet}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Internal Paths Accessed via FortiClient / VPN (Live vs Retained History + Multi-Source DNS Records & Internal Servers) */}
          {(() => {
            const livePaths = ram.data.vpnStatus.internalPaths || [];
            const retainedPaths = ram.data.vpnStatus.historicalInternalPaths || [];
            const activePaths = vpnPathsViewMode === 'live' ? livePaths : retainedPaths;
            const filteredDnsCount = ram.data.vpnStatus.filteredDnsServerFlowsCount || 0;
            const dnsServerSummary = ram.data.vpnStatus.dnsServerQuerySummary || [];
            return (
              <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-amber-500 shrink-0" />
                    <div>
                      <h3 className={`text-sm font-bold ${textPrimary}`}>
                        {isEn
                          ? 'Internal Paths, DNS Records & Servers via FortiClient / VPN'
                          : 'آدرس‌ها، رکوردهای DNS و سرورهای داخلی از طریق فورتی‌کلاینت (VPN)'}
                      </h3>
                      <p className={`text-[11px] ${textMuted}`}>
                        {vpnPathsViewMode === 'live'
                          ? isEn
                            ? 'Live internal hostnames/DNS records & server IPs accessed over VPN (pure :53 DNS server queries filtered out).'
                            : 'رکوردها، نام دامنه‌های داخلی و IP سرورهایی که کاربر هم‌اکنون در VPN می‌بیند (کوئری‌های خام پورت ۵۳ سرور DNS جدا شده است).'
                          : isEn
                          ? 'Retained history of resolved internal DNS records (UTM DNS log & DNS-DB) and servers accessed via FortiClient/VPN.'
                          : 'تاریخچه رکوردهای DNS داخلی (لاگ DNS فورتی‌گیت و DNS-DB) و سرورهای داخلی مشاهده‌شده از طریق فورتی‌کلاینت.'}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`inline-flex items-center rounded-lg border p-0.5 text-xs font-semibold shrink-0 ${
                      isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setVpnPathsViewMode('live')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                        vpnPathsViewMode === 'live'
                          ? 'bg-amber-600 text-white'
                          : isLightMode
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>{isEn ? `Live Now (${livePaths.length})` : `لایو هم‌اکنون (${livePaths.length})`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVpnPathsViewMode('retained')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                        vpnPathsViewMode === 'retained'
                          ? 'bg-indigo-600 text-white'
                          : isLightMode
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>{isEn ? `Retained History (${retainedPaths.length})` : `تاریخچه نگهداری‌شده (${retainedPaths.length})`}</span>
                    </button>
                  </div>
                </div>

                {activePaths.length === 0 ? (
                  <div className={`rounded-lg border p-5 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                    {vpnPathsViewMode === 'live'
                      ? ram.data.vpnStatus.hasActiveVpn
                        ? isEn
                          ? 'User VPN is connected, but no active sessions to internal servers/records are open right now (pure DNS :53 resolver chatter is excluded). Check "Retained History" above.'
                          : 'VPN کاربر متصل است، اما در این لحظه نشست فعالی به سمت سرورهای داخلی باز نیست (کوئری‌های خام پورت ۵۳ سرور DNS جدا شده است). تب «تاریخچه نگهداری‌شده» را بررسی کنید.'
                        : isEn
                        ? 'No active VPN tunnel detected right now. Check "Retained History" above for past FortiClient internal paths & DNS records.'
                        : 'تونل VPN فعالی در این لحظه یافت نشد. برای مشاهده مسیرها و رکوردهای قبلی تب «تاریخچه نگهداری‌شده» را بررسی کنید.'
                      : isEn
                      ? 'No retained VPN / FortiClient internal servers or resolved internal DNS records found for this user.'
                      : 'هیچ سرور داخلی یا رکورد DNS داخلی در تاریخچه VPN / فورتی‌کلاینت برای این کاربر یافت نشد.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[520px]">
                    <table className="w-full text-xs">
                      <thead>
                        <tr
                          className={`border-b text-[11px] ${
                            isLightMode ? 'border-slate-200' : 'border-slate-800'
                          } ${textMuted}`}
                        >
                          <th className="py-2 text-start font-medium">
                            {isEn ? 'Internal DNS Record / Hostname & IP' : 'رکورد DNS / آدرس داخلی و IP'}
                          </th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Ports & Services' : 'پورت‌ها و سرویس‌ها'}</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Tunnel -> Out Intf' : 'تونل -> اینترفیس مقصد'}</th>
                          <th className="py-2 text-start font-medium">{isEn ? 'Matched Policies' : 'پالیسی‌ها'}</th>
                          <th className="py-2 text-end font-medium">
                            {vpnPathsViewMode === 'retained'
                              ? isEn
                                ? 'Last Seen / Traffic'
                                : 'آخرین مشاهده / حجم'
                              : isEn
                              ? 'Sessions / Traffic'
                              : 'سشن / حجم'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/30">
                        {activePaths.map((p, idx) => {
                          const allRecords = Array.from(
                            new Set([
                              ...(p.destinationHostname ? [p.destinationHostname] : []),
                              ...(p.dnsRecords || []),
                            ].filter(Boolean))
                          );
                          const primaryRecord = allRecords[0] || '';
                          const extraRecords = allRecords.slice(1, 5);
                          const hasCmdb = Boolean(
                            p.destinationAddressLabel &&
                              !allRecords.some(
                                (r) => r.toLowerCase() === p.destinationAddressLabel.toLowerCase()
                              )
                          );
                          const combinedSvcApps = Array.from(
                            new Set([...(p.applications || []), ...(p.services || [])].filter(Boolean))
                          );
                          return (
                            <tr key={`${vpnPathsViewMode}-${p.srcTunnelIp}-${p.destinationIp}-${idx}`}>
                              <td className="py-2.5 font-mono" dir="ltr">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {primaryRecord ? (
                                    <span
                                      className={`font-bold ${
                                        isLightMode ? 'text-amber-700' : 'text-amber-400'
                                      }`}
                                    >
                                      {primaryRecord}
                                    </span>
                                  ) : !hasCmdb ? (
                                    <span className={`text-[10px] italic ${textMuted}`}>
                                      {isEn
                                        ? 'No DNS/PTR/CMDB hostname logged'
                                        : 'بدون نام ثبت‌شده در DNS/PTR/CMDB'}
                                    </span>
                                  ) : null}
                                  {p.recordType && (
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[9px] font-semibold uppercase tracking-wide ${
                                        isLightMode
                                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                      }`}
                                    >
                                      {p.recordType}
                                    </span>
                                  )}
                                  {hasCmdb && (
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                                        isLightMode
                                          ? 'bg-indigo-50 text-indigo-700'
                                          : 'bg-indigo-500/15 text-indigo-300'
                                      }`}
                                    >
                                      {p.destinationAddressLabel}
                                    </span>
                                  )}
                                </div>
                                {extraRecords.length > 0 && (
                                  <div className={`mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] ${textSecondary}`}>
                                    {extraRecords.map((rec) => (
                                      <span key={rec}>{rec}</span>
                                    ))}
                                  </div>
                                )}
                                <div className={`mt-0.5 font-bold ${textPrimary}`}>
                                  {renderClickableIp(p.destinationIp)}
                                </div>
                              </td>
                              <td className="py-2.5">
                                <div className="flex flex-wrap gap-1" dir="ltr">
                                  {p.destinationPorts.slice(0, 8).map((port) => (
                                    <span
                                      key={port}
                                      className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold ${
                                        isLightMode
                                          ? 'bg-amber-50 text-amber-800'
                                          : 'bg-amber-500/15 text-amber-300'
                                      }`}
                                    >
                                      :{port}
                                    </span>
                                  ))}
                                  {combinedSvcApps.slice(0, 4).map((svcOrApp) => (
                                    <span
                                      key={svcOrApp}
                                      className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                                        isLightMode
                                          ? 'bg-slate-100 text-slate-700'
                                          : 'bg-slate-800 text-slate-300'
                                      }`}
                                    >
                                      {svcOrApp}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className={`py-2.5 font-mono text-[11px] ${textSecondary}`} dir="ltr">
                                {renderClickableIp(p.srcTunnelIp)} ({p.srcInterface}) → {p.dstInterface}
                              </td>
                              <td className={`py-2.5 text-[11px] ${textSecondary}`}>
                                {p.policyNames.join(', ') || '-'}
                              </td>
                              <td className={`py-2.5 text-end font-mono tabular-nums ${textPrimary}`} dir="ltr">
                                <div>
                                  {p.sessionCount} · {formatBytesHuman(p.totalBytes)}
                                </div>
                                {vpnPathsViewMode === 'retained' && p.lastSeen && p.lastSeen !== '-' && (
                                  <div className={`text-[10px] ${textMuted}`}>{p.lastSeen}</div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {(filteredDnsCount > 0 || dnsServerSummary.length > 0) && (
                  <div
                    className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${subSurfaceBg} ${textMuted}`}
                  >
                    <span>
                      {isEn
                        ? `Filtered ${filteredDnsCount} pure DNS-resolver (:53) queries so the table focuses on actual resolved records & internal servers:`
                        : `${filteredDnsCount} کوئری خام پورت ۵۳ به سرورهای DNS از جدول بالا جدا شد تا فقط آدرس‌ها و سرورهای داخلی نمایش داده شوند:`}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]" dir="ltr">
                      {dnsServerSummary.slice(0, 4).map((ds) => (
                        <span
                          key={ds.dnsServerIp}
                          className={`px-2 py-0.5 rounded border ${
                            isLightMode
                              ? 'bg-white border-slate-200 text-slate-700'
                              : 'bg-slate-900 border-slate-800 text-slate-300'
                          }`}
                        >
                          {ds.dnsServerHostname ? `${ds.dnsServerHostname} (${ds.dnsServerIp})` : ds.dnsServerIp} ·{' '}
                          {ds.queryCount}×
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 5: PostgreSQL Inspection History */}
      {ram.activeSubTab === 'history' && (
        <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceBg}`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className={`text-sm font-bold ${textPrimary}`}>
                {isEn
                  ? 'FortiGate Inspection History (PostgreSQL)'
                  : 'تاریخچه بررسی‌های فورتی‌گیت (ذخیره‌شده در PostgreSQL)'}
              </h3>
              <p className={`text-xs ${textMuted}`}>
                {historyScope === 'all'
                  ? isEn
                    ? 'Viewing all HelpDesk operators inspection logs (Passwords never stored).'
                    : 'نمایش تمام سوابق تیم هلپ‌دسک (هیچ رمزی ذخیره نمی‌شود).'
                  : isEn
                  ? 'Viewing your own inspection history records.'
                  : 'نمایش سوابق استعلام‌های ثبت‌شده توسط شما.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {historyStats && (
                <div className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                  {isEn ? 'Total:' : 'کل:'} {historyStats.totalInspections} · VPN:{' '}
                  {historyStats.vpnActiveCount} · Auth: {historyStats.authenticatedCount}
                </div>
              )}
              {!confirmClearHistory ? (
                <button
                  type="button"
                  disabled={loadingHistory || historyTotal === 0}
                  onClick={() => setConfirmClearHistory(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 disabled:opacity-40 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Clear History' : 'پاک‌سازی تاریخچه'}</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    {isEn ? 'Confirm Clear' : 'تایید حذف'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(false)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${subSurfaceBg} ${textSecondary}`}
                  >
                    {isEn ? 'Cancel' : 'انصراف'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {historyNotice && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                historyNotice.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-500'
              }`}
            >
              {historyNotice.text}
            </div>
          )}

          {historyError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {historyError}
            </div>
          )}

          {/* Filter Row */}
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setHistoryPage(1);
                setHistorySearch(historySearchInput);
                loadFortigateHistory({ page: 1, search: historySearchInput });
              }}
              className="flex items-center gap-2 flex-1 min-w-[220px]"
            >
              <input
                type="text"
                value={historySearchInput}
                onChange={(e) => setHistorySearchInput(e.target.value)}
                placeholder={isEn ? 'Search IP, username, firewall...' : 'جستجوی IP، نام کاربری، فایروال...'}
                className={`flex-1 px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                {isEn ? 'Search' : 'جستجو'}
              </button>
            </form>

            <select
              value={historyStatusFilter}
              onChange={(e) => {
                const v = e.target.value as any;
                setHistoryStatusFilter(v);
                setHistoryPage(1);
                loadFortigateHistory({ page: 1, status: v });
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
            >
              <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
              <option value="success">{isEn ? 'Found / Active' : 'یافت‌شده / فعال'}</option>
              <option value="not_found">{isEn ? 'No Activity' : 'بدون ترافیک'}</option>
              <option value="failed">{isEn ? 'Failed' : 'ناموفق'}</option>
            </select>
          </div>

          {loadingHistory ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
              <span className={textMuted}>{isEn ? 'Loading history...' : 'در حال دریافت تاریخچه...'}</span>
            </div>
          ) : historyItems.length === 0 ? (
            <div className={`rounded-lg border p-6 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
              {isEn ? 'No FortiGate inspection history entries yet.' : 'هنوز سابقه‌ای ثبت نشده است.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className={`border-b text-[11px] ${
                      isLightMode ? 'border-slate-200' : 'border-slate-800'
                    } ${textMuted}`}
                  >
                    <th className="py-2 text-start font-medium">{isEn ? 'Target' : 'هدف'}</th>
                    <th className="py-2 text-start font-medium">{isEn ? 'Firewall' : 'فایروال'}</th>
                    <th className="py-2 text-start font-medium">{isEn ? 'Auth / VPN' : 'احراز / VPN'}</th>
                    <th className="py-2 text-end font-medium">{isEn ? 'Sessions / Bytes' : 'سشن / حجم'}</th>
                    <th className="py-2 text-start font-medium">{isEn ? 'Operator / Time' : 'اپراتور / زمان'}</th>
                    <th className="py-2 text-end font-medium">{isEn ? 'Actions' : 'عملیات'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/30">
                  {historyItems.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2.5 font-mono" dir="ltr">
                        <div className={`font-semibold ${textPrimary}`}>
                          {it.resolvedUsername || it.targetUsername || '-'} ·{' '}
                          {renderClickableIp(it.resolvedIp || it.targetIp || '-')}
                        </div>
                        {it.deviceHostname && (
                          <div className={`text-[10px] ${textMuted}`}>{it.deviceHostname}</div>
                        )}
                      </td>
                      <td className={`py-2.5 ${textSecondary}`}>
                        <div>{it.connectorName || it.fortigateHost || '-'}</div>
                        <div className={`text-[10px] font-mono ${textMuted}`} dir="ltr">
                          VDOM: {it.vdom || 'root'}
                        </div>
                      </td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                              it.status === 'failed'
                                ? 'bg-rose-500/15 text-rose-500'
                                : it.isAuthenticated
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'bg-amber-500/15 text-amber-500'
                            }`}
                          >
                            {it.status === 'failed'
                              ? isEn
                                ? 'Failed'
                                : 'خطا'
                              : it.isAuthenticated
                              ? it.authMethod || 'Auth'
                              : isEn
                              ? 'Unauth'
                              : 'نامشخص'}
                          </span>
                          {it.vpnActive && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-indigo-500/15 text-indigo-500">
                              VPN ({it.vpnTunnelIp || it.vpnType})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`py-2.5 text-end font-mono tabular-nums ${textPrimary}`} dir="ltr">
                        {it.activeSessionCount} · {formatBytesHuman(it.totalTxBytes + it.totalRxBytes)}
                      </td>
                      <td className={`py-2.5 text-[11px] ${textMuted}`}>
                        <div className={textSecondary}>{it.actorName}</div>
                        <div>{formatDateDisplay(it.checkedAt, isEn)}</div>
                      </td>
                      <td className="py-2.5 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              patchHelpdeskFortigateRamSnapshot({
                                connectorId: it.connectorId || ram.connectorId,
                                targetIp: it.targetIp || it.resolvedIp || '',
                                targetUsername: it.targetUsername || it.resolvedUsername || '',
                                vdom: it.vdom || '',
                                activeSubTab: 'overview',
                              });
                            }}
                            className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                              isLightMode
                                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                            }`}
                          >
                            {isEn ? 'Load' : 'بارگذاری'}
                          </button>
                          <button
                            type="button"
                            disabled={busyHistoryId === it.id}
                            onClick={() => handleDeleteHistoryItem(it.id)}
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer disabled:opacity-40"
                            aria-label={isEn ? 'Delete entry' : 'حذف'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalHistoryPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
              <span className={textMuted}>
                {isEn
                  ? `Page ${historyPage} of ${totalHistoryPages}`
                  : `صفحه ${historyPage} از ${totalHistoryPages}`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => {
                    const next = Math.max(1, historyPage - 1);
                    setHistoryPage(next);
                    loadFortigateHistory({ page: next });
                  }}
                  className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${subSurfaceBg}`}
                >
                  {isEn ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={historyPage >= totalHistoryPages}
                  onClick={() => {
                    const next = Math.min(totalHistoryPages, historyPage + 1);
                    setHistoryPage(next);
                    loadFortigateHistory({ page: next });
                  }}
                  className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${subSurfaceBg}`}
                >
                  {isEn ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
