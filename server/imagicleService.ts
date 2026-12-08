import {
  ExternalApiIntegrationRecord,
  getExternalApiIntegrationByIdOrSlugFromDb,
  listExternalApiIntegrationsRawFromDb,
} from './db';
import {
  invokeExternalApiConnector,
  invokeImagicleSoapEndpoint,
} from './externalApiService';

// ============================================================================
// Types
// ============================================================================

export type ImagicleTimeRange = '7d' | '30d' | '90d' | '180d' | 'custom';
export type ImagicleCallDirection = 'internal' | 'outbound' | 'inbound';
export type ImagicleCallScope = 'internal' | 'external';
export type ImagicleCallStatus = 'answered' | 'missed';

export interface ImagicleConnectorOption {
  id: string;
  slug: string;
  name: string;
  baseUrl: string;
  authType: string;
  healthPath: string;
  tags: string[];
  lastTestStatus: 'untested' | 'ok' | 'error';
  lastTestMessage: string;
  lastTestedAt: string | null;
}

export interface ImagicleEndpointDiagnostic {
  category: 'users' | 'cdr_rest' | 'cdr_soap';
  endpoint: string;
  ok: boolean;
  httpCode: number | null;
  latencyMs: number;
  recordCount: number;
  error?: string;
}

export interface ImagicleDirectoryUser {
  key: string;
  username: string;
  displayName: string;
  department: string;
  primaryExtension: string;
  extensions: string[];
  email: string;
}

export interface ImagicleCallRecord {
  id: string;
  startedAt: string;
  startedAtMs: number;
  durationSec: number;
  ringDurationSec: number;
  callerNumber: string;
  callerName: string;
  callerDepartment: string;
  calleeNumber: string;
  calleeName: string;
  calleeDepartment: string;
  ownerKey: string;
  ownerDisplayName: string;
  ownerDepartment: string;
  direction: ImagicleCallDirection;
  scope: ImagicleCallScope;
  status: ImagicleCallStatus;
  cost: number;
  currency: string;
  trunk: string;
  site: string;
}

export interface ImagicleUserSummary {
  key: string;
  displayName: string;
  username: string;
  primaryExtension: string;
  extensions: string[];
  department: string;
  totalCalls: number;
  outboundCalls: number;
  internalOutboundCalls: number;
  externalOutboundCalls: number;
  inboundCalls: number;
  internalInboundCalls: number;
  externalInboundCalls: number;
  answeredInboundCalls: number;
  missedInboundCalls: number;
  missedRatePct: number;
  totalDurationSec: number;
  outboundDurationSec: number;
  inboundDurationSec: number;
  avgDurationSec: number;
  maxDurationSec: number;
  totalCost: number;
  lastCallAt: string | null;
  lastMissedAt: string | null;
}

export interface ImagicleDepartmentSummary {
  department: string;
  userCount: number;
  totalCalls: number;
  internalCalls: number;
  externalOutboundCalls: number;
  externalInboundCalls: number;
  answeredCalls: number;
  missedCalls: number;
  missedRatePct: number;
  totalDurationSec: number;
  avgDurationSec: number;
  totalCost: number;
  topUserKey: string;
  topUserName: string;
}

export interface ImagicleWeeklyPoint {
  weekKey: string;
  weekLabel: string;
  startDate: string;
  endDate: string;
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  internalCalls: number;
  externalCalls: number;
  externalOutboundCalls: number;
  externalInboundCalls: number;
  totalDurationSec: number;
  rank: number;
  isPeakWeek: boolean;
}

export interface ImagicleDailyPoint {
  date: string;
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  internalCalls: number;
  externalCalls: number;
  totalDurationSec: number;
}

export interface ImagicleHourlyPoint {
  hour: number;
  label: string;
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  internalCalls: number;
  externalCalls: number;
}

export interface ImagicleWeekdayPoint {
  dayIndex: number;
  totalCalls: number;
  missedCalls: number;
  internalCalls: number;
  externalCalls: number;
}

export interface ImagicleDurationBucket {
  bucketKey: 'lt1m' | '1to5m' | '5to15m' | 'gt15m';
  count: number;
  pct: number;
}

export interface ImagicleExternalNumberStat {
  number: string;
  label: string;
  totalCalls: number;
  outboundCalls: number;
  inboundCalls: number;
  missedCalls: number;
  totalDurationSec: number;
  totalCost: number;
}

export interface ImagicleOverviewSummary {
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  answerRatePct: number;
  missedRatePct: number;
  internalCalls: number;
  externalCalls: number;
  externalOutboundCalls: number;
  externalInboundCalls: number;
  totalDurationSec: number;
  avgDurationSec: number;
  maxDurationSec: number;
  totalCost: number;
  currency: string;
  uniqueUsersCount: number;
  uniqueDepartmentsCount: number;
  peakWeek: {
    weekKey: string;
    weekLabel: string;
    startDate: string;
    endDate: string;
    totalCalls: number;
  } | null;
  peakHour: {
    hour: number;
    label: string;
    totalCalls: number;
  } | null;
}

export interface ImagicleOverviewSnapshot {
  connectorId: string;
  connectorSlug: string;
  connectorName: string;
  connectorBaseUrl: string;
  collectedAt: string;
  range: ImagicleTimeRange;
  fromIso: string;
  toIso: string;
  apiSourceLabel: string;
  totalRawCallsFetched: number;
  summary: ImagicleOverviewSummary;
  topCallees: ImagicleUserSummary[];
  topInternalCallers: ImagicleUserSummary[];
  topExternalCallers: ImagicleUserSummary[];
  topCallers: ImagicleUserSummary[];
  highestMissedUsers: ImagicleUserSummary[];
  departmentStats: ImagicleDepartmentSummary[];
  weeklyTrend: ImagicleWeeklyPoint[];
  dailyTrend: ImagicleDailyPoint[];
  hourlyDistribution: ImagicleHourlyPoint[];
  weekdayDistribution: ImagicleWeekdayPoint[];
  durationBuckets: ImagicleDurationBucket[];
  topExternalNumbers: ImagicleExternalNumberStat[];
  users: ImagicleUserSummary[];
  recentCalls: ImagicleCallRecord[];
  diagnostics: ImagicleEndpointDiagnostic[];
  noEndpointMatched: boolean;
}

export interface ImagicleUserContactStat {
  partyNumber: string;
  partyName: string;
  department: string;
  scope: ImagicleCallScope;
  totalCalls: number;
  outboundCalls: number;
  inboundCalls: number;
  missedCalls: number;
  totalDurationSec: number;
}

export interface ImagicleUserDetailPayload {
  connectorId: string;
  connectorName: string;
  collectedAt: string;
  range: ImagicleTimeRange;
  fromIso: string;
  toIso: string;
  user: ImagicleUserSummary;
  weeklyTrend: ImagicleWeeklyPoint[];
  dailyTrend: ImagicleDailyPoint[];
  hourlyDistribution: ImagicleHourlyPoint[];
  topContacts: ImagicleUserContactStat[];
  calls: ImagicleCallRecord[];
}

// ============================================================================
// Server-Side In-Memory Cache & Rate Guard
// ============================================================================

interface CachedImagicleBundle {
  snapshot: ImagicleOverviewSnapshot;
  allCalls: ImagicleCallRecord[];
  cachedAtMs: number;
}

const IMAGICLE_CACHE_TTL_MS = 120_000;
const IMAGICLE_BUNDLE_CACHE = new Map<string, CachedImagicleBundle>();
const IMAGICLE_RATE_WINDOW = new Map<string, number[]>();

export function checkImagicleRateLimit(actor: string, connectorId: string): {
  allowed: boolean;
  retryAfterSec: number;
  limit: number;
  remaining: number;
  windowSeconds: number;
  error: string;
  errorFa: string;
} {
  const limit = 30;
  const windowSeconds = 60;
  const now = Date.now();
  const key = `${actor}::${connectorId}`;
  const cutoff = now - windowSeconds * 1000;
  const list = (IMAGICLE_RATE_WINDOW.get(key) || []).filter((ts) => ts > cutoff);
  if (list.length >= limit) {
    const oldest = list[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowSeconds * 1000 - now) / 1000));
    IMAGICLE_RATE_WINDOW.set(key, list);
    return {
      allowed: false,
      retryAfterSec,
      limit,
      remaining: 0,
      windowSeconds,
      error: `Too many Imagicle analytics refresh requests. Please wait ${retryAfterSec}s.`,
      errorFa: `تعداد درخواست‌های بازخوانی ایمجیکل بیش از حد مجاز است. لطفاً ${retryAfterSec} ثانیه صبر کنید.`,
    };
  }
  list.push(now);
  IMAGICLE_RATE_WINDOW.set(key, list);
  return {
    allowed: true,
    retryAfterSec: 0,
    limit,
    remaining: Math.max(0, limit - list.length),
    windowSeconds,
    error: '',
    errorFa: '',
  };
}

export async function listAvailableImagicleConnectors(): Promise<ImagicleConnectorOption[]> {
  const all = await listExternalApiIntegrationsRawFromDb();
  return all
    .filter((rec) => rec.enabled && rec.provider === 'imagicle')
    .map((rec) => ({
      id: rec.id,
      slug: rec.slug,
      name: rec.name,
      baseUrl: rec.baseUrl,
      authType: rec.authType,
      healthPath: rec.healthPath || '',
      tags: Array.isArray(rec.tags) ? rec.tags : [],
      lastTestStatus: rec.lastTestStatus,
      lastTestMessage: rec.lastTestMessage || '',
      lastTestedAt: rec.lastTestedAt || null,
    }));
}

// ============================================================================
// Date & XML / Parsing Utilities
// ============================================================================

