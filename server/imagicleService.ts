import {
  cleanupAllImagicleSyntheticRecordsFromDb,
  ExternalApiIntegrationRecord,
  getExternalApiIntegrationByIdOrSlugFromDb,
  getImagicleCallRecordsBoundsFromDb,
  getImagicleDirectoryCacheFromDb,
  getImagicleKnownMembersFromDb,
  getImagicleSummarySnapshotFromDb,
  getImagicleSyncSettingsFromDb,
  ImagicleSyncSettingsRecord,
  listExternalApiIntegrationsRawFromDb,
  queryImagicleCallRecordsFromDb,
  saveImagicleDirectoryCacheInDb,
  upsertImagicleCallRecordsInDb,
  upsertImagicleSummarySnapshotInDb,
  upsertImagicleSyncSettingsInDb,
} from './db';
import {
  extractImagicleUrlContext,
  invokeExternalApiConnector,
  invokeImagicleSoapEndpoint,
} from './externalApiService';
import {
  formatImagicleDateKeyInTimeZone,
  getIsoWeekInfoInTimeZone,
  getPanelServerTimeZoneInfo,
  getZonedDateParts,
  zonedWallClockToUtcMs,
} from '../src/utils/imagicleTimeZone';

// ============================================================================
// Types
// ============================================================================

export type ImagicleTimeRange = 'today' | 'yesterday' | '7d' | '30d' | '90d' | '180d' | 'custom';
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
  answeredOutboundCalls?: number;
  missedOutboundCalls?: number;
  outboundMissedRatePct?: number;
  selfCalls: number;
  selfDurationSec: number;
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
  inboundCalls?: number;
  missedInboundCalls?: number;
  inboundMissedRatePct?: number;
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
  inboundCalls?: number;
  missedInboundCalls?: number;
  inboundMissedRatePct?: number;
  outboundCalls?: number;
  missedOutboundCalls?: number;
  outboundMissedRatePct?: number;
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

export type ImagicleCdrTimezoneMode = 'auto' | 'panel' | 'utc';

export interface ImagicleSyncStatusPayload {
  connectorId: string;
  storageBackend: 'postgresql' | 'local_store';
  directBackendSoap: boolean;
  configuredSoapPath: string | null;
  configuredSoapMethod: string | null;
  autoSyncEnabled: boolean;
  syncIntervalMinutes: number;
  initialBackfillDays: number;
  maxRetryAttempts: number;
  cdrTimezoneMode: ImagicleCdrTimezoneMode;
  isSyncing: boolean;
  lastSyncStartedAt: string | null;
  lastSyncCompletedAt: string | null;
  lastSyncStatus: 'idle' | 'running' | 'success' | 'error';
  lastSyncMode: 'incremental' | 'full';
  lastSyncTrigger: 'auto' | 'manual' | 'startup';
  lastSyncError: string | null;
  lastSyncDurationMs: number;
  lastSyncedNewCount: number;
  totalStoredCalls: number;
  totalStoredSummarySnapshots: number;
  watermarkCallAt: string | null;
  earliestCallAt: string | null;
  lastSourceLabel: string;
  lastIsSummaryOnly: boolean;
  consecutiveFailures: number;
  nextSyncAt: string | null;
  updatedBy: string | null;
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
  isSummaryOnly?: boolean;
  servedFromDb?: boolean;
  syncStatus?: ImagicleSyncStatusPayload;
  serverTimeZone?: string;
  serverUtcOffsetMinutes?: number;
  serverTimeZoneLabel?: string;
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
  serverTimeZone?: string;
  serverUtcOffsetMinutes?: number;
  serverTimeZoneLabel?: string;
}

export type ImagicleDurationBucketKey = 'lt1m' | '1to5m' | '5to15m' | 'gt15m';

export interface ImagicleDurationBucketUserRow {
  key: string;
  displayName: string;
  username: string;
  primaryExtension: string;
  extensions: string[];
  department: string;
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  inboundCalls: number;
  outboundCalls: number;
  internalCalls: number;
  externalCalls: number;
  totalDurationSec: number;
  avgDurationSec: number;
  minDurationSec: number;
  maxDurationSec: number;
  sharePct: number;
  totalCost: number;
  lastCallAt: string | null;
}

export interface ImagicleDurationBucketDetailPayload {
  bucketKey: ImagicleDurationBucketKey;
  isSummaryOnly: boolean;
  totalMatchingCalls: number;
  totalOrgCallsInScope: number;
  pctOfCalls: number;
  answeredCalls: number;
  missedCalls: number;
  internalCalls: number;
  externalCalls: number;
  totalDurationSec: number;
  avgDurationSec: number;
  maxDurationSec: number;
  uniqueUsersCount: number;
  users: ImagicleDurationBucketUserRow[];
  calls: ImagicleCallRecord[];
  serverTimeZone?: string;
  serverUtcOffsetMinutes?: number;
  serverTimeZoneLabel?: string;
}

export interface ImagicleHourBucketDetailPayload {
  hour: number;
  hourLabel: string;
  isSummaryOnly: boolean;
  totalMatchingCalls: number;
  totalOrgCallsInScope: number;
  pctOfCalls: number;
  answeredCalls: number;
  missedCalls: number;
  internalCalls: number;
  externalCalls: number;
  totalDurationSec: number;
  avgDurationSec: number;
  maxDurationSec: number;
  uniqueUsersCount: number;
  users: ImagicleDurationBucketUserRow[];
  calls: ImagicleCallRecord[];
  serverTimeZone?: string;
  serverUtcOffsetMinutes?: number;
  serverTimeZoneLabel?: string;
}

export interface ImagicleExternalNumberDetailPayload {
  externalNumber: string;
  externalLabel: string;
  isSummaryOnly: boolean;
  totalMatchingCalls: number;
  totalOrgCallsInScope: number;
  pctOfCalls: number;
  outboundCalls: number;
  inboundCalls: number;
  answeredCalls: number;
  missedCalls: number;
  internalCalls: number;
  externalCalls: number;
  totalDurationSec: number;
  avgDurationSec: number;
  maxDurationSec: number;
  totalCost: number;
  firstCallAt: string | null;
  lastCallAt: string | null;
  uniqueUsersCount: number;
  users: ImagicleDurationBucketUserRow[];
  calls: ImagicleCallRecord[];
  serverTimeZone?: string;
  serverUtcOffsetMinutes?: number;
  serverTimeZoneLabel?: string;
}

// ============================================================================
// Server-Side In-Memory Cache & Rate Guard
// ============================================================================

interface CachedImagicleBundle {
  connector: ExternalApiIntegrationRecord;
  range: ImagicleTimeRange;
  fromDate: Date;
  toDate: Date;
  apiSourceLabel: string;
  lookup: DirectoryLookup;
  diagnostics: ImagicleEndpointDiagnostic[];
  noEndpointMatched: boolean;
  snapshot: ImagicleOverviewSnapshot;
  allCalls: ImagicleCallRecord[];
  cachedAtMs: number;
}

const IMAGICLE_CACHE_TTL_MS = 120_000;
const IMAGICLE_PARSER_REVISION = 4;
const IMAGICLE_BUNDLE_CACHE = new Map<string, CachedImagicleBundle>();
const IMAGICLE_RATE_WINDOW = new Map<string, number[]>();

