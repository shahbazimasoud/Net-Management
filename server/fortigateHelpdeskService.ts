import net from 'net';
import dns from 'dns';
import {
  findUserById,
  findUserByUsername,
  getActiveDirectoryConfig,
  getExternalApiIntegrationByIdOrSlugFromDb,
  listExternalApiIntegrationsRawFromDb,
} from './db';
import { verifyPassword } from './auth';
import { authenticateLdapUser } from './ldapManager';
import { invokeExternalApiConnector, normalizeExternalApiUrlInput } from './externalApiService';
import {
  discoverDcHostsWithPdc,
  extractCnFromDn,
  getAllAttrs,
  getFirstAttr,
  ldapSearchEntries,
  openAuthenticatedLdapSession,
} from './helpdeskUserService';

export interface HelpdeskFortigateConnectorOption {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  authType: string;
  username?: string;
  verifySsl: boolean;
  lastTestStatus: 'ok' | 'error' | 'untested';
  lastTestedAt: string | null;
  tags: string[];
  description: string;
}

export interface HelpdeskFortigateModuleDiagnostic {
  module:
    | 'system'
    | 'firewall_auth'
    | 'fsso'
    | 'devices'
    | 'banned'
    | 'ssl_vpn'
    | 'ipsec_vpn'
    | 'sessions'
    | 'policies'
    | 'policy_stats'
    | 'address_objects'
    | 'traffic_logs'
    | 'auth_servers'
    | 'dns_records';
  endpoint: string;
  ok: boolean;
  httpCode: number | null;
  latencyMs: number;
  recordCount: number;
  cached?: boolean;
  error?: string;
}

export interface HelpdeskFortigateAuthRecord {
  id?: number | string | null;
  username: string;
  groups: string[];
  ipAddress: string;
  sourceInterface: string;
  method: string;
  server: string;
  durationSec: number | null;
  expirySec: number | null;
  txBytes: number;
  rxBytes: number;
  vdom: string;
}

export interface HelpdeskFortigateDetectedDevice {
  ipAddress: string;
  macAddress: string;
  hostname: string;
  osName: string;
  osVersion: string;
  hardwareVendor: string;
  hardwareType: string;
  detectedInterface: string;
  username: string;
  isOnline: boolean;
  lastSeen: string | null;
}

export interface HelpdeskFortigateVpnTunnel {
  vpnType: 'ssl_vpn_tunnel' | 'ssl_vpn_web' | 'ipsec_dialup' | 'ipsec_tunnel';
  isFortiClientLikely: boolean;
  tunnelName: string;
  username: string;
  userGroup: string;
  userGroups?: string[];
  assignedTunnelIp: string;
  remotePublicIp: string;
  remotePort: number | null;
  twoFactorAuth: boolean | null;
  status: string;
  durationSec: number | null;
  txBytes: number;
  rxBytes: number;
  phase2Selectors: Array<{
    name: string;
    status: string;
    srcSubnet: string;
    dstSubnet: string;
  }>;
}

export interface HelpdeskFortigateMatchedPolicy {
  policyId: number;
  name: string;
  vdom: string;
  action: string;
  status: string;
  srcInterfaces: string[];
  dstInterfaces: string[];
  srcAddresses: string[];
  dstAddresses: string[];
  services: string[];
  natEnabled: boolean | null;
  profiles: {
    av: string;
    webFilter: string;
    appControl: string;
    ips: string;
    sslInspection: string;
  };
  comments: string;
  matchSource: 'live' | 'historical' | 'both';
  sessionCount: number;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  historicalSessionCount: number;
  historicalTxBytes: number;
  historicalRxBytes: number;
  lastHistoricalTimestamp: string | null;
  fortigateHitCount: number | null;
  fortigateTotalBytes: number | null;
  fortigateLastUsed: string | null;
  blockedCount?: number;
}

export interface HelpdeskFortigateSessionEntry {
  sessionId: string;
  srcIp: string;
  srcPort: number | null;
  dstIp: string;
  dstPort: number | null;
  dstHostname: string;
  dstAddressLabel: string;
  protocol: string;
  protocolNumber: number | null;
  service: string;
  application: string;
  appCategory: string;
  username: string;
  srcInterface: string;
  dstInterface: string;
  policyId: number | null;
  policyName: string;
  natIp: string;
  natPort: number | null;
  isNat: boolean;
  isVpnTraffic: boolean;
  isInternalDestination: boolean;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  txPackets: number;
  rxPackets: number;
  durationSec: number | null;
  expirySec: number | null;
}

export interface HelpdeskFortigateRetainedTrafficLog {
  logId: string;
  timestamp: string;
  action: string;
  utmAction: string;
  srcIp: string;
  srcPort: number | null;
  dstIp: string;
  dstPort: number | null;
  dstHostname: string;
  dstAddressLabel: string;
  url: string;
  protocol: string;
  service: string;
  application: string;
  appCategory: string;
  username: string;
  srcInterface: string;
  dstInterface: string;
  policyId: number | null;
  policyName: string;
  isVpnTraffic: boolean;
  isInternalDestination: boolean;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  durationSec: number | null;
  logSource: 'disk' | 'memory' | 'fortianalyzer' | 'live_session';
}

export interface HelpdeskFortigateInternalPathEntry {
  destinationIp: string;
  destinationHostname: string;
  destinationAddressLabel: string;
  dnsRecords?: string[];
  recordType?: string;
  recordSource?: 'dns_log' | 'dns_db' | 'session_host' | 'cmdb' | 'vip' | 'device' | 'ptr';
  destinationPorts: number[];
  services: string[];
  applications: string[];
  protocols: string[];
  srcTunnelIp: string;
  srcInterface: string;
  dstInterface: string;
  policyIds: number[];
  policyNames: string[];
  sessionCount: number;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
  lastSeen?: string;
}

export interface HelpdeskFortigateAuthServerOption {
  name: string;
  type: 'ldap' | 'radius';
  serverHost?: string;
}

export interface HelpdeskFortigateAuthGroupOption {
  name: string;
  groupType: string;
  memberServers: string[];
}

export interface HelpdeskFortigateInspectionResult {
  collectedAt: string;
  durationMs: number;
  pollMode: 'full' | 'live_metrics';
  connector: {
    id: string;
    name: string;
    slug: string;
    baseUrl: string;
  };
  query: {
    targetIp: string;
    targetUsername: string;
    vdom: string;
  };
  resolvedIdentity: {
    primaryIp: string;
    primaryUsername: string;
    discoveredIps: string[];
    discoveredUsernames: string[];
    vpnTunnelIps: string[];
    isQuarantinedOrBanned: boolean;
    bannedDetails: Array<{ ip: string; cause: string; remainingSec: number | null }>;
  };
  firewallSystem: {
    hostname: string;
    model: string;
    serial: string;
    version: string;
    build: string;
    vdom: string;
    availableVdoms: string[];
  };
  internetAuth: {
    isAuthenticated: boolean;
    status: 'authenticated' | 'not_authenticated' | 'unavailable';
    primaryMethod: string;
    primaryGroups: string[];
    records: HelpdeskFortigateAuthRecord[];
  };
  adDirectoryProfile?: {
    queried: boolean;
    available: boolean;
    username: string;
    displayName: string;
    userPrincipalName: string;
    department: string;
    title: string;
    domainName: string;
    sourceDc: string;
    groups: Array<{ cn: string; dn: string; isPrimary?: boolean }>;
    error?: string;
  };
  authServers: HelpdeskFortigateAuthServerOption[];
  authGroups: HelpdeskFortigateAuthGroupOption[];
  endpointDevices: HelpdeskFortigateDetectedDevice[];
  trafficSummary: {
    activeSessionCount: number;
    totalTxBytes: number;
    totalRxBytes: number;
    totalBytes: number;
    vpnTxBytes: number;
    vpnRxBytes: number;
    wanSessionCount: number;
    internalSessionCount: number;
    matchedPoliciesCount: number;
    topDestinations: Array<{
      dstIp: string;
      dstHostname: string;
      dstAddressLabel: string;
      samplePorts: number[];
      isInternal: boolean;
      service: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      totalBytes: number;
      lastSeen?: string;
    }>;
    historicalTopDestinations: Array<{
      dstIp: string;
      dstHostname: string;
      dstAddressLabel: string;
      samplePorts: number[];
      isInternal: boolean;
      service: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      totalBytes: number;
      lastSeen?: string;
    }>;
    topApplications: Array<{
      name: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      totalBytes: number;
      lastSeen?: string;
      topHosts: Array<{
        ip: string;
        address: string;
        port: number | null;
        bytes: number;
      }>;
    }>;
    historicalTopApplications: Array<{
      name: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      totalBytes: number;
      lastSeen?: string;
      topHosts: Array<{
        ip: string;
        address: string;
        port: number | null;
        bytes: number;
      }>;
    }>;
  };
  matchedPolicies: HelpdeskFortigateMatchedPolicy[];
  vpnStatus: {
    hasActiveVpn: boolean;
    isFortiClientActive: boolean;
    primaryVpnType: string;
    tunnels: HelpdeskFortigateVpnTunnel[];
    internalPaths: HelpdeskFortigateInternalPathEntry[];
    historicalInternalPaths: HelpdeskFortigateInternalPathEntry[];
    configuredDnsServers?: string[];
    filteredDnsServerFlowsCount?: number;
    dnsServerQuerySummary?: Array<{
      dnsServerIp: string;
      dnsServerHostname: string;
      queryCount: number;
      txBytes: number;
      rxBytes: number;
    }>;
  };
  sessions: HelpdeskFortigateSessionEntry[];
  sessionsTruncated: boolean;
  retainedTrafficLogs: HelpdeskFortigateRetainedTrafficLog[];
  retainedLogsMeta: {
    source: 'disk' | 'memory' | 'fortianalyzer' | 'none' | 'skipped_live_poll';
    available: boolean;
    recordCount: number;
    truncated: boolean;
    error?: string;
  };
  moduleDiagnostics: HelpdeskFortigateModuleDiagnostic[];
  rateGuard?: {
    limit: number;
    remaining: number;
    windowSeconds: number;
    coalesced: boolean;
  };
}

// ============================================================================
// Anti-Flood Rate Limiting, Request Coalescing & Static CMDB Cache
// ============================================================================

export type FortigateRateCategory = 'live_metrics' | 'full' | 'firewall_auth';

interface RateBucket {
  timestamps: number[];
  lastPollAt: number;
}

const RATE_BUCKETS = new Map<string, RateBucket>();

const RATE_CONFIG: Record<
  FortigateRateCategory,
  { maxPerWindow: number; windowMs: number; minSpacingMs: number }
> = {
  // Supports continuous 2s live polling smoothly (~30/min) while stopping rapid-fire loops/scripts
  live_metrics: { maxPerWindow: 42, windowMs: 60_000, minSpacingMs: 1100 },
  // Full scans pull CMDB + disk/memory traffic logs -> tighter cap to protect FortiGate CPU
  full: { maxPerWindow: 15, windowMs: 60_000, minSpacingMs: 700 },
  // Explicit FortiGate auth injection/deauth -> strict cap to prevent credential guessing
  firewall_auth: { maxPerWindow: 8, windowMs: 60_000, minSpacingMs: 1000 },
};

export function checkFortigateHelpdeskRateLimit(
  actorKey: string,
  connectorId: string,
  category: FortigateRateCategory
): {
  allowed: boolean;
  limit: number;
  remaining: number;
  windowSeconds: number;
  retryAfterSec: number;
  error?: string;
  errorFa?: string;
} {
  const cfg = RATE_CONFIG[category];
  const now = Date.now();
  const key = `${category}|${actorKey.toLowerCase()}|${connectorId}`;
  const bucket = RATE_BUCKETS.get(key) || { timestamps: [], lastPollAt: 0 };

  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < cfg.windowMs);

  // Enforce burst pacing gap (prevents tight browser/script loops from flooding FortiGate)
  const sinceLast = now - bucket.lastPollAt;
  if (bucket.lastPollAt > 0 && sinceLast < cfg.minSpacingMs) {
    const waitSec = Math.max(1, Math.ceil((cfg.minSpacingMs - sinceLast) / 1000));
    RATE_BUCKETS.set(key, bucket);
    return {
      allowed: false,
      limit: cfg.maxPerWindow,
      remaining: Math.max(0, cfg.maxPerWindow - bucket.timestamps.length),
      windowSeconds: Math.round(cfg.windowMs / 1000),
      retryAfterSec: waitSec,
      error: `Request throttled to protect FortiGate firewall (${category === 'live_metrics' ? 'min ~1.2s interval between polls' : 'too fast'}). Retry in ${waitSec}s.`,
      errorFa: `برای محافظت از CPU فورتی‌گیت در برابر ارسال درخواست‌های پشت‌سرهم، محدودیت سرعت اعمال شد. لطفاً ${waitSec} ثانیه دیگر تلاش کنید.`,
    };
  }

  if (bucket.timestamps.length >= cfg.maxPerWindow) {
    const oldest = bucket.timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + cfg.windowMs - now) / 1000));
    RATE_BUCKETS.set(key, bucket);
    return {
      allowed: false,
      limit: cfg.maxPerWindow,
      remaining: 0,
      windowSeconds: Math.round(cfg.windowMs / 1000),
      retryAfterSec,
      error: `FortiGate rate limit reached (${cfg.maxPerWindow} requests per ${Math.round(cfg.windowMs / 1000)}s). Auto-polling paused; retry in ${retryAfterSec}s.`,
      errorFa: `سقف مجاز درخواست به فورتی‌گیت (${cfg.maxPerWindow} درخواست در ${Math.round(cfg.windowMs / 1000)} ثانیه) تکمیل شد. برای جلوگیری از فشار روی فایروال، پایش متوقف شد؛ ${retryAfterSec} ثانیه صبر کنید.`,
    };
  }

  bucket.timestamps.push(now);
  bucket.lastPollAt = now;
  RATE_BUCKETS.set(key, bucket);

  // Opportunistic prune so Map stays tiny
  if (RATE_BUCKETS.size > 500) {
    for (const [k, b] of RATE_BUCKETS.entries()) {
      if (now - b.lastPollAt > 180_000) RATE_BUCKETS.delete(k);
    }
  }

  return {
    allowed: true,
    limit: cfg.maxPerWindow,
    remaining: Math.max(0, cfg.maxPerWindow - bucket.timestamps.length),
    windowSeconds: Math.round(cfg.windowMs / 1000),
    retryAfterSec: 0,
  };
}

// Single-flight coalescing map + per-connector semaphore
const INFLIGHT_INSPECTIONS = new Map<string, Promise<HelpdeskFortigateInspectionResult>>();
const CONNECTOR_ACTIVE_BATCHES = new Map<string, number>();
const CONNECTOR_WAITERS = new Map<string, Array<() => void>>();
const MAX_CONCURRENT_BATCHES_PER_CONNECTOR = 3;

async function acquireConnectorSlot(connectorId: string): Promise<() => void> {
  const current = CONNECTOR_ACTIVE_BATCHES.get(connectorId) || 0;
  if (current < MAX_CONCURRENT_BATCHES_PER_CONNECTOR) {
    CONNECTOR_ACTIVE_BATCHES.set(connectorId, current + 1);
    return () => {
      const next = (CONNECTOR_ACTIVE_BATCHES.get(connectorId) || 1) - 1;
      CONNECTOR_ACTIVE_BATCHES.set(connectorId, Math.max(0, next));
      const queue = CONNECTOR_WAITERS.get(connectorId);
      if (queue && queue.length > 0) {
        const wake = queue.shift()!;
        wake();
      }
    };
  }

  await new Promise<void>((resolve) => {
    const queue = CONNECTOR_WAITERS.get(connectorId) || [];
    queue.push(resolve);
    CONNECTOR_WAITERS.set(connectorId, queue);
  });
  CONNECTOR_ACTIVE_BATCHES.set(
    connectorId,
    (CONNECTOR_ACTIVE_BATCHES.get(connectorId) || 0) + 1
  );
  return () => {
    const next = (CONNECTOR_ACTIVE_BATCHES.get(connectorId) || 1) - 1;
    CONNECTOR_ACTIVE_BATCHES.set(connectorId, Math.max(0, next));
    const queue = CONNECTOR_WAITERS.get(connectorId);
    if (queue && queue.length > 0) {
      const wake = queue.shift()!;
      wake();
    }
  };
}

// Short-lived 60s static CMDB cache per connector+vdom so 2s/5s live polls don't hammer heavy CMDB endpoints
interface StaticCmdbCacheEntry {
  cachedAt: number;
  sysStatusData: any;
  availableVdoms: string[];
  policies: any[];
  addressMap: Map<string, { name: string; fqdn: string }>;
  dnsDbByIp: Map<string, Array<{ fqdn: string; recordType: string; domain: string }>>;
  vipByInternalIp: Map<string, Array<{ vipName: string; extIp: string }>>;
  configuredDnsServers: Set<string>;
  authServers: HelpdeskFortigateAuthServerOption[];
  authGroups: HelpdeskFortigateAuthGroupOption[];
  resolvedVdom: string;
  clockCalibration?: FortiClockCalibration;
}

const STATIC_CMDB_CACHE = new Map<string, StaticCmdbCacheEntry>();
const STATIC_CMDB_TTL_MS = 60_000;

interface EventStartCacheEntry {
  cachedAt: number;
  fetchedAuth: boolean;
  fetchedVpn: boolean;
  authStartsByUser: Map<string, number>;
  authStartsByIp: Map<string, number>;
  vpnStartsByUser: Map<string, number>;
  vpnStartsByIp: Map<string, number>;
}
const FORTI_EVENT_START_CACHE = new Map<string, EventStartCacheEntry>();
const FORTI_EVENT_START_TTL_MS = 45_000;

// Bounded real Reverse DNS PTR cache (5 min TTL)
interface PtrCacheEntry {
  hostname: string;
  cachedAt: number;
}
const PTR_DNS_CACHE = new Map<string, PtrCacheEntry>();
const PTR_DNS_TTL_MS = 5 * 60_000;

async function reverseDnsBounded(ip: string): Promise<string> {
  const clean = String(ip || '').trim();
  if (!net.isIPv4(clean)) return '';
  const now = Date.now();
  const cached = PTR_DNS_CACHE.get(clean);
  if (cached && now - cached.cachedAt < PTR_DNS_TTL_MS) {
    return cached.hostname;
  }

  let resolved = '';
  try {
    const ptrPromise = dns.promises.reverse(clean);
    const timeoutPromise = new Promise<string[]>((resolve) =>
      setTimeout(() => resolve([]), 260)
    );
    const hosts = await Promise.race([ptrPromise, timeoutPromise]);
    if (Array.isArray(hosts) && hosts.length > 0 && typeof hosts[0] === 'string') {
      const candidate = hosts[0].trim().replace(/\.$/, '');
      if (candidate && candidate !== clean && candidate.length <= 253) {
        resolved = candidate;
      }
    }
  } catch {
    resolved = '';
  }

  PTR_DNS_CACHE.set(clean, { hostname: resolved, cachedAt: now });
  if (PTR_DNS_CACHE.size > 2000) {
    for (const [k, v] of PTR_DNS_CACHE.entries()) {
      if (now - v.cachedAt > PTR_DNS_TTL_MS) PTR_DNS_CACHE.delete(k);
    }
  }
  return resolved;
}

// ============================================================================
// Pure Utility Parsers
// ============================================================================

function normalizeShortUsername(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.includes('\\')) return clean.split('\\').pop()!.trim();
  if (clean.includes('@')) return clean.split('@')[0].trim();
  return clean;
}

export function isPrivateOrInternalIpv4(ip: string): boolean {
  const clean = String(ip || '').trim();
  if (!net.isIPv4(clean)) return false;
  const parts = clean.split('.').map((n) => Number(n));
  if (parts.length !== 4) return false;
  if (parts[0] === 10) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 127) return true;
  return false;
}

function toNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function toNullableNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function extractScalarName(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val).trim();
  if (Array.isArray(val)) {
    for (const item of val) {
      const s = extractScalarName(item);
      if (s) return s;
    }
    return '';
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    for (const k of ['name', 'q_origin_key', 'interface', 'intf', 'value', 'member', 'id']) {
      if (obj[k] !== undefined && obj[k] !== null && typeof obj[k] !== 'object') {
        const s = String(obj[k]).trim();
        if (s) return s;
      }
    }
  }
  return '';
}

export function extractSessionBytes(raw: any): { txBytes: number; rxBytes: number } {
  const txBytes = toNumber(
    raw?.sentbyte ??
      raw?.sent_byte ??
      raw?.sent_bytes ??
      raw?.tx_bytes ??
      raw?.tx_byte ??
      raw?.bytes_sent ??
      raw?.byte_sent ??
      raw?.orig_bytes ??
      raw?.out_bytes ??
      raw?.outbyte,
    0
  );
  const rxBytes = toNumber(
    raw?.rcvdbyte ??
      raw?.rcvd_byte ??
      raw?.rcvd_bytes ??
      raw?.rx_bytes ??
      raw?.rx_byte ??
      raw?.bytes_rcvd ??
      raw?.byte_rcvd ??
      raw?.reply_bytes ??
      raw?.in_bytes ??
      raw?.inbyte,
    0
  );
  return { txBytes, rxBytes };
}

export function extractSessionId(raw: any): string {
  const explicit = extractScalarName(raw?.ses_id ?? raw?.session_id ?? raw?.serial ?? raw?.id);
  if (explicit) return explicit;
  const src = String(raw?.saddr || raw?.src || raw?.srcip || raw?.src_ip || raw?.source || '').trim();
  const dst = String(raw?.daddr || raw?.dst || raw?.dstip || raw?.dst_ip || raw?.dest || '').trim();
  const sport = String(raw?.sport ?? raw?.srcport ?? '').trim();
  const dport = String(raw?.dport ?? raw?.dstport ?? '').trim();
  const proto = String(raw?.proto ?? raw?.protocol ?? '').trim();
  const pid = String(raw?.policyid ?? raw?.policy_id ?? '').trim();
  return `${src}:${sport}->${dst}:${dport}/${proto}/${pid}`;
}

export function isVpnInterfaceName(name: string, matchedTunnelNames?: Set<string>): boolean {
  const clean = String(name || '').trim();
  if (!clean || clean === '-') return false;
  const low = clean.toLowerCase();
  if (matchedTunnelNames && matchedTunnelNames.has(low)) return true;
  if (/^(?:ssl\.|ipsec|vpn|forticlient|fct[_-]|dialup|tun\d*)/i.test(clean)) return true;
  return false;
}

function toStringArray(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map((item) => {
        if (typeof item === 'string' || typeof item === 'number') return String(item).trim();
        if (item && typeof item === 'object') {
          return String(item.name || item.q_origin_key || item.member || item.id || '').trim();
        }
        return '';
      })
      .filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    // Preserve comma-separated LDAP DNs like "CN=VPN-Users,OU=Groups,DC=corp,DC=local"
    if (/^(?:CN|OU|DC)=/i.test(trimmed)) {
      return [trimmed];
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof val === 'object') {
    const single = String((val as any).name || (val as any).q_origin_key || '').trim();
    return single ? [single] : [];
  }
  return [];
}

/**
 * Extracts FortiGate or AD/FSSO group names from all known FortiOS field variants,
 * converting full LDAP DNs (e.g. "CN=Internet-Users,OU=Groups,DC=corp,DC=local") into clean CN names.
 */
export function extractAllFortiGroups(row: any): string[] {
  if (!row || typeof row !== 'object') return [];
  const rawSources = [
    row.user_group,
    row.user_groups,
    row.groups,
    row.group,
    row.group_name,
    row.ad_groups,
    row.adgroup,
    row.ad_group,
    row.fsso_groups,
    row.ldap_groups,
    row.usergroup,
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  const pushGroup = (raw: string) => {
    const cleanRaw = String(raw || '').trim();
    if (!cleanRaw || cleanRaw === '-' || cleanRaw.toLowerCase() === 'none') return;
    // Handle multi-DN strings delimited by ';' or '|'
    const parts = cleanRaw.includes(';')
      ? cleanRaw.split(';')
      : cleanRaw.includes('|')
      ? cleanRaw.split('|')
      : [cleanRaw];
    for (const part of parts) {
      const p = part.trim();
      if (!p) continue;
      const dnMatch = p.match(/(?:^|,)CN=([^,]+(?:\\,[^,]+)*)/i);
      const display = dnMatch?.[1] ? dnMatch[1].replace(/\\,/g, ',').trim() : p;
      const key = display.toLowerCase();
      if (display && !seen.has(key)) {
        seen.add(key);
        out.push(display);
      }
    }
  };
  for (const src of rawSources) {
    if (!src) continue;
    for (const item of toStringArray(src)) {
      pushGroup(item);
    }
  }
  return out;
}

export interface FortiClockCalibration {
  clockOffsetMs: number | null; // fgUtcMs - Date.now()
  tzOffsetMinutes: number | null; // FortiGate local TZ offset in minutes east of UTC (e.g. +210 for +03:30)
  uptimeSec: number | null;
}

export interface FortiDurationResolveOptions {
  durationCandidates?: unknown[];
  timestampCandidates?: unknown[];
  referenceNowMs?: number | null;
  tzOffsetMinutes?: number | null;
  uptimeSec?: number | null;
}

export function scaleFortiEpochToMs(rawNum: number): number | null {
  if (!Number.isFinite(rawNum) || rawNum <= 0) return null;
  if (rawNum >= 1e17) return Math.round(rawNum / 1e6); // Nanoseconds (FortiOS 7.x eventtime)
  if (rawNum >= 1e14) return Math.round(rawNum / 1e3); // Microseconds
  if (rawNum >= 1e11) return Math.round(rawNum); // Milliseconds
  if (rawNum >= 946_684_800) return Math.round(rawNum * 1000); // Unix seconds (>= 2000-01-01)
  return null;
}

export function getEffectiveFgNowMs(calibration?: FortiClockCalibration | null): number {
  if (calibration && calibration.clockOffsetMs !== null && Number.isFinite(calibration.clockOffsetMs)) {
    return Date.now() + calibration.clockOffsetMs;
  }
  return Date.now();
}

export function parseFortiElapsedStringSec(rawStr: string): number | null {
  const s = String(rawStr || '').trim();
  if (!s) return null;

  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const num = Number(s);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }

  // Reject clear date/time strings before matching duration patterns
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s)) return null;
  if (/^(?:mon|tue|wed|thu|fri|sat|sun)\b/i.test(s)) return null;
  if (/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(s)) return null;

  // "2 days, 03:15:10" or "03:15:10" or "2:03:15:10"
  const daysColonMatch = s.match(/^(?:(\d+)\s*days?,?\s+)?(\d{1,4}):(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/i);
  if (daysColonMatch) {
    const prefixDays = daysColonMatch[1] ? Number(daysColonMatch[1]) : 0;
    const p1 = Number(daysColonMatch[2]);
    const p2 = Number(daysColonMatch[3]);
    const p3 = Number(daysColonMatch[4]);
    const p4 = daysColonMatch[5] !== undefined ? Number(daysColonMatch[5]) : null;
    if (p4 !== null) {
      return (prefixDays + p1) * 86400 + p2 * 3600 + p3 * 60 + p4;
    }
    return prefixDays * 86400 + p1 * 3600 + p2 * 60 + p3;
  }

  // "1d 2h 3m 4s", "3h 25m", "45m 10s", "2 hours 10 mins"
  const tokenRegex = /(\d+(?:\.\d+)?)\s*(weeks?|wks?|w|days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi;
  let totalSec = 0;
  let matchedChars = 0;
  let tokenCount = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(s)) !== null) {
    const val = Number(m[1]);
    const unit = m[2].toLowerCase();
    if (!Number.isFinite(val)) continue;
    tokenCount += 1;
    matchedChars += m[0].length;
    if (unit.startsWith('w')) totalSec += val * 7 * 86400;
    else if (unit.startsWith('d')) totalSec += val * 86400;
    else if (unit.startsWith('h')) totalSec += val * 3600;
    else if (unit.startsWith('m')) totalSec += val * 60;
    else totalSec += val;
  }
  const strippedRemainder = s.replace(tokenRegex, '').replace(/[\s,]+/g, '');
  if (tokenCount > 0 && matchedChars > 0 && strippedRemainder.length === 0) {
    return Math.floor(totalSec);
  }

  return null;
}

