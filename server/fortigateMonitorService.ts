import net from 'net';
import {
  FortigateMonitorConfigRecord,
  FortigateMonitorSnapshotRecord,
  getExternalApiIntegrationByIdOrSlugFromDb,
  getFortigateMonitorConfigFromDb,
  purgeExpiredFortigateMonitorSnapshotsFromDb,
  queryFortigateMonitorSnapshotsFromDb,
  saveFortigateMonitorSnapshotInDb,
} from './db';
import { invokeExternalApiConnector } from './externalApiService';
import {
  extractScalarName,
  extractSessionBytes,
  listAvailableFortigateConnectors,
} from './fortigateHelpdeskService';

// ============================================================================
// Types
// ============================================================================

export interface FortigateMonitorModuleDiagnostic {
  module: string;
  endpoint: string;
  ok: boolean;
  httpCode: number | null;
  latencyMs: number;
  recordCount: number;
  cached?: boolean;
  error?: string;
}

export interface FortigateMonitorWanLink {
  name: string;
  alias: string;
  role: 'wan' | 'lan' | 'dmz' | 'vpn' | 'other';
  isWan: boolean;
  type: string;
  status: 'up' | 'down';
  linkUp: boolean;
  ip: string;
  speedMbps: number | null;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  txBps: number | null;
  rxBps: number | null;
  txPackets: number;
  rxPackets: number;
  txErrors: number;
  rxErrors: number;
  sdwanHealth?: {
    slaName: string;
    state: 'alive' | 'dead' | 'unknown';
    latencyMs: number | null;
    jitterMs: number | null;
    packetLossPct: number | null;
  } | null;
}

export interface FortigateMonitorAuthUser {
  key: string;
  username: string;
  ipAddress: string;
  allIps: string[];
  groups: string[];
  method: string;
  sourceInterface: string;
  server: string;
  hostname: string;
  osName: string;
  macAddress: string;
  durationSec: number | null;
  expirySec: number | null;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  txBps: number | null;
  rxBps: number | null;
}

export interface FortigateMonitorVpnUser {
  key: string;
  username: string;
  vpnType: 'ssl_vpn_tunnel' | 'ssl_vpn_web' | 'ipsec_dialup' | 'ipsec_tunnel';
  tunnelName: string;
  userGroup: string;
  assignedTunnelIp: string;
  remotePublicIp: string;
  remotePort: number | null;
  twoFactorAuth: boolean | null;
  status: string;
  durationSec: number | null;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  txBps: number | null;
  rxBps: number | null;
}

export interface FortigateMonitorUserSiteEntry {
  domain: string;
  category: string;
  hits: number;
  bytes: number;
  blocked: number;
  lastSeen: string;
}

export interface FortigateMonitorUserAppEntry {
  name: string;
  category: string;
  sessions: number;
  bytes: number;
}

export interface FortigateMonitorTopUser {
  key: string;
  username: string;
  displayName: string;
  primaryIp: string;
  allIps: string[];
  hostname: string;
  osName: string;
  macAddress: string;
  isAuthenticated: boolean;
  authMethod: string;
  groups: string[];
  isVpnConnected: boolean;
  vpnType: string;
  vpnTunnelIp: string;
  vpnRemotePublicIp: string;
  sessionCount: number;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  txBps: number | null;
  rxBps: number | null;
  blockedCount: number;
  topSites: FortigateMonitorUserSiteEntry[];
  topApps: FortigateMonitorUserAppEntry[];
}

export interface FortigateMonitorTopWebsite {
  domain: string;
  category: string;
  hits: number;
  blockedCount: number;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  uniqueUsersCount: number;
  users: string[];
  lastSeen: string;
  actionSummary: 'allowed' | 'blocked' | 'mixed';
}

export interface FortigateMonitorTopApplication {
  name: string;
  category: string;
  sessionCount: number;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  uniqueUsersCount: number;
}

export interface FortigateMonitorSecurityBlock {
  timestamp: string;
  username: string;
  srcIp: string;
  dstIp: string;
  domain: string;
  policyId: number | null;
  action: string;
  utmAction: string;
}

export interface FortigateMonitorSnapshot {
  collectedAt: string;
  durationMs: number;
  connector: {
    id: string;
    name: string;
    baseUrl: string;
  };
  system: {
    hostname: string;
    model: string;
    serial: string;
    version: string;
    build: string;
    vdom: string;
    availableVdoms: string[];
    cpuPct: number | null;
    memoryPct: number | null;
    sessionCount: number | null;
    sessionRatePerSec: number | null;
  };
  wanSummary: {
    totalWanCount: number;
    upWanCount: number;
    downWanCount: number;
    totalTxBps: number | null;
    totalRxBps: number | null;
    totalTxBytes: number;
    totalRxBytes: number;
  };
  interfaces: FortigateMonitorWanLink[];
  counts: {
    authenticatedUsers: number;
    fssoUsers: number;
    firewallAuthUsers: number;
    vpnUsers: number;
    sslVpnUsers: number;
    ipsecVpnUsers: number;
    activeSessions: number;
    detectedDevices: number;
    bannedIps: number;
    blockedEvents: number;
  };
  authenticatedUsers: FortigateMonitorAuthUser[];
  vpnUsers: FortigateMonitorVpnUser[];
  topUsers: FortigateMonitorTopUser[];
  topWebsites: FortigateMonitorTopWebsite[];
  topApplications: FortigateMonitorTopApplication[];
  security: {
    bannedIps: Array<{ ip: string; cause: string; remainingSec: number | null }>;
    recentBlocks: FortigateMonitorSecurityBlock[];
  };
  diagnostics: FortigateMonitorModuleDiagnostic[];
  rateGuard?: {
    limit: number;
    remaining: number;
    windowSeconds: number;
    coalesced: boolean;
  };
}

export interface FortigateMonitorHistoryResponse {
  connectorId: string;
  range: string;
  fromIso: string;
  toIso: string;
  focusUser: string | null;
  snapshotCount: number;
  latestCollectedAt: string | null;
  oldestCollectedAt: string | null;
  timeSeries: Array<{
    timestamp: string;
    txBps: number | null;
    rxBps: number | null;
    totalBps: number | null;
    authUsers: number;
    vpnUsers: number;
    activeSessions: number;
    cpuPct: number | null;
    memoryPct: number | null;
    blockedEvents: number;
    wanLinks?: Array<{ name: string; alias: string; txBps: number | null; rxBps: number | null; status: string }>;
    focusedUserBytes?: number;
    focusedUserSessions?: number;
    focusedUserAuth?: boolean;
    focusedUserVpn?: boolean;
  }>;
  aggregatedTopUsers: FortigateMonitorTopUser[];
  aggregatedTopWebsites: FortigateMonitorTopWebsite[];
  aggregatedTopApplications: FortigateMonitorTopApplication[];
  latestSnapshot: FortigateMonitorSnapshot | null;
  focusUserSummary: {
    username: string;
    displayName: string;
    primaryIp: string;
    allIps: string[];
    hostname: string;
    isAuthenticated: boolean;
    authMethod: string;
    groups: string[];
    isVpnConnected: boolean;
    vpnType: string;
    vpnTunnelIp: string;
    vpnRemotePublicIp: string;
    maxSessions: number;
    latestTxBps: number | null;
    latestRxBps: number | null;
    peakTxBps: number | null;
    peakRxBps: number | null;
    totalObservedBytes: number;
    totalBlockedCount: number;
    samplesCount: number;
    topSites: FortigateMonitorUserSiteEntry[];
    topApps: FortigateMonitorUserAppEntry[];
  } | null;
}

// ============================================================================
// Anti-Flood Rate Guard, Static CMDB Cache & Counter-Delta State
// ============================================================================

interface RateBucket {
  timestamps: number[];
  lastPollAt: number;
}
const MONITOR_RATE_BUCKETS = new Map<string, RateBucket>();

export function checkFortigateMonitorRateLimit(
  actorKey: string,
  connectorId: string
): {
  allowed: boolean;
  limit: number;
  remaining: number;
  windowSeconds: number;
  retryAfterSec: number;
  error?: string;
  errorFa?: string;
} {
  const maxPerWindow = 40;
  const windowMs = 60_000;
  const minSpacingMs = 1200;
  const now = Date.now();
  const key = `${actorKey.toLowerCase()}|${connectorId || 'all'}`;
  const bucket = MONITOR_RATE_BUCKETS.get(key) || { timestamps: [], lastPollAt: 0 };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

  const sinceLast = now - bucket.lastPollAt;
  if (bucket.lastPollAt > 0 && sinceLast < minSpacingMs) {
    const retryAfterSec = Math.max(1, Math.ceil((minSpacingMs - sinceLast) / 1000));
    MONITOR_RATE_BUCKETS.set(key, bucket);
    return {
      allowed: false,
      limit: maxPerWindow,
      remaining: Math.max(0, maxPerWindow - bucket.timestamps.length),
      windowSeconds: 60,
      retryAfterSec,
      error: `FortiGate Monitor rate limit: minimum 1.2s between live requests. Retry in ${retryAfterSec}s.`,
      errorFa: `برای جلوگیری از فشار بر CPU فورتی‌گیت، حداقل فاصله ۱.۲ ثانیه بین درخواست‌های مانیتور اعمال شد. ${retryAfterSec} ثانیه صبر کنید.`,
    };
  }

  if (bucket.timestamps.length >= maxPerWindow) {
    const oldest = bucket.timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    MONITOR_RATE_BUCKETS.set(key, bucket);
    return {
      allowed: false,
      limit: maxPerWindow,
      remaining: 0,
      windowSeconds: 60,
      retryAfterSec,
      error: `FortiGate Monitor request limit reached (${maxPerWindow}/min). Retry in ${retryAfterSec}s.`,
      errorFa: `سقف مجاز درخواست مانیتور فورتی‌گیت (${maxPerWindow} در دقیقه) تکمیل شد. ${retryAfterSec} ثانیه صبر کنید.`,
    };
  }

  bucket.timestamps.push(now);
  bucket.lastPollAt = now;
  MONITOR_RATE_BUCKETS.set(key, bucket);
  return {
    allowed: true,
    limit: maxPerWindow,
    remaining: Math.max(0, maxPerWindow - bucket.timestamps.length),
    windowSeconds: 60,
    retryAfterSec: 0,
  };
}

interface CmdbInterfaceMeta {
  name: string;
  alias: string;
  role: 'wan' | 'lan' | 'dmz' | 'vpn' | 'other';
  type: string;
  ip: string;
}