export function checkImagicleRateLimit(
  actor: string,
  connectorId: string,
  isFilterQuery = false
): {
  allowed: boolean;
  retryAfterSec: number;
  limit: number;
  remaining: number;
  windowSeconds: number;
  error: string;
  errorFa: string;
} {
  const limit = isFilterQuery ? 120 : 30;
  const windowSeconds = 60;
  const now = Date.now();
  const key = `${actor}::${connectorId}${isFilterQuery ? '::filter' : ''}`;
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

export function isImagicleConnectorRecord(rec: Pick<ExternalApiIntegrationRecord, 'enabled' | 'provider' | 'baseUrl' | 'healthPath'>): boolean {
  if (!rec.enabled) return false;
  if (rec.provider === 'imagicle') return true;
  return /wspublicservices\.asmx|\/fwbib\b|\/fw\/Apps\/(?:ApplicationSuite|CallAnalytics|BillyBlue)\b/i.test(
    `${rec.baseUrl || ''} ${rec.healthPath || ''}`
  );
}

export async function listAvailableImagicleConnectors(): Promise<ImagicleConnectorOption[]> {
  const all = await listExternalApiIntegrationsRawFromDb();
  return all
    .filter((rec) => isImagicleConnectorRecord(rec))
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
    rawRange === 'today' ||
    rawRange === 'yesterday' ||
    rawRange === '7d' ||
    rawRange === '30d' ||
    rawRange === '90d' ||
    rawRange === '180d' ||
    rawRange === 'custom'
      ? rawRange
      : '30d';

  const now = new Date();
  const serverTz = getPanelServerTimeZoneInfo(now.getTime());
  const nowZoned = getZonedDateParts(now.getTime(), serverTz.timeZone, serverTz.utcOffsetMinutes);
  const baseY = nowZoned?.year ?? now.getFullYear();
  const baseM = nowZoned?.month ?? now.getMonth() + 1;
  const baseD = nowZoned?.day ?? now.getDate();

  let toDate = new Date(now.getTime());
  let fromDate: Date;

  if (range === 'today') {
    fromDate = new Date(
      zonedWallClockToUtcMs(baseY, baseM, baseD, 0, 0, 0, 0, serverTz.timeZone, serverTz.utcOffsetMinutes)
    );
    toDate = new Date(
      zonedWallClockToUtcMs(baseY, baseM, baseD, 23, 59, 59, 999, serverTz.timeZone, serverTz.utcOffsetMinutes)
    );
  } else if (range === 'yesterday') {
    const prevUtc = new Date(Date.UTC(baseY, baseM - 1, baseD - 1));
    const py = prevUtc.getUTCFullYear();
    const pm = prevUtc.getUTCMonth() + 1;
    const pd = prevUtc.getUTCDate();
    fromDate = new Date(
      zonedWallClockToUtcMs(py, pm, pd, 0, 0, 0, 0, serverTz.timeZone, serverTz.utcOffsetMinutes)
    );
    toDate = new Date(
      zonedWallClockToUtcMs(py, pm, pd, 23, 59, 59, 999, serverTz.timeZone, serverTz.utcOffsetMinutes)
    );
  } else if (range === 'custom' && params.from) {
    const parseCustomBoundary = (raw: string | undefined, endOfDay: boolean): Date | null => {
      if (!raw) return null;
      const trimmed = raw.trim();
      const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
      if (ymdMatch) {
        const y = Number(ymdMatch[1]);
        const m = Number(ymdMatch[2]);
        const d = Number(ymdMatch[3]);
        return new Date(
          zonedWallClockToUtcMs(
            y,
            m,
            d,
            endOfDay ? 23 : 0,
            endOfDay ? 59 : 0,
            endOfDay ? 59 : 0,
            endOfDay ? 999 : 0,
            serverTz.timeZone,
            serverTz.utcOffsetMinutes
          )
        );
      }
      const parsed = Date.parse(trimmed);
      return Number.isFinite(parsed) ? new Date(parsed) : null;
    };

    fromDate =
      parseCustomBoundary(params.from, false) || new Date(now.getTime() - 30 * 86400 * 1000);
    toDate = parseCustomBoundary(params.to, true) || new Date(now.getTime());
    if (toDate.getTime() < fromDate.getTime()) {
      const tmp = fromDate;
      fromDate = toDate;
      toDate = tmp;
      if (params.to && /^\d{4}-\d{2}-\d{2}$/.test(params.to.trim())) {
        const tp = getZonedDateParts(toDate.getTime(), serverTz.timeZone, serverTz.utcOffsetMinutes);
        if (tp) {
          toDate = new Date(
            zonedWallClockToUtcMs(
              tp.year,
              tp.month,
              tp.day,
              23,
              59,
              59,
              999,
              serverTz.timeZone,
              serverTz.utcOffsetMinutes
            )
          );
        } else {
          toDate.setHours(23, 59, 59, 999);
        }
      }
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

function unwrapCdataAndDecode(raw: string): string {
  const trimmed = String(raw || '').trim();
  const cdataMatch = trimmed.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdataMatch) {
    return cdataMatch[1].trim();
  }
  return decodeXmlEntities(trimmed).trim();
}

/**
 * Pure TypeScript XML repeating-record parser for Imagicle SOAP/ASMX responses
 * (Billy Blue WsPublicServices.asmx / ArrayOfUser / DataSet DiffGram / escaped XML <*Result>).
 */
function parseXmlRecordNodes(xmlText: string, candidateRecordTags: string[]): Array<Record<string, string>> {
  const rows: Array<Record<string, string>> = [];
  if (!xmlText || !xmlText.includes('<')) return rows;

  // Some ASP.NET ASMX methods return an escaped XML DataSet string inside <*Result>&lt;...&gt;</*Result>
  let workingXml = xmlText;
  const escapedResultMatch = workingXml.match(/<(?:\w+:)?\w+Result\b[^>]*>\s*(&lt;[\s\S]*?&gt;)\s*<\/(?:\w+:)?\w+Result>/i);
  if (escapedResultMatch?.[1]) {
    workingXml = decodeXmlEntities(escapedResultMatch[1]);
  }

  // Strip embedded XML Schema (<xs:schema> / <s:schema>) blocks from .NET DataSets so schema elements never pollute parsing
  workingXml = workingXml.replace(/<(?:\w+:)?schema\b[\s\S]*?<\/(?:\w+:)?schema>/gi, '');

  // If a .NET DataSet DiffGram or <NewDataSet> container is present, scope directly to its payload
  const dataSetScopeMatch =
    workingXml.match(/<NewDataSet\b[^>]*>([\s\S]*?)<\/NewDataSet>/i) ||
    workingXml.match(/<(?:diffgr:)?diffgram\b[^>]*>([\s\S]*?)<\/(?:diffgr:)?diffgram>/i);
  if (dataSetScopeMatch?.[1]) {
    const innerDs = dataSetScopeMatch[1].match(/<(?:NewDataSet|DataSet)\b[^>]*>([\s\S]*?)<\/(?:NewDataSet|DataSet)>/i);
    workingXml = innerDs?.[1] || dataSetScopeMatch[1];
  }

  const pluralWrapperNames = new Set(['calls', 'users', 'records', 'rows', 'items', 'calllist', 'callrecords']);
  let matchedTag: string | null = null;
  for (const tag of candidateRecordTags) {
    const re = new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*)>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>`, 'gi');
    const firstMatch = re.exec(workingXml);
    if (!firstMatch) continue;
    // Guard against matching a single plural wrapper like <Calls><Call>...</Call><Call>...</Call></Calls>
    if (pluralWrapperNames.has(tag.toLowerCase())) {
      const secondMatch = re.exec(workingXml);
      if (!secondMatch) {
        const inner = firstMatch[2] || '';
        const directLeafCount = (
          inner.match(/<(?:\w+:)?[\w.-]+\b[^>]*>(?:<!\[CDATA\[[\s\S]*?\]\]>|[^<]*)<\/(?:\w+:)?[\w.-]+>/g) || []
        ).length;
        const hasNestedBlocks = /<(?:\w+:)?([A-Za-z_][\w.-]*)\b[^>]*>\s*<(?:\w+:)?[\w.-]+\b/i.test(inner);
        if (hasNestedBlocks && directLeafCount > 0) {
          // Single outer wrapper containing nested child elements (e.g. <Calls><Call>...</Call></Calls>) -> skip wrapper
          continue;
        }
      }
    }
    matchedTag = tag;
    break;
  }

  // Fallback: auto-discover repeating child block names inside <NewDataSet>, <diffgr:diffgram>, or <*Result>
  if (!matchedTag) {
    const scopeMatch =
      workingXml.match(/<NewDataSet\b[^>]*>([\s\S]*?)<\/NewDataSet>/i) ||
      workingXml.match(/<DataSet\b[^>]*>([\s\S]*?)<\/DataSet>/i) ||
      workingXml.match(/<(?:diffgr:)?diffgram\b[^>]*>([\s\S]*?)<\/(?:diffgr:)?diffgram>/i) ||
      workingXml.match(/<(?:\w+:)?\w+Result\b[^>]*>([\s\S]*?)<\/(?:\w+:)?\w+Result>/i);
    let scopeText = scopeMatch?.[1] || workingXml;
    const innerDsMatch = scopeText.match(/<(?:NewDataSet|DataSet)\b[^>]*>([\s\S]*?)<\/(?:NewDataSet|DataSet)>/i);
    if (innerDsMatch?.[1]) {
      scopeText = innerDsMatch[1];
    }
    const containerTags = scopeText.matchAll(/<(?:\w+:)?([A-Za-z_][\w.-]*)\b[^>]*>([\s\S]*?)<\/(?:\w+:)?\1>/g);
    const ignoreNames = new Set(['NewDataSet', 'DataSet', 'diffgram', 'schema', 'element', 'complexType', 'sequence', 'Fault', 'detail']);
    for (const m of containerTags) {
      const tag = m[1];
      const inner = m[2] || '';
      if (ignoreNames.has(tag)) continue;
      if (tag === 'NewDataSet' || tag === 'DataSet' || /Result$/i.test(tag)) continue;
      const leafCount = (inner.match(/<(?:\w+:)?[\w.-]+\b[^>]*>(?:<!\[CDATA\[[\s\S]*?\]\]>|[^<]*)<\/(?:\w+:)?[\w.-]+>/g) || []).length;
      if (leafCount >= 2) {
        matchedTag = tag;
        workingXml = scopeText;
        break;
      }
    }
  }

  if (!matchedTag) return rows;

  const blockRegex = new RegExp(`<(?:\\w+:)?${matchedTag}\\b([^>]*)>([\\s\\S]*?)<\\/(?:\\w+:)?${matchedTag}>`, 'gi');
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(workingXml)) !== null) {
    const attrText = match[1] || '';
    const innerXml = match[2] || '';
    const record: Record<string, string> = {};

    // Attributes on the node (skip internal diffgr/msdata noise unless informative)
    const attrRe = /([\w:-]+)=["']([^"']*)["']/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRe.exec(attrText)) !== null) {
      const fullK = attrMatch[1];
      if (/^(?:xmlns|diffgr:|msdata:)/i.test(fullK)) continue;
      const k = fullK.split(':').pop()!;
      record[k] = decodeXmlEntities(attrMatch[2]).trim();
    }

    // Leaf child elements (including CDATA-wrapped text)
    const childRe = /<(?:\w+:)?([\w.-]+)\b[^>]*>(<!\[CDATA\[[\s\S]*?\]\]>|[^<]*)<\/(?:\w+:)?\1>/g;
    let childMatch: RegExpExecArray | null;
    while ((childMatch = childRe.exec(innerXml)) !== null) {
      const k = childMatch[1];
      const v = unwrapCdataAndDecode(childMatch[2]);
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

function getFieldWithNameCI(
  obj: any,
  candidates: string[]
): { key: string; value: unknown } | null {
  if (!obj || typeof obj !== 'object') return null;
  for (const key of candidates) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return { key, value: obj[key] };
    }
  }
  const lowerMap = new Map<string, { key: string; value: unknown }>();
  for (const k of Object.keys(obj)) {
    lowerMap.set(k.toLowerCase().replace(/[^a-z0-9]/g, ''), { key: k, value: obj[k] });
  }
  for (const key of candidates) {
    const norm = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    const entry = lowerMap.get(norm);
    if (entry && entry.value !== undefined && entry.value !== null && entry.value !== '') {
      return entry;
    }
  }
  return null;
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

function parseExplicitTzOffsetMinutes(tzRaw: string): number | null {
  const tz = String(tzRaw || '').trim().toUpperCase();
  if (!tz) return null;
  if (tz === 'Z' || tz === 'UTC' || tz === 'GMT') return 0;
  const m = tz.match(/^([+-])(\d{2}):?(\d{2})$/);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const hh = Number(m[2]);
  const mm = Number(m[3]);
  if (hh > 23 || mm > 59) return null;
  return sign * (hh * 60 + mm);
}

function resolveWallClockDigitsToMs(
  year: number,
  month1to12: number,
  day: number,
  hour: number,
  min: number,
  sec: number,
  tzRaw?: string,
  assumeUtcIfNaive?: boolean
): number {
  const offsetMin = tzRaw ? parseExplicitTzOffsetMinutes(tzRaw) : null;
  if (offsetMin !== null) {
    return Date.UTC(year, month1to12 - 1, day, hour, min, sec, 0) - offsetMin * 60_000;
  }
  if (assumeUtcIfNaive) {
    return Date.UTC(year, month1to12 - 1, day, hour, min, sec, 0);
  }
  const serverTz = getPanelServerTimeZoneInfo();
  return zonedWallClockToUtcMs(
    year,
    month1to12,
    day,
    hour,
    min,
    sec,
    0,
    serverTz.timeZone,
    serverTz.utcOffsetMinutes
  );
}

export function parseImagicleTimestampMs(
  raw: unknown,
  opts?: { assumeUtcIfNaive?: boolean }
): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw > 1e9 ? raw * 1000 : NaN;
  }
  const s = asStr(raw);
  if (!s) return NaN;

  // Reject .NET / OLE sentinel zero-dates (1899-12-30, 1900-01-01, 0001-01-01) used for time-only / unanswered values
  if (/^(?:1899-12-30|1900-01-01|0001-01-01)(?:[T\s]|$)/.test(s)) {
    return NaN;
  }

  // Microsoft JSON /Date(1700000000000)/
  const msDate = s.match(/\/Date\((-?\d+)(?:[+-]\d+)?\)\//i);
  if (msDate) {
    return Number(msDate[1]);
  }

  // Pure numeric epoch string (seconds or milliseconds) or compact YYYYMMDD / YYYYMMDDHHmmss
  if (/^\d+$/.test(s)) {
    if (s.length === 8) {
      const y = Number(s.slice(0, 4));
      const m = Number(s.slice(4, 6));
      const d = Number(s.slice(6, 8));
      if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return resolveWallClockDigitsToMs(y, m, d, 0, 0, 0, undefined, opts?.assumeUtcIfNaive);
      }
    } else if (s.length === 14) {
      const y = Number(s.slice(0, 4));
      const m = Number(s.slice(4, 6));
      const d = Number(s.slice(6, 8));
      const hh = Number(s.slice(8, 10));
      const mm = Number(s.slice(10, 12));
      const ss = Number(s.slice(12, 14));
      if (
        y >= 2000 &&
        y <= 2100 &&
        m >= 1 &&
        m <= 12 &&
        d >= 1 &&
        d <= 31 &&
        hh <= 23 &&
        mm <= 59 &&
        ss <= 59
      ) {
        return resolveWallClockDigitsToMs(y, m, d, hh, mm, ss, undefined, opts?.assumeUtcIfNaive);
      }
    } else if (s.length >= 10 && s.length <= 13) {
      const num = Number(s);
      return num > 1e12 ? num : num > 1e9 ? num * 1000 : NaN;
    }
    return NaN;
  }

  // YYYY/MM/DD or YYYY-MM-DD with optional HH:mm(:ss) and optional Z / UTC / GMT / +-HH:MM
  const ymdMatch = s.match(
    /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:\s*(AM|PM))?(?:\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2}))?)?$/i
  );
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    if (year < 2000) return NaN;
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    let hour = Number(ymdMatch[4] || 0);
    const min = Number(ymdMatch[5] || 0);
    const sec = Number(ymdMatch[6] || 0);
    const ampm = (ymdMatch[7] || '').toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || min > 59 || sec > 59) {
      return NaN;
    }
    return resolveWallClockDigitsToMs(year, month, day, hour, min, sec, ymdMatch[8], opts?.assumeUtcIfNaive);
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY with optional HH:mm(:ss) and optional Z / UTC / GMT / +-HH:MM
  const dmyMatch = s.match(
    /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:\s*(AM|PM))?(?:\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2}))?)?$/i
  );
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (year < 2000) return NaN;
    // Standard Imagicle / European format is DD/MM/YYYY; flip only if second number > 12 (MM/DD/YYYY)
    const day = p2 > 12 && p1 <= 12 ? p2 : p1;
    const month = p2 > 12 && p1 <= 12 ? p1 : p2;
    let hour = Number(dmyMatch[4] || 0);
    const min = Number(dmyMatch[5] || 0);
    const sec = Number(dmyMatch[6] || 0);
    const ampm = (dmyMatch[7] || '').toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || min > 59 || sec > 59) {
      return NaN;
    }
    return resolveWallClockDigitsToMs(year, month, day, hour, min, sec, dmyMatch[8], opts?.assumeUtcIfNaive);
  }

  const parsed = Date.parse(s);
  return Number.isFinite(parsed) && parsed > 946_684_800_000 ? parsed : NaN;
}

/**
 * Extracts HH:MM:SS time-of-day components (and optional timezone suffix) from BB4 TIME / TIME_BAND columns such as:
 * - "14:25:10" / "14:25" / "14.25.10" / "142510" / "1425"
 * - "1899-12-30T14:25:10+03:30" (OLE / .NET DataSet zero-date time serialization)
 * - "PT14H25M10S" / "P0DT14H25M10S" (.NET TimeSpan / XSD xs:duration serialization)
 * - numeric seconds since midnight (e.g. 51910) or Excel fractional day (e.g. 0.5972)
 * - time band strings (e.g. "09:00-10:00")
 */
export function extractTimeOfDayParts(
  raw: unknown
): { h: number; m: number; s: number; tz?: string } | null {
  const str = asStr(raw);
  if (!str) return null;

  // 1. .NET OLE zero-date time: 1899-12-30T14:25:10+03:30 or 1900-01-01T14:25:10
  const oleMatch = str.match(
    /^(?:1899-12-30|1900-01-01|0001-01-01)[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2}))?/i
  );
  if (oleMatch) {
    return {
      h: Math.min(23, Number(oleMatch[1])),
      m: Math.min(59, Number(oleMatch[2])),
      s: Math.min(59, Number(oleMatch[3] || 0)),
      ...(oleMatch[4] ? { tz: oleMatch[4].trim() } : {}),
    };
  }

  // 2. XSD xs:duration / .NET TimeSpan: PT14H25M10S, PT9H5M, PT14H, P0DT14H25M10.5S
  const xsdDur = str.match(/^P(?:\d+D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (xsdDur && (xsdDur[1] !== undefined || xsdDur[2] !== undefined || xsdDur[3] !== undefined)) {
    const h = Number(xsdDur[1] || 0);
    const m = Number(xsdDur[2] || 0);
    const s = Math.floor(Number(xsdDur[3] || 0));
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59) {
      return { h, m, s };
    }
  }

  // 3. Plain HH:MM(:SS) or HH.MM(.SS) with optional AM/PM and optional timezone suffix
  const hms = str.match(
    /^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\.\d+)?(?:\s*(AM|PM))?(?:\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2}))?$/i
  );
  if (hms) {
    let h = Number(hms[1]);
    const m = Number(hms[2]);
    const s = Number(hms[3] || 0);
    const ampm = (hms[4] || '').toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59) {
      return { h, m, s, ...(hms[5] ? { tz: hms[5].trim() } : {}) };
    }
  }

  // 4. Time band e.g. "09:00-10:00" or "14:00 - 15:00"
  const band = str.match(/^(\d{1,2}):(\d{2})\s*[-–]\s*\d{1,2}:\d{2}$/);
  if (band) {
    const h = Number(band[1]);
    const m = Number(band[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return { h, m, s: 0 };
    }
  }

  // 5. Compact HHMMSS (6 digits) or HHMM (4 digits)
  if (/^\d{6}$/.test(str)) {
    const h = Number(str.slice(0, 2));
    const m = Number(str.slice(2, 4));
    const s = Number(str.slice(4, 6));
    if (h <= 23 && m <= 59 && s <= 59) {
      return { h, m, s };
    }
  }
  if (/^\d{4}$/.test(str)) {
    const h = Number(str.slice(0, 2));
    const m = Number(str.slice(2, 4));
    if (h <= 23 && m <= 59) {
      return { h, m, s: 0 };
    }
  }

  // 6. Numeric seconds since midnight (0..86399) or Excel day fraction (0 < n < 1)
  if (/^\d+(?:\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (num > 0 && num < 1) {
      const totalSec = Math.round(num * 86400);
      const h = Math.min(23, Math.floor(totalSec / 3600));
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      return { h, m, s };
    }
    if (Number.isInteger(num) && num >= 0 && num < 86400) {
      if (num <= 23) {
        return { h: num, m: 0, s: 0 };
      }
      const h = Math.min(23, Math.floor(num / 3600));
      const m = Math.floor((num % 3600) / 60);
      const s = num % 60;
      return { h, m, s };
    }
  }

  return null;
}

function extractWallClockDateAndTz(raw: unknown): {
  year: number;
  month: number;
  day: number;
  h: number;
  m: number;
  s: number;
  hasExplicitTime: boolean;
  tz: string;
  isWallClockMidnight: boolean;
} | null {
  const s = asStr(raw);
  if (!s) return null;
  if (/^(?:1899-12-30|1900-01-01|0001-01-01)(?:[T\s]|$)/.test(s)) return null;

  if (/^\d{14}$/.test(s)) {
    const year = Number(s.slice(0, 4));
    const month = Number(s.slice(4, 6));
    const day = Number(s.slice(6, 8));
    const h = Number(s.slice(8, 10));
    const m = Number(s.slice(10, 12));
    const sec = Number(s.slice(12, 14));
    if (year >= 2000 && month >= 1 && month <= 12 && day >= 1 && day <= 31 && h <= 23 && m <= 59 && sec <= 59) {
      return {
        year,
        month,
        day,
        h,
        m,
        s: sec,
        hasExplicitTime: true,
        tz: '',
        isWallClockMidnight: h === 0 && m === 0 && sec === 0,
      };
    }
  }
  if (/^\d{8}$/.test(s)) {
    const year = Number(s.slice(0, 4));
    const month = Number(s.slice(4, 6));
    const day = Number(s.slice(6, 8));
    if (year >= 2000 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        year,
        month,
        day,
        h: 0,
        m: 0,
        s: 0,
        hasExplicitTime: false,
        tz: '',
        isWallClockMidnight: true,
      };
    }
  }

  const ymd = s.match(
    /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:\s*(AM|PM))?(?:\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2}))?)?$/i
  );
  if (ymd) {
    const year = Number(ymd[1]);
    if (year < 2000) return null;
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    let h = Number(ymd[4] || 0);
    const m = Number(ymd[5] || 0);
    const sec = Number(ymd[6] || 0);
    const ampm = (ymd[7] || '').toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    const tz = (ymd[8] || '').trim();
    const hasExplicitTime = Boolean(ymd[4]);
    const isWallClockMidnight = !hasExplicitTime || (h === 0 && m === 0 && sec === 0);
    return { year, month, day, h, m, s: sec, hasExplicitTime, tz, isWallClockMidnight };
  }

  const dmy = s.match(
    /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:\s*(AM|PM))?(?:\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2}))?)?$/i
  );
  if (dmy) {
    const year = Number(dmy[3]);
    if (year < 2000) return null;
    const p1 = Number(dmy[1]);
    const p2 = Number(dmy[2]);
    const day = p2 > 12 && p1 <= 12 ? p2 : p1;
    const month = p2 > 12 && p1 <= 12 ? p1 : p2;
    let h = Number(dmy[4] || 0);
    const m = Number(dmy[5] || 0);
    const sec = Number(dmy[6] || 0);
    const ampm = (dmy[7] || '').toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    const tz = (dmy[8] || '').trim();
    const hasExplicitTime = Boolean(dmy[4]);
    const isWallClockMidnight = !hasExplicitTime || (h === 0 && m === 0 && sec === 0);
    return { year, month, day, h, m, s: sec, hasExplicitTime, tz, isWallClockMidnight };
  }
  return null;
}

export interface ImagicleTimestampExtractOptions {
  cdrTimezoneMode?: ImagicleCdrTimezoneMode;
  sourceKind?: 'soap' | 'rest';
  utcColumnHasUnspecifiedLocalOffset?: boolean;
}

export function resolveEffectiveCdrTimezoneMode(
  settingsMode?: string | null,
  connectorTags?: string[] | null
): ImagicleCdrTimezoneMode {
  const clean = String(settingsMode || '').trim().toLowerCase();
  if (clean === 'utc' || clean === 'panel') return clean;
  for (const tag of connectorTags || []) {
    const m = String(tag || '').trim().match(/^tz\s*:\s*(utc|panel|local)$/i);
    if (m?.[1]) {
      return m[1].toLowerCase() === 'utc' ? 'utc' : 'panel';
    }
  }
  return 'auto';
}

function combineWallClockDateAndTimeMs(
  datePart: { year: number; month: number; day: number; tz: string },
  tod: { h: number; m: number; s: number; tz?: string },
  assumeUtcIfNaive?: boolean,
  ignoreExplicitTz?: boolean
): number {
  const effectiveTz = ignoreExplicitTz ? '' : datePart.tz || tod.tz || '';
  return resolveWallClockDigitsToMs(
    datePart.year,
    datePart.month,
    datePart.day,
    tod.h,
    tod.m,
    tod.s,
    effectiveTz,
    assumeUtcIfNaive
  );
}

function resolveLocalWallClockMs(
  rawValue: unknown,
  opts: { mode: ImagicleCdrTimezoneMode; sourceKind?: 'soap' | 'rest' }
): number {
  const wall = extractWallClockDateAndTz(rawValue);
  if (wall) {
    if (opts.mode === 'panel') {
      return resolveWallClockDigitsToMs(wall.year, wall.month, wall.day, wall.h, wall.m, wall.s, '', false);
    }
    if (opts.mode === 'utc') {
      const tzOffMin = wall.tz ? parseExplicitTzOffsetMinutes(wall.tz) : null;
      if (!wall.tz || tzOffMin === 0 || (opts.sourceKind === 'soap' && tzOffMin !== null && tzOffMin !== 0)) {
        return Date.UTC(wall.year, wall.month - 1, wall.day, wall.h, wall.m, wall.s, 0);
      }
    }
  }
  return parseImagicleTimestampMs(rawValue, { assumeUtcIfNaive: opts.mode === 'utc' });
}

function extractLocalReferenceMs(
  raw: any,
  opts: { mode: ImagicleCdrTimezoneMode; sourceKind?: 'soap' | 'rest' }
): { ms: number; hasExplicitNonMidnightTime: boolean } {
  const separateTimeRaw = getFieldCI(raw, [
    'time',
    'time_2',
    'callTime',
    'startTimeOnly',
    'ora',
    'oraChiamata',
    'oraInizio',
    'time_band',
    'timeBand',
    'hour',
    'call_time',
  ]);
  const separateTod = extractTimeOfDayParts(separateTimeRaw);

  const dateRaw = getFieldCI(raw, [
    'date',
    'date_2',
    'callDate',
    'startDate',
    'data',
    'dataChiamata',
    'dataInizio',
    'callDay',
    'call_date',
  ]);
  const localCombinedHit = getFieldWithNameCI(raw, [
    'pabx_dt',
    'pabxDt',
    'localStartTime',
    'startTime',
    'callStart',
    'startDt',
    'callDt',
    'dataOraInizio',
    'startDateTime',
    'callDateTime',
    'dateTimeOrigination',
    'dateTimeConnect',
    'dateTime',
    'startedAt',
    'originationTime',
    'dataOra',
    'timestamp',
    'eventTime',
  ]);

  let localCombinedMs = NaN;
  let localCombinedHasNonMidnightTime = false;
  if (localCombinedHit) {
    const parsedLocal = resolveLocalWallClockMs(localCombinedHit.value, opts);
    if (Number.isFinite(parsedLocal) && parsedLocal > 946_684_800_000) {
      const wallLocal = extractWallClockDateAndTz(localCombinedHit.value);
      // Merge separate TIME column whenever local datetime is date-only or midnight (even if IIS stamped an offset!)
      const canMergeTod =
        Boolean(separateTod && (separateTod.h > 0 || separateTod.m > 0 || separateTod.s > 0)) &&
        (wallLocal ? !wallLocal.hasExplicitTime || wallLocal.isWallClockMidnight : false);
      if (canMergeTod && wallLocal && separateTod) {
        localCombinedMs = combineWallClockDateAndTimeMs(
          wallLocal,
          separateTod,
          opts.mode === 'utc',
          opts.mode === 'panel' || (opts.mode === 'utc' && opts.sourceKind === 'soap')
        );
      } else {
        localCombinedMs = parsedLocal;
      }
      localCombinedHasNonMidnightTime = Boolean(
        !wallLocal || (wallLocal.hasExplicitTime && !wallLocal.isWallClockMidnight) || canMergeTod
      );
    }
  }

  let localSplitMs = NaN;
  let localSplitHasTime = false;
  const wallDate = extractWallClockDateAndTz(dateRaw);
  const splitTod = separateTod || extractTimeOfDayParts(getFieldCI(raw, ['startTime']));
  if (wallDate) {
    if (splitTod && (!wallDate.hasExplicitTime || wallDate.isWallClockMidnight)) {
      localSplitMs = combineWallClockDateAndTimeMs(
        wallDate,
        splitTod,
        opts.mode === 'utc',
        opts.mode === 'panel' || (opts.mode === 'utc' && opts.sourceKind === 'soap')
      );
      localSplitHasTime = true;
    } else {
      const ms = resolveLocalWallClockMs(dateRaw, opts);
      if (Number.isFinite(ms) && ms > 946_684_800_000) {
        localSplitMs = ms;
        localSplitHasTime = wallDate.hasExplicitTime;
      }
    }
  } else if (dateRaw !== undefined) {
    const dateMs = resolveLocalWallClockMs(dateRaw, opts);
    if (Number.isFinite(dateMs) && dateMs > 946_684_800_000) {
      if (splitTod) {
        if (opts.mode === 'utc') {
          const d = new Date(dateMs);
          localSplitMs = Date.UTC(
            d.getUTCFullYear(),
            d.getUTCMonth(),
            d.getUTCDate(),
            splitTod.h,
            splitTod.m,
            splitTod.s,
            0
          );
          localSplitHasTime = true;
        } else {
          const serverTz = getPanelServerTimeZoneInfo();
          const zp = getZonedDateParts(dateMs, serverTz.timeZone, serverTz.utcOffsetMinutes);
          if (zp) {
            localSplitMs = zonedWallClockToUtcMs(
              zp.year,
              zp.month,
              zp.day,
              splitTod.h,
              splitTod.m,
              splitTod.s,
              0,
              serverTz.timeZone,
              serverTz.utcOffsetMinutes
            );
            localSplitHasTime = true;
          }
        }
      } else {
        localSplitMs = dateMs;
      }
    }
  }

  if (Number.isFinite(localCombinedMs) && localCombinedHasNonMidnightTime) {
    return { ms: localCombinedMs, hasExplicitNonMidnightTime: true };
  }
  if (Number.isFinite(localSplitMs) && localSplitHasTime) {
    return { ms: localSplitMs, hasExplicitNonMidnightTime: true };
  }
  if (Number.isFinite(localCombinedMs)) {
    return { ms: localCombinedMs, hasExplicitNonMidnightTime: false };
  }
  return { ms: localSplitMs, hasExplicitNonMidnightTime: false };
}

function resolveUtcFieldCandidate(raw: any): {
  parsedUtcMs: number;
  wall: ReturnType<typeof extractWallClockDateAndTz>;
} | null {
  const utcHit = getFieldWithNameCI(raw, [
    'utc_dt',
    'utcDt',
    'utcDateTime',
    'dateTimeUtc',
    'utcStartTime',
    'startTimeUtc',
    'utcDateTimeOrigination',
    'originationTimeUtc',
    'utcCallStart',
    'utc_start_dt',
    'start_utc',
    'callStartUtc',
    'dt_utc',
  ]);
  if (utcHit) {
    const utcWall = extractWallClockDateAndTz(utcHit.value);
    const parsedUtcMs = parseImagicleTimestampMs(utcHit.value, { assumeUtcIfNaive: true });
    if (Number.isFinite(parsedUtcMs) && parsedUtcMs > 946_684_800_000) {
      return { parsedUtcMs, wall: utcWall };
    }
  }
  const utcDateRaw = getFieldCI(raw, ['utcDate', 'dateUtc', 'utc_date']);
  if (utcDateRaw !== undefined) {
    const utcWall = extractWallClockDateAndTz(utcDateRaw);
    const utcTimeRaw = getFieldCI(raw, ['utcTime', 'timeUtc', 'utc_time']);
    const utcTod = extractTimeOfDayParts(utcTimeRaw);
    if (utcWall && utcTod && (!utcWall.hasExplicitTime || utcWall.isWallClockMidnight)) {
      const parsedUtcMs = Date.UTC(
        utcWall.year,
        utcWall.month - 1,
        utcWall.day,
        utcTod.h,
        utcTod.m,
        utcTod.s,
        0
      );
      return {
        parsedUtcMs,
        wall: {
          ...utcWall,
          h: utcTod.h,
          m: utcTod.m,
          s: utcTod.s,
          hasExplicitTime: true,
          tz: 'Z',
          isWallClockMidnight: utcTod.h === 0 && utcTod.m === 0 && utcTod.s === 0,
        },
      };
    }
    const parsedUtcMs = parseImagicleTimestampMs(utcDateRaw, { assumeUtcIfNaive: true });
    if (Number.isFinite(parsedUtcMs) && parsedUtcMs > 946_684_800_000) {
      return { parsedUtcMs, wall: utcWall };
    }
  }
  return null;
}

/**
 * Inspects a batch of raw Imagicle CDR rows so ambiguous single-column rows (e.g. REST ISO+03:30
 * vs ASP.NET DataSetDateTime.UnspecifiedLocal SOAP XML) follow the exact batch serialization rule.
 */
export function inferImagicleBatchTimeZoneStrategy(
  rows: any[],
  opts?: { cdrTimezoneMode?: ImagicleCdrTimezoneMode; sourceKind?: 'soap' | 'rest' }
): ImagicleTimestampExtractOptions {
  const mode = opts?.cdrTimezoneMode || 'auto';
  const sourceKind = opts?.sourceKind;
  let unspecifiedLocalVotes = 0;
  let trueIsoVotes = 0;

  const limit = Math.min(rows.length, 500);
  for (let i = 0; i < limit; i++) {
    const raw = rows[i];
    if (!raw || typeof raw !== 'object') continue;
    const utcCandidate = resolveUtcFieldCandidate(raw);
    if (!utcCandidate?.wall || !utcCandidate.wall.tz) continue;
    const tzOffMin = parseExplicitTzOffsetMinutes(utcCandidate.wall.tz);
    if (tzOffMin === null || tzOffMin === 0) continue;

    const localRef = extractLocalReferenceMs(raw, { mode: 'auto', sourceKind });
    if (!Number.isFinite(localRef.ms) || localRef.ms <= 946_684_800_000) continue;

    const wallUtcMs = Date.UTC(
      utcCandidate.wall.year,
      utcCandidate.wall.month - 1,
      utcCandidate.wall.day,
      utcCandidate.wall.h,
      utcCandidate.wall.m,
      utcCandidate.wall.s,
      0
    );
    if (
      Math.abs(wallUtcMs - localRef.ms) <= 120_000 &&
      Math.abs(utcCandidate.parsedUtcMs - localRef.ms) > 120_000
    ) {
      unspecifiedLocalVotes += 1;
    } else if (Math.abs(utcCandidate.parsedUtcMs - localRef.ms) <= 120_000) {
      trueIsoVotes += 1;
    }
  }

  let utcColumnHasUnspecifiedLocalOffset: boolean | undefined;
  if (unspecifiedLocalVotes > trueIsoVotes) {
    utcColumnHasUnspecifiedLocalOffset = true;
  } else if (trueIsoVotes > unspecifiedLocalVotes) {
    utcColumnHasUnspecifiedLocalOffset = false;
  } else if (sourceKind === 'soap') {
    utcColumnHasUnspecifiedLocalOffset = true;
  } else if (sourceKind === 'rest') {
    utcColumnHasUnspecifiedLocalOffset = false;
  }

  return {
    cdrTimezoneMode: mode,
    ...(sourceKind ? { sourceKind } : {}),
    ...(utcColumnHasUnspecifiedLocalOffset !== undefined ? { utcColumnHasUnspecifiedLocalOffset } : {}),
  };
}

/**
 * Extracts a reliable call start timestamp from REST or Imagicle BB4 SOAP CDR rows:
 * - Honors explicit `cdrTimezoneMode` ('auto' | 'panel' | 'utc').
 * - Treats naive timestamps in UTC columns (`UTC_DT`, `utcStartTime`, etc.) strictly as UTC.
 * - Detects and corrects ASP.NET `DataSetDateTime.UnspecifiedLocal` serialization in SOAP XML without corrupting genuine REST ISO offsets.
 * - Merges split `DATE` + `TIME` (even when `PABX_DT` / `DATE` carries midnight with a timezone offset).
 * - Resolves naive local timestamps (`PABX_DT`, `StartTime`, `DATE + TIME`) in the panel server's timezone (or UTC when `cdrTimezoneMode === 'utc'`).
 */
export function extractCallStartTimestampMs(
  raw: any,
  options?: ImagicleTimestampExtractOptions
): number {
  if (!raw || typeof raw !== 'object') return NaN;

  const mode = options?.cdrTimezoneMode || 'auto';
  const sourceKind = options?.sourceKind;
  const localRef = extractLocalReferenceMs(raw, { mode, sourceKind });
  const referenceLocalMs = localRef.ms;

  // In explicit 'panel' mode, wall-clock local columns (StartTime / PABX_DT / DATE+TIME) win directly in Panel TZ
  if (mode === 'panel' && Number.isFinite(referenceLocalMs) && referenceLocalMs > 946_684_800_000) {
    return referenceLocalMs;
  }

  // 1. Evaluate canonical UTC fields (`UTC_DT`, `utcStartTime`, `utcDateTimeOrigination`, `utcDateTime`, split `utcDate`+`utcTime`)
  const utcCandidate = resolveUtcFieldCandidate(raw);
  if (utcCandidate) {
    const { parsedUtcMs, wall: utcWall } = utcCandidate;
    if (utcWall && !utcWall.hasExplicitTime && Number.isFinite(referenceLocalMs) && referenceLocalMs > 946_684_800_000) {
      // Date-only placeholder in UTC_DT while full time-of-day exists in DATE+TIME / PABX_DT
      return referenceLocalMs;
    }
    if (utcWall && utcWall.tz) {
      const tzOffMin = parseExplicitTzOffsetMinutes(utcWall.tz);
      if (tzOffMin !== null && tzOffMin !== 0) {
        // Check for ASP.NET DataSetDateTime.UnspecifiedLocal (UTC wall-clock digits + IIS local offset)
        const wallUtcMs = Date.UTC(
          utcWall.year,
          utcWall.month - 1,
          utcWall.day,
          utcWall.h,
          utcWall.m,
          utcWall.s,
          0
        );
        if (Number.isFinite(referenceLocalMs) && referenceLocalMs > 946_684_800_000) {
          if (Math.abs(wallUtcMs - referenceLocalMs) <= 120_000 && Math.abs(parsedUtcMs - referenceLocalMs) > 120_000) {
            return wallUtcMs;
          }
          if (Math.abs(parsedUtcMs - referenceLocalMs) <= 120_000) {
            return parsedUtcMs;
          }
        }
        // Only unwrap IIS offset on UTC column when corroborated by batch strategy or .NET SOAP sourceKind — NEVER blindly on REST ISO DateTimeOffset!
        if (options?.utcColumnHasUnspecifiedLocalOffset === true) {
          return wallUtcMs;
        }
        if (options?.utcColumnHasUnspecifiedLocalOffset === false) {
          return parsedUtcMs;
        }
        return sourceKind === 'soap' ? wallUtcMs : parsedUtcMs;
      }
    }
    return parsedUtcMs;
  }

  // 2. Fallback to combined local or split DATE + TIME columns
  if (Number.isFinite(referenceLocalMs) && referenceLocalMs > 946_684_800_000) {
    return referenceLocalMs;
  }

  // 3. Heuristic fallback: scan all keys for any date/time field (excluding answer/disconnect/duration),
  // prioritizing timestamps that include non-midnight time-of-day before date-only fields.
  let bestFullDateMs = NaN;
  let bestDateOnlyMs = NaN;
  let bestDateOnlyIsUtc = false;
  let fallbackTod: { h: number; m: number; s: number; tz?: string } | null = null;
  for (const key of Object.keys(raw)) {
    const kl = key.toLowerCase();
    if (/answer|disconn|end|durat|ring|wait|birth|modif|creat|update|expire/i.test(kl)) continue;
    if (/(?:date|time|dt$|_dt|data|ora|start|orig|inizio)/i.test(kl)) {
      const val = raw[key];
      const isUtcKey = /^utc|\butc\b/i.test(kl);
      const ms = isUtcKey
        ? parseImagicleTimestampMs(val, { assumeUtcIfNaive: true })
        : resolveLocalWallClockMs(val, { mode, sourceKind });
      if (Number.isFinite(ms) && ms > 946_684_800_000) {
        const wall = extractWallClockDateAndTz(val);
        const hasNonMidnight = wall ? wall.hasExplicitTime && !wall.isWallClockMidnight : true;
        if (hasNonMidnight) {
          if (!Number.isFinite(bestFullDateMs)) {
            bestFullDateMs = ms;
          }
        } else if (!Number.isFinite(bestDateOnlyMs)) {
          bestDateOnlyMs = ms;
          bestDateOnlyIsUtc = isUtcKey || mode === 'utc';
        }
      } else if (!fallbackTod) {
        fallbackTod = extractTimeOfDayParts(val);
      }
    }
  }
  if (Number.isFinite(bestFullDateMs)) {
    return bestFullDateMs;
  }
  if (Number.isFinite(bestDateOnlyMs)) {
    if (fallbackTod) {
      if (bestDateOnlyIsUtc) {
        const d = new Date(bestDateOnlyMs);
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), fallbackTod.h, fallbackTod.m, fallbackTod.s, 0);
      }
      const serverTz = getPanelServerTimeZoneInfo();
      const zp = getZonedDateParts(bestDateOnlyMs, serverTz.timeZone, serverTz.utcOffsetMinutes);
      if (zp && zp.hour === 0 && zp.minute === 0 && zp.second === 0) {
        return zonedWallClockToUtcMs(
          zp.year,
          zp.month,
          zp.day,
          fallbackTod.h,
          fallbackTod.m,
          fallbackTod.s,
          0,
          serverTz.timeZone,
          serverTz.utcOffsetMinutes
        );
      }
    }
    return bestDateOnlyMs;
  }

  return NaN;
}

function parseImagicleDurationSec(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const s = asStr(raw);
  if (!s) return 0;
  // .NET / OLE zero-date serialized duration (e.g. 1899-12-30T00:03:45+01:00)
  const oleDurMatch = s.match(/^(?:1899-12-30|1900-01-01|0001-01-01)[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (oleDurMatch) {
    return Number(oleDurMatch[1]) * 3600 + Number(oleDurMatch[2]) * 60 + Number(oleDurMatch[3] || 0);
  }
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
    '/fw/Apps/ApplicationSuite/WebAPI/UsersManagement/v1/users',
    '/fw/Apps/ApplicationSuite/WebAPI/Users',
    '/fw/Apps/StonevoiceUS/WebAPI/Users',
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
  const serverTz = getPanelServerTimeZoneInfo(d.getTime());
  const zp = getZonedDateParts(d.getTime(), serverTz.timeZone, serverTz.utcOffsetMinutes);
  const y = zp?.year ?? d.getFullYear();
  const m = String(zp?.month ?? d.getMonth() + 1).padStart(2, '0');
  const day = String(zp?.day ?? d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateYmdHms(d: Date): string {
  const serverTz = getPanelServerTimeZoneInfo(d.getTime());
  const zp = getZonedDateParts(d.getTime(), serverTz.timeZone, serverTz.utcOffsetMinutes);
  const hh = String(zp?.hour ?? d.getHours()).padStart(2, '0');
  const mm = String(zp?.minute ?? d.getMinutes()).padStart(2, '0');
  const ss = String(zp?.second ?? d.getSeconds()).padStart(2, '0');
  return `${formatDateYmd(d)} ${hh}:${mm}:${ss}`;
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

// ============================================================================
// Live ASP.NET ASMX WSDL Introspection & Adaptive SOAP 1.1 / 1.2 Engine
// ============================================================================

interface WsdlParamField {
  name: string;
  type: string;
  minOccurs: number;
  maxOccurs: string;
  nillable: boolean;
}

interface WsdlOperationSchema {
  name: string;
  soapAction: string;
  params: WsdlParamField[];
  headerName?: string;
  headerParams?: WsdlParamField[];
}

interface ParsedAsmxWsdl {
  targetNamespace: string;
  operations: Map<string, WsdlOperationSchema>;
  enums: Map<string, string[]>;
  complexTypes: Map<string, WsdlParamField[]>;
}

const WSDL_SCHEMA_CACHE = new Map<string, { schema: ParsedAsmxWsdl; fetchedAtMs: number }>();
const WSDL_SCHEMA_TTL_MS = 300_000;

function extractWsdlSequenceFields(sequenceXml: string): WsdlParamField[] {
  const fields: WsdlParamField[] = [];
  const elRegex = /<(?:\w+:)?element\b([^>]*)\/?>/gi;
  let m: RegExpExecArray | null;
  while ((m = elRegex.exec(sequenceXml)) !== null) {
    const attrs = m[1] || '';
    const nameMatch = attrs.match(/\bname=["']([^"']+)["']/i);
    if (!nameMatch?.[1]) continue;
    const typeMatch = attrs.match(/\btype=["']([^"']+)["']/i);
    const minMatch = attrs.match(/\bminOccurs=["'](\d+)["']/i);
    const maxMatch = attrs.match(/\bmaxOccurs=["']([^"']+)["']/i);
    const nilMatch = attrs.match(/\bnillable=["'](true|1)["']/i);
    const rawType = (typeMatch?.[1] || 'string').split(':').pop() || 'string';
    fields.push({
      name: nameMatch[1].trim(),
      type: rawType.trim(),
      minOccurs: minMatch ? Number(minMatch[1]) : 1,
      maxOccurs: (maxMatch?.[1] || '1').trim(),
      nillable: Boolean(nilMatch),
    });
  }
  return fields;
}

function parseAsmxWsdl(wsdlText: string): ParsedAsmxWsdl | null {
  if (!wsdlText || !/<(?:\w+:)?definitions\b/i.test(wsdlText)) return null;

  const nsMatch =
    wsdlText.match(/<(?:\w+:)?schema\b[^>]*\btargetNamespace=["']([^"']+)["']/i) ||
    wsdlText.match(/<(?:\w+:)?definitions\b[^>]*\btargetNamespace=["']([^"']+)["']/i);
  const targetNamespace = (nsMatch?.[1] || 'http://tempuri.org/').trim();

  // 1. Parse simpleType enums (including <s:restriction> and <s:list> [Flags] enums)
  const enums = new Map<string, string[]>();
  const enumTypeRegex = /<(?:\w+:)?simpleType\b[^>]*\bname=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:\w+:)?simpleType>/gi;
  let enumMatch: RegExpExecArray | null;
  while ((enumMatch = enumTypeRegex.exec(wsdlText)) !== null) {
    const typeName = enumMatch[1].trim();
    const vals = Array.from(enumMatch[2].matchAll(/<(?:\w+:)?enumeration\b[^>]*\bvalue=["']([^"']+)["']/gi)).map(
      (v) => v[1].trim()
    );
    if (vals.length > 0) {
      enums.set(typeName.toLowerCase(), vals);
    }
  }

  // 2. Parse top-level named <s:complexType name="..."> (supports <sequence>, <all>, and <complexContent><extension base="...">)
  const complexTypes = new Map<string, WsdlParamField[]>();
  const complexTypeBase = new Map<string, string>();
  const ctRegex =
    /<(?:\w+:)?complexType\b[^>]*\bname=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:\w+:)?complexType>/gi;
  let ctMatch: RegExpExecArray | null;
  while ((ctMatch = ctRegex.exec(wsdlText)) !== null) {
    const ctName = ctMatch[1].trim().toLowerCase();
    const body = ctMatch[2] || '';
    const baseMatch = body.match(/<(?:\w+:)?extension\b[^>]*\bbase=["'](?:\w+:)?([^"']+)["']/i);
    if (baseMatch?.[1]) {
      complexTypeBase.set(ctName, baseMatch[1].trim().toLowerCase());
    }
    const seqMatch = body.match(/<(?:\w+:)?(?:sequence|all)\b[^>]*>([\s\S]*?)<\/(?:\w+:)?(?:sequence|all)>/i);
    complexTypes.set(ctName, seqMatch ? extractWsdlSequenceFields(seqMatch[1] || '') : []);
  }
  // Resolve inherited base complexType fields (child inherits base sequence fields first)
  for (const [ctName, baseName] of complexTypeBase.entries()) {
    const baseFields = complexTypes.get(baseName);
    const ownFields = complexTypes.get(ctName) || [];
    if (baseFields && baseFields.length > 0) {
      const seen = new Set(baseFields.map((f) => f.name.toLowerCase()));
      complexTypes.set(ctName, [
        ...baseFields,
        ...ownFields.filter((f) => !seen.has(f.name.toLowerCase())),
      ]);
    }
  }

  // 3. Parse top-level operation <s:element name="OpName"> schemas (including empty <s:complexType />)
  const elementParams = new Map<string, WsdlParamField[]>();
  const topElRegex =
    /<(?:\w+:)?element\b[^>]*\bname=["']([^"']+)["'][^>]*>\s*<(?:\w+:)?complexType\b[^>]*>(?:\s*<(?:\w+:)?(?:sequence|all)\b[^>]*>([\s\S]*?)<\/(?:\w+:)?(?:sequence|all)>)?\s*<\/(?:\w+:)?complexType>\s*<\/(?:\w+:)?element>/gi;
  let topElMatch: RegExpExecArray | null;
  while ((topElMatch = topElRegex.exec(wsdlText)) !== null) {
    const elName = topElMatch[1].trim();
    const fields = topElMatch[2] ? extractWsdlSequenceFields(topElMatch[2]) : [];
    if (elName && !/Response$/i.test(elName)) {
      elementParams.set(elName.toLowerCase(), fields);
    }
  }

  // Also capture self-closing empty complexType: <s:element name="Op"><s:complexType /></s:element>
  const emptyElRegex =
    /<(?:\w+:)?element\b[^>]*\bname=["']([^"']+)["'][^>]*>\s*<(?:\w+:)?complexType\b[^>]*\/>\s*<\/(?:\w+:)?element>/gi;
  let emptyElMatch: RegExpExecArray | null;
  while ((emptyElMatch = emptyElRegex.exec(wsdlText)) !== null) {
    const elName = emptyElMatch[1].trim();
    if (elName && !/Response$/i.test(elName) && !elementParams.has(elName.toLowerCase())) {
      elementParams.set(elName.toLowerCase(), []);
    }
  }

  // Bind typed elements (e.g. <s:element name="AuthHeader" type="tns:AuthHeader" />)
  const refElRegex = /<(?:\w+:)?element\b[^>]*\bname=["']([^"']+)["'][^>]*\btype=["'](?:\w+:)?([^"']+)["'][^>]*\/?>/gi;
  let refMatch: RegExpExecArray | null;
  while ((refMatch = refElRegex.exec(wsdlText)) !== null) {
    const nameLower = refMatch[1].trim().toLowerCase();
    const typeFields = complexTypes.get(refMatch[2].trim().toLowerCase());
    if (typeFields && !elementParams.has(nameLower)) {
      elementParams.set(nameLower, typeFields);
    }
  }

  // 4. Parse <wsdl:binding> operations for exact soapAction & optional soap:header
  const operations = new Map<string, WsdlOperationSchema>();
  const bindingOpRegex =
    /<(?:\w+:)?operation\b[^>]*\bname=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:\w+:)?operation>/gi;
  let opMatch: RegExpExecArray | null;
  while ((opMatch = bindingOpRegex.exec(wsdlText)) !== null) {
    const opName = opMatch[1].trim();
    const inner = opMatch[2] || '';
    const actionMatch = inner.match(/<(?:\w+:)?operation\b[^>]*\bsoapAction=["']([^"']*)["']/i);
    if (!actionMatch) continue; // Skip portType entries that lack soapAction
    const soapAction = actionMatch[1] || `${targetNamespace.replace(/\/+$/, '')}/${opName}`;

    const headerMatch = inner.match(/<(?:\w+:)?header\b[^>]*\bpart=["']([^"']+)["']/i);
    const headerName = headerMatch?.[1]?.trim();
    const headerParams = headerName
      ? elementParams.get(headerName.toLowerCase()) || complexTypes.get(headerName.toLowerCase())
      : undefined;
    const params = elementParams.get(opName.toLowerCase()) || [];

    if (!operations.has(opName.toLowerCase())) {
      operations.set(opName.toLowerCase(), {
        name: opName,
        soapAction,
        params,
        ...(headerName ? { headerName, headerParams } : {}),
      });
    }
  }

  return { targetNamespace, operations, enums, complexTypes };
}

function chooseEnumValueForWindow(enumValues: string[], fromDate: Date, toDate: Date, preferCustom?: boolean): string {
  if (preferCustom) {
    const customHit = enumValues.find((v) =>
      /(?:custom|fixed|free|between|userdefined|manual|bydate|customperiod|fixedperiod|dates|interval|range)/i.test(v)
    );
    if (customHit) return customHit;
  }
  const days = Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / 86400000));
  const nowMs = Date.now();
  const serverTz = getPanelServerTimeZoneInfo(nowMs);
  const nowParts = getZonedDateParts(nowMs, serverTz.timeZone, serverTz.utcOffsetMinutes);
  const todayStartMs = nowParts
    ? zonedWallClockToUtcMs(
        nowParts.year,
        nowParts.month,
        nowParts.day,
        0,
        0,
        0,
        0,
        serverTz.timeZone,
        serverTz.utcOffsetMinutes
      )
    : new Date(new Date(nowMs).getFullYear(), new Date(nowMs).getMonth(), new Date(nowMs).getDate(), 0, 0, 0, 0).getTime();
  const isPastSingleDay = days <= 1 && toDate.getTime() < todayStartMs;
  const candidates: RegExp[] =
    isPastSingleDay
      ? [/yesterday/i, /last7|lastweek|currentweek|thisweek/i, /currentmonth|thismonth/i, /all/i]
      : days <= 1
      ? [/today/i, /last24/i, /currentweek|thisweek/i, /currentmonth|thismonth/i, /yesterday/i, /all/i]
      : days <= 7
      ? [/last7|lastweek|currentweek|thisweek/i, /last30|currentmonth|thismonth/i, /lastmonth/i, /all|custom/i]
      : days <= 31
      ? [/last30|currentmonth|thismonth/i, /lastmonth/i, /last90|lastquarter|currentyear|thisyear/i, /all|custom/i]
      : [/last180|last90|currentyear|thisyear|all/i, /lastquarter|last30|currentmonth|thismonth/i, /lastmonth|lastyear/i];

  for (const re of candidates) {
    const hit = enumValues.find((v) => re.test(v));
    if (hit) return hit;
  }
  // Never fall back to Today for multi-day or past-day windows if a broader enum value exists
  if (days > 1 || isPastSingleDay) {
    const nonToday = enumValues.find((v) => !/today|last24/i.test(v));
    if (nonToday) return nonToday;
  }
  return enumValues[0] || '';
}

function chooseEnumValueForField(
  fieldName: string,
  fieldType: string,
  enumValues: string[],
  fromDate: Date,
  toDate: Date,
  preferCustom?: boolean
): string {
  if (enumValues.length === 0) return '';
  const n = fieldName.toLowerCase();
  const t = fieldType.toLowerCase();
  const looksLikePeriodEnum =
    Boolean(preferCustom) ||
    /(?:period|time|range|window|date|interval)/i.test(n) ||
    /(?:period|time|range|window|date|interval)/i.test(t) ||
    enumValues.some((v) => /today|last7|last30|thismonth|currentmonth|customperiod/i.test(v));
  if (looksLikePeriodEnum) {
    return chooseEnumValueForWindow(enumValues, fromDate, toDate, preferCustom);
  }
  if (/group/i.test(n)) {
    const preferred = [
      /^user(?:name)?$/i,
      /user|operator|caller|extension/i,
      /department|dept|group/i,
    ];
    for (const re of preferred) {
      const hit = enumValues.find((v) => re.test(v));
      if (hit) return hit;
    }
    return enumValues[0];
  }
  if (/order|sort|dir/i.test(n)) {
    const hit = enumValues.find((v) => /desc|date|start|time/i.test(v));
    if (hit) return hit;
    return enumValues[0];
  }
  if (/oper|cond|comp|match/i.test(n)) {
    const hit = enumValues.find((v) => /none|all|any|like|contain|equal|not/i.test(v));
    if (hit) return hit;
    return enumValues[0];
  }
  if (/calltype|type|direction|scope|status/i.test(n)) {
    const hit = enumValues.find((v) => /^all$|any|both|none/i.test(v));
    if (hit) return hit;
    return enumValues[0];
  }
  return enumValues[0];
}

function formatDateIsoCompact(d: Date): string {
  const serverTz = getPanelServerTimeZoneInfo(d.getTime());
  const zp = getZonedDateParts(d.getTime(), serverTz.timeZone, serverTz.utcOffsetMinutes);
  const hh = String(zp?.hour ?? d.getHours()).padStart(2, '0');
  const mm = String(zp?.minute ?? d.getMinutes()).padStart(2, '0');
  const ss = String(zp?.second ?? d.getSeconds()).padStart(2, '0');
  return `${formatDateYmd(d)}T${hh}:${mm}:${ss}`;
}

const XSD_NUMERIC_TYPES = new Set([
  'int',
  'integer',
  'long',
  'short',
  'byte',
  'unsignedint',
  'unsignedshort',
  'unsignedlong',
  'unsignedbyte',
  'double',
  'float',
  'decimal',
]);

function resolveWsdlPrimitiveValue(params: {
  field: WsdlParamField;
  schema: ParsedAsmxWsdl;
  username: string;
  password: string;
  fromDate: Date;
  toDate: Date;
  conditionStr: string;
  groupByStr?: string;
  pageNumber?: number;
  pageSize?: number;
  preferCustomPeriodEnum?: boolean;
  dateParamOrdinal: { count: number };
}): string {
  const n = params.field.name.toLowerCase();
  const t = params.field.type.toLowerCase();

  // 1. STRICT TYPE-FIRST: WSDL Enum ALWAYS wins (prevents e.g. TimePeriodCondition from matching /cond/i!)
  const enumList = params.schema.enums.get(t);
  if (enumList && enumList.length > 0) {
    return chooseEnumValueForField(
      params.field.name,
      params.field.type,
      enumList,
      params.fromDate,
      params.toDate,
      params.preferCustomPeriodEnum
    );
  }

  // 2. STRICT TYPE-FIRST: XSD Boolean ALWAYS returns true/false
  if (t === 'boolean') {
    if (/only|exclude|hide|desc/i.test(n)) return 'false';
    if (/(?:getallfields|allfields|includeall|allcolumns|include|all|internal|external|answered|missed|inbound|outbound|incoming|outgoing)/i.test(n)) {
      return 'true';
    }
    return 'false';
  }

  // 3. STRICT TYPE-FIRST: XSD dateTime / date ALWAYS returns valid ISO-8601 (NEVER empty string!)
  if (t === 'datetime' || t === 'date') {
    const isStart = /(?:start|from|begin|inizio|dal|min|first|1$)/i.test(n);
    const isEnd = /(?:end|to|finish|fine|al$|max|last|2$)/i.test(n);
    let chosenDate: Date;
    if (isStart && !isEnd) {
      chosenDate = params.fromDate;
    } else if (isEnd && !isStart) {
      chosenDate = params.toDate;
    } else {
      chosenDate = params.dateParamOrdinal.count === 0 ? params.fromDate : params.toDate;
    }
    params.dateParamOrdinal.count += 1;
    return t === 'date' ? formatDateYmd(chosenDate) : formatDateIsoCompact(chosenDate);
  }

  // 4. STRICT TYPE-FIRST: XSD Numeric ALWAYS returns a valid number (NEVER username or empty string!)
  if (XSD_NUMERIC_TYPES.has(t)) {
    if (/maxtop|maxrows|maxrecords|toprows/i.test(n)) {
      return '10000';
    }
    if (/pagesize|rowsperpage|recordsperpage|recordperpage|itemsperpage|limit|top|rows|count|size/i.test(n)) {
      return String(params.pageSize ?? 500);
    }
    if (/pagenum|pagenumber|pageindex|startpage|currpage|^page$|^ipage$/i.test(n)) {
      return String(params.pageNumber ?? 1);
    }
    if (/startrow|firstrecord|offset|skip/i.test(n)) {
      return String(((params.pageNumber ?? 1) - 1) * (params.pageSize ?? 500));
    }
    if (/days|period/i.test(n)) {
      return String(Math.max(1, Math.round((params.toDate.getTime() - params.fromDate.getTime()) / 86_400_000)));
    }
    return '0';
  }

  // 5. XSD String (or untyped primitive string)
  if (/(?:user(?:name)?|login|admin(?:user)?|uid|suser)/i.test(n) && !/group|filter|field/i.test(n)) {
    return params.username;
  }
  if (/(?:password|pass|pwd|spass|token)/i.test(n)) {
    return params.password;
  }
  if (/(?:groupby|groupfield|groupcolumn|group1)/i.test(n)) {
    return params.groupByStr ?? 'UserName';
  }
  if (/(?:conditionfield|condfield|conditionoperator|condoperator|conditionvalue|condvalue|fieldvalue|operator)/i.test(n)) {
    return '';
  }
  if (/(?:cond|where|filter)/i.test(n)) {
    return params.conditionStr;
  }
  if (/(?:getallfields|allfields|includeall|allcolumns)/i.test(n)) {
    return 'true';
  }
  if (/(?:start|from|begin|inizio)/i.test(n)) {
    return formatDateYmdHms(params.fromDate);
  }
  if (/(?:end|to|finish|fine)/i.test(n)) {
    return formatDateYmdHms(params.toDate);
  }
  if (/(?:period|range|timeframe|interval)/i.test(n)) {
    return chooseEnumValueForWindow(
      ['Last30Days', 'ThisMonth', 'LastMonth', 'LastWeek', 'CurrentMonth', 'Today'],
      params.fromDate,
      params.toDate
    );
  }
  return '';
}

function buildWsdlElementXml(params: {
  field: WsdlParamField;
  schema: ParsedAsmxWsdl;
  username: string;
  password: string;
  fromDate: Date;
  toDate: Date;
  conditionStr: string;
  groupByStr?: string;
  pageNumber?: number;
  pageSize?: number;
  preferCustomPeriodEnum?: boolean;
  dateParamOrdinal: { count: number };
  indent: string;
  depth: number;
}): string {
  const tLower = params.field.type.toLowerCase();
  const ctFields = params.schema.complexTypes.get(tLower);
  const isArrayType = /^arrayof/i.test(params.field.type) || params.field.maxOccurs === 'unbounded';

  // ComplexType or ArrayOf* parameter: NEVER omit top-level parameters!
  // ASP.NET emits minOccurs="0" for ALL C# reference types, yet methods like WsGetCallListPaged (BluesPeriod)
  // throw ArgumentNullException and WsGetCallListPeriodByConditions (ArrayOfCondition) throw NullReferenceException
  // if the element is omitted (deserialized as null instead of an object / empty array).
  if (ctFields !== undefined || isArrayType) {
    if (isArrayType) {
      // Emit empty non-null array <conditions /> so ASP.NET deserializes Condition[0] instead of null
      return `${params.indent}<${params.field.name} />`;
    }
    if (!ctFields || ctFields.length === 0 || params.depth >= 3) {
      return `${params.indent}<${params.field.name} />`;
    }
    // Check if this complexType (e.g. BluesPeriod) contains explicit dateTime/date fields alongside a PeriodType enum
    const hasDateChild = ctFields.some((c) => {
      const ct = c.type.toLowerCase();
      return ct === 'datetime' || ct === 'date';
    });
    const localDateOrdinal = { count: 0 };
    const children = ctFields
      .map((child) =>
        buildWsdlElementXml({
          ...params,
          field: child,
          preferCustomPeriodEnum: hasDateChild,
          dateParamOrdinal: localDateOrdinal,
          indent: `${params.indent}  `,
          depth: params.depth + 1,
        })
      )
      .filter(Boolean)
      .join('\n');
    return children
      ? `${params.indent}<${params.field.name}>\n${children}\n${params.indent}</${params.field.name}>`
      : `${params.indent}<${params.field.name} />`;
  }

  const val = resolveWsdlPrimitiveValue(params);
  return `${params.indent}<${params.field.name}>${escapeXmlValue(val)}</${params.field.name}>`;
}

function buildDynamicSoapEnvelopeFromWsdl(params: {
  schema: ParsedAsmxWsdl;
  op: WsdlOperationSchema;
  soapVersion: '1.1' | '1.2';
  username: string;
  password: string;
  fromDate: Date;
  toDate: Date;
  conditionStr: string;
  groupByStr?: string;
  pageNumber?: number;
  pageSize?: number;
}): string {
  const nsSoap =
    params.soapVersion === '1.2'
      ? 'http://www.w3.org/2003/05/soap-envelope'
      : 'http://schemas.xmlsoap.org/soap/envelope/';
  const targetNs = escapeXmlValue(params.schema.targetNamespace || 'http://tempuri.org/');
  const dateParamOrdinal = { count: 0 };

  let headerXml = '';
  if (params.op.headerName && params.op.headerParams && params.op.headerParams.length > 0) {
    const headerFields = params.op.headerParams
      .map((hf) =>
        buildWsdlElementXml({
          field: hf,
          schema: params.schema,
          username: params.username,
          password: params.password,
          fromDate: params.fromDate,
          toDate: params.toDate,
          conditionStr: params.conditionStr,
          groupByStr: params.groupByStr,
          pageNumber: params.pageNumber,
          pageSize: params.pageSize,
          dateParamOrdinal: { count: 0 },
          indent: '      ',
          depth: 0,
        })
      )
      .filter(Boolean)
      .join('\n');
    headerXml = `  <soap:Header>\n    <${params.op.headerName} xmlns="${targetNs}">\n${headerFields}\n    </${params.op.headerName}>\n  </soap:Header>\n`;
  }

  const bodyFields = params.op.params
    .map((f) =>
      buildWsdlElementXml({
        field: f,
        schema: params.schema,
        username: params.username,
        password: params.password,
        fromDate: params.fromDate,
        toDate: params.toDate,
        conditionStr: params.conditionStr,
        groupByStr: params.groupByStr,
        pageNumber: params.pageNumber,
        pageSize: params.pageSize,
        dateParamOrdinal,
        indent: '      ',
        depth: 0,
      })
    )
    .filter(Boolean)
    .join('\n');

  return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="${nsSoap}">
${headerXml}  <soap:Body>
    <${params.op.name} xmlns="${targetNs}">
${bodyFields}
    </${params.op.name}>
  </soap:Body>
</soap:Envelope>`;
}

function buildFallbackSoapEnvelope(params: {
  operation: string;
  soapVersion: '1.1' | '1.2';
  username: string;
  password: string;
  fromDate: Date;
  toDate: Date;
  conditionStr: string;
  prefixHungarian?: boolean;
}): string {
  const nsSoap =
    params.soapVersion === '1.2'
      ? 'http://www.w3.org/2003/05/soap-envelope'
      : 'http://schemas.xmlsoap.org/soap/envelope/';
  const uTag = params.prefixHungarian ? 'sUserName' : 'UserName';
  const pTag = params.prefixHungarian ? 'sPassword' : 'Password';
  const cTag = params.prefixHungarian ? 'sCondition' : 'Condition';
  const userEsc = escapeXmlValue(params.username);
  const passEsc = escapeXmlValue(params.password);
  const condEsc = escapeXmlValue(params.conditionStr);
  const fromStr = escapeXmlValue(formatDateYmdHms(params.fromDate));
  const toStr = escapeXmlValue(formatDateYmdHms(params.toDate));

  let inner = '';
  if (/ByCondition/i.test(params.operation)) {
    inner = `      <${uTag}>${userEsc}</${uTag}>
      <${pTag}>${passEsc}</${pTag}>
      <${cTag}>${condEsc}</${cTag}>`;
    if (/CallList/i.test(params.operation)) {
      inner += `\n      <GetAllFields>true</GetAllFields>`;
    }
  } else if (/CallList/i.test(params.operation)) {
    inner = `      <${uTag}>${userEsc}</${uTag}>
      <${pTag}>${passEsc}</${pTag}>
      <StartDate>${fromStr}</StartDate>
      <EndDate>${toStr}</EndDate>
      <GetAllFields>true</GetAllFields>`;
  } else {
    inner = `      <${uTag}>${userEsc}</${uTag}>
      <${pTag}>${passEsc}</${pTag}>`;
  }

  return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="${nsSoap}">
  <soap:Body>
    <${params.operation} xmlns="http://tempuri.org/">
${inner}
    </${params.operation}>
  </soap:Body>
</soap:Envelope>`;
}

function detectWindowsNtlmChallenge(headers: Record<string, string | string[] | undefined> | undefined): string {
  if (!headers) return '';
  const raw = headers['www-authenticate'];
  const text = Array.isArray(raw) ? raw.join(', ') : String(raw || '');
  if (/ntlm|negotiate/i.test(text) && !/\bbasic\b/i.test(text)) {
    return text.trim();
  }
  return '';
}

async function fetchAndParseAsmxWsdl(
  connector: ExternalApiIntegrationRecord,
  asmxPath: string,
  diagnostics: ImagicleEndpointDiagnostic[]
): Promise<{
  schema: ParsedAsmxWsdl | null;
  authRejected: boolean;
  authCode: number | null;
  ntlmChallenge: string;
}> {
  const cacheKey = `${connector.id}::${asmxPath.toLowerCase()}`;
  const cached = WSDL_SCHEMA_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAtMs < WSDL_SCHEMA_TTL_MS) {
    return { schema: cached.schema, authRejected: false, authCode: null, ntlmChallenge: '' };
  }

  try {
    const wsdlPath = `${asmxPath}?WSDL`;
    const res = await invokeImagicleSoapEndpoint({
      connectorId: connector.id,
      relativePath: wsdlPath,
      method: 'GET',
      timeoutMs: Math.min(connector.timeoutMs || 15000, 12000),
    });

    const ntlmChallenge = detectWindowsNtlmChallenge(res.headers);
    if (res.httpCode === 401 || res.httpCode === 403) {
      diagnostics.push({
        category: 'cdr_soap',
        endpoint: wsdlPath,
        ok: false,
        httpCode: res.httpCode,
        latencyMs: res.latencyMs,
        recordCount: 0,
        error: ntlmChallenge
          ? `HTTP ${res.httpCode} (IIS Windows Auth: ${ntlmChallenge}; enable Basic Auth on IIS for /fwbib)`
          : `HTTP ${res.httpCode}`,
      });
      return { schema: null, authRejected: true, authCode: res.httpCode, ntlmChallenge };
    }

    const parsed = res.ok ? parseAsmxWsdl(res.rawText) : null;
    const opsCount = parsed ? parsed.operations.size : 0;
    diagnostics.push({
      category: 'cdr_soap',
      endpoint: wsdlPath,
      ok: Boolean(parsed),
      httpCode: res.httpCode,
      latencyMs: res.latencyMs,
      recordCount: opsCount,
      ...(parsed ? {} : { error: res.ok ? 'Non-WSDL response' : `HTTP ${res.httpCode}` }),
    });

    if (parsed) {
      WSDL_SCHEMA_CACHE.set(cacheKey, { schema: parsed, fetchedAtMs: Date.now() });
    }
    return { schema: parsed, authRejected: false, authCode: null, ntlmChallenge: '' };
  } catch (err: any) {
    diagnostics.push({
      category: 'cdr_soap',
      endpoint: `${asmxPath}?WSDL`,
      ok: false,
      httpCode: null,
      latencyMs: 0,
      recordCount: 0,
      error: String(err?.message || 'WSDL fetch error'),
    });
    return { schema: null, authRejected: false, authCode: null, ntlmChallenge: '' };
  }
}

interface SoapExecutionOutcome {
  ok: boolean;
  operation: string;
  asmxPath: string;
  rows: Array<Record<string, string>>;
  authRejected: boolean;
  authCode: number | null;
  ntlmChallenge: string;
}

async function executeSoapOperationWithAdaptation(params: {
  connector: ExternalApiIntegrationRecord;
  asmxPath: string;
  opName: string;
  schema: ParsedAsmxWsdl | null;
  fromDate: Date;
  toDate: Date;
  conditions: string[];
  diagnostics: ImagicleEndpointDiagnostic[];
}): Promise<SoapExecutionOutcome> {
  const opSchema = params.schema?.operations.get(params.opName.toLowerCase()) || null;
  const soapAction =
    opSchema?.soapAction ||
    `${params.schema?.targetNamespace?.replace(/\/+$/, '') || 'http://tempuri.org'}/${params.opName}`;

  // Determine whether this operation actually accepts a free-text string condition parameter in its WSDL.
  // If not (e.g., it uses typed enums/complexTypes/dates), avoid wasting duplicate identical requests!
  const hasFreeTextConditionParam =
    !opSchema ||
    opSchema.params.some((f) => {
      const t = f.type.toLowerCase();
      const n = f.name.toLowerCase();
      const isEnumOrComplex =
        Boolean(params.schema?.enums.has(t)) ||
        Boolean(params.schema?.complexTypes.has(t)) ||
        XSD_NUMERIC_TYPES.has(t) ||
        t === 'boolean' ||
        t === 'datetime' ||
        t === 'date';
      return (
        !isEnumOrComplex &&
        /(?:cond|where|filter)/i.test(n) &&
        !/(?:conditionfield|condfield|conditionoperator|condoperator|conditionvalue|condvalue)/i.test(n)
      );
    });

  const effectiveConditions = hasFreeTextConditionParam ? params.conditions : [''];
  const isPagedOp = /paged/i.test(params.opName);
  const pageSize = 1000;
  const maxPages = isPagedOp ? 30 : 1;

  const hasExplicitDateParams =
    Boolean(
      opSchema?.params.some((f) => {
        const t = f.type.toLowerCase();
        return t === 'datetime' || t === 'date';
      })
    ) || /PeriodByConditions/i.test(params.opName);

  const paramSigSummary = opSchema
    ? opSchema.params.map((p) => `${p.name}:${p.type}`).join(', ').slice(0, 140)
    : '';

  const recordTags = [
    'Table',
    'Table1',
    'CallRecord',
    'CallDetail',
    'Call',
    'CallInfo',
    'Cdr',
    'Calls',
    'GroupQuery',
    'GroupQueryResult',
    'UserQuery',
    'QueryResult',
    'Stat',
    'Row',
    'Record',
    'item',
    'User',
    'UserData',
  ];

  // For explicit date-range ops (like WsGetCallListPeriodByConditions) over wide spans (> 14 days),
  // slice into chronological 14-day chunks so BB4 never truncates rows at its per-call row cap or times out.
  const windowDays = Math.max(1, (params.toDate.getTime() - params.fromDate.getTime()) / 86_400_000);
  if (!isPagedOp && hasExplicitDateParams && windowDays > 14 && /calllist/i.test(params.opName)) {
    const chunkMs = 14 * 86_400_000;
    const chunks: Array<{ from: Date; to: Date }> = [];
    let cursorEnd = params.toDate.getTime();
    const minStart = params.fromDate.getTime();
    while (cursorEnd > minStart && chunks.length < 16) {
      const cursorStart = Math.max(minStart, cursorEnd - chunkMs);
      chunks.push({ from: new Date(cursorStart), to: new Date(cursorEnd) });
      cursorEnd = cursorStart - 1000;
    }

    const mergedChunkRows: Array<Record<string, string>> = [];
    let anyChunkSucceeded = false;
    for (const chunk of chunks) {
      const subOutcome = await executeSoapOperationWithAdaptation({
        ...params,
        fromDate: chunk.from,
        toDate: chunk.to,
      });
      if (subOutcome.authRejected) return subOutcome;
      if (subOutcome.ok) {
        anyChunkSucceeded = true;
        if (subOutcome.rows.length > 0) {
          mergedChunkRows.push(...subOutcome.rows);
        }
      } else if (!anyChunkSucceeded && chunks.indexOf(chunk) === 0) {
        // First (most recent) chunk faulted/unsupported — abort chunking and let caller fall back to next op
        return subOutcome;
      }
      if (mergedChunkRows.length >= 40000) break;
    }
    if (mergedChunkRows.length > 0) {
      return {
        ok: true,
        operation: params.opName,
        asmxPath: params.asmxPath,
        rows: mergedChunkRows,
        authRejected: false,
        authCode: null,
        ntlmChallenge: '',
      };
    }
  }

  // For single unpaged period queries (<= 14 days) that still time out, fall back to two 7-day halves
  const dateWindows: Array<{ from: Date; to: Date; tag: string }> = [
    { from: params.fromDate, to: params.toDate, tag: '' },
  ];
  if (!isPagedOp && windowDays > 8 && windowDays <= 14) {
    dateWindows.push({
      from: new Date(params.toDate.getTime() - 7 * 86_400_000),
      to: params.toDate,
      tag: '7d-fallback',
    });
  }

  for (const winItem of dateWindows) {
    let timedOutThisWindow = false;

    for (const cond of effectiveConditions) {
      const envelopeVariants: Array<{ ver: '1.1' | '1.2'; hungarian: boolean }> = opSchema
        ? [{ ver: '1.1', hungarian: false }]
        : [
            { ver: '1.1', hungarian: false },
            { ver: '1.1', hungarian: true },
          ];

      for (let evIdx = 0; evIdx < envelopeVariants.length; evIdx++) {
        let variant = envelopeVariants[evIdx];
        let triedSoap12 = false;
        const collectedRows: Array<Record<string, string>> = [];

        for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
          let retryCurrentPage = true;
          let pageSucceeded = false;
          let pageRowsCount = 0;

          while (retryCurrentPage) {
            retryCurrentPage = false;
            try {
              const res = await invokeImagicleSoapEndpoint({
                connectorId: params.connector.id,
                relativePath: params.asmxPath,
                method: 'POST',
                soapVersion: variant.ver,
                soapAction,
                timeoutMs: Math.max(params.connector.timeoutMs || 20000, isPagedOp ? 25000 : 40000),
                buildSoapXml: ({ username, password, apiToken }) => {
                  const effPass = password || apiToken || '';
                  if (params.schema && opSchema) {
                    return buildDynamicSoapEnvelopeFromWsdl({
                      schema: params.schema,
                      op: opSchema,
                      soapVersion: variant.ver,
                      username,
                      password: effPass,
                      fromDate: winItem.from,
                      toDate: winItem.to,
                      conditionStr: cond,
                      pageNumber: pageNum,
                      pageSize,
                    });
                  }
                  return buildFallbackSoapEnvelope({
                    operation: params.opName,
                    soapVersion: variant.ver,
                    username,
                    password: effPass,
                    fromDate: winItem.from,
                    toDate: winItem.to,
                    conditionStr: cond,
                    prefixHungarian: variant.hungarian,
                  });
                },
              });

              const ntlmChallenge = detectWindowsNtlmChallenge(res.headers);
              if (res.httpCode === 401 || res.httpCode === 403) {
                params.diagnostics.push({
                  category: 'cdr_soap',
                  endpoint: `${params.asmxPath} [${params.opName}]`,
                  ok: false,
                  httpCode: res.httpCode,
                  latencyMs: res.latencyMs,
                  recordCount: 0,
                  error: ntlmChallenge
                    ? `HTTP ${res.httpCode} (IIS NTLM/Negotiate only — enable Basic Auth on IIS)`
                    : `HTTP ${res.httpCode}`,
                });
                return {
                  ok: false,
                  operation: params.opName,
                  asmxPath: params.asmxPath,
                  rows: [],
                  authRejected: true,
                  authCode: res.httpCode,
                  ntlmChallenge,
                };
              }

              // Adaptive SOAP 1.1 -> SOAP 1.2 retry on protocol mismatch
              const needsSoap12 =
                !triedSoap12 &&
                variant.ver === '1.1' &&
                (res.httpCode === 415 || /Possible SOAP version mismatch|Unsupported Media Type/i.test(res.rawText || ''));
              if (needsSoap12) {
                triedSoap12 = true;
                variant = { ...variant, ver: '1.2' };
                retryCurrentPage = true;
                continue;
              }

              const hasFault = /<\s*(?:\w+:)?Fault\b/i.test(res.rawText || '');
              if (!res.ok || hasFault) {
                const rawFault =
                  res.rawText
                    .match(/<(?:faultstring|Reason|Text)[^>]*>([\s\S]*?)<\/(?:faultstring|Reason|Text)>/i)?.[1]
                    ?.replace(/<[^>]+>/g, '')
                    .trim() || `HTTP ${res.httpCode}`;
                const faultMsg = decodeXmlEntities(rawFault).replace(/\s+/g, ' ').trim();
                const fullDiag = paramSigSummary
                  ? `${faultMsg.slice(0, 320)} [WSDL: ${paramSigSummary}]`
                  : faultMsg.slice(0, 420);
                params.diagnostics.push({
                  category: 'cdr_soap',
                  endpoint: `${params.asmxPath} [${params.opName}${cond ? ` (${cond.slice(0, 28)})` : ''}${isPagedOp ? ` p${pageNum}` : ''}]`,
                  ok: false,
                  httpCode: res.httpCode,
                  latencyMs: res.latencyMs,
                  recordCount: 0,
                  error: fullDiag,
                });
                if (
                  res.httpCode === 404 ||
                  /Server did not recognize the value of HTTP Header SOAPAction/i.test(faultMsg)
                ) {
                  return {
                    ok: false,
                    operation: params.opName,
                    asmxPath: params.asmxPath,
                    rows: collectedRows,
                    authRejected: false,
                    authCode: null,
                    ntlmChallenge: '',
                  };
                }
                break;
              }

              const rows = parseXmlRecordNodes(res.rawText, recordTags);
              pageRowsCount = rows.length;
              pageSucceeded = true;
              if (rows.length > 0) {
                collectedRows.push(...rows);
              }

              params.diagnostics.push({
                category: 'cdr_soap',
                endpoint: `${params.asmxPath} [${params.opName}${cond ? ` (${cond.slice(0, 28)})` : ''}${winItem.tag ? ` ${winItem.tag}` : ''}${isPagedOp ? ` p${pageNum}` : ''}]`,
                ok: true,
                httpCode: res.httpCode,
                latencyMs: res.latencyMs,
                recordCount: rows.length,
              });
            } catch (err: any) {
              const errMsg = String(err?.message || 'SOAP connection error');
              if (/timed out/i.test(errMsg)) {
                timedOutThisWindow = true;
              }
              params.diagnostics.push({
                category: 'cdr_soap',
                endpoint: `${params.asmxPath} [${params.opName}${winItem.tag ? ` ${winItem.tag}` : ''}${isPagedOp ? ` p${pageNum}` : ''}]`,
                ok: false,
                httpCode: null,
                latencyMs: 0,
                recordCount: 0,
                error: errMsg,
              });
            }
          }

          if (!pageSucceeded || !isPagedOp || pageRowsCount < pageSize || collectedRows.length >= 30000) {
            break;
          }
        }

        if (collectedRows.length > 0) {
          return {
            ok: true,
            operation: params.opName,
            asmxPath: params.asmxPath,
            rows: collectedRows,
            authRejected: false,
            authCode: null,
            ntlmChallenge: '',
          };
        }
        if (timedOutThisWindow) break;
      }

      if (timedOutThisWindow) break;
    }

    // Only try narrower 7d fallback window if the wider window actually timed out
    if (!timedOutThisWindow) {
      break;
    }
  }

  return {
    ok: false,
    operation: params.opName,
    asmxPath: params.asmxPath,
    rows: [],
    authRejected: false,
    authCode: null,
    ntlmChallenge: '',
  };
}

async function fetchUsersViaSoap(
  connector: ExternalApiIntegrationRecord,
  asmxPaths: string[],
  diagnostics: ImagicleEndpointDiagnostic[]
): Promise<ImagicleDirectoryUser[]> {
  const fromDate = new Date(Date.now() - 30 * 86400 * 1000);
  const toDate = new Date();
  const seenPaths = new Set<string>();
  for (const rawPath of asmxPaths) {
    const asmxPath = rawPath.trim();
    if (!asmxPath || seenPaths.has(asmxPath.toLowerCase())) continue;
    seenPaths.add(asmxPath.toLowerCase());

    const wsdlInfo = await fetchAndParseAsmxWsdl(connector, asmxPath, diagnostics);
    if (wsdlInfo.authRejected) return [];

    // If WSDL succeeded and lists operations, ONLY probe user ops that actually exist in the WSDL.
    // Do NOT probe unrelated secondary ASMX paths once we found the real WSDL!
    if (wsdlInfo.schema && wsdlInfo.schema.operations.size > 0) {
      const candidateOps = Array.from(wsdlInfo.schema.operations.values())
        .map((o) => o.name)
        .filter((name) => /get.*user|userslist|userquery/i.test(name));
      for (const opName of candidateOps) {
        const outcome = await executeSoapOperationWithAdaptation({
          connector,
          asmxPath,
          opName,
          schema: wsdlInfo.schema,
          fromDate,
          toDate,
          conditions: ['', '1=1'],
          diagnostics,
        });
        if (outcome.rows.length > 0) {
          const users: ImagicleDirectoryUser[] = [];
          for (const r of outcome.rows) {
            const norm = normalizeUserRecord(r);
            if (norm) users.push(norm);
          }
          if (users.length > 0) return users;
        }
        if (outcome.authRejected) return [];
      }
      return [];
    }
  }
  return [];
}

async function fetchCdrViaSoap(
  connector: ExternalApiIntegrationRecord,
  fromDate: Date,
  toDate: Date,
  diagnostics: ImagicleEndpointDiagnostic[],
  endpointOverride?: string
): Promise<{
  ok: boolean;
  sourceLabel: string;
  authRejected: boolean;
  authCode: number | null;
  ntlmChallenge: string;
  rawRows: any[];
  summaryRows: any[];
  summarySourceLabel: string;
}> {
  const urlCtx = extractImagicleUrlContext(connector.baseUrl, connector.healthPath, endpointOverride);
  const rawAsmxPaths = [
    ...(urlCtx.explicitAsmxPath ? [urlCtx.explicitAsmxPath] : []),
    '/fwbib/WsPublicServices.asmx',
    '/fw/Apps/BillyBlue/WsPublicServices.asmx',
    '/WsPublicServices.asmx',
  ];
  const asmxPaths: string[] = [];
  const seenAsmx = new Set<string>();
  for (const p of rawAsmxPaths) {
    const clean = p.trim();
    if (!clean || seenAsmx.has(clean.toLowerCase())) continue;
    seenAsmx.add(clean.toLowerCase());
    asmxPaths.push(clean);
  }

  // Optional custom SQL condition from connector tag: `condition:...`
  const tagCondition = (connector.tags || [])
    .map((t) => t.match(/^condition\s*:\s*(.+)$/i)?.[1]?.trim())
    .find(Boolean);

  const dateCondPrimary = `StartTime >= '${formatDateYmdHms(fromDate)}' AND StartTime <= '${formatDateYmdHms(toDate)}'`;
  const callListConditions = [
    ...(tagCondition ? [tagCondition] : []),
    dateCondPrimary,
    '',
    '1=1',
  ];
  const queryConditions = [
    ...(tagCondition ? [tagCondition] : []),
    '',
    '1=1',
    dateCondPrimary,
  ];

  let sawAuthError = false;
  let authCode: number | null = null;
  let ntlmChallenge = '';

  let bestCallRows: any[] = [];
  let bestCallLabel = '';
  let bestSummaryRows: any[] = [];
  let bestSummaryLabel = '';

  for (const asmxPath of asmxPaths) {
    const wsdlRes = await fetchAndParseAsmxWsdl(connector, asmxPath, diagnostics);
    if (wsdlRes.authRejected) {
      sawAuthError = true;
      authCode = wsdlRes.authCode;
      if (wsdlRes.ntlmChallenge) ntlmChallenge = wsdlRes.ntlmChallenge;
      break;
    }

    const schema = wsdlRes.schema;
    const discoveredNames = schema ? Array.from(schema.operations.values()).map((o) => o.name) : [];

    // Build prioritized list of Call List ops: prefer explicit dateTimeStart/dateTimeEnd
    // (WsGetCallListPeriodByConditions) first so 7d/30d/90d/180d/custom windows fetch exact history!
    const callOpsBase = [
      'WsGetCallListPeriodByConditions',
      'WsGetCallListPaged',
      'WsGetCallListPagedAdv',
      'WsGetCallListByConditions',
      'WsGetCallListByCondition',
      'WsGetCallList',
      'GetCallListByCondition',
      'GetCallList',
      'WsGetCalls',
    ];
    const summaryOpsBase = [
      ...(urlCtx.explicitSoapOp ? [urlCtx.explicitSoapOp] : []),
      'WsGetGroupQueryByCondition',
      'WsGetGroupQueryPeriodByConditions',
      'WsGetGroupQueryByConditions',
      'WsGetGroupQuery',
      'WsGetUserQueryByCondition',
      'WsGetUserQuery',
    ];

    const availableSet = new Set(discoveredNames.map((n) => n.toLowerCase()));
    const filterByWsdlIfKnown = (list: string[]) => {
      const deduped: string[] = [];
      const seen = new Set<string>();
      for (const item of list) {
        const clean = item.trim();
        if (!clean || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        if (availableSet.size === 0 || availableSet.has(clean.toLowerCase())) {
          // Use canonical case from WSDL if available
          const canonical = discoveredNames.find((d) => d.toLowerCase() === clean.toLowerCase()) || clean;
          deduped.push(canonical);
        }
      }
      return deduped;
    };

    const callOps = filterByWsdlIfKnown([
      ...callOpsBase,
      ...discoveredNames.filter((n) => /call/i.test(n) && !/group|user/i.test(n)),
    ]);
    const summaryOps = filterByWsdlIfKnown([
      ...summaryOpsBase,
      ...discoveredNames.filter((n) => /groupquery|userquery|trafficsummary|summary/i.test(n)),
    ]);

    // If the user explicitly configured a SOAP operation (?op=...) in API Integrations,
    // execute that exact configured SOAP method FIRST directly from the backend and return immediately when it yields data!
    if (urlCtx.explicitSoapOp) {
      const explicitOpName =
        discoveredNames.find((d) => d.toLowerCase() === urlCtx.explicitSoapOp!.toLowerCase()) ||
        urlCtx.explicitSoapOp;
      const explicitIsCallOp = /call/i.test(explicitOpName) && !/group|user/i.test(explicitOpName);
      const explicitConditions = /ByCondition/i.test(explicitOpName)
        ? explicitIsCallOp
          ? callListConditions
          : queryConditions
        : [''];
      const outcome = await executeSoapOperationWithAdaptation({
        connector,
        asmxPath,
        opName: explicitOpName,
        schema,
        fromDate,
        toDate,
        conditions: explicitConditions,
        diagnostics,
      });
      if (outcome.authRejected) {
        sawAuthError = true;
        authCode = outcome.authCode;
        if (outcome.ntlmChallenge) ntlmChallenge = outcome.ntlmChallenge;
        break;
      }
      if (outcome.rows.length > 0) {
        const directLabel = `Direct Backend SOAP (${asmxPath} -> ${outcome.operation})`;
        // Detect whether the explicit SOAP operation returned per-call rows (with StartTime / UTC_DT / DATE) or aggregated summary rows
        const hasCallTimestamps = outcome.rows.some((r) => {
          const ts = extractCallStartTimestampMs(r, { sourceKind: 'soap' });
          return Number.isFinite(ts) && ts > 946_684_800_000;
        });

        return {
          ok: true,
          sourceLabel: directLabel,
          authRejected: false,
          authCode: null,
          ntlmChallenge: '',
          rawRows: outcome.rows,
          summaryRows: hasCallTimestamps ? [] : outcome.rows,
          summarySourceLabel: hasCallTimestamps ? '' : directLabel,
        };
      }
    }

    // Try full per-call CDR operations when no explicit ?op= returned data (or bare ASMX URL was given).
    // When requesting a multi-day range (>= 3 days), verify that the returned rows actually span > 24h;
    // if an enum-based operation only returns Today's calls, keep it as fallback and probe explicit date-range ops!
    const requestedSpanDays = Math.max(1, (toDate.getTime() - fromDate.getTime()) / 86_400_000);
    let bestCallSpanMs = -1;

    const measureRowSpanMs = (rows: any[]): number => {
      let minTs = Infinity;
      let maxTs = -Infinity;
      for (const r of rows) {
        const ts = extractCallStartTimestampMs(r, { sourceKind: 'soap' });
        if (Number.isFinite(ts) && ts > 946_684_800_000) {
          if (ts < minTs) minTs = ts;
          if (ts > maxTs) maxTs = ts;
        }
      }
      return Number.isFinite(minTs) && Number.isFinite(maxTs) ? Math.max(0, maxTs - minTs) : 0;
    };

    for (const op of callOps) {
      if (urlCtx.explicitSoapOp && op.toLowerCase() === urlCtx.explicitSoapOp.toLowerCase()) continue;
      const outcome = await executeSoapOperationWithAdaptation({
        connector,
        asmxPath,
        opName: op,
        schema,
        fromDate,
        toDate,
        conditions: /ByCondition/i.test(op) ? callListConditions : [''],
        diagnostics,
      });
      if (outcome.authRejected) {
        sawAuthError = true;
        authCode = outcome.authCode;
        if (outcome.ntlmChallenge) ntlmChallenge = outcome.ntlmChallenge;
        break;
      }
      if (outcome.rows.length > 0) {
        const spanMs = measureRowSpanMs(outcome.rows);
        const isExplicitPeriodOp = /PeriodByConditions/i.test(op);
        if (
          bestCallRows.length === 0 ||
          spanMs > bestCallSpanMs + 12 * 3600_000 ||
          (Math.abs(spanMs - bestCallSpanMs) <= 12 * 3600_000 && outcome.rows.length > bestCallRows.length)
        ) {
          bestCallRows = outcome.rows;
          bestCallSpanMs = spanMs;
          bestCallLabel = `Direct Backend SOAP (${asmxPath} -> ${outcome.operation})`;
        }
        // Stop immediately if we got multi-day coverage (> 24h) or ran an explicit PeriodByConditions op or asked for <= 2 days
        if (isExplicitPeriodOp || requestedSpanDays <= 2 || spanMs >= 24 * 3600_000) {
          break;
        }
      }
    }

    if (sawAuthError) break;

    // If per-call CDR operations didn't yield rows, probe remaining Group/User Query operations
    if (bestCallRows.length === 0 && bestSummaryRows.length === 0) {
      for (const op of summaryOps) {
        if (urlCtx.explicitSoapOp && op.toLowerCase() === urlCtx.explicitSoapOp.toLowerCase()) continue;
        const outcome = await executeSoapOperationWithAdaptation({
          connector,
          asmxPath,
          opName: op,
          schema,
          fromDate,
          toDate,
          conditions: /ByCondition/i.test(op) ? queryConditions : [''],
          diagnostics,
        });
        if (outcome.authRejected) {
          sawAuthError = true;
          authCode = outcome.authCode;
          if (outcome.ntlmChallenge) ntlmChallenge = outcome.ntlmChallenge;
          break;
        }
        if (outcome.rows.length > 0) {
          bestSummaryRows = outcome.rows;
          bestSummaryLabel = `Direct Backend SOAP (${asmxPath} -> ${outcome.operation})`;
          break;
        }
      }
    }

    if (bestCallRows.length > 0 || bestSummaryRows.length > 0) {
      return {
        ok: true,
        sourceLabel: bestCallLabel || bestSummaryLabel,
        authRejected: false,
        authCode: null,
        ntlmChallenge: '',
        rawRows: bestCallRows.length > 0 ? bestCallRows : bestSummaryRows,
        summaryRows: bestSummaryRows,
        summarySourceLabel: bestSummaryLabel,
      };
    }

    // If WSDL succeeded on this asmxPath and returned 0 records across valid ops, don't wait probing non-existent paths
    if (schema && schema.operations.size > 0) {
      break;
    }
  }

  return {
    ok: false,
    sourceLabel: '',
    authRejected: sawAuthError,
    authCode,
    ntlmChallenge,
    rawRows: [],
    summaryRows: [],
    summarySourceLabel: '',
  };
}

// ============================================================================
// Call Normalization & Aggregation Engine
// ============================================================================

export function looksLikeInternalExtension(num: string, knownExtSet: Set<string>): boolean {
  const clean = (num || '').trim();
  if (!clean || clean.toLowerCase() === 'unknown') return false;
  // Numbers starting with 0 or + (mobile, landline, city code, international, trunk-0) are NEVER internal org extensions
  if (/^[+0]/.test(clean)) return false;
  // Numbers with 7+ digits (PSTN, DID, mobile, trunk-prefixed external like 90912...) are ALWAYS external
  const digitsOnly = clean.replace(/\D/g, '');
  if (digitsOnly.length >= 7) return false;
  const lower = clean.toLowerCase();
  if (knownExtSet.has(lower) && digitsOnly.length >= 2 && digitsOnly.length <= 6) return true;
  // Standard PBX internal extensions are 2-5 pure digits (e.g. 101..99999) not starting with 0
  return /^[1-9]\d{1,4}$/.test(clean);
}

/**
 * Classifies call direction & scope strictly from participant numbers whenever both numbers are known:
 * - Internal extension -> Internal extension (e.g. 4-digit to 4-digit) => internal / internal
 * - Internal extension -> External number                              => outbound / external
 * - External number    -> Internal extension                           => inbound  / external
 * Falls back to vendor CALL_TYPE/TRAFFIC_TYPE hints only when a party number is missing/Unknown.
 */
export function classifyImagicleCallDirectionAndScope(
  callerNumber: string,
  calleeNumber: string,
  knownExtSet: Set<string>,
  fallbackDirection: ImagicleCallDirection,
  fallbackScope: ImagicleCallScope
): { direction: ImagicleCallDirection; scope: ImagicleCallScope } {
  const cleanCaller = (callerNumber || '').trim();
  const cleanCallee = (calleeNumber || '').trim();
  const hasCaller = Boolean(cleanCaller && cleanCaller.toLowerCase() !== 'unknown');
  const hasCallee = Boolean(cleanCallee && cleanCallee.toLowerCase() !== 'unknown');

  if (hasCaller && hasCallee) {
    const callerIsExt = looksLikeInternalExtension(cleanCaller, knownExtSet);
    const calleeIsExt = looksLikeInternalExtension(cleanCallee, knownExtSet);
    if (callerIsExt && calleeIsExt) {
      return { direction: 'internal', scope: 'internal' };
    }
    if (callerIsExt && !calleeIsExt) {
      return { direction: 'outbound', scope: 'external' };
    }
    if (!callerIsExt && calleeIsExt) {
      return { direction: 'inbound', scope: 'external' };
    }
    return {
      direction: fallbackDirection === 'inbound' ? 'inbound' : 'outbound',
      scope: 'external',
    };
  }

  return { direction: fallbackDirection, scope: fallbackScope };
}

function normalizeCdrRow(
  raw: any,
  idx: number,
  lookup: DirectoryLookup,
  knownExtSet: Set<string>,
  tsOptions?: ImagicleTimestampExtractOptions
): ImagicleCallRecord | null {
  if (!raw || typeof raw !== 'object') return null;

  const startedAtMs = extractCallStartTimestampMs(raw, tsOptions);
  if (!Number.isFinite(startedAtMs) || startedAtMs <= 946_684_800_000) {
    return null;
  }

  const durationSec = parseImagicleDurationSec(
    getFieldCI(raw, [
      'duration',
      'durata',
      'durataSec',
      'durataSecondi',
      'durataChiamata',
      'callDuration',
      'durationSec',
      'durationSeconds',
      'talkTime',
      'talkDuration',
      'conversationDuration',
      'billableSeconds',
      'billSec',
      'seconds',
      'secs',
      'durationFormatted',
      'length',
    ])
  );
  const ringDurationSec = parseImagicleDurationSec(
    getFieldCI(raw, ['ringDuration', 'waitTime', 'queueTime', 'holdDuration', 'alertTime', 'ringTime'])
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
        'sourceNumber',
        'origin',
        'origNumber',
        'originatingNumber',
        'callingNumber',
        'cgpn',
        'chiamante',
        'numeroChiamante',
        'mittente',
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
      'nomeChiamante',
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
        'destNumber',
        'destination',
        'dialedNumber',
        'dialedDigits',
        'originalCalledPartyNumber',
        'finalCalledPartyNumber',
        'calledNumber',
        'cdpn',
        'selezionato',
        'numeroSelezionato',
        'chiamato',
        'numeroChiamato',
        'destinatario',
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
      'nomeChiamato',
    ])
  );
  let calleeDepartment = asStr(
    getFieldCI(raw, ['calledDepartment', 'calleeDepartment', 'calleeDept', 'destinationDepartment', 'toDepartment'])
  );

  // Imagicle Billy Blue's 4 (BB4) WsGetCallList perspective fields:
  // EXT / EXT_NAME = internal extension & user, NUMBER / NAME = remote/other party, DEP / DEP_2 / GROUP_NAME = department
  const bb4Ext = cleanPhoneDigits(
    asStr(
      getFieldCI(raw, [
        'ext',
        'extNum',
        'extNumber',
        'extension',
        'userExtension',
        'ownerExtension',
        'internalNumber',
        'firstExtension',
        'interno',
        'numInterno',
        'numeroInterno',
      ])
    )
  );
  const bb4ExtName = asStr(
    getFieldCI(raw, [
      'ext_name',
      'extName',
      'extensionName',
      'userName',
      'user',
      'utente',
      'nomeUtente',
      'owner',
      'ownerName',
      'userId',
      'userDisplayName',
      'fullName',
      'displayName',
      'firstNameLastName',
    ])
  );
  const bb4FirstName = asStr(getFieldCI(raw, ['firstName', 'nome']));
  const bb4LastName = asStr(getFieldCI(raw, ['lastName', 'cognome']));
  const rawOwnerName = bb4ExtName || [bb4FirstName, bb4LastName].filter(Boolean).join(' ').trim();

  const bb4OtherNumber = cleanPhoneDigits(
    asStr(getFieldCI(raw, ['number', 'remoteNumber', 'externalNumber', 'otherNumber', 'phoneNumber']))
  );
  const bb4OtherName = asStr(getFieldCI(raw, ['name', 'remoteName', 'contactName', 'description', 'descrizione']));

  const rawDept = asStr(
    getFieldCI(raw, [
      'dep',
      'dep_2',
      'department',
      'departmentName',
      'dept',
      'dipartimento',
      'reparto',
      'group_name',
      'groupName',
      'group',
      'gruppo',
      'cost_centre',
      'cost_center_2',
      'costCenter',
      'centroCosto',
      'centroDiCosto',
      'organizationUnit',
      'office',
      'company',
    ])
  );
  const rawUserExt = bb4Ext;

  // Resolve Call Direction & Internal vs External Scope (supports UCX REST + BB4 CALL_TYPE / TRAFFIC_TYPE / DEST_TYPE)
  const callTypeRaw = asStr(
    getFieldCI(raw, [
      'call_type',
      'callType',
      'direction',
      'callDirection',
      'tipoChiamata',
      'tipo',
      'verso',
      'direzione',
      'inOut',
      'type',
    ])
  ).toLowerCase();
  const trafficTypeRaw = asStr(
    getFieldCI(raw, ['traffic_type', 'trafficType', 'dest_type', 'destType', 'scope', 'callScope', 'category'])
  ).toLowerCase();
  const isInternalFlag = getFieldCI(raw, ['isInternal', 'internal']);

  // NOTE: Never match /intern/ (matches "International"!) or /local/ (matches PSTN city/local calls!)
  // or numeric '1' / single-letter 'i' (often Incoming/Outgoing in BB4).
  const trafficSaysInternal =
    isInternalFlag === true ||
    isInternalFlag === 'true' ||
    isInternalFlag === '1' ||
    trafficTypeRaw === 'int' ||
    /\binternal\b|\binterna\b|\bintra\b|\bintercom\b|ext[-_\s]?to[-_\s]?ext|on[-_\s]?net/.test(trafficTypeRaw);
  const trafficSaysExternal =
    trafficTypeRaw === 'e' ||
    trafficTypeRaw === 'ext' ||
    /\bexternal\b|\bestern|\bpstn\b|\bnational\b|\binternational\b|\bmobile\b|\burban\b|\blocal\b|\btrunk\b|\bpublic\b/.test(
      trafficTypeRaw
    );

  const callTypeSaysInternal =
    callTypeRaw === 'l' ||
    callTypeRaw === 'n' ||
    callTypeRaw === 'int' ||
    /\binternal\b|\binterna\b|\bintra\b|\bintercom\b|ext[-_\s]?to[-_\s]?ext|on[-_\s]?net/.test(callTypeRaw);
  const callTypeSaysInbound =
    callTypeRaw === 'i' ||
    callTypeRaw === 'in' ||
    callTypeRaw === 'e' ||
    callTypeRaw === '3' ||
    /incom|inbound|\bin\b|received|entrat|entrant|ricevut/.test(callTypeRaw);
  const callTypeSaysOutbound =
    callTypeRaw === 'o' ||
    callTypeRaw === 'out' ||
    callTypeRaw === 'u' ||
    callTypeRaw === '2' ||
    /outgo|outbound|\bout\b|placed|dialed|uscit|uscent|effettuat/.test(callTypeRaw);

  // If standard calling/called numbers are absent, populate them from BB4 EXT + NUMBER using resolved direction
  const bb4IsInbound = callTypeSaysInbound;
  if (!callerNumber && !calleeNumber && (bb4Ext || bb4OtherNumber)) {
    if (bb4IsInbound) {
      callerNumber = bb4OtherNumber;
      if (!callerName && bb4OtherName) callerName = bb4OtherName;
      calleeNumber = bb4Ext;
      if (!calleeName && rawOwnerName) calleeName = rawOwnerName;
      if (!calleeDepartment && rawDept) calleeDepartment = rawDept;
    } else {
      callerNumber = bb4Ext;
      if (!callerName && rawOwnerName) callerName = rawOwnerName;
      if (!callerDepartment && rawDept) callerDepartment = rawDept;
      calleeNumber = bb4OtherNumber;
      if (!calleeName && bb4OtherName) calleeName = bb4OtherName;
    }
  } else if (!callerNumber && bb4Ext && !callTypeSaysInbound) {
    callerNumber = bb4Ext;
    if (!callerName && rawOwnerName) callerName = rawOwnerName;
  } else if (!calleeNumber && bb4Ext && callTypeSaysInbound) {
    calleeNumber = bb4Ext;
    if (!calleeName && rawOwnerName) calleeName = rawOwnerName;
  }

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

  const callerIsInternal =
    Boolean(callerDir && looksLikeInternalExtension(callerNumber, knownExtSet)) ||
    looksLikeInternalExtension(callerNumber, knownExtSet);
  const calleeIsInternal =
    Boolean(calleeDir && looksLikeInternalExtension(calleeNumber, knownExtSet)) ||
    looksLikeInternalExtension(calleeNumber, knownExtSet);

  // Fallback vendor hint (only used when one side's phone number is missing/Unknown)
  let fallbackDirection: ImagicleCallDirection = 'outbound';
  let fallbackScope: ImagicleCallScope = 'external';
  if (callTypeSaysInbound) {
    fallbackDirection = 'inbound';
    fallbackScope = trafficSaysInternal && !trafficSaysExternal ? 'internal' : 'external';
  } else if (callTypeSaysOutbound) {
    fallbackDirection = 'outbound';
    fallbackScope = trafficSaysInternal && !trafficSaysExternal ? 'internal' : 'external';
  } else if ((trafficSaysInternal || callTypeSaysInternal) && !trafficSaysExternal) {
    fallbackDirection = 'internal';
    fallbackScope = 'internal';
  }

  const classified = classifyImagicleCallDirectionAndScope(
    callerNumber,
    calleeNumber,
    knownExtSet,
    fallbackDirection,
    fallbackScope
  );
  const direction: ImagicleCallDirection = classified.direction;
  const scope: ImagicleCallScope = classified.scope;

  // If row has an owner department/user and direction identifies which side is internal, enrich ONLY internal parties.
  // Never attach an organization department to an external phone number!
  if (rawDept) {
    if (direction === 'outbound' && callerIsInternal && !callerDepartment) callerDepartment = rawDept;
    if (direction === 'inbound' && calleeIsInternal && !calleeDepartment) calleeDepartment = rawDept;
    if (direction === 'internal') {
      if (bb4IsInbound && calleeIsInternal && !calleeDepartment) calleeDepartment = rawDept;
      else if (!bb4IsInbound && callerIsInternal && !callerDepartment) callerDepartment = rawDept;
    }
  }
  if (!callerIsInternal) callerDepartment = '';
  if (!calleeIsInternal) calleeDepartment = '';
  if (rowOwnerDir) {
    if (direction === 'outbound' && callerIsInternal) {
      if (!callerName || callerName === callerNumber) callerName = rowOwnerDir.displayName;
      if (!callerDepartment) callerDepartment = rowOwnerDir.department;
    } else if (direction === 'inbound' && calleeIsInternal) {
      if (!calleeName || calleeName === calleeNumber) calleeName = rowOwnerDir.displayName;
      if (!calleeDepartment) calleeDepartment = rowOwnerDir.department;
    }
  } else if (rawOwnerName) {
    if (direction === 'outbound' && callerIsInternal && (!callerName || callerName === callerNumber)) {
      callerName = rawOwnerName;
    }
    if (direction === 'inbound' && calleeIsInternal && (!calleeName || calleeName === calleeNumber)) {
      calleeName = rawOwnerName;
    }
    if (direction === 'internal') {
      if (bb4IsInbound && calleeIsInternal && (!calleeName || calleeName === calleeNumber)) calleeName = rawOwnerName;
      else if (!bb4IsInbound && callerIsInternal && (!callerName || callerName === callerNumber)) callerName = rawOwnerName;
    }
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
      'stato',
      'esito',
      'causa',
    ])
  ).toLowerCase();
  const explicitMissedFlag = getFieldCI(raw, ['isMissed', 'missed', 'unanswered', 'abandoned']);
  const explicitAnsweredFlag = getFieldCI(raw, ['isAnswered', 'answered', 'connected', 'risposta']);
  const bb4AnswerRaw = asStr(getFieldCI(raw, ['answer']));
  const bb4AnswerIsZeroDate = /^(?:1899-12-30|1900-01-01|0001-01-01)(?:[T\s]00:00:00)?/i.test(bb4AnswerRaw);

  let status: ImagicleCallStatus;
  if (explicitMissedFlag === true || explicitMissedFlag === 'true' || explicitMissedFlag === '1') {
    status = 'missed';
  } else if (explicitAnsweredFlag === false || explicitAnsweredFlag === 'false' || explicitAnsweredFlag === '0') {
    status = 'missed';
  } else if (
    /miss|unanswer|no[\s_-]?answer|abandon|fail|busy|reject|cancel|drop|not[\s_-]?connect|timeout|ring[\s_-]?no|non[\s_-]?rispost|pers[ao]|abbandonat|occupat|fallit|senza[\s_-]?rispost/.test(
      statusRaw
    )
  ) {
    status = 'missed';
  } else if (bb4AnswerIsZeroDate && durationSec <= 0) {
    status = 'missed';
  } else if (/answer|connect|complet|ok|success|normal|rispost|conness/.test(statusRaw) && durationSec > 0) {
    status = 'answered';
  } else if (durationSec <= 0) {
    status = 'missed';
  } else {
    status = 'answered';
  }

  const cost = parseImagicleNumber(
    getFieldCI(raw, ['cost', 'cost_2', 'costo', 'callCost', 'totalCost', 'totCost', 'price', 'amount', 'importo', 'charge'])
  );
  const currency = asStr(getFieldCI(raw, ['curr', 'ref_curr', 'currency', 'currencyCode'])) || '';
  const trunk = asStr(
    getFieldCI(raw, ['trunk', 'trunkName', 'line', 'line_number', 'lineNumber', 'carrier1', 'gateway', 'deviceName', 'pabx_name', 'pabxName'])
  );
  const site = asStr(getFieldCI(raw, ['site', 'siteName', 'hq', 'hq_2', 'area', 'location', 'cluster']));
  const rawId = asStr(getFieldCI(raw, ['pkid', 'callid', 'id', 'callId', 'globalCallId', 'cdrId', 'recordId', 'guid']));
  // Deterministic content-based ID when Imagicle omits a unique CallID so incremental syncs never duplicate records in PostgreSQL
  const id =
    rawId ||
    `cdr_${startedAtMs}_${callerNumber || 'u'}_${calleeNumber || 'u'}_${durationSec}_${direction}_${status}`;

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

function pickRicherLabel(primary: string, secondary: string, fallbackNum: string): string {
  const isWeak = (v: string) =>
    !v || v === 'Unknown' || (Boolean(fallbackNum) && v.toLowerCase() === fallbackNum.toLowerCase());
  if (!isWeak(primary)) return primary;
  if (!isWeak(secondary)) return secondary;
  return primary || secondary || fallbackNum || 'Unknown';
}

/**
 * Deduplicates dual-leg / duplicate-PKID CDR rows emitted by Imagicle Billy Blue's 4 & Cisco CUCM
 * (e.g. an internal call logged once from caller EXT perspective and once from callee EXT perspective
 * with different PKIDs, or duplicate transfer/gateway legs at the same timestamp with identical parties
 * and duration). Merges caller/callee names, departments, trunk, and site from both legs so zero
 * metadata is lost and call counts / talk durations are never double-counted.
 */
export function deduplicateImagicleCallRecords(calls: ImagicleCallRecord[]): ImagicleCallRecord[] {
  if (!Array.isArray(calls) || calls.length <= 1) {
    return Array.isArray(calls) ? [...calls] : [];
  }

  // Deterministic ordering: oldest first, then ID ascending
  const ordered = [...calls].sort((a, b) => a.startedAtMs - b.startedAtMs || a.id.localeCompare(b.id));
  const result: ImagicleCallRecord[] = [];
  const byId = new Map<string, ImagicleCallRecord>();
  // Index by unordered party pair so we can quickly inspect both same-direction and reverse-perspective legs
  const byPair = new Map<string, ImagicleCallRecord[]>();

  const normParty = (num: string, name: string) => {
    const clean = (num || '').trim().toLowerCase();
    if (clean && clean !== 'unknown') return clean;
    return (name || '').trim().toLowerCase();
  };

  const mergeInto = (target: ImagicleCallRecord, incoming: ImagicleCallRecord, reversed: boolean) => {
    const incCallerName = reversed ? incoming.calleeName : incoming.callerName;
    const incCalleeName = reversed ? incoming.callerName : incoming.calleeName;
    const incCallerDept = reversed ? incoming.calleeDepartment : incoming.callerDepartment;
    const incCalleeDept = reversed ? incoming.callerDepartment : incoming.calleeDepartment;

    target.callerName = pickRicherLabel(target.callerName, incCallerName, target.callerNumber);
    target.calleeName = pickRicherLabel(target.calleeName, incCalleeName, target.calleeNumber);
    if (!target.callerDepartment && incCallerDept) target.callerDepartment = incCallerDept;
    if (!target.calleeDepartment && incCalleeDept) target.calleeDepartment = incCalleeDept;
    if (!target.ownerDepartment && incoming.ownerDepartment) target.ownerDepartment = incoming.ownerDepartment;
    if ((!target.ownerDisplayName || target.ownerDisplayName === 'Unknown') && incoming.ownerDisplayName) {
      target.ownerDisplayName = incoming.ownerDisplayName;
    }
    if (!target.trunk && incoming.trunk) target.trunk = incoming.trunk;
    if (!target.site && incoming.site) target.site = incoming.site;
    if (!target.currency && incoming.currency) target.currency = incoming.currency;
    if (incoming.durationSec > target.durationSec) target.durationSec = incoming.durationSec;
    if (incoming.ringDurationSec > target.ringDurationSec) target.ringDurationSec = incoming.ringDurationSec;
    if (incoming.cost > target.cost) target.cost = incoming.cost;
    if (target.status !== 'answered' && incoming.status === 'answered' && incoming.durationSec > 0) {
      target.status = 'answered';
    }
  };

  for (const row of ordered) {
    const existingById = byId.get(row.id);
    if (existingById) {
      mergeInto(existingById, row, false);
      continue;
    }

    const cParty = normParty(row.callerNumber, row.callerName);
    const dParty = normParty(row.calleeNumber, row.calleeName);
    const pairKey = cParty <= dParty ? `${cParty}|${dParty}` : `${dParty}|${cParty}`;
    const bucket = byPair.get(pairKey);

    let matchedTarget: ImagicleCallRecord | null = null;
    let matchedReversed = false;

    if (bucket && bucket.length > 0) {
      // Inspect recent entries in this party pair (ordered by startedAtMs ASC, so scan from the end)
      for (let i = bucket.length - 1; i >= 0; i--) {
        const cand = bucket[i];
        const timeDiffMs = Math.abs(row.startedAtMs - cand.startedAtMs);
        if (timeDiffMs > 3000) {
          // Since ordered by startedAtMs ASC, earlier items are even further away
          break;
        }
        const durDiff = Math.abs(row.durationSec - cand.durationSec);
        if (durDiff > 2) continue;

        const candC = normParty(cand.callerNumber, cand.callerName);
        const candD = normParty(cand.calleeNumber, cand.calleeName);
        const sameDirection = candC === cParty && candD === dParty;
        const reversePerspective =
          !sameDirection &&
          cParty !== dParty &&
          candC === dParty &&
          candD === cParty &&
          timeDiffMs <= 2000;

        if (sameDirection && (row.status === cand.status || Math.max(row.durationSec, cand.durationSec) > 0)) {
          matchedTarget = cand;
          matchedReversed = false;
          break;
        }
        if (reversePerspective && row.status === cand.status) {
          matchedTarget = cand;
          matchedReversed = true;
          break;
        }
      }
    }

    if (matchedTarget) {
      mergeInto(matchedTarget, row, matchedReversed);
      byId.set(row.id, matchedTarget);
    } else {
      const copy: ImagicleCallRecord = { ...row };
      result.push(copy);
      byId.set(copy.id, copy);
      if (bucket) {
        bucket.push(copy);
      } else {
        byPair.set(pairKey, [copy]);
      }
    }
  }

  return result.sort((a, b) => b.startedAtMs - a.startedAtMs);
}

function getIsoWeekInfo(ms: number): {
  weekKey: string;
  weekLabel: string;
  startDate: string;
  endDate: string;
} {
  const serverTz = getPanelServerTimeZoneInfo(ms);
  return getIsoWeekInfoInTimeZone(ms, serverTz.timeZone, serverTz.utcOffsetMinutes);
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
      selfCalls: 0,
      selfDurationSec: 0,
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
  const serverTz = getPanelServerTimeZoneInfo();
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
  // Pre-seed known directory users (only authentic internal organization members — never external phone numbers)
  for (const dir of lookup.users) {
    const hasInternalExt = !dir.primaryExtension || looksLikeInternalExtension(dir.primaryExtension, knownExtSet);
    if (!hasInternalExt && !dir.username) continue;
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
      inboundCalls: number;
      missedInboundCalls: number;
      totalDurationSec: number;
      totalCost: number;
    }
  >();

  // Pre-seed all departments & member counts from known directory + historical members (including 0-call members)
  for (const u of userMap.values()) {
    const cleanDept = (u.department || '').trim();
    if (!cleanDept) continue;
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
        inboundCalls: 0,
        missedInboundCalls: 0,
        totalDurationSec: 0,
        totalCost: 0,
      };
      deptMap.set(cleanDept, d);
    }
    d.userKeys.add(u.key);
  }

  const touchDept = (
    deptName: string,
    userKey: string,
    userName: string,
    call: ImagicleCallRecord,
    deptIncrementCount = true,
    isInboundToDept = false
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
        inboundCalls: 0,
        missedInboundCalls: 0,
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
    if (isInboundToDept) {
      d.inboundCalls += 1;
      if (call.status !== 'answered') {
        d.missedInboundCalls += 1;
      }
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
    const zp = getZonedDateParts(call.startedAtMs, serverTz.timeZone, serverTz.utcOffsetMinutes);
    const hour = zp?.hour ?? dt.getHours();
    const dow = zp?.dow ?? dt.getDay();
    const dateKey = zp?.dateKey ?? formatDateYmd(dt);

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
    const wInfo = getIsoWeekInfoInTimeZone(call.startedAtMs, serverTz.timeZone, serverTz.utcOffsetMinutes);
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

    // Per-user attribution: STRICTLY internal organization extensions / directory members only!
    // Never add external PSTN/mobile numbers into userMap or inside any Department.
    const callerInternal =
      Boolean(lookup.byExt.get(call.callerNumber.toLowerCase())) ||
      looksLikeInternalExtension(call.callerNumber, knownExtSet);
    const calleeInternal =
      Boolean(lookup.byExt.get(call.calleeNumber.toLowerCase())) ||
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
      if (call.status === 'answered') {
        callerBucket.answeredOutboundCalls = (callerBucket.answeredOutboundCalls || 0) + 1;
      } else {
        callerBucket.missedOutboundCalls = (callerBucket.missedOutboundCalls || 0) + 1;
      }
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
      } else {
        callerBucket.selfCalls += 1;
        callerBucket.selfDurationSec += call.durationSec;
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

    // Department credit: attribute ONLY internal member buckets (never attach external phone numbers as dept members!)
    const cDept = callerBucket?.department || (callerInternal ? call.callerDepartment : '') || '';
    const dDept = calleeBucket?.department || (calleeInternal ? call.calleeDepartment : '') || '';
    if (call.scope === 'internal') {
      const primaryDept = cDept || dDept || call.ownerDepartment || 'Unassigned';
      const sameDeptInbound = Boolean(dDept && (!cDept || dDept === cDept));
      touchDept(
        primaryDept,
        callerBucket?.key || calleeBucket?.key || '',
        callerBucket?.displayName || calleeBucket?.displayName || '',
        call,
        true,
        sameDeptInbound
      );
      if (dDept && cDept && dDept !== cDept) {
        touchDept(dDept, calleeBucket?.key || '', calleeBucket?.displayName || '', call, true, true);
      }
    } else if (call.direction === 'outbound') {
      touchDept(
        cDept || call.ownerDepartment || 'Unassigned',
        callerBucket?.key || '',
        callerBucket?.displayName || '',
        call,
        true,
        false
      );
    } else {
      touchDept(
        dDept || call.ownerDepartment || 'Unassigned',
        calleeBucket?.key || '',
        calleeBucket?.displayName || '',
        call,
        true,
        true
      );
    }
  }

  // Finalize per-user ratios & averages (keep ALL known internal department/directory members including 0-call users,
  // while strictly excluding any external phone numbers from the organization users & department lists)
  const usersList = Array.from(userMap.values())
    .filter((u) => Boolean(u.username) || looksLikeInternalExtension(u.primaryExtension || u.key, knownExtSet))
    .map((u) => {
      const missedOut = u.missedOutboundCalls || 0;
      return {
        ...u,
        answeredOutboundCalls: u.answeredOutboundCalls || Math.max(0, u.outboundCalls - missedOut),
        missedOutboundCalls: missedOut,
        outboundMissedRatePct:
          u.outboundCalls > 0 ? Math.round((missedOut / u.outboundCalls) * 1000) / 10 : 0,
        missedRatePct:
          u.inboundCalls > 0 ? Math.round((u.missedInboundCalls / u.inboundCalls) * 1000) / 10 : 0,
        avgDurationSec: u.totalCalls > 0 ? Math.round(u.totalDurationSec / u.totalCalls) : 0,
      };
    });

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
        inboundCalls: d.inboundCalls,
        missedInboundCalls: d.missedInboundCalls,
        inboundMissedRatePct:
          d.inboundCalls > 0 ? Math.round((d.missedInboundCalls / d.inboundCalls) * 1000) / 10 : 0,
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
    serverTimeZone: serverTz.timeZone,
    serverUtcOffsetMinutes: serverTz.utcOffsetMinutes,
    serverTimeZoneLabel: serverTz.label,
  };
}

// ============================================================================
// Aggregated Group / User Summary Normalization (WsGetGroupQueryByCondition etc.)
// ============================================================================

interface NormalizedSummaryRow {
  department: string;
  userKey: string;
  userName: string;
  extension: string;
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  internalCalls: number;
  externalOutboundCalls: number;
  externalInboundCalls: number;
  totalDurationSec: number;
  avgDurationSec: number;
  maxDurationSec: number;
  totalCost: number;
  currency: string;
}

function normalizeAggregatedSummaryRow(raw: any, idx: number): NormalizedSummaryRow | null {
  if (!raw || typeof raw !== 'object') return null;

  const userName = asStr(
    getFieldCI(raw, [
      'userName',
      'user',
      'userDisplayName',
      'fullName',
      'displayName',
      'owner',
      'callerName',
      'firstNameLastName',
    ])
  );
  const extension = cleanPhoneDigits(
    asStr(
      getFieldCI(raw, [
        'firstExtension',
        'primaryExtension',
        'extension',
        'internalNumber',
        'phoneNumber',
        'ext',
      ])
    )
  );
  const department = asStr(
    getFieldCI(raw, [
      'group1',
      'group2',
      'groupValue',
      'groupKey',
      'groupName',
      'group',
      'departmentName',
      'department',
      'dept',
      'costCenter',
      'organizationUnit',
      'description',
      'name',
      'label',
    ])
  );

  const outboundCalls = Math.round(
    parseImagicleNumber(
      getFieldCI(raw, [
        'outboundCalls',
        'outgoingCalls',
        'externalOutboundCalls',
        'placedCalls',
        'outCalls',
        'outCount',
        'outgoingCount',
      ])
    )
  );
  const inboundCalls = Math.round(
    parseImagicleNumber(
      getFieldCI(raw, [
        'inboundCalls',
        'incomingCalls',
        'externalInboundCalls',
        'receivedCalls',
        'inCalls',
        'inCount',
        'incomingCount',
      ])
    )
  );
  const internalCalls = Math.round(
    parseImagicleNumber(
      getFieldCI(raw, ['internalCalls', 'intraCalls', 'localCalls', 'onNetCalls', 'intCount', 'internalCount'])
    )
  );
  const externalExplicit = Math.round(
    parseImagicleNumber(getFieldCI(raw, ['externalCalls', 'offNetCalls', 'extCount', 'externalCount']))
  );
  const answeredExplicit = Math.round(
    parseImagicleNumber(
      getFieldCI(raw, ['answeredCalls', 'connectedCalls', 'completedCalls', 'okCalls', 'answeredCount'])
    )
  );
  const missedCalls = Math.round(
    parseImagicleNumber(
      getFieldCI(raw, [
        'missedCalls',
        'unansweredCalls',
        'abandonedCalls',
        'lostCalls',
        'failedCalls',
        'noAnswerCalls',
        'missedCount',
      ])
    )
  );
  const explicitTotal = Math.round(
    parseImagicleNumber(
      getFieldCI(raw, [
        'totalCalls',
        'calls',
        'callsCount',
        'numCalls',
        'numberOfCalls',
        'callCount',
        'count',
        'totCalls',
        'totCount',
      ])
    )
  );

  const totalCalls = Math.max(
    0,
    explicitTotal || internalCalls + outboundCalls + inboundCalls || externalExplicit + internalCalls || answeredExplicit + missedCalls
  );
  const outDurationSec = parseImagicleDurationSec(getFieldCI(raw, ['outDuration', 'outboundDuration', 'outgoingDuration']));
  const inDurationSec = parseImagicleDurationSec(getFieldCI(raw, ['inDuration', 'inboundDuration', 'incomingDuration']));
  const intDurationSec = parseImagicleDurationSec(getFieldCI(raw, ['intDuration', 'internalDuration']));
  const explicitDurationSec = parseImagicleDurationSec(
    getFieldCI(raw, [
      'totalDuration',
      'totalDurationSec',
      'duration',
      'durationSec',
      'talkTime',
      'conversationDuration',
      'totDuration',
      'callDuration',
    ])
  );
  const totalDurationSec = explicitDurationSec || outDurationSec + inDurationSec + intDurationSec;
  const avgDurationSec = parseImagicleDurationSec(
    getFieldCI(raw, ['avgDuration', 'averageDuration', 'meanDuration', 'avgCallDuration', 'avgOutDuration', 'avgInDuration'])
  );
  const maxDurationSec = parseImagicleDurationSec(
    getFieldCI(raw, ['maxDuration', 'longestCall', 'maxCallDuration'])
  );
  const totalCost = parseImagicleNumber(
    getFieldCI(raw, ['totalCost', 'cost', 'totCost', 'outCost', 'amount', 'price'])
  );
  const currency = asStr(getFieldCI(raw, ['currency', 'currencyCode'])) || '';

  if (!department && !userName && !extension && totalCalls === 0 && totalDurationSec === 0 && totalCost === 0) {
    return null;
  }

  const answeredCalls =
    answeredExplicit > 0
      ? Math.min(totalCalls || answeredExplicit, answeredExplicit)
      : Math.max(0, totalCalls - missedCalls);

  const externalOut = outboundCalls;
  const externalIn = inboundCalls > 0 ? inboundCalls : Math.max(0, externalExplicit - externalOut);
  const resolvedDept = department || (userName ? 'General' : `Group #${idx + 1}`);
  const userKey = (userName || extension || '').toLowerCase();

  return {
    department: resolvedDept,
    userKey,
    userName: userName || extension || '',
    extension,
    totalCalls,
    answeredCalls,
    missedCalls,
    internalCalls,
    externalOutboundCalls: externalOut,
    externalInboundCalls: externalIn,
    totalDurationSec: totalDurationSec || (avgDurationSec > 0 && totalCalls > 0 ? avgDurationSec * totalCalls : 0),
    avgDurationSec: avgDurationSec || (totalCalls > 0 ? Math.round(totalDurationSec / totalCalls) : 0),
    maxDurationSec,
    totalCost,
    currency,
  };
}

function buildAnalyticsSnapshotFromSummaryRows(params: {
  connector: ExternalApiIntegrationRecord;
  range: ImagicleTimeRange;
  fromDate: Date;
  toDate: Date;
  apiSourceLabel: string;
  summaryRows: NormalizedSummaryRow[];
  lookup: DirectoryLookup;
  diagnostics: ImagicleEndpointDiagnostic[];
}): ImagicleOverviewSnapshot {
  const { summaryRows, lookup } = params;

  let totalCalls = 0;
  let answeredCalls = 0;
  let missedCalls = 0;
  let internalCalls = 0;
  let externalOutboundCalls = 0;
  let externalInboundCalls = 0;
  let totalDurationSec = 0;
  let maxDurationSec = 0;
  let totalCost = 0;
  let currency = '';

  const deptAccum = new Map<
    string,
    {
      department: string;
      userKeys: Set<string>;
      topUserKey: string;
      topUserName: string;
      topUserCalls: number;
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

  const userMap = new Map<string, ImagicleUserSummary>();
  for (const dir of lookup.users) {
    ensureUserBucket(userMap, dir.key, dir.displayName, dir.primaryExtension, dir.department, lookup);
  }

  for (const row of summaryRows) {
    totalCalls += row.totalCalls;
    answeredCalls += row.answeredCalls;
    missedCalls += row.missedCalls;
    internalCalls += row.internalCalls;
    externalOutboundCalls += row.externalOutboundCalls;
    externalInboundCalls += row.externalInboundCalls;
    totalDurationSec += row.totalDurationSec;
    if (row.maxDurationSec > maxDurationSec) maxDurationSec = row.maxDurationSec;
    totalCost += row.totalCost;
    if (!currency && row.currency) currency = row.currency;

    const deptKey = row.department || 'Unassigned';
    let d = deptAccum.get(deptKey);
    if (!d) {
      d = {
        department: deptKey,
        userKeys: new Set<string>(),
        topUserKey: '',
        topUserName: '',
        topUserCalls: -1,
        totalCalls: 0,
        internalCalls: 0,
        externalOutboundCalls: 0,
        externalInboundCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        totalDurationSec: 0,
        totalCost: 0,
      };
      deptAccum.set(deptKey, d);
    }
    d.totalCalls += row.totalCalls;
    d.internalCalls += row.internalCalls;
    d.externalOutboundCalls += row.externalOutboundCalls;
    d.externalInboundCalls += row.externalInboundCalls;
    d.answeredCalls += row.answeredCalls;
    d.missedCalls += row.missedCalls;
    d.totalDurationSec += row.totalDurationSec;
    d.totalCost += row.totalCost;

    if (row.userKey) {
      d.userKeys.add(row.userKey);
      if (row.totalCalls > d.topUserCalls) {
        d.topUserCalls = row.totalCalls;
        d.topUserKey = row.userKey;
        d.topUserName = row.userName;
      }
      const bucket = ensureUserBucket(
        userMap,
        row.userKey,
        row.userName,
        row.extension,
        deptKey,
        lookup
      );
      bucket.totalCalls += row.totalCalls;
      bucket.outboundCalls += row.externalOutboundCalls + row.internalCalls;
      bucket.internalOutboundCalls += row.internalCalls;
      bucket.externalOutboundCalls += row.externalOutboundCalls;
      bucket.inboundCalls += row.externalInboundCalls;
      bucket.externalInboundCalls += row.externalInboundCalls;
      bucket.answeredInboundCalls += Math.max(0, row.externalInboundCalls - row.missedCalls);
      bucket.missedInboundCalls += row.missedCalls;
      bucket.totalDurationSec += row.totalDurationSec;
      bucket.outboundDurationSec += row.totalDurationSec;
      if (row.maxDurationSec > bucket.maxDurationSec) bucket.maxDurationSec = row.maxDurationSec;
      bucket.totalCost += row.totalCost;
    }
  }

  const externalCalls = externalOutboundCalls + externalInboundCalls;
  const usersList = Array.from(userMap.values())
    .filter((u) => u.totalCalls > 0 || lookup.users.length > 0)
    .map((u) => ({
      ...u,
      missedRatePct:
        u.inboundCalls > 0 ? Math.round((u.missedInboundCalls / u.inboundCalls) * 1000) / 10 : 0,
      avgDurationSec: u.totalCalls > 0 ? Math.round(u.totalDurationSec / u.totalCalls) : 0,
    }));
  const activeUsers = usersList.filter((u) => u.totalCalls > 0);

  const departmentStats: ImagicleDepartmentSummary[] = Array.from(deptAccum.values())
    .map((d) => ({
      department: d.department,
      userCount: d.userKeys.size,
      totalCalls: d.totalCalls,
      internalCalls: d.internalCalls,
      externalOutboundCalls: d.externalOutboundCalls,
      externalInboundCalls: d.externalInboundCalls,
      answeredCalls: d.answeredCalls,
      missedCalls: d.missedCalls,
      missedRatePct: d.totalCalls > 0 ? Math.round((d.missedCalls / d.totalCalls) * 1000) / 10 : 0,
      inboundCalls: d.externalInboundCalls,
      missedInboundCalls: d.missedCalls,
      inboundMissedRatePct:
        d.externalInboundCalls > 0
          ? Math.round((d.missedCalls / d.externalInboundCalls) * 1000) / 10
          : 0,
      totalDurationSec: d.totalDurationSec,
      avgDurationSec: d.totalCalls > 0 ? Math.round(d.totalDurationSec / d.totalCalls) : 0,
      totalCost: Math.round(d.totalCost * 100) / 100,
      topUserKey: d.topUserKey,
      topUserName: d.topUserName,
    }))
    .sort((a, b) => b.totalCalls - a.totalCalls);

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
  const durationBuckets: ImagicleDurationBucket[] = (['lt1m', '1to5m', '5to15m', 'gt15m'] as const).map(
    (bucketKey) => ({ bucketKey, count: 0, pct: 0 })
  );

  const serverTz = getPanelServerTimeZoneInfo();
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
    isSummaryOnly: true,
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
      peakWeek: null,
      peakHour: null,
    },
    topCallees: [...activeUsers].filter((u) => u.inboundCalls > 0).sort((a, b) => b.inboundCalls - a.inboundCalls).slice(0, 25),
    topInternalCallers: [...activeUsers].filter((u) => u.internalOutboundCalls > 0).sort((a, b) => b.internalOutboundCalls - a.internalOutboundCalls).slice(0, 25),
    topExternalCallers: [...activeUsers].filter((u) => u.externalOutboundCalls > 0).sort((a, b) => b.externalOutboundCalls - a.externalOutboundCalls).slice(0, 25),
    topCallers: [...activeUsers].filter((u) => u.outboundCalls > 0).sort((a, b) => b.outboundCalls - a.outboundCalls).slice(0, 25),
    highestMissedUsers: [...activeUsers].filter((u) => u.missedInboundCalls > 0).sort((a, b) => b.missedRatePct - a.missedRatePct || b.missedInboundCalls - a.missedInboundCalls).slice(0, 30),
    departmentStats,
    weeklyTrend: [],
    dailyTrend: [],
    hourlyDistribution: hourBuckets,
    weekdayDistribution: weekdayBuckets,
    durationBuckets,
    topExternalNumbers: [],
    users: [...usersList].sort((a, b) => b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName)),
    recentCalls: [],
    diagnostics: params.diagnostics,
    noEndpointMatched: false,
    serverTimeZone: serverTz.timeZone,
    serverUtcOffsetMinutes: serverTz.utcOffsetMinutes,
    serverTimeZoneLabel: serverTz.label,
  };
}

// ============================================================================
// PostgreSQL Historical Storage, Incremental Sync Engine & Background Daemon
// ============================================================================

const IMAGICLE_INCREMENTAL_OVERLAP_MS = 10 * 60 * 1000; // 10-minute safety overlap to never miss boundary calls
const imagicleSyncInFlight = new Map<string, Promise<ImagicleSyncRunResult>>();
let imagicleSyncDaemonTimer: ReturnType<typeof setInterval> | null = null;

export interface ImagicleSyncRunResult {
  ok: boolean;
  connectorId: string;
  mode: 'incremental' | 'full';
  trigger: 'auto' | 'manual' | 'startup';
  fetchedCount: number;
  fetchedRawCount: number;
  insertedNewCount: number;
  insertedOrUpdatedCount: number;
  totalStoredCalls: number;
  isSummaryOnly: boolean;
  sourceLabel: string;
  durationMs: number;
  fromIso: string;
  toIso: string;
  syncStatus: ImagicleSyncStatusPayload;
  diagnostics: ImagicleEndpointDiagnostic[];
  noEndpointMatched: boolean;
}

export function invalidateImagicleCache(connectorId?: string): void {
  if (!connectorId) {
    IMAGICLE_BUNDLE_CACHE.clear();
    return;
  }
  const prefix = `${connectorId}::`;
  for (const k of Array.from(IMAGICLE_BUNDLE_CACHE.keys())) {
    if (k.startsWith(prefix)) {
      IMAGICLE_BUNDLE_CACHE.delete(k);
    }
  }
}

function buildLookupFromDirectoryUsers(users: ImagicleDirectoryUser[]): DirectoryLookup {
  const lookup: DirectoryLookup = {
    users,
    byExt: new Map(),
    byUser: new Map(),
    byName: new Map(),
  };
  for (const u of users) {
    if (!u) continue;
    if (u.username) lookup.byUser.set(u.username.toLowerCase(), u);
    if (u.displayName) lookup.byName.set(u.displayName.toLowerCase(), u);
    for (const ext of u.extensions || []) {
      if (ext) lookup.byExt.set(String(ext).toLowerCase(), u);
    }
    if (u.primaryExtension) {
      lookup.byExt.set(u.primaryExtension.toLowerCase(), u);
    }
  }
  return lookup;
}

function buildSummaryWindowKey(
  range: ImagicleTimeRange,
  fromDate: Date,
  toDate: Date,
  endpointOverride?: string
): string {
  const ep = String(endpointOverride || '').trim().toLowerCase();
  if (range === 'custom') {
    return `custom::${formatDateYmd(fromDate)}_${formatDateYmd(toDate)}::${ep}`;
  }
  return `${range}::${ep}`;
}

async function buildSyncStatusPayload(
  connector: ExternalApiIntegrationRecord,
  settings?: ImagicleSyncSettingsRecord
): Promise<ImagicleSyncStatusPayload> {
  const [st, bounds] = await Promise.all([
    settings ? Promise.resolve(settings) : getImagicleSyncSettingsFromDb(connector.id),
    getImagicleCallRecordsBoundsFromDb(connector.id),
  ]);
  const urlCtx = extractImagicleUrlContext(connector.baseUrl, connector.healthPath);
  const wmMs = bounds.watermarkCallMs ?? st.watermarkCallMs;
  const earliestMs = bounds.earliestCallMs ?? st.earliestCallMs;

  return {
    connectorId: connector.id,
    storageBackend: bounds.storageBackend,
    directBackendSoap: true,
    configuredSoapPath: urlCtx.explicitAsmxPath || (urlCtx.isSoapUrl ? '/fwbib/WsPublicServices.asmx' : null),
    configuredSoapMethod: urlCtx.explicitSoapOp || null,
    autoSyncEnabled: st.autoSyncEnabled,
    syncIntervalMinutes: st.syncIntervalMinutes,
    initialBackfillDays: st.initialBackfillDays,
    maxRetryAttempts: st.maxRetryAttempts,
    cdrTimezoneMode: st.cdrTimezoneMode || 'auto',
    isSyncing: imagicleSyncInFlight.has(connector.id) || st.lastSyncStatus === 'running',
    lastSyncStartedAt: st.lastSyncStartedAt,
    lastSyncCompletedAt: st.lastSyncCompletedAt,
    lastSyncStatus: imagicleSyncInFlight.has(connector.id) ? 'running' : st.lastSyncStatus,
    lastSyncMode: st.lastSyncMode,
    lastSyncTrigger: st.lastSyncTrigger,
    lastSyncError: st.lastSyncError,
    lastSyncDurationMs: st.lastSyncDurationMs,
    lastSyncedNewCount: st.lastSyncedNewCount,
    totalStoredCalls: Math.max(bounds.totalCount, st.totalStoredCalls),
    totalStoredSummarySnapshots: st.totalStoredSummarySnapshots,
    watermarkCallAt: wmMs ? new Date(wmMs).toISOString() : null,
    earliestCallAt: earliestMs ? new Date(earliestMs).toISOString() : null,
    lastSourceLabel: st.lastSourceLabel,
    lastIsSummaryOnly: st.lastIsSummaryOnly,
    consecutiveFailures: st.consecutiveFailures,
    nextSyncAt: st.nextSyncAt,
    updatedBy: st.updatedBy,
  };
}

export async function getImagicleSyncStatus(connectorId: string): Promise<ImagicleSyncStatusPayload> {
  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(connectorId);
  if (!connector || !isImagicleConnectorRecord(connector)) {
    throw new Error(`Imagicle connector "${connectorId}" was not found or is disabled.`);
  }
  return buildSyncStatusPayload(connector);
}

export async function updateImagicleSyncSettings(params: {
  connectorId: string;
  autoSyncEnabled?: boolean;
  syncIntervalMinutes?: number;
  initialBackfillDays?: number;
  maxRetryAttempts?: number;
  cdrTimezoneMode?: string;
  updatedBy?: string;
}): Promise<ImagicleSyncStatusPayload> {
  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(params.connectorId);
  if (!connector || !isImagicleConnectorRecord(connector)) {
    throw new Error(`Imagicle connector "${params.connectorId}" was not found or is disabled.`);
  }

  const current = await getImagicleSyncSettingsFromDb(connector.id);
  const autoSyncEnabled =
    params.autoSyncEnabled !== undefined ? Boolean(params.autoSyncEnabled) : current.autoSyncEnabled;
  const rawInterval =
    params.syncIntervalMinutes !== undefined
      ? Number(params.syncIntervalMinutes)
      : current.syncIntervalMinutes;
  const syncIntervalMinutes =
    Number.isFinite(rawInterval) && rawInterval >= 0
      ? Math.min(1440, Math.round(rawInterval))
      : current.syncIntervalMinutes;
  const rawBackfill =
    params.initialBackfillDays !== undefined
      ? Number(params.initialBackfillDays)
      : current.initialBackfillDays;
  const initialBackfillDays =
    Number.isFinite(rawBackfill) && rawBackfill >= 1
      ? Math.min(365, Math.round(rawBackfill))
      : current.initialBackfillDays;
  const rawRetries =
    params.maxRetryAttempts !== undefined ? Number(params.maxRetryAttempts) : current.maxRetryAttempts;
  const maxRetryAttempts =
    Number.isFinite(rawRetries) && rawRetries >= 1
      ? Math.min(5, Math.round(rawRetries))
      : current.maxRetryAttempts;

  const requestedTzRaw =
    params.cdrTimezoneMode !== undefined ? String(params.cdrTimezoneMode).trim().toLowerCase() : '';
  const cdrTimezoneMode: ImagicleCdrTimezoneMode =
    requestedTzRaw === 'utc'
      ? 'utc'
      : requestedTzRaw === 'panel'
      ? 'panel'
      : requestedTzRaw === 'auto'
      ? 'auto'
      : current.cdrTimezoneMode || 'auto';
  const tzModeChanged = cdrTimezoneMode !== (current.cdrTimezoneMode || 'auto');

  const baseRefMs = current.lastSyncCompletedAt
    ? Date.parse(current.lastSyncCompletedAt)
    : Date.now();
  const nextSyncAt =
    autoSyncEnabled && syncIntervalMinutes > 0
      ? new Date(
          Math.max(
            Date.now() + 5_000,
            (Number.isFinite(baseRefMs) ? baseRefMs : Date.now()) + syncIntervalMinutes * 60_000
          )
        ).toISOString()
      : null;

  const saved = await upsertImagicleSyncSettingsInDb(connector.id, {
    autoSyncEnabled,
    syncIntervalMinutes,
    initialBackfillDays,
    maxRetryAttempts,
    cdrTimezoneMode,
    ...(tzModeChanged ? { parserRevision: 0 } : {}),
    nextSyncAt,
    updatedBy: params.updatedBy || current.updatedBy || null,
  });

  if (tzModeChanged) {
    invalidateImagicleCache(connector.id);
  }

  return buildSyncStatusPayload(connector, saved);
}

/**
 * Direct backend SOAP/REST fetch from Imagicle for a specific date window,
 * persisting new historical calls (or aggregated summary snapshots) into PostgreSQL.
 */
async function executeImagicleBackendSyncInternal(params: {
  connector: ExternalApiIntegrationRecord;
  mode: 'incremental' | 'full';
  trigger: 'auto' | 'manual' | 'startup';
  rangeForSummary?: ImagicleTimeRange;
  explicitFromDate?: Date;
  explicitToDate?: Date;
  endpointOverride?: string;
}): Promise<ImagicleSyncRunResult> {
  const { connector, trigger, endpointOverride } = params;
  const startedAtMs = Date.now();
  const startedIso = new Date(startedAtMs).toISOString();
  const settings = await getImagicleSyncSettingsFromDb(connector.id);
  const bounds = await getImagicleCallRecordsBoundsFromDb(connector.id);
  const urlCtx = extractImagicleUrlContext(connector.baseUrl, connector.healthPath, endpointOverride);

  const nowDate = new Date();
  let effectiveMode: 'incremental' | 'full' = params.mode;
  let fetchFromDate: Date;
  let fetchToDate: Date = params.explicitToDate ? new Date(params.explicitToDate.getTime()) : nowDate;

  if (params.explicitFromDate && params.explicitToDate) {
    fetchFromDate = new Date(params.explicitFromDate.getTime());
    fetchToDate = new Date(params.explicitToDate.getTime());
  } else if (effectiveMode === 'incremental' && bounds.watermarkCallMs && bounds.totalCount > 0) {
    // Incremental sync: fetch ONLY new calls since last stored watermark (with 10-minute safety overlap)
    fetchFromDate = new Date(Math.max(0, bounds.watermarkCallMs - IMAGICLE_INCREMENTAL_OVERLAP_MS));
  } else {
    // First-time or explicit Full Historical Backfill: ensure we cover existing stored history bounds too
    effectiveMode = 'full';
    const days = Math.max(7, Math.min(365, settings.initialBackfillDays || 90));
    const defaultFromMs = fetchToDate.getTime() - days * 86_400_000;
    const boundedEarliestMs =
      bounds.earliestCallMs && bounds.earliestCallMs > 946_684_800_000
        ? Math.max(fetchToDate.getTime() - 365 * 86_400_000, bounds.earliestCallMs - 86_400_000)
        : defaultFromMs;
    fetchFromDate = new Date(Math.min(defaultFromMs, boundedEarliestMs));
    if (bounds.watermarkCallMs && bounds.watermarkCallMs > fetchToDate.getTime()) {
      fetchToDate = new Date(bounds.watermarkCallMs);
    }
  }

  await upsertImagicleSyncSettingsInDb(connector.id, {
    lastSyncStartedAt: startedIso,
    lastSyncStatus: 'running',
    lastSyncMode: effectiveMode,
    lastSyncTrigger: trigger,
    lastSyncError: null,
  });

  const diagnostics: ImagicleEndpointDiagnostic[] = [];
  const prefersSoapFirst =
    urlCtx.isSoapUrl ||
    (connector.tags || []).some((t) => /^(?:soap|asmx|wsdl|billyblue)\b/i.test(t.trim())) ||
    /SOAP\/ASMX|Direct Backend SOAP/i.test(connector.lastTestMessage || '');

  try {
    // 1. Load cached directory or refresh users from Imagicle on full sync / empty cache
    const cachedDirUsers = (await getImagicleDirectoryCacheFromDb(connector.id)) as ImagicleDirectoryUser[];
    let dirUsers: ImagicleDirectoryUser[] = Array.isArray(cachedDirUsers) ? cachedDirUsers : [];
    const shouldRefreshDirectory = dirUsers.length === 0 || effectiveMode === 'full';

    if (shouldRefreshDirectory) {
      if (prefersSoapFirst) {
        const soapAsmxList = [
          ...(urlCtx.explicitAsmxPath ? [urlCtx.explicitAsmxPath] : []),
          '/fwbib/WsPublicServices.asmx',
          '/fw/Apps/BillyBlue/WsPublicServices.asmx',
        ];
        const fetchedSoapUsers = await fetchUsersViaSoap(connector, soapAsmxList, diagnostics);
        if (fetchedSoapUsers.length > 0) {
          dirUsers = fetchedSoapUsers;
          await saveImagicleDirectoryCacheInDb(connector.id, dirUsers);
        } else {
          // Many Imagicle BB4/UCX servers serve Calls via SOAP and the full Users directory via UsersManagement REST on the same host
          const restDirFallback = await fetchImagicleUsersDirectory(connector, diagnostics);
          if (restDirFallback.users.length > 0) {
            dirUsers = restDirFallback.users;
            await saveImagicleDirectoryCacheInDb(connector.id, dirUsers);
          }
        }
      } else {
        const restLookupFresh = await fetchImagicleUsersDirectory(connector, diagnostics);
        if (restLookupFresh.users.length > 0) {
          dirUsers = restLookupFresh.users;
          await saveImagicleDirectoryCacheInDb(connector.id, dirUsers);
        }
      }
    }

    let lookup = buildLookupFromDirectoryUsers(dirUsers);

    // 2. Fetch directly from Imagicle backend (SOAP-first whenever ASMX/SOAP URL is configured — NO Python/FastAPI proxy!)
    // Widen upstream query by ±14h so calls near Tehran midnight (00:00-03:30) stored in UTC/other TZ in Imagicle SQL are never missed;
    // PostgreSQL reads still filter strictly to [win.fromDate, win.toDate] in Asia/Tehran!
    const upstreamFetchFromDate = new Date(Math.max(0, fetchFromDate.getTime() - 14 * 3600_000));
    const upstreamFetchToDate = new Date(fetchToDate.getTime() + 14 * 3600_000);

    let rawRows: any[] = [];
    let summaryRowsRaw: any[] = [];
    let sourceLabel = '';
    let noEndpointMatched = false;
    let detectedSourceKind: 'soap' | 'rest' | undefined;

    if (prefersSoapFirst) {
      const soapResult = await fetchCdrViaSoap(
        connector,
        upstreamFetchFromDate,
        upstreamFetchToDate,
        diagnostics,
        endpointOverride
      );
      if (soapResult.ok) {
        rawRows = soapResult.rawRows;
        summaryRowsRaw = soapResult.summaryRows;
        sourceLabel = soapResult.sourceLabel;
        detectedSourceKind = 'soap';
      } else if (soapResult.authRejected) {
        const code = soapResult.authCode || 401;
        const ntlmNote = soapResult.ntlmChallenge
          ? ` (IIS requested "${soapResult.ntlmChallenge}". Enable Basic Authentication on IIS for ${urlCtx.explicitAsmxPath || '/fwbib/WsPublicServices.asmx'} or enter valid credentials.)`
          : '';
        throw new Error(
          code === 403
            ? `Imagicle server denied access (HTTP 403). Verify that the configured API user has Call Analytics / WebAPI permissions.${ntlmNote}`
            : `Imagicle server rejected authentication (HTTP 401). Verify username/password or API token in Settings -> API.${ntlmNote}`
        );
      } else if (urlCtx.isSoapUrl && diagnostics.some((d) => d.category === 'cdr_soap' && /\?WSDL$/i.test(d.endpoint) && d.ok)) {
        // Explicit .asmx SOAP service responded with a valid WSDL; do not clutter diagnostics with unrelated REST 404s
        noEndpointMatched = true;
        sourceLabel = `Direct Backend SOAP (${urlCtx.explicitAsmxPath || '/fwbib/WsPublicServices.asmx'}) — no records returned (see diagnostics)`;
      } else {
        // Fallback to REST only when no valid ASMX WSDL responded
        const restResult = await fetchCdrViaRest(
          connector,
          upstreamFetchFromDate,
          upstreamFetchToDate,
          diagnostics,
          endpointOverride
        );
        if (restResult.ok) {
          rawRows = restResult.rawRows;
          sourceLabel = restResult.sourceLabel;
          detectedSourceKind = 'rest';
          if (lookup.users.length === 0) {
            const freshRestLookup = await fetchImagicleUsersDirectory(connector, diagnostics);
            if (freshRestLookup.users.length > 0) {
              lookup = freshRestLookup;
              await saveImagicleDirectoryCacheInDb(connector.id, freshRestLookup.users);
            }
          }
        } else {
          noEndpointMatched = true;
          sourceLabel = 'No matching CDR / SOAP endpoint responded (see diagnostics)';
        }
      }
    } else {
      const restResult = await fetchCdrViaRest(
        connector,
        upstreamFetchFromDate,
        upstreamFetchToDate,
        diagnostics,
        endpointOverride
      );
      if (restResult.ok) {
        rawRows = restResult.rawRows;
        sourceLabel = restResult.sourceLabel;
        detectedSourceKind = 'rest';
      } else {
        const soapResult = await fetchCdrViaSoap(
          connector,
          upstreamFetchFromDate,
          upstreamFetchToDate,
          diagnostics,
          endpointOverride
        );
        if (soapResult.ok) {
          rawRows = soapResult.rawRows;
          summaryRowsRaw = soapResult.summaryRows;
          sourceLabel = soapResult.sourceLabel;
          detectedSourceKind = 'soap';
        } else if (restResult.authRejected || soapResult.authRejected) {
          const code = restResult.authCode || soapResult.authCode || 401;
          const ntlmNote = soapResult.ntlmChallenge
            ? ` (IIS requested "${soapResult.ntlmChallenge}". Enable Basic Authentication on IIS.)`
            : '';
          throw new Error(
            code === 403
              ? `Imagicle server denied access (HTTP 403). Verify that the configured API user has Call Analytics & WebAPI permissions enabled.${ntlmNote}`
              : `Imagicle server rejected authentication (HTTP 401). Verify username/password or API token in Settings -> API.${ntlmNote}`
          );
        } else {
          noEndpointMatched = true;
          sourceLabel = 'No matching CDR endpoint responded (see diagnostics)';
        }
      }
    }

    // 3. Normalize per-call records using batch-inferred timezone strategy, merge duplicates, and persist into PostgreSQL
    const effectiveCdrTimezoneMode = resolveEffectiveCdrTimezoneMode(settings.cdrTimezoneMode, connector.tags);
    const tsStrategy = inferImagicleBatchTimeZoneStrategy(rawRows, {
      cdrTimezoneMode: effectiveCdrTimezoneMode,
      sourceKind: detectedSourceKind,
    });
    const knownExtSet = new Set<string>(Array.from(lookup.byExt.keys()));
    const rawNormalized: ImagicleCallRecord[] = [];
    rawRows.forEach((row, idx) => {
      const norm = normalizeCdrRow(row, idx, lookup, knownExtSet, tsStrategy);
      if (norm) rawNormalized.push(norm);
    });
    const normalizedCalls = deduplicateImagicleCallRecords(rawNormalized);

    let insertedNewCount = 0;
    let totalStoredCalls = bounds.totalCount;
    let earliestCallMs = bounds.earliestCallMs;
    let watermarkCallMs = bounds.watermarkCallMs;
    let totalSnapshots = settings.totalStoredSummarySnapshots;
    let isSummaryOnly = false;

    const upgradingParser = (settings.parserRevision || 0) < IMAGICLE_PARSER_REVISION;
    if (normalizedCalls.length > 0) {
      if (upgradingParser || effectiveMode === 'full') {
        await cleanupAllImagicleSyntheticRecordsFromDb(connector.id);
      }
      const upsertRes = await upsertImagicleCallRecordsInDb(connector.id, normalizedCalls);
      insertedNewCount = upsertRes.insertedCount;
      totalStoredCalls = upsertRes.totalStoredCount;
      earliestCallMs = upsertRes.earliestCallMs;
      watermarkCallMs = upsertRes.watermarkCallMs;
    } else if (summaryRowsRaw.length > 0 || (rawRows.length > 0 && !/calllist|getcalls/i.test(sourceLabel))) {
      // Aggregated summary SOAP operation (e.g. WsGetGroupQueryByCondition / WsGetUserQueryByCondition)
      isSummaryOnly = true;
      const sourceRows = summaryRowsRaw.length > 0 ? summaryRowsRaw : rawRows;
      const winKey = buildSummaryWindowKey(
        params.rangeForSummary || '30d',
        fetchFromDate,
        fetchToDate,
        endpointOverride
      );
      const snapRes = await upsertImagicleSummarySnapshotInDb(connector.id, {
        windowKey: winKey,
        fromMs: fetchFromDate.getTime(),
        toMs: fetchToDate.getTime(),
        operationName: urlCtx.explicitSoapOp || 'SummaryQuery',
        sourceLabel,
        rows: sourceRows,
      });
      totalSnapshots = snapRes.totalSnapshots;
      insertedNewCount = sourceRows.length;
    } else if (rawRows.length > 0) {
      // CallList returned raw XML rows, but none matched a recognizable timestamp column — surface exact XML keys for diagnostics
      const sampleKeys = Object.keys(rawRows[0] || {}).slice(0, 30).join(', ');
      diagnostics.push({
        category: 'cdr_soap',
        endpoint: `${sourceLabel} [CDR Parser]`,
        ok: false,
        httpCode: 200,
        latencyMs: 0,
        recordCount: rawRows.length,
        error: `Fetched ${rawRows.length} XML rows but 0 had a recognized timestamp. Columns: ${sampleKeys}`,
      });
    }

    const completedAtMs = Date.now();
    const durationMs = Math.max(1, completedAtMs - startedAtMs);
    const nextSyncAt =
      settings.autoSyncEnabled && settings.syncIntervalMinutes > 0
        ? new Date(completedAtMs + settings.syncIntervalMinutes * 60_000).toISOString()
        : null;

    // Only mark the full fetchFromDate as covered when we actually queried via an explicit multi-day
    // date-range method (or got rows spanning > 24h). Otherwise store the true earliestCallMs from DB
    // so switching to 7d/30d/90d/180d never falsely skips historical backfill!
    const fetchedSpanMs =
      normalizedCalls.length >= 2
        ? normalizedCalls[0].startedAtMs - normalizedCalls[normalizedCalls.length - 1].startedAtMs
        : 0;
    const requestedWideSpan = fetchToDate.getTime() - fetchFromDate.getTime() >= 3 * 86_400_000;
    const usedExplicitDateRange =
      /PeriodByConditions|REST|Custom/i.test(sourceLabel) ||
      fetchedSpanMs >= 24 * 3600_000 ||
      !requestedWideSpan;

    const earliestCandidates = [
      earliestCallMs,
      usedExplicitDateRange ? settings.earliestCallMs : null,
      (effectiveMode === 'full' || params.explicitFromDate) && usedExplicitDateRange
        ? fetchFromDate.getTime()
        : null,
    ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
    const coveredEarliestMs =
      earliestCandidates.length > 0 ? Math.min(...earliestCandidates) : earliestCallMs;

    const upgradeCoveredToNow =
      !upgradingParser ||
      fetchToDate.getTime() >= Math.max(nowDate.getTime() - 3_600_000, bounds.watermarkCallMs || 0);
    const shouldAdvanceParserRevision =
      !noEndpointMatched &&
      !isSummaryOnly &&
      (effectiveMode === 'full'
        ? (usedExplicitDateRange || !requestedWideSpan) && upgradeCoveredToNow
        : bounds.totalCount === 0 ||
          (settings.parserRevision || 0) >= IMAGICLE_PARSER_REVISION);

    const updatedSettings = await upsertImagicleSyncSettingsInDb(connector.id, {
      lastSyncCompletedAt: new Date(completedAtMs).toISOString(),
      lastSyncStatus: 'success',
      lastSyncMode: effectiveMode,
      lastSyncTrigger: trigger,
      lastSyncError: null,
      lastSyncDurationMs: durationMs,
      lastSyncedNewCount: insertedNewCount,
      totalStoredCalls,
      totalStoredSummarySnapshots: totalSnapshots,
      watermarkCallMs,
      earliestCallMs: coveredEarliestMs,
      lastSourceLabel: sourceLabel || settings.lastSourceLabel,
      lastIsSummaryOnly: isSummaryOnly,
      consecutiveFailures: 0,
      nextSyncAt,
      parserRevision: shouldAdvanceParserRevision
        ? IMAGICLE_PARSER_REVISION
        : settings.parserRevision || 0,
    });

    invalidateImagicleCache(connector.id);
    const syncStatus = await buildSyncStatusPayload(connector, updatedSettings);

    return {
      ok: !noEndpointMatched,
      connectorId: connector.id,
      mode: effectiveMode,
      trigger,
      fetchedCount: rawRows.length > 0 ? rawRows.length : summaryRowsRaw.length,
      fetchedRawCount: rawRows.length,
      insertedNewCount,
      insertedOrUpdatedCount: insertedNewCount,
      totalStoredCalls,
      isSummaryOnly,
      sourceLabel,
      durationMs,
      fromIso: fetchFromDate.toISOString(),
      toIso: fetchToDate.toISOString(),
      syncStatus,
      diagnostics,
      noEndpointMatched,
    };
  } catch (err: any) {
    const errMsg = String(err?.message || 'Imagicle sync failed');
    const completedAtMs = Date.now();
    const nextRetryMs =
      settings.autoSyncEnabled && settings.syncIntervalMinutes > 0
        ? completedAtMs + Math.max(5, settings.syncIntervalMinutes) * 60_000
        : null;

    await upsertImagicleSyncSettingsInDb(connector.id, {
      lastSyncCompletedAt: new Date(completedAtMs).toISOString(),
      lastSyncStatus: 'error',
      lastSyncMode: effectiveMode,
      lastSyncTrigger: trigger,
      lastSyncError: errMsg.slice(0, 600),
      lastSyncDurationMs: Math.max(1, completedAtMs - startedAtMs),
      consecutiveFailures: (settings.consecutiveFailures || 0) + 1,
      nextSyncAt: nextRetryMs ? new Date(nextRetryMs).toISOString() : null,
    });

    throw err;
  }
}

export async function triggerImagicleConnectorSync(params: {
  connectorId: string;
  mode?: 'incremental' | 'full';
  trigger?: 'auto' | 'manual' | 'startup';
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
}): Promise<ImagicleSyncRunResult> {
  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(params.connectorId);
  if (!connector || !isImagicleConnectorRecord(connector)) {
    throw new Error(`Imagicle connector "${params.connectorId}" was not found or is disabled.`);
  }

  const existing = imagicleSyncInFlight.get(connector.id);
  if (existing) {
    return existing;
  }

  const win =
    params.from || params.to || params.range
      ? resolveImagicleDateWindow({ range: params.range, from: params.from, to: params.to })
      : null;

  const task = executeImagicleBackendSyncInternal({
    connector,
    mode: params.mode === 'full' ? 'full' : 'incremental',
    trigger: params.trigger || 'manual',
    rangeForSummary: win?.range,
    explicitFromDate: params.from ? win?.fromDate : undefined,
    explicitToDate: params.to ? win?.toDate : undefined,
    endpointOverride: params.endpointOverride,
  }).finally(() => {
    imagicleSyncInFlight.delete(connector.id);
  });

  imagicleSyncInFlight.set(connector.id, task);
  return task;
}

export function startImagicleSyncDaemon(): void {
  if (imagicleSyncDaemonTimer) return;
  const tick = async () => {
    try {
      const connectors = await listAvailableImagicleConnectors();
      const nowMs = Date.now();
      for (const c of connectors) {
        if (imagicleSyncInFlight.has(c.id)) continue;
        const st = await getImagicleSyncSettingsFromDb(c.id);
        if (!st.autoSyncEnabled || st.syncIntervalMinutes <= 0) continue;
        const nextMs = st.nextSyncAt ? Date.parse(st.nextSyncAt) : 0;
        const lastMs = st.lastSyncCompletedAt ? Date.parse(st.lastSyncCompletedAt) : 0;
        const due =
          (nextMs > 0 && nowMs >= nextMs) ||
          (nextMs === 0 && lastMs > 0 && nowMs - lastMs >= st.syncIntervalMinutes * 60_000);
        if (!due) continue;
        void triggerImagicleConnectorSync({
          connectorId: c.id,
          mode: 'incremental',
          trigger: 'auto',
        }).catch((err: any) => {
          console.warn(`[Imagicle Auto-Sync] connector ${c.name} warning:`, err?.message || err);
        });
      }
    } catch {
      // ignore scheduler tick errors
    }
  };
  imagicleSyncDaemonTimer = setInterval(() => {
    void tick();
  }, 60_000);
  if (typeof imagicleSyncDaemonTimer.unref === 'function') {
    imagicleSyncDaemonTimer.unref();
  }
}

// ============================================================================
// Public Service Functions (PostgreSQL-First Historical Read + Incremental Sync)
// ============================================================================

async function collectImagicleBundleInternal(params: {
  connectorId: string;
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
  forceRefresh?: boolean;
  syncMode?: 'incremental' | 'full';
}): Promise<CachedImagicleBundle> {
  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(params.connectorId);
  if (!connector) {
    throw new Error(`Imagicle connector "${params.connectorId}" was not found.`);
  }
  if (!isImagicleConnectorRecord(connector)) {
    throw new Error(`Connector "${connector.name}" is disabled or not an Imagicle provider.`);
  }

  const win = resolveImagicleDateWindow({
    range: params.range,
    from: params.from,
    to: params.to,
  });

  const fromMs = win.fromDate.getTime();
  const toMs = win.toDate.getTime();
  const summaryWinKey = buildSummaryWindowKey(win.range, win.fromDate, win.toDate, params.endpointOverride);

  const [boundsBefore, settingsBefore, existingSummarySnap] = await Promise.all([
    getImagicleCallRecordsBoundsFromDb(connector.id),
    getImagicleSyncSettingsFromDb(connector.id),
    getImagicleSummarySnapshotFromDb(connector.id, summaryWinKey),
  ]);

  const effectiveTzMode = resolveEffectiveCdrTimezoneMode(settingsBefore.cdrTimezoneMode, connector.tags);
  const serverTz = getPanelServerTimeZoneInfo();
  const cacheKey = `${connector.id}::${win.range}::${win.range === 'custom' ? `${win.fromIso}_${win.toIso}` : ''}::${params.endpointOverride || ''}::${serverTz.timeZone}::${serverTz.utcOffsetMinutes}::rev${IMAGICLE_PARSER_REVISION}::tzm:${effectiveTzMode}`;
  const cached = !params.forceRefresh ? IMAGICLE_BUNDLE_CACHE.get(cacheKey) : undefined;
  if (cached && Date.now() - cached.cachedAtMs < IMAGICLE_CACHE_TTL_MS) {
    return cached;
  }

  let syncRunResult: ImagicleSyncRunResult | null = null;
  let servedFromDb = false;

  const hasStoredCalls = boundsBefore.totalCount > 0;
  const hasStoredSummaryForWindow =
    Boolean(existingSummarySnap && existingSummarySnap.rows.length > 0) &&
    !/calllist|getcalls/i.test(existingSummarySnap?.sourceLabel || '') &&
    existingSummarySnap!.rows.some((r, idx) => normalizeAggregatedSummaryRow(r, idx) !== null);
  // Heal poisoned coveredEarliestMs from earlier Today-only syncs: if DB currently only has calls
  // from the last 48 hours while settings.earliestCallMs claimed much older coverage without an
  // explicit multi-day source, use the real DB earliestCallMs so 7d/30d/90d/180d triggers backfill!
  const dbOnlyHasRecentTwoDays =
    boundsBefore.earliestCallMs !== null &&
    boundsBefore.earliestCallMs > Date.now() - 48 * 3600 * 1000;
  const settingsClaimedMuchOlder =
    settingsBefore.earliestCallMs !== null &&
    boundsBefore.earliestCallMs !== null &&
    boundsBefore.earliestCallMs - settingsBefore.earliestCallMs > 36 * 3600 * 1000;
  const lastSourceWasExplicitPeriod = /PeriodByConditions|REST/i.test(settingsBefore.lastSourceLabel || '');
  const staleTodayOnlyCoverage =
    dbOnlyHasRecentTwoDays && settingsClaimedMuchOlder && !lastSourceWasExplicitPeriod;

  const coveredEarliestMs = staleTodayOnlyCoverage
    ? boundsBefore.earliestCallMs
    : settingsBefore.earliestCallMs !== null && boundsBefore.earliestCallMs !== null
    ? Math.min(settingsBefore.earliestCallMs, boundsBefore.earliestCallMs)
    : settingsBefore.earliestCallMs ?? boundsBefore.earliestCallMs;
  const requestsOlderThanStored =
    hasStoredCalls &&
    coveredEarliestMs !== null &&
    fromMs < coveredEarliestMs - 24 * 3600 * 1000;
  const needsParserRevisionUpgrade =
    hasStoredCalls &&
    (settingsBefore.parserRevision || 0) < IMAGICLE_PARSER_REVISION &&
    !settingsBefore.lastIsSummaryOnly;

  const shouldSyncNow =
    Boolean(params.forceRefresh) ||
    (!hasStoredCalls && !hasStoredSummaryForWindow) ||
    (requestsOlderThanStored && !settingsBefore.lastIsSummaryOnly) ||
    needsParserRevisionUpgrade;

  if (shouldSyncNow) {
    // Decide incremental vs targeted backfill vs full resync
    const explicitMode: 'incremental' | 'full' =
      params.syncMode === 'full' || needsParserRevisionUpgrade
        ? 'full'
        : hasStoredCalls && !requestsOlderThanStored
        ? 'incremental'
        : 'full';

    const syncOpts: Parameters<typeof executeImagicleBackendSyncInternal>[0] = {
      connector,
      mode: explicitMode,
      trigger: params.forceRefresh ? 'manual' : 'auto',
      rangeForSummary: win.range,
      endpointOverride: params.endpointOverride,
      // When asking for older history than stored, upgrading CDR timestamp parsing, or summary-only custom window, fetch full span
      ...(requestsOlderThanStored || params.syncMode === 'full' || !hasStoredCalls || needsParserRevisionUpgrade
        ? {
            explicitFromDate:
              requestsOlderThanStored
                ? win.fromDate
                : new Date(
                    Math.min(
                      win.fromDate.getTime(),
                      boundsBefore.earliestCallMs || win.fromDate.getTime(),
                      Date.now() - Math.max(7, settingsBefore.initialBackfillDays || 90) * 86_400_000
                    )
                  ),
            explicitToDate:
              needsParserRevisionUpgrade || params.syncMode === 'full'
                ? new Date(Math.max(win.toDate.getTime(), boundsBefore.watermarkCallMs || 0, Date.now()))
                : win.toDate,
          }
        : {}),
    };

    const existingFlight = imagicleSyncInFlight.get(connector.id);
    if (existingFlight) {
      syncRunResult = await existingFlight;
    } else {
      const p = executeImagicleBackendSyncInternal(syncOpts).finally(() => {
        imagicleSyncInFlight.delete(connector.id);
      });
      imagicleSyncInFlight.set(connector.id, p);
      syncRunResult = await p;
    }
  } else {
    servedFromDb = true;
    // Background non-blocking incremental refresh if sync interval elapsed
    if (settingsBefore.autoSyncEnabled && settingsBefore.syncIntervalMinutes > 0) {
      const lastMs = settingsBefore.lastSyncCompletedAt
        ? Date.parse(settingsBefore.lastSyncCompletedAt)
        : 0;
      if (lastMs > 0 && Date.now() - lastMs >= settingsBefore.syncIntervalMinutes * 60_000) {
        void triggerImagicleConnectorSync({
          connectorId: connector.id,
          mode: 'incremental',
          trigger: 'auto',
          endpointOverride: params.endpointOverride,
        }).catch(() => {});
      }
    }
  }

  // Read historical calls, directory cache & all historically known internal department members from PostgreSQL
  const [storedCallsRaw, storedDirUsers, knownHistoricalMembers, storedSummaryAfter, syncStatus] = await Promise.all([
    queryImagicleCallRecordsFromDb(connector.id, fromMs, toMs),
    getImagicleDirectoryCacheFromDb(connector.id),
    getImagicleKnownMembersFromDb(connector.id),
    getImagicleSummarySnapshotFromDb(connector.id, summaryWinKey),
    syncRunResult
      ? Promise.resolve(syncRunResult.syncStatus)
      : buildSyncStatusPayload(connector),
  ]);

  const mergedDirectoryUsers: ImagicleDirectoryUser[] = Array.isArray(storedDirUsers)
    ? [...(storedDirUsers as ImagicleDirectoryUser[])]
    : [];
  const existingDirExts = new Set<string>();
  for (const du of mergedDirectoryUsers) {
    if (du.primaryExtension) existingDirExts.add(du.primaryExtension.toLowerCase());
    for (const ex of du.extensions || []) {
      if (ex) existingDirExts.add(ex.toLowerCase());
    }
  }
  for (const hm of knownHistoricalMembers) {
    const extLower = hm.extension.toLowerCase();
    if (existingDirExts.has(extLower)) continue;
    existingDirExts.add(extLower);
    mergedDirectoryUsers.push({
      key: extLower,
      username: '',
      displayName: hm.displayName || hm.extension,
      department: hm.department || '',
      email: '',
      primaryExtension: hm.extension,
      extensions: [hm.extension],
    });
  }
  const lookup = buildLookupFromDirectoryUsers(mergedDirectoryUsers);
  const readKnownExtSet = new Set<string>(Array.from(lookup.byExt.keys()));

  // Re-classify already-stored DB calls strictly by participant internal vs external numbers so historical
  // records immediately reflect accurate Internal / External Outbound / External Inbound without full re-sync.
  const normalizedCalls = deduplicateImagicleCallRecords(storedCallsRaw as ImagicleCallRecord[]).map((c) => {
    const cls = classifyImagicleCallDirectionAndScope(
      c.callerNumber,
      c.calleeNumber,
      readKnownExtSet,
      c.direction,
      c.scope
    );
    const callerIsInt = looksLikeInternalExtension(c.callerNumber, readKnownExtSet);
    const calleeIsInt = looksLikeInternalExtension(c.calleeNumber, readKnownExtSet);
    const cleanCallerDept = callerIsInt ? c.callerDepartment : '';
    const cleanCalleeDept = calleeIsInt ? c.calleeDepartment : '';
    const cleanOwnerDept =
      cls.direction === 'inbound'
        ? cleanCalleeDept || c.ownerDepartment
        : cleanCallerDept || c.ownerDepartment;
    if (
      cls.direction === c.direction &&
      cls.scope === c.scope &&
      cleanCallerDept === c.callerDepartment &&
      cleanCalleeDept === c.calleeDepartment &&
      cleanOwnerDept === c.ownerDepartment
    ) {
      return c;
    }
    return {
      ...c,
      direction: cls.direction,
      scope: cls.scope,
      callerDepartment: cleanCallerDept,
      calleeDepartment: cleanCalleeDept,
      ownerDepartment: cleanOwnerDept,
    };
  });
  const diagnostics = [...(syncRunResult?.diagnostics || [])];
  if (normalizedCalls.length === 0 && syncStatus.totalStoredCalls > 0) {
    const serverTz = getPanelServerTimeZoneInfo();
    const earliestYmd = formatImagicleDateKeyInTimeZone(syncStatus.earliestCallAt, serverTz.timeZone, serverTz.utcOffsetMinutes) || '?';
    const wmYmd = formatImagicleDateKeyInTimeZone(syncStatus.watermarkCallAt, serverTz.timeZone, serverTz.utcOffsetMinutes) || '?';
    const fromYmd = formatImagicleDateKeyInTimeZone(win.fromIso, serverTz.timeZone, serverTz.utcOffsetMinutes) || '?';
    const toYmd = formatImagicleDateKeyInTimeZone(win.toIso, serverTz.timeZone, serverTz.utcOffsetMinutes) || '?';
    diagnostics.push({
      category: 'cdr_soap',
      endpoint: 'PostgreSQL Window Filter',
      ok: true,
      httpCode: 200,
      latencyMs: 0,
      recordCount: 0,
      error: `${syncStatus.totalStoredCalls} stored calls exist (${earliestYmd} .. ${wmYmd}) outside requested window (${fromYmd} .. ${toYmd}).`,
    });
  }
  const noEndpointMatched = Boolean(syncRunResult?.noEndpointMatched && normalizedCalls.length === 0 && !storedSummaryAfter);
  const sourceLabel =
    syncRunResult?.sourceLabel ||
    storedSummaryAfter?.sourceLabel ||
    syncStatus.lastSourceLabel ||
    'Direct Backend SOAP (PostgreSQL Historical Store)';

  let snapshot: ImagicleOverviewSnapshot;
  if (
    normalizedCalls.length === 0 &&
    storedSummaryAfter &&
    storedSummaryAfter.rows.length > 0 &&
    !/calllist|getcalls/i.test(storedSummaryAfter.sourceLabel || '')
  ) {
    const parsedSummaryRows = storedSummaryAfter.rows
      .map((r, idx) => normalizeAggregatedSummaryRow(r, idx))
      .filter((r): r is NormalizedSummaryRow => r !== null);

    if (parsedSummaryRows.length > 0) {
      snapshot = buildAnalyticsSnapshotFromSummaryRows({
        connector,
        range: win.range,
        fromDate: win.fromDate,
        toDate: win.toDate,
        apiSourceLabel: sourceLabel,
        summaryRows: parsedSummaryRows,
        lookup,
        diagnostics,
      });
    } else {
      snapshot = buildAnalyticsSnapshot({
        connector,
        range: win.range,
        fromDate: win.fromDate,
        toDate: win.toDate,
        apiSourceLabel: sourceLabel,
        calls: [],
        lookup,
        diagnostics,
        noEndpointMatched,
      });
    }
  } else {
    snapshot = buildAnalyticsSnapshot({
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
  }

  snapshot.servedFromDb = servedFromDb;
  snapshot.syncStatus = syncStatus;

  const bundle: CachedImagicleBundle = {
    connector,
    range: win.range,
    fromDate: win.fromDate,
    toDate: win.toDate,
    apiSourceLabel: sourceLabel,
    lookup,
    diagnostics,
    noEndpointMatched,
    snapshot,
    allCalls: normalizedCalls,
    cachedAtMs: Date.now(),
  };
  IMAGICLE_BUNDLE_CACHE.set(cacheKey, bundle);
  return bundle;
}

export interface ImagicleOverviewFilterOptions {
  department?: string;
  direction?: string;
  status?: string;
  q?: string;
}

function matchesImagicleUserSearch(u: ImagicleUserSummary, term: string): boolean {
  return (
    u.displayName.toLowerCase().includes(term) ||
    u.username.toLowerCase().includes(term) ||
    u.primaryExtension.toLowerCase().includes(term) ||
    u.department.toLowerCase().includes(term) ||
    u.extensions.some((ex) => ex.toLowerCase().includes(term))
  );
}

function buildFilteredSnapshotFromBundle(
  bundle: CachedImagicleBundle,
  filters: ImagicleOverviewFilterOptions
): ImagicleOverviewSnapshot {
  const dept = String(filters.department || '').trim();
  const dirRaw = String(filters.direction || 'all').trim().toLowerCase();
  const dir: 'all' | 'internal' | 'outbound' | 'inbound' =
    dirRaw === 'internal' || dirRaw === 'outbound' || dirRaw === 'inbound' ? dirRaw : 'all';
  const stRaw = String(filters.status || 'all').trim().toLowerCase();
  const st: 'all' | 'answered' | 'missed' =
    stRaw === 'answered' || stRaw === 'missed' ? stRaw : 'all';
  const qLower = String(filters.q || '').trim().toLowerCase();

  if (!dept && dir === 'all' && st === 'all' && !qLower) {
    return bundle.snapshot;
  }

  // Fallback for Summary-Only legacy SOAP mode (no per-call CDRs)
  if (bundle.snapshot.isSummaryOnly && bundle.allCalls.length === 0) {
    const base = bundle.snapshot;
    let fUsers = base.users.filter((u) => {
      if (dept && u.department !== dept) return false;
      if (qLower && !matchesImagicleUserSearch(u, qLower)) return false;
      return true;
    });
    let fDepts = base.departmentStats.filter((d) => {
      if (dept && d.department !== dept) return false;
      if (
        qLower &&
        !d.department.toLowerCase().includes(qLower) &&
        !(d.topUserName || '').toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });

    const mapSummaryUser = (u: ImagicleUserSummary): ImagicleUserSummary => {
      const incInternal = dir === 'all' || dir === 'internal';
      const incOutExt = dir === 'all' || dir === 'outbound';
      const incIn = dir === 'all' || dir === 'inbound';
      const intOut = incInternal ? u.internalOutboundCalls : 0;
      const extOut = incOutExt ? u.externalOutboundCalls : 0;
      const inAns = incIn && st !== 'missed' ? u.answeredInboundCalls : 0;
      const inMiss = incIn && st !== 'answered' ? u.missedInboundCalls : 0;
      const inTot = inAns + inMiss;
      const outTot = intOut + extOut;
      const totCalls = st === 'missed' ? inMiss : outTot + inTot;
      return {
        ...u,
        totalCalls: totCalls,
        outboundCalls: st === 'missed' ? 0 : outTot,
        internalOutboundCalls: st === 'missed' ? 0 : intOut,
        externalOutboundCalls: st === 'missed' ? 0 : extOut,
        inboundCalls: inTot,
        externalInboundCalls: inTot,
        answeredInboundCalls: inAns,
        missedInboundCalls: inMiss,
        missedRatePct: inTot > 0 ? Math.round((inMiss / inTot) * 1000) / 10 : 0,
      };
    };

    fUsers = fUsers.map(mapSummaryUser);
    fDepts = fDepts.map((d) => {
      const intC = dir === 'all' || dir === 'internal' ? (st === 'missed' ? 0 : d.internalCalls) : 0;
      const extOutC = dir === 'all' || dir === 'outbound' ? (st === 'missed' ? 0 : d.externalOutboundCalls) : 0;
      const extInC = dir === 'all' || dir === 'inbound' ? d.externalInboundCalls : 0;
      const rawTot = intC + extOutC + extInC;
      const missC = st === 'answered' ? 0 : Math.min(d.missedCalls, rawTot);
      const ansC = st === 'missed' ? 0 : Math.max(0, rawTot - missC);
      const tot = st === 'missed' ? missC : st === 'answered' ? ansC : rawTot;
      return {
        ...d,
        totalCalls: tot,
        internalCalls: intC,
        externalOutboundCalls: extOutC,
        externalInboundCalls: extInC,
        answeredCalls: ansC,
        missedCalls: missC,
        missedRatePct: tot > 0 ? Math.round((missC / tot) * 1000) / 10 : 0,
      };
    });

    const sumFromDepts = !qLower && (!dept || fDepts.length > 0);
    const totalCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.totalCalls, 0)
      : fUsers.reduce((s, u) => s + u.totalCalls, 0);
    const answeredCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.answeredCalls, 0)
      : fUsers.reduce((s, u) => s + u.outboundCalls + u.answeredInboundCalls, 0);
    const missedCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.missedCalls, 0)
      : fUsers.reduce((s, u) => s + u.missedInboundCalls, 0);
    const internalCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.internalCalls, 0)
      : fUsers.reduce((s, u) => s + u.internalOutboundCalls, 0);
    const externalOutboundCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.externalOutboundCalls, 0)
      : fUsers.reduce((s, u) => s + u.externalOutboundCalls, 0);
    const externalInboundCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.externalInboundCalls, 0)
      : fUsers.reduce((s, u) => s + u.externalInboundCalls, 0);
    const externalCalls = externalOutboundCalls + externalInboundCalls;
    const totalDurationSec = fUsers.reduce((s, u) => s + u.totalDurationSec, 0);
    const maxDurationSec = fUsers.reduce((m, u) => Math.max(m, u.maxDurationSec), 0);
    const activeUsers = fUsers.filter((u) => u.totalCalls > 0);

    return {
      ...base,
      totalRawCallsFetched: totalCalls,
      summary: {
        ...base.summary,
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
        uniqueUsersCount: activeUsers.length,
        uniqueDepartmentsCount: fDepts.filter((d) => d.totalCalls > 0).length,
      },
      topCallees: [...activeUsers].filter((u) => u.inboundCalls > 0).sort((a, b) => b.inboundCalls - a.inboundCalls).slice(0, 25),
      topInternalCallers: [...activeUsers].filter((u) => u.internalOutboundCalls > 0).sort((a, b) => b.internalOutboundCalls - a.internalOutboundCalls).slice(0, 25),
      topExternalCallers: [...activeUsers].filter((u) => u.externalOutboundCalls > 0).sort((a, b) => b.externalOutboundCalls - a.externalOutboundCalls).slice(0, 25),
      topCallers: [...activeUsers].filter((u) => u.outboundCalls > 0).sort((a, b) => b.outboundCalls - a.outboundCalls).slice(0, 25),
      highestMissedUsers: [...activeUsers].filter((u) => u.missedInboundCalls > 0).sort((a, b) => b.missedRatePct - a.missedRatePct || b.missedInboundCalls - a.missedInboundCalls).slice(0, 30),
      departmentStats: fDepts,
      users: fUsers.sort((a, b) => b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName)),
    };
  }

  const filteredCalls = filterImagicleBundleCalls(bundle, {
    department: filters.department,
    direction: filters.direction,
    status: filters.status,
    q: filters.q,
  });

  const built = buildAnalyticsSnapshot({
    connector: bundle.connector,
    range: bundle.range,
    fromDate: bundle.fromDate,
    toDate: bundle.toDate,
    apiSourceLabel: bundle.apiSourceLabel,
    calls: filteredCalls,
    lookup: bundle.lookup,
    diagnostics: bundle.diagnostics,
    noEndpointMatched: false,
  });

  let finalUsers = built.users;
  if (dept) {
    finalUsers = finalUsers.filter((u) => u.department === dept);
  }
  if (qLower) {
    const directMatches = finalUsers.filter((u) => matchesImagicleUserSearch(u, qLower));
    if (directMatches.length > 0) {
      finalUsers = directMatches;
    } else {
      finalUsers = finalUsers.filter((u) => u.totalCalls > 0);
    }
  }
  if (dir !== 'all' || st !== 'all') {
    finalUsers = finalUsers.filter((u) => u.totalCalls > 0);
  }

  let finalDepts = built.departmentStats;
  if (dept) {
    finalDepts = finalDepts.filter((d) => d.department === dept);
  } else if (qLower) {
    const directDeptMatches = finalDepts.filter(
      (d) =>
        d.department.toLowerCase().includes(qLower) ||
        (d.topUserName || '').toLowerCase().includes(qLower)
    );
    if (directDeptMatches.length > 0) {
      finalDepts = directDeptMatches;
    } else {
      finalDepts = finalDepts.filter((d) => d.totalCalls > 0);
    }
  } else if (dir !== 'all' || st !== 'all') {
    finalDepts = finalDepts.filter((d) => d.totalCalls > 0);
  }

  const activeUsers = finalUsers.filter((u) => u.totalCalls > 0);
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
      const aQualified = a.inboundCalls >= 3 ? 1 : 0;
      const bQualified = b.inboundCalls >= 3 ? 1 : 0;
      if (aQualified !== bQualified) return bQualified - aQualified;
      if (b.missedRatePct !== a.missedRatePct) return b.missedRatePct - a.missedRatePct;
      return b.missedInboundCalls - a.missedInboundCalls;
    })
    .slice(0, 30);

  return {
    ...built,
    servedFromDb: bundle.snapshot.servedFromDb,
    syncStatus: bundle.snapshot.syncStatus,
    summary: {
      ...built.summary,
      uniqueUsersCount: activeUsers.length,
      uniqueDepartmentsCount: finalDepts.filter((d) => d.totalCalls > 0).length,
    },
    users: finalUsers,
    departmentStats: finalDepts,
    topCallees,
    topInternalCallers,
    topExternalCallers,
    topCallers,
    highestMissedUsers,
  };
}

