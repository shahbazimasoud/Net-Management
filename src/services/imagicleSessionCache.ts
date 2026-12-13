import {
  fetchImagicleConnectors,
  fetchImagicleOverview,
  fetchImagicleUserDetail,
  ImagicleConnectorOption,
  ImagicleOverviewSnapshot,
  ImagicleTimeRange,
  ImagicleUserDetailPayload,
} from './api';

export type ImagiclePollInterval = 0 | 60000 | 300000 | 900000;

export interface ImagicleOverviewBucket {
  snapshot: ImagicleOverviewSnapshot | null;
  lastFetchedAtMs: number;
  errorEn: string | null;
  errorFa: string | null;
}

export interface ImagicleUserBucket {
  detail: ImagicleUserDetailPayload | null;
  lastFetchedAtMs: number;
  errorEn: string | null;
  errorFa: string | null;
}

export type ImagicleDirectionFilter = 'all' | 'internal' | 'outbound' | 'inbound';
export type ImagicleStatusFilter = 'all' | 'answered' | 'missed';

export interface ImagicleSessionState {
  ownerUserKey: string | null;
  connectorsLoaded: boolean;
  connectorsLoading: boolean;
  connectors: ImagicleConnectorOption[];
  canExportReports: boolean | null;
  connectorsErrorEn: string | null;
  connectorsErrorFa: string | null;
  selectedConnectorId: string;
  timeRange: ImagicleTimeRange;
  customFrom: string;
  customTo: string;
  pollIntervalMs: ImagiclePollInterval;
  endpointOverride: string;
  selectedDepartment: string;
  directionFilter: ImagicleDirectionFilter;
  statusFilter: ImagicleStatusFilter;
  searchQuery: string;
  selectedUserKey: string;
  buckets: Record<string, ImagicleOverviewBucket>;
  filteredBuckets: Record<string, ImagicleOverviewBucket>;
  userBuckets: Record<string, ImagicleUserBucket>;
  inFlightKeys: string[];
  initialLoadKeys: string[];
  inFlightUserKeys: string[];
}

function toLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDefaultDateBounds(): { from: string; to: string } {
  const now = new Date();
  const fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
  return {
    from: toLocalYmd(fromDate),
    to: toLocalYmd(now),
  };
}

export function makeImagicleBucketKey(
  connectorId: string,
  range: ImagicleTimeRange,
  from?: string,
  to?: string,
  endpointOverride?: string
): string {
  const cleanConn = String(connectorId || '').trim();
  if (!cleanConn) return '';
  const f = range === 'custom' ? String(from || '').trim() : '';
  const t = range === 'custom' ? String(to || '').trim() : '';
  const ep = String(endpointOverride || '').trim();
  return `${cleanConn}::${range}::${f}::${t}::${ep}`;
}

export function makeImagicleFilteredBucketKey(
  baseBucketKey: string,
  department?: string,
  direction?: ImagicleDirectionFilter,
  status?: ImagicleStatusFilter,
  q?: string
): string {
  if (!baseBucketKey) return '';
  const d = String(department || '').trim();
  const dir = direction && direction !== 'all' ? direction : '';
  const st = status && status !== 'all' ? status : '';
  const ql = String(q || '').trim().toLowerCase();
  if (!d && !dir && !st && !ql) return '';
  return `${baseBucketKey}::flt::${d}::${dir}::${st}::${ql}`;
}

export function makeImagicleUserBucketKey(
  bucketKey: string,
  userKey: string
): string {
  const cleanUser = String(userKey || '').trim().toLowerCase();
  if (!bucketKey || !cleanUser) return '';
  return `${bucketKey}::user::${cleanUser}`;
}

function createInitialState(): ImagicleSessionState {
  const bounds = getDefaultDateBounds();
  return {
    ownerUserKey: null,
    connectorsLoaded: false,
    connectorsLoading: false,
    connectors: [],
    canExportReports: null,
    connectorsErrorEn: null,
    connectorsErrorFa: null,
    selectedConnectorId: '',
    timeRange: '30d',
    customFrom: bounds.from,
    customTo: bounds.to,
    pollIntervalMs: 0,
    endpointOverride: '',
    selectedDepartment: '',
    directionFilter: 'all',
    statusFilter: 'all',
    searchQuery: '',
    selectedUserKey: '',
    buckets: {},
    filteredBuckets: {},
    userBuckets: {},
    inFlightKeys: [],
    initialLoadKeys: [],
    inFlightUserKeys: [],
  };
}

