import {
  fetchFortigateMonitorConnectors,
  fetchFortigateMonitorLive,
  FortigateMonitorSnapshot,
  FortigateMonitorTrafficHistoryPoint,
  FortigateMonitorWindow,
  HelpdeskFortigateConnectorOption,
} from './api';

export type FortigateMonitorPollInterval = 0 | 5000 | 10000 | 30000;

export interface FortigateLiveTrendPoint {
  timestamp: string;
  txBps: number | null;
  rxBps: number | null;
  authUsers: number;
  vpnUsers: number;
  activeSessions: number;
  focusedUserBytes?: number;
}

export interface FortigateMonitorBucket {
  snapshot: FortigateMonitorSnapshot | null;
  lastFetchedAtMs: number;
  liveSeries: FortigateLiveTrendPoint[];
  perUserLiveSeries: Record<string, FortigateLiveTrendPoint[]>;
  perInterfaceLiveSeries: Record<string, FortigateMonitorTrafficHistoryPoint[]>;
  errorEn: string | null;
  errorFa: string | null;
}

export interface FortigateMonitorSessionState {
  ownerUserKey: string | null;
  connectorsLoaded: boolean;
  connectorsLoading: boolean;
  connectors: HelpdeskFortigateConnectorOption[];
  canExportReports: boolean | null;
  connectorsErrorEn: string | null;
  connectorsErrorFa: string | null;
  selectedConnectorId: string;
  selectedVdom: string;
  timeRange: FortigateMonitorWindow;
  pollIntervalMs: FortigateMonitorPollInterval;
  focusUser: string;
  buckets: Record<string, FortigateMonitorBucket>;
  inFlightKeys: string[];
  initialLoadKeys: string[];
}

function normalizeUserKey(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.includes('\\')) return clean.split('\\').pop()!.trim().toLowerCase();
  if (clean.includes('@')) return clean.split('@')[0].trim().toLowerCase();
  return clean.toLowerCase();
}

export function makeFortigateMonitorBucketKey(
  connectorId: string,
  vdom: string,
  windowMode: FortigateMonitorWindow
): string {
  const cleanConn = String(connectorId || '').trim();
  if (!cleanConn) return '';
  const cleanVdom = String(vdom || '').trim();
  return `${cleanConn}::${cleanVdom}::${windowMode}`;
}

function createInitialState(): FortigateMonitorSessionState {
  return {
    ownerUserKey: null,
    connectorsLoaded: false,
    connectorsLoading: false,
    connectors: [],
    canExportReports: null,
    connectorsErrorEn: null,
    connectorsErrorFa: null,
    selectedConnectorId: '',
    selectedVdom: '',
    timeRange: 'live',
    pollIntervalMs: 10000,
    focusUser: '',
    buckets: {},
    inFlightKeys: [],
    initialLoadKeys: [],
  };
}

let state: FortigateMonitorSessionState = createInitialState();
let activeEpoch = 0;
let warmupRanForOwner: string | null = null;
let connectorsPromise: Promise<HelpdeskFortigateConnectorOption[]> | null = null;
const livePromises = new Map<string, Promise<FortigateMonitorSnapshot | null>>();
const bucketSeqMap = new Map<string, number>();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener error
    }
  });
}

export function getFortigateMonitorSessionSnapshot(): FortigateMonitorSessionState {
  return state;
}

export function subscribeFortigateMonitorCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function normalizeOwner(userKey: string | null | undefined): string | null {
  const clean = String(userKey || '').trim();
  return clean ? clean : null;
}

export function bindFortigateMonitorCacheOwner(
  userKey: string | null | undefined
): void {
  const normalized = normalizeOwner(userKey);
  if (state.ownerUserKey && state.ownerUserKey !== normalized) {
    activeEpoch += 1;
    warmupRanForOwner = null;
    connectorsPromise = null;
    livePromises.clear();
    bucketSeqMap.clear();
    state = {
      ...createInitialState(),
      ownerUserKey: normalized,
    };
    notifyListeners();
    return;
  }
  if (!state.ownerUserKey && normalized) {
    state = {
      ...state,
      ownerUserKey: normalized,
    };
    notifyListeners();
  }
}