export function parseFortiDateStringToMs(
  rawStr: string,
  tzOffsetMinutes?: number | null
): number | null {
  const s = String(rawStr || '').trim();
  if (!s) return null;

  // 1) Explicit timezone present (Z, GMT, UTC, or +HH:MM / -HHMM suffix)
  if (/(?:Z|GMT|UTC|[+-]\d{2}:?\d{2})$/i.test(s)) {
    let normalized = s;
    const bareYmd = normalized.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}(?:\.\d+)?)(.*)$/);
    if (bareYmd) {
      let tzPart = bareYmd[3].trim();
      if (/^[+-]\d{4}$/.test(tzPart)) tzPart = `${tzPart.slice(0, 3)}:${tzPart.slice(3)}`;
      normalized = `${bareYmd[1]}T${bareYmd[2]}${tzPart}`;
    } else if (/^\d{4}-\d{2}-\d{2}T/.test(normalized) && /[+-]\d{4}$/.test(normalized)) {
      normalized = normalized.replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
    }
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) && ms > 946_684_800_000 ? Math.round(ms) : null;
  }

  // 2) Timezone-naive ISO-like "YYYY-MM-DD HH:MM:SS" or "YYYY-MM-DDTHH:MM:SS"
  const ymdMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (ymdMatch) {
    const utcWallMs = Date.UTC(
      Number(ymdMatch[1]),
      Number(ymdMatch[2]) - 1,
      Number(ymdMatch[3]),
      Number(ymdMatch[4]),
      Number(ymdMatch[5]),
      Number(ymdMatch[6]),
      ymdMatch[7] ? Number(ymdMatch[7].padEnd(3, '0')) : 0
    );
    if (tzOffsetMinutes !== null && tzOffsetMinutes !== undefined && Number.isFinite(tzOffsetMinutes)) {
      return Math.round(utcWallMs - tzOffsetMinutes * 60_000);
    }
    const localMs = Date.parse(`${ymdMatch[1]}-${ymdMatch[2].padStart(2, '0')}-${ymdMatch[3].padStart(2, '0')}T${ymdMatch[4].padStart(2, '0')}:${ymdMatch[5].padStart(2, '0')}:${ymdMatch[6].padStart(2, '0')}`);
    return Number.isFinite(localMs) && localMs > 946_684_800_000 ? Math.round(localMs) : null;
  }

  // 3) Timezone-naive ctime string returned by FortiOS vpn/ssl `last_login_time` (e.g., "Thu Mar 26 16:31:10 2020")
  if (tzOffsetMinutes !== null && tzOffsetMinutes !== undefined && Number.isFinite(tzOffsetMinutes)) {
    const gmtMs = Date.parse(`${s} GMT`);
    if (Number.isFinite(gmtMs) && gmtMs > 946_684_800_000) {
      return Math.round(gmtMs - tzOffsetMinutes * 60_000);
    }
  }

  const parsedMs = Date.parse(s);
  return Number.isFinite(parsedMs) && parsedMs > 946_684_800_000 ? Math.round(parsedMs) : null;
}

const FORTIOS_TZ_CODE_OFFSETS_MIN: Record<string, number> = {
  '00': -720, '01': -660, '02': -600, '03': -540, '04': -480, '05': -420,
  '06': -420, '07': -420, '08': -360, '09': -360, '10': -360, '11': -360,
  '12': -300, '13': -300, '14': -300, '15': -240, '16': -240, '17': -240,
  '18': -210, '19': -180, '20': -180, '21': -180, '22': -120, '23': -60,
  '24': -60, '25': 0, '26': 0, '27': 60, '28': 60, '29': 60, '30': 60,
  '31': 60, '32': 120, '33': 120, '34': 120, '35': 120, '36': 120, '37': 120,
  '38': 180, '39': 180, '40': 180, '41': 180, '42': 210, '43': 240,
  '44': 240, '45': 270, '46': 300, '47': 300, '48': 330, '49': 345,
  '50': 360, '51': 360, '52': 390, '53': 420, '54': 420, '55': 480,
  '56': 480, '57': 480, '58': 480, '59': 480, '60': 540, '61': 540,
  '62': 570, '63': 570, '64': 600, '65': 600, '66': 600, '67': 600,
  '68': 660, '69': 720, '70': 720, '71': 780, '73': -270, '74': 180,
};

function parseTzOffsetFromString(raw: unknown): number | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d{1,2}$/.test(s)) {
    const code = s.padStart(2, '0');
    if (code in FORTIOS_TZ_CODE_OFFSETS_MIN) return FORTIOS_TZ_CODE_OFFSETS_MIN[code];
  }
  const m = s.match(/([+-])\s*(\d{1,2})(?::?(\d{2}))?/);
  if (m) {
    const sign = m[1] === '-' ? -1 : 1;
    const mins = sign * (Number(m[2]) * 60 + (m[3] ? Number(m[3]) : 0));
    if (mins >= -720 && mins <= 840) return mins;
  }
  if (/^(?:UTC|GMT)$/i.test(s)) return 0;
  return null;
}

export function inferFortiTzOffsetFromLogs(rows: any[]): number | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const tzStr = String(r?.tz || '').trim();
    if (/^[+-]\d{2}:?\d{2}$/.test(tzStr)) {
      const parsed = parseTzOffsetFromString(tzStr);
      if (parsed !== null) return parsed;
    }
    if (r?.date && r?.time && r?.eventtime !== undefined && r?.eventtime !== null && r?.eventtime !== '') {
      const eventMs = scaleFortiEpochToMs(Number(r.eventtime));
      if (eventMs !== null) {
        const ymd = String(r.date).trim();
        const hms = String(r.time).trim();
        const wallUtcMs = Date.parse(`${ymd}T${hms}Z`);
        if (Number.isFinite(wallUtcMs)) {
          const rawDiffMin = (wallUtcMs - eventMs) / 60_000;
          const roundedMin = Math.round(rawDiffMin / 15) * 15;
          if (roundedMin >= -720 && roundedMin <= 840) return roundedMin;
        }
      }
    }
  }
  return null;
}

export function calibrateFortiClock(params: {
  baseCalibration?: FortiClockCalibration | null;
  responseDatesMs?: number[];
  webUiStateData?: any;
  sysTimeData?: any;
  globalCmdbData?: any;
  logRows?: any[];
}): FortiClockCalibration {
  const prev = params.baseCalibration || {
    clockOffsetMs: null,
    tzOffsetMinutes: null,
    uptimeSec: null,
  };
  let clockOffsetMs = prev.clockOffsetMs;
  let tzOffsetMinutes = prev.tzOffsetMinutes;
  let uptimeSec = prev.uptimeSec;

  const uiRes = params.webUiStateData?.results ?? params.webUiStateData;
  if (uiRes && typeof uiRes === 'object') {
    const snapRaw = Number(uiRes?.snapshot_utc_time);
    const snapMs = Number.isFinite(snapRaw) && snapRaw > 0 ? scaleFortiEpochToMs(snapRaw) : null;
    if (snapMs !== null) {
      clockOffsetMs = snapMs - Date.now();
    }
    const rebootRaw = Number(uiRes?.utc_last_reboot);
    const rebootMs = Number.isFinite(rebootRaw) && rebootRaw > 0 ? scaleFortiEpochToMs(rebootRaw) : null;
    if (snapMs !== null && rebootMs !== null && snapMs >= rebootMs) {
      uptimeSec = Math.floor((snapMs - rebootMs) / 1000);
    }
  }

  const timeRes = params.sysTimeData?.results ?? params.sysTimeData;
  if (timeRes && typeof timeRes === 'object') {
    const fgEpochNum = Number(timeRes?.time);
    const fgMs = Number.isFinite(fgEpochNum) && fgEpochNum > 0 ? scaleFortiEpochToMs(fgEpochNum) : null;
    if (fgMs !== null && clockOffsetMs === null) {
      clockOffsetMs = fgMs - Date.now();
    }
    const explicitTz = parseTzOffsetFromString(timeRes?.utc_offset ?? timeRes?.tz ?? timeRes?.timezone);
    if (explicitTz !== null) tzOffsetMinutes = explicitTz;
    if (tzOffsetMinutes === null && fgMs !== null && typeof timeRes?.datetime === 'string') {
      const wallUtc = parseFortiDateStringToMs(timeRes.datetime, 0);
      if (wallUtc !== null) {
        const diffMin = Math.round((wallUtc - fgMs) / 60_000 / 15) * 15;
        if (diffMin >= -720 && diffMin <= 840) tzOffsetMinutes = diffMin;
      }
    }
  }

  // Fresh HTTP Date header from FortiGate directly calibrates against Node host clock skew with zero overhead
  if (Array.isArray(params.responseDatesMs) && params.responseDatesMs.length > 0) {
    const latestHttpDateMs = params.responseDatesMs[params.responseDatesMs.length - 1];
    if (Number.isFinite(latestHttpDateMs) && latestHttpDateMs > 946_684_800_000) {
      const httpOffset = latestHttpDateMs - Date.now();
      if (clockOffsetMs === null || Math.abs(httpOffset - clockOffsetMs) > 3000) {
        clockOffsetMs = httpOffset;
      }
    }
  }

  if (params.logRows && params.logRows.length > 0) {
    const logTz = inferFortiTzOffsetFromLogs(params.logRows);
    if (logTz !== null) tzOffsetMinutes = logTz;
  }

  if (tzOffsetMinutes === null && params.globalCmdbData) {
    const gRes = params.globalCmdbData?.results ?? params.globalCmdbData;
    const cmdbTz = parseTzOffsetFromString(gRes?.timezone);
    if (cmdbTz !== null) tzOffsetMinutes = cmdbTz;
  }

  return { clockOffsetMs, tzOffsetMinutes, uptimeSec };
}

export function isFssoCollectorStatusRow(row: any): boolean {
  if (!row || typeof row !== 'object') return false;
  const hasIp = Boolean(String(row?.ipaddr || row?.ip || '').trim());
  const hasUser = Boolean(extractScalarName(row?.username ?? row?.user_name ?? row?.user));
  if (hasIp || hasUser) return false;
  return (
    row?.active_server !== undefined ||
    row?.ldap_server !== undefined ||
    String(row?.type || '').toLowerCase() === 'fsso'
  );
}

/**
 * Resolves FortiOS duration/uptime/timestamp fields across FortiOS 6.x & 7.x into elapsed seconds,
 * calibrated against FortiGate's own UTC clock and timezone (eliminating server-vs-firewall skew).
 */
export function resolveFortiDurationSec(opts: FortiDurationResolveOptions): number | null {
  const nowMs =
    opts.referenceNowMs !== null &&
    opts.referenceNowMs !== undefined &&
    Number.isFinite(opts.referenceNowMs) &&
    opts.referenceNowMs > 946_684_800_000
      ? opts.referenceNowMs
      : Date.now();
  const tzOffsetMin = opts.tzOffsetMinutes ?? null;
  const uptimeSec =
    opts.uptimeSec !== null && opts.uptimeSec !== undefined && Number.isFinite(opts.uptimeSec)
      ? opts.uptimeSec
      : null;

  let zeroFallback: number | null = null;

  const evalTimestampMs = (ms: number | null): number | null => {
    if (ms === null || !Number.isFinite(ms)) return null;
    const diffSec = Math.floor((nowMs - ms) / 1000);
    if (diffSec > 0) return diffSec;
    if (diffSec >= -60) {
      if (zeroFallback === null) zeroFallback = 0;
    }
    return null;
  };

  for (const cand of opts.durationCandidates || []) {
    if (cand === null || cand === undefined || cand === '') continue;
    if (typeof cand === 'number') {
      if (!Number.isFinite(cand) || cand < 0) continue;
      if (cand >= 946_684_800) {
        const res = evalTimestampMs(scaleFortiEpochToMs(cand));
        if (res !== null) return res;
        continue;
      }
      if (cand > 0) return Math.floor(cand);
      if (zeroFallback === null) zeroFallback = 0;
      continue;
    }
    if (typeof cand === 'string') {
      const s = cand.trim();
      if (!s) continue;
      const elapsed = parseFortiElapsedStringSec(s);
      if (elapsed !== null) {
        if (elapsed >= 946_684_800) {
          const res = evalTimestampMs(scaleFortiEpochToMs(elapsed));
          if (res !== null) return res;
          continue;
        }
        if (elapsed > 0) return Math.floor(elapsed);
        if (zeroFallback === null) zeroFallback = 0;
        continue;
      }
      const dateMs = parseFortiDateStringToMs(s, tzOffsetMin);
      const res = evalTimestampMs(dateMs);
      if (res !== null) return res;
    }
  }

  for (const cand of opts.timestampCandidates || []) {
    if (cand === null || cand === undefined || cand === '') continue;
    if (typeof cand === 'number' || (typeof cand === 'string' && /^\d+(?:\.\d+)?$/.test(cand.trim()))) {
      const num = typeof cand === 'number' ? cand : Number(cand.trim());
      if (!Number.isFinite(num) || num <= 0) continue;
      const scaledMs = scaleFortiEpochToMs(num);
      if (scaledMs !== null) {
        const res = evalTimestampMs(scaledMs);
        if (res !== null) return res;
        continue;
      }
      // Some FortiOS builds report relative boot-uptime seconds in start_time
      if (uptimeSec !== null && uptimeSec > 0 && num <= uptimeSec + 60) {
        const relElapsed = Math.max(0, Math.floor(uptimeSec - num));
        if (relElapsed > 0) return relElapsed;
        if (zeroFallback === null) zeroFallback = 0;
      }
      continue;
    }
    if (typeof cand === 'string') {
      const dateMs = parseFortiDateStringToMs(cand, tzOffsetMin);
      const res = evalTimestampMs(dateMs);
      if (res !== null) return res;
    }
  }

  return zeroFallback;
}

/**
 * Legacy-compatible flat helper delegating to resolveFortiDurationSec.
 */
export function extractFortiDurationSec(...candidates: unknown[]): number | null {
  return resolveFortiDurationSec({ durationCandidates: candidates });
}

export async function recoverFortiEventStartTimes(params: {
  connectorId: string;
  vdom?: string;
  needAuth: boolean;
  needVpn: boolean;
  preferredStore?: 'disk' | 'memory' | 'fortianalyzer';
  tzOffsetMinutes?: number | null;
  bypassCache?: boolean;
}): Promise<{
  authStartsByUser: Map<string, number>;
  authStartsByIp: Map<string, number>;
  vpnStartsByUser: Map<string, number>;
  vpnStartsByIp: Map<string, number>;
}> {
  const empty = {
    authStartsByUser: new Map<string, number>(),
    authStartsByIp: new Map<string, number>(),
    vpnStartsByUser: new Map<string, number>(),
    vpnStartsByIp: new Map<string, number>(),
  };
  if (!params.needAuth && !params.needVpn) return empty;

  const cacheKey = `${params.connectorId}|${params.vdom || 'root'}`;
  const cached = FORTI_EVENT_START_CACHE.get(cacheKey);
  const cacheFresh = Boolean(cached && Date.now() - cached.cachedAt < FORTI_EVENT_START_TTL_MS);
  if (
    !params.bypassCache &&
    cacheFresh &&
    (!params.needAuth || cached!.fetchedAuth) &&
    (!params.needVpn || cached!.fetchedVpn)
  ) {
    return {
      authStartsByUser: cached!.authStartsByUser,
      authStartsByIp: cached!.authStartsByIp,
      vpnStartsByUser: cached!.vpnStartsByUser,
      vpnStartsByIp: cached!.vpnStartsByIp,
    };
  }

  const fetchAuthNow = Boolean(params.needAuth && (params.bypassCache || !cacheFresh || !cached?.fetchedAuth));
  const fetchVpnNow = Boolean(params.needVpn && (params.bypassCache || !cacheFresh || !cached?.fetchedVpn));

  const authStartsByUser = new Map<string, number>(cacheFresh && !fetchAuthNow ? cached?.authStartsByUser || [] : []);
  const authStartsByIp = new Map<string, number>(cacheFresh && !fetchAuthNow ? cached?.authStartsByIp || [] : []);
  const vpnStartsByUser = new Map<string, number>(cacheFresh && !fetchVpnNow ? cached?.vpnStartsByUser || [] : []);
  const vpnStartsByIp = new Map<string, number>(cacheFresh && !fetchVpnNow ? cached?.vpnStartsByIp || [] : []);
  const vdomQuery = params.vdom ? { vdom: params.vdom } : undefined;
  const stores: Array<'disk' | 'memory' | 'fortianalyzer'> = params.preferredStore
    ? Array.from(new Set([params.preferredStore, 'memory', 'disk', 'fortianalyzer']))
    : ['memory', 'disk', 'fortianalyzer'];

  const extractRowTsMs = (row: any): number | null => {
    if (row?.eventtime !== undefined && row?.eventtime !== null && row?.eventtime !== '') {
      const scaled = scaleFortiEpochToMs(Number(row.eventtime));
      if (scaled !== null) return scaled;
    }
    if (row?.date && row?.time) {
      const tzNorm = typeof row?.tz === 'string' && row.tz.trim() ? row.tz.trim() : '';
      const ms = parseFortiDateStringToMs(
        `${String(row.date).trim()} ${String(row.time).trim()}${tzNorm}`,
        params.tzOffsetMinutes ?? null
      );
      if (ms !== null) return ms;
    }
    if (row?.timestamp) {
      return parseFortiDateStringToMs(String(row.timestamp), params.tzOffsetMinutes ?? null);
    }
    return null;
  };

  const fetchEventRows = async (subpath: 'event/user' | 'event/vpn'): Promise<any[]> => {
    for (const store of stores) {
      try {
        const resp = await invokeExternalApiConnector<any>(params.connectorId, {
          relativePath: `/api/v2/log/${store}/${subpath}`,
          method: 'GET',
          query: { ...(vdomQuery || {}), rows: '250' },
        });
        if (resp.ok) {
          const rows = extractResultsArray(resp.data);
          if (rows.length > 0) return rows;
        } else if (resp.httpCode === 401 || resp.httpCode === 403) {
          break;
        }
      } catch {
        // try next store
      }
    }
    return [];
  };

  const [userRows, vpnRows] = await Promise.all([
    fetchAuthNow ? fetchEventRows('event/user') : Promise.resolve([]),
    fetchVpnNow ? fetchEventRows('event/vpn') : Promise.resolve([]),
  ]);

  if (userRows.length > 0) {
    authStartsByUser.clear();
    authStartsByIp.clear();
    const sorted = [...userRows]
      .map((r) => ({ r, tsMs: extractRowTsMs(r) }))
      .filter((x): x is { r: any; tsMs: number } => x.tsMs !== null)
      .sort((a, b) => b.tsMs - a.tsMs);

    for (const { r, tsMs } of sorted) {
      const text = `${String(r?.action || '')} ${String(r?.logdesc || '')} ${String(r?.status || '')}`.toLowerCase();
      if (/fail|deny|error|reject|logoff|logout|deauth|timeout|expire/.test(text) && !/logon|login/.test(text)) {
        continue;
      }
      if (!/logon|login|auth|fsso|success|passed/.test(text)) continue;
      const u = normalizeShortUsername(extractScalarName(r?.user ?? r?.username ?? r?.srcname));
      const ip = String(r?.srcip || r?.ip || r?.ipaddr || '').trim();
      if (u && u !== '-' && !authStartsByUser.has(u.toLowerCase())) {
        authStartsByUser.set(u.toLowerCase(), tsMs);
      }
      if (ip && net.isIPv4(ip) && !authStartsByIp.has(ip)) {
        authStartsByIp.set(ip, tsMs);
      }
    }
  }

  if (vpnRows.length > 0) {
    vpnStartsByUser.clear();
    vpnStartsByIp.clear();
    const sorted = [...vpnRows]
      .map((r) => ({ r, tsMs: extractRowTsMs(r) }))
      .filter((x): x is { r: any; tsMs: number } => x.tsMs !== null)
      .sort((a, b) => b.tsMs - a.tsMs);

    for (const { r, tsMs } of sorted) {
      const text = `${String(r?.action || '')} ${String(r?.logdesc || '')} ${String(r?.status || '')}`.toLowerCase();
      if (/down|exit|fail|deny|error|delete-sa|disconnect|destroy|timeout|reject/.test(text)) {
        continue;
      }
      if (!/tunnel-up|ssl-login-ok|install-sa|ipsec-up|connect|negotiate|established|up/.test(text)) {
        continue;
      }
      const u = normalizeShortUsername(extractScalarName(r?.user ?? r?.xauthuser ?? r?.username));
      if (u && u !== '-' && !vpnStartsByUser.has(u.toLowerCase())) {
        vpnStartsByUser.set(u.toLowerCase(), tsMs);
      }
      for (const ipCand of [r?.tunnelip, r?.assignip, r?.vip, r?.remip, r?.srcip]) {
        const ip = String(ipCand || '').trim();
        if (ip && net.isIPv4(ip) && !vpnStartsByIp.has(ip)) {
          vpnStartsByIp.set(ip, tsMs);
        }
      }
    }
  }

  FORTI_EVENT_START_CACHE.set(cacheKey, {
    cachedAt: Date.now(),
    fetchedAuth: Boolean(fetchAuthNow || (cacheFresh && cached?.fetchedAuth)),
    fetchedVpn: Boolean(fetchVpnNow || (cacheFresh && cached?.fetchedVpn)),
    authStartsByUser,
    authStartsByIp,
    vpnStartsByUser,
    vpnStartsByIp,
  });

  return { authStartsByUser, authStartsByIp, vpnStartsByUser, vpnStartsByIp };
}

function extractResultsArray(payload: any): any[] {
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
  }
  if (Array.isArray(payload.details)) return payload.details;
  if (Array.isArray(payload.logs)) return payload.logs;
  return [];
}

export function extractFortiResultsFlex(payload: any): any[] {
  const arr = extractResultsArray(payload);
  if (arr.length > 0) return arr;
  if (payload?.results && typeof payload.results === 'object' && !Array.isArray(payload.results)) {
    const entries = Object.entries(payload.results);
    if (entries.length > 0 && entries.every(([, val]) => val && typeof val === 'object')) {
      return entries.map(([k, val]) => ({ ...(val as Record<string, any>), _key: k }));
    }
  }
  return [];
}

function buildFortiMonitorRowFingerprint(row: any): string {
  if (!row || typeof row !== 'object') return String(row ?? '');
  const id = row?.id ?? row?._key ?? '';
  const user = extractScalarName(row?.username ?? row?.user_name ?? row?.user ?? row?.xauth_user ?? row?.peerid);
  const ip = String(row?.ipaddr || row?.ip || row?.ipv4_address || row?.aip || row?.assigned_ip || row?.tun_id_str || '').trim();
  const remIp = String(row?.remote_host || row?.rgwy || row?.remote_gw || '').trim();
  const mac = String(row?.mac || '').trim().toLowerCase();
  const name = extractScalarName(row?.name);
  const ts = String(row?.start_time ?? row?.last_login_timestamp ?? row?.login_time ?? row?.last_login_time ?? '').trim();
  const iface = String(row?.srcintf || row?.intf || row?.detected_interface || '').trim();
  const composite = `${id}|${user}|${ip}|${remIp}|${mac}|${name}|${ts}|${iface}`;
  if (composite !== '|||||||') return composite;
  try {
    return JSON.stringify(row);
  } catch {
    return String(row);
  }
}

export interface PaginatedFortiMonitorResult {
  ok: boolean;
  data: any;
  rows: any[];
  httpCode: number | null;
  error?: string;
  latencyMs: number;
  usedPath: string;
  matchedCount: number | null;
  pagesFetched: number;
}

export type FortiMonitorRawRequester = (req: {
  relativePath: string;
  query?: Record<string, string>;
}) => Promise<{
  ok: boolean;
  data: any;
  httpCode: number | null;
  latencyMs: number;
  responseDateMs?: number;
}>;

/**
 * Fetches all rows from a FortiOS monitor list endpoint using `start` & `count` pagination,
 * handling FortiOS default 150-row page limits, `matched_count`/`limit_reached` envelopes,
 * older FortiOS builds that reject `start`/`count` with HTTP 400, and duplicate-page guards.
 */
