import net from 'net';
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

export interface HelpdeskFortigateConnectorOption {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  authType: string;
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
    | 'policies';
  endpoint: string;
  ok: boolean;
  httpCode: number | null;
  latencyMs: number;
  recordCount: number;
  error?: string;
}

export interface HelpdeskFortigateAuthRecord {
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
  sessionCount: number;
  txBytes: number;
  rxBytes: number;
  totalBytes: number;
}

export interface HelpdeskFortigateSessionEntry {
  sessionId: string;
  srcIp: string;
  srcPort: number | null;
  dstIp: string;
  dstPort: number | null;
  dstHostname: string;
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

export interface HelpdeskFortigateInternalPathEntry {
  destinationIp: string;
  destinationHostname: string;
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
}

export interface HelpdeskFortigateInspectionResult {
  collectedAt: string;
  durationMs: number;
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
      isInternal: boolean;
      service: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      totalBytes: number;
    }>;
    topApplications: Array<{
      name: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
      totalBytes: number;
    }>;
  };
  matchedPolicies: HelpdeskFortigateMatchedPolicy[];
  vpnStatus: {
    hasActiveVpn: boolean;
    isFortiClientActive: boolean;
    primaryVpnType: string;
    tunnels: HelpdeskFortigateVpnTunnel[];
    internalPaths: HelpdeskFortigateInternalPathEntry[];
  };
  sessions: HelpdeskFortigateSessionEntry[];
  sessionsTruncated: boolean;
  moduleDiagnostics: HelpdeskFortigateModuleDiagnostic[];
}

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
    return val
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
  }
  if (Array.isArray(payload.details)) return payload.details;
  return [];
}

function protocolNumberToName(protoNum: number | null, rawProto?: string): string {
  const s = String(rawProto || '').trim().toUpperCase();
  if (s && !/^\d+$/.test(s)) return s;
  const num = protoNum ?? (s ? Number(s) : null);
  if (num === 6) return 'TCP';
  if (num === 17) return 'UDP';
  if (num === 1) return 'ICMP';
  if (num === 58) return 'ICMPv6';
  if (num === 47) return 'GRE';
  if (num === 50) return 'ESP';
  if (num === 51) return 'AH';
  return num !== null && Number.isFinite(num) ? `PROTO-${num}` : 'IP';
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
      verifySsl: rec.verifySsl,
      lastTestStatus: rec.lastTestStatus,
      lastTestedAt: rec.lastTestedAt,
      tags: Array.isArray(rec.tags) ? rec.tags : [],
      description: rec.description || '',
    }));
}