export function wipeFortigateMonitorCacheOnLogout(): void {
  activeEpoch += 1;
  warmupRanForOwner = null;
  connectorsPromise = null;
  livePromises.clear();
  bucketSeqMap.clear();
  state = createInitialState();
  notifyListeners();
}

export function setFortigateMonitorSelection(patch: {
  selectedConnectorId?: string;
  selectedVdom?: string;
  timeRange?: FortigateMonitorWindow;
  pollIntervalMs?: FortigateMonitorPollInterval;
  focusUser?: string;
}): void {
  const next: FortigateMonitorSessionState = {
    ...state,
    ...(patch.selectedConnectorId !== undefined
      ? { selectedConnectorId: patch.selectedConnectorId }
      : {}),
    ...(patch.selectedVdom !== undefined
      ? { selectedVdom: patch.selectedVdom }
      : {}),
    ...(patch.timeRange !== undefined ? { timeRange: patch.timeRange } : {}),
    ...(patch.pollIntervalMs !== undefined
      ? { pollIntervalMs: patch.pollIntervalMs }
      : {}),
    ...(patch.focusUser !== undefined ? { focusUser: patch.focusUser } : {}),
  };
  state = next;
  notifyListeners();
}

export async function ensureFortigateMonitorConnectors(
  forceRefresh = false
): Promise<HelpdeskFortigateConnectorOption[]> {
  if (!forceRefresh && state.connectorsLoaded && state.connectors.length > 0) {
    return state.connectors;
  }
  if (connectorsPromise) {
    return connectorsPromise;
  }

  const myEpoch = activeEpoch;
  state = {
    ...state,
    connectorsLoading: true,
    connectorsErrorEn: null,
    connectorsErrorFa: null,
  };
  notifyListeners();

  const run = (async (): Promise<HelpdeskFortigateConnectorOption[]> => {
    try {
      const connRes = await fetchFortigateMonitorConnectors();
      if (myEpoch !== activeEpoch) return [];
      const list = Array.isArray(connRes.connectors) ? connRes.connectors : [];
      const nextSelected =
        state.selectedConnectorId && list.some((c) => c.id === state.selectedConnectorId)
          ? state.selectedConnectorId
          : list[0]?.id || '';
      state = {
        ...state,
        connectorsLoaded: true,
        connectorsLoading: false,
        connectors: list,
        canExportReports:
          typeof connRes.canExportReports === 'boolean'
            ? connRes.canExportReports
            : state.canExportReports,
        selectedConnectorId: nextSelected,
        connectorsErrorEn: null,
        connectorsErrorFa: null,
      };
      notifyListeners();
      return list;
    } catch (err: any) {
      if (myEpoch !== activeEpoch) return [];
      const msgEn = String(err?.message || 'Failed to load FortiGate connectors');
      const msgFa = String(
        err?.errorFa || err?.message || 'خطا در دریافت لیست کانکتورهای فورتی‌گیت.'
      );
      state = {
        ...state,
        connectorsLoading: false,
        connectorsErrorEn: msgEn,
        connectorsErrorFa: msgFa,
      };
      notifyListeners();
      return [];
    } finally {
      if (myEpoch === activeEpoch) {
        connectorsPromise = null;
      }
    }
  })();

  connectorsPromise = run;
  return run;
}

