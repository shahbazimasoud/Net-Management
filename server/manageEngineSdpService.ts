import crypto from 'crypto';
import {
  InvokeExternalApiResponse,
  invokeExternalApiConnector,
  isPrivateOrLocalHost,
  unwrapNetworkError,
  validateExternalApiUrl,
} from './externalApiService';
import {
  appendManageEngineAssetCustodyEventsInDb,
  clearManageEngineSdpTicketsCacheInDb,
  getManageEngineAssetCustodyEventsFromDb,
  getManageEngineAssetsCacheCountFromDb,
  getManageEngineAssetsCacheFromDb,
  getManageEngineAssetSyncSettingsFromDb,
  getManageEngineCustodySummaryByConnectorFromDb,
  getManageEngineSdpTicketsCacheCountFromDb,
  getManageEngineSdpTicketsCacheFromDb,
  getManageEngineSdpTicketSyncStateFromDb,
  listExternalApiIntegrationsRawFromDb,
  ManageEngineAssetCustodyHistoryRecord,
  ManageEngineAssetSyncSettingsRecord,
  ManageEngineSdpTicketSyncStateRecord,
  upsertManageEngineAssetsCacheInDb,
  upsertManageEngineAssetSyncSettingsInDb,
  upsertManageEngineSdpTicketsCacheInDb,
  upsertManageEngineSdpTicketSyncStateInDb,
} from './db';
import type {
  ManageEngineSdpDateRangePreset,
  SdpAccessIssueTagRow,
  SdpDepartmentInvolvementReportPayload,
  SdpDeptBreakdownCount,
  SdpDeptInvolvementTechRow,
  SdpDeptInvolvementTicketCompact,
  SdpDeptVolumeRow,
  SdpNamedOption,
  SdpReportDateFacetOption,
  SdpReportDateFacetsPayload,
  SdpReportHourBucket,
  SdpReportMonthBucket,
  SdpReportStatusColumn,
  SdpReportTagMetric,
  SdpReportTechnicianMetric,
  SdpReportTicketMetric,
  SdpReportTimeBucket,
  SdpSurveySentiment,
  SdpTechnicianDirectoryEntry,
  SdpTicketsReportPayload,
  SdpTicketSyncProgress,
  SdpCompetitiveWidgetBaseData,
  SdpFirstResponseSlaWidgetData,
  SdpMostResolvedWidgetData,
  SdpQueueStatusCompetitionWidgetData,
  SdpReopenedTicketsWidgetData,
  SdpResolutionSpeedWidgetData,
  SdpTechnicianArenaWidgetData,
  SdpTicketWorklogEntry,
  SdpTicketWorklogTechSummary,
  SdpTopRequesterRow,
  SdpUserAssetCompact,
  SdpUserDirectoryEntry,
  SdpUserLifecycleAnalytics,
  SdpUserTicketHistoryPayload,
  SdpUserTicketRow,
  SdpWidgetOptionItem,
} from '../src/types';

export interface SdpConnectorSummary {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  authType: string;
  username: string;
  verifySsl: boolean;
  lastTestStatus: string;
  lastTestedAt: string | null;
  tags: string[];
  description: string;
}

export type SdpStatusBucket =
  | 'open'
  | 'in_progress'
  | 'on_hold'
  | 'resolved'
  | 'closed'
  | 'other';

export interface SdpNamedOption {
  id: string;
  name: string;
  color?: string;
  email?: string;
  department?: string;
  supportGroups?: string[];
  isClosed?: boolean;
  bucket?: SdpStatusBucket;
}

export type SdpApprovalState =
  | 'approved'
  | 'pending'
  | 'rejected'
  | 'not_sent'
  | 'none'
  | 'unknown';

export interface SdpTicketApprovalItem {
  id: string;
  stageName: string;
  approverName: string;
  approverEmail: string;
  statusName: string;
  state: SdpApprovalState;
  sentOn: string | null;
  sentOnDisplay: string;
  actedOn: string | null;
  actedOnDisplay: string;
  actedOnMs: number | null;
  comments: string;
  sentBy: string;
}

export interface SdpTicketApprovalSummary {
  state: SdpApprovalState;
  statusName: string;
  totalCount: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
}

export interface SdpTicketHistoryChange {
  field: string;
  oldValue: string;
  newValue: string;
}

export interface SdpTicketHistoryEntry {
  id: string;
  operation: string;
  performedBy: string;
  performedByEmail: string;
  description: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  changes: SdpTicketHistoryChange[];
}

export interface SdpTicketItem {
  id: string;
  displayId: string;
  subject: string;
  shortDescription: string;
  status: {
    id: string;
    name: string;
    color?: string;
    isClosed: boolean;
    bucket: SdpStatusBucket;
  };
  technician: {
    id: string;
    name: string;
    email?: string;
    isUnassigned: boolean;
  };
  requester: {
    id: string;
    name: string;
    email?: string;
    department?: string;
  };
  group: {
    id: string;
    name: string;
  };
  priority: {
    id: string;
    name: string;
    color?: string;
  };
  category: string;
  subcategory: string;
  requestType: string;
  site: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  lastResponseAt: string | null;
  lastResponseAtMs: number | null;
  lastResponseDisplay: string;
  lastResponseSource: 'responded_time' | 'last_updated_time' | 'conversations' | 'notes' | 'created_time' | 'none';
  lastUpdatedAt: string | null;
  lastUpdatedAtMs: number | null;
  dueByAt: string | null;
  dueByAtMs: number | null;
  isOverdue: boolean;
  isFirstResponseOverdue: boolean;
  hasNotes: boolean;
  hasConversation: boolean;
  hasUnrepliedResponse: boolean;
  tags?: Array<{ id: string; name: string; color?: string }>;
  approvalStatus?: {
    state: SdpApprovalState;
    label: string;
    pendingApprovers?: string[];
    approvedBy?: string[];
    rejectedBy?: string[];
    approvers?: string[];
    stageName?: string;
    totalCount?: number;
    approvedCount?: number;
    pendingCount?: number;
    rejectedCount?: number;
  };
}

export interface SdpTechnicianStatusCount {
  name: string;
  count: number;
  color?: string;
  bucket: SdpStatusBucket;
}

export interface SdpTechnicianStat {
  technicianId: string;
  technicianName: string;
  email: string;
  isUnassigned: boolean;
  total: number;
  activeCount: number;
  openCount: number;
  inProgressCount: number;
  onHoldCount: number;
  resolvedClosedCount: number;
  overdueCount: number;
  unansweredCount: number;
  todayCount: number;
  todayActiveCount: number;
  todayResolvedCount: number;
  latestTicketAt: string | null;
  statusBreakdown: SdpTechnicianStatusCount[];
}

export interface SdpOverviewPayload {
  connector: {
    id: string;
    name: string;
    slug: string;
    baseUrl: string;
  };
  fetchedAt: string;
  latencyMs: number;
  totalAvailableInSdp: number;
  loadedCount: number;
  truncated: boolean;
  tickets: SdpTicketItem[];
  technicianStats: SdpTechnicianStat[];
  summary: {
    total: number;
    active: number;
    open: number;
    inProgress: number;
    onHold: number;
    resolvedClosed: number;
    unassigned: number;
    overdue: number;
    unanswered: number;
    activeTechnicians: number;
  };
  facets: {
    statuses: SdpNamedOption[];
    technicians: SdpNamedOption[];
    priorities: SdpNamedOption[];
    groups: SdpNamedOption[];
  };
  warnings: string[];
  syncProgress?: SdpTicketSyncProgress;
}

export interface SdpConversationEntry {
  id: string;
  type: 'reply' | 'notification' | 'conversation';
  senderName: string;
  senderEmail: string;
  toEmails: string[];
  subject: string;
  content: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  isTechnician: boolean;
}

export interface SdpNoteEntry {
  id: string;
  addedBy: string;
  content: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  showToRequester: boolean;
}

export interface SdpTicketDetailPayload {
  ticket: SdpTicketItem;
  description: string;
  resolution: {
    content: string;
    submittedOn: string | null;
    submittedBy: string;
  } | null;
  conversations: SdpConversationEntry[];
  notes: SdpNoteEntry[];
  worklogs: SdpTicketWorklogEntry[];
  worklogSummaryByTech: SdpTicketWorklogTechSummary[];
  totalWorklogTimeMs: number;
  approvals: SdpTicketApprovalItem[];
  approvalSummary: SdpTicketApprovalSummary;
  history: SdpTicketHistoryEntry[];
  approvalsError?: string;
  historyError?: string;
  worklogError?: string;
  warnings: string[];
}

export class SdpApiServiceError extends Error {
  status: number;
  errorFa: string;

  constructor(message: string, status = 502, errorFa?: string) {
    super(message);
    this.name = 'SdpApiServiceError';
    this.status = status;
    this.errorFa = errorFa || message;
  }
}

const SDP_ACCEPT_HEADER = 'application/vnd.manageengine.sdp.v3+json, application/json;q=0.9, text/plain;q=0.8, */*;q=0.5';
const OVERVIEW_CACHE_TTL_MS = 90_000;
const TICKET_ENRICH_CACHE_TTL_MS = 180_000;
const ASSETS_BATCH_CACHE_TTL_MS = 120_000;
const CATALOG_CACHE_TTL_MS = 5 * 60_000;

const overviewCache = new Map<
  string,
  {
    expiresAt: number;
    payload: SdpOverviewPayload;
  }
>();

const ticketEnrichCache = new Map<
  string,
  {
    expiresAt: number;
    lastResponseAt: string | null;
    lastResponseAtMs: number | null;
    lastResponseDisplay: string;
    lastResponseSource: SdpTicketItem['lastResponseSource'];
    hasConversation: boolean;
    hasNotes: boolean;
    hasUnrepliedResponse: boolean;
    approvalStatus?: SdpTicketItem['approvalStatus'];
  }
>();

const catalogCache = new Map<
  string,
  {
    expiresAt: number;
    techs: any[];
    statuses: any[];
    priorities: any[];
    groups: any[];
  }
>();

const technicianDirectoryCache = new Map<
  string,
  {
    expiresAt: number;
    technicians: SdpTechnicianDirectoryEntry[];
  }
>();

const assetsOverviewCache = new Map<
  string,
  {
    expiresAt: number;
    payload: SdpAssetsOverviewPayload;
  }
>();

const reportRawRequestsCache = new Map<
  string,
  {
    expiresAt: number;
    rawRequests: any[];
    totalAvailableInSdp: number;
    truncated: boolean;
    warnings: string[];
  }
>();

const reportTicketEnrichCache = new Map<
  string,
  {
    expiresAt: number;
    sourceUpdatedAtMs?: number | null;
    resolvedAtMs: number | null;
    completedAtMs?: number | null;
    firstResponseAtMs: number | null;
    firstStatusChangeAtMs: number | null;
    timeElapsedMs: number | null;
    onHoldTimeMs?: number | null;
    statusDurationsMs?: Record<string, number>;
    worklogEntriesCount: number;
    worklogTimeMs: number;
    worklogsByTech: Array<{ techName: string; techId: string; entries: number; durationMs: number }>;
    isReopened: boolean;
    reopenedCount: number;
    reopenedAtMs?: number | null;
    surveySentiment: 'satisfied' | 'dissatisfied' | 'neutral' | 'none';
    surveyRating: number | null;
    surveyRatingMax: number | null;
    surveyRatingLabel: string;
    surveySubmittedAtMs: number | null;
    tags: string[];
    hasWorklogApiData: boolean;
    hasHistoryApiData: boolean;
    hasSurveyApiData: boolean;
    hasTagsApiData: boolean;
  }
>();

const userTicketLifecycleCache = new Map<
  string,
  {
    expiresAt: number;
    firstResponseAtMs: number | null;
    hasFirstResponseChecked: boolean;
    hasApproval: boolean;
    approvalState: SdpApprovalState;
    approvalStatusName: string;
    approverNames: string[];
    approvalSentAtMs: number | null;
    approvalActedAtMs: number | null;
    hasApprovalChecked: boolean;
  }
>();

const connectorReportProbeCache = new Map<
  string,
  {
    historySuffix?: string;
    historySupported?: boolean;
    worklogSupported?: boolean;
    worklogRoute?: string;
    bulkWorklogsSupported?: boolean;
    dateCriteriaSupported?: 'and_array' | 'between' | 'unsupported';
    reopenCriteriaSupported?: boolean;
    surveySupported?: boolean;
    surveyRoute?: string;
    tagsSubSupported?: boolean;
    maxRowCount?: 100 | 200;
    detectedQueryReports?: Array<{ id: string; name: string }>;
  }
>();

const requesterDeptDirectoryCache = new Map<
  string,
  {
    expiresAt: number;
    byId: Map<string, string>;
    byEmail: Map<string, string>;
    byNameKey: Map<string, string>;
  }
>();

function normalizeTechIdentityKey(raw: string): string {
  return String(raw || '')
    .replace(/[\u200c\u200d\u200e\u200f\u0640\u064b-\u065f\u0670]/g, ' ')
    .replace(/[يئى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function extractWorklogArrayFromPayload(data: any): any[] | null {
  if (!data || typeof data !== 'object') return null;
  if (Array.isArray(data.worklogs)) return data.worklogs;
  if (Array.isArray(data.request_worklogs)) return data.request_worklogs;
  if (Array.isArray(data.work_logs)) return data.work_logs;
  if (Array.isArray(data.time_entries)) return data.time_entries;
  if (Array.isArray(data.worklog)) return data.worklog;
  if (data.worklog && typeof data.worklog === 'object') return [data.worklog];
  if (Array.isArray(data.list)) return data.list;
  return null;
}

function extractWorklogOwnerInfo(wl: any): {
  techName: string;
  techId: string;
  techEmail: string;
  hasValidOwner: boolean;
} {
  const candidates = [
    wl?.owner,
    wl?.technician,
    wl?.recorded_by,
    wl?.created_by,
    wl?.added_by,
    wl?.logged_by,
    wl?.performed_by,
    wl?.resource,
    wl?.user,
  ];
  let ownerObj: any = null;
  let ownerStr = '';
  for (const cand of candidates) {
    if (!cand) continue;
    if (typeof cand === 'object') {
      const n = String(cand.name ?? cand.display_name ?? cand.full_name ?? cand.email_id ?? cand.email ?? '').trim();
      if (n && !/^(unassigned|none|-|null)$/i.test(n)) {
        ownerObj = cand;
        ownerStr = n;
        break;
      }
      if (!ownerObj) ownerObj = cand;
    } else if (typeof cand === 'string') {
      const s = cand.trim();
      if (s && !/^(unassigned|none|-|null)$/i.test(s)) {
        ownerStr = s;
        break;
      }
    }
  }
  const techEmail = String(ownerObj?.email_id ?? ownerObj?.email ?? '').trim();
  const rawName = String(
    ownerObj?.name ?? ownerObj?.display_name ?? ownerObj?.full_name ?? ownerStr ?? techEmail
  ).trim();
  const hasValidOwner = Boolean(rawName) && !/^(unassigned|none|-|null)$/i.test(rawName);
  const techName = hasValidOwner ? rawName : '__unattributed__';
  const techId = hasValidOwner
    ? String(ownerObj?.id ?? (techEmail || normalizeTechIdentityKey(rawName))).trim()
    : '__unattributed__';
  return { techName, techId, techEmail, hasValidOwner };
}

function extractWorklogDurationMs(wl: any): number {
  if (!wl || typeof wl !== 'object') return 0;
  const directCandidates = [
    wl.time_spent,
    wl.time_taken,
    wl.total_time_spent,
    wl.total_time_taken,
    wl.duration,
    wl.worklog_duration,
    wl.time_spent_ms,
  ];
  for (const cand of directCandidates) {
    const parsed = parseSdpDurationMs(cand);
    if (parsed !== null && parsed > 0) return parsed;
  }
  if (wl.time_spent_in_seconds !== undefined && Number(wl.time_spent_in_seconds) > 0) {
    return Math.round(Number(wl.time_spent_in_seconds) * 1000);
  }
  if (wl.time_spent_in_minutes !== undefined && Number(wl.time_spent_in_minutes) > 0) {
    return Math.round(Number(wl.time_spent_in_minutes) * 60_000);
  }
  const topLevel = parseSdpDurationMs({
    days: wl.days ?? wl.time_spent_days,
    hours: wl.hours ?? wl.time_spent_hours ?? wl.hr,
    minutes: wl.minutes ?? wl.time_spent_minutes ?? wl.min,
    seconds: wl.seconds ?? wl.time_spent_seconds ?? wl.sec,
  });
  if (topLevel !== null && topLevel > 0) return topLevel;

  const startTs = parseSdpTimestamp(wl.start_time ?? wl.started_time);
  const endTs = parseSdpTimestamp(wl.end_time ?? wl.ended_time);
  if (startTs.ms && endTs.ms && endTs.ms > startTs.ms) {
    return endTs.ms - startTs.ms;
  }
  return 0;
}

export function invalidateSdpOverviewCache(
  connectorId?: string,
  preserveTicketEnrich = false
): void {
  if (!connectorId) {
    overviewCache.clear();
    if (!preserveTicketEnrich) ticketEnrichCache.clear();
    assetsOverviewCache.clear();
    catalogCache.clear();
    technicianDirectoryCache.clear();
    reportRawRequestsCache.clear();
    reportTicketEnrichCache.clear();
    userTicketLifecycleCache.clear();
    connectorReportProbeCache.clear();
    return;
  }
  for (const key of overviewCache.keys()) {
    if (key.startsWith(`${connectorId}::`)) {
      overviewCache.delete(key);
    }
  }
  if (!preserveTicketEnrich) {
    for (const key of ticketEnrichCache.keys()) {
      if (key.startsWith(`${connectorId}::`)) {
        ticketEnrichCache.delete(key);
      }
    }
  }
  for (const key of reportRawRequestsCache.keys()) {
    if (key.startsWith(`${connectorId}::`)) {
      reportRawRequestsCache.delete(key);
    }
  }
  for (const key of reportTicketEnrichCache.keys()) {
    if (key.startsWith(`${connectorId}::`)) {
      reportTicketEnrichCache.delete(key);
    }
  }
  for (const key of userTicketLifecycleCache.keys()) {
    if (key.startsWith(`${connectorId}::`)) {
      userTicketLifecycleCache.delete(key);
    }
  }
  connectorReportProbeCache.delete(connectorId);
  for (const key of catalogCache.keys()) {
    if (key === connectorId) catalogCache.delete(key);
  }
  for (const key of assetsOverviewCache.keys()) {
    if (key.startsWith(`${connectorId}::`)) {
      assetsOverviewCache.delete(key);
    }
  }
  catalogCache.delete(connectorId);
  technicianDirectoryCache.delete(connectorId);
}

export async function listAvailableSdpConnectors(): Promise<SdpConnectorSummary[]> {
  const all = await listExternalApiIntegrationsRawFromDb();
  return all
    .filter((rec) => rec.enabled && rec.provider === 'manageengine_sdp')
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

function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    nbsp: ' ',
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    '#39': "'",
    ndash: '-',
    mdash: '—',
    hellip: '...',
    zwnj: '\u200c',
  };
  return input.replace(/&([a-zA-Z0-9#]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const cp = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : ' ';
    }
    if (entity.startsWith('#')) {
      const cp = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : ' ';
    }
    const lower = entity.toLowerCase();
    return named[lower] !== undefined ? named[lower] : full;
  });
}

export function htmlToSafePlainText(raw: unknown, maxLen = 8000): string {
  if (raw === null || raw === undefined) return '';
  let text = String(raw);
  if (!text.trim()) return '';

  // Remove script/style blocks completely before stripping tags
  text = text
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|tr|h[1-6]|blockquote)\s*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ');

  text = decodeHtmlEntities(text);
  text = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (text.length > maxLen) {
    return `${text.slice(0, maxLen).trim()}...`;
  }
  return text;
}

function parseDateStringLoose(text: string): number | null {
  const s = text.trim();
  if (!s) return null;
  // Support common SDP formats like "07-12-2026 02:30 PM", "07/12/2026 14:30", "2026/12/07 14:30:10"
  const dmyMatch = s.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?$/i
  );
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    let hour = Number(dmyMatch[4] || 0);
    const min = Number(dmyMatch[5] || 0);
    const sec = Number(dmyMatch[6] || 0);
    const ampm = (dmyMatch[7] || '').toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    // Heuristic: if p1 > 12 -> DD-MM-YYYY; else assume DD-MM when hyphenated (SDP default), or standard month/day
    const isHyphenDmy = s.includes('-') || p1 > 12;
    const day = isHyphenDmy ? p1 : p2 > 12 ? p2 : p1;
    const month = isHyphenDmy ? p2 : p2 > 12 ? p1 : p2;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const ts = new Date(year, month - 1, day, hour, min, sec).getTime();
      if (Number.isFinite(ts) && ts > 0) return ts;
    }
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseSdpTimestamp(raw: any): {
  iso: string | null;
  ms: number | null;
  display: string;
} {
  if (!raw) return { iso: null, ms: null, display: '' };

  let rawVal: any = raw;
  let displayVal = '';

  if (typeof raw === 'object') {
    displayVal = String(raw.display_value ?? raw.displayValue ?? '').trim();
    rawVal = raw.value ?? raw.epoch ?? raw.time ?? null;
  }

  let ms: number | null = null;
  if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal > 0) {
    ms = rawVal < 1e12 ? rawVal * 1000 : rawVal;
  } else if (typeof rawVal === 'string' && rawVal.trim()) {
    const trimmed = rawVal.trim();
    if (/^\d{10,16}$/.test(trimmed)) {
      const n = Number(trimmed);
      if (Number.isFinite(n) && n > 0) {
        ms = n < 1e12 ? n * 1000 : n;
      }
    } else {
      ms = parseDateStringLoose(trimmed);
    }
  }

  if (ms === null && displayVal) {
    ms = parseDateStringLoose(displayVal);
  }

  const iso = ms !== null ? new Date(ms).toISOString() : null;
  return {
    iso,
    ms,
    display: displayVal || (iso ? iso.slice(0, 16).replace('T', ' ') : ''),
  };
}

function classifyApprovalState(rawStatus: any, pendingFlag?: unknown): SdpApprovalState {
  const name = String(
    typeof rawStatus === 'object' && rawStatus !== null
      ? rawStatus.name ?? rawStatus.status ?? rawStatus.display_value ?? ''
      : rawStatus ?? ''
  )
    .trim()
    .toLowerCase();

  if (pendingFlag === true) return 'pending';
  if (!name) return 'unknown';
  if (/(reject|denied|decline|disapprov|رد\s*شد|مخالفت)/i.test(name)) {
    return 'rejected';
  }
  if (/(pending|wait|awaited|awaiting|in\s*progress|requested|approval\s*due|در\s*انتظار)/i.test(name)) {
    return 'pending';
  }
  if (/(not\s*required|no\s*approval|none|بدون\s*نیاز)/i.test(name)) {
    return 'none';
  }
  if (/(yet\s*to|not\s*sent|not\s*initiated|ارسال\s*نشده)/i.test(name)) {
    return 'not_sent';
  }
  if (/(approv|granted|accepted|تایید\s*شد)/i.test(name)) {
    return 'approved';
  }
  return 'unknown';
}

function hasSdpApprovalPeople(a?: SdpTicketItem['approvalStatus']): boolean {
  if (!a || typeof a !== 'object') return false;
  return Boolean(
    (Array.isArray(a.pendingApprovers) && a.pendingApprovers.length > 0) ||
      (Array.isArray(a.approvedBy) && a.approvedBy.length > 0) ||
      (Array.isArray(a.rejectedBy) && a.rejectedBy.length > 0) ||
      (Array.isArray(a.approvers) && a.approvers.length > 0)
  );
}

function extractApproverNameFromRaw(entry: any): string {
  if (!entry) return '';
  if (typeof entry === 'string') return entry.trim();
  const obj =
    (entry.approver && typeof entry.approver === 'object' ? entry.approver : null) ||
    (entry.user && typeof entry.user === 'object' ? entry.user : null);
  const val = String(
    obj?.name ??
      entry.approver_name ??
      entry.user_name ??
      entry.name ??
      (typeof entry.approver === 'string' ? entry.approver : '') ??
      obj?.email_id ??
      entry.approver_email ??
      entry.email_id ??
      ''
  ).trim();
  return val && val !== '-' ? val : '';
}

function extractInlineTicketApprovalMeta(raw: any): SdpTicketItem['approvalStatus'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rawApprovalLabel = String(
    typeof raw?.approval_status === 'object' && raw?.approval_status !== null
      ? raw.approval_status.name ?? raw.approval_status.status ?? ''
      : raw?.approval_status ?? ''
  ).trim();
  let state = classifyApprovalState(raw?.approval_status, raw?.is_approval_pending);

  const pendingSet = new Set<string>();
  const approvedSet = new Set<string>();
  const rejectedSet = new Set<string>();
  const allSet = new Set<string>();
  let stageName = '';

  const ingestApproverEntry = (entry: any, fallbackState?: SdpApprovalState) => {
    if (!entry) return;
    const name = extractApproverNameFromRaw(entry);
    if (!name) return;
    allSet.add(name);
    if (!stageName && typeof entry === 'object') {
      const stg = String(entry?.stage?.name ?? entry?.stage_name ?? '').trim();
      if (stg) stageName = stg;
    }
    const entryState =
      typeof entry === 'object'
        ? classifyApprovalState(entry?.status ?? entry?.approval_status)
        : 'unknown';
    const effective = entryState !== 'unknown' ? entryState : fallbackState || state;
    if (effective === 'pending') pendingSet.add(name);
    else if (effective === 'approved') approvedSet.add(name);
    else if (effective === 'rejected') rejectedSet.add(name);
  };

  if (Array.isArray(raw.pending_approvers)) {
    for (const item of raw.pending_approvers) ingestApproverEntry(item, 'pending');
  }
  if (raw.current_approver) {
    ingestApproverEntry(raw.current_approver, state === 'unknown' ? 'pending' : state);
  }
  if (Array.isArray(raw.approvers)) {
    for (const item of raw.approvers) ingestApproverEntry(item);
  }
  if (Array.isArray(raw.approvals)) {
    for (const item of raw.approvals) ingestApproverEntry(item);
  }
  if (Array.isArray(raw.approval_details)) {
    for (const item of raw.approval_details) ingestApproverEntry(item);
  }
  if (Array.isArray(raw.approval_levels)) {
    for (const lvl of raw.approval_levels) {
      if (!stageName) {
        const lvlLabel = [lvl?.level ? `Level ${lvl.level}` : '', String(lvl?.rule?.name ?? lvl?.name ?? '').trim()]
          .filter(Boolean)
          .join(' · ');
        if (lvlLabel) stageName = lvlLabel;
      }
      const lvlState = classifyApprovalState(lvl?.status);
      if (Array.isArray(lvl?.approvals)) {
        for (const sub of lvl.approvals) ingestApproverEntry(sub, lvlState);
      } else if (lvl?.approver) {
        ingestApproverEntry({ approver: lvl.approver, status: lvl?.status }, lvlState);
      }
    }
  }

  if (state === 'unknown' || state === 'none') {
    if (rejectedSet.size > 0) state = 'rejected';
    else if (pendingSet.size > 0) state = 'pending';
    else if (approvedSet.size > 0) state = 'approved';
  }

  if (state === 'unknown' && !rawApprovalLabel && allSet.size === 0) {
    return undefined;
  }

  const label =
    rawApprovalLabel ||
    (state === 'pending'
      ? 'Pending Approval'
      : state === 'approved'
      ? 'Approved'
      : state === 'rejected'
      ? 'Rejected'
      : state === 'not_sent'
      ? 'Yet to be sent for Approval'
      : state === 'none'
      ? 'Not Required'
      : '');

  return {
    state,
    label,
    ...(pendingSet.size > 0 ? { pendingApprovers: Array.from(pendingSet) } : {}),
    ...(approvedSet.size > 0 ? { approvedBy: Array.from(approvedSet) } : {}),
    ...(rejectedSet.size > 0 ? { rejectedBy: Array.from(rejectedSet) } : {}),
    ...(allSet.size > 0 ? { approvers: Array.from(allSet) } : {}),
    ...(stageName ? { stageName } : {}),
  };
}

function mergeSdpApprovalStatus(
  prev?: SdpTicketItem['approvalStatus'],
  next?: SdpTicketItem['approvalStatus']
): SdpTicketItem['approvalStatus'] | undefined {
  if (!prev) return next;
  if (!next) return prev;
  const sameOrUnknown =
    prev.state === next.state || !next.state || next.state === 'unknown';
  if (hasSdpApprovalPeople(next)) {
    return {
      ...(sameOrUnknown ? prev : {}),
      ...next,
      state: next.state && next.state !== 'unknown' ? next.state : prev.state,
      label: next.label || prev.label,
    };
  }
  if (sameOrUnknown && hasSdpApprovalPeople(prev)) {
    return {
      ...prev,
      ...next,
      state: next.state && next.state !== 'unknown' ? next.state : prev.state,
      label: next.label || prev.label,
      pendingApprovers: prev.pendingApprovers,
      approvedBy: prev.approvedBy,
      rejectedBy: prev.rejectedBy,
      approvers: prev.approvers,
      stageName: next.stageName || prev.stageName,
      totalCount: next.totalCount ?? prev.totalCount,
      approvedCount: next.approvedCount ?? prev.approvedCount,
      pendingCount: next.pendingCount ?? prev.pendingCount,
      rejectedCount: next.rejectedCount ?? prev.rejectedCount,
    };
  }
  return next;
}

function mergeSdpTicketPreservingRichFields(
  prev: SdpTicketItem,
  next: SdpTicketItem
): SdpTicketItem {
  const merged: SdpTicketItem = { ...next };
  const prevRespMs = prev.lastResponseAtMs || 0;
  const nextRespMs = next.lastResponseAtMs || 0;
  const prevHasResp = Boolean(prevRespMs > 0 || prev.lastResponseAt || prev.lastResponseDisplay);
  const nextHasResp = Boolean(nextRespMs > 0 || next.lastResponseAt || next.lastResponseDisplay);

  if (prevHasResp && (!nextHasResp || (prevRespMs > 0 && prevRespMs > nextRespMs))) {
    merged.lastResponseAt = prev.lastResponseAt;
    merged.lastResponseAtMs = prev.lastResponseAtMs;
    merged.lastResponseDisplay = prev.lastResponseDisplay;
    merged.lastResponseSource = prev.lastResponseSource;
    merged.hasUnrepliedResponse = false;
  }

  if (prev.hasConversation) merged.hasConversation = true;
  if (prev.hasNotes) merged.hasNotes = true;
  if (merged.hasConversation) merged.hasUnrepliedResponse = false;

  const mergedApproval = mergeSdpApprovalStatus(prev.approvalStatus, next.approvalStatus);
  if (mergedApproval) merged.approvalStatus = mergedApproval;

  return merged;
}

function extractConversationRawText(c: any): string {
  if (!c || typeof c !== 'object') return '';
  const candidates = [
    c.description,
    c.description_without_tags,
    c.content,
    c.body,
    c.message,
    c.comment,
    c.text,
    c.reply?.description,
    c.reply?.content,
    c.notification?.description,
    c.notification?.content,
    c.conversation?.description,
    c.conversation?.content,
    c.short_description,
  ];
  for (const cand of candidates) {
    const plain = htmlToSafePlainText(cand, 8000);
    if (plain) return plain;
  }
  return '';
}

function classifyStatusBucket(statusName: string, stopTimer?: boolean): SdpStatusBucket {
  const s = statusName.trim().toLowerCase();
  if (!s) return 'other';
  if (/(close|closed|cancel|cancelled|canceled|reject|rejected|بسته|لغو|رد[\s\u200c]*شد)/i.test(s)) {
    return 'closed';
  }
  if (
    /(resolv|resolved|complete|completed|done|finish|solve|حل[\s\u200c]*شد|رفع[\s\u200c]*شد|مرتفع|تکمیل|خاتمه|پایان[\s\u200c]*یافت|انجام[\s\u200c]*شد)/i.test(
      s
    )
  ) {
    return 'resolved';
  }
  if (/(hold|pending|wait|waiting|paused|تعلیق|انتظار|توقف)/i.test(s) || stopTimer) {
    return 'on_hold';
  }
  if (/(progress|working|assigned|investigat|reopen|در حال بررسی|در دست اقدام|بازگشایی)/i.test(s)) {
    return 'in_progress';
  }
  if (/(open|new|submit|created|باز|جدید|ثبت)/i.test(s)) {
    return 'open';
  }
  return 'other';
}

function extractSdpResponseError(json: any, httpCode: number, rawText?: string): string | null {
  if (json && typeof json === 'object') {
    const respStatus = json.response_status;
    if (respStatus && typeof respStatus === 'object') {
      const st = String(respStatus.status || '').toLowerCase();
      const code = Number(respStatus.status_code || 0);
      if (st === 'failed' || (Number.isFinite(code) && code >= 4000)) {
        const msgs = Array.isArray(respStatus.messages)
          ? respStatus.messages
              .map((m: any) => {
                const msgText = String(m?.message || '').trim();
                const field = Array.isArray(m?.fields) && m.fields.length > 0 ? ` (${m.fields.join(', ')})` : '';
                return msgText ? `${msgText}${field}` : '';
              })
              .filter(Boolean)
          : [];
        return msgs.join('; ') || `ManageEngine SDP returned status_code ${code || 'error'}`;
      }
    }
  }
  if (httpCode >= 400) {
    const isHtml = /<(?:!doctype|html|head|body)\b/i.test(rawText || '');
    if (isHtml) {
      const titleMatch = String(rawText || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const htmlTitle = titleMatch ? htmlToSafePlainText(titleMatch[1], 120) : '';
      return `HTTP ${httpCode}${htmlTitle ? ` — ${htmlTitle}` : ''}`;
    }
    const snippet = htmlToSafePlainText(rawText || '', 260);
    return `HTTP ${httpCode}${snippet ? `: ${snippet}` : ''}`;
  }
  return null;
}

function classifySdpConnectionError(err: any, baseUrl: string): SdpApiServiceError {
  if (err instanceof SdpApiServiceError) return err;
  const unwrapped = unwrapNetworkError(err);
  const errMsg = unwrapped.message || 'Failed to connect to ManageEngine ServiceDesk Plus API';
  const errCode = unwrapped.code;
  let hostLabel = baseUrl;
  let isPrivate = false;
  try {
    const parsed = validateExternalApiUrl(baseUrl);
    hostLabel = parsed.host;
    isPrivate = isPrivateOrLocalHost(parsed.hostname);
  } catch {}

  const isTimeout = errCode === 'ETIMEDOUT' || /timed out|timeout/i.test(errMsg);
  const isRefused = errCode === 'ECONNREFUSED';
  const isDns = errCode === 'ENOTFOUND';
  const isUnreach = errCode === 'EHOSTUNREACH' || errCode === 'ENETUNREACH';
  const isTls = /certificate|CERT|SSL|TLS|self signed|EPROTO|WRONG_VERSION_NUMBER/i.test(errMsg);

  if (isTls) {
    return new SdpApiServiceError(
      `TLS/SSL error connecting to ServiceDesk Plus (${hostLabel}): ${errMsg}. Try disabling "Verify SSL Certificate" in Settings -> API.`,
      502,
      `خطای گواهی TLS/SSL هنگام اتصال به ServiceDesk Plus (${hostLabel}): ${errMsg}. گزینه Verify SSL Certificate را در تنظیمات API بررسی کنید.`
    );
  }
  if (isTimeout || isUnreach) {
    const lanEn = isPrivate
      ? ' Private LAN IPs (10.x / 172.16-31.x / 192.168.x) require the NetTopology server to run on the same internal network.'
      : '';
    const lanFa = isPrivate
      ? ' آی‌پی‌های شبکه داخلی فقط زمانی در دسترس هستند که پنل روی سرور داخل شبکه شما اجرا شود.'
      : '';
    return new SdpApiServiceError(
      `Timeout/unreachable connecting to ServiceDesk Plus (${hostLabel}): ${errMsg}.${lanEn}`,
      504,
      `عدم پاسخ یا تایم‌اوت از سرویس ServiceDesk Plus (${hostLabel}): ${errMsg}.${lanFa}`
    );
  }
  if (isRefused) {
    return new SdpApiServiceError(
      `Connection refused by ServiceDesk Plus (${hostLabel}). Verify Base URL and port (e.g. :8080 or :443).`,
      502,
      `اتصال توسط سرور ServiceDesk Plus (${hostLabel}) رد شد. آدرس Base URL و پورت را بررسی کنید.`
    );
  }
  if (isDns) {
    return new SdpApiServiceError(
      `Could not resolve ServiceDesk Plus hostname "${hostLabel}" via DNS.`,
      502,
      `نام هاست ServiceDesk Plus («${hostLabel}») توسط DNS قابل ترجمه نیست.`
    );
  }
  return new SdpApiServiceError(
    `Failed to connect to ManageEngine ServiceDesk Plus (${hostLabel}): ${errMsg}`,
    502,
    `خطا در برقراری ارتباط با API سرویس‌دسک‌پلاس (${hostLabel}): ${errMsg}`
  );
}

function buildSdpResponseFailure(
  resp: InvokeExternalApiResponse<any>,
  baseUrl: string,
  actionEn: string,
  actionFa: string,
  authType?: string
): SdpApiServiceError {
  const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
  const isSdpAuthErr =
    resp.httpCode === 401 ||
    resp.httpCode === 403 ||
    resp.httpCode === 412 ||
    (resp.data?.response_status?.status_code !== undefined &&
      [4000, 4001, 4012].includes(Number(resp.data.response_status.status_code))) ||
    /authtoken|احراز هویت|authentication/i.test(errMsg || '');

  if (isSdpAuthErr) {
    if (authType === 'basic') {
      return new SdpApiServiceError(
        `ManageEngine ServiceDesk Plus rejected authentication (${errMsg || `HTTP ${resp.httpCode}`}). Verify Username, Password, Login Domain, and/or API Token (authtoken) in Settings -> API.`,
        502,
        `سرویس ServiceDesk Plus احراز هویت را نپذیرفت (${errMsg || `HTTP ${resp.httpCode}`}). نام کاربری، رمز عبور، دامنه ورود و/یا توکن API (authtoken) را در تنظیمات API بررسی کنید.`
      );
    }
    return new SdpApiServiceError(
      `ManageEngine ServiceDesk Plus rejected authentication/permissions (HTTP ${resp.httpCode}${errMsg ? ` — ${errMsg}` : ''}). Check Header Name "authtoken" (Technician/Integration API Key) and REST API v3 permissions in Settings -> API.`,
      502,
      `سرویس ServiceDesk Plus خطای احراز هویت/مجوز HTTP ${resp.httpCode} برگرداند${errMsg ? ` (${errMsg})` : ''}. هدر authtoken (کلید تکنسین یا Integration Key) و دسترسی REST API v3 را در تنظیمات API بررسی کنید.`
    );
  }
  if (!resp.data && /<(?:!doctype|html|head|body)\b/i.test(resp.rawText || '')) {
    return new SdpApiServiceError(
      `ServiceDesk Plus (${baseUrl}) returned an HTML page (HTTP ${resp.httpCode || 200}) instead of API v3 JSON. Verify Base URL points directly to your ServiceDesk Plus instance and check authentication in Settings -> API.`,
      502,
      `سرور ServiceDesk Plus به جای پاسخ JSON یک صفحه HTML برگرداند (HTTP ${resp.httpCode || 200}). نشانی Base URL و تنظیمات احراز هویت را در تنظیمات API بررسی کنید.`
    );
  }
  return new SdpApiServiceError(
    errMsg ? `${actionEn}: ${errMsg}` : `${actionEn} (HTTP ${resp.httpCode})`,
    resp.httpCode >= 400 && resp.httpCode < 500 ? resp.httpCode : 502,
    errMsg ? `${actionFa}: ${errMsg}` : `${actionFa} (کد HTTP ${resp.httpCode})`
  );
}

function normalizeSdpTicket(raw: any): SdpTicketItem {
  const id = String(raw?.id ?? raw?.workorderid ?? '').trim();
  const displayId = String(raw?.display_id ?? raw?.displayId ?? id).trim() || id;
  const subject = htmlToSafePlainText(raw?.subject || raw?.title || `#${displayId}`, 320) || `#${displayId}`;
  const shortDescription = htmlToSafePlainText(
    raw?.short_description ?? raw?.description ?? '',
    280
  );

  const statusObj = raw?.status && typeof raw.status === 'object' ? raw.status : null;
  const statusName = String(statusObj?.name ?? raw?.status ?? 'Open').trim() || 'Open';
  const statusId = String(statusObj?.id ?? statusName).trim();
  const statusColor = statusObj?.color ? String(statusObj.color).trim() : undefined;
  const stopTimer = Boolean(statusObj?.stop_timer);
  const bucket = classifyStatusBucket(statusName, stopTimer);
  const isClosed =
    bucket === 'closed' ||
    bucket === 'resolved' ||
    Boolean(raw?.completed_time) ||
    Boolean(raw?.resolved_time);

  const techObj = raw?.technician && typeof raw.technician === 'object' ? raw.technician : null;
  const techNameRaw = String(techObj?.name ?? (typeof raw?.technician === 'string' ? raw.technician : '')).trim();
  const techIdRaw = String(techObj?.id ?? '').trim();
  const isUnassigned = !techNameRaw || /^(unassigned|none|-|null)$/i.test(techNameRaw);
  const technician = {
    id: isUnassigned ? '__unassigned__' : techIdRaw || techNameRaw.toLowerCase(),
    name: isUnassigned ? 'Unassigned' : techNameRaw,
    email: techObj?.email_id ? String(techObj.email_id).trim() : undefined,
    isUnassigned,
  };

  const reqObj = raw?.requester && typeof raw.requester === 'object' ? raw.requester : null;
  const directDept =
    extractSdpNamedValue(reqObj?.department) ||
    extractSdpNamedValue(reqObj?.dept) ||
    extractSdpNamedValue(raw?.department) ||
    extractSdpNamedValue(raw?.requester_department);
  const requester = {
    id: String(reqObj?.id ?? reqObj?.email_id ?? reqObj?.name ?? '').trim(),
    name: String(reqObj?.name ?? raw?.requester ?? '-').trim() || '-',
    email: reqObj?.email_id ? String(reqObj.email_id).trim() : undefined,
    department: directDept || undefined,
  };

  const groupObj = raw?.group && typeof raw.group === 'object' ? raw.group : null;
  const groupName = String(groupObj?.name ?? (typeof raw?.group === 'string' ? raw.group : '')).trim();
  const group = {
    id: String(groupObj?.id ?? groupName).trim(),
    name: groupName || '-',
  };

  const prioObj = raw?.priority && typeof raw.priority === 'object' ? raw.priority : null;
  const prioName = String(prioObj?.name ?? (typeof raw?.priority === 'string' ? raw.priority : '')).trim() || '-';
  const priority = {
    id: String(prioObj?.id ?? prioName).trim(),
    name: prioName,
    color: prioObj?.color ? String(prioObj.color).trim() : undefined,
  };

  const category = String(raw?.category?.name ?? raw?.category ?? '').trim();
  const subcategory = String(raw?.subcategory?.name ?? raw?.subcategory ?? '').trim();
  const requestType = String(raw?.request_type?.name ?? raw?.request_type ?? '').trim();
  const site = String(raw?.site?.name ?? raw?.site ?? '').trim();

  const created = parseSdpTimestamp(raw?.created_time);
  const responded = parseSdpTimestamp(
    raw?.responded_time ?? raw?.responded_date ?? raw?.first_response_time ?? raw?.last_response_time
  );
  const lastConvTs = parseSdpTimestamp(
    raw?.last_conversation_time ?? raw?.last_reply_time ?? raw?.latest_conversation_time
  );
  const lastUpdated = parseSdpTimestamp(
    raw?.last_updated_time ?? raw?.updated_time ?? raw?.last_updated_on ?? raw?.updated_on
  );
  const dueBy = parseSdpTimestamp(raw?.due_by_time);

  const inlineConvs = Array.isArray(raw?.conversations) ? raw.conversations : [];
  let inlineLatestConv = { iso: null as string | null, ms: null as number | null, display: '' };
  for (const c of inlineConvs) {
    const cts = parseSdpTimestamp(c?.created_time ?? c?.sent_time);
    if (cts.ms && (!inlineLatestConv.ms || cts.ms > inlineLatestConv.ms)) {
      inlineLatestConv = cts;
    }
  }

  // Last Response resolution order:
  // 1) Pick the latest real parsed timestamp among responded_time, last_conversation_time, inline conversations, and last_updated_time (> created_time)
  // 2) Fallback to display string if ms parsing failed on custom SDP locale strings
  let lastResponseAt: string | null = null;
  let lastResponseAtMs: number | null = null;
  let lastResponseDisplay = '';
  let lastResponseSource: SdpTicketItem['lastResponseSource'] = 'none';

  const candidates: Array<{
    ts: { iso: string | null; ms: number | null; display: string };
    source: SdpTicketItem['lastResponseSource'];
  }> = [];

  if (responded.ms || responded.display) {
    candidates.push({ ts: responded, source: 'responded_time' });
  }
  if (lastConvTs.ms || lastConvTs.display) {
    candidates.push({ ts: lastConvTs, source: 'conversations' });
  }
  if (inlineLatestConv.ms || inlineLatestConv.display) {
    candidates.push({ ts: inlineLatestConv, source: 'conversations' });
  }
  if (lastUpdated.ms && (!created.ms || lastUpdated.ms > created.ms)) {
    candidates.push({ ts: lastUpdated, source: 'last_updated_time' });
  } else if (!lastUpdated.ms && lastUpdated.display && lastUpdated.display !== created.display) {
    candidates.push({ ts: lastUpdated, source: 'last_updated_time' });
  }

  for (const cand of candidates) {
    if (cand.ts.ms) {
      if (!lastResponseAtMs || cand.ts.ms > lastResponseAtMs) {
        lastResponseAt = cand.ts.iso;
        lastResponseAtMs = cand.ts.ms;
        lastResponseDisplay = cand.ts.display;
        lastResponseSource = cand.source;
      }
    } else if (!lastResponseAtMs && !lastResponseDisplay && cand.ts.display) {
      lastResponseDisplay = cand.ts.display;
      lastResponseSource = cand.source;
    }
  }

  const isOverdue = Boolean(raw?.is_overdue);
  const isFirstResponseOverdue = Boolean(raw?.is_first_response_overdue);
  const hasNotes = Boolean(raw?.has_notes || Number(raw?.notes_count || 0) > 0);
  const hasConversation = Boolean(
    raw?.has_conversation ||
      Number(raw?.conversation_count || 0) > 0 ||
      inlineConvs.length > 0
  );
  const hasAnyResponseEvidence = Boolean(
    responded.ms ||
      responded.display ||
      lastResponseAtMs ||
      lastResponseDisplay ||
      hasConversation
  );
  const hasUnrepliedResponse = !hasAnyResponseEvidence && !isClosed;

  const approvalStatus = extractInlineTicketApprovalMeta(raw);

  return {
    id,
    displayId,
    subject,
    shortDescription,
    status: {
      id: statusId,
      name: statusName,
      color: statusColor,
      isClosed,
      bucket,
    },
    technician,
    requester,
    group,
    priority,
    category,
    subcategory,
    requestType,
    site,
    createdAt: created.iso,
    createdAtMs: created.ms,
    createdDisplay: created.display,
    lastResponseAt,
    lastResponseAtMs,
    lastResponseDisplay,
    lastResponseSource,
    lastUpdatedAt: lastUpdated.iso,
    lastUpdatedAtMs: lastUpdated.ms,
    dueByAt: dueBy.iso,
    dueByAtMs: dueBy.ms,
    isOverdue,
    isFirstResponseOverdue,
    hasNotes,
    hasConversation,
    hasUnrepliedResponse,
    ...(extractSdpTicketTags(raw).length > 0 ? { tags: extractSdpTicketTags(raw) } : {}),
    ...(approvalStatus ? { approvalStatus } : {}),
  };
}

function extractSdpTicketTags(raw: any): Array<{ id: string; name: string; color?: string }> {
  if (!raw || typeof raw !== 'object') return [];
  const rawArr =
    (Array.isArray(raw.tags) ? raw.tags : null) ??
    (Array.isArray(raw.request_tags) ? raw.request_tags : null) ??
    (Array.isArray(raw.tag) ? raw.tag : null) ??
    (raw.tag && typeof raw.tag === 'object' ? [raw.tag] : null) ??
    [];
  const out: Array<{ id: string; name: string; color?: string }> = [];
  const seen = new Set<string>();
  for (const t of rawArr) {
    if (!t) continue;
    const name = String(
      typeof t === 'string'
        ? t
        : t?.name ?? t?.tag_name ?? t?.display_value ?? t?.label ?? t?.title ?? ''
    ).trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: String(typeof t === 'object' ? t?.id ?? name : name).trim(),
      name,
      ...(typeof t === 'object' && t?.color ? { color: String(t.color).trim() } : {}),
    });
  }
  return out;
}

function buildSdpInputQuery(listInfo: Record<string, any>): Record<string, string> {
  return {
    input_data: JSON.stringify({ list_info: listInfo }),
  };
}

function extractTechnicianDepartmentAndGroups(raw: any): {
  department: string;
  supportGroups: string[];
} {
  if (!raw || typeof raw !== 'object') return { department: '', supportGroups: [] };
  let department =
    extractSdpNamedValue(raw.department) ||
    extractSdpNamedValue(raw.dept) ||
    extractSdpNamedValue(raw.department_name) ||
    extractSdpNamedValue(raw.org_unit) ||
    '';

  if (!department && Array.isArray(raw.associated_departments)) {
    for (const ad of raw.associated_departments) {
      const val = extractSdpNamedValue(ad?.department ?? ad);
      if (val) {
        department = val;
        break;
      }
    }
  }

  const supportGroupsSet = new Set<string>();
  const sgSources = [raw.support_groups, raw.groups, raw.associated_sites, raw.technician_groups];
  for (const src of sgSources) {
    if (!Array.isArray(src)) continue;
    for (const g of src) {
      const gName = extractSdpNamedValue(g?.group ?? g);
      if (gName && gName !== '-') supportGroupsSet.add(gName);
    }
  }
  return {
    department,
    supportGroups: Array.from(supportGroupsSet),
  };
}

async function fetchSdpLookupList(
  connectorId: string,
  relativePath: string,
  collectionKey: string,
  rowCount = 200,
  timeoutMs = 5500,
  maxPages = 15
): Promise<any[]> {
  try {
    const collected: any[] = [];
    const seenKeys = new Set<string>();
    const deadlineAt = Date.now() + Math.max(timeoutMs * 2.5, timeoutMs + 3500);
    let startIndex = 1;
    let useInputData = true;

    for (let page = 1; page <= maxPages; page++) {
      const remainingMs = deadlineAt - Date.now();
      if (page > 1 && remainingMs < 800) break;
      const callTimeout = page === 1 ? timeoutMs : Math.min(timeoutMs, Math.max(1000, remainingMs - 100));

      let resp = await invokeExternalApiConnector<any>(connectorId, {
        method: 'GET',
        relativePath,
        ...(useInputData
          ? {
              query: buildSdpInputQuery({
                row_count: rowCount,
                start_index: startIndex,
              }),
            }
          : {}),
        headers: {
          Accept: SDP_ACCEPT_HEADER,
        },
        timeoutMs: callTimeout,
      });

      if (
        page === 1 &&
        useInputData &&
        (!resp.ok || !Array.isArray(resp.data?.[collectionKey])) &&
        (resp.httpCode === 400 || resp.httpCode === 404 || resp.httpCode === 406)
      ) {
        useInputData = false;
        resp = await invokeExternalApiConnector<any>(connectorId, {
          method: 'GET',
          relativePath,
          headers: {
            Accept: SDP_ACCEPT_HEADER,
          },
          timeoutMs: callTimeout,
        });
      }

      if (!resp.ok || !resp.data) break;
      const list = resp.data[collectionKey];
      const pageRows = Array.isArray(list) ? list : [];
      if (pageRows.length === 0) break;

      let addedOnPage = 0;
      for (const item of pageRows) {
        const idStr = String(item?.id ?? item?.user_id ?? '').trim();
        const nameStr = String(item?.name ?? item?.display_name ?? '').trim().toLowerCase();
        const dedupeKey = idStr ? `id:${idStr}` : nameStr ? `name:${nameStr}` : `idx:${collected.length}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          collected.push(item);
          addedOnPage++;
        }
      }

      if (!useInputData || addedOnPage === 0) break;
      const hasMoreFlag = resp.data?.list_info?.has_more_rows;
      if (hasMoreFlag === false) break;
      if (hasMoreFlag !== true && pageRows.length < Math.min(rowCount, 100)) break;

      startIndex += pageRows.length;
    }

    return collected;
  } catch {
    return [];
  }
}

async function fetchSdpCatalogsCached(
  connectorId: string,
  deadlineAt: number
): Promise<{
  techs: any[];
  statuses: any[];
  priorities: any[];
  groups: any[];
}> {
  const cached = catalogCache.get(connectorId);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      techs: cached.techs,
      statuses: cached.statuses,
      priorities: cached.priorities,
      groups: cached.groups,
    };
  }
  // Never starve catalogs when prior ticket scans ran long: guarantee at least 4.5s window
  const effectiveDeadline = Math.max(deadlineAt, Date.now() + 4500);

  // Query in gentle pairs of 2 instead of firing 5 concurrent sockets against SDP
  const perCallTimeout = Math.min(6000, Math.max(2500, effectiveDeadline - Date.now() - 400));
  const [techs, statuses] = await Promise.all([
    fetchSdpLookupList(connectorId, '/api/v3/technicians', 'technicians', 200, perCallTimeout, 15),
    fetchSdpLookupList(connectorId, '/api/v3/statuses', 'statuses', 100, perCallTimeout, 5),
  ]);

  let priorities: any[] = [];
  let groups: any[] = [];
  if (effectiveDeadline - Date.now() >= 1800) {
    const secondTimeout = Math.min(5500, Math.max(1800, effectiveDeadline - Date.now() - 300));
    [priorities, groups] = await Promise.all([
      fetchSdpLookupList(connectorId, '/api/v3/priorities', 'priorities', 100, secondTimeout, 5),
      fetchSdpLookupList(connectorId, '/api/v3/groups', 'groups', 150, secondTimeout, 8),
    ]);
  }

  if (techs.length > 0 || statuses.length > 0 || priorities.length > 0 || groups.length > 0) {
    catalogCache.set(connectorId, {
      expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
      techs,
      statuses,
      priorities,
      groups,
    });
  }
  return { techs, statuses, priorities, groups };
}

export async function fetchSdpTechnicianDirectory(params: {
  connectorId: string;
  forceRefresh?: boolean;
}): Promise<SdpTechnicianDirectoryEntry[]> {
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const now = Date.now();
  const cached = technicianDirectoryCache.get(connector.id);
  if (!params.forceRefresh && cached && cached.expiresAt > now) {
    return cached.technicians;
  }

  const deadlineAt = now + 15_000;
  const entriesByKey = new Map<string, SdpTechnicianDirectoryEntry>();
  const idToKey = new Map<string, string>();
  const emailToKey = new Map<string, string>();
  const normToKey = new Map<string, string>();

  const registerEntry = (cand: {
    id?: string;
    name?: string;
    email?: string;
    department?: string;
    supportGroups?: string[];
    jobTitle?: string;
    site?: string;
    loginName?: string;
  }) => {
    const cleanName = String(cand.name || '').trim();
    const cleanId = String(cand.id || '').trim();
    const cleanEmail = String(cand.email || '').trim();
    if (!cleanName || /^(unassigned|none|-|null)$/i.test(cleanName)) return;
    const norm = normalizeTechIdentityKey(cleanName);
    if (!norm) return;

    let key =
      (cleanId && /^\d+$/.test(cleanId) ? idToKey.get(cleanId) : undefined) ||
      (cleanEmail && cleanEmail.includes('@') ? emailToKey.get(cleanEmail.toLowerCase()) : undefined) ||
      normToKey.get(norm);

    if (!key) {
      key = cleanId && /^\d+$/.test(cleanId) ? `id:${cleanId}` : `norm:${norm}`;
    }

    const existing = entriesByKey.get(key);
    const mergedGroups = Array.from(
      new Set([...(existing?.supportGroups || []), ...(cand.supportGroups || [])].filter(Boolean))
    );
    const preferCleanId =
      existing?.id && /^\d+$/.test(existing.id)
        ? existing.id
        : cleanId || existing?.id || cleanName;

    const merged: SdpTechnicianDirectoryEntry = {
      id: preferCleanId,
      name:
        existing?.name && existing.name.length >= cleanName.length && !/^\d+$/.test(existing.name)
          ? existing.name
          : cleanName,
      ...(existing?.email || cleanEmail ? { email: existing?.email || cleanEmail } : {}),
      ...(existing?.department || cand.department
        ? { department: existing?.department || cand.department }
        : {}),
      ...(mergedGroups.length > 0 ? { supportGroups: mergedGroups } : {}),
      ...(existing?.jobTitle || cand.jobTitle ? { jobTitle: existing?.jobTitle || cand.jobTitle } : {}),
      ...(existing?.site || cand.site ? { site: existing?.site || cand.site } : {}),
      ...(existing?.loginName || cand.loginName
        ? { loginName: existing?.loginName || cand.loginName }
        : {}),
    };
    entriesByKey.set(key, merged);
    if (cleanId && /^\d+$/.test(cleanId)) idToKey.set(cleanId, key);
    if (merged.id && /^\d+$/.test(merged.id)) idToKey.set(merged.id, key);
    if (merged.email && merged.email.includes('@')) emailToKey.set(merged.email.toLowerCase(), key);
    normToKey.set(norm, key);
  };

  // 1) Primary catalog (/api/v3/technicians — full paginated sweep)
  const catalogs = !params.forceRefresh
    ? await fetchSdpCatalogsCached(connector.id, deadlineAt)
    : {
        techs: await fetchSdpLookupList(connector.id, '/api/v3/technicians', 'technicians', 200, 6000, 20),
        statuses: [],
        priorities: [],
        groups: [],
      };

  for (const rt of catalogs.techs || []) {
    const tName = String(
      rt?.name ?? rt?.display_name ?? [rt?.first_name, rt?.last_name].filter(Boolean).join(' ') ?? ''
    ).trim();
    if (!tName) continue;
    const { department, supportGroups } = extractTechnicianDepartmentAndGroups(rt);
    registerEntry({
      id: String(rt?.id ?? rt?.user_id ?? '').trim(),
      name: tName,
      email: String(rt?.email_id ?? rt?.email ?? '').trim(),
      department,
      supportGroups,
      jobTitle: String(rt?.job_title ?? rt?.jobtitle ?? '').trim(),
      site: extractSdpNamedValue(rt?.site),
      loginName: String(rt?.login_name ?? rt?.user_name ?? '').trim(),
    });
  }

  // 2) Secondary /api/v3/users?is_technician=true sweep (SDP frequently hides inactive/non-primary-site techs or omits department in /technicians)
  if (deadlineAt - Date.now() > 2500) {
    try {
      const pageSize = 200;
      let startIndex = 1;
      for (let pg = 0; pg < 8; pg++) {
        if (deadlineAt - Date.now() < 1500) break;
        const uResp = await invokeExternalApiConnector<any>(connector.id, {
          method: 'GET',
          relativePath: '/api/v3/users',
          query: buildSdpInputQuery({
            row_count: pageSize,
            start_index: startIndex,
            search_criteria: {
              field: 'is_technician',
              condition: 'is',
              value: 'true',
            },
          }),
          headers: { Accept: SDP_ACCEPT_HEADER },
          timeoutMs: Math.min(4500, Math.max(1400, deadlineAt - Date.now() - 300)),
        }).catch(() => null);

        if (!uResp?.ok || !Array.isArray(uResp.data?.users) || uResp.data.users.length === 0) break;
        const rows: any[] = uResp.data.users;
        // Guard against SDP builds that ignore search_criteria and return end-users too
        const hasMixedNonTechs = rows.some((r) => r?.is_technician === false);
        for (const r of rows) {
          const isTechFlag =
            r?.is_technician === true ||
            String(r?.is_technician || '').toLowerCase() === 'true' ||
            (!hasMixedNonTechs && rows.length <= 250);
          if (!isTechFlag) continue;
          const tName = String(
            r?.name ?? r?.display_name ?? [r?.first_name, r?.last_name].filter(Boolean).join(' ') ?? ''
          ).trim();
          if (!tName) continue;
          const { department, supportGroups } = extractTechnicianDepartmentAndGroups(r);
          registerEntry({
            id: String(r?.id ?? r?.user_id ?? '').trim(),
            name: tName,
            email: String(r?.email_id ?? r?.email ?? '').trim(),
            department,
            supportGroups,
            jobTitle: String(r?.job_title ?? r?.jobtitle ?? '').trim(),
            site: extractSdpNamedValue(r?.site),
            loginName: String(r?.login_name ?? r?.user_name ?? '').trim(),
          });
        }
        if (hasMixedNonTechs && pg === 0 && !uResp.data?.list_info?.has_more_rows) break;
        const hasMore = Boolean(uResp.data?.list_info?.has_more_rows) || rows.length >= Math.min(pageSize, 100);
        if (!hasMore) break;
        startIndex += rows.length;
      }
    } catch {
      // Non-fatal fallback
    }
  }

  // 3) Supplement from PostgreSQL ticket cache (catches historical / reassigned technicians omitted from /technicians)
  try {
    const dbRes = await getManageEngineSdpTicketsCacheFromDb(connector.id, { limit: 10000 });
    const dbTickets = Array.isArray(dbRes?.tickets) ? dbRes.tickets : [];
    for (const rawTk of dbTickets) {
      const normTk = normalizeSdpTicket(rawTk);
      if (normTk.technician.isUnassigned || !normTk.technician.name) continue;
      registerEntry({
        id: normTk.technician.id,
        name: normTk.technician.name,
        email: normTk.technician.email || '',
        supportGroups:
          normTk.group.name && normTk.group.name !== '-' ? [normTk.group.name] : [],
      });
    }
  } catch {
    // Non-fatal DB supplement
  }

  // 4) Enrich missing departments / emails from cached requester/user directory + assets DB
  const reqDirCached = requesterFullDirectoryCache.get(connector.id)?.users || [];
  if (reqDirCached.length > 0) {
    const reqById = new Map<string, SdpUserDirectoryEntry>();
    const reqByEmail = new Map<string, SdpUserDirectoryEntry>();
    const reqByNorm = new Map<string, SdpUserDirectoryEntry>();
    for (const u of reqDirCached) {
      if (u.id) reqById.set(u.id, u);
      if (u.email) reqByEmail.set(u.email.toLowerCase(), u);
      const nk = normalizeTechIdentityKey(u.name);
      if (nk) reqByNorm.set(nk, u);
    }
    for (const entry of entriesByKey.values()) {
      const match =
        (entry.id && reqById.get(entry.id)) ||
        (entry.email && reqByEmail.get(entry.email.toLowerCase())) ||
        reqByNorm.get(normalizeTechIdentityKey(entry.name));
      if (match) {
        if (!entry.department && match.department) entry.department = match.department;
        if (!entry.email && match.email) entry.email = match.email;
        if (!entry.jobTitle && match.jobTitle) entry.jobTitle = match.jobTitle;
        if (!entry.site && match.site) entry.site = match.site;
      }
    }
  }

  try {
    const assetsDb = await getManageEngineAssetsOverviewFromDb({ connectorId: connector.id });
    if (assetsDb?.assets) {
      const astDeptById = new Map<string, string>();
      const astDeptByEmail = new Map<string, string>();
      const astDeptByNorm = new Map<string, string>();
      for (const ast of assetsDb.assets) {
        const dept = String(ast.assignedUser?.department || ast.department || '').trim();
        if (!dept || dept === '-') continue;
        const uid = String(ast.assignedUser?.id || '').trim();
        const uEmail = String(ast.assignedUser?.email || '').trim().toLowerCase();
        const uNorm = normalizeTechIdentityKey(String(ast.assignedUser?.name || '').trim());
        if (uid) astDeptById.set(uid, dept);
        if (uEmail) astDeptByEmail.set(uEmail, dept);
        if (uNorm) astDeptByNorm.set(uNorm, dept);
      }
      for (const entry of entriesByKey.values()) {
        if (!entry.department) {
          entry.department =
            (entry.id && astDeptById.get(entry.id)) ||
            (entry.email && astDeptByEmail.get(entry.email.toLowerCase())) ||
            astDeptByNorm.get(normalizeTechIdentityKey(entry.name)) ||
            undefined;
        }
      }
    }
  } catch {
    // Non-fatal assets DB lookup
  }

  const technicians = Array.from(entriesByKey.values()).sort((a, b) => a.name.localeCompare(b.name));
  if (technicians.length > 0) {
    technicianDirectoryCache.set(connector.id, {
      expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
      technicians,
    });
  }
  return technicians;
}

async function sendSdpMutation(
  connectorId: string,
  method: 'POST' | 'PUT',
  relativePath: string,
  inputDataPayload: Record<string, any>
): Promise<any> {
  const formBody = `input_data=${encodeURIComponent(JSON.stringify(inputDataPayload))}`;
  let resp = await invokeExternalApiConnector<any>(connectorId, {
    method,
    relativePath,
    headers: {
      Accept: SDP_ACCEPT_HEADER,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body: formBody,
    timeoutMs: 20000,
  });

  // Fallback: some proxies / API gateways expect JSON body instead of form-urlencoded
  if (!resp.ok && (resp.httpCode === 400 || resp.httpCode === 415)) {
    const jsonResp = await invokeExternalApiConnector<any>(connectorId, {
      method,
      relativePath,
      headers: {
        Accept: SDP_ACCEPT_HEADER,
        'Content-Type': 'application/json',
      },
      body: inputDataPayload,
      timeoutMs: 20000,
    });
    if (jsonResp.ok) {
      resp = jsonResp;
    }
  }

  const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
  if (!resp.ok || errMsg) {
    throw new SdpApiServiceError(
      errMsg || `ManageEngine SDP returned HTTP ${resp.httpCode}`,
      resp.httpCode === 401 || resp.httpCode === 403 ? 502 : resp.httpCode || 502,
      errMsg
        ? `خطا از سمت ManageEngine ServiceDesk Plus: ${errMsg}`
        : `درخواست به ManageEngine ServiceDesk Plus با کد ${resp.httpCode} ناموفق بود.`
    );
  }
  return resp.data;
}

// ============================================================================
// PER-CONNECTOR SLIDING-WINDOW RATE LIMITER & HTTP 429 ADAPTIVE COOLDOWN
// ManageEngine SDP enforces ~180 API requests/min; cap sustained bulk scans at
// 150 req/min (~2.5 req/s) with smooth token pacing & automatic 429 backoff.
// ============================================================================

const SDP_RATE_LIMIT_PER_MIN_DEFAULT = 150;
const SDP_RATE_LIMIT_BURST_ALLOWANCE = 4;
const SDP_TICKET_CACHE_FRESH_TTL_MS = 3 * 60_000;
const SDP_INITIAL_SYNC_RESPONSE_BUDGET_MS = 8_500;
const SDP_INITIAL_SYNC_MAX_TICKETS = 1_500;

interface SdpRateLimiterBucket {
  timestamps: number[];
  nextAllowedAtMs: number;
  cooldownUntilMs: number;
  consecutiveRateLimits: number;
  reducedLimitUntilMs: number;
  queue: Promise<void>;
}

export class SdpConnectorRateLimiter {
  private buckets = new Map<string, SdpRateLimiterBucket>();
  private readonly maxPerMinute: number;
  private readonly windowMs: number;
  private readonly burstAllowance: number;

  constructor(opts?: {
    maxPerMinute?: number;
    windowMs?: number;
    burstAllowance?: number;
  }) {
    this.maxPerMinute = Math.max(10, Math.min(180, opts?.maxPerMinute ?? SDP_RATE_LIMIT_PER_MIN_DEFAULT));
    this.windowMs = Math.max(1_000, opts?.windowMs ?? 60_000);
    this.burstAllowance = Math.max(1, opts?.burstAllowance ?? SDP_RATE_LIMIT_BURST_ALLOWANCE);
  }

  private getBucket(connectorId: string): SdpRateLimiterBucket {
    let b = this.buckets.get(connectorId);
    if (!b) {
      b = {
        timestamps: [],
        nextAllowedAtMs: 0,
        cooldownUntilMs: 0,
        consecutiveRateLimits: 0,
        reducedLimitUntilMs: 0,
        queue: Promise.resolve(),
      };
      this.buckets.set(connectorId, b);
    }
    return b;
  }

  private getEffectiveLimit(b: SdpRateLimiterBucket, now: number): number {
    if (b.reducedLimitUntilMs > now) {
      return Math.max(10, Math.floor(this.maxPerMinute * 0.8));
    }
    return this.maxPerMinute;
  }

  private prune(b: SdpRateLimiterBucket, now: number): void {
    const cutoff = now - this.windowMs;
    while (b.timestamps.length > 0 && b.timestamps[0] <= cutoff) {
      b.timestamps.shift();
    }
  }

  public getStats(connectorId: string): {
    requestsLastMinute: number;
    effectiveLimitPerMin: number;
    cooldownRemainingSec: number;
    cooldownUntilMs: number | null;
  } {
    const b = this.getBucket(connectorId);
    const now = Date.now();
    this.prune(b, now);
    const cooldownRemainingMs = Math.max(0, b.cooldownUntilMs - now);
    return {
      requestsLastMinute: b.timestamps.length,
      effectiveLimitPerMin: this.getEffectiveLimit(b, now),
      cooldownRemainingSec: Math.ceil(cooldownRemainingMs / 1000),
      cooldownUntilMs: cooldownRemainingMs > 0 ? b.cooldownUntilMs : null,
    };
  }

  public recordRateLimitHit(connectorId: string, retryAfterMs?: number): number {
    const b = this.getBucket(connectorId);
    const now = Date.now();
    b.consecutiveRateLimits++;
    const schedule = [20_000, 35_000, 55_000, 75_000];
    const fallbackWait = schedule[Math.min(b.consecutiveRateLimits - 1, schedule.length - 1)];
    const waitMs = Math.max(
      2_000,
      Math.min(120_000, retryAfterMs && retryAfterMs > 0 ? retryAfterMs : fallbackWait)
    );
    b.cooldownUntilMs = Math.max(b.cooldownUntilMs, now + waitMs);
    b.nextAllowedAtMs = Math.max(b.nextAllowedAtMs, b.cooldownUntilMs);
    b.reducedLimitUntilMs = now + 5 * 60_000;
    return waitMs;
  }

  public recordSuccess(connectorId: string): void {
    const b = this.getBucket(connectorId);
    if (b.consecutiveRateLimits > 0) {
      b.consecutiveRateLimits = 0;
    }
  }

  public acquireSlot(
    connectorId: string,
    opts?: {
      checkCancelled?: () => boolean;
      onCooldownWait?: (cooldownUntilMs: number) => void;
    }
  ): Promise<void> {
    const b = this.getBucket(connectorId);
    const run = b.queue.catch(() => {}).then(async () => {
      while (true) {
        if (opts?.checkCancelled?.()) {
          throw new Error('SYNC_CANCELLED');
        }
        const now = Date.now();
        this.prune(b, now);
        const effectiveLimit = this.getEffectiveLimit(b, now);
        const minSpacingMs = Math.ceil(this.windowMs / effectiveLimit);

        if (b.cooldownUntilMs > now) {
          opts?.onCooldownWait?.(b.cooldownUntilMs);
          const sleepMs = Math.min(500, b.cooldownUntilMs - now);
          await new Promise((r) => setTimeout(r, sleepMs));
          continue;
        }

        if (b.timestamps.length >= effectiveLimit && b.timestamps[0] !== undefined) {
          const waitUntil = b.timestamps[0] + this.windowMs + 15;
          const sleepMs = Math.min(500, Math.max(25, waitUntil - now));
          await new Promise((r) => setTimeout(r, sleepMs));
          continue;
        }

        if (b.timestamps.length >= this.burstAllowance && b.nextAllowedAtMs > now) {
          const sleepMs = Math.min(500, b.nextAllowedAtMs - now);
          await new Promise((r) => setTimeout(r, sleepMs));
          continue;
        }

        const slotNow = Date.now();
        b.timestamps.push(slotNow);
        b.nextAllowedAtMs = Math.max(b.nextAllowedAtMs, slotNow) + minSpacingMs;
        return;
      }
    });
    b.queue = run.catch(() => {});
    return run;
  }
}

export const sdpConnectorRateLimiter = new SdpConnectorRateLimiter();

export function detectSdpRateLimitSignal(
  resp: Pick<InvokeExternalApiResponse<any>, 'ok' | 'httpCode' | 'data' | 'rawText'> | null | undefined
): { isRateLimited: boolean; retryAfterMs?: number; reason?: string } {
  if (!resp) return { isRateLimited: false };
  const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText) || '';
  const combined = `${errMsg} ${String(resp.rawText || '').slice(0, 600)}`;
  const explicit429 = resp.httpCode === 429;
  const keywordMatch =
    /(?:rate[\s_-]*limit|too[\s_-]*many[\s_-]*requests|quota[\s_-]*exceeded|throttl|requests?\s+per\s+minute|limit\s+reached|try\s+again\s+after)/i.test(
      combined
    );
  const statusCode = Number(resp.data?.response_status?.status_code || 0);
  const isRateStatusCode = statusCode === 429 || statusCode === 4029;
  if (
    !explicit429 &&
    !isRateStatusCode &&
    !(keywordMatch && (!resp.ok || resp.httpCode === 400 || resp.httpCode === 403 || resp.httpCode === 503))
  ) {
    return { isRateLimited: false };
  }

  let retryAfterMs: number | undefined;
  const rawRetryAfter = Number((resp.data as any)?.retry_after ?? (resp.data as any)?.retryAfter);
  if (Number.isFinite(rawRetryAfter) && rawRetryAfter > 0) {
    retryAfterMs = rawRetryAfter < 1000 ? rawRetryAfter * 1000 : rawRetryAfter;
  } else {
    const secMatch = combined.match(/(?:retry\s*after|wait|in)\s*(\d{1,3})\s*(?:s|sec|seconds)/i);
    if (secMatch) {
      retryAfterMs = Number(secMatch[1]) * 1000;
    } else if (/minute/i.test(combined)) {
      retryAfterMs = 60_000;
    }
  }

  return {
    isRateLimited: true,
    retryAfterMs,
    reason: errMsg || `HTTP ${resp.httpCode} rate limit`,
  };
}

export async function invokeSdpApiPaced<T = any>(
  connectorId: string,
  reqOptions: {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    relativePath: string;
    query?: Record<string, string>;
    headers?: Record<string, string>;
    body?: any;
    timeoutMs?: number;
  },
  opts?: {
    limiter?: SdpConnectorRateLimiter;
    maxRetries?: number;
    checkCancelled?: () => boolean;
    onCooldownWait?: (cooldownUntilMs: number) => void;
    invoker?: typeof invokeExternalApiConnector;
  }
): Promise<InvokeExternalApiResponse<T>> {
  const limiter = opts?.limiter || sdpConnectorRateLimiter;
  const invoker = opts?.invoker || invokeExternalApiConnector;
  const maxRetries = Math.max(1, opts?.maxRetries ?? 3);

  let lastResp: InvokeExternalApiResponse<T> | null = null;
  let lastErr: any = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    if (opts?.checkCancelled?.()) {
      throw new Error('SYNC_CANCELLED');
    }

    await limiter.acquireSlot(connectorId, {
      checkCancelled: opts?.checkCancelled,
      onCooldownWait: opts?.onCooldownWait,
    });

    try {
      const resp = await invoker<T>(connectorId, reqOptions as any);
      lastResp = resp;
      const rl = detectSdpRateLimitSignal(resp);
      if (rl.isRateLimited) {
        const waitMs = limiter.recordRateLimitHit(connectorId, rl.retryAfterMs);
        opts?.onCooldownWait?.(Date.now() + waitMs);
        if (attempt < maxRetries) {
          continue;
        }
        return resp;
      }

      if (resp.ok) {
        limiter.recordSuccess(connectorId);
        return resp;
      }

      // Retry transient 502/503/504 errors cleanly; immediately return deterministic 4xx (like 400/401/404)
      if (resp.httpCode >= 400 && resp.httpCode < 500) {
        return resp;
      }

      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, Math.min(4_000, 750 * attempt)));
        continue;
      }
      return resp;
    } catch (err: any) {
      if (err?.message === 'SYNC_CANCELLED' || opts?.checkCancelled?.()) {
        throw new Error('SYNC_CANCELLED');
      }
      lastErr = err;
      const unwrapped = unwrapNetworkError(err);
      const isAuth = /authtoken|unauthorized|401|403/i.test(unwrapped.message || '');
      if (isAuth || attempt >= maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, Math.min(4_000, 800 * attempt)));
    }
  }

  if (lastResp) return lastResp;
  throw lastErr || new Error('ManageEngine SDP API call failed');
}

interface SdpActiveTicketSyncJob {
  connectorId: string;
  targetMaxTickets: number; // -1 = all
  dateField: 'created' | 'lastResponse';
  dateRangePreset: ManageEngineSdpDateRangePreset;
  minDateMs: number | null;
  maxDateMs: number | null;
  activeQueryMode: 'date_and' | 'date_between' | 'sorted' | 'minimal' | 'bare';
  status: 'syncing' | 'cooldown' | 'completed' | 'paused' | 'error';
  isRunning: boolean;
  cancelRequested: boolean;
  loadedCount: number;
  totalAvailableInSdp: number;
  currentPage: number;
  effectivePageSize: number;
  nextStartIndex: number;
  cooldownUntilMs: number | null;
  startedAtMs: number;
  completedAtMs: number | null;
  lastError: string | null;
  promise: Promise<void> | null;
}

const activeSdpTicketSyncJobs = new Map<string, SdpActiveTicketSyncJob>();

function computeSdpSyncEtaSeconds(params: {
  loadedCount: number;
  targetCount: number;
  startedAtMs: number;
  cooldownRemainingSec: number;
}): number | null {
  const { loadedCount, targetCount, startedAtMs, cooldownRemainingSec } = params;
  if (targetCount <= 0 || loadedCount >= targetCount) return 0;
  const elapsedSec = Math.max(1, (Date.now() - startedAtMs) / 1000);
  const remainingTickets = Math.max(0, targetCount - loadedCount);
  // Blend observed throughput with realistic 150 req/min rate estimate once > 100 rows loaded
  const observedRatePerSec = loadedCount >= 200 ? loadedCount / elapsedSec : 0;
  const expectedPerSec = observedRatePerSec > 5 ? observedRatePerSec : (150 / 60) * 100;
  return Math.max(1, Math.round(remainingTickets / Math.max(1, expectedPerSec) + cooldownRemainingSec));
}

function buildSdpSyncProgressSnapshot(
  connectorId: string,
  state?: ManageEngineSdpTicketSyncStateRecord | null,
  dataSource: SdpTicketSyncProgress['dataSource'] = 'live_sdp'
): SdpTicketSyncProgress {
  const job = activeSdpTicketSyncJobs.get(connectorId);
  const rlStats = sdpConnectorRateLimiter.getStats(connectorId);
  const effectiveTargetMax = job ? job.targetMaxTickets : state?.targetMaxTickets ?? 100;
  const totalAvail = job
    ? job.totalAvailableInSdp
    : state?.totalAvailableInSdp ?? 0;
  const loaded = job ? job.loadedCount : state?.loadedCount ?? 0;
  const targetCount =
    effectiveTargetMax <= 0
      ? totalAvail > 0
        ? totalAvail
        : loaded
      : totalAvail > 0
      ? Math.min(effectiveTargetMax, totalAvail)
      : effectiveTargetMax;
  const isCooldown = rlStats.cooldownRemainingSec > 0 || job?.status === 'cooldown';
  const status: SdpTicketSyncProgress['status'] = job?.isRunning
    ? isCooldown
      ? 'cooldown'
      : 'syncing'
    : state?.status || 'idle';
  const startedAtMs = job
    ? job.startedAtMs
    : state?.startedAt
    ? Date.parse(state.startedAt) || Date.now()
    : Date.now();

  return {
    status,
    isSyncing: Boolean(job?.isRunning),
    targetMaxTickets: effectiveTargetMax,
    loadedCount: loaded,
    targetCount,
    totalAvailableInSdp: Math.max(totalAvail, loaded),
    currentPage: job ? job.currentPage : state?.currentPage ?? 0,
    effectivePageSize: job ? job.effectivePageSize : state?.effectivePageSize ?? 100,
    rateLimitPerMin: rlStats.effectiveLimitPerMin,
    requestsLastMinute: rlStats.requestsLastMinute,
    cooldownRemainingSec: rlStats.cooldownRemainingSec,
    etaSeconds:
      job?.isRunning
        ? computeSdpSyncEtaSeconds({
            loadedCount: loaded,
            targetCount,
            startedAtMs,
            cooldownRemainingSec: rlStats.cooldownRemainingSec,
          })
        : null,
    startedAt: job ? new Date(job.startedAtMs).toISOString() : state?.startedAt ?? null,
    completedAt: job?.completedAtMs
      ? new Date(job.completedAtMs).toISOString()
      : state?.completedAt ?? null,
    dataSource,
    lastError: job ? job.lastError : state?.lastError ?? null,
  };
}

export async function getManageEngineSdpTicketSyncProgress(
  connectorId: string
): Promise<SdpTicketSyncProgress> {
  const state = await getManageEngineSdpTicketSyncStateFromDb(connectorId);
  const active = activeSdpTicketSyncJobs.get(connectorId);
  return buildSdpSyncProgressSnapshot(
    connectorId,
    state,
    active?.isRunning ? 'incremental_sync' : 'database_cache'
  );
}

export async function stopManageEngineSdpTicketSync(
  connectorId: string
): Promise<SdpTicketSyncProgress> {
  const job = activeSdpTicketSyncJobs.get(connectorId);
  if (job && job.isRunning) {
    job.cancelRequested = true;
    job.status = 'paused';
    await Promise.race([
      job.promise?.catch(() => {}) || Promise.resolve(),
      new Promise((r) => setTimeout(r, 1_500)),
    ]);
  }
  const state = await getManageEngineSdpTicketSyncStateFromDb(connectorId);
  if (state.status === 'syncing' || state.status === 'cooldown') {
    await upsertManageEngineSdpTicketSyncStateInDb(connectorId, {
      status: 'paused',
    });
  }
  const latest = await getManageEngineSdpTicketSyncStateFromDb(connectorId);
  return buildSdpSyncProgressSnapshot(connectorId, latest, 'database_cache');
}

export async function startManageEngineSdpTicketSync(params: {
  connectorId: string;
  maxTickets?: number;
  fullResync?: boolean;
  dateField?: 'created' | 'lastResponse';
  dateRangePreset?: ManageEngineSdpDateRangePreset;
  dateFrom?: string;
  dateTo?: string;
  clientRangeStartMs?: number | null;
  clientRangeEndMs?: number | null;
}): Promise<SdpTicketSyncProgress> {
  const { fullResync = false } = params;
  if (fullResync) {
    await stopManageEngineSdpTicketSync(params.connectorId);
    await clearManageEngineSdpTicketsCacheInDb(params.connectorId);
    await upsertManageEngineSdpTicketSyncStateInDb(params.connectorId, {
      status: 'idle',
      loadedCount: 0,
      currentPage: 0,
      nextStartIndex: 1,
      completedAt: null,
      lastError: null,
    });
    invalidateSdpOverviewCache(params.connectorId);
  }
  const overview = await fetchSdpOverview({
    ...params,
    forceRefresh: true,
    forceFullResync: fullResync,
  });
  return (
    overview.syncProgress ||
    (await getManageEngineSdpTicketSyncProgress(params.connectorId))
  );
}

function buildSdpOverviewDateCriteria(
  dateField: 'created' | 'lastResponse',
  isDateBounded: boolean,
  minDateMs: number | null,
  maxDateMs: number | null,
  variant: 'date_and' | 'date_between'
): any {
  if (!isDateBounded || dateField !== 'created') return undefined;
  if (variant === 'date_between' && minDateMs !== null && maxDateMs !== null) {
    return {
      field: 'created_time',
      condition: 'between',
      values: [String(minDateMs), String(maxDateMs)],
    };
  }
  if (minDateMs !== null && maxDateMs !== null) {
    return [
      {
        field: 'created_time',
        condition: 'greater_than',
        value: String(Math.max(0, minDateMs - 1)),
      },
      {
        field: 'created_time',
        condition: 'less_than',
        value: String(maxDateMs + 1),
        logical_operator: 'AND',
      },
    ];
  }
  if (minDateMs !== null) {
    return {
      field: 'created_time',
      condition: 'greater_than',
      value: String(Math.max(0, minDateMs - 1)),
    };
  }
  if (maxDateMs !== null) {
    return {
      field: 'created_time',
      condition: 'less_than',
      value: String(maxDateMs + 1),
    };
  }
  return undefined;
}

export interface ChunkedSdpTicketFetchMeta {
  totalAvailableInSdp: number;
  effectivePageSize: number;
  activeQueryMode: 'date_and' | 'date_between' | 'sorted' | 'minimal' | 'bare';
  currentPage: number;
  nextStartIndex: number;
  hasMore: boolean;
  pausedByTimeBudget: boolean;
  cancelled: boolean;
  warnings: string[];
}

/**
 * Reusable progressive, rate-limited & adaptive page-size SDP ticket fetcher.
 * Supports multi-minute pagination across 10,000 -> 100,000+ tickets cleanly
 * without tripping ManageEngine SDP's ~180 req/min limit.
 */
export async function runChunkedSdpTicketFetch(params: {
  connectorId: string;
  baseUrl?: string;
  authType?: string;
  targetMaxTickets: number; // -1 for unlimited/all
  startPage?: number;
  startCursorIndex?: number;
  initialPageSize?: number;
  initialQueryMode?: 'date_and' | 'date_between' | 'sorted' | 'minimal' | 'bare';
  knownTotalAvailable?: number;
  dateField: 'created' | 'lastResponse';
  isDateBounded: boolean;
  minDateMs: number | null;
  maxDateMs: number | null;
  timeBudgetMs?: number; // If set, pauses cleanly once timeBudgetMs elapsed so caller can hand off to background sync
  batchConcurrency?: number;
  flushEveryPages?: number;
  seedSeenIds?: Set<string>;
  limiter?: SdpConnectorRateLimiter;
  invoker?: typeof invokeExternalApiConnector;
  checkCancelled?: () => boolean;
  onCooldownWait?: (cooldownUntilMs: number) => void;
  onBatch?: (
    batchTickets: SdpTicketItem[],
    meta: {
      currentPage: number;
      nextStartIndex: number;
      totalAvailableInSdp: number;
      effectivePageSize: number;
      totalFetchedSoFar: number;
    }
  ) => Promise<void> | void;
}): Promise<{
  tickets: SdpTicketItem[];
  meta: ChunkedSdpTicketFetchMeta;
}> {
  const {
    connectorId,
    targetMaxTickets,
    dateField,
    isDateBounded,
    minDateMs,
    maxDateMs,
  } = params;
  const isAll = targetMaxTickets <= 0;
  const maxLimit = isAll ? 500_000 : targetMaxTickets;
  const startedAt = Date.now();
  const limiter = params.limiter || sdpConnectorRateLimiter;
  const invoker = params.invoker || invokeExternalApiConnector;
  const probeState = connectorReportProbeCache.get(connectorId) || {};
  const warnings: string[] = [];

  const seenIds = params.seedSeenIds ? new Set<string>(params.seedSeenIds) : new Set<string>();
  const collected: SdpTicketItem[] = [];

  type QueryMode = 'date_and' | 'date_between' | 'sorted' | 'minimal' | 'bare';
  let activeQueryMode: QueryMode =
    params.initialQueryMode || (isDateBounded && dateField === 'created' ? 'date_and' : 'sorted');

  // Adaptive row_count probe: try 200 if allowed and needed, fall back transparently to 100
  let effectivePageSize =
    params.initialPageSize ||
    (probeState.maxRowCount === 100
      ? Math.min(100, maxLimit)
      : maxLimit >= 200
      ? 200
      : Math.min(100, maxLimit));

  const runPage = async (mode: QueryMode, startIdx: number, rowCount: number, timeoutMs: number) => {
    const criteria =
      mode === 'date_and' || mode === 'date_between'
        ? buildSdpOverviewDateCriteria(dateField, isDateBounded, minDateMs, maxDateMs, mode)
        : undefined;
    const query =
      mode === 'date_and' || mode === 'date_between'
        ? buildSdpInputQuery({
            row_count: rowCount,
            start_index: startIdx,
            sort_field: 'created_time',
            sort_order: 'desc',
            ...(criteria ? { search_criteria: criteria } : {}),
          })
        : mode === 'sorted'
        ? buildSdpInputQuery({
            row_count: rowCount,
            start_index: startIdx,
            sort_field: 'created_time',
            sort_order: 'desc',
          })
        : mode === 'minimal'
        ? buildSdpInputQuery({
            row_count: rowCount,
            start_index: startIdx,
          })
        : undefined;

    return invokeSdpApiPaced<any>(
      connectorId,
      {
        method: 'GET',
        relativePath: '/api/v3/requests',
        ...(query ? { query } : {}),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs,
      },
      {
        limiter,
        maxRetries: 5,
        checkCancelled: params.checkCancelled,
        onCooldownWait: params.onCooldownWait,
        invoker,
      }
    );
  };

  const shouldFallbackQuery = (resp: InvokeExternalApiResponse<any>): boolean => {
    if (!resp.ok) {
      return [400, 404, 406, 412, 415].includes(resp.httpCode);
    }
    const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
    return Boolean(errMsg && !/auth|token|unauthorized|permission/i.test(errMsg));
  };

  let currentPage = Math.max(0, (params.startPage || 1) - 1);
  let nextStartIndex = Math.max(1, params.startCursorIndex || 1);
  let totalAvailableInSdp = params.knownTotalAvailable || 0;
  let hasMore = true;
  let pausedByTimeBudget = false;
  let cancelled = false;
  let pendingBatchBuffer: SdpTicketItem[] = [];

  const isSortedDescByCreated = () =>
    activeQueryMode === 'sorted' ||
    activeQueryMode === 'date_and' ||
    activeQueryMode === 'date_between';

  // If starting at Page 1, run progressive query mode & row_count probe
  if (nextStartIndex === 1) {
    let firstPageResp: InvokeExternalApiResponse<any>;
    try {
      const attemptFirstWithSize = async (mode: QueryMode, rCount: number, tMs: number) =>
        runPage(mode, 1, rCount, tMs);

      if (isDateBounded && dateField === 'created') {
        firstPageResp = await attemptFirstWithSize('date_and', effectivePageSize, 13_000);
        if (shouldFallbackQuery(firstPageResp)) {
          const betweenResp = await attemptFirstWithSize('date_between', effectivePageSize, 11_000);
          if (
            betweenResp.ok &&
            !extractSdpResponseError(betweenResp.data, betweenResp.httpCode, betweenResp.rawText) &&
            betweenResp.data
          ) {
            firstPageResp = betweenResp;
            activeQueryMode = 'date_between';
          } else {
            firstPageResp = await attemptFirstWithSize('sorted', effectivePageSize, 12_000);
            activeQueryMode = 'sorted';
          }
        }
      } else {
        firstPageResp = await attemptFirstWithSize('sorted', effectivePageSize, 13_000);
      }

      if (shouldFallbackQuery(firstPageResp) && effectivePageSize > 100) {
        effectivePageSize = 100;
        probeState.maxRowCount = 100;
        connectorReportProbeCache.set(connectorId, probeState);
        firstPageResp = await attemptFirstWithSize(activeQueryMode, effectivePageSize, 12_000);
      }

      if (shouldFallbackQuery(firstPageResp)) {
        const minimalResp = await attemptFirstWithSize('minimal', effectivePageSize, 10_000);
        if (
          minimalResp.ok &&
          !extractSdpResponseError(minimalResp.data, minimalResp.httpCode, minimalResp.rawText) &&
          minimalResp.data
        ) {
          firstPageResp = minimalResp;
          activeQueryMode = 'minimal';
        } else if (shouldFallbackQuery(minimalResp)) {
          firstPageResp = await attemptFirstWithSize('bare', effectivePageSize, 10_000);
          activeQueryMode = 'bare';
        } else {
          firstPageResp = minimalResp;
        }
      }
    } catch (err: any) {
      if (err?.message === 'SYNC_CANCELLED') {
        return {
          tickets: collected,
          meta: {
            totalAvailableInSdp,
            effectivePageSize,
            activeQueryMode,
            currentPage,
            nextStartIndex,
            hasMore: true,
            pausedByTimeBudget: false,
            cancelled: true,
            warnings,
          },
        };
      }
      throw classifySdpConnectionError(err, params.baseUrl || '');
    }

    const firstErr = extractSdpResponseError(
      firstPageResp.data,
      firstPageResp.httpCode,
      firstPageResp.rawText
    );
    if (!firstPageResp.ok || firstErr || !firstPageResp.data) {
      throw buildSdpResponseFailure(
        firstPageResp,
        params.baseUrl || '',
        'Failed to load tickets from ManageEngine ServiceDesk Plus',
        'خطای دریافت تیکت‌ها از ManageEngine ServiceDesk Plus',
        params.authType
      );
    }

    const firstList: any[] = Array.isArray(firstPageResp.data.requests)
      ? firstPageResp.data.requests
      : firstPageResp.data.request
      ? [firstPageResp.data.request]
      : [];
    const firstListInfo = firstPageResp.data.list_info || {};
    totalAvailableInSdp = Number(firstListInfo.total_count ?? firstList.length) || firstList.length;

    // Detect if SDP silently capped row_count (e.g. asked 200, returned 100 with has_more_rows: true)
    if (effectivePageSize > 100 && firstList.length > 0 && firstList.length < effectivePageSize && Boolean(firstListInfo.has_more_rows)) {
      effectivePageSize = firstList.length;
      if (effectivePageSize <= 100) {
        probeState.maxRowCount = 100;
        connectorReportProbeCache.set(connectorId, probeState);
      }
    } else if (effectivePageSize === 200 && firstList.length === 200) {
      probeState.maxRowCount = 200;
      connectorReportProbeCache.set(connectorId, probeState);
    }

    let oldestCreatedOnFirstPage: number | null = null;
    for (const r of firstList) {
      const tk = normalizeSdpTicket(r);
      if (!tk.id || seenIds.has(tk.id)) continue;
      seenIds.add(tk.id);
      collected.push(tk);
      pendingBatchBuffer.push(tk);
      if (tk.createdAtMs && (oldestCreatedOnFirstPage === null || tk.createdAtMs < oldestCreatedOnFirstPage)) {
        oldestCreatedOnFirstPage = tk.createdAtMs;
      }
      if (collected.length >= maxLimit) break;
    }

    currentPage = 1;
    nextStartIndex = 1 + firstList.length;
    hasMore =
      activeQueryMode !== 'bare' &&
      firstList.length > 0 &&
      (Boolean(firstListInfo.has_more_rows) ||
        (firstList.length >= effectivePageSize && collected.length < maxLimit));

    if (
      isDateBounded &&
      isSortedDescByCreated() &&
      dateField === 'created' &&
      minDateMs !== null &&
      oldestCreatedOnFirstPage !== null &&
      oldestCreatedOnFirstPage < minDateMs - 86_400_000
    ) {
      hasMore = false;
    }

    if (pendingBatchBuffer.length > 0 && params.onBatch) {
      await params.onBatch(pendingBatchBuffer, {
        currentPage,
        nextStartIndex,
        totalAvailableInSdp,
        effectivePageSize,
        totalFetchedSoFar: collected.length,
      });
      pendingBatchBuffer = [];
    }
  }

  const batchConcurrency = Math.max(1, Math.min(4, params.batchConcurrency ?? 2));
  const flushEveryPages = Math.max(1, params.flushEveryPages ?? 5);
  let pagesSinceFlush = 0;

  while (hasMore && collected.length < maxLimit) {
    if (params.checkCancelled?.()) {
      cancelled = true;
      break;
    }
    if (params.timeBudgetMs && Date.now() - startedAt >= params.timeBudgetMs) {
      pausedByTimeBudget = true;
      break;
    }
    if (totalAvailableInSdp > 0 && nextStartIndex > totalAvailableInSdp) {
      hasMore = false;
      break;
    }

    const batchStarts: Array<{ pg: number; startIdx: number }> = [];
    const remainingCapacity = maxLimit - collected.length;
    const neededBatches = Math.max(1, Math.ceil(remainingCapacity / Math.max(1, effectivePageSize)));
    const countInBatch = Math.min(batchConcurrency, neededBatches);
    for (let b = 0; b < countInBatch; b++) {
      const candidateStart = nextStartIndex + b * effectivePageSize;
      if (totalAvailableInSdp > 0 && candidateStart > totalAvailableInSdp) break;
      batchStarts.push({ pg: currentPage + 1 + b, startIdx: candidateStart });
    }
    if (batchStarts.length === 0) {
      hasMore = false;
      break;
    }

    let batchResults: Array<{
      pg: number;
      startIdx: number;
      pageResp: InvokeExternalApiResponse<any> | null;
      err: any;
    }>;

    try {
      batchResults = await Promise.all(
        batchStarts.map(async ({ pg, startIdx }) => {
          try {
            const pageResp = await runPage(activeQueryMode, startIdx, effectivePageSize, 14_000);
            return { pg, startIdx, pageResp, err: null as any };
          } catch (pageErr: any) {
            return { pg, startIdx, pageResp: null, err: pageErr };
          }
        })
      );
    } catch (err: any) {
      if (err?.message === 'SYNC_CANCELLED') {
        cancelled = true;
        break;
      }
      throw err;
    }

    let stopLoop = false;
    for (const { pg, startIdx, pageResp, err: pageErr } of batchResults) {
      if (pageErr?.message === 'SYNC_CANCELLED' || params.checkCancelled?.()) {
        cancelled = true;
        stopLoop = true;
        break;
      }
      if (pageErr) {
        const unwrapped = unwrapNetworkError(pageErr);
        warnings.push(`Stopped cleanly at page ${pg}: ${unwrapped.message || 'network timeout'}`);
        hasMore = false;
        stopLoop = true;
        break;
      }
      if (!pageResp || !pageResp.ok || !Array.isArray(pageResp.data?.requests)) {
        const errMsg = pageResp
          ? extractSdpResponseError(pageResp.data, pageResp.httpCode, pageResp.rawText)
          : '';
        warnings.push(
          `Stopped cleanly at page ${pg} (HTTP ${pageResp?.httpCode ?? 'error'}${errMsg ? `: ${errMsg}` : ''}).`
        );
        hasMore = false;
        stopLoop = true;
        break;
      }

      const rows = pageResp.data.requests;
      currentPage = pg;
      nextStartIndex = Math.max(nextStartIndex, startIdx + rows.length);
      pagesSinceFlush++;

      let addedOnPage = 0;
      let pageOldestCreated: number | null = null;
      for (const r of rows) {
        const tk = normalizeSdpTicket(r);
        if (!tk.id || seenIds.has(tk.id)) continue;
        seenIds.add(tk.id);
        collected.push(tk);
        pendingBatchBuffer.push(tk);
        addedOnPage++;
        if (tk.createdAtMs && (pageOldestCreated === null || tk.createdAtMs < pageOldestCreated)) {
          pageOldestCreated = tk.createdAtMs;
        }
        if (collected.length >= maxLimit) break;
      }

      const pInfo = pageResp.data.list_info || {};
      if (Number(pInfo.total_count || 0) > totalAvailableInSdp) {
        totalAvailableInSdp = Number(pInfo.total_count);
      }

      const pageHasMore =
        rows.length > 0 &&
        addedOnPage > 0 &&
        (Boolean(pInfo.has_more_rows) || rows.length >= effectivePageSize);

      if (!pageHasMore) {
        hasMore = false;
        stopLoop = true;
        break;
      }
      if (
        isDateBounded &&
        isSortedDescByCreated() &&
        dateField === 'created' &&
        minDateMs !== null &&
        pageOldestCreated !== null &&
        pageOldestCreated < minDateMs - 86_400_000
      ) {
        hasMore = false;
        stopLoop = true;
        break;
      }
      if (collected.length >= maxLimit) {
        stopLoop = true;
        break;
      }
    }

    if (
      pendingBatchBuffer.length > 0 &&
      params.onBatch &&
      (pagesSinceFlush >= flushEveryPages || stopLoop || !hasMore || collected.length >= maxLimit)
    ) {
      await params.onBatch(pendingBatchBuffer, {
        currentPage,
        nextStartIndex,
        totalAvailableInSdp,
        effectivePageSize,
        totalFetchedSoFar: collected.length,
      });
      pendingBatchBuffer = [];
      pagesSinceFlush = 0;
    }

    if (stopLoop) break;
  }

  if (pendingBatchBuffer.length > 0 && params.onBatch) {
    await params.onBatch(pendingBatchBuffer, {
      currentPage,
      nextStartIndex,
      totalAvailableInSdp,
      effectivePageSize,
      totalFetchedSoFar: collected.length,
    });
  }

  return {
    tickets: collected,
    meta: {
      totalAvailableInSdp,
      effectivePageSize,
      activeQueryMode,
      currentPage,
      nextStartIndex,
      hasMore,
      pausedByTimeBudget,
      cancelled,
      warnings,
    },
  };
}

function buildSdpOverviewPayloadFromTickets(params: {
  connector: SdpConnectorSummary;
  ticketsInput: SdpTicketItem[];
  catalogs: { techs: any[]; statuses: any[]; priorities: any[]; groups: any[] };
  maxTickets: number;
  isAllTickets: boolean;
  isDateBounded: boolean;
  dateField: 'created' | 'lastResponse';
  minDateMs: number | null;
  maxDateMs: number | null;
  tzOffsetMinutes: number;
  totalAvailableInSdp: number;
  truncated: boolean;
  warnings: string[];
  startedAt: number;
  syncProgress?: SdpTicketSyncProgress;
}): SdpOverviewPayload {
  const {
    connector,
    ticketsInput,
    catalogs,
    maxTickets,
    isAllTickets,
    isDateBounded,
    dateField,
    minDateMs,
    maxDateMs,
    tzOffsetMinutes,
    totalAvailableInSdp,
    truncated,
    warnings,
    startedAt,
    syncProgress,
  } = params;

  const {
    techs: rawTechs,
    statuses: rawStatuses,
    priorities: rawPriorities,
    groups: rawGroups,
  } = catalogs;

  const dateFilteredTickets = isDateBounded
    ? ticketsInput.filter((tk) => {
        const targetMs = dateField === 'lastResponse' ? tk.lastResponseAtMs : tk.createdAtMs;
        if (!targetMs) return false;
        if (minDateMs !== null && targetMs < minDateMs) return false;
        if (maxDateMs !== null && targetMs > maxDateMs) return false;
        return true;
      })
    : ticketsInput;

  const tickets = isAllTickets ? dateFilteredTickets : dateFilteredTickets.slice(0, maxTickets);

  // Hydrate tickets from short-lived ticket detail cache
  const nowMs = Date.now();
  for (let i = 0; i < tickets.length; i++) {
    const tk = tickets[i];
    const cachedEnrich = ticketEnrichCache.get(`${connector.id}::${tk.id}`);
    if (cachedEnrich && cachedEnrich.expiresAt > nowMs) {
      const cachedRespMs = cachedEnrich.lastResponseAtMs || 0;
      const curRespMs = tk.lastResponseAtMs || 0;
      const cachedHasResp = Boolean(
        cachedRespMs > 0 || cachedEnrich.lastResponseAt || cachedEnrich.lastResponseDisplay
      );
      const curHasResp = Boolean(curRespMs > 0 || tk.lastResponseAt || tk.lastResponseDisplay);
      if (cachedHasResp && (!curHasResp || (cachedRespMs > 0 && cachedRespMs > curRespMs))) {
        tk.lastResponseAt = cachedEnrich.lastResponseAt;
        tk.lastResponseAtMs = cachedEnrich.lastResponseAtMs;
        tk.lastResponseDisplay = cachedEnrich.lastResponseDisplay;
        tk.lastResponseSource = cachedEnrich.lastResponseSource;
        tk.hasUnrepliedResponse = false;
      }
      if (cachedEnrich.hasConversation) {
        tk.hasConversation = true;
        tk.hasUnrepliedResponse = false;
      }
      if (cachedEnrich.hasNotes) tk.hasNotes = true;
      const mergedApproval = mergeSdpApprovalStatus(cachedEnrich.approvalStatus, tk.approvalStatus);
      if (mergedApproval) {
        tk.approvalStatus = mergedApproval;
      }
    }
  }

  // Build Per-Technician Statistics
  const techMap = new Map<
    string,
    {
      stat: SdpTechnicianStat;
      statusMap: Map<string, SdpTechnicianStatusCount>;
      latestMs: number;
    }
  >();

  const techEmailLookup = new Map<string, string>();
  for (const rt of rawTechs) {
    const tName = String(rt?.name || '').trim();
    const tId = String(rt?.id || '').trim();
    const tEmail = String(rt?.email_id || '').trim();
    if (tName && tEmail) techEmailLookup.set(tName.toLowerCase(), tEmail);
    if (tId && tEmail) techEmailLookup.set(tId, tEmail);
  }

  let totalOpen = 0;
  let totalInProgress = 0;
  let totalOnHold = 0;
  let totalResolvedClosed = 0;
  let totalUnassigned = 0;
  let totalOverdue = 0;
  let totalUnanswered = 0;

  const todayYmd = toLocalYmd(Date.now(), tzOffsetMinutes);

  for (const tk of tickets) {
    if (tk.status.bucket === 'open') totalOpen++;
    else if (tk.status.bucket === 'in_progress') totalInProgress++;
    else if (tk.status.bucket === 'on_hold') totalOnHold++;
    else if (tk.status.bucket === 'resolved' || tk.status.bucket === 'closed') totalResolvedClosed++;

    if (tk.technician.isUnassigned) totalUnassigned++;
    if (tk.isOverdue && !tk.status.isClosed) totalOverdue++;
    if (tk.hasUnrepliedResponse) totalUnanswered++;

    const mapKey = tk.technician.isUnassigned
      ? '__unassigned__'
      : tk.technician.name.toLowerCase();
    let entry = techMap.get(mapKey);
    if (!entry) {
      const resolvedEmail =
        tk.technician.email ||
        techEmailLookup.get(tk.technician.id) ||
        techEmailLookup.get(tk.technician.name.toLowerCase()) ||
        '';
      entry = {
        stat: {
          technicianId: tk.technician.id,
          technicianName: tk.technician.name,
          email: resolvedEmail,
          isUnassigned: tk.technician.isUnassigned,
          total: 0,
          activeCount: 0,
          openCount: 0,
          inProgressCount: 0,
          onHoldCount: 0,
          resolvedClosedCount: 0,
          overdueCount: 0,
          unansweredCount: 0,
          todayCount: 0,
          todayActiveCount: 0,
          todayResolvedCount: 0,
          latestTicketAt: null,
          statusBreakdown: [],
        },
        statusMap: new Map(),
        latestMs: 0,
      };
      techMap.set(mapKey, entry);
    }

    entry.stat.total++;
    if (!tk.status.isClosed) entry.stat.activeCount++;
    if (tk.status.bucket === 'open') entry.stat.openCount++;
    else if (tk.status.bucket === 'in_progress') entry.stat.inProgressCount++;
    else if (tk.status.bucket === 'on_hold') entry.stat.onHoldCount++;
    else if (tk.status.bucket === 'resolved' || tk.status.bucket === 'closed') {
      entry.stat.resolvedClosedCount++;
    }
    if (tk.isOverdue && !tk.status.isClosed) entry.stat.overdueCount++;
    if (tk.hasUnrepliedResponse) entry.stat.unansweredCount++;

    const createdYmd = tk.createdAtMs ? toLocalYmd(tk.createdAtMs, tzOffsetMinutes) : '';
    const updatedYmd = tk.lastUpdatedAtMs ? toLocalYmd(tk.lastUpdatedAtMs, tzOffsetMinutes) : '';
    const isCreatedToday = createdYmd === todayYmd;
    const isResolvedToday = tk.status.isClosed && (createdYmd === todayYmd || updatedYmd === todayYmd);
    if (isCreatedToday) {
      entry.stat.todayCount++;
      if (!tk.status.isClosed) entry.stat.todayActiveCount++;
    }
    if (isResolvedToday) {
      entry.stat.todayResolvedCount++;
    }

    const refMs = tk.lastResponseAtMs || tk.createdAtMs || 0;
    if (refMs > entry.latestMs) {
      entry.latestMs = refMs;
      entry.stat.latestTicketAt = new Date(refMs).toISOString();
    }

    const existingStatus = entry.statusMap.get(tk.status.name);
    if (existingStatus) {
      existingStatus.count++;
    } else {
      entry.statusMap.set(tk.status.name, {
        name: tk.status.name,
        count: 1,
        color: tk.status.color,
        bucket: tk.status.bucket,
      });
    }
  }

  const technicianStats: SdpTechnicianStat[] = Array.from(techMap.values())
    .map((entry) => ({
      ...entry.stat,
      statusBreakdown: Array.from(entry.statusMap.values()).sort((a, b) => b.count - a.count),
    }))
    .sort((a, b) => {
      if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
      if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
      return b.total - a.total;
    });

  const statusMap = new Map<string, SdpNamedOption>();
  for (const rs of rawStatuses) {
    const name = String(rs?.name || '').trim();
    if (!name) continue;
    const bucket = classifyStatusBucket(name, Boolean(rs?.stop_timer));
    statusMap.set(name.toLowerCase(), {
      id: String(rs?.id ?? name).trim(),
      name,
      color: rs?.color ? String(rs.color).trim() : undefined,
      isClosed: bucket === 'closed' || bucket === 'resolved',
      bucket,
    });
  }
  for (const tk of tickets) {
    const key = tk.status.name.toLowerCase();
    if (!statusMap.has(key)) {
      statusMap.set(key, {
        id: tk.status.id,
        name: tk.status.name,
        color: tk.status.color,
        isClosed: tk.status.isClosed,
        bucket: tk.status.bucket,
      });
    }
  }

  const techFacetMap = new Map<string, SdpNamedOption>();
  for (const rt of rawTechs) {
    const name = String(rt?.name || '').trim();
    if (!name) continue;
    const { department, supportGroups } = extractTechnicianDepartmentAndGroups(rt);
    const normKey = normalizeTechIdentityKey(name) || name.toLowerCase();
    techFacetMap.set(normKey, {
      id: String(rt?.id ?? name).trim(),
      name,
      email: rt?.email_id ? String(rt.email_id).trim() : undefined,
      ...(department ? { department } : {}),
      ...(supportGroups.length > 0 ? { supportGroups } : {}),
    });
  }
  for (const tk of tickets) {
    if (tk.technician.isUnassigned) continue;
    const normKey = normalizeTechIdentityKey(tk.technician.name) || tk.technician.name.toLowerCase();
    const existing = techFacetMap.get(normKey);
    if (!existing) {
      techFacetMap.set(normKey, {
        id: tk.technician.id,
        name: tk.technician.name,
        email: tk.technician.email,
        ...(tk.group.name && tk.group.name !== '-' ? { supportGroups: [tk.group.name] } : {}),
      });
    } else if (!existing.email && tk.technician.email) {
      existing.email = tk.technician.email;
    }
  }

  const prioFacetMap = new Map<string, SdpNamedOption>();
  for (const rp of rawPriorities) {
    const name = String(rp?.name || '').trim();
    if (!name) continue;
    prioFacetMap.set(name.toLowerCase(), {
      id: String(rp?.id ?? name).trim(),
      name,
      color: rp?.color ? String(rp.color).trim() : undefined,
    });
  }
  for (const tk of tickets) {
    if (!tk.priority.name || tk.priority.name === '-') continue;
    const key = tk.priority.name.toLowerCase();
    if (!prioFacetMap.has(key)) {
      prioFacetMap.set(key, {
        id: tk.priority.id,
        name: tk.priority.name,
        color: tk.priority.color,
      });
    }
  }

  const groupFacetMap = new Map<string, SdpNamedOption>();
  for (const rg of rawGroups) {
    const name = String(rg?.name || '').trim();
    if (!name) continue;
    groupFacetMap.set(name.toLowerCase(), {
      id: String(rg?.id ?? name).trim(),
      name,
    });
  }
  for (const tk of tickets) {
    if (!tk.group.name || tk.group.name === '-') continue;
    const key = tk.group.name.toLowerCase();
    if (!groupFacetMap.has(key)) {
      groupFacetMap.set(key, {
        id: tk.group.id,
        name: tk.group.name,
      });
    }
  }

  return {
    connector: {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      baseUrl: connector.baseUrl,
    },
    fetchedAt: new Date().toISOString(),
    latencyMs: Math.max(1, Date.now() - startedAt),
    totalAvailableInSdp,
    loadedCount: tickets.length,
    truncated,
    tickets,
    technicianStats,
    summary: {
      total: tickets.length,
      active:
        totalOpen +
        totalInProgress +
        totalOnHold +
        (tickets.length - totalOpen - totalInProgress - totalOnHold - totalResolvedClosed),
      open: totalOpen,
      inProgress: totalInProgress,
      onHold: totalOnHold,
      resolvedClosed: totalResolvedClosed,
      unassigned: totalUnassigned,
      overdue: totalOverdue,
      unanswered: totalUnanswered,
      activeTechnicians: technicianStats.filter((t) => !t.isUnassigned).length,
    },
    facets: {
      statuses: Array.from(statusMap.values()),
      technicians: Array.from(techFacetMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
      priorities: Array.from(prioFacetMap.values()),
      groups: Array.from(groupFacetMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    },
    warnings,
    ...(syncProgress ? { syncProgress } : {}),
  };
}

function launchSdpBackgroundTicketSync(params: {
  connector: SdpConnectorSummary;
  targetMaxTickets: number;
  isAllTickets: boolean;
  dateField: 'created' | 'lastResponse';
  dateRangePreset: ManageEngineSdpDateRangePreset;
  isDateBounded: boolean;
  minDateMs: number | null;
  maxDateMs: number | null;
  activeQueryMode: 'date_and' | 'date_between' | 'sorted' | 'minimal' | 'bare';
  effectivePageSize: number;
  startPage: number;
  nextStartIndex: number;
  initialLoadedCount: number;
  totalAvailableInSdp: number;
  seedSeenIds: Set<string>;
  startedAtMs: number;
}): SdpActiveTicketSyncJob {
  const existing = activeSdpTicketSyncJobs.get(params.connector.id);
  if (existing?.isRunning) {
    existing.cancelRequested = true;
  }

  const job: SdpActiveTicketSyncJob = {
    connectorId: params.connector.id,
    targetMaxTickets: params.isAllTickets ? -1 : params.targetMaxTickets,
    dateField: params.dateField,
    dateRangePreset: params.dateRangePreset,
    minDateMs: params.minDateMs,
    maxDateMs: params.maxDateMs,
    activeQueryMode: params.activeQueryMode,
    status: 'syncing',
    isRunning: true,
    cancelRequested: false,
    loadedCount: params.initialLoadedCount,
    totalAvailableInSdp: params.totalAvailableInSdp,
    currentPage: Math.max(1, params.startPage - 1),
    effectivePageSize: params.effectivePageSize,
    nextStartIndex: params.nextStartIndex,
    cooldownUntilMs: null,
    startedAtMs: params.startedAtMs,
    completedAtMs: null,
    lastError: null,
    promise: null,
  };
  activeSdpTicketSyncJobs.set(params.connector.id, job);

  const runWorker = async () => {
    try {
      await upsertManageEngineSdpTicketSyncStateInDb(params.connector.id, {
        targetMaxTickets: job.targetMaxTickets,
        status: 'syncing',
        loadedCount: job.loadedCount,
        totalAvailableInSdp: job.totalAvailableInSdp,
        currentPage: job.currentPage,
        effectivePageSize: job.effectivePageSize,
        nextStartIndex: job.nextStartIndex,
        rateLimitPerMin: sdpConnectorRateLimiter.getStats(params.connector.id).effectiveLimitPerMin,
        cooldownUntilMs: null,
        syncedSinceMs: params.isDateBounded ? params.minDateMs : null,
        lastError: null,
        startedAt: new Date(job.startedAtMs).toISOString(),
        completedAt: null,
      });

      const remainingTarget =
        job.targetMaxTickets <= 0
          ? -1
          : Math.max(1, job.targetMaxTickets - params.seedSeenIds.size);

      const res = await runChunkedSdpTicketFetch({
        connectorId: params.connector.id,
        baseUrl: params.connector.baseUrl,
        authType: params.connector.authType,
        targetMaxTickets: remainingTarget,
        startPage: params.startPage,
        startCursorIndex: params.nextStartIndex,
        initialPageSize: params.effectivePageSize,
        initialQueryMode: params.activeQueryMode,
        knownTotalAvailable: params.totalAvailableInSdp,
        dateField: params.dateField,
        isDateBounded: params.isDateBounded,
        minDateMs: params.minDateMs,
        maxDateMs: params.maxDateMs,
        batchConcurrency: 2,
        flushEveryPages: 5,
        seedSeenIds: params.seedSeenIds,
        checkCancelled: () => job.cancelRequested || activeSdpTicketSyncJobs.get(params.connector.id) !== job,
        onCooldownWait: (cooldownUntilMs) => {
          job.status = 'cooldown';
          job.cooldownUntilMs = cooldownUntilMs;
          void upsertManageEngineSdpTicketSyncStateInDb(params.connector.id, {
            status: 'cooldown',
            cooldownUntilMs,
            rateLimitPerMin: sdpConnectorRateLimiter.getStats(params.connector.id).effectiveLimitPerMin,
          });
        },
        onBatch: async (batchTickets, meta) => {
          job.status = 'syncing';
          job.cooldownUntilMs = null;
          job.currentPage = meta.currentPage;
          job.nextStartIndex = meta.nextStartIndex;
          job.effectivePageSize = meta.effectivePageSize;
          if (meta.totalAvailableInSdp > job.totalAvailableInSdp) {
            job.totalAvailableInSdp = meta.totalAvailableInSdp;
          }
          const saved = await upsertManageEngineSdpTicketsCacheInDb(params.connector.id, batchTickets);
          job.loadedCount = Math.max(saved.totalCached, params.initialLoadedCount + meta.totalFetchedSoFar);
          await upsertManageEngineSdpTicketSyncStateInDb(params.connector.id, {
            targetMaxTickets: job.targetMaxTickets,
            status: 'syncing',
            loadedCount: job.loadedCount,
            totalAvailableInSdp: job.totalAvailableInSdp,
            currentPage: job.currentPage,
            effectivePageSize: job.effectivePageSize,
            nextStartIndex: job.nextStartIndex,
            cooldownUntilMs: null,
            rateLimitPerMin: sdpConnectorRateLimiter.getStats(params.connector.id).effectiveLimitPerMin,
          });
          invalidateSdpOverviewCache(params.connector.id, true);
        },
      });

      const finalTotalCached = await getManageEngineSdpTicketsCacheCountFromDb(params.connector.id);
      job.loadedCount = Math.max(job.loadedCount, finalTotalCached);
      if (res.meta.totalAvailableInSdp > job.totalAvailableInSdp) {
        job.totalAvailableInSdp = res.meta.totalAvailableInSdp;
      }

      if (res.meta.cancelled || job.cancelRequested) {
        job.status = 'paused';
        await upsertManageEngineSdpTicketSyncStateInDb(params.connector.id, {
          status: 'paused',
          loadedCount: job.loadedCount,
          totalAvailableInSdp: job.totalAvailableInSdp,
          currentPage: res.meta.currentPage,
          nextStartIndex: res.meta.nextStartIndex,
          cooldownUntilMs: null,
        });
      } else {
        const stopWarning = res.meta.warnings.find((w) => /Stopped cleanly/i.test(w)) || null;
        job.status = stopWarning ? 'paused' : 'completed';
        job.completedAtMs = stopWarning ? null : Date.now();
        job.lastError = stopWarning;
        await upsertManageEngineSdpTicketSyncStateInDb(params.connector.id, {
          targetMaxTickets: job.targetMaxTickets,
          status: stopWarning ? 'partial' : 'completed',
          loadedCount: job.loadedCount,
          totalAvailableInSdp: Math.max(job.totalAvailableInSdp, job.loadedCount),
          currentPage: res.meta.currentPage,
          nextStartIndex: res.meta.nextStartIndex,
          cooldownUntilMs: null,
          lastError: stopWarning,
          completedAt: job.completedAtMs ? new Date(job.completedAtMs).toISOString() : null,
        });
      }
      invalidateSdpOverviewCache(params.connector.id, true);
    } catch (err: any) {
      const msg = sanitizeSyncErrorMessage(err?.message || 'Background ticket sync failed');
      job.status = 'error';
      job.lastError = msg;
      await upsertManageEngineSdpTicketSyncStateInDb(params.connector.id, {
        status: 'error',
        lastError: msg,
        cooldownUntilMs: null,
      }).catch(() => {});
    } finally {
      job.isRunning = false;
    }
  };

  job.promise = runWorker();
  return job;
}

async function fetchSdpTicketApprovalMetaLite(
  connectorId: string,
  ticketId: string,
  timeoutMs: number
): Promise<SdpTicketItem['approvalStatus'] | undefined> {
  if (timeoutMs < 1200) return undefined;
  const encodedId = encodeURIComponent(ticketId);
  const perTimeout = Math.min(3000, Math.max(1200, timeoutMs));

  const levelsResp = await invokeSdpApiPaced<any>(
    connectorId,
    {
      method: 'GET',
      relativePath: `/api/v3/requests/${encodedId}/approval_levels`,
      headers: { Accept: SDP_ACCEPT_HEADER },
      timeoutMs: perTimeout,
    },
    { maxRetries: 1 }
  ).catch(() => null);

  const pendingSet = new Set<string>();
  const approvedSet = new Set<string>();
  const rejectedSet = new Set<string>();
  const allSet = new Set<string>();
  let stageName = '';
  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let totalCount = 0;

  const ingestRow = (row: any, fallbackStage: string, fallbackState: SdpApprovalState) => {
    totalCount++;
    const name = extractApproverNameFromRaw(row);
    if (name) allSet.add(name);
    const st = classifyApprovalState(row?.status ?? row?.approval_status);
    const eff = st !== 'unknown' ? st : fallbackState;
    if (eff === 'pending') {
      pendingCount++;
      if (name) pendingSet.add(name);
      if (!stageName && fallbackStage) stageName = fallbackStage;
    } else if (eff === 'approved') {
      approvedCount++;
      if (name) approvedSet.add(name);
    } else if (eff === 'rejected') {
      rejectedCount++;
      if (name) rejectedSet.add(name);
    }
  };

  if (levelsResp && levelsResp.ok && !extractSdpResponseError(levelsResp.data, levelsResp.httpCode, levelsResp.rawText)) {
    const levels: any[] =
      (Array.isArray(levelsResp.data?.approval_levels) ? levelsResp.data.approval_levels : null) ??
      (Array.isArray(levelsResp.data?.levels) ? levelsResp.data.levels : null) ??
      [];
    for (const lvl of levels.slice(0, 6)) {
      const lvlLabel = [
        lvl?.level ? `Level ${lvl.level}` : '',
        String(lvl?.rule?.name ?? lvl?.name ?? lvl?.stage?.name ?? '').trim(),
      ]
        .filter(Boolean)
        .join(' · ');
      const lvlState = classifyApprovalState(lvl?.status);
      if (Array.isArray(lvl?.approvals) && lvl.approvals.length > 0) {
        for (const sub of lvl.approvals) ingestRow(sub, lvlLabel, lvlState);
        continue;
      }
      if (!lvl?.id) continue;
      if (lvlState === 'approved' || lvlState === 'rejected') {
        if (lvl?.approver) ingestRow({ approver: lvl.approver, status: lvl?.status }, lvlLabel, lvlState);
        continue;
      }
      const subResp = await invokeSdpApiPaced<any>(
        connectorId,
        {
          method: 'GET',
          relativePath: `/api/v3/requests/${encodedId}/approval_levels/${encodeURIComponent(String(lvl.id))}/approvals`,
          headers: { Accept: SDP_ACCEPT_HEADER },
          timeoutMs: Math.min(2500, perTimeout),
        },
        { maxRetries: 1 }
      ).catch(() => null);
      const rows: any[] =
        subResp?.ok && Array.isArray(subResp.data?.approvals)
          ? subResp.data.approvals
          : subResp?.ok && Array.isArray(subResp.data?.approval_details)
          ? subResp.data.approval_details
          : [];
      if (rows.length > 0) {
        for (const sub of rows) ingestRow(sub, lvlLabel, lvlState);
      } else if (lvl?.approver) {
        ingestRow({ approver: lvl.approver, status: lvl?.status }, lvlLabel, lvlState);
      }
    }
  } else {
    const altResp = await invokeSdpApiPaced<any>(
      connectorId,
      {
        method: 'GET',
        relativePath: `/api/v3/requests/${encodedId}/approvals`,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: Math.min(2500, perTimeout),
      },
      { maxRetries: 1 }
    ).catch(() => null);
    const rows: any[] =
      altResp?.ok && Array.isArray(altResp.data?.approvals)
        ? altResp.data.approvals
        : altResp?.ok && Array.isArray(altResp.data?.approval_stages)
        ? altResp.data.approval_stages
        : [];
    for (const entry of rows) {
      if (Array.isArray(entry?.approvals)) {
        const stg = String(entry?.name ?? entry?.stage?.name ?? entry?.stage_name ?? '').trim();
        for (const sub of entry.approvals) ingestRow(sub, stg, classifyApprovalState(entry?.status));
      } else {
        ingestRow(
          entry,
          String(entry?.stage?.name ?? entry?.stage_name ?? '').trim(),
          classifyApprovalState(entry?.status ?? entry?.approval_status)
        );
      }
    }
  }

  if (totalCount === 0 && allSet.size === 0) return undefined;
  let state: SdpApprovalState = 'none';
  if (rejectedCount > 0) state = 'rejected';
  else if (pendingCount > 0) state = 'pending';
  else if (approvedCount > 0) state = 'approved';

  const label =
    state === 'pending'
      ? 'Pending Approval'
      : state === 'approved'
      ? 'Approved'
      : state === 'rejected'
      ? 'Rejected'
      : 'Not Required';

  return {
    state,
    label,
    ...(pendingSet.size > 0 ? { pendingApprovers: Array.from(pendingSet) } : {}),
    ...(approvedSet.size > 0 ? { approvedBy: Array.from(approvedSet) } : {}),
    ...(rejectedSet.size > 0 ? { rejectedBy: Array.from(rejectedSet) } : {}),
    ...(allSet.size > 0 ? { approvers: Array.from(allSet) } : {}),
    ...(stageName ? { stageName } : {}),
    totalCount,
    approvedCount,
    pendingCount,
    rejectedCount,
  };
}

async function enrichSdpTicketsBounded(params: {
  connectorId: string;
  tickets: SdpTicketItem[];
  maxToEnrich: number;
  budgetMs: number;
  maxScanCount?: number;
}): Promise<void> {
  const { connectorId, tickets, maxToEnrich, budgetMs, maxScanCount } = params;
  if (tickets.length === 0 || maxToEnrich <= 0 || budgetMs < 1500) return;

  const scanLimit =
    typeof maxScanCount === 'number' && maxScanCount > 0
      ? Math.min(tickets.length, maxScanCount)
      : tickets.length;

  // Hydrate from ticketEnrichCache first so we never waste enrichment budget on cached tickets
  const nowMs = Date.now();
  for (let i = 0; i < scanLimit; i++) {
    const tk = tickets[i];
    const cachedEnrich = ticketEnrichCache.get(`${connectorId}::${tk.id}`);
    if (cachedEnrich && cachedEnrich.expiresAt > nowMs) {
      const cachedRespMs = cachedEnrich.lastResponseAtMs || 0;
      const curRespMs = tk.lastResponseAtMs || 0;
      const cachedHasResp = Boolean(
        cachedRespMs > 0 || cachedEnrich.lastResponseAt || cachedEnrich.lastResponseDisplay
      );
      const curHasResp = Boolean(curRespMs > 0 || tk.lastResponseAt || tk.lastResponseDisplay);
      if (cachedHasResp && (!curHasResp || (cachedRespMs > 0 && cachedRespMs > curRespMs))) {
        tk.lastResponseAt = cachedEnrich.lastResponseAt;
        tk.lastResponseAtMs = cachedEnrich.lastResponseAtMs;
        tk.lastResponseDisplay = cachedEnrich.lastResponseDisplay;
        tk.lastResponseSource = cachedEnrich.lastResponseSource;
        tk.hasUnrepliedResponse = false;
      }
      if (cachedEnrich.hasConversation) {
        tk.hasConversation = true;
        tk.hasUnrepliedResponse = false;
      }
      if (cachedEnrich.hasNotes) tk.hasNotes = true;
      const mergedApproval = mergeSdpApprovalStatus(cachedEnrich.approvalStatus, tk.approvalStatus);
      if (mergedApproval) tk.approvalStatus = mergedApproval;
    }
  }

  const candidatesToEnrich = tickets
    .slice(0, scanLimit)
    .map((tk, idx) => ({ tk, idx }))
    .filter(({ tk }) => {
      const missingResp = !tk.lastResponseAtMs && !tk.lastResponseDisplay;
      const needsPendingApprover =
        tk.approvalStatus?.state === 'pending' &&
        !(Array.isArray(tk.approvalStatus.pendingApprovers) && tk.approvalStatus.pendingApprovers.length > 0);
      const missingApprovalOnOpen = !tk.approvalStatus && !tk.status.isClosed;
      return needsPendingApprover || (missingResp && (tk.hasConversation || tk.hasNotes || !tk.status.isClosed)) || missingApprovalOnOpen;
    })
    .sort((a, b) => {
      const pendA =
        a.tk.approvalStatus?.state === 'pending' && !a.tk.approvalStatus.pendingApprovers?.length ? 8 : 0;
      const pendB =
        b.tk.approvalStatus?.state === 'pending' && !b.tk.approvalStatus.pendingApprovers?.length ? 8 : 0;
      const scoreA =
        pendA +
        (!a.tk.lastResponseAtMs && !a.tk.lastResponseDisplay ? 3 : 0) +
        (a.tk.hasConversation ? 4 : 0) +
        (a.tk.hasNotes ? 2 : 0) +
        (!a.tk.status.isClosed ? 1 : 0);
      const scoreB =
        pendB +
        (!b.tk.lastResponseAtMs && !b.tk.lastResponseDisplay ? 3 : 0) +
        (b.tk.hasConversation ? 4 : 0) +
        (b.tk.hasNotes ? 2 : 0) +
        (!b.tk.status.isClosed ? 1 : 0);
      return scoreB - scoreA;
    })
    .slice(0, maxToEnrich);

  if (candidatesToEnrich.length === 0) return;

  const enrichDeadline = Date.now() + budgetMs;
  const CONCURRENCY = 3;
  const enrichedToPersist: SdpTicketItem[] = [];
  let cursor = 0;

  const worker = async () => {
    while (cursor < candidatesToEnrich.length && Date.now() < enrichDeadline) {
      const item = candidatesToEnrich[cursor++];
      if (!item) break;
      const tk = item.tk;
      try {
        const perCallTimeout = Math.min(3500, Math.max(1500, enrichDeadline - Date.now()));
        if (perCallTimeout < 1200) break;

        let enriched = tk;
        const missingRespBefore = !tk.lastResponseAtMs && !tk.lastResponseDisplay;
        const missingApprovalBefore = !tk.approvalStatus;

        if (missingRespBefore || missingApprovalBefore) {
          const detResp = await invokeSdpApiPaced<any>(
            connectorId,
            {
              method: 'GET',
              relativePath: `/api/v3/requests/${encodeURIComponent(tk.id)}`,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: perCallTimeout,
            },
            { maxRetries: 1 }
          ).catch(() => null);

          if (detResp?.ok && detResp.data?.request) {
            enriched = mergeSdpTicketPreservingRichFields(tk, normalizeSdpTicket(detResp.data.request));
          }
        }

        if (
          !enriched.lastResponseAtMs &&
          !enriched.lastResponseDisplay &&
          (enriched.hasConversation || tk.hasConversation || !tk.status.isClosed) &&
          Date.now() + 1200 < enrichDeadline
        ) {
          let convListResp = await invokeSdpApiPaced<any>(
            connectorId,
            {
              method: 'GET',
              relativePath: `/api/v3/requests/${encodeURIComponent(tk.id)}/conversations`,
              query: buildSdpInputQuery({ row_count: 25, start_index: 1 }),
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: Math.min(3000, Math.max(1200, enrichDeadline - Date.now())),
            },
            { maxRetries: 1 }
          ).catch(() => null);

          if (
            convListResp &&
            (!convListResp.ok || !Array.isArray(convListResp.data?.conversations)) &&
            (convListResp.httpCode === 400 || convListResp.httpCode === 404 || convListResp.httpCode === 406 || convListResp.httpCode === 412)
          ) {
            convListResp = await invokeSdpApiPaced<any>(
              connectorId,
              {
                method: 'GET',
                relativePath: `/api/v3/requests/${encodeURIComponent(tk.id)}/conversations`,
                headers: { Accept: SDP_ACCEPT_HEADER },
                timeoutMs: Math.min(2500, Math.max(1200, enrichDeadline - Date.now())),
              },
              { maxRetries: 1 }
            ).catch(() => null);
          }

          const convArr: any[] = Array.isArray(convListResp?.data?.conversations)
            ? convListResp.data.conversations
            : [];
          let bestTs = { iso: null as string | null, ms: null as number | null, display: '' };
          for (const c of convArr) {
            const cts = parseSdpTimestamp(c?.created_time ?? c?.sent_time);
            if (cts.ms && (!bestTs.ms || cts.ms > bestTs.ms)) {
              bestTs = cts;
            } else if (!bestTs.ms && !bestTs.display && cts.display) {
              bestTs = cts;
            }
          }
          if (bestTs.ms || bestTs.display) {
            enriched = {
              ...enriched,
              lastResponseAt: bestTs.iso,
              lastResponseAtMs: bestTs.ms,
              lastResponseDisplay: bestTs.display,
              lastResponseSource: 'conversations',
              hasConversation: true,
              hasUnrepliedResponse: false,
            };
          }
        }

        if (
          enriched.approvalStatus?.state === 'pending' &&
          !(Array.isArray(enriched.approvalStatus.pendingApprovers) && enriched.approvalStatus.pendingApprovers.length > 0) &&
          Date.now() + 1200 < enrichDeadline
        ) {
          const liteApproval = await fetchSdpTicketApprovalMetaLite(
            connectorId,
            tk.id,
            enrichDeadline - Date.now()
          ).catch(() => undefined);
          if (liteApproval) {
            const mergedApproval = mergeSdpApprovalStatus(enriched.approvalStatus, liteApproval);
            if (mergedApproval) {
              enriched = { ...enriched, approvalStatus: mergedApproval };
            }
          }
        }

        tickets[item.idx] = enriched;
        ticketEnrichCache.set(`${connectorId}::${tk.id}`, {
          expiresAt: Date.now() + TICKET_ENRICH_CACHE_TTL_MS,
          lastResponseAt: enriched.lastResponseAt,
          lastResponseAtMs: enriched.lastResponseAtMs,
          lastResponseDisplay: enriched.lastResponseDisplay,
          lastResponseSource: enriched.lastResponseSource,
          hasConversation: enriched.hasConversation,
          hasNotes: enriched.hasNotes,
          hasUnrepliedResponse: enriched.hasUnrepliedResponse,
          approvalStatus: enriched.approvalStatus,
        });

        if (
          enriched.lastResponseAtMs !== tk.lastResponseAtMs ||
          enriched.lastResponseDisplay !== tk.lastResponseDisplay ||
          hasSdpApprovalPeople(enriched.approvalStatus) ||
          (enriched.approvalStatus && !tk.approvalStatus)
        ) {
          enrichedToPersist.push(enriched);
        }
      } catch {
        // Non-fatal per-ticket enrichment failure
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, candidatesToEnrich.length) }, () => worker())
  );

  if (enrichedToPersist.length > 0) {
    void upsertManageEngineSdpTicketsCacheInDb(connectorId, enrichedToPersist).catch(() => {});
  }
}

export async function fetchSdpOverview(params: {
  connectorId: string;
  maxTickets?: number;
  forceRefresh?: boolean;
  forceFullResync?: boolean;
  tzOffsetMinutes?: number;
  dateField?: 'created' | 'lastResponse';
  dateRangePreset?: ManageEngineSdpDateRangePreset;
  dateFrom?: string;
  dateTo?: string;
  clientRangeStartMs?: number | null;
  clientRangeEndMs?: number | null;
}): Promise<SdpOverviewPayload> {
  const startedAt = Date.now();
  const rawMaxTicketsNum = Number(params.maxTickets);
  const isAllTickets =
    params.maxTickets === -1 ||
    String(params.maxTickets ?? '').trim().toLowerCase() === 'all' ||
    rawMaxTicketsNum === -1 ||
    rawMaxTicketsNum === 0;
  const maxTickets = isAllTickets
    ? 500_000
    : Math.min(
        100_000,
        Math.max(
          50,
          Number.isFinite(rawMaxTicketsNum) && rawMaxTicketsNum > 0
            ? Math.round(rawMaxTicketsNum)
            : 100
        )
      );
  const dateField: 'created' | 'lastResponse' =
    params.dateField === 'lastResponse' ? 'lastResponse' : 'created';
  const dateRangePreset: ManageEngineSdpDateRangePreset = params.dateRangePreset || 'all';
  const { minDateMs, maxDateMs } =
    dateRangePreset !== 'all'
      ? resolveReportDateWindow({
          dateRangePreset,
          dateFrom: params.dateFrom,
          dateTo: params.dateTo,
          clientRangeStartMs: params.clientRangeStartMs,
          clientRangeEndMs: params.clientRangeEndMs,
        })
      : { minDateMs: null, maxDateMs: null };
  const isDateBounded =
    dateRangePreset !== 'all' && (minDateMs !== null || maxDateMs !== null);
  const isDeepRequest = isAllTickets || maxTickets > SDP_INITIAL_SYNC_MAX_TICKETS;
  const tzOffsetMinutes =
    typeof params.tzOffsetMinutes === 'number' && Number.isFinite(params.tzOffsetMinutes)
      ? Math.round(params.tzOffsetMinutes)
      : new Date().getTimezoneOffset();
  const cacheKey = `${params.connectorId}::${isAllTickets ? 'all' : maxTickets}::${tzOffsetMinutes}::${dateField}::${dateRangePreset}::${minDateMs || 0}::${maxDateMs || 0}`;

  if (!params.forceRefresh && !params.forceFullResync) {
    const cached = overviewCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      const running = activeSdpTicketSyncJobs.get(params.connectorId);
      if (running?.isRunning) {
        return {
          ...cached.payload,
          syncProgress: buildSdpSyncProgressSnapshot(params.connectorId, null, 'incremental_sync'),
        };
      }
      return cached.payload;
    }
  }

  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const activeJob = activeSdpTicketSyncJobs.get(connector.id);

  // Case 1: Progressive Background Sync is ALREADY running for this connector
  if (isDeepRequest && activeJob?.isRunning && !params.forceFullResync) {
    const needWiderDateRange =
      activeJob.minDateMs !== null &&
      (minDateMs === null || minDateMs < activeJob.minDateMs);
    if (!needWiderDateRange) {
      if (isAllTickets && activeJob.targetMaxTickets !== -1) {
        activeJob.targetMaxTickets = -1;
      } else if (!isAllTickets && activeJob.targetMaxTickets !== -1 && maxTickets > activeJob.targetMaxTickets) {
        activeJob.targetMaxTickets = maxTickets;
      }

      // If user explicitly clicked Refresh mid-sync, also refresh page 1 top tickets gently
      if (params.forceRefresh) {
        try {
          const topPage = await runChunkedSdpTicketFetch({
            connectorId: connector.id,
            baseUrl: connector.baseUrl,
            authType: connector.authType,
            targetMaxTickets: 100,
            dateField,
            isDateBounded: false,
            minDateMs: null,
            maxDateMs: null,
            batchConcurrency: 1,
          });
          if (topPage.tickets.length > 0) {
            await upsertManageEngineSdpTicketsCacheInDb(connector.id, topPage.tickets);
          }
        } catch {}
      }

      const [dbSnapshot, catalogs] = await Promise.all([
        getManageEngineSdpTicketsCacheFromDb(connector.id, {
          limit: isAllTickets ? undefined : maxTickets * 2,
        }),
        fetchSdpCatalogsCached(connector.id, Date.now() + 8_000),
      ]);
      const syncProgress = buildSdpSyncProgressSnapshot(connector.id, null, 'incremental_sync');
      const payload = buildSdpOverviewPayloadFromTickets({
        connector,
        ticketsInput: dbSnapshot.tickets as SdpTicketItem[],
        catalogs,
        maxTickets,
        isAllTickets,
        isDateBounded,
        dateField,
        minDateMs,
        maxDateMs,
        tzOffsetMinutes,
        totalAvailableInSdp: Math.max(activeJob.totalAvailableInSdp, dbSnapshot.totalCached),
        truncated: false,
        warnings: [],
        startedAt,
        syncProgress,
      });
      overviewCache.set(cacheKey, {
        expiresAt: Date.now() + 5_000,
        payload,
      });
      return payload;
    }
    // User widened date scope beyond active job -> stop old job cleanly and restart
    await stopManageEngineSdpTicketSync(connector.id);
  }

  // Case 2: Deep Request (>1,500 or All) — DB Cache & Progressive Background Chunked Sync
  if (isDeepRequest) {
    const syncState = await getManageEngineSdpTicketSyncStateFromDb(connector.id);
    const dbSnapshot = await getManageEngineSdpTicketsCacheFromDb(connector.id);
    const lastCompletedMs = syncState.completedAt
      ? Date.parse(syncState.completedAt)
      : Date.parse(syncState.updatedAt || '');

    const scopeMatchesDb =
      syncState.syncedSinceMs === null ||
      (minDateMs !== null && syncState.syncedSinceMs <= minDateMs);
    const coverageMatchesDb =
      syncState.targetMaxTickets === -1 ||
      (!isAllTickets && syncState.targetMaxTickets >= maxTickets) ||
      (syncState.totalAvailableInSdp > 0 && dbSnapshot.totalCached >= syncState.totalAvailableInSdp);
    const dbFreshCompleted =
      !params.forceFullResync &&
      syncState.status === 'completed' &&
      dbSnapshot.totalCached > 0 &&
      scopeMatchesDb &&
      coverageMatchesDb;

    // 2a. Fresh DB cache already covers the full requested window -> return immediately (<150ms)
    if (
      dbFreshCompleted &&
      !params.forceRefresh &&
      Number.isFinite(lastCompletedMs) &&
      Date.now() - lastCompletedMs < SDP_TICKET_CACHE_FRESH_TTL_MS
    ) {
      const catalogs = await fetchSdpCatalogsCached(connector.id, Date.now() + 8_000);
      const syncProgress = buildSdpSyncProgressSnapshot(connector.id, syncState, 'database_cache');
      const payload = buildSdpOverviewPayloadFromTickets({
        connector,
        ticketsInput: dbSnapshot.tickets as SdpTicketItem[],
        catalogs,
        maxTickets,
        isAllTickets,
        isDateBounded,
        dateField,
        minDateMs,
        maxDateMs,
        tzOffsetMinutes,
        totalAvailableInSdp: Math.max(syncState.totalAvailableInSdp, dbSnapshot.totalCached),
        truncated: !isAllTickets && Math.max(syncState.totalAvailableInSdp, dbSnapshot.totalCached) > maxTickets,
        warnings: [],
        startedAt,
        syncProgress,
      });
      overviewCache.set(cacheKey, {
        expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
        payload,
      });
      return payload;
    }

    // 2b. DB already holds complete depth, user clicked normal Refresh -> fast incremental top delta refresh
    if (dbFreshCompleted && params.forceRefresh && !params.forceFullResync) {
      const existingNewestUpdated = Math.max(
        0,
        ...dbSnapshot.tickets.slice(0, 50).map((t: any) => Number(t?.lastUpdatedAtMs || t?.createdAtMs || 0))
      );
      const deltaRes = await runChunkedSdpTicketFetch({
        connectorId: connector.id,
        baseUrl: connector.baseUrl,
        authType: connector.authType,
        targetMaxTickets: 600,
        dateField: 'created',
        isDateBounded: false,
        minDateMs: null,
        maxDateMs: null,
        timeBudgetMs: 7_000,
        batchConcurrency: 2,
      });
      if (deltaRes.tickets.length > 0) {
        await upsertManageEngineSdpTicketsCacheInDb(connector.id, deltaRes.tickets);
      }
      const updatedTotalAvail = Math.max(
        deltaRes.meta.totalAvailableInSdp,
        syncState.totalAvailableInSdp,
        dbSnapshot.totalCached
      );
      const updatedDb = await getManageEngineSdpTicketsCacheFromDb(connector.id);
      const updatedTickets = updatedDb.tickets as SdpTicketItem[];
      await enrichSdpTicketsBounded({
        connectorId: connector.id,
        tickets: updatedTickets,
        maxToEnrich: 12,
        budgetMs: 3_500,
        maxScanCount: 150,
      });
      const nextState = await upsertManageEngineSdpTicketSyncStateInDb(connector.id, {
        loadedCount: updatedDb.totalCached,
        totalAvailableInSdp: updatedTotalAvail,
        completedAt: new Date().toISOString(),
        lastError: null,
      });
      const catalogs = await fetchSdpCatalogsCached(connector.id, Date.now() + 6_000);
      const syncProgress = buildSdpSyncProgressSnapshot(connector.id, nextState, 'incremental_sync');
      const payload = buildSdpOverviewPayloadFromTickets({
        connector,
        ticketsInput: updatedTickets,
        catalogs,
        maxTickets,
        isAllTickets,
        isDateBounded,
        dateField,
        minDateMs,
        maxDateMs,
        tzOffsetMinutes,
        totalAvailableInSdp: updatedTotalAvail,
        truncated: !isAllTickets && updatedTotalAvail > maxTickets,
        warnings: existingNewestUpdated > 0 ? [] : deltaRes.meta.warnings,
        startedAt,
        syncProgress,
      });
      overviewCache.set(cacheKey, {
        expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
        payload,
      });
      return payload;
    }

    // 2c. Resume paused/partial DB sync cleanly OR start initial paced chunk and hand off to background worker!
    if (
      !params.forceFullResync &&
      !params.forceRefresh &&
      (syncState.status === 'paused' || syncState.status === 'partial') &&
      syncState.nextStartIndex > 1 &&
      scopeMatchesDb &&
      dbSnapshot.totalCached > 0
    ) {
      const seedSeenIds = new Set<string>();
      for (const tk of dbSnapshot.tickets as SdpTicketItem[]) {
        if (tk?.id) seedSeenIds.add(tk.id);
      }
      const resumePageSize = syncState.effectivePageSize === 200 ? 200 : 100;
      const safeResumeCursor = Math.max(1, syncState.nextStartIndex - resumePageSize);
      const safeResumePage = Math.max(1, Math.floor((safeResumeCursor - 1) / resumePageSize) + 1);
      const totalAvail = Math.max(syncState.totalAvailableInSdp, dbSnapshot.totalCached);
      const needMoreToTarget =
        (isAllTickets || dbSnapshot.totalCached < maxTickets) &&
        (totalAvail === 0 || safeResumeCursor <= totalAvail);

      if (needMoreToTarget) {
        // Refresh page 1 gently so newest tickets appear immediately
        try {
          const topRes = await runChunkedSdpTicketFetch({
            connectorId: connector.id,
            baseUrl: connector.baseUrl,
            authType: connector.authType,
            targetMaxTickets: resumePageSize,
            dateField: 'created',
            isDateBounded: false,
            minDateMs: null,
            maxDateMs: null,
            timeBudgetMs: 4_000,
            batchConcurrency: 1,
          });
          if (topRes.tickets.length > 0) {
            await upsertManageEngineSdpTicketsCacheInDb(connector.id, topRes.tickets);
            for (const tk of topRes.tickets) {
              if (tk?.id) seedSeenIds.add(tk.id);
            }
          }
        } catch {}

        launchSdpBackgroundTicketSync({
          connector,
          targetMaxTickets: isAllTickets ? -1 : maxTickets,
          isAllTickets,
          dateField,
          dateRangePreset,
          isDateBounded,
          minDateMs,
          maxDateMs,
          activeQueryMode: isDateBounded && dateField === 'created' ? 'date_and' : 'sorted',
          effectivePageSize: resumePageSize,
          startPage: safeResumePage,
          nextStartIndex: safeResumeCursor,
          initialLoadedCount: dbSnapshot.totalCached,
          totalAvailableInSdp: totalAvail,
          seedSeenIds,
          startedAtMs: syncState.startedAt ? Date.parse(syncState.startedAt) || startedAt : startedAt,
        });

        const [refreshedDb, catalogs] = await Promise.all([
          getManageEngineSdpTicketsCacheFromDb(connector.id),
          fetchSdpCatalogsCached(connector.id, Date.now() + 6_000),
        ]);
        const syncProgress = buildSdpSyncProgressSnapshot(connector.id, null, 'incremental_sync');
        const payload = buildSdpOverviewPayloadFromTickets({
          connector,
          ticketsInput: refreshedDb.tickets as SdpTicketItem[],
          catalogs,
          maxTickets,
          isAllTickets,
          isDateBounded,
          dateField,
          minDateMs,
          maxDateMs,
          tzOffsetMinutes,
          totalAvailableInSdp: totalAvail,
          truncated: false,
          warnings: [],
          startedAt,
          syncProgress,
        });
        overviewCache.set(cacheKey, {
          expiresAt: Date.now() + 5_000,
          payload,
        });
        return payload;
      }
    }

    const initialBudget = Math.min(SDP_INITIAL_SYNC_RESPONSE_BUDGET_MS, 9_500);
    const seedSeenIds = new Set<string>();
    const initialRes = await runChunkedSdpTicketFetch({
      connectorId: connector.id,
      baseUrl: connector.baseUrl,
      authType: connector.authType,
      targetMaxTickets: isAllTickets ? -1 : maxTickets,
      dateField,
      isDateBounded,
      minDateMs,
      maxDateMs,
      timeBudgetMs: initialBudget,
      batchConcurrency: 2,
      flushEveryPages: 4,
      seedSeenIds,
    });

    for (const tk of initialRes.tickets) {
      if (tk.id) seedSeenIds.add(tk.id);
    }
    if (initialRes.tickets.length > 0) {
      await upsertManageEngineSdpTicketsCacheInDb(connector.id, initialRes.tickets);
    }

    const totalAvail = Math.max(initialRes.meta.totalAvailableInSdp, initialRes.tickets.length);
    const needMoreInBg =
      initialRes.meta.hasMore &&
      (isAllTickets || initialRes.tickets.length < maxTickets) &&
      (totalAvail === 0 || initialRes.meta.nextStartIndex <= totalAvail);

    const catalogs = await fetchSdpCatalogsCached(connector.id, Date.now() + 6_000);

    if (needMoreInBg) {
      launchSdpBackgroundTicketSync({
        connector,
        targetMaxTickets: isAllTickets ? -1 : maxTickets,
        isAllTickets,
        dateField,
        dateRangePreset,
        isDateBounded,
        minDateMs,
        maxDateMs,
        activeQueryMode: initialRes.meta.activeQueryMode,
        effectivePageSize: initialRes.meta.effectivePageSize,
        startPage: initialRes.meta.currentPage + 1,
        nextStartIndex: initialRes.meta.nextStartIndex,
        initialLoadedCount: initialRes.tickets.length,
        totalAvailableInSdp: totalAvail,
        seedSeenIds,
        startedAtMs: startedAt,
      });

      const mergedDb = await getManageEngineSdpTicketsCacheFromDb(connector.id);
      const mergedTickets =
        mergedDb.tickets.length >= initialRes.tickets.length
          ? (mergedDb.tickets as SdpTicketItem[])
          : initialRes.tickets;
      const syncProgress = buildSdpSyncProgressSnapshot(connector.id, null, 'incremental_sync');
      const payload = buildSdpOverviewPayloadFromTickets({
        connector,
        ticketsInput: mergedTickets,
        catalogs,
        maxTickets,
        isAllTickets,
        isDateBounded,
        dateField,
        minDateMs,
        maxDateMs,
        tzOffsetMinutes,
        totalAvailableInSdp: totalAvail,
        truncated: false,
        warnings: [],
        startedAt,
        syncProgress,
      });
      overviewCache.set(cacheKey, {
        expiresAt: Date.now() + 5_000,
        payload,
      });
      return payload;
    }

    // Completed all pages within the initial response budget!
    const doneState = await upsertManageEngineSdpTicketSyncStateInDb(connector.id, {
      targetMaxTickets: isAllTickets ? -1 : maxTickets,
      status: 'completed',
      loadedCount: initialRes.tickets.length,
      totalAvailableInSdp: totalAvail,
      currentPage: initialRes.meta.currentPage,
      effectivePageSize: initialRes.meta.effectivePageSize,
      nextStartIndex: initialRes.meta.nextStartIndex,
      cooldownUntilMs: null,
      syncedSinceMs: isDateBounded ? minDateMs : null,
      lastError: null,
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
    });
    const syncProgress = buildSdpSyncProgressSnapshot(connector.id, doneState, 'live_sdp');
    const payload = buildSdpOverviewPayloadFromTickets({
      connector,
      ticketsInput: initialRes.tickets,
      catalogs,
      maxTickets,
      isAllTickets,
      isDateBounded,
      dateField,
      minDateMs,
      maxDateMs,
      tzOffsetMinutes,
      totalAvailableInSdp: totalAvail,
      truncated: totalAvail > initialRes.tickets.length && initialRes.meta.hasMore && !isAllTickets,
      warnings: initialRes.meta.warnings,
      startedAt,
      syncProgress,
    });
    overviewCache.set(cacheKey, {
      expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
      payload,
    });
    return payload;
  }

  // Case 3: Standard Fast Query (<= 1,500 tickets) — immediate synchronous paced load
  const OVERALL_DEADLINE_MS = isDateBounded || maxTickets > 1_000 ? 45_000 : 25_000;
  const deadlineAt = startedAt + OVERALL_DEADLINE_MS;
  const res = await runChunkedSdpTicketFetch({
    connectorId: connector.id,
    baseUrl: connector.baseUrl,
    authType: connector.authType,
    targetMaxTickets: maxTickets,
    dateField,
    isDateBounded,
    minDateMs,
    maxDateMs,
    timeBudgetMs: OVERALL_DEADLINE_MS - 4_500,
    batchConcurrency: maxTickets >= 1000 ? 3 : 2,
  });

  if (res.tickets.length > 0) {
    void upsertManageEngineSdpTicketsCacheInDb(connector.id, res.tickets).catch(() => {});
  }

  const catalogs = await fetchSdpCatalogsCached(connector.id, deadlineAt);
  const tickets = res.tickets.slice(0, maxTickets);

  // Bounded live enrichment for tickets lacking lastResponse or pending approver details
  const remainingForEnrich = deadlineAt - Date.now();
  if (remainingForEnrich > 3200) {
    await enrichSdpTicketsBounded({
      connectorId: connector.id,
      tickets,
      maxToEnrich: 20,
      budgetMs: Math.min(remainingForEnrich - 1200, 4800),
    });
  }

  const totalAvail = res.meta.totalAvailableInSdp;
  const truncated =
    Boolean(res.meta.pausedByTimeBudget) ||
    (totalAvail > tickets.length && (!isDateBounded || res.meta.hasMore));

  const payload = buildSdpOverviewPayloadFromTickets({
    connector,
    ticketsInput: tickets,
    catalogs,
    maxTickets,
    isAllTickets,
    isDateBounded,
    dateField,
    minDateMs,
    maxDateMs,
    tzOffsetMinutes,
    totalAvailableInSdp: totalAvail,
    truncated,
    warnings: res.meta.warnings,
    startedAt,
  });

  overviewCache.set(cacheKey, {
    expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
    payload,
  });

  return payload;
}

async function fetchSdpGetWithFallback(
  connectorId: string,
  relativePath: string,
  rowCount = 100,
  timeoutMs = 10000
): Promise<InvokeExternalApiResponse<any> | null> {
  try {
    let resp = await invokeExternalApiConnector<any>(connectorId, {
      method: 'GET',
      relativePath,
      query: buildSdpInputQuery({ row_count: rowCount, start_index: 1 }),
      headers: { Accept: SDP_ACCEPT_HEADER },
      timeoutMs,
    });
    const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
    const needsBareFallback =
      (!resp.ok && (resp.httpCode === 400 || resp.httpCode === 404 || resp.httpCode === 406 || resp.httpCode === 412 || resp.httpCode === 415)) ||
      (Boolean(errMsg) && !/auth|token|unauthorized|permission/i.test(errMsg || ''));
    if (needsBareFallback) {
      const bareResp = await invokeExternalApiConnector<any>(connectorId, {
        method: 'GET',
        relativePath,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs,
      });
      if (bareResp.ok && !extractSdpResponseError(bareResp.data, bareResp.httpCode, bareResp.rawText)) {
        return bareResp;
      }
    }
    return resp;
  } catch {
    return null;
  }
}

function formatSdpHistoryValue(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return '';
    // Format 13-digit epoch ms timestamps cleanly instead of raw numbers
    if (raw > 1_000_000_000_000 && raw < 4_000_000_000_000) {
      const d = new Date(raw);
      if (Number.isFinite(d.getTime())) {
        return d.toISOString().slice(0, 16).replace('T', ' ');
      }
    }
    return String(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || /^(null|undefined|\(null\))$/i.test(trimmed)) return '';
    if (/^1[4-9]\d{11}$/.test(trimmed)) {
      const n = Number(trimmed);
      if (Number.isFinite(n)) {
        const d = new Date(n);
        if (Number.isFinite(d.getTime())) {
          return d.toISOString().slice(0, 16).replace('T', ' ');
        }
      }
    }
    return htmlToSafePlainText(trimmed, 400);
  }
  if (Array.isArray(raw)) {
    return raw.map((item) => formatSdpHistoryValue(item)).filter(Boolean).join(', ');
  }
  if (typeof raw === 'object') {
    const obj: any = raw;
    const directCandidates = [
      obj.display_value,
      obj.displayValue,
      obj.name,
      obj.label,
      obj.title,
      obj.text,
      obj.email_id,
      obj.email,
      obj.value,
      obj.status,
    ];
    for (const cand of directCandidates) {
      if (cand !== undefined && cand !== null && cand !== obj) {
        const formatted = formatSdpHistoryValue(cand);
        if (formatted) return formatted;
      }
    }
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'id' || v === null || v === undefined) continue;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        const formatted = formatSdpHistoryValue(v);
        if (formatted) return formatted;
      }
    }
    return '';
  }
  return '';
}

function normalizeHistoryFieldLabel(rawField: string): string {
  const f = rawField.trim();
  if (!f || /^(null|undefined|\(null\))$/i.test(f)) return '';
  if (/^ISREAD$/i.test(f)) return 'Is Read (وضعیت خوانده‌شدن)';
  return f;
}

function normalizeSdpHistoryChanges(rawItem: any): SdpTicketHistoryChange[] {
  const changes: SdpTicketHistoryChange[] = [];
  const rawDiff =
    rawItem?.diff ??
    rawItem?.history_diff ??
    rawItem?.history_diffs ??
    rawItem?.history_details ??
    rawItem?.edits ??
    rawItem?.field_changes ??
    rawItem?.changes ??
    rawItem?.diff_details ??
    rawItem?.field_updates ??
    rawItem?.modifications;

  const OLD_KEYS = [
    'old_value',
    'previous_value',
    'prev_value',
    'oldValue',
    'oldvalue',
    'prevValue',
    'prev_val',
    'old_val',
    'from',
    'old',
    'previous',
    'prev',
    'before',
    'old_display_value',
    'previous_display_value',
  ];
  const NEW_KEYS = [
    'new_value',
    'current_value',
    'curr_value',
    'newValue',
    'newvalue',
    'currentValue',
    'currValue',
    'current_val',
    'new_val',
    'to',
    'new',
    'current',
    'curr',
    'after',
    'value',
    'new_display_value',
    'current_display_value',
    'details',
    'detail',
    'rule',
    'action',
  ];
  const META_KEYS = new Set([
    'id',
    'field',
    'field_name',
    'column_name',
    'columnname',
    'name',
    'label',
    'key',
    'type',
    'is_html',
    'operation',
  ]);

  const extractOldNewFromObject = (d: any): { oldValue: string; newValue: string } => {
    let oldRaw: unknown = undefined;
    for (const k of OLD_KEYS) {
      if (d?.[k] !== undefined && d?.[k] !== null) {
        oldRaw = d[k];
        break;
      }
    }
    let newRaw: unknown = undefined;
    for (const k of NEW_KEYS) {
      if (d?.[k] !== undefined && d?.[k] !== null) {
        newRaw = d[k];
        break;
      }
    }
    // Dynamic key fallback in case SDP uses custom field diff property names
    if (oldRaw === undefined || newRaw === undefined) {
      for (const [k, v] of Object.entries(d || {})) {
        if (META_KEYS.has(k) || v === null || v === undefined) continue;
        if (oldRaw === undefined && /(old|prev|before|from|initial)/i.test(k)) {
          oldRaw = v;
        } else if (
          newRaw === undefined &&
          /(new|curr|after|to|updated|result|target|rule|action|val|msg|desc|comment|note)/i.test(k)
        ) {
          newRaw = v;
        }
      }
    }
    return {
      oldValue: formatSdpHistoryValue(oldRaw),
      newValue: formatSdpHistoryValue(newRaw),
    };
  };

  if (Array.isArray(rawDiff)) {
    for (const d of rawDiff) {
      if (!d || typeof d !== 'object') continue;
      const rawField = String(
        d?.field ?? d?.field_name ?? d?.column_name ?? d?.columnname ?? d?.label ?? d?.name ?? ''
      ).trim();
      const field = normalizeHistoryFieldLabel(rawField);
      const { oldValue, newValue } = extractOldNewFromObject(d);

      // Skip meaningless empty rows where field is null or no values exist at all
      if (!oldValue && !newValue) continue;
      changes.push({
        field: field || 'Field',
        oldValue,
        newValue,
      });
    }
  } else if (rawDiff && typeof rawDiff === 'object') {
    // Handle { old: { request: {...} }, new: { request: {...} } } format
    const oldReq = rawDiff.old?.request ?? rawDiff.old;
    const newReq = rawDiff.new?.request ?? rawDiff.new;
    if (
      oldReq &&
      newReq &&
      typeof oldReq === 'object' &&
      typeof newReq === 'object' &&
      !Array.isArray(oldReq) &&
      !Array.isArray(newReq)
    ) {
      const keys = new Set([...Object.keys(oldReq), ...Object.keys(newReq)]);
      for (const key of keys) {
        const field = normalizeHistoryFieldLabel(key);
        if (!field) continue;
        const oldValue = formatSdpHistoryValue(oldReq[key]);
        const newValue = formatSdpHistoryValue(newReq[key]);
        if (oldValue || newValue) {
          changes.push({ field, oldValue, newValue });
        }
      }
    } else {
      const directOldNew = extractOldNewFromObject(rawDiff);
      const directFieldRaw = String(
        rawDiff?.field ??
          rawDiff?.field_name ??
          rawDiff?.column_name ??
          rawDiff?.columnname ??
          rawDiff?.label ??
          rawDiff?.name ??
          ''
      ).trim();
      if ((directOldNew.oldValue || directOldNew.newValue) && directFieldRaw) {
        changes.push({
          field: normalizeHistoryFieldLabel(directFieldRaw) || 'Field',
          oldValue: directOldNew.oldValue,
          newValue: directOldNew.newValue,
        });
      }
      for (const [key, val] of Object.entries(rawDiff)) {
        if (val && typeof val === 'object') {
          const field = normalizeHistoryFieldLabel(key);
          const { oldValue, newValue } = extractOldNewFromObject(val);
          if ((oldValue || newValue) && field) {
            changes.push({ field, oldValue, newValue });
          }
        }
      }
    }
  }
  return changes;
}

export async function fetchSdpTicketDetail(params: {
  connectorId: string;
  requestId: string;
}): Promise<SdpTicketDetailPayload> {
  const cleanId = String(params.requestId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) {
    throw new SdpApiServiceError('Invalid ServiceDesk Plus ticket ID.', 400, 'شناسه تیکت معتبر نیست.');
  }

  const encodedId = encodeURIComponent(cleanId);
  const warnings: string[] = [];
  let reqResp: InvokeExternalApiResponse<any>;
  let convResp: InvokeExternalApiResponse<any> | null = null;
  let notesResp: InvokeExternalApiResponse<any> | null = null;
  let worklogsResp: InvokeExternalApiResponse<any> | null = null;
  let approvalLevelsResp: InvokeExternalApiResponse<any> | null = null;
  let historyResp: InvokeExternalApiResponse<any> | null = null;

  try {
    [reqResp, convResp, notesResp, worklogsResp, approvalLevelsResp, historyResp] = await Promise.all([
      invokeExternalApiConnector<any>(params.connectorId, {
        method: 'GET',
        relativePath: `/api/v3/requests/${encodedId}`,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 14000,
      }),
      fetchSdpGetWithFallback(params.connectorId, `/api/v3/requests/${encodedId}/conversations`, 100, 10000),
      fetchSdpGetWithFallback(params.connectorId, `/api/v3/requests/${encodedId}/notes`, 100, 10000),
      fetchSdpGetWithFallback(params.connectorId, `/api/v3/requests/${encodedId}/worklogs`, 100, 9000),
      fetchSdpGetWithFallback(params.connectorId, `/api/v3/requests/${encodedId}/approval_levels`, 100, 9000),
      fetchSdpGetWithFallback(params.connectorId, `/api/v3/requests/${encodedId}/history`, 150, 9000),
    ]);
  } catch (err: any) {
    throw classifySdpConnectionError(err, params.connectorId);
  }

  const errMsg = extractSdpResponseError(reqResp.data, reqResp.httpCode, reqResp.rawText);
  if (!reqResp.ok || errMsg || !reqResp.data?.request) {
    throw new SdpApiServiceError(
      errMsg || `Failed to load ticket #${cleanId} (HTTP ${reqResp.httpCode})`,
      reqResp.httpCode === 404 ? 404 : 502,
      errMsg
        ? `خطا در دریافت جزئیات تیکت #${cleanId}: ${errMsg}`
        : `دریافت جزئیات تیکت #${cleanId} ناموفق بود.`
    );
  }

  const rawReq = reqResp.data.request;
  const ticket = normalizeSdpTicket(rawReq);
  const description = htmlToSafePlainText(rawReq.description ?? rawReq.short_description ?? '', 12000);

  let resolution: SdpTicketDetailPayload['resolution'] = null;
  if (rawReq.resolution && typeof rawReq.resolution === 'object' && rawReq.resolution.content) {
    const subOn = parseSdpTimestamp(rawReq.resolution.submitted_on);
    resolution = {
      content: htmlToSafePlainText(rawReq.resolution.content, 6000),
      submittedOn: subOn.display || subOn.iso,
      submittedBy: String(rawReq.resolution.submitted_by?.name || '').trim(),
    };
  }

  // Fallback to /replies if /conversations returned 404
  if (convResp && convResp.httpCode === 404) {
    const repliesAlt = await fetchSdpGetWithFallback(
      params.connectorId,
      `/api/v3/requests/${encodedId}/replies`,
      100,
      8000
    );
    if (repliesAlt?.ok) {
      convResp = repliesAlt;
    }
  }

  const rawConvList: any[] =
    (convResp && convResp.ok
      ? convResp.data?.conversations ??
        convResp.data?.requests_conversations ??
        convResp.data?.notifications ??
        convResp.data?.replies
      : null) ??
    (Array.isArray(rawReq.conversations) ? rawReq.conversations : []);

  const conversations: SdpConversationEntry[] = [];
  const missingBodyItems: Array<{ idx: number; convId: string; contentUrl?: string; typeHint: string }> = [];

  if (Array.isArray(rawConvList) && rawConvList.length > 0) {
    for (const c of rawConvList) {
      const ts = parseSdpTimestamp(c?.created_time ?? c?.sent_time ?? c?.updated_time);
      const fromObj =
        (c?.from && typeof c.from === 'object' ? c.from : null) ||
        (c?.sender && typeof c.sender === 'object' ? c.sender : null) ||
        (c?.created_by && typeof c.created_by === 'object' ? c.created_by : null) ||
        (c?.added_by && typeof c.added_by === 'object' ? c.added_by : null) ||
        {};
      const senderName = String(
        fromObj?.name || c?.sender_name || (typeof c?.from === 'string' ? c.from : '') || fromObj?.email_id || 'System'
      ).trim();
      const senderEmail = String(fromObj?.email_id || '').trim();
      const toRaw = Array.isArray(c?.to) ? c.to : Array.isArray(c?.to_email_ids) ? c.to_email_ids : [];
      const toEmails = toRaw
        .map((x: any) => String(typeof x === 'string' ? x : x?.email_id || x?.name || '').trim())
        .filter(Boolean);

      const rawTypeStr = String(
        typeof c?.type === 'object' && c?.type !== null
          ? c.type.name ?? c.type.type ?? ''
          : c?.type ?? c?.conversation_type?.name ?? c?.conversation_type ?? ''
      ).toLowerCase();
      const entryType: SdpConversationEntry['type'] = rawTypeStr.includes('notification')
        ? 'notification'
        : rawTypeStr.includes('reply')
        ? 'reply'
        : 'conversation';

      const bodyText = extractConversationRawText(c);
      const convId = String(c?.id || `${ts.ms || conversations.length}`).trim();
      const contentUrl = typeof c?.content_url === 'string' ? c.content_url.trim() : undefined;

      const idx = conversations.length;
      conversations.push({
        id: convId,
        type: entryType,
        senderName,
        senderEmail,
        toEmails,
        subject: htmlToSafePlainText(c?.subject || '', 240),
        content: bodyText,
        createdAt: ts.iso,
        createdAtMs: ts.ms,
        createdDisplay: ts.display,
        isTechnician: Boolean(fromObj?.is_technician ?? c?.is_technician),
      });

      if (!bodyText && c?.id) {
        missingBodyItems.push({
          idx,
          convId: String(c.id).trim(),
          contentUrl,
          typeHint: entryType,
        });
      }
    }
  } else if (convResp && !convResp.ok) {
    warnings.push(`Conversations endpoint returned HTTP ${convResp.httpCode}`);
  }

  // Hydrate missing conversation message bodies from SDP single-conversation sub-endpoint
  // (SDP /api/v3/requests/:id/conversations frequently returns stub summaries omitting `description`)
  if (missingBodyItems.length > 0) {
    const itemsToHydrate = missingBodyItems.slice(0, 30);
    const CONCURRENCY = 5;
    let cursor = 0;

    const hydrateWorker = async () => {
      while (cursor < itemsToHydrate.length) {
        const job = itemsToHydrate[cursor++];
        if (!job) break;
        const candidatePaths: string[] = [];
        if (job.contentUrl && job.contentUrl.startsWith('/api/v3/')) {
          candidatePaths.push(job.contentUrl);
        }
        candidatePaths.push(`/api/v3/requests/${encodedId}/conversations/${encodeURIComponent(job.convId)}`);
        if (job.typeHint === 'notification') {
          candidatePaths.push(`/api/v3/requests/${encodedId}/notifications/${encodeURIComponent(job.convId)}`);
        } else if (job.typeHint === 'reply') {
          candidatePaths.push(`/api/v3/requests/${encodedId}/replies/${encodeURIComponent(job.convId)}`);
        }

        const tried = new Set<string>();
        for (const relPath of candidatePaths) {
          if (tried.has(relPath)) continue;
          tried.add(relPath);
          try {
            const itemResp = await invokeExternalApiConnector<any>(params.connectorId, {
              method: 'GET',
              relativePath: relPath,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: 6000,
            }).catch(() => null);
            if (!itemResp?.ok || !itemResp.data) continue;
            const dObj =
              itemResp.data.conversation ??
              itemResp.data.notification ??
              itemResp.data.reply ??
              itemResp.data.request_conversation ??
              itemResp.data;
            const fullText = extractConversationRawText(dObj);
            if (fullText) {
              conversations[job.idx].content = fullText;
              if (!conversations[job.idx].subject && dObj?.subject) {
                conversations[job.idx].subject = htmlToSafePlainText(dObj.subject, 240);
              }
              if (
                (!conversations[job.idx].toEmails || conversations[job.idx].toEmails.length === 0) &&
                Array.isArray(dObj?.to)
              ) {
                conversations[job.idx].toEmails = dObj.to
                  .map((x: any) => String(typeof x === 'string' ? x : x?.email_id || x?.name || '').trim())
                  .filter(Boolean);
              }
              break;
            }
          } catch {
            // Try next candidate path
          }
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, itemsToHydrate.length) }, () => hydrateWorker()));
  }

  const notes: SdpNoteEntry[] = [];
  const rawNoteList: any[] =
    (notesResp && notesResp.ok
      ? notesResp.data?.notes ?? notesResp.data?.request_notes ?? notesResp.data?.note
      : null) ??
    (Array.isArray(rawReq?.notes) ? rawReq.notes : []);

  const missingNoteBodyItems: Array<{ idx: number; noteId: string; contentUrl?: string }> = [];

  if (Array.isArray(rawNoteList) && rawNoteList.length > 0) {
    for (const n of rawNoteList) {
      if (!n || typeof n !== 'object') continue;
      const ts = parseSdpTimestamp(n?.added_time ?? n?.created_time ?? n?.updated_time);
      const authorObj = n?.added_by ?? n?.created_by ?? n?.owner ?? {};
      const noteTextRaw =
        n?.description ??
        n?.description_without_tags ??
        n?.content ??
        n?.note_text ??
        n?.notes_text ??
        n?.comments ??
        n?.comment ??
        n?.text ??
        n?.body ??
        '';
      const content = htmlToSafePlainText(noteTextRaw, 8000);
      const noteId = String(n?.id || `${ts.ms || notes.length}`).trim();
      const idx = notes.length;
      notes.push({
        id: noteId,
        addedBy: String(
          (typeof authorObj === 'object' ? authorObj?.name || authorObj?.email_id : authorObj) || 'Technician'
        ).trim(),
        content,
        createdAt: ts.iso,
        createdAtMs: ts.ms,
        createdDisplay: ts.display,
        showToRequester: Boolean(n?.show_to_requester),
      });
      if (!content && n?.id) {
        missingNoteBodyItems.push({
          idx,
          noteId: String(n.id).trim(),
          contentUrl: typeof n?.content_url === 'string' ? n.content_url.trim() : undefined,
        });
      }
    }
  } else if (notesResp && !notesResp.ok && notesResp.httpCode !== 404) {
    warnings.push(`Notes endpoint returned HTTP ${notesResp.httpCode}`);
  }

  // Hydrate missing note body content (SDP v3 list endpoint frequently omits note description)
  if (missingNoteBodyItems.length > 0) {
    const itemsToHydrate = missingNoteBodyItems.slice(0, 30);
    let cursor = 0;
    const noteHydrateWorker = async () => {
      while (cursor < itemsToHydrate.length) {
        const job = itemsToHydrate[cursor++];
        if (!job) break;
        const candPaths = [
          ...(job.contentUrl && job.contentUrl.startsWith('/api/v3/') ? [job.contentUrl] : []),
          `/api/v3/requests/${encodedId}/notes/${encodeURIComponent(job.noteId)}`,
        ];
        for (const relPath of candPaths) {
          try {
            const nDet = await invokeExternalApiConnector<any>(params.connectorId, {
              method: 'GET',
              relativePath: relPath,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: 6000,
            }).catch(() => null);
            if (!nDet?.ok || !nDet.data) continue;
            const nObj = nDet.data.note ?? nDet.data.request_note ?? nDet.data;
            const bodyTxt = htmlToSafePlainText(
              nObj?.description ??
                nObj?.description_without_tags ??
                nObj?.content ??
                nObj?.note_text ??
                nObj?.comment ??
                nObj?.text ??
                nObj?.body ??
                '',
              8000
            );
            if (bodyTxt) {
              notes[job.idx].content = bodyTxt;
              break;
            }
          } catch {}
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(5, itemsToHydrate.length) }, () => noteHydrateWorker())
    );
  }

  // Normalize Worklogs (strictly attributed to actual recording technician)
  // Fallback to /worklog or global /api/v3/worklogs filtered by request.id if /worklogs returned 404/400
  const worklogs: SdpTicketWorklogEntry[] = [];
  let worklogError: string | undefined;
  let wlErr = worklogsResp
    ? extractSdpResponseError(worklogsResp.data, worklogsResp.httpCode, worklogsResp.rawText)
    : null;
  let rawWorklogList: any[] | null =
    worklogsResp && worklogsResp.ok && !wlErr
      ? extractWorklogArrayFromPayload(worklogsResp.data)
      : null;

  if (
    (!rawWorklogList || (rawWorklogList.length === 0 && (!worklogsResp || !worklogsResp.ok || wlErr))) &&
    (!worklogsResp || !worklogsResp.ok || Boolean(wlErr))
  ) {
    const altWl = await fetchSdpGetWithFallback(
      params.connectorId,
      `/api/v3/requests/${encodedId}/worklog`,
      100,
      7000
    ).catch(() => null);
    const altErr = altWl ? extractSdpResponseError(altWl.data, altWl.httpCode, altWl.rawText) : null;
    if (altWl?.ok && !altErr) {
      const parsedAlt = extractWorklogArrayFromPayload(altWl.data);
      if (parsedAlt !== null) {
        worklogsResp = altWl;
        wlErr = null;
        rawWorklogList = parsedAlt;
      }
    }
  }

  if ((!worklogsResp || !worklogsResp.ok || Boolean(wlErr)) && !rawWorklogList) {
    try {
      const globalWl = await invokeExternalApiConnector<any>(params.connectorId, {
        method: 'GET',
        relativePath: '/api/v3/worklogs',
        query: buildSdpInputQuery({
          row_count: 100,
          start_index: 1,
          search_criteria: { field: 'request.id', condition: 'is', value: cleanId },
        }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 7000,
      });
      const gErr = extractSdpResponseError(globalWl.data, globalWl.httpCode, globalWl.rawText);
      if (globalWl.ok && !gErr) {
        const gRows = extractWorklogArrayFromPayload(globalWl.data);
        if (gRows !== null) {
          // Verify returned rows actually belong to this request (in case SDP ignored search_criteria)
          const filtered = gRows.filter((row: any) => {
            const rid = String(
              row?.request?.id ?? row?.request_id ?? row?.parent_id ?? row?.workorder_id ?? ''
            ).trim();
            return !rid || rid === cleanId;
          });
          if (filtered.length > 0 || gRows.length === 0) {
            worklogsResp = globalWl;
            wlErr = null;
            rawWorklogList = filtered;
          }
        }
      }
    } catch {}
  }

  const finalRawWorklogs: any[] =
    rawWorklogList ?? (Array.isArray(rawReq?.worklogs) ? rawReq.worklogs : []);

  if (worklogsResp && !worklogsResp.ok && worklogsResp.httpCode !== 404 && worklogsResp.httpCode !== 400) {
    worklogError = wlErr || `Worklogs endpoint returned HTTP ${worklogsResp.httpCode}`;
  }

  // Hydrate sparse worklog rows (some SDP builds omit time_spent, owner, or description in list view)
  const hydratedWorklogRows: any[] = [...finalRawWorklogs];
  const sparseWlIndices: Array<{ idx: number; wlId: string }> = [];
  for (let i = 0; i < hydratedWorklogRows.length && sparseWlIndices.length < 20; i++) {
    const wl = hydratedWorklogRows[i];
    if (!wl || typeof wl !== 'object' || !wl.id) continue;
    const ownerInfo = extractWorklogOwnerInfo(wl);
    const dur = extractWorklogDurationMs(wl);
    const desc = String(wl.description ?? wl.description_without_tags ?? wl.comments ?? wl.note ?? '').trim();
    if (!ownerInfo.hasValidOwner || (dur <= 0 && !desc)) {
      sparseWlIndices.push({ idx: i, wlId: String(wl.id).trim() });
    }
  }
  if (sparseWlIndices.length > 0) {
    let wlCursor = 0;
    const wlHydrateWorker = async () => {
      while (wlCursor < sparseWlIndices.length) {
        const job = sparseWlIndices[wlCursor++];
        if (!job) break;
        try {
          const detResp = await invokeExternalApiConnector<any>(params.connectorId, {
            method: 'GET',
            relativePath: `/api/v3/requests/${encodedId}/worklogs/${encodeURIComponent(job.wlId)}`,
            headers: { Accept: SDP_ACCEPT_HEADER },
            timeoutMs: 4500,
          });
          if (detResp?.ok && detResp.data && !extractSdpResponseError(detResp.data, detResp.httpCode, detResp.rawText)) {
            const fullObj = detResp.data?.worklog ?? detResp.data?.request_worklog ?? detResp.data;
            if (fullObj && typeof fullObj === 'object' && !Array.isArray(fullObj)) {
              hydratedWorklogRows[job.idx] = { ...hydratedWorklogRows[job.idx], ...fullObj };
            }
          }
        } catch {}
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(5, sparseWlIndices.length) }, () => wlHydrateWorker())
    );
  }

  const wlTechAggMap = new Map<string, SdpTicketWorklogTechSummary>();
  let totalWorklogTimeMs = 0;

  if (hydratedWorklogRows.length > 0) {
    for (const wl of hydratedWorklogRows) {
      if (!wl || typeof wl !== 'object') continue;
      const ownerInfo = extractWorklogOwnerInfo(wl);
      const techEmail = ownerInfo.techEmail;
      const techName = ownerInfo.hasValidOwner ? ownerInfo.techName : 'Unknown Technician';
      const techId = ownerInfo.hasValidOwner ? ownerInfo.techId : 'unknown';

      const startTs = parseSdpTimestamp(wl.start_time ?? wl.started_time);
      const recordedTs = parseSdpTimestamp(
        wl.recorded_time ?? wl.created_time ?? wl.added_time ?? wl.start_time
      );
      const durationMs = extractWorklogDurationMs(wl);

      totalWorklogTimeMs += durationMs;
      worklogs.push({
        id: String(wl.id ?? `${recordedTs.ms || worklogs.length}`),
        technicianId: techId,
        technicianName: techName,
        technicianEmail: techEmail,
        durationMs,
        description: htmlToSafePlainText(
          wl.description ?? wl.description_without_tags ?? wl.comments ?? wl.note ?? '',
          2000
        ),
        startAt: startTs.iso,
        startDisplay: startTs.display,
        recordedAt: recordedTs.iso,
        recordedDisplay: recordedTs.display,
      });

      const tKey = normalizeTechIdentityKey(techName) || techId.toLowerCase();
      const prev = wlTechAggMap.get(tKey);
      if (prev) {
        prev.entriesCount++;
        prev.totalDurationMs += durationMs;
      } else {
        wlTechAggMap.set(tKey, {
          technicianId: techId,
          technicianName: techName,
          technicianEmail: techEmail,
          entriesCount: 1,
          totalDurationMs: durationMs,
        });
      }
    }
  }

  const worklogSummaryByTech = Array.from(wlTechAggMap.values()).sort(
    (a, b) => b.totalDurationMs - a.totalDurationMs || b.entriesCount - a.entriesCount
  );

  // Normalize Approvals using SDP v3 canonical hierarchy:
  // 1) GET /api/v3/requests/:id/approval_levels -> GET /api/v3/requests/:id/approval_levels/:levelId/approvals
  // 2) Fallback to /approval_stages (+ /:stageId/approvals) or /approvals or inline request fields
  const approvals: SdpTicketApprovalItem[] = [];
  let approvalsError: string | undefined;

  const pushApprovalRow = (
    a: any,
    fallbackStageName: string,
    fallbackSentBy = '',
    fallbackSentRaw: any = null,
    fallbackStatus = 'Pending'
  ) => {
    const statusObj =
      (a?.status && typeof a.status === 'object' ? a.status : null) ||
      (a?.approval_status && typeof a.approval_status === 'object' ? a.approval_status : null);
    const statusName = String(
      statusObj?.name ??
        a?.status ??
        a?.approval_status?.name ??
        a?.approval_status ??
        fallbackStatus
    ).trim();
    const approverObj =
      (a?.approver && typeof a.approver === 'object' ? a.approver : null) ||
      (a?.user && typeof a.user === 'object' ? a.user : null);
    const approverName = String(
      approverObj?.name ??
        a?.approver_name ??
        a?.user_name ??
        approverObj?.email_id ??
        a?.email_id ??
        (typeof a?.approver === 'string' ? a.approver : '') ??
        '-'
    ).trim();
    const approverEmail = String(
      approverObj?.email_id ?? approverObj?.email ?? a?.approver_email ?? a?.email_id ?? ''
    ).trim();
    const sentTs = parseSdpTimestamp(
      a?.sent_on ?? a?.sent_time ?? a?.created_time ?? fallbackSentRaw
    );
    const actedTs = parseSdpTimestamp(
      a?.action_taken_on ??
        a?.approval_action_time ??
        a?.acted_on ??
        a?.action_time ??
        a?.responded_time ??
        a?.updated_time
    );
    const stageName = String(
      a?.stage?.name ??
        a?.stage_name ??
        (a?.approval_level?.level ? `Level ${a.approval_level.level}` : '') ??
        fallbackStageName ??
        'Stage 1'
    ).trim();
    const sentByName = String(
      a?.sent_by?.name ??
        (typeof a?.sent_by === 'string' ? a.sent_by : '') ??
        a?.created_by?.name ??
        fallbackSentBy ??
        ''
    ).trim();

    approvals.push({
      id: String(a?.id ?? `${stageName}-${approverName}-${approvals.length}`),
      stageName,
      approverName: approverName || '-',
      approverEmail,
      statusName,
      state: classifyApprovalState(statusName),
      sentOn: sentTs.iso,
      sentOnDisplay: sentTs.display,
      actedOn: actedTs.iso,
      actedOnDisplay: actedTs.display,
      actedOnMs: actedTs.ms,
      comments: htmlToSafePlainText(a?.comments ?? a?.comment ?? a?.description ?? '', 2000),
      sentBy: sentByName,
    });
  };

  const approvalLevelsErr = approvalLevelsResp
    ? extractSdpResponseError(approvalLevelsResp.data, approvalLevelsResp.httpCode, approvalLevelsResp.rawText)
    : null;

  if (approvalLevelsResp && approvalLevelsResp.ok && !approvalLevelsErr) {
    const levelsList: any[] =
      (Array.isArray(approvalLevelsResp.data?.approval_levels)
        ? approvalLevelsResp.data.approval_levels
        : null) ??
      (Array.isArray(approvalLevelsResp.data?.levels) ? approvalLevelsResp.data.levels : null) ??
      [];

    const levelsToHydrate = levelsList.slice(0, 15);
    const perLevelApprovals = await Promise.all(
      levelsToHydrate.map(async (lvl) => {
        const lvlNum = lvl?.level ? `Level ${lvl.level}` : '';
        const lvlRule = String(lvl?.rule?.name ?? lvl?.name ?? lvl?.stage?.name ?? '').trim();
        const stageLabel = [lvlNum, lvlRule].filter(Boolean).join(' · ') || 'Approval Level';
        const lvlSentBy = String(lvl?.created_by?.name ?? '').trim();
        const lvlSentTime = lvl?.created_time ?? null;
        const lvlStatus = String(lvl?.status?.name ?? lvl?.status ?? 'Pending').trim();

        if (Array.isArray(lvl?.approvals) && lvl.approvals.length > 0) {
          return { stageLabel, lvlSentBy, lvlSentTime, lvlStatus, lvl, rows: lvl.approvals };
        }
        if (!lvl?.id) {
          return { stageLabel, lvlSentBy, lvlSentTime, lvlStatus, lvl, rows: [] };
        }

        const subResp = await fetchSdpGetWithFallback(
          params.connectorId,
          `/api/v3/requests/${encodedId}/approval_levels/${encodeURIComponent(String(lvl.id))}/approvals`,
          100,
          8000
        );
        const subErr = subResp
          ? extractSdpResponseError(subResp.data, subResp.httpCode, subResp.rawText)
          : 'empty';
        const rows =
          subResp && subResp.ok && !subErr
            ? (Array.isArray(subResp.data?.approvals)
                ? subResp.data.approvals
                : Array.isArray(subResp.data?.approval_details)
                ? subResp.data.approval_details
                : [])
            : [];
        return { stageLabel, lvlSentBy, lvlSentTime, lvlStatus, lvl, rows };
      })
    );

    for (const bundle of perLevelApprovals) {
      if (bundle.rows.length > 0) {
        for (const sub of bundle.rows) {
          pushApprovalRow(
            sub,
            bundle.stageLabel,
            bundle.lvlSentBy,
            bundle.lvlSentTime,
            bundle.lvlStatus
          );
        }
      } else {
        // Level exists even though individual approver rows weren't returned (e.g., "To be Sent")
        pushApprovalRow(
          {
            id: bundle.lvl?.id,
            approver: bundle.lvl?.approver || {
              name: bundle.lvl?.rule?.name || bundle.lvl?.created_by?.name || bundle.stageLabel,
            },
            status: bundle.lvl?.status || { name: bundle.lvlStatus },
            sent_on: bundle.lvlSentTime,
            sent_by: bundle.lvl?.created_by,
          },
          bundle.stageLabel,
          bundle.lvlSentBy,
          bundle.lvlSentTime,
          bundle.lvlStatus
        );
      }
    }
  } else {
    // Fallback chain for older or customized SDP instances (/approval_stages or /approvals)
    let altResp: InvokeExternalApiResponse<any> | null = null;
    for (const altPath of [
      `/api/v3/requests/${encodedId}/approval_stages`,
      `/api/v3/requests/${encodedId}/approvals`,
    ]) {
      const candidate = await fetchSdpGetWithFallback(params.connectorId, altPath, 100, 8000);
      const candErr = candidate
        ? extractSdpResponseError(candidate.data, candidate.httpCode, candidate.rawText)
        : 'failed';
      if (candidate && candidate.ok && !candErr) {
        altResp = candidate;
        break;
      }
      if (!altResp) altResp = candidate;
    }

    const altErr = altResp
      ? extractSdpResponseError(altResp.data, altResp.httpCode, altResp.rawText)
      : null;

    if (altResp && altResp.ok && !altErr) {
      const rawApprovalsTop: any[] =
        (Array.isArray(altResp.data?.approvals) ? altResp.data.approvals : null) ??
        (Array.isArray(altResp.data?.approval_stages) ? altResp.data.approval_stages : null) ??
        (Array.isArray(altResp.data?.stages) ? altResp.data.stages : null) ??
        [];
      for (const entry of rawApprovalsTop) {
        if (Array.isArray(entry?.approvals)) {
          const stgName = String(entry?.name ?? entry?.stage?.name ?? entry?.stage_name ?? 'Stage').trim();
          for (const sub of entry.approvals) {
            pushApprovalRow(sub, stgName);
          }
        } else {
          pushApprovalRow(entry, String(entry?.stage?.name ?? entry?.stage_name ?? '').trim());
        }
      }
    } else if (Array.isArray(rawReq?.approvals) && rawReq.approvals.length > 0) {
      for (const entry of rawReq.approvals) {
        pushApprovalRow(entry, String(entry?.stage?.name ?? entry?.stage_name ?? '').trim());
      }
    } else if (
      approvalLevelsResp &&
      approvalLevelsResp.httpCode !== 404 &&
      approvalLevelsResp.httpCode !== 400 &&
      !/no approval/i.test(approvalLevelsErr || '')
    ) {
      approvalsError =
        approvalLevelsErr ||
        altErr ||
        `Approvals endpoint returned HTTP ${approvalLevelsResp.httpCode}`;
    }
  }

  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let notSentCount = 0;
  for (const ap of approvals) {
    if (ap.state === 'approved') approvedCount++;
    else if (ap.state === 'pending') pendingCount++;
    else if (ap.state === 'rejected') rejectedCount++;
    else if (ap.state === 'not_sent') notSentCount++;
  }

  const reqApprovalState = classifyApprovalState(rawReq?.approval_status, rawReq?.is_approval_pending);
  const reqApprovalLabel = String(
    typeof rawReq?.approval_status === 'object' && rawReq?.approval_status !== null
      ? rawReq.approval_status.name ?? rawReq.approval_status.status ?? ''
      : rawReq?.approval_status ?? ''
  ).trim();

  let overallApprovalState: SdpApprovalState = 'none';
  if (rejectedCount > 0 || reqApprovalState === 'rejected') {
    overallApprovalState = 'rejected';
  } else if (pendingCount > 0 || reqApprovalState === 'pending') {
    overallApprovalState = 'pending';
  } else if (approvedCount > 0 || reqApprovalState === 'approved') {
    overallApprovalState = 'approved';
  } else if (notSentCount > 0 || reqApprovalState === 'not_sent') {
    overallApprovalState = 'not_sent';
  } else if (reqApprovalState === 'none' || approvals.length === 0) {
    overallApprovalState = 'none';
  }

  const computedSummaryLabel =
    overallApprovalState === 'approved'
      ? 'Approved'
      : overallApprovalState === 'pending'
      ? 'Pending Approval'
      : overallApprovalState === 'rejected'
      ? 'Rejected'
      : overallApprovalState === 'not_sent'
      ? 'Yet to be sent for Approval'
      : 'No Approval Required';

  const approvalSummary: SdpTicketApprovalSummary = {
    state: overallApprovalState,
    statusName:
      reqApprovalLabel && !(approvals.length > 0 && reqApprovalState === 'none')
        ? reqApprovalLabel
        : computedSummaryLabel,
    totalCount: approvals.length,
    approvedCount,
    pendingCount,
    rejectedCount,
  };
  const pendingApproversSet = new Set<string>();
  const approvedBySet = new Set<string>();
  const rejectedBySet = new Set<string>();
  const allApproversSet = new Set<string>();
  let firstPendingStage = '';
  for (const ap of approvals) {
    const nm = ap.approverName && ap.approverName !== '-' ? ap.approverName : '';
    if (nm) allApproversSet.add(nm);
    if (ap.state === 'pending') {
      if (nm) pendingApproversSet.add(nm);
      if (!firstPendingStage && ap.stageName) firstPendingStage = ap.stageName;
    } else if (ap.state === 'approved') {
      if (nm) approvedBySet.add(nm);
    } else if (ap.state === 'rejected') {
      if (nm) rejectedBySet.add(nm);
    }
  }
  ticket.approvalStatus = {
    state: approvalSummary.state,
    label: approvalSummary.statusName,
    ...(pendingApproversSet.size > 0 ? { pendingApprovers: Array.from(pendingApproversSet) } : {}),
    ...(approvedBySet.size > 0 ? { approvedBy: Array.from(approvedBySet) } : {}),
    ...(rejectedBySet.size > 0 ? { rejectedBy: Array.from(rejectedBySet) } : {}),
    ...(allApproversSet.size > 0 ? { approvers: Array.from(allApproversSet) } : {}),
    ...(firstPendingStage ? { stageName: firstPendingStage } : {}),
    totalCount: approvalSummary.totalCount,
    approvedCount: approvalSummary.approvedCount,
    pendingCount: approvalSummary.pendingCount,
    rejectedCount: approvalSummary.rejectedCount,
  };

  // Normalize History (try /_history, /histories, and /audit_history fallbacks if /history 404/400'd)
  const historyInitialErr = historyResp
    ? extractSdpResponseError(historyResp.data, historyResp.httpCode, historyResp.rawText)
    : null;
  if (historyResp && (!historyResp.ok || historyInitialErr) && (historyResp.httpCode === 404 || historyResp.httpCode === 400)) {
    for (const altSuffix of ['_history', 'histories', 'audit_history']) {
      const altResp = await fetchSdpGetWithFallback(
        params.connectorId,
        `/api/v3/requests/${encodedId}/${altSuffix}`,
        150,
        8000
      );
      if (altResp?.ok && !extractSdpResponseError(altResp.data, altResp.httpCode, altResp.rawText)) {
        historyResp = altResp;
        break;
      }
    }
  }

  const history: SdpTicketHistoryEntry[] = [];
  let historyError: string | undefined;
  const historyErrText = historyResp
    ? extractSdpResponseError(historyResp.data, historyResp.httpCode, historyResp.rawText)
    : null;

  if (historyResp && historyResp.ok && !historyErrText) {
    const rawHistoryList: any[] =
      (Array.isArray(historyResp.data?.history) ? historyResp.data.history : null) ??
      (Array.isArray(historyResp.data?.history?.operations) ? historyResp.data.history.operations : null) ??
      (Array.isArray(historyResp.data?.histories) ? historyResp.data.histories : null) ??
      (Array.isArray(historyResp.data?.request_history) ? historyResp.data.request_history : null) ??
      (Array.isArray(historyResp.data?.request_histories) ? historyResp.data.request_histories : null) ??
      (Array.isArray(historyResp.data?.audit_history) ? historyResp.data.audit_history : null) ??
      [];

    for (const h of rawHistoryList) {
      const ts = parseSdpTimestamp(
        h?.time ??
          h?.logged_time ??
          h?.operation_time ??
          h?.history_time ??
          h?.created_time ??
          h?.performed_time ??
          h?.updated_time
      );
      const actorObj =
        h?.['-by'] ??
        h?.history_by ??
        h?.performed_by ??
        h?.operation_owner ??
        h?.by ??
        h?.user ??
        h?.created_by ??
        h?.updated_by ??
        h?.actor ??
        {};
      const performedBy = String(
        typeof actorObj === 'string'
          ? actorObj
          : actorObj?.name || h?.performed_by_name || actorObj?.email_id || actorObj?.email || 'System'
      ).trim();
      const performedByEmail = String(
        typeof actorObj === 'object' ? actorObj?.email_id || actorObj?.email || '' : ''
      ).trim();
      const operation = String(
        h?.operation?.name ?? h?.operation ?? h?.action?.name ?? h?.action ?? h?.type ?? 'Update'
      ).trim();
      const desc = htmlToSafePlainText(
        h?.description ??
          h?.comments ??
          h?.comment ??
          h?.summary ??
          h?.operation_details ??
          h?.details ??
          h?.message ??
          '',
        2000
      );
      const changes = normalizeSdpHistoryChanges(h);

      history.push({
        id: String(h?.id ?? `${ts.ms || '0'}-${history.length}`),
        operation,
        performedBy: performedBy || 'System',
        performedByEmail,
        description: desc,
        createdAt: ts.iso,
        createdAtMs: ts.ms,
        createdDisplay: ts.display,
        changes,
      });
    }
  } else if (historyResp && historyResp.httpCode !== 404) {
    historyError = historyErrText || `History endpoint returned HTTP ${historyResp.httpCode}`;
  }

  // Refine lastResponseAt if conversation or note is newer than summary metadata
  let bestConvNoteMs = ticket.lastResponseAtMs || 0;
  let bestConvNoteDisplay = ticket.lastResponseDisplay;
  let bestConvNoteSource = ticket.lastResponseSource;

  for (const item of conversations) {
    if (item.createdAtMs && item.createdAtMs > bestConvNoteMs) {
      bestConvNoteMs = item.createdAtMs;
      bestConvNoteDisplay = item.createdDisplay || new Date(item.createdAtMs).toISOString().slice(0, 16).replace('T', ' ');
      bestConvNoteSource = 'conversations';
    } else if (!bestConvNoteMs && !bestConvNoteDisplay && item.createdDisplay) {
      bestConvNoteDisplay = item.createdDisplay;
      bestConvNoteSource = 'conversations';
    }
  }
  if (conversations.length === 0) {
    for (const item of notes) {
      if (item.createdAtMs && item.createdAtMs > bestConvNoteMs) {
        bestConvNoteMs = item.createdAtMs;
        bestConvNoteDisplay = item.createdDisplay || new Date(item.createdAtMs).toISOString().slice(0, 16).replace('T', ' ');
        bestConvNoteSource = 'notes';
      } else if (!bestConvNoteMs && !bestConvNoteDisplay && item.createdDisplay) {
        bestConvNoteDisplay = item.createdDisplay;
        bestConvNoteSource = 'notes';
      }
    }
  }

  if (bestConvNoteMs > (ticket.lastResponseAtMs || 0)) {
    ticket.lastResponseAtMs = bestConvNoteMs;
    ticket.lastResponseAt = new Date(bestConvNoteMs).toISOString();
    ticket.lastResponseDisplay = bestConvNoteDisplay;
    ticket.lastResponseSource = bestConvNoteSource;
    ticket.hasUnrepliedResponse = false;
  } else if (!ticket.lastResponseDisplay && bestConvNoteDisplay) {
    ticket.lastResponseDisplay = bestConvNoteDisplay;
    ticket.lastResponseSource = bestConvNoteSource;
    ticket.hasUnrepliedResponse = false;
  }

  if (conversations.length > 0) {
    ticket.hasConversation = true;
    ticket.hasUnrepliedResponse = false;
  }
  if (notes.length > 0) {
    ticket.hasNotes = true;
  }

  // Keep ticket enrichment cache + DB cache synchronized with authoritative detail metadata
  ticketEnrichCache.set(`${params.connectorId}::${ticket.id}`, {
    expiresAt: Date.now() + TICKET_ENRICH_CACHE_TTL_MS,
    lastResponseAt: ticket.lastResponseAt,
    lastResponseAtMs: ticket.lastResponseAtMs,
    lastResponseDisplay: ticket.lastResponseDisplay,
    lastResponseSource: ticket.lastResponseSource,
    hasConversation: ticket.hasConversation,
    hasNotes: ticket.hasNotes,
    hasUnrepliedResponse: ticket.hasUnrepliedResponse,
    approvalStatus: ticket.approvalStatus,
  });
  void upsertManageEngineSdpTicketsCacheInDb(params.connectorId, [ticket]).catch(() => {});

  conversations.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  notes.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  worklogs.sort((a, b) => (b.recordedAt ? Date.parse(b.recordedAt) : 0) - (a.recordedAt ? Date.parse(a.recordedAt) : 0));
  history.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

  return {
    ticket,
    description,
    resolution,
    conversations,
    notes,
    worklogs,
    worklogSummaryByTech,
    totalWorklogTimeMs,
    approvals,
    approvalSummary,
    history,
    ...(approvalsError ? { approvalsError } : {}),
    ...(historyError ? { historyError } : {}),
    ...(worklogError ? { worklogError } : {}),
    warnings,
  };
}

const UNSPECIFIED_DEPT_TOKEN = '__unspecified_department__';

async function fetchSdpRequesterDepartmentDirectory(
  connectorId: string,
  deadlineAt: number
): Promise<{
  byId: Map<string, string>;
  byEmail: Map<string, string>;
  byNameKey: Map<string, string>;
}> {
  const cached = requesterDeptDirectoryCache.get(connectorId);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      byId: cached.byId,
      byEmail: cached.byEmail,
      byNameKey: cached.byNameKey,
    };
  }

  const byId = new Map<string, string>();
  const byEmail = new Map<string, string>();
  const byNameKey = new Map<string, string>();

  const registerRow = (row: any) => {
    if (!row || typeof row !== 'object') return;
    const dept =
      extractSdpNamedValue(row.department) ||
      extractSdpNamedValue(row.dept) ||
      extractSdpNamedValue(row.department_name) ||
      '';
    if (!dept) return;
    const uid = String(row.id ?? row.user_id ?? '').trim();
    const email = String(row.email_id ?? row.email ?? '').trim().toLowerCase();
    const name = String(row.name ?? row.display_name ?? row.first_name ?? '').trim();
    if (uid && !byId.has(uid)) byId.set(uid, dept);
    if (email && email.includes('@') && !byEmail.has(email)) byEmail.set(email, dept);
    if (name) {
      const nk = normalizeTechIdentityKey(name);
      if (nk && !byNameKey.has(nk)) byNameKey.set(nk, dept);
    }
  };

  // Adaptive requester directory lookup: /api/v3/requesters -> fallback /api/v3/users
  const endpoints: Array<{ path: string; key: string }> = [
    { path: '/api/v3/requesters', key: 'users' },
    { path: '/api/v3/requesters', key: 'requesters' },
    { path: '/api/v3/users', key: 'users' },
  ];

  const pageSize = 500;
  for (const ep of endpoints) {
    if (deadlineAt - Date.now() < 2500) break;
    let foundOnEndpoint = false;
    for (let pg = 0; pg < 4; pg++) {
      if (deadlineAt - Date.now() < 2000) break;
      const startIndex = pg * pageSize + 1;
      const perTimeout = Math.min(4500, Math.max(1500, deadlineAt - Date.now() - 400));
      let resp: InvokeExternalApiResponse<any> | null = null;
      try {
        resp = await invokeExternalApiConnector<any>(connectorId, {
          method: 'GET',
          relativePath: ep.path,
          query: buildSdpInputQuery({ row_count: pageSize, start_index: startIndex }),
          headers: { Accept: SDP_ACCEPT_HEADER },
          timeoutMs: perTimeout,
        });
      } catch {
        resp = null;
      }
      if (!resp?.ok || !resp.data) break;
      const rows = Array.isArray(resp.data[ep.key])
        ? resp.data[ep.key]
        : Array.isArray(resp.data.users)
        ? resp.data.users
        : Array.isArray(resp.data.requesters)
        ? resp.data.requesters
        : [];
      if (rows.length === 0) break;
      foundOnEndpoint = true;
      for (const row of rows) registerRow(row);
      const hasMore = Boolean(resp.data.list_info?.has_more_rows) || rows.length >= pageSize;
      if (!hasMore) break;
    }
    if (foundOnEndpoint) break;
  }

  if (byId.size > 0 || byEmail.size > 0 || byNameKey.size > 0) {
    requesterDeptDirectoryCache.set(connectorId, {
      expiresAt: Date.now() + 10 * 60_000,
      byId,
      byEmail,
      byNameKey,
    });
  }

  return { byId, byEmail, byNameKey };
}

export async function fetchSdpDepartmentInvolvementReport(params: {
  connectorId: string;
  dateField?: 'created' | 'lastResponse';
  dateRangePreset?: ManageEngineSdpDateRangePreset;
  dateFrom?: string;
  dateTo?: string;
  clientRangeStartMs?: number | null;
  clientRangeEndMs?: number | null;
  tzOffsetMinutes?: number;
  forceRefresh?: boolean;
}): Promise<SdpDepartmentInvolvementReportPayload> {
  const startedAt = Date.now();
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const dateRangePreset: ManageEngineSdpDateRangePreset = params.dateRangePreset || '30d';
  const dateField: 'created' | 'lastResponse' =
    params.dateField === 'lastResponse' ? 'lastResponse' : 'created';
  const { minDateMs, maxDateMs, presetDays } = resolveReportDateWindow({
    dateRangePreset,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    clientRangeStartMs: params.clientRangeStartMs,
    clientRangeEndMs: params.clientRangeEndMs,
  });

  const isDateBounded =
    dateRangePreset !== 'all' && (minDateMs !== null || maxDateMs !== null);
  const OVERALL_DEADLINE_MS = isDateBounded ? 55_000 : 35_000;
  const deadlineAt = startedAt + OVERALL_DEADLINE_MS;
  const maxScanTickets = isDateBounded ? 10_000 : 2500;

  if (params.forceRefresh) {
    for (const k of reportRawRequestsCache.keys()) {
      if (k.startsWith(`${connector.id}::`)) reportRawRequestsCache.delete(k);
    }
    requesterDeptDirectoryCache.delete(connector.id);
    connectorReportProbeCache.delete(connector.id);
  }

  const probeState = connectorReportProbeCache.get(connector.id) || {};
  const warnings: string[] = [];
  let rawRequests: any[] = [];
  let totalAvailableInSdp = 0;
  let truncated = false;

  const rawCacheKey = `${connector.id}::${dateField}::${dateRangePreset}::${minDateMs || 0}::${maxDateMs || 0}::${isDateBounded ? 'full' : maxScanTickets}`;
  const cachedRaw = !params.forceRefresh ? reportRawRequestsCache.get(rawCacheKey) : null;

  if (cachedRaw && cachedRaw.expiresAt > Date.now()) {
    rawRequests = cachedRaw.rawRequests;
    totalAvailableInSdp = cachedRaw.totalAvailableInSdp;
    truncated = cachedRaw.truncated;
    warnings.push(...cachedRaw.warnings);
  } else {
    const pageSize = 100;
    const maxPages = Math.ceil(maxScanTickets / pageSize);
    const seenIds = new Set<string>();
    type QueryMode = 'date_and' | 'date_between' | 'sorted' | 'minimal' | 'bare';

    const buildDateCriteria = (variant: 'date_and' | 'date_between'): any => {
      if (!isDateBounded || dateField !== 'created') return undefined;
      if (variant === 'date_between' && minDateMs !== null && maxDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'between',
          values: [String(minDateMs), String(maxDateMs)],
        };
      }
      if (minDateMs !== null && maxDateMs !== null) {
        return [
          {
            field: 'created_time',
            condition: 'greater_than',
            value: String(Math.max(0, minDateMs - 1)),
          },
          {
            field: 'created_time',
            condition: 'less_than',
            value: String(maxDateMs + 1),
            logical_operator: 'AND',
          },
        ];
      }
      if (minDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'greater_than',
          value: String(Math.max(0, minDateMs - 1)),
        };
      }
      if (maxDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'less_than',
          value: String(maxDateMs + 1),
        };
      }
      return undefined;
    };

    const runRequestsPage = async (mode: QueryMode, startIndex: number, timeoutMs: number) => {
      let query: Record<string, string> | undefined;
      if (mode === 'date_and' || mode === 'date_between') {
        const searchCriteria = buildDateCriteria(mode);
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
          sort_field: 'created_time',
          sort_order: 'desc',
          ...(searchCriteria ? { search_criteria: searchCriteria } : {}),
        });
      } else if (mode === 'sorted') {
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
          sort_field: 'created_time',
          sort_order: 'desc',
        });
      } else if (mode === 'minimal') {
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
        });
      }
      return invokeSdpApiPaced<any>(connector.id, {
        method: 'GET',
        relativePath: '/api/v3/requests',
        ...(query ? { query } : {}),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs,
      });
    };

    const shouldFallback = (resp: InvokeExternalApiResponse<any>): boolean => {
      if (!resp.ok) {
        return (
          resp.httpCode === 400 ||
          resp.httpCode === 404 ||
          resp.httpCode === 406 ||
          resp.httpCode === 412 ||
          resp.httpCode === 415
        );
      }
      const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
      return Boolean(errMsg && !/auth|token|unauthorized|permission/i.test(errMsg));
    };

    const candidateModes: QueryMode[] = [];
    if (isDateBounded && dateField === 'created' && probeState.dateCriteriaSupported !== 'unsupported') {
      if (probeState.dateCriteriaSupported === 'between' && minDateMs !== null && maxDateMs !== null) {
        candidateModes.push('date_between', 'date_and');
      } else {
        candidateModes.push('date_and');
        if (minDateMs !== null && maxDateMs !== null) {
          candidateModes.push('date_between');
        }
      }
    }
    candidateModes.push('sorted', 'minimal', 'bare');

    let activeQueryMode: QueryMode = candidateModes[0];
    let firstResp: InvokeExternalApiResponse<any> | null = null;
    try {
      for (const mode of candidateModes) {
        const resp = await runRequestsPage(mode, 1, mode.startsWith('date_') ? 11000 : 10000);
        firstResp = resp;
        activeQueryMode = mode;
        if (resp.ok && !extractSdpResponseError(resp.data, resp.httpCode, resp.rawText) && resp.data) {
          if (mode === 'date_and') probeState.dateCriteriaSupported = 'and_array';
          else if (mode === 'date_between') probeState.dateCriteriaSupported = 'between';
          break;
        }
        if (!shouldFallback(resp)) break;
        if (mode === 'date_between' || (mode === 'date_and' && (minDateMs === null || maxDateMs === null))) {
          probeState.dateCriteriaSupported = 'unsupported';
        }
      }
    } catch (err: any) {
      throw classifySdpConnectionError(err, connector.baseUrl);
    }

    const firstErr = firstResp
      ? extractSdpResponseError(firstResp.data, firstResp.httpCode, firstResp.rawText)
      : 'Empty response';
    if (!firstResp || !firstResp.ok || firstErr || !firstResp.data) {
      throw buildSdpResponseFailure(
        firstResp as InvokeExternalApiResponse<any>,
        connector.baseUrl,
        'Failed to load tickets for Department Involvement analytics',
        'خطای دریافت تیکت‌ها برای تحلیل درصد درگیری دپارتمان‌ها',
        connector.authType
      );
    }

    const firstList: any[] = Array.isArray(firstResp.data.requests)
      ? firstResp.data.requests
      : firstResp.data.request
      ? [firstResp.data.request]
      : [];
    const firstInfo = firstResp.data.list_info || {};
    totalAvailableInSdp = Number(firstInfo.total_count ?? firstList.length) || firstList.length;

    let oldestCreatedOnLastPage: number | null = null;
    for (const r of firstList) {
      const rid = String(r?.id ?? r?.workorderid ?? '').trim();
      if (!rid || seenIds.has(rid)) continue;
      seenIds.add(rid);
      rawRequests.push(r);
      const cMs = parseSdpTimestamp(r?.created_time).ms;
      if (cMs && (oldestCreatedOnLastPage === null || cMs < oldestCreatedOnLastPage)) {
        oldestCreatedOnLastPage = cMs;
      }
    }

    let hasMore =
      activeQueryMode !== 'bare' &&
      (Boolean(firstInfo.has_more_rows) || (firstList.length >= pageSize && rawRequests.length < maxScanTickets));

    const isSortedDescByCreated =
      activeQueryMode === 'sorted' || activeQueryMode === 'date_and' || activeQueryMode === 'date_between';

    if (
      isSortedDescByCreated &&
      dateField === 'created' &&
      minDateMs !== null &&
      oldestCreatedOnLastPage !== null &&
      oldestCreatedOnLastPage < minDateMs - 86_400_000
    ) {
      hasMore = false;
    }

    const SCAN_STOP_AT = startedAt + (isDateBounded ? 28_000 : 16_000);
    const PAGE_BATCH = 3;
    let nextPage = 2;

    while (nextPage <= maxPages && hasMore && rawRequests.length < maxScanTickets) {
      if (Date.now() > SCAN_STOP_AT || deadlineAt - Date.now() < 8000) {
        warnings.push(
          `Scanned ${rawRequests.length} tickets within budget (paused at page ${nextPage} to keep analytics responsive).`
        );
        truncated = true;
        break;
      }

      const batchPages: number[] = [];
      for (let b = 0; b < PAGE_BATCH && nextPage <= maxPages; b++, nextPage++) {
        batchPages.push(nextPage);
      }

      const batchResults = await Promise.all(
        batchPages.map(async (pg) => {
          const startIndex = (pg - 1) * pageSize + 1;
          try {
            const pResp = await runRequestsPage(activeQueryMode, startIndex, 7500);
            return { pg, pResp };
          } catch {
            return { pg, pResp: null };
          }
        })
      );

      let batchStopped = false;
      for (const { pResp } of batchResults) {
        if (!pResp || !pResp.ok || !Array.isArray(pResp.data?.requests)) {
          hasMore = false;
          batchStopped = true;
          break;
        }
        const rows = pResp.data.requests;
        let added = 0;
        let pageOldestCreated: number | null = null;
        for (const r of rows) {
          const rid = String(r?.id ?? r?.workorderid ?? '').trim();
          if (!rid || seenIds.has(rid)) continue;
          seenIds.add(rid);
          rawRequests.push(r);
          added++;
          const cMs = parseSdpTimestamp(r?.created_time).ms;
          if (cMs && (pageOldestCreated === null || cMs < pageOldestCreated)) {
            pageOldestCreated = cMs;
          }
          if (rawRequests.length >= maxScanTickets) break;
        }
        const pInfo = pResp.data.list_info || {};
        const pageHasMore = added > 0 && (Boolean(pInfo.has_more_rows) || rows.length >= pageSize);
        if (!pageHasMore) {
          hasMore = false;
          batchStopped = true;
          break;
        }
        if (
          isSortedDescByCreated &&
          dateField === 'created' &&
          minDateMs !== null &&
          pageOldestCreated !== null &&
          pageOldestCreated < minDateMs - 86_400_000
        ) {
          hasMore = false;
          batchStopped = true;
          break;
        }
      }
      if (batchStopped) break;
    }

    if (totalAvailableInSdp > rawRequests.length && hasMore) {
      truncated = true;
    }

    reportRawRequestsCache.set(rawCacheKey, {
      expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
      rawRequests,
      totalAvailableInSdp,
      truncated,
      warnings: [...warnings],
    });
  }

  // Load Technician catalog, SDP Requesters directory, and synced Assets DB in parallel for authentic department & tech identity resolution
  const [catalogs, reqDir, assetsDbOverview] = await Promise.all([
    fetchSdpCatalogsCached(connector.id, Math.min(deadlineAt, Date.now() + 4500)),
    fetchSdpRequesterDepartmentDirectory(connector.id, Math.min(deadlineAt, Date.now() + 7500)),
    getManageEngineAssetsOverviewFromDb({
      connectorId: connector.id,
    }).catch(() => null),
  ]);

  const assetsById = new Map<string, string>();
  const assetsByEmail = new Map<string, string>();
  const assetsByNameKey = new Map<string, string>();
  if (assetsDbOverview?.assets) {
    for (const ast of assetsDbOverview.assets) {
      const dept = String(ast.assignedUser?.department || ast.department || '').trim();
      if (!dept) continue;
      const uid = String(ast.assignedUser?.id || '').trim();
      const email = String(ast.assignedUser?.email || '').trim().toLowerCase();
      const uname = String(ast.assignedUser?.name || '').trim();
      if (uid && !assetsById.has(uid)) assetsById.set(uid, dept);
      if (email && email.includes('@') && !assetsByEmail.has(email)) assetsByEmail.set(email, dept);
      if (uname && uname !== '-') {
        const nk = normalizeTechIdentityKey(uname);
        if (nk && !assetsByNameKey.has(nk)) assetsByNameKey.set(nk, dept);
      }
    }
  }

  const rawById = new Map<string, any>();
  const normalizedAll: SdpTicketItem[] = [];
  const tagColorMap: Record<string, string> = {};

  for (const r of rawRequests) {
    const item = normalizeSdpTicket(r);
    if (!item.id) continue;
    rawById.set(item.id, r);
    normalizedAll.push(item);
    for (const tg of item.tags || []) {
      if (tg.color && !tagColorMap[tg.name.toLowerCase()]) {
        tagColorMap[tg.name.toLowerCase()] = tg.color;
      }
    }
  }

  const inRangeTickets = normalizedAll.filter((tk) => {
    if (minDateMs === null && maxDateMs === null) return true;
    const targetMs = dateField === 'lastResponse' ? tk.lastResponseAtMs : tk.createdAtMs;
    if (!targetMs) return false;
    if (minDateMs !== null && targetMs < minDateMs) return false;
    if (maxDateMs !== null && targetMs > maxDateMs) return false;
    return true;
  });

  // Resolve initial requester department + cached tags + resolution timestamp for every ticket
  type TicketWorking = {
    tk: SdpTicketItem;
    requesterKey: string;
    department: string;
    deptSource: 'ticketDirect' | 'requesterDirectory' | 'assetsDb' | 'ticketDetail' | 'unspecified';
    tags: string[];
    hasTagsData: boolean;
    resolvedAt: string | null;
    resolvedAtMs: number | null;
    resolvedDisplay: string;
  };

  const makeRequesterKey = (tk: SdpTicketItem): string => {
    const email = String(tk.requester.email || '').trim().toLowerCase();
    if (email && email.includes('@')) return `email:${email}`;
    const rid = String(tk.requester.id || '').trim();
    if (rid && /^\d+$/.test(rid)) return `id:${rid}`;
    const nk = normalizeTechIdentityKey(tk.requester.name);
    if (nk && nk !== '-') return `name:${nk}`;
    return `raw:${String(tk.requester.name || '-').toLowerCase()}`;
  };

  const lookupDeptInMap = (
    tk: SdpTicketItem,
    byId: Map<string, string>,
    byEmail: Map<string, string>,
    byNameKey: Map<string, string>
  ): string => {
    const rid = String(tk.requester.id || '').trim();
    if (rid && byId.has(rid)) return byId.get(rid)!;
    const email = String(tk.requester.email || '').trim().toLowerCase();
    if (email && byEmail.has(email)) return byEmail.get(email)!;
    const nk = normalizeTechIdentityKey(tk.requester.name);
    if (nk && byNameKey.has(nk)) return byNameKey.get(nk)!;
    return '';
  };

  const workingRows: TicketWorking[] = [];
  const prelimRequesterCounts = new Map<string, number>();

  for (const tk of inRangeTickets) {
    const rKey = makeRequesterKey(tk);
    prelimRequesterCounts.set(rKey, (prelimRequesterCounts.get(rKey) || 0) + 1);

    let dept = String(tk.requester.department || '').trim();
    let deptSource: TicketWorking['deptSource'] = dept ? 'ticketDirect' : 'unspecified';

    if (!dept) {
      const fromDir = lookupDeptInMap(tk, reqDir.byId, reqDir.byEmail, reqDir.byNameKey);
      if (fromDir) {
        dept = fromDir;
        deptSource = 'requesterDirectory';
      }
    }
    if (!dept) {
      const fromAst = lookupDeptInMap(tk, assetsById, assetsByEmail, assetsByNameKey);
      if (fromAst) {
        dept = fromAst;
        deptSource = 'assetsDb';
      }
    }

    const rawReq = rawById.get(tk.id);
    const cachedEnr = !params.forceRefresh
      ? reportTicketEnrichCache.get(`${connector.id}::${tk.id}`)
      : null;
    const inlineTags = (tk.tags || []).map((t) => t.name).filter(Boolean);
    const cachedTags =
      cachedEnr && cachedEnr.expiresAt > Date.now() && Array.isArray(cachedEnr.tags)
        ? cachedEnr.tags
        : [];
    const tags = Array.from(new Set([...inlineTags, ...cachedTags]));
    const hasTagsData =
      tags.length > 0 ||
      Boolean(cachedEnr && cachedEnr.expiresAt > Date.now() && cachedEnr.hasTagsApiData) ||
      Boolean(rawReq && ('tags' in rawReq || 'request_tags' in rawReq));

    const rawResolvedTs = parseSdpTimestamp(
      rawReq?.resolved_time ?? rawReq?.completed_time ?? rawReq?.closed_time
    );
    let resolvedAt: string | null = rawResolvedTs.iso;
    let resolvedAtMs: number | null = rawResolvedTs.ms;
    let resolvedDisplay: string = rawResolvedTs.display;
    if (!resolvedAtMs && cachedEnr && cachedEnr.expiresAt > Date.now() && cachedEnr.resolvedAtMs) {
      resolvedAtMs = cachedEnr.resolvedAtMs;
      resolvedAt = new Date(resolvedAtMs).toISOString();
      if (!resolvedDisplay) {
        resolvedDisplay = resolvedAt.slice(0, 16).replace('T', ' ');
      }
    }

    workingRows.push({
      tk,
      requesterKey: rKey,
      department: dept || UNSPECIFIED_DEPT_TOKEN,
      deptSource,
      tags,
      hasTagsData,
      resolvedAt,
      resolvedAtMs,
      resolvedDisplay,
    });
  }

  // Prioritize lightweight enrichment ONLY for tickets missing tags, department, or closed resolution time:
  // Top 25 Requesters first (ensuring 100% accurate tags for Top-N Requesters), then resolved tickets
  const topRequesterKeySet = new Set(
    Array.from(prelimRequesterCounts.entries())
      .filter(([rk]) => rk !== 'name:-' && rk !== 'raw:-')
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25)
      .map(([rk]) => rk)
  );

  const enrichQueue = workingRows
    .filter(
      (w) =>
        !w.hasTagsData ||
        w.deptSource === 'unspecified' ||
        (w.tk.status.isClosed && !w.resolvedAtMs && !w.resolvedDisplay)
    )
    .sort((a, b) => {
      const aTop = topRequesterKeySet.has(a.requesterKey) ? 1 : 0;
      const bTop = topRequesterKeySet.has(b.requesterKey) ? 1 : 0;
      if (bTop !== aTop) return bTop - aTop;
      const aRes = a.tk.status.isClosed ? 1 : 0;
      const bRes = b.tk.status.isClosed ? 1 : 0;
      return bRes - aRes;
    })
    .slice(0, 380);

  const ENRICH_DEADLINE = deadlineAt - 2000;
  let consecutiveTagsUnsupported = 0;

  if (enrichQueue.length > 0 && Date.now() < ENRICH_DEADLINE - 1200) {
    const CONCURRENCY = 8;
    let cursor = 0;

    const enrichWorker = async () => {
      while (cursor < enrichQueue.length && Date.now() < ENRICH_DEADLINE) {
        const w = enrichQueue[cursor++];
        if (!w) break;
        const tk = w.tk;
        const encodedId = encodeURIComponent(tk.id);
        const rawReq = rawById.get(tk.id);
        const missingTagsKey =
          !w.hasTagsData && (!rawReq || (!('tags' in rawReq) && !('request_tags' in rawReq)));
        const missingResolvedTs = w.tk.status.isClosed && !w.resolvedAtMs && !w.resolvedDisplay;

        try {
          if (missingTagsKey || w.deptSource === 'unspecified' || missingResolvedTs) {
            const detResp = await invokeExternalApiConnector<any>(connector.id, {
              method: 'GET',
              relativePath: `/api/v3/requests/${encodedId}`,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: Math.min(3500, Math.max(1200, ENRICH_DEADLINE - Date.now())),
            }).catch(() => null);

            if (detResp?.ok && detResp.data?.request) {
              const rawDet = detResp.data.request;
              if ('tags' in rawDet || 'request_tags' in rawDet) {
                w.hasTagsData = true;
              }
              const detTagObjs = extractSdpTicketTags(rawDet);
              for (const tg of detTagObjs) {
                if (tg.color && !tagColorMap[tg.name.toLowerCase()]) {
                  tagColorMap[tg.name.toLowerCase()] = tg.color;
                }
              }
              if (detTagObjs.length > 0) {
                w.tags = Array.from(new Set([...w.tags, ...detTagObjs.map((t) => t.name)]));
                w.hasTagsData = true;
              }

              if (w.deptSource === 'unspecified') {
                const detDept =
                  extractSdpNamedValue(rawDet?.requester?.department) ||
                  extractSdpNamedValue(rawDet?.requester?.dept) ||
                  extractSdpNamedValue(rawDet?.department);
                if (detDept) {
                  w.department = detDept;
                  w.deptSource = 'ticketDetail';
                }
              }

              if (missingResolvedTs) {
                const detResTs = parseSdpTimestamp(
                  rawDet?.resolved_time ?? rawDet?.completed_time ?? rawDet?.closed_time
                );
                if (detResTs.ms || detResTs.display) {
                  w.resolvedAt = detResTs.iso;
                  w.resolvedAtMs = detResTs.ms;
                  w.resolvedDisplay = detResTs.display;
                }
              }
            }
          }

          if (
            !w.hasTagsData &&
            probeState.tagsSubSupported !== false &&
            Date.now() < ENRICH_DEADLINE - 800
          ) {
            const tResp = await invokeExternalApiConnector<any>(connector.id, {
              method: 'GET',
              relativePath: `/api/v3/requests/${encodedId}/tags`,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: Math.min(2500, Math.max(1100, ENRICH_DEADLINE - Date.now())),
            }).catch(() => null);
            if (tResp?.ok && tResp.data && !extractSdpResponseError(tResp.data, tResp.httpCode, tResp.rawText)) {
              probeState.tagsSubSupported = true;
              consecutiveTagsUnsupported = 0;
              w.hasTagsData = true;
              const extracted = extractSdpTicketTags(tResp.data);
              for (const tg of extracted) {
                if (tg.color && !tagColorMap[tg.name.toLowerCase()]) {
                  tagColorMap[tg.name.toLowerCase()] = tg.color;
                }
              }
              if (extracted.length > 0) {
                w.tags = Array.from(new Set([...w.tags, ...extracted.map((t) => t.name)]));
              }
            } else if (tResp && (tResp.httpCode === 404 || tResp.httpCode === 405 || tResp.httpCode === 400)) {
              consecutiveTagsUnsupported++;
              if (consecutiveTagsUnsupported >= 3 && probeState.tagsSubSupported !== true) {
                probeState.tagsSubSupported = false;
              }
            }
          }

          if (w.hasTagsData || w.tags.length > 0) {
            const cacheKey = `${connector.id}::${tk.id}`;
            const existingEnr = reportTicketEnrichCache.get(cacheKey);
            if (existingEnr) {
              existingEnr.tags = w.tags;
              existingEnr.hasTagsApiData = true;
            }
          }
        } catch {
          // Non-fatal per-ticket lookup
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, enrichQueue.length) }, () => enrichWorker())
    );
  }

  connectorReportProbeCache.set(connector.id, probeState);

  const deptResolutionSources = {
    ticketDirect: 0,
    requesterDirectory: 0,
    assetsDb: 0,
    ticketDetail: 0,
    unspecified: 0,
  };

  // Pre-seed catalog technicians for canonical identity merging
  const techIdToKey = new Map<string, string>();
  const techEmailToKey = new Map<string, string>();
  const techEmailLookup = new Map<string, string>();

  const registerTechAliases = (key: string, id: string, email: string) => {
    const cleanId = String(id || '').trim();
    if (cleanId && cleanId !== '__unassigned__' && /^\d+$/.test(cleanId)) {
      techIdToKey.set(cleanId, key);
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanEmail && cleanEmail.includes('@')) {
      techEmailToKey.set(cleanEmail, key);
    }
  };

  for (const rt of catalogs.techs || []) {
    const tName = String(rt?.name || '').trim();
    const tId = String(rt?.id || tName).trim();
    const tEmail = String(rt?.email_id || '').trim();
    if (!tName || /^(unassigned|none|-|null)$/i.test(tName)) continue;
    const k = normalizeTechIdentityKey(tName);
    if (!k) continue;
    registerTechAliases(k, tId, tEmail);
    if (tEmail) {
      techEmailLookup.set(k, tEmail);
      techEmailLookup.set(tId, tEmail);
    }
  }

  const resolveCanonicalTechKey = (
    name: string,
    id?: string,
    email?: string,
    isUnassigned?: boolean
  ): string => {
    if (isUnassigned) return '__unassigned__';
    const cleanId = String(id || '').trim();
    if (cleanId && techIdToKey.has(cleanId)) return techIdToKey.get(cleanId)!;
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanEmail && techEmailToKey.has(cleanEmail)) return techEmailToKey.get(cleanEmail)!;
    return normalizeTechIdentityKey(name) || String(name || '').toLowerCase();
  };

  type TechDeptAgg = {
    resolvedCount: number;
    assignedTotalCount: number;
    isUnspecified: boolean;
    department: string;
    ticketIds: string[];
  };

  type TechMasterAgg = {
    technicianId: string;
    technicianName: string;
    email: string;
    isUnassigned: boolean;
    totalAssignedCount: number;
    totalResolvedCount: number;
    totalActiveCount: number;
    deptMap: Map<string, TechDeptAgg>;
    resolvedTicketIds: string[];
  };

  const techMap = new Map<string, TechMasterAgg>();
  const ensureTech = (
    key: string,
    name: string,
    id: string,
    email: string,
    isUnassigned: boolean
  ): TechMasterAgg => {
    let entry = techMap.get(key);
    if (!entry) {
      entry = {
        technicianId: id,
        technicianName: name,
        email: email || techEmailLookup.get(key) || techEmailLookup.get(id) || '',
        isUnassigned,
        totalAssignedCount: 0,
        totalResolvedCount: 0,
        totalActiveCount: 0,
        deptMap: new Map<string, TechDeptAgg>(),
        resolvedTicketIds: [],
      };
      techMap.set(key, entry);
      if (!isUnassigned) registerTechAliases(key, id, entry.email);
    }
    return entry;
  };

  for (const rt of catalogs.techs || []) {
    const tName = String(rt?.name || '').trim();
    const tId = String(rt?.id || tName).trim();
    const tEmail = String(rt?.email_id || '').trim();
    if (!tName || /^(unassigned|none|-|null)$/i.test(tName)) continue;
    const k = normalizeTechIdentityKey(tName);
    if (k) ensureTech(k, tName, tId, tEmail, false);
  }

  type DeptVolAgg = {
    department: string;
    isUnspecified: boolean;
    totalSubmittedCount: number;
    resolvedCount: number;
    activeCount: number;
    requesters: Set<string>;
    techResolvedMap: Map<string, { name: string; count: number }>;
    tagCounts: Map<string, { tagName: string; count: number }>;
    categoryCounts: Map<string, { category: string; count: number }>;
    sampleTicketIds: string[];
  };

  type ReqAgg = {
    requesterKey: string;
    requesterId: string;
    requesterName: string;
    email: string;
    department: string;
    isUnspecifiedDept: boolean;
    totalSubmittedCount: number;
    resolvedCount: number;
    activeCount: number;
    tagCounts: Map<string, { tagName: string; count: number }>;
    categoryCounts: Map<string, { category: string; count: number }>;
    sampleTicketIds: string[];
  };

  type TagMasterAgg = {
    tagName: string;
    color?: string;
    ticketIdsSet: Set<string>;
    resolvedCount: number;
    deptCounts: Map<string, { department: string; count: number }>;
    reqCounts: Map<string, { name: string; department: string; count: number }>;
    techCounts: Map<string, { name: string; count: number }>;
    sampleTicketIds: string[];
  };

  const deptVolMap = new Map<string, DeptVolAgg>();
  const reqAggMap = new Map<string, ReqAgg>();
  const tagAggMap = new Map<string, TagMasterAgg>();
  const compactTickets: SdpDeptInvolvementTicketCompact[] = [];

  let resolvedCountTotal = 0;
  let taggedTicketsCount = 0;

  for (const w of workingRows) {
    const { tk, requesterKey, department, deptSource, tags } = w;
    deptResolutionSources[deptSource]++;
    const isUnspecifiedDept = department === UNSPECIFIED_DEPT_TOKEN;
    const deptKey = department.toLowerCase();

    if (tk.status.isClosed) resolvedCountTotal++;
    if (tags.length > 0) taggedTicketsCount++;

    const techKey = resolveCanonicalTechKey(
      tk.technician.name,
      tk.technician.id,
      tk.technician.email,
      tk.technician.isUnassigned
    );
    const tAgg = ensureTech(
      techKey,
      tk.technician.name,
      tk.technician.id,
      tk.technician.email || '',
      tk.technician.isUnassigned
    );
    tAgg.totalAssignedCount++;
    if (tk.status.isClosed) {
      tAgg.totalResolvedCount++;
      if (tAgg.resolvedTicketIds.length < 40) tAgg.resolvedTicketIds.push(tk.displayId);
    } else {
      tAgg.totalActiveCount++;
    }

    let td = tAgg.deptMap.get(deptKey);
    if (!td) {
      td = {
        department,
        isUnspecified: isUnspecifiedDept,
        resolvedCount: 0,
        assignedTotalCount: 0,
        ticketIds: [],
      };
      tAgg.deptMap.set(deptKey, td);
    }
    td.assignedTotalCount++;
    if (tk.status.isClosed) {
      td.resolvedCount++;
      if (td.ticketIds.length < 30) td.ticketIds.push(tk.displayId);
    }

    // Department volume aggregation
    let dVol = deptVolMap.get(deptKey);
    if (!dVol) {
      dVol = {
        department,
        isUnspecified: isUnspecifiedDept,
        totalSubmittedCount: 0,
        resolvedCount: 0,
        activeCount: 0,
        requesters: new Set<string>(),
        techResolvedMap: new Map(),
        tagCounts: new Map(),
        categoryCounts: new Map(),
        sampleTicketIds: [],
      };
      deptVolMap.set(deptKey, dVol);
    }
    dVol.totalSubmittedCount++;
    if (tk.status.isClosed) {
      dVol.resolvedCount++;
      if (!tk.technician.isUnassigned) {
        const curTech = dVol.techResolvedMap.get(techKey);
        if (curTech) curTech.count++;
        else dVol.techResolvedMap.set(techKey, { name: tAgg.technicianName, count: 1 });
      }
    } else {
      dVol.activeCount++;
    }
    if (requesterKey !== 'name:-' && requesterKey !== 'raw:-') {
      dVol.requesters.add(requesterKey);
    }
    if (dVol.sampleTicketIds.length < 24) dVol.sampleTicketIds.push(tk.displayId);
    if (tk.category) {
      const ck = tk.category.toLowerCase();
      const prevCat = dVol.categoryCounts.get(ck);
      if (prevCat) prevCat.count++;
      else dVol.categoryCounts.set(ck, { category: tk.category, count: 1 });
    }

    // Requester aggregation
    let rAgg = reqAggMap.get(requesterKey);
    if (!rAgg) {
      rAgg = {
        requesterKey,
        requesterId: tk.requester.id,
        requesterName: tk.requester.name,
        email: tk.requester.email || '',
        department,
        isUnspecifiedDept,
        totalSubmittedCount: 0,
        resolvedCount: 0,
        activeCount: 0,
        tagCounts: new Map(),
        categoryCounts: new Map(),
        sampleTicketIds: [],
      };
      reqAggMap.set(requesterKey, rAgg);
    } else if (rAgg.isUnspecifiedDept && !isUnspecifiedDept) {
      rAgg.department = department;
      rAgg.isUnspecifiedDept = false;
    }
    rAgg.totalSubmittedCount++;
    if (tk.status.isClosed) rAgg.resolvedCount++;
    else rAgg.activeCount++;
    if (rAgg.sampleTicketIds.length < 20) rAgg.sampleTicketIds.push(tk.displayId);
    if (tk.category) {
      const ck = tk.category.toLowerCase();
      const prevCat = rAgg.categoryCounts.get(ck);
      if (prevCat) prevCat.count++;
      else rAgg.categoryCounts.set(ck, { category: tk.category, count: 1 });
    }

    // Access Follow-Up Tags aggregation
    const seenTags = new Set<string>();
    for (const rawTag of tags) {
      const cleanTag = String(rawTag || '').trim();
      if (!cleanTag) continue;
      const tgKey = cleanTag.toLowerCase();
      if (seenTags.has(tgKey)) continue;
      seenTags.add(tgKey);

      const prevDTag = dVol.tagCounts.get(tgKey);
      if (prevDTag) prevDTag.count++;
      else dVol.tagCounts.set(tgKey, { tagName: cleanTag, count: 1 });

      const prevRTag = rAgg.tagCounts.get(tgKey);
      if (prevRTag) prevRTag.count++;
      else rAgg.tagCounts.set(tgKey, { tagName: cleanTag, count: 1 });

      let mTag = tagAggMap.get(tgKey);
      if (!mTag) {
        mTag = {
          tagName: cleanTag,
          color: tagColorMap[tgKey],
          ticketIdsSet: new Set<string>(),
          resolvedCount: 0,
          deptCounts: new Map(),
          reqCounts: new Map(),
          techCounts: new Map(),
          sampleTicketIds: [],
        };
        tagAggMap.set(tgKey, mTag);
      }
      if (!mTag.ticketIdsSet.has(tk.id)) {
        mTag.ticketIdsSet.add(tk.id);
        if (tk.status.isClosed) mTag.resolvedCount++;
        if (mTag.sampleTicketIds.length < 30) mTag.sampleTicketIds.push(tk.displayId);

        const md = mTag.deptCounts.get(deptKey);
        if (md) md.count++;
        else mTag.deptCounts.set(deptKey, { department, count: 1 });

        const mr = mTag.reqCounts.get(requesterKey);
        if (mr) mr.count++;
        else mTag.reqCounts.set(requesterKey, { name: tk.requester.name, department, count: 1 });

        if (!tk.technician.isUnassigned) {
          const mt = mTag.techCounts.get(techKey);
          if (mt) mt.count++;
          else mTag.techCounts.set(techKey, { name: tAgg.technicianName, count: 1 });
        }
      }
    }

    compactTickets.push({
      id: tk.id,
      displayId: tk.displayId,
      subject: tk.subject,
      technicianId: tAgg.technicianId,
      technicianName: tAgg.technicianName,
      isUnassigned: tAgg.isUnassigned,
      requesterKey,
      requesterName: tk.requester.name,
      requesterEmail: tk.requester.email || '',
      department,
      isUnspecifiedDept,
      isClosed: tk.status.isClosed,
      statusName: tk.status.name,
      category: tk.category || '',
      tags,
      createdAt: tk.createdAt,
      createdAtMs: tk.createdAtMs,
      createdDisplay: tk.createdDisplay,
      resolvedAt: w.resolvedAt,
      resolvedAtMs: w.resolvedAtMs,
      resolvedDisplay: w.resolvedDisplay,
    });
  }

  const technicians: SdpDeptInvolvementTechRow[] = Array.from(techMap.values())
    .map((agg) => {
      const departmentBreakdown: SdpDeptBreakdownCount[] = Array.from(agg.deptMap.values())
        .map((d) => ({
          department: d.department,
          isUnspecified: d.isUnspecified,
          resolvedCount: d.resolvedCount,
          resolvedPct: pct(d.resolvedCount, agg.totalResolvedCount),
          assignedTotalCount: d.assignedTotalCount,
          ticketIds: d.ticketIds,
        }))
        .sort(
          (a, b) =>
            b.resolvedCount - a.resolvedCount ||
            b.assignedTotalCount - a.assignedTotalCount ||
            a.department.localeCompare(b.department)
        );
      return {
        technicianId: agg.technicianId,
        technicianName: agg.technicianName,
        email: agg.email,
        isUnassigned: agg.isUnassigned,
        totalAssignedCount: agg.totalAssignedCount,
        totalResolvedCount: agg.totalResolvedCount,
        totalActiveCount: agg.totalActiveCount,
        departmentBreakdown,
        resolvedTicketIds: agg.resolvedTicketIds,
      };
    })
    .sort((a, b) => {
      if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
      if (b.totalResolvedCount !== a.totalResolvedCount) {
        return b.totalResolvedCount - a.totalResolvedCount;
      }
      return b.totalAssignedCount - a.totalAssignedCount;
    });

  const departmentVolumes: SdpDeptVolumeRow[] = Array.from(deptVolMap.values())
    .map((d) => ({
      department: d.department,
      isUnspecified: d.isUnspecified,
      totalSubmittedCount: d.totalSubmittedCount,
      sharePct: pct(d.totalSubmittedCount, workingRows.length),
      resolvedCount: d.resolvedCount,
      activeCount: d.activeCount,
      uniqueRequestersCount: d.requesters.size,
      topTechnicians: Array.from(d.techResolvedMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 4)
        .map((x) => ({
          technicianName: x.name,
          resolvedCount: x.count,
          sharePct: pct(x.count, d.resolvedCount),
        })),
      topTags: Array.from(d.tagCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)
        .map((x) => ({
          tagName: x.tagName,
          ...(tagColorMap[x.tagName.toLowerCase()]
            ? { color: tagColorMap[x.tagName.toLowerCase()] }
            : {}),
          count: x.count,
          sharePct: pct(x.count, d.totalSubmittedCount),
        })),
      topCategories: Array.from(d.categoryCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 3),
      sampleTicketIds: d.sampleTicketIds,
    }))
    .sort((a, b) => {
      if (a.isUnspecified !== b.isUnspecified) return a.isUnspecified ? 1 : -1;
      if (b.totalSubmittedCount !== a.totalSubmittedCount) {
        return b.totalSubmittedCount - a.totalSubmittedCount;
      }
      return a.department.localeCompare(b.department);
    });

  const departments = departmentVolumes.map((d) => ({
    name: d.department,
    isUnspecified: d.isUnspecified,
    totalCount: d.totalSubmittedCount,
    resolvedCount: d.resolvedCount,
  }));

  const topRequestersAll: SdpTopRequesterRow[] = Array.from(reqAggMap.values())
    .filter((r) => r.requesterName && r.requesterName !== '-')
    .sort(
      (a, b) =>
        b.totalSubmittedCount - a.totalSubmittedCount ||
        b.resolvedCount - a.resolvedCount ||
        a.requesterName.localeCompare(b.requesterName)
    )
    .slice(0, 500)
    .map((r) => {
      const sortedTags = Array.from(r.tagCounts.values())
        .sort((a, b) => b.count - a.count || a.tagName.localeCompare(b.tagName))
        .slice(0, 5)
        .map((t) => ({
          tagName: t.tagName,
          ...(tagColorMap[t.tagName.toLowerCase()]
            ? { color: tagColorMap[t.tagName.toLowerCase()] }
            : {}),
          count: t.count,
          sharePct: pct(t.count, r.totalSubmittedCount),
        }));
      const topCat =
        Array.from(r.categoryCounts.values()).sort((a, b) => b.count - a.count)[0]?.category || '';
      return {
        requesterKey: r.requesterKey,
        requesterId: r.requesterId,
        requesterName: r.requesterName,
        email: r.email,
        department: r.department,
        isUnspecifiedDept: r.isUnspecifiedDept,
        totalSubmittedCount: r.totalSubmittedCount,
        shareOfAllPct: pct(r.totalSubmittedCount, workingRows.length),
        resolvedCount: r.resolvedCount,
        activeCount: r.activeCount,
        topProblemTag: sortedTags[0] || null,
        topTags: sortedTags,
        topCategory: topCat,
        sampleTicketIds: r.sampleTicketIds,
      };
    });

  const accessIssueTags: SdpAccessIssueTagRow[] = Array.from(tagAggMap.values())
    .map((tg) => ({
      tagName: tg.tagName,
      ...(tg.color ? { color: tg.color } : {}),
      totalCount: tg.ticketIdsSet.size,
      shareOfAllTicketsPct: pct(tg.ticketIdsSet.size, workingRows.length),
      shareOfTaggedTicketsPct: pct(tg.ticketIdsSet.size, taggedTicketsCount),
      resolvedCount: tg.resolvedCount,
      topDepartments: Array.from(tg.deptCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 4),
      topRequesters: Array.from(tg.reqCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 4)
        .map((x) => ({ requesterName: x.name, department: x.department, count: x.count })),
      topTechnicians: Array.from(tg.techCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 4)
        .map((x) => ({ technicianName: x.name, count: x.count })),
      sampleTicketIds: tg.sampleTicketIds,
    }))
    .sort((a, b) => b.totalCount - a.totalCount || a.tagName.localeCompare(b.tagName));

  let observedMinMs: number | null = minDateMs;
  let observedMaxMs: number | null = maxDateMs;
  for (const w of workingRows) {
    const ts = w.tk.createdAtMs;
    if (!ts) continue;
    if (observedMinMs === null || ts < observedMinMs) observedMinMs = ts;
    if (observedMaxMs === null || ts > observedMaxMs) observedMaxMs = ts;
  }
  const effectiveEndMs = observedMaxMs ?? Date.now();
  const effectiveStartMs = observedMinMs ?? effectiveEndMs;
  const rangeDays =
    presetDays ??
    Math.max(1, Math.ceil(Math.max(1, effectiveEndMs - effectiveStartMs) / 86_400_000));

  const departmentsResolvedCount =
    workingRows.length - deptResolutionSources.unspecified;

  return {
    connector: {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      baseUrl: connector.baseUrl,
    },
    generatedAt: new Date().toISOString(),
    latencyMs: Math.max(1, Date.now() - startedAt),
    dateRangePreset,
    dateField,
    rangeStartIso: minDateMs ? new Date(minDateMs).toISOString() : null,
    rangeEndIso: maxDateMs ? new Date(maxDateMs).toISOString() : null,
    rangeDays,
    totalAvailableInSdp,
    scannedCount: normalizedAll.length,
    inRangeCount: workingRows.length,
    resolvedCount: resolvedCountTotal,
    truncated,
    departmentsResolvedCount,
    departmentResolutionSources: deptResolutionSources,
    taggedTicketsCount,
    taggedTicketsPct: pct(taggedTicketsCount, workingRows.length),
    departments,
    technicians,
    departmentVolumes,
    topRequestersAll,
    accessIssueTags,
    tagColors: tagColorMap,
    tickets: compactTickets,
    warnings,
  };
}

const requesterFullDirectoryCache = new Map<
  string,
  { expiresAt: number; users: SdpUserDirectoryEntry[] }
>();

export async function fetchSdpRequesterDirectory(params: {
  connectorId: string;
  query?: string;
  forceRefresh?: boolean;
}): Promise<SdpUserDirectoryEntry[]> {
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const now = Date.now();
  let allUsers: SdpUserDirectoryEntry[] = [];
  const cached = requesterFullDirectoryCache.get(connector.id);
  if (!params.forceRefresh && cached && cached.expiresAt > now) {
    allUsers = cached.users;
  } else {
    const deadlineAt = now + 14_000;
    const byKey = new Map<string, SdpUserDirectoryEntry>();
    const registerUser = (raw: any) => {
      if (!raw || typeof raw !== 'object') return;
      const name = String(
        raw.name ?? raw.display_name ?? [raw.first_name, raw.last_name].filter(Boolean).join(' ') ?? ''
      ).trim();
      const email = String(raw.email_id ?? raw.email ?? '').trim();
      const id = String(raw.id ?? raw.user_id ?? '').trim();
      const loginName = String(raw.login_name ?? raw.user_name ?? '').trim();
      if (!name && !email && !id) return;
      const department =
        extractSdpNamedValue(raw.department) ||
        extractSdpNamedValue(raw.dept) ||
        extractSdpNamedValue(raw.department_name) ||
        '';
      const jobTitle = String(raw.job_title ?? raw.jobtitle ?? '').trim();
      const phone = String(raw.phone ?? raw.mobile ?? '').trim();
      const site = extractSdpNamedValue(raw.site);
      const dedupeKey =
        (id ? `id:${id}` : '') ||
        (email ? `email:${email.toLowerCase()}` : '') ||
        `name:${normalizeTechIdentityKey(name)}`;

      const existing = byKey.get(dedupeKey);
      if (existing) {
        if (!existing.department && department) existing.department = department;
        if (!existing.email && email) existing.email = email;
        if (!existing.jobTitle && jobTitle) existing.jobTitle = jobTitle;
        if (!existing.phone && phone) existing.phone = phone;
        if (!existing.site && site) existing.site = site;
        if (!existing.loginName && loginName) existing.loginName = loginName;
      } else {
        byKey.set(dedupeKey, {
          id,
          name: name || email || id,
          email,
          department,
          ...(jobTitle ? { jobTitle } : {}),
          ...(phone ? { phone } : {}),
          ...(site ? { site } : {}),
          ...(loginName ? { loginName } : {}),
        });
      }
    };

    const endpoints: Array<{ path: string; key: string }> = [
      { path: '/api/v3/requesters', key: 'users' },
      { path: '/api/v3/requesters', key: 'requesters' },
      { path: '/api/v3/users', key: 'users' },
    ];
    const pageSize = 500;
    for (const ep of endpoints) {
      if (deadlineAt - Date.now() < 2000) break;
      let hit = false;
      for (let pg = 0; pg < 6; pg++) {
        if (deadlineAt - Date.now() < 1500) break;
        const startIndex = pg * pageSize + 1;
        const resp = await invokeExternalApiConnector<any>(connector.id, {
          method: 'GET',
          relativePath: ep.path,
          query: buildSdpInputQuery({ row_count: pageSize, start_index: startIndex }),
          headers: { Accept: SDP_ACCEPT_HEADER },
          timeoutMs: Math.min(4500, Math.max(1500, deadlineAt - Date.now() - 300)),
        }).catch(() => null);
        if (!resp?.ok || !resp.data) break;
        const rows = Array.isArray(resp.data[ep.key])
          ? resp.data[ep.key]
          : Array.isArray(resp.data.users)
          ? resp.data.users
          : Array.isArray(resp.data.requesters)
          ? resp.data.requesters
          : [];
        if (rows.length === 0) break;
        hit = true;
        for (const r of rows) registerUser(r);
        const hasMore = Boolean(resp.data.list_info?.has_more_rows) || rows.length >= pageSize;
        if (!hasMore) break;
      }
      if (hit) break;
    }

    // Supplement with synced DB Assets custody users if missing from requester listing
    const assetsDb = await getManageEngineAssetsOverviewFromDb({ connectorId: connector.id }).catch(
      () => null
    );
    if (assetsDb?.assets) {
      for (const ast of assetsDb.assets) {
        const uName = String(ast.assignedUser?.name || '').trim();
        if (!uName || uName === '-') continue;
        const uid = String(ast.assignedUser?.id || '').trim();
        const email = String(ast.assignedUser?.email || '').trim();
        const dept = String(ast.assignedUser?.department || ast.department || '').trim();
        const kEmail = email ? `email:${email.toLowerCase()}` : '';
        const kId = uid ? `id:${uid}` : '';
        const already = Array.from(byKey.values()).find(
          (u) =>
            (uid && u.id === uid) ||
            (email && u.email.toLowerCase() === email.toLowerCase()) ||
            normalizeTechIdentityKey(u.name) === normalizeTechIdentityKey(uName)
        );
        if (already) {
          if (!already.department && dept) already.department = dept;
          if (!already.email && email) already.email = email;
        } else {
          byKey.set(kId || kEmail || `ast:${normalizeTechIdentityKey(uName)}`, {
            id: uid,
            name: uName,
            email,
            department: dept,
          });
        }
      }
    }

    allUsers = Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));
    if (allUsers.length > 0) {
      requesterFullDirectoryCache.set(connector.id, {
        expiresAt: Date.now() + 10 * 60_000,
        users: allUsers,
      });
    }
  }

  const q = String(params.query || '').trim().toLowerCase();
  if (!q) return allUsers.slice(0, 1500);
  return allUsers
    .filter((u) => {
      const hay = `${u.name} ${u.email} ${u.department} ${u.loginName || ''} ${u.jobTitle || ''}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 200);
}

export async function fetchSdpUserTicketHistory(params: {
  connectorId: string;
  userQuery: string;
  requesterId?: string;
  requesterEmail?: string;
  requesterName?: string;
  dateRangePreset?: ManageEngineSdpDateRangePreset;
  clientRangeStartMs?: number | null;
  clientRangeEndMs?: number | null;
  forceRefresh?: boolean;
}): Promise<SdpUserTicketHistoryPayload> {
  const startedAt = Date.now();
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const cleanQuery = String(params.userQuery || params.requesterName || params.requesterEmail || '').trim();
  if (!cleanQuery && !params.requesterId) {
    throw new SdpApiServiceError(
      'Please enter a user name or email to search their tickets.',
      400,
      'لطفاً نام یا ایمیل کاربر را برای جستجوی تیکت‌ها وارد کنید.'
    );
  }

  const effectivePreset: ManageEngineSdpDateRangePreset = params.dateRangePreset || 'all';
  const dateWin =
    effectivePreset === 'all'
      ? { minDateMs: null, maxDateMs: null, presetDays: null }
      : resolveReportDateWindow({
          dateRangePreset: effectivePreset,
          clientRangeStartMs: params.clientRangeStartMs,
          clientRangeEndMs: params.clientRangeEndMs,
        });

  const OVERALL_DEADLINE_MS = 55_000;
  const deadlineAt = startedAt + OVERALL_DEADLINE_MS;
  const warnings: string[] = [];

  // Step 1: Resolve matching user directory entries + assigned assets in parallel
  const [directoryUsers, assetsDb] = await Promise.all([
    fetchSdpRequesterDirectory({
      connectorId: connector.id,
      forceRefresh: Boolean(params.forceRefresh),
    }).catch(() => [] as SdpUserDirectoryEntry[]),
    getManageEngineAssetsOverviewFromDb({ connectorId: connector.id }).catch(() => null),
  ]);

  const queryLower = cleanQuery.toLowerCase();
  const queryNorm = normalizeTechIdentityKey(cleanQuery);
  const targetId = String(params.requesterId || '').trim();
  const targetEmail = String(params.requesterEmail || '').trim().toLowerCase();
  const targetName = String(params.requesterName || '').trim();
  const targetNameNorm = normalizeTechIdentityKey(targetName);

  const matchedUsers = directoryUsers.filter((u) => {
    if (targetId && u.id === targetId) return true;
    if (targetEmail && u.email.toLowerCase() === targetEmail) return true;
    if (targetNameNorm && normalizeTechIdentityKey(u.name) === targetNameNorm) return true;
    if (queryLower) {
      const hay = `${u.name} ${u.email} ${u.loginName || ''}`.toLowerCase();
      if (hay.includes(queryLower)) return true;
      if (queryNorm && normalizeTechIdentityKey(u.name).includes(queryNorm)) return true;
    }
    return false;
  });

  // Choose primary selectedUser profile (exact match preferred)
  const selectedUser: SdpUserDirectoryEntry | null =
    matchedUsers.find(
      (u) =>
        (targetId && u.id === targetId) ||
        (targetEmail && u.email.toLowerCase() === targetEmail) ||
        (targetNameNorm && normalizeTechIdentityKey(u.name) === targetNameNorm) ||
        (queryNorm && normalizeTechIdentityKey(u.name) === queryNorm)
    ) ||
    (matchedUsers.length === 1 ? matchedUsers[0] : matchedUsers[0] || null);

  // Build strict ticket-matching predicate against target identity or search query
  const effectiveNameNorm = selectedUser
    ? normalizeTechIdentityKey(selectedUser.name)
    : targetNameNorm || queryNorm;
  const effectiveEmail = (selectedUser?.email || targetEmail).toLowerCase();
  const effectiveId = selectedUser?.id || targetId;

  const doesTicketMatchUser = (tk: SdpTicketItem): boolean => {
    const tkReqId = String(tk.requester?.id || '').trim();
    const tkReqEmail = String(tk.requester?.email || '').trim().toLowerCase();
    const tkReqName = String(tk.requester?.name || '').trim();
    const tkReqNameLower = tkReqName.toLowerCase();
    const tkReqNorm = normalizeTechIdentityKey(tkReqName);

    if (effectiveId && tkReqId && tkReqId === effectiveId) return true;
    if (effectiveEmail && tkReqEmail && tkReqEmail === effectiveEmail) return true;

    // If an explicit user was selected/resolved, match exact normalized name (or email prefix fallback)
    if (selectedUser || targetId || targetEmail || targetName) {
      if (effectiveNameNorm && tkReqNorm && tkReqNorm === effectiveNameNorm) return true;
      return false;
    }

    // Free-text query fallback when directory didn't have an entry
    if (queryLower) {
      if (tkReqNameLower.includes(queryLower) || tkReqEmail.includes(queryLower)) return true;
      if (queryNorm && tkReqNorm.includes(queryNorm)) return true;
    }
    return false;
  };

  // Resolve assigned IT assets for this user from PostgreSQL synced Assets DB
  const assignedAssets: SdpUserAssetCompact[] = [];
  if (assetsDb?.assets) {
    for (const ast of assetsDb.assets) {
      const uid = String(ast.assignedUser?.id || '').trim();
      const uEmail = String(ast.assignedUser?.email || '').trim().toLowerCase();
      const uName = String(ast.assignedUser?.name || '').trim();
      const uNorm = normalizeTechIdentityKey(uName);

      const matchesAsset =
        (effectiveId && uid && uid === effectiveId) ||
        (effectiveEmail && uEmail && uEmail === effectiveEmail) ||
        (effectiveNameNorm && uNorm && uNorm === effectiveNameNorm) ||
        (!selectedUser &&
          queryLower &&
          (uName.toLowerCase().includes(queryLower) || uEmail.includes(queryLower)));

      if (matchesAsset) {
        assignedAssets.push({
          id: ast.id,
          name: ast.name,
          assetTag: ast.assetTag || '',
          serialNumber: ast.serialNumber || '',
          assetType: ast.assetType || '',
          productName: ast.productName || '',
          stateName: ast.stateName || '',
          department: ast.department || ast.assignedUser?.department || '',
          assignedDateDisplay: ast.assignedDateDisplay || '',
        });
      }
    }
  }

  // Step 2: Adaptive Server-Side Filtered Query OR Full Historical Scan
  const rawMatchedMap = new Map<string, any>();
  let totalAvailableInSdp = 0;
  let scannedCount = 0;
  let truncated = false;
  let scanSource: 'server_filtered' | 'local_scan' | 'hybrid' = 'server_filtered';

  const tryServerCriteria = async (criteria: {
    field: string;
    condition: string;
    value: string;
  }): Promise<{ supported: boolean; matchedCount: number }> => {
    const pageSize = 200;
    let totalFetchedOnCriteria = 0;
    let totalMatchedOnCriteria = 0;

    for (let pg = 0; pg < 25; pg++) {
      if (Date.now() > deadlineAt - 12_000) {
        truncated = true;
        break;
      }
      const startIndex = pg * pageSize + 1;
      const query = buildSdpInputQuery({
        row_count: pageSize,
        start_index: startIndex,
        sort_field: 'created_time',
        sort_order: 'desc',
        search_criteria: criteria,
      });
      const resp = await invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: '/api/v3/requests',
        query,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: Math.min(8000, Math.max(2000, deadlineAt - Date.now() - 1000)),
      }).catch(() => null);

      if (!resp?.ok || !resp.data) return { supported: false, matchedCount: totalMatchedOnCriteria };
      const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
      if (errMsg) return { supported: false, matchedCount: totalMatchedOnCriteria };

      const rows: any[] = Array.isArray(resp.data.requests) ? resp.data.requests : [];
      if (rows.length === 0) return { supported: true, matchedCount: totalMatchedOnCriteria };

      totalFetchedOnCriteria += rows.length;
      let pageMatchCount = 0;
      for (const r of rows) {
        const tk = normalizeSdpTicket(r);
        if (!tk.id) continue;
        if (doesTicketMatchUser(tk)) {
          pageMatchCount++;
          totalMatchedOnCriteria++;
          if (!rawMatchedMap.has(tk.id)) rawMatchedMap.set(tk.id, r);
        }
      }

      // Guard against SDP builds that silently ignore search_criteria and dump every ticket
      if (pg === 0 && rows.length >= 25 && pageMatchCount === 0) {
        return { supported: false, matchedCount: 0 };
      }
      if (pg === 0 && rows.length >= 40 && pageMatchCount < Math.floor(rows.length * 0.25)) {
        // Server ignored search_criteria and returned mixed requesters
        return { supported: false, matchedCount: totalMatchedOnCriteria };
      }

      const hasMore = Boolean(resp.data.list_info?.has_more_rows) || rows.length >= pageSize;
      if (!hasMore) {
        scannedCount = Math.max(scannedCount, totalFetchedOnCriteria);
        return { supported: true, matchedCount: totalMatchedOnCriteria };
      }
    }

    scannedCount = Math.max(scannedCount, totalFetchedOnCriteria);
    return { supported: true, matchedCount: totalMatchedOnCriteria };
  };

  let serverCriteriaWorked = false;
  try {
    if (effectiveId && /^\d+$/.test(effectiveId)) {
      const r1 = await tryServerCriteria({
        field: 'requester.id',
        condition: 'is',
        value: effectiveId,
      });
      if (r1.supported && r1.matchedCount > 0) serverCriteriaWorked = true;
    }

    if (!serverCriteriaWorked && effectiveEmail) {
      const r2 = await tryServerCriteria({
        field: 'requester.email_id',
        condition: 'is',
        value: effectiveEmail,
      });
      if (r2.supported && r2.matchedCount > 0) serverCriteriaWorked = true;
    }

    const searchNameVal = selectedUser?.name || targetName || cleanQuery;
    if (!serverCriteriaWorked && searchNameVal) {
      const r3 = await tryServerCriteria({
        field: 'requester.name',
        condition: 'contains',
        value: searchNameVal,
      });
      if (r3.supported) serverCriteriaWorked = true;
    }
  } catch (err: any) {
    throw classifySdpConnectionError(err, connector.baseUrl);
  }

  // Fallback / Full Scan when SDP server search_criteria was unsupported or ignored
  if (!serverCriteriaWorked || rawMatchedMap.size === 0) {
    scanSource = rawMatchedMap.size > 0 ? 'hybrid' : 'local_scan';
    const rawCacheKey = `${connector.id}::user_history_full_scan::15000`;
    const cachedRaw = !params.forceRefresh ? reportRawRequestsCache.get(rawCacheKey) : undefined;
    let allRawRows: any[] = [];

    if (cachedRaw && cachedRaw.expiresAt > Date.now()) {
      allRawRows = cachedRaw.rawRequests;
      totalAvailableInSdp = cachedRaw.totalAvailableInSdp;
      truncated = cachedRaw.truncated;
    } else {
      const pageSize = 200;
      const MAX_SCAN = 15_000;
      let startIndex = 1;
      let useMinimalMode = false;

      const fetchPage = async (idx: number, minimal: boolean) => {
        const query = buildSdpInputQuery(
          minimal
            ? { row_count: pageSize, start_index: idx }
            : { row_count: pageSize, start_index: idx, sort_field: 'created_time', sort_order: 'desc' }
        );
        return invokeExternalApiConnector<any>(connector.id, {
          method: 'GET',
          relativePath: '/api/v3/requests',
          query,
          headers: { Accept: SDP_ACCEPT_HEADER },
          timeoutMs: Math.min(9000, Math.max(2000, deadlineAt - Date.now() - 800)),
        });
      };

      let firstResp = await fetchPage(1, false).catch((e) => {
        throw classifySdpConnectionError(e, connector.baseUrl);
      });
      if (!firstResp.ok || extractSdpResponseError(firstResp.data, firstResp.httpCode, firstResp.rawText)) {
        useMinimalMode = true;
        firstResp = await fetchPage(1, true).catch((e) => {
          throw classifySdpConnectionError(e, connector.baseUrl);
        });
      }
      const firstErr = extractSdpResponseError(firstResp.data, firstResp.httpCode, firstResp.rawText);
      if (!firstResp.ok || firstErr || !firstResp.data) {
        throw buildSdpResponseFailure(
          firstResp,
          connector.baseUrl,
          'Failed to fetch tickets for User Ticket History',
          'خطا در دریافت تیکت‌ها برای جستجوی سوابق کاربر',
          connector.authType
        );
      }

      const fInfo = firstResp.data.list_info || {};
      totalAvailableInSdp = Number(fInfo.total_count) || 0;
      const firstRows: any[] = Array.isArray(firstResp.data.requests) ? firstResp.data.requests : [];
      allRawRows.push(...firstRows);
      let hasMore = Boolean(fInfo.has_more_rows) || firstRows.length >= pageSize;
      startIndex += firstRows.length;

      const CONC = 4;
      while (hasMore && allRawRows.length < MAX_SCAN && Date.now() < deadlineAt - 8000) {
        const batchStarts: number[] = [];
        for (let b = 0; b < CONC && allRawRows.length + b * pageSize < MAX_SCAN; b++) {
          batchStarts.push(startIndex + b * pageSize);
        }
        if (batchStarts.length === 0) break;
        const batchRes = await Promise.all(
          batchStarts.map((idx) => fetchPage(idx, useMinimalMode).catch(() => null))
        );
        let added = false;
        for (const pr of batchRes) {
          if (!pr?.ok || !pr.data) {
            hasMore = false;
            continue;
          }
          const rows: any[] = Array.isArray(pr.data.requests) ? pr.data.requests : [];
          if (rows.length === 0) {
            hasMore = false;
            continue;
          }
          allRawRows.push(...rows);
          startIndex += rows.length;
          added = true;
          const pInfo = pr.data.list_info || {};
          if (!pInfo.has_more_rows && rows.length < pageSize) hasMore = false;
        }
        if (!added) break;
      }

      if (totalAvailableInSdp > allRawRows.length && hasMore) {
        truncated = true;
      }
      reportRawRequestsCache.set(rawCacheKey, {
        expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
        rawRequests: allRawRows,
        totalAvailableInSdp,
        truncated,
        warnings: [],
      });
    }

    scannedCount = allRawRows.length;
    for (const r of allRawRows) {
      const tk = normalizeSdpTicket(r);
      if (tk.id && doesTicketMatchUser(tk) && !rawMatchedMap.has(tk.id)) {
        rawMatchedMap.set(tk.id, r);
      }
    }
  } else {
    totalAvailableInSdp = Math.max(totalAvailableInSdp, rawMatchedMap.size);
  }

  // Step 3: Normalize matched tickets and enrich missing Access Follow-Up tags, resolved timestamps,
  // reopen history, first response timestamps, and approval dispatch/decision timings
  const tagColorMap: Record<string, string> = {};
  const probeState = connectorReportProbeCache.get(connector.id) || {};
  const CLOSED_STATUS_RE =
    /(resolv|close|complet|done|cancel|finish|solve|حل|مرتفع|بسته|تکمیل|انجام\s*شده|خاتمه|پایان|لغو)/i;
  const OPEN_STATUS_RE =
    /(open|reopen|progress|work|assign|hold|pending|wait|active|new|باز|بازگشایی|جریان|اقدام|تعلیق|انتظار|ارجاع|پیگیری|جدید|مجدد|فعال)/i;
  const REOPEN_TEXT_RE =
    /(\breopen(ed|ing)?\b|بازگشایی|(?:from|از)\s+[\w\u0600-\u06FF\s]{1,28}(?:resolv|close|complet|حل|مرتفع|بسته)[\w\u0600-\u06FF\s]{0,16}(?:to|به)\s+[\w\u0600-\u06FF\s]{0,16}(?:open|reopen|progress|hold|pending|باز|جریان|اقدام|انتظار))/i;
  const APPROVAL_SENT_HIST_RE =
    /(sent\s+for\s+approval|send\s+for\s+approval|approval\s+sent|requested\s+approval|approval\s+level\s+initiated|ارسال.*تایید|درخواست\s*تایید)/i;
  const APPROVAL_APPROVED_HIST_RE =
    /(approval\s+approved|request\s+approved|\bapproved\b|approval\s+granted|تایید\s*شد|موافقت\s*شد)/i;
  const APPROVAL_REJECTED_HIST_RE =
    /(approval\s+rejected|request\s+rejected|\brejected\b|\bdenied\b|رد\s*شد|عدم\s*تایید)/i;
  const REPLY_HIST_RE =
    /(\breply\b|\breplied\b|\brespond(ed)?\b|\bconversation\b|first\s*response|پاسخ)/i;

  const formatSdpMs = (ms: number | null): { iso: string | null; display: string } => {
    if (!ms || !Number.isFinite(ms)) return { iso: null, display: '' };
    const iso = new Date(ms).toISOString();
    return { iso, display: iso.slice(0, 16).replace('T', ' ') };
  };

  const extractInlineFirstResponseMs = (rawObj: any, createdMs: number | null): number | null => {
    if (!rawObj || typeof rawObj !== 'object') return null;
    const cands: number[] = [];
    const frTs = parseSdpTimestamp(
      rawObj?.first_response_time ?? rawObj?.first_responded_time
    );
    if (frTs.ms && (!createdMs || frTs.ms >= createdMs - 60_000)) {
      cands.push(frTs.ms);
    }
    const respTs = parseSdpTimestamp(
      rawObj?.responded_time ?? rawObj?.responded_date ?? rawObj?.last_response_time
    );
    if (respTs.ms && (!createdMs || respTs.ms >= createdMs)) {
      cands.push(respTs.ms);
    }
    if (Array.isArray(rawObj?.conversations)) {
      for (const c of rawObj.conversations) {
        const cts = parseSdpTimestamp(
          c?.created_time ?? c?.sent_time ?? c?.time ?? c?.responded_time
        );
        if (cts.ms && (!createdMs || cts.ms >= createdMs - 60_000)) {
          cands.push(cts.ms);
        }
      }
    }
    if (cands.length === 0) return null;
    return Math.min(...cands);
  };

  const extractApprovalsSummaryFromList = (
    entries: Array<{
      statusName: string;
      state: SdpApprovalState;
      approverName: string;
      sentMs: number | null;
      actedMs: number | null;
    }>,
    fallbackStatusName?: string
  ): {
    hasApproval: boolean;
    approvalState: SdpApprovalState;
    approvalStatusName: string;
    approverNames: string[];
    approvalSentAtMs: number | null;
    approvalActedAtMs: number | null;
  } => {
    if (entries.length === 0) {
      const fbLabel = String(fallbackStatusName || '').trim();
      const fbState = classifyApprovalState(fbLabel);
      const hasFb = Boolean(fbLabel && fbState !== 'none');
      return {
        hasApproval: hasFb,
        approvalState: hasFb ? fbState : 'none',
        approvalStatusName: hasFb ? fbLabel : '',
        approverNames: [],
        approvalSentAtMs: null,
        approvalActedAtMs: null,
      };
    }

    const sentTimes: number[] = [];
    const decidedTimes: number[] = [];
    const approvers = new Set<string>();
    let hasApproved = false;
    let hasPending = false;
    let hasRejected = false;
    let firstLabel = '';

    for (const e of entries) {
      if (!firstLabel && e.statusName) firstLabel = e.statusName;
      if (e.approverName && e.approverName !== '-') approvers.add(e.approverName);
      if (e.sentMs) sentTimes.push(e.sentMs);
      if (e.state === 'approved') {
        hasApproved = true;
        if (e.actedMs) decidedTimes.push(e.actedMs);
      } else if (e.state === 'rejected') {
        hasRejected = true;
        if (e.actedMs) decidedTimes.push(e.actedMs);
      } else if (e.state === 'pending') {
        hasPending = true;
      }
    }

    let overallState: SdpApprovalState = classifyApprovalState(fallbackStatusName || firstLabel);
    if (hasRejected) overallState = 'rejected';
    else if (hasPending) overallState = 'pending';
    else if (hasApproved) overallState = 'approved';

    const statusLabel =
      String(fallbackStatusName || '').trim() ||
      firstLabel ||
      (overallState === 'approved'
        ? 'Approved'
        : overallState === 'rejected'
        ? 'Rejected'
        : overallState === 'pending'
        ? 'Pending Approval'
        : '');

    return {
      hasApproval: true,
      approvalState: overallState,
      approvalStatusName: statusLabel,
      approverNames: Array.from(approvers),
      approvalSentAtMs: sentTimes.length > 0 ? Math.min(...sentTimes) : null,
      approvalActedAtMs:
        (overallState === 'approved' || overallState === 'rejected') && decidedTimes.length > 0
          ? Math.max(...decidedTimes)
          : null,
    };
  };

  const normalizedRows: Array<{
    tk: SdpTicketItem;
    raw: any;
    tags: string[];
    hasTagsData: boolean;
    resolvedAt: string | null;
    resolvedAtMs: number | null;
    resolvedDisplay: string;
    firstResponseAtMs: number | null;
    hasFirstResponseChecked: boolean;
    hasApproval: boolean;
    approvalState: SdpApprovalState;
    approvalStatusName: string;
    approverNames: string[];
    approvalSentAtMs: number | null;
    approvalActedAtMs: number | null;
    hasApprovalChecked: boolean;
    isReopened: boolean;
    reopenedCount: number;
    hasHistoryData: boolean;
  }> = [];

  let allTimeTotalMatched = 0;
  let firstMatchedTicketForProfile: SdpTicketItem | null = null;

  for (const r of rawMatchedMap.values()) {
    const tk = normalizeSdpTicket(r);
    if (!tk.id) continue;
    allTimeTotalMatched++;
    if (!firstMatchedTicketForProfile) {
      firstMatchedTicketForProfile = tk;
    }
    if (dateWin.minDateMs !== null && (!tk.createdAtMs || tk.createdAtMs < dateWin.minDateMs)) {
      continue;
    }
    if (dateWin.maxDateMs !== null && (!tk.createdAtMs || tk.createdAtMs > dateWin.maxDateMs)) {
      continue;
    }
    const tagObjs = tk.tags || [];
    for (const tg of tagObjs) {
      if (tg.color && !tagColorMap[tg.name.toLowerCase()]) {
        tagColorMap[tg.name.toLowerCase()] = tg.color;
      }
    }
    const cacheKey = `${connector.id}::${tk.id}`;
    const enr = !params.forceRefresh ? reportTicketEnrichCache.get(cacheKey) : undefined;
    const enrValid = Boolean(enr && enr.expiresAt > Date.now());
    const life = !params.forceRefresh ? userTicketLifecycleCache.get(cacheKey) : undefined;
    const lifeValid = Boolean(life && life.expiresAt > Date.now());

    const mergedTags =
      enrValid && enr && Array.isArray(enr.tags) && enr.tags.length > 0
        ? Array.from(new Set([...tagObjs.map((t) => t.name), ...enr.tags]))
        : tagObjs.map((t) => t.name);

    const rawResolvedTs = parseSdpTimestamp(
      r?.resolved_time ?? r?.completed_time ?? r?.closed_time
    );
    let resolvedAt = rawResolvedTs.iso;
    let resolvedAtMs = rawResolvedTs.ms;
    let resolvedDisplay = rawResolvedTs.display;
    if (!resolvedAtMs && enrValid && enr?.resolvedAtMs) {
      resolvedAtMs = enr.resolvedAtMs;
      resolvedAt = new Date(resolvedAtMs).toISOString();
      if (!resolvedDisplay) {
        resolvedDisplay = resolvedAt.slice(0, 16).replace('T', ' ');
      }
    }

    const inlineFirstRespMs = extractInlineFirstResponseMs(r, tk.createdAtMs);
    const cachedFirstRespMs =
      (lifeValid && life?.firstResponseAtMs) ||
      (enrValid && enr?.firstResponseAtMs) ||
      null;
    const firstResponseAtMs =
      inlineFirstRespMs && cachedFirstRespMs
        ? Math.min(inlineFirstRespMs, cachedFirstRespMs)
        : inlineFirstRespMs || cachedFirstRespMs;

    const inlineAppStatus = String(
      r?.approval_status?.name ?? r?.approval_status ?? tk.approvalStatus?.label ?? ''
    ).trim();
    const inlineAppState = classifyApprovalState(inlineAppStatus);
    const hasInlineAppFlag =
      Boolean(r?.has_approval) ||
      (Array.isArray(r?.approvals) && r.approvals.length > 0) ||
      (inlineAppStatus !== '' && inlineAppState !== 'none');

    let hasApproval = lifeValid && life ? life.hasApproval : hasInlineAppFlag;
    let approvalState: SdpApprovalState =
      lifeValid && life ? life.approvalState : hasInlineAppFlag ? inlineAppState : 'none';
    let approvalStatusName =
      lifeValid && life ? life.approvalStatusName : hasInlineAppFlag ? inlineAppStatus : '';
    let approverNames = lifeValid && life ? [...life.approverNames] : [];
    let approvalSentAtMs = lifeValid && life ? life.approvalSentAtMs : null;
    let approvalActedAtMs = lifeValid && life ? life.approvalActedAtMs : null;

    if (!lifeValid && Array.isArray(r?.approvals) && r.approvals.length > 0) {
      const parsedInline = r.approvals.map((a: any) => {
        const sName = String(
          a?.status?.name ?? a?.status ?? a?.approval_status?.name ?? a?.approval_status ?? ''
        ).trim();
        const st = classifyApprovalState(sName);
        const sTs = parseSdpTimestamp(a?.sent_on ?? a?.sent_time ?? a?.created_time);
        const aTs = parseSdpTimestamp(
          a?.action_taken_on ??
            a?.approval_action_time ??
            a?.acted_on ??
            a?.action_time ??
            a?.responded_time ??
            a?.updated_time
        );
        const apName = String(
          a?.approver?.name ?? a?.user?.name ?? a?.approver_name ?? a?.user_name ?? ''
        ).trim();
        return {
          statusName: sName,
          state: st,
          approverName: apName,
          sentMs: sTs.ms,
          actedMs: aTs.ms,
        };
      });
      const sum = extractApprovalsSummaryFromList(parsedInline, inlineAppStatus);
      hasApproval = sum.hasApproval;
      approvalState = sum.approvalState;
      approvalStatusName = sum.approvalStatusName;
      approverNames = sum.approverNames;
      approvalSentAtMs = sum.approvalSentAtMs;
      approvalActedAtMs = sum.approvalActedAtMs;
    }

    const inlineReopenCount = Math.max(0, Number(r?.reopen_count || 0) || 0);
    const inlineReopenFlag =
      r?.is_reopened === true ||
      String(r?.is_reopened || '').toLowerCase() === 'true' ||
      r?.reopened === true ||
      inlineReopenCount > 0 ||
      Boolean(r?.reopened_time) ||
      Boolean(r?.reopened_by) ||
      /(reopen|بازگشایی)/i.test(tk.status.name) ||
      Boolean(enrValid && enr?.isReopened);
    const reopenedCount = Math.max(
      inlineReopenCount,
      enrValid && enr ? enr.reopenedCount || 0 : 0,
      inlineReopenFlag ? 1 : 0
    );

    normalizedRows.push({
      tk,
      raw: r,
      tags: mergedTags,
      hasTagsData:
        Boolean(enrValid && enr?.hasTagsApiData) ||
        tagObjs.length > 0 ||
        'tags' in r ||
        'request_tags' in r,
      resolvedAt,
      resolvedAtMs,
      resolvedDisplay,
      firstResponseAtMs,
      hasFirstResponseChecked:
        Boolean(lifeValid && life?.hasFirstResponseChecked) || Boolean(firstResponseAtMs),
      hasApproval,
      approvalState,
      approvalStatusName,
      approverNames,
      approvalSentAtMs,
      approvalActedAtMs,
      hasApprovalChecked: Boolean(lifeValid && life?.hasApprovalChecked),
      isReopened: inlineReopenFlag || reopenedCount > 0,
      reopenedCount,
      hasHistoryData: Boolean(enrValid && enr?.hasHistoryApiData),
    });
  }

  // Sort newest first, and prioritize enrichment for tickets with approval status or missing lifecycle data
  normalizedRows.sort((a, b) => (b.tk.createdAtMs || 0) - (a.tk.createdAtMs || 0));

  const enrichQueue = normalizedRows
    .filter(
      (item) =>
        !item.hasTagsData ||
        (item.tk.status.isClosed && !item.resolvedAtMs && !item.resolvedDisplay) ||
        !item.hasHistoryData ||
        !item.hasFirstResponseChecked ||
        !item.hasApprovalChecked
    )
    .slice(0, 140);

  let consecutiveHistUnsupported = 0;
  let historySupported = probeState.historySupported !== false;

  if (enrichQueue.length > 0 && Date.now() < deadlineAt - 1800) {
    let cursor = 0;
    const ENRICH_CONC = 8;
    const worker = async () => {
      while (cursor < enrichQueue.length && Date.now() < deadlineAt - 900) {
        const item = enrichQueue[cursor++];
        if (!item) break;
        const encId = encodeURIComponent(item.tk.id);
        const missingResolved =
          item.tk.status.isClosed && !item.resolvedAtMs && !item.resolvedDisplay;
        const needDetail =
          !item.hasTagsData ||
          missingResolved ||
          !item.isReopened ||
          !item.hasFirstResponseChecked ||
          !item.hasApprovalChecked;

        try {
          let rawDetApprovalStatus = item.approvalStatusName;

          if (needDetail) {
            const detResp = await invokeExternalApiConnector<any>(connector.id, {
              method: 'GET',
              relativePath: `/api/v3/requests/${encId}`,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: Math.min(3500, Math.max(1200, deadlineAt - Date.now() - 400)),
            }).catch(() => null);
            if (detResp?.ok && detResp.data?.request) {
              const rawDet = detResp.data.request;
              const extracted = extractSdpTicketTags(rawDet);
              for (const tg of extracted) {
                if (tg.color && !tagColorMap[tg.name.toLowerCase()]) {
                  tagColorMap[tg.name.toLowerCase()] = tg.color;
                }
              }
              if (extracted.length > 0 || 'tags' in rawDet || 'request_tags' in rawDet) {
                item.hasTagsData = true;
                if (extracted.length > 0) {
                  item.tags = Array.from(new Set([...item.tags, ...extracted.map((t) => t.name)]));
                }
              }
              if (missingResolved) {
                const detResTs = parseSdpTimestamp(
                  rawDet?.resolved_time ?? rawDet?.completed_time ?? rawDet?.closed_time
                );
                if (detResTs.ms || detResTs.display) {
                  item.resolvedAt = detResTs.iso;
                  item.resolvedAtMs = detResTs.ms;
                  item.resolvedDisplay = detResTs.display;
                }
              }
              const detReopenCnt = Math.max(0, Number(rawDet?.reopen_count || 0) || 0);
              if (
                rawDet?.is_reopened === true ||
                String(rawDet?.is_reopened || '').toLowerCase() === 'true' ||
                rawDet?.reopened === true ||
                detReopenCnt > 0 ||
                Boolean(rawDet?.reopened_time) ||
                Boolean(rawDet?.reopened_by)
              ) {
                item.isReopened = true;
                item.reopenedCount = Math.max(item.reopenedCount, detReopenCnt || 1);
              }

              const detFirstRespMs = extractInlineFirstResponseMs(rawDet, item.tk.createdAtMs);
              if (detFirstRespMs) {
                item.firstResponseAtMs = item.firstResponseAtMs
                  ? Math.min(item.firstResponseAtMs, detFirstRespMs)
                  : detFirstRespMs;
              }

              const detAppLabel = String(
                rawDet?.approval_status?.name ?? rawDet?.approval_status ?? ''
              ).trim();
              if (detAppLabel) {
                rawDetApprovalStatus = detAppLabel;
                const detAppState = classifyApprovalState(detAppLabel);
                if (detAppState !== 'none') {
                  item.hasApproval = true;
                  if (item.approvalState === 'none') {
                    item.approvalState = detAppState;
                    item.approvalStatusName = detAppLabel;
                  }
                }
              }
              if (rawDet?.has_approval === true) {
                item.hasApproval = true;
              }
              if (Array.isArray(rawDet?.approvals) && rawDet.approvals.length > 0) {
                const parsedDetApps = rawDet.approvals.map((a: any) => {
                  const sName = String(
                    a?.status?.name ?? a?.status ?? a?.approval_status?.name ?? a?.approval_status ?? ''
                  ).trim();
                  const st = classifyApprovalState(sName);
                  const sTs = parseSdpTimestamp(a?.sent_on ?? a?.sent_time ?? a?.created_time);
                  const aTs = parseSdpTimestamp(
                    a?.action_taken_on ??
                      a?.approval_action_time ??
                      a?.acted_on ??
                      a?.action_time ??
                      a?.responded_time ??
                      a?.updated_time
                  );
                  const apName = String(
                    a?.approver?.name ?? a?.user?.name ?? a?.approver_name ?? a?.user_name ?? ''
                  ).trim();
                  return {
                    statusName: sName,
                    state: st,
                    approverName: apName,
                    sentMs: sTs.ms,
                    actedMs: aTs.ms,
                  };
                });
                const sum = extractApprovalsSummaryFromList(parsedDetApps, rawDetApprovalStatus);
                item.hasApproval = sum.hasApproval;
                item.approvalState = sum.approvalState;
                item.approvalStatusName = sum.approvalStatusName;
                if (sum.approverNames.length > 0) item.approverNames = sum.approverNames;
                if (sum.approvalSentAtMs && !item.approvalSentAtMs) {
                  item.approvalSentAtMs = sum.approvalSentAtMs;
                }
                if (sum.approvalActedAtMs && !item.approvalActedAtMs) {
                  item.approvalActedAtMs = sum.approvalActedAtMs;
                }
              }
            }
          }

          if (!item.hasTagsData && Date.now() < deadlineAt - 800) {
            const tResp = await invokeExternalApiConnector<any>(connector.id, {
              method: 'GET',
              relativePath: `/api/v3/requests/${encId}/tags`,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: Math.min(2500, Math.max(1000, deadlineAt - Date.now() - 300)),
            }).catch(() => null);
            if (
              tResp?.ok &&
              tResp.data &&
              !extractSdpResponseError(tResp.data, tResp.httpCode, tResp.rawText)
            ) {
              const extracted = extractSdpTicketTags(tResp.data);
              for (const tg of extracted) {
                if (tg.color && !tagColorMap[tg.name.toLowerCase()]) {
                  tagColorMap[tg.name.toLowerCase()] = tg.color;
                }
              }
              item.hasTagsData = true;
              if (extracted.length > 0) {
                item.tags = Array.from(new Set([...item.tags, ...extracted.map((t) => t.name)]));
              }
            }
          }

          // Query conversations if earliest first response is still missing and ticket has conversation activity
          if (
            !item.hasFirstResponseChecked &&
            !item.firstResponseAtMs &&
            (item.tk.hasConversation ||
              item.tk.lastResponseSource === 'conversations' ||
              item.tk.status.isClosed) &&
            Date.now() < deadlineAt - 800
          ) {
            const convResp = await fetchSdpGetWithFallback(
              connector.id,
              `/api/v3/requests/${encId}/conversations`,
              50,
              Math.min(2500, Math.max(1000, deadlineAt - Date.now() - 300))
            ).catch(() => null);
            if (convResp?.ok && !extractSdpResponseError(convResp.data, convResp.httpCode, convResp.rawText)) {
              const convArr: any[] =
                (Array.isArray(convResp.data?.conversations) ? convResp.data.conversations : null) ??
                (Array.isArray(convResp.data?.requests_conversations)
                  ? convResp.data.requests_conversations
                  : null) ??
                [];
              const cTimes: number[] = [];
              for (const c of convArr) {
                const cts = parseSdpTimestamp(
                  c?.created_time ?? c?.sent_time ?? c?.time ?? c?.responded_time
                );
                if (cts.ms && (!item.tk.createdAtMs || cts.ms >= item.tk.createdAtMs - 60_000)) {
                  cTimes.push(cts.ms);
                }
              }
              if (cTimes.length > 0) {
                item.firstResponseAtMs = Math.min(...cTimes);
              }
            }
          }

          // Inspect history audit for accurate reopen detection, first reply, and approval transition timestamps
          let histApprovalSentMs: number | null = null;
          let histApprovalActedMs: number | null = null;
          let histApprovalState: SdpApprovalState = 'none';
          let histFirstReplyMs: number | null = null;

          if (
            (!item.hasHistoryData ||
              !item.hasFirstResponseChecked ||
              (item.hasApproval && (!item.approvalSentAtMs || !item.approvalActedAtMs))) &&
            historySupported &&
            Date.now() < deadlineAt - 800
          ) {
            const defaultHistOrder = ['history', '_history', 'histories', 'audit_history'];
            const suffixes = probeState.historySuffix
              ? [
                  probeState.historySuffix,
                  ...defaultHistOrder.filter((s) => s !== probeState.historySuffix),
                ]
              : defaultHistOrder;

            let histResp: InvokeExternalApiResponse<any> | null = null;
            for (const suffix of suffixes) {
              const cand = await fetchSdpGetWithFallback(
                connector.id,
                `/api/v3/requests/${encId}/${suffix}`,
                100,
                Math.min(3000, Math.max(1000, deadlineAt - Date.now() - 300))
              ).catch(() => null);
              if (cand?.ok && !extractSdpResponseError(cand.data, cand.httpCode, cand.rawText)) {
                histResp = cand;
                probeState.historySuffix = suffix;
                break;
              }
              if (cand && cand.httpCode !== 404 && cand.httpCode !== 400) break;
            }

            if (histResp?.ok && histResp.data) {
              item.hasHistoryData = true;
              consecutiveHistUnsupported = 0;
              const rawHist: any[] =
                (Array.isArray(histResp.data?.history) ? histResp.data.history : null) ??
                (Array.isArray(histResp.data?.history?.operations)
                  ? histResp.data.history.operations
                  : null) ??
                (Array.isArray(histResp.data?.histories) ? histResp.data.histories : null) ??
                (Array.isArray(histResp.data?.request_history)
                  ? histResp.data.request_history
                  : null) ??
                (Array.isArray(histResp.data?.request_histories)
                  ? histResp.data.request_histories
                  : null) ??
                (Array.isArray(histResp.data?.audit_history)
                  ? histResp.data.audit_history
                  : null) ??
                (Array.isArray(histResp.data?.history_details)
                  ? histResp.data.history_details
                  : null) ??
                [];

              const parsedHist = rawHist
                .map((h, idx) => {
                  const ts = parseSdpTimestamp(
                    h?.time ??
                      h?.logged_time ??
                      h?.operation_time ??
                      h?.history_time ??
                      h?.created_time ??
                      h?.performed_time ??
                      h?.updated_time
                  );
                  const operation = String(
                    h?.operation?.name ?? h?.operation ?? h?.action?.name ?? h?.action ?? ''
                  ).trim();
                  const textSummary = htmlToSafePlainText(
                    h?.description ??
                      h?.operation_description ??
                      h?.message ??
                      h?.comments ??
                      h?.summary ??
                      '',
                    500
                  );
                  const changes = normalizeSdpHistoryChanges(h);
                  return { ms: ts.ms, idx, operation, textSummary, changes };
                })
                .sort((a, b) => {
                  if (a.ms !== null && b.ms !== null) return a.ms - b.ms;
                  if (a.ms !== null) return -1;
                  if (b.ms !== null) return 1;
                  return a.idx - b.idx;
                });

              let reopenHits = 0;
              let prevStatusSeen = '';
              for (const entry of parsedHist) {
                let counted = false;
                if (/REOPEN|بازگشایی/i.test(entry.operation)) {
                  reopenHits++;
                  counted = true;
                } else if (entry.textSummary && REOPEN_TEXT_RE.test(entry.textSummary)) {
                  reopenHits++;
                  counted = true;
                }

                if (
                  entry.ms &&
                  (!item.tk.createdAtMs || entry.ms >= item.tk.createdAtMs) &&
                  (REPLY_HIST_RE.test(entry.operation) ||
                    /\bfirst\s*response\b|\breplied\b|\breply\s*sent\b/i.test(entry.textSummary))
                ) {
                  if (!histFirstReplyMs || entry.ms < histFirstReplyMs) {
                    histFirstReplyMs = entry.ms;
                  }
                }

                const histCombined = `${entry.operation} ${entry.textSummary}`;
                if (entry.ms && APPROVAL_SENT_HIST_RE.test(histCombined)) {
                  item.hasApproval = true;
                  if (!histApprovalSentMs || entry.ms < histApprovalSentMs) {
                    histApprovalSentMs = entry.ms;
                  }
                }
                if (entry.ms && APPROVAL_APPROVED_HIST_RE.test(histCombined)) {
                  item.hasApproval = true;
                  if (!histApprovalActedMs || entry.ms > histApprovalActedMs) {
                    histApprovalActedMs = entry.ms;
                  }
                  histApprovalState = 'approved';
                } else if (entry.ms && APPROVAL_REJECTED_HIST_RE.test(histCombined)) {
                  item.hasApproval = true;
                  if (!histApprovalActedMs || entry.ms > histApprovalActedMs) {
                    histApprovalActedMs = entry.ms;
                  }
                  histApprovalState = 'rejected';
                }

                for (const ch of entry.changes) {
                  if (/approval/i.test(ch.field)) {
                    item.hasApproval = true;
                    const chState = classifyApprovalState(ch.newValue);
                    if (chState === 'pending' && entry.ms && !histApprovalSentMs) {
                      histApprovalSentMs = entry.ms;
                    }
                    if ((chState === 'approved' || chState === 'rejected') && entry.ms) {
                      if (!histApprovalActedMs || entry.ms > histApprovalActedMs) {
                        histApprovalActedMs = entry.ms;
                      }
                      histApprovalState = chState;
                    }
                  }
                  if (/status|state|وضعیت/i.test(ch.field)) {
                    const effOld = ch.oldValue || prevStatusSeen;
                    const effNew = ch.newValue;
                    const newIsOpenOrReopen =
                      OPEN_STATUS_RE.test(effNew) &&
                      (!CLOSED_STATUS_RE.test(effNew) || /(reopen|بازگشایی)/i.test(effNew));
                    if (
                      !counted &&
                      ((effOld && CLOSED_STATUS_RE.test(effOld) && newIsOpenOrReopen) ||
                        /(reopen|بازگشایی)/i.test(effNew))
                    ) {
                      reopenHits++;
                      counted = true;
                    }
                    if (effNew) prevStatusSeen = effNew;
                  }
                }
              }

              if (reopenHits > 0) {
                item.isReopened = true;
                item.reopenedCount = Math.max(item.reopenedCount, reopenHits);
              }
              if (histFirstReplyMs) {
                item.firstResponseAtMs = item.firstResponseAtMs
                  ? Math.min(item.firstResponseAtMs, histFirstReplyMs)
                  : histFirstReplyMs;
              }
            } else {
              consecutiveHistUnsupported++;
              if (consecutiveHistUnsupported >= 5 && probeState.historySupported !== true) {
                historySupported = false;
                probeState.historySupported = false;
              }
            }
          }

          // Inspect SDP Approval Levels / Approvals API when not cached yet
          if (!item.hasApprovalChecked && Date.now() < deadlineAt - 800) {
            const parsedApprovalEntries: Array<{
              statusName: string;
              state: SdpApprovalState;
              approverName: string;
              sentMs: number | null;
              actedMs: number | null;
            }> = [];

            const levelsResp = await fetchSdpGetWithFallback(
              connector.id,
              `/api/v3/requests/${encId}/approval_levels`,
              50,
              Math.min(2800, Math.max(1000, deadlineAt - Date.now() - 300))
            ).catch(() => null);

            const levelsErr = levelsResp
              ? extractSdpResponseError(levelsResp.data, levelsResp.httpCode, levelsResp.rawText)
              : 'failed';

            if (levelsResp?.ok && !levelsErr) {
              const levelsList: any[] =
                (Array.isArray(levelsResp.data?.approval_levels)
                  ? levelsResp.data.approval_levels
                  : null) ??
                (Array.isArray(levelsResp.data?.levels) ? levelsResp.data.levels : null) ??
                [];

              const hydrated = await Promise.all(
                levelsList.slice(0, 8).map(async (lvl) => {
                  const lvlSentRaw = lvl?.created_time ?? lvl?.sent_on ?? null;
                  const lvlStatus = String(lvl?.status?.name ?? lvl?.status ?? '').trim();
                  if (Array.isArray(lvl?.approvals) && lvl.approvals.length > 0) {
                    return { lvl, lvlSentRaw, lvlStatus, rows: lvl.approvals as any[] };
                  }
                  if (!lvl?.id || Date.now() >= deadlineAt - 600) {
                    return { lvl, lvlSentRaw, lvlStatus, rows: [] as any[] };
                  }
                  const subResp = await fetchSdpGetWithFallback(
                    connector.id,
                    `/api/v3/requests/${encId}/approval_levels/${encodeURIComponent(String(lvl.id))}/approvals`,
                    50,
                    Math.min(2500, Math.max(900, deadlineAt - Date.now() - 300))
                  ).catch(() => null);
                  const subErr = subResp
                    ? extractSdpResponseError(subResp.data, subResp.httpCode, subResp.rawText)
                    : 'empty';
                  const rows: any[] =
                    subResp?.ok && !subErr
                      ? Array.isArray(subResp.data?.approvals)
                        ? subResp.data.approvals
                        : Array.isArray(subResp.data?.approval_details)
                        ? subResp.data.approval_details
                        : []
                      : [];
                  return { lvl, lvlSentRaw, lvlStatus, rows };
                })
              );

              for (const b of hydrated) {
                if (b.rows.length > 0) {
                  for (const sub of b.rows) {
                    const sName = String(
                      sub?.status?.name ??
                        sub?.status ??
                        sub?.approval_status?.name ??
                        sub?.approval_status ??
                        b.lvlStatus
                    ).trim();
                    const st = classifyApprovalState(sName);
                    const sTs = parseSdpTimestamp(
                      sub?.sent_on ?? sub?.sent_time ?? sub?.created_time ?? b.lvlSentRaw
                    );
                    const aTs = parseSdpTimestamp(
                      sub?.action_taken_on ??
                        sub?.approval_action_time ??
                        sub?.acted_on ??
                        sub?.action_time ??
                        sub?.responded_time ??
                        sub?.updated_time
                    );
                    const apName = String(
                      sub?.approver?.name ??
                        sub?.user?.name ??
                        sub?.approver_name ??
                        sub?.user_name ??
                        sub?.email_id ??
                        ''
                    ).trim();
                    parsedApprovalEntries.push({
                      statusName: sName,
                      state: st,
                      approverName: apName,
                      sentMs: sTs.ms,
                      actedMs: aTs.ms,
                    });
                  }
                } else {
                  const sTs = parseSdpTimestamp(b.lvlSentRaw);
                  const aTs = parseSdpTimestamp(
                    b.lvl?.action_taken_on ?? b.lvl?.updated_time ?? null
                  );
                  const st = classifyApprovalState(b.lvlStatus);
                  const apName = String(
                    b.lvl?.approver?.name ?? b.lvl?.rule?.name ?? b.lvl?.name ?? ''
                  ).trim();
                  if (b.lvlStatus || sTs.ms || apName) {
                    parsedApprovalEntries.push({
                      statusName: b.lvlStatus,
                      state: st,
                      approverName: apName,
                      sentMs: sTs.ms,
                      actedMs: aTs.ms,
                    });
                  }
                }
              }
            } else {
              // Fallback to /approval_stages or /approvals
              for (const altPath of [
                `/api/v3/requests/${encId}/approval_stages`,
                `/api/v3/requests/${encId}/approvals`,
              ]) {
                if (Date.now() >= deadlineAt - 600) break;
                const cand = await fetchSdpGetWithFallback(
                  connector.id,
                  altPath,
                  50,
                  Math.min(2500, Math.max(900, deadlineAt - Date.now() - 300))
                ).catch(() => null);
                const cErr = cand
                  ? extractSdpResponseError(cand.data, cand.httpCode, cand.rawText)
                  : 'failed';
                if (cand?.ok && !cErr) {
                  const topRows: any[] =
                    (Array.isArray(cand.data?.approvals) ? cand.data.approvals : null) ??
                    (Array.isArray(cand.data?.approval_stages)
                      ? cand.data.approval_stages
                      : null) ??
                    (Array.isArray(cand.data?.stages) ? cand.data.stages : null) ??
                    [];
                  for (const entry of topRows) {
                    const subs = Array.isArray(entry?.approvals) ? entry.approvals : [entry];
                    for (const sub of subs) {
                      const sName = String(
                        sub?.status?.name ??
                          sub?.status ??
                          sub?.approval_status?.name ??
                          sub?.approval_status ??
                          entry?.status?.name ??
                          entry?.status ??
                          ''
                      ).trim();
                      const st = classifyApprovalState(sName);
                      const sTs = parseSdpTimestamp(
                        sub?.sent_on ??
                          sub?.sent_time ??
                          sub?.created_time ??
                          entry?.created_time ??
                          entry?.sent_on
                      );
                      const aTs = parseSdpTimestamp(
                        sub?.action_taken_on ??
                          sub?.approval_action_time ??
                          sub?.acted_on ??
                          sub?.action_time ??
                          sub?.responded_time ??
                          sub?.updated_time
                      );
                      const apName = String(
                        sub?.approver?.name ?? sub?.user?.name ?? sub?.approver_name ?? sub?.user_name ?? ''
                      ).trim();
                      parsedApprovalEntries.push({
                        statusName: sName,
                        state: st,
                        approverName: apName,
                        sentMs: sTs.ms,
                        actedMs: aTs.ms,
                      });
                    }
                  }
                  break;
                }
              }
            }

            if (parsedApprovalEntries.length > 0) {
              const sum = extractApprovalsSummaryFromList(
                parsedApprovalEntries,
                rawDetApprovalStatus
              );
              item.hasApproval = sum.hasApproval;
              item.approvalState = sum.approvalState;
              item.approvalStatusName = sum.approvalStatusName;
              item.approverNames = sum.approverNames;
              item.approvalSentAtMs = sum.approvalSentAtMs ?? histApprovalSentMs;
              item.approvalActedAtMs = sum.approvalActedAtMs ?? histApprovalActedMs;
            } else if (histApprovalSentMs || histApprovalActedMs) {
              item.hasApproval = true;
              if (histApprovalState !== 'none') item.approvalState = histApprovalState;
              item.approvalSentAtMs = item.approvalSentAtMs ?? histApprovalSentMs;
              item.approvalActedAtMs = item.approvalActedAtMs ?? histApprovalActedMs;
            }

            item.hasApprovalChecked = true;
          } else {
            // Merge any history approval timestamps discovered
            if (histApprovalSentMs && !item.approvalSentAtMs) {
              item.approvalSentAtMs = histApprovalSentMs;
            }
            if (histApprovalActedMs && !item.approvalActedAtMs) {
              item.approvalActedAtMs = histApprovalActedMs;
            }
            if (histApprovalState !== 'none' && item.approvalState === 'none') {
              item.approvalState = histApprovalState;
            }
          }

          item.hasFirstResponseChecked = true;

          const cacheKey = `${connector.id}::${item.tk.id}`;
          userTicketLifecycleCache.set(cacheKey, {
            expiresAt: Date.now() + TICKET_ENRICH_CACHE_TTL_MS,
            firstResponseAtMs: item.firstResponseAtMs,
            hasFirstResponseChecked: true,
            hasApproval: item.hasApproval,
            approvalState: item.approvalState,
            approvalStatusName: item.approvalStatusName,
            approverNames: item.approverNames,
            approvalSentAtMs: item.approvalSentAtMs,
            approvalActedAtMs: item.approvalActedAtMs,
            hasApprovalChecked: item.hasApprovalChecked,
          });

          const existingEnr = reportTicketEnrichCache.get(cacheKey);
          if (existingEnr) {
            if (item.hasTagsData || item.tags.length > 0) {
              existingEnr.tags = item.tags;
              existingEnr.hasTagsApiData = true;
            }
            if (item.resolvedAtMs && !existingEnr.resolvedAtMs) {
              existingEnr.resolvedAtMs = item.resolvedAtMs;
            }
            if (item.firstResponseAtMs && !existingEnr.firstResponseAtMs) {
              existingEnr.firstResponseAtMs = item.firstResponseAtMs;
            }
            if (item.isReopened) {
              existingEnr.isReopened = true;
              existingEnr.reopenedCount = Math.max(existingEnr.reopenedCount, item.reopenedCount);
            }
            if (item.hasHistoryData) {
              existingEnr.hasHistoryApiData = true;
            }
          }
        } catch {
          // Non-fatal
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(ENRICH_CONC, enrichQueue.length) }, () => worker())
    );
  }
  connectorReportProbeCache.set(connector.id, probeState);

  // Step 4: Build complete aggregations & return User Ticket History payload
  let resolvedTickets = 0;
  let openTickets = 0;
  let reopenedTickets = 0;
  let overdueTickets = 0;
  let unrepliedTickets = 0;
  let minCreatedMs: number | null = null;
  let minCreatedIso: string | null = null;
  let minCreatedDisp = '';
  let maxCreatedMs: number | null = null;
  let maxCreatedIso: string | null = null;
  let maxCreatedDisp = '';
  let resHoursSum = 0;
  let resHoursCnt = 0;

  // Lifecycle & Approval analytical accumulators (strictly from real timestamps)
  let frHoursSum = 0;
  let frHoursCnt = 0;
  let tToAppSentSum = 0;
  let tToAppSentCnt = 0;
  let frToAppSentSum = 0;
  let frToAppSentCnt = 0;
  let appDecisionSum = 0;
  let appDecisionCnt = 0;
  let withApprovalCount = 0;
  let approvedCount = 0;
  let pendingApprovalCount = 0;
  let rejectedApprovalCount = 0;

  const dispatchDelayBuckets = {
    within2h: 0,
    gt2To4h: 0,
    gt4To5h: 0,
    gt5h: 0,
    gt2hTotal: 0,
    gt4hTotal: 0,
    gt5hTotal: 0,
  };
  const decisionDelayBuckets = {
    within2h: 0,
    gt2To4h: 0,
    gt4To5h: 0,
    gt5To24h: 0,
    gt24h: 0,
    gt2hTotal: 0,
    gt4hTotal: 0,
    gt5hTotal: 0,
    gt24hTotal: 0,
  };

  const nowMs = Date.now();
  const round1 = (v: number) => Math.round(v * 10) / 10;

  const tagCounts = new Map<string, { tagName: string; count: number }>();
  const catCounts = new Map<string, { category: string; count: number }>();
  const techCounts = new Map<string, { technicianName: string; totalCount: number; resolvedCount: number }>();
  const statusCounts = new Map<string, { statusName: string; bucket: SdpStatusBucket; count: number }>();
  const priorityCounts = new Map<string, { priorityName: string; count: number }>();
  const monthCounts = new Map<string, { monthKey: string; submittedCount: number; resolvedCount: number }>();

  const rows: SdpUserTicketRow[] = [];

  // Fill selectedUser fallback from first matching ticket if requester directory had no entry
  let resolvedProfile: SdpUserDirectoryEntry | null = selectedUser;
  if (!resolvedProfile && (normalizedRows.length > 0 || firstMatchedTicketForProfile)) {
    const firstTk = normalizedRows[0]?.tk || firstMatchedTicketForProfile!;
    resolvedProfile = {
      id: firstTk.requester?.id || '',
      name: firstTk.requester?.name || cleanQuery,
      email: firstTk.requester?.email || '',
      department: firstTk.requester?.department || '',
    };
  }

  for (const item of normalizedRows) {
    const tk = item.tk;
    const isClosed = Boolean(tk.status.isClosed);
    if (isClosed) resolvedTickets++;
    else openTickets++;
    if (item.isReopened) reopenedTickets++;
    if (tk.isOverdue) overdueTickets++;
    if (tk.hasUnrepliedResponse) unrepliedTickets++;

    if (tk.createdAtMs) {
      if (minCreatedMs === null || tk.createdAtMs < minCreatedMs) {
        minCreatedMs = tk.createdAtMs;
        minCreatedIso = tk.createdAt;
        minCreatedDisp = tk.createdDisplay;
      }
      if (maxCreatedMs === null || tk.createdAtMs > maxCreatedMs) {
        maxCreatedMs = tk.createdAtMs;
        maxCreatedIso = tk.createdAt;
        maxCreatedDisp = tk.createdDisplay;
      }
    }

    let resolutionHours: number | null = null;
    if (isClosed && tk.createdAtMs && (item.resolvedAtMs || tk.lastResponseAtMs || tk.lastUpdatedAtMs)) {
      const endMs = item.resolvedAtMs || tk.lastUpdatedAtMs || tk.lastResponseAtMs || tk.createdAtMs;
      if (endMs >= tk.createdAtMs) {
        resolutionHours = round1((endMs - tk.createdAtMs) / 3_600_000);
        resHoursSum += resolutionHours;
        resHoursCnt++;
      }
    }

    const frFormatted = formatSdpMs(item.firstResponseAtMs);
    const appSentFormatted = formatSdpMs(item.approvalSentAtMs);
    const appActedFormatted = formatSdpMs(item.approvalActedAtMs);

    let firstResponseHours: number | null = null;
    if (tk.createdAtMs && item.firstResponseAtMs && item.firstResponseAtMs >= tk.createdAtMs) {
      firstResponseHours = round1((item.firstResponseAtMs - tk.createdAtMs) / 3_600_000);
      frHoursSum += firstResponseHours;
      frHoursCnt++;
    }

    if (item.hasApproval) {
      withApprovalCount++;
      if (item.approvalState === 'approved') approvedCount++;
      else if (item.approvalState === 'pending') pendingApprovalCount++;
      else if (item.approvalState === 'rejected') rejectedApprovalCount++;
    }

    let ticketToApprovalSentHours: number | null = null;
    if (tk.createdAtMs && item.approvalSentAtMs && item.approvalSentAtMs >= tk.createdAtMs) {
      ticketToApprovalSentHours = round1((item.approvalSentAtMs - tk.createdAtMs) / 3_600_000);
      tToAppSentSum += ticketToApprovalSentHours;
      tToAppSentCnt++;

      if (ticketToApprovalSentHours <= 2) {
        dispatchDelayBuckets.within2h++;
      } else if (ticketToApprovalSentHours <= 4) {
        dispatchDelayBuckets.gt2To4h++;
        dispatchDelayBuckets.gt2hTotal++;
      } else if (ticketToApprovalSentHours <= 5) {
        dispatchDelayBuckets.gt4To5h++;
        dispatchDelayBuckets.gt2hTotal++;
        dispatchDelayBuckets.gt4hTotal++;
      } else {
        dispatchDelayBuckets.gt5h++;
        dispatchDelayBuckets.gt2hTotal++;
        dispatchDelayBuckets.gt4hTotal++;
        dispatchDelayBuckets.gt5hTotal++;
      }
    }

    let firstResponseToApprovalSentHours: number | null = null;
    if (
      item.firstResponseAtMs &&
      item.approvalSentAtMs &&
      item.approvalSentAtMs >= item.firstResponseAtMs
    ) {
      firstResponseToApprovalSentHours = round1(
        (item.approvalSentAtMs - item.firstResponseAtMs) / 3_600_000
      );
      frToAppSentSum += firstResponseToApprovalSentHours;
      frToAppSentCnt++;
    }

    let approvalDecisionHours: number | null = null;
    if (
      item.approvalSentAtMs &&
      item.approvalActedAtMs &&
      item.approvalActedAtMs >= item.approvalSentAtMs
    ) {
      approvalDecisionHours = round1((item.approvalActedAtMs - item.approvalSentAtMs) / 3_600_000);
      appDecisionSum += approvalDecisionHours;
      appDecisionCnt++;

      if (approvalDecisionHours <= 2) {
        decisionDelayBuckets.within2h++;
      } else if (approvalDecisionHours <= 4) {
        decisionDelayBuckets.gt2To4h++;
        decisionDelayBuckets.gt2hTotal++;
      } else if (approvalDecisionHours <= 5) {
        decisionDelayBuckets.gt4To5h++;
        decisionDelayBuckets.gt2hTotal++;
        decisionDelayBuckets.gt4hTotal++;
      } else if (approvalDecisionHours <= 24) {
        decisionDelayBuckets.gt5To24h++;
        decisionDelayBuckets.gt2hTotal++;
        decisionDelayBuckets.gt4hTotal++;
        decisionDelayBuckets.gt5hTotal++;
      } else {
        decisionDelayBuckets.gt24h++;
        decisionDelayBuckets.gt2hTotal++;
        decisionDelayBuckets.gt4hTotal++;
        decisionDelayBuckets.gt5hTotal++;
        decisionDelayBuckets.gt24hTotal++;
      }
    }

    let isApprovalPendingWaitHours: number | null = null;
    if (
      item.approvalSentAtMs &&
      !item.approvalActedAtMs &&
      item.approvalState === 'pending' &&
      nowMs >= item.approvalSentAtMs
    ) {
      isApprovalPendingWaitHours = round1((nowMs - item.approvalSentAtMs) / 3_600_000);
    }

    for (const tg of item.tags) {
      const k = tg.toLowerCase();
      const prev = tagCounts.get(k);
      if (prev) prev.count++;
      else tagCounts.set(k, { tagName: tg, count: 1 });
    }

    if (tk.category) {
      const k = tk.category.toLowerCase();
      const prev = catCounts.get(k);
      if (prev) prev.count++;
      else catCounts.set(k, { category: tk.category, count: 1 });
    }

    if (!tk.technician.isUnassigned) {
      const k = tk.technician.name.toLowerCase();
      let tc = techCounts.get(k);
      if (!tc) {
        tc = { technicianName: tk.technician.name, totalCount: 0, resolvedCount: 0 };
        techCounts.set(k, tc);
      }
      tc.totalCount++;
      if (isClosed) tc.resolvedCount++;
    }

    const stKey = tk.status.name.toLowerCase();
    let st = statusCounts.get(stKey);
    if (!st) {
      st = { statusName: tk.status.name, bucket: tk.status.bucket, count: 0 };
      statusCounts.set(stKey, st);
    }
    st.count++;

    const prName = tk.priority.name && tk.priority.name !== '-' ? tk.priority.name : 'Unassigned';
    const prKey = prName.toLowerCase();
    let pr = priorityCounts.get(prKey);
    if (!pr) {
      pr = { priorityName: prName, count: 0 };
      priorityCounts.set(prKey, pr);
    }
    pr.count++;

    if (tk.createdAtMs) {
      const d = new Date(tk.createdAtMs);
      const mKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      let mc = monthCounts.get(mKey);
      if (!mc) {
        mc = { monthKey: mKey, submittedCount: 0, resolvedCount: 0 };
        monthCounts.set(mKey, mc);
      }
      mc.submittedCount++;
      if (isClosed) mc.resolvedCount++;
    }

    rows.push({
      id: tk.id,
      displayId: tk.displayId,
      subject: tk.subject,
      shortDescription: tk.shortDescription,
      statusName: tk.status.name,
      statusBucket: tk.status.bucket,
      isClosed,
      priorityName: tk.priority.name,
      technicianId: tk.technician.id,
      technicianName: tk.technician.name,
      isUnassigned: tk.technician.isUnassigned,
      groupName: tk.group.name,
      category: tk.category,
      subcategory: tk.subcategory,
      requestType: tk.requestType,
      site: tk.site,
      createdAt: tk.createdAt,
      createdAtMs: tk.createdAtMs,
      createdDisplay: tk.createdDisplay,
      firstResponseAt: frFormatted.iso,
      firstResponseAtMs: item.firstResponseAtMs,
      firstResponseDisplay: frFormatted.display,
      resolvedAt: item.resolvedAt,
      resolvedAtMs: item.resolvedAtMs,
      resolvedDisplay: item.resolvedDisplay,
      lastResponseAt: tk.lastResponseAt,
      lastResponseAtMs: tk.lastResponseAtMs,
      lastResponseDisplay: tk.lastResponseDisplay,
      dueByAt: tk.dueByAt,
      dueByAtMs: tk.dueByAtMs,
      isOverdue: tk.isOverdue,
      isFirstResponseOverdue: tk.isFirstResponseOverdue,
      isReopened: item.isReopened,
      reopenedCount: item.reopenedCount,
      hasNotes: tk.hasNotes,
      hasConversation: tk.hasConversation,
      hasUnrepliedResponse: tk.hasUnrepliedResponse,
      tags: item.tags,
      firstResponseHours,
      hasApproval: item.hasApproval,
      approvalState: item.approvalState,
      approvalStatusName: item.approvalStatusName,
      approverNames: item.approverNames,
      approvalSentAt: appSentFormatted.iso,
      approvalSentAtMs: item.approvalSentAtMs,
      approvalSentDisplay: appSentFormatted.display,
      approvalActedAt: appActedFormatted.iso,
      approvalActedAtMs: item.approvalActedAtMs,
      approvalActedDisplay: appActedFormatted.display,
      ticketToApprovalSentHours,
      firstResponseToApprovalSentHours,
      approvalDecisionHours,
      isApprovalPendingWaitHours,
      resolutionHours,
    });
  }

  const totalTickets = rows.length;
  const pctVal = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);
  const activeDaysSpan =
    minCreatedMs && maxCreatedMs
      ? Math.max(1, Math.ceil((maxCreatedMs - minCreatedMs) / 86_400_000))
      : totalTickets > 0
      ? 1
      : 0;

  if (truncated) {
    warnings.push(
      `History scan stopped after ${scannedCount} requests due to API timeout budget; older archived tickets beyond this scan limit may not be shown.`
    );
  }

  const lifecycleAnalytics: SdpUserLifecycleAnalytics = {
    averages: {
      ticketToFirstResponseHours: frHoursCnt > 0 ? round1(frHoursSum / frHoursCnt) : null,
      ticketToApprovalSentHours: tToAppSentCnt > 0 ? round1(tToAppSentSum / tToAppSentCnt) : null,
      firstResponseToApprovalSentHours:
        frToAppSentCnt > 0 ? round1(frToAppSentSum / frToAppSentCnt) : null,
      approvalSentToApprovedHours: appDecisionCnt > 0 ? round1(appDecisionSum / appDecisionCnt) : null,
      ticketToResolutionHours: resHoursCnt > 0 ? round1(resHoursSum / resHoursCnt) : null,
      withFirstResponseCount: frHoursCnt,
      withApprovalCount,
      withApprovalSentCount: tToAppSentCnt,
      approvedCount,
      pendingApprovalCount,
      rejectedApprovalCount,
    },
    dispatchDelayBuckets,
    decisionDelayBuckets,
  };

  return {
    connector: {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      baseUrl: connector.baseUrl,
    },
    generatedAt: new Date().toISOString(),
    latencyMs: Math.max(1, Date.now() - startedAt),
    query: cleanQuery,
    dateRangePreset: effectivePreset,
    rangeStartIso: dateWin.minDateMs ? new Date(dateWin.minDateMs).toISOString() : null,
    rangeEndIso: dateWin.maxDateMs ? new Date(dateWin.maxDateMs).toISOString() : null,
    allTimeTotalMatched,
    matchedUsers: matchedUsers.slice(0, 25),
    selectedUser: resolvedProfile,
    assignedAssets,
    totalFound: totalTickets,
    scannedCount,
    totalAvailableInSdp,
    truncated,
    scanSource,
    summary: {
      totalTickets,
      resolvedTickets,
      openTickets,
      reopenedTickets,
      reopenedRatePct: pctVal(reopenedTickets, totalTickets),
      overdueTickets,
      unrepliedTickets,
      firstTicketAt: minCreatedIso,
      firstTicketDisplay: minCreatedDisp,
      lastTicketAt: maxCreatedIso,
      lastTicketDisplay: maxCreatedDisp,
      avgResolutionHours:
        resHoursCnt > 0 ? round1(resHoursSum / resHoursCnt) : null,
      resolutionRatePct: pctVal(resolvedTickets, totalTickets),
      activeDaysSpan,
    },
    lifecycleAnalytics,
    topTags: Array.from(tagCounts.values())
      .sort((a, b) => b.count - a.count || a.tagName.localeCompare(b.tagName))
      .slice(0, 12)
      .map((t) => ({
        tagName: t.tagName,
        ...(tagColorMap[t.tagName.toLowerCase()]
          ? { color: tagColorMap[t.tagName.toLowerCase()] }
          : {}),
        count: t.count,
        sharePct: pctVal(t.count, totalTickets),
      })),
    topCategories: Array.from(catCounts.values())
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
      .slice(0, 10)
      .map((c) => ({
        category: c.category,
        count: c.count,
        sharePct: pctVal(c.count, totalTickets),
      })),
    topTechnicians: Array.from(techCounts.values())
      .sort((a, b) => b.totalCount - a.totalCount || a.technicianName.localeCompare(b.technicianName))
      .slice(0, 10)
      .map((t) => ({
        technicianName: t.technicianName,
        totalCount: t.totalCount,
        resolvedCount: t.resolvedCount,
        sharePct: pctVal(t.totalCount, totalTickets),
      })),
    statusBreakdown: Array.from(statusCounts.values())
      .sort((a, b) => b.count - a.count)
      .map((s) => ({
        statusName: s.statusName,
        bucket: s.bucket,
        count: s.count,
        sharePct: pctVal(s.count, totalTickets),
      })),
    priorityBreakdown: Array.from(priorityCounts.values())
      .sort((a, b) => b.count - a.count)
      .map((p) => ({
        priorityName: p.priorityName,
        count: p.count,
        sharePct: pctVal(p.count, totalTickets),
      })),
    monthlyTrend: Array.from(monthCounts.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    ),
    tagColors: tagColorMap,
    tickets: rows,
    warnings,
  };
}


export async function updateSdpTicket(params: {
  connectorId: string;
  requestId: string;
  statusName?: string;
  statusId?: string;
  technicianName?: string;
  technicianId?: string;
  unassign?: boolean;
  priorityName?: string;
  priorityId?: string;
  groupName?: string;
  groupId?: string;
}): Promise<SdpTicketItem> {
  const cleanId = String(params.requestId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) {
    throw new SdpApiServiceError('Invalid ServiceDesk Plus ticket ID.', 400, 'شناسه تیکت معتبر نیست.');
  }

  const requestPatch: Record<string, any> = {};
  if (params.statusId || params.statusName) {
    requestPatch.status = params.statusId
      ? { id: params.statusId }
      : { name: params.statusName };
  }
  if (params.unassign) {
    requestPatch.technician = null;
  } else if (params.technicianId && params.technicianId !== '__unassigned__') {
    requestPatch.technician = { id: params.technicianId };
  } else if (params.technicianName && params.technicianName !== 'Unassigned') {
    requestPatch.technician = { name: params.technicianName };
  }
  if (params.priorityId || params.priorityName) {
    requestPatch.priority = params.priorityId
      ? { id: params.priorityId }
      : { name: params.priorityName };
  }
  if (params.groupId || params.groupName) {
    requestPatch.group = params.groupId ? { id: params.groupId } : { name: params.groupName };
  }

  if (Object.keys(requestPatch).length === 0) {
    throw new SdpApiServiceError('No ticket update fields were provided.', 400, 'هیچ فیلدی برای ویرایش تیکت ارسال نشده است.');
  }

  const data = await sendSdpMutation(
    params.connectorId,
    'PUT',
    `/api/v3/requests/${encodeURIComponent(cleanId)}`,
    { request: requestPatch }
  );

  invalidateSdpOverviewCache(params.connectorId);

  if (data?.request) {
    return normalizeSdpTicket(data.request);
  }
  const detail = await fetchSdpTicketDetail({
    connectorId: params.connectorId,
    requestId: cleanId,
  });
  return detail.ticket;
}

export async function replyOrNoteSdpTicket(params: {
  connectorId: string;
  requestId: string;
  mode: 'reply' | 'note';
  content: string;
  toEmails?: string[];
  showToRequester?: boolean;
}): Promise<{ ok: true }> {
  const cleanId = String(params.requestId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) {
    throw new SdpApiServiceError('Invalid ServiceDesk Plus ticket ID.', 400, 'شناسه تیکت معتبر نیست.');
  }
  const content = String(params.content || '').trim();
  if (!content) {
    throw new SdpApiServiceError('Message content is required.', 400, 'متن پاسخ یا یادداشت الزامی است.');
  }

  if (params.mode === 'note') {
    await sendSdpMutation(
      params.connectorId,
      'POST',
      `/api/v3/requests/${encodeURIComponent(cleanId)}/notes`,
      {
        note: {
          description: content,
          show_to_requester: Boolean(params.showToRequester),
        },
      }
    );
  } else {
    const cleanTo = Array.isArray(params.toEmails)
      ? params.toEmails.map((e) => String(e || '').trim()).filter(Boolean)
      : [];
    const replyPayload: Record<string, any> = {
      description: content,
    };
    if (cleanTo.length > 0) {
      replyPayload.to = cleanTo;
    }
    try {
      await sendSdpMutation(
        params.connectorId,
        'POST',
        `/api/v3/requests/${encodeURIComponent(cleanId)}/replies`,
        { reply: replyPayload }
      );
    } catch (replyErr: any) {
      // Fallback for SDP builds that expect /conversations or public note
      if (replyErr instanceof SdpApiServiceError && replyErr.status === 404) {
        await sendSdpMutation(
          params.connectorId,
          'POST',
          `/api/v3/requests/${encodeURIComponent(cleanId)}/notes`,
          {
            note: {
              description: content,
              show_to_requester: true,
            },
          }
        );
      } else {
        throw replyErr;
      }
    }
  }

  invalidateSdpOverviewCache(params.connectorId);
  return { ok: true };
}

export async function createSdpTicket(params: {
  connectorId: string;
  subject: string;
  description: string;
  requesterName?: string;
  requesterEmail?: string;
  technicianName?: string;
  technicianId?: string;
  statusName?: string;
  priorityName?: string;
  groupName?: string;
}): Promise<SdpTicketItem> {
  const subject = String(params.subject || '').trim();
  if (!subject) {
    throw new SdpApiServiceError('Ticket subject is required.', 400, 'موضوع تیکت الزامی است.');
  }

  const reqPayload: Record<string, any> = {
    subject,
    description: String(params.description || '').trim() || subject,
  };

  if (params.requesterEmail || params.requesterName) {
    reqPayload.requester = {
      ...(params.requesterName ? { name: params.requesterName.trim() } : {}),
      ...(params.requesterEmail ? { email_id: params.requesterEmail.trim() } : {}),
    };
  }
  if (params.technicianId && params.technicianId !== '__unassigned__') {
    reqPayload.technician = { id: params.technicianId };
  } else if (params.technicianName && params.technicianName !== 'Unassigned') {
    reqPayload.technician = { name: params.technicianName };
  }
  if (params.statusName) {
    reqPayload.status = { name: params.statusName };
  }
  if (params.priorityName) {
    reqPayload.priority = { name: params.priorityName };
  }
  if (params.groupName) {
    reqPayload.group = { name: params.groupName };
  }

  const data = await sendSdpMutation(params.connectorId, 'POST', '/api/v3/requests', {
    request: reqPayload,
  });

  invalidateSdpOverviewCache(params.connectorId);

  if (!data?.request) {
    throw new SdpApiServiceError(
      'ServiceDesk Plus did not return the created ticket record.',
      502,
      'سرویس‌دسک‌پلاس رکورد تیکت جدید را بازنگرداند.'
    );
  }
  return normalizeSdpTicket(data.request);
}

// ============================================================================
// ManageEngine ServiceDesk Plus — Assets & Custody History (REST API v3)
// ============================================================================

export type SdpAssetStateBucket =
  | 'in_use'
  | 'in_store'
  | 'repair'
  | 'disposed'
  | 'other';

export interface SdpAssetItem {
  id: string;
  name: string;
  assetTag: string;
  barcode: string;
  serialNumber: string;
  assetType: string;
  productName: string;
  category: string;
  manufacturer: string;
  model: string;
  state: {
    id: string;
    name: string;
    bucket: SdpAssetStateBucket;
  };
  assignedUser: {
    id: string;
    name: string;
    email?: string;
    department?: string;
    isAssigned: boolean;
  };
  department: string;
  site: string;
  location: string;
  vendor: string;
  acquisitionDate: string | null;
  acquisitionDisplay: string;
  warrantyExpiry: string | null;
  warrantyExpiryMs: number | null;
  warrantyDisplay: string;
  isWarrantyExpired: boolean;
  isWarrantyExpiringSoon: boolean;
  cost: string;
  ipAddress: string;
  macAddress: string;
  ciId: string;
  description: string;
  updatedAt: string | null;
  updatedAtMs: number | null;
  updatedDisplay: string;
  udfPairs: Array<{ key: string; label: string; value: string }>;
  pastHolders?: string[];
  transferCount?: number;
}

export interface SdpAssetFacetItem {
  id: string;
  name: string;
  count: number;
  email?: string;
  department?: string;
  bucket?: SdpAssetStateBucket;
}

export interface SdpAssetsSyncStatusPayload extends ManageEngineAssetSyncSettingsRecord {
  isSyncing: boolean;
  cachedAssetsCount: number;
}

export interface SdpAssetsOverviewPayload {
  connector: {
    id: string;
    name: string;
    slug: string;
    baseUrl: string;
  };
  fetchedAt: string;
  latencyMs: number;
  dataSource?: 'database_cache' | 'live_sdp';
  syncStatus?: SdpAssetsSyncStatusPayload;
  totalAvailableInSdp: number;
  loadedCount: number;
  startIndex: number;
  nextStartIndex: number | null;
  hasMore: boolean;
  truncated: boolean;
  searchApplied: string;
  assets: SdpAssetItem[];
  summary: {
    total: number;
    inUse: number;
    inStore: number;
    underRepair: number;
    disposed: number;
    otherState: number;
    assignedCount: number;
    unassignedCount: number;
    uniqueUsersCount: number;
    uniqueTypesCount: number;
    warrantyExpiringSoon: number;
    warrantyExpired: number;
  };
  facets: {
    types: SdpAssetFacetItem[];
    products: SdpAssetFacetItem[];
    states: SdpAssetFacetItem[];
    users: SdpAssetFacetItem[];
    departments: SdpAssetFacetItem[];
    sites: SdpAssetFacetItem[];
  };
  warnings: string[];
}

export interface SdpAssetCustodyEvent {
  id: string;
  timestamp: string | null;
  timestampMs: number | null;
  displayTime: string;
  action: string;
  changedBy: string;
  fieldName: string;
  fromValue: string;
  toValue: string;
  isOwnershipChange: boolean;
  source?: string;
  details: string;
}

export interface SdpAssetCustodyHolderSpan {
  holderName: string;
  fromDisplay: string;
  untilDisplay: string;
  changedBy: string;
  details: string;
  source?: string;
}

export interface SdpAssetDetailPayload {
  asset: SdpAssetItem;
  currentHolder: string;
  currentHolderEmail: string;
  previousHolders: SdpAssetCustodyHolderSpan[];
  custodyTimeline: SdpAssetCustodyEvent[];
  allHistoryEvents: SdpAssetCustodyEvent[];
  historySource:
    | 'audit_history'
    | 'history'
    | 'cmdb_history'
    | 'inline'
    | 'panel_sync_diff'
    | 'unavailable';
  historySupported: boolean;
  historyProbeInfo?: {
    supported: boolean;
    reason: 'supported' | 'permission_denied' | 'endpoint_not_exposed' | 'live_unavailable';
    httpCode?: number | null;
    matchedEndpoint?: string;
  };
  rawFields: Array<{ label: string; value: string }>;
  warnings: string[];
}

function classifyAssetStateBucket(stateName: string): SdpAssetStateBucket {
  const s = stateName.trim().toLowerCase();
  if (!s) return 'other';
  if (/(dispos|retir|scrap|decommission|lost|stolen|damaged beyond|اسقاط|خارج از رده)/i.test(s)) {
    return 'disposed';
  }
  if (/(repair|maint|service|broken|fault|تعمیر|خراب)/i.test(s)) {
    return 'repair';
  }
  if (/(store|stock|spare|available|inventory|warehouse|انبار|آزاد|موجود)/i.test(s)) {
    return 'in_store';
  }
  if (/(in use|in_use|assigned|active|deploy|issued|operational|در حال استفاده|تحویل|فعال)/i.test(s)) {
    return 'in_use';
  }
  return 'other';
}

function extractSdpNamedValue(val: any, depth = 0): string {
  if (val === null || val === undefined || depth > 3) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (Array.isArray(val)) {
    return val.map((item) => extractSdpNamedValue(item, depth + 1)).filter(Boolean).join(', ');
  }
  if (typeof val === 'object') {
    if (val.display_value !== undefined && typeof val.display_value !== 'object') {
      return String(val.display_value).trim();
    }
    if (val.full_name !== undefined && typeof val.full_name !== 'object') {
      return String(val.full_name).trim();
    }
    if (val.name !== undefined && typeof val.name !== 'object') {
      return String(val.name).trim();
    }
    if (val.label !== undefined && typeof val.label !== 'object') {
      return String(val.label).trim();
    }
    if (val.value !== undefined) {
      if (typeof val.value !== 'object') return String(val.value).trim();
      const nested = extractSdpNamedValue(val.value, depth + 1);
      if (nested) return nested;
    }
    for (const key of ['used_by', 'user', 'owner', 'assigned_to', 'associated_user', 'department', 'state', 'site']) {
      if (val[key] !== undefined) {
        const nested = extractSdpNamedValue(val[key], depth + 1);
        if (nested) return nested;
      }
    }
    if (val.email_id !== undefined && typeof val.email_id !== 'object') {
      return String(val.email_id).trim();
    }
  }
  return '';
}

function prettifyUdfKey(key: string): string {
  return key
    .replace(/^udf_(?:sline|mline|char|long|double|date|pick)_/i, '')
    .replace(/^udf_/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

function normalizeSdpAsset(raw: any): SdpAssetItem {
  const id = String(raw?.id ?? raw?.asset_id ?? raw?.resource_id ?? '').trim();
  const name =
    htmlToSafePlainText(
      raw?.name ?? raw?.asset_name ?? raw?.resource_name ?? raw?.display_name ?? `#${id}`,
      240
    ) || `#${id}`;

  const assetTag = String(
    raw?.asset_tag ?? raw?.asset_code ?? raw?.tag ?? raw?.barcode ?? ''
  ).trim();
  const barcode = String(raw?.barcode ?? raw?.asset_tag ?? '').trim();
  const serialNumber = String(
    raw?.serial_number ??
      raw?.serial_no ??
      raw?.serial ??
      raw?.service_tag ??
      raw?.workstation?.serial_number ??
      raw?.workstation?.service_tag ??
      ''
  ).trim();

  const udfPairs: Array<{ key: string; label: string; value: string }> = [];
  if (raw?.udf_fields && typeof raw.udf_fields === 'object') {
    for (const [k, v] of Object.entries(raw.udf_fields)) {
      const formatted = extractSdpNamedValue(v);
      if (formatted) {
        udfPairs.push({
          key: k,
          label: prettifyUdfKey(k) || k,
          value: formatted,
        });
      }
    }
  }

  const productName = extractSdpNamedValue(raw?.product) || String(raw?.product_name || '').trim();
  const productTypeName =
    extractSdpNamedValue(raw?.product_type) ||
    extractSdpNamedValue(raw?.product?.product_type) ||
    extractSdpNamedValue(raw?.asset_type) ||
    extractSdpNamedValue(raw?.type);
  const categoryName =
    extractSdpNamedValue(raw?.category) ||
    extractSdpNamedValue(raw?.product?.category) ||
    productTypeName;

  const assetType = (productTypeName || categoryName || productName || 'Unclassified').trim();
  const udfManufacturer = udfPairs.find((u) =>
    /\b(manufacturer|make|brand|سازنده|برند)\b/i.test(`${u.key} ${u.label}`)
  );
  const manufacturer =
    extractSdpNamedValue(raw?.manufacturer) ||
    extractSdpNamedValue(raw?.product?.manufacturer) ||
    extractSdpNamedValue(raw?.workstation?.manufacturer) ||
    extractSdpNamedValue(raw?.hardware?.manufacturer) ||
    udfManufacturer?.value ||
    extractSdpNamedValue(raw?.vendor);

  const udfModel = udfPairs.find((u) => /\b(model|مدل)\b/i.test(`${u.key} ${u.label}`));
  const distinctProductModel =
    productName && productName.toLowerCase() !== assetType.toLowerCase() ? productName : '';
  const model =
    extractSdpNamedValue(raw?.model) ||
    extractSdpNamedValue(raw?.model_no) ||
    extractSdpNamedValue(raw?.model_name) ||
    extractSdpNamedValue(raw?.product_model) ||
    extractSdpNamedValue(raw?.workstation?.model) ||
    extractSdpNamedValue(raw?.workstation?.model_no) ||
    extractSdpNamedValue(raw?.hardware?.model) ||
    extractSdpNamedValue(raw?.computer?.model) ||
    String(raw?.product?.part_no ?? '').trim() ||
    distinctProductModel ||
    udfModel?.value ||
    '';

  const stateObj =
    raw?.state && typeof raw.state === 'object'
      ? raw.state
      : raw?.asset_state && typeof raw.asset_state === 'object'
      ? raw.asset_state
      : null;
  const stateName =
    String(
      stateObj?.name ??
        extractSdpNamedValue(raw?.state ?? raw?.asset_state ?? raw?.status) ??
        'Unknown'
    ).trim() || 'Unknown';
  const stateId = String(stateObj?.id ?? stateName).trim();
  const bucket = classifyAssetStateBucket(stateName);

  // Extract custodian / owner / used_by defensively
  const rawUserCandidate =
    raw?.used_by ??
    raw?.user ??
    raw?.associated_user ??
    raw?.owner ??
    raw?.owned_by ??
    raw?.assigned_to ??
    null;
  const userObj = Array.isArray(rawUserCandidate)
    ? rawUserCandidate[0]
    : rawUserCandidate && typeof rawUserCandidate === 'object'
    ? rawUserCandidate
    : null;
  const userNameRaw = String(
    userObj?.name ??
      userObj?.full_name ??
      userObj?.display_name ??
      (typeof rawUserCandidate === 'string' ? rawUserCandidate : '')
  ).trim();
  const userIdRaw = String(userObj?.id ?? '').trim();
  const userEmail = String(userObj?.email_id ?? userObj?.email ?? '').trim() || undefined;
  const isUserAssigned =
    Boolean(userNameRaw) && !/^(unassigned|none|-|null|n\/a)$/i.test(userNameRaw);

  const deptFromAsset = extractSdpNamedValue(raw?.department);
  const deptFromUser = extractSdpNamedValue(userObj?.department);
  const department = (deptFromAsset || deptFromUser || '').trim();

  const assignedUser = {
    id: isUserAssigned ? userIdRaw || userNameRaw.toLowerCase() : '__unassigned__',
    name: isUserAssigned ? userNameRaw : 'Unassigned',
    email: userEmail,
    department: deptFromUser || deptFromAsset || undefined,
    isAssigned: isUserAssigned,
  };

  const site = extractSdpNamedValue(raw?.site);
  const location = extractSdpNamedValue(raw?.location ?? raw?.org_location);
  const vendor = extractSdpNamedValue(raw?.vendor);

  const acquisition = parseSdpTimestamp(raw?.acquisition_date ?? raw?.purchase_date);
  const warranty = parseSdpTimestamp(
    raw?.warranty_expiry ?? raw?.warranty_expiry_date ?? raw?.expiry_date
  );
  const updated = parseSdpTimestamp(
    raw?.last_updated_time ?? raw?.updated_time ?? raw?.modified_time ?? raw?.created_time
  );

  const nowMs = Date.now();
  const soonWindowMs = 45 * 24 * 60 * 60 * 1000;
  const isWarrantyExpired = warranty.ms !== null && warranty.ms < nowMs;
  const isWarrantyExpiringSoon =
    warranty.ms !== null && warranty.ms >= nowMs && warranty.ms <= nowMs + soonWindowMs;

  const rawCost = raw?.purchase_cost ?? raw?.cost ?? raw?.asset_cost ?? '';
  let cost = '';
  if (rawCost !== null && rawCost !== undefined && rawCost !== '') {
    if (typeof rawCost === 'object') {
      cost = String(rawCost.display_value ?? rawCost.value ?? '').trim();
    } else {
      cost = String(rawCost).trim();
    }
  }

  const ipAddress = String(
    raw?.ip_address ?? raw?.ipaddress ?? raw?.workstation?.ip_address ?? ''
  ).trim();
  const macAddress = String(
    raw?.mac_address ?? raw?.macaddress ?? raw?.workstation?.mac_address ?? ''
  ).trim();
  const ciId = String(raw?.ci?.id ?? raw?.ci_id ?? '').trim();
  const description = htmlToSafePlainText(raw?.description ?? raw?.comments ?? '', 2000);

  return {
    id,
    name,
    assetTag,
    barcode,
    serialNumber,
    assetType,
    productName: productName || assetType,
    category: categoryName,
    manufacturer,
    model,
    state: {
      id: stateId,
      name: stateName,
      bucket,
    },
    assignedUser,
    department,
    site,
    location,
    vendor,
    acquisitionDate: acquisition.iso,
    acquisitionDisplay: acquisition.display,
    warrantyExpiry: warranty.iso,
    warrantyExpiryMs: warranty.ms,
    warrantyDisplay: warranty.display,
    isWarrantyExpired,
    isWarrantyExpiringSoon,
    cost,
    ipAddress,
    macAddress,
    ciId,
    description,
    updatedAt: updated.iso,
    updatedAtMs: updated.ms,
    updatedDisplay: updated.display,
    udfPairs,
  };
}

function assetMatchesSearchQuery(
  asset: SdpAssetItem,
  query: string,
  pastHolders?: string[]
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const fields = [
    asset.id,
    asset.name,
    asset.assetTag,
    asset.barcode,
    asset.serialNumber,
    asset.assetType,
    asset.productName,
    asset.category,
    asset.manufacturer,
    asset.model,
    asset.state.name,
    asset.assignedUser.name,
    asset.assignedUser.email || '',
    asset.department,
    asset.site,
    asset.location,
    asset.ipAddress,
    asset.macAddress,
    ...(pastHolders || []),
    ...asset.udfPairs.map((u) => `${u.label} ${u.value}`),
  ];
  return fields.some((f) => f && f.toLowerCase().includes(q));
}

function summarizeAssetsPayload(params: {
  connector: { id: string; name: string; slug: string; baseUrl: string };
  assets: SdpAssetItem[];
  fetchedAt: string;
  latencyMs: number;
  totalAvailableInSdp: number;
  startIndex: number;
  nextStartIndex: number | null;
  hasMore: boolean;
  truncated: boolean;
  searchApplied: string;
  warnings: string[];
  dataSource: 'database_cache' | 'live_sdp';
  syncStatus?: SdpAssetsSyncStatusPayload;
}): SdpAssetsOverviewPayload {
  const { assets } = params;
  const typeMap = new Map<string, SdpAssetFacetItem>();
  const productMap = new Map<string, SdpAssetFacetItem>();
  const stateMap = new Map<string, SdpAssetFacetItem>();
  const userMap = new Map<string, SdpAssetFacetItem>();
  const deptMap = new Map<string, SdpAssetFacetItem>();
  const siteMap = new Map<string, SdpAssetFacetItem>();

  let inUse = 0;
  let inStore = 0;
  let underRepair = 0;
  let disposed = 0;
  let otherState = 0;
  let assignedCount = 0;
  let unassignedCount = 0;
  let warrantyExpiringSoon = 0;
  let warrantyExpired = 0;

  for (const a of assets) {
    if (a.state.bucket === 'in_use') inUse++;
    else if (a.state.bucket === 'in_store') inStore++;
    else if (a.state.bucket === 'repair') underRepair++;
    else if (a.state.bucket === 'disposed') disposed++;
    else otherState++;

    if (a.assignedUser.isAssigned) assignedCount++;
    else unassignedCount++;

    if (a.isWarrantyExpired) warrantyExpired++;
    else if (a.isWarrantyExpiringSoon) warrantyExpiringSoon++;

    const tKey = a.assetType.toLowerCase();
    const tPrev = typeMap.get(tKey);
    if (tPrev) tPrev.count++;
    else typeMap.set(tKey, { id: tKey, name: a.assetType, count: 1 });

    if (a.productName) {
      const pKey = a.productName.toLowerCase();
      const pPrev = productMap.get(pKey);
      if (pPrev) pPrev.count++;
      else productMap.set(pKey, { id: pKey, name: a.productName, count: 1 });
    }

    const sKey = a.state.name.toLowerCase();
    const sPrev = stateMap.get(sKey);
    if (sPrev) sPrev.count++;
    else stateMap.set(sKey, { id: a.state.id, name: a.state.name, bucket: a.state.bucket, count: 1 });

    if (a.assignedUser.isAssigned) {
      const uKey = a.assignedUser.name.toLowerCase();
      const uPrev = userMap.get(uKey);
      if (uPrev) uPrev.count++;
      else {
        userMap.set(uKey, {
          id: a.assignedUser.id,
          name: a.assignedUser.name,
          email: a.assignedUser.email,
          department: a.assignedUser.department || a.department || undefined,
          count: 1,
        });
      }
    }

    if (a.department) {
      const dKey = a.department.toLowerCase();
      const dPrev = deptMap.get(dKey);
      if (dPrev) dPrev.count++;
      else deptMap.set(dKey, { id: dKey, name: a.department, count: 1 });
    }

    if (a.site) {
      const siteKey = a.site.toLowerCase();
      const sitePrev = siteMap.get(siteKey);
      if (sitePrev) sitePrev.count++;
      else siteMap.set(siteKey, { id: siteKey, name: a.site, count: 1 });
    }
  }

  return {
    connector: params.connector,
    fetchedAt: params.fetchedAt,
    latencyMs: params.latencyMs,
    dataSource: params.dataSource,
    ...(params.syncStatus ? { syncStatus: params.syncStatus } : {}),
    totalAvailableInSdp: Math.max(params.totalAvailableInSdp, assets.length),
    loadedCount: assets.length,
    startIndex: params.startIndex,
    nextStartIndex: params.nextStartIndex,
    hasMore: params.hasMore,
    truncated: params.truncated,
    searchApplied: params.searchApplied,
    assets,
    summary: {
      total: assets.length,
      inUse,
      inStore,
      underRepair,
      disposed,
      otherState,
      assignedCount,
      unassignedCount,
      uniqueUsersCount: userMap.size,
      uniqueTypesCount: typeMap.size,
      warrantyExpiringSoon,
      warrantyExpired,
    },
    facets: {
      types: Array.from(typeMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      products: Array.from(productMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      states: Array.from(stateMap.values()).sort((a, b) => b.count - a.count),
      users: Array.from(userMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      departments: Array.from(deptMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      sites: Array.from(siteMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    },
    warnings: params.warnings,
  };
}

export async function fetchSdpAssetsOverview(params: {
  connectorId: string;
  startIndex?: number;
  maxAssets?: number;
  search?: string;
  forceRefresh?: boolean;
}): Promise<SdpAssetsOverviewPayload> {
  const startedAt = Date.now();
  const OVERALL_DEADLINE_MS = 22_000;
  const deadlineAt = startedAt + OVERALL_DEADLINE_MS;
  const startIndex = Math.max(1, Math.floor(Number(params.startIndex) || 1));
  const maxAssets = Math.min(500, Math.max(50, Math.floor(Number(params.maxAssets) || 200)));
  const searchTerm = String(params.search || '').trim();
  const cacheKey = `${params.connectorId}::${startIndex}::${maxAssets}::${searchTerm.toLowerCase()}`;

  if (!params.forceRefresh) {
    const cached = assetsOverviewCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.payload;
    }
  }

  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const warnings: string[] = [];
  const pageSize = Math.min(100, maxAssets);
  const maxPages = Math.ceil(maxAssets / pageSize);
  const rawAssets: any[] = [];
  const seenIds = new Set<string>();
  let totalAvailableInSdp = 0;
  let truncated = false;

  type AssetQueryMode = 'search_multi' | 'with_count' | 'minimal' | 'bare';
  let activeMode: AssetQueryMode = searchTerm
    ? 'search_multi'
    : startIndex === 1
    ? 'with_count'
    : 'minimal';

  const runAssetsPage = async (
    mode: AssetQueryMode,
    cursorStart: number,
    timeoutMs: number
  ) => {
    let query: Record<string, string> | undefined;
    if (mode === 'search_multi' && searchTerm) {
      query = buildSdpInputQuery({
        row_count: pageSize,
        start_index: cursorStart,
        search_criteria: [
          { field: 'name', condition: 'contains', value: searchTerm },
          { field: 'asset_tag', condition: 'contains', value: searchTerm, logical_operator: 'OR' },
          { field: 'barcode', condition: 'contains', value: searchTerm, logical_operator: 'OR' },
          { field: 'serial_number', condition: 'contains', value: searchTerm, logical_operator: 'OR' },
        ],
      });
    } else if (mode === 'with_count') {
      query = buildSdpInputQuery({
        row_count: pageSize,
        start_index: cursorStart,
        get_total_count: true,
      });
    } else if (mode === 'minimal') {
      query = buildSdpInputQuery({
        row_count: pageSize,
        start_index: cursorStart,
      });
    }

    return invokeExternalApiConnector<any>(connector.id, {
      method: 'GET',
      relativePath: '/api/v3/assets',
      ...(query ? { query } : {}),
      headers: {
        Accept: SDP_ACCEPT_HEADER,
      },
      timeoutMs,
    });
  };

  const shouldFallbackQuery = (resp: InvokeExternalApiResponse<any>): boolean => {
    if (!resp.ok) {
      return (
        resp.httpCode === 400 ||
        resp.httpCode === 404 ||
        resp.httpCode === 406 ||
        resp.httpCode === 412 ||
        resp.httpCode === 415
      );
    }
    const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
    return Boolean(errMsg && !/auth|token|unauthorized|permission/i.test(errMsg));
  };

  const extractAssetRows = (data: any): any[] => {
    if (!data || typeof data !== 'object') return [];
    if (Array.isArray(data.assets)) return data.assets;
    if (Array.isArray(data.cmdb_assets)) return data.cmdb_assets;
    if (data.asset && typeof data.asset === 'object') return [data.asset];
    return [];
  };

  let firstPageResp: InvokeExternalApiResponse<any>;
  try {
    firstPageResp = await runAssetsPage(activeMode, startIndex, 14000);
    if (activeMode === 'search_multi' && shouldFallbackQuery(firstPageResp)) {
      activeMode = startIndex === 1 ? 'with_count' : 'minimal';
      firstPageResp = await runAssetsPage(activeMode, startIndex, 12000);
    }
    if (activeMode === 'with_count' && shouldFallbackQuery(firstPageResp)) {
      activeMode = 'minimal';
      firstPageResp = await runAssetsPage('minimal', startIndex, 12000);
    }
    if (activeMode === 'minimal' && shouldFallbackQuery(firstPageResp) && startIndex === 1) {
      const bareResp = await runAssetsPage('bare', 1, 11000);
      firstPageResp = bareResp;
      activeMode = 'bare';
    }
  } catch (err: any) {
    throw classifySdpConnectionError(err, connector.baseUrl);
  }

  const firstErr = extractSdpResponseError(
    firstPageResp.data,
    firstPageResp.httpCode,
    firstPageResp.rawText
  );
  if (!firstPageResp.ok || firstErr || !firstPageResp.data) {
    throw buildSdpResponseFailure(
      firstPageResp,
      connector.baseUrl,
      'Failed to load assets from ManageEngine ServiceDesk Plus',
      'خطا در دریافت لیست دارایی‌ها از ManageEngine ServiceDesk Plus',
      connector.authType
    );
  }

  // After page 1 obtains total_count, switch subsequent pages inside this batch to lightweight 'minimal'
  const pageLoopMode: AssetQueryMode = activeMode === 'with_count' ? 'minimal' : activeMode;

  const firstList = extractAssetRows(firstPageResp.data);
  const firstListInfo = firstPageResp.data.list_info || {};
  const parsedTotalCount = Number(firstListInfo.total_count || 0);
  totalAvailableInSdp =
    Number.isFinite(parsedTotalCount) && parsedTotalCount > 0 ? parsedTotalCount : 0;

  for (const r of firstList) {
    const aid = String(r?.id ?? r?.asset_id ?? r?.resource_id ?? '').trim();
    if (!aid || seenIds.has(aid)) continue;
    seenIds.add(aid);
    rawAssets.push(r);
  }

  let nextCursor = startIndex + firstList.length;
  let hasMore =
    activeMode !== 'bare' &&
    firstList.length > 0 &&
    (firstListInfo.has_more_rows === true ||
      (firstListInfo.has_more_rows !== false && firstList.length >= pageSize));

  if (totalAvailableInSdp > 0 && nextCursor - 1 >= totalAvailableInSdp) {
    hasMore = false;
  }

  let currentOffsetPage = 1;
  while (currentOffsetPage < maxPages && hasMore && rawAssets.length < maxAssets) {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs < 3500) {
      truncated = true;
      break;
    }

    const pairStarts: number[] = [];
    for (let k = 0; k < 2 && currentOffsetPage < maxPages; k++) {
      const candidateStart = startIndex + currentOffsetPage * pageSize;
      if (totalAvailableInSdp > 0 && candidateStart > totalAvailableInSdp) break;
      pairStarts.push(candidateStart);
      currentOffsetPage++;
    }
    if (pairStarts.length === 0) {
      hasMore = false;
      break;
    }

    try {
      const perTimeout = Math.min(10000, Math.max(3000, remainingMs - 1000));
      const pairResponses = await Promise.all(
        pairStarts.map((cs) => runAssetsPage(pageLoopMode, cs, perTimeout))
      );

      let keepPaging = true;
      for (let i = 0; i < pairResponses.length; i++) {
        const pageResp = pairResponses[i];
        const pageStart = pairStarts[i];
        const pageRows = extractAssetRows(pageResp.data);
        if (!pageResp.ok || pageRows.length === 0) {
          if (!pageResp.ok) {
            warnings.push(`Stopped batch at cursor ${pageStart} (HTTP ${pageResp.httpCode}).`);
          }
          keepPaging = false;
          hasMore = false;
          break;
        }

        let addedOnPage = 0;
        for (const r of pageRows) {
          const aid = String(r?.id ?? r?.asset_id ?? r?.resource_id ?? '').trim();
          if (!aid || seenIds.has(aid)) continue;
          seenIds.add(aid);
          rawAssets.push(r);
          addedOnPage++;
        }

        const pInfo = pageResp.data.list_info || {};
        if (Number(pInfo.total_count || 0) > 0 && totalAvailableInSdp === 0) {
          totalAvailableInSdp = Number(pInfo.total_count);
        }
        nextCursor = Math.max(nextCursor, pageStart + pageRows.length);

        const pageHasMore =
          addedOnPage > 0 &&
          (pInfo.has_more_rows === true ||
            (pInfo.has_more_rows !== false && pageRows.length >= pageSize));
        if (!pageHasMore || (totalAvailableInSdp > 0 && nextCursor - 1 >= totalAvailableInSdp)) {
          hasMore = false;
          keepPaging = false;
          break;
        }
      }
      if (!keepPaging) break;
    } catch (pageErr: any) {
      const unwrapped = unwrapNetworkError(pageErr);
      warnings.push(`Asset batch fetch notice: ${unwrapped.message || 'timeout'}`);
      break;
    }
  }

  if (hasMore) {
    truncated = true;
  }
  const nextStartIndex = hasMore ? nextCursor : null;

  let assets = rawAssets.slice(0, maxAssets).map(normalizeSdpAsset);
  if (searchTerm && activeMode !== 'search_multi') {
    assets = assets.filter((a) => assetMatchesSearchQuery(a, searchTerm));
  }

  // Persist freshly fetched batch + track any observed custodian diffs safely in DB
  try {
    await recordCustodyDiffsAndUpsertAssets(connector.id, assets, {
      markMissingInactive: !searchTerm && startIndex === 1 && !hasMore,
      sourceTag: 'live_query',
    });
  } catch (persistErr: any) {
    console.warn('[ManageEngine Assets] Non-blocking batch persist notice:', persistErr?.message || persistErr);
  }

  const custodySummary = await getManageEngineCustodySummaryByConnectorFromDb(connector.id).catch(() => ({}));
  assets = assets.map((a) => {
    const cs = custodySummary[a.id];
    if (!cs) return a;
    const pastHolders = cs.pastHolders.filter(
      (h) => h.toLowerCase() !== a.assignedUser.name.toLowerCase()
    );
    return {
      ...a,
      pastHolders,
      transferCount: cs.transferCount,
    };
  });

  const payload = summarizeAssetsPayload({
    connector: {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      baseUrl: connector.baseUrl,
    },
    assets,
    fetchedAt: new Date().toISOString(),
    latencyMs: Math.max(1, Date.now() - startedAt),
    totalAvailableInSdp,
    startIndex,
    nextStartIndex,
    hasMore,
    truncated,
    searchApplied: searchTerm,
    warnings,
    dataSource: 'live_sdp',
  });

  assetsOverviewCache.set(cacheKey, {
    expiresAt: Date.now() + ASSETS_BATCH_CACHE_TTL_MS,
    payload,
  });

  return payload;
}

// ============================================================================
// PERSISTENT ASSET CUSTODY TRACKER + DB-FIRST READER + BACKGROUND SYNC DAEMON
// ============================================================================

const activeAssetSyncJobs = new Map<string, Promise<SdpAssetsSyncStatusPayload>>();
let assetSyncDaemonTimer: NodeJS.Timeout | null = null;
let assetSyncStartupTimer: NodeJS.Timeout | null = null;

function sanitizeSyncErrorMessage(raw: unknown): string {
  const txt = String(raw || '').trim();
  if (!txt) return 'Unknown ManageEngine sync error';
  return txt
    .replace(/authtoken\s*[:=]\s*\S+/gi, 'authtoken=[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|secret|token|key)\s*[:=]\s*["']?[^\s"';,]+["']?/gi, '$1=[REDACTED]')
    .slice(0, 600);
}

function makeCustodyEventHashId(
  connectorId: string,
  assetId: string,
  parts: Array<string | number | null | undefined>
): string {
  const digest = crypto
    .createHash('sha1')
    .update(`${connectorId}|${assetId}|${parts.map((p) => String(p ?? '')).join('|')}`)
    .digest('hex')
    .slice(0, 24);
  return `${connectorId.slice(0, 48)}::${assetId.slice(0, 48)}::${digest}`;
}

async function recordCustodyDiffsAndUpsertAssets(
  connectorId: string,
  freshAssets: SdpAssetItem[],
  opts: { markMissingInactive?: boolean; sourceTag?: string }
): Promise<void> {
  if (!freshAssets || freshAssets.length === 0) return;

  const existingSnapshot = await getManageEngineAssetsCacheFromDb(connectorId);
  const existingById = new Map<string, SdpAssetItem>();
  for (const prev of existingSnapshot.assets) {
    if (prev && prev.id) existingById.set(String(prev.id), prev as SdpAssetItem);
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const nowDisplay = nowIso.slice(0, 16).replace('T', ' ');
  const diffEvents: ManageEngineAssetCustodyHistoryRecord[] = [];

  for (const nextAsset of freshAssets) {
    const prevAsset = existingById.get(nextAsset.id);
    if (!prevAsset) continue;

    const prevHolder = prevAsset.assignedUser?.isAssigned
      ? String(prevAsset.assignedUser.name || '').trim()
      : 'Unassigned';
    const nextHolder = nextAsset.assignedUser?.isAssigned
      ? String(nextAsset.assignedUser.name || '').trim()
      : 'Unassigned';

    if (prevHolder.toLowerCase() !== nextHolder.toLowerCase()) {
      const eventTimeIso = nextAsset.updatedAt || nowIso;
      const eventTimeMs = nextAsset.updatedAtMs || nowMs;
      const displayTime = nextAsset.updatedDisplay || nowDisplay;
      diffEvents.push({
        id: makeCustodyEventHashId(connectorId, nextAsset.id, [
          'panel_sync_diff',
          prevHolder.toLowerCase(),
          nextHolder.toLowerCase(),
          eventTimeMs,
        ]),
        connectorId,
        assetId: nextAsset.id,
        assetTag: nextAsset.assetTag || nextAsset.barcode || '',
        assetName: nextAsset.name || '',
        timestamp: eventTimeIso,
        timestampMs: eventTimeMs,
        displayTime,
        action: 'Custodian Changed',
        changedBy: 'Panel Background Sync',
        fieldName: 'Used By',
        fromValue: prevHolder,
        toValue: nextHolder,
        isOwnershipChange: true,
        source: 'panel_sync_diff',
        details: `Custodian changed from "${prevHolder}" to "${nextHolder}" (observed via ${opts.sourceTag || 'sync'}).`,
      });
    }
  }

  if (diffEvents.length > 0) {
    await appendManageEngineAssetCustodyEventsInDb(connectorId, diffEvents);
  }

  await upsertManageEngineAssetsCacheInDb(connectorId, freshAssets, {
    markMissingInactive: Boolean(opts.markMissingInactive),
  });
}

export async function getManageEngineAssetSyncStatus(
  connectorId: string
): Promise<SdpAssetsSyncStatusPayload> {
  const [settings, cachedAssetsCount] = await Promise.all([
    getManageEngineAssetSyncSettingsFromDb(connectorId),
    getManageEngineAssetsCacheCountFromDb(connectorId),
  ]);
  const isSyncing = activeAssetSyncJobs.has(connectorId);
  return {
    ...settings,
    lastSyncStatus: isSyncing ? 'running' : settings.lastSyncStatus,
    isSyncing,
    cachedAssetsCount,
  };
}

export async function updateManageEngineAssetSyncSettings(params: {
  connectorId: string;
  autoSyncEnabled?: boolean;
  syncIntervalMinutes?: number;
  maxRetryAttempts?: number;
  updatedBy?: string;
}): Promise<SdpAssetsSyncStatusPayload> {
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const current = await getManageEngineAssetSyncSettingsFromDb(connector.id);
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
  const rawRetries =
    params.maxRetryAttempts !== undefined
      ? Number(params.maxRetryAttempts)
      : current.maxRetryAttempts;
  const maxRetryAttempts =
    Number.isFinite(rawRetries) && rawRetries >= 1
      ? Math.min(5, Math.round(rawRetries))
      : current.maxRetryAttempts;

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

  await upsertManageEngineAssetSyncSettingsInDb(connector.id, {
    autoSyncEnabled,
    syncIntervalMinutes,
    maxRetryAttempts,
    nextSyncAt,
    updatedBy: params.updatedBy || current.updatedBy || null,
  });

  return getManageEngineAssetSyncStatus(connector.id);
}

async function runConnectorAssetFullSyncInternal(params: {
  connectorId: string;
  trigger: 'auto' | 'manual' | 'startup';
}): Promise<SdpAssetsSyncStatusPayload> {
  const { connectorId, trigger } = params;
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'ManageEngine ServiceDesk Plus connector was not found or is disabled.',
      404,
      'کانکتور ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const settings = await getManageEngineAssetSyncSettingsFromDb(connectorId);
  const maxAttempts = Math.max(1, Math.min(5, settings.maxRetryAttempts || 3));
  const startedAtMs = Date.now();
  const startedIso = new Date(startedAtMs).toISOString();

  await upsertManageEngineAssetSyncSettingsInDb(connectorId, {
    lastSyncStartedAt: startedIso,
    lastSyncStatus: 'running',
    lastSyncTrigger: trigger,
    lastSyncError: null,
  });

  const extractAssetRows = (data: any): any[] => {
    if (!data || typeof data !== 'object') return [];
    if (Array.isArray(data.assets)) return data.assets;
    if (Array.isArray(data.cmdb_assets)) return data.cmdb_assets;
    if (data.asset && typeof data.asset === 'object') return [data.asset];
    return [];
  };

  const shouldFallbackQuery = (resp: InvokeExternalApiResponse<any>): boolean => {
    if (!resp.ok) {
      return (
        resp.httpCode === 400 ||
        resp.httpCode === 404 ||
        resp.httpCode === 406 ||
        resp.httpCode === 412 ||
        resp.httpCode === 415
      );
    }
    const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
    return Boolean(errMsg && !/auth|token|unauthorized|permission/i.test(errMsg));
  };

  type SyncQueryMode = 'with_count' | 'minimal' | 'bare';

  const invokeSyncPageWithRetry = async (
    mode: SyncQueryMode,
    cursorStart: number,
    rowCount: number,
    attempts = 2
  ): Promise<InvokeExternalApiResponse<any>> => {
    const query =
      mode === 'with_count'
        ? buildSdpInputQuery({ row_count: rowCount, start_index: cursorStart, get_total_count: true })
        : mode === 'minimal'
        ? buildSdpInputQuery({ row_count: rowCount, start_index: cursorStart })
        : undefined;

    let lastErr: any = null;
    for (let tryIdx = 1; tryIdx <= attempts; tryIdx++) {
      try {
        const resp = await invokeExternalApiConnector<any>(connector.id, {
          method: 'GET',
          relativePath: '/api/v3/assets',
          ...(query ? { query } : {}),
          headers: { Accept: SDP_ACCEPT_HEADER },
          timeoutMs: 16_000,
        });
        if (resp.ok || (resp.httpCode >= 400 && resp.httpCode < 500)) {
          return resp;
        }
        lastErr = new SdpApiServiceError(
          `ManageEngine SDP returned HTTP ${resp.httpCode}`,
          502
        );
      } catch (err: any) {
        lastErr = err;
      }
      if (tryIdx < attempts) {
        await new Promise((r) => setTimeout(r, 1000 * tryIdx));
      }
    }
    throw lastErr || new Error('Sync page request failed');
  };

  let lastFailure: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const pageSize = 100;
    const rawAssets: any[] = [];
    const seenIds = new Set<string>();
    let activeMode: SyncQueryMode = 'with_count';
    let totalAvailableInSdp = 0;
    let completedCleanly = false;
    let partialWarning: string | null = null;

    try {
      let firstResp = await invokeSyncPageWithRetry('with_count', 1, pageSize, 2);
      if (shouldFallbackQuery(firstResp)) {
        activeMode = 'minimal';
        firstResp = await invokeSyncPageWithRetry('minimal', 1, pageSize, 2);
        if (shouldFallbackQuery(firstResp)) {
          activeMode = 'bare';
          firstResp = await invokeSyncPageWithRetry('bare', 1, pageSize, 2);
        }
      }

      const firstErr = extractSdpResponseError(firstResp.data, firstResp.httpCode, firstResp.rawText);
      if (!firstResp.ok || firstErr || !firstResp.data) {
        const failErr = buildSdpResponseFailure(
          firstResp,
          connector.baseUrl,
          'Background sync failed to query ManageEngine ServiceDesk Plus',
          'همگام‌سازی پس‌زمینه دارایی‌ها از ServiceDesk Plus ناموفق بود',
          connector.authType
        );
        // Do not retry credential/permission errors immediately
        if (firstResp.httpCode === 401 || firstResp.httpCode === 403 || /auth|token/i.test(failErr.message)) {
          lastFailure = failErr;
          break;
        }
        throw failErr;
      }

      const pageLoopMode: SyncQueryMode = activeMode === 'with_count' ? 'minimal' : activeMode;
      const firstRows = extractAssetRows(firstResp.data);
      const firstListInfo = firstResp.data.list_info || {};
      const parsedTotal = Number(firstListInfo.total_count || 0);
      totalAvailableInSdp = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : 0;

      for (const r of firstRows) {
        const aid = String(r?.id ?? r?.asset_id ?? r?.resource_id ?? '').trim();
        if (!aid || seenIds.has(aid)) continue;
        seenIds.add(aid);
        rawAssets.push(r);
      }

      let cursor = 1 + firstRows.length;
      let hasMore =
        activeMode !== 'bare' &&
        firstRows.length > 0 &&
        (firstListInfo.has_more_rows === true ||
          (firstListInfo.has_more_rows !== false && firstRows.length >= pageSize));

      if (totalAvailableInSdp > 0 && cursor - 1 >= totalAvailableInSdp) {
        hasMore = false;
      }

      const MAX_PAGES = 400; // Up to 40,000 assets safely
      let pageCounter = 1;

      while (hasMore && pageCounter < MAX_PAGES) {
        const batchStarts: number[] = [];
        for (let p = 0; p < 2 && pageCounter < MAX_PAGES; p++) {
          const candidate = 1 + pageCounter * pageSize;
          if (totalAvailableInSdp > 0 && candidate > totalAvailableInSdp) break;
          batchStarts.push(candidate);
          pageCounter++;
        }
        if (batchStarts.length === 0) {
          hasMore = false;
          break;
        }

        try {
          const responses = await Promise.all(
            batchStarts.map((cs) => invokeSyncPageWithRetry(pageLoopMode, cs, pageSize, 2))
          );
          let stopPaging = false;
          for (let i = 0; i < responses.length; i++) {
            const pResp = responses[i];
            const pStart = batchStarts[i];
            const pRows = extractAssetRows(pResp.data);
            if (!pResp.ok || pRows.length === 0) {
              if (!pResp.ok) {
                partialWarning = `Stopped at cursor ${pStart} (HTTP ${pResp.httpCode})`;
              }
              hasMore = false;
              stopPaging = true;
              break;
            }
            let addedOnPage = 0;
            for (const r of pRows) {
              const aid = String(r?.id ?? r?.asset_id ?? r?.resource_id ?? '').trim();
              if (!aid || seenIds.has(aid)) continue;
              seenIds.add(aid);
              rawAssets.push(r);
              addedOnPage++;
            }
            const pInfo = pResp.data.list_info || {};
            if (Number(pInfo.total_count || 0) > 0 && totalAvailableInSdp === 0) {
              totalAvailableInSdp = Number(pInfo.total_count);
            }
            cursor = Math.max(cursor, pStart + pRows.length);
            const pageMore =
              addedOnPage > 0 &&
              (pInfo.has_more_rows === true ||
                (pInfo.has_more_rows !== false && pRows.length >= pageSize));
            if (!pageMore || (totalAvailableInSdp > 0 && cursor - 1 >= totalAvailableInSdp)) {
              hasMore = false;
              stopPaging = true;
              break;
            }
          }
          if (stopPaging) break;
          await new Promise((r) => setTimeout(r, 25));
        } catch (batchErr: any) {
          const classified = classifySdpConnectionError(batchErr, connector.baseUrl);
          partialWarning = classified.message;
          break;
        }
      }

      completedCleanly = !partialWarning;
      const normalizedAssets = rawAssets.map(normalizeSdpAsset);
      await recordCustodyDiffsAndUpsertAssets(connectorId, normalizedAssets, {
        markMissingInactive: completedCleanly && normalizedAssets.length > 0,
        sourceTag: `background_sync:${trigger}`,
      });

      // Clear legacy short memory cache so callers read fresh data consistently
      invalidateSdpOverviewCache(connectorId);

      const completedMs = Date.now();
      const latestSettings = await getManageEngineAssetSyncSettingsFromDb(connectorId);
      const nextSyncAt =
        latestSettings.autoSyncEnabled && latestSettings.syncIntervalMinutes > 0
          ? new Date(completedMs + latestSettings.syncIntervalMinutes * 60_000).toISOString()
          : null;

      await upsertManageEngineAssetSyncSettingsInDb(connectorId, {
        lastSyncCompletedAt: new Date(completedMs).toISOString(),
        lastSyncStatus: partialWarning ? 'partial' : 'success',
        lastSyncTrigger: trigger,
        lastSyncError: partialWarning ? sanitizeSyncErrorMessage(partialWarning) : null,
        lastSyncDurationMs: Math.max(1, completedMs - startedAtMs),
        lastSyncedCount: normalizedAssets.length,
        totalAvailableInSdp: Math.max(totalAvailableInSdp, normalizedAssets.length),
        consecutiveFailures: 0,
        nextSyncAt,
      });

      return getManageEngineAssetSyncStatus(connectorId);
    } catch (err: any) {
      lastFailure = classifySdpConnectionError(err, connector.baseUrl);
      if (attempt < maxAttempts) {
        const backoffMs = 1500 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }
  }

  const failedMs = Date.now();
  const latestSettings = await getManageEngineAssetSyncSettingsFromDb(connectorId);
  const retryDelayMin = Math.min(
    latestSettings.syncIntervalMinutes > 0 ? latestSettings.syncIntervalMinutes : 15,
    5
  );
  const nextSyncAt =
    latestSettings.autoSyncEnabled && latestSettings.syncIntervalMinutes > 0
      ? new Date(failedMs + retryDelayMin * 60_000).toISOString()
      : null;

  await upsertManageEngineAssetSyncSettingsInDb(connectorId, {
    lastSyncCompletedAt: new Date(failedMs).toISOString(),
    lastSyncStatus: 'error',
    lastSyncTrigger: trigger,
    lastSyncError: sanitizeSyncErrorMessage(lastFailure?.message || 'Sync failed'),
    lastSyncDurationMs: Math.max(1, failedMs - startedAtMs),
    consecutiveFailures: (latestSettings.consecutiveFailures || 0) + 1,
    nextSyncAt,
  });

  return getManageEngineAssetSyncStatus(connectorId);
}

export function triggerManageEngineAssetsSync(params: {
  connectorId: string;
  trigger?: 'auto' | 'manual' | 'startup';
}): Promise<SdpAssetsSyncStatusPayload> {
  const { connectorId, trigger = 'manual' } = params;
  const existingJob = activeAssetSyncJobs.get(connectorId);
  if (existingJob) {
    return existingJob;
  }
  const job = runConnectorAssetFullSyncInternal({ connectorId, trigger }).finally(() => {
    if (activeAssetSyncJobs.get(connectorId) === job) {
      activeAssetSyncJobs.delete(connectorId);
    }
  });
  activeAssetSyncJobs.set(connectorId, job);
  return job;
}

export async function getManageEngineAssetsOverviewFromDb(params: {
  connectorId: string;
  search?: string;
}): Promise<SdpAssetsOverviewPayload | null> {
  const startedAt = Date.now();
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const [cached, syncStatus, custodySummary] = await Promise.all([
    getManageEngineAssetsCacheFromDb(connector.id),
    getManageEngineAssetSyncStatus(connector.id),
    getManageEngineCustodySummaryByConnectorFromDb(connector.id).catch(() => ({})),
  ]);

  if (cached.assets.length === 0) {
    return null;
  }

  const searchTerm = String(params.search || '').trim();
  let enrichedAssets: SdpAssetItem[] = cached.assets.map((raw) => {
    const a = raw as SdpAssetItem;
    const cs = custodySummary[a.id];
    const currentHolderLower = String(a?.assignedUser?.name || '').toLowerCase();
    const pastHolders = cs
      ? cs.pastHolders.filter((h) => h.toLowerCase() !== currentHolderLower)
      : [];
    const udfList = Array.isArray(a.udfPairs) ? a.udfPairs : [];
    const resolvedModel =
      String(a.model || '').trim() ||
      (a.productName && a.productName.toLowerCase() !== String(a.assetType || '').toLowerCase()
        ? String(a.productName).trim()
        : '') ||
      udfList.find((u) => /\b(model|مدل)\b/i.test(`${u.key} ${u.label}`))?.value ||
      '';
    const resolvedManufacturer =
      String(a.manufacturer || '').trim() ||
      udfList.find((u) => /\b(manufacturer|make|brand|سازنده|برند)\b/i.test(`${u.key} ${u.label}`))?.value ||
      String(a.vendor || '').trim() ||
      '';
    return {
      ...a,
      model: resolvedModel,
      manufacturer: resolvedManufacturer,
      pastHolders,
      transferCount: cs?.transferCount ?? 0,
    };
  });

  if (searchTerm) {
    enrichedAssets = enrichedAssets.filter((a) =>
      assetMatchesSearchQuery(a, searchTerm, a.pastHolders)
    );
  }

  const warnings: string[] = [];
  if (syncStatus.lastSyncStatus === 'error' && syncStatus.lastSyncError) {
    warnings.push(
      `Last background sync encountered an error (${syncStatus.lastSyncError}); showing preserved internal database snapshot.`
    );
  }

  return summarizeAssetsPayload({
    connector: {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      baseUrl: connector.baseUrl,
    },
    assets: enrichedAssets,
    fetchedAt: cached.lastSyncedAt || syncStatus.lastSyncCompletedAt || new Date().toISOString(),
    latencyMs: Math.max(1, Date.now() - startedAt),
    totalAvailableInSdp: Math.max(syncStatus.totalAvailableInSdp || 0, cached.assets.length),
    startIndex: 1,
    nextStartIndex: null,
    hasMore: false,
    truncated: false,
    searchApplied: searchTerm,
    warnings,
    dataSource: 'database_cache',
    syncStatus,
  });
}

export function startManageEngineAssetsSyncDaemon(): void {
  if (assetSyncDaemonTimer) return;

  const runDueSyncs = async (isStartupPass: boolean) => {
    try {
      const connectors = await listAvailableSdpConnectors();
      if (connectors.length === 0) return;

      for (const conn of connectors) {
        if (activeAssetSyncJobs.has(conn.id)) continue;
        const status = await getManageEngineAssetSyncStatus(conn.id);
        if (!status.autoSyncEnabled) continue;

        if (isStartupPass) {
          // Only trigger startup sync immediately if DB is empty OR already past nextSyncAt
          const isDue =
            status.cachedAssetsCount === 0 ||
            (status.syncIntervalMinutes > 0 &&
              (!status.nextSyncAt || Date.now() >= Date.parse(status.nextSyncAt)));
          if (isDue) {
            triggerManageEngineAssetsSync({
              connectorId: conn.id,
              trigger: status.cachedAssetsCount === 0 ? 'startup' : 'auto',
            }).catch((err) => {
              console.warn(`[ManageEngine Assets Sync] Startup sync notice (${conn.name}):`, err?.message || err);
            });
          }
        } else {
          if (status.syncIntervalMinutes <= 0) continue;
          const nextMs = status.nextSyncAt ? Date.parse(status.nextSyncAt) : 0;
          const lastMs = status.lastSyncCompletedAt ? Date.parse(status.lastSyncCompletedAt) : 0;
          const dueByNext = nextMs > 0 ? Date.now() >= nextMs : Date.now() - lastMs >= status.syncIntervalMinutes * 60_000;
          if (dueByNext) {
            triggerManageEngineAssetsSync({ connectorId: conn.id, trigger: 'auto' }).catch((err) => {
              console.warn(`[ManageEngine Assets Sync] Scheduled sync notice (${conn.name}):`, err?.message || err);
            });
          }
        }
      }
    } catch (err: any) {
      console.warn('[ManageEngine Assets Sync Daemon] Scheduler notice:', err?.message || err);
    }
  };

  assetSyncStartupTimer = setTimeout(() => {
    void runDueSyncs(true);
  }, 12_000);
  if (typeof assetSyncStartupTimer.unref === 'function') {
    assetSyncStartupTimer.unref();
  }

  assetSyncDaemonTimer = setInterval(() => {
    void runDueSyncs(false);
  }, 30_000);
  if (typeof assetSyncDaemonTimer.unref === 'function') {
    assetSyncDaemonTimer.unref();
  }
}

function isCustodyFieldOrAction(fieldName: string, action: string, details: string): boolean {
  const combined = `${fieldName} ${action} ${details}`.toLowerCase();
  return /(used[\s_-]?by|assigned[\s_-]?to|associated[\s_-]?(?:to|user)?|owner(?:ship)?|owned[\s_-]?by|custodian|custody|requester|workstation[\s_-]?user|\buser\b|assign|unassign|disassociat|associat|transfer|handover|loan|allocat|کاربر|تحویل|استفاده[\s‌]?کننده|مالک)/i.test(
    combined
  );
}

function parseAssetHistoryItems(rawRows: any[]): SdpAssetCustodyEvent[] {
  const events: SdpAssetCustodyEvent[] = [];

  for (let idx = 0; idx < rawRows.length; idx++) {
    const item = rawRows[idx];
    if (!item || typeof item !== 'object') continue;

    const ts = parseSdpTimestamp(
      item.performed_time ??
        item.created_time ??
        item.updated_time ??
        item.modified_time ??
        item.audit_time ??
        item.time ??
        item.timestamp
    );
    const changedBy =
      extractSdpNamedValue(
        item.performed_by ??
          item.changed_by ??
          item.updated_by ??
          item.created_by ??
          item.actor ??
          item.user ??
          item.technician
      ) || 'System';
    const action = String(
      item.action ?? item.operation ?? item.audit_type ?? item.type ?? 'Updated'
    ).trim();

    // Support both array and key->value map shapes for nested SDP diffs
    const nestedListRaw = Array.isArray(item.changes)
      ? item.changes
      : Array.isArray(item.history_diff)
      ? item.history_diff
      : Array.isArray(item.fields)
      ? item.fields
      : Array.isArray(item.modified_fields)
      ? item.modified_fields
      : null;

    const nestedMapRaw =
      !nestedListRaw &&
      item.changes &&
      typeof item.changes === 'object' &&
      !Array.isArray(item.changes)
        ? Object.entries(item.changes).map(([k, v]: [string, any]) => ({
            field: k,
            ...(v && typeof v === 'object' ? v : { new_value: v }),
          }))
        : !nestedListRaw &&
          item.diff &&
          typeof item.diff === 'object' &&
          !Array.isArray(item.diff)
        ? Object.entries(item.diff).map(([k, v]: [string, any]) => ({
            field: k,
            ...(v && typeof v === 'object' ? v : { new_value: v }),
          }))
        : null;

    const nestedChanges = nestedListRaw || nestedMapRaw;

    if (nestedChanges && nestedChanges.length > 0) {
      for (let subIdx = 0; subIdx < nestedChanges.length; subIdx++) {
        const ch = nestedChanges[subIdx];
        const fieldName = String(
          ch?.field ?? ch?.field_name ?? ch?.column ?? ch?.display_name ?? action
        ).trim();
        const fromValue = extractSdpNamedValue(
          ch?.old_value ?? ch?.from_value ?? ch?.old ?? ch?.previous ?? ch?.previous_value
        );
        const toValue = extractSdpNamedValue(
          ch?.new_value ?? ch?.to_value ?? ch?.new ?? ch?.current ?? ch?.current_value
        );
        const details = htmlToSafePlainText(
          ch?.description ?? ch?.message ?? item.description ?? item.message ?? '',
          500
        );
        const isOwn = isCustodyFieldOrAction(fieldName, action, details);
        events.push({
          id: String(item.id ?? `${idx}-${subIdx}`),
          timestamp: ts.iso,
          timestampMs: ts.ms,
          displayTime: ts.display,
          action,
          changedBy,
          fieldName,
          fromValue,
          toValue,
          isOwnershipChange: isOwn,
          details:
            details ||
            (fromValue || toValue
              ? `${fieldName}: ${fromValue || '—'} → ${toValue || '—'}`
              : action),
        });
      }
      continue;
    }

    const fieldName = String(
      item.field ?? item.field_name ?? item.column ?? item.entity ?? action
    ).trim();
    let fromValue = extractSdpNamedValue(
      item.old_value ?? item.from_value ?? item.old_user ?? item.previous_value ?? item.old
    );
    let toValue = extractSdpNamedValue(
      item.new_value ?? item.to_value ?? item.new_user ?? item.current_value ?? item.new
    );
    const details = htmlToSafePlainText(
      item.description ?? item.message ?? item.remarks ?? item.comments ?? item.summary ?? '',
      600
    );

    if (!fromValue && !toValue && details) {
      const fromToMatch = details.match(
        /(?:changed|updated|assigned|moved|transferred|replaced)\s+from\s*[:\-]?\s*["']?([^"']+?)["']?\s+to\s*[:\-]?\s*["']?([^"'.\n]+)["']?/i
      );
      if (fromToMatch) {
        fromValue = fromToMatch[1].trim();
        toValue = fromToMatch[2].trim();
      } else {
        const disassocMatch = details.match(
          /(?:disassociated|unassigned|removed(?:\s+user)?)\s+(?:from\s+)?(?:user\s*[:\-]?\s*)?["']?([^"'.\n]+)["']?/i
        );
        const assocMatch = details.match(
          /(?:associated|assigned|issued|allocated|handed\s+over)\s+(?:to\s+)?(?:user\s*[:\-]?\s*)?["']?([^"'.\n]+)["']?/i
        );
        if (disassocMatch) {
          fromValue = disassocMatch[1].trim();
        } else if (assocMatch) {
          toValue = assocMatch[1].trim();
        }
      }
    }

    const isOwn = isCustodyFieldOrAction(fieldName, action, details);
    events.push({
      id: String(item.id ?? `hist-${idx}`),
      timestamp: ts.iso,
      timestampMs: ts.ms,
      displayTime: ts.display,
      action,
      changedBy,
      fieldName,
      fromValue,
      toValue,
      isOwnershipChange: isOwn,
      details:
        details ||
        (fromValue || toValue ? `${fieldName}: ${fromValue || '—'} → ${toValue || '—'}` : action),
    });
  }

  return events.sort((a, b) => (b.timestampMs ?? 0) - (a.timestampMs ?? 0));
}

function deriveHolderSpansFromTimeline(
  custodyTimeline: SdpAssetCustodyEvent[],
  currentAsset?: SdpAssetItem
): SdpAssetCustodyHolderSpan[] {
  const chronologicalCustody = [...custodyTimeline].sort(
    (a, b) => (a.timestampMs ?? 0) - (b.timestampMs ?? 0)
  );
  const holderSpans: SdpAssetCustodyHolderSpan[] = [];
  const isBlankHolder = (v: string) =>
    !v || /^(none|unassigned|-|null|n\/a|—)$/i.test(v.trim());

  for (let i = 0; i < chronologicalCustody.length; i++) {
    const ev = chronologicalCustody[i];
    const nextEv = chronologicalCustody[i + 1];
    const fromClean = ev.fromValue.trim();
    const toClean = ev.toValue.trim();

    if (!isBlankHolder(fromClean)) {
      const prevSpan = holderSpans[holderSpans.length - 1];
      if (!prevSpan) {
        holderSpans.push({
          holderName: fromClean,
          fromDisplay: '',
          untilDisplay: ev.displayTime || ev.timestamp || '',
          changedBy: ev.changedBy,
          details: ev.details,
          source: ev.source,
        });
      } else if (
        prevSpan.holderName.toLowerCase() === fromClean.toLowerCase() &&
        prevSpan.untilDisplay === 'CURRENT'
      ) {
        prevSpan.untilDisplay = ev.displayTime || ev.timestamp || '';
      }
    }

    if (!isBlankHolder(toClean)) {
      holderSpans.push({
        holderName: toClean,
        fromDisplay: ev.displayTime || ev.timestamp || '',
        untilDisplay: nextEv ? nextEv.displayTime || nextEv.timestamp || '' : 'CURRENT',
        changedBy: ev.changedBy,
        details: ev.details,
        source: ev.source,
      });
    }
  }

  // If current asset is assigned and timeline ended on an older transfer or had only one older unassigned transition, ensure latest span accurately marks CURRENT when applicable
  if (
    holderSpans.length > 0 &&
    currentAsset?.assignedUser.isAssigned &&
    holderSpans[holderSpans.length - 1].holderName.toLowerCase() ===
      currentAsset.assignedUser.name.toLowerCase()
  ) {
    holderSpans[holderSpans.length - 1].untilDisplay = 'CURRENT';
  }

  return [...holderSpans].reverse();
}

export async function fetchSdpAssetDetail(params: {
  connectorId: string;
  assetId: string;
}): Promise<SdpAssetDetailPayload> {
  const cleanId = String(params.assetId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) {
    throw new SdpApiServiceError(
      'Invalid ManageEngine ServiceDesk Plus Asset ID.',
      400,
      'شناسه دارایی معتبر نیست.'
    );
  }

  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const warnings: string[] = [];
  const encodedId = encodeURIComponent(cleanId);
  let deniedCode: number | null = null;
  let lastProbeHttpCode: number | null = null;
  let matchedHistoryEndpoint = '';

  const trackProbeStatus = (resp: InvokeExternalApiResponse<any> | null) => {
    if (!resp) return;
    if (typeof resp.httpCode === 'number') {
      lastProbeHttpCode = resp.httpCode;
      if ((resp.httpCode === 401 || resp.httpCode === 403) && !deniedCode) {
        deniedCode = resp.httpCode;
      }
    }
  };

  const fetchHistoryEndpointWithFallback = async (
    relativePath: string,
    timeoutMs = 6500
  ): Promise<InvokeExternalApiResponse<any> | null> => {
    // 1. Canonical SDP v3 _history spec includes sort_field + sort_order inside list_info
    const sorted = await invokeExternalApiConnector<any>(connector.id, {
      method: 'GET',
      relativePath,
      query: buildSdpInputQuery({
        row_count: 100,
        start_index: 1,
        sort_field: 'id',
        sort_order: 'desc',
      }),
      headers: { Accept: SDP_ACCEPT_HEADER },
      timeoutMs,
    }).catch(() => null);
    trackProbeStatus(sorted);

    if (!sorted) return null;
    const sortedErr = extractSdpResponseError(sorted.data, sorted.httpCode, sorted.rawText);
    if (sorted.ok && !sortedErr) return sorted;

    // Route itself does not exist or method/auth is flatly rejected: skip retrying query variants on this same path
    if (
      sorted.httpCode === 401 ||
      sorted.httpCode === 403 ||
      sorted.httpCode === 404 ||
      sorted.httpCode === 405 ||
      sorted.httpCode === 501 ||
      (sortedErr && /auth|token|unauthorized|permission/i.test(sortedErr))
    ) {
      return sorted;
    }

    // 2. Retry with minimal list_info (some SDP builds reject sort_field on sub-resources)
    if (
      sorted.httpCode === 400 ||
      sorted.httpCode === 406 ||
      sorted.httpCode === 412 ||
      sorted.httpCode === 415 ||
      Boolean(sortedErr)
    ) {
      const minimal = await invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath,
        query: buildSdpInputQuery({ row_count: 100, start_index: 1 }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: Math.min(timeoutMs, 5500),
      }).catch(() => null);
      trackProbeStatus(minimal);
      if (minimal) {
        const minErr = extractSdpResponseError(minimal.data, minimal.httpCode, minimal.rawText);
        if (minimal.ok && !minErr) return minimal;
      }

      // 3. Retry bare request without input_data (builds that return EXTRA_PARAMETERS_NOT_ALLOWED)
      const bare = await invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: Math.min(timeoutMs, 5500),
      }).catch(() => null);
      trackProbeStatus(bare);
      if (bare) {
        const bareErr = extractSdpResponseError(bare.data, bare.httpCode, bare.rawText);
        if (bare.ok && !bareErr) return bare;
      }
      return bare || minimal || sorted;
    }

    return sorted;
  };

  let assetResp: InvokeExternalApiResponse<any> | null = null;
  let underscoreHistResp: InvokeExternalApiResponse<any> | null = null;
  let auditResp: InvokeExternalApiResponse<any> | null = null;
  let historyResp: InvokeExternalApiResponse<any> | null = null;

  try {
    [assetResp, underscoreHistResp, auditResp, historyResp] = await Promise.all([
      invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: `/api/v3/assets/${encodedId}`,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 14000,
      }),
      fetchHistoryEndpointWithFallback(`/api/v3/assets/${encodedId}/_history`),
      fetchHistoryEndpointWithFallback(`/api/v3/assets/${encodedId}/audit_history`),
      fetchHistoryEndpointWithFallback(`/api/v3/assets/${encodedId}/history`),
    ]);
  } catch (err: any) {
    // Fallback gracefully to internal DB snapshot + custody log if live SDP is temporarily unreachable
    const [cachedDb, dbEvents] = await Promise.all([
      getManageEngineAssetsCacheFromDb(connector.id),
      getManageEngineAssetCustodyEventsFromDb(connector.id, cleanId),
    ]);
    const cachedAsset = cachedDb.assets.find((a) => String(a?.id) === cleanId) as SdpAssetItem | undefined;
    if (cachedAsset) {
      const classifiedErr = classifySdpConnectionError(err, connector.baseUrl);
      const events: SdpAssetCustodyEvent[] = dbEvents.map((e) => ({
        id: e.id,
        timestamp: e.timestamp,
        timestampMs: e.timestampMs,
        displayTime: e.displayTime,
        action: e.action,
        changedBy: e.changedBy,
        fieldName: e.fieldName,
        fromValue: e.fromValue,
        toValue: e.toValue,
        isOwnershipChange: e.isOwnershipChange,
        source: e.source,
        details: e.details,
      }));
      const custodyTimeline = events.filter((ev) => ev.isOwnershipChange);
      return {
        asset: cachedAsset,
        currentHolder: cachedAsset.assignedUser.isAssigned ? cachedAsset.assignedUser.name : 'Unassigned',
        currentHolderEmail: cachedAsset.assignedUser.email || '',
        previousHolders: deriveHolderSpansFromTimeline(custodyTimeline, cachedAsset),
        custodyTimeline,
        allHistoryEvents: events,
        historySource: events.length > 0 ? 'panel_sync_diff' : 'unavailable',
        historySupported: events.length > 0,
        historyProbeInfo: {
          supported: events.length > 0,
          reason: events.length > 0 ? 'supported' : 'live_unavailable',
        },
        rawFields: [],
        warnings: [
          `ManageEngine SDP live lookup unavailable (${classifiedErr.message}); showing preserved database record and saved custody history.`,
        ],
      };
    }
    throw classifySdpConnectionError(err, connector.baseUrl);
  }

  let assetErr = extractSdpResponseError(assetResp.data, assetResp.httpCode, assetResp.rawText);
  let rawAsset =
    assetResp.data?.asset ??
    assetResp.data?.cmdb_asset ??
    assetResp.data?.workstation ??
    assetResp.data?.asset_workstation ??
    assetResp.data?.asset_computer ??
    null;

  // Fallback for SDP v15+ (build 15100+) instances that serve individual items via /api/v3/asset_workstations/:id etc.
  if (!assetResp.ok || assetErr || !rawAsset) {
    const cachedHintDb = await getManageEngineAssetsCacheFromDb(connector.id).catch(() => ({
      assets: [] as any[],
      syncedAt: null,
    }));
    const cachedHint = cachedHintDb.assets.find((a) => String(a?.id) === cleanId) as
      | SdpAssetItem
      | undefined;
    const altDetailPaths: string[] = [];
    if (cachedHint?.ciId) {
      altDetailPaths.push(`/api/v3/cmdb/cis/${encodeURIComponent(cachedHint.ciId)}`);
    }
    altDetailPaths.push(`/api/v3/asset_workstations/${encodedId}`, `/api/v3/workstations/${encodedId}`);
    for (const altPath of altDetailPaths) {
      const altResp = await invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: altPath,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 8000,
      }).catch(() => null);
      if (altResp && altResp.ok && !extractSdpResponseError(altResp.data, altResp.httpCode, altResp.rawText)) {
        const candidateObj =
          altResp.data?.asset ??
          altResp.data?.workstation ??
          altResp.data?.asset_workstation ??
          altResp.data?.cmdb_asset ??
          altResp.data?.ci ??
          null;
        if (candidateObj && typeof candidateObj === 'object') {
          assetResp = altResp;
          assetErr = null;
          rawAsset = candidateObj;
          break;
        }
      }
    }
  }

  if (!assetResp.ok || assetErr || !rawAsset) {
    throw buildSdpResponseFailure(
      assetResp,
      connector.baseUrl,
      `Failed to load asset #${cleanId}`,
      `خطا در دریافت جزئیات دارایی #${cleanId}`,
      connector.authType
    );
  }

  const asset = normalizeSdpAsset(rawAsset);

  // Also record any custodian transition detected vs cached DB snapshot right away!
  try {
    await recordCustodyDiffsAndUpsertAssets(connector.id, [asset], {
      markMissingInactive: false,
      sourceTag: 'asset_inspect',
    });
  } catch {}

  const pickHistoryArray = (
    resp: InvokeExternalApiResponse<any> | null
  ): { rows: any[]; isValidEmptyArray: boolean } => {
    if (!resp || !resp.ok || !resp.data || extractSdpResponseError(resp.data, resp.httpCode, resp.rawText)) {
      return { rows: [], isValidEmptyArray: false };
    }
    const d = resp.data;
    if (Array.isArray(d)) {
      return { rows: d, isValidEmptyArray: d.length === 0 };
    }
    const candidates = [
      d.audit_history,
      d.audit_histories,
      d.asset_audit_history,
      d.history,
      d._history,
      d.histories,
      d.asset_history,
      d.asset_histories,
      d.workstation_history,
      d.ci_history,
      d.history_details,
      d.audit_logs,
      d.logs,
      d.events,
      d.history?.operations,
      d.history?.rows,
      d.asset?.audit_history,
      d.asset?.history,
      d.ci?.audit_history,
      d.ci?.history,
    ];
    let sawEmptyArray = false;
    for (const c of candidates) {
      if (Array.isArray(c)) {
        if (c.length > 0) return { rows: c, isValidEmptyArray: false };
        sawEmptyArray = true;
      }
    }
    return { rows: [], isValidEmptyArray: sawEmptyArray };
  };

  let historySource: SdpAssetDetailPayload['historySource'] = 'unavailable';
  let rawHistoryRows: any[] = [];
  let endpointRespondedEmptyOk = false;

  const inspectProbe = (
    resp: InvokeExternalApiResponse<any> | null,
    sourceLabel: SdpAssetDetailPayload['historySource'],
    endpointLabel: string
  ): boolean => {
    const picked = pickHistoryArray(resp);
    if (picked.rows.length > 0) {
      rawHistoryRows = picked.rows;
      historySource = sourceLabel;
      matchedHistoryEndpoint = endpointLabel;
      return true;
    }
    if (picked.isValidEmptyArray) {
      endpointRespondedEmptyOk = true;
      if (!matchedHistoryEndpoint) matchedHistoryEndpoint = endpointLabel;
      if (historySource === 'unavailable') historySource = sourceLabel;
    }
    return false;
  };

  if (!inspectProbe(underscoreHistResp, 'history', `/api/v3/assets/${encodedId}/_history`)) {
    if (!inspectProbe(auditResp, 'audit_history', `/api/v3/assets/${encodedId}/audit_history`)) {
      inspectProbe(historyResp, 'history', `/api/v3/assets/${encodedId}/history`);
    }
  }

  // Inline history fallback if embedded directly on rawAsset
  if (rawHistoryRows.length === 0) {
    const inlineCandidate =
      rawAsset.audit_history ??
      rawAsset.history ??
      rawAsset.ownership_history ??
      rawAsset.associated_users ??
      null;
    if (Array.isArray(inlineCandidate) && inlineCandidate.length > 0) {
      rawHistoryRows = inlineCandidate;
      historySource = 'inline';
    }
  }

  // Derive SDP v15+ product-type / resource-type / CMDB prefixes cleanly for fallback history probing
  if (rawHistoryRows.length === 0) {
    const typedPrefixSet = new Set<string>();
    const pushApiName = (rawApiName: unknown) => {
      const s = String(rawApiName || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '');
      if (!s || s === 'assets' || s === 'asset') return;
      if (s.startsWith('asset_')) {
        typedPrefixSet.add(`/api/v3/${s}/${encodedId}`);
      } else {
        typedPrefixSet.add(`/api/v3/asset_${s}/${encodedId}`);
        typedPrefixSet.add(`/api/v3/${s}/${encodedId}`);
      }
    };

    pushApiName(rawAsset.product_type?.api_name);
    pushApiName(rawAsset.product?.product_type?.api_name);
    pushApiName(rawAsset.resource_type?.api_name);
    pushApiName(rawAsset.asset_type?.api_name);
    pushApiName(rawAsset.ci?.ci_type?.api_name);
    if (
      rawAsset.workstation ||
      /\b(workstation|computer|laptop|desktop|server|pc)\b/i.test(asset.assetType)
    ) {
      typedPrefixSet.add(`/api/v3/asset_workstations/${encodedId}`);
      typedPrefixSet.add(`/api/v3/asset_computers/${encodedId}`);
      typedPrefixSet.add(`/api/v3/workstations/${encodedId}`);
    }

    const fallbackProbes: Array<{
      path: string;
      source: SdpAssetDetailPayload['historySource'];
    }> = [];

    if (asset.ciId) {
      const encCi = encodeURIComponent(asset.ciId);
      fallbackProbes.push(
        { path: `/api/v3/cmdb/cis/${encCi}/_history`, source: 'cmdb_history' },
        { path: `/api/v3/cmdb/cis/${encCi}/audit_history`, source: 'cmdb_history' },
        { path: `/api/v3/cmdb/cis/${encCi}/history`, source: 'cmdb_history' }
      );
    }

    for (const prefix of Array.from(typedPrefixSet).slice(0, 3)) {
      fallbackProbes.push(
        { path: `${prefix}/_history`, source: 'history' },
        { path: `${prefix}/audit_history`, source: 'audit_history' },
        { path: `${prefix}/history`, source: 'history' }
      );
    }

    fallbackProbes.push(
      { path: `/api/v3/assets/${encodedId}/histories`, source: 'history' },
      { path: `/api/v3/assets/${encodedId}/audit_histories`, source: 'audit_history' }
    );

    const probeDeadlineAt = Date.now() + 8500;
    const BATCH_SIZE = 4;
    for (let i = 0; i < fallbackProbes.length && rawHistoryRows.length === 0; i += BATCH_SIZE) {
      if (Date.now() >= probeDeadlineAt) break;
      const batch = fallbackProbes.slice(i, i + BATCH_SIZE);
      const batchTimeout = Math.min(4800, Math.max(2000, probeDeadlineAt - Date.now()));
      const results = await Promise.all(
        batch.map(async (probe) => ({
          probe,
          resp: await fetchHistoryEndpointWithFallback(probe.path, batchTimeout),
        }))
      );
      for (const item of results) {
        if (inspectProbe(item.resp, item.probe.source, item.probe.path)) {
          break;
        }
      }
      if (endpointRespondedEmptyOk && rawHistoryRows.length === 0) {
        // Already confirmed a real history endpoint returned 200 OK with []
        break;
      }
    }
  }

  const parsedLiveEvents = parseAssetHistoryItems(rawHistoryRows).map((ev) => ({
    ...ev,
    source: historySource === 'unavailable' ? 'sdp_audit' : historySource,
  }));

  // Persist live SDP audit history rows deterministically to internal DB
  if (parsedLiveEvents.length > 0) {
    try {
      const dbRecords: ManageEngineAssetCustodyHistoryRecord[] = parsedLiveEvents.map((ev) => ({
        id: makeCustodyEventHashId(connector.id, cleanId, [
          ev.timestampMs ?? ev.displayTime,
          ev.action,
          ev.fieldName,
          ev.fromValue,
          ev.toValue,
          ev.changedBy,
        ]),
        connectorId: connector.id,
        assetId: cleanId,
        assetTag: asset.assetTag || asset.barcode || '',
        assetName: asset.name || '',
        timestamp: ev.timestamp,
        timestampMs: ev.timestampMs,
        displayTime: ev.displayTime,
        action: ev.action,
        changedBy: ev.changedBy,
        fieldName: ev.fieldName,
        fromValue: ev.fromValue,
        toValue: ev.toValue,
        isOwnershipChange: ev.isOwnershipChange,
        source: ev.source || 'sdp_audit',
        details: ev.details,
      }));
      await appendManageEngineAssetCustodyEventsInDb(connector.id, dbRecords);
    } catch {}
  }

  // Merge live SDP events + persisted DB custody transitions (e.g. panel_sync_diff + earlier saved SDP history)
  const storedDbEvents = await getManageEngineAssetCustodyEventsFromDb(connector.id, cleanId).catch(
    () => [] as ManageEngineAssetCustodyHistoryRecord[]
  );

  const mergedEventMap = new Map<string, SdpAssetCustodyEvent>();
  const makeSignatureKey = (e: {
    timestampMs: number | null;
    fieldName: string;
    fromValue: string;
    toValue: string;
    action: string;
  }) =>
    `${e.timestampMs ?? 0}|${e.fieldName.toLowerCase()}|${e.fromValue.toLowerCase()}|${e.toValue.toLowerCase()}|${e.action.toLowerCase()}`;

  for (const ev of parsedLiveEvents) {
    mergedEventMap.set(makeSignatureKey(ev), ev);
  }
  for (const dbEv of storedDbEvents) {
    const key = makeSignatureKey(dbEv);
    if (!mergedEventMap.has(key)) {
      mergedEventMap.set(key, {
        id: dbEv.id,
        timestamp: dbEv.timestamp,
        timestampMs: dbEv.timestampMs,
        displayTime: dbEv.displayTime,
        action: dbEv.action,
        changedBy: dbEv.changedBy,
        fieldName: dbEv.fieldName,
        fromValue: dbEv.fromValue,
        toValue: dbEv.toValue,
        isOwnershipChange: dbEv.isOwnershipChange,
        source: dbEv.source,
        details: dbEv.details,
      });
    }
  }

  const allHistoryEvents = Array.from(mergedEventMap.values()).sort(
    (a, b) => (b.timestampMs ?? 0) - (a.timestampMs ?? 0)
  );
  const custodyTimeline = allHistoryEvents.filter((ev) => ev.isOwnershipChange);
  const previousHolders = deriveHolderSpansFromTimeline(custodyTimeline, asset);

  if (historySource === 'unavailable' && allHistoryEvents.length > 0) {
    historySource = 'panel_sync_diff';
  }
  const historySupported =
    historySource !== 'unavailable' || endpointRespondedEmptyOk || allHistoryEvents.length > 0;

  const historyProbeInfo: SdpAssetDetailPayload['historyProbeInfo'] = {
    supported: historySupported,
    reason: historySupported
      ? 'supported'
      : deniedCode
      ? 'permission_denied'
      : 'endpoint_not_exposed',
    httpCode: deniedCode ?? lastProbeHttpCode,
    ...(matchedHistoryEndpoint ? { matchedEndpoint: matchedHistoryEndpoint } : {}),
  };

  // Extract additional hardware/inventory metadata from rawAsset safely
  const rawFields: Array<{ label: string; value: string }> = [];
  const interestingKeys: Array<[string, string]> = [
    ['workstation', 'Workstation'],
    ['os_info', 'OS Info'],
    ['operating_system', 'Operating System'],
    ['domain', 'Domain'],
    ['ram', 'Memory (RAM)'],
    ['processor', 'Processor'],
    ['hard_disk', 'Storage'],
    ['service_pack', 'Service Pack'],
    ['impact', 'Impact'],
    ['invoice_no', 'Invoice No.'],
    ['po_number', 'PO Number'],
    ['lease_end_date', 'Lease End Date'],
    ['salvage_value', 'Salvage Value'],
    ['last_audit', 'Last Inventory Audit'],
    ['last_success_audit', 'Last Successful Audit'],
    ['owned_by', 'Owned By'],
    ['assigned_time', 'Assigned Time'],
    ['created_time', 'Created Time'],
  ];
  for (const [key, label] of interestingKeys) {
    const val = rawAsset[key];
    if (val === null || val === undefined) continue;
    if (typeof val === 'object') {
      if (val.display_value !== undefined) {
        const dt = String(val.display_value).trim();
        if (dt) rawFields.push({ label, value: dt });
        continue;
      }
      const subEntries = Object.entries(val)
        .map(([sk, sv]) => {
          const sText = extractSdpNamedValue(sv);
          return sText ? `${prettifyUdfKey(sk)}: ${sText}` : '';
        })
        .filter(Boolean);
      if (subEntries.length > 0) {
        rawFields.push({ label, value: subEntries.slice(0, 6).join(' · ') });
      }
    } else {
      const txt = String(val).trim();
      if (txt) rawFields.push({ label, value: txt });
    }
  }
  for (const udf of asset.udfPairs) {
    rawFields.push({ label: udf.label, value: udf.value });
  }

  return {
    asset,
    currentHolder: asset.assignedUser.isAssigned ? asset.assignedUser.name : 'Unassigned',
    currentHolderEmail: asset.assignedUser.email || '',
    previousHolders,
    custodyTimeline,
    allHistoryEvents,
    historySource,
    historySupported,
    historyProbeInfo,
    rawFields,
    warnings,
  };
}

// ============================================================================
// ManageEngine ServiceDesk Plus — Ticketing Executive & Comparative Reports
// ============================================================================

export function parseSdpDurationMs(raw: any, allowZero = false): number | null {
  if (raw === null || raw === undefined || raw === '') return null;

  const parseLooseNum = (v: unknown): number => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'string') {
      const m = v.trim().match(/-?\d+(?:\.\d+)?/);
      if (!m) return 0;
      const n = Number(m[0]);
      return Number.isFinite(n) ? n : 0;
    }
    return 0;
  };

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    if (raw === 0) return allowZero ? 0 : null;
    // SDP value >= 1000 is typically milliseconds; small positive numbers are minutes
    return raw >= 1000 ? raw : raw * 60_000;
  }

  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s) return null;
    if (/^\d+(\.\d+)?$/.test(s)) {
      const n = Number(s);
      if (!Number.isFinite(n) || n < 0) return null;
      if (n === 0) return allowZero ? 0 : null;
      return n >= 1000 ? n : n * 60_000;
    }
    const hms = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
    if (hms) {
      const h = Number(hms[1] || 0);
      const m = Number(hms[2] || 0);
      const sec = Number(hms[3] || 0);
      const total = (h * 3600 + m * 60 + sec) * 1000;
      if (total === 0) return allowZero ? 0 : null;
      return total > 0 ? total : null;
    }
    let totalSec = 0;
    const dMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:d|day|days|day\(s\)|روز)/i);
    const hMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hr\(s\)|hour|hours|hour\(s\)|ساعت)/i);
    const mMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|min\(s\)|minute|minutes|minute\(s\)|دقیقه)/i);
    const sMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|sec\(s\)|second|seconds|ثانیه)/i);
    const matchedUnit = Boolean(dMatch || hMatch || mMatch || sMatch);
    if (dMatch) totalSec += Number(dMatch[1]) * 86400;
    if (hMatch) totalSec += Number(hMatch[1]) * 3600;
    if (mMatch) totalSec += Number(mMatch[1]) * 60;
    if (sMatch) totalSec += Number(sMatch[1]);
    if (matchedUnit && totalSec === 0) return allowZero ? 0 : null;
    return totalSec > 0 ? Math.round(totalSec * 1000) : null;
  }

  if (typeof raw === 'object') {
    const hasUnitKey =
      'days' in raw ||
      'day' in raw ||
      'hours' in raw ||
      'hour' in raw ||
      'minutes' in raw ||
      'minute' in raw ||
      'seconds' in raw ||
      'second' in raw;
    const days = parseLooseNum(raw.days ?? raw.day ?? 0);
    const hrs = parseLooseNum(raw.hours ?? raw.hour ?? 0);
    const mins = parseLooseNum(raw.minutes ?? raw.minute ?? 0);
    const secs = parseLooseNum(raw.seconds ?? raw.second ?? 0);
    if (days > 0 || hrs > 0 || mins > 0 || secs > 0) {
      const total = (days * 86400 + hrs * 3600 + mins * 60 + secs) * 1000;
      if (total > 0) return Math.round(total);
    }

    const displayVal = String(raw.display_value ?? raw.displayValue ?? '').trim();
    const rawNumSource = raw.value ?? raw.duration ?? raw.ms;
    const numVal = rawNumSource !== undefined && rawNumSource !== null && rawNumSource !== '' ? Number(rawNumSource) : NaN;
    if (Number.isFinite(numVal) && numVal > 0) {
      if (numVal >= 1000) return Math.round(numVal);
      if (displayVal) {
        const parsedDisplay = parseSdpDurationMs(displayVal, allowZero);
        if (parsedDisplay && parsedDisplay > 0) return parsedDisplay;
      }
      if (/min|دقیقه/i.test(displayVal)) return Math.round(numVal * 60_000);
      if (/hr|hour|ساعت/i.test(displayVal)) return Math.round(numVal * 3_600_000);
      return Math.round(numVal * 1000);
    }

    if (displayVal) {
      const parsedDisp = parseSdpDurationMs(displayVal, allowZero);
      if (parsedDisp !== null) return parsedDisp;
    }

    if (allowZero && ((Number.isFinite(numVal) && numVal === 0) || hasUnitKey)) {
      return 0;
    }
  }

  return null;
}

export function extractExplicitOnHoldMs(obj: any): number | null {
  if (!obj || typeof obj !== 'object') return null;
  const candidates = [
    obj.onhold_time,
    obj.on_hold_time,
    obj.time_on_hold,
    obj.total_time_on_hold,
    obj.hold_time,
    obj.sla?.onhold_time,
    obj.sla?.on_hold_time,
    obj.sla_details?.onhold_time,
    obj.sla_details?.on_hold_time,
  ];
  let sawZero = false;
  for (const cand of candidates) {
    const parsed = parseSdpDurationMs(cand, true);
    if (parsed !== null) {
      if (parsed > 0) return parsed;
      sawZero = true;
    }
  }
  return sawZero ? 0 : null;
}

export function isOnHoldStatusLabel(label: string): boolean {
  const clean = String(label || '').trim();
  if (!clean) return false;
  if (classifyStatusBucket(clean, false) === 'on_hold') return true;
  return /(\bon[\s_-]*hold\b|onhold|awaiting\s+(customer|user|vendor|third[\s-]?party|reply|feedback)|pending\s+(customer|user|vendor|approval)|تعلیق|توقف|معلق|در\s*انتظار\s*کاربر)/i.test(
    clean
  );
}

export function computeOnHoldDurationFromHistory(
  parsedHist: Array<{
    ms: number | null;
    operation: string;
    changes: Array<{ field: string; oldValue: string; newValue: string }>;
  }>,
  ticketCreatedAtMs: number | null,
  fallbackCloseEndMs: number | null,
  isCurrentlyOnHold: boolean,
  nowMs = Date.now()
): { holdMs: number; sawHoldTransition: boolean } {
  let holdStartedAtMs: number | null = null;
  let holdMs = 0;
  let sawHoldTransition = false;
  let prevStatusSeen = '';

  for (const entry of parsedHist) {
    const opUp = String(entry.operation || '').trim().toUpperCase();
    const statusChanges = (entry.changes || []).filter((ch) =>
      /status|state|وضعیت/i.test(ch.field)
    );

    if (statusChanges.length > 0) {
      for (const ch of statusChanges) {
        const effectiveOld = ch.oldValue || prevStatusSeen;
        const effectiveNew = ch.newValue;
        const oldIsHold = isOnHoldStatusLabel(effectiveOld);
        const newIsHold = isOnHoldStatusLabel(effectiveNew);

        if (newIsHold && !oldIsHold) {
          sawHoldTransition = true;
          if (holdStartedAtMs === null && entry.ms) {
            holdStartedAtMs = entry.ms;
          }
        } else if (!newIsHold && effectiveNew && (oldIsHold || holdStartedAtMs !== null)) {
          sawHoldTransition = true;
          if (holdStartedAtMs === null && oldIsHold && ticketCreatedAtMs && entry.ms && entry.ms >= ticketCreatedAtMs) {
            holdStartedAtMs = ticketCreatedAtMs;
          }
          if (holdStartedAtMs !== null && entry.ms && entry.ms >= holdStartedAtMs) {
            holdMs += entry.ms - holdStartedAtMs;
            holdStartedAtMs = null;
          }
        } else if (newIsHold) {
          sawHoldTransition = true;
          if (holdStartedAtMs === null && entry.ms) {
            holdStartedAtMs = entry.ms;
          }
        }

        if (effectiveNew) {
          prevStatusSeen = effectiveNew;
        }
      }
    } else if (entry.ms) {
      if (/^(HOLD|ON_HOLD|ONHOLD|PUT_ON_HOLD)$/i.test(opUp)) {
        sawHoldTransition = true;
        if (holdStartedAtMs === null) {
          holdStartedAtMs = entry.ms;
        }
      } else if (/^(RESUME|UNHOLD|RELEASE|RESOLVE|CLOSE|COMPLETE)$/i.test(opUp) && holdStartedAtMs !== null) {
        sawHoldTransition = true;
        if (entry.ms >= holdStartedAtMs) {
          holdMs += entry.ms - holdStartedAtMs;
          holdStartedAtMs = null;
        }
      }
    }
  }

  if (holdStartedAtMs !== null) {
    const endMs = isCurrentlyOnHold
      ? nowMs
      : fallbackCloseEndMs && fallbackCloseEndMs >= holdStartedAtMs
      ? fallbackCloseEndMs
      : nowMs;
    if (endMs > holdStartedAtMs) {
      holdMs += endMs - holdStartedAtMs;
    }
  }

  return { holdMs, sawHoldTransition };
}

function normalizeStatusIdentityKey(name: string): string {
  return String(name || '')
    .trim()
    .replace(/[\u064A\u0649]/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
    .replace(/\u200C/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function isSentinelStatusValue(label: string): boolean {
  const clean = String(label || '').trim().toLowerCase();
  return (
    !clean ||
    clean === '-' ||
    clean === '—' ||
    clean === 'none' ||
    clean === 'null' ||
    clean === 'undefined' ||
    clean === 'n/a'
  );
}

function isTicketStatusHistoryField(field: string): boolean {
  const f = String(field || '').trim().toLowerCase();
  if (!f) return false;
  if (/(approval|sla|task|worklog|survey|notification|email|mail|تایید|تأیید|نظرسنجی)/i.test(f)) {
    return false;
  }
  return (
    /^(request[\s._-]*)?(status|state)(\.name)?$|^status[\s._-]*name$|^وضعیت(\s*درخواست|\s*تیکت)?$/i.test(
      f
    ) ||
    (/(status|state|وضعیت)/i.test(f) &&
      !/(sub|child|parent|asset|ci|service|problem|change)/i.test(f))
  );
}

export function computeStatusDurationsFromHistory(
  parsedHist: Array<{
    ms: number | null;
    operation: string;
    textSummary?: string;
    changes: Array<{ field: string; oldValue: string; newValue: string }>;
  }>,
  ticketCreatedAtMs: number | null,
  currentStatusName: string,
  isCurrentClosed: boolean,
  resolvedAtMs: number | null,
  completedAtMs: number | null,
  fallbackEndMs: number | null,
  nowMs = Date.now()
): { durationsMs: Record<string, number>; sawStatusTransition: boolean } {
  const durationsByKey = new Map<string, { label: string; ms: number }>();
  const addDuration = (rawLabel: string, deltaMs: number) => {
    const label = String(rawLabel || '').trim();
    if (isSentinelStatusValue(label) || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    const key = normalizeStatusIdentityKey(label);
    if (!key) return;
    const prev = durationsByKey.get(key);
    if (prev) {
      prev.ms += deltaMs;
    } else {
      durationsByKey.set(key, { label, ms: deltaMs });
    }
  };

  let activeStatus = '';
  let activeStartMs: number | null = null;
  let sawStatusTransition = false;

  for (const entry of parsedHist) {
    const opUp = String(entry.operation || '').trim().toUpperCase();
    let statusChanges = (entry.changes || []).filter((ch) => isTicketStatusHistoryField(ch.field));

    if (statusChanges.length === 0 && entry.textSummary) {
      const m = entry.textSummary.match(
        /(?:request\s+)?status\s+(?:changed|updated|modified)\s+from\s+["']?([^"'\n.]{1,60}?)["']?\s+to\s+["']?([^"'\n.]{1,60}?)["']?(?:[.,;\n]|$)/i
      );
      if (m && m[1] && m[2]) {
        statusChanges = [{ field: 'Status', oldValue: m[1].trim(), newValue: m[2].trim() }];
      }
    }

    if (statusChanges.length === 0) continue;

    for (const ch of statusChanges) {
      const oldVal = isSentinelStatusValue(ch.oldValue) ? '' : String(ch.oldValue).trim();
      const newVal = isSentinelStatusValue(ch.newValue) ? '' : String(ch.newValue).trim();
      if (!oldVal && !newVal) continue;

      const evMs = entry.ms;
      if (evMs === null) {
        if (newVal) activeStatus = newVal;
        continue;
      }

      if (opUp === 'CREATE' || opUp === 'ADD') {
        const initStatus = newVal || oldVal;
        if (initStatus) {
          activeStatus = initStatus;
          activeStartMs = ticketCreatedAtMs && ticketCreatedAtMs <= evMs ? ticketCreatedAtMs : evMs;
          sawStatusTransition = true;
        }
        continue;
      }

      sawStatusTransition = true;

      if (!activeStatus) {
        if (oldVal && ticketCreatedAtMs && evMs >= ticketCreatedAtMs) {
          addDuration(oldVal, evMs - ticketCreatedAtMs);
        }
      } else if (activeStartMs !== null && evMs >= activeStartMs) {
        addDuration(activeStatus, evMs - activeStartMs);
      }

      if (newVal) {
        activeStatus = newVal;
        activeStartMs = evMs;
      }
    }
  }

  if (activeStatus && activeStartMs !== null) {
    const activeBucket = classifyStatusBucket(activeStatus, false);
    const isActiveTerminal = activeBucket === 'closed' || activeBucket === 'resolved';
    if (isActiveTerminal) {
      if (activeBucket === 'resolved' && completedAtMs && completedAtMs > activeStartMs) {
        addDuration(activeStatus, completedAtMs - activeStartMs);
      }
    } else if (isCurrentClosed) {
      const closeEnd =
        (resolvedAtMs && resolvedAtMs >= activeStartMs ? resolvedAtMs : null) ??
        (completedAtMs && completedAtMs >= activeStartMs ? completedAtMs : null) ??
        (fallbackEndMs && fallbackEndMs >= activeStartMs ? fallbackEndMs : null);
      if (closeEnd && closeEnd > activeStartMs) {
        addDuration(activeStatus, closeEnd - activeStartMs);
      }
    } else if (nowMs > activeStartMs) {
      addDuration(activeStatus, nowMs - activeStartMs);
    }
  } else if (
    !sawStatusTransition &&
    !isCurrentClosed &&
    ticketCreatedAtMs &&
    nowMs > ticketCreatedAtMs &&
    !isSentinelStatusValue(currentStatusName)
  ) {
    addDuration(currentStatusName, nowMs - ticketCreatedAtMs);
  }

  const durationsMs: Record<string, number> = {};
  for (const { label, ms } of durationsByKey.values()) {
    if (ms > 0) {
      durationsMs[label] = Math.round(ms);
    }
  }
  return { durationsMs, sawStatusTransition };
}

function classifySurveySentimentValue(
  rawRating: unknown,
  rawMaxRating: unknown,
  rawLabel: string
): {
  sentiment: SdpSurveySentiment;
  rating: number | null;
  ratingMax: number | null;
  label: string;
} {
  const cleanLabel = rawLabel.trim();
  const lower = cleanLabel.toLowerCase();
  const numRating =
    typeof rawRating === 'number'
      ? rawRating
      : typeof rawRating === 'string' && /^\d+(\.\d+)?$/.test(rawRating.trim())
      ? Number(rawRating.trim())
      : null;
  const numMax =
    typeof rawMaxRating === 'number' && rawMaxRating > 0
      ? rawMaxRating
      : typeof rawMaxRating === 'string' && /^\d+(\.\d+)?$/.test(rawMaxRating.trim())
      ? Number(rawMaxRating.trim())
      : null;

  // Check explicit negative text before positive text ("not satisfied" / "dissatisfied")
  if (
    lower &&
    /(dissatisf|unsatisf|not\s*satisf|very\s*poor|poor|bad|unhappy|negative|disappoint|ناراضی|عدم\s*رضایت|ضعیف|بد)/i.test(
      lower
    )
  ) {
    return {
      sentiment: 'dissatisfied',
      rating: Number.isFinite(numRating as number) ? numRating : null,
      ratingMax: Number.isFinite(numMax as number) ? numMax : null,
      label: cleanLabel,
    };
  }
  if (
    lower &&
    /(satisf|happy|excellent|great|good|positive|delight|pleased|راضی|خوب|عالی|مطلوب)/i.test(lower)
  ) {
    return {
      sentiment: 'satisfied',
      rating: Number.isFinite(numRating as number) ? numRating : null,
      ratingMax: Number.isFinite(numMax as number) ? numMax : null,
      label: cleanLabel,
    };
  }
  if (lower && /(neutral|average|fair|moderate|okay|ok\b|متوسط|معمولی|خنثی)/i.test(lower)) {
    return {
      sentiment: 'neutral',
      rating: Number.isFinite(numRating as number) ? numRating : null,
      ratingMax: Number.isFinite(numMax as number) ? numMax : null,
      label: cleanLabel,
    };
  }

  if (numRating !== null && Number.isFinite(numRating) && numRating > 0) {
    const inferredMax =
      numMax && numMax >= numRating ? numMax : numRating > 10 ? 100 : numRating > 5 ? 10 : 5;
    const ratio = numRating / inferredMax;
    const sentiment: SdpSurveySentiment =
      ratio >= 0.7 ? 'satisfied' : ratio <= 0.45 ? 'dissatisfied' : 'neutral';
    return {
      sentiment,
      rating: numRating,
      ratingMax: inferredMax,
      label: cleanLabel || `${numRating}/${inferredMax}`,
    };
  }

  return {
    sentiment: 'none',
    rating: null,
    ratingMax: null,
    label: cleanLabel,
  };
}

function extractSdpSurveyFromPayload(rawObj: any): {
  sentiment: SdpSurveySentiment;
  rating: number | null;
  ratingMax: number | null;
  label: string;
  submittedAtMs: number | null;
  hasAnyField: boolean;
} {
  const empty = {
    sentiment: 'none' as SdpSurveySentiment,
    rating: null,
    ratingMax: null,
    label: '',
    submittedAtMs: null,
    hasAnyField: false,
  };
  if (!rawObj || typeof rawObj !== 'object') return empty;

  const surveyCandidates: any[] = [];
  for (const key of [
    'survey_result',
    'survey_results',
    'survey',
    'satisfaction_rating',
    'customer_satisfaction',
    'csat',
  ]) {
    const val = rawObj[key];
    if (Array.isArray(val)) {
      surveyCandidates.push(...val.filter((v) => v && typeof v === 'object'));
    } else if (val && typeof val === 'object') {
      surveyCandidates.push(val);
    }
  }
  // If rawObj itself is a sub-endpoint survey response object
  if (
    rawObj.rating !== undefined ||
    rawObj.satisfaction_rating !== undefined ||
    rawObj.overall_rating !== undefined ||
    rawObj.answers !== undefined ||
    rawObj.survey_questions !== undefined
  ) {
    surveyCandidates.push(rawObj);
    const rawTagUdf = rawObj.udf_fields;
    if (rawTagUdf && typeof rawTagUdf === 'object') {
      for (const [uKey, uVal] of Object.entries(rawTagUdf)) {
        if (/(survey|csat|satisf|rating|feedback|نظرسنجی|رضایت)/i.test(uKey) && uVal !== null && uVal !== undefined && String(uVal).trim()) {
          surveyCandidates.push({
            rating: uVal,
            rating_label: typeof uVal === 'object' ? (uVal as any)?.name ?? (uVal as any)?.display_value ?? '' : String(uVal),
          });
        }
      }
    }
  }

  let hasAnyField =
    surveyCandidates.length > 0 ||
    rawObj.is_survey_taken === true ||
    rawObj.survey_status !== undefined;

  for (const cand of surveyCandidates) {
    const answers = Array.isArray(cand.answers)
      ? cand.answers
      : Array.isArray(cand.survey_questions)
      ? cand.survey_questions
      : Array.isArray(cand.questions)
      ? cand.questions
      : [];

    const ratingRaw =
      cand.overall_rating ??
      cand.rating?.value ??
      cand.rating?.score ??
      cand.rating ??
      cand.score ??
      cand.satisfaction_rating ??
      cand.percentage ??
      answers[0]?.rating ??
      answers[0]?.score;

    const maxRaw =
      cand.max_rating ??
      cand.max_score ??
      cand.rating?.max_value ??
      cand.scale ??
      answers[0]?.max_rating;

    const labelRaw = String(
      cand.rating?.name ??
        cand.rating?.display_value ??
        cand.rating_label ??
        cand.satisfaction_level?.name ??
        cand.satisfaction_level ??
        cand.result ??
        cand.status?.name ??
        cand.status ??
        answers[0]?.answer?.name ??
        answers[0]?.answer ??
        answers[0]?.selected_option ??
        (typeof ratingRaw === 'string' && !/^\d+(\.\d+)?$/.test(ratingRaw.trim()) ? ratingRaw : '')
    ).trim();

    const ts = parseSdpTimestamp(
      cand.submitted_on ??
        cand.submitted_time ??
        cand.responded_time ??
        cand.created_time ??
        cand.updated_time
    );

    const classified = classifySurveySentimentValue(ratingRaw, maxRaw, labelRaw);
    if (classified.sentiment !== 'none') {
      return {
        sentiment: classified.sentiment,
        rating: classified.rating,
        ratingMax: classified.ratingMax,
        label: classified.label,
        submittedAtMs: ts.ms,
        hasAnyField: true,
      };
    }

    // Check answers array if top-level didn't yield sentiment
    for (const ans of answers) {
      const aRating = ans?.rating ?? ans?.score ?? ans?.value;
      const aLabel = String(
        ans?.answer?.name ??
          ans?.answer?.display_value ??
          ans?.answer ??
          ans?.rating_label ??
          ans?.choice ??
          ''
      ).trim();
      const aClassified = classifySurveySentimentValue(aRating, ans?.max_rating ?? maxRaw, aLabel);
      if (aClassified.sentiment !== 'none') {
        return {
          sentiment: aClassified.sentiment,
          rating: aClassified.rating,
          ratingMax: aClassified.ratingMax,
          label: aClassified.label,
          submittedAtMs: ts.ms,
          hasAnyField: true,
        };
      }
    }
  }

  return { ...empty, hasAnyField };
}

function resolveReportDateWindow(params: {
  dateRangePreset: ManageEngineSdpDateRangePreset;
  dateFrom?: string;
  dateTo?: string;
  clientRangeStartMs?: number | null;
  clientRangeEndMs?: number | null;
}): { minDateMs: number | null; maxDateMs: number | null; presetDays: number | null } {
  const { dateRangePreset, dateFrom, dateTo, clientRangeStartMs, clientRangeEndMs } = params;
  if (
    typeof clientRangeStartMs === 'number' &&
    Number.isFinite(clientRangeStartMs) &&
    clientRangeStartMs > 0
  ) {
    const end =
      typeof clientRangeEndMs === 'number' &&
      Number.isFinite(clientRangeEndMs) &&
      clientRangeEndMs >= clientRangeStartMs
        ? clientRangeEndMs
        : null;
    const spanDays =
      end !== null
        ? Math.max(1, Math.round((end - clientRangeStartMs) / 86_400_000))
        : null;
    return {
      minDateMs: clientRangeStartMs,
      maxDateMs: end,
      presetDays:
        dateRangePreset === 'today' || dateRangePreset === 'yesterday'
          ? 1
          : dateRangePreset === '7d'
          ? 7
          : dateRangePreset === '14d'
          ? 14
          : dateRangePreset === '30d'
          ? 30
          : dateRangePreset === '60d'
          ? 60
          : dateRangePreset === '90d'
          ? 90
          : dateRangePreset === '180d'
          ? 180
          : dateRangePreset === '270d'
          ? 270
          : dateRangePreset === '1y'
          ? 365
          : dateRangePreset === '2y'
          ? 730
          : spanDays,
    };
  }

  const now = new Date();
  const nowMs = now.getTime();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayStartMs = startOfToday.getTime();

  switch (dateRangePreset) {
    case 'today':
      return { minDateMs: todayStartMs, maxDateMs: null, presetDays: 1 };
    case 'yesterday': {
      const yStart = todayStartMs - 86_400_000;
      const yEnd = todayStartMs - 1;
      return { minDateMs: yStart, maxDateMs: yEnd, presetDays: 1 };
    }
    case '7d':
      return { minDateMs: nowMs - 7 * 86_400_000, maxDateMs: null, presetDays: 7 };
    case '14d':
      return { minDateMs: nowMs - 14 * 86_400_000, maxDateMs: null, presetDays: 14 };
    case '30d':
      return { minDateMs: nowMs - 30 * 86_400_000, maxDateMs: null, presetDays: 30 };
    case '60d':
      return { minDateMs: nowMs - 60 * 86_400_000, maxDateMs: null, presetDays: 60 };
    case '90d':
      return { minDateMs: nowMs - 90 * 86_400_000, maxDateMs: null, presetDays: 90 };
    case '180d':
      return { minDateMs: nowMs - 180 * 86_400_000, maxDateMs: null, presetDays: 180 };
    case '270d':
      return { minDateMs: nowMs - 270 * 86_400_000, maxDateMs: null, presetDays: 270 };
    case '1y':
      return { minDateMs: nowMs - 365 * 86_400_000, maxDateMs: null, presetDays: 365 };
    case '2y':
      return { minDateMs: nowMs - 730 * 86_400_000, maxDateMs: null, presetDays: 730 };
    case 'custom': {
      let minMs: number | null = null;
      let maxMs: number | null = null;
      if (dateFrom) {
        const d = Date.parse(`${dateFrom}T00:00:00`);
        if (Number.isFinite(d)) minMs = d;
      }
      if (dateTo) {
        const d = Date.parse(`${dateTo}T23:59:59.999`);
        if (Number.isFinite(d)) maxMs = d;
      }
      const days =
        minMs !== null && maxMs !== null && maxMs >= minMs
          ? Math.max(1, Math.ceil((maxMs - minMs) / 86_400_000))
          : null;
      return { minDateMs: minMs, maxDateMs: maxMs, presetDays: days };
    }
    case 'all':
    default:
      return { minDateMs: null, maxDateMs: null, presetDays: null };
  }
}

function toLocalYmd(ms: number, tzOffsetMinutes?: number): string {
  const adjusted =
    typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)
      ? new Date(ms - tzOffsetMinutes * 60_000)
      : new Date(ms);
  const y = adjusted.getUTCFullYear();
  const m = String(adjusted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(adjusted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalHour(ms: number, tzOffsetMinutes?: number): number {
  const adjusted =
    typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)
      ? new Date(ms - tzOffsetMinutes * 60_000)
      : new Date(ms);
  return adjusted.getUTCHours();
}

function pct(num: number, den: number): number {
  if (!den || den <= 0 || !Number.isFinite(num)) return 0;
  return Math.round((num / den) * 1000) / 10;
}

export async function fetchSdpTicketsReport(params: {
  connectorId: string;
  dateField?: 'created' | 'lastResponse';
  dateRangePreset?: ManageEngineSdpDateRangePreset;
  dateFrom?: string;
  dateTo?: string;
  clientRangeStartMs?: number | null;
  clientRangeEndMs?: number | null;
  tzOffsetMinutes?: number;
  technicians?: string[];
  requesters?: string[];
  statuses?: string[];
  priorities?: string[];
  groups?: string[];
  search?: string;
  hideClosed?: boolean;
  overdueOnly?: boolean;
  unassignedOnly?: boolean;
  unansweredOnly?: boolean;
  maxScanTickets?: number;
  ictHeadcountOverride?: number | null;
  surveyQueryReportId?: string;
  forceRefresh?: boolean;
}): Promise<SdpTicketsReportPayload> {
  const startedAt = Date.now();

  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const dateRangePreset: ManageEngineSdpDateRangePreset = params.dateRangePreset || '30d';
  const dateField: 'created' | 'lastResponse' =
    params.dateField === 'lastResponse' ? 'lastResponse' : 'created';
  const { minDateMs, maxDateMs, presetDays } = resolveReportDateWindow({
    dateRangePreset,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    clientRangeStartMs: params.clientRangeStartMs,
    clientRangeEndMs: params.clientRangeEndMs,
  });

  // When a specific date window is active, NEVER cap the report by the "Recent Tickets" limit!
  const isDateBounded =
    dateRangePreset !== 'all' && (minDateMs !== null || maxDateMs !== null);
  const rawScanNum = Number(params.maxScanTickets);
  const isUnlimitedScan =
    params.maxScanTickets === -1 ||
    String(params.maxScanTickets ?? '').trim().toLowerCase() === 'all' ||
    rawScanNum === -1 ||
    rawScanNum === 0;
  const maxScanTickets = isDateBounded
    ? 100_000
    : isUnlimitedScan
    ? 500_000
    : Math.min(
        100_000,
        Math.max(500, Number.isFinite(rawScanNum) && rawScanNum > 0 ? Math.round(rawScanNum) : 1000)
      );
  const OVERALL_DEADLINE_MS =
    isDateBounded || isUnlimitedScan || maxScanTickets > 5_000 ? 95_000 : 35_000;
  const deadlineAt = startedAt + OVERALL_DEADLINE_MS;

  const tzOffsetMinutes =
    typeof params.tzOffsetMinutes === 'number' && Number.isFinite(params.tzOffsetMinutes)
      ? params.tzOffsetMinutes
      : new Date().getTimezoneOffset();

  if (params.forceRefresh) {
    for (const k of reportRawRequestsCache.keys()) {
      if (k.startsWith(`${connector.id}::`)) reportRawRequestsCache.delete(k);
    }
    for (const k of reportTicketEnrichCache.keys()) {
      if (k.startsWith(`${connector.id}::`)) reportTicketEnrichCache.delete(k);
    }
    connectorReportProbeCache.delete(connector.id);
  }

  const probeState = connectorReportProbeCache.get(connector.id) || {};
  const warnings: string[] = [];
  let rawRequests: any[] = [];
  let totalAvailableInSdp = 0;
  let truncated = false;

  const rawCacheKey = `${connector.id}::${dateField}::${dateRangePreset}::${minDateMs || 0}::${maxDateMs || 0}::${isDateBounded ? 'full' : maxScanTickets}`;
  const cachedRaw = !params.forceRefresh ? reportRawRequestsCache.get(rawCacheKey) : null;

  if (cachedRaw && cachedRaw.expiresAt > Date.now()) {
    rawRequests = cachedRaw.rawRequests;
    totalAvailableInSdp = cachedRaw.totalAvailableInSdp;
    truncated = cachedRaw.truncated;
    warnings.push(...cachedRaw.warnings);
  } else {
    const pageSize = 100;
    const maxPages = Math.ceil(maxScanTickets / pageSize);
    const seenIds = new Set<string>();
    type QueryMode = 'date_and' | 'date_between' | 'sorted' | 'minimal' | 'bare';

    const buildDateCriteria = (variant: 'date_and' | 'date_between'): any => {
      if (!isDateBounded || dateField !== 'created') return undefined;
      if (variant === 'date_between' && minDateMs !== null && maxDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'between',
          values: [String(minDateMs), String(maxDateMs)],
        };
      }
      if (minDateMs !== null && maxDateMs !== null) {
        return [
          {
            field: 'created_time',
            condition: 'greater_than',
            value: String(Math.max(0, minDateMs - 1)),
          },
          {
            field: 'created_time',
            condition: 'less_than',
            value: String(maxDateMs + 1),
            logical_operator: 'AND',
          },
        ];
      }
      if (minDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'greater_than',
          value: String(Math.max(0, minDateMs - 1)),
        };
      }
      if (maxDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'less_than',
          value: String(maxDateMs + 1),
        };
      }
      return undefined;
    };

    const runRequestsPage = async (mode: QueryMode, startIndex: number, timeoutMs: number) => {
      let query: Record<string, string> | undefined;
      if (mode === 'date_and' || mode === 'date_between') {
        const searchCriteria = buildDateCriteria(mode);
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
          sort_field: 'created_time',
          sort_order: 'desc',
          ...(searchCriteria ? { search_criteria: searchCriteria } : {}),
        });
      } else if (mode === 'sorted') {
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
          sort_field: 'created_time',
          sort_order: 'desc',
        });
      } else if (mode === 'minimal') {
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
        });
      }

      return invokeSdpApiPaced<any>(connector.id, {
        method: 'GET',
        relativePath: '/api/v3/requests',
        ...(query ? { query } : {}),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs,
      });
    };

    const shouldFallback = (resp: InvokeExternalApiResponse<any>): boolean => {
      if (!resp.ok) {
        return (
          resp.httpCode === 400 ||
          resp.httpCode === 404 ||
          resp.httpCode === 406 ||
          resp.httpCode === 412 ||
          resp.httpCode === 415
        );
      }
      const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
      return Boolean(errMsg && !/auth|token|unauthorized|permission/i.test(errMsg));
    };

    // Choose adaptive modern query sequence (server-side date search_criteria first when date-bounded)
    const candidateModes: QueryMode[] = [];
    if (isDateBounded && dateField === 'created' && probeState.dateCriteriaSupported !== 'unsupported') {
      if (probeState.dateCriteriaSupported === 'between' && minDateMs !== null && maxDateMs !== null) {
        candidateModes.push('date_between', 'date_and');
      } else {
        candidateModes.push('date_and');
        if (minDateMs !== null && maxDateMs !== null) {
          candidateModes.push('date_between');
        }
      }
    }
    candidateModes.push('sorted', 'minimal', 'bare');

    let activeQueryMode: QueryMode = candidateModes[0];
    let firstResp: InvokeExternalApiResponse<any> | null = null;
    try {
      for (const mode of candidateModes) {
        const resp = await runRequestsPage(mode, 1, mode.startsWith('date_') ? 11000 : 10000);
        firstResp = resp;
        activeQueryMode = mode;
        if (resp.ok && !extractSdpResponseError(resp.data, resp.httpCode, resp.rawText) && resp.data) {
          if (mode === 'date_and') probeState.dateCriteriaSupported = 'and_array';
          else if (mode === 'date_between') probeState.dateCriteriaSupported = 'between';
          break;
        }
        if (!shouldFallback(resp)) {
          break;
        }
        if (mode === 'date_between' || (mode === 'date_and' && (minDateMs === null || maxDateMs === null))) {
          probeState.dateCriteriaSupported = 'unsupported';
        }
      }
    } catch (err: any) {
      throw classifySdpConnectionError(err, connector.baseUrl);
    }

    const firstErr = firstResp
      ? extractSdpResponseError(firstResp.data, firstResp.httpCode, firstResp.rawText)
      : 'Empty response';
    if (!firstResp || !firstResp.ok || firstErr || !firstResp.data) {
      throw buildSdpResponseFailure(
        firstResp as InvokeExternalApiResponse<any>,
        connector.baseUrl,
        'Failed to load tickets for ManageEngine ServiceDesk Plus report',
        'خطای دریافت تیکت‌ها برای گزارش ManageEngine ServiceDesk Plus',
        connector.authType
      );
    }

    const firstList: any[] = Array.isArray(firstResp.data.requests)
      ? firstResp.data.requests
      : firstResp.data.request
      ? [firstResp.data.request]
      : [];
    const firstInfo = firstResp.data.list_info || {};
    totalAvailableInSdp = Number(firstInfo.total_count ?? firstList.length) || firstList.length;

    let oldestCreatedOnLastPage: number | null = null;
    for (const r of firstList) {
      const rid = String(r?.id ?? r?.workorderid ?? '').trim();
      if (!rid || seenIds.has(rid)) continue;
      seenIds.add(rid);
      rawRequests.push(r);
      const cMs = parseSdpTimestamp(r?.created_time).ms;
      if (cMs && (oldestCreatedOnLastPage === null || cMs < oldestCreatedOnLastPage)) {
        oldestCreatedOnLastPage = cMs;
      }
    }

    let hasMore =
      activeQueryMode !== 'bare' &&
      (Boolean(firstInfo.has_more_rows) || (firstList.length >= pageSize && rawRequests.length < maxScanTickets));

    const isSortedDescByCreated =
      activeQueryMode === 'sorted' || activeQueryMode === 'date_and' || activeQueryMode === 'date_between';

    if (
      isSortedDescByCreated &&
      dateField === 'created' &&
      minDateMs !== null &&
      oldestCreatedOnLastPage !== null &&
      oldestCreatedOnLastPage < minDateMs - 86_400_000
    ) {
      hasMore = false;
    }

    // Fetch subsequent pages in parallel batches for fast full date-window / high-limit coverage
    const SCAN_STOP_AT =
      startedAt + (isDateBounded || isUnlimitedScan || maxScanTickets > 5_000 ? 68_000 : 16_000);
    const PAGE_BATCH = isUnlimitedScan || maxScanTickets >= 5_000 ? 3 : 2;
    let nextPage = 2;

    while (nextPage <= maxPages && hasMore && rawRequests.length < maxScanTickets) {
      if (Date.now() > SCAN_STOP_AT || deadlineAt - Date.now() < 8000) {
        warnings.push(
          `Scanned ${rawRequests.length} tickets within report budget (paused at page ${nextPage} to keep deep analytics responsive).`
        );
        truncated = true;
        break;
      }

      const batchPages: number[] = [];
      for (let b = 0; b < PAGE_BATCH && nextPage <= maxPages; b++, nextPage++) {
        batchPages.push(nextPage);
      }

      const batchResults = await Promise.all(
        batchPages.map(async (pg) => {
          const startIndex = (pg - 1) * pageSize + 1;
          try {
            const pResp = await runRequestsPage(activeQueryMode, startIndex, 7500);
            return { pg, pResp };
          } catch {
            return { pg, pResp: null };
          }
        })
      );

      let batchStopped = false;
      for (const { pResp } of batchResults) {
        if (!pResp || !pResp.ok || !Array.isArray(pResp.data?.requests)) {
          hasMore = false;
          batchStopped = true;
          break;
        }
        const rows = pResp.data.requests;
        let added = 0;
        let pageOldestCreated: number | null = null;
        for (const r of rows) {
          const rid = String(r?.id ?? r?.workorderid ?? '').trim();
          if (!rid || seenIds.has(rid)) continue;
          seenIds.add(rid);
          rawRequests.push(r);
          added++;
          const cMs = parseSdpTimestamp(r?.created_time).ms;
          if (cMs && (pageOldestCreated === null || cMs < pageOldestCreated)) {
            pageOldestCreated = cMs;
          }
          if (rawRequests.length >= maxScanTickets) break;
        }
        const pInfo = pResp.data.list_info || {};
        const pageHasMore = added > 0 && (Boolean(pInfo.has_more_rows) || rows.length >= pageSize);
        if (!pageHasMore) {
          hasMore = false;
          batchStopped = true;
          break;
        }
        if (
          isSortedDescByCreated &&
          dateField === 'created' &&
          minDateMs !== null &&
          pageOldestCreated !== null &&
          pageOldestCreated < minDateMs - 86_400_000
        ) {
          hasMore = false;
          batchStopped = true;
          break;
        }
      }
      if (batchStopped) break;
    }

    if (totalAvailableInSdp > rawRequests.length && hasMore) {
      truncated = true;
    }

    reportRawRequestsCache.set(rawCacheKey, {
      expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
      rawRequests,
      totalAvailableInSdp,
      truncated,
      warnings: [...warnings],
    });
  }

  const [catalogs, techDirectoryEntries] = await Promise.all([
    fetchSdpCatalogsCached(connector.id, Math.min(deadlineAt, Date.now() + 4500)),
    Date.now() < deadlineAt - 2000
      ? fetchSdpTechnicianDirectory({ connectorId: connector.id, forceRefresh: false }).catch(
          () => [] as SdpTechnicianDirectoryEntry[]
        )
      : Promise.resolve([] as SdpTechnicianDirectoryEntry[]),
  ]);
  const rawTechs = catalogs.techs || [];
  const techEmailLookup = new Map<string, string>();
  const techDeptLookup = new Map<string, string>();
  const techSupportGroupLookup = new Map<string, string>();
  const catalogTechNames: Array<{ id: string; name: string; email: string; department: string }> = [];
  const seenCatalogNorm = new Set<string>();

  const registerTechMetadata = (
    tId: string,
    tName: string,
    tEmail: string,
    tDept: string,
    supportGroups?: string[]
  ) => {
    if (!tName || /^(unassigned|none|-|null)$/i.test(tName)) return;
    const norm = normalizeTechIdentityKey(tName);
    if (!norm) return;
    if (!seenCatalogNorm.has(norm)) {
      seenCatalogNorm.add(norm);
      catalogTechNames.push({ id: tId || norm, name: tName, email: tEmail, department: tDept });
    }
    if (tEmail) {
      if (!techEmailLookup.has(norm)) techEmailLookup.set(norm, tEmail);
      if (!techEmailLookup.has(tName.toLowerCase())) techEmailLookup.set(tName.toLowerCase(), tEmail);
      if (tId && !techEmailLookup.has(tId)) techEmailLookup.set(tId, tEmail);
    }
    if (tDept) {
      if (!techDeptLookup.has(norm)) techDeptLookup.set(norm, tDept);
      if (!techDeptLookup.has(tName.toLowerCase())) techDeptLookup.set(tName.toLowerCase(), tDept);
      if (tId && !techDeptLookup.has(tId)) techDeptLookup.set(tId, tDept);
      if (tEmail && !techDeptLookup.has(tEmail.toLowerCase())) techDeptLookup.set(tEmail.toLowerCase(), tDept);
    }
    const firstSg = (supportGroups || []).find((g) => g && g !== '-');
    if (firstSg) {
      if (!techSupportGroupLookup.has(norm)) techSupportGroupLookup.set(norm, firstSg);
      if (tId && !techSupportGroupLookup.has(tId)) techSupportGroupLookup.set(tId, firstSg);
    }
  };

  for (const td of techDirectoryEntries) {
    registerTechMetadata(td.id, td.name, td.email || '', td.department || '', td.supportGroups);
  }
  for (const rt of rawTechs) {
    const tName = String(rt?.name || '').trim();
    const tId = String(rt?.id || tName).trim();
    const tEmail = String(rt?.email_id || '').trim();
    const { department, supportGroups } = extractTechnicianDepartmentAndGroups(rt);
    registerTechMetadata(tId, tName, tEmail, department, supportGroups);
  }

  // Canonical status registry seeded from official ManageEngine SDP status catalog
  const canonicalStatusLabelMap = new Map<string, string>();
  const canonicalStatusBucketMap = new Map<string, SdpStatusBucket>();
  const catalogStatusOrder: string[] = [];
  const registerCanonicalStatus = (
    rawName: string,
    stopTimer?: boolean,
    fromCatalog = false
  ): string => {
    const clean = String(rawName || '').trim();
    if (isSentinelStatusValue(clean)) return '';
    const key = normalizeStatusIdentityKey(clean);
    if (!key) return '';
    let canonical = canonicalStatusLabelMap.get(key);
    if (!canonical) {
      canonical = clean;
      canonicalStatusLabelMap.set(key, canonical);
      canonicalStatusBucketMap.set(key, classifyStatusBucket(canonical, stopTimer));
      if (fromCatalog) {
        catalogStatusOrder.push(canonical);
      }
    } else if (stopTimer && canonicalStatusBucketMap.get(key) === 'other') {
      canonicalStatusBucketMap.set(key, 'on_hold');
    }
    return canonical;
  };

  for (const rs of catalogs.statuses || []) {
    const sName = String(rs?.name ?? rs?.status_name ?? '').trim();
    const stopTimer = Boolean(rs?.stop_timer);
    if (sName) registerCanonicalStatus(sName, stopTimer, true);
  }

  const rawById = new Map<string, any>();
  const normalizedAll: SdpTicketItem[] = [];
  const tagColorMap = new Map<string, string>();
  for (const r of rawRequests) {
    const item = normalizeSdpTicket(r);
    if (!item.id) continue;
    rawById.set(item.id, r);
    normalizedAll.push(item);
    for (const tg of item.tags || []) {
      if (tg.color && !tagColorMap.has(tg.name.toLowerCase())) {
        tagColorMap.set(tg.name.toLowerCase(), tg.color);
      }
    }
  }

  const statusesFilter = new Set((params.statuses || []).map(String).filter(Boolean));
  const prioritiesFilter = new Set((params.priorities || []).map(String).filter(Boolean));
  const groupsFilter = new Set((params.groups || []).map(String).filter(Boolean));
  const selectedRequesters = Array.from(
    new Set((params.requesters || []).map((r) => String(r || '').trim()).filter(Boolean))
  );
  const selectedRequesterNormSet = new Set(
    selectedRequesters.map((r) => r.toLowerCase())
  );
  const selectedTechnicians = Array.from(
    new Set((params.technicians || []).map(String).filter(Boolean))
  );
  const selectedTechSet = new Set(selectedTechnicians);
  const selectedTechNormSet = new Set(
    selectedTechnicians.map((name) =>
      name === '__unassigned__' ? '__unassigned__' : normalizeTechIdentityKey(name)
    )
  );
  const matchesSelectedTech = (isUnassigned: boolean, name: string): boolean => {
    if (selectedTechSet.size === 0) return true;
    if (isUnassigned) return selectedTechSet.has('__unassigned__');
    return selectedTechSet.has(name) || selectedTechNormSet.has(normalizeTechIdentityKey(name));
  };
  const searchQ = String(params.search || '').trim().toLowerCase();

  const matchesNonTechFiltersAndDate = (tk: SdpTicketItem): boolean => {
    if (params.hideClosed && tk.status.isClosed) return false;
    if (params.overdueOnly && (!tk.isOverdue || tk.status.isClosed)) return false;
    if (params.unassignedOnly && !tk.technician.isUnassigned) return false;
    if (params.unansweredOnly && !tk.hasUnrepliedResponse) return false;
    if (statusesFilter.size > 0 && !statusesFilter.has(tk.status.name)) return false;
    if (prioritiesFilter.size > 0 && !prioritiesFilter.has(tk.priority.name)) return false;
    if (groupsFilter.size > 0 && !groupsFilter.has(tk.group.name)) return false;
    if (selectedRequesterNormSet.size > 0) {
      const reqName = (tk.requester.name || '').trim().toLowerCase();
      const reqEmail = (tk.requester.email || '').trim().toLowerCase();
      const reqId = (tk.requester.id || '').trim().toLowerCase();
      if (
        !selectedRequesterNormSet.has(reqName) &&
        !(reqEmail && selectedRequesterNormSet.has(reqEmail)) &&
        !(reqId && selectedRequesterNormSet.has(reqId))
      ) {
        return false;
      }
    }

    if (minDateMs !== null || maxDateMs !== null) {
      const targetMs = dateField === 'lastResponse' ? tk.lastResponseAtMs : tk.createdAtMs;
      if (!targetMs) return false;
      if (minDateMs !== null && targetMs < minDateMs) return false;
      if (maxDateMs !== null && targetMs > maxDateMs) return false;
    }

    if (searchQ) {
      const hay = [
        tk.displayId,
        tk.id,
        tk.subject,
        tk.requester.name,
        tk.requester.email || '',
        tk.technician.name,
        tk.status.name,
        tk.priority.name,
        tk.group.name,
        tk.category,
        ...(tk.tags || []).map((t) => t.name),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchQ)) return false;
    }
    return true;
  };

  const inRangeAllTickets = normalizedAll.filter(matchesNonTechFiltersAndDate);
  const inRangeTicketIdSet = new Set(inRangeAllTickets.map((t) => t.id));
  const isTicketSelectedTech = (tk: SdpTicketItem): boolean =>
    matchesSelectedTech(tk.technician.isUnassigned, tk.technician.name);
  const inRangeSelectedTickets = inRangeAllTickets.filter(isTicketSelectedTech);

  let worklogApiSupported = probeState.worklogSupported !== false;
  const historyApiSupported = true;
  let surveyApiSupported = probeState.surveySupported === true;
  let detectedAnyWorklogApi = false;
  let detectedAnyHistoryApi = false;
  let detectedAnySurveyData = false;
  let consecutiveWorklogUnsupported = 0;
  let consecutiveSurveyUnsupported = 0;
  let consecutiveTagsUnsupported = 0;

  type PerTicketEnrich = {
    resolvedAtMs: number | null;
    completedAtMs: number | null;
    firstResponseAtMs: number | null;
    firstStatusChangeAtMs: number | null;
    timeElapsedMs: number | null;
    onHoldTimeMs: number | null;
    statusDurationsMs: Record<string, number>;
    worklogEntriesCount: number;
    worklogTimeMs: number;
    worklogsByTech: Array<{ techName: string; techId: string; techEmail?: string; entries: number; durationMs: number }>;
    isReopened: boolean;
    reopenedCount: number;
    tags: string[];
    surveySentiment: SdpSurveySentiment;
    surveyRating: number | null;
    surveyRatingMax: number | null;
    surveyRatingLabel: string;
    surveySubmittedAtMs: number | null;
  };

  const enrichByTicketId = new Map<string, PerTicketEnrich>();

  const parseWorklogRowsToSummary = (rows: any[]): {
    entriesCount: number;
    totalMs: number;
    byTech: Array<{ techName: string; techId: string; techEmail?: string; entries: number; durationMs: number }>;
  } => {
    let entriesCount = 0;
    let totalMs = 0;
    const techWlMap = new Map<
      string,
      { techName: string; techId: string; techEmail?: string; entries: number; durationMs: number }
    >();

    for (const wl of rows) {
      if (!wl || typeof wl !== 'object') continue;
      entriesCount++;
      const dur = extractWorklogDurationMs(wl);
      totalMs += dur;

      // Strict self-logged attribution: use ONLY explicit worklog owner/recorder (never fallback to assigned ticket technician!)
      const ownerInfo = extractWorklogOwnerInfo(wl);
      const ownerName = ownerInfo.techName;
      const ownerId = ownerInfo.techId;
      const ownerEmail = ownerInfo.techEmail;

      if (ownerInfo.hasValidOwner && ownerEmail) {
        const normKey = normalizeTechIdentityKey(ownerName);
        if (!techEmailLookup.has(normKey)) {
          techEmailLookup.set(normKey, ownerEmail);
        }
      }

      const k = ownerInfo.hasValidOwner ? normalizeTechIdentityKey(ownerName) : '__unattributed__';
      const existing = techWlMap.get(k);
      if (existing) {
        existing.entries++;
        existing.durationMs += dur;
      } else {
        techWlMap.set(k, {
          techName: ownerName,
          techId: ownerId,
          ...(ownerEmail ? { techEmail: ownerEmail } : {}),
          entries: 1,
          durationMs: dur,
        });
      }
    }

    return {
      entriesCount,
      totalMs,
      byTech: Array.from(techWlMap.values()),
    };
  };

  const extractInlineEnrich = (tk: SdpTicketItem, rawReq: any): PerTicketEnrich => {
    const resolvedTs = parseSdpTimestamp(rawReq?.resolved_time);
    const completedTs = parseSdpTimestamp(rawReq?.completed_time ?? rawReq?.closed_time);
    const respondedTs = parseSdpTimestamp(
      rawReq?.responded_time ?? rawReq?.first_response_time ?? rawReq?.responded_date
    );
    let firstRespMs = respondedTs.ms;
    const inlineConvs = Array.isArray(rawReq?.conversations) ? rawReq.conversations : [];
    if (!firstRespMs && inlineConvs.length > 0) {
      for (const c of inlineConvs) {
        const cts = parseSdpTimestamp(c?.created_time ?? c?.sent_time);
        if (cts.ms && (!tk.createdAtMs || cts.ms >= tk.createdAtMs)) {
          if (!firstRespMs || cts.ms < firstRespMs) firstRespMs = cts.ms;
        }
      }
    }

    const timeElapsedMs = parseSdpDurationMs(rawReq?.time_elapsed ?? rawReq?.total_time_spent);
    const onHoldTimeMs = extractExplicitOnHoldMs(rawReq);
    const inlineWorklogs = Array.isArray(rawReq?.worklogs) ? rawReq.worklogs : [];
    const parsedWl = parseWorklogRowsToSummary(inlineWorklogs);

    const inlineSurvey = extractSdpSurveyFromPayload(rawReq);
    if (inlineSurvey.sentiment !== 'none' || inlineSurvey.hasAnyField) {
      detectedAnySurveyData = true;
      surveyApiSupported = true;
    }

    const tagObjs = extractSdpTicketTags(rawReq);
    for (const tg of tagObjs) {
      if (tg.color && !tagColorMap.has(tg.name.toLowerCase())) {
        tagColorMap.set(tg.name.toLowerCase(), tg.color);
      }
    }
    const tags = Array.from(
      new Set([...(tk.tags || []).map((t) => t.name), ...tagObjs.map((t) => t.name)])
    );

    const isReopenedFlag =
      rawReq?.is_reopened === true ||
      String(rawReq?.is_reopened || '').toLowerCase() === 'true' ||
      rawReq?.reopened === true ||
      Number(rawReq?.reopen_count || 0) > 0 ||
      Boolean(rawReq?.reopened_time) ||
      Boolean(rawReq?.reopened_by) ||
      /(reopen|بازگشایی)/i.test(tk.status.name);

    return {
      resolvedAtMs: resolvedTs.ms,
      completedAtMs: completedTs.ms,
      firstResponseAtMs: firstRespMs,
      firstStatusChangeAtMs: null,
      timeElapsedMs,
      onHoldTimeMs,
      statusDurationsMs: {},
      worklogEntriesCount: parsedWl.entriesCount,
      worklogTimeMs: parsedWl.totalMs,
      worklogsByTech: parsedWl.byTech,
      isReopened: isReopenedFlag,
      reopenedCount: Number(rawReq?.reopen_count || 0) || (isReopenedFlag ? 1 : 0),
      tags,
      surveySentiment: inlineSurvey.sentiment,
      surveyRating: inlineSurvey.rating,
      surveyRatingMax: inlineSurvey.ratingMax,
      surveyRatingLabel: inlineSurvey.label,
      surveySubmittedAtMs: inlineSurvey.submittedAtMs,
    };
  };

  // Fair enrichment prioritization: selected technicians first, then newest across ALL statuses (so open/reopened tickets are never starved behind closed tickets!)
  const ticketsPrioritizedForEnrich = [...inRangeAllTickets].sort((a, b) => {
    const aSel = selectedTechSet.size > 0 && isTicketSelectedTech(a) ? 0 : 1;
    const bSel = selectedTechSet.size > 0 && isTicketSelectedTech(b) ? 0 : 1;
    if (aSel !== bSel) return aSel - bSel;
    return (b.createdAtMs || 0) - (a.createdAtMs || 0);
  });

  const toLiveEnrich: SdpTicketItem[] = [];
  const cacheCheckNow = Date.now();
  for (const tk of ticketsPrioritizedForEnrich) {
    const rawReq = rawById.get(tk.id);
    const cached = !params.forceRefresh
      ? reportTicketEnrichCache.get(`${connector.id}::${tk.id}`)
      : null;
    if (
      cached &&
      cached.expiresAt > cacheCheckNow &&
      cached.onHoldTimeMs !== undefined &&
      cached.completedAtMs !== undefined &&
      cached.statusDurationsMs !== undefined
    ) {
      enrichByTicketId.set(tk.id, {
        resolvedAtMs: cached.resolvedAtMs,
        completedAtMs: cached.completedAtMs ?? null,
        firstResponseAtMs: cached.firstResponseAtMs,
        firstStatusChangeAtMs: cached.firstStatusChangeAtMs,
        timeElapsedMs: cached.timeElapsedMs,
        onHoldTimeMs: cached.onHoldTimeMs ?? null,
        statusDurationsMs: { ...cached.statusDurationsMs },
        worklogEntriesCount: cached.worklogEntriesCount,
        worklogTimeMs: cached.worklogTimeMs,
        worklogsByTech: cached.worklogsByTech,
        isReopened: cached.isReopened,
        reopenedCount: cached.reopenedCount,
        tags: Array.isArray(cached.tags) ? cached.tags : (tk.tags || []).map((t) => t.name),
        surveySentiment: cached.surveySentiment,
        surveyRating: cached.surveyRating,
        surveyRatingMax: cached.surveyRatingMax,
        surveyRatingLabel: cached.surveyRatingLabel,
        surveySubmittedAtMs: cached.surveySubmittedAtMs,
      });
      if (cached.hasWorklogApiData) detectedAnyWorklogApi = true;
      if (cached.hasHistoryApiData) detectedAnyHistoryApi = true;
      if (cached.hasSurveyApiData) {
        detectedAnySurveyData = true;
        surveyApiSupported = true;
      }
    } else {
      enrichByTicketId.set(tk.id, extractInlineEnrich(tk, rawReq));
      toLiveEnrich.push(tk);
    }
  }

  // Fast Bulk Probes (run in parallel before per-ticket enrichment):
  // A) Bulk Worklogs via GET /api/v3/worklogs (covers ALL in-range tickets in a handful of calls!)
  // B) Server-side Reopened Tickets query via search_criteria is_reopened=true (catches reopened tickets even beyond ENRICH_CAP!)
  const bulkCoveredWorklogTickets = new Set<string>();
  let bulkWorklogsComplete = false;

  if (inRangeAllTickets.length > 0 && Date.now() < deadlineAt - 7000) {
    await Promise.all([
      // A) Bulk Worklogs Probe
      (async () => {
        if (probeState.bulkWorklogsSupported === false) return;
        try {
          const bulkRowsByReqId = new Map<string, any[]>();
          const seenBulkWlIds = new Set<string>();
          let sawAnyReqLink = false;
          let mode: 'sorted' | 'minimal' | 'bare' = 'sorted';
          const fetchBulkWlPage = async (m: typeof mode, startIdx: number) => {
            const q =
              m === 'sorted'
                ? buildSdpInputQuery({
                    row_count: 100,
                    start_index: startIdx,
                    sort_field: 'start_time',
                    sort_order: 'desc',
                  })
                : m === 'minimal'
                ? buildSdpInputQuery({ row_count: 100, start_index: startIdx })
                : undefined;
            return invokeExternalApiConnector<any>(connector.id, {
              method: 'GET',
              relativePath: '/api/v3/worklogs',
              ...(q ? { query: q } : {}),
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: Math.min(5000, Math.max(1800, deadlineAt - Date.now() - 4000)),
            });
          };

          let firstWlResp = await fetchBulkWlPage('sorted', 1);
          if (!firstWlResp.ok || extractSdpResponseError(firstWlResp.data, firstWlResp.httpCode, firstWlResp.rawText)) {
            if ([400, 404, 406, 412].includes(firstWlResp.httpCode) || extractSdpResponseError(firstWlResp.data, firstWlResp.httpCode, firstWlResp.rawText)) {
              const minWl = await fetchBulkWlPage('minimal', 1);
              if (minWl.ok && !extractSdpResponseError(minWl.data, minWl.httpCode, minWl.rawText)) {
                firstWlResp = minWl;
                mode = 'minimal';
              } else {
                const bareWl = await fetchBulkWlPage('bare', 1);
                if (bareWl.ok && !extractSdpResponseError(bareWl.data, bareWl.httpCode, bareWl.rawText)) {
                  firstWlResp = bareWl;
                  mode = 'bare';
                }
              }
            }
          }

          const firstWlErr = extractSdpResponseError(firstWlResp.data, firstWlResp.httpCode, firstWlResp.rawText);
          const firstRows = firstWlResp.ok && !firstWlErr ? extractWorklogArrayFromPayload(firstWlResp.data) : null;
          if (firstRows === null) {
            if ([400, 401, 403, 404, 405].includes(firstWlResp.httpCode)) {
              probeState.bulkWorklogsSupported = false;
            }
            return;
          }

          const ingestBulkRows = (rows: any[]): { added: number; oldestStartMs: number | null } => {
            let added = 0;
            let oldestStartMs: number | null = null;
            for (const wl of rows) {
              if (!wl || typeof wl !== 'object') continue;
              const wlKey = String(wl.id || `${wl.start_time?.value || ''}-${added}`);
              if (seenBulkWlIds.has(wlKey)) continue;
              seenBulkWlIds.add(wlKey);
              added++;

              const st = parseSdpTimestamp(wl.start_time ?? wl.recorded_time ?? wl.created_time);
              if (st.ms && (oldestStartMs === null || st.ms < oldestStartMs)) {
                oldestStartMs = st.ms;
              }
              const reqId = String(
                wl?.request?.id ??
                  wl?.request_id ??
                  wl?.parent_id ??
                  wl?.workorder_id ??
                  wl?.workorder?.id ??
                  ''
              ).trim();
              if (reqId) {
                sawAnyReqLink = true;
                if (inRangeTicketIdSet.has(reqId)) {
                  const arr = bulkRowsByReqId.get(reqId);
                  if (arr) arr.push(wl);
                  else bulkRowsByReqId.set(reqId, [wl]);
                }
              }
            }
            return { added, oldestStartMs };
          };

          const p1 = ingestBulkRows(firstRows);
          if (firstRows.length > 0 && !sawAnyReqLink) {
            // Global /worklogs returned rows without request.id linkage -> use per-ticket /worklogs instead
            probeState.bulkWorklogsSupported = false;
            return;
          }

          const firstWlInfo = firstWlResp.data?.list_info || {};
          let moreBulk =
            mode !== 'bare' &&
            (Boolean(firstWlInfo.has_more_rows) || firstRows.length >= 100);
          if (
            mode === 'sorted' &&
            minDateMs !== null &&
            p1.oldestStartMs !== null &&
            p1.oldestStartMs < minDateMs - 7 * 86_400_000
          ) {
            moreBulk = false;
          }

          const BULK_WL_STOP = Date.now() + 7000;
          for (let pg = 2; pg <= 12 && moreBulk && Date.now() < BULK_WL_STOP && Date.now() < deadlineAt - 6000; pg++) {
            const pResp = await fetchBulkWlPage(mode, (pg - 1) * 100 + 1).catch(() => null);
            if (!pResp?.ok || extractSdpResponseError(pResp.data, pResp.httpCode, pResp.rawText)) break;
            const rows = extractWorklogArrayFromPayload(pResp.data);
            if (!rows || rows.length === 0) {
              moreBulk = false;
              break;
            }
            const stats = ingestBulkRows(rows);
            const pInfo = pResp.data?.list_info || {};
            moreBulk = stats.added > 0 && (Boolean(pInfo.has_more_rows) || rows.length >= 100);
            if (
              mode === 'sorted' &&
              minDateMs !== null &&
              stats.oldestStartMs !== null &&
              stats.oldestStartMs < minDateMs - 7 * 86_400_000
            ) {
              moreBulk = false;
            }
          }

          if (sawAnyReqLink || firstRows.length === 0) {
            probeState.bulkWorklogsSupported = true;
            detectedAnyWorklogApi = true;
            worklogApiSupported = true;
            for (const [reqId, rows] of bulkRowsByReqId.entries()) {
              const cur = enrichByTicketId.get(reqId);
              if (!cur) continue;
              const parsed = parseWorklogRowsToSummary(rows);
              if (parsed.entriesCount >= cur.worklogEntriesCount) {
                cur.worklogEntriesCount = parsed.entriesCount;
                cur.worklogTimeMs = parsed.totalMs;
                cur.worklogsByTech = parsed.byTech;
              }
              bulkCoveredWorklogTickets.add(reqId);
            }
            if (!moreBulk) {
              bulkWorklogsComplete = true;
            }
          }
        } catch {
          // Non-fatal; fall back cleanly to per-ticket worklogs
        }
      })(),

      // B) Server-Side Reopened Tickets Probe (search_criteria: is_reopened = true)
      (async () => {
        if (probeState.reopenCriteriaSupported === false) return;
        try {
          const criteria: any[] = [
            { field: 'is_reopened', condition: 'is', value: 'true' },
          ];
          if (isDateBounded && dateField === 'created' && probeState.dateCriteriaSupported === 'and_array') {
            if (minDateMs !== null) {
              criteria.push({
                field: 'created_time',
                condition: 'greater_than',
                value: String(Math.max(0, minDateMs - 1)),
                logical_operator: 'AND',
              });
            }
            if (maxDateMs !== null) {
              criteria.push({
                field: 'created_time',
                condition: 'less_than',
                value: String(maxDateMs + 1),
                logical_operator: 'AND',
              });
            }
          }
          const rResp = await invokeExternalApiConnector<any>(connector.id, {
            method: 'GET',
            relativePath: '/api/v3/requests',
            query: buildSdpInputQuery({
              row_count: 100,
              start_index: 1,
              sort_field: 'created_time',
              sort_order: 'desc',
              search_criteria: criteria.length === 1 ? criteria[0] : criteria,
            }),
            headers: { Accept: SDP_ACCEPT_HEADER },
            timeoutMs: Math.min(4500, Math.max(1500, deadlineAt - Date.now() - 4000)),
          });
          const rErr = extractSdpResponseError(rResp.data, rResp.httpCode, rResp.rawText);
          if (!rResp.ok || rErr || !Array.isArray(rResp.data?.requests)) {
            if ([400, 404, 406].includes(rResp.httpCode) || rErr) {
              probeState.reopenCriteriaSupported = false;
            }
            return;
          }
          const rRows: any[] = rResp.data.requests;
          // Guard against SDP builds that silently ignore search_criteria and return ALL requests
          const anyExplicitFalse = rRows.some(
            (r) => r?.is_reopened === false || String(r?.is_reopened || '').toLowerCase() === 'false'
          );
          if (anyExplicitFalse) {
            probeState.reopenCriteriaSupported = false;
            return;
          }
          const allExplicitTrue =
            rRows.length > 0 &&
            rRows.every(
              (r) =>
                r?.is_reopened === true ||
                String(r?.is_reopened || '').toLowerCase() === 'true' ||
                Number(r?.reopen_count || 0) > 0
            );
          const strictSubset =
            rRows.length === 0 ||
            (rawRequests.length > 1 && rRows.length < rawRequests.length && rRows.length < totalAvailableInSdp);
          if (!allExplicitTrue && !strictSubset) {
            probeState.reopenCriteriaSupported = false;
            return;
          }
          probeState.reopenCriteriaSupported = true;
          for (const r of rRows) {
            const rid = String(r?.id ?? r?.workorderid ?? '').trim();
            if (!rid) continue;
            const cur = enrichByTicketId.get(rid);
            if (cur) {
              cur.isReopened = true;
              cur.reopenedCount = Math.max(cur.reopenedCount, Number(r?.reopen_count || 0) || 1);
            }
          }
        } catch {
          // Non-fatal; per-ticket history enrichment still detects reopens
        }
      })(),
    ]);
  }

  // Enrich prioritized uncached in-range tickets with parallel per-ticket sub-requests
  const ENRICH_CAP = selectedTechSet.size > 0 || isDateBounded ? 420 : 300;
  const enrichQueue = toLiveEnrich.slice(0, ENRICH_CAP);
  const ENRICH_DEADLINE = deadlineAt - 2500;

  const CLOSED_STATUS_RE =
    /(resolv|close|complet|done|cancel|finish|solve|حل|مرتفع|بسته|تکمیل|انجام\s*شده|خاتمه|پایان|لغو)/i;
  const OPEN_STATUS_RE =
    /(open|reopen|progress|work|assign|hold|pending|wait|active|new|باز|بازگشایی|جریان|اقدام|تعلیق|انتظار|ارجاع|پیگیری|جدید|مجدد|فعال)/i;
  const REOPEN_TEXT_RE =
    /(\breopen(ed|ing)?\b|بازگشایی|(?:from|از)\s+[\w\u0600-\u06FF\s]{1,28}(?:resolv|close|complet|حل|مرتفع|بسته)[\w\u0600-\u06FF\s]{0,16}(?:to|به)\s+[\w\u0600-\u06FF\s]{0,16}(?:open|reopen|progress|hold|pending|باز|جریان|اقدام|انتظار))/i;

  if (enrichQueue.length > 0 && Date.now() < ENRICH_DEADLINE - 1200) {
    const CONCURRENCY = 8;
    let cursor = 0;

    const enrichWorker = async () => {
      while (cursor < enrichQueue.length && Date.now() < ENRICH_DEADLINE) {
        const tk = enrichQueue[cursor++];
        if (!tk) break;
        const encodedId = encodeURIComponent(tk.id);
        const rawReq = rawById.get(tk.id);
        const current = enrichByTicketId.get(tk.id)!;
        let hasWorklogApiData = bulkCoveredWorklogTickets.has(tk.id) || bulkWorklogsComplete;
        let hasHistoryApiData = false;
        let hasSurveyApiData = current.surveySentiment !== 'none';
        let hasTagsApiData =
          current.tags.length > 0 || Boolean(rawReq && ('tags' in rawReq || 'request_tags' in rawReq));

        try {
          const perCallTimeout = Math.min(4000, Math.max(1400, ENRICH_DEADLINE - Date.now()));
          if (perCallTimeout < 1300) break;

          // 1) Detail fetch if resolved_time/time_elapsed/onhold_time/responded_time/is_reopened or tags omitted by list view
          let rawDetail: any = null;
          const missingTagsKey = !rawReq || (!('tags' in rawReq) && !('request_tags' in rawReq));
          const missingReopenKey = !rawReq || (!('is_reopened' in rawReq) && !('reopen_count' in rawReq));
          if (
            (tk.status.isClosed && !current.resolvedAtMs) ||
            !current.firstResponseAtMs ||
            current.timeElapsedMs === null ||
            (tk.status.bucket === 'on_hold' && current.onHoldTimeMs === null) ||
            (missingTagsKey && current.tags.length === 0) ||
            (missingReopenKey && !current.isReopened)
          ) {
            const detResp = await invokeExternalApiConnector<any>(connector.id, {
              method: 'GET',
              relativePath: `/api/v3/requests/${encodedId}`,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: perCallTimeout,
            }).catch(() => null);
            if (detResp?.ok && detResp.data?.request) {
              rawDetail = detResp.data.request;
              if ('tags' in rawDetail || 'request_tags' in rawDetail) {
                hasTagsApiData = true;
              }
              const detInline = extractInlineEnrich(tk, rawDetail);
              if (detInline.tags.length > 0) {
                current.tags = Array.from(new Set([...current.tags, ...detInline.tags]));
                hasTagsApiData = true;
              }
              if (detInline.resolvedAtMs && !current.resolvedAtMs) {
                current.resolvedAtMs = detInline.resolvedAtMs;
              }
              if (detInline.completedAtMs && !current.completedAtMs) {
                current.completedAtMs = detInline.completedAtMs;
              }
              if (detInline.firstResponseAtMs && !current.firstResponseAtMs) {
                current.firstResponseAtMs = detInline.firstResponseAtMs;
              }
              if (detInline.timeElapsedMs !== null && current.timeElapsedMs === null) {
                current.timeElapsedMs = detInline.timeElapsedMs;
              }
              if (detInline.onHoldTimeMs !== null) {
                if (detInline.onHoldTimeMs > 0 || current.onHoldTimeMs === null) {
                  current.onHoldTimeMs = detInline.onHoldTimeMs;
                }
              }
              if (detInline.worklogEntriesCount > current.worklogEntriesCount) {
                current.worklogEntriesCount = detInline.worklogEntriesCount;
                current.worklogTimeMs = detInline.worklogTimeMs;
                current.worklogsByTech = detInline.worklogsByTech;
              }
              if (detInline.isReopened) {
                current.isReopened = true;
                current.reopenedCount = Math.max(current.reopenedCount, detInline.reopenedCount);
              }
              if (detInline.surveySentiment !== 'none' && current.surveySentiment === 'none') {
                current.surveySentiment = detInline.surveySentiment;
                current.surveyRating = detInline.surveyRating;
                current.surveyRatingMax = detInline.surveyRatingMax;
                current.surveyRatingLabel = detInline.surveyRatingLabel;
                current.surveySubmittedAtMs = detInline.surveySubmittedAtMs;
                hasSurveyApiData = true;
                detectedAnySurveyData = true;
                surveyApiSupported = true;
              }
            }
          }

          // Run remaining sub-endpoints IN PARALLEL for 3-4x faster enrichment
          await Promise.all([
            // 2a) Tags sub-endpoint (only if neither list nor detail exposed a tags field)
            (async () => {
              if (
                hasTagsApiData ||
                probeState.tagsSubSupported === false ||
                Date.now() >= ENRICH_DEADLINE - 800
              ) {
                return;
              }
              const tResp = await invokeExternalApiConnector<any>(connector.id, {
                method: 'GET',
                relativePath: `/api/v3/requests/${encodedId}/tags`,
                headers: { Accept: SDP_ACCEPT_HEADER },
                timeoutMs: Math.min(2500, Math.max(1200, ENRICH_DEADLINE - Date.now())),
              }).catch(() => null);
              if (tResp?.ok && tResp.data && !extractSdpResponseError(tResp.data, tResp.httpCode, tResp.rawText)) {
                probeState.tagsSubSupported = true;
                consecutiveTagsUnsupported = 0;
                hasTagsApiData = true;
                const extracted = extractSdpTicketTags(tResp.data);
                for (const tg of extracted) {
                  if (tg.color && !tagColorMap.has(tg.name.toLowerCase())) {
                    tagColorMap.set(tg.name.toLowerCase(), tg.color);
                  }
                }
                if (extracted.length > 0) {
                  current.tags = Array.from(
                    new Set([...current.tags, ...extracted.map((t) => t.name)])
                  );
                }
              } else if (tResp && (tResp.httpCode === 404 || tResp.httpCode === 405 || tResp.httpCode === 400)) {
                consecutiveTagsUnsupported++;
                if (consecutiveTagsUnsupported >= 3 && probeState.tagsSubSupported !== true) {
                  probeState.tagsSubSupported = false;
                }
              }
            })(),

            // 2b) Worklogs sub-endpoint (skip if already fetched completely via bulk /api/v3/worklogs)
            (async () => {
              if (
                hasWorklogApiData ||
                !worklogApiSupported ||
                Date.now() >= ENRICH_DEADLINE - 800
              ) {
                return;
              }
              const wlSuffixes = probeState.worklogRoute
                ? [probeState.worklogRoute]
                : ['worklogs', 'worklog'];
              let wlResp: InvokeExternalApiResponse<any> | null = null;
              for (const wlSuffix of wlSuffixes) {
                const cand = await fetchSdpGetWithFallback(
                  connector.id,
                  `/api/v3/requests/${encodedId}/${wlSuffix}`,
                  50,
                  Math.min(3500, Math.max(1200, ENRICH_DEADLINE - Date.now()))
                ).catch(() => null);
                if (cand) {
                  const candErr = extractSdpResponseError(cand.data, cand.httpCode, cand.rawText);
                  if (cand.ok && !candErr) {
                    wlResp = cand;
                    probeState.worklogRoute = wlSuffix;
                    break;
                  }
                  wlResp = cand;
                  if (cand.httpCode !== 404 && cand.httpCode !== 400) break;
                }
              }

              if (wlResp) {
                const wlErr = extractSdpResponseError(wlResp.data, wlResp.httpCode, wlResp.rawText);
                const wlRows =
                  wlResp.ok && !wlErr ? extractWorklogArrayFromPayload(wlResp.data) ?? [] : null;
                if (wlRows !== null) {
                  hasWorklogApiData = true;
                  detectedAnyWorklogApi = true;
                  consecutiveWorklogUnsupported = 0;
                  if (wlRows.length > 0) {
                    const parsedWl = parseWorklogRowsToSummary(wlRows);
                    if (parsedWl.entriesCount >= current.worklogEntriesCount) {
                      current.worklogEntriesCount = parsedWl.entriesCount;
                      current.worklogTimeMs = parsedWl.totalMs;
                      current.worklogsByTech = parsedWl.byTech;
                    }
                  }
                } else if (wlResp.httpCode === 404 || wlResp.httpCode === 405) {
                  consecutiveWorklogUnsupported++;
                  if (consecutiveWorklogUnsupported >= 4 && !detectedAnyWorklogApi) {
                    worklogApiSupported = false;
                    probeState.worklogSupported = false;
                  }
                }
              }
            })(),

            // 2c) History sub-endpoint (history / _history / histories / audit_history) for first status change & reopen transitions
            (async () => {
              if (!historyApiSupported || Date.now() >= ENRICH_DEADLINE - 800) return;
              const defaultHistOrder = ['history', '_history', 'histories', 'audit_history'];
              const suffixes = probeState.historySuffix
                ? [
                    probeState.historySuffix,
                    ...defaultHistOrder.filter((s) => s !== probeState.historySuffix),
                  ]
                : defaultHistOrder;

              let histResp: InvokeExternalApiResponse<any> | null = null;
              for (const suffix of suffixes) {
                const cand = await fetchSdpGetWithFallback(
                  connector.id,
                  `/api/v3/requests/${encodedId}/${suffix}`,
                  100,
                  Math.min(3500, Math.max(1200, ENRICH_DEADLINE - Date.now()))
                ).catch(() => null);
                if (
                  cand?.ok &&
                  !extractSdpResponseError(cand.data, cand.httpCode, cand.rawText)
                ) {
                  histResp = cand;
                  probeState.historySuffix = suffix;
                  break;
                }
                if (cand && cand.httpCode !== 404 && cand.httpCode !== 400) {
                  break;
                }
              }

              if (histResp?.ok && histResp.data) {
                hasHistoryApiData = true;
                detectedAnyHistoryApi = true;
                const rawHist: any[] =
                  (Array.isArray(histResp.data?.history) ? histResp.data.history : null) ??
                  (Array.isArray(histResp.data?.history?.operations)
                    ? histResp.data.history.operations
                    : null) ??
                  (Array.isArray(histResp.data?.histories) ? histResp.data.histories : null) ??
                  (Array.isArray(histResp.data?.request_history)
                    ? histResp.data.request_history
                    : null) ??
                  (Array.isArray(histResp.data?.request_histories)
                    ? histResp.data.request_histories
                    : null) ??
                  (Array.isArray(histResp.data?.audit_history)
                    ? histResp.data.audit_history
                    : null) ??
                  (Array.isArray(histResp.data?.history_details)
                    ? histResp.data.history_details
                    : null) ??
                  [];

                // Keep ALL rows (do not drop rows whose timestamp key differs!)
                const parsedHist = rawHist
                  .map((h, idx) => {
                    const ts = parseSdpTimestamp(
                      h?.time ??
                        h?.logged_time ??
                        h?.operation_time ??
                        h?.history_time ??
                        h?.created_time ??
                        h?.performed_time ??
                        h?.updated_time
                    );
                    const operation = String(
                      h?.operation?.name ?? h?.operation ?? h?.action?.name ?? h?.action ?? ''
                    ).trim();
                    const textSummary = htmlToSafePlainText(
                      h?.description ??
                        h?.operation_description ??
                        h?.message ??
                        h?.comments ??
                        h?.summary ??
                        '',
                      500
                    );
                    const changes = normalizeSdpHistoryChanges(h);
                    return { ms: ts.ms, idx, operation, textSummary, changes };
                  })
                  .sort((a, b) => {
                    if (a.ms !== null && b.ms !== null) return a.ms - b.ms;
                    if (a.ms !== null) return -1;
                    if (b.ms !== null) return 1;
                    return a.idx - b.idx;
                  });

                let reopenHits = 0;
                let firstStatusMs: number | null = null;
                let firstReplyFromHistMs: number | null = null;
                let prevStatusSeen = '';

                for (const entry of parsedHist) {
                  const opUp = entry.operation.toUpperCase();
                  let entryCountedReopen = false;

                  if (/REOPEN|بازگشایی/i.test(entry.operation)) {
                    reopenHits++;
                    entryCountedReopen = true;
                  } else if (entry.textSummary && REOPEN_TEXT_RE.test(entry.textSummary)) {
                    reopenHits++;
                    entryCountedReopen = true;
                  }

                  if (
                    (opUp === 'REPLY' || opUp === 'CONVERSATION') &&
                    entry.ms &&
                    (!tk.createdAtMs || entry.ms >= tk.createdAtMs)
                  ) {
                    if (!firstReplyFromHistMs || entry.ms < firstReplyFromHistMs) {
                      firstReplyFromHistMs = entry.ms;
                    }
                  }

                  for (const ch of entry.changes) {
                    if (/status|state|وضعیت/i.test(ch.field)) {
                      if (opUp !== 'CREATE' && opUp !== 'ADD' && entry.ms) {
                        if (!tk.createdAtMs || entry.ms >= tk.createdAtMs) {
                          if (!firstStatusMs || entry.ms < firstStatusMs) {
                            firstStatusMs = entry.ms;
                          }
                        }
                      }
                      const effectiveOld = ch.oldValue || prevStatusSeen;
                      const effectiveNew = ch.newValue;
                      const newIsOpenOrReopen =
                        OPEN_STATUS_RE.test(effectiveNew) &&
                        (!CLOSED_STATUS_RE.test(effectiveNew) || /(reopen|بازگشایی)/i.test(effectiveNew));

                      if (
                        !entryCountedReopen &&
                        ((effectiveOld && CLOSED_STATUS_RE.test(effectiveOld) && newIsOpenOrReopen) ||
                          /(reopen|بازگشایی)/i.test(effectiveNew))
                      ) {
                        reopenHits++;
                        entryCountedReopen = true;
                      }
                      if (effectiveNew) {
                        prevStatusSeen = effectiveNew;
                      }
                    }
                  }

                  if (
                    firstStatusMs === null &&
                    /RESOLVE|CLOSE|REOPEN|PICKUP|HOLD/i.test(opUp) &&
                    entry.ms &&
                    (!tk.createdAtMs || entry.ms >= tk.createdAtMs)
                  ) {
                    firstStatusMs = entry.ms;
                  }
                }

                if (firstStatusMs !== null) {
                  current.firstStatusChangeAtMs = firstStatusMs;
                }
                if (firstReplyFromHistMs !== null && !current.firstResponseAtMs) {
                  current.firstResponseAtMs = firstReplyFromHistMs;
                }
                if (reopenHits > 0) {
                  current.isReopened = true;
                  current.reopenedCount = Math.max(current.reopenedCount, reopenHits);
                }

                // Exact On-Hold duration calculation from chronological status/hold intervals
                const histHold = computeOnHoldDurationFromHistory(
                  parsedHist,
                  tk.createdAtMs,
                  current.resolvedAtMs ?? tk.lastUpdatedAtMs ?? tk.lastResponseAtMs,
                  tk.status.bucket === 'on_hold' && !tk.status.isClosed
                );
                if (histHold.holdMs > 0) {
                  if (current.onHoldTimeMs === null || current.onHoldTimeMs === 0) {
                    current.onHoldTimeMs = histHold.holdMs;
                  }
                } else if (histHold.sawHoldTransition && current.onHoldTimeMs === null) {
                  current.onHoldTimeMs = 0;
                }

                // Per-status duration calculation from chronological status intervals
                const histStatusDur = computeStatusDurationsFromHistory(
                  parsedHist,
                  tk.createdAtMs,
                  tk.status.name,
                  tk.status.isClosed,
                  current.resolvedAtMs,
                  current.completedAtMs,
                  tk.lastUpdatedAtMs ?? tk.lastResponseAtMs
                );
                const canonicalDur: Record<string, number> = {};
                for (const [rawSt, durMs] of Object.entries(histStatusDur.durationsMs)) {
                  const canonicalName = registerCanonicalStatus(rawSt);
                  if (canonicalName && durMs > 0) {
                    canonicalDur[canonicalName] = (canonicalDur[canonicalName] || 0) + durMs;
                  }
                }
                current.statusDurationsMs = canonicalDur;
              }
            })(),

            // 2d) Conversations earliest reply fallback if ticket has conversations but no responded_time yet
            (async () => {
              if (
                current.firstResponseAtMs ||
                !tk.hasConversation ||
                Date.now() >= ENRICH_DEADLINE - 800
              ) {
                return;
              }
              const cResp = await fetchSdpGetWithFallback(
                connector.id,
                `/api/v3/requests/${encodedId}/conversations`,
                25,
                Math.min(3000, Math.max(1200, ENRICH_DEADLINE - Date.now()))
              ).catch(() => null);
              const cArr: any[] = cResp?.ok
                ? cResp.data?.conversations ??
                  cResp.data?.requests_conversations ??
                  cResp.data?.replies ??
                  []
                : [];
              let earliestConvMs: number | null = null;
              for (const c of cArr) {
                const cts = parseSdpTimestamp(c?.created_time ?? c?.sent_time);
                if (cts.ms && (!tk.createdAtMs || cts.ms >= tk.createdAtMs)) {
                  if (!earliestConvMs || cts.ms < earliestConvMs) {
                    earliestConvMs = cts.ms;
                  }
                }
              }
              if (earliestConvMs !== null) {
                current.firstResponseAtMs = earliestConvMs;
              }
            })(),

            // 2e) CSAT Survey sub-endpoint probe across standard SDP route variants on resolved/closed tickets
            (async () => {
              if (
                current.surveySentiment !== 'none' ||
                (probeState.surveySupported === false && consecutiveSurveyUnsupported >= 6) ||
                (!tk.status.isClosed && current.resolvedAtMs === null) ||
                Date.now() >= ENRICH_DEADLINE - 800
              ) {
                return;
              }
              const candidateSuffixes = probeState.surveyRoute
                ? [probeState.surveyRoute]
                : ['survey', 'surveys', 'survey_results', 'survey_responses'];
              let gotSurveyEndpointOk = false;
              for (const suffix of candidateSuffixes) {
                const sPath = `/api/v3/requests/${encodedId}/${suffix}`;
                const sResp = await invokeExternalApiConnector<any>(connector.id, {
                  method: 'GET',
                  relativePath: sPath,
                  headers: { Accept: SDP_ACCEPT_HEADER },
                  timeoutMs: Math.min(3000, Math.max(1200, ENRICH_DEADLINE - Date.now())),
                }).catch(() => null);

                if (sResp?.ok && sResp.data && !extractSdpResponseError(sResp.data, sResp.httpCode, sResp.rawText)) {
                  gotSurveyEndpointOk = true;
                  surveyApiSupported = true;
                  probeState.surveySupported = true;
                  probeState.surveyRoute = suffix;
                  consecutiveSurveyUnsupported = 0;
                  const parsedSurvey = extractSdpSurveyFromPayload(sResp.data);
                  if (parsedSurvey.sentiment !== 'none') {
                    current.surveySentiment = parsedSurvey.sentiment;
                    current.surveyRating = parsedSurvey.rating;
                    current.surveyRatingMax = parsedSurvey.ratingMax;
                    current.surveyRatingLabel = parsedSurvey.label;
                    current.surveySubmittedAtMs = parsedSurvey.submittedAtMs;
                    hasSurveyApiData = true;
                    detectedAnySurveyData = true;
                  }
                  break;
                }
                if (sResp && sResp.httpCode !== 404 && sResp.httpCode !== 400 && sResp.httpCode !== 405) {
                  break;
                }
              }
              if (!gotSurveyEndpointOk) {
                consecutiveSurveyUnsupported++;
                if (consecutiveSurveyUnsupported >= 6 && !detectedAnySurveyData) {
                  probeState.surveySupported = false;
                  surveyApiSupported = false;
                }
              }
            })(),
          ]);

          reportTicketEnrichCache.set(`${connector.id}::${tk.id}`, {
            expiresAt: Date.now() + 5 * 60_000,
            resolvedAtMs: current.resolvedAtMs,
            completedAtMs: current.completedAtMs,
            firstResponseAtMs: current.firstResponseAtMs,
            firstStatusChangeAtMs: current.firstStatusChangeAtMs,
            timeElapsedMs: current.timeElapsedMs,
            onHoldTimeMs: current.onHoldTimeMs,
            statusDurationsMs: current.statusDurationsMs,
            worklogEntriesCount: current.worklogEntriesCount,
            worklogTimeMs: current.worklogTimeMs,
            worklogsByTech: current.worklogsByTech,
            isReopened: current.isReopened,
            reopenedCount: current.reopenedCount,
            tags: current.tags,
            surveySentiment: current.surveySentiment,
            surveyRating: current.surveyRating,
            surveyRatingMax: current.surveyRatingMax,
            surveyRatingLabel: current.surveyRatingLabel,
            surveySubmittedAtMs: current.surveySubmittedAtMs,
            hasWorklogApiData,
            hasHistoryApiData,
            hasSurveyApiData,
            hasTagsApiData,
          });
        } catch {
          // Non-fatal per-ticket report enrichment
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, enrichQueue.length) }, () => enrichWorker())
    );
  }

  // 6) Optional / On-Premises SDP Query Report Discovery & Execution (/api/v3/reports + /_execute)
  // Discover survey reports once per connector (or immediately when surveyQueryReportId is supplied)
  if (!probeState.detectedQueryReports && Date.now() < deadlineAt - 1200) {
    try {
      const repListResp = await invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: '/api/v3/reports',
        query: buildSdpInputQuery({ row_count: 100, start_index: 1 }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: Math.min(3500, Math.max(1200, deadlineAt - Date.now())),
      }).catch(() => null);
      if (repListResp?.ok && repListResp.data && !extractSdpResponseError(repListResp.data, repListResp.httpCode, repListResp.rawText)) {
        const rawReps: any[] =
          (Array.isArray(repListResp.data?.reports) ? repListResp.data.reports : null) ??
          (Array.isArray(repListResp.data?.report) ? repListResp.data.report : null) ??
          [];
        const matchedReps: Array<{ id: string; name: string }> = [];
        for (const r of rawReps) {
          const rid = String(r?.id ?? r?.report_id ?? '').trim();
          const rName = String(r?.name ?? r?.title ?? '').trim();
          const rDesc = String(r?.description ?? '').trim();
          if (rid && /(survey|csat|satisf|feedback|نظرسنجی|رضایت)/i.test(`${rName} ${rDesc}`)) {
            matchedReps.push({ id: rid, name: rName || `Report #${rid}` });
          }
        }
        probeState.detectedQueryReports = matchedReps;
      } else {
        probeState.detectedQueryReports = [];
      }
    } catch {
      probeState.detectedQueryReports = [];
    }
  }

  const explicitReportId = String(params.surveyQueryReportId || '').trim();
  const autoDetectedSurveyReportId =
    !explicitReportId &&
    !detectedAnySurveyData &&
    Array.isArray(probeState.detectedQueryReports) &&
    probeState.detectedQueryReports.length === 1
      ? probeState.detectedQueryReports[0].id
      : '';
  const targetQueryReportId = explicitReportId || autoDetectedSurveyReportId;
  let surveyQueryReportIdUsed: string | undefined;

  if (targetQueryReportId && Date.now() < deadlineAt - 1000) {
    try {
      const execResp = await invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: `/api/v3/reports/${encodeURIComponent(targetQueryReportId)}/_execute`,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: Math.min(5000, Math.max(1500, deadlineAt - Date.now())),
      }).catch(() => null);

      const execErr = execResp
        ? extractSdpResponseError(execResp.data, execResp.httpCode, execResp.rawText)
        : null;

      if (execResp?.ok && execResp.data && !execErr) {
        const reportBody = execResp.data?.report ?? execResp.data;
        const rowsObj: Record<string, any>[] = [];

        const rawMatrixRows = Array.isArray(reportBody?.rows)
          ? reportBody.rows
          : Array.isArray(reportBody?.data)
          ? reportBody.data
          : Array.isArray(reportBody?.result)
          ? reportBody.result
          : [];
        const rawCols: string[] = Array.isArray(reportBody?.columns)
          ? reportBody.columns.map((c: any) =>
              String(typeof c === 'object' ? c?.name ?? c?.display_name ?? c?.column_name ?? '' : c || '').trim()
            )
          : [];

        for (const r of rawMatrixRows) {
          if (Array.isArray(r) && rawCols.length > 0) {
            const obj: Record<string, any> = {};
            for (let ci = 0; ci < rawCols.length; ci++) {
              obj[rawCols[ci] || `col_${ci}`] = r[ci];
            }
            rowsObj.push(obj);
          } else if (r && typeof r === 'object') {
            rowsObj.push(r);
          }
        }

        // Index in-range tickets by id & displayId for instant O(1) join
        const ticketByIdOrDisplay = new Map<string, SdpTicketItem>();
        for (const tk of inRangeAllTickets) {
          ticketByIdOrDisplay.set(tk.id, tk);
          ticketByIdOrDisplay.set(tk.displayId, tk);
        }

        let appliedRowsCount = 0;
        for (const row of rowsObj) {
          let rawTicketRef = '';
          let rawRating: unknown = null;
          let rawMax: unknown = null;
          let rawLabel = '';

          for (const [k, v] of Object.entries(row)) {
            const kl = k.toLowerCase();
            if (!rawTicketRef && /(request[_\s]?id|workorder[_\s]?id|ticket[_\s]?id|display[_\s]?id|^id$|شماره\s*تیکت)/i.test(kl)) {
              rawTicketRef = String(v ?? '').replace(/^#/, '').trim();
            } else if (/(max[_\s]?rating|max[_\s]?score|scale)/i.test(kl)) {
              rawMax = v;
            } else if (/(survey|csat|satisf|rating|score|answer|result|sentiment|امتیاز|رضایت|نتیجه)/i.test(kl)) {
              if (typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim()))) {
                rawRating = v;
              } else if (v !== null && v !== undefined && String(v).trim()) {
                rawLabel = rawLabel ? `${rawLabel} ${String(v).trim()}` : String(v).trim();
              }
            }
          }

          if (!rawTicketRef) continue;
          const matchedTicket = ticketByIdOrDisplay.get(rawTicketRef);
          if (!matchedTicket) continue;

          const parsedRowSurvey = classifySurveySentimentValue(rawRating, rawMax, rawLabel);
          if (parsedRowSurvey.sentiment !== 'none') {
            const cur = enrichByTicketId.get(matchedTicket.id);
            if (cur) {
              cur.surveySentiment = parsedRowSurvey.sentiment;
              cur.surveyRating = parsedRowSurvey.rating;
              cur.surveyRatingMax = parsedRowSurvey.ratingMax;
              cur.surveyRatingLabel = parsedRowSurvey.label;
              appliedRowsCount++;
            }
          }
        }

        if (rowsObj.length > 0 || appliedRowsCount > 0) {
          surveyQueryReportIdUsed = targetQueryReportId;
          surveyApiSupported = true;
          detectedAnySurveyData = appliedRowsCount > 0;
        }
      } else if (explicitReportId) {
        warnings.push(
          `Survey Query Report #${explicitReportId} failed to execute${execErr ? `: ${execErr}` : ` (HTTP ${execResp?.httpCode || 'error'})`}.`
        );
      }
    } catch {
      if (explicitReportId) {
        warnings.push(`Survey Query Report #${explicitReportId} request timed out or failed.`);
      }
    }
  }

  connectorReportProbeCache.set(connector.id, probeState);

  if (toLiveEnrich.length > ENRICH_CAP) {
    warnings.push(
      `Deep analytics (worklogs, status-change history & surveys) enriched the prioritized ${ENRICH_CAP} tickets out of ${inRangeAllTickets.length} in-range tickets to stay fast.`
    );
  }

  // Build final SdpReportTicketMetric rows
  const nowReportMs = Date.now();
  const ticketMetricsAll: SdpReportTicketMetric[] = inRangeAllTickets.map((tk) => {
    const enr = enrichByTicketId.get(tk.id)!;
    const completedAtMs = enr.completedAtMs ?? null;
    const resolvedAtMs =
      enr.resolvedAtMs ??
      (tk.status.isClosed && !completedAtMs
        ? tk.lastUpdatedAtMs || tk.lastResponseAtMs
        : null);
    const effectiveResolutionEndMs = resolvedAtMs ?? completedAtMs;
    const firstResponseLatencyMs =
      tk.createdAtMs && enr.firstResponseAtMs && enr.firstResponseAtMs >= tk.createdAtMs
        ? enr.firstResponseAtMs - tk.createdAtMs
        : null;
    const firstStatusChangeLatencyMs =
      tk.createdAtMs && enr.firstStatusChangeAtMs && enr.firstStatusChangeAtMs >= tk.createdAtMs
        ? enr.firstStatusChangeAtMs - tk.createdAtMs
        : null;
    const resolutionDurationMs =
      tk.createdAtMs && effectiveResolutionEndMs && effectiveResolutionEndMs >= tk.createdAtMs
        ? effectiveResolutionEndMs - tk.createdAtMs
        : null;
    const effectiveTimeSpentMs =
      enr.worklogTimeMs > 0
        ? enr.worklogTimeMs
        : enr.timeElapsedMs && enr.timeElapsedMs > 0
        ? enr.timeElapsedMs
        : 0;
    const holdMs = Math.max(0, enr.onHoldTimeMs ?? 0);
    const spentTimeMs =
      enr.timeElapsedMs !== null && enr.timeElapsedMs > 0
        ? enr.timeElapsedMs
        : enr.worklogTimeMs > 0 && resolutionDurationMs === null
        ? enr.worklogTimeMs
        : resolutionDurationMs !== null
        ? Math.max(0, resolutionDurationMs - holdMs)
        : tk.createdAtMs && tk.createdAtMs <= nowReportMs
        ? Math.max(0, nowReportMs - tk.createdAtMs - holdMs)
        : 0;
    const totalCombinedTimeMs = spentTimeMs + holdMs;

    // Canonicalize ticket's current status and finalize per-status durations
    const canonicalCurStatus = registerCanonicalStatus(
      tk.status.name,
      tk.status.bucket === 'on_hold'
    );
    const ticketStatusDurationsMs: Record<string, number> = {};
    for (const [rawSt, durMs] of Object.entries(enr.statusDurationsMs || {})) {
      const cname = registerCanonicalStatus(rawSt);
      if (cname && Number.isFinite(durMs) && durMs > 0) {
        ticketStatusDurationsMs[cname] = (ticketStatusDurationsMs[cname] || 0) + Math.round(durMs);
      }
    }
    if (Object.keys(ticketStatusDurationsMs).length === 0) {
      const findCanonicalHoldStatus = (): string => {
        for (const [k, b] of canonicalStatusBucketMap.entries()) {
          if (b === 'on_hold') return canonicalStatusLabelMap.get(k) || 'On Hold';
        }
        return registerCanonicalStatus('On Hold', true) || 'On Hold';
      };
      if (!tk.status.isClosed && tk.createdAtMs && nowReportMs > tk.createdAtMs) {
        const elapsed = Math.round(nowReportMs - tk.createdAtMs);
        if (holdMs > 0 && !isOnHoldStatusLabel(canonicalCurStatus)) {
          const holdLabel = findCanonicalHoldStatus();
          const hClamped = Math.min(Math.round(holdMs), elapsed);
          if (hClamped > 0) ticketStatusDurationsMs[holdLabel] = hClamped;
          const rem = elapsed - hClamped;
          if (rem > 0 && canonicalCurStatus) ticketStatusDurationsMs[canonicalCurStatus] = rem;
        } else if (canonicalCurStatus && elapsed > 0) {
          ticketStatusDurationsMs[canonicalCurStatus] = elapsed;
        }
      } else if (tk.status.isClosed) {
        if (holdMs > 0) {
          const holdLabel = findCanonicalHoldStatus();
          ticketStatusDurationsMs[holdLabel] = Math.round(holdMs);
        }
        if (spentTimeMs > 0 && canonicalCurStatus) {
          ticketStatusDurationsMs[canonicalCurStatus] =
            (ticketStatusDurationsMs[canonicalCurStatus] || 0) + Math.round(spentTimeMs);
        }
      }
    }

    return {
      id: tk.id,
      displayId: tk.displayId,
      subject: tk.subject,
      statusName: tk.status.name,
      statusBucket: tk.status.bucket,
      isClosed: tk.status.isClosed,
      technicianId: tk.technician.id,
      technicianName: tk.technician.name,
      isUnassigned: tk.technician.isUnassigned,
      requesterName: tk.requester.name,
      groupName: tk.group.name,
      priorityName: tk.priority.name,
      category: tk.category,
      createdAt: tk.createdAt,
      createdAtMs: tk.createdAtMs,
      createdDisplay: tk.createdDisplay,
      firstResponseAtMs: enr.firstResponseAtMs,
      firstStatusChangeAtMs: enr.firstStatusChangeAtMs,
      resolvedAtMs,
      completedAtMs,
      firstResponseLatencyMs,
      firstStatusChangeLatencyMs,
      resolutionDurationMs,
      worklogEntriesCount: enr.worklogEntriesCount,
      worklogTimeMs: enr.worklogTimeMs,
      timeElapsedMs: enr.timeElapsedMs,
      onHoldTimeMs: enr.onHoldTimeMs,
      effectiveTimeSpentMs,
      spentTimeMs,
      totalCombinedTimeMs,
      statusDurationsMs: ticketStatusDurationsMs,
      isReopened: enr.isReopened,
      reopenedCount: enr.reopenedCount,
      tags: enr.tags,
      surveySentiment: enr.surveySentiment,
      surveyRating: enr.surveyRating,
      surveyRatingMax: enr.surveyRatingMax,
      surveyRatingLabel: enr.surveyRatingLabel,
      surveySubmittedAtMs: enr.surveySubmittedAtMs,
    };
  });

  const ticketMetricsSelected = ticketMetricsAll.filter((tm) =>
    matchesSelectedTech(tm.isUnassigned, tm.technicianName)
  );

  // Derive span days & months for rates/averages
  let observedMinMs: number | null = minDateMs;
  let observedMaxMs: number | null = maxDateMs;
  for (const tm of ticketMetricsAll) {
    if (!tm.createdAtMs) continue;
    if (observedMinMs === null || tm.createdAtMs < observedMinMs) observedMinMs = tm.createdAtMs;
    if (observedMaxMs === null || tm.createdAtMs > observedMaxMs) observedMaxMs = tm.createdAtMs;
  }
  const effectiveEndMs = observedMaxMs ?? Date.now();
  const effectiveStartMs = observedMinMs ?? effectiveEndMs;
  const rangeDays =
    presetDays ??
    Math.max(1, Math.ceil(Math.max(1, effectiveEndMs - effectiveStartMs) / 86_400_000));

  const dailyMap = new Map<string, SdpReportTimeBucket>();
  if (rangeDays <= 95 && observedMinMs !== null) {
    const startDay = new Date(effectiveStartMs);
    startDay.setHours(0, 0, 0, 0);
    const totalDaySteps = Math.min(95, Math.max(1, rangeDays + (maxDateMs ? 0 : 1)));
    for (let i = 0; i < totalDaySteps; i++) {
      const ts = startDay.getTime() + i * 86_400_000;
      if (maxDateMs !== null && ts > maxDateMs) break;
      if (!maxDateMs && ts > Date.now()) break;
      const ymd = toLocalYmd(ts, tzOffsetMinutes);
      if (!dailyMap.has(ymd)) {
        dailyMap.set(ymd, {
          key: ymd,
          label: ymd,
          incomingCount: 0,
          resolvedCount: 0,
          selectedIncomingCount: 0,
          selectedResolvedCount: 0,
          worklogTimeMs: 0,
        });
      }
    }
  }

  const hourlySeries: SdpReportHourBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    incomingCount: 0,
    selectedIncomingCount: 0,
    avgPerDay: 0,
    sharePct: 0,
  }));

  const monthMap = new Map<string, SdpReportMonthBucket>();

  for (const tm of ticketMetricsAll) {
    const isSel = matchesSelectedTech(tm.isUnassigned, tm.technicianName);
    if (tm.createdAtMs) {
      const ymd = toLocalYmd(tm.createdAtMs, tzOffsetMinutes);
      let dBucket = dailyMap.get(ymd);
      if (!dBucket) {
        dBucket = {
          key: ymd,
          label: ymd,
          incomingCount: 0,
          resolvedCount: 0,
          selectedIncomingCount: 0,
          selectedResolvedCount: 0,
          worklogTimeMs: 0,
        };
        dailyMap.set(ymd, dBucket);
      }
      dBucket.incomingCount++;
      dBucket.worklogTimeMs += tm.effectiveTimeSpentMs;
      if (isSel) dBucket.selectedIncomingCount++;

      const hr = toLocalHour(tm.createdAtMs, tzOffsetMinutes);
      if (hr >= 0 && hr < 24) {
        hourlySeries[hr].incomingCount++;
        if (isSel) hourlySeries[hr].selectedIncomingCount++;
      }

      const ym = ymd.slice(0, 7);
      let mBucket = monthMap.get(ym);
      if (!mBucket) {
        mBucket = {
          monthKey: ym,
          label: ym,
          incomingCount: 0,
          resolvedClosedCount: 0,
          selectedResolvedClosedCount: 0,
        };
        monthMap.set(ym, mBucket);
      }
      mBucket.incomingCount++;
    }

    if (tm.isClosed) {
      const closedMs = tm.resolvedAtMs || tm.createdAtMs;
      if (closedMs) {
        const cYmd = toLocalYmd(closedMs, tzOffsetMinutes);
        const cDay = dailyMap.get(cYmd);
        if (cDay) {
          cDay.resolvedCount++;
          if (isSel) cDay.selectedResolvedCount++;
        }
        const cYm = cYmd.slice(0, 7);
        let cMonth = monthMap.get(cYm);
        if (!cMonth) {
          cMonth = {
            monthKey: cYm,
            label: cYm,
            incomingCount: 0,
            resolvedClosedCount: 0,
            selectedResolvedClosedCount: 0,
          };
          monthMap.set(cYm, cMonth);
        }
        cMonth.resolvedClosedCount++;
        if (isSel) cMonth.selectedResolvedClosedCount++;
      }
    }
  }

  for (const hb of hourlySeries) {
    hb.avgPerDay = Math.round((hb.incomingCount / Math.max(1, rangeDays)) * 100) / 100;
    hb.sharePct = pct(hb.incomingCount, ticketMetricsAll.length);
  }

  const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.key.localeCompare(b.key));
  const monthlySeries = Array.from(monthMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );
  const rangeMonths = Math.max(1, monthlySeries.length || Math.round((rangeDays / 30) * 10) / 10);

  // Per-Technician Detailed Analytics Aggregation (STRICT Self-Logged Worklog Attribution!)
  type TechAgg = {
    technicianId: string;
    technicianName: string;
    email: string;
    department: string;
    isUnassigned: boolean;
    totalTickets: number;
    resolvedCount: number;
    activeCount: number;
    overdueCount: number;
    reopenedCount: number;
    reopenedTicketIds: string[];
    resDurations: number[];
    respLatencies: number[];
    statusLatencies: number[];
    loggedWorklogEntries: number;
    loggedWorklogDurationMs: number;
    totalEffectiveTimeMs: number;
    totalSpentMs: number;
    totalHoldMs: number;
    totalCombinedMs: number;
    statusDurationsMs: Map<string, number>;
    ticketGroupCounts: Map<string, number>;
    activeTicketIds: Set<string>;
    selfLoggedAssignedTicketIds: Set<string>;
    selfLoggedAnyTicketIds: Set<string>;
    surveyCount: number;
    satisfiedCount: number;
    satisfiedTicketIds: string[];
    dissatisfiedCount: number;
    dissatisfiedTicketIds: string[];
    neutralCount: number;
    neutralTicketIds: string[];
  };

  const techAggMap = new Map<string, TechAgg>();
  const techIdToKey = new Map<string, string>();
  const techEmailToKey = new Map<string, string>();

  const registerTechAliases = (key: string, id: string, email: string) => {
    const cleanId = String(id || '').trim();
    if (cleanId && cleanId !== '__unassigned__' && cleanId !== '__unattributed__' && /^\d+$/.test(cleanId)) {
      techIdToKey.set(cleanId, key);
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanEmail && cleanEmail.includes('@')) {
      techEmailToKey.set(cleanEmail, key);
    }
  };

  // Pre-register catalog & directory technician aliases so ID/email/Arabic-Persian variants map to one canonical TechAgg key
  for (const ct of catalogTechNames) {
    const normKey = normalizeTechIdentityKey(ct.name);
    if (!normKey) continue;
    registerTechAliases(normKey, ct.id, ct.email);
  }

  const resolveCanonicalTechKey = (
    name: string,
    id?: string,
    email?: string,
    isUnassigned?: boolean
  ): string => {
    if (isUnassigned) return '__unassigned__';
    const cleanId = String(id || '').trim();
    if (cleanId && /^\d+$/.test(cleanId)) {
      const byId = techIdToKey.get(cleanId);
      if (byId) return byId;
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanEmail && cleanEmail.includes('@')) {
      const byEmail = techEmailToKey.get(cleanEmail);
      if (byEmail) return byEmail;
    }
    return normalizeTechIdentityKey(name) || String(name || '').toLowerCase();
  };

  const ensureTechAgg = (
    key: string,
    name: string,
    id: string,
    isUnassigned: boolean,
    emailHint = '',
    deptHint = ''
  ): TechAgg => {
    let agg = techAggMap.get(key);
    if (!agg) {
      const resolvedEmail =
        emailHint || techEmailLookup.get(key) || techEmailLookup.get(name.toLowerCase()) || techEmailLookup.get(id) || '';
      const resolvedDept =
        deptHint ||
        techDeptLookup.get(key) ||
        techDeptLookup.get(name.toLowerCase()) ||
        techDeptLookup.get(id) ||
        (resolvedEmail ? techDeptLookup.get(resolvedEmail.toLowerCase()) : '') ||
        '';
      agg = {
        technicianId: id,
        technicianName: name,
        email: resolvedEmail,
        department: resolvedDept,
        isUnassigned,
        totalTickets: 0,
        resolvedCount: 0,
        activeCount: 0,
        overdueCount: 0,
        reopenedCount: 0,
        reopenedTicketIds: [],
        resDurations: [],
        respLatencies: [],
        statusLatencies: [],
        loggedWorklogEntries: 0,
        loggedWorklogDurationMs: 0,
        totalEffectiveTimeMs: 0,
        totalSpentMs: 0,
        totalHoldMs: 0,
        totalCombinedMs: 0,
        statusDurationsMs: new Map<string, number>(),
        ticketGroupCounts: new Map<string, number>(),
        activeTicketIds: new Set<string>(),
        selfLoggedAssignedTicketIds: new Set<string>(),
        selfLoggedAnyTicketIds: new Set<string>(),
        surveyCount: 0,
        satisfiedCount: 0,
        satisfiedTicketIds: [],
        dissatisfiedCount: 0,
        dissatisfiedTicketIds: [],
        neutralCount: 0,
        neutralTicketIds: [],
      };
      techAggMap.set(key, agg);
      if (!isUnassigned) {
        registerTechAliases(key, id, resolvedEmail);
      }
    } else if (!agg.department && deptHint) {
      agg.department = deptHint;
    }
    return agg;
  };

  for (let i = 0; i < ticketMetricsAll.length; i++) {
    const tm = ticketMetricsAll[i];
    const tk = inRangeAllTickets[i];
    const enr = enrichByTicketId.get(tk.id)!;
    const key = resolveCanonicalTechKey(
      tm.technicianName,
      tm.technicianId,
      tk.technician.email || '',
      tm.isUnassigned
    );
    const agg = ensureTechAgg(
      key,
      tm.technicianName,
      tm.technicianId,
      tm.isUnassigned,
      tk.technician.email || ''
    );

    agg.totalTickets++;
    agg.activeTicketIds.add(tk.id);
    if (tm.isClosed) agg.resolvedCount++;
    else agg.activeCount++;
    if (tk.isOverdue && !tm.isClosed) agg.overdueCount++;

    if (tm.isReopened) {
      agg.reopenedCount++;
      agg.reopenedTicketIds.push(tm.displayId);
    }
    if (tm.resolutionDurationMs !== null) agg.resDurations.push(tm.resolutionDurationMs);
    if (tm.firstResponseLatencyMs !== null) agg.respLatencies.push(tm.firstResponseLatencyMs);
    if (tm.firstStatusChangeLatencyMs !== null) {
      agg.statusLatencies.push(tm.firstStatusChangeLatencyMs);
    }

    agg.totalEffectiveTimeMs += tm.effectiveTimeSpentMs;
    agg.totalSpentMs += tm.spentTimeMs;
    agg.totalHoldMs += Math.max(0, tm.onHoldTimeMs ?? 0);
    agg.totalCombinedMs += tm.totalCombinedTimeMs;
    if (tm.statusDurationsMs) {
      for (const [stName, durMs] of Object.entries(tm.statusDurationsMs)) {
        if (stName && Number.isFinite(durMs) && durMs > 0) {
          agg.statusDurationsMs.set(stName, (agg.statusDurationsMs.get(stName) || 0) + durMs);
        }
      }
    }
    if (tm.groupName && tm.groupName !== '-') {
      agg.ticketGroupCounts.set(tm.groupName, (agg.ticketGroupCounts.get(tm.groupName) || 0) + 1);
    }

    // STRICT SELF-LOGGED WORKLOG ATTRIBUTION:
    // Credit ONLY the technician who actually logged the worklog (using canonical Persian/ID/email normalization).
    // Never credit assigned ticket owner when another technician logged the worklog, and never synthesize unattributed entries.
    for (const wlt of enr.worklogsByTech) {
      if (!wlt.techName || wlt.techName === '__unattributed__' || /^(unassigned|none|-|null)$/i.test(wlt.techName)) {
        continue;
      }
      const wKey = resolveCanonicalTechKey(wlt.techName, wlt.techId, wlt.techEmail || '', false);
      const wAgg = ensureTechAgg(wKey, wlt.techName, wlt.techId, false, wlt.techEmail || '');
      wAgg.loggedWorklogEntries += wlt.entries;
      wAgg.loggedWorklogDurationMs += wlt.durationMs;
      wAgg.activeTicketIds.add(tk.id);
      wAgg.selfLoggedAnyTicketIds.add(tk.id);
      if (wKey === key) {
        wAgg.selfLoggedAssignedTicketIds.add(tk.id);
      }
    }

    if (tm.surveySentiment !== 'none') {
      agg.surveyCount++;
      if (tm.surveySentiment === 'satisfied') {
        agg.satisfiedCount++;
        agg.satisfiedTicketIds.push(tm.displayId);
      } else if (tm.surveySentiment === 'dissatisfied') {
        agg.dissatisfiedCount++;
        agg.dissatisfiedTicketIds.push(tm.displayId);
      } else if (tm.surveySentiment === 'neutral') {
        agg.neutralCount++;
        agg.neutralTicketIds.push(tm.displayId);
      }
    }
  }

  for (const selName of selectedTechnicians) {
    const isUnass = selName === '__unassigned__';
    const selNorm = normalizeTechIdentityKey(selName);
    const dirMatch = !isUnass
      ? techDirectoryEntries.find((d) => normalizeTechIdentityKey(d.name) === selNorm)
      : undefined;
    const catMatch = !isUnass
      ? catalogTechNames.find((c) => normalizeTechIdentityKey(c.name) === selNorm)
      : undefined;
    const key = resolveCanonicalTechKey(
      selName,
      dirMatch?.id || catMatch?.id,
      dirMatch?.email || catMatch?.email,
      isUnass
    );
    if (!techAggMap.has(key)) {
      ensureTechAgg(
        key,
        isUnass ? 'Unassigned' : dirMatch?.name || catMatch?.name || selName,
        isUnass ? '__unassigned__' : dirMatch?.id || catMatch?.id || key,
        isUnass,
        dirMatch?.email || catMatch?.email || '',
        dirMatch?.department || catMatch?.department || ''
      );
    }
  }

  // Enrich missing technician departments via bounded detail lookup for active/selected technicians
  const missingDeptAggs = Array.from(techAggMap.values())
    .filter(
      (a) =>
        !a.isUnassigned &&
        !a.department &&
        a.technicianId &&
        /^\d+$/.test(a.technicianId) &&
        (selectedTechSet.size === 0 ||
          matchesSelectedTech(false, a.technicianName) ||
          a.totalTickets > 0)
    )
    .slice(0, 25);

  if (missingDeptAggs.length > 0 && Date.now() < deadlineAt - 1100) {
    const CONC_TECH = 6;
    let tIdx = 0;
    const techWorker = async () => {
      while (tIdx < missingDeptAggs.length && Date.now() < deadlineAt - 700) {
        const agg = missingDeptAggs[tIdx++];
        if (!agg) break;
        try {
          const encTid = encodeURIComponent(agg.technicianId);
          const tTimeout = Math.min(2500, Math.max(900, deadlineAt - Date.now() - 300));
          let deptFound = '';
          const tResp = await invokeExternalApiConnector<any>(connector.id, {
            method: 'GET',
            relativePath: `/api/v3/technicians/${encTid}`,
            headers: { Accept: SDP_ACCEPT_HEADER },
            timeoutMs: tTimeout,
          }).catch(() => null);
          const tObj = tResp?.data?.technician ?? tResp?.data?.user ?? tResp?.data;
          if (tResp?.ok && tObj && typeof tObj === 'object') {
            const ext = extractTechnicianDepartmentAndGroups(tObj);
            deptFound = ext.department;
            if (!agg.email && tObj.email_id) agg.email = String(tObj.email_id).trim();
            if (!deptFound && ext.supportGroups.length > 0) {
              const nk = normalizeTechIdentityKey(agg.technicianName);
              if (nk && !techSupportGroupLookup.has(nk)) techSupportGroupLookup.set(nk, ext.supportGroups[0]);
            }
          }
          if (!deptFound && Date.now() < deadlineAt - 900) {
            const uResp = await invokeExternalApiConnector<any>(connector.id, {
              method: 'GET',
              relativePath: `/api/v3/users/${encTid}`,
              headers: { Accept: SDP_ACCEPT_HEADER },
              timeoutMs: Math.min(2200, Math.max(800, deadlineAt - Date.now() - 300)),
            }).catch(() => null);
            const uObj = uResp?.data?.user ?? uResp?.data;
            if (uResp?.ok && uObj && typeof uObj === 'object') {
              const extU = extractTechnicianDepartmentAndGroups(uObj);
              deptFound = extU.department;
              if (!agg.email && uObj.email_id) agg.email = String(uObj.email_id).trim();
            }
          }
          if (deptFound) {
            agg.department = deptFound;
            const nk = normalizeTechIdentityKey(agg.technicianName);
            if (nk) techDeptLookup.set(nk, deptFound);
            // Update warm technicianDirectoryCache entry if present
            const cachedDir = technicianDirectoryCache.get(connector.id);
            if (cachedDir) {
              const match = cachedDir.technicians.find(
                (d) => d.id === agg.technicianId || normalizeTechIdentityKey(d.name) === nk
              );
              if (match && !match.department) match.department = deptFound;
            }
          }
        } catch {
          // Non-fatal department detail lookup
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(CONC_TECH, missingDeptAggs.length) }, () => techWorker())
    );
  }

  const avgNums = (arr: number[]): number | null => {
    if (arr.length === 0) return null;
    return Math.round(arr.reduce((s, v) => s + v, 0) / arr.length);
  };
  const round2 = (n: number): number => Math.round(n * 100) / 100;
  const round3 = (n: number): number => Math.round(n * 1000) / 1000;

  const resolveFinalDepartment = (agg: TechAgg): string => {
    if (agg.isUnassigned) return '—';
    if (agg.department) return agg.department;
    const nk = normalizeTechIdentityKey(agg.technicianName);
    if (nk && techDeptLookup.has(nk)) return techDeptLookup.get(nk)!;
    if (nk && techSupportGroupLookup.has(nk)) return techSupportGroupLookup.get(nk)!;
    if (agg.ticketGroupCounts.size > 0) {
      let bestGroup = '';
      let bestCount = -1;
      for (const [grp, cnt] of agg.ticketGroupCounts.entries()) {
        if (cnt > bestCount) {
          bestCount = cnt;
          bestGroup = grp;
        }
      }
      if (bestGroup) return bestGroup;
    }
    return '—';
  };

  const technicianMetrics: SdpReportTechnicianMetric[] = Array.from(techAggMap.values())
    .map((agg) => {
      // Unique tickets the technician had activity on (assigned tickets ∪ worklog tickets),
      // strictly deduplicated by ticket ID (never worklog entry count or survey count).
      const refCount = agg.activeTicketIds.size;
      const totalSpentMs = agg.totalSpentMs;
      const totalHoldMs = agg.totalHoldMs;
      const totalCombinedMs = totalSpentMs + totalHoldMs;
      const totalSpentMinutes = round2(totalSpentMs / 60_000);
      const totalHoldMinutes = round2(totalHoldMs / 60_000);
      const totalMinutes = round2(totalCombinedMs / 60_000);
      const avgTechnicianMinutes =
        refCount > 0 ? round2((totalSpentMs + totalHoldMs) / 60_000 / refCount) : 0;
      const closedWithResolutionCount = agg.resDurations.length;
      const totalResolutionMs = agg.resDurations.reduce((sum, v) => sum + v, 0);
      const avgCloseHours =
        closedWithResolutionCount > 0
          ? round2(totalResolutionMs / 3_600_000 / closedWithResolutionCount)
          : 0;
      const statusDurationsMsObj: Record<string, number> = {};
      const statusDurationsMinutesObj: Record<string, number> = {};
      for (const [stName, durMs] of agg.statusDurationsMs.entries()) {
        if (durMs > 0) {
          statusDurationsMsObj[stName] = Math.round(durMs);
          statusDurationsMinutesObj[stName] = round2(durMs / 60_000);
        }
      }

      return {
        technicianId: agg.technicianId,
        technicianName: agg.technicianName,
        email: agg.email,
        department: resolveFinalDepartment(agg),
        isUnassigned: agg.isUnassigned,
        totalTickets: agg.totalTickets,
        referralCount: refCount,
        uniqueActiveTicketsCount: refCount,
        sharePct: pct(agg.totalTickets, ticketMetricsAll.length),
        resolvedCount: agg.resolvedCount,
        resolutionRatePct: pct(agg.resolvedCount, agg.totalTickets),
        activeCount: agg.activeCount,
        overdueCount: agg.overdueCount,
        reopenedCount: agg.reopenedCount,
        reopenedRatePct: pct(agg.reopenedCount, agg.totalTickets),
        reopenedTicketIds: agg.reopenedTicketIds,
        avgResolutionMs: avgNums(agg.resDurations),
        avgFirstResponseLatencyMs: avgNums(agg.respLatencies),
        avgFirstStatusChangeLatencyMs: avgNums(agg.statusLatencies),
        totalWorklogEntries: agg.loggedWorklogEntries,
        totalWorklogTimeMs: agg.loggedWorklogDurationMs,
        totalEffectiveTimeMs: agg.totalEffectiveTimeMs,
        totalSpentMs,
        totalHoldMs,
        totalCombinedMs,
        totalSpentMinutes,
        totalHoldMinutes,
        totalMinutes,
        avgSpentMinutes: refCount > 0 ? round2(totalSpentMs / 60_000 / refCount) : 0,
        avgHoldMinutes: refCount > 0 ? round2(totalHoldMs / 60_000 / refCount) : 0,
        avgTotalMinutes: refCount > 0 ? round2(totalCombinedMs / 60_000 / refCount) : 0,
        avgTechnicianMinutes,
        avgTotalHours: refCount > 0 ? round2(totalCombinedMs / 3_600_000 / refCount) : 0,
        avgTotalDays: refCount > 0 ? round3(totalCombinedMs / 86_400_000 / refCount) : 0,
        closedWithResolutionCount,
        totalResolutionMs,
        avgCloseHours,
        statusDurationsMs: statusDurationsMsObj,
        statusDurationsMinutes: statusDurationsMinutesObj,
        ticketsWithWorklogCount: agg.selfLoggedAssignedTicketIds.size,
        selfLoggedDistinctTicketsCount: agg.selfLoggedAnyTicketIds.size,
        worklogCoveragePct: pct(agg.selfLoggedAssignedTicketIds.size, agg.totalTickets),
        surveyCount: agg.surveyCount,
        satisfiedCount: agg.satisfiedCount,
        satisfiedPct: pct(agg.satisfiedCount, agg.surveyCount),
        satisfiedTicketIds: agg.satisfiedTicketIds,
        dissatisfiedCount: agg.dissatisfiedCount,
        dissatisfiedPct: pct(agg.dissatisfiedCount, agg.surveyCount),
        dissatisfiedTicketIds: agg.dissatisfiedTicketIds,
        neutralCount: agg.neutralCount,
        neutralPct: pct(agg.neutralCount, agg.surveyCount),
        neutralTicketIds: agg.neutralTicketIds,
      };
    })
    .sort((a, b) => {
      if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
      if (b.totalTickets !== a.totalTickets) return b.totalTickets - a.totalTickets;
      return b.resolvedCount - a.resolvedCount;
    });

  // Build ordered list of ALL existing statuses (SDP catalog + observed tickets + historical status transitions)
  const statusTotalMsMap = new Map<string, number>();
  const statusTicketCountMap = new Map<string, number>();
  for (const tm of ticketMetricsAll) {
    const cname = registerCanonicalStatus(tm.statusName, tm.statusBucket === 'on_hold');
    if (cname) {
      statusTicketCountMap.set(cname, (statusTicketCountMap.get(cname) || 0) + 1);
    }
    if (tm.statusDurationsMs) {
      for (const [stName, durMs] of Object.entries(tm.statusDurationsMs)) {
        if (stName && durMs > 0) {
          statusTotalMsMap.set(stName, (statusTotalMsMap.get(stName) || 0) + durMs);
        }
      }
    }
  }
  const catalogOrderIndex = new Map<string, number>();
  catalogStatusOrder.forEach((name, idx) => catalogOrderIndex.set(name, idx));

  const statusColumns: SdpReportStatusColumn[] = Array.from(canonicalStatusLabelMap.entries())
    .map(([key, name]) => {
      const totalDurationMs = Math.round(statusTotalMsMap.get(name) || 0);
      return {
        name,
        bucket: canonicalStatusBucketMap.get(key) || classifyStatusBucket(name, false),
        totalDurationMs,
        totalDurationMinutes: round2(totalDurationMs / 60_000),
        ticketCount: statusTicketCountMap.get(name) || 0,
      };
    })
    .sort((a, b) => {
      if ((b.totalDurationMs > 0) !== (a.totalDurationMs > 0)) {
        return b.totalDurationMs > 0 ? 1 : -1;
      }
      if (b.totalDurationMs !== a.totalDurationMs) {
        return b.totalDurationMs - a.totalDurationMs;
      }
      if (b.ticketCount !== a.ticketCount) {
        return b.ticketCount - a.ticketCount;
      }
      const ai = catalogOrderIndex.has(a.name) ? catalogOrderIndex.get(a.name)! : 9999;
      const bi = catalogOrderIndex.has(b.name) ? catalogOrderIndex.get(b.name)! : 9999;
      if (ai !== bi) return ai - bi;
      return a.name.localeCompare(b.name);
    });

  const selectedTechnicianMetrics =
    selectedTechSet.size > 0
      ? technicianMetrics.filter((tm) => matchesSelectedTech(tm.isUnassigned, tm.technicianName))
      : technicianMetrics.filter((tm) => !tm.isUnassigned);

  const selectedNonUnassigned = selectedTechnicians.filter((t) => t !== '__unassigned__');
  const activeTechMetricsNonUnassigned = technicianMetrics.filter(
    (tm) => !tm.isUnassigned && tm.totalTickets > 0
  );
  let ictStaffHeadcount = 1;
  let ictStaffSource: SdpTicketsReportPayload['ictStaffSource'] = 'fallback';
  if (
    typeof params.ictHeadcountOverride === 'number' &&
    Number.isFinite(params.ictHeadcountOverride) &&
    params.ictHeadcountOverride > 0
  ) {
    ictStaffHeadcount = Math.round(params.ictHeadcountOverride);
    ictStaffSource = selectedNonUnassigned.length > 0 ? 'selected' : 'active_catalog';
  } else if (selectedNonUnassigned.length > 0) {
    ictStaffHeadcount = selectedNonUnassigned.length;
    ictStaffSource = 'selected';
  } else if (catalogTechNames.length > 0) {
    ictStaffHeadcount = catalogTechNames.length;
    ictStaffSource = 'active_catalog';
  } else if (activeTechMetricsNonUnassigned.length > 0) {
    ictStaffHeadcount = activeTechMetricsNonUnassigned.length;
    ictStaffSource = 'active_catalog';
  }

  // Worklog Leaders (#1 vs #2 margin — strictly self-logged)
  const nonUnassignedWithTicketsOrLogs = technicianMetrics.filter((t) => !t.isUnassigned);
  const byWlEntries = [...nonUnassignedWithTicketsOrLogs].sort(
    (a, b) =>
      b.totalWorklogEntries - a.totalWorklogEntries ||
      b.totalWorklogTimeMs - a.totalWorklogTimeMs
  );
  const wlEntryLeader =
    byWlEntries[0] && byWlEntries[0].totalWorklogEntries > 0 ? byWlEntries[0] : null;
  const wlEntryRunner =
    wlEntryLeader && byWlEntries[1] && byWlEntries[1].totalWorklogEntries > 0
      ? byWlEntries[1]
      : null;

  const byWlDuration = [...nonUnassignedWithTicketsOrLogs].sort(
    (a, b) =>
      b.totalWorklogTimeMs - a.totalWorklogTimeMs ||
      b.totalWorklogEntries - a.totalWorklogEntries
  );
  const wlDurLeader =
    byWlDuration[0] && byWlDuration[0].totalWorklogTimeMs > 0 ? byWlDuration[0] : null;
  const wlDurRunner =
    wlDurLeader && byWlDuration[1] && byWlDuration[1].totalWorklogTimeMs > 0
      ? byWlDuration[1]
      : null;

  const resolvedAll = ticketMetricsAll.filter((t) => t.isClosed);
  const resolvedSelected = ticketMetricsSelected.filter((t) => t.isClosed);
  const surveyedAll = ticketMetricsAll.filter((t) => t.surveySentiment !== 'none');
  const surveyedSelected = ticketMetricsSelected.filter((t) => t.surveySentiment !== 'none');
  const satSelected = surveyedSelected.filter((t) => t.surveySentiment === 'satisfied').length;
  const dissatSelected = surveyedSelected.filter((t) => t.surveySentiment === 'dissatisfied').length;
  const ticketsWithWlAll = ticketMetricsAll.filter((t) => t.worklogEntriesCount > 0).length;

  const scopedForLists = selectedTechSet.size > 0 ? ticketMetricsSelected : ticketMetricsAll;
  const topTimeConsumingTickets = [...scopedForLists]
    .filter((t) => t.effectiveTimeSpentMs > 0 || (t.resolutionDurationMs ?? 0) > 0)
    .sort((a, b) => {
      const aPrimary = a.effectiveTimeSpentMs > 0 ? a.effectiveTimeSpentMs : 0;
      const bPrimary = b.effectiveTimeSpentMs > 0 ? b.effectiveTimeSpentMs : 0;
      if (bPrimary !== aPrimary) return bPrimary - aPrimary;
      return (b.resolutionDurationMs || 0) - (a.resolutionDurationMs || 0);
    })
    .slice(0, 20);

  const reopenedTickets = scopedForLists.filter((t) => t.isReopened);

  // Build Tag Frequency Analytics over scopedForLists
  let taggedTicketsCount = 0;
  const tagAggMap = new Map<
    string,
    {
      tagName: string;
      color?: string;
      ticketIdsSet: Set<string>;
      displayIds: string[];
      resolvedCount: number;
      techCounts: Map<string, { name: string; count: number }>;
    }
  >();

  for (const tm of scopedForLists) {
    const tTags = Array.isArray(tm.tags) ? tm.tags : [];
    if (tTags.length > 0) taggedTicketsCount++;
    const seenOnTicket = new Set<string>();
    for (const rawTag of tTags) {
      const cleanName = String(rawTag || '').trim();
      if (!cleanName) continue;
      const tKey = cleanName.toLowerCase();
      if (seenOnTicket.has(tKey)) continue;
      seenOnTicket.add(tKey);

      let tagAgg = tagAggMap.get(tKey);
      if (!tagAgg) {
        tagAgg = {
          tagName: cleanName,
          color: tagColorMap.get(tKey),
          ticketIdsSet: new Set<string>(),
          displayIds: [],
          resolvedCount: 0,
          techCounts: new Map<string, { name: string; count: number }>(),
        };
        tagAggMap.set(tKey, tagAgg);
      }
      if (!tagAgg.ticketIdsSet.has(tm.id)) {
        tagAgg.ticketIdsSet.add(tm.id);
        if (tagAgg.displayIds.length < 40) tagAgg.displayIds.push(tm.displayId);
        if (tm.isClosed) tagAgg.resolvedCount++;
        const techName = tm.isUnassigned ? 'Unassigned' : tm.technicianName;
        const techK = techName.toLowerCase();
        const prevTech = tagAgg.techCounts.get(techK);
        if (prevTech) {
          prevTech.count++;
        } else {
          tagAgg.techCounts.set(techK, { name: techName, count: 1 });
        }
      }
    }
  }

  const tagMetrics: SdpReportTagMetric[] = Array.from(tagAggMap.values())
    .map((tg) => {
      const ticketCount = tg.ticketIdsSet.size;
      const topTechnicians = Array.from(tg.techCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 4)
        .map((x) => ({ technicianName: x.name, count: x.count }));
      return {
        tagName: tg.tagName,
        ...(tg.color ? { color: tg.color } : {}),
        ticketCount,
        shareOfAllTicketsPct: pct(ticketCount, scopedForLists.length),
        shareOfTaggedTicketsPct: pct(ticketCount, taggedTicketsCount),
        resolvedCount: tg.resolvedCount,
        ticketIds: tg.displayIds,
        topTechnicians,
      };
    })
    .sort((a, b) => b.ticketCount - a.ticketCount || b.resolvedCount - a.resolvedCount || a.tagName.localeCompare(b.tagName));

  const surveySourceNote = surveyApiSupported
    ? surveyQueryReportIdUsed
      ? `Survey metrics extracted directly from ManageEngine ServiceDesk Plus Query Report #${surveyQueryReportIdUsed} (${surveyedAll.length} rated ticket(s)).`
      : `Survey metrics extracted directly from ManageEngine ServiceDesk Plus (${surveyedAll.length} rated ticket(s)).`
    : 'ManageEngine ServiceDesk Plus REST API v3 on this server did not expose customer survey answers (returns 0%). You can configure a Survey Query Report ID in this panel to fetch authentic DB survey results.';
  const surveySourceNoteFa = surveyApiSupported
    ? surveyQueryReportIdUsed
      ? `داده‌های نظرسنجی مستقیماً از Query Report شماره ${surveyQueryReportIdUsed} در ManageEngine ServiceDesk Plus دریافت شدند (${surveyedAll.length} تیکت دارای نظر).`
      : `داده‌های نظرسنجی مستقیماً از ManageEngine ServiceDesk Plus دریافت شدند (${surveyedAll.length} تیکت دارای نظر).`
    : 'REST API v3 در این سرور ServiceDesk Plus پاسخ‌های نظرسنجی را ارائه نمی‌دهد (۰٪ واقعی نمایش داده می‌شود). می‌توانید شناسه Query Report نظرسنجی SDP را برای دریافت مستقیم از دیتابیس تنظیم کنید.';

  return {
    connector: {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      baseUrl: connector.baseUrl,
    },
    generatedAt: new Date().toISOString(),
    latencyMs: Math.max(1, Date.now() - startedAt),
    dateRangePreset,
    dateField,
    rangeStartIso: minDateMs ? new Date(minDateMs).toISOString() : null,
    rangeEndIso: maxDateMs ? new Date(maxDateMs).toISOString() : null,
    rangeDays,
    rangeMonths: Math.round(rangeMonths * 10) / 10,
    selectedTechnicians,
    selectedRequesters,
    isComparisonMode: selectedTechnicians.length >= 2,
    totalAvailableInSdp,
    scannedCount: normalizedAll.length,
    inRangeAllCount: ticketMetricsAll.length,
    inRangeSelectedCount: ticketMetricsSelected.length,
    enrichedTicketsCount: ticketMetricsAll.length,
    truncated,
    ictStaffHeadcount,
    ictStaffSource,
    summary: {
      totalAllIncoming: ticketMetricsAll.length,
      selectedTechTotal: ticketMetricsSelected.length,
      selectedTechSharePct: pct(ticketMetricsSelected.length, ticketMetricsAll.length),
      perCapitaAllTickets:
        Math.round((ticketMetricsAll.length / Math.max(1, ictStaffHeadcount)) * 100) / 100,
      perCapitaSelectedTickets:
        Math.round((ticketMetricsSelected.length / Math.max(1, ictStaffHeadcount)) * 100) / 100,
      avgTicketsPerDay:
        Math.round((ticketMetricsAll.length / Math.max(1, rangeDays)) * 100) / 100,
      avgTicketsPerDaySelected:
        Math.round((ticketMetricsSelected.length / Math.max(1, rangeDays)) * 100) / 100,
      avgMonthlyClosedAll:
        Math.round((resolvedAll.length / Math.max(1, rangeMonths)) * 100) / 100,
      avgMonthlyClosedSelected:
        Math.round((resolvedSelected.length / Math.max(1, rangeMonths)) * 100) / 100,
      totalResolvedClosedAll: resolvedAll.length,
      totalResolvedClosedSelected: resolvedSelected.length,
      surveyRespondedAll: surveyedAll.length,
      surveyParticipationAllPct: pct(surveyedAll.length, ticketMetricsAll.length),
      surveyParticipationResolvedPct: pct(surveyedAll.length, resolvedAll.length),
      surveyRespondedSelected: surveyedSelected.length,
      surveySatisfiedSelectedCount: satSelected,
      surveySatisfiedSelectedPct: pct(satSelected, surveyedSelected.length),
      surveyDissatisfiedSelectedCount: dissatSelected,
      surveyDissatisfiedSelectedPct: pct(dissatSelected, surveyedSelected.length),
      avgResolutionMsAll: avgNums(
        ticketMetricsAll.map((t) => t.resolutionDurationMs).filter((v): v is number => v !== null)
      ),
      avgResolutionMsSelected: avgNums(
        ticketMetricsSelected
          .map((t) => t.resolutionDurationMs)
          .filter((v): v is number => v !== null)
      ),
      avgFirstResponseLatencyMsAll: avgNums(
        ticketMetricsAll
          .map((t) => t.firstResponseLatencyMs)
          .filter((v): v is number => v !== null)
      ),
      avgFirstResponseLatencyMsSelected: avgNums(
        ticketMetricsSelected
          .map((t) => t.firstResponseLatencyMs)
          .filter((v): v is number => v !== null)
      ),
      avgFirstStatusChangeLatencyMsAll: avgNums(
        ticketMetricsAll
          .map((t) => t.firstStatusChangeLatencyMs)
          .filter((v): v is number => v !== null)
      ),
      avgFirstStatusChangeLatencyMsSelected: avgNums(
        ticketMetricsSelected
          .map((t) => t.firstStatusChangeLatencyMs)
          .filter((v): v is number => v !== null)
      ),
      reopenedCountAll: ticketMetricsAll.filter((t) => t.isReopened).length,
      reopenedCountSelected: ticketMetricsSelected.filter((t) => t.isReopened).length,
      totalWorklogEntriesAll: ticketMetricsAll.reduce(
        (s, t) => s + t.worklogEntriesCount,
        0
      ),
      totalWorklogTimeMsAll: ticketMetricsAll.reduce((s, t) => s + t.worklogTimeMs, 0),
      worklogCoverageAllPct: pct(ticketsWithWlAll, ticketMetricsAll.length),
      taggedTicketsCount,
      taggedTicketsPct: pct(taggedTicketsCount, scopedForLists.length),
      distinctTagsCount: tagMetrics.length,
    },
    worklogLeaderByEntries: {
      leader: wlEntryLeader,
      runnerUp: wlEntryRunner,
      marginEntries: wlEntryLeader
        ? wlEntryLeader.totalWorklogEntries - (wlEntryRunner?.totalWorklogEntries || 0)
        : 0,
      marginDurationMs: wlEntryLeader
        ? Math.max(0, wlEntryLeader.totalWorklogTimeMs - (wlEntryRunner?.totalWorklogTimeMs || 0))
        : 0,
    },
    worklogLeaderByDuration: {
      leader: wlDurLeader,
      runnerUp: wlDurRunner,
      marginEntries: wlDurLeader
        ? Math.max(0, wlDurLeader.totalWorklogEntries - (wlDurRunner?.totalWorklogEntries || 0))
        : 0,
      marginDurationMs: wlDurLeader
        ? Math.max(0, wlDurLeader.totalWorklogTimeMs - (wlDurRunner?.totalWorklogTimeMs || 0))
        : 0,
    },
    dailySeries,
    hourlySeries,
    monthlySeries,
    technicianMetrics,
    selectedTechnicianMetrics,
    statusColumns,
    tagMetrics,
    topTimeConsumingTickets,
    reopenedTickets,
    ticketMetrics: scopedForLists.slice(0, 10000),
    capabilities: {
      worklogApiSupported: worklogApiSupported || detectedAnyWorklogApi,
      historyApiSupported: detectedAnyHistoryApi,
      surveyApiSupported,
      ...(surveyQueryReportIdUsed ? { surveyQueryReportIdUsed } : {}),
      ...(probeState.detectedQueryReports ? { detectedQueryReports: probeState.detectedQueryReports } : {}),
      surveySourceNote,
      surveySourceNoteFa,
    },
    warnings,
  };
}

/**
 * Lightweight Date-Range Facets Scanner for Report Step 1:
 * Scans tickets in the selected date window (sharing reportRawRequestsCache with fetchSdpTicketsReport
 * without running slow per-ticket worklog/history/survey enrichment) and returns all technicians
 * (including former/inactive technicians who handled tickets in that historical period),
 * requesters, statuses, priorities, and support groups present in that date range.
 */
export async function fetchSdpReportDateFacets(params: {
  connectorId: string;
  dateField?: 'created' | 'lastResponse';
  dateRangePreset?: ManageEngineSdpDateRangePreset;
  dateFrom?: string;
  dateTo?: string;
  clientRangeStartMs?: number | null;
  clientRangeEndMs?: number | null;
  maxScanTickets?: number;
  forceRefresh?: boolean;
}): Promise<SdpReportDateFacetsPayload> {
  const startedAt = Date.now();
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const dateRangePreset: ManageEngineSdpDateRangePreset = params.dateRangePreset || '30d';
  const dateField: 'created' | 'lastResponse' =
    params.dateField === 'lastResponse' ? 'lastResponse' : 'created';
  const { minDateMs, maxDateMs } = resolveReportDateWindow({
    dateRangePreset,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    clientRangeStartMs: params.clientRangeStartMs,
    clientRangeEndMs: params.clientRangeEndMs,
  });

  const isDateBounded =
    dateRangePreset !== 'all' && (minDateMs !== null || maxDateMs !== null);
  const rawScanNum = Number(params.maxScanTickets);
  const isUnlimitedScan =
    params.maxScanTickets === -1 ||
    String(params.maxScanTickets ?? '').trim().toLowerCase() === 'all' ||
    rawScanNum === -1 ||
    rawScanNum === 0;
  const maxScanTickets = isDateBounded
    ? 100_000
    : isUnlimitedScan
    ? 500_000
    : Math.min(
        100_000,
        Math.max(500, Number.isFinite(rawScanNum) && rawScanNum > 0 ? Math.round(rawScanNum) : 1000)
      );

  const OVERALL_DEADLINE_MS =
    isDateBounded || isUnlimitedScan || maxScanTickets > 5_000 ? 75_000 : 28_000;
  const deadlineAt = startedAt + OVERALL_DEADLINE_MS;

  const probeState = connectorReportProbeCache.get(connector.id) || {};
  const warnings: string[] = [];
  let rawRequests: any[] = [];
  let totalAvailableInSdp = 0;
  let truncated = false;

  const rawCacheKey = `${connector.id}::${dateField}::${dateRangePreset}::${minDateMs || 0}::${maxDateMs || 0}::${isDateBounded ? 'full' : maxScanTickets}`;
  const cachedRaw = !params.forceRefresh ? reportRawRequestsCache.get(rawCacheKey) : null;

  if (cachedRaw && cachedRaw.expiresAt > Date.now()) {
    rawRequests = cachedRaw.rawRequests;
    totalAvailableInSdp = cachedRaw.totalAvailableInSdp;
    truncated = cachedRaw.truncated;
    warnings.push(...cachedRaw.warnings);
  } else {
    const pageSize = 100;
    const maxPages = Math.ceil(maxScanTickets / pageSize);
    const seenIds = new Set<string>();
    type QueryMode = 'date_and' | 'date_between' | 'sorted' | 'minimal' | 'bare';

    const buildDateCriteria = (variant: 'date_and' | 'date_between'): any => {
      if (!isDateBounded || dateField !== 'created') return undefined;
      if (variant === 'date_between' && minDateMs !== null && maxDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'between',
          values: [String(minDateMs), String(maxDateMs)],
        };
      }
      if (minDateMs !== null && maxDateMs !== null) {
        return [
          {
            field: 'created_time',
            condition: 'greater_than',
            value: String(Math.max(0, minDateMs - 1)),
          },
          {
            field: 'created_time',
            condition: 'less_than',
            value: String(maxDateMs + 1),
            logical_operator: 'AND',
          },
        ];
      }
      if (minDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'greater_than',
          value: String(Math.max(0, minDateMs - 1)),
        };
      }
      if (maxDateMs !== null) {
        return {
          field: 'created_time',
          condition: 'less_than',
          value: String(maxDateMs + 1),
        };
      }
      return undefined;
    };

    const runRequestsPage = async (mode: QueryMode, startIndex: number, timeoutMs: number) => {
      let query: Record<string, string> | undefined;
      if (mode === 'date_and' || mode === 'date_between') {
        const searchCriteria = buildDateCriteria(mode);
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
          sort_field: 'created_time',
          sort_order: 'desc',
          ...(searchCriteria ? { search_criteria: searchCriteria } : {}),
        });
      } else if (mode === 'sorted') {
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
          sort_field: 'created_time',
          sort_order: 'desc',
        });
      } else if (mode === 'minimal') {
        query = buildSdpInputQuery({
          row_count: pageSize,
          start_index: startIndex,
        });
      }

      return invokeSdpApiPaced<any>(connector.id, {
        method: 'GET',
        relativePath: '/api/v3/requests',
        ...(query ? { query } : {}),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs,
      });
    };

    const shouldFallback = (resp: InvokeExternalApiResponse<any>): boolean => {
      if (!resp.ok) {
        return (
          resp.httpCode === 400 ||
          resp.httpCode === 404 ||
          resp.httpCode === 406 ||
          resp.httpCode === 412 ||
          resp.httpCode === 415
        );
      }
      const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
      return Boolean(errMsg && !/auth|token|unauthorized|permission/i.test(errMsg));
    };

    const candidateModes: QueryMode[] = [];
    if (isDateBounded && dateField === 'created' && probeState.dateCriteriaSupported !== 'unsupported') {
      if (probeState.dateCriteriaSupported === 'between' && minDateMs !== null && maxDateMs !== null) {
        candidateModes.push('date_between', 'date_and');
      } else {
        candidateModes.push('date_and');
        if (minDateMs !== null && maxDateMs !== null) {
          candidateModes.push('date_between');
        }
      }
    }
    candidateModes.push('sorted', 'minimal', 'bare');

    let activeQueryMode: QueryMode = candidateModes[0];
    let firstResp: InvokeExternalApiResponse<any> | null = null;
    try {
      for (const mode of candidateModes) {
        const resp = await runRequestsPage(mode, 1, mode.startsWith('date_') ? 11000 : 10000);
        firstResp = resp;
        activeQueryMode = mode;
        if (resp.ok && !extractSdpResponseError(resp.data, resp.httpCode, resp.rawText) && resp.data) {
          if (mode === 'date_and') probeState.dateCriteriaSupported = 'and_array';
          else if (mode === 'date_between') probeState.dateCriteriaSupported = 'between';
          break;
        }
        if (!shouldFallback(resp)) {
          break;
        }
        if (mode === 'date_between' || (mode === 'date_and' && (minDateMs === null || maxDateMs === null))) {
          probeState.dateCriteriaSupported = 'unsupported';
        }
      }
    } catch (err: any) {
      throw classifySdpConnectionError(err, connector.baseUrl);
    }

    const firstErr = firstResp
      ? extractSdpResponseError(firstResp.data, firstResp.httpCode, firstResp.rawText)
      : 'Empty response';
    if (!firstResp || !firstResp.ok || firstErr || !firstResp.data) {
      throw buildSdpResponseFailure(
        firstResp as InvokeExternalApiResponse<any>,
        connector.baseUrl,
        'Failed to load tickets for date-range filter options',
        'خطای دریافت تیکت‌ها برای بارگذاری کارشناسان و فیلترهای بازه زمانی',
        connector.authType
      );
    }

    const firstList: any[] = Array.isArray(firstResp.data.requests)
      ? firstResp.data.requests
      : firstResp.data.request
      ? [firstResp.data.request]
      : [];
    const firstInfo = firstResp.data.list_info || {};
    totalAvailableInSdp = Number(firstInfo.total_count ?? firstList.length) || firstList.length;

    let oldestCreatedOnLastPage: number | null = null;
    for (const r of firstList) {
      const rid = String(r?.id ?? r?.workorderid ?? '').trim();
      if (!rid || seenIds.has(rid)) continue;
      seenIds.add(rid);
      rawRequests.push(r);
      const cMs = parseSdpTimestamp(r?.created_time).ms;
      if (cMs && (oldestCreatedOnLastPage === null || cMs < oldestCreatedOnLastPage)) {
        oldestCreatedOnLastPage = cMs;
      }
    }

    let hasMore =
      activeQueryMode !== 'bare' &&
      (Boolean(firstInfo.has_more_rows) || (firstList.length >= pageSize && rawRequests.length < maxScanTickets));

    const isSortedDescByCreated =
      activeQueryMode === 'sorted' || activeQueryMode === 'date_and' || activeQueryMode === 'date_between';

    if (
      isSortedDescByCreated &&
      dateField === 'created' &&
      minDateMs !== null &&
      oldestCreatedOnLastPage !== null &&
      oldestCreatedOnLastPage < minDateMs - 86_400_000
    ) {
      hasMore = false;
    }

    const SCAN_STOP_AT = startedAt + (isDateBounded || isUnlimitedScan || maxScanTickets > 5_000 ? 64_000 : 20_000);
    const PAGE_BATCH = isUnlimitedScan || maxScanTickets >= 5_000 ? 3 : 2;
    let nextPage = 2;

    while (nextPage <= maxPages && hasMore && rawRequests.length < maxScanTickets) {
      if (Date.now() > SCAN_STOP_AT || deadlineAt - Date.now() < 4000) {
        warnings.push(
          `Scanned ${rawRequests.length} tickets within filter-loading budget (paused at page ${nextPage}).`
        );
        truncated = true;
        break;
      }

      const batchPages: number[] = [];
      for (let b = 0; b < PAGE_BATCH && nextPage <= maxPages; b++, nextPage++) {
        batchPages.push(nextPage);
      }

      const batchResults = await Promise.all(
        batchPages.map(async (pg) => {
          const startIndex = (pg - 1) * pageSize + 1;
          try {
            const pResp = await runRequestsPage(activeQueryMode, startIndex, 7500);
            return { pg, pResp };
          } catch {
            return { pg, pResp: null };
          }
        })
      );

      let batchStopped = false;
      for (const { pResp } of batchResults) {
        if (!pResp || !pResp.ok || !Array.isArray(pResp.data?.requests)) {
          hasMore = false;
          batchStopped = true;
          break;
        }
        const rows = pResp.data.requests;
        let added = 0;
        let pageOldestCreated: number | null = null;
        for (const r of rows) {
          const rid = String(r?.id ?? r?.workorderid ?? '').trim();
          if (!rid || seenIds.has(rid)) continue;
          seenIds.add(rid);
          rawRequests.push(r);
          added++;
          const cMs = parseSdpTimestamp(r?.created_time).ms;
          if (cMs && (pageOldestCreated === null || cMs < pageOldestCreated)) {
            pageOldestCreated = cMs;
          }
          if (rawRequests.length >= maxScanTickets) break;
        }
        const pInfo = pResp.data.list_info || {};
        const pageHasMore = added > 0 && (Boolean(pInfo.has_more_rows) || rows.length >= pageSize);
        if (!pageHasMore) {
          hasMore = false;
          batchStopped = true;
          break;
        }
        if (
          isSortedDescByCreated &&
          dateField === 'created' &&
          minDateMs !== null &&
          pageOldestCreated !== null &&
          pageOldestCreated < minDateMs - 86_400_000
        ) {
          hasMore = false;
          batchStopped = true;
          break;
        }
      }
      if (batchStopped) break;
    }

    if (totalAvailableInSdp > rawRequests.length && hasMore) {
      truncated = true;
    }

    reportRawRequestsCache.set(rawCacheKey, {
      expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
      rawRequests,
      totalAvailableInSdp,
      truncated,
      warnings: [...warnings],
    });
  }

  // Fetch active technician catalog purely to annotate metadata (email/department/supportGroups)
  // and mark historical technicians who are no longer active in SDP as `isFormerOrInactive: true`.
  const [catalogs, techDirectoryEntries] = await Promise.all([
    fetchSdpCatalogsCached(connector.id, Math.min(deadlineAt, Date.now() + 4500)).catch(() => ({
      techs: [] as any[],
      statuses: [] as any[],
      priorities: [] as any[],
      groups: [] as any[],
    })),
    Date.now() < deadlineAt - 1500
      ? fetchSdpTechnicianDirectory({ connectorId: connector.id, forceRefresh: false }).catch(
          () => [] as SdpTechnicianDirectoryEntry[]
        )
      : Promise.resolve([] as SdpTechnicianDirectoryEntry[]),
  ]);

  const activeTechNormSet = new Set<string>();
  const activeTechIdSet = new Set<string>();
  const techMetaByNorm = new Map<
    string,
    { id: string; email?: string; department?: string; supportGroups?: string[] }
  >();

  const registerActiveTech = (
    tId: string,
    tName: string,
    tEmail?: string,
    tDept?: string,
    supportGroups?: string[]
  ) => {
    const cleanName = String(tName || '').trim();
    if (!cleanName || /^(unassigned|none|-|null)$/i.test(cleanName)) return;
    const norm = normalizeTechIdentityKey(cleanName);
    if (!norm) return;
    activeTechNormSet.add(norm);
    if (tId && tId !== cleanName) activeTechIdSet.add(String(tId));
    const prev = techMetaByNorm.get(norm);
    const mergedGroups = Array.from(
      new Set([...(prev?.supportGroups || []), ...(supportGroups || [])].filter((g) => g && g !== '-'))
    );
    techMetaByNorm.set(norm, {
      id: (prev?.id && prev.id !== cleanName ? prev.id : tId) || cleanName,
      email: prev?.email || tEmail || undefined,
      department: prev?.department || tDept || undefined,
      supportGroups: mergedGroups.length > 0 ? mergedGroups : undefined,
    });
  };

  for (const td of techDirectoryEntries) {
    registerActiveTech(td.id, td.name, td.email, td.department, td.supportGroups);
  }
  for (const rt of catalogs.techs || []) {
    const tName = String(rt?.name || '').trim();
    const tId = String(rt?.id || tName).trim();
    const tEmail = String(rt?.email_id || '').trim();
    const { department, supportGroups } = extractTechnicianDepartmentAndGroups(rt);
    registerActiveTech(tId, tName, tEmail, department, supportGroups);
  }

  const techAgg = new Map<
    string,
    {
      id: string;
      name: string;
      email?: string;
      department?: string;
      supportGroups: Set<string>;
      count: number;
      isFormerOrInactive: boolean;
    }
  >();
  const requesterAgg = new Map<
    string,
    { value: string; label: string; subLabel?: string; count: number }
  >();
  const statusAgg = new Map<string, number>();
  const priorityAgg = new Map<string, number>();
  const groupAgg = new Map<string, number>();

  let inRangeCount = 0;
  let unassignedCount = 0;
  let observedMinMs: number | null = minDateMs;
  let observedMaxMs: number | null = maxDateMs;

  for (const r of rawRequests) {
    const tk = normalizeSdpTicket(r);
    if (!tk.id) continue;

    if (minDateMs !== null || maxDateMs !== null) {
      const targetMs = dateField === 'lastResponse' ? tk.lastResponseAtMs : tk.createdAtMs;
      if (!targetMs) continue;
      if (minDateMs !== null && targetMs < minDateMs) continue;
      if (maxDateMs !== null && targetMs > maxDateMs) continue;
    }

    inRangeCount++;
    if (tk.createdAtMs) {
      if (observedMinMs === null || tk.createdAtMs < observedMinMs) observedMinMs = tk.createdAtMs;
      if (observedMaxMs === null || tk.createdAtMs > observedMaxMs) observedMaxMs = tk.createdAtMs;
    }

    // Technician facet (includes historical / former / deactivated technicians!)
    if (tk.technician.isUnassigned || !tk.technician.name || tk.technician.name === '-') {
      unassignedCount++;
    } else {
      const techName = tk.technician.name.trim();
      const norm = normalizeTechIdentityKey(techName);
      if (norm) {
        const meta = techMetaByNorm.get(norm);
        const techId =
          tk.technician.id && tk.technician.id !== '__unassigned__'
            ? tk.technician.id
            : meta?.id || techName;
        const isActive =
          activeTechNormSet.size === 0 ||
          activeTechNormSet.has(norm) ||
          (techId && activeTechIdSet.has(techId));
        const existing = techAgg.get(norm);
        if (existing) {
          existing.count++;
          if (existing.id === existing.name && techId && techId !== techName) {
            existing.id = techId;
          }
          if (!existing.email && (tk.technician.email || meta?.email)) {
            existing.email = tk.technician.email || meta?.email;
          }
          if (tk.group.name && tk.group.name !== '-') {
            existing.supportGroups.add(tk.group.name);
          }
        } else {
          const sgSet = new Set<string>(meta?.supportGroups || []);
          if (tk.group.name && tk.group.name !== '-') sgSet.add(tk.group.name);
          techAgg.set(norm, {
            id: techId,
            name: techName,
            email: tk.technician.email || meta?.email,
            department: meta?.department,
            supportGroups: sgSet,
            count: 1,
            isFormerOrInactive: !isActive,
          });
        }
      }
    }

    // Requester facet
    const reqName = String(tk.requester?.name || '').trim();
    if (reqName && reqName !== '-') {
      const rKey = reqName.toLowerCase();
      const prevReq = requesterAgg.get(rKey);
      if (prevReq) {
        prevReq.count++;
        if (!prevReq.subLabel && (tk.requester.department || tk.requester.email)) {
          prevReq.subLabel = tk.requester.department || tk.requester.email;
        }
      } else {
        requesterAgg.set(rKey, {
          value: reqName,
          label: reqName,
          subLabel: tk.requester.department || tk.requester.email || undefined,
          count: 1,
        });
      }
    }

    // Status, Priority, Group facets
    if (tk.status?.name && tk.status.name !== '-') {
      statusAgg.set(tk.status.name, (statusAgg.get(tk.status.name) || 0) + 1);
    }
    if (tk.priority?.name && tk.priority.name !== '-') {
      priorityAgg.set(tk.priority.name, (priorityAgg.get(tk.priority.name) || 0) + 1);
    }
    if (tk.group?.name && tk.group.name !== '-') {
      groupAgg.set(tk.group.name, (groupAgg.get(tk.group.name) || 0) + 1);
    }
  }

  const technicians: SdpNamedOption[] = Array.from(techAgg.values())
    .map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      department: t.department,
      supportGroups: t.supportGroups.size > 0 ? Array.from(t.supportGroups) : undefined,
      count: t.count,
      isFormerOrInactive: t.isFormerOrInactive,
    }))
    .sort((a, b) => (b.count || 0) - (a.count || 0) || a.name.localeCompare(b.name));

  const requesters: SdpReportDateFacetOption[] = Array.from(requesterAgg.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label)
  );
  const statuses: SdpReportDateFacetOption[] = Array.from(statusAgg.entries())
    .map(([name, count]) => ({ value: name, label: name, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const priorities: SdpReportDateFacetOption[] = Array.from(priorityAgg.entries())
    .map(([name, count]) => ({ value: name, label: name, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const groups: SdpReportDateFacetOption[] = Array.from(groupAgg.entries())
    .map(([name, count]) => ({ value: name, label: name, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    connectorId: connector.id,
    dateField,
    dateRangePreset,
    rangeStartIso: observedMinMs ? new Date(observedMinMs).toISOString() : null,
    rangeEndIso: observedMaxMs ? new Date(observedMaxMs).toISOString() : null,
    scannedCount: rawRequests.length,
    inRangeCount,
    unassignedCount,
    truncated,
    latencyMs: Date.now() - startedAt,
    technicians,
    requesters,
    statuses,
    priorities,
    groups,
    warnings,
  };
}

// ============================================================================
// HOME DASHBOARD COMPETITIVE SDP TELEMETRY & AGGREGATION BUILDERS
// ============================================================================

export type SdpCompetitiveEnrichLevel = 'none' | 'timing' | 'reopen';

export interface SdpCompetitiveTicketRecord {
  id: string;
  displayId: string;
  subject: string;
  statusName: string;
  statusBucket: SdpStatusBucket;
  statusColor?: string;
  isClosed: boolean;
  technicianId: string;
  technicianName: string;
  technicianEmail: string;
  isUnassigned: boolean;
  isOverdue: boolean;
  isFirstResponseOverdue: boolean;
  hasUnrepliedResponse: boolean;
  createdAt: string | null;
  createdAtMs: number | null;
  dueByAtMs: number | null;
  resolvedAt: string | null;
  resolvedAtMs: number | null;
  firstResponseAtMs: number | null;
  lastUpdatedAtMs: number | null;
  reopenedAtMs: number | null;
  isReopened: boolean;
  reopenedCount: number;
}

export interface SdpCompetitiveDataset {
  connector: { id: string; name: string; baseUrl: string };
  totalAvailableInSdp: number;
  scannedCount: number;
  truncated: boolean;
  tickets: SdpCompetitiveTicketRecord[];
  catalogTechs: Array<{ id: string; name: string; email: string }>;
  catalogStatuses: Array<{ id: string; name: string; color?: string; isClosed: boolean }>;
  warnings: string[];
}

const competitiveDatasetCache = new Map<
  string,
  { expiresAt: number; dataset: SdpCompetitiveDataset }
>();
const competitiveDatasetInFlight = new Map<string, Promise<SdpCompetitiveDataset>>();
const COMPETITIVE_DATASET_TTL_MS = 25_000;

export function resolveSdpCompetitiveWindow(
  preset: ManageEngineSdpDateRangePreset | string | undefined
): {
  preset: ManageEngineSdpDateRangePreset;
  minDateMs: number | null;
  maxDateMs: number | null;
} {
  const validPresets = new Set<ManageEngineSdpDateRangePreset>([
    'all',
    'today',
    'yesterday',
    '7d',
    '14d',
    '30d',
    '60d',
    '90d',
    '180d',
    '270d',
    '1y',
    '2y',
  ]);
  const cleanPreset: ManageEngineSdpDateRangePreset = validPresets.has(
    preset as ManageEngineSdpDateRangePreset
  )
    ? (preset as ManageEngineSdpDateRangePreset)
    : 'all';
  const { minDateMs, maxDateMs } = resolveReportDateWindow({ dateRangePreset: cleanPreset });
  return { preset: cleanPreset, minDateMs, maxDateMs };
}

export async function fetchSdpCompetitiveDataset(params: {
  connectorId: string;
  minDateMs: number | null;
  maxDateMs: number | null;
  enrichLevel: SdpCompetitiveEnrichLevel;
  targetPerTechCloseCount?: number;
  forceRefresh?: boolean;
}): Promise<SdpCompetitiveDataset> {
  const connectors = await listAvailableSdpConnectors();
  const connector = connectors.find(
    (c) => c.id === params.connectorId || c.slug === params.connectorId
  );
  if (!connector) {
    throw new SdpApiServiceError(
      'Selected ManageEngine ServiceDesk Plus API connector was not found or is disabled.',
      404,
      'کانکتور انتخاب‌شده ManageEngine ServiceDesk Plus یافت نشد یا غیرفعال است.'
    );
  }

  const levelRank: Record<SdpCompetitiveEnrichLevel, number> = {
    none: 0,
    timing: 1,
    reopen: 2,
  };
  const cacheBucket = `${connector.id}::${params.minDateMs ?? 0}`;
  if (!params.forceRefresh) {
    for (const [key, cached] of competitiveDatasetCache.entries()) {
      if (cached.expiresAt <= Date.now()) {
        competitiveDatasetCache.delete(key);
        continue;
      }
      if (!key.startsWith(`${cacheBucket}::`)) continue;
      const cachedLevel = key.split('::')[2] as SdpCompetitiveEnrichLevel;
      if (levelRank[cachedLevel] >= levelRank[params.enrichLevel]) {
        return cached.dataset;
      }
    }
  }

  const inFlightKey = `${cacheBucket}::${params.enrichLevel}::${params.targetPerTechCloseCount ?? 30}::${Boolean(
    params.forceRefresh
  )}`;
  const existingInFlight = competitiveDatasetInFlight.get(inFlightKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runPromise = (async (): Promise<SdpCompetitiveDataset> => {
    const startedAt = Date.now();
    const warnings: string[] = [];
    const rawRequests: any[] = [];
    const seenIds = new Set<string>();
    let totalAvailableInSdp = 0;
    let truncated = false;

    const isDateBounded = params.minDateMs !== null;
    const minScanForAll = 500;
    const maxScanTickets = isDateBounded ? 2500 : 1000;
    const pageSize = 100;
    const maxPages = Math.ceil(maxScanTickets / pageSize);
    const OVERALL_DEADLINE_MS = params.enrichLevel === 'none' ? 18_000 : 33_000;
    const deadlineAt = startedAt + OVERALL_DEADLINE_MS;

    type ScanMode = 'updated_desc' | 'created_desc' | 'minimal' | 'bare';
    const runRequestsPage = async (mode: ScanMode, startIndex: number, timeoutMs: number) => {
      const query =
        mode === 'updated_desc'
          ? buildSdpInputQuery({
              row_count: pageSize,
              start_index: startIndex,
              sort_field: 'last_updated_time',
              sort_order: 'desc',
            })
          : mode === 'created_desc'
          ? buildSdpInputQuery({
              row_count: pageSize,
              start_index: startIndex,
              sort_field: 'created_time',
              sort_order: 'desc',
            })
          : mode === 'minimal'
          ? buildSdpInputQuery({
              row_count: pageSize,
              start_index: startIndex,
            })
          : undefined;

      return invokeSdpApiPaced<any>(connector.id, {
        method: 'GET',
        relativePath: '/api/v3/requests',
        ...(query ? { query } : {}),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs,
      });
    };

    const shouldFallback = (resp: InvokeExternalApiResponse<any>): boolean => {
      if (!resp.ok) {
        return [400, 404, 406, 412, 415].includes(resp.httpCode);
      }
      const errMsg = extractSdpResponseError(resp.data, resp.httpCode, resp.rawText);
      return Boolean(errMsg && !/auth|token|unauthorized|permission/i.test(errMsg));
    };

    let activeMode: ScanMode = 'updated_desc';
    let firstResp: InvokeExternalApiResponse<any> | null = null;
    try {
      for (const mode of ['updated_desc', 'created_desc', 'minimal', 'bare'] as ScanMode[]) {
        const resp = await runRequestsPage(mode, 1, 9500);
        firstResp = resp;
        activeMode = mode;
        if (resp.ok && !extractSdpResponseError(resp.data, resp.httpCode, resp.rawText) && resp.data) {
          break;
        }
        if (!shouldFallback(resp)) break;
      }
    } catch (err: any) {
      throw classifySdpConnectionError(err, connector.baseUrl);
    }

    const firstErr = firstResp
      ? extractSdpResponseError(firstResp.data, firstResp.httpCode, firstResp.rawText)
      : 'Empty response';
    if (!firstResp || !firstResp.ok || firstErr || !firstResp.data) {
      throw buildSdpResponseFailure(
        firstResp as InvokeExternalApiResponse<any>,
        connector.baseUrl,
        'Failed to load ServiceDesk Plus tickets for dashboard widget',
        'خطای دریافت تیکت‌های ServiceDesk Plus برای ویجت داشبورد',
        connector.authType
      );
    }

    const firstRows: any[] = Array.isArray(firstResp.data.requests)
      ? firstResp.data.requests
      : firstResp.data.request
      ? [firstResp.data.request]
      : [];
    const firstInfo = firstResp.data.list_info || {};
    totalAvailableInSdp = Number(firstInfo.total_count ?? firstRows.length) || firstRows.length;

    const extractRowLastTouchMs = (r: any): number | null => {
      const upd = parseSdpTimestamp(
        r?.last_updated_time ?? r?.responded_time ?? r?.resolved_time ?? r?.created_time
      ).ms;
      return upd;
    };

    let pageNewestTouch: number | null = null;
    for (const r of firstRows) {
      const rid = String(r?.id ?? r?.workorderid ?? '').trim();
      if (!rid || seenIds.has(rid)) continue;
      seenIds.add(rid);
      rawRequests.push(r);
      const touch = extractRowLastTouchMs(r);
      if (touch && (pageNewestTouch === null || touch > pageNewestTouch)) {
        pageNewestTouch = touch;
      }
    }

    let hasMore =
      activeMode !== 'bare' &&
      (Boolean(firstInfo.has_more_rows) ||
        (firstRows.length >= pageSize && rawRequests.length < maxScanTickets));

    if (
      activeMode === 'updated_desc' &&
      isDateBounded &&
      params.minDateMs !== null &&
      rawRequests.length >= minScanForAll &&
      pageNewestTouch !== null &&
      pageNewestTouch < params.minDateMs - 86_400_000
    ) {
      hasMore = false;
    }

    const SCAN_STOP_AT = startedAt + (params.enrichLevel === 'none' ? 12_500 : 14_000);
    const PAGE_BATCH = 4;
    let nextPage = 2;

    while (nextPage <= maxPages && hasMore && rawRequests.length < maxScanTickets) {
      if (Date.now() > SCAN_STOP_AT || Date.now() > deadlineAt - 8000) {
        truncated = true;
        break;
      }

      const batchPages: number[] = [];
      for (let b = 0; b < PAGE_BATCH && nextPage <= maxPages; b++, nextPage++) {
        batchPages.push(nextPage);
      }

      const fetchPageWithRetry = async (pg: number) => {
        const startIndex = (pg - 1) * pageSize + 1;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const pResp = await runRequestsPage(activeMode, startIndex, 9000);
            if (pResp && pResp.ok && Array.isArray(pResp.data?.requests)) {
              return { pg, pResp };
            }
          } catch {
            // Retry once on transient timeout/socket error
          }
          if (Date.now() > SCAN_STOP_AT) break;
        }
        return { pg, pResp: null as InvokeExternalApiResponse<any> | null };
      };

      const batchResults = await Promise.all(batchPages.map((pg) => fetchPageWithRetry(pg)));

      let batchStopped = false;
      for (const { pResp } of batchResults) {
        if (!pResp || !pResp.ok || !Array.isArray(pResp.data?.requests)) {
          hasMore = false;
          batchStopped = true;
          truncated = true;
          continue;
        }
        const rows = pResp.data.requests;
        let added = 0;
        let batchPageNewestTouch: number | null = null;
        for (const r of rows) {
          const rid = String(r?.id ?? r?.workorderid ?? '').trim();
          if (!rid || seenIds.has(rid)) continue;
          seenIds.add(rid);
          rawRequests.push(r);
          added++;
          const touch = extractRowLastTouchMs(r);
          if (touch && (batchPageNewestTouch === null || touch > batchPageNewestTouch)) {
            batchPageNewestTouch = touch;
          }
          if (rawRequests.length >= maxScanTickets) break;
        }
        const pInfo = pResp.data.list_info || {};
        const pageHasMore = added > 0 && (Boolean(pInfo.has_more_rows) || rows.length >= pageSize);
        if (!pageHasMore) {
          hasMore = false;
          batchStopped = true;
          break;
        }
        if (
          activeMode === 'updated_desc' &&
          isDateBounded &&
          params.minDateMs !== null &&
          rawRequests.length >= minScanForAll &&
          batchPageNewestTouch !== null &&
          batchPageNewestTouch < params.minDateMs - 86_400_000
        ) {
          hasMore = false;
          batchStopped = true;
          break;
        }
      }
      if (batchStopped) break;
    }

    if (totalAvailableInSdp > rawRequests.length && hasMore) {
      truncated = true;
    }

  const catalogs = await fetchSdpCatalogsCached(
    connector.id,
    Math.min(deadlineAt, Date.now() + 4500)
  );
  const catalogTechs: Array<{ id: string; name: string; email: string }> = [];
  for (const rt of catalogs.techs || []) {
    const tName = String(rt?.name || '').trim();
    const tId = String(rt?.id || tName).trim();
    const tEmail = String(rt?.email_id || '').trim();
    if (!tName || /^(unassigned|none|-|null)$/i.test(tName)) continue;
    catalogTechs.push({ id: tId, name: tName, email: tEmail });
  }

  const catalogStatuses: Array<{ id: string; name: string; color?: string; isClosed: boolean }> = [];
  const seenCatalogStatus = new Set<string>();
  for (const st of catalogs.statuses || []) {
    const sName = String(st?.name || '').trim();
    if (!sName) continue;
    const key = sName.toLowerCase();
    if (seenCatalogStatus.has(key)) continue;
    seenCatalogStatus.add(key);
    const stopTimer = Boolean(st?.stop_timer);
    const bucket = classifyStatusBucket(sName, stopTimer);
    catalogStatuses.push({
      id: String(st?.id || sName),
      name: sName,
      color: typeof st?.color === 'string' && st.color.trim() ? st.color.trim() : undefined,
      isClosed: bucket === 'resolved' || bucket === 'closed',
    });
  }

  const probeState = connectorReportProbeCache.get(connector.id) || {};
  const reopenMap = new Map<string, { isReopened: boolean; count: number; reopenedAtMs: number | null }>();
  const resolvedMap = new Map<string, number>();
  const firstRespMap = new Map<string, number>();

  const rawById = new Map<string, any>();
  const normalizedItems: SdpTicketItem[] = [];
  rawRequests.sort((a, b) => {
    const tA = extractRowLastTouchMs(a) ?? 0;
    const tB = extractRowLastTouchMs(b) ?? 0;
    if (tB !== tA) return tB - tA;
    return String(b?.id ?? b?.workorderid ?? '').localeCompare(String(a?.id ?? a?.workorderid ?? ''));
  });
  const nowCheckMs = Date.now();
  const ticketCacheFreshness = new Map<string, { fresh: boolean; hasHistory: boolean }>();

  for (const r of rawRequests) {
    const item = normalizeSdpTicket(r);
    if (!item.id) continue;
    rawById.set(item.id, r);
    normalizedItems.push(item);

    const resolvedTs = parseSdpTimestamp(
      r?.resolved_time ?? r?.completed_time ?? r?.closed_time ?? r?.resolution?.submitted_on
    ).ms;
    if (resolvedTs) resolvedMap.set(item.id, resolvedTs);

    const respondedTs = parseSdpTimestamp(
      r?.responded_time ?? r?.first_response_time ?? r?.responded_date
    ).ms;
    if (respondedTs) firstRespMap.set(item.id, respondedTs);

    const reopenTs = parseSdpTimestamp(r?.reopened_time).ms;
    const inlineReopenCount = Number(r?.reopen_count || 0) || 0;
    const inlineReopened =
      r?.is_reopened === true ||
      String(r?.is_reopened || '').toLowerCase() === 'true' ||
      r?.reopened === true ||
      inlineReopenCount > 0 ||
      Boolean(r?.reopened_time) ||
      Boolean(r?.reopened_by) ||
      /(reopen|بازگشایی)/i.test(item.status.name);

    const sourceTouchMs = item.lastUpdatedAtMs ?? item.createdAtMs ?? 0;
    const cached = reportTicketEnrichCache.get(`${connector.id}::${item.id}`);
    const canReuseCached = Boolean(
      cached &&
        cached.expiresAt > nowCheckMs &&
        (!params.forceRefresh || (cached.sourceUpdatedAtMs ?? -1) === sourceTouchMs)
    );
    ticketCacheFreshness.set(item.id, {
      fresh: canReuseCached,
      hasHistory: Boolean(cached?.hasHistoryApiData),
    });

    if (canReuseCached && cached) {
      if (cached.resolvedAtMs && !resolvedMap.has(item.id)) {
        resolvedMap.set(item.id, cached.resolvedAtMs);
      }
      if (cached.firstResponseAtMs && !firstRespMap.has(item.id)) {
        firstRespMap.set(item.id, cached.firstResponseAtMs);
      }
      if (cached.isReopened || inlineReopened) {
        reopenMap.set(item.id, {
          isReopened: true,
          count: Math.max(1, inlineReopenCount, cached.reopenedCount || 0),
          reopenedAtMs: reopenTs ?? cached.reopenedAtMs ?? item.lastUpdatedAtMs ?? item.createdAtMs,
        });
      }
    } else if (inlineReopened) {
      reopenMap.set(item.id, {
        isReopened: true,
        count: Math.max(1, inlineReopenCount),
        reopenedAtMs: reopenTs ?? item.lastUpdatedAtMs ?? item.createdAtMs,
      });
    }
  }

  // Server-side reopen probe if reopen-level metrics are requested
  if (
    params.enrichLevel === 'reopen' &&
    probeState.reopenCriteriaSupported !== false &&
    Date.now() < deadlineAt - 5000
  ) {
    try {
      const rResp = await invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: '/api/v3/requests',
        query: buildSdpInputQuery({
          row_count: 100,
          start_index: 1,
          sort_field: 'last_updated_time',
          sort_order: 'desc',
          search_criteria: { field: 'is_reopened', condition: 'is', value: 'true' },
        }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: Math.min(4000, Math.max(1500, deadlineAt - Date.now() - 3500)),
      });
      const rErr = extractSdpResponseError(rResp?.data, rResp?.httpCode || 0, rResp?.rawText);
      if (!rResp?.ok || rErr || !Array.isArray(rResp?.data?.requests)) {
        if (rResp && ([400, 404, 406].includes(rResp.httpCode) || rErr)) {
          probeState.reopenCriteriaSupported = false;
        }
      } else {
        const rRows: any[] = rResp.data.requests;
        const anyExplicitFalse = rRows.some(
          (r) => r?.is_reopened === false || String(r?.is_reopened || '').toLowerCase() === 'false'
        );
        const allExplicitTrue =
          rRows.length > 0 &&
          rRows.every(
            (r) =>
              r?.is_reopened === true ||
              String(r?.is_reopened || '').toLowerCase() === 'true' ||
              Number(r?.reopen_count || 0) > 0
          );
        const strictSubset =
          rRows.length === 0 ||
          (rawRequests.length > 1 && rRows.length < rawRequests.length && rRows.length < totalAvailableInSdp);
        if (anyExplicitFalse || (!allExplicitTrue && !strictSubset)) {
          probeState.reopenCriteriaSupported = false;
        } else {
          probeState.reopenCriteriaSupported = true;
          for (const r of rRows) {
            const rid = String(r?.id ?? r?.workorderid ?? '').trim();
            if (!rid) continue;
            const prev = reopenMap.get(rid);
            const rTs =
              parseSdpTimestamp(r?.reopened_time ?? r?.last_updated_time ?? r?.created_time).ms;
            reopenMap.set(rid, {
              isReopened: true,
              count: Math.max(prev?.count || 0, Number(r?.reopen_count || 0) || 1),
              reopenedAtMs: prev?.reopenedAtMs ?? rTs,
            });
          }
        }
      }
    } catch {
      // Non-fatal fallback to per-ticket history
    }
  }

    // Selective Two-Phase Deterministic Enrichment:
    // Phase 1: Closed-ticket resolution timing FIRST (fair round-robin across technicians, no /history overhead)
    // Phase 2: Open-ticket first-response & reopen history within remaining budget
    if (params.enrichLevel !== 'none' && Date.now() < deadlineAt - 1800) {
      const ENRICH_END = deadlineAt - 900;
      const compareNumIdDesc = (aId: string, bId: string): number => {
        const na = Number(aId);
        const nb = Number(bId);
        if (Number.isFinite(na) && Number.isFinite(nb) && nb !== na) return nb - na;
        return bId.localeCompare(aId);
      };

      const unenrichedClosed = normalizedItems
        .filter((tk) => {
          if (!tk.status.isClosed || resolvedMap.has(tk.id)) return false;
          if (params.minDateMs !== null) {
            const touch = tk.lastUpdatedAtMs || tk.createdAtMs || 0;
            if (touch < params.minDateMs - 86_400_000) return false;
          }
          return !ticketCacheFreshness.get(tk.id)?.fresh;
        })
        .sort((a, b) => {
          const tA = a.lastUpdatedAtMs || a.createdAtMs || 0;
          const tB = b.lastUpdatedAtMs || b.createdAtMs || 0;
          if (tB !== tA) return tB - tA;
          return compareNumIdDesc(a.id, b.id);
        });

      // Interleave closed tickets round-robin across technicians so every technician's newest N are covered on Refresh #1
      const targetPerTech = Math.min(80, Math.max(30, params.targetPerTechCloseCount ?? 30));
      const closedByTech = new Map<string, SdpTicketItem[]>();
      for (const tk of unenrichedClosed) {
        const techKey = tk.technician.isUnassigned
          ? '__unassigned__'
          : normalizeTechIdentityKey(tk.technician.name) || tk.technician.id;
        const bucket = closedByTech.get(techKey);
        if (bucket) bucket.push(tk);
        else closedByTech.set(techKey, [tk]);
      }

      const techBuckets = Array.from(closedByTech.values());
      const phase1Ordered: SdpTicketItem[] = [];
      const phase1Seen = new Set<string>();
      for (let round = 0; round < targetPerTech; round++) {
        let addedInRound = false;
        for (const bucket of techBuckets) {
          if (round < bucket.length) {
            const tk = bucket[round];
            if (!phase1Seen.has(tk.id)) {
              phase1Seen.add(tk.id);
              phase1Ordered.push(tk);
              addedInRound = true;
            }
          }
        }
        if (!addedInRound || phase1Ordered.length >= 320) break;
      }
      if (phase1Ordered.length < 320) {
        for (const tk of unenrichedClosed) {
          if (!phase1Seen.has(tk.id)) {
            phase1Seen.add(tk.id);
            phase1Ordered.push(tk);
            if (phase1Ordered.length >= 320) break;
          }
        }
      }

      const saveEnrichRecord = (tk: SdpTicketItem, gotHistoryOk: boolean) => {
        const prevCached = reportTicketEnrichCache.get(`${connector.id}::${tk.id}`);
        const reInfo = reopenMap.get(tk.id);
        reportTicketEnrichCache.set(`${connector.id}::${tk.id}`, {
          expiresAt: Date.now() + 30 * 60_000,
          sourceUpdatedAtMs: tk.lastUpdatedAtMs ?? tk.createdAtMs ?? 0,
          resolvedAtMs: resolvedMap.get(tk.id) ?? prevCached?.resolvedAtMs ?? null,
          firstResponseAtMs: firstRespMap.get(tk.id) ?? prevCached?.firstResponseAtMs ?? null,
          firstStatusChangeAtMs: prevCached?.firstStatusChangeAtMs ?? null,
          timeElapsedMs: prevCached?.timeElapsedMs ?? null,
          worklogEntriesCount: prevCached?.worklogEntriesCount ?? 0,
          worklogTimeMs: prevCached?.worklogTimeMs ?? 0,
          worklogsByTech: prevCached?.worklogsByTech ?? [],
          isReopened: Boolean(reInfo?.isReopened || prevCached?.isReopened),
          reopenedCount: Math.max(reInfo?.count || 0, prevCached?.reopenedCount || 0),
          reopenedAtMs: reInfo?.reopenedAtMs ?? prevCached?.reopenedAtMs ?? null,
          surveySentiment: prevCached?.surveySentiment ?? 'none',
          surveyRating: prevCached?.surveyRating ?? null,
          surveyRatingMax: prevCached?.surveyRatingMax ?? null,
          surveyRatingLabel: prevCached?.surveyRatingLabel ?? '',
          surveySubmittedAtMs: prevCached?.surveySubmittedAtMs ?? null,
          tags: prevCached?.tags ?? [],
          hasWorklogApiData: prevCached?.hasWorklogApiData ?? false,
          hasHistoryApiData: Boolean(gotHistoryOk || prevCached?.hasHistoryApiData),
          hasSurveyApiData: prevCached?.hasSurveyApiData ?? false,
          hasTagsApiData: prevCached?.hasTagsApiData ?? false,
        });
      };

      const fetchDetailForTicket = async (tk: SdpTicketItem): Promise<boolean> => {
        const encodedId = encodeURIComponent(tk.id);
        const detResp = await invokeExternalApiConnector<any>(connector.id, {
          method: 'GET',
          relativePath: `/api/v3/requests/${encodedId}`,
          headers: { Accept: SDP_ACCEPT_HEADER },
          timeoutMs: Math.min(3200, Math.max(1200, ENRICH_END - Date.now())),
        }).catch(() => null);
        const rawDet = detResp?.ok ? detResp.data?.request : null;
        if (!rawDet) return false;

        const rMs = parseSdpTimestamp(
          rawDet?.resolved_time ??
            rawDet?.completed_time ??
            rawDet?.closed_time ??
            rawDet?.resolution?.submitted_on
        ).ms;
        if (rMs) resolvedMap.set(tk.id, rMs);
        const frMs = parseSdpTimestamp(
          rawDet?.responded_time ?? rawDet?.first_response_time ?? rawDet?.responded_date
        ).ms;
        if (frMs) firstRespMap.set(tk.id, frMs);
        const reTs = parseSdpTimestamp(rawDet?.reopened_time).ms;
        const reCnt = Number(rawDet?.reopen_count || 0) || 0;
        if (
          rawDet?.is_reopened === true ||
          String(rawDet?.is_reopened || '').toLowerCase() === 'true' ||
          reCnt > 0 ||
          Boolean(rawDet?.reopened_time)
        ) {
          reopenMap.set(tk.id, {
            isReopened: true,
            count: Math.max(1, reCnt),
            reopenedAtMs: reTs ?? tk.lastUpdatedAtMs ?? tk.createdAtMs,
          });
        }
        return true;
      };

      // Execute Phase 1: fast concurrent closed-ticket timing details
      if (phase1Ordered.length > 0) {
        let p1Idx = 0;
        const p1Worker = async () => {
          while (p1Idx < phase1Ordered.length && Date.now() < ENRICH_END - 400) {
            const tk = phase1Ordered[p1Idx++];
            if (!tk) break;
            try {
              const ok = await fetchDetailForTicket(tk);
              if (ok) {
                ticketCacheFreshness.set(tk.id, {
                  fresh: true,
                  hasHistory: Boolean(ticketCacheFreshness.get(tk.id)?.hasHistory),
                });
                saveEnrichRecord(tk, false);
              }
            } catch {
              // Non-fatal
            }
          }
        };
        await Promise.all(
          Array.from({ length: Math.min(10, phase1Ordered.length) }, () => p1Worker())
        );
      }

      // Phase 2: remaining first-response detail (open/all) & reopen history (when enrichLevel === 'reopen')
      const CLOSED_RE =
        /(resolv|close|complet|done|cancel|finish|solve|حل|مرتفع|بسته|تکمیل|انجام\s*شده|خاتمه|پایان|لغو)/i;
      const OPEN_RE =
        /(open|reopen|progress|work|assign|hold|pending|wait|active|new|باز|بازگشایی|جریان|اقدام|تعلیق|انتظار|ارجاع|پیگیری|جدید|مجدد|فعال)/i;
      const REOPEN_RE = /reopen|بازگشایی/i;

      if (Date.now() < ENRICH_END - 800) {
        const phase2Candidates = normalizedItems
          .filter((tk) => {
            if (params.minDateMs !== null) {
              const touch = tk.lastUpdatedAtMs || tk.createdAtMs || 0;
              if (touch < params.minDateMs - 86_400_000) return false;
            }
            const freshness = ticketCacheFreshness.get(tk.id);
            const needFirstResp = !firstRespMap.has(tk.id) && !freshness?.fresh;
            const needHistory =
              params.enrichLevel === 'reopen' && !reopenMap.has(tk.id) && !freshness?.hasHistory;
            return needFirstResp || needHistory;
          })
          .sort((a, b) => {
            const tA = a.lastUpdatedAtMs || a.createdAtMs || 0;
            const tB = b.lastUpdatedAtMs || b.createdAtMs || 0;
            if (tB !== tA) return tB - tA;
            return compareNumIdDesc(a.id, b.id);
          })
          .slice(0, params.enrichLevel === 'reopen' ? 90 : 60);

        if (phase2Candidates.length > 0) {
          let p2Idx = 0;
          const p2Worker = async () => {
            while (p2Idx < phase2Candidates.length && Date.now() < ENRICH_END) {
              const tk = phase2Candidates[p2Idx++];
              if (!tk) break;
              const encodedId = encodeURIComponent(tk.id);
              let gotDetailOk = Boolean(ticketCacheFreshness.get(tk.id)?.fresh);
              let gotHistoryOk = false;
              try {
                if (!firstRespMap.has(tk.id) && !gotDetailOk) {
                  gotDetailOk = await fetchDetailForTicket(tk);
                }

                if (
                  params.enrichLevel === 'reopen' &&
                  !reopenMap.has(tk.id) &&
                  Date.now() < ENRICH_END - 400
                ) {
                  const suffix = probeState.historySuffix || 'history';
                  const hResp = await fetchSdpGetWithFallback(
                    connector.id,
                    `/api/v3/requests/${encodedId}/${suffix}`,
                    60,
                    Math.min(2800, Math.max(1100, ENRICH_END - Date.now()))
                  ).catch(() => null);
                  if (hResp?.ok && hResp.data) {
                    gotHistoryOk = true;
                    const rows: any[] =
                      (Array.isArray(hResp.data?.history) ? hResp.data.history : null) ??
                      (Array.isArray(hResp.data?.histories) ? hResp.data.histories : null) ??
                      (Array.isArray(hResp.data?.request_history)
                        ? hResp.data.request_history
                        : null) ??
                      [];
                    let reopenHits = 0;
                    let latestReopenAtMs: number | null = null;
                    let prevStatus = '';
                    for (const h of rows) {
                      const hMs = parseSdpTimestamp(
                        h?.time ?? h?.logged_time ?? h?.operation_time ?? h?.created_time
                      ).ms;
                      const op = String(h?.operation?.name ?? h?.operation ?? h?.action ?? '');
                      const changes = normalizeSdpHistoryChanges(h);
                      let hit = REOPEN_RE.test(op);
                      if (!hit) {
                        for (const ch of changes) {
                          if (/status|state|وضعیت/i.test(ch.field)) {
                            const oldV = ch.oldValue || prevStatus;
                            const newV = ch.newValue;
                            if (
                              REOPEN_RE.test(newV) ||
                              (oldV && CLOSED_RE.test(oldV) && OPEN_RE.test(newV) && !CLOSED_RE.test(newV))
                            ) {
                              hit = true;
                            }
                            if (newV) prevStatus = newV;
                          }
                        }
                      }
                      if (hit) {
                        reopenHits++;
                        if (hMs && (!latestReopenAtMs || hMs > latestReopenAtMs)) {
                          latestReopenAtMs = hMs;
                        }
                      }
                    }
                    if (reopenHits > 0) {
                      reopenMap.set(tk.id, {
                        isReopened: true,
                        count: reopenHits,
                        reopenedAtMs: latestReopenAtMs ?? tk.lastUpdatedAtMs ?? tk.createdAtMs,
                      });
                    }
                  }
                }

                if (gotDetailOk || gotHistoryOk) {
                  saveEnrichRecord(tk, gotHistoryOk);
                }
              } catch {
                // Non-fatal
              }
            }
          };
          await Promise.all(
            Array.from({ length: Math.min(6, phase2Candidates.length) }, () => p2Worker())
          );
        }
      }
    }

    connectorReportProbeCache.set(connector.id, probeState);

    const tickets: SdpCompetitiveTicketRecord[] = normalizedItems.map((tk) => {
      const resolvedAtMs = resolvedMap.get(tk.id) ?? null;
      const reopenInfo = reopenMap.get(tk.id);
      const effectiveReopenAtMs =
        reopenInfo?.isReopened
          ? reopenInfo.reopenedAtMs ?? tk.lastUpdatedAtMs ?? tk.createdAtMs
          : null;
      return {
        id: tk.id,
        displayId: tk.displayId,
        subject: tk.subject,
        statusName: tk.status.name,
        statusBucket: tk.status.bucket,
        statusColor: tk.status.color,
        isClosed: tk.status.isClosed || resolvedAtMs !== null,
        technicianId: tk.technician.id,
        technicianName: tk.technician.name,
        technicianEmail: tk.technician.email || '',
        isUnassigned: tk.technician.isUnassigned,
        isOverdue: tk.isOverdue,
        isFirstResponseOverdue: tk.isFirstResponseOverdue,
        hasUnrepliedResponse: tk.hasUnrepliedResponse,
        createdAt: tk.createdAt,
        createdAtMs: tk.createdAtMs,
        dueByAtMs: tk.dueByAtMs,
        resolvedAt: resolvedAtMs ? new Date(resolvedAtMs).toISOString() : null,
        resolvedAtMs,
        firstResponseAtMs: firstRespMap.get(tk.id) ?? null,
        lastUpdatedAtMs: tk.lastUpdatedAtMs ?? tk.lastResponseAtMs,
        reopenedAtMs: effectiveReopenAtMs,
        isReopened: Boolean(reopenInfo?.isReopened),
        reopenedCount: reopenInfo?.count || 0,
      };
    });

    const dataset: SdpCompetitiveDataset = {
      connector: {
        id: connector.id,
        name: connector.name,
        baseUrl: connector.baseUrl,
      },
      totalAvailableInSdp,
      scannedCount: tickets.length,
      truncated,
      tickets,
      catalogTechs,
      catalogStatuses,
      warnings,
    };

    competitiveDatasetCache.set(`${cacheBucket}::${params.enrichLevel}`, {
      expiresAt: Date.now() + COMPETITIVE_DATASET_TTL_MS,
      dataset,
    });

    return dataset;
  })();

  competitiveDatasetInFlight.set(inFlightKey, runPromise);
  try {
    return await runPromise;
  } finally {
    if (competitiveDatasetInFlight.get(inFlightKey) === runPromise) {
      competitiveDatasetInFlight.delete(inFlightKey);
    }
  }
}

function buildSdpCompetitiveMeta(
  dataset: SdpCompetitiveDataset,
  timeframe: ManageEngineSdpDateRangePreset,
  minDateMs: number | null,
  maxDateMs: number | null,
  selectedTechniciansInput: string[]
): {
  base: SdpCompetitiveWidgetBaseData;
  matchesSelectedTech: (isUnassigned: boolean, name: string, id?: string, email?: string) => boolean;
  resolveCanonicalKey: (name: string, id?: string, email?: string, isUnassigned?: boolean) => string;
  selectedRoster: Array<{ key: string; id: string; name: string; email: string }>;
} {
  const techIdToKey = new Map<string, string>();
  const techEmailToKey = new Map<string, string>();
  const rosterByKey = new Map<string, { key: string; id: string; name: string; email: string; count: number }>();

  const registerRosterTech = (name: string, id: string, email: string, incrementCount: boolean) => {
    const cleanName = String(name || '').trim();
    if (!cleanName || /^(unassigned|none|-|null)$/i.test(cleanName)) return;
    const cleanId = String(id || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    let key =
      (cleanId && /^\d+$/.test(cleanId) ? techIdToKey.get(cleanId) : undefined) ||
      (cleanEmail && cleanEmail.includes('@') ? techEmailToKey.get(cleanEmail) : undefined) ||
      normalizeTechIdentityKey(cleanName) ||
      cleanName.toLowerCase();

    let entry = rosterByKey.get(key);
    if (!entry) {
      entry = { key, id: cleanId || key, name: cleanName, email: cleanEmail, count: 0 };
      rosterByKey.set(key, entry);
    } else {
      if (!entry.email && cleanEmail) entry.email = cleanEmail;
      if ((!/^\d+$/.test(entry.id) || entry.id === entry.key) && cleanId && /^\d+$/.test(cleanId)) {
        entry.id = cleanId;
      }
    }
    if (cleanId && /^\d+$/.test(cleanId)) techIdToKey.set(cleanId, key);
    if (cleanEmail && cleanEmail.includes('@')) techEmailToKey.set(cleanEmail, key);
    if (incrementCount) entry.count++;
  };

  for (const ct of dataset.catalogTechs) {
    registerRosterTech(ct.name, ct.id, ct.email, false);
  }
  for (const tk of dataset.tickets) {
    if (!tk.isUnassigned) {
      registerRosterTech(tk.technicianName, tk.technicianId, tk.technicianEmail, true);
    }
  }

  const statusMap = new Map<string, SdpWidgetOptionItem>();
  for (const cs of dataset.catalogStatuses) {
    const k = cs.name.toLowerCase();
    if (!statusMap.has(k)) {
      statusMap.set(k, {
        name: cs.name,
        count: 0,
        isClosed: cs.isClosed,
        color: cs.color,
      });
    }
  }
  for (const tk of dataset.tickets) {
    const k = tk.statusName.toLowerCase();
    const prev = statusMap.get(k);
    if (prev) {
      prev.count++;
      if (!prev.color && tk.statusColor) prev.color = tk.statusColor;
    } else {
      statusMap.set(k, {
        name: tk.statusName,
        count: 1,
        isClosed: tk.isClosed,
        color: tk.statusColor,
      });
    }
  }

  const resolveCanonicalKey = (
    name: string,
    id?: string,
    email?: string,
    isUnassigned?: boolean
  ): string => {
    if (isUnassigned) return '__unassigned__';
    const cleanId = String(id || '').trim();
    if (cleanId && /^\d+$/.test(cleanId)) {
      const byId = techIdToKey.get(cleanId);
      if (byId) return byId;
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanEmail && cleanEmail.includes('@')) {
      const byEmail = techEmailToKey.get(cleanEmail);
      if (byEmail) return byEmail;
    }
    return normalizeTechIdentityKey(name) || String(name || '').trim().toLowerCase();
  };

  const selectedClean = Array.from(
    new Set((selectedTechniciansInput || []).map((s) => String(s || '').trim()).filter(Boolean))
  );
  const selectedKeySet = new Set<string>(
    selectedClean.map((raw) => {
      if (raw === '__unassigned__') return '__unassigned__';
      return (
        techIdToKey.get(raw) ||
        techEmailToKey.get(raw.toLowerCase()) ||
        normalizeTechIdentityKey(raw) ||
        raw.toLowerCase()
      );
    })
  );

  const selectedRoster: Array<{ key: string; id: string; name: string; email: string }> = [];
  if (selectedClean.length > 0) {
    const seenSel = new Set<string>();
    for (const raw of selectedClean) {
      if (raw === '__unassigned__') continue;
      const k =
        techIdToKey.get(raw) ||
        techEmailToKey.get(raw.toLowerCase()) ||
        normalizeTechIdentityKey(raw) ||
        raw.toLowerCase();
      if (seenSel.has(k)) continue;
      seenSel.add(k);
      const hit = rosterByKey.get(k);
      selectedRoster.push(
        hit
          ? { key: hit.key, id: hit.id, name: hit.name, email: hit.email }
          : { key: k, id: k, name: raw, email: '' }
      );
    }
  } else {
    for (const r of rosterByKey.values()) {
      selectedRoster.push({ key: r.key, id: r.id, name: r.name, email: r.email });
    }
  }

  const matchesSelectedTech = (
    isUnassigned: boolean,
    name: string,
    id?: string,
    email?: string
  ): boolean => {
    if (isUnassigned) return false;
    if (selectedKeySet.size === 0) return true;
    const canonical = resolveCanonicalKey(name, id, email, false);
    return selectedKeySet.has(canonical);
  };

  const availableTechnicians: SdpWidgetOptionItem[] = Array.from(rosterByKey.values())
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map((t) => ({ name: t.name, count: t.count, email: t.email }));

  const availableStatuses: SdpWidgetOptionItem[] = Array.from(statusMap.values()).sort(
    (a, b) => Number(Boolean(a.isClosed)) - Number(Boolean(b.isClosed)) || b.count - a.count || a.name.localeCompare(b.name)
  );

  return {
    base: {
      connectorId: dataset.connector.id,
      connectorName: dataset.connector.name,
      baseUrl: dataset.connector.baseUrl,
      timeframe,
      rangeStartIso: minDateMs ? new Date(minDateMs).toISOString() : null,
      rangeEndIso: maxDateMs ? new Date(maxDateMs).toISOString() : null,
      scannedCount: dataset.scannedCount,
      totalAvailableInSdp: dataset.totalAvailableInSdp,
      truncated: dataset.truncated,
      selectedTechnicians: selectedClean,
      availableTechnicians,
      availableStatuses,
      warnings: dataset.warnings,
    },
    matchesSelectedTech,
    resolveCanonicalKey,
    selectedRoster,
  };
}

function isTsInWindow(
  ts: number | null,
  minDateMs: number | null,
  maxDateMs: number | null
): boolean {
  if (minDateMs === null && maxDateMs === null) return true;
  if (!ts || !Number.isFinite(ts)) return false;
  if (minDateMs !== null && ts < minDateMs) return false;
  if (maxDateMs !== null && ts > maxDateMs) return false;
  return true;
}

export function buildSdpQueueStatusCompetitionWidgetData(
  dataset: SdpCompetitiveDataset,
  options: {
    timeframe?: ManageEngineSdpDateRangePreset;
    minDateMs?: number | null;
    maxDateMs?: number | null;
    technicians?: string[];
    statuses?: string[];
  }
): SdpQueueStatusCompetitionWidgetData {
  const tf = options.timeframe || 'all';
  const minDateMs = options.minDateMs ?? null;
  const maxDateMs = options.maxDateMs ?? null;
  const { base, matchesSelectedTech, resolveCanonicalKey, selectedRoster } =
    buildSdpCompetitiveMeta(dataset, tf, minDateMs, maxDateMs, options.technicians || []);

  const selectedStatuses = Array.from(
    new Set((options.statuses || []).map((s) => String(s || '').trim()).filter(Boolean))
  );
  const selectedStatusSet = new Set(selectedStatuses.map((s) => s.toLowerCase()));

  const matchesStatus = (tk: SdpCompetitiveTicketRecord): boolean => {
    if (selectedStatusSet.size > 0) {
      return selectedStatusSet.has(tk.statusName.trim().toLowerCase());
    }
    return !tk.isClosed;
  };

  type Agg = {
    key: string;
    technicianId: string;
    technicianName: string;
    email: string;
    total: number;
    overdueCount: number;
    unansweredCount: number;
    statuses: Map<string, { name: string; count: number; color?: string; isClosed: boolean }>;
  };

  const map = new Map<string, Agg>();
  for (const sr of selectedRoster) {
    if (selectedStatuses.length === 0 && (options.technicians || []).length === 0) continue;
    if ((options.technicians || []).length > 0) {
      map.set(sr.key, {
        key: sr.key,
        technicianId: sr.id,
        technicianName: sr.name,
        email: sr.email,
        total: 0,
        overdueCount: 0,
        unansweredCount: 0,
        statuses: new Map(),
      });
    }
  }

  let totalMatchingTickets = 0;
  let overdueCount = 0;

  for (const tk of dataset.tickets) {
    if (!matchesStatus(tk)) continue;
    if ((minDateMs !== null || maxDateMs !== null) && !isTsInWindow(tk.createdAtMs, minDateMs, maxDateMs)) {
      continue;
    }
    if (!matchesSelectedTech(tk.isUnassigned, tk.technicianName, tk.technicianId, tk.technicianEmail)) {
      continue;
    }

    totalMatchingTickets++;
    if (tk.isOverdue && !tk.isClosed) overdueCount++;

    const key = resolveCanonicalKey(tk.technicianName, tk.technicianId, tk.technicianEmail, false);
    let agg = map.get(key);
    if (!agg) {
      agg = {
        key,
        technicianId: tk.technicianId,
        technicianName: tk.technicianName,
        email: tk.technicianEmail,
        total: 0,
        overdueCount: 0,
        unansweredCount: 0,
        statuses: new Map(),
      };
      map.set(key, agg);
    }
    agg.total++;
    if (tk.isOverdue && !tk.isClosed) agg.overdueCount++;
    if (tk.hasUnrepliedResponse && !tk.isClosed) agg.unansweredCount++;
    const stKey = tk.statusName.toLowerCase();
    const stPrev = agg.statuses.get(stKey);
    if (stPrev) stPrev.count++;
    else {
      agg.statuses.set(stKey, {
        name: tk.statusName,
        count: 1,
        color: tk.statusColor,
        isClosed: tk.isClosed,
      });
    }
  }

  const sorted = Array.from(map.values()).sort(
    (a, b) => b.total - a.total || b.overdueCount - a.overdueCount || a.technicianName.localeCompare(b.technicianName)
  );

  const nonZeroMax = sorted.length > 0 ? sorted[0].total : 0;
  const minVal = sorted.length > 0 ? sorted[sorted.length - 1].total : 0;

  const technicians = sorted.map((agg, idx) => {
    let badge: 'top_heavy' | 'clean' | 'normal' = 'normal';
    if (sorted.length >= 2 && nonZeroMax > minVal) {
      if (agg.total === nonZeroMax && agg.total > 0) badge = 'top_heavy';
      else if (agg.total === minVal) badge = 'clean';
    } else if (agg.total === 0) {
      badge = 'clean';
    }
    return {
      key: agg.key,
      technicianId: agg.technicianId,
      technicianName: agg.technicianName,
      email: agg.email,
      total: agg.total,
      overdueCount: agg.overdueCount,
      unansweredCount: agg.unansweredCount,
      statusBreakdown: Array.from(agg.statuses.values()).sort((a, b) => b.count - a.count),
      rank: idx + 1,
      badge,
    };
  });

  return {
    ...base,
    selectedStatuses,
    totalMatchingTickets,
    overdueCount,
    technicians,
  };
}

export function buildSdpResolutionSpeedWidgetData(
  dataset: SdpCompetitiveDataset,
  options: {
    timeframe?: ManageEngineSdpDateRangePreset;
    minDateMs?: number | null;
    maxDateMs?: number | null;
    technicians?: string[];
    recentTicketCount?: number;
    recentScope?: 'per_tech' | 'overall';
  }
): SdpResolutionSpeedWidgetData {
  const tf = options.timeframe || 'all';
  const minDateMs = options.minDateMs ?? null;
  const maxDateMs = options.maxDateMs ?? null;
  const recentTicketCount = Math.min(500, Math.max(1, Math.round(Number(options.recentTicketCount) || 20)));
  const recentScope: 'per_tech' | 'overall' = options.recentScope === 'overall' ? 'overall' : 'per_tech';

  const { base, matchesSelectedTech, resolveCanonicalKey, selectedRoster } =
    buildSdpCompetitiveMeta(dataset, tf, minDateMs, maxDateMs, options.technicians || []);

  const compareTicketIdDesc = (aId: string, bId: string): number => {
    const na = Number(aId);
    const nb = Number(bId);
    if (Number.isFinite(na) && Number.isFinite(nb) && nb !== na) return nb - na;
    return bId.localeCompare(aId);
  };

  type ResolvedCandidate = {
    ticket: SdpCompetitiveTicketRecord;
    techKey: string;
    resolvedAtMs: number;
    durationMs: number;
    slaOnTime: boolean;
  };

  const candidates: ResolvedCandidate[] = [];
  for (const tk of dataset.tickets) {
    // Strictly require authentic SDP resolution/completion timestamp (never fabricate from last_updated_time)
    if (!tk.createdAtMs || tk.resolvedAtMs === null || tk.resolvedAtMs < tk.createdAtMs) continue;
    const effResolved = tk.resolvedAtMs;
    if ((minDateMs !== null || maxDateMs !== null) && !isTsInWindow(effResolved, minDateMs, maxDateMs)) {
      continue;
    }
    if (!matchesSelectedTech(tk.isUnassigned, tk.technicianName, tk.technicianId, tk.technicianEmail)) {
      continue;
    }
    const durationMs = effResolved - tk.createdAtMs;
    const slaOnTime =
      tk.dueByAtMs !== null ? effResolved <= tk.dueByAtMs : !tk.isOverdue;
    candidates.push({
      ticket: tk,
      techKey: resolveCanonicalKey(tk.technicianName, tk.technicianId, tk.technicianEmail, false),
      resolvedAtMs: effResolved,
      durationMs,
      slaOnTime,
    });
  }

  candidates.sort(
    (a, b) => b.resolvedAtMs - a.resolvedAtMs || compareTicketIdDesc(a.ticket.id, b.ticket.id)
  );

  const computeMedian = (nums: number[]): number | null => {
    if (nums.length === 0) return null;
    const s = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 1 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
  };

  const perTechMap = new Map<
    string,
    {
      key: string;
      id: string;
      name: string;
      email: string;
      samples: ResolvedCandidate[];
    }
  >();

  if ((options.technicians || []).length > 0) {
    for (const sr of selectedRoster) {
      perTechMap.set(sr.key, {
        key: sr.key,
        id: sr.id,
        name: sr.name,
        email: sr.email,
        samples: [],
      });
    }
  }

  const scopedPool =
    recentScope === 'overall' ? candidates.slice(0, recentTicketCount) : candidates;

  for (const c of scopedPool) {
    let entry = perTechMap.get(c.techKey);
    if (!entry) {
      entry = {
        key: c.techKey,
        id: c.ticket.technicianId,
        name: c.ticket.technicianName,
        email: c.ticket.technicianEmail,
        samples: [],
      };
      perTechMap.set(c.techKey, entry);
    }
    if (recentScope === 'overall' || entry.samples.length < recentTicketCount) {
      entry.samples.push(c);
    }
  }

  const rawRows = Array.from(perTechMap.values()).map((entry) => {
    const durs = entry.samples.map((s) => s.durationMs);
    const avgResolutionMs =
      durs.length > 0 ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : null;
    const medianResolutionMs = computeMedian(durs);
    const fastestResolutionMs = durs.length > 0 ? Math.min(...durs) : null;
    const slowestResolutionMs = durs.length > 0 ? Math.max(...durs) : null;
    const onTimeCount = entry.samples.filter((s) => s.slaOnTime).length;
    const slaOnTimePct =
      entry.samples.length > 0 ? Math.round((onTimeCount / entry.samples.length) * 1000) / 10 : null;
    return {
      key: entry.key,
      technicianId: entry.id,
      technicianName: entry.name,
      email: entry.email,
      resolvedSampleCount: entry.samples.length,
      avgResolutionMs,
      medianResolutionMs,
      fastestResolutionMs,
      slowestResolutionMs,
      slaOnTimePct,
    };
  });

  rawRows.sort((a, b) => {
    if (a.avgResolutionMs === null && b.avgResolutionMs === null) {
      return a.technicianName.localeCompare(b.technicianName) || a.key.localeCompare(b.key);
    }
    if (a.avgResolutionMs === null) return 1;
    if (b.avgResolutionMs === null) return -1;
    return (
      a.avgResolutionMs - b.avgResolutionMs ||
      b.resolvedSampleCount - a.resolvedSampleCount ||
      a.technicianName.localeCompare(b.technicianName) ||
      a.key.localeCompare(b.key)
    );
  });

  const timedRows = rawRows.filter((r) => r.avgResolutionMs !== null);
  const fastestTechKey = timedRows.length > 0 ? timedRows[0].key : null;
  const slowestTechKey =
    timedRows.length >= 2 &&
    timedRows[timedRows.length - 1].avgResolutionMs !== timedRows[0].avgResolutionMs
      ? timedRows[timedRows.length - 1].key
      : null;

  const technicians = rawRows.map((r, idx) => ({
    ...r,
    rank: idx + 1,
    badge: (r.key === fastestTechKey
      ? 'fastest'
      : r.key === slowestTechKey
      ? 'slowest'
      : 'normal') as 'fastest' | 'slowest' | 'normal',
  }));

  const allEvaluated = Array.from(perTechMap.values()).flatMap((e) => e.samples);
  const allDurs = allEvaluated.map((e) => e.durationMs);
  const overallAvgMs =
    allDurs.length > 0 ? Math.round(allDurs.reduce((a, b) => a + b, 0) / allDurs.length) : null;
  const overallMedianMs = computeMedian(allDurs);

  const recentTicketsSample = [...allEvaluated]
    .sort((a, b) => b.resolvedAtMs - a.resolvedAtMs || compareTicketIdDesc(a.ticket.id, b.ticket.id))
    .slice(0, 15)
    .map((c) => ({
      id: c.ticket.id,
      displayId: c.ticket.displayId,
      subject: c.ticket.subject,
      technicianName: c.ticket.technicianName,
      statusName: c.ticket.statusName,
      durationMs: c.durationMs,
      resolvedAt: new Date(c.resolvedAtMs).toISOString(),
    }));

  return {
    ...base,
    recentTicketCount,
    recentScope,
    overallAvgMs,
    overallMedianMs,
    fastestTechKey,
    slowestTechKey,
    evaluatedTicketsCount: allEvaluated.length,
    technicians,
    recentTicketsSample,
  };
}

export function buildSdpMostResolvedWidgetData(
  dataset: SdpCompetitiveDataset,
  options: {
    timeframe?: ManageEngineSdpDateRangePreset;
    minDateMs?: number | null;
    maxDateMs?: number | null;
    technicians?: string[];
  }
): SdpMostResolvedWidgetData {
  const tf = options.timeframe || '7d';
  const minDateMs = options.minDateMs ?? null;
  const maxDateMs = options.maxDateMs ?? null;

  const { base, matchesSelectedTech, resolveCanonicalKey, selectedRoster } =
    buildSdpCompetitiveMeta(dataset, tf, minDateMs, maxDateMs, options.technicians || []);

  type Agg = {
    key: string;
    id: string;
    name: string;
    email: string;
    resolvedCount: number;
    slaOnTimeCount: number;
    overdueResolvedCount: number;
    durs: number[];
  };

  const map = new Map<string, Agg>();
  if ((options.technicians || []).length > 0) {
    for (const sr of selectedRoster) {
      map.set(sr.key, {
        key: sr.key,
        id: sr.id,
        name: sr.name,
        email: sr.email,
        resolvedCount: 0,
        slaOnTimeCount: 0,
        overdueResolvedCount: 0,
        durs: [],
      });
    }
  }

  let totalResolvedInWindow = 0;

  for (const tk of dataset.tickets) {
    if (!tk.isClosed) continue;
    const effResolved = tk.resolvedAtMs ?? tk.lastUpdatedAtMs ?? tk.createdAtMs;
    if (!isTsInWindow(effResolved, minDateMs, maxDateMs)) continue;
    if (!matchesSelectedTech(tk.isUnassigned, tk.technicianName, tk.technicianId, tk.technicianEmail)) {
      continue;
    }

    totalResolvedInWindow++;
    const key = resolveCanonicalKey(tk.technicianName, tk.technicianId, tk.technicianEmail, false);
    let agg = map.get(key);
    if (!agg) {
      agg = {
        key,
        id: tk.technicianId,
        name: tk.technicianName,
        email: tk.technicianEmail,
        resolvedCount: 0,
        slaOnTimeCount: 0,
        overdueResolvedCount: 0,
        durs: [],
      };
      map.set(key, agg);
    }
    agg.resolvedCount++;
    const onTime =
      tk.dueByAtMs !== null && effResolved ? effResolved <= tk.dueByAtMs : !tk.isOverdue;
    if (onTime) agg.slaOnTimeCount++;
    else agg.overdueResolvedCount++;

    if (tk.createdAtMs && tk.resolvedAtMs !== null && tk.resolvedAtMs >= tk.createdAtMs) {
      agg.durs.push(tk.resolvedAtMs - tk.createdAtMs);
    }
  }

  const sorted = Array.from(map.values()).sort(
    (a, b) =>
      b.resolvedCount - a.resolvedCount ||
      b.slaOnTimeCount - a.slaOnTimeCount ||
      a.name.localeCompare(b.name)
  );

  const leaderKey = sorted[0] && sorted[0].resolvedCount > 0 ? sorted[0].key : null;
  const lastRow = sorted[sorted.length - 1];
  const laggardKey =
    sorted.length >= 2 && lastRow && sorted[0] && lastRow.resolvedCount < sorted[0].resolvedCount
      ? lastRow.key
      : null;

  const technicians = sorted.map((agg, idx) => {
    let badge: 'leader_1' | 'leader_2' | 'leader_3' | 'low_output' | 'normal' = 'normal';
    if (idx === 0 && agg.resolvedCount > 0) badge = 'leader_1';
    else if (idx === 1 && agg.resolvedCount > 0) badge = 'leader_2';
    else if (idx === 2 && agg.resolvedCount > 0) badge = 'leader_3';
    else if (agg.key === laggardKey) badge = 'low_output';

    return {
      key: agg.key,
      technicianId: agg.id,
      technicianName: agg.name,
      email: agg.email,
      resolvedCount: agg.resolvedCount,
      slaOnTimeCount: agg.slaOnTimeCount,
      slaOnTimePct: pct(agg.slaOnTimeCount, agg.resolvedCount),
      overdueResolvedCount: agg.overdueResolvedCount,
      avgResolutionMs:
        agg.durs.length > 0
          ? Math.round(agg.durs.reduce((s, v) => s + v, 0) / agg.durs.length)
          : null,
      sharePct: pct(agg.resolvedCount, totalResolvedInWindow),
      rank: idx + 1,
      badge,
    };
  });

  const avgResolvedPerTech =
    technicians.length > 0
      ? Math.round((totalResolvedInWindow / technicians.length) * 10) / 10
      : 0;

  return {
    ...base,
    totalResolvedInWindow,
    avgResolvedPerTech,
    leaderKey,
    laggardKey,
    technicians,
  };
}

export function buildSdpReopenedTicketsWidgetData(
  dataset: SdpCompetitiveDataset,
  options: {
    timeframe?: ManageEngineSdpDateRangePreset;
    minDateMs?: number | null;
    maxDateMs?: number | null;
    technicians?: string[];
  }
): SdpReopenedTicketsWidgetData {
  const tf = options.timeframe || '30d';
  const minDateMs = options.minDateMs ?? null;
  const maxDateMs = options.maxDateMs ?? null;

  const { base, matchesSelectedTech, resolveCanonicalKey, selectedRoster } =
    buildSdpCompetitiveMeta(dataset, tf, minDateMs, maxDateMs, options.technicians || []);

  type Agg = {
    key: string;
    id: string;
    name: string;
    email: string;
    totalHandled: number;
    reopenedTicketsCount: number;
    totalReopenEvents: number;
    reopenedTicketIds: string[];
  };

  const map = new Map<string, Agg>();
  if ((options.technicians || []).length > 0) {
    for (const sr of selectedRoster) {
      map.set(sr.key, {
        key: sr.key,
        id: sr.id,
        name: sr.name,
        email: sr.email,
        totalHandled: 0,
        reopenedTicketsCount: 0,
        totalReopenEvents: 0,
        reopenedTicketIds: [],
      });
    }
  }

  let totalReopenedInWindow = 0;
  let totalReopenEvents = 0;
  let totalEvaluatedTickets = 0;

  for (const tk of dataset.tickets) {
    if (!matchesSelectedTech(tk.isUnassigned, tk.technicianName, tk.technicianId, tk.technicianEmail)) {
      continue;
    }

    const touchMs = tk.resolvedAtMs ?? tk.lastUpdatedAtMs ?? tk.createdAtMs;
    const reopenInWindow = tk.isReopened && isTsInWindow(tk.reopenedAtMs ?? touchMs, minDateMs, maxDateMs);
    const handledInWindow = isTsInWindow(touchMs, minDateMs, maxDateMs) || reopenInWindow;

    if (!handledInWindow) continue;

    totalEvaluatedTickets++;
    const key = resolveCanonicalKey(tk.technicianName, tk.technicianId, tk.technicianEmail, false);
    let agg = map.get(key);
    if (!agg) {
      agg = {
        key,
        id: tk.technicianId,
        name: tk.technicianName,
        email: tk.technicianEmail,
        totalHandled: 0,
        reopenedTicketsCount: 0,
        totalReopenEvents: 0,
        reopenedTicketIds: [],
      };
      map.set(key, agg);
    }
    agg.totalHandled++;
    if (reopenInWindow) {
      const ev = Math.max(1, tk.reopenedCount || 1);
      agg.reopenedTicketsCount++;
      agg.totalReopenEvents += ev;
      if (agg.reopenedTicketIds.length < 25) agg.reopenedTicketIds.push(tk.displayId);
      totalReopenedInWindow++;
      totalReopenEvents += ev;
    }
  }

  const sorted = Array.from(map.values()).sort(
    (a, b) =>
      b.reopenedTicketsCount - a.reopenedTicketsCount ||
      pct(b.reopenedTicketsCount, b.totalHandled) - pct(a.reopenedTicketsCount, a.totalHandled) ||
      b.totalHandled - a.totalHandled ||
      a.name.localeCompare(b.name)
  );

  const worstOffenderKey =
    sorted[0] && sorted[0].reopenedTicketsCount > 0 ? sorted[0].key : null;
  const cleanChampionKeys: string[] = [];

  const technicians = sorted.map((agg, idx) => {
    const rate = pct(agg.reopenedTicketsCount, agg.totalHandled);
    let badge: 'offender' | 'clean' | 'normal' = 'normal';
    if (agg.key === worstOffenderKey) {
      badge = 'offender';
    } else if (agg.reopenedTicketsCount === 0 && agg.totalHandled > 0) {
      badge = 'clean';
      cleanChampionKeys.push(agg.key);
    }
    return {
      key: agg.key,
      technicianId: agg.id,
      technicianName: agg.name,
      email: agg.email,
      totalHandled: agg.totalHandled,
      reopenedTicketsCount: agg.reopenedTicketsCount,
      totalReopenEvents: agg.totalReopenEvents,
      reopenRatePct: rate,
      reopenedTicketIds: agg.reopenedTicketIds,
      rank: idx + 1,
      badge,
    };
  });

  return {
    ...base,
    totalReopenedInWindow,
    totalReopenEvents,
    totalEvaluatedTickets,
    overallReopenRatePct: pct(totalReopenedInWindow, totalEvaluatedTickets),
    worstOffenderKey,
    cleanChampionKeys,
    technicians,
  };
}

export function buildSdpFirstResponseSlaWidgetData(
  dataset: SdpCompetitiveDataset,
  options: {
    timeframe?: ManageEngineSdpDateRangePreset;
    minDateMs?: number | null;
    maxDateMs?: number | null;
    technicians?: string[];
  }
): SdpFirstResponseSlaWidgetData {
  const tf = options.timeframe || '7d';
  const minDateMs = options.minDateMs ?? null;
  const maxDateMs = options.maxDateMs ?? null;

  const { base, matchesSelectedTech, resolveCanonicalKey, selectedRoster } =
    buildSdpCompetitiveMeta(dataset, tf, minDateMs, maxDateMs, options.technicians || []);

  type Agg = {
    key: string;
    id: string;
    name: string;
    email: string;
    totalAssigned: number;
    respondedLatencies: number[];
    firstRespOverdueCount: number;
    activeOverdueCount: number;
  };

  const map = new Map<string, Agg>();
  if ((options.technicians || []).length > 0) {
    for (const sr of selectedRoster) {
      map.set(sr.key, {
        key: sr.key,
        id: sr.id,
        name: sr.name,
        email: sr.email,
        totalAssigned: 0,
        respondedLatencies: [],
        firstRespOverdueCount: 0,
        activeOverdueCount: 0,
      });
    }
  }

  let totalRespondedTickets = 0;
  let totalBreachedTickets = 0;
  const allLatencies: number[] = [];

  for (const tk of dataset.tickets) {
    if ((minDateMs !== null || maxDateMs !== null) && !isTsInWindow(tk.createdAtMs, minDateMs, maxDateMs)) {
      continue;
    }
    if (!matchesSelectedTech(tk.isUnassigned, tk.technicianName, tk.technicianId, tk.technicianEmail)) {
      continue;
    }

    const key = resolveCanonicalKey(tk.technicianName, tk.technicianId, tk.technicianEmail, false);
    let agg = map.get(key);
    if (!agg) {
      agg = {
        key,
        id: tk.technicianId,
        name: tk.technicianName,
        email: tk.technicianEmail,
        totalAssigned: 0,
        respondedLatencies: [],
        firstRespOverdueCount: 0,
        activeOverdueCount: 0,
      };
      map.set(key, agg);
    }
    agg.totalAssigned++;
    if (tk.createdAtMs && tk.firstResponseAtMs && tk.firstResponseAtMs >= tk.createdAtMs) {
      const lat = tk.firstResponseAtMs - tk.createdAtMs;
      agg.respondedLatencies.push(lat);
      allLatencies.push(lat);
      totalRespondedTickets++;
    }
    if (tk.isFirstResponseOverdue) {
      agg.firstRespOverdueCount++;
      totalBreachedTickets++;
    }
    if (tk.isOverdue && !tk.isClosed) {
      agg.activeOverdueCount++;
    }
  }

  const rawRows = Array.from(map.values()).map((agg) => {
    const avgFirstResponseMs =
      agg.respondedLatencies.length > 0
        ? Math.round(
            agg.respondedLatencies.reduce((s, v) => s + v, 0) / agg.respondedLatencies.length
          )
        : null;
    const slaOnTimePct =
      agg.totalAssigned > 0
        ? Math.max(0, Math.round(((agg.totalAssigned - agg.firstRespOverdueCount) / agg.totalAssigned) * 1000) / 10)
        : 100;
    return {
      key: agg.key,
      technicianId: agg.id,
      technicianName: agg.name,
      email: agg.email,
      totalAssigned: agg.totalAssigned,
      respondedCount: agg.respondedLatencies.length,
      avgFirstResponseMs,
      slaOnTimePct,
      firstResponseOverdueCount: agg.firstRespOverdueCount,
      activeOverdueCount: agg.activeOverdueCount,
    };
  });

  rawRows.sort((a, b) => {
    if (b.slaOnTimePct !== a.slaOnTimePct) return b.slaOnTimePct - a.slaOnTimePct;
    if (a.avgFirstResponseMs !== null && b.avgFirstResponseMs !== null) {
      return a.avgFirstResponseMs - b.avgFirstResponseMs;
    }
    if (a.avgFirstResponseMs !== null) return -1;
    if (b.avgFirstResponseMs !== null) return 1;
    return a.technicianName.localeCompare(b.technicianName);
  });

  const timed = rawRows.filter((r) => r.avgFirstResponseMs !== null).sort((a, b) => a.avgFirstResponseMs! - b.avgFirstResponseMs!);
  const fastestKey = timed[0]?.key || null;
  const breached = rawRows
    .filter((r) => r.firstResponseOverdueCount > 0 || r.activeOverdueCount > 0)
    .sort((a, b) => b.firstResponseOverdueCount + b.activeOverdueCount - (a.firstResponseOverdueCount + a.activeOverdueCount));
  const breachRiskKey =
    breached[0] && breached[0].key !== fastestKey ? breached[0].key : null;

  const technicians = rawRows.map((r, idx) => ({
    ...r,
    rank: idx + 1,
    badge: (r.key === fastestKey
      ? 'fastest'
      : r.key === breachRiskKey
      ? 'breach_risk'
      : 'normal') as 'fastest' | 'breach_risk' | 'normal',
  }));

  const totalAssignedAll = rawRows.reduce((s, r) => s + r.totalAssigned, 0);
  const overallAvgResponseMs =
    allLatencies.length > 0
      ? Math.round(allLatencies.reduce((s, v) => s + v, 0) / allLatencies.length)
      : null;
  const overallSlaCompliancePct =
    totalAssignedAll > 0
      ? Math.max(0, Math.round(((totalAssignedAll - totalBreachedTickets) / totalAssignedAll) * 1000) / 10)
      : 100;

  return {
    ...base,
    overallAvgResponseMs,
    overallSlaCompliancePct,
    totalRespondedTickets,
    totalBreachedTickets,
    fastestKey,
    breachRiskKey,
    technicians,
  };
}

export function buildSdpTechnicianArenaWidgetData(
  dataset: SdpCompetitiveDataset,
  options: {
    timeframe?: ManageEngineSdpDateRangePreset;
    minDateMs?: number | null;
    maxDateMs?: number | null;
    technicians?: string[];
  }
): SdpTechnicianArenaWidgetData {
  const tf = options.timeframe || '7d';
  const minDateMs = options.minDateMs ?? null;
  const maxDateMs = options.maxDateMs ?? null;

  const { base, matchesSelectedTech, resolveCanonicalKey, selectedRoster } =
    buildSdpCompetitiveMeta(dataset, tf, minDateMs, maxDateMs, options.technicians || []);

  type Agg = {
    key: string;
    id: string;
    name: string;
    email: string;
    resolvedCount: number;
    slaOnTimeResolved: number;
    resDurs: number[];
    respDurs: number[];
    handledInWindow: number;
    reopenedCount: number;
    activeQueueCount: number;
    overdueCount: number;
  };

  const map = new Map<string, Agg>();
  if ((options.technicians || []).length > 0) {
    for (const sr of selectedRoster) {
      map.set(sr.key, {
        key: sr.key,
        id: sr.id,
        name: sr.name,
        email: sr.email,
        resolvedCount: 0,
        slaOnTimeResolved: 0,
        resDurs: [],
        respDurs: [],
        handledInWindow: 0,
        reopenedCount: 0,
        activeQueueCount: 0,
        overdueCount: 0,
      });
    }
  }

  let totalResolved = 0;
  let totalReopened = 0;

  for (const tk of dataset.tickets) {
    if (!matchesSelectedTech(tk.isUnassigned, tk.technicianName, tk.technicianId, tk.technicianEmail)) {
      continue;
    }

    const effResolved = tk.resolvedAtMs ?? tk.lastUpdatedAtMs ?? tk.createdAtMs;
    const touchMs = effResolved ?? tk.createdAtMs;
    const createdInWin = isTsInWindow(tk.createdAtMs, minDateMs, maxDateMs);
    const resolvedInWin = tk.isClosed && isTsInWindow(effResolved, minDateMs, maxDateMs);
    const reopenedInWin = tk.isReopened && isTsInWindow(tk.reopenedAtMs ?? touchMs, minDateMs, maxDateMs);
    const touchedInWin = isTsInWindow(touchMs, minDateMs, maxDateMs);

    if (!tk.isClosed && !createdInWin && !reopenedInWin && !touchedInWin) continue;

    const key = resolveCanonicalKey(tk.technicianName, tk.technicianId, tk.technicianEmail, false);
    let agg = map.get(key);
    if (!agg) {
      agg = {
        key,
        id: tk.technicianId,
        name: tk.technicianName,
        email: tk.technicianEmail,
        resolvedCount: 0,
        slaOnTimeResolved: 0,
        resDurs: [],
        respDurs: [],
        handledInWindow: 0,
        reopenedCount: 0,
        activeQueueCount: 0,
        overdueCount: 0,
      };
      map.set(key, agg);
    }

    if (!tk.isClosed) {
      agg.activeQueueCount++;
      if (tk.isOverdue) agg.overdueCount++;
    }
    if (resolvedInWin) {
      agg.resolvedCount++;
      totalResolved++;
      const onTime =
        tk.dueByAtMs !== null && effResolved ? effResolved <= tk.dueByAtMs : !tk.isOverdue;
      if (onTime) agg.slaOnTimeResolved++;
      if (tk.createdAtMs && tk.resolvedAtMs !== null && tk.resolvedAtMs >= tk.createdAtMs) {
        agg.resDurs.push(tk.resolvedAtMs - tk.createdAtMs);
      }
    }
    if (createdInWin && tk.createdAtMs && tk.firstResponseAtMs && tk.firstResponseAtMs >= tk.createdAtMs) {
      agg.respDurs.push(tk.firstResponseAtMs - tk.createdAtMs);
    }
    if (resolvedInWin || createdInWin || reopenedInWin) {
      agg.handledInWindow++;
    }
    if (reopenedInWin) {
      agg.reopenedCount++;
      totalReopened++;
    }
  }

  const aggs = Array.from(map.values());
  const maxResolved = Math.max(0, ...aggs.map((a) => a.resolvedCount));
  const avgResList = aggs
    .map((a) => (a.resDurs.length > 0 ? a.resDurs.reduce((s, v) => s + v, 0) / a.resDurs.length : null))
    .filter((v): v is number => v !== null && v > 0);
  const fastestAvgRes = avgResList.length > 0 ? Math.min(...avgResList) : null;

  const scored = aggs.map((agg) => {
    const avgResMs =
      agg.resDurs.length > 0
        ? Math.round(agg.resDurs.reduce((s, v) => s + v, 0) / agg.resDurs.length)
        : null;
    const avgRespMs =
      agg.respDurs.length > 0
        ? Math.round(agg.respDurs.reduce((s, v) => s + v, 0) / agg.respDurs.length)
        : null;
    const slaOnTimePct =
      agg.resolvedCount > 0 ? pct(agg.slaOnTimeResolved, agg.resolvedCount) : 100;
    const reopenRatePct = pct(agg.reopenedCount, Math.max(1, agg.handledInWindow));

    const volPts = maxResolved > 0 ? (agg.resolvedCount / maxResolved) * 40 : 0;
    const speedPts =
      avgResMs !== null && fastestAvgRes !== null && avgResMs > 0
        ? Math.min(25, (fastestAvgRes / avgResMs) * 25)
        : 0;
    const slaPts = agg.resolvedCount > 0 ? (slaOnTimePct / 100) * 25 : 0;
    const qualityPts = agg.handledInWindow > 0 ? Math.max(0, 10 - reopenRatePct * 0.5) : 0;
    const overduePenalty = Math.min(15, agg.overdueCount * 3);
    const rawScore = Math.max(0, Math.min(100, volPts + speedPts + slaPts + qualityPts - overduePenalty));

    return {
      key: agg.key,
      technicianId: agg.id,
      technicianName: agg.name,
      email: agg.email,
      score: Math.round(rawScore * 10) / 10,
      resolvedCount: agg.resolvedCount,
      avgResolutionMs: avgResMs,
      avgFirstResponseMs: avgRespMs,
      slaOnTimePct,
      reopenedCount: agg.reopenedCount,
      activeQueueCount: agg.activeQueueCount,
      overdueCount: agg.overdueCount,
    };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.resolvedCount - a.resolvedCount ||
      a.reopenedCount - b.reopenedCount ||
      (a.avgResolutionMs ?? Number.MAX_SAFE_INTEGER) - (b.avgResolutionMs ?? Number.MAX_SAFE_INTEGER) ||
      a.technicianName.localeCompare(b.technicianName)
  );

  const championKey = scored[0] && scored[0].score > 0 ? scored[0].key : null;
  const lastRow = scored[scored.length - 1];
  const attentionKey =
    scored.length >= 2 && lastRow && scored[0] && lastRow.score < scored[0].score
      ? lastRow.key
      : null;

  const technicians = scored.map((r, idx) => {
    let badge: 'champion' | 'podium_2' | 'podium_3' | 'attention' | 'normal' = 'normal';
    if (idx === 0 && r.score > 0) badge = 'champion';
    else if (idx === 1 && r.score > 0) badge = 'podium_2';
    else if (idx === 2 && r.score > 0) badge = 'podium_3';
    else if (r.key === attentionKey) badge = 'attention';
    return {
      ...r,
      rank: idx + 1,
      badge,
    };
  });

  return {
    ...base,
    totalResolved,
    totalReopened,
    championKey,
    attentionKey,
    technicians,
  };
}