export function resolveImagicleDateWindow(params: {
  range?: string;
  from?: string;
  to?: string;
}): {
  range: ImagicleTimeRange;
  fromDate: Date;
  toDate: Date;
  fromIso: string;
  toIso: string;
} {
  const rawRange = String(params.range || '30d').trim().toLowerCase();
  const range: ImagicleTimeRange =
    rawRange === '7d' || rawRange === '30d' || rawRange === '90d' || rawRange === '180d' || rawRange === 'custom'
      ? rawRange
      : '30d';

  const now = new Date();
  let toDate = new Date(now.getTime());
  let fromDate: Date;

  if (range === 'custom' && params.from) {
    const parsedFrom = Date.parse(params.from);
    const parsedTo = params.to ? Date.parse(params.to) : now.getTime();
    fromDate = Number.isFinite(parsedFrom)
      ? new Date(parsedFrom)
      : new Date(now.getTime() - 30 * 86400 * 1000);
    toDate = Number.isFinite(parsedTo) ? new Date(parsedTo) : now;
    if (toDate.getTime() < fromDate.getTime()) {
      const tmp = fromDate;
      fromDate = toDate;
      toDate = tmp;
    }
    if (params.to && /^\d{4}-\d{2}-\d{2}$/.test(params.to.trim())) {
      toDate.setHours(23, 59, 59, 999);
    }
  } else {
    const days = range === '7d' ? 7 : range === '90d' ? 90 : range === '180d' ? 180 : 30;
    fromDate = new Date(now.getTime() - days * 86400 * 1000);
  }

  return {
    range,
    fromDate,
    toDate,
    fromIso: fromDate.toISOString(),
    toIso: toDate.toISOString(),
  };
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec) || 32))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16) || 32))
    .replace(/&amp;/g, '&');
}

function escapeXmlValue(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Pure TypeScript XML repeating-record parser for Imagicle SOAP/ASMX responses
 * (Billy Blue WsPublicServices.asmx / ArrayOfUser / DataSet DiffGram).
 */
function parseXmlRecordNodes(xmlText: string, candidateRecordTags: string[]): Array<Record<string, string>> {
  const rows: Array<Record<string, string>> = [];
  if (!xmlText || !xmlText.includes('<')) return rows;

  let blockRegex: RegExp | null = null;
  for (const tag of candidateRecordTags) {
    const re = new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*)>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>`, 'gi');
    if (re.test(xmlText)) {
      blockRegex = new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*)>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>`, 'gi');
      break;
    }
  }
  if (!blockRegex) return rows;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(xmlText)) !== null) {
    const attrText = match[1] || '';
    const innerXml = match[2] || '';
    const record: Record<string, string> = {};

    // Attributes on the node
    const attrRe = /([\w:-]+)=["']([^"']*)["']/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRe.exec(attrText)) !== null) {
      const k = attrMatch[1].split(':').pop()!;
      record[k] = decodeXmlEntities(attrMatch[2]).trim();
    }

    // Leaf child elements
    const childRe = /<(?:\w+:)?([\w.-]+)\b[^>]*>([^<]*)<\/(?:\w+:)?\1>/g;
    let childMatch: RegExpExecArray | null;
    while ((childMatch = childRe.exec(innerXml)) !== null) {
      const k = childMatch[1];
      const v = decodeXmlEntities(childMatch[2]).trim();
      if (v) {
        record[k] = v;
      } else if (!(k in record)) {
        record[k] = '';
      }
    }

    if (Object.keys(record).length > 0) {
      rows.push(record);
    }
    if (rows.length >= 25000) break;
  }

  return rows;
}

function getFieldCI(obj: any, candidates: string[]): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const key of candidates) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  const lowerMap = new Map<string, unknown>();
  for (const k of Object.keys(obj)) {
    lowerMap.set(k.toLowerCase().replace(/[^a-z0-9]/g, ''), obj[k]);
  }
  for (const key of candidates) {
    const norm = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    const val = lowerMap.get(norm);
    if (val !== undefined && val !== null && val !== '') {
      return val;
    }
  }
  return undefined;
}

function asStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    const nested =
      (val as any).displayName ??
      (val as any).fullName ??
      (val as any).name ??
      (val as any).value ??
      (val as any).number ??
      (val as any).extension ??
      '';
    return String(nested || '').trim();
  }
  return String(val).trim();
}

function parseImagicleTimestampMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw > 1e9 ? raw * 1000 : NaN;
  }
  const s = asStr(raw);
  if (!s) return NaN;

  // Microsoft JSON /Date(1700000000000)/
  const msDate = s.match(/\/Date\((-?\d+)(?:[+-]\d+)?\)\//i);
  if (msDate) {
    return Number(msDate[1]);
  }

  // DD/MM/YYYY HH:mm(:ss)
  const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]) - 1;
    const year = Number(dmyMatch[3]);
    const hour = Number(dmyMatch[4] || 0);
    const min = Number(dmyMatch[5] || 0);
    const sec = Number(dmyMatch[6] || 0);
    return new Date(year, month, day, hour, min, sec).getTime();
  }

  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function parseImagicleDurationSec(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const s = asStr(raw);
  if (!s) return 0;
  // HH:MM:SS or MM:SS
  const hmsMatch = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?(?:\.\d+)?$/);
  if (hmsMatch) {
    if (hmsMatch[3] !== undefined) {
      return Number(hmsMatch[1]) * 3600 + Number(hmsMatch[2]) * 60 + Number(hmsMatch[3]);
    }
    return Number(hmsMatch[1]) * 60 + Number(hmsMatch[2]);
  }
  // ISO-8601 duration PT1H2M3S
  const isoDur = s.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (isoDur) {
    const h = Number(isoDur[1] || 0);
    const m = Number(isoDur[2] || 0);
    const sec = Math.round(Number(isoDur[3] || 0));
    return h * 3600 + m * 60 + sec;
  }
  const num = Number(s.replace(',', '.'));
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0;
}

function parseImagicleNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = asStr(raw).replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  // Handle European comma decimals when there is no dot
  const normalized = s.includes(',') && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '');
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