function appendSnapshotToBucket(
  prevBucket: FortigateMonitorBucket | undefined,
  snap: FortigateMonitorSnapshot,
  windowMode: FortigateMonitorWindow
): FortigateMonitorBucket {
  const base: FortigateMonitorBucket = prevBucket || {
    snapshot: null,
    lastFetchedAtMs: 0,
    liveSeries: [],
    perUserLiveSeries: {},
    perInterfaceLiveSeries: {},
    errorEn: null,
    errorFa: null,
  };

  if (windowMode !== 'live') {
    return {
      ...base,
      snapshot: snap,
      lastFetchedAtMs: Date.now(),
      errorEn: null,
      errorFa: null,
    };
  }

  const lastGlobal = base.liveSeries[base.liveSeries.length - 1];
  const nextGlobalPt: FortigateLiveTrendPoint = {
    timestamp: snap.collectedAt,
    txBps: snap.wanSummary?.totalTxBps ?? null,
    rxBps: snap.wanSummary?.totalRxBps ?? null,
    authUsers: snap.counts?.authenticatedUsers ?? 0,
    vpnUsers: snap.counts?.vpnUsers ?? 0,
    activeSessions: snap.counts?.activeSessions ?? 0,
  };
  const nextLiveSeries =
    lastGlobal && lastGlobal.timestamp === snap.collectedAt
      ? base.liveSeries
      : [...base.liveSeries, nextGlobalPt].slice(-45);

  const nextUserMap: Record<string, FortigateLiveTrendPoint[]> = {
    ...base.perUserLiveSeries,
  };
  for (const u of snap.topUsers || []) {
    const pt: FortigateLiveTrendPoint = {
      timestamp: snap.collectedAt,
      txBps: u.txBps ?? null,
      rxBps: u.rxBps ?? null,
      authUsers: u.isAuthenticated ? 1 : 0,
      vpnUsers: u.isVpnConnected ? 1 : 0,
      activeSessions: u.sessionCount ?? 0,
      focusedUserBytes: u.totalBytes,
    };
    const keys = new Set<string>(
      [u.key, normalizeUserKey(u.username), u.primaryIp].filter(Boolean)
    );
    for (const k of keys) {
      const existing = nextUserMap[k] || [];
      const prevPt = existing[existing.length - 1];
      if (!prevPt || prevPt.timestamp !== snap.collectedAt) {
        nextUserMap[k] = [...existing, pt].slice(-45);
      }
    }
  }

  const nextIfaceMap: Record<string, FortigateMonitorTrafficHistoryPoint[]> = {
    ...base.perInterfaceLiveSeries,
  };
  for (const iface of snap.interfaces || []) {
    const existing = nextIfaceMap[iface.name] || [];
    const prevPt = existing[existing.length - 1];
    if (!prevPt || prevPt.timestamp !== snap.collectedAt) {
      nextIfaceMap[iface.name] = [
        ...existing,
        {
          timestamp: snap.collectedAt,
          txBps: iface.txBps ?? null,
          rxBps: iface.rxBps ?? null,
        },
      ].slice(-45);
    }
  }

  return {
    snapshot: snap,
    lastFetchedAtMs: Date.now(),
    liveSeries: nextLiveSeries,
    perUserLiveSeries: nextUserMap,
    perInterfaceLiveSeries: nextIfaceMap,
    errorEn: null,
    errorFa: null,
  };
}