function filterImagicleBundleCalls(
  bundle: CachedImagicleBundle,
  filters: {
    department?: string;
    direction?: string;
    status?: string;
    q?: string;
  }
): ImagicleCallRecord[] {
  const dept = String(filters.department || '').trim();
  const dir = String(filters.direction || 'all').trim().toLowerCase() || 'all';
  const st = String(filters.status || 'all').trim().toLowerCase() || 'all';
  const qLower = String(filters.q || '').trim().toLowerCase();

  if (!dept && dir === 'all' && st === 'all' && !qLower) {
    return bundle.allCalls;
  }

  return bundle.allCalls.filter((c) => {
    if (dept) {
      const cDept = c.callerDepartment || bundle.lookup.byExt.get(c.callerNumber.toLowerCase())?.department || '';
      const dDept = c.calleeDepartment || bundle.lookup.byExt.get(c.calleeNumber.toLowerCase())?.department || '';
      if (c.ownerDepartment !== dept && cDept !== dept && dDept !== dept) {
        return false;
      }
    }
    if (dir !== 'all' && c.direction !== dir) return false;
    if (st !== 'all' && c.status !== st) return false;
    if (qLower) {
      const dirLabel =
        c.direction === 'internal'
          ? 'internal داخلی سازمان'
          : c.direction === 'outbound'
          ? 'outbound external out خروجی بیرون سازمان'
          : c.scope === 'external'
          ? 'inbound external in ورودی بیرون سازمان'
          : 'inbound ورودی';
      const statusLabel =
        c.status === 'answered' ? 'answered پاسخ داده شده' : 'missed unanswered بی پاسخ بی‌پاسخ';
      const callerDirUser = bundle.lookup.byExt.get(c.callerNumber.toLowerCase());
      const calleeDirUser = bundle.lookup.byExt.get(c.calleeNumber.toLowerCase());
      const matches =
        c.callerNumber.toLowerCase().includes(qLower) ||
        c.callerName.toLowerCase().includes(qLower) ||
        c.calleeNumber.toLowerCase().includes(qLower) ||
        c.calleeName.toLowerCase().includes(qLower) ||
        c.ownerDisplayName.toLowerCase().includes(qLower) ||
        c.ownerDepartment.toLowerCase().includes(qLower) ||
        c.callerDepartment.toLowerCase().includes(qLower) ||
        c.calleeDepartment.toLowerCase().includes(qLower) ||
        c.trunk.toLowerCase().includes(qLower) ||
        (callerDirUser?.username || '').toLowerCase().includes(qLower) ||
        (callerDirUser?.displayName || '').toLowerCase().includes(qLower) ||
        (calleeDirUser?.username || '').toLowerCase().includes(qLower) ||
        (calleeDirUser?.displayName || '').toLowerCase().includes(qLower) ||
        dirLabel.includes(qLower) ||
        statusLabel.includes(qLower);
      if (!matches) return false;
    }
    return true;
  });
}