/**
 * Verifies the HelpDesk operator's own username & password authentically against
 * Local PostgreSQL PBKDF2 hash or Active Directory LDAP bind before running FortiGate inspection.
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
}): Promise<{ ok: true; verifiedVia: 'local' | 'ad'; verifiedUsername: string } | { ok: false; status: number; error: string; errorFa: string }> {
  const cleanOpUser = String(params.operatorUsername || '').trim();
  const rawPass = String(params.operatorPassword || '');

  if (!cleanOpUser || !rawPass) {
    return {
      ok: false,
      status: 400,
      error: 'Operator username and password are required to run FortiGate inspection.',
      errorFa: 'برای استعلام از فورتی‌گیت، وارد کردن نام کاربری و رمز عبور خود اپراتور الزامی است.',
    };
  }

  const sessionShort = normalizeShortUsername(params.sessionUser.username).toLowerCase();
  const enteredShort = normalizeShortUsername(cleanOpUser).toLowerCase();

  // Unless user is a full HelpDesk/Super Admin, the entered operator username must match their active logged-in session
  if (!params.hasFullAccess && enteredShort !== sessionShort && cleanOpUser.toLowerCase() !== params.sessionUser.username.toLowerCase()) {
    return {
      ok: false,
      status: 403,
      error: `Operator username "${cleanOpUser}" must match your signed-in account (${params.sessionUser.username}).`,
      errorFa: `نام کاربری واردشده («${cleanOpUser}») باید با حساب کاربری فعلی شما (${params.sessionUser.username}) مطابقت داشته باشد.`,
    };
  }

  // 1. Check local DB user record matching entered operator (or session user if short match)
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

  // 2. Active Directory LDAP bind verification for AD operators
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

export async function inspectFortigateUserAndTraffic(params: {
  connectorId: string;
  targetIp?: string;
  targetUsername?: string;
  vdom?: string;
}): Promise<HelpdeskFortigateInspectionResult> {
  const startedAt = Date.now();
  const connectorId = String(params.connectorId || '').trim();
  const targetIp = String(params.targetIp || '').trim();
  const targetUsername = String(params.targetUsername || '').trim();
  const vdom = String(params.vdom || '').trim();

  if (!connectorId) {
    throw new Error('Please select a FortiGate API connector.');
  }
  if (!targetIp && !targetUsername) {
    throw new Error('Please provide a Target IP Address, a Target Username, or both.');
  }
  if (targetIp && !net.isIPv4(targetIp)) {
    throw new Error(`Invalid target IPv4 address "${targetIp}".`);
  }

  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(connectorId);
  if (!connector || !connector.enabled || connector.provider !== 'fortigate') {
    throw new Error('Selected FortiGate API connector does not exist or is disabled.');
  }

  const vdomQuery = vdom ? { vdom } : undefined;
  const moduleDiagnostics: HelpdeskFortigateModuleDiagnostic[] = [];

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
      let usedPath = path;

      if (!resp.ok && fallbackPath && (resp.httpCode === 404 || resp.httpCode === 400)) {
        const fbResp = await invokeExternalApiConnector<T>(connector.id, {
          relativePath: fallbackPath,
          method: 'GET',
          query: Object.keys(mergedQuery).length > 0 ? mergedQuery : undefined,
        });
        if (fbResp.ok || fbResp.httpCode !== 404) {
          resp = fbResp;
          usedPath = fallbackPath;
        }
      }

      const fortiErr =
        resp.data && typeof resp.data === 'object' && String((resp.data as any).status || '').toLowerCase() === 'error'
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

  // Phase 1: Parallel fetch of firewall identity, auth users, detected devices, VPNs, policies, banned users & broad session slice
  const [
    sysStatusRes,
    vdomListRes,
    fwAuthRes,
    fssoRes,
    deviceRes,
    bannedRes,
    sslVpnRes,
    ipsecVpnRes,
    policyCmdbRes,
    broadSessionRes,
  ] = await Promise.all([
    callFg('system', '/api/v2/monitor/system/status'),
    invokeExternalApiConnector<any>(connector.id, { relativePath: '/api/v2/cmdb/system/vdom', method: 'GET' }).catch(() => null),
    callFg('firewall_auth', '/api/v2/monitor/user/firewall/select', undefined, '/api/v2/monitor/user/firewall'),
    callFg('fsso', '/api/v2/monitor/user/fsso', undefined, '/api/v2/monitor/user/fsso/select'),
    callFg(
      'devices',
      '/api/v2/monitor/user/device/query',
      undefined,
      '/api/v2/monitor/user/detected-device/select'
    ),
    callFg('banned', '/api/v2/monitor/user/banned/select'),
    callFg('ssl_vpn', '/api/v2/monitor/vpn/ssl', undefined, '/api/v2/monitor/vpn/ssl/select'),
    callFg('ipsec_vpn', '/api/v2/monitor/vpn/ipsec'),
    callFg('policies', '/api/v2/cmdb/firewall/policy'),
    callFg(
      'sessions',
      '/api/v2/monitor/firewall/session',
      { count: '800', summary: 'true', ip_version: 'ipboth' },
      '/api/v2/monitor/firewall/session'
    ),
  ]);

  // If primary system check returned hard network/401 failure AND nothing else succeeded, throw clear error
  if (!sysStatusRes.ok && moduleDiagnostics.every((d) => !d.ok)) {
    throw new Error(sysStatusRes.error || 'Unable to query FortiGate REST API.');
  }

  // Parse system info
  const sysJson: any = sysStatusRes.data || {};
  const sysR = sysJson.results && typeof sysJson.results === 'object' ? sysJson.results : {};
  const availableVdoms = extractResultsArray(vdomListRes?.data)
    .map((v: any) => String(v?.name || v?.vdom || '').trim())
    .filter(Boolean);

  const firewallSystem = {
    hostname: String(sysR.hostname || connector.name || '').trim(),
    model: String(
      sysR.model ||
        (sysR.model_name && sysR.model_number ? `${sysR.model_name}-${sysR.model_number}` : sysR.model_name || '')
    ).trim(),
    serial: String(sysJson.serial || sysR.serial || '').trim(),
    version: String(sysJson.version || sysR.version || '').trim(),
    build: String(sysJson.build || sysR.build || '').trim(),
    vdom: vdom || String(sysJson.vdom || sysR.vdom || 'root').trim(),
    availableVdoms,
  };

  // Build seed match sets
  const candidateIps = new Set<string>();
  const candidateUsernames = new Set<string>();
  const vpnTunnelIps = new Set<string>();

  if (targetIp) candidateIps.add(targetIp);
  if (targetUsername) {
    candidateUsernames.add(targetUsername.toLowerCase());
    candidateUsernames.add(normalizeShortUsername(targetUsername).toLowerCase());
  }

  // Helper to collect raw auth records
  const rawAuthRows = [
    ...extractResultsArray(fwAuthRes.data).map((r) => ({ ...r, _src: 'firewall_auth' })),
    ...extractResultsArray(fssoRes.data).map((r) => ({ ...r, _src: 'fsso' })),
  ];

  // Seed discovery Pass 1: discover IPs/usernames from Auth Users & SSL/IPsec VPN & Detected Devices
  const rawSslRows = extractResultsArray(sslVpnRes.data);
  const rawIpsecRows = extractResultsArray(ipsecVpnRes.data);
  const rawDeviceRows = extractResultsArray(deviceRes.data);
  const rawBannedRows = extractResultsArray(bannedRes.data);

  for (const row of rawAuthRows) {
    const rIp = String(row?.ipaddr || row?.ip || '').trim();
    const rUser = String(row?.username || row?.user_name || row?.user || '').trim();
    if ((targetIp && rIp === targetIp) || (candidateUsernames.size > 0 && doesUsernameMatch(rUser, candidateUsernames))) {
      if (rIp && net.isIPv4(rIp)) candidateIps.add(rIp);
      if (rUser) {
        candidateUsernames.add(rUser.toLowerCase());
        candidateUsernames.add(normalizeShortUsername(rUser).toLowerCase());
      }
    }
  }

  for (const row of rawDeviceRows) {
    const dIp = String(row?.ipv4_address || row?.ip || row?.ipaddr || '').trim();
    const dUser = String(row?.user || row?.username || '').trim();
    if ((targetIp && dIp === targetIp) || (candidateUsernames.size > 0 && doesUsernameMatch(dUser, candidateUsernames))) {
      if (dIp && net.isIPv4(dIp)) candidateIps.add(dIp);
      if (dUser) {
        candidateUsernames.add(dUser.toLowerCase());
        candidateUsernames.add(normalizeShortUsername(dUser).toLowerCase());
      }
    }
  }

  for (const row of rawSslRows) {
    const uName = String(row?.user_name || row?.username || row?.user || '').trim();
    const remIp = String(row?.remote_host || row?.src || '').trim();
    const subs = Array.isArray(row?.subsessions)
      ? row.subsessions
      : Array.isArray(row?.subsession)
      ? row.subsession
      : [];
    const subIps = subs.map((s: any) => String(s?.aip || s?.assigned_ip || '').trim()).filter(Boolean);
    const directAip = String(row?.aip || row?.assigned_ip || '').trim();
    if (directAip) subIps.push(directAip);

    const ipHit =
      (remIp && candidateIps.has(remIp)) || subIps.some((sip: string) => candidateIps.has(sip));
    const userHit = candidateUsernames.size > 0 && doesUsernameMatch(uName, candidateUsernames);
    if (ipHit || userHit) {
      if (uName) {
        candidateUsernames.add(uName.toLowerCase());
        candidateUsernames.add(normalizeShortUsername(uName).toLowerCase());
      }
      if (remIp && net.isIPv4(remIp)) candidateIps.add(remIp);
      for (const sip of subIps) {
        if (net.isIPv4(sip)) {
          candidateIps.add(sip);
          vpnTunnelIps.add(sip);
        }
      }
    }
  }

  for (const row of rawIpsecRows) {
    const xUser = String(row?.xauth_user || row?.xauthuser || row?.user || row?.username || '').trim();
    const rgwy = String(row?.rgwy || row?.remote_gw || '').trim();
    const dialupIp = String(row?.tun_id || row?.assigned_ip || '').trim();
    const proxyList = Array.isArray(row?.proxyid) ? row.proxyid : [];
    const selectorIps: string[] = [];
    for (const p2 of proxyList) {
      const srcs = Array.isArray(p2?.proxy_src) ? p2.proxy_src : [];
      for (const s of srcs) {
        const range = String(s?.subnet || s?.ip || '').split('/')[0].trim();
        if (range && net.isIPv4(range)) selectorIps.push(range);
      }
    }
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

  // Phase 2: Targeted session lookup for discovered IPs (critical when FortiGate has > 800 total firewall sessions)
  const rawSessionsMap = new Map<string, any>();
  const addRawSessions = (list: any[]) => {
    for (const s of list) {
      if (!s || typeof s !== 'object') continue;
      const src = String(s.saddr || s.src || s.srcip || '');
      const dst = String(s.daddr || s.dst || s.dstip || '');
      const sport = String(s.sport ?? '');
      const dport = String(s.dport ?? '');
      const proto = String(s.proto ?? s.protocol ?? '');
      const key = String(s.ses_id || s.session_id || `${src}:${sport}->${dst}:${dport}/${proto}/${s.policyid ?? ''}`);
      if (!rawSessionsMap.has(key)) rawSessionsMap.set(key, s);
    }
  };
  addRawSessions(extractResultsArray(broadSessionRes.data));

  const targetedIpList = Array.from(candidateIps).slice(0, 4);
  if (targetedIpList.length > 0) {
    const targetedCalls = await Promise.all(
      targetedIpList.map((ip) =>
        callFg('sessions', '/api/v2/monitor/firewall/session', {
          count: '500',
          summary: 'true',
          srcip: ip,
        }).catch(() => null)
      )
    );
    for (const tRes of targetedCalls) {
      if (tRes?.ok) addRawSessions(extractResultsArray(tRes.data));
    }
  }

  // Also check if broad sessions reveal additional IP for targetUsername or username for targetIp
  for (const s of rawSessionsMap.values()) {
    const sIp = String(s.saddr || s.src || s.srcip || '').trim();
    const sUser = String(s.username || s.user || '').trim();
    if (targetIp && sIp === targetIp && sUser) {
      candidateUsernames.add(sUser.toLowerCase());
      candidateUsernames.add(normalizeShortUsername(sUser).toLowerCase());
    }
    if (candidateUsernames.size > 0 && sUser && doesUsernameMatch(sUser, candidateUsernames) && net.isIPv4(sIp)) {
      candidateIps.add(sIp);
    }
  }

  // Filter final auth records
  const matchedAuthRecords: HelpdeskFortigateAuthRecord[] = [];
  for (const row of rawAuthRows) {
    const ipAddress = String(row?.ipaddr || row?.ip || '').trim();
    const username = String(row?.username || row?.user_name || row?.user || '').trim();
    const match =
      (ipAddress && candidateIps.has(ipAddress)) ||
      (username && doesUsernameMatch(username, candidateUsernames));
    if (!match) continue;
    const groups = toStringArray(row?.user_group || row?.groups || row?.group);
    matchedAuthRecords.push({
      username: username || '-',
      groups,
      ipAddress: ipAddress || '-',
      sourceInterface: String(row?.srcintf || row?.intf || '-').trim(),
      method:
        String(row?.method || row?.auth_type || (row?._src === 'fsso' ? 'FSSO' : 'Firewall Auth')).trim(),
      server: String(row?.server || row?.auth_server || '-').trim(),
      durationSec: toNullableNumber(row?.duration),
      expirySec: toNullableNumber(row?.expiry),
      txBytes: toNumber(row?.sentbyte ?? row?.sent_bytes ?? row?.tx_bytes, 0),
      rxBytes: toNumber(row?.rcvdbyte ?? row?.rcvd_bytes ?? row?.rx_bytes, 0),
      vdom: String(row?.vdom || firewallSystem.vdom || 'root').trim(),
    });
  }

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
  for (const row of rawSslRows) {
    const uName = String(row?.user_name || row?.username || row?.user || '').trim();
    const remIp = String(row?.remote_host || row?.src || '').trim();
    const subs =
      Array.isArray(row?.subsessions) && row.subsessions.length > 0
        ? row.subsessions
        : Array.isArray(row?.subsession) && row.subsession.length > 0
        ? row.subsession
        : [row];
    const anyIpMatch = subs.some((s: any) => {
      const aip = String(s?.aip || s?.assigned_ip || '').trim();
      return aip && candidateIps.has(aip);
    });
    const match =
      (remIp && candidateIps.has(remIp)) ||
      anyIpMatch ||
      (uName && doesUsernameMatch(uName, candidateUsernames));
    if (!match) continue;

    for (const sub of subs) {
      const modeRaw = String(sub?.mode || row?.mode || 'tunnel').toLowerCase();
      const isWeb = modeRaw.includes('web');
      const aip = String(sub?.aip || sub?.assigned_ip || row?.aip || '').trim();
      if (aip && net.isIPv4(aip)) vpnTunnelIps.add(aip);
      matchedTunnels.push({
        vpnType: isWeb ? 'ssl_vpn_web' : 'ssl_vpn_tunnel',
        isFortiClientLikely: !isWeb,
        tunnelName: isWeb ? 'SSL-VPN Web Portal' : 'FortiClient SSL-VPN Tunnel',
        username: uName || '-',
        userGroup: String(row?.group_name || '').trim(),
        assignedTunnelIp: aip || '-',
        remotePublicIp: remIp || '-',
        remotePort: toNullableNumber(sub?.port || row?.port),
        twoFactorAuth:
          row?.two_factor_auth !== undefined ? Boolean(row.two_factor_auth) : null,
        status: 'up',
        durationSec: toNullableNumber(row?.duration ?? sub?.duration),
        txBytes: toNumber(sub?.out_bytes ?? row?.out_bytes ?? sub?.tx_bytes, 0),
        rxBytes: toNumber(sub?.in_bytes ?? row?.in_bytes ?? sub?.rx_bytes, 0),
        phase2Selectors: [],
      });
    }
  }

  for (const row of rawIpsecRows) {
    const xUser = String(row?.xauth_user || row?.xauthuser || row?.user || row?.username || '').trim();
    const rgwy = String(row?.rgwy || row?.remote_gw || '').trim();
    const dialupIp = String(row?.tun_id || row?.assigned_ip || '').trim();
    const proxyList = Array.isArray(row?.proxyid) ? row.proxyid : [];
    const selectors = proxyList.map((p2: any) => ({
      name: String(p2?.p2name || p2?.name || '-').trim(),
      status: String(p2?.status || 'up').trim(),
      srcSubnet: toStringArray(p2?.proxy_src?.map?.((x: any) => x?.subnet || x?.ip)).join(', ') || '-',
      dstSubnet: toStringArray(p2?.proxy_dst?.map?.((x: any) => x?.subnet || x?.ip)).join(', ') || '-',
    }));
    const match =
      (rgwy && candidateIps.has(rgwy)) ||
      (dialupIp && candidateIps.has(dialupIp)) ||
      (xUser && doesUsernameMatch(xUser, candidateUsernames));
    if (!match) continue;
    const isDialup = Boolean(xUser || String(row?.name || '').includes('_'));
    if (dialupIp && net.isIPv4(dialupIp)) vpnTunnelIps.add(dialupIp);

    matchedTunnels.push({
      vpnType: isDialup ? 'ipsec_dialup' : 'ipsec_tunnel',
      isFortiClientLikely: isDialup,
      tunnelName: String(row?.name || 'IPsec VPN').trim(),
      username: xUser || '-',
      userGroup: String(row?.group || '').trim(),
      assignedTunnelIp: dialupIp || '-',
      remotePublicIp: rgwy || '-',
      remotePort: toNullableNumber(row?.rport),
      twoFactorAuth: null,
      status: selectors.some((s) => s.status.toLowerCase() === 'up') ? 'up' : String(row?.status || 'up'),
      durationSec: toNullableNumber(row?.creation_time),
      txBytes: toNumber(row?.outgoing_bytes ?? row?.out_bytes, 0),
      rxBytes: toNumber(row?.incoming_bytes ?? row?.in_bytes, 0),
      phase2Selectors: selectors,
    });
  }

  // Policy CMDB lookup map
  const policyMap = new Map<number, any>();
  for (const p of extractResultsArray(policyCmdbRes.data)) {
    const pid = toNullableNumber(p?.policyid);
    if (pid !== null) policyMap.set(pid, p);
  }

  // Filter and normalize active sessions for target IP(s), target username(s), or VPN tunnel IP(s)
  const sessions: HelpdeskFortigateSessionEntry[] = [];
  const policyTrafficAgg = new Map<
    number,
    { sessionCount: number; txBytes: number; rxBytes: number }
  >();
  const destAggMap = new Map<
    string,
    {
      dstIp: string;
      dstHostname: string;
      isInternal: boolean;
      service: string;
      sessionCount: number;
      txBytes: number;
      rxBytes: number;
    }
  >();
  const appAggMap = new Map<
    string,
    { name: string; sessionCount: number; txBytes: number; rxBytes: number }
  >();
  const internalPathMap = new Map<
    string,
    {
      destinationIp: string;
      destinationHostname: string;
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

  let totalTxBytes = 0;
  let totalRxBytes = 0;
  let wanSessionCount = 0;
  let internalSessionCount = 0;

  for (const raw of rawSessionsMap.values()) {
    const srcIp = String(raw?.saddr || raw?.src || raw?.srcip || '').trim();
    const dstIp = String(raw?.daddr || raw?.dst || raw?.dstip || '').trim();
    const sUser = String(raw?.username || raw?.user || '').trim();
    const srcIntf = String(raw?.srcintf || raw?.sintf || '').trim();
    const dstIntf = String(raw?.dstintf || raw?.dintf || '').trim();

    const matchesIp =
      (srcIp && candidateIps.has(srcIp)) || (dstIp && candidateIps.has(dstIp));
    const matchesUser = sUser && doesUsernameMatch(sUser, candidateUsernames);
    if (!matchesIp && !matchesUser) continue;

    const pid = toNullableNumber(raw?.policyid);
    const policyObj = pid !== null ? policyMap.get(pid) : null;
    const policyName =
      String(policyObj?.name || raw?.policyname || '').trim() ||
      (pid !== null ? `Policy #${pid}` : 'Implicit / System');

    const txBytes = toNumber(
      raw?.sentbyte ?? raw?.sent_bytes ?? raw?.tx_bytes ?? raw?.orig_bytes ?? raw?.out_bytes,
      0
    );
    const rxBytes = toNumber(
      raw?.rcvdbyte ?? raw?.rcvd_bytes ?? raw?.rx_bytes ?? raw?.reply_bytes ?? raw?.in_bytes,
      0
    );
    const totBytes = txBytes + rxBytes;
    const protoNum = toNullableNumber(raw?.proto ?? raw?.protocol);
    const protocol = protocolNumberToName(protoNum, raw?.proto_name || raw?.protocol_name);
    const dstPort = toNullableNumber(raw?.dport);
    const srcPort = toNullableNumber(raw?.sport);
    const dstHost = String(raw?.dhost || raw?.hostname || raw?.sni || '').trim();
    const service = String(raw?.service || (dstPort ? `${protocol}/${dstPort}` : protocol)).trim();
    const app = String(raw?.application || raw?.app || service || protocol).trim();
    const appCat = String(raw?.app_cat || raw?.appcat || '').trim();
    const natIp = String(raw?.nat || raw?.natip || '').trim();
    const isNat = Boolean(natIp && natIp !== srcIp && natIp !== '0.0.0.0');

    const isSslOrIpsecIntf =
      /^(?:ssl\.|ipsec|vpn|forticlient)/i.test(srcIntf) ||
      vpnTunnelIps.has(srcIp);
    const isInternalDst = Boolean(dstIp && isPrivateOrInternalIpv4(dstIp));

    if (isInternalDst) internalSessionCount++;
    else wanSessionCount++;

    totalTxBytes += txBytes;
    totalRxBytes += rxBytes;

    const entry: HelpdeskFortigateSessionEntry = {
      sessionId: String(raw?.ses_id || raw?.session_id || `${sessions.length + 1}`),
      srcIp: srcIp || '-',
      srcPort,
      dstIp: dstIp || '-',
      dstPort,
      dstHostname: dstHost,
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
      durationSec: toNullableNumber(raw?.duration),
      expirySec: toNullableNumber(raw?.expiry),
    };
    sessions.push(entry);

    if (pid !== null) {
      const agg = policyTrafficAgg.get(pid) || { sessionCount: 0, txBytes: 0, rxBytes: 0 };
      agg.sessionCount += 1;
      agg.txBytes += txBytes;
      agg.rxBytes += rxBytes;
      policyTrafficAgg.set(pid, agg);
    }

    if (dstIp) {
      const dAgg = destAggMap.get(dstIp) || {
        dstIp,
        dstHostname: dstHost,
        isInternal: isInternalDst,
        service,
        sessionCount: 0,
        txBytes: 0,
        rxBytes: 0,
      };
      dAgg.sessionCount += 1;
      dAgg.txBytes += txBytes;
      dAgg.rxBytes += rxBytes;
      if (!dAgg.dstHostname && dstHost) dAgg.dstHostname = dstHost;
      destAggMap.set(dstIp, dAgg);
    }

    const appKey = app || service || protocol;
    const aAgg = appAggMap.get(appKey) || {
      name: appKey,
      sessionCount: 0,
      txBytes: 0,
      rxBytes: 0,
    };
    aAgg.sessionCount += 1;
    aAgg.txBytes += txBytes;
    aAgg.rxBytes += rxBytes;
    appAggMap.set(appKey, aAgg);

    // FortiClient / VPN Internal Paths Accessed
    if (isSslOrIpsecIntf && isInternalDst && dstIp) {
      const pKey = `${srcIp}->${dstIp}:${dstIntf}`;
      const existingPath = internalPathMap.get(pKey) || {
        destinationIp: dstIp,
        destinationHostname: dstHost,
        destinationPorts: new Set<number>(),
        services: new Set<string>(),
        applications: new Set<string>(),
        protocols: new Set<string>(),
        srcTunnelIp: srcIp,
        srcInterface: srcIntf || '-',
        dstInterface: dstIntf || '-',
        policyIds: new Set<number>(),
        policyNames: new Set<string>(),
        sessionCount: 0,
        txBytes: 0,
        rxBytes: 0,
      };
      if (dstPort !== null) existingPath.destinationPorts.add(dstPort);
      if (service) existingPath.services.add(service);
      if (app) existingPath.applications.add(app);
      if (protocol) existingPath.protocols.add(protocol);
      if (pid !== null) existingPath.policyIds.add(pid);
      if (policyName) existingPath.policyNames.add(policyName);
      if (!existingPath.destinationHostname && dstHost) existingPath.destinationHostname = dstHost;
      existingPath.sessionCount += 1;
      existingPath.txBytes += txBytes;
      existingPath.rxBytes += rxBytes;
      internalPathMap.set(pKey, existingPath);
    }
  }

  // Sort sessions descending by bytes so heaviest traffic flows surface first
  sessions.sort((a, b) => b.totalBytes - a.totalBytes);
  const sessionsTruncated = sessions.length > 350;
  const boundedSessions = sessions.slice(0, 350);

  // Build matched policies list sorted by total traffic
  const matchedPolicies: HelpdeskFortigateMatchedPolicy[] = Array.from(policyTrafficAgg.entries())
    .map(([pid, stats]) => {
      const p = policyMap.get(pid);
      return {
        policyId: pid,
        name: String(p?.name || `Policy #${pid}`).trim(),
        vdom: firewallSystem.vdom,
        action: String(p?.action || 'accept').trim(),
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
        sessionCount: stats.sessionCount,
        txBytes: stats.txBytes,
        rxBytes: stats.rxBytes,
        totalBytes: stats.txBytes + stats.rxBytes,
      };
    })
    .sort((a, b) => b.totalBytes - a.totalBytes);

  const topDestinations = Array.from(destAggMap.values())
    .map((d) => ({ ...d, totalBytes: d.txBytes + d.rxBytes }))
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 10);

  const topApplications = Array.from(appAggMap.values())
    .map((a) => ({ ...a, totalBytes: a.txBytes + a.rxBytes }))
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 10);

  const internalPaths: HelpdeskFortigateInternalPathEntry[] = Array.from(internalPathMap.values())
    .map((p) => ({
      destinationIp: p.destinationIp,
      destinationHostname: p.destinationHostname,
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
  const authGroups = Array.from(new Set(matchedAuthRecords.flatMap((r) => r.groups)));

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

  return {
    collectedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - startedAt),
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
      primaryUsername: targetUsername || resolvedUsernamesList[0] || '',
      discoveredIps: resolvedIpsList,
      discoveredUsernames: resolvedUsernamesList,
      vpnTunnelIps: Array.from(vpnTunnelIps),
      isQuarantinedOrBanned: bannedDetails.length > 0,
      bannedDetails,
    },
    firewallSystem,
    internetAuth: {
      isAuthenticated,
      status: !authAvailable && !isAuthenticated ? 'unavailable' : isAuthenticated ? 'authenticated' : 'not_authenticated',
      primaryMethod:
        matchedAuthRecords[0]?.method ||
        (isAuthenticated ? 'Session Identity' : 'Not Authenticated'),
      primaryGroups: authGroups,
      records: matchedAuthRecords,
    },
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
      topApplications,
    },
    matchedPolicies,
    vpnStatus: {
      hasActiveVpn,
      isFortiClientActive,
      primaryVpnType,
      tunnels: matchedTunnels,
      internalPaths,
    },
    sessions: boundedSessions,
    sessionsTruncated,
    moduleDiagnostics,
  };
}