function cleanPhoneDigits(raw: string): string {
  return raw.replace(/[^0-9+*#a-zA-Z_-]/g, '').trim();
}

function extractArrayFromPayload(data: unknown): { items: any[]; nextCursor?: string; total?: number } {
  if (!data) return { items: [] };
  if (Array.isArray(data)) return { items: data };
  if (typeof data !== 'object') return { items: [] };
  const obj: any = data;
  const candidateLists = [
    obj.items,
    obj.Items,
    obj.calls,
    obj.Calls,
    obj.cdr,
    obj.Cdr,
    obj.records,
    obj.Records,
    obj.results,
    obj.Results,
    obj.users,
    obj.Users,
    obj.data,
    obj.Data,
    obj.rows,
    obj.Rows,
    obj.list,
    obj.List,
  ];
  for (const list of candidateLists) {
    if (Array.isArray(list)) {
      const nextCursor = asStr(
        obj.nextPageToken ?? obj.nextCursor ?? obj.continuationToken ?? obj.next ?? ''
      );
      const total = typeof obj.total === 'number' ? obj.total : typeof obj.totalCount === 'number' ? obj.totalCount : undefined;
      return { items: list, ...(nextCursor ? { nextCursor } : {}), ...(total !== undefined ? { total } : {}) };
    }
    if (list && typeof list === 'object' && Array.isArray((list as any).items || (list as any).calls || (list as any).users)) {
      const inner = (list as any).items || (list as any).calls || (list as any).users;
      return { items: inner };
    }
  }
  return { items: [] };
}

// ============================================================================
// Users Directory Fetcher (UCX Suite 2025.6.2 + Legacy + Cloud)
// ============================================================================

interface DirectoryLookup {
  users: ImagicleDirectoryUser[];
  byExt: Map<string, ImagicleDirectoryUser>;
  byUser: Map<string, ImagicleDirectoryUser>;
  byName: Map<string, ImagicleDirectoryUser>;
}

function normalizeUserRecord(raw: any): ImagicleDirectoryUser | null {
  if (!raw || typeof raw !== 'object') return null;
  const username = asStr(
    getFieldCI(raw, ['username', 'userName', 'userId', 'uid', 'login', 'accountName', 'sAMAccountName', 'id'])
  );
  const firstName = asStr(getFieldCI(raw, ['firstName', 'givenName', 'name']));
  const lastName = asStr(getFieldCI(raw, ['lastName', 'surname']));
  const explicitDisplay = asStr(
    getFieldCI(raw, ['displayName', 'fullName', 'description', 'userDisplayName', 'commonName'])
  );
  const displayName =
    explicitDisplay ||
    [firstName, lastName].filter(Boolean).join(' ').trim() ||
    username;

  const department = asStr(
    getFieldCI(raw, ['department', 'departmentName', 'dept', 'office', 'costCenter', 'group', 'organizationUnit', 'ou'])
  );
  const primaryExt = cleanPhoneDigits(
    asStr(
      getFieldCI(raw, [
        'firstExtension',
        'primaryExtension',
        'extension',
        'internalNumber',
        'phoneNumber',
        'phone',
        'ext',
        'number',
      ])
    )
  );
  const email = asStr(getFieldCI(raw, ['email', 'mail', 'emailAddress']));

  const extraExtsRaw = getFieldCI(raw, ['extensions', 'phoneNumbers', 'numbers', 'lines', 'aliases']);
  const exts = new Set<string>();
  if (primaryExt) exts.add(primaryExt);
  if (Array.isArray(extraExtsRaw)) {
    for (const item of extraExtsRaw) {
      const n = cleanPhoneDigits(asStr(typeof item === 'object' ? item?.number || item?.extension || item?.pattern : item));
      if (n) exts.add(n);
    }
  } else if (typeof extraExtsRaw === 'string') {
    for (const piece of extraExtsRaw.split(/[,;\s]+/)) {
      const n = cleanPhoneDigits(piece);
      if (n) exts.add(n);
    }
  }

  const key = (username || primaryExt || displayName).toLowerCase();
  if (!key) return null;

  return {
    key,
    username: username || primaryExt || displayName,
    displayName: displayName || username || primaryExt,
    department,
    primaryExtension: primaryExt || Array.from(exts)[0] || '',
    extensions: Array.from(exts),
    email,
  };
}

async function fetchImagicleUsersDirectory(
  connector: ExternalApiIntegrationRecord,
  diagnostics: ImagicleEndpointDiagnostic[]
): Promise<DirectoryLookup> {
  const candidates = [
    '/fw/Apps/ApplicationSuite/WebAPI/UsersManagement/Users',
    '/fw/Apps/ApplicationSuite/WebAPI/UsersManagement/users',
    '/fw/Apps/ApplicationSuite/WebAPI/Users',
    '/api/v2/users',
    '/api/v1/users',
  ];

  const collected: ImagicleDirectoryUser[] = [];
  for (const path of candidates) {
    try {
      const res = await invokeExternalApiConnector(connector.id, {
        method: 'GET',
        relativePath: path,
        timeoutMs: Math.min(connector.timeoutMs || 15000, 12000),
      });
      let rawList: any[] = [];
      if (res.ok) {
        if (res.data) {
          rawList = extractArrayFromPayload(res.data).items;
        } else if (res.rawText && res.rawText.trim().startsWith('<')) {
          rawList = parseXmlRecordNodes(res.rawText, ['User', 'UserData', 'Users', 'Table', 'item']);
        }
      }
      diagnostics.push({
        category: 'users',
        endpoint: path,
        ok: res.ok && rawList.length >= 0 && !/<html\b/i.test(res.rawText || ''),
        httpCode: res.httpCode,
        latencyMs: res.latencyMs,
        recordCount: rawList.length,
        ...(res.ok ? {} : { error: `HTTP ${res.httpCode}` }),
      });

      if (res.ok && rawList.length > 0) {
        for (const item of rawList) {
          const norm = normalizeUserRecord(item);
          if (norm) collected.push(norm);
        }
        break;
      }
    } catch (err: any) {
      diagnostics.push({
        category: 'users',
        endpoint: path,
        ok: false,
        httpCode: null,
        latencyMs: 0,
        recordCount: 0,
        error: String(err?.message || 'Request failed'),
      });
    }
  }

  const byExt = new Map<string, ImagicleDirectoryUser>();
  const byUser = new Map<string, ImagicleDirectoryUser>();
  const byName = new Map<string, ImagicleDirectoryUser>();

  for (const u of collected) {
    if (u.username) byUser.set(u.username.toLowerCase(), u);
    if (u.displayName) byName.set(u.displayName.toLowerCase(), u);
    for (const ext of u.extensions) {
      if (ext) byExt.set(ext.toLowerCase(), u);
    }
  }

  return { users: collected, byExt, byUser, byName };
}

// ============================================================================
// CDR Fetcher (UCX Suite rel. 2025.6.2 REST + Cloud REST + Billy Blue SOAP)
// ============================================================================

function formatDateYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateYmdHms(d: Date): string {
  return `${formatDateYmd(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function buildRestCdrCandidates(connector: ExternalApiIntegrationRecord, endpointOverride?: string): string[] {
  const candidates: string[] = [];
  if (endpointOverride && endpointOverride.trim()) {
    candidates.push(endpointOverride.trim());
  }
  for (const tag of connector.tags || []) {
    const m = tag.match(/^(?:cdr|calls|path)\s*:\s*(.+)$/i);
    if (m?.[1]?.trim()) {
      candidates.push(m[1].trim());
    }
  }
  if (
    connector.healthPath &&
    /call|cdr|analytics|bblue|billyblue|report/i.test(connector.healthPath) &&
    !/asmx|wsdl/i.test(connector.healthPath)
  ) {
    candidates.push(connector.healthPath.trim());
  }

  const standardPaths = [
    '/fw/Apps/CallAnalytics/WebAPI/Calls',
    '/fw/Apps/CallAnalytics/WebAPI/v1/Calls',
    '/fw/Apps/CallAnalytics/WebAPI/Cdr',
    '/fw/Apps/CallAnalytics/WebAPI/Reports/Calls',
    '/fw/Apps/BillyBlue/WebAPI/Calls',
    '/fw/Apps/BillyBlue/WebAPI/Cdr',
    '/fw/Apps/BBlue/WebAPI/Calls',
    '/fw/Apps/ApplicationSuite/WebAPI/CallAnalytics/Calls',
    '/api/v2/cdr/calls',
    '/api/v1/cdr/calls',
    '/api/v2/calls',
    '/api/v1/calls',
    '/api/calls',
  ];

  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of [...candidates, ...standardPaths]) {
    const clean = p.trim();
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    out.push(clean);
  }
  return out;
}

async function fetchCdrViaRest(
  connector: ExternalApiIntegrationRecord,
  fromDate: Date,
  toDate: Date,
  diagnostics: ImagicleEndpointDiagnostic[],
  endpointOverride?: string
): Promise<{ ok: boolean; sourceLabel: string; authRejected: boolean; authCode: number | null; rawRows: any[] }> {
  const paths = buildRestCdrCandidates(connector, endpointOverride);
  const fromIso = fromDate.toISOString();
  const toIso = toDate.toISOString();
  const fromYmd = formatDateYmd(fromDate);
  const toYmd = formatDateYmd(toDate);

  let sawAuthError = false;
  let authCode: number | null = null;

  for (const basePath of paths) {
    const queryVariants: Array<Record<string, string | number>> = [
      { from: fromIso, to: toIso, limit: 2000, page: 1 },
      { startDate: fromYmd, endDate: toYmd, pageSize: 2000, page: 1 },
      { dateFrom: fromYmd, dateTo: toYmd, top: 2000 },
    ];

    for (let vIdx = 0; vIdx < queryVariants.length; vIdx++) {
      const q = queryVariants[vIdx];
      try {
        const res = await invokeExternalApiConnector(connector.id, {
          method: 'GET',
          relativePath: basePath,
          query: q,
          timeoutMs: Math.max(connector.timeoutMs || 15000, 20000),
        });

        if (res.httpCode === 401 || res.httpCode === 403) {
          sawAuthError = true;
          authCode = res.httpCode;
          diagnostics.push({
            category: 'cdr_rest',
            endpoint: basePath,
            ok: false,
            httpCode: res.httpCode,
            latencyMs: res.latencyMs,
            recordCount: 0,
            error: `HTTP ${res.httpCode}`,
          });
          break;
        }

        const isHtmlLogin = /<html\b/i.test(res.rawText || '') && /login|sign\s*in/i.test(res.rawText || '');
        if (!res.ok || isHtmlLogin) {
          if (vIdx === 0 || res.httpCode === 404 || res.httpCode === 405) {
            diagnostics.push({
              category: 'cdr_rest',
              endpoint: basePath,
              ok: false,
              httpCode: res.httpCode,
              latencyMs: res.latencyMs,
              recordCount: 0,
              error: isHtmlLogin ? 'HTML login redirect' : `HTTP ${res.httpCode}`,
            });
          }
          if (res.httpCode === 404 || res.httpCode === 405 || isHtmlLogin) {
            break; // Path does not exist on this server version
          }
          continue; // Try alternate query param convention (400 Bad Request)
        }

        let allItems: any[] = [];
        let nextCursor: string | undefined;
        if (res.data) {
          const parsed = extractArrayFromPayload(res.data);
          allItems = parsed.items;
          nextCursor = parsed.nextCursor;
        } else if (res.rawText && res.rawText.trim().startsWith('<')) {
          allItems = parseXmlRecordNodes(res.rawText, ['Call', 'CallRecord', 'Cdr', 'Table', 'item', 'row']);
        }

        diagnostics.push({
          category: 'cdr_rest',
          endpoint: basePath,
          ok: true,
          httpCode: res.httpCode,
          latencyMs: res.latencyMs,
          recordCount: allItems.length,
        });

        // Paginate if the endpoint returned a full page or cursor (up to 10 pages / 20,000 rows)
        const pageLimit = Number(q.limit || q.pageSize || q.top || 2000);
        let pageNum = 2;
        while ((nextCursor || (allItems.length >= pageLimit && pageLimit >= 100)) && pageNum <= 10 && allItems.length < 20000) {
          const nextQuery: Record<string, string | number> = nextCursor
            ? { ...q, pageToken: nextCursor, cursor: nextCursor, page: pageNum }
            : { ...q, page: pageNum, offset: (pageNum - 1) * pageLimit };
          const pageRes = await invokeExternalApiConnector(connector.id, {
            method: 'GET',
            relativePath: basePath,
            query: nextQuery,
            timeoutMs: Math.max(connector.timeoutMs || 15000, 20000),
          }).catch(() => null);
          if (!pageRes || !pageRes.ok || !pageRes.data) break;
          const nextParsed = extractArrayFromPayload(pageRes.data);
          if (nextParsed.items.length === 0) break;
          allItems.push(...nextParsed.items);
          nextCursor = nextParsed.nextCursor;
          if (!nextCursor && nextParsed.items.length < pageLimit) break;
          pageNum++;
        }

        return {
          ok: true,
          sourceLabel: `Imagicle REST API (${basePath})`,
          authRejected: false,
          authCode: null,
          rawRows: allItems,
        };
      } catch (err: any) {
        diagnostics.push({
          category: 'cdr_rest',
          endpoint: basePath,
          ok: false,
          httpCode: null,
          latencyMs: 0,
          recordCount: 0,
          error: String(err?.message || 'Transport error'),
        });
        break;
      }
    }
  }

  return {
    ok: false,
    sourceLabel: '',
    authRejected: sawAuthError,
    authCode,
    rawRows: [],
  };
}

function buildSoapCallListEnvelope(params: {
  operation: 'WsGetCallListByCondition' | 'WsGetCallList';
  username: string;
  password: string;
  fromDate: Date;
  toDate: Date;
}): string {
  const userEsc = escapeXmlValue(params.username);
  const passEsc = escapeXmlValue(params.password);
  const fromStr = escapeXmlValue(formatDateYmdHms(params.fromDate));
  const toStr = escapeXmlValue(formatDateYmdHms(params.toDate));

  if (params.operation === 'WsGetCallListByCondition') {
    const cond = escapeXmlValue(`StartTime >= '${formatDateYmdHms(params.fromDate)}' AND StartTime <= '${formatDateYmdHms(params.toDate)}'`);
    return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <WsGetCallListByCondition xmlns="http://tempuri.org/">
      <UserName>${userEsc}</UserName>
      <Password>${passEsc}</Password>
      <Condition>${cond}</Condition>
    </WsGetCallListByCondition>
  </soap:Body>
</soap:Envelope>`;
  }

  return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <WsGetCallList xmlns="http://tempuri.org/">
      <UserName>${userEsc}</UserName>
      <Password>${passEsc}</Password>
      <StartDate>${fromStr}</StartDate>
      <EndDate>${toStr}</EndDate>
    </WsGetCallList>
  </soap:Body>
</soap:Envelope>`;
}

async function fetchCdrViaSoap(
  connector: ExternalApiIntegrationRecord,
  fromDate: Date,
  toDate: Date,
  diagnostics: ImagicleEndpointDiagnostic[]
): Promise<{ ok: boolean; sourceLabel: string; authRejected: boolean; authCode: number | null; rawRows: any[] }> {
  const asmxPaths = [
    '/fwbib/WsPublicServices.asmx',
    '/fw/Apps/BillyBlue/WsPublicServices.asmx',
    '/WsPublicServices.asmx',
  ];
  const ops: Array<'WsGetCallListByCondition' | 'WsGetCallList'> = [
    'WsGetCallListByCondition',
    'WsGetCallList',
  ];

  let sawAuthError = false;
  let authCode: number | null = null;

  for (const asmxPath of asmxPaths) {
    for (const op of ops) {
      try {
        const res = await invokeImagicleSoapEndpoint({
          connectorId: connector.id,
          relativePath: asmxPath,
          soapAction: `http://tempuri.org/${op}`,
          timeoutMs: Math.max(connector.timeoutMs || 15000, 25000),
          buildSoapXml: ({ username, password, apiToken }) =>
            buildSoapCallListEnvelope({
              operation: op,
              username,
              password: password || apiToken,
              fromDate,
              toDate,
            }),
        });

        if (res.httpCode === 401 || res.httpCode === 403) {
          sawAuthError = true;
          authCode = res.httpCode;
          diagnostics.push({
            category: 'cdr_soap',
            endpoint: `${asmxPath} [${op}]`,
            ok: false,
            httpCode: res.httpCode,
            latencyMs: res.latencyMs,
            recordCount: 0,
            error: `HTTP ${res.httpCode}`,
          });
          break;
        }

        const hasFault = /<\s*(?:\w+:)?Fault\b/i.test(res.rawText || '');
        if (!res.ok || hasFault) {
          const faultMsg =
            res.rawText.match(/<(?:faultstring|Reason|Text)[^>]*>([\s\S]*?)<\/(?:faultstring|Reason|Text)>/i)?.[1]
              ?.replace(/<[^>]+>/g, '')
              .trim() || `HTTP ${res.httpCode}`;
          diagnostics.push({
            category: 'cdr_soap',
            endpoint: `${asmxPath} [${op}]`,
            ok: false,
            httpCode: res.httpCode,
            latencyMs: res.latencyMs,
            recordCount: 0,
            error: faultMsg.slice(0, 140),
          });
          if (res.httpCode === 404) break;
          continue;
        }

        const rows = parseXmlRecordNodes(res.rawText, [
          'CallRecord',
          'Table',
          'Call',
          'Cdr',
          'CallInfo',
          'item',
        ]);
        diagnostics.push({
          category: 'cdr_soap',
          endpoint: `${asmxPath} [${op}]`,
          ok: true,
          httpCode: res.httpCode,
          latencyMs: res.latencyMs,
          recordCount: rows.length,
        });
        return {
          ok: true,
          sourceLabel: `Imagicle Billy Blue SOAP (${asmxPath} -> ${op})`,
          authRejected: false,
          authCode: null,
          rawRows: rows,
        };
      } catch (err: any) {
        diagnostics.push({
          category: 'cdr_soap',
          endpoint: `${asmxPath} [${op}]`,
          ok: false,
          httpCode: null,
          latencyMs: 0,
          recordCount: 0,
          error: String(err?.message || 'SOAP connection error'),
        });
      }
    }
  }

  return {
    ok: false,
    sourceLabel: '',
    authRejected: sawAuthError,
    authCode,
    rawRows: [],
  };
}