function matchesImagicleDurationBucketServer(
  durationSec: number,
  bucketKey: ImagicleDurationBucketKey
): boolean {
  const sec = Math.max(0, Number(durationSec || 0));
  if (bucketKey === 'lt1m') return sec < 60;
  if (bucketKey === '1to5m') return sec >= 60 && sec < 300;
  if (bucketKey === '5to15m') return sec >= 300 && sec < 900;
  return sec >= 900;
}

export async function collectImagicleOverview(params: {
  connectorId: string;
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
  forceRefresh?: boolean;
  syncMode?: 'incremental' | 'full';
  department?: string;
  direction?: string;
  status?: string;
  q?: string;
}): Promise<ImagicleOverviewSnapshot> {
  const bundle = await collectImagicleBundleInternal(params);
  return buildFilteredSnapshotFromBundle(bundle, {
    department: params.department,
    direction: params.direction,
    status: params.status,
    q: params.q,
  });
}

function summarizeImagicleCallSlice(
  bundle: CachedImagicleBundle,
  sliceCalls: ImagicleCallRecord[],
  totalOrgCallsInScope: number,
  dept: string
): Omit<ImagicleDurationBucketDetailPayload, 'bucketKey'> {
  const knownExtSet = new Set<string>(bundle.lookup.byExt.keys());
  const userRows = new Map<string, ImagicleDurationBucketUserRow>();

  const ensureRow = (
    key: string,
    fallbackName: string,
    fallbackExt: string,
    fallbackDept: string
  ): ImagicleDurationBucketUserRow => {
    const cleanKey = key.toLowerCase();
    const existing = userRows.get(cleanKey);
    if (existing) return existing;
    const baseUser =
      bundle.lookup.byExt.get(cleanKey) ||
      (fallbackExt ? bundle.lookup.byExt.get(fallbackExt.toLowerCase()) : undefined) ||
      bundle.lookup.users.find((u) => u.key.toLowerCase() === cleanKey);
    const created: ImagicleDurationBucketUserRow = {
      key: baseUser?.key || cleanKey,
      displayName: baseUser?.displayName || fallbackName || fallbackExt || cleanKey,
      username: baseUser?.username || '',
      primaryExtension: baseUser?.primaryExtension || fallbackExt || cleanKey,
      extensions: baseUser?.extensions?.length
        ? [...baseUser.extensions]
        : fallbackExt
        ? [fallbackExt]
        : [],
      department: baseUser?.department || fallbackDept || 'Unassigned',
      totalCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
      inboundCalls: 0,
      outboundCalls: 0,
      internalCalls: 0,
      externalCalls: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      minDurationSec: 0,
      maxDurationSec: 0,
      sharePct: 0,
      totalCost: 0,
      lastCallAt: null,
    };
    userRows.set(cleanKey, created);
    return created;
  };

  let answeredCalls = 0;
  let missedCalls = 0;
  let internalCalls = 0;
  let externalCalls = 0;
  let totalDurationSec = 0;
  let maxDurationSec = 0;

  for (const call of sliceCalls) {
    if (call.status === 'answered') answeredCalls += 1;
    else missedCalls += 1;
    if (call.scope === 'internal') internalCalls += 1;
    else externalCalls += 1;
    totalDurationSec += call.durationSec;
    if (call.durationSec > maxDurationSec) maxDurationSec = call.durationSec;

    const callerInternal =
      Boolean(bundle.lookup.byExt.get(call.callerNumber.toLowerCase())) ||
      looksLikeInternalExtension(call.callerNumber, knownExtSet);
    const calleeInternal =
      Boolean(bundle.lookup.byExt.get(call.calleeNumber.toLowerCase())) ||
      looksLikeInternalExtension(call.calleeNumber, knownExtSet);

    let callerRow: ImagicleDurationBucketUserRow | null = null;
    if (callerInternal && call.callerNumber !== 'Unknown') {
      const cKey = (
        bundle.lookup.byExt.get(call.callerNumber.toLowerCase())?.key ||
        call.callerNumber ||
        call.callerName
      ).toLowerCase();
      callerRow = ensureRow(cKey, call.callerName, call.callerNumber, call.callerDepartment);
      callerRow.totalCalls += 1;
      callerRow.outboundCalls += 1;
      if (call.scope === 'internal') callerRow.internalCalls += 1;
      else callerRow.externalCalls += 1;
      if (call.status === 'answered') callerRow.answeredCalls += 1;
      else callerRow.missedCalls += 1;
      callerRow.totalDurationSec += call.durationSec;
      callerRow.minDurationSec =
        callerRow.minDurationSec === 0
          ? call.durationSec
          : Math.min(callerRow.minDurationSec, call.durationSec);
      if (call.durationSec > callerRow.maxDurationSec) {
        callerRow.maxDurationSec = call.durationSec;
      }
      callerRow.totalCost += call.cost;
      if (!callerRow.lastCallAt || call.startedAt > callerRow.lastCallAt) {
        callerRow.lastCallAt = call.startedAt;
      }
    }

    if (calleeInternal && call.calleeNumber !== 'Unknown') {
      const dKey = (
        bundle.lookup.byExt.get(call.calleeNumber.toLowerCase())?.key ||
        call.calleeNumber ||
        call.calleeName
      ).toLowerCase();
      const calleeRow = ensureRow(dKey, call.calleeName, call.calleeNumber, call.calleeDepartment);
      if (!callerRow || callerRow.key !== calleeRow.key) {
        calleeRow.totalCalls += 1;
        if (call.scope === 'internal') calleeRow.internalCalls += 1;
        else calleeRow.externalCalls += 1;
        if (call.status === 'answered') calleeRow.answeredCalls += 1;
        else calleeRow.missedCalls += 1;
        calleeRow.totalDurationSec += call.durationSec;
        calleeRow.minDurationSec =
          calleeRow.minDurationSec === 0
            ? call.durationSec
            : Math.min(calleeRow.minDurationSec, call.durationSec);
        if (call.durationSec > calleeRow.maxDurationSec) {
          calleeRow.maxDurationSec = call.durationSec;
        }
      }
      calleeRow.inboundCalls += 1;
      if (!calleeRow.lastCallAt || call.startedAt > calleeRow.lastCallAt) {
        calleeRow.lastCallAt = call.startedAt;
      }
    }
  }

  const totalMatchingCalls = sliceCalls.length;
  let finalUsers = Array.from(userRows.values())
    .filter((u) => Boolean(u.username) || looksLikeInternalExtension(u.primaryExtension || u.key, knownExtSet))
    .map((u) => ({
      ...u,
      avgDurationSec: u.totalCalls > 0 ? Math.round(u.totalDurationSec / u.totalCalls) : 0,
      sharePct:
        totalMatchingCalls > 0 ? Math.round((u.totalCalls / totalMatchingCalls) * 1000) / 10 : 0,
      totalCost: Math.round(u.totalCost * 100) / 100,
    }));

  if (dept) {
    finalUsers = finalUsers.filter((u) => u.department === dept);
  }
  finalUsers.sort(
    (a, b) =>
      b.totalCalls - a.totalCalls ||
      b.totalDurationSec - a.totalDurationSec ||
      a.displayName.localeCompare(b.displayName)
  );

  return {
    isSummaryOnly: false,
    totalMatchingCalls,
    totalOrgCallsInScope,
    pctOfCalls:
      totalOrgCallsInScope > 0
        ? Math.round((totalMatchingCalls / totalOrgCallsInScope) * 1000) / 10
        : 0,
    answeredCalls,
    missedCalls,
    internalCalls,
    externalCalls,
    totalDurationSec,
    avgDurationSec: totalMatchingCalls > 0 ? Math.round(totalDurationSec / totalMatchingCalls) : 0,
    maxDurationSec,
    uniqueUsersCount: finalUsers.length,
    users: finalUsers,
    calls: [...sliceCalls].sort((a, b) => b.startedAtMs - a.startedAtMs).slice(0, 1500),
  };
}