export async function fetchPaginatedFortiMonitorRows(params: {
  connectorId: string;
  path: string;
  fallbackPath?: string;
  vdomQuery?: Record<string, string>;
  extraQuery?: Record<string, string>;
  pageSize?: number;
  maxPages?: number;
  maxRows?: number;
  onHttpDateMs?: (ms: number) => void;
  requester?: FortiMonitorRawRequester;
}): Promise<PaginatedFortiMonitorResult> {
  const pageSize = Math.max(50, Math.min(1000, params.pageSize ?? 500));
  const maxPages = Math.max(1, Math.min(30, params.maxPages ?? 12));
  const maxRows = Math.max(pageSize, params.maxRows ?? 5000);
  const requester: FortiMonitorRawRequester =
    params.requester ||
    ((req) =>
      invokeExternalApiConnector<any>(params.connectorId, {
        relativePath: req.relativePath,
        method: 'GET',
        query: req.query,
      }));

  const parseFortiErr = (resp: { ok: boolean; data: any; httpCode: number | null }) => {
    const fortiErr =
      resp.data &&
      typeof resp.data === 'object' &&
      String((resp.data as any).status || '').toLowerCase() === 'error'
        ? String((resp.data as any).cli_error || (resp.data as any).error || `FortiOS API error (${resp.httpCode})`)
        : '';
    const ok = resp.ok && !fortiErr;
    return { ok, fortiErr };
  };

  interface Page0Attempt {
    path: string;
    extra: Record<string, string>;
    paginated: boolean;
  }

  const attempts: Page0Attempt[] = [
    {
      path: params.path,
      extra: params.extraQuery || {},
      paginated: true,
    },
    {
      path: params.path,
      extra: params.extraQuery || {},
      paginated: false,
    },
  ];
  if (params.fallbackPath) {
    attempts.push({
      path: params.fallbackPath,
      extra: params.extraQuery || {},
      paginated: true,
    });
    attempts.push({
      path: params.fallbackPath,
      extra: params.extraQuery || {},
      paginated: false,
    });
    if (params.extraQuery && Object.keys(params.extraQuery).length > 0) {
      attempts.push({
        path: params.fallbackPath,
        extra: {},
        paginated: false,
      });
    }
  }

  let totalLatencyMs = 0;
  let chosenAttempt: Page0Attempt | null = null;
  let firstResp: { ok: boolean; data: any; httpCode: number | null; latencyMs: number; responseDateMs?: number } | null = null;
  let lastErr = '';

  for (const att of attempts) {
    const queryObj: Record<string, string> = {
      ...(params.vdomQuery || {}),
      ...att.extra,
      ...(att.paginated ? { start: '0', count: String(pageSize) } : {}),
    };
    try {
      const resp = await requester({
        relativePath: att.path,
        query: Object.keys(queryObj).length > 0 ? queryObj : undefined,
      });
      totalLatencyMs += resp.latencyMs || 0;
      if (resp.responseDateMs && params.onHttpDateMs) params.onHttpDateMs(resp.responseDateMs);
      const { ok, fortiErr } = parseFortiErr(resp);
      firstResp = resp;
      if (ok) {
        chosenAttempt = att;
        break;
      }
      lastErr =
        fortiErr ||
        (resp.httpCode === 401
          ? 'HTTP 401 Unauthorized (Check REST API token / Trusted Hosts)'
          : resp.httpCode === 403
          ? `HTTP 403 Forbidden (Admin profile lacks read access to ${att.path})`
          : `HTTP ${resp.httpCode}`);
      if (resp.httpCode === 401 || resp.httpCode === 403) {
        return {
          ok: false,
          data: resp.data,
          rows: [],
          httpCode: resp.httpCode,
          error: lastErr,
          latencyMs: totalLatencyMs,
          usedPath: att.path,
          matchedCount: null,
          pagesFetched: 1,
        };
      }
      // If not a parameter/route rejection, stop retrying variants
      if (resp.httpCode !== 400 && resp.httpCode !== 404 && !fortiErr) {
        break;
      }
    } catch (err: any) {
      lastErr = String(err?.message || 'Request failed');
      return {
        ok: false,
        data: null,
        rows: [],
        httpCode: null,
        error: lastErr,
        latencyMs: totalLatencyMs,
        usedPath: att.path,
        matchedCount: null,
        pagesFetched: 0,
      };
    }
  }

  if (!chosenAttempt || !firstResp) {
    return {
      ok: false,
      data: firstResp?.data ?? null,
      rows: [],
      httpCode: firstResp?.httpCode ?? null,
      error: lastErr || 'FortiOS monitor query failed',
      latencyMs: totalLatencyMs,
      usedPath: params.path,
      matchedCount: null,
      pagesFetched: firstResp ? 1 : 0,
    };
  }

  const allRows: any[] = [];
  const seenFingerprints = new Set<string>();
  const appendBatch = (batch: any[]): number => {
    let added = 0;
    for (const row of batch) {
      const fp = buildFortiMonitorRowFingerprint(row);
      if (seenFingerprints.has(fp)) continue;
      seenFingerprints.add(fp);
      allRows.push(row);
      added += 1;
    }
    return added;
  };

  let lastBatch = extractFortiResultsFlex(firstResp.data);
  appendBatch(lastBatch);
  const firstBatchLen = lastBatch.length;
  const implicitCapHit = firstBatchLen === 100 || firstBatchLen === 150 || firstBatchLen === 200;
  let matchedCount = toNullableNumber(firstResp.data?.matched_count ?? firstResp.data?.total);
  let limitReached = Boolean(firstResp.data?.limit_reached);
  let pagesFetched = 1;
  let offset = lastBatch.length;

  const hasMorePages = (): boolean => {
    if (!chosenAttempt?.paginated) return false;
    if (pagesFetched >= maxPages || allRows.length >= maxRows) return false;
    if (lastBatch.length === 0) return false;
    if (matchedCount !== null) return offset < matchedCount && allRows.length < matchedCount;
    // Continue across full pages when FortiOS reported limit_reached, filled pageSize, or hit a common implicit batch cap (100/150/200)
    return limitReached || lastBatch.length >= pageSize || (implicitCapHit && lastBatch.length === firstBatchLen);
  };

  while (hasMorePages()) {
    const queryObj: Record<string, string> = {
      ...(params.vdomQuery || {}),
      ...chosenAttempt.extra,
      start: String(offset),
      count: String(pageSize),
    };
    try {
      const nextResp = await requester({
        relativePath: chosenAttempt.path,
        query: queryObj,
      });
      totalLatencyMs += nextResp.latencyMs || 0;
      if (nextResp.responseDateMs && params.onHttpDateMs) params.onHttpDateMs(nextResp.responseDateMs);
      const { ok } = parseFortiErr(nextResp);
      if (!ok) break;
      pagesFetched += 1;
      lastBatch = extractFortiResultsFlex(nextResp.data);
      if (lastBatch.length === 0) break;
      const pageMatched = toNullableNumber(nextResp.data?.matched_count ?? nextResp.data?.total);
      if (pageMatched !== null) matchedCount = pageMatched;
      limitReached = Boolean(nextResp.data?.limit_reached);
      const added = appendBatch(lastBatch);
      if (added === 0) {
        // Firmware ignored `start` and returned identical page 0 rows
        break;
      }
      offset += lastBatch.length;
    } catch {
      break;
    }
  }

  const envelope =
    firstResp.data && typeof firstResp.data === 'object' && !Array.isArray(firstResp.data)
      ? {
          ...firstResp.data,
          results: allRows,
          matched_count: matchedCount ?? allRows.length,
        }
      : { results: allRows, matched_count: matchedCount ?? allRows.length };

  return {
    ok: true,
    data: envelope,
    rows: allRows,
    httpCode: firstResp.httpCode,
    latencyMs: totalLatencyMs,
    usedPath: chosenAttempt.path,
    matchedCount,
    pagesFetched,
  };
}

function protocolNumberToName(protoNum: number | null, rawProto?: unknown): string {
  const s = String(rawProto ?? '').trim().toUpperCase();
  if (s && !/^\d+$/.test(s)) return s;
  const num = protoNum ?? (s && /^\d+$/.test(s) ? Number(s) : null);
  if (num === 6) return 'TCP';
  if (num === 17) return 'UDP';
  if (num === 1) return 'ICMP';
  if (num === 58) return 'ICMPv6';
  if (num === 47) return 'GRE';
  if (num === 50) return 'ESP';
  if (num === 51) return 'AH';
  return num !== null && Number.isFinite(num) ? `PROTO-${num}` : 'IP';
}

const WELL_KNOWN_PORTS: Record<number, string> = {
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

function resolveReadableAppAndService(raw: any, protocol: string, dstPort: number | null): {
  service: string;
  app: string;
} {
  const rawService = extractScalarName(raw?.service);
  const rawApp = extractScalarName(raw?.application ?? raw?.app ?? raw?.app_name);
  const portLabel = dstPort ? WELL_KNOWN_PORTS[dstPort] || '' : '';
  const protoBase = protocol && protocol !== 'IP' ? protocol : dstPort ? 'TCP/UDP' : 'IP';

  const service =
    rawService && rawService.toUpperCase() !== 'ALL' && rawService.toUpperCase() !== 'IP'
      ? rawService
      : portLabel
      ? `${portLabel} (${protoBase}/${dstPort})`
      : dstPort
      ? `${protoBase}/${dstPort}`
      : protoBase;

  const app =
    rawApp && rawApp.toUpperCase() !== 'IP' && rawApp.toUpperCase() !== 'ALL'
      ? rawApp
      : portLabel
      ? `${portLabel} (${protoBase}/${dstPort})`
      : dstPort
      ? `${protoBase}/${dstPort}`
      : service;

  return { service, app };
}

function doesUsernameMatch(candidateRaw: string, targetNames: Set<string>): boolean {
  const c = String(candidateRaw || '').trim().toLowerCase();
  if (!c || targetNames.size === 0) return false;
  if (targetNames.has(c)) return true;
  const shortC = normalizeShortUsername(c).toLowerCase();
  if (shortC && targetNames.has(shortC)) return true;
  for (const t of targetNames) {
    if (normalizeShortUsername(t).toLowerCase() === shortC) return true;
  }
  return false;
}

function extractNativeHostOrDomain(raw: any): string {
  const candidates = [
    raw?.dhost,
    raw?.hostname,
    raw?.sni,
    raw?.fqdn,
    raw?.qname,
    raw?.dns_name,
    raw?.dns_query,
    raw?.dsthost,
    raw?.host,
    raw?.domain,
    raw?.app_host,
    raw?.dstname,
    raw?.server,
  ];
  for (const c of candidates) {
    const s = String(c || '').trim().replace(/\.$/, '');
    if (s && s !== '-' && !net.isIPv4(s) && !net.isIPv6(s)) {
      return s;
    }
  }
  const rawUrl = String(raw?.url || '').trim();
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
      const h = parsed.hostname.replace(/\.$/, '');
      if (h && !net.isIPv4(h) && !net.isIPv6(h)) return h;
    } catch {}
  }
  return '';
}

function ipv4ToUint32(ip: string): number {
  const parts = ip.split('.').map(Number);
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

function maskToPrefixLen(maskOrPrefix: string): number | null {
  const s = String(maskOrPrefix || '').trim();
  if (!s) return 32;
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s);
    return n >= 0 && n <= 32 ? n : null;
  }
  if (net.isIPv4(s)) {
    const num = ipv4ToUint32(s);
    let bits = 0;
    for (let i = 31; i >= 0; i--) {
      if ((num >>> i) & 1) bits++;
      else break;
    }
    return bits;
  }
  return null;
}

function buildCmdbAddressMap(rows: any[]): Map<string, { name: string; fqdn: string; net?: number; maskBits?: number }> {
  const map = new Map<string, { name: string; fqdn: string; net?: number; maskBits?: number }>();
  for (const obj of rows) {
    if (!obj || typeof obj !== 'object') continue;
    const name = String(obj.name || obj.q_origin_key || '').trim();
    const fqdn = String(obj.fqdn || '').trim();
    const subnet = String(obj.subnet || '').trim();
    if (subnet) {
      const parts = subnet.split(/\s+|\//);
      const ipPart = String(parts[0] || '').trim();
      const maskPart = String(parts[1] || '').trim();
      if (net.isIPv4(ipPart)) {
        const prefix = maskToPrefixLen(maskPart);
        if (prefix === 32) {
          if (!map.has(ipPart)) map.set(ipPart, { name, fqdn });
        } else if (prefix !== null && prefix >= 16 && prefix < 32 && name && name.toLowerCase() !== 'all') {
          const shift = 32 - prefix;
          const maskVal = shift >= 32 ? 0 : (0xffffffff << shift) >>> 0;
          map.set(`cidr:${ipPart}/${prefix}`, {
            name,
            fqdn,
            net: (ipv4ToUint32(ipPart) & maskVal) >>> 0,
            maskBits: prefix,
          });
        }
      }
    }
  }
  return map;
}

function findCmdbSubnetMatch(
  ip: string,
  addressMap: Map<string, { name: string; fqdn: string; net?: number; maskBits?: number }>
): { name: string; fqdn: string } | undefined {
  const exact = addressMap.get(ip);
  if (exact) return exact;
  if (!net.isIPv4(ip)) return undefined;
  const ipNum = ipv4ToUint32(ip);
  let bestPrefix = -1;
  let bestMatch: { name: string; fqdn: string } | undefined;
  for (const [k, v] of addressMap.entries()) {
    if (!k.startsWith('cidr:') || v.net === undefined || v.maskBits === undefined) continue;
    const shift = 32 - v.maskBits;
    const maskVal = shift >= 32 ? 0 : (0xffffffff << shift) >>> 0;
    if (((ipNum & maskVal) >>> 0) === v.net && v.maskBits > bestPrefix) {
      bestPrefix = v.maskBits;
      bestMatch = { name: v.name, fqdn: v.fqdn };
    }
  }
  return bestMatch;
}

function buildDnsDatabaseByIpMap(
  zones: any[]
): Map<string, Array<{ fqdn: string; recordType: string; domain: string }>> {
  const map = new Map<string, Array<{ fqdn: string; recordType: string; domain: string }>>();
  for (const z of zones) {
    if (!z || typeof z !== 'object') continue;
    const domain = String(z.domain || z.name || '').trim().replace(/\.$/, '');
    const entries = Array.isArray(z['dns-entries'])
      ? z['dns-entries']
      : Array.isArray(z.dns_entries)
      ? z.dns_entries
      : [];
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      if (String(entry.status || 'enable').toLowerCase() === 'disable') continue;
      const ip = String(entry.ip || '').trim();
      const rawHost = String(entry.hostname || '').trim().replace(/\.$/, '');
      const recType = String(entry.type || 'A').trim().toUpperCase();
      if (!net.isIPv4(ip) || !rawHost) continue;
      const fqdn =
        rawHost === '@'
          ? domain
          : rawHost.includes('.')
          ? rawHost
          : domain
          ? `${rawHost}.${domain}`
          : rawHost;
      if (!fqdn || net.isIPv4(fqdn)) continue;
      const list = map.get(ip) || [];
      if (!list.some((x) => x.fqdn.toLowerCase() === fqdn.toLowerCase())) {
        list.push({ fqdn, recordType: recType || 'A', domain });
        map.set(ip, list);
      }
    }
  }
  return map;
}

function buildVipByInternalIpMap(
  rows: any[]
): Map<string, Array<{ vipName: string; extIp: string }>> {
  const map = new Map<string, Array<{ vipName: string; extIp: string }>>();
  for (const vip of rows) {
    if (!vip || typeof vip !== 'object') continue;
    const vipName = String(vip.name || vip.q_origin_key || '').trim();
    const extIp = String(vip.extip || '').trim();
    const mappedArr = Array.isArray(vip.mappedip)
      ? vip.mappedip.map((m: any) => String(m?.range || m?.ip || m || '').trim())
      : [String(vip.mappedip || '').trim()];
    for (const mRange of mappedArr) {
      const mIp = mRange.split(/[-/\s]/)[0].trim();
      if (!net.isIPv4(mIp) || !vipName) continue;
      const list = map.get(mIp) || [];
      if (!list.some((x) => x.vipName === vipName)) {
        list.push({ vipName, extIp });
        map.set(mIp, list);
      }
    }
  }
  return map;
}

function extractConfiguredDnsServers(
  sysDnsData: any,
  sslSettingsData: any,
  ipsecPhase1Rows: any[]
): Set<string> {
  const servers = new Set<string>();
  const addIp = (val: unknown) => {
    const clean = String(val || '').trim();
    if (clean && clean !== '0.0.0.0' && net.isIPv4(clean)) {
      servers.add(clean);
    }
  };
  const sysRes = sysDnsData?.results && !Array.isArray(sysDnsData.results) ? sysDnsData.results : sysDnsData;
  if (sysRes && typeof sysRes === 'object') {
    addIp(sysRes.primary);
    addIp(sysRes.secondary);
  }
  const sslRes =
    sslSettingsData?.results && !Array.isArray(sslSettingsData.results)
      ? sslSettingsData.results
      : sslSettingsData;
  if (sslRes && typeof sslRes === 'object') {
    addIp(sslRes['dns-server1'] ?? sslRes.dns_server1);
    addIp(sslRes['dns-server2'] ?? sslRes.dns_server2);
    addIp(sslRes['wins-server1']);
    addIp(sslRes['wins-server2']);
  }
  for (const p1 of ipsecPhase1Rows || []) {
    if (!p1 || typeof p1 !== 'object') continue;
    addIp(p1['ipv4-dns-server1']);
    addIp(p1['ipv4-dns-server2']);
    addIp(p1['ipv4-dns-server3']);
  }
  return servers;
}

function extractDnsLogResolvedIps(raw: any, srcIp: string, dstIp: string): string[] {
  const found: string[] = [];
  const pushIp = (cand: string) => {
    const clean = cand.trim();
    if (clean && clean !== '0.0.0.0' && net.isIPv4(clean) && !found.includes(clean)) {
      found.push(clean);
    }
  };
  const explicitFields = [raw?.ipaddr, raw?.resolved_ip, raw?.addr, raw?.rdata, raw?.data];
  for (const field of explicitFields) {
    const s = String(field || '').trim();
    if (!s) continue;
    for (const part of s.split(/[\s,;]+/)) {
      const bare = part.split(/[:/]/)[0];
      pushIp(bare);
    }
  }
  if (found.length === 0 && typeof raw?.msg === 'string') {
    const matches = raw.msg.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) || [];
    for (const m of matches) {
      if (m !== srcIp && m !== dstIp) pushIp(m);
    }
  }
  return found;
}

function formatFortiLastUsed(rawVal: unknown): string | null {
  if (rawVal === null || rawVal === undefined || rawVal === '') return null;
  if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal > 0) {
    // FortiOS epoch seconds
    const ms = rawVal > 1e12 ? rawVal : rawVal * 1000;
    return new Date(ms).toISOString();
  }
  const s = String(rawVal).trim();
  if (/^\d+$/.test(s) && Number(s) > 0) {
    const n = Number(s);
    const ms = n > 1e12 ? n : n * 1000;
    return new Date(ms).toISOString();
  }
  return s || null;
}

function parseLogTimestamp(raw: any): string {
  const dateStr = String(raw?.date || '').trim();
  const timeStr = String(raw?.time || '').trim();
  if (dateStr && timeStr) {
    return `${dateStr} ${timeStr}`;
  }
  const eventTime = toNullableNumber(raw?.eventtime);
  if (eventTime && eventTime > 0) {
    const ms = eventTime > 1e15 ? Math.floor(eventTime / 1e6) : eventTime > 1e12 ? eventTime : eventTime * 1000;
    return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
  }
  if (raw?.timestamp) return String(raw.timestamp).trim();
  return '-';
}

// ============================================================================
// Connectors & HelpDesk Operator Credential Verification
// ============================================================================

export async function listAvailableFortigateConnectors(): Promise<HelpdeskFortigateConnectorOption[]> {
  const all = await listExternalApiIntegrationsRawFromDb();
  return all
    .filter((rec) => rec.enabled && rec.provider === 'fortigate')
    .map((rec) => ({
      id: rec.id,
      name: rec.name,
      slug: rec.slug,
      baseUrl: rec.baseUrl,
      authType: rec.authType,
      username: rec.username || '',
      verifySsl: rec.verifySsl,
      lastTestStatus: rec.lastTestStatus,
      lastTestedAt: rec.lastTestedAt,
      tags: Array.isArray(rec.tags) ? rec.tags : [],
      description: rec.description || '',
    }));
}

/**
 * Verifies the HelpDesk operator's own username & password authentically against
 * Local PostgreSQL PBKDF2 hash or Active Directory LDAP bind before running FortiGate actions.
 */
export async function verifyHelpdeskOperatorCredentials(params: {
  sessionUser: {
    userId: string;
    username: string;
    userType: 'local' | 'ad';
  };
  operatorUsername: string;
  operatorPassword: string;
  hasFullAccess?: boolean;
}): Promise<
  | { ok: true; verifiedVia: 'local' | 'ad'; verifiedUsername: string }
  | { ok: false; status: number; error: string; errorFa: string }
> {
  const cleanOpUser = String(params.operatorUsername || '').trim();
  const rawPass = String(params.operatorPassword || '');

  if (!cleanOpUser || !rawPass) {
    return {
      ok: false,
      status: 400,
      error: 'Operator username and password are required to run FortiGate operations.',
      errorFa: 'برای انجام عملیات در فورتی‌گیت، وارد کردن نام کاربری و رمز عبور خود اپراتور الزامی است.',
    };
  }

  const sessionShort = normalizeShortUsername(params.sessionUser.username).toLowerCase();
  const enteredShort = normalizeShortUsername(cleanOpUser).toLowerCase();

  if (
    !params.hasFullAccess &&
    enteredShort !== sessionShort &&
    cleanOpUser.toLowerCase() !== params.sessionUser.username.toLowerCase()
  ) {
    return {
      ok: false,
      status: 403,
      error: `Operator username "${cleanOpUser}" must match your signed-in account (${params.sessionUser.username}).`,
      errorFa: `نام کاربری واردشده («${cleanOpUser}») باید با حساب کاربری فعلی شما (${params.sessionUser.username}) مطابقت داشته باشد.`,
    };
  }

  let localRecord =
    (await findUserByUsername(cleanOpUser)) ||
    (enteredShort ? await findUserByUsername(enteredShort) : null);
  if (!localRecord && enteredShort === sessionShort && params.sessionUser.userId) {
    localRecord = await findUserById(params.sessionUser.userId);
  }

  if (localRecord && localRecord.password_hash && localRecord.password_salt) {
    if (localRecord.status === 'disabled') {
      return {
        ok: false,
        status: 403,
        error: 'Operator account is disabled.',
        errorFa: 'این حساب کاربری غیرفعال شده است.',
      };
    }
    const valid = verifyPassword(rawPass, localRecord.password_hash, localRecord.password_salt);
    if (!valid) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid operator password. Please re-enter your portal password.',
        errorFa: 'رمز عبور اپراتور اشتباه است. لطفاً رمز ورود خود را با دقت وارد کنید.',
      };
    }
    return { ok: true, verifiedVia: 'local', verifiedUsername: localRecord.username || cleanOpUser };
  }

  const adConfig = await getActiveDirectoryConfig().catch(() => null as any);
  if (adConfig?.server && String(adConfig.server).trim()) {
    const domainHint = cleanOpUser.includes('@')
      ? cleanOpUser.split('@')[1]
      : cleanOpUser.includes('\\')
      ? cleanOpUser.split('\\')[0]
      : adConfig.domain || '';
    try {
      const adAuth = await authenticateLdapUser(adConfig, cleanOpUser, rawPass, domainHint);
      if (adAuth.success) {
        return {
          ok: true,
          verifiedVia: 'ad',
          verifiedUsername: adAuth.user?.samAccountName || cleanOpUser,
        };
      }
      return {
        ok: false,
        status: 401,
        error: adAuth.error || 'Active Directory operator authentication failed.',
        errorFa:
          adAuth.message ||
          'احراز هویت اکتیو دایرکتوری برای نام کاربری و رمز اپراتور ناموفق بود.',
      };
    } catch (err: any) {
      return {
        ok: false,
        status: 502,
        error: `Could not reach Active Directory to verify operator password: ${err?.message || 'LDAP error'}`,
        errorFa: `عدم دسترسی به سرور اکتیو دایرکتوری برای تایید رمز اپراتور: ${err?.message || 'خطای LDAP'}`,
      };
    }
  }

  return {
    ok: false,
    status: 401,
    error: 'Operator credentials could not be verified against local directory or Active Directory.',
    errorFa: 'تایید نام کاربری و رمز اپراتور در دیتابیس لوکال یا اکتیو دایرکتوری امکان‌پذیر نشد.',
  };
}

// ============================================================================
// Fast 60s-Cached Active Directory Group Lookup for FortiGate User Inspection
// ============================================================================

type FortigateAdProfileResult = NonNullable<
  HelpdeskFortigateInspectionResult['adDirectoryProfile']
>;

const FG_AD_PROFILE_CACHE = new Map<
  string,
  { cachedAt: number; profile: FortigateAdProfileResult }
>();
const FG_AD_PROFILE_TTL_MS = 60_000;

function escapeLdapFilterValue(val: string): string {
  return String(val || '').replace(/[\\*()\0/]/g, (c) => {
    switch (c) {
      case '\\':
        return '\\5c';
      case '*':
        return '\\2a';
      case '(':
        return '\\28';
      case ')':
        return '\\29';
      case '\0':
        return '\\00';
      default:
        return '\\2f';
    }
  });
}

async function lookupFortigateUserAdProfile(params: {
  username: string;
  operatorUsername?: string;
  operatorPassword?: string;
}): Promise<FortigateAdProfileResult> {
  const rawUser = String(params.username || '').trim();
  const shortUser = normalizeShortUsername(rawUser);
  if (!shortUser) {
    return {
      queried: false,
      available: false,
      username: '',
      displayName: '',
      userPrincipalName: '',
      department: '',
      title: '',
      domainName: '',
      sourceDc: '',
      groups: [],
    };
  }

  const cacheKey = shortUser.toLowerCase();
  const now = Date.now();
  const cached = FG_AD_PROFILE_CACHE.get(cacheKey);
  if (cached && now - cached.cachedAt < (cached.profile.available ? FG_AD_PROFILE_TTL_MS : 15_000)) {
    return cached.profile;
  }

  const adConfig = await getActiveDirectoryConfig().catch(() => null as any);
  const opUser = String(params.operatorUsername || '').trim();
  const opPass = String(params.operatorPassword || '');
  const bindUser = String(adConfig?.bindUser || '').trim();
  const bindPass = String(adConfig?.bindPassword || '');

  const credPairs: Array<{ username: string; password: string }> = [];
  if (opUser && opPass) credPairs.push({ username: opUser, password: opPass });
  if (bindUser && bindPass && bindUser.toLowerCase() !== opUser.toLowerCase()) {
    credPairs.push({ username: bindUser, password: bindPass });
  }

  const domainHints = Array.from(
    new Set(
      [
        rawUser.includes('@') ? rawUser.split('@')[1] : '',
        rawUser.includes('\\') ? rawUser.split('\\')[0] : '',
        opUser.includes('@') ? opUser.split('@')[1] : '',
        opUser.includes('\\') ? opUser.split('\\')[0] : '',
        adConfig?.domain || '',
      ]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
    )
  );

  if (!adConfig?.server && domainHints.length === 0) {
    const res: FortigateAdProfileResult = {
      queried: true,
      available: false,
      username: shortUser,
      displayName: '',
      userPrincipalName: '',
      department: '',
      title: '',
      domainName: '',
      sourceDc: '',
      groups: [],
      error: 'Active Directory integration is not configured.',
    };
    FG_AD_PROFILE_CACHE.set(cacheKey, { cachedAt: now, profile: res });
    return res;
  }

  if (credPairs.length === 0) {
    return {
      queried: true,
      available: false,
      username: shortUser,
      displayName: '',
      userPrincipalName: '',
      department: '',
      title: '',
      domainName: String(adConfig?.domain || ''),
      sourceDc: String(adConfig?.server || ''),
      groups: [],
      error: 'No Active Directory bind credentials available for group lookup.',
    };
  }

  const runLdapQuery = async (): Promise<FortigateAdProfileResult> => {
    const { candidates } = await discoverDcHostsWithPdc({
      adConfig,
      domainHints,
    });
    if (candidates.length === 0) {
      return {
        queried: true,
        available: false,
        username: shortUser,
        displayName: '',
        userPrincipalName: '',
        department: '',
        title: '',
        domainName: String(adConfig?.domain || ''),
        sourceDc: '',
        groups: [],
        error: 'No reachable Active Directory Domain Controller resolved.',
      };
    }

    let lastErrors: string[] = [];
    for (const creds of credPairs) {
      const { session, errors } = await openAuthenticatedLdapSession({
        input: {
          targetUsername: shortUser,
          adminUsername: creds.username,
          adminPassword: creds.password,
          ldapProtocol: adConfig?.useSsl ? 'ldaps' : 'auto',
        },
        adConfig,
        dcCandidates: candidates.slice(0, 3),
        domainHints,
      });
      lastErrors = errors;
      if (!session) continue;

      try {
        const searchBase = adConfig?.userSearchBase || adConfig?.baseDn || session.defaultNamingContext;
        if (!searchBase) continue;
        const safeUser = escapeLdapFilterValue(shortUser);
        const safeRaw = escapeLdapFilterValue(rawUser);
        const filter =
          rawUser.includes('@')
            ? `(&(objectCategory=person)(objectClass=user)(|(sAMAccountName=${safeUser})(userPrincipalName=${safeRaw})))`
            : `(&(objectCategory=person)(objectClass=user)(|(sAMAccountName=${safeUser})(userPrincipalName=${safeUser}@*)))`;

        const entries = await ldapSearchEntries(session.client, searchBase, {
          scope: 'sub',
          filter,
          attributes: [
            'sAMAccountName',
            'displayName',
            'cn',
            'userPrincipalName',
            'department',
            'title',
            'memberOf',
            'primaryGroupID',
          ],
          sizeLimit: 3,
        });

        const entry = entries[0];
        if (!entry) {
          return {
            queried: true,
            available: false,
            username: shortUser,
            displayName: '',
            userPrincipalName: '',
            department: '',
            title: '',
            domainName: session.domainName,
            sourceDc: session.host,
            groups: [],
            error: `User "${shortUser}" not found in Active Directory (${session.domainName || session.host}).`,
          };
        }

        const sam = getFirstAttr(entry.attrs, 'sAMAccountName') || shortUser;
        const displayName = getFirstAttr(entry.attrs, 'displayName') || getFirstAttr(entry.attrs, 'cn') || sam;
        const upn = getFirstAttr(entry.attrs, 'userPrincipalName');
        const department = getFirstAttr(entry.attrs, 'department');
        const title = getFirstAttr(entry.attrs, 'title');

        const groups: Array<{ cn: string; dn: string; isPrimary?: boolean }> = getAllAttrs(
          entry.attrs,
          'memberOf'
        ).map((gDn) => ({
          cn: extractCnFromDn(gDn),
          dn: gDn,
        }));

        const primaryGroupId = getFirstAttr(entry.attrs, 'primaryGroupID');
        if (primaryGroupId === '513') {
          groups.unshift({
            cn: 'Domain Users',
            dn: `CN=Domain Users,CN=Users,${session.defaultNamingContext}`,
            isPrimary: true,
          });
        } else if (primaryGroupId) {
          let pgCn = `Primary Group (RID ${primaryGroupId})`;
          let pgDn = `RID:${primaryGroupId}`;
          const pgNum = Number(primaryGroupId);
          if (Number.isInteger(pgNum) && pgNum > 0 && session.defaultNamingContext) {
            try {
              const pgRows = await ldapSearchEntries(session.client, session.defaultNamingContext, {
                scope: 'sub',
                filter: `(&(objectCategory=group)(primaryGroupToken=${pgNum}))`,
                attributes: ['cn', 'sAMAccountName', 'distinguishedName'],
                sizeLimit: 2,
              });
              if (pgRows[0]) {
                pgCn =
                  getFirstAttr(pgRows[0].attrs, 'cn') ||
                  getFirstAttr(pgRows[0].attrs, 'sAMAccountName') ||
                  pgCn;
                pgDn = pgRows[0].dn || getFirstAttr(pgRows[0].attrs, 'distinguishedName') || pgDn;
              }
            } catch {}
          }
          groups.unshift({ cn: pgCn, dn: pgDn, isPrimary: true });
        }

        // Deduplicate preserving primary flag
        const deduped: Array<{ cn: string; dn: string; isPrimary?: boolean }> = [];
        const seenDn = new Set<string>();
        for (const g of groups) {
          const k = (g.dn || g.cn).toLowerCase();
          if (seenDn.has(k)) continue;
          seenDn.add(k);
          deduped.push(g);
        }

        return {
          queried: true,
          available: true,
          username: sam,
          displayName,
          userPrincipalName: upn,
          department,
          title,
          domainName: session.domainName,
          sourceDc: session.host,
          groups: deduped,
        };
      } finally {
        session.close();
      }
    }

    return {
      queried: true,
      available: false,
      username: shortUser,
      displayName: '',
      userPrincipalName: '',
      department: '',
      title: '',
      domainName: String(adConfig?.domain || ''),
      sourceDc: String(adConfig?.server || ''),
      groups: [],
      error: lastErrors[0] || 'Active Directory LDAP query failed.',
    };
  };

  try {
    const result = await Promise.race<FortigateAdProfileResult>([
      runLdapQuery(),
      new Promise<FortigateAdProfileResult>((resolve) =>
        setTimeout(
          () =>
            resolve({
              queried: true,
              available: false,
              username: shortUser,
              displayName: '',
              userPrincipalName: '',
              department: '',
              title: '',
              domainName: String(adConfig?.domain || ''),
              sourceDc: String(adConfig?.server || ''),
              groups: [],
              error: 'Active Directory group lookup timed out.',
            }),
          2800
        )
      ),
    ]);
    FG_AD_PROFILE_CACHE.set(cacheKey, { cachedAt: Date.now(), profile: result });
    if (FG_AD_PROFILE_CACHE.size > 400) {
      for (const [k, v] of FG_AD_PROFILE_CACHE.entries()) {
        if (Date.now() - v.cachedAt > FG_AD_PROFILE_TTL_MS) FG_AD_PROFILE_CACHE.delete(k);
      }
    }
    return result;
  } catch (err: any) {
    return {
      queried: true,
      available: false,
      username: shortUser,
      displayName: '',
      userPrincipalName: '',
      department: '',
      title: '',
      domainName: String(adConfig?.domain || ''),
      sourceDc: String(adConfig?.server || ''),
      groups: [],
      error: err?.message || 'Active Directory group lookup failed.',
    };
  }
}