// ============================================================================
// Call Normalization & Aggregation Engine
// ============================================================================

function looksLikeInternalExtension(num: string, knownExtSet: Set<string>): boolean {
  if (!num) return false;
  const lower = num.toLowerCase();
  if (knownExtSet.has(lower)) return true;
  // Standard PBX internal extensions are 2-6 pure digits (not starting with 00/+ trunk prefix)
  return /^[1-9]\d{1,5}$/.test(num);
}

function normalizeCdrRow(
  raw: any,
  idx: number,
  lookup: DirectoryLookup,
  knownExtSet: Set<string>
): ImagicleCallRecord | null {
  if (!raw || typeof raw !== 'object') return null;

  const startedAtMs = parseImagicleTimestampMs(
    getFieldCI(raw, [
      'startTime',
      'callStart',
      'startDateTime',
      'dateTime',
      'utcStartTime',
      'startedAt',
      'originationTime',
      'timestamp',
      'date',
      'callDate',
      'callTime',
    ])
  );
  if (!Number.isFinite(startedAtMs) || startedAtMs <= 946_684_800_000) {
    return null;
  }

  const durationSec = parseImagicleDurationSec(
    getFieldCI(raw, [
      'duration',
      'callDuration',
      'durationSec',
      'durationSeconds',
      'talkTime',
      'talkDuration',
      'conversationDuration',
      'billableSeconds',
      'durationFormatted',
      'length',
    ])
  );
  const ringDurationSec = parseImagicleDurationSec(
    getFieldCI(raw, ['ringDuration', 'waitTime', 'queueTime', 'holdDuration', 'alertTime'])
  );

  let callerNumber = cleanPhoneDigits(
    asStr(
      getFieldCI(raw, [
        'callingPartyNumber',
        'callerNumber',
        'callingParty',
        'caller',
        'fromNumber',
        'from',
        'srcNumber',
        'source',
        'origin',
        'callingNumber',
        'cgpn',
      ])
    )
  );
  let callerName = asStr(
    getFieldCI(raw, [
      'callingPartyName',
      'callerName',
      'callerDisplayName',
      'callerUser',
      'fromName',
      'srcName',
      'originName',
    ])
  );
  let callerDepartment = asStr(
    getFieldCI(raw, ['callerDepartment', 'callerDept', 'originDepartment', 'fromDepartment'])
  );

  let calleeNumber = cleanPhoneDigits(
    asStr(
      getFieldCI(raw, [
        'calledPartyNumber',
        'calleeNumber',
        'calledParty',
        'callee',
        'toNumber',
        'to',
        'dstNumber',
        'destination',
        'dialedNumber',
        'calledNumber',
        'cdpn',
      ])
    )
  );
  let calleeName = asStr(
    getFieldCI(raw, [
      'calledPartyName',
      'calleeName',
      'calleeDisplayName',
      'calleeUser',
      'toName',
      'dstName',
      'destinationName',
    ])
  );
  let calleeDepartment = asStr(
    getFieldCI(raw, ['calledDepartment', 'calleeDepartment', 'calleeDept', 'destinationDepartment', 'toDepartment'])
  );

  const rawOwnerName = asStr(
    getFieldCI(raw, ['userName', 'user', 'owner', 'userId', 'userDisplayName', 'firstNameLastName'])
  );
  const rawDept = asStr(
    getFieldCI(raw, ['department', 'departmentName', 'dept', 'costCenter', 'organizationUnit', 'group'])
  );
  const rawUserExt = cleanPhoneDigits(
    asStr(getFieldCI(raw, ['extension', 'userExtension', 'internalNumber', 'firstExtension']))
  );

  // Match caller / callee against Imagicle Users Directory
  const callerDir =
    lookup.byExt.get(callerNumber.toLowerCase()) ||
    lookup.byName.get(callerName.toLowerCase()) ||
    lookup.byUser.get(callerName.toLowerCase());
  const calleeDir =
    lookup.byExt.get(calleeNumber.toLowerCase()) ||
    lookup.byName.get(calleeName.toLowerCase()) ||
    lookup.byUser.get(calleeName.toLowerCase());
  const rowOwnerDir =
    lookup.byExt.get(rawUserExt.toLowerCase()) ||
    lookup.byUser.get(rawOwnerName.toLowerCase()) ||
    lookup.byName.get(rawOwnerName.toLowerCase());

  if (callerDir) {
    if (!callerName || callerName === callerNumber) callerName = callerDir.displayName;
    if (!callerDepartment && callerDir.department) callerDepartment = callerDir.department;
    if (!callerNumber && callerDir.primaryExtension) callerNumber = callerDir.primaryExtension;
  }
  if (calleeDir) {
    if (!calleeName || calleeName === calleeNumber) calleeName = calleeDir.displayName;
    if (!calleeDepartment && calleeDir.department) calleeDepartment = calleeDir.department;
    if (!calleeNumber && calleeDir.primaryExtension) calleeNumber = calleeDir.primaryExtension;
  }

  // Resolve Call Direction & Internal vs External Scope
  const dirRaw = asStr(
    getFieldCI(raw, ['direction', 'callDirection', 'callType', 'trafficType', 'type', 'scope', 'callScope'])
  ).toLowerCase();
  const isInternalFlag = getFieldCI(raw, ['isInternal', 'internal']);

  let direction: ImagicleCallDirection;
  let scope: ImagicleCallScope;

  const callerIsInternal =
    Boolean(callerDir) ||
    looksLikeInternalExtension(callerNumber, knownExtSet) ||
    (Boolean(rawUserExt) && rawUserExt === callerNumber);
  const calleeIsInternal =
    Boolean(calleeDir) ||
    looksLikeInternalExtension(calleeNumber, knownExtSet) ||
    (Boolean(rawUserExt) && rawUserExt === calleeNumber);

  if (
    isInternalFlag === true ||
    isInternalFlag === 'true' ||
    isInternalFlag === '1' ||
    /intern|intra|local|ext[-_\s]?to[-_\s]?ext|on[-_\s]?net/.test(dirRaw) ||
    dirRaw === '1'
  ) {
    direction = 'internal';
    scope = 'internal';
  } else if (/incom|inbound|in\b|received/.test(dirRaw) || dirRaw === '3') {
    direction = callerIsInternal && calleeIsInternal ? 'internal' : 'inbound';
    scope = direction === 'internal' ? 'internal' : 'external';
  } else if (/outgo|outbound|out\b|external|placed|dialed/.test(dirRaw) || dirRaw === '2') {
    direction = callerIsInternal && calleeIsInternal ? 'internal' : 'outbound';
    scope = direction === 'internal' ? 'internal' : 'external';
  } else if (callerIsInternal && calleeIsInternal) {
    direction = 'internal';
    scope = 'internal';
  } else if (callerIsInternal && !calleeIsInternal) {
    direction = 'outbound';
    scope = 'external';
  } else if (!callerIsInternal && calleeIsInternal) {
    direction = 'inbound';
    scope = 'external';
  } else {
    direction = 'outbound';
    scope = 'external';
  }

  // If row has an owner department/user and direction identifies which side is internal, enrich that side
  if (rawDept) {
    if (direction === 'outbound' && !callerDepartment) callerDepartment = rawDept;
    if (direction === 'inbound' && !calleeDepartment) calleeDepartment = rawDept;
    if (direction === 'internal' && !callerDepartment) callerDepartment = rawDept;
  }
  if (rowOwnerDir) {
    if (direction === 'outbound') {
      if (!callerName || callerName === callerNumber) callerName = rowOwnerDir.displayName;
      if (!callerDepartment) callerDepartment = rowOwnerDir.department;
    } else if (direction === 'inbound') {
      if (!calleeName || calleeName === calleeNumber) calleeName = rowOwnerDir.displayName;
      if (!calleeDepartment) calleeDepartment = rowOwnerDir.department;
    }
  } else if (rawOwnerName) {
    if (direction === 'outbound' && (!callerName || callerName === callerNumber)) callerName = rawOwnerName;
    if (direction === 'inbound' && (!calleeName || calleeName === calleeNumber)) calleeName = rawOwnerName;
  }

  // Resolve Call Outcome (Answered vs Missed/Unanswered)
  const statusRaw = asStr(
    getFieldCI(raw, [
      'status',
      'callStatus',
      'result',
      'callResult',
      'outcome',
      'disposition',
      'disconnectReason',
      'cause',
    ])
  ).toLowerCase();
  const explicitMissedFlag = getFieldCI(raw, ['isMissed', 'missed', 'unanswered', 'abandoned']);
  const explicitAnsweredFlag = getFieldCI(raw, ['isAnswered', 'answered', 'connected']);

  let status: ImagicleCallStatus;
  if (explicitMissedFlag === true || explicitMissedFlag === 'true' || explicitMissedFlag === '1') {
    status = 'missed';
  } else if (explicitAnsweredFlag === false || explicitAnsweredFlag === 'false' || explicitAnsweredFlag === '0') {
    status = 'missed';
  } else if (/miss|unanswer|no[\s_-]?answer|abandon|fail|busy|reject|cancel|drop|not[\s_-]?connect|timeout|ring[\s_-]?no/.test(statusRaw)) {
    status = 'missed';
  } else if (/answer|connect|complet|ok|success|normal/.test(statusRaw) && durationSec > 0) {
    status = 'answered';
  } else if (durationSec <= 0) {
    status = 'missed';
  } else {
    status = 'answered';
  }

  const cost = parseImagicleNumber(getFieldCI(raw, ['cost', 'callCost', 'totalCost', 'price', 'amount']));
  const currency = asStr(getFieldCI(raw, ['currency', 'currencyCode'])) || '';
  const trunk = asStr(getFieldCI(raw, ['trunk', 'trunkName', 'gateway', 'deviceName', 'lineName']));
  const site = asStr(getFieldCI(raw, ['site', 'siteName', 'location', 'cluster']));
  const rawId = asStr(getFieldCI(raw, ['id', 'callId', 'globalCallId', 'cdrId', 'recordId', 'guid']));
  const id = rawId || `cdr_${startedAtMs}_${callerNumber}_${calleeNumber}_${idx}`;

  const ownerKey =
    direction === 'inbound'
      ? calleeDir?.key || (calleeNumber || calleeName || rawOwnerName || 'unknown').toLowerCase()
      : callerDir?.key || (callerNumber || callerName || rawOwnerName || 'unknown').toLowerCase();

  const ownerDisplayName =
    direction === 'inbound'
      ? calleeName || calleeNumber || rawOwnerName || 'Unknown'
      : callerName || callerNumber || rawOwnerName || 'Unknown';

  const ownerDepartment =
    direction === 'inbound'
      ? calleeDepartment || rawDept
      : callerDepartment || rawDept;

  return {
    id,
    startedAt: new Date(startedAtMs).toISOString(),
    startedAtMs,
    durationSec,
    ringDurationSec,
    callerNumber: callerNumber || 'Unknown',
    callerName: callerName || callerNumber || 'Unknown',
    callerDepartment,
    calleeNumber: calleeNumber || 'Unknown',
    calleeName: calleeName || calleeNumber || 'Unknown',
    calleeDepartment,
    ownerKey,
    ownerDisplayName,
    ownerDepartment,
    direction,
    scope,
    status,
    cost,
    currency,
    trunk,
    site,
  };
}