let state: ImagicleSessionState = createInitialState();
let activeEpoch = 0;
let warmupRanForOwner: string | null = null;
let connectorsPromise: Promise<ImagicleConnectorOption[]> | null = null;
const overviewPromises = new Map<string, Promise<ImagicleOverviewSnapshot | null>>();
const userPromises = new Map<string, Promise<ImagicleUserDetailPayload | null>>();
const bucketSeqMap = new Map<string, number>();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

function normalizeOwner(userKey: string | null | undefined): string | null {
  const clean = String(userKey || '').trim();
  return clean ? clean : null;
}

export function getImagicleSessionSnapshot(): ImagicleSessionState {
  return state;
}

export function subscribeImagicleCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function bindImagicleCacheOwner(userKey: string | null | undefined): void {
  const normalized = normalizeOwner(userKey);
  if (state.ownerUserKey && state.ownerUserKey !== normalized) {
    activeEpoch += 1;
    warmupRanForOwner = null;
    connectorsPromise = null;
    overviewPromises.clear();
    userPromises.clear();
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

export function wipeImagicleCacheOnLogout(): void {
  activeEpoch += 1;
  warmupRanForOwner = null;
  connectorsPromise = null;
  overviewPromises.clear();
  userPromises.clear();
  bucketSeqMap.clear();
  state = createInitialState();
  notifyListeners();
}

export function setImagicleSelection(patch: {
  selectedConnectorId?: string;
  timeRange?: ImagicleTimeRange;
  customFrom?: string;
  customTo?: string;
  pollIntervalMs?: ImagiclePollInterval;
  endpointOverride?: string;
  selectedDepartment?: string;
  directionFilter?: ImagicleDirectionFilter;
  statusFilter?: ImagicleStatusFilter;
  searchQuery?: string;
  selectedUserKey?: string;
}): void {
  state = {
    ...state,
    ...(patch.selectedConnectorId !== undefined
      ? { selectedConnectorId: patch.selectedConnectorId }
      : {}),
    ...(patch.timeRange !== undefined ? { timeRange: patch.timeRange } : {}),
    ...(patch.customFrom !== undefined ? { customFrom: patch.customFrom } : {}),
    ...(patch.customTo !== undefined ? { customTo: patch.customTo } : {}),
    ...(patch.pollIntervalMs !== undefined
      ? { pollIntervalMs: patch.pollIntervalMs }
      : {}),
    ...(patch.endpointOverride !== undefined
      ? { endpointOverride: patch.endpointOverride }
      : {}),
    ...(patch.selectedDepartment !== undefined
      ? { selectedDepartment: patch.selectedDepartment }
      : {}),
    ...(patch.directionFilter !== undefined
      ? { directionFilter: patch.directionFilter }
      : {}),
    ...(patch.statusFilter !== undefined
      ? { statusFilter: patch.statusFilter }
      : {}),
    ...(patch.searchQuery !== undefined
      ? { searchQuery: patch.searchQuery }
      : {}),
    ...(patch.selectedUserKey !== undefined
      ? { selectedUserKey: patch.selectedUserKey }
      : {}),
  };
  notifyListeners();
}

export async function ensureImagicleConnectors(
  forceRefresh = false
): Promise<ImagicleConnectorOption[]> {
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

  const run = (async (): Promise<ImagicleConnectorOption[]> => {
    try {
      const res = await fetchImagicleConnectors();
      if (myEpoch !== activeEpoch) return [];
      const list = Array.isArray(res.connectors) ? res.connectors : [];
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
          typeof res.canExportReports === 'boolean'
            ? res.canExportReports
            : state.canExportReports,
        selectedConnectorId: nextSelected,
        connectorsErrorEn: null,
        connectorsErrorFa: null,
      };
      notifyListeners();
      return list;
    } catch (err: any) {
      if (myEpoch !== activeEpoch) return [];
      const msgEn = String(err?.message || 'Failed to load Imagicle API connectors.');
      const msgFa = String(
        err?.errorFa || err?.message || 'خطا در دریافت لیست کانکتورهای Imagicle.'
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

export async function fetchImagicleOverviewBucket(params: {
  connectorId: string;
  range: ImagicleTimeRange;
  from?: string;
  to?: string;
  endpointOverride?: string;
  isInitial?: boolean;
  forceRefresh?: boolean;
  syncMode?: 'incremental' | 'full';
  department?: string;
  direction?: ImagicleDirectionFilter;
  status?: ImagicleStatusFilter;
  q?: string;
}): Promise<ImagicleOverviewSnapshot | null> {
  const connectorId = String(params.connectorId || '').trim();
  const range = params.range;
  const from = range === 'custom' ? String(params.from || '').trim() : undefined;
  const to = range === 'custom' ? String(params.to || '').trim() : undefined;
  const endpointOverride = String(params.endpointOverride || '').trim() || undefined;
  const baseBucketKey = makeImagicleBucketKey(connectorId, range, from, to, endpointOverride);
  if (!baseBucketKey) return null;

  const department = String(params.department || '').trim() || undefined;
  const direction = params.direction && params.direction !== 'all' ? params.direction : undefined;
  const status = params.status && params.status !== 'all' ? params.status : undefined;
  const q = String(params.q || '').trim() || undefined;
  const filteredBucketKey = makeImagicleFilteredBucketKey(
    baseBucketKey,
    department,
    direction,
    status,
    q
  );
  const isFilteredFetch = Boolean(filteredBucketKey);
  const bucketKey = filteredBucketKey || baseBucketKey;

  const existingInFlight = overviewPromises.get(bucketKey);
  if (existingInFlight && !params.forceRefresh) {
    return existingInFlight;
  }

  const myEpoch = activeEpoch;
  const seq = (bucketSeqMap.get(bucketKey) || 0) + 1;
  bucketSeqMap.set(bucketKey, seq);

  const prevBucket = isFilteredFetch
    ? state.filteredBuckets[bucketKey]
    : state.buckets[baseBucketKey];
  const hadSnapshot = Boolean(prevBucket?.snapshot);
  const markInitial = Boolean(params.isInitial && !hadSnapshot && !isFilteredFetch);

  const nextInFlight = new Set(state.inFlightKeys);
  nextInFlight.add(bucketKey);
  const nextInitial = new Set(state.initialLoadKeys);
  if (markInitial) nextInitial.add(bucketKey);

  state = {
    ...state,
    inFlightKeys: Array.from(nextInFlight),
    initialLoadKeys: Array.from(nextInitial),
    ...(prevBucket
      ? isFilteredFetch
        ? {
            filteredBuckets: {
              ...state.filteredBuckets,
              [bucketKey]: { ...prevBucket, errorEn: null, errorFa: null },
            },
          }
        : {
            buckets: {
              ...state.buckets,
              [baseBucketKey]: { ...prevBucket, errorEn: null, errorFa: null },
            },
          }
      : {}),
  };
  notifyListeners();

  const run = (async (): Promise<ImagicleOverviewSnapshot | null> => {
    try {
      const res = await fetchImagicleOverview({
        connectorId,
        range,
        from,
        to,
        endpointOverride,
        forceRefresh: params.forceRefresh,
        syncMode: params.syncMode,
        department,
        direction,
        status,
        q,
      });
      if (myEpoch !== activeEpoch) return null;
      if ((bucketSeqMap.get(bucketKey) || 0) !== seq) {
        const cur = isFilteredFetch
          ? state.filteredBuckets[bucketKey]
          : state.buckets[baseBucketKey];
        return cur?.snapshot ?? res.data;
      }

      if (isFilteredFetch) {
        state = {
          ...state,
          canExportReports:
            typeof res.canExportReports === 'boolean'
              ? res.canExportReports
              : state.canExportReports,
          filteredBuckets: {
            ...state.filteredBuckets,
            [bucketKey]: {
              snapshot: res.data,
              lastFetchedAtMs: Date.now(),
              errorEn: null,
              errorFa: null,
            },
          },
        };
      } else {
        // Fresh base fetch/sync invalidates stale filtered caches for this base bucket
        const nextFiltered = { ...state.filteredBuckets };
        const prefix = `${baseBucketKey}::flt::`;
        for (const k of Object.keys(nextFiltered)) {
          if (k.startsWith(prefix)) delete nextFiltered[k];
        }
        state = {
          ...state,
          canExportReports:
            typeof res.canExportReports === 'boolean'
              ? res.canExportReports
              : state.canExportReports,
          buckets: {
            ...state.buckets,
            [baseBucketKey]: {
              snapshot: res.data,
              lastFetchedAtMs: Date.now(),
              errorEn: null,
              errorFa: null,
            },
          },
          filteredBuckets: nextFiltered,
        };
      }
      notifyListeners();
      return res.data;
    } catch (err: any) {
      if (myEpoch !== activeEpoch) return null;
      if ((bucketSeqMap.get(bucketKey) || 0) !== seq) return null;
      const msgEn = String(err?.message || 'Failed to collect Imagicle Call Analytics.');
      const msgFa = String(
        err?.errorFa || err?.message || 'خطا در دریافت داده‌های تماس از Imagicle.'
      );
      const curBucket =
        (isFilteredFetch ? state.filteredBuckets[bucketKey] : state.buckets[baseBucketKey]) || {
          snapshot: null,
          lastFetchedAtMs: Date.now(),
          errorEn: null,
          errorFa: null,
        };
      state = {
        ...state,
        ...(isFilteredFetch
          ? {
              filteredBuckets: {
                ...state.filteredBuckets,
                [bucketKey]: {
                  ...curBucket,
                  lastFetchedAtMs: Date.now(),
                  errorEn: msgEn,
                  errorFa: msgFa,
                },
              },
            }
          : {
              buckets: {
                ...state.buckets,
                [baseBucketKey]: {
                  ...curBucket,
                  lastFetchedAtMs: Date.now(),
                  errorEn: msgEn,
                  errorFa: msgFa,
                },
              },
            }),
      };
      notifyListeners();
      return null;
    } finally {
      if (myEpoch === activeEpoch) {
        if ((bucketSeqMap.get(bucketKey) || 0) === seq) {
          overviewPromises.delete(bucketKey);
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

  overviewPromises.set(bucketKey, run);
  return run;
}

export async function fetchImagicleUserBucket(params: {
  connectorId: string;
  userKey: string;
  range: ImagicleTimeRange;
  from?: string;
  to?: string;
  endpointOverride?: string;
  forceRefresh?: boolean;
}): Promise<ImagicleUserDetailPayload | null> {
  const connectorId = String(params.connectorId || '').trim();
  const userKey = String(params.userKey || '').trim();
  const range = params.range;
  const from = range === 'custom' ? String(params.from || '').trim() : undefined;
  const to = range === 'custom' ? String(params.to || '').trim() : undefined;
  const endpointOverride = String(params.endpointOverride || '').trim() || undefined;
  const bucketKey = makeImagicleBucketKey(connectorId, range, from, to, endpointOverride);
  const fullKey = makeImagicleUserBucketKey(bucketKey, userKey);
  if (!fullKey) return null;

  const existing = userPromises.get(fullKey);
  if (existing && !params.forceRefresh) return existing;

  const cached = state.userBuckets[fullKey];
  if (cached?.detail && !params.forceRefresh) {
    return cached.detail;
  }

  const myEpoch = activeEpoch;
  state = {
    ...state,
    inFlightUserKeys: Array.from(new Set([...state.inFlightUserKeys, fullKey])),
    ...(cached
      ? {
          userBuckets: {
            ...state.userBuckets,
            [fullKey]: { ...cached, errorEn: null, errorFa: null },
          },
        }
      : {}),
  };
  notifyListeners();

  const run = (async (): Promise<ImagicleUserDetailPayload | null> => {
    try {
      const res = await fetchImagicleUserDetail({
        connectorId,
        userKey,
        range,
        from,
        to,
        endpointOverride,
        forceRefresh: params.forceRefresh,
      });
      if (myEpoch !== activeEpoch) return null;
      state = {
        ...state,
        userBuckets: {
          ...state.userBuckets,
          [fullKey]: {
            detail: res.detail,
            lastFetchedAtMs: Date.now(),
            errorEn: null,
            errorFa: null,
          },
        },
      };
      notifyListeners();
      return res.detail;
    } catch (err: any) {
      if (myEpoch !== activeEpoch) return null;
      const msgEn = String(err?.message || 'Failed to load user call analytics.');
      const msgFa = String(
        err?.errorFa || err?.message || 'خطا در دریافت آمار تماس‌های کاربر.'
      );
      state = {
        ...state,
        userBuckets: {
          ...state.userBuckets,
          [fullKey]: {
            detail: cached?.detail || null,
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
        userPromises.delete(fullKey);
        state = {
          ...state,
          inFlightUserKeys: state.inFlightUserKeys.filter((k) => k !== fullKey),
        };
        notifyListeners();
      }
    }
  })();

  userPromises.set(fullKey, run);
  return run;
}

export async function warmupImagicleOnLogin(
  userKey: string | null | undefined,
  canAccessImagicle: boolean
): Promise<void> {
  const normalized = normalizeOwner(userKey);
  if (!normalized || !canAccessImagicle) return;

  bindImagicleCacheOwner(normalized);
  if (warmupRanForOwner === normalized) return;
  warmupRanForOwner = normalized;

  const myEpoch = activeEpoch;
  try {
    const list = await ensureImagicleConnectors(false);
    if (myEpoch !== activeEpoch || list.length === 0) return;

    const connectorId = state.selectedConnectorId || list[0].id;
    const range = state.timeRange || '30d';
    const key = makeImagicleBucketKey(
      connectorId,
      range,
      state.customFrom,
      state.customTo,
      state.endpointOverride
    );
    if (state.buckets[key]?.snapshot) return;

    await fetchImagicleOverviewBucket({
      connectorId,
      range,
      from: state.customFrom,
      to: state.customTo,
      endpointOverride: state.endpointOverride,
      isInitial: true,
    });
  } catch {
    // Background warmup errors surface inside cache state if user visits page
  }
}