interface StaticMonitorCache {
  cachedAt: number;
  sysStatusData: any;
  availableVdoms: string[];
  cmdbInterfaces: Map<string, CmdbInterfaceMeta>;
  sdwanMemberInterfaces: Set<string>;
}

const STATIC_MONITOR_CACHE = new Map<string, StaticMonitorCache>();
const STATIC_MONITOR_TTL_MS = 60_000;

interface CounterSample {
  ts: number;
  txBytes: number;
  rxBytes: number;
}
const PREV_IFACE_COUNTERS = new Map<string, CounterSample>();
const PREV_USER_COUNTERS = new Map<string, CounterSample>();
const INFLIGHT_MONITOR_RUNS = new Map<string, Promise<FortigateMonitorSnapshot>>();

// ============================================================================
// Pure Parsing Helpers
// ============================================================================

function toNum(v: unknown, fb = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fb;
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeShortUser(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.includes('\\')) return clean.split('\\').pop()!.trim();
  if (clean.includes('@')) return clean.split('@')[0].trim();
  return clean;
}

function toStrList(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map((item) => extractScalarName(item))
      .filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const single = extractScalarName(val);
  return single ? [single] : [];
}

function extractResultsAny(payload: any): any[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.results)) return payload.results;
  if (payload.results && typeof payload.results === 'object') {
    if (Array.isArray(payload.results.details)) return payload.results.details;
    if (Array.isArray(payload.results.entries)) return payload.results.entries;
    if (Array.isArray(payload.results.tunnels)) return payload.results.tunnels;
    if (Array.isArray(payload.results.sessions)) return payload.results.sessions;
    if (Array.isArray(payload.results.users)) return payload.results.users;
    if (Array.isArray(payload.results.logs)) return payload.results.logs;
    // Keyed object (e.g. FortiOS monitor/system/interface)
    const vals = Object.entries(payload.results)
      .filter(([, v]) => v && typeof v === 'object')
      .map(([k, v]: [string, any]) => ({ _key: k, ...v }));
    if (vals.length > 0) return vals;
  }
  if (Array.isArray(payload.details)) return payload.details;
  if (Array.isArray(payload.logs)) return payload.logs;
  return [];
}

function extractResourceMetric(resData: any, key: string): number | null {
  const results = resData?.results ?? resData;
  if (!results || typeof results !== 'object') return null;
  const node = results[key];
  if (node === undefined || node === null) return null;
  if (typeof node === 'number') return Number.isFinite(node) ? node : null;
  if (Array.isArray(node) && node.length > 0) {
    const first = node[0];
    const v = toNullableNum(first?.current ?? first?.value ?? first?.usage ?? first?.used_percent ?? first);
    if (v !== null) return v;
  }
  if (typeof node === 'object') {
    const v = toNullableNum(
      node.current ?? node.value ?? node.usage ?? node.used_percent ?? node.percent ?? node.total
    );
    if (v !== null) return v;
    if (node.used !== undefined && node.total !== undefined && toNum(node.total, 0) > 0) {
      return Math.round((toNum(node.used, 0) / toNum(node.total, 1)) * 1000) / 10;
    }
  }
  return null;
}

function computeDeltaRate(
  map: Map<string, CounterSample>,
  key: string,
  txBytes: number,
  rxBytes: number,
  nowMs: number
): { txBps: number | null; rxBps: number | null } {
  const prev = map.get(key);
  map.set(key, { ts: nowMs, txBytes, rxBytes });
  if (map.size > 4000) {
    const cutoff = nowMs - 15 * 60_000;
    for (const [k, s] of map.entries()) {
      if (s.ts < cutoff) map.delete(k);
    }
  }
  if (!prev) return { txBps: null, rxBps: null };
  const dtSec = (nowMs - prev.ts) / 1000;
  if (dtSec < 0.4 || dtSec > 1800) {
    return { txBps: null, rxBps: null };
  }
  if (txBytes < prev.txBytes || rxBytes < prev.rxBytes) {
    // Counter wrapped or reset
    return { txBps: null, rxBps: null };
  }
  const txBps = Math.round(((txBytes - prev.txBytes) * 8) / dtSec);
  const rxBps = Math.round(((rxBytes - prev.rxBytes) * 8) / dtSec);
  return { txBps, rxBps };
}

function extractDomainFromUrlOrHost(raw: any): string {
  const candidates = [
    raw?.hostname,
    raw?.dhost,
    raw?.sni,
    raw?.qname,
    raw?.dns_name,
    raw?.dns_query,
    raw?.fqdn,
    raw?.dsthost,
    raw?.host,
    raw?.domain,
    raw?.dstname,
  ];
  for (const c of candidates) {
    const s = String(c || '').trim().toLowerCase().replace(/\.$/, '');
    if (s && s !== '-' && s !== 'unknown' && !net.isIPv4(s) && !net.isIPv6(s)) {
      return s;
    }
  }
  const rawUrl = String(raw?.url || '').trim();
  if (rawUrl && rawUrl !== '/') {
    try {
      const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
      const h = parsed.hostname.toLowerCase().replace(/\.$/, '');
      if (h && !net.isIPv4(h) && !net.isIPv6(h)) return h;
    } catch {}
  }
  return '';
}

function parseInterfaceRole(
  name: string,
  cmdbRoleRaw: string,
  typeRaw: string,
  sdwanMembers: Set<string>
): 'wan' | 'lan' | 'dmz' | 'vpn' | 'other' {
  const roleLow = cmdbRoleRaw.trim().toLowerCase();
  const nameLow = name.trim().toLowerCase();
  const typeLow = typeRaw.trim().toLowerCase();
  if (roleLow === 'wan' || sdwanMembers.has(nameLow)) return 'wan';
  if (roleLow === 'lan') return 'lan';
  if (roleLow === 'dmz') return 'dmz';
  if (typeLow.includes('tunnel') || /^(?:ssl\.|ipsec|tun|vpn)/i.test(nameLow)) return 'vpn';
  if (/^(?:wan\d*|isp\d*|pppoe\d*|internet|ext\d*)/i.test(nameLow)) return 'wan';
  if (roleLow === 'undefined' || !roleLow) return 'other';
  return 'other';
}