function getIsoWeekInfo(ms: number): {
  weekKey: string;
  weekLabel: string;
  startDate: string;
  endDate: string;
} {
  const d = new Date(ms);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekYear = utc.getUTCFullYear();
  const weekKey = `${weekYear}-W${String(weekNo).padStart(2, '0')}`;

  // Calculate Monday..Sunday bounds of that ISO week
  const monday = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const curDay = monday.getUTCDay() || 7;
  monday.setUTCDate(monday.getUTCDate() - (curDay - 1));
  const sunday = new Date(monday.getTime() + 6 * 86400000);

  const fmtShort = (dt: Date) => dt.toISOString().slice(0, 10);
  return {
    weekKey,
    weekLabel: `${weekKey} (${fmtShort(monday).slice(5)}..${fmtShort(sunday).slice(5)})`,
    startDate: fmtShort(monday),
    endDate: fmtShort(sunday),
  };
}

function ensureUserBucket(
  map: Map<string, ImagicleUserSummary>,
  key: string,
  displayName: string,
  ext: string,
  department: string,
  lookup: DirectoryLookup
): ImagicleUserSummary {
  const dir =
    lookup.byUser.get(key) ||
    lookup.byExt.get(key) ||
    (ext ? lookup.byExt.get(ext.toLowerCase()) : undefined) ||
    lookup.byName.get(displayName.toLowerCase());
  const canonicalKey = dir?.key || key;
  let bucket = map.get(canonicalKey);
  if (!bucket) {
    bucket = {
      key: canonicalKey,
      displayName: dir?.displayName || displayName || ext || canonicalKey,
      username: dir?.username || '',
      primaryExtension: dir?.primaryExtension || ext || '',
      extensions: dir?.extensions?.length ? [...dir.extensions] : ext ? [ext] : [],
      department: dir?.department || department || '',
      totalCalls: 0,
      outboundCalls: 0,
      internalOutboundCalls: 0,
      externalOutboundCalls: 0,
      inboundCalls: 0,
      internalInboundCalls: 0,
      externalInboundCalls: 0,
      answeredInboundCalls: 0,
      missedInboundCalls: 0,
      missedRatePct: 0,
      totalDurationSec: 0,
      outboundDurationSec: 0,
      inboundDurationSec: 0,
      avgDurationSec: 0,
      maxDurationSec: 0,
      totalCost: 0,
      lastCallAt: null,
      lastMissedAt: null,
    };
    map.set(canonicalKey, bucket);
  } else {
    if (!bucket.department && department) bucket.department = department;
    if (ext && !bucket.extensions.includes(ext)) bucket.extensions.push(ext);
    if (!bucket.primaryExtension && ext) bucket.primaryExtension = ext;
    if (bucket.displayName === bucket.primaryExtension && displayName && displayName !== ext) {
      bucket.displayName = displayName;
    }
  }
  return bucket;
}