export async function collectImagicleDurationBucketUsers(params: {
  connectorId: string;
  bucketKey: ImagicleDurationBucketKey;
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
  department?: string;
  direction?: string;
  status?: string;
  q?: string;
}): Promise<ImagicleDurationBucketDetailPayload> {
  const bundle = await collectImagicleBundleInternal(params);
  const dept = String(params.department || '').trim();
  const serverTz = getPanelServerTimeZoneInfo();
  const tzFields = {
    serverTimeZone: bundle.snapshot.serverTimeZone || serverTz.timeZone,
    serverUtcOffsetMinutes: bundle.snapshot.serverUtcOffsetMinutes ?? serverTz.utcOffsetMinutes,
    serverTimeZoneLabel: bundle.snapshot.serverTimeZoneLabel || serverTz.label,
  };

  if (bundle.snapshot.isSummaryOnly && bundle.allCalls.length === 0) {
    return {
      bucketKey: params.bucketKey,
      isSummaryOnly: true,
      totalMatchingCalls: 0,
      totalOrgCallsInScope: bundle.snapshot.summary.totalCalls,
      pctOfCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
      internalCalls: 0,
      externalCalls: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      maxDurationSec: 0,
      uniqueUsersCount: 0,
      users: [],
      calls: [],
      ...tzFields,
    };
  }

  const scopedCalls = filterImagicleBundleCalls(bundle, {
    department: params.department,
    direction: params.direction,
    status: params.status,
    q: params.q,
  });
  const bucketCalls = scopedCalls.filter((c) =>
    matchesImagicleDurationBucketServer(c.durationSec, params.bucketKey)
  );

  return {
    bucketKey: params.bucketKey,
    ...summarizeImagicleCallSlice(bundle, bucketCalls, scopedCalls.length, dept),
    ...tzFields,
  };
}