// ============================================================================
// Core FortiGate Inspection Engine (With Single-Flight, CMDB Cache & DNS Enrichment)
// ============================================================================

export async function inspectFortigateUserAndTraffic(params: {
  connectorId: string;
  targetIp?: string;
  targetUsername?: string;
  vdom?: string;
  pollMode?: 'full' | 'live_metrics';
  adCredentials?: {
    username: string;
    password: string;
  };
  rateGuardMeta?: {
    limit: number;
    remaining: number;
    windowSeconds: number;
  };
}): Promise<HelpdeskFortigateInspectionResult> {
  const connectorId = String(params.connectorId || '').trim();
  const targetIp = String(params.targetIp || '').trim();
  const targetUsername = String(params.targetUsername || '').trim();
  const vdom = String(params.vdom || '').trim();
  const pollMode: 'full' | 'live_metrics' =
    params.pollMode === 'live_metrics' ? 'live_metrics' : 'full';

  if (!connectorId) {
    throw new Error('Please select a FortiGate API connector.');
  }
  if (!targetIp && !targetUsername) {
    throw new Error('Please provide a Target IP Address, a Target Username, or both.');
  }
  if (targetIp && !net.isIPv4(targetIp)) {
    throw new Error(`Invalid target IPv4 address "${targetIp}".`);
  }

  const flightKey = `${connectorId}|${vdom || 'default'}|${targetIp}|${targetUsername.toLowerCase()}|${pollMode}`;
  const existingFlight = INFLIGHT_INSPECTIONS.get(flightKey);
  if (existingFlight) {
    const shared = await existingFlight;
    return {
      ...shared,
      rateGuard: params.rateGuardMeta
        ? { ...params.rateGuardMeta, coalesced: true }
        : shared.rateGuard
        ? { ...shared.rateGuard, coalesced: true }
        : undefined,
    };
  }

  const runPromise = (async (): Promise<HelpdeskFortigateInspectionResult> => {
    const releaseSlot = await acquireConnectorSlot(connectorId);
    try {
      return await executeFortigateInspectionCore({
        connectorId,
        targetIp,
        targetUsername,
        vdom,
        pollMode,
        adCredentials: params.adCredentials,
        rateGuardMeta: params.rateGuardMeta,
      });
    } finally {
      releaseSlot();
    }
  })();

  INFLIGHT_INSPECTIONS.set(flightKey, runPromise);
  try {
    return await runPromise;
  } finally {
    INFLIGHT_INSPECTIONS.delete(flightKey);
  }
}