function buildAnalyticsSnapshot(params: {
  connector: ExternalApiIntegrationRecord;
  range: ImagicleTimeRange;
  fromDate: Date;
  toDate: Date;
  apiSourceLabel: string;
  calls: ImagicleCallRecord[];
  lookup: DirectoryLookup;
  diagnostics: ImagicleEndpointDiagnostic[];
  noEndpointMatched: boolean;
}): ImagicleOverviewSnapshot {
  const { calls, lookup } = params;
  const knownExtSet = new Set<string>(Array.from(lookup.byExt.keys()));

  let answeredCalls = 0;
  let missedCalls = 0;
  let internalCalls = 0;
  let externalCalls = 0;
  let externalOutboundCalls = 0;
  let externalInboundCalls = 0;
  let totalDurationSec = 0;
  let maxDurationSec = 0;
  let totalCost = 0;
  let currency = '';

  const userMap = new Map<string, ImagicleUserSummary>();
  // Pre-seed known directory users (keeps stats accurate if they also appear)
  for (const dir of lookup.users) {
    ensureUserBucket(userMap, dir.key, dir.displayName, dir.primaryExtension, dir.department, lookup);
  }

  const weekMap = new Map<string, ImagicleWeeklyPoint>();
  const dayMap = new Map<string, ImagicleDailyPoint>();
  const hourBuckets: ImagicleHourlyPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    totalCalls: 0,
    answeredCalls: 0,
    missedCalls: 0,
    internalCalls: 0,
    externalCalls: 0,
  }));
  const weekdayBuckets: ImagicleWeekdayPoint[] = Array.from({ length: 7 }, (_, dayIndex) => ({
    dayIndex,
    totalCalls: 0,
    missedCalls: 0,
    internalCalls: 0,
    externalCalls: 0,
  }));
  const durationCounts = { lt1m: 0, '1to5m': 0, '5to15m': 0, gt15m: 0 };
  const extNumberMap = new Map<string, ImagicleExternalNumberStat>();

  // Department accumulator
  const deptMap = new Map<
    string,
    {
      department: string;
      userKeys: Set<string>;
      userCallCounts: Map<string, { name: string; count: number }>;
      totalCalls: number;
      internalCalls: number;
      externalOutboundCalls: number;
      externalInboundCalls: number;
      answeredCalls: number;
      missedCalls: number;
      totalDurationSec: number;
      totalCost: number;
    }
  >();

  const touchDept = (
    deptName: string,
    userKey: string,
    userName: string,
    call: ImagicleCallRecord,
    deptIncrementCount = true
  ) => {
    const cleanDept = deptName.trim() || 'Unassigned';
    let d = deptMap.get(cleanDept);
    if (!d) {
      d = {
        department: cleanDept,
        userKeys: new Set<string>(),
        userCallCounts: new Map(),
        totalCalls: 0,
        internalCalls: 0,
        externalOutboundCalls: 0,
        externalInboundCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        totalDurationSec: 0,
        totalCost: 0,
      };
      deptMap.set(cleanDept, d);
    }
    if (userKey) {
      d.userKeys.add(userKey);
      const prev = d.userCallCounts.get(userKey) || { name: userName || userKey, count: 0 };
      prev.count += 1;
      d.userCallCounts.set(userKey, prev);
    }
    if (deptIncrementCount) {
      d.totalCalls += 1;
      if (call.scope === 'internal') d.internalCalls += 1;
      else if (call.direction === 'outbound') d.externalOutboundCalls += 1;
      else d.externalInboundCalls += 1;
      if (call.status === 'answered') d.answeredCalls += 1;
      else d.missedCalls += 1;
      d.totalDurationSec += call.durationSec;
      d.totalCost += call.cost;
    }
  };

  for (const call of calls) {
    if (call.status === 'answered') answeredCalls += 1;
    else missedCalls += 1;

    if (call.scope === 'internal') {
      internalCalls += 1;
    } else {
      externalCalls += 1;
      if (call.direction === 'outbound') externalOutboundCalls += 1;
      else externalInboundCalls += 1;
    }

    totalDurationSec += call.durationSec;
    if (call.durationSec > maxDurationSec) maxDurationSec = call.durationSec;
    totalCost += call.cost;
    if (!currency && call.currency) currency = call.currency;

    if (call.durationSec < 60) durationCounts.lt1m += 1;
    else if (call.durationSec < 300) durationCounts['1to5m'] += 1;
    else if (call.durationSec < 900) durationCounts['5to15m'] += 1;
    else durationCounts.gt15m += 1;

    const dt = new Date(call.startedAtMs);
    const hour = dt.getHours();
    const dow = dt.getDay();
    const dateKey = dt.toISOString().slice(0, 10);

    // Hourly
    const hb = hourBuckets[hour];
    if (hb) {
      hb.totalCalls += 1;
      if (call.status === 'answered') hb.answeredCalls += 1;
      else hb.missedCalls += 1;
      if (call.scope === 'internal') hb.internalCalls += 1;
      else hb.externalCalls += 1;
    }

    // Weekday
    const wbDay = weekdayBuckets[dow];
    if (wbDay) {
      wbDay.totalCalls += 1;
      if (call.status === 'missed') wbDay.missedCalls += 1;
      if (call.scope === 'internal') wbDay.internalCalls += 1;
      else wbDay.externalCalls += 1;
    }

    // Daily
    let dayPt = dayMap.get(dateKey);
    if (!dayPt) {
      dayPt = {
        date: dateKey,
        totalCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        internalCalls: 0,
        externalCalls: 0,
        totalDurationSec: 0,
      };
      dayMap.set(dateKey, dayPt);
    }
    dayPt.totalCalls += 1;
    if (call.status === 'answered') dayPt.answeredCalls += 1;
    else dayPt.missedCalls += 1;
    if (call.scope === 'internal') dayPt.internalCalls += 1;
    else dayPt.externalCalls += 1;
    dayPt.totalDurationSec += call.durationSec;

    // Weekly
    const wInfo = getIsoWeekInfo(call.startedAtMs);
    let wk = weekMap.get(wInfo.weekKey);
    if (!wk) {
      wk = {
        ...wInfo,
        totalCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        internalCalls: 0,
        externalCalls: 0,
        externalOutboundCalls: 0,
        externalInboundCalls: 0,
        totalDurationSec: 0,
        rank: 0,
        isPeakWeek: false,
      };
      weekMap.set(wInfo.weekKey, wk);
    }
    wk.totalCalls += 1;
    if (call.status === 'answered') wk.answeredCalls += 1;
    else wk.missedCalls += 1;
    if (call.scope === 'internal') wk.internalCalls += 1;
    else {
      wk.externalCalls += 1;
      if (call.direction === 'outbound') wk.externalOutboundCalls += 1;
      else wk.externalInboundCalls += 1;
    }
    wk.totalDurationSec += call.durationSec;

    // External number tracking
    if (call.scope === 'external') {
      const extPartyNum = call.direction === 'outbound' ? call.calleeNumber : call.callerNumber;
      const extPartyLabel = call.direction === 'outbound' ? call.calleeName : call.callerName;
      if (extPartyNum && extPartyNum !== 'Unknown') {
        const prev = extNumberMap.get(extPartyNum) || {
          number: extPartyNum,
          label: extPartyLabel !== extPartyNum ? extPartyLabel : '',
          totalCalls: 0,
          outboundCalls: 0,
          inboundCalls: 0,
          missedCalls: 0,
          totalDurationSec: 0,
          totalCost: 0,
        };
        prev.totalCalls += 1;
        if (call.direction === 'outbound') prev.outboundCalls += 1;
        else prev.inboundCalls += 1;
        if (call.status === 'missed') prev.missedCalls += 1;
        prev.totalDurationSec += call.durationSec;
        prev.totalCost += call.cost;
        extNumberMap.set(extPartyNum, prev);
      }
    }

    // Per-user attribution (internal extensions + directory users)
    const callerInternal =
      call.direction === 'internal' ||
      call.direction === 'outbound' ||
      looksLikeInternalExtension(call.callerNumber, knownExtSet);
    const calleeInternal =
      call.direction === 'internal' ||
      call.direction === 'inbound' ||
      looksLikeInternalExtension(call.calleeNumber, knownExtSet);

    let callerBucket: ImagicleUserSummary | null = null;
    if (callerInternal && call.callerNumber !== 'Unknown') {
      const cKey = (
        lookup.byExt.get(call.callerNumber.toLowerCase())?.key ||
        call.callerNumber ||
        call.callerName
      ).toLowerCase();
      callerBucket = ensureUserBucket(
        userMap,
        cKey,
        call.callerName,
        call.callerNumber,
        call.callerDepartment,
        lookup
      );
      callerBucket.totalCalls += 1;
      callerBucket.outboundCalls += 1;
      if (call.scope === 'internal') callerBucket.internalOutboundCalls += 1;
      else callerBucket.externalOutboundCalls += 1;
      callerBucket.totalDurationSec += call.durationSec;
      callerBucket.outboundDurationSec += call.durationSec;
      if (call.durationSec > callerBucket.maxDurationSec) callerBucket.maxDurationSec = call.durationSec;
      callerBucket.totalCost += call.cost;
      if (!callerBucket.lastCallAt || call.startedAt > callerBucket.lastCallAt) {
        callerBucket.lastCallAt = call.startedAt;
      }
    }

    let calleeBucket: ImagicleUserSummary | null = null;
    if (calleeInternal && call.calleeNumber !== 'Unknown') {
      const dKey = (
        lookup.byExt.get(call.calleeNumber.toLowerCase())?.key ||
        call.calleeNumber ||
        call.calleeName
      ).toLowerCase();
      // Avoid double counting self-call duration if same key
      calleeBucket = ensureUserBucket(
        userMap,
        dKey,
        call.calleeName,
        call.calleeNumber,
        call.calleeDepartment,
        lookup
      );
      if (!callerBucket || callerBucket.key !== calleeBucket.key) {
        calleeBucket.totalCalls += 1;
        calleeBucket.totalDurationSec += call.durationSec;
        if (call.durationSec > calleeBucket.maxDurationSec) calleeBucket.maxDurationSec = call.durationSec;
      }
      calleeBucket.inboundCalls += 1;
      if (call.scope === 'internal') calleeBucket.internalInboundCalls += 1;
      else calleeBucket.externalInboundCalls += 1;
      if (call.status === 'answered') calleeBucket.answeredInboundCalls += 1;
      else {
        calleeBucket.missedInboundCalls += 1;
        if (!calleeBucket.lastMissedAt || call.startedAt > calleeBucket.lastMissedAt) {
          calleeBucket.lastMissedAt = call.startedAt;
        }
      }
      calleeBucket.inboundDurationSec += call.durationSec;
      if (!calleeBucket.lastCallAt || call.startedAt > calleeBucket.lastCallAt) {
        calleeBucket.lastCallAt = call.startedAt;
      }
    }

    // Department credit (avoid double-counting same dept on internal calls)
    const cDept = callerBucket?.department || call.callerDepartment || '';
    const dDept = calleeBucket?.department || call.calleeDepartment || '';
    if (call.scope === 'internal') {
      const primaryDept = cDept || dDept || call.ownerDepartment || 'Unassigned';
      touchDept(
        primaryDept,
        callerBucket?.key || calleeBucket?.key || call.ownerKey,
        callerBucket?.displayName || calleeBucket?.displayName || call.ownerDisplayName,
        call,
        true
      );
      if (dDept && cDept && dDept !== cDept) {
        touchDept(dDept, calleeBucket?.key || '', calleeBucket?.displayName || '', call, true);
      }
    } else if (call.direction === 'outbound') {
      touchDept(
        cDept || call.ownerDepartment || 'Unassigned',
        callerBucket?.key || call.ownerKey,
        callerBucket?.displayName || call.ownerDisplayName,
        call,
        true
      );
    } else {
      touchDept(
        dDept || call.ownerDepartment || 'Unassigned',
        calleeBucket?.key || call.ownerKey,
        calleeBucket?.displayName || call.ownerDisplayName,
        call,
        true
      );
    }
  }

  // Finalize per-user ratios & averages
  const usersList = Array.from(userMap.values())
    .filter((u) => u.totalCalls > 0 || lookup.users.length > 0)
    .map((u) => ({
      ...u,
      missedRatePct:
        u.inboundCalls > 0 ? Math.round((u.missedInboundCalls / u.inboundCalls) * 1000) / 10 : 0,
      avgDurationSec: u.totalCalls > 0 ? Math.round(u.totalDurationSec / u.totalCalls) : 0,
    }));

  const activeUsers = usersList.filter((u) => u.totalCalls > 0);

  const topCallees = [...activeUsers]
    .filter((u) => u.inboundCalls > 0)
    .sort((a, b) => b.inboundCalls - a.inboundCalls || b.totalDurationSec - a.totalDurationSec)
    .slice(0, 25);

  const topInternalCallers = [...activeUsers]
    .filter((u) => u.internalOutboundCalls > 0)
    .sort((a, b) => b.internalOutboundCalls - a.internalOutboundCalls || b.outboundDurationSec - a.outboundDurationSec)
    .slice(0, 25);

  const topExternalCallers = [...activeUsers]
    .filter((u) => u.externalOutboundCalls > 0)
    .sort((a, b) => b.externalOutboundCalls - a.externalOutboundCalls || b.outboundDurationSec - a.outboundDurationSec)
    .slice(0, 25);

  const topCallers = [...activeUsers]
    .filter((u) => u.outboundCalls > 0)
    .sort((a, b) => b.outboundCalls - a.outboundCalls || b.outboundDurationSec - a.outboundDurationSec)
    .slice(0, 25);

  const highestMissedUsers = [...activeUsers]
    .filter((u) => u.missedInboundCalls > 0 && u.inboundCalls > 0)
    .sort((a, b) => {
      // Prioritize statistically significant users (>= 3 incoming) before tiny 1/1 outliers, or strict ratio tie-break
      const aQualified = a.inboundCalls >= 3 ? 1 : 0;
      const bQualified = b.inboundCalls >= 3 ? 1 : 0;
      if (aQualified !== bQualified) return bQualified - aQualified;
      if (b.missedRatePct !== a.missedRatePct) return b.missedRatePct - a.missedRatePct;
      return b.missedInboundCalls - a.missedInboundCalls;
    })
    .slice(0, 30);

  const departmentStats: ImagicleDepartmentSummary[] = Array.from(deptMap.values())
    .map((d) => {
      let topUserKey = '';
      let topUserName = '';
      let topUserCount = -1;
      for (const [uk, info] of d.userCallCounts.entries()) {
        if (info.count > topUserCount) {
          topUserCount = info.count;
          topUserKey = uk;
          topUserName = info.name;
        }
      }
      return {
        department: d.department,
        userCount: d.userKeys.size,
        totalCalls: d.totalCalls,
        internalCalls: d.internalCalls,
        externalOutboundCalls: d.externalOutboundCalls,
        externalInboundCalls: d.externalInboundCalls,
        answeredCalls: d.answeredCalls,
        missedCalls: d.missedCalls,
        missedRatePct: d.totalCalls > 0 ? Math.round((d.missedCalls / d.totalCalls) * 1000) / 10 : 0,
        totalDurationSec: d.totalDurationSec,
        avgDurationSec: d.totalCalls > 0 ? Math.round(d.totalDurationSec / d.totalCalls) : 0,
        totalCost: Math.round(d.totalCost * 100) / 100,
        topUserKey,
        topUserName,
      };
    })
    .sort((a, b) => b.totalCalls - a.totalCalls);

  // Rank weeks by totalCalls & mark top 2 peak weeks
  const weeklyChronological = Array.from(weekMap.values()).sort((a, b) => a.weekKey.localeCompare(b.weekKey));
  const rankedWeeks = [...weeklyChronological].sort((a, b) => b.totalCalls - a.totalCalls);
  rankedWeeks.forEach((wk, i) => {
    wk.rank = i + 1;
    wk.isPeakWeek = i === 0 && wk.totalCalls > 0;
  });

  const topPeakWeek = rankedWeeks[0] && rankedWeeks[0].totalCalls > 0 ? rankedWeeks[0] : null;
  const peakHourObj = [...hourBuckets].sort((a, b) => b.totalCalls - a.totalCalls)[0];

  const totalCalls = calls.length;
  const durationBuckets: ImagicleDurationBucket[] = (
    [
      ['lt1m', durationCounts.lt1m],
      ['1to5m', durationCounts['1to5m']],
      ['5to15m', durationCounts['5to15m']],
      ['gt15m', durationCounts.gt15m],
    ] as const
  ).map(([bucketKey, count]) => ({
    bucketKey,
    count,
    pct: totalCalls > 0 ? Math.round((count / totalCalls) * 1000) / 10 : 0,
  }));

  const topExternalNumbers = Array.from(extNumberMap.values())
    .sort((a, b) => b.totalCalls - a.totalCalls || b.totalDurationSec - a.totalDurationSec)
    .slice(0, 25);

  const recentCalls = [...calls]
    .sort((a, b) => b.startedAtMs - a.startedAtMs)
    .slice(0, 1500);

  return {
    connectorId: params.connector.id,
    connectorSlug: params.connector.slug,
    connectorName: params.connector.name,
    connectorBaseUrl: params.connector.baseUrl,
    collectedAt: new Date().toISOString(),
    range: params.range,
    fromIso: params.fromDate.toISOString(),
    toIso: params.toDate.toISOString(),
    apiSourceLabel: params.apiSourceLabel,
    totalRawCallsFetched: totalCalls,
    summary: {
      totalCalls,
      answeredCalls,
      missedCalls,
      answerRatePct: totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 1000) / 10 : 0,
      missedRatePct: totalCalls > 0 ? Math.round((missedCalls / totalCalls) * 1000) / 10 : 0,
      internalCalls,
      externalCalls,
      externalOutboundCalls,
      externalInboundCalls,
      totalDurationSec,
      avgDurationSec: totalCalls > 0 ? Math.round(totalDurationSec / totalCalls) : 0,
      maxDurationSec,
      totalCost: Math.round(totalCost * 100) / 100,
      currency,
      uniqueUsersCount: activeUsers.length,
      uniqueDepartmentsCount: departmentStats.length,
      peakWeek: topPeakWeek
        ? {
            weekKey: topPeakWeek.weekKey,
            weekLabel: topPeakWeek.weekLabel,
            startDate: topPeakWeek.startDate,
            endDate: topPeakWeek.endDate,
            totalCalls: topPeakWeek.totalCalls,
          }
        : null,
      peakHour:
        peakHourObj && peakHourObj.totalCalls > 0
          ? {
              hour: peakHourObj.hour,
              label: peakHourObj.label,
              totalCalls: peakHourObj.totalCalls,
            }
          : null,
    },
    topCallees,
    topInternalCallers,
    topExternalCallers,
    topCallers,
    highestMissedUsers,
    departmentStats,
    weeklyTrend: weeklyChronological,
    dailyTrend: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    hourlyDistribution: hourBuckets,
    weekdayDistribution: weekdayBuckets,
    durationBuckets,
    topExternalNumbers,
    users: [...usersList].sort((a, b) => b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName)),
    recentCalls,
    diagnostics: params.diagnostics,
    noEndpointMatched: params.noEndpointMatched,
  };
}