export async function fetchFortigateMonitorBucket(params: {
  connectorId: string;
  vdom?: string;
  window: FortigateMonitorWindow;
  isInitial?: boolean;
  force?: boolean;
}): Promise<FortigateMonitorSnapshot | null> {
  const connectorId = String(params.connectorId || '').trim();
  const vdom = String(params.vdom || '').trim();
  const windowMode = params.window;
  const bucketKey = makeFortigateMonitorBucketKey(connectorId, vdom, windowMode);
  if (!bucketKey) return null;

  const existingInFlight = livePromises.get(bucketKey);
  if (existingInFlight && !params.force) {
    return existingInFlight;
  }

  const myEpoch = activeEpoch;
  const seq = (bucketSeqMap.get(bucketKey) || 0) + 1;
  bucketSeqMap.set(bucketKey, seq);

  const hadSnapshot = Boolean(state.buckets[bucketKey]?.snapshot);
  const markInitial = Boolean(params.isInitial && !hadSnapshot);

  const nextInFlight = new Set(state.inFlightKeys);
  nextInFlight.add(bucketKey);
  const nextInitial = new Set(state.initialLoadKeys);
  if (markInitial) nextInitial.add(bucketKey);

  const prevBucket = state.buckets[bucketKey];
  state = {
    ...state,
    inFlightKeys: Array.from(nextInFlight),
    initialLoadKeys: Array.from(nextInitial),
    ...(prevBucket
      ? {
          buckets: {
            ...state.buckets,
            [bucketKey]: {
              ...prevBucket,
              errorEn: null,
              errorFa: null,
            },
          },
        }
      : {}),
  };
  notifyListeners();

  const run = (async (): Promise<FortigateMonitorSnapshot | null> => {
    try {
      const res = await fetchFortigateMonitorLive({
        connectorId,
        vdom: vdom || undefined,
        window: windowMode,
      });
      if (myEpoch !== activeEpoch) return null;
      if ((bucketSeqMap.get(bucketKey) || 0) !== seq) {
        return state.buckets[bucketKey]?.snapshot ?? res.data;
      }

      const updatedBucket = appendSnapshotToBucket(
        state.buckets[bucketKey],
        res.data,
        windowMode
      );

      state = {
        ...state,
        buckets: {
          ...state.buckets,
          [bucketKey]: updatedBucket,
        },
      };
      notifyListeners();
      return res.data;
    } catch (err: any) {
      if (myEpoch !== activeEpoch) return null;
      if ((bucketSeqMap.get(bucketKey) || 0) !== seq) return null;

      const msgEn = String(
        err?.message || 'Failed to collect FortiGate telemetry.'
      );
      const msgFa = String(
        err?.errorFa || err?.message || 'خطا در دریافت تلمتری فورتی‌گیت.'
      );
      const curBucket = state.buckets[bucketKey] || {
        snapshot: null,
        lastFetchedAtMs: Date.now(),
        liveSeries: [],
        perUserLiveSeries: {},
        perInterfaceLiveSeries: {},
        errorEn: null,
        errorFa: null,
      };
      state = {
        ...state,
        buckets: {
          ...state.buckets,
          [bucketKey]: {
            ...curBucket,
            lastFetchedAtMs: Date.now(),
            errorEn: msgEn,
            errorFa: msgFa,
          },
        },
      };
      notifyListeners();
      return null;
    } finally {
      if (myEpoch === activeEpoch) {
        if ((bucketSeqMap.get(bucketKey) || 0) === seq) {
          livePromises.delete(bucketKey);
        }
        state = {
          ...state,
          inFlightKeys: state.inFlightKeys.filter((k) => k !== bucketKey),
          initialLoadKeys: state.initialLoadKeys.filter((k) => k !== bucketKey),
        };
        notifyListeners();
      }
    }
  })();

  livePromises.set(bucketKey, run);
  return run;
}

/**
 * Prefetches FortiGate Monitor connectors and the initial live telemetry snapshot
 * silently right after authentication so navigating to the page renders immediately
 * without loading everything from scratch.
 */
export async function warmupFortigateMonitorOnLogin(
  userKey: string | null | undefined,
  canAccessMonitor: boolean
): Promise<void> {
  const normalized = normalizeOwner(userKey);
  if (!normalized || !canAccessMonitor) return;

  bindFortigateMonitorCacheOwner(normalized);
  if (warmupRanForOwner === normalized) return;
  warmupRanForOwner = normalized;

  const myEpoch = activeEpoch;

  try {
    const list = await ensureFortigateMonitorConnectors(false);
    if (myEpoch !== activeEpoch || list.length === 0) return;

    const connectorId = state.selectedConnectorId || list[0].id;
    const vdom = state.selectedVdom || '';
    const windowMode = state.timeRange || 'live';
    const key = makeFortigateMonitorBucketKey(connectorId, vdom, windowMode);

    if (state.buckets[key]?.snapshot) return;

    const snap = await fetchFortigateMonitorBucket({
      connectorId,
      vdom,
      window: windowMode,
      isInitial: true,
    });

    if (
      myEpoch !== activeEpoch ||
      !snap ||
      windowMode !== 'live' ||
      snap.wanSummary?.totalTxBps !== null
    ) {
      return;
    }

    // Grab the rapid baseline 2nd sample once during login warmup so live Mbps delta
    // rates are already computed before the user opens FortiGate Live Monitor.
    window.setTimeout(() => {
      if (myEpoch !== activeEpoch) return;
      const curBucket = state.buckets[key];
      if (!curBucket?.snapshot) return;
      if (
        curBucket.snapshot.wanSummary?.totalTxBps === null &&
        curBucket.liveSeries.length <= 1
      ) {
        void fetchFortigateMonitorBucket({
          connectorId,
          vdom,
          window: 'live',
          isInitial: false,
        });
      }
    }, 1650);
  } catch {
    // Background warmup failures are captured inside cache errors if page opens
  }
}