function formatFortiTimestamp(raw: any): string {
  if (raw?.eventtime) {
    const n = Number(raw.eventtime);
    if (Number.isFinite(n) && n > 1e12) {
      return new Date(Math.round(n / 1e6)).toISOString();
    }
    if (Number.isFinite(n) && n > 1e9) {
      return new Date(n * 1000).toISOString();
    }
  }
  if (raw?.date && raw?.time) {
    const iso = `${String(raw.date).trim()}T${String(raw.time).trim()}`;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  if (raw?.timestamp) {
    const ms = Date.parse(String(raw.timestamp));
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return new Date().toISOString();
}

// ============================================================================
// Core Collector
// ============================================================================

export async function collectFortigateMonitorSnapshot(params: {
  connectorId: string;
  vdom?: string;
  persist?: boolean;
  rateGuardMeta?: {
    limit: number;
    remaining: number;
    windowSeconds: number;
  };
}): Promise<FortigateMonitorSnapshot> {
  const connectorId = String(params.connectorId || '').trim();
  const vdom = String(params.vdom || '').trim();
  const persist = Boolean(params.persist);

  if (!connectorId) {
    throw new Error('Please select a FortiGate API connector.');
  }

  const flightKey = `${connectorId}|${vdom || 'default'}|${persist ? 'persist' : 'live'}`;
  const existing = INFLIGHT_MONITOR_RUNS.get(flightKey);
  if (existing) {
    const shared = await existing;
    return {
      ...shared,
      rateGuard: params.rateGuardMeta
        ? { ...params.rateGuardMeta, coalesced: true }
        : shared.rateGuard
        ? { ...shared.rateGuard, coalesced: true }
        : undefined,
    };
  }

  const runPromise = (async (): Promise<FortigateMonitorSnapshot> => {
    const startedAt = Date.now();
    const connector = await getExternalApiIntegrationByIdOrSlugFromDb(connectorId);
    if (!connector || !connector.enabled || connector.provider !== 'fortigate') {
      throw new Error('Selected FortiGate API connector does not exist or is disabled.');
    }

    const vdomQuery = vdom ? { vdom } : undefined;
    const diagnostics: FortigateMonitorModuleDiagnostic[] = [];

    const callFg = async <T = any>(
      moduleName: string,
      path: string,
      query?: Record<string, string>,
      fallbackPath?: string
    ): Promise<{ ok: boolean; data: T | null; httpCode: number | null; error?: string; latencyMs: number }> => {
      const mergedQuery = { ...(vdomQuery || {}), ...(query || {}) };
      try {
        let resp = await invokeExternalApiConnector<T>(connector.id, {
          relativePath: path,
          method: 'GET',
          query: Object.keys(mergedQuery).length > 0 ? mergedQuery : undefined,
        });
        let usedPath = path;

        if (!resp.ok && fallbackPath && (resp.httpCode === 404 || resp.httpCode === 400)) {
          const fb = await invokeExternalApiConnector<T>(connector.id, {
            relativePath: fallbackPath,
            method: 'GET',
            query: Object.keys(mergedQuery).length > 0 ? mergedQuery : undefined,
          });
          if (fb.ok || fb.httpCode !== 404) {
            resp = fb;
            usedPath = fallbackPath;
          }
        }

        const fortiErr =
          resp.data &&
          typeof resp.data === 'object' &&
          String((resp.data as any).status || '').toLowerCase() === 'error'
            ? String((resp.data as any).cli_error || (resp.data as any).error || `FortiOS API error (${resp.httpCode})`)
            : '';
        const ok = resp.ok && !fortiErr;
        const errMsg = !ok
          ? fortiErr ||
            (resp.httpCode === 401
              ? 'HTTP 401 Unauthorized (Check REST API token / Trusted Hosts)'
              : resp.httpCode === 403
              ? `HTTP 403 Forbidden (${usedPath})`
              : `HTTP ${resp.httpCode}`)
          : undefined;
        const arrCount = ok ? extractResultsAny(resp.data).length || (resp.data ? 1 : 0) : 0;
        diagnostics.push({
          module: moduleName,
          endpoint: usedPath,
          ok,
          httpCode: resp.httpCode,
          latencyMs: resp.latencyMs,
          recordCount: arrCount,
          ...(errMsg ? { error: errMsg } : {}),
        });
        return { ok, data: resp.data, httpCode: resp.httpCode, error: errMsg, latencyMs: resp.latencyMs };
      } catch (err: any) {
        const msg = String(err?.message || 'Request failed');
        diagnostics.push({
          module: moduleName,
          endpoint: path,
          ok: false,
          httpCode: null,
          latencyMs: 0,
          recordCount: 0,
          error: msg,
        });
        return { ok: false, data: null, httpCode: null, error: msg, latencyMs: 0 };
      }
    };

    const cacheKey = `${connector.id}|${vdom || 'default'}`;
    const cachedStatic = STATIC_MONITOR_CACHE.get(cacheKey);
    const useCachedStatic = Boolean(cachedStatic && Date.now() - cachedStatic.cachedAt < STATIC_MONITOR_TTL_MS);

    // Parallel live monitor telemetry queries
    const [
      ifaceMonRes,
      resUsageRes,
      fwAuthRes,
      fssoRes,
      sslVpnRes,
      ipsecVpnRes,
      deviceRes,
      bannedRes,
      sdwanHealthRes,
      sdwanMembersRes,
      sessionsRes,
      staticFetchRes,
    ] = await Promise.all([
      callFg('interfaces', '/api/v2/monitor/system/interface', { include_aggregate: 'true' }, '/api/v2/monitor/system/interface'),
      callFg('resource_usage', '/api/v2/monitor/system/resource/usage'),
      callFg('firewall_auth', '/api/v2/monitor/user/firewall/select', undefined, '/api/v2/monitor/user/firewall'),
      callFg('fsso', '/api/v2/monitor/user/fsso', undefined, '/api/v2/monitor/user/fsso/select'),
      callFg('ssl_vpn', '/api/v2/monitor/vpn/ssl', undefined, '/api/v2/monitor/vpn/ssl/select'),
      callFg('ipsec_vpn', '/api/v2/monitor/vpn/ipsec', undefined, '/api/v2/monitor/vpn/ipsec/select'),
      callFg('devices', '/api/v2/monitor/user/device/query', undefined, '/api/v2/monitor/user/detected-device/select'),
      callFg('banned', '/api/v2/monitor/user/banned/select'),
      callFg('sdwan_health', '/api/v2/monitor/virtual-wan/health-check'),
      callFg('sdwan_members', '/api/v2/monitor/virtual-wan/members'),
      callFg('sessions', '/api/v2/monitor/firewall/session', { count: '1200', ip_version: 'ip4' }, '/api/v2/monitor/firewall/session'),
      useCachedStatic
        ? Promise.resolve(null)
        : Promise.all([
            callFg('system', '/api/v2/monitor/system/status'),
            callFg('vdoms', '/api/v2/cmdb/system/vdom'),
            callFg('cmdb_interfaces', '/api/v2/cmdb/system/interface'),
            callFg('cmdb_sdwan', '/api/v2/cmdb/system/sdwan'),
          ]),
    ]);

    let sysStatusData: any = cachedStatic?.sysStatusData || {};
    let availableVdoms: string[] = cachedStatic?.availableVdoms || [];
    let cmdbInterfaces = cachedStatic?.cmdbInterfaces || new Map<string, CmdbInterfaceMeta>();
    let sdwanMemberInterfaces = cachedStatic?.sdwanMemberInterfaces || new Set<string>();

    if (useCachedStatic && cachedStatic) {
      diagnostics.push({
        module: 'cmdb_cache',
        endpoint: 'cached (60s TTL)',
        ok: true,
        httpCode: 200,
        latencyMs: 0,
        recordCount: cmdbInterfaces.size,
        cached: true,
      });
    } else if (staticFetchRes) {
      const [sysStatR, vdomR, cmdbIfR, cmdbSdwanR] = staticFetchRes;
      sysStatusData = sysStatR?.ok ? sysStatR.data || {} : {};
      availableVdoms = vdomR?.ok
        ? extractResultsAny(vdomR.data).map((v: any) => String(v?.name || '').trim()).filter(Boolean)
        : [];
      cmdbInterfaces = new Map<string, CmdbInterfaceMeta>();
      for (const row of cmdbIfR?.ok ? extractResultsAny(cmdbIfR.data) : []) {
        const n = String(row?.name || row?.q_origin_key || '').trim();
        if (!n) continue;
        const roleRaw = String(row?.role || '').trim().toLowerCase();
        const typeRaw = String(row?.type || '').trim();
        const ipStr = String(row?.ip || '').split(/\s+/)[0]?.trim() || '';
        cmdbInterfaces.set(n.toLowerCase(), {
          name: n,
          alias: String(row?.alias || '').trim(),
          role: parseInterfaceRole(n, roleRaw, typeRaw, new Set()),
          type: typeRaw,
          ip: ipStr && ipStr !== '0.0.0.0' ? ipStr : '',
        });
      }
      sdwanMemberInterfaces = new Set<string>();
      const sdwanMembersRaw = cmdbSdwanR?.ok ? (cmdbSdwanR.data as any)?.results?.members : null;
      if (Array.isArray(sdwanMembersRaw)) {
        for (const m of sdwanMembersRaw) {
          const mn = extractScalarName(m?.interface);
          if (mn) sdwanMemberInterfaces.add(mn.toLowerCase());
        }
      }
      if (sysStatR?.ok || cmdbInterfaces.size > 0) {
        STATIC_MONITOR_CACHE.set(cacheKey, {
          cachedAt: Date.now(),
          sysStatusData,
          availableVdoms,
          cmdbInterfaces,
          sdwanMemberInterfaces,
        });
      }
    }

    // Also inspect sdwan_members monitor response for interface names
    if (sdwanMembersRes.ok) {
      for (const m of extractResultsAny(sdwanMembersRes.data)) {
        const mn = String(m?.interface || m?.name || m?._key || '').trim().toLowerCase();
        if (mn) sdwanMemberInterfaces.add(mn);
      }
    }

    const anyReachable = diagnostics.some((d) => d.ok);
    if (!anyReachable) {
      const firstErr = diagnostics.find((d) => d.error)?.error;
      throw new Error(
        firstErr ||
          'Unable to reach FortiGate REST API. Verify connector IP/URL, API token, and Trusted Hosts.'
      );
    }

    // Also fetch UTM webfilter + DNS + forward traffic logs for website visibility (preferring disk -> memory -> fortianalyzer)
    const logStores: Array<'disk' | 'memory' | 'fortianalyzer'> = ['disk', 'memory', 'fortianalyzer'];
    let activeStore: 'disk' | 'memory' | 'fortianalyzer' = 'memory';
    let webfilterRows: any[] = [];
    let dnsLogRows: any[] = [];
    let forwardLogRows: any[] = [];

    for (const store of logStores) {
      const wfProbe = await callFg('webfilter_logs', `/api/v2/log/${store}/utm/webfilter`, { rows: '200' });
      if (wfProbe.ok) {
        activeStore = store;
        webfilterRows = extractResultsAny(wfProbe.data);
        if (webfilterRows.length > 0) break;
      } else if (wfProbe.httpCode === 401 || wfProbe.httpCode === 403) {
        break;
      }
    }

    const [dnsProbe, fwdProbe] = await Promise.all([
      callFg('dns_logs', `/api/v2/log/${activeStore}/utm/dns`, { rows: '200' }),
      callFg('traffic_logs', `/api/v2/log/${activeStore}/traffic/forward`, { rows: '200' }),
    ]);
    if (dnsProbe.ok) dnsLogRows = extractResultsAny(dnsProbe.data);
    if (fwdProbe.ok) forwardLogRows = extractResultsAny(fwdProbe.data);

    const nowMs = Date.now();
    const collectedAt = new Date(nowMs).toISOString();
    const resolvedVdom = vdom || String(sysStatusData?.vdom || availableVdoms[0] || 'root');

    // Parse SD-WAN SLA health by interface
    const sdwanHealthByIf = new Map<
      string,
      {
        slaName: string;
        state: 'alive' | 'dead' | 'unknown';
        latencyMs: number | null;
        jitterMs: number | null;
        packetLossPct: number | null;
      }
    >();
    if (sdwanHealthRes.ok) {
      const resObj = (sdwanHealthRes.data as any)?.results;
      if (resObj && typeof resObj === 'object') {
        for (const [hcName, hcVal] of Object.entries<any>(resObj)) {
          const slaMap = hcVal?.sla && typeof hcVal.sla === 'object' ? hcVal.sla : hcVal;
          if (!slaMap || typeof slaMap !== 'object') continue;
          const entries = Array.isArray(slaMap)
            ? slaMap.map((x: any) => [String(x?.interface || ''), x] as [string, any])
            : Object.entries<any>(slaMap);
          for (const [ifKey, metric] of entries) {
            if (!ifKey || typeof metric !== 'object') continue;
            const lowIf = ifKey.trim().toLowerCase();
            if (sdwanHealthByIf.has(lowIf)) continue;
            const stRaw = String(metric?.status || '').trim().toLowerCase();
            sdwanHealthByIf.set(lowIf, {
              slaName: String(hcName),
              state: stRaw === 'up' || stRaw === 'alive' ? 'alive' : stRaw === 'down' || stRaw === 'dead' ? 'dead' : 'unknown',
              latencyMs: toNullableNum(metric?.latency),
              jitterMs: toNullableNum(metric?.jitter),
              packetLossPct: toNullableNum(metric?.packet_loss),
            });
          }
        }
      }
    }

    // Parse Interfaces (WAN links & physical/tunnel stats)
    const rawIfRows = ifaceMonRes.ok ? extractResultsAny(ifaceMonRes.data) : [];
    const parsedInterfaces: FortigateMonitorWanLink[] = [];
    for (const row of rawIfRows) {
      const ifName = String(row?.name || row?._key || row?.id || '').trim();
      if (!ifName) continue;
      const meta = cmdbInterfaces.get(ifName.toLowerCase());
      const typeRaw = String(row?.type || meta?.type || '').trim();
      const role = parseInterfaceRole(ifName, meta?.role || '', typeRaw, sdwanMemberInterfaces);
      const isWan = role === 'wan';
      const linkVal = row?.link;
      const linkUp =
        typeof linkVal === 'boolean'
          ? linkVal
          : typeof linkVal === 'number'
          ? linkVal > 0
          : String(row?.status || '').toLowerCase() === 'up';
      const txBytes = toNum(row?.tx_bytes ?? row?.sent_bytes, 0);
      const rxBytes = toNum(row?.rx_bytes ?? row?.rcvd_bytes, 0);
      const txPackets = toNum(row?.tx_packets, 0);
      const rxPackets = toNum(row?.rx_packets, 0);
      const txErrors = toNum(row?.tx_errors, 0);
      const rxErrors = toNum(row?.rx_errors, 0);
      const speedRaw = toNullableNum(row?.speed);
      const ipRaw = String(row?.ip || meta?.ip || '').split(/\s+/)[0]?.trim() || '';
      const delta = computeDeltaRate(
        PREV_IFACE_COUNTERS,
        `${connector.id}|${resolvedVdom}|${ifName.toLowerCase()}`,
        txBytes,
        rxBytes,
        nowMs
      );
      parsedInterfaces.push({
        name: ifName,
        alias: meta?.alias || String(row?.alias || '').trim(),
        role,
        isWan,
        type: typeRaw,
        status: linkUp ? 'up' : 'down',
        linkUp,
        ip: ipRaw && ipRaw !== '0.0.0.0' ? ipRaw : '',
        speedMbps: speedRaw !== null && speedRaw > 0 ? speedRaw : null,
        txBytes,
        rxBytes,
        totalBytes: txBytes + rxBytes,
        txBps: delta.txBps,
        rxBps: delta.rxBps,
        txPackets,
        rxPackets,
        txErrors,
        rxErrors,
        sdwanHealth: sdwanHealthByIf.get(ifName.toLowerCase()) || null,
      });
    }

    // Keep WAN links first, then active interfaces sorted by bandwidth/bytes (cap total to keep snapshots light)
    parsedInterfaces.sort((a, b) => {
      if (a.isWan !== b.isWan) return a.isWan ? -1 : 1;
      if (a.linkUp !== b.linkUp) return a.linkUp ? -1 : 1;
      return b.totalBytes - a.totalBytes;
    });

    const wanLinks = parsedInterfaces.filter((i) => i.isWan);
    let totalWanTxBps: number | null = null;
    let totalWanRxBps: number | null = null;
    let hasRate = false;
    let sumTxBps = 0;
    let sumRxBps = 0;
    let totalWanTxBytes = 0;
    let totalWanRxBytes = 0;
    for (const w of wanLinks) {
      totalWanTxBytes += w.txBytes;
      totalWanRxBytes += w.rxBytes;
      if (w.txBps !== null && w.rxBps !== null) {
        hasRate = true;
        sumTxBps += w.txBps;
        sumRxBps += w.rxBps;
      }
    }
    if (hasRate) {
      totalWanTxBps = sumTxBps;
      totalWanRxBps = sumRxBps;
    }

    // Build Device Query lookup map by IP & username
    const rawDevices = deviceRes.ok ? extractResultsAny(deviceRes.data) : [];
    const deviceByIp = new Map<string, { hostname: string; osName: string; mac: string; username: string }>();
    for (const d of rawDevices) {
      const ip = String(d?.ipv4_address || d?.ip || d?.ipaddr || '').trim();
      if (!ip) continue;
      deviceByIp.set(ip, {
        hostname: String(d?.hostname || d?.host || '').trim(),
        osName: [d?.os_name, d?.os_version].filter(Boolean).join(' ').trim(),
        mac: String(d?.mac || '').trim(),
        username: extractScalarName(d?.user ?? d?.username),
      });
    }

    // Parse Authenticated Users (Firewall Auth + FSSO)
    const rawFwAuth = fwAuthRes.ok ? extractResultsAny(fwAuthRes.data).map((r) => ({ ...r, _src: 'firewall' })) : [];
    const rawFsso = fssoRes.ok ? extractResultsAny(fssoRes.data).map((r) => ({ ...r, _src: 'fsso' })) : [];
    const authUserMap = new Map<string, FortigateMonitorAuthUser>();

    for (const row of [...rawFwAuth, ...rawFsso]) {
      const ipAddress = String(row?.ipaddr || row?.ip || '').trim();
      const username = extractScalarName(row?.username ?? row?.user_name ?? row?.user) || ipAddress || 'unknown';
      const userKey = normalizeShortUser(username).toLowerCase() || ipAddress;
      const dev = ipAddress ? deviceByIp.get(ipAddress) : undefined;
      const txBytes = toNum(row?.sentbyte ?? row?.sent_bytes ?? row?.tx_bytes, 0);
      const rxBytes = toNum(row?.rcvdbyte ?? row?.rcvd_bytes ?? row?.rx_bytes, 0);
      const method = String(row?.method || row?.auth_type || (row._src === 'fsso' ? 'FSSO' : 'Firewall Auth')).trim();
      const groups = toStrList(row?.user_group ?? row?.groups ?? row?.group);

      const existingAuth = authUserMap.get(userKey);
      if (existingAuth) {
        if (ipAddress && !existingAuth.allIps.includes(ipAddress)) existingAuth.allIps.push(ipAddress);
        for (const g of groups) {
          if (!existingAuth.groups.includes(g)) existingAuth.groups.push(g);
        }
        existingAuth.txBytes += txBytes;
        existingAuth.rxBytes += rxBytes;
        existingAuth.totalBytes = existingAuth.txBytes + existingAuth.rxBytes;
        if (!existingAuth.hostname && dev?.hostname) existingAuth.hostname = dev.hostname;
      } else {
        authUserMap.set(userKey, {
          key: userKey,
          username,
          ipAddress: ipAddress || '-',
          allIps: ipAddress ? [ipAddress] : [],
          groups,
          method,
          sourceInterface: String(row?.srcintf || row?.intf || '-').trim(),
          server: String(row?.server || row?.auth_server || '-').trim(),
          hostname: dev?.hostname || '',
          osName: dev?.osName || '',
          macAddress: dev?.mac || '',
          durationSec: toNullableNum(row?.duration),
          expirySec: toNullableNum(row?.expiry),
          txBytes,
          rxBytes,
          totalBytes: txBytes + rxBytes,
          txBps: null,
          rxBps: null,
        });
      }
    }

    // Parse Active VPN Users (SSL-VPN & IPsec)
    const vpnUsers: FortigateMonitorVpnUser[] = [];
    const rawSsl = sslVpnRes.ok ? extractResultsAny(sslVpnRes.data) : [];
    for (const row of rawSsl) {
      const uName = extractScalarName(row?.user_name ?? row?.username ?? row?.user ?? row?.xauth_user);
      const remIp = String(row?.remote_host || row?.src || row?.remote_ip || row?.client_ip || '').trim();
      const subs = Array.isArray(row?.subsessions)
        ? row.subsessions
        : Array.isArray(row?.subsession)
        ? row.subsession
        : [];
      const entries = subs.length > 0 ? subs : [row];
      for (const sub of entries) {
        const modeRaw = String(sub?.mode || row?.mode || 'tunnel').toLowerCase();
        const isWeb = modeRaw.includes('web');
        const aip = String(
          sub?.aip ||
            sub?.assigned_ip ||
            sub?.ip ||
            sub?.tunnel_ip ||
            sub?.framed_ip ||
            sub?.virtual_ip ||
            row?.aip ||
            row?.assigned_ip ||
            ''
        ).trim();
        const txB = toNum(sub?.out_bytes ?? row?.out_bytes ?? sub?.tx_bytes, 0);
        const rxB = toNum(sub?.in_bytes ?? row?.in_bytes ?? sub?.rx_bytes, 0);
        const cleanName = uName || aip || remIp || 'vpn-user';
        const dKey = `vpn_ssl|${cleanName.toLowerCase()}|${aip || remIp}`;
        const delta = computeDeltaRate(PREV_USER_COUNTERS, `${connector.id}|${dKey}`, txB, rxB, nowMs);
        vpnUsers.push({
          key: normalizeShortUser(cleanName).toLowerCase() || dKey,
          username: cleanName,
          vpnType: isWeb ? 'ssl_vpn_web' : 'ssl_vpn_tunnel',
          tunnelName: isWeb ? 'SSL-VPN Web' : 'SSL-VPN Tunnel',
          userGroup: extractScalarName(row?.group_name ?? row?.group),
          assignedTunnelIp: aip || '-',
          remotePublicIp: remIp || '-',
          remotePort: toNullableNum(sub?.port ?? row?.port),
          twoFactorAuth: row?.two_factor_auth !== undefined ? Boolean(row.two_factor_auth) : null,
          status: 'up',
          durationSec: toNullableNum(row?.duration ?? sub?.duration),
          txBytes: txB,
          rxBytes: rxB,
          totalBytes: txB + rxB,
          txBps: delta.txBps,
          rxBps: delta.rxBps,
        });
      }
    }

    const rawIpsec = ipsecVpnRes.ok ? extractResultsAny(ipsecVpnRes.data) : [];
    for (const row of rawIpsec) {
      const xUser = extractScalarName(row?.xauth_user ?? row?.xauthuser ?? row?.user ?? row?.username ?? row?.peerid);
      const rgwy = String(row?.rgwy || row?.remote_gw || '').trim();
      const dialupIp = String(row?.tun_id_str || row?.tun_id || row?.assigned_ip || row?.virtual_ip || '').trim();
      const tName = extractScalarName(row?.name) || 'IPsec VPN';
      const proxyList = Array.isArray(row?.proxyid) ? row.proxyid : [];
      const anyP2Up = proxyList.some((p: any) => String(p?.status || '').toLowerCase() === 'up');
      const statusStr = anyP2Up ? 'up' : String(row?.status || '').toLowerCase();
      // Only treat active dialup/user tunnels or up tunnels as active VPN user entries
      const isDialup = Boolean(xUser || tName.includes('_'));
      if (!isDialup && statusStr !== 'up') continue;
      if (!xUser && !dialupIp && !rgwy) continue;
      const txB = toNum(row?.outgoing_bytes ?? row?.out_bytes, 0);
      const rxB = toNum(row?.incoming_bytes ?? row?.in_bytes, 0);
      const cleanName = xUser || tName;
      const dKey = `vpn_ipsec|${cleanName.toLowerCase()}|${dialupIp || rgwy}`;
      const delta = computeDeltaRate(PREV_USER_COUNTERS, `${connector.id}|${dKey}`, txB, rxB, nowMs);
      vpnUsers.push({
        key: normalizeShortUser(cleanName).toLowerCase() || dKey,
        username: cleanName,
        vpnType: isDialup ? 'ipsec_dialup' : 'ipsec_tunnel',
        tunnelName: tName,
        userGroup: extractScalarName(row?.group),
        assignedTunnelIp: dialupIp || '-',
        remotePublicIp: rgwy || '-',
        remotePort: toNullableNum(row?.rport),
        twoFactorAuth: null,
        status: statusStr || 'up',
        durationSec: toNullableNum(row?.creation_time),
        txBytes: txB,
        rxBytes: rxB,
        totalBytes: txB + rxB,
        txBps: delta.txBps,
        rxBps: delta.rxBps,
      });
    }

    // Build IP -> User identity index for correlating sessions & website logs back to users
    const ipToUserKey = new Map<string, string>();
    for (const au of authUserMap.values()) {
      for (const ip of au.allIps) {
        if (net.isIPv4(ip)) ipToUserKey.set(ip, au.key);
      }
    }
    for (const vu of vpnUsers) {
      if (net.isIPv4(vu.assignedTunnelIp)) ipToUserKey.set(vu.assignedTunnelIp, vu.key);
    }

    // Accumulate Top Users, Top Websites, Top Applications, and Recent Security Blocks
    interface MutableUserAcc {
      key: string;
      username: string;
      ips: Set<string>;
      hostname: string;
      osName: string;
      macAddress: string;
      isAuthenticated: boolean;
      authMethod: string;
      groups: Set<string>;
      isVpnConnected: boolean;
      vpnType: string;
      vpnTunnelIp: string;
      vpnRemotePublicIp: string;
      sessionCount: number;
      sessionTxBytes: number;
      sessionRxBytes: number;
      authTxBytes: number;
      authRxBytes: number;
      vpnTxBytes: number;
      vpnRxBytes: number;
      blockedCount: number;
      sites: Map<string, FortigateMonitorUserSiteEntry>;
      apps: Map<string, FortigateMonitorUserAppEntry>;
    }

    const userAccMap = new Map<string, MutableUserAcc>();
    const ensureUserAcc = (keyRaw: string, displayName: string): MutableUserAcc => {
      const k = keyRaw.toLowerCase();
      let acc = userAccMap.get(k);
      if (!acc) {
        acc = {
          key: k,
          username: displayName,
          ips: new Set<string>(),
          hostname: '',
          osName: '',
          macAddress: '',
          isAuthenticated: false,
          authMethod: '',
          groups: new Set<string>(),
          isVpnConnected: false,
          vpnType: '',
          vpnTunnelIp: '',
          vpnRemotePublicIp: '',
          sessionCount: 0,
          sessionTxBytes: 0,
          sessionRxBytes: 0,
          authTxBytes: 0,
          authRxBytes: 0,
          vpnTxBytes: 0,
          vpnRxBytes: 0,
          blockedCount: 0,
          sites: new Map(),
          apps: new Map(),
        };
        userAccMap.set(k, acc);
      }
      return acc;
    };

    for (const au of authUserMap.values()) {
      const acc = ensureUserAcc(au.key, au.username);
      acc.isAuthenticated = true;
      acc.authMethod = au.method;
      au.groups.forEach((g) => acc.groups.add(g));
      au.allIps.forEach((ip) => acc.ips.add(ip));
      if (!acc.hostname && au.hostname) acc.hostname = au.hostname;
      if (!acc.osName && au.osName) acc.osName = au.osName;
      if (!acc.macAddress && au.macAddress) acc.macAddress = au.macAddress;
      acc.authTxBytes = Math.max(acc.authTxBytes, au.txBytes);
      acc.authRxBytes = Math.max(acc.authRxBytes, au.rxBytes);
    }

    for (const vu of vpnUsers) {
      const acc = ensureUserAcc(vu.key, vu.username);
      acc.isVpnConnected = true;
      acc.vpnType = vu.vpnType;
      if (vu.assignedTunnelIp && vu.assignedTunnelIp !== '-') {
        acc.vpnTunnelIp = vu.assignedTunnelIp;
        acc.ips.add(vu.assignedTunnelIp);
      }
      if (vu.remotePublicIp && vu.remotePublicIp !== '-') {
        acc.vpnRemotePublicIp = vu.remotePublicIp;
      }
      acc.vpnTxBytes += vu.txBytes;
      acc.vpnRxBytes += vu.rxBytes;
    }

    const websiteMap = new Map<
      string,
      {
        domain: string;
        category: string;
        hits: number;
        blockedCount: number;
        txBytes: number;
        rxBytes: number;
        users: Set<string>;
        lastSeen: string;
      }
    >();
    const appMap = new Map<
      string,
      {
        name: string;
        category: string;
        sessionCount: number;
        txBytes: number;
        rxBytes: number;
        users: Set<string>;
      }
    >();

    const recordSiteVisit = (
      domain: string,
      category: string,
      userKey: string | null,
      userLabel: string,
      txB: number,
      rxB: number,
      isBlocked: boolean,
      lastSeen: string
    ) => {
      if (!domain) return;
      let site = websiteMap.get(domain);
      if (!site) {
        site = {
          domain,
          category: category || 'Web Traffic',
          hits: 0,
          blockedCount: 0,
          txBytes: 0,
          rxBytes: 0,
          users: new Set<string>(),
          lastSeen,
        };
        websiteMap.set(domain, site);
      }
      site.hits += 1;
      if (isBlocked) site.blockedCount += 1;
      site.txBytes += txB;
      site.rxBytes += rxB;
      if (category && site.category === 'Web Traffic') site.category = category;
      if (userLabel) site.users.add(userLabel);
      if (lastSeen > site.lastSeen) site.lastSeen = lastSeen;

      if (userKey) {
        const uAcc = userAccMap.get(userKey);
        if (uAcc) {
          if (isBlocked) uAcc.blockedCount += 1;
          const us = uAcc.sites.get(domain) || {
            domain,
            category: category || 'Web Traffic',
            hits: 0,
            bytes: 0,
            blocked: 0,
            lastSeen,
          };
          us.hits += 1;
          us.bytes += txB + rxB;
          if (isBlocked) us.blocked += 1;
          if (lastSeen > us.lastSeen) us.lastSeen = lastSeen;
          uAcc.sites.set(domain, us);
        }
      }
    };

    const recordAppUsage = (
      appName: string,
      category: string,
      userKey: string | null,
      userLabel: string,
      txB: number,
      rxB: number
    ) => {
      const cleanApp = String(appName || '').trim();
      if (!cleanApp || cleanApp.toUpperCase() === 'ALL') return;
      let app = appMap.get(cleanApp);
      if (!app) {
        app = {
          name: cleanApp,
          category: category || 'Application',
          sessionCount: 0,
          txBytes: 0,
          rxBytes: 0,
          users: new Set<string>(),
        };
        appMap.set(cleanApp, app);
      }
      app.sessionCount += 1;
      app.txBytes += txB;
      app.rxBytes += rxB;
      if (userLabel) app.users.add(userLabel);

      if (userKey) {
        const uAcc = userAccMap.get(userKey);
        if (uAcc) {
          const ua = uAcc.apps.get(cleanApp) || {
            name: cleanApp,
            category: category || 'Application',
            sessions: 0,
            bytes: 0,
          };
          ua.sessions += 1;
          ua.bytes += txB + rxB;
          uAcc.apps.set(cleanApp, ua);
        }
      }
    };

    // Process live sessions
    const rawSessions = sessionsRes.ok ? extractResultsAny(sessionsRes.data) : [];
    for (const raw of rawSessions) {
      const srcIp = String(raw?.saddr || raw?.src || raw?.srcip || raw?.src_ip || raw?.source || '').trim();
      const sUser = extractScalarName(raw?.username ?? raw?.user ?? raw?.user_name ?? raw?.auth_user);
      const mappedKey =
        (sUser ? normalizeShortUser(sUser).toLowerCase() : '') ||
        (srcIp ? ipToUserKey.get(srcIp) || '' : '') ||
        (net.isIPv4(srcIp) ? srcIp : '');
      const displayName = sUser || (mappedKey && userAccMap.get(mappedKey)?.username) || srcIp;
      const { txBytes, rxBytes } = extractSessionBytes(raw);

      if (mappedKey && displayName) {
        const acc = ensureUserAcc(mappedKey, displayName);
        if (net.isIPv4(srcIp)) {
          acc.ips.add(srcIp);
          const dev = deviceByIp.get(srcIp);
          if (dev) {
            if (!acc.hostname && dev.hostname) acc.hostname = dev.hostname;
            if (!acc.osName && dev.osName) acc.osName = dev.osName;
            if (!acc.macAddress && dev.mac) acc.macAddress = dev.mac;
          }
        }
        acc.sessionCount += 1;
        acc.sessionTxBytes += txBytes;
        acc.sessionRxBytes += rxBytes;
      }

      const appName =
        extractScalarName(raw?.application ?? raw?.app ?? raw?.app_name) ||
        extractScalarName(raw?.service) ||
        (toNullableNum(raw?.dport ?? raw?.dstport) ? `TCP/UDP ${raw?.dport ?? raw?.dstport}` : '');
      const appCat = extractScalarName(raw?.appcat ?? raw?.app_category ?? raw?.category);
      if (appName) {
        recordAppUsage(appName, appCat, mappedKey || null, displayName || srcIp, txBytes, rxBytes);
      }

      const domain = extractDomainFromUrlOrHost(raw);
      if (domain) {
        recordSiteVisit(
          domain,
          appCat || 'Active Session',
          mappedKey || null,
          displayName || srcIp,
          txBytes,
          rxBytes,
          false,
          collectedAt
        );
      }
    }

    // Process WebFilter logs, DNS logs & Forward traffic logs for websites + recent security blocks
    const recentBlocks: FortigateMonitorSecurityBlock[] = [];

    for (const w of webfilterRows) {
      const srcIp = String(w?.srcip || w?.src || '').trim();
      const uName = extractScalarName(w?.user ?? w?.unauthuser ?? w?.username);
      const uKey =
        (uName ? normalizeShortUser(uName).toLowerCase() : '') ||
        (srcIp ? ipToUserKey.get(srcIp) || '' : '') ||
        (net.isIPv4(srcIp) ? srcIp : '');
      const label = uName || (uKey && userAccMap.get(uKey)?.username) || srcIp || 'unknown';
      const domain = extractDomainFromUrlOrHost(w);
      const cat = String(w?.catdesc || w?.category || 'WebFilter').trim();
      const actionStr = String(w?.action || w?.utmaction || '').trim().toLowerCase();
      const isBlocked = actionStr.includes('block') || actionStr.includes('deny') || actionStr.includes('drop');
      const { txBytes, rxBytes } = extractSessionBytes(w);
      const ts = formatFortiTimestamp(w);

      if (uKey && label) {
        const acc = ensureUserAcc(uKey, label);
        if (net.isIPv4(srcIp)) acc.ips.add(srcIp);
      }
      if (domain) {
        recordSiteVisit(domain, cat, uKey || null, label, txBytes, rxBytes, isBlocked, ts);
      }
      if (isBlocked && recentBlocks.length < 40) {
        recentBlocks.push({
          timestamp: ts,
          username: label,
          srcIp: srcIp || '-',
          dstIp: String(w?.dstip || w?.dst || '-').trim(),
          domain: domain || '-',
          policyId: toNullableNum(w?.policyid),
          action: String(w?.action || 'blocked'),
          utmAction: String(w?.utmaction || w?.action || 'blocked'),
        });
      }
    }

    for (const d of dnsLogRows) {
      const srcIp = String(d?.srcip || d?.src || '').trim();
      const uName = extractScalarName(d?.user ?? d?.unauthuser ?? d?.username);
      const uKey =
        (uName ? normalizeShortUser(uName).toLowerCase() : '') ||
        (srcIp ? ipToUserKey.get(srcIp) || '' : '') ||
        (net.isIPv4(srcIp) ? srcIp : '');
      const label = uName || (uKey && userAccMap.get(uKey)?.username) || srcIp || 'unknown';
      const domain = extractDomainFromUrlOrHost(d);
      const actionStr = String(d?.action || d?.utmaction || '').trim().toLowerCase();
      const isBlocked = actionStr.includes('block') || actionStr.includes('deny');
      const ts = formatFortiTimestamp(d);
      if (domain && !domain.endsWith('.in-addr.arpa') && !domain.endsWith('.local')) {
        recordSiteVisit(domain, String(d?.catdesc || 'DNS Query'), uKey || null, label, 0, 0, isBlocked, ts);
      }
    }

    for (const f of forwardLogRows) {
      const srcIp = String(f?.srcip || f?.src || '').trim();
      const uName = extractScalarName(f?.user ?? f?.unauthuser ?? f?.username);
      const uKey =
        (uName ? normalizeShortUser(uName).toLowerCase() : '') ||
        (srcIp ? ipToUserKey.get(srcIp) || '' : '') ||
        (net.isIPv4(srcIp) ? srcIp : '');
      const label = uName || (uKey && userAccMap.get(uKey)?.username) || srcIp || 'unknown';
      const domain = extractDomainFromUrlOrHost(f);
      const { txBytes, rxBytes } = extractSessionBytes(f);
      const actionStr = String(f?.action || '').toLowerCase();
      const utmStr = String(f?.utmaction || '').toLowerCase();
      const isBlocked = actionStr === 'deny' || actionStr === 'close' || utmStr === 'block';
      const ts = formatFortiTimestamp(f);

      if (domain) {
        recordSiteVisit(
          domain,
          String(f?.appcat || f?.catdesc || 'Traffic Log'),
          uKey || null,
          label,
          txBytes,
          rxBytes,
          isBlocked,
          ts
        );
      }
      const appName = extractScalarName(f?.app ?? f?.service);
      if (appName && !websiteMap.has(appName)) {
        recordAppUsage(appName, String(f?.appcat || 'Traffic'), uKey || null, label, txBytes, rxBytes);
      }
      if (isBlocked && recentBlocks.length < 40) {
        recentBlocks.push({
          timestamp: ts,
          username: label,
          srcIp: srcIp || '-',
          dstIp: String(f?.dstip || f?.dst || '-').trim(),
          domain: domain || '-',
          policyId: toNullableNum(f?.policyid),
          action: String(f?.action || 'deny'),
          utmAction: String(f?.utmaction || '-'),
        });
      }
    }

    // Build Final Top Users list with cumulative bytes & real counter delta rate
    const topUsers: FortigateMonitorTopUser[] = [];
    for (const acc of userAccMap.values()) {
      const ipsArr = Array.from(acc.ips);
      const primaryIp = ipsArr[0] || acc.vpnTunnelIp || '-';
      const txB = acc.sessionTxBytes > 0 ? acc.sessionTxBytes : Math.max(acc.authTxBytes, acc.vpnTxBytes);
      const rxB = acc.sessionRxBytes > 0 ? acc.sessionRxBytes : Math.max(acc.authRxBytes, acc.vpnRxBytes);
      const totalBytes = txB + rxB;
      const rateSourceTx = acc.authTxBytes + acc.vpnTxBytes > 0 ? acc.authTxBytes + acc.vpnTxBytes : txB;
      const rateSourceRx = acc.authRxBytes + acc.vpnRxBytes > 0 ? acc.authRxBytes + acc.vpnRxBytes : rxB;
      const delta = computeDeltaRate(
        PREV_USER_COUNTERS,
        `${connector.id}|usr|${acc.key}`,
        rateSourceTx,
        rateSourceRx,
        nowMs
      );
      const topSites = Array.from(acc.sites.values())
        .sort((a, b) => b.hits - a.hits || b.bytes - a.bytes)
        .slice(0, 12);
      const topApps = Array.from(acc.apps.values())
        .sort((a, b) => b.bytes - a.bytes || b.sessions - a.sessions)
        .slice(0, 10);

      topUsers.push({
        key: acc.key,
        username: acc.username,
        displayName: acc.hostname ? `${acc.username} (${acc.hostname})` : acc.username,
        primaryIp,
        allIps: ipsArr,
        hostname: acc.hostname,
        osName: acc.osName,
        macAddress: acc.macAddress,
        isAuthenticated: acc.isAuthenticated,
        authMethod: acc.authMethod,
        groups: Array.from(acc.groups),
        isVpnConnected: acc.isVpnConnected,
        vpnType: acc.vpnType,
        vpnTunnelIp: acc.vpnTunnelIp,
        vpnRemotePublicIp: acc.vpnRemotePublicIp,
        sessionCount: acc.sessionCount,
        txBytes: txB,
        rxBytes: rxB,
        totalBytes,
        txBps: delta.txBps,
        rxBps: delta.rxBps,
        blockedCount: acc.blockedCount,
        topSites,
        topApps,
      });

      // Hydrate auth user bps if matched
      const authEntry = authUserMap.get(acc.key);
      if (authEntry && delta.txBps !== null) {
        authEntry.txBps = delta.txBps;
        authEntry.rxBps = delta.rxBps;
      }
    }

    topUsers.sort((a, b) => b.totalBytes - a.totalBytes || b.sessionCount - a.sessionCount);

    const authenticatedUsers = Array.from(authUserMap.values()).sort(
      (a, b) => b.totalBytes - a.totalBytes || a.username.localeCompare(b.username)
    );
    vpnUsers.sort((a, b) => b.totalBytes - a.totalBytes || a.username.localeCompare(b.username));

    const topWebsites: FortigateMonitorTopWebsite[] = Array.from(websiteMap.values())
      .map((s) => ({
        domain: s.domain,
        category: s.category,
        hits: s.hits,
        blockedCount: s.blockedCount,
        txBytes: s.txBytes,
        rxBytes: s.rxBytes,
        totalBytes: s.txBytes + s.rxBytes,
        uniqueUsersCount: s.users.size,
        users: Array.from(s.users).slice(0, 10),
        lastSeen: s.lastSeen,
        actionSummary: (s.blockedCount === 0
          ? 'allowed'
          : s.blockedCount >= s.hits
          ? 'blocked'
          : 'mixed') as 'allowed' | 'blocked' | 'mixed',
      }))
      .sort((a, b) => b.hits - a.hits || b.totalBytes - a.totalBytes)
      .slice(0, 60);

    const topApplications: FortigateMonitorTopApplication[] = Array.from(appMap.values())
      .map((a) => ({
        name: a.name,
        category: a.category,
        sessionCount: a.sessionCount,
        txBytes: a.txBytes,
        rxBytes: a.rxBytes,
        totalBytes: a.txBytes + a.rxBytes,
        uniqueUsersCount: a.users.size,
      }))
      .sort((a, b) => b.totalBytes - a.totalBytes || b.sessionCount - a.sessionCount)
      .slice(0, 35);

    const bannedIps = (bannedRes.ok ? extractResultsAny(bannedRes.data) : [])
      .map((r: any) => ({
        ip: String(r?.ip_address || r?.ip || '').trim(),
        cause: String(r?.cause || 'Quarantine / Policy').trim(),
        remainingSec: toNullableNum(r?.expires ?? r?.remaining),
      }))
      .filter((r) => Boolean(r.ip));

    const sysRes = sysStatusData?.results || {};
    const snapshot: FortigateMonitorSnapshot = {
      collectedAt,
      durationMs: Date.now() - startedAt,
      connector: {
        id: connector.id,
        name: connector.name,
        baseUrl: connector.baseUrl,
      },
      system: {
        hostname: String(sysRes?.hostname || sysStatusData?.hostname || connector.name || '').trim(),
        model: String(sysRes?.model_name || sysRes?.model || '').trim(),
        serial: String(sysStatusData?.serial || sysRes?.serial || '').trim(),
        version: String(sysStatusData?.version || '').trim(),
        build: sysStatusData?.build !== undefined ? String(sysStatusData.build) : '',
        vdom: resolvedVdom,
        availableVdoms,
        cpuPct: resUsageRes.ok ? extractResourceMetric(resUsageRes.data, 'cpu') : null,
        memoryPct: resUsageRes.ok ? extractResourceMetric(resUsageRes.data, 'mem') : null,
        sessionCount:
          (resUsageRes.ok ? extractResourceMetric(resUsageRes.data, 'session') : null) ??
          (rawSessions.length > 0 ? rawSessions.length : null),
        sessionRatePerSec: resUsageRes.ok ? extractResourceMetric(resUsageRes.data, 'session_setup_rate') : null,
      },
      wanSummary: {
        totalWanCount: wanLinks.length,
        upWanCount: wanLinks.filter((w) => w.linkUp).length,
        downWanCount: wanLinks.filter((w) => !w.linkUp).length,
        totalTxBps: totalWanTxBps,
        totalRxBps: totalWanRxBps,
        totalTxBytes: totalWanTxBytes,
        totalRxBytes: totalWanRxBytes,
      },
      interfaces: parsedInterfaces.slice(0, 32),
      counts: {
        authenticatedUsers: authenticatedUsers.length,
        fssoUsers: rawFsso.length,
        firewallAuthUsers: rawFwAuth.length,
        vpnUsers: vpnUsers.length,
        sslVpnUsers: vpnUsers.filter((v) => v.vpnType.startsWith('ssl')).length,
        ipsecVpnUsers: vpnUsers.filter((v) => v.vpnType.startsWith('ipsec')).length,
        activeSessions: rawSessions.length,
        detectedDevices: rawDevices.length,
        bannedIps: bannedIps.length,
        blockedEvents: recentBlocks.length,
      },
      authenticatedUsers: authenticatedUsers.slice(0, 150),
      vpnUsers: vpnUsers.slice(0, 150),
      topUsers: topUsers.slice(0, 80),
      topWebsites,
      topApplications,
      security: {
        bannedIps: bannedIps.slice(0, 50),
        recentBlocks: recentBlocks.slice(0, 40),
      },
      diagnostics,
      ...(params.rateGuardMeta
        ? {
            rateGuard: {
              ...params.rateGuardMeta,
              coalesced: false,
            },
          }
        : {}),
    };

    if (persist) {
      // Trim secondary fields when persisting to keep 30-day PostgreSQL table compact and fast
      const compactSnapshot: FortigateMonitorSnapshot = {
        ...snapshot,
        topUsers: snapshot.topUsers.slice(0, 45),
        topWebsites: snapshot.topWebsites.slice(0, 45),
        topApplications: snapshot.topApplications.slice(0, 25),
        authenticatedUsers: snapshot.authenticatedUsers.slice(0, 80),
        vpnUsers: snapshot.vpnUsers.slice(0, 80),
        security: {
          bannedIps: snapshot.security.bannedIps.slice(0, 30),
          recentBlocks: snapshot.security.recentBlocks.slice(0, 20),
        },
        diagnostics: snapshot.diagnostics.map((d) => ({
          module: d.module,
          endpoint: d.endpoint,
          ok: d.ok,
          httpCode: d.httpCode,
          latencyMs: d.latencyMs,
          recordCount: d.recordCount,
        })),
      };
      await saveFortigateMonitorSnapshotInDb({
        connectorId: connector.id,
        connectorName: connector.name,
        vdom: resolvedVdom,
        collectedAt,
        snapshot: compactSnapshot,
      }).catch((err) => {
        console.warn('[FortiGateMonitor] Failed to persist snapshot:', err?.message || err);
      });
    }

    return snapshot;
  })();

  INFLIGHT_MONITOR_RUNS.set(flightKey, runPromise);
  try {
    return await runPromise;
  } finally {
    INFLIGHT_MONITOR_RUNS.delete(flightKey);
  }
}

// ============================================================================
// Historical 30-Day Aggregator (Overview + Single-User Focus)
// ============================================================================

export async function queryFortigateMonitorHistoryOverview(params: {
  connectorId?: string;
  vdom?: string;
  range?: string;
  from?: string;
  to?: string;
  focusUser?: string;
}): Promise<FortigateMonitorHistoryResponse> {
  const connectorId = String(params.connectorId || '').trim();
  const range = String(params.range || '24h').trim().toLowerCase();
  const focusUserRaw = String(params.focusUser || '').trim();
  const focusUserNorm = normalizeShortUser(focusUserRaw).toLowerCase();

  const now = Date.now();
  const rangeMsMap: Record<string, number> = {
    '1h': 3600 * 1000,
    '6h': 6 * 3600 * 1000,
    '24h': 24 * 3600 * 1000,
    '7d': 7 * 86400 * 1000,
    '30d': 30 * 86400 * 1000,
  };

  let fromMs = now - (rangeMsMap[range] || 24 * 3600 * 1000);
  let toMs = now;
  if (params.from) {
    const parsedFrom = Date.parse(params.from);
    if (Number.isFinite(parsedFrom)) fromMs = parsedFrom;
  }
  if (params.to) {
    const parsedTo = Date.parse(params.to);
    if (Number.isFinite(parsedTo)) toMs = parsedTo;
  }
  if (fromMs > toMs) [fromMs, toMs] = [toMs - 3600 * 1000, toMs];

  const fromIso = new Date(fromMs).toISOString();
  const toIso = new Date(toMs).toISOString();

  const records: FortigateMonitorSnapshotRecord[] = await queryFortigateMonitorSnapshotsFromDb({
    connectorId: connectorId || undefined,
    vdom: params.vdom || undefined,
    fromIso,
    toIso,
    limit: 2500,
  });

  // Downsample time-series safely to <= 180 points for responsive charts
  const maxChartPoints = 180;
  const step = records.length > maxChartPoints ? Math.ceil(records.length / maxChartPoints) : 1;
  const sampled = records.filter((_, idx) => idx % step === 0 || idx === records.length - 1);

  const timeSeries: FortigateMonitorHistoryResponse['timeSeries'] = [];
  const aggUsers = new Map<string, FortigateMonitorTopUser>();
  const aggSites = new Map<string, { domain: string; category: string; hits: number; blockedCount: number; txBytes: number; rxBytes: number; users: Set<string>; lastSeen: string }>();
  const aggApps = new Map<string, { name: string; category: string; sessionCount: number; txBytes: number; rxBytes: number; users: Set<string> }>();

  // Focus user accumulator
  let focusAcc: {
    username: string;
    displayName: string;
    ips: Set<string>;
    hostname: string;
    isAuthenticated: boolean;
    authMethod: string;
    groups: Set<string>;
    isVpnConnected: boolean;
    vpnType: string;
    vpnTunnelIp: string;
    vpnRemotePublicIp: string;
    maxSessions: number;
    latestTxBps: number | null;
    latestRxBps: number | null;
    peakTxBps: number | null;
    peakRxBps: number | null;
    totalObservedBytes: number;
    totalBlockedCount: number;
    samplesCount: number;
    sites: Map<string, FortigateMonitorUserSiteEntry>;
    apps: Map<string, FortigateMonitorUserAppEntry>;
  } | null = null;

  const findFocusedUserInSnap = (snap: FortigateMonitorSnapshot): FortigateMonitorTopUser | null => {
    if (!focusUserNorm) return null;
    const allUsers = Array.isArray(snap?.topUsers) ? snap.topUsers : [];
    const hit = allUsers.find(
      (u) =>
        u.key === focusUserNorm ||
        normalizeShortUser(u.username).toLowerCase() === focusUserNorm ||
        u.primaryIp === focusUserRaw ||
        (Array.isArray(u.allIps) && u.allIps.includes(focusUserRaw))
    );
    return hit || null;
  };

  for (const rec of records) {
    const snap = rec.snapshot as FortigateMonitorSnapshot | undefined;
    if (!snap) continue;

    if (focusUserNorm) {
      const fu = findFocusedUserInSnap(snap);
      if (fu) {
        if (!focusAcc) {
          focusAcc = {
            username: fu.username,
            displayName: fu.displayName,
            ips: new Set(fu.allIps || []),
            hostname: fu.hostname || '',
            isAuthenticated: fu.isAuthenticated,
            authMethod: fu.authMethod || '',
            groups: new Set(fu.groups || []),
            isVpnConnected: fu.isVpnConnected,
            vpnType: fu.vpnType || '',
            vpnTunnelIp: fu.vpnTunnelIp || '',
            vpnRemotePublicIp: fu.vpnRemotePublicIp || '',
            maxSessions: fu.sessionCount || 0,
            latestTxBps: fu.txBps,
            latestRxBps: fu.rxBps,
            peakTxBps: fu.txBps,
            peakRxBps: fu.rxBps,
            totalObservedBytes: fu.totalBytes || 0,
            totalBlockedCount: fu.blockedCount || 0,
            samplesCount: 1,
            sites: new Map(),
            apps: new Map(),
          };
        } else {
          (fu.allIps || []).forEach((ip) => focusAcc!.ips.add(ip));
          if (!focusAcc.hostname && fu.hostname) focusAcc.hostname = fu.hostname;
          if (fu.isAuthenticated) {
            focusAcc.isAuthenticated = true;
            if (fu.authMethod) focusAcc.authMethod = fu.authMethod;
          }
          (fu.groups || []).forEach((g) => focusAcc!.groups.add(g));
          if (fu.isVpnConnected) {
            focusAcc.isVpnConnected = true;
            if (fu.vpnType) focusAcc.vpnType = fu.vpnType;
            if (fu.vpnTunnelIp) focusAcc.vpnTunnelIp = fu.vpnTunnelIp;
            if (fu.vpnRemotePublicIp) focusAcc.vpnRemotePublicIp = fu.vpnRemotePublicIp;
          }
          focusAcc.maxSessions = Math.max(focusAcc.maxSessions, fu.sessionCount || 0);
          focusAcc.latestTxBps = fu.txBps;
          focusAcc.latestRxBps = fu.rxBps;
          if (fu.txBps !== null) {
            focusAcc.peakTxBps = focusAcc.peakTxBps === null ? fu.txBps : Math.max(focusAcc.peakTxBps, fu.txBps);
          }
          if (fu.rxBps !== null) {
            focusAcc.peakRxBps = focusAcc.peakRxBps === null ? fu.rxBps : Math.max(focusAcc.peakRxBps, fu.rxBps);
          }
          focusAcc.totalObservedBytes = Math.max(focusAcc.totalObservedBytes, fu.totalBytes || 0);
          focusAcc.totalBlockedCount += fu.blockedCount || 0;
          focusAcc.samplesCount += 1;
        }
        for (const s of fu.topSites || []) {
          const prevS = focusAcc.sites.get(s.domain) || { ...s, hits: 0, bytes: 0, blocked: 0 };
          prevS.hits += s.hits;
          prevS.bytes += s.bytes;
          prevS.blocked += s.blocked;
          if (s.lastSeen > prevS.lastSeen) prevS.lastSeen = s.lastSeen;
          focusAcc.sites.set(s.domain, prevS);
        }
        for (const a of fu.topApps || []) {
          const prevA = focusAcc.apps.get(a.name) || { ...a, sessions: 0, bytes: 0 };
          prevA.sessions = Math.max(prevA.sessions, a.sessions);
          prevA.bytes = Math.max(prevA.bytes, a.bytes);
          focusAcc.apps.set(a.name, prevA);
        }
      }
    }

    // Aggregate top users across history (taking max observed cumulative bytes + latest attributes)
    for (const u of snap.topUsers || []) {
      const prev = aggUsers.get(u.key);
      if (!prev) {
        aggUsers.set(u.key, {
          ...u,
          allIps: [...(u.allIps || [])],
          groups: [...(u.groups || [])],
          topSites: [...(u.topSites || [])],
          topApps: [...(u.topApps || [])],
        });
      } else {
        prev.totalBytes = Math.max(prev.totalBytes, u.totalBytes);
        prev.txBytes = Math.max(prev.txBytes, u.txBytes);
        prev.rxBytes = Math.max(prev.rxBytes, u.rxBytes);
        prev.sessionCount = u.sessionCount;
        prev.isAuthenticated = u.isAuthenticated;
        prev.isVpnConnected = u.isVpnConnected;
        prev.txBps = u.txBps;
        prev.rxBps = u.rxBps;
        (u.allIps || []).forEach((ip) => {
          if (!prev.allIps.includes(ip)) prev.allIps.push(ip);
        });
      }
    }

    for (const site of snap.topWebsites || []) {
      if (focusUserNorm) {
        const fu = findFocusedUserInSnap(snap);
        if (!fu) continue;
        const userSite = (fu.topSites || []).find((us) => us.domain === site.domain);
        if (!userSite) continue;
      }
      const prev = aggSites.get(site.domain);
      if (!prev) {
        aggSites.set(site.domain, {
          domain: site.domain,
          category: site.category,
          hits: site.hits,
          blockedCount: site.blockedCount,
          txBytes: site.txBytes,
          rxBytes: site.rxBytes,
          users: new Set(site.users || []),
          lastSeen: site.lastSeen,
        });
      } else {
        prev.hits = Math.max(prev.hits, site.hits);
        prev.blockedCount = Math.max(prev.blockedCount, site.blockedCount);
        prev.txBytes = Math.max(prev.txBytes, site.txBytes);
        prev.rxBytes = Math.max(prev.rxBytes, site.rxBytes);
        (site.users || []).forEach((u) => prev.users.add(u));
        if (site.lastSeen > prev.lastSeen) prev.lastSeen = site.lastSeen;
      }
    }

    for (const app of snap.topApplications || []) {
      const prev = aggApps.get(app.name);
      if (!prev) {
        aggApps.set(app.name, {
          name: app.name,
          category: app.category,
          sessionCount: app.sessionCount,
          txBytes: app.txBytes,
          rxBytes: app.rxBytes,
          users: new Set(),
        });
      } else {
        prev.sessionCount = Math.max(prev.sessionCount, app.sessionCount);
        prev.txBytes = Math.max(prev.txBytes, app.txBytes);
        prev.rxBytes = Math.max(prev.rxBytes, app.rxBytes);
      }
    }
  }

  for (const rec of sampled) {
    const snap = rec.snapshot as FortigateMonitorSnapshot | undefined;
    if (!snap) continue;
    const wanInterfaces = (snap.interfaces || []).filter((i) => i.isWan);
    if (focusUserNorm) {
      const fu = findFocusedUserInSnap(snap);
      const uTx = fu?.txBps ?? null;
      const uRx = fu?.rxBps ?? null;
      timeSeries.push({
        timestamp: rec.collectedAt,
        txBps: uTx,
        rxBps: uRx,
        totalBps: uTx !== null && uRx !== null ? uTx + uRx : null,
        authUsers: snap.counts?.authenticatedUsers ?? 0,
        vpnUsers: snap.counts?.vpnUsers ?? 0,
        activeSessions: fu?.sessionCount ?? 0,
        cpuPct: snap.system?.cpuPct ?? null,
        memoryPct: snap.system?.memoryPct ?? null,
        blockedEvents: fu?.blockedCount ?? 0,
        focusedUserBytes: fu?.totalBytes ?? 0,
        focusedUserSessions: fu?.sessionCount ?? 0,
        focusedUserAuth: fu?.isAuthenticated ?? false,
        focusedUserVpn: fu?.isVpnConnected ?? false,
      });
    } else {
      const txBps = snap.wanSummary?.totalTxBps ?? null;
      const rxBps = snap.wanSummary?.totalRxBps ?? null;
      timeSeries.push({
        timestamp: rec.collectedAt,
        txBps,
        rxBps,
        totalBps: txBps !== null && rxBps !== null ? txBps + rxBps : null,
        authUsers: snap.counts?.authenticatedUsers ?? 0,
        vpnUsers: snap.counts?.vpnUsers ?? 0,
        activeSessions: snap.counts?.activeSessions ?? 0,
        cpuPct: snap.system?.cpuPct ?? null,
        memoryPct: snap.system?.memoryPct ?? null,
        blockedEvents: snap.counts?.blockedEvents ?? 0,
        wanLinks: wanInterfaces.map((w) => ({
          name: w.name,
          alias: w.alias,
          txBps: w.txBps,
          rxBps: w.rxBps,
          status: w.status,
        })),
      });
    }
  }

  const latestSnapshot = (records[records.length - 1]?.snapshot as FortigateMonitorSnapshot) || null;

  return {
    connectorId: connectorId || latestSnapshot?.connector?.id || '',
    range,
    fromIso,
    toIso,
    focusUser: focusUserRaw || null,
    snapshotCount: records.length,
    latestCollectedAt: records[records.length - 1]?.collectedAt || null,
    oldestCollectedAt: records[0]?.collectedAt || null,
    timeSeries,
    aggregatedTopUsers: Array.from(aggUsers.values())
      .sort((a, b) => b.totalBytes - a.totalBytes || b.sessionCount - a.sessionCount)
      .slice(0, 60),
    aggregatedTopWebsites: Array.from(aggSites.values())
      .map((s) => ({
        domain: s.domain,
        category: s.category,
        hits: s.hits,
        blockedCount: s.blockedCount,
        txBytes: s.txBytes,
        rxBytes: s.rxBytes,
        totalBytes: s.txBytes + s.rxBytes,
        uniqueUsersCount: s.users.size,
        users: Array.from(s.users).slice(0, 10),
        lastSeen: s.lastSeen,
        actionSummary: (s.blockedCount === 0
          ? 'allowed'
          : s.blockedCount >= s.hits
          ? 'blocked'
          : 'mixed') as 'allowed' | 'blocked' | 'mixed',
      }))
      .sort((a, b) => b.hits - a.hits || b.totalBytes - a.totalBytes)
      .slice(0, 60),
    aggregatedTopApplications: Array.from(aggApps.values())
      .map((a) => ({
        name: a.name,
        category: a.category,
        sessionCount: a.sessionCount,
        txBytes: a.txBytes,
        rxBytes: a.rxBytes,
        totalBytes: a.txBytes + a.rxBytes,
        uniqueUsersCount: 0,
      }))
      .sort((a, b) => b.totalBytes - a.totalBytes || b.sessionCount - a.sessionCount)
      .slice(0, 35),
    latestSnapshot,
    focusUserSummary: focusAcc
      ? {
          username: focusAcc.username,
          displayName: focusAcc.displayName,
          primaryIp: Array.from(focusAcc.ips)[0] || focusAcc.vpnTunnelIp || '-',
          allIps: Array.from(focusAcc.ips),
          hostname: focusAcc.hostname,
          isAuthenticated: focusAcc.isAuthenticated,
          authMethod: focusAcc.authMethod,
          groups: Array.from(focusAcc.groups),
          isVpnConnected: focusAcc.isVpnConnected,
          vpnType: focusAcc.vpnType,
          vpnTunnelIp: focusAcc.vpnTunnelIp,
          vpnRemotePublicIp: focusAcc.vpnRemotePublicIp,
          maxSessions: focusAcc.maxSessions,
          latestTxBps: focusAcc.latestTxBps,
          latestRxBps: focusAcc.latestRxBps,
          peakTxBps: focusAcc.peakTxBps,
          peakRxBps: focusAcc.peakRxBps,
          totalObservedBytes: focusAcc.totalObservedBytes,
          totalBlockedCount: focusAcc.totalBlockedCount,
          samplesCount: focusAcc.samplesCount,
          topSites: Array.from(focusAcc.sites.values())
            .sort((a, b) => b.hits - a.hits || b.bytes - a.bytes)
            .slice(0, 30),
          topApps: Array.from(focusAcc.apps.values())
            .sort((a, b) => b.bytes - a.bytes || b.sessions - a.sessions)
            .slice(0, 20),
        }
      : null,
  };
}

// ============================================================================
// 24/7 Background Collection & 30-Day Retention Purge Daemon
// ============================================================================

let monitorDaemonStarted = false;
let monitorPollTimer: ReturnType<typeof setTimeout> | null = null;
let lastPurgeAtMs = 0;

async function runFortigateMonitorDaemonCycle(): Promise<FortigateMonitorConfigRecord> {
  const cfg = await getFortigateMonitorConfigFromDb();
  if (!cfg.autoCollectEnabled) {
    return cfg;
  }

  try {
    const connectors = await listAvailableFortigateConnectors();
    const selectedIds = new Set(cfg.connectorIds || []);
    const targets =
      selectedIds.size > 0
        ? connectors.filter((c) => selectedIds.has(c.id) || selectedIds.has(c.slug))
        : connectors;

    for (const conn of targets) {
      try {
        await collectFortigateMonitorSnapshot({
          connectorId: conn.id,
          vdom: cfg.vdom || '',
          persist: true,
        });
      } catch (err: any) {
        console.warn(`[FortiGateMonitorDaemon] Poll error for ${conn.name}:`, err?.message || err);
      }
    }

    // Purge snapshots older than retentionDays (default 30 days) at most once every 3 hours
    if (Date.now() - lastPurgeAtMs > 3 * 3600 * 1000) {
      lastPurgeAtMs = Date.now();
      const purgeRes = await purgeExpiredFortigateMonitorSnapshotsFromDb(cfg.retentionDays || 30);
      if (purgeRes.deletedCount > 0) {
        console.log(
          `[FortiGateMonitorDaemon] Purged ${purgeRes.deletedCount} snapshots older than ${cfg.retentionDays} days.`
        );
      }
    }
  } catch (err: any) {
    console.warn('[FortiGateMonitorDaemon] Cycle error:', err?.message || err);
  }
  return cfg;
}

export function rescheduleFortigateMonitorDaemon(immediate = false): void {
  if (monitorPollTimer) {
    clearTimeout(monitorPollTimer);
    monitorPollTimer = null;
  }
  const scheduleNext = async (delayMs: number) => {
    monitorPollTimer = setTimeout(async () => {
      const cfg = await runFortigateMonitorDaemonCycle();
      const intervalMs = Math.max(30_000, Math.min(3600_000, (cfg.pollIntervalSec || 300) * 1000));
      scheduleNext(intervalMs);
    }, delayMs);
  };
  void scheduleNext(immediate ? 1500 : 12_000);
}

export function startFortigateMonitorDaemon(): void {
  if (monitorDaemonStarted) return;
  monitorDaemonStarted = true;
  console.log('[FortiGateMonitorDaemon] Background FortiGate telemetry collector started (30-day PostgreSQL retention).');
  rescheduleFortigateMonitorDaemon(false);
}