// ============================================================================
// Public Service Functions
// ============================================================================

async function collectImagicleBundleInternal(params: {
  connectorId: string;
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
  forceRefresh?: boolean;
}): Promise<CachedImagicleBundle> {
  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(params.connectorId);
  if (!connector) {
    throw new Error(`Imagicle connector "${params.connectorId}" was not found.`);
  }
  if (!connector.enabled || connector.provider !== 'imagicle') {
    throw new Error(`Connector "${connector.name}" is disabled or not an Imagicle provider.`);
  }

  const win = resolveImagicleDateWindow({
    range: params.range,
    from: params.from,
    to: params.to,
  });

  const cacheKey = `${connector.id}::${win.range}::${win.range === 'custom' ? `${win.fromIso}_${win.toIso}` : ''}::${params.endpointOverride || ''}`;
  const cached = !params.forceRefresh ? IMAGICLE_BUNDLE_CACHE.get(cacheKey) : undefined;
  if (cached && Date.now() - cached.cachedAtMs < IMAGICLE_CACHE_TTL_MS) {
    return cached;
  }

  const diagnostics: ImagicleEndpointDiagnostic[] = [];

  // 1. Fetch Users Directory in parallel or first for extension/department enrichment
  const lookup = await fetchImagicleUsersDirectory(connector, diagnostics);

  // 2. Fetch Call Records (UCX Suite 2025.6.2 / Modern REST first -> Billy Blue SOAP fallback)
  let rawRows: any[] = [];
  let sourceLabel = '';
  let noEndpointMatched = false;

  const restResult = await fetchCdrViaRest(
    connector,
    win.fromDate,
    win.toDate,
    diagnostics,
    params.endpointOverride
  );

  if (restResult.ok) {
    rawRows = restResult.rawRows;
    sourceLabel = restResult.sourceLabel;
  } else {
    const soapResult = await fetchCdrViaSoap(
      connector,
      win.fromDate,
      win.toDate,
      diagnostics
    );
    if (soapResult.ok) {
      rawRows = soapResult.rawRows;
      sourceLabel = soapResult.sourceLabel;
    } else if (restResult.authRejected || soapResult.authRejected) {
      const code = restResult.authCode || soapResult.authCode || 401;
      throw new Error(
        code === 403
          ? `Imagicle server denied access (HTTP 403). Verify that the configured API user has Call Analytics & WebAPI permissions enabled.`
          : `Imagicle server rejected authentication (HTTP 401). Verify username/password or API token in Settings -> API.`
      );
    } else {
      noEndpointMatched = true;
      sourceLabel = 'No matching CDR endpoint responded (see diagnostics)';
    }
  }

  // 3. Normalize & Deduplicate within requested Date Window
  const knownExtSet = new Set<string>(Array.from(lookup.byExt.keys()));
  const dedup = new Map<string, ImagicleCallRecord>();
  const fromMs = win.fromDate.getTime();
  const toMs = win.toDate.getTime();

  rawRows.forEach((row, idx) => {
    const norm = normalizeCdrRow(row, idx, lookup, knownExtSet);
    if (!norm) return;
    if (norm.startedAtMs < fromMs || norm.startedAtMs > toMs) return;
    const dedupKey = `${norm.id}::${norm.startedAtMs}`;
    if (!dedup.has(dedupKey)) {
      dedup.set(dedupKey, norm);
    }
  });

  const normalizedCalls = Array.from(dedup.values()).sort((a, b) => b.startedAtMs - a.startedAtMs);

  const snapshot = buildAnalyticsSnapshot({
    connector,
    range: win.range,
    fromDate: win.fromDate,
    toDate: win.toDate,
    apiSourceLabel: sourceLabel,
    calls: normalizedCalls,
    lookup,
    diagnostics,
    noEndpointMatched,
  });

  const bundle: CachedImagicleBundle = {
    snapshot,
    allCalls: normalizedCalls,
    cachedAtMs: Date.now(),
  };
  IMAGICLE_BUNDLE_CACHE.set(cacheKey, bundle);
  return bundle;
}