export async function collectImagicleHourBucketCalls(params: {
  connectorId: string;
  hour: number;
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
  department?: string;
  direction?: string;
  status?: string;
  q?: string;
}): Promise<ImagicleHourBucketDetailPayload> {
  const bundle = await collectImagicleBundleInternal(params);
  const dept = String(params.department || '').trim();
  const hr = Math.max(0, Math.min(23, Math.floor(Number(params.hour || 0))));
  const hourLabel = `${String(hr).padStart(2, '0')}:00 – ${String((hr + 1) % 24).padStart(2, '0')}:00`;
  const serverTz = getPanelServerTimeZoneInfo();
  const tzFields = {
    serverTimeZone: bundle.snapshot.serverTimeZone || serverTz.timeZone,
    serverUtcOffsetMinutes: bundle.snapshot.serverUtcOffsetMinutes ?? serverTz.utcOffsetMinutes,
    serverTimeZoneLabel: bundle.snapshot.serverTimeZoneLabel || serverTz.label,
  };

  if (bundle.snapshot.isSummaryOnly && bundle.allCalls.length === 0) {
    return {
      hour: hr,
      hourLabel,
      isSummaryOnly: true,
      totalMatchingCalls: 0,
      totalOrgCallsInScope: bundle.snapshot.summary.totalCalls,
      pctOfCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
      internalCalls: 0,
      externalCalls: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      maxDurationSec: 0,
      uniqueUsersCount: 0,
      users: [],
      calls: [],
      ...tzFields,
    };
  }

  const scopedCalls = filterImagicleBundleCalls(bundle, {
    department: params.department,
    direction: params.direction,
    status: params.status,
    q: params.q,
  });
  const hourCalls = scopedCalls.filter((c) => {
    const zp = getZonedDateParts(c.startedAtMs, tzFields.serverTimeZone, tzFields.serverUtcOffsetMinutes);
    return (zp?.hour ?? new Date(c.startedAtMs).getHours()) === hr;
  });

  return {
    hour: hr,
    hourLabel,
    ...summarizeImagicleCallSlice(bundle, hourCalls, scopedCalls.length, dept),
    ...tzFields,
  };
}

