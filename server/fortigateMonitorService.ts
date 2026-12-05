import net from 'net';
import { getExternalApiIntegrationByIdOrSlugFromDb } from './db';
import { invokeExternalApiConnector } from './externalApiService';
import {
  calibrateFortiClock,
  extractAllFortiGroups,
  extractFortiDurationSec,
  extractScalarName,
  extractSessionBytes,
  extractSessionId,
  fetchPaginatedFortiMonitorRows,
  FortiClockCalibration,
  getEffectiveFgNowMs,
  isFssoCollectorStatusRow,
  listAvailableFortigateConnectors,
  recoverFortiEventStartTimes,
  resolveFortiDurationSec,
} from './fortigateHelpdeskService';

// ============================================================================
// Types
// ============================================================================

export type FortigateMonitorWindow = 'live' | '1h' | '24h' | '7d';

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
  id?: number | string | null;
  vdom?: string;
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

export interface FortigateMonitorAppDestination {
  ip: string;
  hostname: string;
  port: number | null;
  sessions: number;
  bytes: number;
}

export interface FortigateMonitorUserAppEntry {
  name: string;
  category: string;
  sessions: number;
  bytes: number;
  destinations?: FortigateMonitorAppDestination[];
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
  durationSec: number | null;
  authDurationSec: number | null;
  vpnDurationSec: number | null;
  sessionCount: number;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  txBps: number | null;
  rxBps: number | null;
  blockedCount: number;
  topSites: FortigateMonitorUserSiteEntry[];
  topApps: FortigateMonitorUserAppEntry[];
  activityTimeline?: FortigateMonitorTrafficHistoryPoint[];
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
  destinations?: FortigateMonitorAppDestination[];
  srcIps?: string[];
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

export interface FortigateMonitorTrafficHistoryPoint {
  timestamp: string;
  txBps: number | null;
  rxBps: number | null;
}

export interface FortigateMonitorSnapshot {
  collectedAt: string;
  durationMs: number;
  window: FortigateMonitorWindow;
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
  trafficHistory: FortigateMonitorTrafficHistoryPoint[];
  trafficHistorySource?: 'fortios_interface_history' | 'fortios_traffic_logs' | 'none';
  windowMeta?: {
    requestedWindow: FortigateMonitorWindow;
    logStoreUsed: string;
    logRowsScanned: number;
    fortiviewRecordsUsed: number;
    earliestDataAt: string | null;
    latestDataAt: string | null;
  };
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
  defaultRouteInterfaces: Set<string>;
  clockCalibration?: FortiClockCalibration;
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
const PREV_SESSION_COUNTERS = new Map<string, CounterSample>();
const INFLIGHT_MONITOR_RUNS = new Map<string, Promise<FortigateMonitorSnapshot>>();
const SHORT_LIVE_SNAPSHOT_CACHE = new Map<
  string,
  { cachedAt: number; snapshot: FortigateMonitorSnapshot }
>();
const SHORT_LIVE_SNAPSHOT_TTL_MS = 15_000;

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
  const extractScalarFromItem = (item: any): number | null => {
    if (item === undefined || item === null) return null;
    if (typeof item === 'number') return Number.isFinite(item) ? item : null;
    if (Array.isArray(item) && item.length >= 2) {
      return toNullableNum(item[1]);
    }
    if (typeof item === 'object') {
      return toNullableNum(
        item.current ?? item.value ?? item.usage ?? item.used_percent ?? item.percent ?? item.avg
      );
    }
    return toNullableNum(item);
  };
  if (Array.isArray(node) && node.length > 0) {
    // FortiOS time-series intervals return chronological arrays; inspect newest entry first, then first
    for (let i = node.length - 1; i >= 0; i--) {
      const v = extractScalarFromItem(node[i]);
      if (v !== null) return v;
    }
  }
  if (typeof node === 'object') {
    const direct = toNullableNum(
      node.current ?? node.value ?? node.usage ?? node.used_percent ?? node.percent ?? node.total
    );
    if (direct !== null) return direct;
    if (node.historical && typeof node.historical === 'object') {
      for (const hVal of Object.values<any>(node.historical)) {
        const vals = Array.isArray(hVal?.values) ? hVal.values : Array.isArray(hVal) ? hVal : [];
        if (vals.length > 0) {
          const latest = extractScalarFromItem(vals[vals.length - 1]);
          if (latest !== null) return latest;
        }
      }
    }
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

const WELL_KNOWN_PORT_APPS: Record<number, string> = {
  20: 'FTP-DATA',
  21: 'FTP',
  22: 'SSH',
  23: 'TELNET',
  25: 'SMTP',
  53: 'DNS',
  67: 'DHCP',
  68: 'DHCP',
  80: 'HTTP',
  110: 'POP3',
  123: 'NTP',
  135: 'MS-RPC',
  137: 'NetBIOS',
  138: 'NetBIOS',
  139: 'SMB/NetBIOS',
  143: 'IMAP',
  161: 'SNMP',
  389: 'LDAP',
  443: 'HTTPS',
  445: 'SMB',
  465: 'SMTPS',
  514: 'Syslog',
  587: 'SMTP-TLS',
  636: 'LDAPS',
  993: 'IMAPS',
  995: 'POP3S',
  1433: 'MSSQL',
  1521: 'Oracle',
  1723: 'PPTP',
  1812: 'RADIUS',
  3306: 'MySQL',
  3389: 'RDP',
  5060: 'SIP',
  5432: 'PostgreSQL',
  5900: 'VNC',
  6379: 'Redis',
  8080: 'HTTP-ALT',
  8443: 'HTTPS-ALT',
  9090: 'HTTP-MGMT',
};

function sanitizeDomainToken(raw: unknown): string {
  let s = String(raw || '').trim().toLowerCase();
  if (!s || s === '-' || s === 'unknown' || s === 'n/a') return '';
  if (s.includes('://')) {
    try {
      s = new URL(s).hostname.toLowerCase();
    } catch {
      return '';
    }
  }
  s = s.replace(/^\*\./, '').replace(/\.$/, '');
  // Strip optional host:port suffix safely
  const colonIdx = s.lastIndexOf(':');
  if (colonIdx > 0 && /^\d{1,5}$/.test(s.slice(colonIdx + 1)) && !s.includes(']')) {
    s = s.slice(0, colonIdx);
  }
  if (!s || s === '-' || s === 'unknown' || net.isIPv4(s) || net.isIPv6(s)) return '';
  if (!s.includes('.') && s !== 'localhost') return '';
  if (s.endsWith('.in-addr.arpa') || s.endsWith('.ip6.arpa')) return '';
  return s;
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
    raw?.dst_host,
    raw?.app_host,
    raw?.http_host,
    raw?.req_host,
    raw?.host,
    raw?.domain,
    raw?.dstname,
    raw?.server_name,
  ];
  for (const c of candidates) {
    const clean = sanitizeDomainToken(c);
    if (clean) return clean;
  }
  const rawUrl = String(raw?.url || raw?.req_url || '').trim();
  if (rawUrl && rawUrl !== '/') {
    const cleanUrlHost = sanitizeDomainToken(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
    if (cleanUrlHost) return cleanUrlHost;
  }
  return '';
}

function extractDnsResolvedIpFromRow(row: any): string {
  for (const cand of [row?.ipaddr, row?.ip, row?.resolved_ip, row?.answer]) {
    const s = String(cand || '').trim();
    if (s && net.isIPv4(s)) return s;
  }
  const msg = String(row?.msg || '');
  const m = msg.match(/\b((?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})\b/);
  return m && net.isIPv4(m[1]) ? m[1] : '';
}

function parseInterfaceRole(
  name: string,
  cmdbRoleRaw: string,
  typeRaw: string,
  sdwanMembers: Set<string>,
  defaultRouteIfaces?: Set<string>
): 'wan' | 'lan' | 'dmz' | 'vpn' | 'other' {
  const roleLow = cmdbRoleRaw.trim().toLowerCase();
  const nameLow = name.trim().toLowerCase();
  const typeLow = typeRaw.trim().toLowerCase();
  if (typeLow.includes('tunnel') || /^(?:ssl\.|ipsec|tun|vpn)/i.test(nameLow)) return 'vpn';
  if (roleLow === 'wan' || sdwanMembers.has(nameLow) || defaultRouteIfaces?.has(nameLow)) return 'wan';
  if (roleLow === 'lan') return 'lan';
  if (roleLow === 'dmz') return 'dmz';
  if (/^(?:wan\d*|isp\d*|pppoe\d*|internet|ext\d*)/i.test(nameLow)) return 'wan';
  if (roleLow === 'undefined' || !roleLow) return 'other';
  return 'other';
}

function scaleFortiEpochToMs(rawNum: number): number | null {
  if (!Number.isFinite(rawNum) || rawNum <= 0) return null;
  if (rawNum >= 1e15) return Math.round(rawNum / 1e6); // Nanoseconds (FortiOS 7.x eventtime)
  if (rawNum >= 1e12) return Math.round(rawNum); // Already milliseconds
  if (rawNum >= 1e9) return Math.round(rawNum * 1000); // Seconds (FortiOS 6.x eventtime / utc_sec)
  return null;
}

function parseFortiTimestampMs(raw: any): number | null {
  if (raw?.eventtime !== undefined && raw?.eventtime !== null && raw?.eventtime !== '') {
    const scaled = scaleFortiEpochToMs(Number(raw.eventtime));
    if (scaled !== null) return scaled;
  }
  if (raw?.date && raw?.time) {
    const tzRaw = String(raw?.tz || '').trim();
    const tzNorm = /^[+-]\d{4}$/.test(tzRaw) ? `${tzRaw.slice(0, 3)}:${tzRaw.slice(3)}` : '';
    const iso = `${String(raw.date).trim()}T${String(raw.time).trim()}${tzNorm}`;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) return ms;
  }
  if (raw?.timestamp) {
    const ms = Date.parse(String(raw.timestamp));
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

function formatFortiTimestamp(raw: any): string {
  const ms = parseFortiTimestampMs(raw);
  if (ms !== null) return new Date(ms).toISOString();
  return new Date().toISOString();
}

function normalizeMonitorWindow(raw: unknown): FortigateMonitorWindow {
  const w = String(raw || 'live').trim().toLowerCase();
  if (w === '1h' || w === 'hour') return '1h';
  if (w === '24h' || w === 'day') return '24h';
  if (w === '7d' || w === 'week') return '7d';
  return 'live';
}

function parseAnyHistoryTimestampMs(rawTs: unknown): number | null {
  if (rawTs === undefined || rawTs === null || rawTs === '') return null;
  const tsNum = toNullableNum(rawTs);
  if (tsNum !== null) {
    const scaled = scaleFortiEpochToMs(tsNum);
    if (scaled !== null) return scaled;
    return tsNum > 1e11 ? Math.round(tsNum) : null;
  }
  if (typeof rawTs === 'string') {
    const trimmed = rawTs.trim();
    if (!trimmed) return null;
    const parsed = Date.parse(trimmed.includes(' ') && !trimmed.includes('T') ? trimmed.replace(' ', 'T') : trimmed);
    if (Number.isFinite(parsed) && parsed > 1e11) return Math.round(parsed);
  }
  return null;
}

function parseTrafficHistoryPayload(
  payload: any,
  interfaceName: string,
  bucketStepMs: number
): FortigateMonitorTrafficHistoryPoint[] {
  const resNode = payload?.results ?? payload;
  if (!resNode) return [];

  const bucketMap = new Map<number, { txBps: number; rxBps: number; hasTx: boolean; hasRx: boolean }>();

  const addPoint = (rawTs: unknown, bpsRaw: unknown, kind: 'tx' | 'rx', scaleMultiplier = 1) => {
    const ms = parseAnyHistoryTimestampMs(rawTs);
    const bpsVal = toNullableNum(bpsRaw);
    if (ms === null || bpsVal === null) return;
    const bps = bpsVal * scaleMultiplier;
    const bucket = Math.round(ms / bucketStepMs) * bucketStepMs;
    const entry = bucketMap.get(bucket) || { txBps: 0, rxBps: 0, hasTx: false, hasRx: false };
    if (kind === 'tx') {
      entry.txBps += Math.max(0, bps);
      entry.hasTx = true;
    } else {
      entry.rxBps += Math.max(0, bps);
      entry.hasRx = true;
    }
    bucketMap.set(bucket, entry);
  };

  const ingestSeriesContainer = (container: any, kind: 'tx' | 'rx') => {
    if (!container) return;
    if (Array.isArray(container)) {
      for (const pt of container) {
        if (Array.isArray(pt) && pt.length >= 2) {
          addPoint(pt[0], pt[1], kind);
        } else if (pt && typeof pt === 'object') {
          const bpsRaw = pt?.bps ?? pt?.value ?? pt?.rate ?? pt?.y;
          const kbpsRaw = bpsRaw === undefined ? pt?.kbps : undefined;
          addPoint(
            pt?.utc_ms ?? pt?.utc_sec ?? pt?.timestamp ?? pt?.time ?? pt?.ts ?? pt?.x,
            kbpsRaw !== undefined ? kbpsRaw : bpsRaw,
            kind,
            kbpsRaw !== undefined ? 1000 : 1
          );
        }
      }
    } else if (typeof container === 'object') {
      for (const [k, v] of Object.entries<any>(container)) {
        if (v && typeof v === 'object') {
          addPoint(v?.utc_ms ?? v?.timestamp ?? k, v?.bps ?? v?.value ?? v?.rate, kind);
        } else {
          addPoint(k, v, kind);
        }
      }
    }
  };

  const ingestRowList = (rows: any[]) => {
    for (const row of rows) {
      if (Array.isArray(row) && row.length >= 3) {
        // [ts, rx, tx] tuple shape
        addPoint(row[0], row[1], 'rx');
        addPoint(row[0], row[2], 'tx');
        continue;
      }
      if (!row || typeof row !== 'object') continue;
      const ts = row?.utc_ms ?? row?.utc_sec ?? row?.timestamp ?? row?.time ?? row?.ts ?? row?.date;
      const txBpsVal = row?.tx_bps ?? row?.sent_bps ?? row?.out_bps ?? row?.tx;
      const rxBpsVal = row?.rx_bps ?? row?.rcvd_bps ?? row?.in_bps ?? row?.rx;
      const txKbpsVal = txBpsVal === undefined ? row?.tx_kbps : undefined;
      const rxKbpsVal = rxBpsVal === undefined ? row?.rx_kbps : undefined;
      if (Array.isArray(row?.tx)) ingestSeriesContainer(row.tx, 'tx');
      else if (txBpsVal !== undefined || txKbpsVal !== undefined) {
        addPoint(ts, txKbpsVal !== undefined ? txKbpsVal : txBpsVal, 'tx', txKbpsVal !== undefined ? 1000 : 1);
      }
      if (Array.isArray(row?.rx)) ingestSeriesContainer(row.rx, 'rx');
      else if (rxBpsVal !== undefined || rxKbpsVal !== undefined) {
        addPoint(ts, rxKbpsVal !== undefined ? rxKbpsVal : rxBpsVal, 'rx', rxKbpsVal !== undefined ? 1000 : 1);
      }
    }
  };

  if (Array.isArray(resNode)) {
    ingestRowList(resNode);
  } else if (typeof resNode === 'object') {
    const matchedKey = Object.keys(resNode).find(
      (k) => k.trim().toLowerCase() === interfaceName.trim().toLowerCase()
    );
    const targetNode = matchedKey !== undefined ? resNode[matchedKey] : resNode;

    if (Array.isArray(targetNode)) {
      ingestRowList(targetNode);
    } else if (targetNode && typeof targetNode === 'object') {
      const nestedList =
        (Array.isArray(targetNode.history) && targetNode.history) ||
        (Array.isArray(targetNode.data) && targetNode.data) ||
        (Array.isArray(targetNode.points) && targetNode.points) ||
        (Array.isArray(targetNode.samples) && targetNode.samples) ||
        null;
      if (nestedList) {
        ingestRowList(nestedList);
      }
      ingestSeriesContainer(targetNode.tx ?? targetNode.tx_bps ?? targetNode.sent ?? targetNode.out, 'tx');
      ingestSeriesContainer(targetNode.rx ?? targetNode.rx_bps ?? targetNode.rcvd ?? targetNode.in, 'rx');
    }
  }

  const sorted = Array.from(bucketMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map<FortigateMonitorTrafficHistoryPoint>(([tsMs, val]) => ({
      timestamp: new Date(tsMs).toISOString(),
      txBps: val.hasTx ? Math.round(val.txBps) : null,
      rxBps: val.hasRx ? Math.round(val.rxBps) : null,
    }));

  if (sorted.length > 180) {
    const step = Math.ceil(sorted.length / 180);
    return sorted.filter((_, idx) => idx % step === 0 || idx === sorted.length - 1);
  }
  return sorted;
}

async function fetchInterfaceTrafficHistoryAdaptive(params: {
  connectorId: string;
  interfaceName: string;
  vdom: string;
  windowMode: Exclude<FortigateMonitorWindow, 'live'>;
  diagnostics: FortigateMonitorModuleDiagnostic[];
}): Promise<FortigateMonitorTrafficHistoryPoint[]> {
  const { connectorId, interfaceName, vdom, windowMode, diagnostics } = params;
  const fortiTimePeriod = windowMode === '1h' ? 'hour' : windowMode === '24h' ? 'day' : 'week';
  const altTimePeriod = windowMode === '1h' ? '1-hour' : windowMode === '24h' ? '24-hours' : '7-days';
  const bucketStepMs = windowMode === '1h' ? 10_000 : windowMode === '24h' ? 60_000 : 300_000;
  const vdomQuery = vdom ? { vdom } : undefined;

  const tryQuery = async (
    moduleName: string,
    query: Record<string, string>
  ): Promise<{ pts: FortigateMonitorTrafficHistoryPoint[]; ok: boolean; httpCode: number | null }> => {
    try {
      const resp = await invokeExternalApiConnector<any>(connectorId, {
        relativePath: '/api/v2/monitor/system/traffic-history/interface',
        method: 'GET',
        query,
      });
      const fortiErr =
        resp.data &&
        typeof resp.data === 'object' &&
        String((resp.data as any).status || '').toLowerCase() === 'error'
          ? String((resp.data as any).cli_error || (resp.data as any).error || `HTTP ${resp.httpCode}`)
          : '';
      const ok = resp.ok && !fortiErr;
      const pts = ok && resp.data ? parseTrafficHistoryPayload(resp.data, interfaceName, bucketStepMs) : [];
      diagnostics.push({
        module: moduleName,
        endpoint: `/api/v2/monitor/system/traffic-history/interface?interface=${interfaceName}&time_period=${query.time_period || ''}`,
        ok,
        httpCode: resp.httpCode,
        latencyMs: resp.latencyMs,
        recordCount: pts.length,
        ...(fortiErr
          ? { error: fortiErr }
          : !ok
          ? { error: `HTTP ${resp.httpCode}` }
          : pts.length === 0
          ? { error: 'Empty ring buffer (check set monitor-bandwidth enable)' }
          : {}),
      });
      return { pts, ok, httpCode: resp.httpCode };
    } catch (err: any) {
      diagnostics.push({
        module: moduleName,
        endpoint: `/api/v2/monitor/system/traffic-history/interface?interface=${interfaceName}`,
        ok: false,
        httpCode: null,
        latencyMs: 0,
        recordCount: 0,
        error: String(err?.message || 'Request failed'),
      });
      return { pts: [], ok: false, httpCode: null };
    }
  };

  // Attempt 1: standard FortiOS ?interface=<name>&time_period=hour|day|week (+ vdom if set)
  const r1 = await tryQuery('traffic_history', {
    ...(vdomQuery || {}),
    interface: interfaceName,
    time_period: fortiTimePeriod,
  });
  if (r1.pts.length > 0) return r1.pts;

  // Attempt 2: global (without vdom query parameter) when vdom was passed
  if (vdom) {
    const r2 = await tryQuery('traffic_history_global', {
      interface: interfaceName,
      time_period: fortiTimePeriod,
    });
    if (r2.pts.length > 0) return r2.pts;
  }

  // Attempt 3: alternate time_period syntax (1-hour / 24-hours / 7-days) if rejected or empty
  const r3 = await tryQuery('traffic_history_alt', {
    ...(vdomQuery || {}),
    interface: interfaceName,
    time_period: altTimePeriod,
  });
  if (r3.pts.length > 0) return r3.pts;

  // Attempt 4: interface_name param on builds requiring interface_name when param rejected
  if (!r1.ok && (r1.httpCode === 400 || r1.httpCode === 404)) {
    const r4 = await tryQuery('traffic_history_ifname', {
      ...(vdomQuery || {}),
      interface_name: interfaceName,
      time_period: fortiTimePeriod,
    });
    if (r4.pts.length > 0) return r4.pts;
  }

  return [];
}

// ============================================================================
// Core Collector (Live + FortiGate-Native Window Telemetry)
// ============================================================================

export async function collectFortigateMonitorSnapshot(params: {
  connectorId: string;
  vdom?: string;
  window?: FortigateMonitorWindow;
  allowShortCache?: boolean;
  rateGuardMeta?: {
    limit: number;
    remaining: number;
    windowSeconds: number;
  };
}): Promise<FortigateMonitorSnapshot> {
  const connectorId = String(params.connectorId || '').trim();
  const vdom = String(params.vdom || '').trim();
  const windowMode = normalizeMonitorWindow(params.window);

  if (!connectorId) {
    throw new Error('Please select a FortiGate API connector.');
  }

  const flightKey = `${connectorId}|${vdom || 'default'}|${windowMode}`;
  if (params.allowShortCache) {
    const cached = SHORT_LIVE_SNAPSHOT_CACHE.get(flightKey);
    if (cached && Date.now() - cached.cachedAt < SHORT_LIVE_SNAPSHOT_TTL_MS) {
      return {
        ...cached.snapshot,
        rateGuard: params.rateGuardMeta
          ? { ...params.rateGuardMeta, coalesced: true }
          : cached.snapshot.rateGuard,
      };
    }
  }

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
    const observedHttpDatesMs: number[] = [];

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
        if (resp.responseDateMs) observedHttpDatesMs.push(resp.responseDateMs);
        let usedPath = path;

        if (!resp.ok && fallbackPath && (resp.httpCode === 404 || resp.httpCode === 400)) {
          const retryQuery =
            fallbackPath === path && query && Object.keys(query).length > 0
              ? vdomQuery
              : Object.keys(mergedQuery).length > 0
              ? mergedQuery
              : undefined;
          const fb = await invokeExternalApiConnector<T>(connector.id, {
            relativePath: fallbackPath,
            method: 'GET',
            query: retryQuery,
          });
          if (fb.responseDateMs) observedHttpDatesMs.push(fb.responseDateMs);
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

    const callFgPaginated = async (
      moduleName: string,
      path: string,
      extraQuery?: Record<string, string>,
      fallbackPath?: string
    ): Promise<{ ok: boolean; data: any; httpCode: number | null; error?: string; latencyMs: number }> => {
      const res = await fetchPaginatedFortiMonitorRows({
        connectorId: connector.id,
        path,
        fallbackPath,
        vdomQuery,
        extraQuery,
        pageSize: 500,
        maxPages: 12,
        onHttpDateMs: (ms) => observedHttpDatesMs.push(ms),
      });
      diagnostics.push({
        module: moduleName,
        endpoint: res.usedPath,
        ok: res.ok,
        httpCode: res.httpCode,
        latencyMs: res.latencyMs,
        recordCount: res.ok ? res.rows.length : 0,
        ...(res.error && !res.ok ? { error: res.error } : {}),
      });
      return {
        ok: res.ok,
        data: res.data,
        httpCode: res.httpCode,
        error: res.error,
        latencyMs: res.latencyMs,
      };
    };

    const fetchFirewallAuthAdaptive = async () => {
      const primary = await callFgPaginated(
        'firewall_auth',
        '/api/v2/monitor/user/firewall/select',
        { include_fsso: 'true', include_wad: 'true' },
        '/api/v2/monitor/user/firewall/select'
      );
      if (primary.ok && extractResultsAny(primary.data).length > 0) return primary;
      if (primary.ok) {
        const bare = await callFgPaginated(
          'firewall_auth',
          '/api/v2/monitor/user/firewall/select',
          undefined,
          '/api/v2/monitor/user/firewall'
        );
        if (bare.ok && extractResultsAny(bare.data).length > 0) return bare;
        return primary;
      }
      return callFgPaginated('firewall_auth', '/api/v2/monitor/user/firewall');
    };

    const cacheKey = `${connector.id}|${vdom || 'default'}`;
    const cachedStatic = STATIC_MONITOR_CACHE.get(cacheKey);
    const useCachedStatic = Boolean(cachedStatic && Date.now() - cachedStatic.cachedAt < STATIC_MONITOR_TTL_MS);

    const resourceUsageQuery =
      windowMode === 'live'
        ? undefined
        : { interval: windowMode === '1h' ? '1-hour' : '24-hour' };

    // Parallel monitor telemetry queries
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
      callFg(
        'resource_usage',
        '/api/v2/monitor/system/resource/usage',
        resourceUsageQuery,
        resourceUsageQuery ? '/api/v2/monitor/system/resource/usage' : undefined
      ),
      fetchFirewallAuthAdaptive(),
      callFgPaginated('fsso', '/api/v2/monitor/user/fsso', undefined, '/api/v2/monitor/user/fsso/select'),
      callFgPaginated('ssl_vpn', '/api/v2/monitor/vpn/ssl', undefined, '/api/v2/monitor/vpn/ssl/select'),
      callFgPaginated('ipsec_vpn', '/api/v2/monitor/vpn/ipsec', undefined, '/api/v2/monitor/vpn/ipsec/select'),
      callFgPaginated('devices', '/api/v2/monitor/user/device/query', undefined, '/api/v2/monitor/user/detected-device/select'),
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
            callFg('routes_ipv4', '/api/v2/monitor/router/ipv4'),
            invokeExternalApiConnector<any>(connector.id, {
              relativePath: '/api/v2/monitor/web-ui/state',
              method: 'GET',
            }).catch(() => null),
            invokeExternalApiConnector<any>(connector.id, {
              relativePath: '/api/v2/monitor/system/time',
              method: 'GET',
            }).catch(() => null),
            invokeExternalApiConnector<any>(connector.id, {
              relativePath: '/api/v2/cmdb/system/global',
              method: 'GET',
            }).catch(() => null),
          ]),
    ]);

    let sysStatusData: any = cachedStatic?.sysStatusData || {};
    let availableVdoms: string[] = cachedStatic?.availableVdoms || [];
    let cmdbInterfaces = cachedStatic?.cmdbInterfaces || new Map<string, CmdbInterfaceMeta>();
    let sdwanMemberInterfaces = cachedStatic?.sdwanMemberInterfaces || new Set<string>();
    let defaultRouteInterfaces = cachedStatic?.defaultRouteInterfaces || new Set<string>();
    let webUiStateData: any = null;
    let sysTimeData: any = null;
    let globalCmdbData: any = null;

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
      const [sysStatR, vdomR, cmdbIfR, cmdbSdwanR, ipv4RoutesR, webUiStateR, sysTimeR, globalCmdbR] = staticFetchRes;
      if (webUiStateR?.responseDateMs) observedHttpDatesMs.push(webUiStateR.responseDateMs);
      if (sysTimeR?.responseDateMs) observedHttpDatesMs.push(sysTimeR.responseDateMs);
      webUiStateData = webUiStateR?.ok ? webUiStateR.data : null;
      sysTimeData = sysTimeR?.ok ? sysTimeR.data : null;
      globalCmdbData = globalCmdbR?.ok ? globalCmdbR.data : null;
      sysStatusData = sysStatR?.ok ? sysStatR.data || {} : {};
      availableVdoms = vdomR?.ok
        ? extractResultsAny(vdomR.data).map((v: any) => String(v?.name || '').trim()).filter(Boolean)
        : [];
      defaultRouteInterfaces = new Set<string>();
      if (ipv4RoutesR?.ok) {
        for (const rt of extractResultsAny(ipv4RoutesR.data)) {
          const dstNet = String(rt?.ip_mask || rt?.dst || '').trim();
          const rtIf = extractScalarName(rt?.interface ?? rt?.device);
          if (
            rtIf &&
            (dstNet === '0.0.0.0/0' || dstNet === '0.0.0.0 0.0.0.0' || rt?.is_default === true)
          ) {
            defaultRouteInterfaces.add(rtIf.toLowerCase());
          }
        }
      }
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
          role: parseInterfaceRole(n, roleRaw, typeRaw, new Set(), defaultRouteInterfaces),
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
      const initialCalibration = calibrateFortiClock({
        responseDatesMs: observedHttpDatesMs,
        webUiStateData,
        sysTimeData,
        globalCmdbData,
      });
      if (sysStatR?.ok || cmdbInterfaces.size > 0 || defaultRouteInterfaces.size > 0) {
        STATIC_MONITOR_CACHE.set(cacheKey, {
          cachedAt: Date.now(),
          sysStatusData,
          availableVdoms,
          cmdbInterfaces,
          sdwanMemberInterfaces,
          defaultRouteInterfaces,
          clockCalibration: initialCalibration,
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

    const prelimClockCal = calibrateFortiClock({
      baseCalibration: useCachedStatic && cachedStatic ? cachedStatic.clockCalibration : null,
      responseDatesMs: observedHttpDatesMs,
      webUiStateData,
      sysTimeData,
      globalCmdbData,
    });
    const nowMs = Date.now();
    const fgNowPrelimMs = getEffectiveFgNowMs(prelimClockCal);
    const collectedAt = new Date(nowMs).toISOString();
    const windowMsMap: Record<Exclude<FortigateMonitorWindow, 'live'>, number> = {
      '1h': 3600 * 1000,
      '24h': 24 * 3600 * 1000,
      '7d': 7 * 86400 * 1000,
    };
    const logCutoffMs = windowMode !== 'live' ? fgNowPrelimMs - windowMsMap[windowMode] : 0;

    // Fetch FortiView historical analytics (Top Sources, Websites, Applications) + multi-page windowed logs when windowMode !== 'live'
    const fetchFortiViewAdaptive = async (reportBy: 'source' | 'website' | 'application'): Promise<any[]> => {
      if (windowMode === 'live') return [];
      const endSec = Math.floor(fgNowPrelimMs / 1000);
      const startSec = Math.floor(logCutoffMs / 1000);
      const fvPeriod = windowMode === '1h' ? '1-hour' : windowMode === '24h' ? '24-hours' : '7-days';
      let r = await callFg(
        `fortiview_${reportBy}`,
        '/api/v2/monitor/fortiview/statistics',
        {
          realtime: 'false',
          report_by: reportBy,
          start: String(startSec),
          end: String(endSec),
          sort_by: 'bytes',
          count: '60',
        }
      );
      let rows = r.ok ? extractResultsAny(r.data) : [];
      if (rows.length === 0 && (!r.ok || r.httpCode === 400)) {
        r = await callFg(`fortiview_${reportBy}_tp`, '/api/v2/monitor/fortiview/statistics', {
          realtime: 'false',
          report_by: reportBy,
          time_period: fvPeriod,
          sort_by: 'bytes',
          count: '60',
        });
        rows = r.ok ? extractResultsAny(r.data) : [];
      }
      return rows;
    };

    const logStores: Array<'disk' | 'memory' | 'fortianalyzer'> = ['disk', 'memory', 'fortianalyzer'];
    let activeStore: 'disk' | 'memory' | 'fortianalyzer' = 'disk';
    let webfilterRows: any[] = [];
    let dnsLogRows: any[] = [];
    let appCtrlLogRows: any[] = [];
    let forwardLogRows: any[] = [];

    const queryLogsSinglePage = async (
      moduleName: string,
      store: 'disk' | 'memory' | 'fortianalyzer',
      catPath: string,
      rowsPerPage: number,
      startOffset?: number
    ) => {
      const primary = `/api/v2/log/${store}/${catPath}`;
      const baseQ: Record<string, string> = {
        rows: String(rowsPerPage),
        ...(startOffset && startOffset > 1 ? { start: String(startOffset) } : {}),
      };
      let r = await callFg(moduleName, primary, baseQ, `${primary}/select`);
      if (!r.ok && (r.httpCode === 400 || r.httpCode === 404)) {
        r = await callFg(`${moduleName}_sys`, `${primary}/system`, baseQ);
      }
      if (!r.ok && r.httpCode === 400) {
        r = await callFg(`${moduleName}_cnt`, primary, { count: String(Math.min(500, rowsPerPage)) });
      }
      return r;
    };

    const queryLogsWindowed = async (
      moduleName: string,
      store: 'disk' | 'memory' | 'fortianalyzer',
      catPath: string,
      maxPages: number
    ): Promise<{ ok: boolean; httpCode: number | null; rows: any[] }> => {
      if (windowMode === 'live') {
        const res = await queryLogsSinglePage(moduleName, store, catPath, 250);
        return { ok: res.ok, httpCode: res.httpCode, rows: res.ok ? extractResultsAny(res.data) : [] };
      }

      const pageSize = 1000;
      const allRows: any[] = [];
      let lastOk = false;
      let lastCode: number | null = null;

      for (let page = 0; page < maxPages; page++) {
        const startIdx = page === 0 ? 1 : page * pageSize + 1;
        const pageMod = page === 0 ? moduleName : `${moduleName}_p${page + 1}`;
        const res = await queryLogsSinglePage(pageMod, store, catPath, pageSize, startIdx);
        lastOk = res.ok;
        lastCode = res.httpCode;
        if (!res.ok) break;
        const batch = extractResultsAny(res.data);
        if (batch.length === 0) break;
        allRows.push(...batch);

        // Stop paginating once we've reached timestamps older than the requested window or got a partial page
        let reachedCutoff = false;
        for (const r of batch) {
          const tsMs = parseFortiTimestampMs(r);
          if (tsMs !== null && tsMs < logCutoffMs) {
            reachedCutoff = true;
            break;
          }
        }
        if (reachedCutoff || batch.length < Math.min(400, pageSize)) break;
      }

      return { ok: lastOk || allRows.length > 0, httpCode: lastCode, rows: allRows };
    };

    const maxLogPages = windowMode === 'live' ? 1 : windowMode === '1h' ? 2 : 3;
    let foundFwdStore = false;
    for (const store of logStores) {
      const fwdProbe = await queryLogsWindowed('traffic_logs', store, 'traffic/forward', maxLogPages);
      if (fwdProbe.ok) {
        activeStore = store;
        forwardLogRows = fwdProbe.rows;
        if (forwardLogRows.length > 0) {
          foundFwdStore = true;
          break;
        }
      } else if (fwdProbe.httpCode === 401 || fwdProbe.httpCode === 403) {
        break;
      }
    }

    const altStore: 'disk' | 'memory' = activeStore === 'disk' ? 'memory' : 'disk';
    const [wfPrimary, dnsPrimary, appPrimary, fvSources, fvWebsites, fvApps] = await Promise.all([
      queryLogsWindowed('webfilter_logs', activeStore, 'utm/webfilter', maxLogPages),
      queryLogsWindowed('dns_logs', activeStore, 'utm/dns', maxLogPages),
      queryLogsWindowed('app_ctrl_logs', activeStore, 'utm/app-ctrl', windowMode === 'live' ? 1 : 2),
      fetchFortiViewAdaptive('source'),
      fetchFortiViewAdaptive('website'),
      fetchFortiViewAdaptive('application'),
    ]);
    if (wfPrimary.ok) webfilterRows = wfPrimary.rows;
    if (dnsPrimary.ok) dnsLogRows = dnsPrimary.rows;
    if (appPrimary.ok) appCtrlLogRows = appPrimary.rows;

    // If WebFilter or DNS returned 0 rows on the primary store, also probe the alternate local store (disk<->memory)
    if (webfilterRows.length === 0 || dnsLogRows.length === 0) {
      const [wfAlt, dnsAlt] = await Promise.all([
        webfilterRows.length === 0 && (wfPrimary.ok || wfPrimary.httpCode === 404)
          ? queryLogsWindowed('webfilter_logs_alt', altStore, 'utm/webfilter', maxLogPages)
          : Promise.resolve(null),
        dnsLogRows.length === 0 && (dnsPrimary.ok || dnsPrimary.httpCode === 404)
          ? queryLogsWindowed('dns_logs_alt', altStore, 'utm/dns', maxLogPages)
          : Promise.resolve(null),
      ]);
      if (wfAlt?.ok && wfAlt.rows.length > 0) webfilterRows = wfAlt.rows;
      if (dnsAlt?.ok && dnsAlt.rows.length > 0) dnsLogRows = dnsAlt.rows;
    }
    if (!foundFwdStore && forwardLogRows.length === 0 && activeStore !== 'memory') {
      const fwdMem = await queryLogsWindowed('traffic_logs_alt', 'memory', 'traffic/forward', maxLogPages);
      if (fwdMem.ok) {
        forwardLogRows = fwdMem.rows;
        if (forwardLogRows.length > 0) activeStore = 'memory';
      }
    }

    const totalRawLogsScanned =
      forwardLogRows.length + webfilterRows.length + dnsLogRows.length + appCtrlLogRows.length;

    const isLogRowInWindow = (row: any): boolean => {
      if (logCutoffMs <= 0) return true;
      const ms = parseFortiTimestampMs(row);
      return ms === null || ms >= logCutoffMs;
    };
    webfilterRows = webfilterRows.filter(isLogRowInWindow);
    dnsLogRows = dnsLogRows.filter(isLogRowInWindow);
    appCtrlLogRows = appCtrlLogRows.filter(isLogRowInWindow);
    forwardLogRows = forwardLogRows.filter(isLogRowInWindow);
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
      const role = parseInterfaceRole(ifName, meta?.role || '', typeRaw, sdwanMemberInterfaces, defaultRouteInterfaces);
      const isWan = role === 'wan';
      const linkVal = row?.link;
      const linkUp =
        typeof linkVal === 'boolean'
          ? linkVal
          : typeof linkVal === 'number'
          ? linkVal > 0
          : String(row?.status || '').toLowerCase() === 'up';
      const statsObj = row?.statistics && typeof row.statistics === 'object' ? row.statistics : null;
      const txBytes = toNum(row?.tx_bytes ?? row?.sent_bytes ?? statsObj?.tx_bytes, 0);
      const rxBytes = toNum(row?.rx_bytes ?? row?.rcvd_bytes ?? statsObj?.rx_bytes, 0);
      const txPackets = toNum(row?.tx_packets ?? statsObj?.tx_packets, 0);
      const rxPackets = toNum(row?.rx_packets ?? statsObj?.rx_packets, 0);
      const txErrors = toNum(row?.tx_errors ?? statsObj?.tx_errors, 0);
      const rxErrors = toNum(row?.rx_errors ?? statsObj?.rx_errors, 0);
      const speedRaw = toNullableNum(row?.speed);
      const ipRaw = String(row?.ip || meta?.ip || '').split(/\s+/)[0]?.trim() || '';
      const delta = computeDeltaRate(
        PREV_IFACE_COUNTERS,
        `${connector.id}|${resolvedVdom}|${ifName.toLowerCase()}`,
        txBytes,
        rxBytes,
        nowMs
      );
      const directTxBps = toNullableNum(row?.tx_bps ?? row?.tx_rate ?? statsObj?.tx_bps);
      const directRxBps = toNullableNum(row?.rx_bps ?? row?.rx_rate ?? statsObj?.rx_bps);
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
        txBps: delta.txBps !== null ? delta.txBps : directTxBps,
        rxBps: delta.rxBps !== null ? delta.rxBps : directRxBps,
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

    const explicitWanLinks = parsedInterfaces.filter((i) => i.isWan);
    // Fallback if firewall has no CMDB role='wan', no SD-WAN, and no default route permission (e.g. port1/port2):
    // use active non-VPN/non-loopback physical/VLAN interfaces with traffic so WAN chart still captures real traffic
    const effectiveWanLinks =
      explicitWanLinks.length > 0
        ? explicitWanLinks
        : parsedInterfaces
            .filter(
              (i) =>
                i.linkUp &&
                i.role !== 'vpn' &&
                !/^(?:lo|loopback|naf|modem|fortilink|vsys|root)/i.test(i.name) &&
                i.totalBytes > 0
            )
            .slice(0, 2);
    let totalWanTxBps: number | null = null;
    let totalWanRxBps: number | null = null;
    let hasRate = false;
    let sumTxBps = 0;
    let sumRxBps = 0;
    let totalWanTxBytes = 0;
    let totalWanRxBytes = 0;
    for (const w of effectiveWanLinks) {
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

    // Query FortiGate native traffic-history/interface when a FortiOS historical window (1h / 24h / 7d) is selected
    let trafficHistory: FortigateMonitorTrafficHistoryPoint[] = [];
    let trafficHistorySource: 'fortios_interface_history' | 'fortios_traffic_logs' | 'none' = 'none';
    if (windowMode !== 'live') {
      const bucketStepMs = windowMode === '1h' ? 10_000 : windowMode === '24h' ? 60_000 : 300_000;
      const primaryTargets = (
        effectiveWanLinks.length > 0
          ? effectiveWanLinks
          : parsedInterfaces.filter((i) => i.role !== 'vpn' && i.linkUp)
      ).slice(0, 4);

      const aggregateIfaceSeries = (seriesList: FortigateMonitorTrafficHistoryPoint[][]) => {
        const bucketMap = new Map<number, { txBps: number; rxBps: number; hasTx: boolean; hasRx: boolean }>();
        for (const series of seriesList) {
          for (const pt of series) {
            const ms = Date.parse(pt.timestamp);
            if (!Number.isFinite(ms)) continue;
            const bucket = Math.round(ms / bucketStepMs) * bucketStepMs;
            const entry = bucketMap.get(bucket) || { txBps: 0, rxBps: 0, hasTx: false, hasRx: false };
            if (pt.txBps !== null) {
              entry.txBps += pt.txBps;
              entry.hasTx = true;
            }
            if (pt.rxBps !== null) {
              entry.rxBps += pt.rxBps;
              entry.hasRx = true;
            }
            bucketMap.set(bucket, entry);
          }
        }
        const sortedBuckets = Array.from(bucketMap.entries())
          .sort((a, b) => a[0] - b[0])
          .map<FortigateMonitorTrafficHistoryPoint>(([tsMs, val]) => ({
            timestamp: new Date(tsMs).toISOString(),
            txBps: val.hasTx ? Math.round(val.txBps) : null,
            rxBps: val.hasRx ? Math.round(val.rxBps) : null,
          }));
        if (sortedBuckets.length > 180) {
          const step = Math.ceil(sortedBuckets.length / 180);
          return sortedBuckets.filter((_, idx) => idx % step === 0 || idx === sortedBuckets.length - 1);
        }
        return sortedBuckets;
      };

      if (primaryTargets.length > 0) {
        const perIfaceSeries = await Promise.all(
          primaryTargets.map((iface) =>
            fetchInterfaceTrafficHistoryAdaptive({
              connectorId: connector.id,
              interfaceName: iface.name,
              vdom: resolvedVdom,
              windowMode,
              diagnostics,
            })
          )
        );
        trafficHistory = aggregateIfaceSeries(perIfaceSeries);
      }

      // If WAN targets had monitor-bandwidth disabled (0 points), probe top active non-loopback interfaces (e.g. internal/LAN/SD-WAN member)
      if (trafficHistory.length === 0) {
        const triedSet = new Set(primaryTargets.map((t) => t.name.toLowerCase()));
        const secondaryTargets = parsedInterfaces
          .filter(
            (i) =>
              i.linkUp &&
              !triedSet.has(i.name.toLowerCase()) &&
              i.role !== 'vpn' &&
              !/^(?:lo|loopback|naf|modem|vsys|root)/i.test(i.name) &&
              i.totalBytes > 0
          )
          .slice(0, 3);
        if (secondaryTargets.length > 0) {
          const secSeries = await Promise.all(
            secondaryTargets.map((iface) =>
              fetchInterfaceTrafficHistoryAdaptive({
                connectorId: connector.id,
                interfaceName: iface.name,
                vdom: resolvedVdom,
                windowMode,
                diagnostics,
              })
            )
          );
          trafficHistory = aggregateIfaceSeries(secSeries);
        }
      }

      if (trafficHistory.length > 0) {
        trafficHistorySource = 'fortios_interface_history';
      } else if (forwardLogRows.length > 0) {
        // Fallback when set monitor-bandwidth enable is off: aggregate authentic timestamped forward traffic logs
        const logBucketStepMs = windowMode === '1h' ? 60_000 : windowMode === '24h' ? 600_000 : 3_600_000;
        const logBucketMap = new Map<number, { txBytes: number; rxBytes: number }>();
        for (const f of forwardLogRows) {
          const tsMs = parseFortiTimestampMs(f);
          if (tsMs === null || tsMs < logCutoffMs) continue;
          const { txBytes, rxBytes } = extractSessionBytes(f);
          if (txBytes <= 0 && rxBytes <= 0) continue;
          const bKey = Math.round(tsMs / logBucketStepMs) * logBucketStepMs;
          const cur = logBucketMap.get(bKey) || { txBytes: 0, rxBytes: 0 };
          cur.txBytes += txBytes;
          cur.rxBytes += rxBytes;
          logBucketMap.set(bKey, cur);
        }
        if (logBucketMap.size > 0) {
          const stepSec = logBucketStepMs / 1000;
          const logSeries = Array.from(logBucketMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map<FortigateMonitorTrafficHistoryPoint>(([tsMs, val]) => ({
              timestamp: new Date(tsMs).toISOString(),
              txBps: Math.round((val.txBytes * 8) / stepSec),
              rxBps: Math.round((val.rxBytes * 8) / stepSec),
            }));
          trafficHistory =
            logSeries.length > 180
              ? logSeries.filter((_, idx) => idx % Math.ceil(logSeries.length / 180) === 0 || idx === logSeries.length - 1)
              : logSeries;
          trafficHistorySource = 'fortios_traffic_logs';
        }
      }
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

    // Finalize FortiGate clock & TZ calibration using log rows retrieved above
    const clockCalibration = calibrateFortiClock({
      baseCalibration: prelimClockCal,
      responseDatesMs: observedHttpDatesMs,
      webUiStateData,
      sysTimeData,
      globalCmdbData,
      logRows: [...forwardLogRows, ...webfilterRows, ...dnsLogRows, ...appCtrlLogRows],
    });
    const staticMonitorEntry = STATIC_MONITOR_CACHE.get(cacheKey);
    if (staticMonitorEntry) staticMonitorEntry.clockCalibration = clockCalibration;
    const fgNowMs = getEffectiveFgNowMs(clockCalibration);

    // Parse Authenticated Users (Firewall Auth + FSSO)
    const rawFwAuth = fwAuthRes.ok ? extractResultsAny(fwAuthRes.data).map((r) => ({ ...r, _src: 'firewall' })) : [];
    const rawFsso = fssoRes.ok
      ? extractResultsAny(fssoRes.data)
          .filter((r) => !isFssoCollectorStatusRow(r))
          .map((r) => ({ ...r, _src: 'fsso' }))
      : [];
    const authUserMap = new Map<string, FortigateMonitorAuthUser>();

    for (const row of [...rawFwAuth, ...rawFsso]) {
      const ipAddress = String(row?.ipaddr || row?.ip || '').trim();
      const username = extractScalarName(row?.username ?? row?.user_name ?? row?.user) || ipAddress || 'unknown';
      const userKey = normalizeShortUser(username).toLowerCase() || ipAddress;
      const dev = ipAddress ? deviceByIp.get(ipAddress) : undefined;
      const txBytes = toNum(row?.sentbyte ?? row?.sent_bytes ?? row?.tx_bytes, 0);
      const rxBytes = toNum(row?.rcvdbyte ?? row?.rcvd_bytes ?? row?.rx_bytes, 0);
      const method = String(row?.method || row?.auth_type || (row._src === 'fsso' ? 'FSSO' : 'Firewall Auth')).trim();
      const groups = extractAllFortiGroups(row);
      const rowDuration = resolveFortiDurationSec({
        durationCandidates: [
          row?.duration,
          row?.duration_sec,
          row?.online_time,
          row?.age,
          row?.session_duration,
          row?.conn_duration,
          row?.uptime,
          row?.elapsed,
        ],
        timestampCandidates: [
          row?.start_time,
          row?.login_time,
          row?.['login-time'],
          row?.last_login_timestamp,
          row?.logon_time,
          row?.create_time,
          row?.auth_time,
          row?.last_auth_time,
          row?.last_login,
          row?.last_login_time,
        ],
        referenceNowMs: fgNowMs,
        tzOffsetMinutes: clockCalibration.tzOffsetMinutes,
        uptimeSec: clockCalibration.uptimeSec,
      });
      const rowExpiry = toNullableNum(row?.expiry ?? row?.expire ?? row?.expiry_sec);

      const existingAuth = authUserMap.get(userKey);
      if (existingAuth) {
        const sameIpAlreadyTracked = Boolean(ipAddress && existingAuth.allIps.includes(ipAddress));
        if (ipAddress && !sameIpAlreadyTracked) existingAuth.allIps.push(ipAddress);
        for (const g of groups) {
          if (!existingAuth.groups.includes(g)) existingAuth.groups.push(g);
        }
        if (sameIpAlreadyTracked) {
          existingAuth.txBytes = Math.max(existingAuth.txBytes, txBytes);
          existingAuth.rxBytes = Math.max(existingAuth.rxBytes, rxBytes);
        } else {
          existingAuth.txBytes += txBytes;
          existingAuth.rxBytes += rxBytes;
        }
        existingAuth.totalBytes = existingAuth.txBytes + existingAuth.rxBytes;
        if (rowDuration !== null && (existingAuth.durationSec === null || rowDuration > existingAuth.durationSec)) {
          existingAuth.durationSec = rowDuration;
        }
        if (rowExpiry !== null && (existingAuth.expirySec === null || rowExpiry > existingAuth.expirySec)) {
          existingAuth.expirySec = rowExpiry;
        }
        if (!existingAuth.hostname && dev?.hostname) existingAuth.hostname = dev.hostname;
        if (existingAuth.id === undefined || existingAuth.id === null) {
          existingAuth.id = row?.id ?? null;
        }
        if (!existingAuth.vdom && row?.vdom) {
          existingAuth.vdom = String(row.vdom).trim();
        }
      } else {
        authUserMap.set(userKey, {
          id: row?.id ?? null,
          vdom: String(row?.vdom || resolvedVdom || 'root').trim(),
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
          durationSec: rowDuration,
          expirySec: rowExpiry,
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
        const sslGroups = extractAllFortiGroups({ ...row, ...sub });
        vpnUsers.push({
          key: normalizeShortUser(cleanName).toLowerCase() || dKey,
          username: cleanName,
          vpnType: isWeb ? 'ssl_vpn_web' : 'ssl_vpn_tunnel',
          tunnelName: isWeb ? 'SSL-VPN Web' : 'SSL-VPN Tunnel',
          userGroup: sslGroups.join(', '),
          assignedTunnelIp: aip || '-',
          remotePublicIp: remIp || '-',
          remotePort: toNullableNum(sub?.port ?? row?.port),
          twoFactorAuth: row?.two_factor_auth !== undefined ? Boolean(row.two_factor_auth) : null,
          status: 'up',
          durationSec: resolveFortiDurationSec({
            durationCandidates: [
              sub?.duration,
              row?.duration,
              sub?.duration_sec,
              row?.duration_sec,
              sub?.uptime,
              row?.uptime,
              sub?.elapsed,
              row?.elapsed,
            ],
            timestampCandidates: [
              sub?.last_login_timestamp,
              row?.last_login_timestamp,
              sub?.login_timestamp,
              row?.login_timestamp,
              sub?.last_login,
              row?.last_login,
              sub?.start_time,
              row?.start_time,
              sub?.create_time,
              row?.create_time,
              sub?.login_time,
              row?.login_time,
              sub?.last_login_time,
              row?.last_login_time,
            ],
            referenceNowMs: fgNowMs,
            tzOffsetMinutes: clockCalibration.tzOffsetMinutes,
            uptimeSec: clockCalibration.uptimeSec,
          }),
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
      const ipsecGroups = extractAllFortiGroups(row);
      const firstP2Creation = proxyList[0]?.creation_time;
      vpnUsers.push({
        key: normalizeShortUser(cleanName).toLowerCase() || dKey,
        username: cleanName,
        vpnType: isDialup ? 'ipsec_dialup' : 'ipsec_tunnel',
        tunnelName: tName,
        userGroup: ipsecGroups.join(', '),
        assignedTunnelIp: dialupIp || '-',
        remotePublicIp: rgwy || '-',
        remotePort: toNullableNum(row?.rport),
        twoFactorAuth: null,
        status: statusStr || 'up',
        durationSec: resolveFortiDurationSec({
          durationCandidates: [
            row?.duration,
            row?.uptime,
            row?.up_time,
            row?.tun_uptime,
            row?.elapsed,
            row?.creation_time,
            firstP2Creation,
          ],
          timestampCandidates: [
            row?.established,
            row?.start_time,
            row?.create_time,
            row?.last_rekey_time,
          ],
          referenceNowMs: fgNowMs,
          tzOffsetMinutes: clockCalibration.tzOffsetMinutes,
          uptimeSec: clockCalibration.uptimeSec,
        }),
        txBytes: txB,
        rxBytes: rxB,
        totalBytes: txB + rxB,
        txBps: delta.txBps,
        rxBps: delta.rxBps,
      });
    }

    // Event-log fallback when monitor endpoints omit auth/VPN timestamps or durations
    const needAuthRecovery = Array.from(authUserMap.values()).some((a) => a.durationSec === null || a.durationSec === 0);
    const needVpnRecovery = vpnUsers.some((v) => v.durationSec === null || v.durationSec === 0);
    if (needAuthRecovery || needVpnRecovery) {
      const recovered = await recoverFortiEventStartTimes({
        connectorId: connector.id,
        vdom: resolvedVdom,
        needAuth: needAuthRecovery,
        needVpn: needVpnRecovery,
        preferredStore: activeStore,
        tzOffsetMinutes: clockCalibration.tzOffsetMinutes,
      }).catch(() => null);
      if (recovered) {
        for (const a of authUserMap.values()) {
          if (a.durationSec === null || a.durationSec === 0) {
            const shortU = normalizeShortUser(a.username).toLowerCase();
            let startMs = shortU ? recovered.authStartsByUser.get(shortU) : undefined;
            if (startMs === undefined) {
              for (const ip of a.allIps) {
                const hit = recovered.authStartsByIp.get(ip);
                if (hit !== undefined) {
                  startMs = hit;
                  break;
                }
              }
            }
            if (startMs !== undefined) {
              const elapsed = Math.max(0, Math.floor((fgNowMs - startMs) / 1000));
              if (elapsed > 0 || a.durationSec === null) a.durationSec = elapsed;
            }
          }
        }
        for (const v of vpnUsers) {
          if (v.durationSec === null || v.durationSec === 0) {
            const shortU = normalizeShortUser(v.username).toLowerCase();
            const startMs =
              (shortU ? recovered.vpnStartsByUser.get(shortU) : undefined) ??
              (v.assignedTunnelIp !== '-' ? recovered.vpnStartsByIp.get(v.assignedTunnelIp) : undefined) ??
              (v.remotePublicIp !== '-' ? recovered.vpnStartsByIp.get(v.remotePublicIp) : undefined);
            if (startMs !== undefined) {
              const elapsed = Math.max(0, Math.floor((fgNowMs - startMs) / 1000));
              if (elapsed > 0 || v.durationSec === null) v.durationSec = elapsed;
            }
          }
        }
      }
    }

    // Build IP -> User identity index for correlating sessions & website logs back to users
    const ipToUserKey = new Map<string, string>();
    const ipToDisplayUser = new Map<string, string>();
    for (const au of authUserMap.values()) {
      for (const ip of au.allIps) {
        if (net.isIPv4(ip)) {
          ipToUserKey.set(ip, au.key);
          ipToDisplayUser.set(ip, au.username);
        }
      }
    }
    for (const vu of vpnUsers) {
      if (net.isIPv4(vu.assignedTunnelIp)) {
        ipToUserKey.set(vu.assignedTunnelIp, vu.key);
        ipToDisplayUser.set(vu.assignedTunnelIp, vu.username);
      }
    }
    for (const [dIp, dev] of deviceByIp.entries()) {
      if (net.isIPv4(dIp) && dev.username && !ipToUserKey.has(dIp)) {
        const k = normalizeShortUser(dev.username).toLowerCase();
        if (k) {
          ipToUserKey.set(dIp, k);
          ipToDisplayUser.set(dIp, dev.username);
        }
      }
    }

    // Also pre-index DNS-resolved IPs -> domain name from authentic FortiGate DNS logs
    const dnsResolvedIpToDomain = new Map<string, string>();
    for (const d of dnsLogRows) {
      const qDomain = extractDomainFromUrlOrHost(d);
      const ansIp = extractDnsResolvedIpFromRow(d);
      if (qDomain && ansIp && !dnsResolvedIpToDomain.has(ansIp)) {
        dnsResolvedIpToDomain.set(ansIp, qDomain);
      }
      const srcIp = String(d?.srcip || d?.src || '').trim();
      const uName = extractScalarName(d?.user ?? d?.unauthuser ?? d?.username);
      if (net.isIPv4(srcIp) && uName && !ipToUserKey.has(srcIp)) {
        const k = normalizeShortUser(uName).toLowerCase();
        if (k) {
          ipToUserKey.set(srcIp, k);
          ipToDisplayUser.set(srcIp, uName);
        }
      }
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
      authDurationSec: number | null;
      vpnDurationSec: number | null;
      sessionCount: number;
      sessionTxBytes: number;
      sessionRxBytes: number;
      sessionDeltaTxBps: number;
      sessionDeltaRxBps: number;
      hasSessionDelta: boolean;
      authTxBytes: number;
      authRxBytes: number;
      vpnTxBytes: number;
      vpnRxBytes: number;
      logTxBytes: number;
      logRxBytes: number;
      logSessions: number;
      fortiviewTxBytes: number;
      fortiviewRxBytes: number;
      fortiviewSessions: number;
      blockedCount: number;
      sites: Map<string, FortigateMonitorUserSiteEntry>;
      apps: Map<
        string,
        {
          name: string;
          category: string;
          sessions: number;
          bytes: number;
          destMap: Map<string, FortigateMonitorAppDestination>;
        }
      >;
      timelineBuckets: Map<number, { txBytes: number; rxBytes: number }>;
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
          authDurationSec: null,
          vpnDurationSec: null,
          sessionCount: 0,
          sessionTxBytes: 0,
          sessionRxBytes: 0,
          sessionDeltaTxBps: 0,
          sessionDeltaRxBps: 0,
          hasSessionDelta: false,
          authTxBytes: 0,
          authRxBytes: 0,
          vpnTxBytes: 0,
          vpnRxBytes: 0,
          logTxBytes: 0,
          logRxBytes: 0,
          logSessions: 0,
          fortiviewTxBytes: 0,
          fortiviewRxBytes: 0,
          fortiviewSessions: 0,
          blockedCount: 0,
          sites: new Map(),
          apps: new Map(),
          timelineBuckets: new Map(),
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
      if (au.durationSec !== null && (acc.authDurationSec === null || au.durationSec > acc.authDurationSec)) {
        acc.authDurationSec = au.durationSec;
      }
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
      if (vu.userGroup) {
        vu.userGroup
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
          .forEach((g) => acc.groups.add(g));
      }
      if (vu.durationSec !== null && (acc.vpnDurationSec === null || vu.durationSec > acc.vpnDurationSec)) {
        acc.vpnDurationSec = vu.durationSec;
      }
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
        srcIps: Set<string>;
        destMap: Map<string, FortigateMonitorAppDestination>;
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
      rxB: number,
      srcIp?: string,
      dstIp?: string,
      dstHost?: string,
      dstPort?: number | null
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
          srcIps: new Set<string>(),
          destMap: new Map(),
        };
        appMap.set(cleanApp, app);
      }
      app.sessionCount += 1;
      app.txBytes += txB;
      app.rxBytes += rxB;
      if (userLabel) app.users.add(userLabel);
      if (srcIp && net.isIPv4(srcIp)) app.srcIps.add(srcIp);

      const cleanDstIp = dstIp && net.isIPv4(dstIp) ? dstIp : '';
      const cleanDstHost = String(dstHost || '').trim();
      if (cleanDstIp || cleanDstHost) {
        const destKey = `${cleanDstIp}|${cleanDstHost}|${dstPort ?? ''}`;
        const prevD = app.destMap.get(destKey) || {
          ip: cleanDstIp || '-',
          hostname: cleanDstHost,
          port: dstPort ?? null,
          sessions: 0,
          bytes: 0,
        };
        prevD.sessions += 1;
        prevD.bytes += txB + rxB;
        if (!prevD.hostname && cleanDstHost) prevD.hostname = cleanDstHost;
        app.destMap.set(destKey, prevD);
      }

      if (userKey) {
        const uAcc = userAccMap.get(userKey);
        if (uAcc) {
          let ua = uAcc.apps.get(cleanApp);
          if (!ua) {
            ua = {
              name: cleanApp,
              category: category || 'Application',
              sessions: 0,
              bytes: 0,
              destMap: new Map(),
            };
            uAcc.apps.set(cleanApp, ua);
          }
          ua.sessions += 1;
          ua.bytes += txB + rxB;
          if (cleanDstIp || cleanDstHost) {
            const destKey = `${cleanDstIp}|${cleanDstHost}|${dstPort ?? ''}`;
            const prevUD = ua.destMap.get(destKey) || {
              ip: cleanDstIp || '-',
              hostname: cleanDstHost,
              port: dstPort ?? null,
              sessions: 0,
              bytes: 0,
            };
            prevUD.sessions += 1;
            prevUD.bytes += txB + rxB;
            if (!prevUD.hostname && cleanDstHost) prevUD.hostname = cleanDstHost;
            ua.destMap.set(destKey, prevUD);
          }
        }
      }
    };

    const userBucketStepMs = windowMode === '7d' ? 3_600_000 : windowMode === '24h' ? 600_000 : 60_000;
    const recordUserTimelineBucket = (userKey: string | null, tsMs: number | null, txB: number, rxB: number) => {
      if (!userKey || tsMs === null || (txB <= 0 && rxB <= 0)) return;
      const uAcc = userAccMap.get(userKey);
      if (!uAcc) return;
      const bucket = Math.round(tsMs / userBucketStepMs) * userBucketStepMs;
      const prev = uAcc.timelineBuckets.get(bucket) || { txBytes: 0, rxBytes: 0 };
      prev.txBytes += txB;
      prev.rxBytes += rxB;
      uAcc.timelineBuckets.set(bucket, prev);
    };

    // Process live sessions (first correlate srcIp -> sUser cleanly, then aggregate traffic + monotonic deltas)
    const rawSessions = sessionsRes.ok ? extractResultsAny(sessionsRes.data) : [];
    for (const raw of rawSessions) {
      const srcIp = String(raw?.saddr || raw?.src || raw?.srcip || raw?.src_ip || raw?.source || '').trim();
      const sUser = extractScalarName(raw?.username ?? raw?.user ?? raw?.user_name ?? raw?.auth_user);
      if (net.isIPv4(srcIp) && sUser && !ipToUserKey.has(srcIp)) {
        const uk = normalizeShortUser(sUser).toLowerCase();
        if (uk) {
          ipToUserKey.set(srcIp, uk);
          ipToDisplayUser.set(srcIp, sUser);
        }
      }
    }

    for (const raw of rawSessions) {
      const srcIp = String(raw?.saddr || raw?.src || raw?.srcip || raw?.src_ip || raw?.source || '').trim();
      const dstIp = String(raw?.daddr || raw?.dst || raw?.dstip || raw?.dst_ip || raw?.dest || '').trim();
      const sUser = extractScalarName(raw?.username ?? raw?.user ?? raw?.user_name ?? raw?.auth_user);
      const mappedKey =
        (sUser ? normalizeShortUser(sUser).toLowerCase() : '') ||
        (srcIp ? ipToUserKey.get(srcIp) || '' : '') ||
        (net.isIPv4(srcIp) ? srcIp : '');
      const displayName =
        sUser ||
        (mappedKey && (userAccMap.get(mappedKey)?.username || ipToDisplayUser.get(srcIp))) ||
        srcIp;
      const { txBytes, rxBytes } = extractSessionBytes(raw);

      const sessKey = `${connector.id}|sess|${extractSessionId(raw)}`;
      const sessDelta = computeDeltaRate(PREV_SESSION_COUNTERS, sessKey, txBytes, rxBytes, nowMs);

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
        if (sessDelta.txBps !== null && sessDelta.rxBps !== null) {
          acc.hasSessionDelta = true;
          acc.sessionDeltaTxBps += sessDelta.txBps;
          acc.sessionDeltaRxBps += sessDelta.rxBps;
        }
      }

      const dstPort = toNullableNum(raw?.dport ?? raw?.dstport);
      const rawApp = extractScalarName(raw?.application ?? raw?.app ?? raw?.app_name);
      const rawSvc = extractScalarName(raw?.service);
      const wellKnown = dstPort ? WELL_KNOWN_PORT_APPS[dstPort] || '' : '';
      const appName =
        (rawApp && rawApp.toUpperCase() !== 'ALL' && rawApp.toUpperCase() !== 'IP' ? rawApp : '') ||
        (rawSvc && rawSvc.toUpperCase() !== 'ALL' && rawSvc.toUpperCase() !== 'IP' ? rawSvc : '') ||
        (wellKnown && dstPort ? `${wellKnown} (TCP/UDP ${dstPort})` : dstPort ? `TCP/UDP ${dstPort}` : '');
      const appCat = extractScalarName(raw?.appcat ?? raw?.app_category ?? raw?.category);
      const rawDomain = extractDomainFromUrlOrHost(raw);
      const dstHost =
        rawDomain ||
        (net.isIPv4(dstIp) ? dnsResolvedIpToDomain.get(dstIp) || deviceByIp.get(dstIp)?.hostname || '' : '');

      if (appName) {
        recordAppUsage(
          appName,
          appCat,
          mappedKey || null,
          displayName || srcIp,
          txBytes,
          rxBytes,
          srcIp,
          dstIp,
          dstHost,
          dstPort
        );
      }

      if (rawDomain) {
        recordSiteVisit(
          rawDomain,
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

    // Process WebFilter logs, DNS logs, App-Ctrl logs & Forward traffic logs for websites + blocks + apps + user timeline
    const recentBlocks: FortigateMonitorSecurityBlock[] = [];

    for (const w of webfilterRows) {
      const srcIp = String(w?.srcip || w?.src || '').trim();
      const dstIp = String(w?.dstip || w?.dst || '').trim();
      const uName = extractScalarName(w?.user ?? w?.unauthuser ?? w?.username);
      const uKey =
        (uName ? normalizeShortUser(uName).toLowerCase() : '') ||
        (srcIp ? ipToUserKey.get(srcIp) || '' : '') ||
        (net.isIPv4(srcIp) ? srcIp : '');
      const label = uName || (uKey && userAccMap.get(uKey)?.username) || ipToDisplayUser.get(srcIp) || srcIp || 'unknown';
      const domain = extractDomainFromUrlOrHost(w);
      const cat = String(w?.catdesc || w?.category || 'WebFilter').trim();
      const actionStr = String(w?.action || w?.utmaction || '').trim().toLowerCase();
      const isBlocked = actionStr.includes('block') || actionStr.includes('deny') || actionStr.includes('drop');
      const { txBytes, rxBytes } = extractSessionBytes(w);
      const tsMs = parseFortiTimestampMs(w);
      const ts = tsMs !== null ? new Date(tsMs).toISOString() : collectedAt;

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
          dstIp: dstIp || '-',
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
      const label = uName || (uKey && userAccMap.get(uKey)?.username) || ipToDisplayUser.get(srcIp) || srcIp || 'unknown';
      const domain = extractDomainFromUrlOrHost(d);
      const actionStr = String(d?.action || d?.utmaction || '').trim().toLowerCase();
      const isBlocked = actionStr.includes('block') || actionStr.includes('deny');
      const ts = formatFortiTimestamp(d);
      if (uKey && label) {
        const acc = ensureUserAcc(uKey, label);
        if (net.isIPv4(srcIp)) acc.ips.add(srcIp);
      }
      if (domain && !domain.endsWith('.local')) {
        recordSiteVisit(domain, String(d?.catdesc || 'DNS Query'), uKey || null, label, 0, 0, isBlocked, ts);
      }
    }

    for (const a of appCtrlLogRows) {
      const srcIp = String(a?.srcip || a?.src || '').trim();
      const dstIp = String(a?.dstip || a?.dst || '').trim();
      const dstPort = toNullableNum(a?.dstport ?? a?.dport);
      const uName = extractScalarName(a?.user ?? a?.unauthuser ?? a?.username);
      const uKey =
        (uName ? normalizeShortUser(uName).toLowerCase() : '') ||
        (srcIp ? ipToUserKey.get(srcIp) || '' : '') ||
        (net.isIPv4(srcIp) ? srcIp : '');
      const label = uName || (uKey && userAccMap.get(uKey)?.username) || ipToDisplayUser.get(srcIp) || srcIp || 'unknown';
      const domain = extractDomainFromUrlOrHost(a);
      const { txBytes, rxBytes } = extractSessionBytes(a);
      const actionStr = String(a?.action || '').toLowerCase();
      const isBlocked = actionStr.includes('block') || actionStr.includes('reset');
      const ts = formatFortiTimestamp(a);
      if (uKey && label) {
        const acc = ensureUserAcc(uKey, label);
        if (net.isIPv4(srcIp)) acc.ips.add(srcIp);
      }
      if (domain) {
        recordSiteVisit(domain, String(a?.appcat || 'App Control'), uKey || null, label, txBytes, rxBytes, isBlocked, ts);
      }
      const appName = extractScalarName(a?.app ?? a?.service);
      if (appName) {
        recordAppUsage(appName, String(a?.appcat || 'App Control'), uKey || null, label, txBytes, rxBytes, srcIp, dstIp, domain, dstPort);
      }
    }

    for (const f of forwardLogRows) {
      const srcIp = String(f?.srcip || f?.src || '').trim();
      const dstIp = String(f?.dstip || f?.dst || '').trim();
      const dstPort = toNullableNum(f?.dstport ?? f?.dport);
      const uName = extractScalarName(f?.user ?? f?.unauthuser ?? f?.username);
      const uKey =
        (uName ? normalizeShortUser(uName).toLowerCase() : '') ||
        (srcIp ? ipToUserKey.get(srcIp) || '' : '') ||
        (net.isIPv4(srcIp) ? srcIp : '');
      const label = uName || (uKey && userAccMap.get(uKey)?.username) || ipToDisplayUser.get(srcIp) || srcIp || 'unknown';
      const rawDomain = extractDomainFromUrlOrHost(f);
      const resolvedDstHost =
        rawDomain || (net.isIPv4(dstIp) ? dnsResolvedIpToDomain.get(dstIp) || deviceByIp.get(dstIp)?.hostname || '' : '');
      const { txBytes, rxBytes } = extractSessionBytes(f);
      const actionStr = String(f?.action || '').toLowerCase();
      const utmStr = String(f?.utmaction || '').toLowerCase();
      const isBlocked = actionStr === 'deny' || actionStr === 'close' || utmStr === 'block';
      const tsMs = parseFortiTimestampMs(f);
      const ts = tsMs !== null ? new Date(tsMs).toISOString() : collectedAt;

      if (uKey && label) {
        const acc = ensureUserAcc(uKey, label);
        if (net.isIPv4(srcIp)) acc.ips.add(srcIp);
        acc.logSessions += 1;
        acc.logTxBytes += txBytes;
        acc.logRxBytes += rxBytes;
        if (windowMode !== 'live') {
          recordUserTimelineBucket(uKey, tsMs, txBytes, rxBytes);
        }
      }
      if (rawDomain) {
        recordSiteVisit(
          rawDomain,
          String(f?.appcat || f?.catdesc || 'Traffic Log'),
          uKey || null,
          label,
          txBytes,
          rxBytes,
          isBlocked,
          ts
        );
      }
      const rawFwdApp = extractScalarName(f?.app ?? f?.service);
      const wkPort = dstPort ? WELL_KNOWN_PORT_APPS[dstPort] || '' : '';
      const appName =
        (rawFwdApp && rawFwdApp.toUpperCase() !== 'ALL' && rawFwdApp.toUpperCase() !== 'IP' ? rawFwdApp : '') ||
        (wkPort && dstPort ? `${wkPort} (TCP/UDP ${dstPort})` : '');
      if (appName && !websiteMap.has(appName)) {
        recordAppUsage(
          appName,
          String(f?.appcat || 'Traffic'),
          uKey || null,
          label,
          txBytes,
          rxBytes,
          srcIp,
          dstIp,
          resolvedDstHost,
          dstPort
        );
      }
      if (isBlocked && recentBlocks.length < 40) {
        recentBlocks.push({
          timestamp: ts,
          username: label,
          srcIp: srcIp || '-',
          dstIp: dstIp || '-',
          domain: rawDomain || resolvedDstHost || '-',
          policyId: toNullableNum(f?.policyid),
          action: String(f?.action || 'deny'),
          utmAction: String(f?.utmaction || '-'),
        });
      }
    }

    // Merge FortiView historical analytics (when 1h / 24h / 7d window is selected)
    let fortiviewRecordsUsed = 0;
    if (windowMode !== 'live') {
      for (const row of fvSources) {
        fortiviewRecordsUsed += 1;
        const srcIp = String(row?.source || row?.srcip || row?.ip || '').trim();
        const rawUser = extractScalarName(row?.user ?? row?.unauthuser ?? row?.username);
        const uKey =
          (rawUser && rawUser !== 'N/A' ? normalizeShortUser(rawUser).toLowerCase() : '') ||
          (srcIp && net.isIPv4(srcIp) ? ipToUserKey.get(srcIp) || srcIp : '');
        const label =
          (rawUser && rawUser !== 'N/A' ? rawUser : '') ||
          (uKey && userAccMap.get(uKey)?.username) ||
          ipToDisplayUser.get(srcIp) ||
          srcIp;
        if (!uKey || !label) continue;
        const { txBytes: fvTx, rxBytes: fvRx } = extractSessionBytes(row);
        const fvSessions = toNum(row?.sessions ?? row?.count, 0);
        const acc = ensureUserAcc(uKey, label);
        if (net.isIPv4(srcIp)) acc.ips.add(srcIp);
        if (!acc.hostname && (row?.hostname || row?.devname)) {
          acc.hostname = String(row.hostname || row.devname).trim();
        }
        acc.fortiviewTxBytes = Math.max(acc.fortiviewTxBytes, fvTx);
        acc.fortiviewRxBytes = Math.max(acc.fortiviewRxBytes, fvRx);
        acc.fortiviewSessions = Math.max(acc.fortiviewSessions, fvSessions);
      }

      for (const row of fvWebsites) {
        fortiviewRecordsUsed += 1;
        const domain =
          sanitizeDomainToken(row?.website ?? row?.domain ?? row?.hostname ?? row?.host) ||
          extractDomainFromUrlOrHost(row);
        if (!domain) continue;
        const { txBytes: fvTx, rxBytes: fvRx } = extractSessionBytes(row);
        const fvHits = Math.max(1, toNum(row?.hits ?? row?.requests ?? row?.sessions ?? row?.count, 1));
        const cat = String(row?.category ?? row?.catdesc ?? 'FortiView Web').trim();
        const usr = extractScalarName(row?.user ?? row?.srcip);
        let site = websiteMap.get(domain);
        if (!site) {
          site = {
            domain,
            category: cat,
            hits: fvHits,
            blockedCount: toNum(row?.blocked ?? row?.blocked_count, 0),
            txBytes: fvTx,
            rxBytes: fvRx,
            users: new Set<string>(usr ? [usr] : []),
            lastSeen: collectedAt,
          };
          websiteMap.set(domain, site);
        } else {
          site.hits = Math.max(site.hits, fvHits);
          site.txBytes = Math.max(site.txBytes, fvTx);
          site.rxBytes = Math.max(site.rxBytes, fvRx);
          if (usr) site.users.add(usr);
        }
      }

      for (const row of fvApps) {
        fortiviewRecordsUsed += 1;
        const appName = extractScalarName(row?.application ?? row?.app ?? row?.name);
        if (!appName || appName.toUpperCase() === 'ALL') continue;
        const { txBytes: fvTx, rxBytes: fvRx } = extractSessionBytes(row);
        const fvSess = Math.max(1, toNum(row?.sessions ?? row?.count, 1));
        const cat = String(row?.category ?? row?.appcat ?? 'FortiView App').trim();
        let app = appMap.get(appName);
        if (!app) {
          app = {
            name: appName,
            category: cat,
            sessionCount: fvSess,
            txBytes: fvTx,
            rxBytes: fvRx,
            users: new Set<string>(),
            srcIps: new Set<string>(),
            destMap: new Map(),
          };
          appMap.set(appName, app);
        } else {
          app.sessionCount = Math.max(app.sessionCount, fvSess);
          app.txBytes = Math.max(app.txBytes, fvTx);
          app.rxBytes = Math.max(app.rxBytes, fvRx);
        }
      }
    }

    // Build Final Top Users list with cumulative bytes & monotonic rate calculation
    const topUsers: FortigateMonitorTopUser[] = [];
    for (const acc of userAccMap.values()) {
      const ipsArr = Array.from(acc.ips);
      const primaryIp = ipsArr[0] || acc.vpnTunnelIp || '-';
      const txB =
        windowMode === 'live'
          ? acc.sessionTxBytes > 0
            ? acc.sessionTxBytes
            : Math.max(acc.authTxBytes, acc.vpnTxBytes)
          : Math.max(acc.fortiviewTxBytes, acc.logTxBytes, acc.sessionTxBytes, acc.authTxBytes, acc.vpnTxBytes);
      const rxB =
        windowMode === 'live'
          ? acc.sessionRxBytes > 0
            ? acc.sessionRxBytes
            : Math.max(acc.authRxBytes, acc.vpnRxBytes)
          : Math.max(acc.fortiviewRxBytes, acc.logRxBytes, acc.sessionRxBytes, acc.authRxBytes, acc.vpnRxBytes);
      const totalBytes = txB + rxB;
      const effectiveSessions =
        windowMode === 'live'
          ? acc.sessionCount
          : Math.max(acc.sessionCount, acc.fortiviewSessions, acc.logSessions);

      // Prefer auth/VPN monotonic counters if > 0; fallback to summed per-session monotonic deltas
      let userTxBps: number | null = null;
      let userRxBps: number | null = null;
      if (acc.authTxBytes + acc.vpnTxBytes > 0 || acc.authRxBytes + acc.vpnRxBytes > 0) {
        const authDelta = computeDeltaRate(
          PREV_USER_COUNTERS,
          `${connector.id}|usr|${acc.key}`,
          acc.authTxBytes + acc.vpnTxBytes,
          acc.authRxBytes + acc.vpnRxBytes,
          nowMs
        );
        if (authDelta.txBps !== null && authDelta.rxBps !== null) {
          userTxBps = authDelta.txBps;
          userRxBps = authDelta.rxBps;
        }
      }
      if ((userTxBps === null || (userTxBps === 0 && userRxBps === 0)) && acc.hasSessionDelta) {
        userTxBps = Math.round(acc.sessionDeltaTxBps);
        userRxBps = Math.round(acc.sessionDeltaRxBps);
      }

      const topSites = Array.from(acc.sites.values())
        .sort((a, b) => b.hits - a.hits || b.bytes - a.bytes)
        .slice(0, 15);
      const topApps: FortigateMonitorUserAppEntry[] = Array.from(acc.apps.values())
        .map((a) => ({
          name: a.name,
          category: a.category,
          sessions: a.sessions,
          bytes: a.bytes,
          destinations: Array.from(a.destMap.values())
            .sort((d1, d2) => d2.bytes - d1.bytes || d2.sessions - d1.sessions)
            .slice(0, 6),
        }))
        .sort((a, b) => b.bytes - a.bytes || b.sessions - a.sessions)
        .slice(0, 12);

      const activityTimeline: FortigateMonitorTrafficHistoryPoint[] =
        acc.timelineBuckets.size >= 1
          ? Array.from(acc.timelineBuckets.entries())
              .sort((a, b) => a[0] - b[0])
              .map(([tsMs, b]) => ({
                timestamp: new Date(tsMs).toISOString(),
                txBps: Math.round((b.txBytes * 8) / (userBucketStepMs / 1000)),
                rxBps: Math.round((b.rxBytes * 8) / (userBucketStepMs / 1000)),
              }))
          : [];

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
        durationSec:
          acc.vpnDurationSec !== null && acc.authDurationSec !== null
            ? Math.max(acc.vpnDurationSec, acc.authDurationSec)
            : acc.vpnDurationSec ?? acc.authDurationSec,
        authDurationSec: acc.authDurationSec,
        vpnDurationSec: acc.vpnDurationSec,
        sessionCount: effectiveSessions,
        txBytes: txB,
        rxBytes: rxB,
        totalBytes,
        txBps: userTxBps,
        rxBps: userRxBps,
        blockedCount: acc.blockedCount,
        topSites,
        topApps,
        ...(activityTimeline.length > 0 ? { activityTimeline } : {}),
      });

      // Hydrate auth user bps if matched
      const authEntry = authUserMap.get(acc.key);
      if (authEntry && userTxBps !== null) {
        authEntry.txBps = userTxBps;
        authEntry.rxBps = userRxBps;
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
        destinations: Array.from(a.destMap.values())
          .sort((d1, d2) => d2.bytes - d1.bytes || d2.sessions - d1.sessions)
          .slice(0, 8),
        srcIps: Array.from(a.srcIps).slice(0, 6),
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
      window: windowMode,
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
        totalWanCount: effectiveWanLinks.length,
        upWanCount: effectiveWanLinks.filter((w) => w.linkUp).length,
        downWanCount: effectiveWanLinks.filter((w) => !w.linkUp).length,
        totalTxBps: totalWanTxBps,
        totalRxBps: totalWanRxBps,
        totalTxBytes: totalWanTxBytes,
        totalRxBytes: totalWanRxBytes,
      },
      interfaces: parsedInterfaces.slice(0, 32),
      trafficHistory,
      trafficHistorySource,
      windowMeta: {
        requestedWindow: windowMode,
        logStoreUsed: activeStore,
        logRowsScanned: totalRawLogsScanned,
        fortiviewRecordsUsed,
        earliestDataAt: trafficHistory.length > 0 ? trafficHistory[0].timestamp : null,
        latestDataAt: trafficHistory.length > 0 ? trafficHistory[trafficHistory.length - 1].timestamp : null,
      },
      counts: {
        authenticatedUsers: authenticatedUsers.length,
        fssoUsers: authenticatedUsers.filter((u) => u.method.toLowerCase().includes('fsso')).length,
        firewallAuthUsers: authenticatedUsers.filter((u) => !u.method.toLowerCase().includes('fsso')).length,
        vpnUsers: vpnUsers.length,
        sslVpnUsers: vpnUsers.filter((v) => v.vpnType.startsWith('ssl')).length,
        ipsecVpnUsers: vpnUsers.filter((v) => v.vpnType.startsWith('ipsec')).length,
        activeSessions: rawSessions.length,
        detectedDevices: rawDevices.length,
        bannedIps: bannedIps.length,
        blockedEvents: recentBlocks.length,
      },
      authenticatedUsers: authenticatedUsers.slice(0, 2500),
      vpnUsers: vpnUsers.slice(0, 2500),
      topUsers: topUsers.slice(0, 300),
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

    SHORT_LIVE_SNAPSHOT_CACHE.set(flightKey, {
      cachedAt: Date.now(),
      snapshot,
    });

    return snapshot;
  })();

  INFLIGHT_MONITOR_RUNS.set(flightKey, runPromise);
  try {
    return await runPromise;
  } finally {
    INFLIGHT_MONITOR_RUNS.delete(flightKey);
  }
}

export async function collectFortigateInterfaceTrafficHistory(params: {
  connectorId: string;
  interfaceName: string;
  vdom?: string;
  window?: FortigateMonitorWindow;
}): Promise<{
  collectedAt: string;
  window: FortigateMonitorWindow;
  interfaceName: string;
  vdom: string;
  interfaceInfo: FortigateMonitorWanLink | null;
  trafficHistory: FortigateMonitorTrafficHistoryPoint[];
  trafficHistorySource: 'fortios_interface_history' | 'none';
  diagnostics: FortigateMonitorModuleDiagnostic[];
}> {
  const connectorId = String(params.connectorId || '').trim();
  const interfaceName = String(params.interfaceName || '').trim();
  const vdom = String(params.vdom || '').trim();
  const windowMode = normalizeMonitorWindow(params.window);

  if (!connectorId || !interfaceName) {
    throw new Error('connectorId and interfaceName are required.');
  }

  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(connectorId);
  if (!connector || !connector.enabled || connector.provider !== 'fortigate') {
    throw new Error('Selected FortiGate API connector does not exist or is disabled.');
  }

  const nowMs = Date.now();
  const collectedAt = new Date(nowMs).toISOString();
  const vdomQuery = vdom ? { vdom } : undefined;
  const diagnostics: FortigateMonitorModuleDiagnostic[] = [];

  const [ifaceMonRes, sdwanHealthRes] = await Promise.all([
    invokeExternalApiConnector<any>(connector.id, {
      relativePath: '/api/v2/monitor/system/interface',
      method: 'GET',
      query: { ...(vdomQuery || {}), interface_name: interfaceName, include_aggregate: 'true' },
    })
      .then((r) =>
        !r.ok && (r.httpCode === 400 || r.httpCode === 404)
          ? invokeExternalApiConnector<any>(connector.id, {
              relativePath: '/api/v2/monitor/system/interface',
              method: 'GET',
              query: { ...(vdomQuery || {}), include_aggregate: 'true' },
            })
          : r
      )
      .catch(() => null),
    invokeExternalApiConnector<any>(connector.id, {
      relativePath: '/api/v2/monitor/virtual-wan/health-check',
      method: 'GET',
      query: vdomQuery,
    }).catch(() => null),
  ]);

  let interfaceInfo: FortigateMonitorWanLink | null = null;
  if (ifaceMonRes?.ok && ifaceMonRes.data) {
    const rows = extractResultsAny(ifaceMonRes.data);
    const matchRow = rows.find(
      (r) => String(r?.name || r?._key || r?.id || '').trim().toLowerCase() === interfaceName.toLowerCase()
    );
    if (matchRow) {
      const statsObj = matchRow?.statistics && typeof matchRow.statistics === 'object' ? matchRow.statistics : null;
      const txBytes = toNum(matchRow?.tx_bytes ?? matchRow?.sent_bytes ?? statsObj?.tx_bytes, 0);
      const rxBytes = toNum(matchRow?.rx_bytes ?? matchRow?.rcvd_bytes ?? statsObj?.rx_bytes, 0);
      const delta = computeDeltaRate(
        PREV_IFACE_COUNTERS,
        `${connector.id}|modal|${vdom || 'root'}|${interfaceName.toLowerCase()}`,
        txBytes,
        rxBytes,
        nowMs
      );
      const linkVal = matchRow?.link;
      const linkUp =
        typeof linkVal === 'boolean'
          ? linkVal
          : typeof linkVal === 'number'
          ? linkVal > 0
          : String(matchRow?.status || '').toLowerCase() === 'up';
      const typeRaw = String(matchRow?.type || '').trim();
      const role = parseInterfaceRole(interfaceName, '', typeRaw, new Set());
      const directTxBps = toNullableNum(matchRow?.tx_bps ?? matchRow?.tx_rate ?? statsObj?.tx_bps);
      const directRxBps = toNullableNum(matchRow?.rx_bps ?? matchRow?.rx_rate ?? statsObj?.rx_bps);

      let sdwanHealth: FortigateMonitorWanLink['sdwanHealth'] = null;
      if (sdwanHealthRes?.ok && sdwanHealthRes.data?.results) {
        for (const [hcName, hcVal] of Object.entries<any>(sdwanHealthRes.data.results)) {
          const slaMap = hcVal?.sla && typeof hcVal.sla === 'object' ? hcVal.sla : hcVal;
          if (!slaMap || typeof slaMap !== 'object') continue;
          const entries = Array.isArray(slaMap)
            ? slaMap.map((x: any) => [String(x?.interface || ''), x] as [string, any])
            : Object.entries<any>(slaMap);
          for (const [ifKey, metric] of entries) {
            if (ifKey.trim().toLowerCase() === interfaceName.toLowerCase() && typeof metric === 'object') {
              const stRaw = String(metric?.status || '').trim().toLowerCase();
              sdwanHealth = {
                slaName: String(hcName),
                state: stRaw === 'up' || stRaw === 'alive' ? 'alive' : stRaw === 'down' || stRaw === 'dead' ? 'dead' : 'unknown',
                latencyMs: toNullableNum(metric?.latency),
                jitterMs: toNullableNum(metric?.jitter),
                packetLossPct: toNullableNum(metric?.packet_loss),
              };
              break;
            }
          }
          if (sdwanHealth) break;
        }
      }

      const speedRaw = toNullableNum(matchRow?.speed);
      const ipRaw = String(matchRow?.ip || '').split(/\s+/)[0]?.trim() || '';
      interfaceInfo = {
        name: interfaceName,
        alias: String(matchRow?.alias || '').trim(),
        role,
        isWan: role === 'wan',
        type: typeRaw,
        status: linkUp ? 'up' : 'down',
        linkUp,
        ip: ipRaw && ipRaw !== '0.0.0.0' ? ipRaw : '',
        speedMbps: speedRaw !== null && speedRaw > 0 ? speedRaw : null,
        txBytes,
        rxBytes,
        totalBytes: txBytes + rxBytes,
        txBps: delta.txBps !== null ? delta.txBps : directTxBps,
        rxBps: delta.rxBps !== null ? delta.rxBps : directRxBps,
        txPackets: toNum(matchRow?.tx_packets ?? statsObj?.tx_packets, 0),
        rxPackets: toNum(matchRow?.rx_packets ?? statsObj?.rx_packets, 0),
        txErrors: toNum(matchRow?.tx_errors ?? statsObj?.tx_errors, 0),
        rxErrors: toNum(matchRow?.rx_errors ?? statsObj?.rx_errors, 0),
        sdwanHealth,
      };
    }
    diagnostics.push({
      module: 'interface_live',
      endpoint: '/api/v2/monitor/system/interface',
      ok: Boolean(interfaceInfo),
      httpCode: ifaceMonRes.httpCode,
      latencyMs: ifaceMonRes.latencyMs,
      recordCount: interfaceInfo ? 1 : 0,
    });
  }

  let trafficHistory: FortigateMonitorTrafficHistoryPoint[] = [];
  let trafficHistorySource: 'fortios_interface_history' | 'none' = 'none';
  if (windowMode !== 'live') {
    trafficHistory = await fetchInterfaceTrafficHistoryAdaptive({
      connectorId: connector.id,
      interfaceName,
      vdom: vdom || '',
      windowMode,
      diagnostics,
    });
    if (trafficHistory.length > 0) trafficHistorySource = 'fortios_interface_history';
  }

  return {
    collectedAt,
    window: windowMode,
    interfaceName,
    vdom: vdom || 'root',
    interfaceInfo,
    trafficHistory,
    trafficHistorySource,
    diagnostics,
  };
}

export { listAvailableFortigateConnectors };