export async function collectImagicleOverview(params: {
  connectorId: string;
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
  forceRefresh?: boolean;
}): Promise<ImagicleOverviewSnapshot> {
  const bundle = await collectImagicleBundleInternal(params);
  return bundle.snapshot;
}

export async function collectImagicleUserDetail(params: {
  connectorId: string;
  userKey: string;
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
  forceRefresh?: boolean;
}): Promise<ImagicleUserDetailPayload> {
  const bundle = await collectImagicleBundleInternal(params);
  const needle = params.userKey.trim().toLowerCase();
  if (!needle) {
    throw new Error('User identifier (userKey) is required.');
  }

  const matchedUser =
    bundle.snapshot.users.find(
      (u) =>
        u.key.toLowerCase() === needle ||
        u.username.toLowerCase() === needle ||
        u.primaryExtension.toLowerCase() === needle ||
        u.extensions.some((e) => e.toLowerCase() === needle) ||
        u.displayName.toLowerCase() === needle
    ) || null;

  const userExtSet = new Set<string>(
    matchedUser
      ? [matchedUser.primaryExtension, ...matchedUser.extensions, matchedUser.username, matchedUser.key]
          .filter(Boolean)
          .map((s) => s.toLowerCase())
      : [needle]
  );

  const userCalls = bundle.allCalls.filter((c) => {
    const cNum = c.callerNumber.toLowerCase();
    const dNum = c.calleeNumber.toLowerCase();
    const cName = c.callerName.toLowerCase();
    const dName = c.calleeName.toLowerCase();
    const oKey = c.ownerKey.toLowerCase();
    return (
      userExtSet.has(oKey) ||
      userExtSet.has(cNum) ||
      userExtSet.has(dNum) ||
      userExtSet.has(cName) ||
      userExtSet.has(dName)
    );
  });

  // Compute user summary & timelines strictly over their calls
  let outboundCalls = 0;
  let internalOutboundCalls = 0;
  let externalOutboundCalls = 0;
  let inboundCalls = 0;
  let internalInboundCalls = 0;
  let externalInboundCalls = 0;
  let answeredInboundCalls = 0;
  let missedInboundCalls = 0;
  let totalDurationSec = 0;
  let outboundDurationSec = 0;
  let inboundDurationSec = 0;
  let maxDurationSec = 0;
  let totalCost = 0;
  let lastCallAt: string | null = null;
  let lastMissedAt: string | null = null;

  const weekMap = new Map<string, ImagicleWeeklyPoint>();
  const dayMap = new Map<string, ImagicleDailyPoint>();
  const hourBuckets: ImagicleHourlyPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    totalCalls: 0,
    answeredCalls: 0,
    missedCalls: 0,
    internalCalls: 0,
    externalCalls: 0,
  }));
  const contactMap = new Map<string, ImagicleUserContactStat>();

  for (const call of userCalls) {
    const isCallerSide =
      userExtSet.has(call.callerNumber.toLowerCase()) ||
      userExtSet.has(call.callerName.toLowerCase());
    const isCalleeSide =
      userExtSet.has(call.calleeNumber.toLowerCase()) ||
      userExtSet.has(call.calleeName.toLowerCase());

    if (isCallerSide || (!isCalleeSide && call.direction === 'outbound')) {
      outboundCalls += 1;
      if (call.scope === 'internal') internalOutboundCalls += 1;
      else externalOutboundCalls += 1;
      outboundDurationSec += call.durationSec;
      totalCost += call.cost;
    }
    if (isCalleeSide || (!isCallerSide && call.direction === 'inbound')) {
      inboundCalls += 1;
      if (call.scope === 'internal') internalInboundCalls += 1;
      else externalInboundCalls += 1;
      if (call.status === 'answered') answeredInboundCalls += 1;
      else {
        missedInboundCalls += 1;
        if (!lastMissedAt || call.startedAt > lastMissedAt) lastMissedAt = call.startedAt;
      }
      inboundDurationSec += call.durationSec;
    }

    totalDurationSec += call.durationSec;
    if (call.durationSec > maxDurationSec) maxDurationSec = call.durationSec;
    if (!lastCallAt || call.startedAt > lastCallAt) lastCallAt = call.startedAt;

    const dt = new Date(call.startedAtMs);
    const hour = dt.getHours();
    const dateKey = dt.toISOString().slice(0, 10);

    const hb = hourBuckets[hour];
    if (hb) {
      hb.totalCalls += 1;
      if (call.status === 'answered') hb.answeredCalls += 1;
      else hb.missedCalls += 1;
      if (call.scope === 'internal') hb.internalCalls += 1;
      else hb.externalCalls += 1;
    }

    let dPt = dayMap.get(dateKey);
    if (!dPt) {
      dPt = {
        date: dateKey,
        totalCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        internalCalls: 0,
        externalCalls: 0,
        totalDurationSec: 0,
      };
      dayMap.set(dateKey, dPt);
    }
    dPt.totalCalls += 1;
    if (call.status === 'answered') dPt.answeredCalls += 1;
    else dPt.missedCalls += 1;
    if (call.scope === 'internal') dPt.internalCalls += 1;
    else dPt.externalCalls += 1;
    dPt.totalDurationSec += call.durationSec;

    const wInfo = getIsoWeekInfo(call.startedAtMs);
    let wk = weekMap.get(wInfo.weekKey);
    if (!wk) {
      wk = {
        ...wInfo,
        totalCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        internalCalls: 0,
        externalCalls: 0,
        externalOutboundCalls: 0,
        externalInboundCalls: 0,
        totalDurationSec: 0,
        rank: 0,
        isPeakWeek: false,
      };
      weekMap.set(wInfo.weekKey, wk);
    }
    wk.totalCalls += 1;
    if (call.status === 'answered') wk.answeredCalls += 1;
    else wk.missedCalls += 1;
    if (call.scope === 'internal') wk.internalCalls += 1;
    else {
      wk.externalCalls += 1;
      if (call.direction === 'outbound') wk.externalOutboundCalls += 1;
      else wk.externalInboundCalls += 1;
    }
    wk.totalDurationSec += call.durationSec;

    // Frequent contacts
    const partyNum = isCallerSide ? call.calleeNumber : call.callerNumber;
    const partyName = isCallerSide ? call.calleeName : call.callerName;
    const partyDept = isCallerSide ? call.calleeDepartment : call.callerDepartment;
    if (partyNum && partyNum !== 'Unknown') {
      const cPrev = contactMap.get(partyNum.toLowerCase()) || {
        partyNumber: partyNum,
        partyName: partyName || partyNum,
        department: partyDept || '',
        scope: call.scope,
        totalCalls: 0,
        outboundCalls: 0,
        inboundCalls: 0,
        missedCalls: 0,
        totalDurationSec: 0,
      };
      cPrev.totalCalls += 1;
      if (isCallerSide) cPrev.outboundCalls += 1;
      else cPrev.inboundCalls += 1;
      if (call.status === 'missed') cPrev.missedCalls += 1;
      cPrev.totalDurationSec += call.durationSec;
      contactMap.set(partyNum.toLowerCase(), cPrev);
    }
  }

  const weeklyChronological = Array.from(weekMap.values()).sort((a, b) => a.weekKey.localeCompare(b.weekKey));
  const ranked = [...weeklyChronological].sort((a, b) => b.totalCalls - a.totalCalls);
  ranked.forEach((w, i) => {
    w.rank = i + 1;
    w.isPeakWeek = i === 0 && w.totalCalls > 0;
  });

  const userSummary: ImagicleUserSummary = matchedUser
    ? {
        ...matchedUser,
        totalCalls: userCalls.length,
        outboundCalls,
        internalOutboundCalls,
        externalOutboundCalls,
        inboundCalls,
        internalInboundCalls,
        externalInboundCalls,
        answeredInboundCalls,
        missedInboundCalls,
        missedRatePct:
          inboundCalls > 0 ? Math.round((missedInboundCalls / inboundCalls) * 1000) / 10 : 0,
        totalDurationSec,
        outboundDurationSec,
        inboundDurationSec,
        avgDurationSec: userCalls.length > 0 ? Math.round(totalDurationSec / userCalls.length) : 0,
        maxDurationSec,
        totalCost: Math.round(totalCost * 100) / 100,
        lastCallAt,
        lastMissedAt,
      }
    : {
        key: needle,
        displayName: params.userKey,
        username: params.userKey,
        primaryExtension: params.userKey,
        extensions: [params.userKey],
        department: '',
        totalCalls: userCalls.length,
        outboundCalls,
        internalOutboundCalls,
        externalOutboundCalls,
        inboundCalls,
        internalInboundCalls,
        externalInboundCalls,
        answeredInboundCalls,
        missedInboundCalls,
        missedRatePct:
          inboundCalls > 0 ? Math.round((missedInboundCalls / inboundCalls) * 1000) / 10 : 0,
        totalDurationSec,
        outboundDurationSec,
        inboundDurationSec,
        avgDurationSec: userCalls.length > 0 ? Math.round(totalDurationSec / userCalls.length) : 0,
        maxDurationSec,
        totalCost: Math.round(totalCost * 100) / 100,
        lastCallAt,
        lastMissedAt,
      };

  return {
    connectorId: bundle.snapshot.connectorId,
    connectorName: bundle.snapshot.connectorName,
    collectedAt: bundle.snapshot.collectedAt,
    range: bundle.snapshot.range,
    fromIso: bundle.snapshot.fromIso,
    toIso: bundle.snapshot.toIso,
    user: userSummary,
    weeklyTrend: weeklyChronological,
    dailyTrend: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    hourlyDistribution: hourBuckets,
    topContacts: Array.from(contactMap.values())
      .sort((a, b) => b.totalCalls - a.totalCalls || b.totalDurationSec - a.totalDurationSec)
      .slice(0, 25),
    calls: userCalls.slice(0, 1500),
  };
}