export async function collectImagicleExternalNumberCalls(params: {
  connectorId: string;
  externalNumber: string;
  range?: string;
  from?: string;
  to?: string;
  endpointOverride?: string;
  department?: string;
  direction?: string;
  status?: string;
  q?: string;
}): Promise<ImagicleExternalNumberDetailPayload> {
  const bundle = await collectImagicleBundleInternal(params);
  const dept = String(params.department || '').trim();
  const targetNum = String(params.externalNumber || '').trim();
  const targetLower = targetNum.toLowerCase();
  const serverTz = getPanelServerTimeZoneInfo();
  const tzFields = {
    serverTimeZone: bundle.snapshot.serverTimeZone || serverTz.timeZone,
    serverUtcOffsetMinutes: bundle.snapshot.serverUtcOffsetMinutes ?? serverTz.utcOffsetMinutes,
    serverTimeZoneLabel: bundle.snapshot.serverTimeZoneLabel || serverTz.label,
  };

  const matchedExternalStat = (bundle.snapshot.topExternalNumbers || []).find(
    (item) => String(item.number || '').trim().toLowerCase() === targetLower
  );

  if (bundle.snapshot.isSummaryOnly && bundle.allCalls.length === 0) {
    return {
      externalNumber: targetNum,
      externalLabel: matchedExternalStat?.label || '',
      isSummaryOnly: true,
      totalMatchingCalls: 0,
      totalOrgCallsInScope: bundle.snapshot.summary.totalCalls,
      pctOfCalls: 0,
      outboundCalls: 0,
      inboundCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
      internalCalls: 0,
      externalCalls: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      maxDurationSec: 0,
      totalCost: 0,
      firstCallAt: null,
      lastCallAt: null,
      uniqueUsersCount: 0,
      users: [],
      calls: [],
      ...tzFields,
    };
  }

  const scopedCalls = filterImagicleBundleCalls(bundle, {
    department: params.department,
    direction: params.direction,
    status: params.status,
    q: params.q,
  });

  const matchingCalls = scopedCalls.filter((call) => {
    if (call.scope !== 'external') return false;
    const extPartyNum = (call.direction === 'outbound' ? call.calleeNumber : call.callerNumber || '').trim().toLowerCase();
    if (extPartyNum === targetLower) return true;
    return (
      String(call.callerNumber || '').trim().toLowerCase() === targetLower ||
      String(call.calleeNumber || '').trim().toLowerCase() === targetLower
    );
  });

  let outboundCalls = 0;
  let inboundCalls = 0;
  let totalCost = 0;
  let firstCallMs = Infinity;
  let firstCallAt: string | null = null;
  let lastCallMs = -Infinity;
  let lastCallAt: string | null = null;
  let resolvedLabel = matchedExternalStat?.label || '';

  for (const call of matchingCalls) {
    if (call.direction === 'outbound') {
      outboundCalls += 1;
      if (!resolvedLabel && call.calleeName && call.calleeName.trim().toLowerCase() !== targetLower) {
        resolvedLabel = call.calleeName.trim();
      }
    } else {
      inboundCalls += 1;
      if (!resolvedLabel && call.callerName && call.callerName.trim().toLowerCase() !== targetLower) {
        resolvedLabel = call.callerName.trim();
      }
    }
    totalCost += Number(call.cost || 0);
    const ms = call.startedAtMs || Date.parse(call.startedAt);
    if (Number.isFinite(ms)) {
      if (ms < firstCallMs) {
        firstCallMs = ms;
        firstCallAt = call.startedAt;
      }
      if (ms > lastCallMs) {
        lastCallMs = ms;
        lastCallAt = call.startedAt;
      }
    }
  }

  return {
    externalNumber: targetNum,
    externalLabel: resolvedLabel,
    outboundCalls,
    inboundCalls,
    totalCost: Math.round(totalCost * 100) / 100,
    firstCallAt,
    lastCallAt,
    ...summarizeImagicleCallSlice(bundle, matchingCalls, scopedCalls.length, dept),
    ...tzFields,
  };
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
  let answeredOutboundCalls = 0;
  let missedOutboundCalls = 0;
  let selfCalls = 0;
  let selfDurationSec = 0;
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

  const serverTz = getPanelServerTimeZoneInfo();
  const detailTz = bundle.snapshot.serverTimeZone || serverTz.timeZone;
  const detailTzOffset = bundle.snapshot.serverUtcOffsetMinutes ?? serverTz.utcOffsetMinutes;

  for (const call of userCalls) {
    const isCallerSide =
      userExtSet.has(call.callerNumber.toLowerCase()) ||
      userExtSet.has(call.callerName.toLowerCase());
    const isCalleeSide =
      userExtSet.has(call.calleeNumber.toLowerCase()) ||
      userExtSet.has(call.calleeName.toLowerCase());
    const isOutgoingForUser = isCallerSide || (!isCalleeSide && call.direction === 'outbound');
    const isIncomingForUser = isCalleeSide || (!isCallerSide && call.direction === 'inbound');

    if (isOutgoingForUser) {
      outboundCalls += 1;
      if (call.scope === 'internal') internalOutboundCalls += 1;
      else externalOutboundCalls += 1;
      if (call.status === 'answered') answeredOutboundCalls += 1;
      else missedOutboundCalls += 1;
      outboundDurationSec += call.durationSec;
      totalCost += call.cost;
    }
    if (isCallerSide && isCalleeSide) {
      selfCalls += 1;
      selfDurationSec += call.durationSec;
    }
    if (isIncomingForUser) {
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
    const zp = getZonedDateParts(call.startedAtMs, detailTz, detailTzOffset);
    const hour = zp?.hour ?? dt.getHours();
    const dateKey = zp?.dateKey ?? formatDateYmd(dt);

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

    const wInfo = getIsoWeekInfoInTimeZone(
      call.startedAtMs,
      bundle.snapshot.serverTimeZone || serverTz.timeZone,
      bundle.snapshot.serverUtcOffsetMinutes ?? serverTz.utcOffsetMinutes
    );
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
        inboundCalls: 0,
        missedInboundCalls: 0,
        inboundMissedRatePct: 0,
        outboundCalls: 0,
        missedOutboundCalls: 0,
        outboundMissedRatePct: 0,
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
    if (isIncomingForUser) {
      wk.inboundCalls = (wk.inboundCalls || 0) + 1;
      if (call.status !== 'answered') {
        wk.missedInboundCalls = (wk.missedInboundCalls || 0) + 1;
      }
    }
    if (isOutgoingForUser) {
      wk.outboundCalls = (wk.outboundCalls || 0) + 1;
      if (call.status !== 'answered') {
        wk.missedOutboundCalls = (wk.missedOutboundCalls || 0) + 1;
      }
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

  const weeklyChronological = Array.from(weekMap.values())
    .sort((a, b) => a.weekKey.localeCompare(b.weekKey))
    .map((w) => {
      const inTotal = w.inboundCalls || 0;
      const inMiss = w.missedInboundCalls || 0;
      const outTotal = w.outboundCalls || 0;
      const outMiss = w.missedOutboundCalls || 0;
      return {
        ...w,
        inboundMissedRatePct: inTotal > 0 ? Math.round((inMiss / inTotal) * 1000) / 10 : 0,
        outboundMissedRatePct: outTotal > 0 ? Math.round((outMiss / outTotal) * 1000) / 10 : 0,
      };
    });
  const ranked = [...weeklyChronological].sort((a, b) => b.totalCalls - a.totalCalls);
  ranked.forEach((w, i) => {
    w.rank = i + 1;
    w.isPeakWeek = i === 0 && w.totalCalls > 0;
  });

  const computedOutboundMissedRatePct =
    outboundCalls > 0 ? Math.round((missedOutboundCalls / outboundCalls) * 1000) / 10 : 0;

  const userSummary: ImagicleUserSummary = matchedUser
    ? {
        ...matchedUser,
        totalCalls: userCalls.length,
        outboundCalls,
        internalOutboundCalls,
        externalOutboundCalls,
        answeredOutboundCalls,
        missedOutboundCalls,
        outboundMissedRatePct: computedOutboundMissedRatePct,
        selfCalls,
        selfDurationSec,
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
        answeredOutboundCalls,
        missedOutboundCalls,
        outboundMissedRatePct: computedOutboundMissedRatePct,
        selfCalls,
        selfDurationSec,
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

  const fallbackTz = getPanelServerTimeZoneInfo();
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
    serverTimeZone: bundle.snapshot.serverTimeZone || fallbackTz.timeZone,
    serverUtcOffsetMinutes: bundle.snapshot.serverUtcOffsetMinutes ?? fallbackTz.utcOffsetMinutes,
    serverTimeZoneLabel: bundle.snapshot.serverTimeZoneLabel || fallbackTz.label,
  };
}