async function executeFortigateInspectionCore(params: {
  connectorId: string;
  targetIp: string;
  targetUsername: string;
  vdom: string;
  pollMode: 'full' | 'live_metrics';
  adCredentials?: {
    username: string;
    password: string;
  };
  rateGuardMeta?: {
    limit: number;
    remaining: number;
    windowSeconds: number;
  };
}): Promise<HelpdeskFortigateInspectionResult> {
  const startedAt = Date.now();
  const { connectorId, targetIp, targetUsername, vdom, pollMode } = params;

  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(connectorId);
  if (!connector || !connector.enabled || connector.provider !== 'fortigate') {
    throw new Error('Selected FortiGate API connector does not exist or is disabled.');
  }

  const vdomQuery = vdom ? { vdom } : undefined;
  const moduleDiagnostics: HelpdeskFortigateModuleDiagnostic[] = [];

  const observedHttpDatesMs: number[] = [];

  const callFg = async <T = any>(
    moduleName: HelpdeskFortigateModuleDiagnostic['module'],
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
        const fbResp = await invokeExternalApiConnector<T>(connector.id, {
          relativePath: fallbackPath,
          method: 'GET',
          query: retryQuery,
        });
        if (fbResp.responseDateMs) observedHttpDatesMs.push(fbResp.responseDateMs);
        if (fbResp.ok || fbResp.httpCode !== 404) {
          resp = fbResp;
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
            ? `HTTP 403 Forbidden (Admin profile lacks read access to ${usedPath})`
            : `HTTP ${resp.httpCode}`)
        : undefined;
      const arrCount = ok ? extractResultsArray(resp.data).length || (resp.data ? 1 : 0) : 0;
      moduleDiagnostics.push({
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
      moduleDiagnostics.push({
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
    moduleName: HelpdeskFortigateModuleDiagnostic['module'],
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
    moduleDiagnostics.push({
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

  const fetchFirewallAuthAdaptive = async (): Promise<{
    ok: boolean;
    data: any;
    httpCode: number | null;
    error?: string;
    latencyMs: number;
  }> => {
    const primary = await callFgPaginated(
      'firewall_auth',
      '/api/v2/monitor/user/firewall/select',
      { include_fsso: 'true', include_wad: 'true' },
      '/api/v2/monitor/user/firewall/select'
    );
    if (primary.ok && extractResultsArray(primary.data).length > 0) return primary;
    if (primary.ok) {
      const bare = await callFgPaginated(
        'firewall_auth',
        '/api/v2/monitor/user/firewall/select',
        undefined,
        '/api/v2/monitor/user/firewall'
      );
      if (bare.ok && extractResultsArray(bare.data).length > 0) return bare;
      return primary;
    }
    return callFgPaginated('firewall_auth', '/api/v2/monitor/user/firewall');
  };

  const fetchSessionsAdaptive = async (
    extraQuery?: Record<string, string>,
    suppressFailDiag = false
  ): Promise<{ ok: boolean; data: any; httpCode: number | null; error?: string; latencyMs: number }> => {
    const isTargeted = Boolean(extraQuery && Object.keys(extraQuery).length > 0);
    const defaultCount = isTargeted ? '500' : '800';
    const variants: Array<Record<string, string>> = [
      { count: defaultCount, ip_version: 'ip4', ...(extraQuery || {}) },
      { count: defaultCount, ...(extraQuery || {}) },
      { count: '300', ...(extraQuery || {}) },
      { count: '300', summary: 'true', ...(extraQuery || {}) },
    ];

    let lastResp: { ok: boolean; data: any; httpCode: number | null; error?: string; latencyMs: number } = {
      ok: false,
      data: null,
      httpCode: null,
      error: 'Session query failed',
      latencyMs: 0,
    };

    for (let idx = 0; idx < variants.length; idx++) {
      const q = variants[idx];
      const mergedQuery = { ...(vdomQuery || {}), ...q };
      try {
        const resp = await invokeExternalApiConnector<any>(connector.id, {
          relativePath: '/api/v2/monitor/firewall/session',
          method: 'GET',
          query: mergedQuery,
        });
        if (resp.responseDateMs) observedHttpDatesMs.push(resp.responseDateMs);
        const fortiErr =
          resp.data &&
          typeof resp.data === 'object' &&
          String((resp.data as any).status || '').toLowerCase() === 'error'
            ? String((resp.data as any).cli_error || (resp.data as any).error || `FortiOS API error (${resp.httpCode})`)
            : '';
        const ok = resp.ok && !fortiErr;
        if (ok) {
          const rows = extractResultsArray(resp.data);
          // Reject summary-only non-row responses when detailed session rows are available on another variant
          if (rows.length > 0 || !q.summary) {
            moduleDiagnostics.push({
              module: 'sessions',
              endpoint: `/api/v2/monitor/firewall/session${extraQuery?.srcip ? ' (srcip)' : extraQuery?.dstip ? ' (dstip)' : extraQuery?.username ? ' (user)' : ''}`,
              ok: true,
              httpCode: resp.httpCode,
              latencyMs: resp.latencyMs,
              recordCount: rows.length,
            });
            return { ok: true, data: resp.data, httpCode: resp.httpCode, latencyMs: resp.latencyMs };
          }
          lastResp = { ok: true, data: resp.data, httpCode: resp.httpCode, latencyMs: resp.latencyMs };
          break;
        }
        lastResp = {
          ok: false,
          data: resp.data,
          httpCode: resp.httpCode,
          error: fortiErr || `HTTP ${resp.httpCode}`,
          latencyMs: resp.latencyMs,
        };
        if (resp.httpCode === 401 || resp.httpCode === 403 || resp.httpCode === 404) {
          break;
        }
      } catch (err: any) {
        lastResp = {
          ok: false,
          data: null,
          httpCode: null,
          error: String(err?.message || 'Request failed'),
          latencyMs: 0,
        };
      }
    }

    if (!suppressFailDiag) {
      moduleDiagnostics.push({
        module: 'sessions',
        endpoint: '/api/v2/monitor/firewall/session',
        ok: lastResp.ok,
        httpCode: lastResp.httpCode,
        latencyMs: lastResp.latencyMs,
        recordCount: lastResp.ok ? extractResultsArray(lastResp.data).length : 0,
        ...(lastResp.error && !lastResp.ok ? { error: lastResp.error } : {}),
      });
    }
    return lastResp;
  };

  // Check 60s static CMDB cache for lightweight live_metrics polls
  const staticCacheKey = `${connector.id}|${vdom || 'root'}`;
  const cachedStatic =
    pollMode === 'live_metrics' ? STATIC_CMDB_CACHE.get(staticCacheKey) : undefined;
  const useCachedStatic = Boolean(
    cachedStatic && Date.now() - cachedStatic.cachedAt < STATIC_CMDB_TTL_MS
  );

  let sysStatusRes: { ok: boolean; data: any; httpCode: number | null; error?: string; latencyMs: number };
  let vdomListRes: any = null;
  let policyCmdbRows: any[] = [];
  let addressMap = new Map<string, { name: string; fqdn: string }>();
  let dnsDbByIp = new Map<string, Array<{ fqdn: string; recordType: string; domain: string }>>();
  let vipByInternalIp = new Map<string, Array<{ vipName: string; extIp: string }>>();
  let configuredDnsServers = new Set<string>();
  let authServers: HelpdeskFortigateAuthServerOption[] = [];
  let authGroupOptions: HelpdeskFortigateAuthGroupOption[] = [];
  let webUiStateData: any = null;
  let sysTimeData: any = null;
  let globalCmdbData: any = null;

  // Phase 1: Parallel fetch of live state + (when full/cache-miss) CMDB metadata
  const livePromises = [
    fetchFirewallAuthAdaptive(),
    callFgPaginated('fsso', '/api/v2/monitor/user/fsso', undefined, '/api/v2/monitor/user/fsso/select'),
    callFgPaginated(
      'devices',
      '/api/v2/monitor/user/device/query',
      undefined,
      '/api/v2/monitor/user/detected-device/select'
    ),
    callFg('banned', '/api/v2/monitor/user/banned/select'),
    callFgPaginated('ssl_vpn', '/api/v2/monitor/vpn/ssl', undefined, '/api/v2/monitor/vpn/ssl/select'),
    callFgPaginated('ipsec_vpn', '/api/v2/monitor/vpn/ipsec', undefined, '/api/v2/monitor/vpn/ipsec/select'),
    fetchSessionsAdaptive(),
  ] as const;

  let fwAuthRes: Awaited<(typeof livePromises)[0]>;
  let fssoRes: Awaited<(typeof livePromises)[1]>;
  let deviceRes: Awaited<(typeof livePromises)[2]>;
  let bannedRes: Awaited<(typeof livePromises)[3]>;
  let sslVpnRes: Awaited<(typeof livePromises)[4]>;
  let ipsecVpnRes: Awaited<(typeof livePromises)[5]>;
  let broadSessionRes: Awaited<(typeof livePromises)[6]>;
  let policyStatsMap = new Map<number, { hitCount: number; bytes: number; lastUsed: string | null }>();

  if (useCachedStatic && cachedStatic) {
    sysStatusRes = {
      ok: true,
      data: cachedStatic.sysStatusData,
      httpCode: 200,
      latencyMs: 0,
    };
    moduleDiagnostics.push({
      module: 'system',
      endpoint: '/api/v2/monitor/system/status (cached)',
      ok: true,
      httpCode: 200,
      latencyMs: 0,
      recordCount: 1,
      cached: true,
    });
    policyCmdbRows = cachedStatic.policies;
    addressMap = cachedStatic.addressMap;
    dnsDbByIp = cachedStatic.dnsDbByIp;
    vipByInternalIp = cachedStatic.vipByInternalIp;
    configuredDnsServers = cachedStatic.configuredDnsServers;
    authServers = cachedStatic.authServers;
    authGroupOptions = cachedStatic.authGroups || [];

    [fwAuthRes, fssoRes, deviceRes, bannedRes, sslVpnRes, ipsecVpnRes, broadSessionRes] =
      await Promise.all(livePromises);
  } else {
    const [
      sysStatusFetched,
      vdomFetched,
      fwA,
      fssoA,
      devA,
      banA,
      sslA,
      ipsA,
      polCmdbA,
      polStatsA,
      addrCmdbA,
      dnsDbCmdbA,
      vipCmdbA,
      sysDnsCmdbA,
      sslSettingsCmdbA,
      ipsecP1CmdbA,
      ldapCmdbA,
      radiusCmdbA,
      userGroupCmdbA,
      sessA,
      webUiStateA,
      sysTimeA,
      globalCmdbA,
    ] = await Promise.all([
      callFg('system', '/api/v2/monitor/system/status'),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/system/vdom',
        method: 'GET',
      }).catch(() => null),
      ...livePromises.slice(0, 6),
      callFg('policies', '/api/v2/cmdb/firewall/policy'),
      callFg('policy_stats', '/api/v2/monitor/firewall/policy').catch(() => ({
        ok: false,
        data: null,
        httpCode: null,
        latencyMs: 0,
      })),
      callFg('address_objects', '/api/v2/cmdb/firewall/address').catch(() => ({
        ok: false,
        data: null,
        httpCode: null,
        latencyMs: 0,
      })),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/system/dns-database',
        method: 'GET',
        query: vdomQuery,
      }).catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/firewall/vip',
        method: 'GET',
        query: vdomQuery,
      }).catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/system/dns',
        method: 'GET',
      }).catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/vpn.ssl/settings',
        method: 'GET',
        query: vdomQuery,
      }).catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/vpn.ipsec/phase1-interface',
        method: 'GET',
        query: vdomQuery,
      }).catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/user/ldap',
        method: 'GET',
        query: vdomQuery,
      }).catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/user/radius',
        method: 'GET',
        query: vdomQuery,
      }).catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/cmdb/user/group',
        method: 'GET',
        query: vdomQuery,
      }).catch(() => null),
      livePromises[6],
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
    ]);

    if (webUiStateA?.responseDateMs) observedHttpDatesMs.push(webUiStateA.responseDateMs);
    if (sysTimeA?.responseDateMs) observedHttpDatesMs.push(sysTimeA.responseDateMs);
    webUiStateData = webUiStateA?.ok ? webUiStateA.data : null;
    sysTimeData = sysTimeA?.ok ? sysTimeA.data : null;
    globalCmdbData = globalCmdbA?.ok ? globalCmdbA.data : null;

    sysStatusRes = sysStatusFetched;
    vdomListRes = vdomFetched;
    fwAuthRes = fwA;
    fssoRes = fssoA;
    deviceRes = devA;
    bannedRes = banA;
    sslVpnRes = sslA;
    ipsecVpnRes = ipsA;
    broadSessionRes = sessA;

    policyCmdbRows = extractResultsArray(polCmdbA.data);
    addressMap = buildCmdbAddressMap(extractResultsArray(addrCmdbA.data));
    dnsDbByIp = dnsDbCmdbA?.ok
      ? buildDnsDatabaseByIpMap(extractResultsArray(dnsDbCmdbA.data))
      : new Map();
    vipByInternalIp = vipCmdbA?.ok
      ? buildVipByInternalIpMap(extractResultsArray(vipCmdbA.data))
      : new Map();
    configuredDnsServers = extractConfiguredDnsServers(
      sysDnsCmdbA?.ok ? sysDnsCmdbA.data : null,
      sslSettingsCmdbA?.ok ? sslSettingsCmdbA.data : null,
      ipsecP1CmdbA?.ok ? extractResultsArray(ipsecP1CmdbA.data) : []
    );

    if (dnsDbCmdbA) {
      let dbEntryCount = 0;
      for (const arr of dnsDbByIp.values()) dbEntryCount += arr.length;
      moduleDiagnostics.push({
        module: 'dns_records',
        endpoint: '/api/v2/cmdb/system/dns-database',
        ok: Boolean(dnsDbCmdbA.ok),
        httpCode: dnsDbCmdbA.httpCode ?? null,
        latencyMs: dnsDbCmdbA.latencyMs || 0,
        recordCount: dbEntryCount,
      });
    }

    for (const st of extractResultsArray(polStatsA.data)) {
      const pid = toNullableNumber(st?.policyid);
      if (pid === null) continue;
      policyStatsMap.set(pid, {
        hitCount: toNumber(st?.hit_count ?? st?.hits, 0),
        bytes: toNumber(st?.bytes, 0),
        lastUsed: formatFortiLastUsed(st?.last_used),
      });
    }

    const ldapList = ldapCmdbA?.ok ? extractResultsArray(ldapCmdbA.data) : [];
    const radiusList = radiusCmdbA?.ok ? extractResultsArray(radiusCmdbA.data) : [];
    const srvList: HelpdeskFortigateAuthServerOption[] = [];
    for (const l of ldapList) {
      const n = String(l?.name || '').trim();
      if (n) srvList.push({ name: n, type: 'ldap', serverHost: String(l?.server || '').trim() });
    }
    for (const r of radiusList) {
      const n = String(r?.name || '').trim();
      if (n) srvList.push({ name: n, type: 'radius', serverHost: String(r?.server || '').trim() });
    }
    authServers = srvList;

    const groupCmdbList = userGroupCmdbA?.ok ? extractResultsArray(userGroupCmdbA.data) : [];
    const grpOpts: HelpdeskFortigateAuthGroupOption[] = [];
    for (const g of groupCmdbList) {
      const gn = String(g?.name || '').trim();
      if (!gn) continue;
      const gType = String(g?.['group-type'] || g?.group_type || 'firewall').trim();
      const members = Array.isArray(g?.member)
        ? g.member.map((m: any) => extractScalarName(m?.name ?? m)).filter(Boolean)
        : [];
      grpOpts.push({
        name: gn,
        groupType: gType,
        memberServers: members,
      });
    }
    authGroupOptions = grpOpts;

    if (ldapCmdbA || radiusCmdbA) {
      moduleDiagnostics.push({
        module: 'auth_servers',
        endpoint: '/api/v2/cmdb/user/ldap|radius',
        ok: Boolean(ldapCmdbA?.ok || radiusCmdbA?.ok),
        httpCode: ldapCmdbA?.httpCode ?? radiusCmdbA?.httpCode ?? null,
        latencyMs: Math.max(ldapCmdbA?.latencyMs || 0, radiusCmdbA?.latencyMs || 0),
        recordCount: srvList.length,
      });
    }

    const availableVdomsFromResp = vdomListRes?.ok
      ? extractResultsArray(vdomListRes.data)
          .map((v: any) => String(v?.name || '').trim())
          .filter(Boolean)
      : [];

    const initialCalibration = calibrateFortiClock({
      responseDatesMs: observedHttpDatesMs,
      webUiStateData,
      sysTimeData,
      globalCmdbData,
    });

    if (sysStatusRes.ok || policyCmdbRows.length > 0) {
      STATIC_CMDB_CACHE.set(staticCacheKey, {
        cachedAt: Date.now(),
        sysStatusData: sysStatusRes.data,
        availableVdoms: availableVdomsFromResp,
        policies: policyCmdbRows,
        addressMap,
        dnsDbByIp,
        vipByInternalIp,
        configuredDnsServers,
        authServers: srvList,
        authGroups: grpOpts,
        resolvedVdom: vdom || String(sysStatusRes.data?.vdom || 'root'),
        clockCalibration: initialCalibration,
      });
    }
  }

  const anyModuleOk = moduleDiagnostics.some((m) => m.ok);
  if (!anyModuleOk && !sysStatusRes.ok) {
    throw new Error(
      sysStatusRes.error ||
        'Unable to reach FortiGate REST API. Verify connector IP/URL, API key, and Trusted Hosts.'
    );
  }

  const sysData = sysStatusRes.data || {};
  const sysRes = sysData?.results || {};
  const availableVdoms = useCachedStatic && cachedStatic
    ? cachedStatic.availableVdoms
    : vdomListRes?.ok
    ? extractResultsArray(vdomListRes.data)
        .map((v: any) => String(v?.name || '').trim())
        .filter(Boolean)
    : [];

  const firewallSystem = {
    hostname: String(sysRes?.hostname || sysData?.hostname || connector.name || '').trim(),
    model: String(sysRes?.model_name || sysRes?.model || '').trim(),
    serial: String(sysData?.serial || sysRes?.serial || '').trim(),
    version: String(sysData?.version || '').trim(),
    build: sysData?.build !== undefined && sysData?.build !== null ? String(sysData.build) : '',
    vdom: vdom || String(sysData?.vdom || availableVdoms[0] || 'root'),
    availableVdoms,
  };

  // Seed identity correlation sets
  const candidateIps = new Set<string>();
  const vpnTunnelIps = new Set<string>();
  const candidateUsernames = new Set<string>();

  if (targetIp) candidateIps.add(targetIp);
  if (targetUsername) {
    candidateUsernames.add(targetUsername.toLowerCase());
    candidateUsernames.add(normalizeShortUsername(targetUsername).toLowerCase());
  }

  const rawAuthRows = [
    ...extractResultsArray(fwAuthRes.data).map((r) => ({ ...r, _src: 'firewall' })),
    ...extractResultsArray(fssoRes.data)
      .filter((r) => !isFssoCollectorStatusRow(r))
      .map((r) => ({ ...r, _src: 'fsso' })),
  ];
  const rawDeviceRows = extractResultsArray(deviceRes.data);
  const rawBannedRows = extractResultsArray(bannedRes.data);
  const rawSslRows = extractResultsArray(sslVpnRes.data);
  const rawIpsecRows = extractResultsArray(ipsecVpnRes.data);

  const getSslRowSubsessions = (row: any): any[] =>
    Array.isArray(row?.subsessions)
      ? row.subsessions
      : Array.isArray(row?.subsession)
      ? row.subsession
      : [];

  const getSslRowAssignedIps = (row: any): string[] => {
    const out: string[] = [];
    const subs = getSslRowSubsessions(row);
    for (const s of subs) {
      for (const cand of [s?.aip, s?.assigned_ip, s?.ip, s?.tunnel_ip, s?.framed_ip, s?.virtual_ip]) {
        const clean = String(cand || '').trim();
        if (clean && net.isIPv4(clean)) out.push(clean);
      }
    }
    for (const cand of [row?.aip, row?.assigned_ip, row?.tunnel_ip, row?.framed_ip, row?.virtual_ip]) {
      const clean = String(cand || '').trim();
      if (clean && net.isIPv4(clean)) out.push(clean);
    }
    return Array.from(new Set(out));
  };

  const getIpsecRowSelectorIps = (row: any): string[] => {
    const selectorIps: string[] = [];
    const proxyList = Array.isArray(row?.proxyid) ? row.proxyid : [];
    for (const p2 of proxyList) {
      const srcs = Array.isArray(p2?.proxy_src) ? p2.proxy_src : [];
      for (const s of srcs) {
        const range = String(s?.subnet || s?.ip || '').split(/[\s/]/)[0].trim();
        if (range && net.isIPv4(range)) selectorIps.push(range);
      }
    }
    return selectorIps;
  };

  // Reusable identity cross-reference pass across auth, devices, SSL-VPN & IPsec tables
  const correlateIdentityFromTables = () => {
    for (const row of rawAuthRows) {
      const rIp = String(row?.ipaddr || row?.ip || '').trim();
      const rUser = extractScalarName(row?.username ?? row?.user_name ?? row?.user);
      if (
        (rIp && candidateIps.has(rIp)) ||
        (candidateUsernames.size > 0 && doesUsernameMatch(rUser, candidateUsernames))
      ) {
        if (rIp && net.isIPv4(rIp)) candidateIps.add(rIp);
        if (rUser) {
          candidateUsernames.add(rUser.toLowerCase());
          candidateUsernames.add(normalizeShortUsername(rUser).toLowerCase());
        }
      }
    }

    for (const row of rawDeviceRows) {
      const dIp = String(row?.ipv4_address || row?.ip || row?.ipaddr || '').trim();
      const dUser = extractScalarName(row?.user ?? row?.username);
      if (
        (dIp && candidateIps.has(dIp)) ||
        (candidateUsernames.size > 0 && doesUsernameMatch(dUser, candidateUsernames))
      ) {
        if (dIp && net.isIPv4(dIp)) candidateIps.add(dIp);
        if (dUser) {
          candidateUsernames.add(dUser.toLowerCase());
          candidateUsernames.add(normalizeShortUsername(dUser).toLowerCase());
        }
      }
    }

    for (const row of rawSslRows) {
      const uName = extractScalarName(row?.user_name ?? row?.username ?? row?.user ?? row?.xauth_user);
      const remIp = String(row?.remote_host || row?.src || row?.remote_ip || row?.client_ip || '').trim();
      const subIps = getSslRowAssignedIps(row);

      const ipHit =
        (remIp && candidateIps.has(remIp)) || subIps.some((sip) => candidateIps.has(sip));
      const userHit = candidateUsernames.size > 0 && doesUsernameMatch(uName, candidateUsernames);
      if (ipHit || userHit) {
        if (uName) {
          candidateUsernames.add(uName.toLowerCase());
          candidateUsernames.add(normalizeShortUsername(uName).toLowerCase());
        }
        if (remIp && net.isIPv4(remIp)) candidateIps.add(remIp);
        for (const sip of subIps) {
          candidateIps.add(sip);
          vpnTunnelIps.add(sip);
        }
      }
    }

    for (const row of rawIpsecRows) {
      const xUser = extractScalarName(
        row?.xauth_user ?? row?.xauthuser ?? row?.user ?? row?.username ?? row?.peerid
      );
      const rgwy = String(row?.rgwy || row?.remote_gw || '').trim();
      const dialupIp = String(
        row?.tun_id_str || row?.tun_id || row?.assigned_ip || row?.virtual_ip || ''
      ).trim();
      const selectorIps = getIpsecRowSelectorIps(row);
      const ipHit =
        (rgwy && candidateIps.has(rgwy)) ||
        (dialupIp && candidateIps.has(dialupIp)) ||
        selectorIps.some((ip) => candidateIps.has(ip));
      const userHit = candidateUsernames.size > 0 && doesUsernameMatch(xUser, candidateUsernames);
      if (ipHit || userHit) {
        if (xUser) {
          candidateUsernames.add(xUser.toLowerCase());
          candidateUsernames.add(normalizeShortUsername(xUser).toLowerCase());
        }
        if (net.isIPv4(rgwy)) candidateIps.add(rgwy);
        if (net.isIPv4(dialupIp)) {
          candidateIps.add(dialupIp);
          vpnTunnelIps.add(dialupIp);
        }
        for (const sip of selectorIps) {
          candidateIps.add(sip);
          vpnTunnelIps.add(sip);
        }
      }
    }
  };

  correlateIdentityFromTables();

  // Phase 2: Targeted session lookup for discovered IPs + targetUsername + (when pollMode === 'full') FortiGate retained traffic logs
  const rawSessionsMap = new Map<string, any>();
  const addRawSessions = (list: any[]) => {
    for (const s of list) {
      if (!s || typeof s !== 'object') continue;
      const key = extractSessionId(s);
      if (!rawSessionsMap.has(key)) rawSessionsMap.set(key, s);
    }
  };
  addRawSessions(extractResultsArray(broadSessionRes.data));

  const targetedCalls: Array<Promise<{ ok: boolean; data: any } | null>> = [];
  const targetedIpList = Array.from(candidateIps).slice(0, 4);
  for (const ip of targetedIpList) {
    targetedCalls.push(fetchSessionsAdaptive({ srcip: ip }, true).catch(() => null));
  }
  for (const ip of targetedIpList.slice(0, 2)) {
    targetedCalls.push(fetchSessionsAdaptive({ count: '250', dstip: ip }, true).catch(() => null));
  }
  if (targetUsername) {
    const shortU = normalizeShortUsername(targetUsername);
    if (shortU) {
      targetedCalls.push(
        fetchSessionsAdaptive({ count: '400', username: shortU }, true).catch(() => null)
      );
    }
  }
  if (targetedCalls.length > 0) {
    const tResults = await Promise.all(targetedCalls);
    for (const tRes of tResults) {
      if (tRes?.ok) addRawSessions(extractResultsArray(tRes.data));
    }
  }

  for (const s of rawSessionsMap.values()) {
    const sIp = String(s.saddr || s.src || s.srcip || s.src_ip || '').trim();
    const sUser = extractScalarName(s.username ?? s.user ?? s.user_name ?? s.auth_user);
    if (candidateIps.has(sIp) && sUser) {
      candidateUsernames.add(sUser.toLowerCase());
      candidateUsernames.add(normalizeShortUsername(sUser).toLowerCase());
    }
    if (candidateUsernames.size > 0 && sUser && doesUsernameMatch(sUser, candidateUsernames) && net.isIPv4(sIp)) {
      candidateIps.add(sIp);
    }
  }

  // Re-run identity cross-referencing now that session lookups may have uncovered extra user<->IP links
  correlateIdentityFromTables();

  // Query FortiGate's own Retained Traffic Logs & DNS UTM Logs (Disk -> Memory -> FortiAnalyzer) ONLY on full inspect
  let rawRetainedLogRows: any[] = [];
  let rawDnsUtmLogRows: any[] = [];
  let retainedLogSource: 'disk' | 'memory' | 'fortianalyzer' | 'none' | 'skipped_live_poll' =
    pollMode === 'live_metrics' ? 'skipped_live_poll' : 'none';
  let retainedLogError: string | undefined;

  if (pollMode === 'full') {
    const primaryVpnIp = Array.from(vpnTunnelIps)[0] || '';
    const primaryFilterIp = targetIp || primaryVpnIp || Array.from(candidateIps)[0] || '';
    const primaryFilterUser = targetUsername || Array.from(candidateUsernames)[0] || '';
    const logFilterExpr = primaryFilterIp
      ? `srcip==${primaryFilterIp}`
      : primaryFilterUser
      ? `user==${primaryFilterUser}`
      : '';
    const denyFilterExpr = primaryFilterIp
      ? `srcip==${primaryFilterIp};action==deny`
      : primaryFilterUser
      ? `user==${primaryFilterUser};action==deny`
      : 'action==deny';
    const utmBlockFilterExpr = primaryFilterIp
      ? `srcip==${primaryFilterIp};utmaction==block`
      : primaryFilterUser
      ? `user==${primaryFilterUser};utmaction==block`
      : 'utmaction==block';

    const logCandidates: Array<{
      source: 'disk' | 'memory' | 'fortianalyzer';
      path: string;
    }> = [
      { source: 'disk', path: '/api/v2/log/disk/traffic/forward' },
      { source: 'memory', path: '/api/v2/log/memory/traffic/forward' },
      { source: 'fortianalyzer', path: '/api/v2/log/fortianalyzer/traffic/forward' },
    ];

    const seenLogKeys = new Set<string>();
    const appendUniqueLogs = (rows: any[], forceUtmBlock?: boolean) => {
      for (const r of rows) {
        if (!r || typeof r !== 'object') continue;
        const normalizedRow = forceUtmBlock
          ? {
              ...r,
              action: String(r?.action || 'blocked').toLowerCase() === 'blocked' ? 'utm-block' : String(r?.action || 'utm-block'),
              utmaction: String(r?.utmaction || r?.action || 'blocked'),
              dstip: r?.dstip || r?.dst || r?.daddr || '',
              dhost: r?.dhost || r?.hostname || '',
            }
          : r;
        const k = [
          String(normalizedRow?.logid || ''),
          String(normalizedRow?.eventtime || `${normalizedRow?.date || ''}_${normalizedRow?.time || ''}`),
          String(normalizedRow?.sessionid || ''),
          String(normalizedRow?.srcip || normalizedRow?.saddr || ''),
          String(normalizedRow?.srcport || normalizedRow?.sport || ''),
          String(normalizedRow?.dstip || normalizedRow?.daddr || ''),
          String(normalizedRow?.dstport || normalizedRow?.dport || ''),
          String(normalizedRow?.policyid ?? ''),
          String(normalizedRow?.action || ''),
          String(normalizedRow?.utmaction || ''),
        ].join('|');
        if (!seenLogKeys.has(k)) {
          seenLogKeys.add(k);
          rawRetainedLogRows.push(normalizedRow);
        }
      }
    };

    let activeLogSource: 'disk' | 'memory' | 'fortianalyzer' | null = null;
    for (const cand of logCandidates) {
      let logRes = await callFg(
        'traffic_logs',
        cand.path,
        logFilterExpr ? { rows: '250', filter: logFilterExpr } : { rows: '250' }
      );
      if (!logRes.ok && logFilterExpr && logRes.httpCode === 400) {
        logRes = await callFg('traffic_logs', cand.path, { rows: '250' });
      }
      if (logRes.ok) {
        const rows = extractResultsArray(logRes.data);
        if (!activeLogSource) activeLogSource = cand.source;
        if (retainedLogSource === 'none') {
          retainedLogSource = cand.source;
        }
        if (rows.length > 0) {
          appendUniqueLogs(rows);
          retainedLogSource = cand.source;
          retainedLogError = undefined;
          activeLogSource = cand.source;
          break;
        }
      } else if (!retainedLogError && logRes.error && logRes.httpCode !== 404) {
        retainedLogError = `${cand.source}: ${logRes.error}`;
      }
    }

    // Explicitly query Policy Deny, UTM-Blocked, and UTM DNS logs (+ VPN tunnel IP forward logs if distinct from primaryFilterIp)
    const denyStore = activeLogSource || 'memory';
    const denyForwardPath = `/api/v2/log/${denyStore}/traffic/forward`;
    const dnsLogPath = `/api/v2/log/${denyStore}/utm/dns`;
    const vpnFilterExpr = primaryVpnIp && primaryVpnIp !== primaryFilterIp ? `srcip==${primaryVpnIp}` : '';
    const dnsFilterExpr = vpnFilterExpr || logFilterExpr;

    const [denyRes, utmBlkRes, wfBlkRes, vpnFwdRes, dnsUtmRes] = await Promise.all([
      callFg('traffic_logs', denyForwardPath, { rows: '120', filter: denyFilterExpr }).catch(() => null),
      callFg('traffic_logs', denyForwardPath, { rows: '80', filter: utmBlockFilterExpr }).catch(() => null),
      callFg('traffic_logs', `/api/v2/log/${denyStore}/utm/webfilter`, {
        rows: '80',
        ...(logFilterExpr ? { filter: logFilterExpr } : {}),
      }).catch(() => null),
      vpnFilterExpr
        ? callFg('traffic_logs', denyForwardPath, { rows: '180', filter: vpnFilterExpr }).catch(() => null)
        : Promise.resolve(null),
      callFg('dns_records', dnsLogPath, {
        rows: '160',
        ...(dnsFilterExpr ? { filter: dnsFilterExpr } : {}),
      }).catch(() => null),
    ]);

    if (vpnFwdRes?.ok) {
      const vRows = extractResultsArray(vpnFwdRes.data);
      if (vRows.length > 0) {
        appendUniqueLogs(vRows);
        if (retainedLogSource === 'none') retainedLogSource = denyStore;
      }
    }
    if (dnsUtmRes?.ok) {
      rawDnsUtmLogRows = extractResultsArray(dnsUtmRes.data);
    } else if (dnsUtmRes && dnsUtmRes.httpCode === 400 && dnsFilterExpr) {
      const fallbackDnsRes = await callFg('dns_records', dnsLogPath, { rows: '160' }).catch(() => null);
      if (fallbackDnsRes?.ok) {
        rawDnsUtmLogRows = extractResultsArray(fallbackDnsRes.data);
      }
    }

    if (denyRes?.ok) {
      const dRows = extractResultsArray(denyRes.data);
      if (dRows.length > 0) {
        appendUniqueLogs(dRows);
        if (retainedLogSource === 'none') retainedLogSource = denyStore;
      }
    }
    if (utmBlkRes?.ok) {
      const uRows = extractResultsArray(utmBlkRes.data);
      if (uRows.length > 0) {
        appendUniqueLogs(uRows);
        if (retainedLogSource === 'none') retainedLogSource = denyStore;
      }
    }
    if (wfBlkRes?.ok) {
      const wRows = extractResultsArray(wfBlkRes.data).filter((w: any) => {
        const wa = String(w?.action || '').toLowerCase();
        return wa.includes('block') || wa.includes('deny') || wa.includes('drop');
      });
      if (wRows.length > 0) {
        appendUniqueLogs(wRows, true);
        if (retainedLogSource === 'none') retainedLogSource = denyStore;
      }
    }
  }

  // Calibrate FortiGate clock & local timezone offset (using HTTP Date header, web-ui/state, system/time & log eventtime vs local wall clock)
  const clockCalibration = calibrateFortiClock({
    baseCalibration: useCachedStatic && cachedStatic ? cachedStatic.clockCalibration : null,
    responseDatesMs: observedHttpDatesMs,
    webUiStateData,
    sysTimeData,
    globalCmdbData,
    logRows: [...rawRetainedLogRows, ...rawDnsUtmLogRows],
  });
  const cachedStaticEntry = STATIC_CMDB_CACHE.get(staticCacheKey);
  if (cachedStaticEntry) {
    cachedStaticEntry.clockCalibration = clockCalibration;
  }
  const fgNowMs = getEffectiveFgNowMs(clockCalibration);

  // Filter final auth records (merge duplicate username+IP across firewall & FSSO so duration is never masked)
  const matchedAuthMap = new Map<string, HelpdeskFortigateAuthRecord>();
  for (const row of rawAuthRows) {
    const ipAddress = String(row?.ipaddr || row?.ip || '').trim();
    const username = extractScalarName(row?.username ?? row?.user_name ?? row?.user).trim();
    const match =
      (ipAddress && candidateIps.has(ipAddress)) ||
      (username && doesUsernameMatch(username, candidateUsernames));
    if (!match) continue;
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
    const rowExpiry = toNullableNumber(row?.expiry ?? row?.expire ?? row?.expiry_sec);
    const rowTx = toNumber(row?.sentbyte ?? row?.sent_bytes ?? row?.tx_bytes, 0);
    const rowRx = toNumber(row?.rcvdbyte ?? row?.rcvd_bytes ?? row?.rx_bytes, 0);
    const dedupKey = `${normalizeShortUsername(username).toLowerCase() || '-'}|${ipAddress || '-'}`;
    const existing = matchedAuthMap.get(dedupKey);
    if (existing) {
      for (const g of groups) {
        if (!existing.groups.includes(g)) existing.groups.push(g);
      }
      if (existing.id === null || existing.id === undefined) existing.id = row?.id ?? null;
      if (rowDuration !== null && (existing.durationSec === null || rowDuration > existing.durationSec)) {
        existing.durationSec = rowDuration;
      }
      if (rowExpiry !== null && (existing.expirySec === null || rowExpiry > existing.expirySec)) {
        existing.expirySec = rowExpiry;
      }
      existing.txBytes = Math.max(existing.txBytes, rowTx);
      existing.rxBytes = Math.max(existing.rxBytes, rowRx);
      if (existing.server === '-' && (row?.server || row?.auth_server)) {
        existing.server = String(row.server || row.auth_server).trim();
      }
    } else {
      matchedAuthMap.set(dedupKey, {
        id: row?.id ?? null,
        username: username || '-',
        groups,
        ipAddress: ipAddress || '-',
        sourceInterface: String(row?.srcintf || row?.intf || '-').trim(),
        method:
          String(row?.method || row?.auth_type || (row?._src === 'fsso' ? 'FSSO' : 'Firewall Auth')).trim(),
        server: String(row?.server || row?.auth_server || '-').trim(),
        durationSec: rowDuration,
        expirySec: rowExpiry,
        txBytes: rowTx,
        rxBytes: rowRx,
        vdom: String(row?.vdom || firewallSystem.vdom || 'root').trim(),
      });
    }
  }
  const matchedAuthRecords: HelpdeskFortigateAuthRecord[] = Array.from(matchedAuthMap.values());

  // Filter matched detected devices
  const matchedDevices: HelpdeskFortigateDetectedDevice[] = [];
  const seenDevKeys = new Set<string>();
  for (const row of rawDeviceRows) {
    const dIp = String(row?.ipv4_address || row?.ip || row?.ipaddr || '').trim();
    const dMac = String(row?.mac || '').trim();
    const dUser = String(row?.user || row?.username || '').trim();
    const match =
      (dIp && candidateIps.has(dIp)) ||
      (dUser && doesUsernameMatch(dUser, candidateUsernames));
    if (!match) continue;
    const dedup = `${dIp}|${dMac.toLowerCase()}`;
    if (seenDevKeys.has(dedup)) continue;
    seenDevKeys.add(dedup);
    matchedDevices.push({
      ipAddress: dIp || '-',
      macAddress: dMac || '-',
      hostname: String(row?.hostname || row?.host || '').trim(),
      osName: String(row?.os_name || '').trim(),
      osVersion: String(row?.os_version || '').trim(),
      hardwareVendor: String(row?.hardware_vendor || '').trim(),
      hardwareType: String(row?.hardware_type || '').trim(),
      detectedInterface: String(row?.detected_interface || row?.interface || '').trim(),
      username: dUser,
      isOnline: row?.is_online !== undefined ? Boolean(row.is_online) : true,
      lastSeen: row?.last_seen ? String(row.last_seen) : null,
    });
  }

  // Filter banned / quarantined
  const bannedDetails: Array<{ ip: string; cause: string; remainingSec: number | null }> = [];
  for (const row of rawBannedRows) {
    const bIp = String(row?.ip_address || row?.ip || '').trim();
    if (bIp && candidateIps.has(bIp)) {
      bannedDetails.push({
        ip: bIp,
        cause: String(row?.cause || 'Security Policy / Quarantine').trim(),
        remainingSec: toNullableNumber(row?.expires || row?.remaining),
      });
    }
  }

  // Build VPN tunnels list
  const matchedTunnels: HelpdeskFortigateVpnTunnel[] = [];
  const matchedTunnelNames = new Set<string>();
  for (const row of rawSslRows) {
    const uName = extractScalarName(row?.user_name ?? row?.username ?? row?.user ?? row?.xauth_user);
    const remIp = String(row?.remote_host || row?.src || row?.remote_ip || row?.client_ip || '').trim();
    const subs =
      getSslRowSubsessions(row).length > 0 ? getSslRowSubsessions(row) : [row];
    const rowIps = getSslRowAssignedIps(row);
    const anyIpMatch = rowIps.some((aip) => candidateIps.has(aip));
    const match =
      (remIp && candidateIps.has(remIp)) ||
      anyIpMatch ||
      (uName && doesUsernameMatch(uName, candidateUsernames));
    if (!match) continue;

    matchedTunnelNames.add(`ssl.${(firewallSystem.vdom || 'root').toLowerCase()}`);

    for (const sub of subs) {
      const modeRaw = String(sub?.mode || row?.mode || 'tunnel').toLowerCase();
      const isWeb = modeRaw.includes('web');
      const aip =
        String(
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
      if (aip && net.isIPv4(aip)) vpnTunnelIps.add(aip);
      const sslGroups = extractAllFortiGroups({ ...row, ...sub });
      matchedTunnels.push({
        vpnType: isWeb ? 'ssl_vpn_web' : 'ssl_vpn_tunnel',
        isFortiClientLikely: !isWeb,
        tunnelName: isWeb ? 'SSL-VPN Web Portal' : 'FortiClient SSL-VPN Tunnel',
        username: uName || '-',
        userGroup: sslGroups.join(', '),
        userGroups: sslGroups,
        assignedTunnelIp: aip || '-',
        remotePublicIp: remIp || '-',
        remotePort: toNullableNumber(sub?.port || row?.port),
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
        txBytes: toNumber(sub?.out_bytes ?? row?.out_bytes ?? sub?.tx_bytes, 0),
        rxBytes: toNumber(sub?.in_bytes ?? row?.in_bytes ?? sub?.rx_bytes, 0),
        phase2Selectors: [],
      });
    }
  }

  for (const row of rawIpsecRows) {
    const xUser = extractScalarName(
      row?.xauth_user ?? row?.xauthuser ?? row?.user ?? row?.username ?? row?.peerid
    );
    const rgwy = String(row?.rgwy || row?.remote_gw || '').trim();
    const dialupIp = String(
      row?.tun_id_str || row?.tun_id || row?.assigned_ip || row?.virtual_ip || ''
    ).trim();
    const selectorIps = getIpsecRowSelectorIps(row);
    const proxyList = Array.isArray(row?.proxyid) ? row.proxyid : [];
    const selectors = proxyList.map((p2: any) => ({
      name: extractScalarName(p2?.p2name ?? p2?.name) || '-',
      status: String(p2?.status || 'up').trim(),
      srcSubnet: toStringArray(p2?.proxy_src?.map?.((x: any) => x?.subnet || x?.ip)).join(', ') || '-',
      dstSubnet: toStringArray(p2?.proxy_dst?.map?.((x: any) => x?.subnet || x?.ip)).join(', ') || '-',
    }));
    const match =
      (rgwy && candidateIps.has(rgwy)) ||
      (dialupIp && candidateIps.has(dialupIp)) ||
      selectorIps.some((ip) => candidateIps.has(ip)) ||
      (xUser && doesUsernameMatch(xUser, candidateUsernames));
    if (!match) continue;
    const tName = extractScalarName(row?.name) || 'IPsec VPN';
    matchedTunnelNames.add(tName.toLowerCase());
    if (row?.parent) matchedTunnelNames.add(String(row.parent).trim().toLowerCase());
    if (dialupIp && net.isIPv4(dialupIp)) vpnTunnelIps.add(dialupIp);
    for (const sip of selectorIps) vpnTunnelIps.add(sip);
    const isDialup = Boolean(xUser || selectorIps.length > 0 || tName.includes('_'));
    const ipsecGroups = extractAllFortiGroups(row);
    const firstP2Creation = proxyList[0]?.creation_time;

    matchedTunnels.push({
      vpnType: isDialup ? 'ipsec_dialup' : 'ipsec_tunnel',
      isFortiClientLikely: isDialup,
      tunnelName: tName,
      username: xUser || '-',
      userGroup: ipsecGroups.join(', '),
      userGroups: ipsecGroups,
      assignedTunnelIp: dialupIp || selectorIps[0] || '-',
      remotePublicIp: rgwy || '-',
      remotePort: toNullableNumber(row?.rport),
      twoFactorAuth: null,
      status: selectors.some((s) => s.status.toLowerCase() === 'up') ? 'up' : String(row?.status || 'up'),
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
      txBytes: toNumber(row?.outgoing_bytes ?? row?.out_bytes, 0),
      rxBytes: toNumber(row?.incoming_bytes ?? row?.in_bytes, 0),
      phase2Selectors: selectors,
    });
  }

  // Event-log fallback when monitor endpoints omit auth or VPN timestamps/durations (e.g. passive FSSO / older FortiOS)
  const needAuthEventRecovery = matchedAuthRecords.some((r) => r.durationSec === null || r.durationSec === 0);
  const needVpnEventRecovery = matchedTunnels.some((t) => t.durationSec === null || t.durationSec === 0);
  if (needAuthEventRecovery || needVpnEventRecovery) {
    const recoveredStarts = await recoverFortiEventStartTimes({
      connectorId: connector.id,
      vdom: firewallSystem.vdom,
      needAuth: needAuthEventRecovery,
      needVpn: needVpnEventRecovery,
      preferredStore:
        retainedLogSource === 'disk' || retainedLogSource === 'memory' || retainedLogSource === 'fortianalyzer'
          ? retainedLogSource
          : undefined,
      tzOffsetMinutes: clockCalibration.tzOffsetMinutes,
      bypassCache: pollMode === 'full',
    }).catch(() => null);

    if (recoveredStarts) {
      for (const rec of matchedAuthRecords) {
        if (rec.durationSec === null || rec.durationSec === 0) {
          const shortU = normalizeShortUsername(rec.username).toLowerCase();
          const startMs =
            (shortU && shortU !== '-' ? recoveredStarts.authStartsByUser.get(shortU) : undefined) ??
            (rec.ipAddress !== '-' ? recoveredStarts.authStartsByIp.get(rec.ipAddress) : undefined);
          if (startMs !== undefined) {
            const elapsed = Math.max(0, Math.floor((fgNowMs - startMs) / 1000));
            if (elapsed > 0 || rec.durationSec === null) rec.durationSec = elapsed;
          }
        }
      }
      for (const tun of matchedTunnels) {
        if (tun.durationSec === null || tun.durationSec === 0) {
          const shortU = normalizeShortUsername(tun.username).toLowerCase();
          const startMs =
            (shortU && shortU !== '-' ? recoveredStarts.vpnStartsByUser.get(shortU) : undefined) ??
            (tun.assignedTunnelIp !== '-' ? recoveredStarts.vpnStartsByIp.get(tun.assignedTunnelIp) : undefined) ??
            (tun.remotePublicIp !== '-' ? recoveredStarts.vpnStartsByIp.get(tun.remotePublicIp) : undefined);
          if (startMs !== undefined) {
            const elapsed = Math.max(0, Math.floor((fgNowMs - startMs) / 1000));
            if (elapsed > 0 || tun.durationSec === null) tun.durationSec = elapsed;
          }
        }
      }
    }
  }

  // Policy CMDB lookup map
  const policyMap = new Map<number, any>();
  for (const p of policyCmdbRows) {
    const pid = toNullableNumber(p?.policyid);
    if (pid !== null) policyMap.set(pid, p);
  }

  // Build normalized active sessions + pre-collect unresolved destination IPs for bounded PTR DNS lookup
  const matchedRawSessions: any[] = [];
  for (const raw of rawSessionsMap.values()) {
    const srcIp = String(raw?.saddr || raw?.src || raw?.srcip || raw?.src_ip || raw?.source || '').trim();
    const dstIp = String(raw?.daddr || raw?.dst || raw?.dstip || raw?.dst_ip || raw?.dest || '').trim();
    const sUser = extractScalarName(raw?.username ?? raw?.user ?? raw?.user_name ?? raw?.auth_user);
    const matchesIp =
      (srcIp && (candidateIps.has(srcIp) || vpnTunnelIps.has(srcIp))) ||
      (dstIp && (candidateIps.has(dstIp) || vpnTunnelIps.has(dstIp)));
    const matchesUser = sUser && doesUsernameMatch(sUser, candidateUsernames);
    if (matchesIp || matchesUser) {
      matchedRawSessions.push(raw);
    }
  }

  const matchedRawLogs: Array<{ raw: any; srcIp: string; dstIp: string }> = [];
  for (const raw of rawRetainedLogRows) {
    const lSrcIp = String(raw?.srcip || raw?.src || raw?.saddr || '').trim();
    const lDstIp = String(raw?.dstip || raw?.dst || raw?.daddr || '').trim();
    const lUser = String(raw?.user || raw?.unauthuser || raw?.username || '').trim();
    const matchesIp =
      (lSrcIp && (candidateIps.has(lSrcIp) || vpnTunnelIps.has(lSrcIp))) ||
      (lDstIp && (candidateIps.has(lDstIp) || vpnTunnelIps.has(lDstIp)));
    const matchesUser = lUser && doesUsernameMatch(lUser, candidateUsernames);
    if (matchesIp || matchesUser) {
      matchedRawLogs.push({ raw, srcIp: lSrcIp, dstIp: lDstIp });
    }
  }

  // Index ALL FortiGate discovered endpoints/servers across the firewall (ipv4 -> hostname)
  const deviceHostByIp = new Map<string, string>();
  for (const row of rawDeviceRows) {
    const dIp = String(row?.ipv4_address || row?.ip || row?.ipaddr || '').trim();
    const dHost = String(row?.hostname || row?.host || '').trim().replace(/\.$/, '');
    if (dIp && net.isIPv4(dIp) && dHost && !net.isIPv4(dHost) && !deviceHostByIp.has(dIp)) {
      deviceHostByIp.set(dIp, dHost);
    }
  }

  // Index authentic DNS resolutions from FortiGate UTM DNS logs (qname <-> resolved IPv4)
  const dnsLogByIp = new Map<
    string,
    {
      fqdns: Set<string>;
      recordType: string;
      lastSeen: string;
      srcIp: string;
      srcIntf: string;
      dstIntf: string;
      policyId: number | null;
      policyName: string;
      hits: number;
    }
  >();
  for (const row of rawDnsUtmLogRows) {
    if (!row || typeof row !== 'object') continue;
    const dSrcIp = String(row?.srcip || row?.src || row?.saddr || '').trim();
    const dDstIp = String(row?.dstip || row?.dst || row?.daddr || '').trim();
    const dUser = extractScalarName(row?.user ?? row?.unauthuser ?? row?.username);
    const matchesTarget =
      (dSrcIp && (candidateIps.has(dSrcIp) || vpnTunnelIps.has(dSrcIp))) ||
      (dUser && doesUsernameMatch(dUser, candidateUsernames));
    if (!matchesTarget) continue;

    const qname = String(row?.qname || row?.domain || row?.dhost || row?.hostname || '')
      .trim()
      .replace(/\.$/, '');
    if (!qname || net.isIPv4(qname) || net.isIPv6(qname)) continue;

    const qtype = String(row?.qtype || 'A').trim().toUpperCase();
    const ts = parseLogTimestamp(row);
    const resolvedIps = extractDnsLogResolvedIps(row, dSrcIp, dDstIp);
    const dSrcIntf = extractScalarName(row?.srcintf) || '-';
    const dDstIntf = extractScalarName(row?.dstintf) || '-';
    const dPid = toNullableNumber(row?.policyid ?? row?.policy_id);
    const dPolObj = dPid !== null ? policyMap.get(dPid) : null;
    const dPolName =
      extractScalarName(row?.policyname ?? dPolObj?.name) ||
      (dPid !== null ? `Policy #${dPid}` : '');

    for (const rIp of resolvedIps) {
      if (configuredDnsServers.has(rIp) && qname.toLowerCase().includes('dns')) continue;
      const entry = dnsLogByIp.get(rIp) || {
        fqdns: new Set<string>(),
        recordType: qtype ? `DNS ${qtype}` : 'DNS A',
        lastSeen: ts,
        srcIp: dSrcIp,
        srcIntf: dSrcIntf,
        dstIntf: dDstIntf,
        policyId: dPid,
        policyName: dPolName,
        hits: 0,
      };
      entry.fqdns.add(qname);
      entry.hits += 1;
      if (ts !== '-' && (entry.lastSeen === '-' || ts > entry.lastSeen)) {
        entry.lastSeen = ts;
      }
      dnsLogByIp.set(rIp, entry);
    }
  }

  // Enrich unresolved destination IPs (prioritizing internal VPN paths & top bytes) using real bounded Reverse DNS PTR
  const ipsNeedingPtr = new Set<string>();
  const hasKnownRecord = (ip: string, nativeHost: string) =>
    Boolean(
      nativeHost ||
        dnsLogByIp.has(ip) ||
        dnsDbByIp.has(ip) ||
        vipByInternalIp.has(ip) ||
        addressMap.get(ip)?.fqdn ||
        deviceHostByIp.has(ip)
    );

  const sortedForPtr = [...matchedRawSessions].sort((a, b) => {
    const ab = toNumber(a?.sentbyte ?? a?.sent_bytes ?? a?.tx_bytes, 0) + toNumber(a?.rcvdbyte ?? a?.rcvd_bytes ?? a?.rx_bytes, 0);
    const bb = toNumber(b?.sentbyte ?? b?.sent_bytes ?? b?.tx_bytes, 0) + toNumber(b?.rcvdbyte ?? b?.rcvd_bytes ?? b?.rx_bytes, 0);
    return bb - ab;
  });
  for (const raw of sortedForPtr) {
    if (ipsNeedingPtr.size >= 24) break;
    const srcIp = String(raw?.saddr || raw?.src || raw?.srcip || raw?.src_ip || raw?.source || '').trim();
    const dstIp = String(raw?.daddr || raw?.dst || raw?.dstip || raw?.dst_ip || raw?.dest || '').trim();
    const nativeHost = extractNativeHostOrDomain(raw);
    if (dstIp && net.isIPv4(dstIp) && !hasKnownRecord(dstIp, nativeHost)) {
      ipsNeedingPtr.add(dstIp);
    }
    if (srcIp && net.isIPv4(srcIp) && isPrivateOrInternalIpv4(srcIp) && !vpnTunnelIps.has(srcIp) && !hasKnownRecord(srcIp, '')) {
      ipsNeedingPtr.add(srcIp);
    }
  }
  for (const item of matchedRawLogs) {
    if (ipsNeedingPtr.size >= 36) break;
    if (item.dstIp && net.isIPv4(item.dstIp) && !hasKnownRecord(item.dstIp, extractNativeHostOrDomain(item.raw))) {
      ipsNeedingPtr.add(item.dstIp);
    }
  }
  for (const dnsIp of configuredDnsServers) {
    if (ipsNeedingPtr.size >= 40) break;
    if (net.isIPv4(dnsIp) && !hasKnownRecord(dnsIp, '')) {
      ipsNeedingPtr.add(dnsIp);
    }
  }

  const ptrMap = new Map<string, string>();
  if (ipsNeedingPtr.size > 0) {
    await Promise.all(
      Array.from(ipsNeedingPtr).map(async (ip) => {
        const ptr = await reverseDnsBounded(ip);
        if (ptr) ptrMap.set(ip, ptr);
      })
    );
  }

  const resolveInternalRecordDetails = (
    ip: string,
    rawObj: any
  ): {
    host: string;
    label: string;
    dnsRecords: string[];
    recordType?: string;
    recordSource?: HelpdeskFortigateInternalPathEntry['recordSource'];
  } => {
    const recordsOrdered: string[] = [];
    const seenLower = new Set<string>();
    const addRec = (val: string) => {
      const clean = String(val || '').trim().replace(/\.$/, '');
      if (!clean || clean === '-' || net.isIPv4(clean) || net.isIPv6(clean)) return;
      const low = clean.toLowerCase();
      if (!seenLower.has(low)) {
        seenLower.add(low);
        recordsOrdered.push(clean);
      }
    };

    const nativeHost = extractNativeHostOrDomain(rawObj);
    const dnsLogEntry = ip ? dnsLogByIp.get(ip) : undefined;
    const dnsDbEntries = ip ? dnsDbByIp.get(ip) || [] : [];
    const vipEntries = ip ? vipByInternalIp.get(ip) || [] : [];
    const exactCmdb = ip ? addressMap.get(ip) : undefined;
    const cmdbMatch = exactCmdb || (ip ? findCmdbSubnetMatch(ip, addressMap) : undefined);
    const devHost = ip ? deviceHostByIp.get(ip) || '' : '';
    const ptr = ip ? ptrMap.get(ip) || '' : '';

    // 1. FortiGate DNS UTM logs (exact qname -> resolved IP)
    if (dnsLogEntry) {
      for (const fqdn of dnsLogEntry.fqdns) addRec(fqdn);
    }
    // 2. FortiGate Internal DNS Database records
    for (const dbRec of dnsDbEntries) {
      addRec(dbRec.fqdn);
    }
    // 3. Session / forward log native SNI / HTTP Host / dhost
    if (nativeHost) {
      addRec(nativeHost);
    }
    // 4. CMDB Firewall Address FQDN
    if (exactCmdb?.fqdn) {
      addRec(exactCmdb.fqdn);
    }
    // 5. Device inventory hostname
    if (devHost) {
      addRec(devHost);
    }
    // 6. Reverse DNS PTR
    if (ptr) {
      addRec(ptr);
    }

    let primarySource: HelpdeskFortigateInternalPathEntry['recordSource'] | undefined;
    let primaryType: string | undefined;

    if (dnsLogEntry && dnsLogEntry.fqdns.size > 0) {
      primarySource = 'dns_log';
      primaryType = dnsLogEntry.recordType || 'DNS A';
    } else if (dnsDbEntries.length > 0) {
      primarySource = 'dns_db';
      primaryType = `DNS-DB (${dnsDbEntries[0].recordType || 'A'})`;
    } else if (nativeHost) {
      primarySource = 'session_host';
      primaryType = rawObj?.sni ? 'SNI / TLS' : rawObj?.url ? 'HTTP Host' : 'Host Header';
    } else if (exactCmdb?.fqdn) {
      primarySource = 'cmdb';
      primaryType = 'CMDB FQDN';
    } else if (vipEntries.length > 0) {
      primarySource = 'vip';
      primaryType = 'VIP Map';
    } else if (devHost) {
      primarySource = 'device';
      primaryType = 'Device Host';
    } else if (ptr) {
      primarySource = 'ptr';
      primaryType = 'PTR';
    } else if (cmdbMatch?.name && cmdbMatch.name !== ip) {
      primarySource = 'cmdb';
      primaryType = 'CMDB Object';
    }

    const host = recordsOrdered[0] || '';
    const vipLabel = vipEntries[0]?.vipName || '';
    const cmdbLabel = cmdbMatch?.name && cmdbMatch.name !== ip && cmdbMatch.name !== host ? cmdbMatch.name : '';
    const label = cmdbLabel || (vipLabel && vipLabel !== host ? vipLabel : '');

    return {
      host,
      label,
      dnsRecords: recordsOrdered.slice(0, 8),
      recordType: primaryType,
      recordSource: primarySource,
    };
  };

  const resolveDestinationInfo = (dstIp: string, rawObj: any): { host: string; label: string } => {
    const details = resolveInternalRecordDetails(dstIp, rawObj);
    return { host: details.host, label: details.label };
  };

  // Aggregate sessions, policies, apps, destinations, and VPN internal paths
  const sessions: HelpdeskFortigateSessionEntry[] = [];
  const policyLiveAgg = new Map<number, { sessionCount: number; txBytes: number; rxBytes: number }>();
  const policyHistAgg = new Map<
    number,
    { count: number; denyCount: number; txBytes: number; rxBytes: number; lastTs: string | null }
  >();

  const destAggMap = new Map<
    string,
    {
      dstIp: string;
      dstHostname: string;
      dstAddressLabel: string;
      ports: Set<number>;
      isInternal: boolean;
      service: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
    }
  >();

  const appAggMap = new Map<
    string,
    {
      name: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      hosts: Map<string, { ip: string; address: string; port: number | null; bytes: number }>;
    }
  >();

  const internalPathMap = new Map<
    string,
    {
      destinationIp: string;
      destinationHostname: string;
      destinationAddressLabel: string;
      dnsRecords: Set<string>;
      recordType?: string;
      recordSource?: HelpdeskFortigateInternalPathEntry['recordSource'];
      destinationPorts: Set<number>;
      services: Set<string>;
      applications: Set<string>;
      protocols: Set<string>;
      srcTunnelIp: string;
      srcInterface: string;
      dstInterface: string;
      policyIds: Set<number>;
      policyNames: Set<string>;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
    }
  >();

  const dnsResolverSummaryMap = new Map<
    string,
    {
      dnsServerIp: string;
      dnsServerHostname: string;
      queryCount: number;
      txBytes: number;
      rxBytes: number;
    }
  >();
  let filteredDnsServerFlowsCount = 0;

  const isPureDnsResolverFlow = (targetPort: number | null, svc: string, appName: string): boolean => {
    if (targetPort === 53) return true;
    if (targetPort === null) {
      const sU = svc.trim().toUpperCase();
      const aU = appName.trim().toUpperCase();
      if (sU === 'DNS' || aU === 'DNS') return true;
    }
    return false;
  };

  const histDestAggMap = new Map<
    string,
    {
      dstIp: string;
      dstHostname: string;
      dstAddressLabel: string;
      ports: Set<number>;
      isInternal: boolean;
      service: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      lastSeen: string;
    }
  >();

  const histAppAggMap = new Map<
    string,
    {
      name: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      lastSeen: string;
      hosts: Map<string, { ip: string; address: string; port: number | null; bytes: number }>;
    }
  >();

  const histInternalPathMap = new Map<
    string,
    {
      destinationIp: string;
      destinationHostname: string;
      destinationAddressLabel: string;
      dnsRecords: Set<string>;
      recordType?: string;
      recordSource?: HelpdeskFortigateInternalPathEntry['recordSource'];
      destinationPorts: Set<number>;
      services: Set<string>;
      applications: Set<string>;
      protocols: Set<string>;
      srcTunnelIp: string;
      srcInterface: string;
      dstInterface: string;
      policyIds: Set<number>;
      policyNames: Set<string>;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      lastSeen: string;
    }
  >();

  let totalTxBytes = 0;
  let totalRxBytes = 0;
  let wanSessionCount = 0;
  let internalSessionCount = 0;

  for (const raw of matchedRawSessions) {
    const srcIp = String(raw?.saddr || raw?.src || raw?.srcip || raw?.src_ip || raw?.source || '').trim();
    const dstIp = String(raw?.daddr || raw?.dst || raw?.dstip || raw?.dst_ip || raw?.dest || '').trim();
    const sUser = extractScalarName(raw?.username ?? raw?.user ?? raw?.user_name ?? raw?.auth_user);
    const srcIntf = extractScalarName(raw?.srcintf ?? raw?.sintf ?? raw?.src_intf);
    const dstIntf = extractScalarName(raw?.dstintf ?? raw?.dintf ?? raw?.dst_intf);

    const pid = toNullableNumber(raw?.policyid ?? raw?.policy_id ?? raw?.policy);
    const policyObj = pid !== null ? policyMap.get(pid) : null;
    const policyName =
      extractScalarName(policyObj?.name ?? raw?.policyname ?? raw?.policy_name) ||
      (pid !== null ? `Policy #${pid}` : 'Implicit / System');

    const { txBytes: rawTxBytes, rxBytes: rawRxBytes } = extractSessionBytes(raw);
    const isSrcUserSide =
      (srcIp && (candidateIps.has(srcIp) || vpnTunnelIps.has(srcIp))) ||
      (sUser && doesUsernameMatch(sUser, candidateUsernames));
    const isDstUserSide =
      dstIp && (candidateIps.has(dstIp) || vpnTunnelIps.has(dstIp));
    const flipDirection = !isSrcUserSide && Boolean(isDstUserSide);
    const txBytes = flipDirection ? rawRxBytes : rawTxBytes;
    const rxBytes = flipDirection ? rawTxBytes : rawRxBytes;

    const totBytes = txBytes + rxBytes;
    const protoNum = toNullableNumber(raw?.proto ?? raw?.protocol);
    const protocol = protocolNumberToName(
      protoNum,
      raw?.proto_name ?? raw?.protocol_name ?? raw?.proto ?? raw?.protocol
    );
    const dstPort = toNullableNumber(raw?.dport ?? raw?.dstport);
    const srcPort = toNullableNumber(raw?.sport ?? raw?.srcport);
    const { host: dstHost, label: dstLabel } = resolveDestinationInfo(dstIp, raw);
    const { service, app } = resolveReadableAppAndService(raw, protocol, dstPort);
    const appCat = extractScalarName(raw?.app_cat ?? raw?.appcat);
    const natIp = extractScalarName(raw?.nat ?? raw?.natip);
    const isNat = Boolean(natIp && natIp !== srcIp && natIp !== '0.0.0.0');

    const isSslOrIpsecIntf =
      isVpnInterfaceName(srcIntf, matchedTunnelNames) ||
      isVpnInterfaceName(dstIntf, matchedTunnelNames) ||
      vpnTunnelIps.has(srcIp) ||
      vpnTunnelIps.has(dstIp);
    const isInternalDst = Boolean(dstIp && isPrivateOrInternalIpv4(dstIp));

    if (isInternalDst) internalSessionCount++;
    else wanSessionCount++;

    totalTxBytes += txBytes;
    totalRxBytes += rxBytes;

    sessions.push({
      sessionId: extractSessionId(raw),
      srcIp: srcIp || '-',
      srcPort,
      dstIp: dstIp || '-',
      dstPort,
      dstHostname: dstHost,
      dstAddressLabel: dstLabel,
      protocol,
      protocolNumber: protoNum,
      service,
      application: app,
      appCategory: appCat,
      username: sUser || '-',
      srcInterface: srcIntf || '-',
      dstInterface: dstIntf || '-',
      policyId: pid,
      policyName,
      natIp,
      natPort: toNullableNumber(raw?.natport),
      isNat,
      isVpnTraffic: isSslOrIpsecIntf,
      isInternalDestination: isInternalDst,
      txBytes,
      rxBytes,
      totalBytes: totBytes,
      txPackets: toNumber(raw?.sentpkt ?? raw?.tx_packets, 0),
      rxPackets: toNumber(raw?.rcvdpkt ?? raw?.rx_packets, 0),
      durationSec: resolveFortiDurationSec({
        durationCandidates: [raw?.duration, raw?.duration_sec, raw?.age, raw?.session_duration],
        timestampCandidates: [raw?.start_time, raw?.start],
        referenceNowMs: fgNowMs,
        tzOffsetMinutes: clockCalibration.tzOffsetMinutes,
        uptimeSec: clockCalibration.uptimeSec,
      }),
      expirySec: toNullableNumber(raw?.expiry ?? raw?.expire ?? raw?.timeout),
    });

    if (pid !== null) {
      const agg = policyLiveAgg.get(pid) || { sessionCount: 0, txBytes: 0, rxBytes: 0 };
      agg.sessionCount += 1;
      agg.txBytes += txBytes;
      agg.rxBytes += rxBytes;
      policyLiveAgg.set(pid, agg);
    }

    if (dstIp) {
      const dAgg = destAggMap.get(dstIp) || {
        dstIp,
        dstHostname: dstHost,
        dstAddressLabel: dstLabel,
        ports: new Set<number>(),
        isInternal: isInternalDst,
        service,
        sessionCount: 0,
        txBytes: 0,
        rxBytes: 0,
      };
      dAgg.sessionCount += 1;
      dAgg.txBytes += txBytes;
      dAgg.rxBytes += rxBytes;
      if (dstPort !== null) dAgg.ports.add(dstPort);
      if (!dAgg.dstHostname && dstHost) dAgg.dstHostname = dstHost;
      if (!dAgg.dstAddressLabel && dstLabel) dAgg.dstAddressLabel = dstLabel;
      destAggMap.set(dstIp, dAgg);
    }

    const appKey = app || service || protocol;
    const aAgg = appAggMap.get(appKey) || {
      name: appKey,
      sessionCount: 0,
      txBytes: 0,
      rxBytes: 0,
      hosts: new Map(),
    };
    aAgg.sessionCount += 1;
    aAgg.txBytes += txBytes;
    aAgg.rxBytes += rxBytes;
    if (dstIp) {
      const hKey = `${dstIp}:${dstPort ?? ''}`;
      const existingHost = aAgg.hosts.get(hKey) || {
        ip: dstIp,
        address: dstHost || dstLabel || '',
        port: dstPort,
        bytes: 0,
      };
      existingHost.bytes += totBytes;
      if (!existingHost.address && (dstHost || dstLabel)) {
        existingHost.address = dstHost || dstLabel;
      }
      aAgg.hosts.set(hKey, existingHost);
    }
    appAggMap.set(appKey, aAgg);

    // FortiClient / VPN Internal Paths Accessed (outbound OR inbound via VPN tunnel interface/IP)
    // Pure port-53 DNS resolver queries are separated into dnsResolverSummaryMap so the table displays actual internal records & servers
    const inboundInternalHost =
      isSslOrIpsecIntf &&
      vpnTunnelIps.has(dstIp) &&
      !vpnTunnelIps.has(srcIp) &&
      Boolean(srcIp && isPrivateOrInternalIpv4(srcIp));
    const internalTargetIp = inboundInternalHost ? srcIp : isInternalDst ? dstIp : '';
    const tunnelPeerIp = inboundInternalHost ? dstIp : srcIp;
    const pathPort = inboundInternalHost ? srcPort ?? dstPort : dstPort;

    if (isSslOrIpsecIntf && internalTargetIp) {
      const internalTargetInfo = resolveInternalRecordDetails(internalTargetIp, inboundInternalHost ? {} : raw);
      if (!inboundInternalHost && isPureDnsResolverFlow(pathPort, service, app)) {
        filteredDnsServerFlowsCount += 1;
        const dSum = dnsResolverSummaryMap.get(internalTargetIp) || {
          dnsServerIp: internalTargetIp,
          dnsServerHostname: internalTargetInfo.host || internalTargetInfo.label || '',
          queryCount: 0,
          txBytes: 0,
          rxBytes: 0,
        };
        dSum.queryCount += 1;
        dSum.txBytes += txBytes;
        dSum.rxBytes += rxBytes;
        dnsResolverSummaryMap.set(internalTargetIp, dSum);
      } else {
        const pKey = `${tunnelPeerIp}->${internalTargetIp}:${dstIntf}`;
        const existingPath = internalPathMap.get(pKey) || {
          destinationIp: internalTargetIp,
          destinationHostname: internalTargetInfo.host,
          destinationAddressLabel: internalTargetInfo.label,
          dnsRecords: new Set<string>(internalTargetInfo.dnsRecords),
          recordType: internalTargetInfo.recordType,
          recordSource: internalTargetInfo.recordSource,
          destinationPorts: new Set<number>(),
          services: new Set<string>(),
          applications: new Set<string>(),
          protocols: new Set<string>(),
          srcTunnelIp: tunnelPeerIp,
          srcInterface: srcIntf || '-',
          dstInterface: dstIntf || '-',
          policyIds: new Set<number>(),
          policyNames: new Set<string>(),
          sessionCount: 0,
          txBytes: 0,
          rxBytes: 0,
        };
        if (pathPort !== null) existingPath.destinationPorts.add(pathPort);
        if (service) existingPath.services.add(service);
        if (app) existingPath.applications.add(app);
        if (protocol) existingPath.protocols.add(protocol);
        if (pid !== null) existingPath.policyIds.add(pid);
        if (policyName) existingPath.policyNames.add(policyName);
        for (const rec of internalTargetInfo.dnsRecords) existingPath.dnsRecords.add(rec);
        if (!existingPath.destinationHostname && internalTargetInfo.host) {
          existingPath.destinationHostname = internalTargetInfo.host;
          existingPath.recordType = internalTargetInfo.recordType;
          existingPath.recordSource = internalTargetInfo.recordSource;
        }
        if (!existingPath.destinationAddressLabel && internalTargetInfo.label) {
          existingPath.destinationAddressLabel = internalTargetInfo.label;
        }
        existingPath.sessionCount += 1;
        existingPath.txBytes += txBytes;
        existingPath.rxBytes += rxBytes;
        internalPathMap.set(pKey, existingPath);
      }
    }
  }

  // Normalize FortiGate Retained Traffic Logs & update historical policy counters
  const retainedTrafficLogs: HelpdeskFortigateRetainedTrafficLog[] = [];
  for (const { raw, srcIp, dstIp } of matchedRawLogs) {
    const pid = toNullableNumber(raw?.policyid ?? raw?.policy_id ?? raw?.policy);
    const policyObj = pid !== null ? policyMap.get(pid) : null;
    const policyName =
      extractScalarName(raw?.policyname ?? policyObj?.name) ||
      (pid === 0 ? 'Implicit Deny (#0)' : pid !== null ? `Policy #${pid}` : 'Implicit / System');
    const ts = parseLogTimestamp(raw);
    const { txBytes, rxBytes } = extractSessionBytes(raw);
    const totBytes = txBytes + rxBytes;
    const protoNum = toNullableNumber(raw?.proto ?? raw?.protocol);
    const protocol = protocolNumberToName(
      protoNum,
      raw?.proto_name ?? raw?.protocol_name ?? raw?.proto ?? raw?.protocol
    );
    const dstPort = toNullableNumber(raw?.dstport ?? raw?.dport);
    const srcPort = toNullableNumber(raw?.srcport ?? raw?.sport);
    const srcIntf = extractScalarName(raw?.srcintf) || '-';
    const dstIntf = extractScalarName(raw?.dstintf) || '-';
    const { service, app } = resolveReadableAppAndService(raw, protocol, dstPort);
    const { host: dstHost, label: dstLabel } = resolveDestinationInfo(dstIp, raw);
    const isSslOrIpsecIntf =
      isVpnInterfaceName(srcIntf, matchedTunnelNames) ||
      isVpnInterfaceName(dstIntf, matchedTunnelNames) ||
      vpnTunnelIps.has(srcIp) ||
      vpnTunnelIps.has(dstIp);
    const isInternalDst = Boolean(dstIp && isPrivateOrInternalIpv4(dstIp));

    retainedTrafficLogs.push({
      logId: String(raw?.logid || raw?.sessionid || `${retainedTrafficLogs.length + 1}`),
      timestamp: ts,
      action: String(raw?.action || 'unknown').trim(),
      utmAction: String(raw?.utmaction || '').trim(),
      srcIp: srcIp || '-',
      srcPort,
      dstIp: dstIp || '-',
      dstPort,
      dstHostname: dstHost,
      dstAddressLabel: dstLabel,
      url: String(raw?.url || '').trim(),
      protocol,
      service,
      application: app,
      appCategory: String(raw?.appcat || raw?.app_cat || '').trim(),
      username: extractScalarName(raw?.user ?? raw?.unauthuser ?? raw?.username) || '-',
      srcInterface: srcIntf,
      dstInterface: dstIntf,
      policyId: pid,
      policyName,
      isVpnTraffic: isSslOrIpsecIntf,
      isInternalDestination: isInternalDst,
      txBytes,
      rxBytes,
      totalBytes: totBytes,
      durationSec: resolveFortiDurationSec({
        durationCandidates: [raw?.duration, raw?.duration_sec],
        referenceNowMs: fgNowMs,
        tzOffsetMinutes: clockCalibration.tzOffsetMinutes,
        uptimeSec: clockCalibration.uptimeSec,
      }),
      logSource: retainedLogSource === 'memory' || retainedLogSource === 'fortianalyzer' ? retainedLogSource : 'disk',
    });

    if (dstIp) {
      const hd = histDestAggMap.get(dstIp) || {
        dstIp,
        dstHostname: dstHost,
        dstAddressLabel: dstLabel,
        ports: new Set<number>(),
        isInternal: isInternalDst,
        service,
        sessionCount: 0,
        txBytes: 0,
        rxBytes: 0,
        lastSeen: ts,
      };
      hd.sessionCount += 1;
      hd.txBytes += txBytes;
      hd.rxBytes += rxBytes;
      if (dstPort !== null) hd.ports.add(dstPort);
      if (!hd.dstHostname && dstHost) hd.dstHostname = dstHost;
      if (!hd.dstAddressLabel && dstLabel) hd.dstAddressLabel = dstLabel;
      if (ts !== '-' && (hd.lastSeen === '-' || ts > hd.lastSeen)) hd.lastSeen = ts;
      histDestAggMap.set(dstIp, hd);
    }

    const histAppKey = app || service || protocol;
    const ha = histAppAggMap.get(histAppKey) || {
      name: histAppKey,
      sessionCount: 0,
      txBytes: 0,
      rxBytes: 0,
      lastSeen: ts,
      hosts: new Map<string, { ip: string; address: string; port: number | null; bytes: number }>(),
    };
    ha.sessionCount += 1;
    ha.txBytes += txBytes;
    ha.rxBytes += rxBytes;
    if (ts !== '-' && (ha.lastSeen === '-' || ts > ha.lastSeen)) ha.lastSeen = ts;
    if (dstIp) {
      const hKey = `${dstIp}:${dstPort ?? ''}`;
      const eh = ha.hosts.get(hKey) || {
        ip: dstIp,
        address: dstHost || dstLabel || '',
        port: dstPort,
        bytes: 0,
      };
      eh.bytes += totBytes;
      if (!eh.address && (dstHost || dstLabel)) eh.address = dstHost || dstLabel;
      ha.hosts.set(hKey, eh);
    }
    histAppAggMap.set(histAppKey, ha);

    if (isSslOrIpsecIntf && isInternalDst && dstIp) {
      const recDetails = resolveInternalRecordDetails(dstIp, raw);
      if (isPureDnsResolverFlow(dstPort, service, app)) {
        filteredDnsServerFlowsCount += 1;
        const dSum = dnsResolverSummaryMap.get(dstIp) || {
          dnsServerIp: dstIp,
          dnsServerHostname: recDetails.host || recDetails.label || '',
          queryCount: 0,
          txBytes: 0,
          rxBytes: 0,
        };
        dSum.queryCount += 1;
        dSum.txBytes += txBytes;
        dSum.rxBytes += rxBytes;
        dnsResolverSummaryMap.set(dstIp, dSum);
      } else {
        const pKey = `${srcIp}->${dstIp}:${dstIntf}`;
        const hp = histInternalPathMap.get(pKey) || {
          destinationIp: dstIp,
          destinationHostname: recDetails.host,
          destinationAddressLabel: recDetails.label,
          dnsRecords: new Set<string>(recDetails.dnsRecords),
          recordType: recDetails.recordType,
          recordSource: recDetails.recordSource,
          destinationPorts: new Set<number>(),
          services: new Set<string>(),
          applications: new Set<string>(),
          protocols: new Set<string>(),
          srcTunnelIp: srcIp || '-',
          srcInterface: srcIntf || '-',
          dstInterface: dstIntf || '-',
          policyIds: new Set<number>(),
          policyNames: new Set<string>(),
          sessionCount: 0,
          txBytes: 0,
          rxBytes: 0,
          lastSeen: ts,
        };
        if (dstPort !== null) hp.destinationPorts.add(dstPort);
        if (service) hp.services.add(service);
        if (app) hp.applications.add(app);
        if (protocol) hp.protocols.add(protocol);
        if (pid !== null) hp.policyIds.add(pid);
        if (policyName) hp.policyNames.add(policyName);
        for (const rec of recDetails.dnsRecords) hp.dnsRecords.add(rec);
        if (!hp.destinationHostname && recDetails.host) {
          hp.destinationHostname = recDetails.host;
          hp.recordType = recDetails.recordType;
          hp.recordSource = recDetails.recordSource;
        }
        if (!hp.destinationAddressLabel && recDetails.label) {
          hp.destinationAddressLabel = recDetails.label;
        }
        hp.sessionCount += 1;
        hp.txBytes += txBytes;
        hp.rxBytes += rxBytes;
        if (ts !== '-' && (hp.lastSeen === '-' || ts > hp.lastSeen)) hp.lastSeen = ts;
        histInternalPathMap.set(pKey, hp);
      }
    }

    if (pid !== null) {
      const actStr = String(raw?.action || '').toLowerCase();
      const utmActStr = String(raw?.utmaction || '').toLowerCase();
      const isRowBlocked =
        actStr.includes('deny') ||
        actStr.includes('block') ||
        actStr.includes('drop') ||
        utmActStr.includes('block') ||
        utmActStr.includes('deny');
      const hAgg = policyHistAgg.get(pid) || {
        count: 0,
        denyCount: 0,
        txBytes: 0,
        rxBytes: 0,
        lastTs: null as string | null,
      };
      hAgg.count += 1;
      if (isRowBlocked) hAgg.denyCount += 1;
      hAgg.txBytes += txBytes;
      hAgg.rxBytes += rxBytes;
      if (!hAgg.lastTs || (ts !== '-' && ts > hAgg.lastTs)) hAgg.lastTs = ts;
      policyHistAgg.set(pid, hAgg);
    }
  }

  // Correlate authentic internal DNS query resolutions (from FortiGate utm/dns logs) into Retained Internal Paths
  // when the user resolved an internal private IP via VPN even if its short session is no longer in traffic/forward
  for (const [resolvedIp, dEntry] of dnsLogByIp.entries()) {
    if (!isPrivateOrInternalIpv4(resolvedIp) || configuredDnsServers.has(resolvedIp)) continue;
    const isUserOnVpn =
      matchedTunnels.length > 0 ||
      vpnTunnelIps.has(dEntry.srcIp) ||
      isVpnInterfaceName(dEntry.srcIntf, matchedTunnelNames);
    if (!isUserOnVpn) continue;

    // Check if this internal IP already exists in histInternalPathMap for this source
    const alreadyExists = Array.from(histInternalPathMap.values()).some(
      (h) => h.destinationIp === resolvedIp
    );
    if (alreadyExists) continue;

    const recDetails = resolveInternalRecordDetails(resolvedIp, {});
    const pKey = `${dEntry.srcIp || Array.from(vpnTunnelIps)[0] || '-'}->${resolvedIp}:${dEntry.dstIntf || 'dns'}`;
    histInternalPathMap.set(pKey, {
      destinationIp: resolvedIp,
      destinationHostname: recDetails.host || Array.from(dEntry.fqdns)[0] || '',
      destinationAddressLabel: recDetails.label,
      dnsRecords: new Set<string>([...recDetails.dnsRecords, ...Array.from(dEntry.fqdns)]),
      recordType: dEntry.recordType || recDetails.recordType || 'DNS A',
      recordSource: 'dns_log',
      destinationPorts: new Set<number>(),
      services: new Set<string>(['DNS Resolved Record']),
      applications: new Set<string>(),
      protocols: new Set<string>(),
      srcTunnelIp: dEntry.srcIp || Array.from(vpnTunnelIps)[0] || '-',
      srcInterface: dEntry.srcIntf || '-',
      dstInterface: dEntry.dstIntf || '-',
      policyIds: dEntry.policyId !== null ? new Set([dEntry.policyId]) : new Set<number>(),
      policyNames: dEntry.policyName ? new Set([dEntry.policyName]) : new Set<string>(),
      sessionCount: dEntry.hits,
      txBytes: 0,
      rxBytes: 0,
      lastSeen: dEntry.lastSeen,
    });
  }

  sessions.sort((a, b) => b.totalBytes - a.totalBytes);
  const sessionsTruncated = sessions.length > 350;
  const boundedSessions = sessions.slice(0, 350);

  retainedTrafficLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const logsTruncated = retainedTrafficLogs.length > 250;
  const boundedRetainedLogs = retainedTrafficLogs.slice(0, 250);

  // Merge Live-Matched Policies & Historical-Log-Matched Policies
  const allMatchedPolicyIds = new Set<number>([
    ...policyLiveAgg.keys(),
    ...policyHistAgg.keys(),
  ]);

  const matchedPolicies: HelpdeskFortigateMatchedPolicy[] = Array.from(allMatchedPolicyIds)
    .map((pid) => {
      const liveStats = policyLiveAgg.get(pid) || { sessionCount: 0, txBytes: 0, rxBytes: 0 };
      const histStats = policyHistAgg.get(pid) || {
        count: 0,
        denyCount: 0,
        txBytes: 0,
        rxBytes: 0,
        lastTs: null,
      };
      const fgStats = policyStatsMap.get(pid);
      const p = policyMap.get(pid) || {};
      const matchSource: 'live' | 'historical' | 'both' =
        liveStats.sessionCount > 0 && histStats.count > 0
          ? 'both'
          : liveStats.sessionCount > 0
          ? 'live'
          : 'historical';

      const resolvedPolicyAction =
        String(p?.action || '').trim() ||
        (pid === 0 || (histStats.denyCount > 0 && histStats.denyCount >= histStats.count) ? 'deny' : 'accept');

      return {
        policyId: pid,
        name: String(p?.name || (pid === 0 ? 'Implicit Deny (#0)' : `Policy #${pid}`)).trim(),
        vdom: firewallSystem.vdom,
        action: resolvedPolicyAction,
        status: String(p?.status || 'enable').trim(),
        srcInterfaces: toStringArray(p?.srcintf),
        dstInterfaces: toStringArray(p?.dstintf),
        srcAddresses: toStringArray(p?.srcaddr),
        dstAddresses: toStringArray(p?.dstaddr),
        services: toStringArray(p?.service),
        natEnabled: p?.nat !== undefined ? String(p.nat).toLowerCase() === 'enable' : null,
        profiles: {
          av: String(p?.['av-profile'] || '').trim(),
          webFilter: String(p?.['webfilter-profile'] || '').trim(),
          appControl: String(p?.['application-list'] || '').trim(),
          ips: String(p?.['ips-sensor'] || '').trim(),
          sslInspection: String(p?.['ssl-ssh-profile'] || '').trim(),
        },
        comments: String(p?.comments || '').trim(),
        matchSource,
        sessionCount: liveStats.sessionCount,
        txBytes: liveStats.txBytes,
        rxBytes: liveStats.rxBytes,
        totalBytes: liveStats.txBytes + liveStats.rxBytes,
        historicalSessionCount: histStats.count,
        historicalTxBytes: histStats.txBytes,
        historicalRxBytes: histStats.rxBytes,
        lastHistoricalTimestamp: histStats.lastTs,
        fortigateHitCount: fgStats ? fgStats.hitCount : null,
        fortigateTotalBytes: fgStats ? fgStats.bytes : null,
        fortigateLastUsed: fgStats ? fgStats.lastUsed : null,
        blockedCount: histStats.denyCount,
      };
    })
    .sort((a, b) => b.totalBytes + (b.historicalTxBytes + b.historicalRxBytes) - (a.totalBytes + (a.historicalTxBytes + a.historicalRxBytes)));

  const topDestinations = Array.from(destAggMap.values())
    .map((d) => ({
      dstIp: d.dstIp,
      dstHostname: d.dstHostname,
      dstAddressLabel: d.dstAddressLabel,
      samplePorts: Array.from(d.ports).sort((a, b) => a - b).slice(0, 5),
      isInternal: d.isInternal,
      service: d.service,
      sessionCount: d.sessionCount,
      txBytes: d.txBytes,
      rxBytes: d.rxBytes,
      totalBytes: d.txBytes + d.rxBytes,
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 12);

  const historicalTopDestinations = Array.from(histDestAggMap.values())
    .map((d) => ({
      dstIp: d.dstIp,
      dstHostname: d.dstHostname,
      dstAddressLabel: d.dstAddressLabel,
      samplePorts: Array.from(d.ports).sort((a, b) => a - b).slice(0, 5),
      isInternal: d.isInternal,
      service: d.service,
      sessionCount: d.sessionCount,
      txBytes: d.txBytes,
      rxBytes: d.rxBytes,
      totalBytes: d.txBytes + d.rxBytes,
      lastSeen: d.lastSeen,
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 20);

  const topApplications = Array.from(appAggMap.values())
    .map((a) => ({
      name: a.name,
      sessionCount: a.sessionCount,
      txBytes: a.txBytes,
      rxBytes: a.rxBytes,
      totalBytes: a.txBytes + a.rxBytes,
      topHosts: Array.from(a.hosts.values())
        .sort((x, y) => y.bytes - x.bytes)
        .slice(0, 5),
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 12);

  const historicalTopApplications = Array.from(histAppAggMap.values())
    .map((a) => ({
      name: a.name,
      sessionCount: a.sessionCount,
      txBytes: a.txBytes,
      rxBytes: a.rxBytes,
      totalBytes: a.txBytes + a.rxBytes,
      lastSeen: a.lastSeen,
      topHosts: Array.from(a.hosts.values())
        .sort((x, y) => y.bytes - x.bytes)
        .slice(0, 5),
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 20);

  const internalPaths: HelpdeskFortigateInternalPathEntry[] = Array.from(internalPathMap.values())
    .map((p) => ({
      destinationIp: p.destinationIp,
      destinationHostname: p.destinationHostname,
      destinationAddressLabel: p.destinationAddressLabel,
      dnsRecords: Array.from(p.dnsRecords),
      ...(p.recordType ? { recordType: p.recordType } : {}),
      ...(p.recordSource ? { recordSource: p.recordSource } : {}),
      destinationPorts: Array.from(p.destinationPorts).sort((a, b) => a - b),
      services: Array.from(p.services),
      applications: Array.from(p.applications),
      protocols: Array.from(p.protocols),
      srcTunnelIp: p.srcTunnelIp,
      srcInterface: p.srcInterface,
      dstInterface: p.dstInterface,
      policyIds: Array.from(p.policyIds),
      policyNames: Array.from(p.policyNames),
      sessionCount: p.sessionCount,
      txBytes: p.txBytes,
      rxBytes: p.rxBytes,
      totalBytes: p.txBytes + p.rxBytes,
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes);

  const historicalInternalPaths: HelpdeskFortigateInternalPathEntry[] = Array.from(
    histInternalPathMap.values()
  )
    .map((p) => ({
      destinationIp: p.destinationIp,
      destinationHostname: p.destinationHostname,
      destinationAddressLabel: p.destinationAddressLabel,
      dnsRecords: Array.from(p.dnsRecords),
      ...(p.recordType ? { recordType: p.recordType } : {}),
      ...(p.recordSource ? { recordSource: p.recordSource } : {}),
      destinationPorts: Array.from(p.destinationPorts).sort((a, b) => a - b),
      services: Array.from(p.services),
      applications: Array.from(p.applications),
      protocols: Array.from(p.protocols),
      srcTunnelIp: p.srcTunnelIp,
      srcInterface: p.srcInterface,
      dstInterface: p.dstInterface,
      policyIds: Array.from(p.policyIds),
      policyNames: Array.from(p.policyNames),
      sessionCount: p.sessionCount,
      txBytes: p.txBytes,
      rxBytes: p.rxBytes,
      totalBytes: p.txBytes + p.rxBytes,
      lastSeen: p.lastSeen,
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes || b.sessionCount - a.sessionCount)
    .slice(0, 40);

  const dnsServerQuerySummary = Array.from(dnsResolverSummaryMap.values()).sort(
    (a, b) => b.queryCount - a.queryCount
  );

  const vpnTxBytes = matchedTunnels.reduce((sum, t) => sum + t.txBytes, 0);
  const vpnRxBytes = matchedTunnels.reduce((sum, t) => sum + t.rxBytes, 0);
  const hasActiveVpn = matchedTunnels.length > 0;
  const isFortiClientActive = matchedTunnels.some((t) => t.isFortiClientLikely);
  const primaryVpnType =
    matchedTunnels[0]?.tunnelName || (hasActiveVpn ? matchedTunnels[0]?.vpnType : 'None');

  const authAvailable = fwAuthRes.ok || fssoRes.ok;
  const isAuthenticated =
    matchedAuthRecords.length > 0 ||
    sessions.some((s) => Boolean(s.username && s.username !== '-'));
  const authGroups = Array.from(
    new Set([
      ...matchedAuthRecords.flatMap((r) => r.groups),
      ...matchedTunnels.flatMap((t) => t.userGroups || []),
    ])
  );

  const resolvedUsernamesList = Array.from(
    new Set([
      ...(targetUsername ? [targetUsername] : []),
      ...matchedAuthRecords.map((r) => r.username).filter((u) => u && u !== '-'),
      ...matchedTunnels.map((t) => t.username).filter((u) => u && u !== '-'),
      ...matchedDevices.map((d) => d.username).filter(Boolean),
      ...sessions.map((s) => s.username).filter((u) => u && u !== '-'),
    ])
  );
  const resolvedIpsList = Array.from(candidateIps);
  const primaryResolvedUsername = targetUsername || resolvedUsernamesList[0] || '';

  const adDirectoryProfile: HelpdeskFortigateInspectionResult['adDirectoryProfile'] =
    pollMode === 'full' && primaryResolvedUsername
      ? await lookupFortigateUserAdProfile({
          username: primaryResolvedUsername,
          operatorUsername: params.adCredentials?.username,
          operatorPassword: params.adCredentials?.password,
        }).catch((err: any) => ({
          queried: true,
          available: false,
          username: normalizeShortUsername(primaryResolvedUsername),
          displayName: '',
          userPrincipalName: '',
          department: '',
          title: '',
          domainName: '',
          sourceDc: '',
          groups: [],
          error: err?.message || 'Active Directory group lookup failed.',
        }))
      : undefined;

  return {
    collectedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - startedAt),
    pollMode,
    connector: {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      baseUrl: normalizeExternalApiUrlInput(connector.baseUrl),
    },
    query: {
      targetIp,
      targetUsername,
      vdom: firewallSystem.vdom,
    },
    resolvedIdentity: {
      primaryIp:
        targetIp ||
        matchedAuthRecords[0]?.ipAddress ||
        matchedDevices[0]?.ipAddress ||
        resolvedIpsList[0] ||
        '',
      primaryUsername: primaryResolvedUsername,
      discoveredIps: resolvedIpsList,
      discoveredUsernames: resolvedUsernamesList,
      vpnTunnelIps: Array.from(vpnTunnelIps),
      isQuarantinedOrBanned: bannedDetails.length > 0,
      bannedDetails,
    },
    firewallSystem,
    internetAuth: {
      isAuthenticated,
      status:
        !authAvailable && !isAuthenticated
          ? 'unavailable'
          : isAuthenticated
          ? 'authenticated'
          : 'not_authenticated',
      primaryMethod:
        matchedAuthRecords[0]?.method ||
        (isAuthenticated ? 'Session Identity' : 'Not Authenticated'),
      primaryGroups: authGroups,
      records: matchedAuthRecords,
    },
    ...(adDirectoryProfile ? { adDirectoryProfile } : {}),
    authServers,
    authGroups: authGroupOptions,
    endpointDevices: matchedDevices,
    trafficSummary: {
      activeSessionCount: sessions.length,
      totalTxBytes,
      totalRxBytes,
      totalBytes: totalTxBytes + totalRxBytes,
      vpnTxBytes,
      vpnRxBytes,
      wanSessionCount,
      internalSessionCount,
      matchedPoliciesCount: matchedPolicies.length,
      topDestinations,
      historicalTopDestinations,
      topApplications,
      historicalTopApplications,
    },
    matchedPolicies,
    vpnStatus: {
      hasActiveVpn,
      isFortiClientActive,
      primaryVpnType,
      tunnels: matchedTunnels,
      internalPaths,
      historicalInternalPaths,
      configuredDnsServers: Array.from(configuredDnsServers),
      filteredDnsServerFlowsCount,
      dnsServerQuerySummary,
    },
    sessions: boundedSessions,
    sessionsTruncated,
    retainedTrafficLogs: boundedRetainedLogs,
    retainedLogsMeta: {
      source: retainedLogSource,
      available:
        retainedLogSource === 'disk' ||
        retainedLogSource === 'memory' ||
        retainedLogSource === 'fortianalyzer',
      recordCount: retainedTrafficLogs.length,
      truncated: logsTruncated,
      ...(retainedLogError ? { error: retainedLogError } : {}),
    },
    moduleDiagnostics,
    ...(params.rateGuardMeta
      ? { rateGuard: { ...params.rateGuardMeta, coalesced: false } }
      : {}),
  };
}

// ============================================================================
// Interactive FortiGate Firewall User Authentication / De-authentication
// ============================================================================

export async function triggerFortigateFirewallAuth(params: {
  connectorId: string;
  action: 'authenticate' | 'deauthenticate';
  targetIp: string;
  username: string;
  userPassword?: string;
  authServer?: string;
  userGroup?: string;
  vdom?: string;
  authId?: number | string | null;
  userType?: string;
}): Promise<{
  ok: boolean;
  httpCode: number;
  message: string;
  messageFa: string;
  verifiedInAuthTable?: boolean;
  effectiveAccessLikely?: boolean;
  sessionClearStatus?: 'cleared' | 'unsupported' | 'failed';
  createdRecord?: HelpdeskFortigateAuthRecord | null;
  warnings?: string[];
  warningsFa?: string[];
}> {
  const connectorId = String(params.connectorId || '').trim();
  let targetIp = String(params.targetIp || '').trim();
  let username = String(params.username || '').trim();
  const userPassword = String(params.userPassword || '');
  const authServer = String(params.authServer || '').trim();
  const userGroup = String(params.userGroup || '').trim();
  const requestedVdom = String(params.vdom || '').trim();
  let resolvedAuthId: number | string | null =
    params.authId !== undefined && params.authId !== null && String(params.authId).trim() !== ''
      ? params.authId
      : null;
  let userType = String(params.userType || '').trim().toLowerCase();

  if (!connectorId) {
    return {
      ok: false,
      httpCode: 400,
      message: 'Please select a FortiGate API connector.',
      messageFa: 'لطفاً ابتدا کانکتور فورتی‌گیت را انتخاب کنید.',
    };
  }

  if (params.action === 'authenticate' && (!targetIp || !net.isIPv4(targetIp))) {
    return {
      ok: false,
      httpCode: 400,
      message: 'A valid target IPv4 address is required for FortiGate firewall authentication.',
      messageFa: 'برای احراز هویت در فایروال فورتی‌گیت، آدرس IPv4 معتبر کاربر الزامی است.',
    };
  }
  if (
    params.action === 'deauthenticate' &&
    resolvedAuthId === null &&
    !username &&
    (!targetIp || !net.isIPv4(targetIp))
  ) {
    return {
      ok: false,
      httpCode: 400,
      message: 'A valid target IPv4 address, username, or FortiGate Auth ID is required to de-authenticate.',
      messageFa: 'برای لغو احراز هویت در فورتی‌گیت، آدرس IPv4 معتبر، نام کاربری یا شناسه کاربر الزامی است.',
    };
  }
  if (params.action === 'authenticate' && !username) {
    return {
      ok: false,
      httpCode: 400,
      message: 'Target username is required to authenticate on FortiGate.',
      messageFa: 'نام کاربری هدف برای احراز هویت روی فورتی‌گیت الزامی است.',
    };
  }

  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(connectorId);
  if (!connector || !connector.enabled || connector.provider !== 'fortigate') {
    return {
      ok: false,
      httpCode: 404,
      message: 'Selected FortiGate API connector does not exist or is disabled.',
      messageFa: 'کانکتور فورتی‌گیت انتخاب‌شده وجود ندارد یا غیرفعال است.',
    };
  }

  // Detect live FortiOS version & default VDOM from the configured API connector
  let fortiVersion = '';
  let fortiMajorVersion = 0;
  let detectedVdom = '';
  const cachedExact = STATIC_CMDB_CACHE.get(`${connector.id}|${requestedVdom || 'root'}`);
  let cachedAuthServers: HelpdeskFortigateAuthServerOption[] = cachedExact?.authServers || [];
  let cachedAuthGroups: HelpdeskFortigateAuthGroupOption[] = cachedExact?.authGroups || [];
  let cachedPolicies: any[] = cachedExact?.policies || [];

  if (cachedExact?.sysStatusData) {
    fortiVersion = String(cachedExact.sysStatusData?.version || '').trim();
    detectedVdom = String(cachedExact.resolvedVdom || cachedExact.sysStatusData?.vdom || '').trim();
  }
  if (!fortiVersion) {
    for (const [cacheKey, entry] of STATIC_CMDB_CACHE.entries()) {
      if (cacheKey.startsWith(`${connector.id}|`) && entry?.sysStatusData?.version) {
        fortiVersion = String(entry.sysStatusData.version || '').trim();
        if (!detectedVdom) {
          detectedVdom = String(entry.resolvedVdom || entry.sysStatusData?.vdom || '').trim();
        }
        if (cachedAuthServers.length === 0 && entry.authServers?.length) {
          cachedAuthServers = entry.authServers;
        }
        if (cachedAuthGroups.length === 0 && entry.authGroups?.length) {
          cachedAuthGroups = entry.authGroups;
        }
        if (cachedPolicies.length === 0 && entry.policies?.length) {
          cachedPolicies = entry.policies;
        }
        break;
      }
    }
  }
  if (!fortiVersion) {
    try {
      let st = await invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/monitor/system/status',
        method: 'GET',
        query: requestedVdom ? { vdom: requestedVdom } : undefined,
      });
      if ((!st.ok || !(st.data?.version || st.data?.results?.version)) && requestedVdom) {
        st = await invokeExternalApiConnector<any>(connector.id, {
          relativePath: '/api/v2/monitor/system/status',
          method: 'GET',
        });
      }
      if (st.ok && st.data) {
        fortiVersion = String(st.data?.version || st.data?.results?.version || '').trim();
        detectedVdom = String(st.data?.vdom || st.data?.results?.vdom || '').trim();
      }
    } catch {
      // Non-fatal: proceed with adaptive fallback
    }
  }
  if (fortiVersion) {
    const m = fortiVersion.replace(/^v/i, '').match(/^(\d+)/);
    if (m) fortiMajorVersion = Number(m[1]) || 0;
  }

  // Always explicitly specify vdom query parameter (defaults to 'root' so FortiOS 6.x/7.x receives ?vdom=root)
  const effectiveVdom = requestedVdom || detectedVdom || 'root';
  const query: Record<string, string> = { vdom: effectiveVdom };
  const apiMetaLabel = connector.username
    ? `${connector.name} (${connector.username}${fortiVersion ? ` · FortiOS ${fortiVersion}` : ''} · vdom=${effectiveVdom})`
    : `${connector.name} (${fortiVersion ? `FortiOS ${fortiVersion} · ` : ''}vdom=${effectiveVdom})`;

  const extractFortiErrText = (r: { httpCode: number; data: any; rawText?: string }): string => {
    if (r?.data && typeof r.data === 'object' && String(r.data.status || '').toLowerCase() === 'error') {
      const msgPart = String(
        r.data.cli_error || r.data.message || r.data.error_msg || r.data.reason || ''
      ).trim();
      const errVal =
        r.data.error !== undefined && r.data.error !== null && r.data.error !== ''
          ? `err=${r.data.error}`
          : '';
      const detail = [msgPart, errVal].filter(Boolean).join(' · ');
      if (detail) return `FortiOS ${detail} (HTTP ${r.httpCode})`;
      try {
        const snippet = JSON.stringify(r.data).slice(0, 220);
        return `FortiOS status=error (HTTP ${r.httpCode}: ${snippet})`;
      } catch {
        return `FortiOS status=error (${r.httpCode})`;
      }
    }
    return '';
  };

  const tryBestEffortSessionClose = async (ipToClear: string): Promise<'cleared' | 'unsupported' | 'failed'> => {
    if (!ipToClear || !net.isIPv4(ipToClear)) return 'unsupported';
    const clearBodies = [
      { saddr: ipToClear, ip_version: 'ip4' },
      { srcip: ipToClear },
      { ip: ipToClear },
    ];
    let sawUnsupported = true;
    for (const body of clearBodies) {
      try {
        const r = await invokeExternalApiConnector<any>(connector.id, {
          relativePath: '/api/v2/monitor/firewall/session/close',
          method: 'POST',
          query,
          body,
        });
        if (r.ok && !extractFortiErrText(r)) return 'cleared';
        if (r.httpCode !== 404 && r.httpCode !== 405 && r.httpCode !== 501) {
          sawUnsupported = false;
        }
      } catch {
        sawUnsupported = false;
      }
    }
    return sawUnsupported ? 'unsupported' : 'failed';
  };

  if (params.action === 'deauthenticate') {
    let resolvedMethod = '';
    // Always query live Firewall & FSSO auth tables on FortiGate so we resolve exact FortiOS id, ipaddr, username, and method
    {
      const targetNames = new Set<string>();
      if (username && username !== '-') {
        targetNames.add(username.toLowerCase());
        targetNames.add(normalizeShortUsername(username).toLowerCase());
      }
      const [fwListRes, fssoListRes] = await Promise.all([
        invokeExternalApiConnector<any>(connector.id, {
          relativePath: '/api/v2/monitor/user/firewall/select',
          method: 'GET',
          query,
        })
          .then((r) =>
            !r.ok && (r.httpCode === 404 || r.httpCode === 400)
              ? invokeExternalApiConnector<any>(connector.id, {
                  relativePath: '/api/v2/monitor/user/firewall',
                  method: 'GET',
                  query,
                })
              : r
          )
          .catch(() => null),
        invokeExternalApiConnector<any>(connector.id, {
          relativePath: '/api/v2/monitor/user/fsso',
          method: 'GET',
          query,
        })
          .then((r) =>
            !r.ok && (r.httpCode === 404 || r.httpCode === 400)
              ? invokeExternalApiConnector<any>(connector.id, {
                  relativePath: '/api/v2/monitor/user/fsso/select',
                  method: 'GET',
                  query,
                })
              : r
          )
          .catch(() => null),
      ]);

      const combinedRows = [
        ...(fwListRes?.ok ? extractResultsArray(fwListRes.data).map((r) => ({ ...r, _src: 'firewall' })) : []),
        ...(fssoListRes?.ok ? extractResultsArray(fssoListRes.data).map((r) => ({ ...r, _src: 'fsso' })) : []),
      ];

      const matchedLive = combinedRows.find((row) => {
        const rIp = String(row?.ipaddr || row?.ip || '').trim();
        const rUser = extractScalarName(row?.username ?? row?.user_name ?? row?.user);
        const rId = row?.id ?? null;
        if (resolvedAuthId !== null && rId !== null && String(rId) === String(resolvedAuthId)) return true;
        if (targetIp && net.isIPv4(targetIp) && rIp === targetIp) return true;
        if (targetNames.size > 0 && rUser && doesUsernameMatch(rUser, targetNames)) return true;
        return false;
      });

      if (matchedLive) {
        if (matchedLive.id !== undefined && matchedLive.id !== null) {
          resolvedAuthId = matchedLive.id;
        }
        const matchedIp = String(matchedLive.ipaddr || matchedLive.ip || '').trim();
        if ((!targetIp || !net.isIPv4(targetIp)) && matchedIp && net.isIPv4(matchedIp)) {
          targetIp = matchedIp;
        }
        const matchedUser = extractScalarName(
          matchedLive.username ?? matchedLive.user_name ?? matchedLive.user
        );
        if ((!username || username === '-') && matchedUser) {
          username = matchedUser;
        }
        const rawLiveMethod = String(
          matchedLive.method || matchedLive.src_type || matchedLive.auth_type || ''
        )
          .trim()
          .toLowerCase();
        if (rawLiveMethod.includes('fsso_citrix')) resolvedMethod = 'fsso_citrix';
        else if (rawLiveMethod.includes('sso_guest')) resolvedMethod = 'sso_guest';
        else if (rawLiveMethod.includes('fsso') || matchedLive._src === 'fsso') resolvedMethod = 'fsso';
        else if (rawLiveMethod.includes('rsso')) resolvedMethod = 'rsso';
        else if (rawLiveMethod.includes('ntlm')) resolvedMethod = 'ntlm';
        else if (rawLiveMethod.includes('wsso')) resolvedMethod = 'wsso';
        else resolvedMethod = 'firewall';

        if (!userType) {
          const liveUt = String(matchedLive.user_type || '').trim().toLowerCase();
          userType = liveUt === 'proxy' ? 'proxy' : 'firewall';
        }
      }
    }

    if (resolvedAuthId === null && (!targetIp || !net.isIPv4(targetIp))) {
      return {
        ok: false,
        httpCode: 404,
        message: `Could not locate an active firewall/FSSO session on ${apiMetaLabel} for "${username || targetIp}" to de-authenticate.`,
        messageFa: `نشست فعالی در جدول احراز هویت فورتی‌گیت (${apiMetaLabel}) برای کاربر «${username || targetIp}» جهت لغو احراز هویت یافت نشد.`,
      };
    }

    const numericId =
      resolvedAuthId !== null && resolvedAuthId !== '' && !Number.isNaN(Number(resolvedAuthId))
        ? Number(resolvedAuthId)
        : null;
    const validIp = targetIp && net.isIPv4(targetIp) ? targetIp : '';
    const cleanUser = username && username !== '-' ? username : '';

    // In FortiOS /api/v2/monitor/user/firewall/deauth schema:
    // `user_type` is strictly 'firewall' | 'proxy' (FSSO is passed in `method: 'fsso'`, NOT `user_type`!)
    const effectiveUserType = userType === 'proxy' ? 'proxy' : 'firewall';
    const candidateMethods = Array.from(
      new Set(
        [
          resolvedMethod,
          userType === 'fsso' ? 'fsso' : 'firewall',
          'firewall',
          'fsso',
        ].filter(Boolean)
      )
    );

    interface DeauthAttemptSpec {
      relativePath: string;
      extraQuery?: Record<string, string>;
      body?: Record<string, unknown>;
    }

    const attempts: DeauthAttemptSpec[] = [];
    const seenSpecs = new Set<string>();
    const pushAttempt = (spec: DeauthAttemptSpec) => {
      const sig = JSON.stringify(spec);
      if (seenSpecs.has(sig)) return;
      seenSpecs.add(sig);
      attempts.push(spec);
    };

    const idCandidates: Array<number | string> = [];
    if (numericId !== null) idCandidates.push(numericId);
    if (!idCandidates.includes(0)) idCandidates.push(0);
    if (cleanUser && !idCandidates.includes(cleanUser)) idCandidates.push(cleanUser);

    for (const m of candidateMethods) {
      if (fortiMajorVersion >= 7) {
        for (const idVal of idCandidates) {
          pushAttempt({
            relativePath: '/api/v2/monitor/user/firewall/deauth',
            body: {
              users: [
                {
                  id: idVal,
                  ...(validIp ? { ip: validIp, ip_version: 'ip4' } : {}),
                  method: m,
                  user_type: effectiveUserType,
                },
              ],
            },
          });
        }
        pushAttempt({
          relativePath: '/api/v2/monitor/user/firewall/deauth',
          body: {
            users: [
              {
                ...(validIp ? { ip: validIp, ip_version: 'ip4' } : {}),
                user_type: effectiveUserType,
              },
            ],
          },
        });
        pushAttempt({
          relativePath: '/api/v2/monitor/user/firewall/deauth',
          body: {
            id: idCandidates[0] ?? 0,
            ...(validIp ? { ip: validIp, ip_version: 'ip4' } : {}),
            method: m,
            user_type: effectiveUserType,
          },
        });
      } else {
        for (const idVal of idCandidates) {
          if (validIp) {
            pushAttempt({
              relativePath: '/api/v2/monitor/user/firewall/deauth',
              body: {
                users: [
                  {
                    id: idVal,
                    ip: validIp,
                    ip_version: 'ip4',
                    method: m,
                    user_type: effectiveUserType,
                  },
                ],
              },
            });
            pushAttempt({
              relativePath: '/api/v2/monitor/user/firewall/deauth',
              body: {
                user_type: effectiveUserType,
                id: idVal,
                ip: validIp,
                ip_version: 'ip4',
                method: m,
              },
            });
          } else {
            pushAttempt({
              relativePath: '/api/v2/monitor/user/firewall/deauth',
              body: {
                users: [
                  {
                    id: idVal,
                    method: m,
                    user_type: effectiveUserType,
                  },
                ],
              },
            });
          }
        }
        if (validIp) {
          pushAttempt({
            relativePath: '/api/v2/monitor/user/firewall/deauth',
            extraQuery: {
              user_type: effectiveUserType,
              id: String(idCandidates[0] ?? 0),
              ip: validIp,
              ip_version: 'ip4',
              method: m,
            },
          });
          pushAttempt({
            relativePath: '/api/v2/monitor/user/firewall/deauth',
            body: {
              ip: [validIp],
              id: [idCandidates[0] ?? 0],
              ip_version: 'ip4',
              method: m,
              user_type: effectiveUserType,
            },
          });
        }
      }
    }

    let lastResp: any = null;
    let lastErrText = '';

    for (const spec of attempts) {
      const mergedQuery = { ...query, ...(spec.extraQuery || {}) };
      const attemptResp = await invokeExternalApiConnector<any>(connector.id, {
        relativePath: spec.relativePath,
        method: 'POST',
        query: mergedQuery,
        ...(spec.body ? { body: spec.body } : {}),
      });
      lastResp = attemptResp;
      const errTxt = extractFortiErrText(attemptResp);
      if (errTxt) lastErrText = errTxt;

      if (attemptResp.ok && !errTxt) {
        const sessClear = validIp ? await tryBestEffortSessionClose(validIp) : 'unsupported';
        return {
          ok: true,
          httpCode: attemptResp.httpCode,
          sessionClearStatus: sessClear,
          message: `De-authenticated firewall user "${username || validIp}" (${validIp || `#${resolvedAuthId}`}) via POST /api/v2/monitor/user/firewall/deauth?vdom=${effectiveVdom} on ${apiMetaLabel}.`,
          messageFa: `احراز هویت کاربر "${username || validIp}" (${validIp || `#${resolvedAuthId}`}) از طریق POST /api/v2/monitor/user/firewall/deauth?vdom=${effectiveVdom} روی ${apiMetaLabel} با موفقیت لغو شد.`,
        };
      }

      if (attemptResp.httpCode === 401 || attemptResp.httpCode === 403) {
        return {
          ok: false,
          httpCode: attemptResp.httpCode,
          message: `FortiGate denied permission (HTTP ${attemptResp.httpCode}) on ${apiMetaLabel}: The REST API Admin profile lacks Read/Write access to Firewall User Authentication (authgrp).`,
          messageFa: `عدم دسترسی روی فورتی‌گیت (${apiMetaLabel} - کد HTTP ${attemptResp.httpCode}): کاربر API معرفی‌شده مجوز نوشتن (Read/Write) در بخش احراز هویت کاربران (authgrp) ندارد.`,
        };
      }

      if (
        attemptResp.httpCode !== 400 &&
        attemptResp.httpCode !== 404 &&
        attemptResp.httpCode !== 422 &&
        attemptResp.httpCode !== 424 &&
        !errTxt
      ) {
        break;
      }
    }

    const finalCode = lastResp?.httpCode || 502;
    return {
      ok: false,
      httpCode: finalCode,
      message: lastErrText
        ? `${lastErrText} [${apiMetaLabel}]`
        : `FortiGate returned HTTP ${finalCode} on firewall deauth [${apiMetaLabel}].`,
      messageFa: lastErrText
        ? `خطای فورتی‌گیت (${apiMetaLabel}) هنگام لغو احراز هویت: ${lastErrText}`
        : `فورتی‌گیت (${apiMetaLabel}) خطای HTTP ${finalCode} برگرداند.`,
    };
  }

  // Action: Authenticate user on FortiGate Firewall Auth / Captive table (adaptive FortiOS 6.x / 7.x)
  // Step 1: Ensure we have live CMDB user/ldap, user/radius, user/group, and firewall/policy context if not cached
  if (cachedAuthServers.length === 0 || cachedAuthGroups.length === 0 || cachedPolicies.length === 0) {
    const [ldapFetch, radiusFetch, grpFetch, polFetch] = await Promise.all([
      cachedAuthServers.length === 0
        ? invokeExternalApiConnector<any>(connector.id, {
            relativePath: '/api/v2/cmdb/user/ldap',
            method: 'GET',
            query,
          }).catch(() => null)
        : Promise.resolve(null),
      cachedAuthServers.length === 0
        ? invokeExternalApiConnector<any>(connector.id, {
            relativePath: '/api/v2/cmdb/user/radius',
            method: 'GET',
            query,
          }).catch(() => null)
        : Promise.resolve(null),
      cachedAuthGroups.length === 0
        ? invokeExternalApiConnector<any>(connector.id, {
            relativePath: '/api/v2/cmdb/user/group',
            method: 'GET',
            query,
          }).catch(() => null)
        : Promise.resolve(null),
      cachedPolicies.length === 0
        ? invokeExternalApiConnector<any>(connector.id, {
            relativePath: '/api/v2/cmdb/firewall/policy',
            method: 'GET',
            query,
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (cachedAuthServers.length === 0 && (ldapFetch?.ok || radiusFetch?.ok)) {
      const srvList: HelpdeskFortigateAuthServerOption[] = [];
      for (const l of extractResultsArray(ldapFetch?.data)) {
        const n = String(l?.name || '').trim();
        if (n) srvList.push({ name: n, type: 'ldap', serverHost: String(l?.server || '').trim() });
      }
      for (const r of extractResultsArray(radiusFetch?.data)) {
        const n = String(r?.name || '').trim();
        if (n) srvList.push({ name: n, type: 'radius', serverHost: String(r?.server || '').trim() });
      }
      cachedAuthServers = srvList;
    }
    if (cachedAuthGroups.length === 0 && grpFetch?.ok) {
      cachedAuthGroups = extractResultsArray(grpFetch.data)
        .map((g: any) => ({
          name: String(g?.name || '').trim(),
          groupType: String(g?.['group-type'] || g?.group_type || 'firewall').trim(),
          memberServers: Array.isArray(g?.member)
            ? g.member.map((m: any) => extractScalarName(m?.name ?? m)).filter(Boolean)
            : [],
        }))
        .filter((g) => Boolean(g.name));
    }
    if (cachedPolicies.length === 0 && polFetch?.ok) {
      cachedPolicies = extractResultsArray(polFetch.data);
    }
  }

  // Resolve best auth server when omitted
  let effectiveAuthServer = authServer;
  if (!effectiveAuthServer) {
    if (userGroup) {
      const matchedGrp = cachedAuthGroups.find(
        (g) => g.name.toLowerCase() === userGroup.toLowerCase()
      );
      if (matchedGrp) {
        const matchedSrv = cachedAuthServers.find((s) =>
          matchedGrp.memberServers.some((ms) => ms.toLowerCase() === s.name.toLowerCase())
        );
        if (matchedSrv) effectiveAuthServer = matchedSrv.name;
      }
    }
    if (!effectiveAuthServer) {
      const preferredLdap = cachedAuthServers.find((s) => s.type === 'ldap');
      effectiveAuthServer = preferredLdap?.name || cachedAuthServers[0]?.name || '';
    }
  }

  // Adaptive FortiOS 6.x / 7.x /monitor/user/firewall/auth payloads (structured `users` first so groups & server bind reliably, then flat variants)
  const buildAuthPayloads = (srvName: string): Array<Record<string, unknown>> => {
    const commonOptional = {
      ...(userPassword ? { password: userPassword } : {}),
      ...(srvName ? { server: srvName } : {}),
      ...(userGroup ? { user_group: userGroup } : {}),
    };
    const modernPrimary: Record<string, unknown> = {
      users: [
        {
          ip: targetIp,
          ip_version: 'ip4',
          username,
          method: 'firewall',
          user_type: 'firewall',
          ...commonOptional,
        },
      ],
    };
    const modernIpv4: Record<string, unknown> = {
      users: [
        {
          ip: targetIp,
          ip_version: 'ipv4',
          username,
          method: 'firewall',
          user_type: 'firewall',
          ...commonOptional,
        },
      ],
    };
    const flatStructured: Record<string, unknown> = {
      ip: targetIp,
      ipaddr: targetIp,
      ip_version: 'ip4',
      username,
      method: 'firewall',
      user_type: 'firewall',
      ...commonOptional,
    };
    const flatMinimal: Record<string, unknown> = {
      ip: targetIp,
      ipaddr: targetIp,
      username,
      ...(userPassword ? { password: userPassword } : {}),
      ...(srvName ? { server: srvName } : {}),
    };
    return fortiMajorVersion >= 7
      ? [modernPrimary, flatStructured, modernIpv4, flatMinimal]
      : [flatStructured, modernPrimary, modernIpv4, flatMinimal];
  };

  const authAttempts: Array<Record<string, unknown>> = [...buildAuthPayloads(effectiveAuthServer)];
  if (effectiveAuthServer && !authServer) {
    // Graceful fallback without auto-picked server in case firewall rejects explicit server when only local user is targeted
    for (const p of buildAuthPayloads('')) {
      authAttempts.push(p);
    }
  }

  let resp: any = null;
  let fortiErr = '';

  for (const body of authAttempts) {
    const attemptResp = await invokeExternalApiConnector<any>(connector.id, {
      relativePath: '/api/v2/monitor/user/firewall/auth',
      method: 'POST',
      query,
      body,
    });
    resp = attemptResp;
    fortiErr = extractFortiErrText(attemptResp);

    if (attemptResp.ok && !fortiErr) {
      break;
    }
    if (attemptResp.httpCode === 401 || attemptResp.httpCode === 403 || attemptResp.httpCode === 404 || attemptResp.httpCode === 405) {
      break;
    }
  }

  if (resp && resp.ok && !fortiErr) {
    // Attempt best-effort close of stale pre-auth/captive sessions so client traffic re-evaluates policy immediately
    const sessionClearStatus = await tryBestEffortSessionClose(targetIp);

    // Wait briefly then re-query live auth table to verify actual groups & entry details created on FortiGate
    await new Promise((resolve) => setTimeout(resolve, 260));
    const [verifyFwRes, verifyFssoRes] = await Promise.all([
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/monitor/user/firewall/select',
        method: 'GET',
        query,
      })
        .then((r) =>
          !r.ok && (r.httpCode === 404 || r.httpCode === 400)
            ? invokeExternalApiConnector<any>(connector.id, {
                relativePath: '/api/v2/monitor/user/firewall',
                method: 'GET',
                query,
              })
            : r
        )
        .catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        relativePath: '/api/v2/monitor/user/fsso',
        method: 'GET',
        query,
      }).catch(() => null),
    ]);

    const verifyRows = [
      ...(verifyFwRes?.ok ? extractResultsArray(verifyFwRes.data).map((r) => ({ ...r, _src: 'firewall' })) : []),
      ...(verifyFssoRes?.ok ? extractResultsArray(verifyFssoRes.data).map((r) => ({ ...r, _src: 'fsso' })) : []),
    ];

    const targetNames = new Set<string>([
      username.toLowerCase(),
      normalizeShortUsername(username).toLowerCase(),
    ]);

    const matchedRow = verifyRows.find((r) => {
      const rIp = String(r?.ipaddr || r?.ip || '').trim();
      const rUser = extractScalarName(r?.username ?? r?.user_name ?? r?.user);
      if (rIp === targetIp && (!rUser || doesUsernameMatch(rUser, targetNames))) return true;
      if (rIp === targetIp) return true;
      return Boolean(rUser && doesUsernameMatch(rUser, targetNames));
    });

    const createdRecord: HelpdeskFortigateAuthRecord | null = matchedRow
      ? {
          id: matchedRow?.id ?? null,
          username:
            extractScalarName(matchedRow?.username ?? matchedRow?.user_name ?? matchedRow?.user) ||
            username,
          groups: Array.isArray(matchedRow?.groups)
            ? matchedRow.groups.map((g: any) => extractScalarName(g?.name ?? g)).filter(Boolean)
            : matchedRow?.group
            ? [extractScalarName(matchedRow.group)].filter(Boolean)
            : [],
          ipAddress: String(matchedRow?.ipaddr || matchedRow?.ip || targetIp).trim(),
          sourceInterface: extractScalarName(matchedRow?.srcintf) || '-',
          method: String(matchedRow?.method || matchedRow?.src_type || 'firewall').trim(),
          server: extractScalarName(matchedRow?.server) || effectiveAuthServer || '-',
          durationSec: resolveFortiDurationSec({
            durationCandidates: [matchedRow?.duration, matchedRow?.duration_sec, matchedRow?.online_time],
            timestampCandidates: [matchedRow?.start_time, matchedRow?.login_time, matchedRow?.last_login_timestamp],
          }),
          expirySec: toNullableNumber(matchedRow?.expiry ?? matchedRow?.expire ?? matchedRow?.expiry_sec),
          txBytes: toNumber(matchedRow?.tx_bytes ?? matchedRow?.sentbyte, 0),
          rxBytes: toNumber(matchedRow?.rx_bytes ?? matchedRow?.rcvdbyte, 0),
          vdom: effectiveVdom,
        }
      : null;

    // Evaluate why target client PC might still fail to browse despite auth entry appearing
    const warnings: string[] = [];
    const warningsFa: string[] = [];

    const fssoGroupsSet = new Set(
      cachedAuthGroups
        .filter((g) => g.groupType.toLowerCase().includes('fsso'))
        .map((g) => g.name.toLowerCase())
    );
    const firewallGroupsSet = new Set(
      cachedAuthGroups
        .filter((g) => !g.groupType.toLowerCase().includes('fsso'))
        .map((g) => g.name.toLowerCase())
    );

    const enabledPolicies = cachedPolicies.filter(
      (p) => String(p?.status || 'enable').toLowerCase() !== 'disable' && String(p?.action || 'accept').toLowerCase() === 'accept'
    );
    const groupUsingPolicies = enabledPolicies.filter(
      (p) => Array.isArray(p?.groups) && p.groups.length > 0
    );
    const hasFirewallGroupPolicy = groupUsingPolicies.some((p) =>
      p.groups.some((g: any) => {
        const gName = extractScalarName(g?.name ?? g).toLowerCase();
        return firewallGroupsSet.has(gName) || (!fssoGroupsSet.has(gName) && gName !== '');
      })
    );
    const hasOnlyFssoPolicies =
      groupUsingPolicies.length > 0 && !hasFirewallGroupPolicy;

    const verifiedInAuthTable = Boolean(createdRecord);
    if (!verifiedInAuthTable) {
      warnings.push(
        `FortiGate returned HTTP ${resp.httpCode}, but no active entry for ${targetIp} / ${username} appeared in /monitor/user/firewall/select afterward. Check user password, LDAP/RADIUS server object, and Captive Portal status.`
      );
      warningsFa.push(
        `فورتی‌گیت پاسخ HTTP ${resp.httpCode} داد، اما بلافاصله رکوردی برای ${targetIp} / ${username} در جدول زنده احراز هویت مشاهده نشد. رمز عبور کاربر، نام سرور LDAP/RADIUS و وضعیت Captive Portal را بررسی کنید.`
      );
    } else if (createdRecord && createdRecord.groups.length === 0 && groupUsingPolicies.length > 0) {
      warnings.push(
        `Entry created for ${createdRecord.ipAddress} (${createdRecord.username}), but resolved User Groups list is EMPTY ([]). Group-based Firewall Policies on this VDOM will keep blocking traffic until FortiGate binds a user group — enter the user's AD password and select the LDAP/RADIUS server + Firewall User Group in the form.`
      );
      warningsFa.push(
        `رکورد احراز هویت برای ${createdRecord.username} (${createdRecord.ipAddress}) ثبت شد، اما لیست گروه‌های کاربری آن خالی است (Groups: خالی). تا زمانی که فورتی‌گیت عضویت گروه را احراز نکند، پالیسی‌های مبتنی بر User Group ترافیک سیستم کاربر را عبور نمی‌دهند؛ رمز عبور کاربر و سرور LDAP / گروه فایروال را در فرم وارد کنید.`
      );
    }

    if (hasOnlyFssoPolicies) {
      warnings.push(
        'Active allow policies on this VDOM filter exclusively by FSSO groups (fsso-service), which ignore manual Firewall Auth entries. Verify FSSO collector logon or add an Active/Firewall User Group to the policy.'
      );
      warningsFa.push(
        'پالیسی‌های اینترنت این VDOM منحصراً از گروه‌های FSSO استفاده می‌کنند و رکورد احراز هویت دستی Firewall Auth را نمی‌پذیرند. وضعیت لاگین FSSO یا افزودن گروه Firewall User در پالیسی را بررسی کنید.'
      );
    }

    if (sessionClearStatus !== 'cleared') {
      warnings.push(
        'Pre-existing unauthenticated or captive-portal TCP/UDP sessions on FortiGate may remain cached for 30–60s; advise the user to open a new browser tab or flush/re-establish the connection.'
      );
      warningsFa.push(
        'نشست‌های قبلی بدون احراز هویت (یا هدایت‌شده به کپتیو پورتال) ممکن است در جدول Session فورتی‌گیت باقی مانده باشند؛ از کاربر بخواهید تب مرورگر را تازه کند یا چند ثانیه صبر کند.'
      );
    }

    const effectiveAccessLikely =
      verifiedInAuthTable &&
      !hasOnlyFssoPolicies &&
      (!(createdRecord && createdRecord.groups.length === 0 && groupUsingPolicies.length > 0));

    return {
      ok: true,
      httpCode: resp.httpCode,
      verifiedInAuthTable,
      effectiveAccessLikely,
      sessionClearStatus,
      createdRecord,
      warnings,
      warningsFa,
      message: `Firewall authentication submitted for user "${username}" (${targetIp}) via ${apiMetaLabel}.${
        createdRecord
          ? ` Verified in table${createdRecord.groups.length > 0 ? ` · Groups: ${createdRecord.groups.join(', ')}` : ' · Groups: none resolved'}.`
          : ''
      }`,
      messageFa: `درخواست احراز هویت فایروال برای کاربر "${username}" با آی‌پی ${targetIp} از طریق ${apiMetaLabel} ثبت شد.${
        createdRecord
          ? createdRecord.groups.length > 0
            ? ` در جدول فورتی‌گیت تایید شد (گروه‌ها: ${createdRecord.groups.join(', ')}).`
            : ' در جدول فورتی‌گیت ظاهر شد اما هیچ گروه کاربری (Groups) به آن متصل نشده است.'
          : ''
      }`,
    };
  }

  if (resp?.httpCode === 401 || resp?.httpCode === 403) {
    return {
      ok: false,
      httpCode: resp.httpCode,
      message: `Permission denied on FortiGate (${apiMetaLabel} - HTTP ${resp.httpCode}): Your REST API Admin profile requires Read/Write access to "User & Authentication" (authgrp) to authenticate users.`,
      messageFa: `عدم دسترسی روی فورتی‌گیت (${apiMetaLabel} - HTTP ${resp.httpCode}): پروفایل کاربر API مجوز تغییر (Read/Write) در بخش User & Authentication (authgrp) را ندارد.`,
    };
  }

  if (resp?.httpCode === 404 || resp?.httpCode === 405) {
    return {
      ok: false,
      httpCode: resp.httpCode,
      message: `Endpoint not supported on this FortiOS firmware (${apiMetaLabel} - HTTP ${resp.httpCode}): /api/v2/monitor/user/firewall/auth returned ${resp.httpCode}.`,
      messageFa: `این نسخه FortiOS (${apiMetaLabel}) از متد احراز هویت مستقیم REST (/monitor/user/firewall/auth) پشتیبانی نمی‌کند یا مسیر غیرفعال است (HTTP ${resp.httpCode}).`,
    };
  }

  return {
    ok: false,
    httpCode: resp?.httpCode || 502,
    message:
      fortiErr ||
      `FortiGate (${apiMetaLabel}) rejected firewall authentication (HTTP ${resp?.httpCode || 502}). Check user password, auth server/LDAP name, and Captive/Firewall Auth policy on the appliance.`,
    messageFa: fortiErr
      ? `فورتی‌گیت (${apiMetaLabel}) درخواست احراز هویت را رد کرد: ${fortiErr}`
      : `فورتی‌گیت (${apiMetaLabel}) احراز هویت را رد کرد (HTTP ${resp?.httpCode || 502}). رمز کاربر هدف، نام سرور LDAP/RADIUS یا فعال‌بودن پالیسی احراز هویت روی فایروال را بررسی کنید.`,
  };
}
