import {
  InvokeExternalApiResponse,
  invokeExternalApiConnector,
  isPrivateOrLocalHost,
  unwrapNetworkError,
  validateExternalApiUrl,
} from './externalApiService';
import { listExternalApiIntegrationsRawFromDb } from './db';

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
  isClosed?: boolean;
  bucket?: SdpStatusBucket;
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
  lastResponseSource: 'responded_time' | 'last_updated_time' | 'created_time' | 'none';
  lastUpdatedAt: string | null;
  lastUpdatedAtMs: number | null;
  dueByAt: string | null;
  dueByAtMs: number | null;
  isOverdue: boolean;
  isFirstResponseOverdue: boolean;
  hasNotes: boolean;
  hasConversation: boolean;
  hasUnrepliedResponse: boolean;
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
const ASSETS_BATCH_CACHE_TTL_MS = 120_000;
const CATALOG_CACHE_TTL_MS = 5 * 60_000;

const overviewCache = new Map<
  string,
  {
    expiresAt: number;
    payload: SdpOverviewPayload;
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

const assetsOverviewCache = new Map<
  string,
  {
    expiresAt: number;
    payload: SdpAssetsOverviewPayload;
  }
>();

export function invalidateSdpOverviewCache(connectorId?: string): void {
  if (!connectorId) {
    overviewCache.clear();
    assetsOverviewCache.clear();
    catalogCache.clear();
    return;
  }
  for (const key of overviewCache.keys()) {
    if (key.startsWith(`${connectorId}::`)) {
      overviewCache.delete(key);
    }
  }
  for (const key of assetsOverviewCache.keys()) {
    if (key.startsWith(`${connectorId}::`)) {
      assetsOverviewCache.delete(key);
    }
  }
  catalogCache.delete(connectorId);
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
      const parsed = Date.parse(trimmed);
      if (Number.isFinite(parsed) && parsed > 0) {
        ms = parsed;
      }
    }
  }

  if (ms === null && displayVal) {
    const parsed = Date.parse(displayVal);
    if (Number.isFinite(parsed) && parsed > 0) {
      ms = parsed;
    }
  }

  const iso = ms !== null ? new Date(ms).toISOString() : null;
  return {
    iso,
    ms,
    display: displayVal || (iso ? iso.slice(0, 16).replace('T', ' ') : ''),
  };
}

function classifyStatusBucket(statusName: string, stopTimer?: boolean): SdpStatusBucket {
  const s = statusName.trim().toLowerCase();
  if (!s) return 'other';
  if (/(close|closed|cancel|cancelled|canceled|reject|rejected|بسته|لغو)/i.test(s)) {
    return 'closed';
  }
  if (/(resolv|resolved|complete|completed|done|حل شده|رفع شده)/i.test(s)) {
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
  const requester = {
    id: String(reqObj?.id ?? reqObj?.email_id ?? reqObj?.name ?? '').trim(),
    name: String(reqObj?.name ?? raw?.requester ?? '-').trim() || '-',
    email: reqObj?.email_id ? String(reqObj.email_id).trim() : undefined,
    department: reqObj?.department?.name ? String(reqObj.department.name).trim() : undefined,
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
  const responded = parseSdpTimestamp(raw?.responded_time);
  const lastUpdated = parseSdpTimestamp(raw?.last_updated_time ?? raw?.updated_time);
  const dueBy = parseSdpTimestamp(raw?.due_by_time);

  // Last Response resolution order:
  // 1) responded_time (first/latest response timestamp in SDP)
  // 2) last_updated_time (updated when requester/tech replies or ticket updates)
  // 3) none (explicitly show "No response yet" if neither differs or responded_time missing)
  let lastResponseAt: string | null = null;
  let lastResponseAtMs: number | null = null;
  let lastResponseDisplay = '';
  let lastResponseSource: SdpTicketItem['lastResponseSource'] = 'none';

  if (responded.ms && lastUpdated.ms) {
    if (lastUpdated.ms >= responded.ms) {
      lastResponseAt = lastUpdated.iso;
      lastResponseAtMs = lastUpdated.ms;
      lastResponseDisplay = lastUpdated.display;
      lastResponseSource = lastUpdated.ms === responded.ms ? 'responded_time' : 'last_updated_time';
    } else {
      lastResponseAt = responded.iso;
      lastResponseAtMs = responded.ms;
      lastResponseDisplay = responded.display;
      lastResponseSource = 'responded_time';
    }
  } else if (responded.ms) {
    lastResponseAt = responded.iso;
    lastResponseAtMs = responded.ms;
    lastResponseDisplay = responded.display;
    lastResponseSource = 'responded_time';
  } else if (lastUpdated.ms && (!created.ms || lastUpdated.ms > created.ms)) {
    lastResponseAt = lastUpdated.iso;
    lastResponseAtMs = lastUpdated.ms;
    lastResponseDisplay = lastUpdated.display;
    lastResponseSource = 'last_updated_time';
  }

  const isOverdue = Boolean(raw?.is_overdue);
  const isFirstResponseOverdue = Boolean(raw?.is_first_response_overdue);
  const hasNotes = Boolean(raw?.has_notes);
  const hasConversation = Boolean(raw?.has_conversation);
  const hasUnrepliedResponse = !responded.ms && !isClosed;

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
  };
}

function buildSdpInputQuery(listInfo: Record<string, any>): Record<string, string> {
  return {
    input_data: JSON.stringify({ list_info: listInfo }),
  };
}

async function fetchSdpLookupList(
  connectorId: string,
  relativePath: string,
  collectionKey: string,
  rowCount = 200,
  timeoutMs = 5500
): Promise<any[]> {
  try {
    let resp = await invokeExternalApiConnector<any>(connectorId, {
      method: 'GET',
      relativePath,
      query: buildSdpInputQuery({
        row_count: rowCount,
        start_index: 1,
      }),
      headers: {
        Accept: SDP_ACCEPT_HEADER,
      },
      timeoutMs,
    });
    if ((!resp.ok || !Array.isArray(resp.data?.[collectionKey])) && (resp.httpCode === 400 || resp.httpCode === 404 || resp.httpCode === 406)) {
      resp = await invokeExternalApiConnector<any>(connectorId, {
        method: 'GET',
        relativePath,
        headers: {
          Accept: SDP_ACCEPT_HEADER,
        },
        timeoutMs,
      });
    }
    if (!resp.ok || !resp.data) return [];
    const list = resp.data[collectionKey];
    return Array.isArray(list) ? list : [];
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
  if (deadlineAt - Date.now() < 3000) {
    return { techs: [], statuses: [], priorities: [], groups: [] };
  }

  // Query in gentle pairs of 2 instead of firing 5 concurrent sockets against SDP
  const perCallTimeout = Math.min(5500, Math.max(2500, deadlineAt - Date.now() - 500));
  const [techs, statuses] = await Promise.all([
    fetchSdpLookupList(connectorId, '/api/v3/technicians', 'technicians', 300, perCallTimeout),
    fetchSdpLookupList(connectorId, '/api/v3/statuses', 'statuses', 100, perCallTimeout),
  ]);

  let priorities: any[] = [];
  let groups: any[] = [];
  if (deadlineAt - Date.now() >= 2500) {
    const secondTimeout = Math.min(5500, Math.max(2500, deadlineAt - Date.now() - 400));
    [priorities, groups] = await Promise.all([
      fetchSdpLookupList(connectorId, '/api/v3/priorities', 'priorities', 100, secondTimeout),
      fetchSdpLookupList(connectorId, '/api/v3/groups', 'groups', 150, secondTimeout),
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

export async function fetchSdpOverview(params: {
  connectorId: string;
  maxTickets?: number;
  forceRefresh?: boolean;
}): Promise<SdpOverviewPayload> {
  const startedAt = Date.now();
  const OVERALL_DEADLINE_MS = 18_000;
  const deadlineAt = startedAt + OVERALL_DEADLINE_MS;
  const maxTickets = Math.min(1000, Math.max(50, Number(params.maxTickets) || 100));
  const cacheKey = `${params.connectorId}::${maxTickets}`;

  if (!params.forceRefresh) {
    const cached = overviewCache.get(cacheKey);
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
  const pageSize = Math.min(100, maxTickets);
  const maxPages = Math.ceil(maxTickets / pageSize);
  const rawRequests: any[] = [];
  const seenIds = new Set<string>();
  let totalAvailableInSdp = 0;
  let truncated = false;

  // Progressive page-1 query:
  // 1) Sorted list_info (omits expensive get_total_count: true that slows huge SDP DBs)
  // 2) Minimal list_info fallback (for SDP instances rejecting sort_field)
  // 3) Bare GET /api/v3/requests (identical to Settings -> API -> Test)
  type QueryMode = 'sorted' | 'minimal' | 'bare';
  let activeQueryMode: QueryMode = 'sorted';

  const runRequestsPage = async (mode: QueryMode, startIndex: number, timeoutMs: number) => {
    const query =
      mode === 'sorted'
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

    return invokeExternalApiConnector<any>(connector.id, {
      method: 'GET',
      relativePath: '/api/v3/requests',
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

  let firstPageResp: InvokeExternalApiResponse<any>;
  try {
    firstPageResp = await runRequestsPage('sorted', 1, 13000);
    if (shouldFallbackQuery(firstPageResp)) {
      const minimalResp = await runRequestsPage('minimal', 1, 10000);
      if (minimalResp.ok && !extractSdpResponseError(minimalResp.data, minimalResp.httpCode, minimalResp.rawText) && minimalResp.data) {
        firstPageResp = minimalResp;
        activeQueryMode = 'minimal';
      } else if (shouldFallbackQuery(minimalResp)) {
        const bareResp = await runRequestsPage('bare', 1, 10000);
        firstPageResp = bareResp;
        activeQueryMode = 'bare';
      } else {
        firstPageResp = minimalResp;
      }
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
      'Failed to load tickets from ManageEngine ServiceDesk Plus',
      'خطای دریافت تیکت‌ها از ManageEngine ServiceDesk Plus',
      connector.authType
    );
  }

  const firstList: any[] = Array.isArray(firstPageResp.data.requests)
    ? firstPageResp.data.requests
    : firstPageResp.data.request
    ? [firstPageResp.data.request]
    : [];
  const firstListInfo = firstPageResp.data.list_info || {};
  totalAvailableInSdp = Number(firstListInfo.total_count ?? firstList.length) || firstList.length;

  for (const r of firstList) {
    const rid = String(r?.id ?? r?.workorderid ?? '').trim();
    if (!rid || seenIds.has(rid)) continue;
    seenIds.add(rid);
    rawRequests.push(r);
  }

  let hasMore =
    activeQueryMode !== 'bare' &&
    (Boolean(firstListInfo.has_more_rows) ||
      (firstList.length >= pageSize && rawRequests.length < maxTickets));

  for (let page = 2; page <= maxPages && hasMore && rawRequests.length < maxTickets; page++) {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs < 3500) {
      warnings.push(
        `Loaded ${rawRequests.length} recent tickets cleanly within the fast-response budget (SDP took too long for page ${page}).`
      );
      truncated = true;
      break;
    }
    const startIndex = (page - 1) * pageSize + 1;
    try {
      const pageResp = await runRequestsPage(
        activeQueryMode,
        startIndex,
        Math.min(9000, Math.max(3000, remainingMs - 1500))
      );
      if (!pageResp.ok || !Array.isArray(pageResp.data?.requests)) {
        warnings.push(`Stopped pagination cleanly at page ${page} (HTTP ${pageResp.httpCode}).`);
        break;
      }
      const rows = pageResp.data.requests;
      let addedOnPage = 0;
      for (const r of rows) {
        const rid = String(r?.id ?? r?.workorderid ?? '').trim();
        if (!rid || seenIds.has(rid)) continue;
        seenIds.add(rid);
        rawRequests.push(r);
        addedOnPage++;
        if (rawRequests.length >= maxTickets) break;
      }
      const pInfo = pageResp.data.list_info || {};
      hasMore = addedOnPage > 0 && (Boolean(pInfo.has_more_rows) || rows.length >= pageSize);
    } catch (pageErr: any) {
      const unwrapped = unwrapNetworkError(pageErr);
      warnings.push(`Pagination warning on page ${page}: ${unwrapped.message || 'timeout'}`);
      break;
    }
  }

  if (totalAvailableInSdp > rawRequests.length) {
    truncated = true;
  }

  const {
    techs: rawTechs,
    statuses: rawStatuses,
    priorities: rawPriorities,
    groups: rawGroups,
  } = await fetchSdpCatalogsCached(connector.id, deadlineAt);

  const tickets = rawRequests.slice(0, maxTickets).map(normalizeSdpTicket);

  // Build Per-Technician Statistics
  const techMap = new Map<
    string,
    {
      stat: SdpTechnicianStat;
      statusMap: Map<string, SdpTechnicianStatusCount>;
      latestMs: number;
    }
  >();

  // Seed technicians from catalog so even 0-ticket technicians show up in assignment dropdown (stats only keep techs with tickets or catalog? Keep techs with >=1 ticket + Unassigned cleanly, and put full catalog in facets)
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

  // Merge catalog facets + observed ticket facets cleanly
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
    techFacetMap.set(name.toLowerCase(), {
      id: String(rt?.id ?? name).trim(),
      name,
      email: rt?.email_id ? String(rt.email_id).trim() : undefined,
    });
  }
  for (const tk of tickets) {
    if (tk.technician.isUnassigned) continue;
    const key = tk.technician.name.toLowerCase();
    if (!techFacetMap.has(key)) {
      techFacetMap.set(key, {
        id: tk.technician.id,
        name: tk.technician.name,
        email: tk.technician.email,
      });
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

  const payload: SdpOverviewPayload = {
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
      active: totalOpen + totalInProgress + totalOnHold + (tickets.length - totalOpen - totalInProgress - totalOnHold - totalResolvedClosed),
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
  };

  overviewCache.set(cacheKey, {
    expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
    payload,
  });

  return payload;
}

export async function fetchSdpTicketDetail(params: {
  connectorId: string;
  requestId: string;
}): Promise<SdpTicketDetailPayload> {
  const cleanId = String(params.requestId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) {
    throw new SdpApiServiceError('Invalid ServiceDesk Plus ticket ID.', 400, 'شناسه تیکت معتبر نیست.');
  }

  const warnings: string[] = [];
  let reqResp: InvokeExternalApiResponse<any>;
  let convResp: InvokeExternalApiResponse<any> | null = null;
  let notesResp: InvokeExternalApiResponse<any> | null = null;
  try {
    [reqResp, convResp, notesResp] = await Promise.all([
      invokeExternalApiConnector<any>(params.connectorId, {
        method: 'GET',
        relativePath: `/api/v3/requests/${encodeURIComponent(cleanId)}`,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 14000,
      }),
      invokeExternalApiConnector<any>(params.connectorId, {
        method: 'GET',
        relativePath: `/api/v3/requests/${encodeURIComponent(cleanId)}/conversations`,
        query: buildSdpInputQuery({ row_count: 50, start_index: 1 }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 10000,
      }).catch(() => null),
      invokeExternalApiConnector<any>(params.connectorId, {
        method: 'GET',
        relativePath: `/api/v3/requests/${encodeURIComponent(cleanId)}/notes`,
        query: buildSdpInputQuery({ row_count: 50, start_index: 1 }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 10000,
      }).catch(() => null),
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

  const conversations: SdpConversationEntry[] = [];
  if (convResp && convResp.ok && Array.isArray(convResp.data?.conversations)) {
    for (const c of convResp.data.conversations) {
      const ts = parseSdpTimestamp(c?.created_time ?? c?.sent_time);
      const fromObj = c?.from && typeof c.from === 'object' ? c.from : c?.sender || {};
      const senderName = String(
        fromObj?.name || c?.sender_name || fromObj?.email_id || 'System'
      ).trim();
      const senderEmail = String(fromObj?.email_id || '').trim();
      const toRaw = Array.isArray(c?.to) ? c.to : [];
      const toEmails = toRaw
        .map((x: any) => String(typeof x === 'string' ? x : x?.email_id || x?.name || '').trim())
        .filter(Boolean);

      conversations.push({
        id: String(c?.id || `${ts.ms || conversations.length}`),
        type: String(c?.type || '').toLowerCase().includes('notification') ? 'notification' : 'reply',
        senderName,
        senderEmail,
        toEmails,
        subject: htmlToSafePlainText(c?.subject || '', 240),
        content: htmlToSafePlainText(c?.description ?? c?.content ?? '', 8000),
        createdAt: ts.iso,
        createdAtMs: ts.ms,
        createdDisplay: ts.display,
        isTechnician: Boolean(fromObj?.is_technician ?? c?.is_technician),
      });
    }
  } else if (convResp && !convResp.ok) {
    warnings.push(`Conversations endpoint returned HTTP ${convResp.httpCode}`);
  }

  const notes: SdpNoteEntry[] = [];
  if (notesResp && notesResp.ok && Array.isArray(notesResp.data?.notes)) {
    for (const n of notesResp.data.notes) {
      const ts = parseSdpTimestamp(n?.added_time ?? n?.created_time);
      notes.push({
        id: String(n?.id || `${ts.ms || notes.length}`),
        addedBy: String(n?.added_by?.name || n?.created_by?.name || 'Technician').trim(),
        content: htmlToSafePlainText(n?.description ?? n?.content ?? '', 8000),
        createdAt: ts.iso,
        createdAtMs: ts.ms,
        createdDisplay: ts.display,
        showToRequester: Boolean(n?.show_to_requester),
      });
    }
  } else if (notesResp && !notesResp.ok) {
    warnings.push(`Notes endpoint returned HTTP ${notesResp.httpCode}`);
  }

  // Refine lastResponseAt if conversation/note is newer than summary metadata
  const latestConvMs = conversations.reduce(
    (max, item) => (item.createdAtMs && item.createdAtMs > max ? item.createdAtMs : max),
    0
  );
  if (latestConvMs > (ticket.lastResponseAtMs || 0)) {
    ticket.lastResponseAtMs = latestConvMs;
    ticket.lastResponseAt = new Date(latestConvMs).toISOString();
    ticket.lastResponseDisplay =
      conversations.find((c) => c.createdAtMs === latestConvMs)?.createdDisplay ||
      ticket.lastResponseAt.slice(0, 16).replace('T', ' ');
    ticket.hasUnrepliedResponse = false;
  }

  conversations.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  notes.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));

  return {
    ticket,
    description,
    resolution,
    conversations,
    notes,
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
}

export interface SdpAssetFacetItem {
  id: string;
  name: string;
  count: number;
  email?: string;
  department?: string;
  bucket?: SdpAssetStateBucket;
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
  details: string;
}

export interface SdpAssetCustodyHolderSpan {
  holderName: string;
  fromDisplay: string;
  untilDisplay: string;
  changedBy: string;
  details: string;
}

export interface SdpAssetDetailPayload {
  asset: SdpAssetItem;
  currentHolder: string;
  currentHolderEmail: string;
  previousHolders: SdpAssetCustodyHolderSpan[];
  custodyTimeline: SdpAssetCustodyEvent[];
  allHistoryEvents: SdpAssetCustodyEvent[];
  historySource: 'audit_history' | 'history' | 'cmdb_history' | 'inline' | 'unavailable';
  historySupported: boolean;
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

function extractSdpNamedValue(val: any): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (Array.isArray(val)) {
    return val.map(extractSdpNamedValue).filter(Boolean).join(', ');
  }
  if (typeof val === 'object') {
    if (val.display_value !== undefined) return String(val.display_value).trim();
    if (val.name !== undefined) return String(val.name).trim();
    if (val.value !== undefined && typeof val.value !== 'object') return String(val.value).trim();
    if (val.label !== undefined) return String(val.label).trim();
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
    raw?.serial_number ?? raw?.serial_no ?? raw?.serial ?? raw?.service_tag ?? ''
  ).trim();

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
  const manufacturer =
    extractSdpNamedValue(raw?.manufacturer) ||
    extractSdpNamedValue(raw?.product?.manufacturer) ||
    extractSdpNamedValue(raw?.vendor);
  const model =
    extractSdpNamedValue(raw?.model) ||
    String(raw?.product?.part_no ?? '').trim();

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

function assetMatchesSearchQuery(asset: SdpAssetItem, query: string): boolean {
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
    ...asset.udfPairs.map((u) => `${u.label} ${u.value}`),
  ];
  return fields.some((f) => f && f.toLowerCase().includes(q));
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

  // Fetch remaining pages inside this batch in pairs of 2 concurrently for fast throughput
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

  const payload: SdpAssetsOverviewPayload = {
    connector: {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      baseUrl: connector.baseUrl,
    },
    fetchedAt: new Date().toISOString(),
    latencyMs: Math.max(1, Date.now() - startedAt),
    totalAvailableInSdp,
    loadedCount: assets.length,
    startIndex,
    nextStartIndex,
    hasMore,
    truncated,
    searchApplied: searchTerm,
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
    warnings,
  };

  assetsOverviewCache.set(cacheKey, {
    expiresAt: Date.now() + ASSETS_BATCH_CACHE_TTL_MS,
    payload,
  });

  return payload;
}

function isCustodyFieldOrAction(fieldName: string, action: string, details: string): boolean {
  const combined = `${fieldName} ${action} ${details}`.toLowerCase();
  return /(used[\s_-]?by|assigned[\s_-]?to|associated[\s_-]?user|owner|owned[\s_-]?by|custodian|custody|\buser\b|assign|unassign|transfer|handover|loan)/i.test(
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
        item.time ??
        item.timestamp
    );
    const changedBy = String(
      item.performed_by?.name ??
        item.changed_by?.name ??
        item.user?.name ??
        item.technician?.name ??
        item.performed_by ??
        item.changed_by ??
        'System'
    ).trim();
    const action = String(item.action ?? item.operation ?? item.type ?? 'Updated').trim();

    // Some SDP history entries nest field changes inside item.changes or item.history_diff
    const nestedChanges = Array.isArray(item.changes)
      ? item.changes
      : Array.isArray(item.history_diff)
      ? item.history_diff
      : Array.isArray(item.fields)
      ? item.fields
      : null;

    if (nestedChanges && nestedChanges.length > 0) {
      for (let subIdx = 0; subIdx < nestedChanges.length; subIdx++) {
        const ch = nestedChanges[subIdx];
        const fieldName = String(
          ch?.field ?? ch?.field_name ?? ch?.column ?? ch?.display_name ?? action
        ).trim();
        const fromValue = extractSdpNamedValue(ch?.old_value ?? ch?.from_value ?? ch?.old ?? ch?.previous);
        const toValue = extractSdpNamedValue(ch?.new_value ?? ch?.to_value ?? ch?.new ?? ch?.current);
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
      item.old_value ?? item.from_value ?? item.old_user ?? item.previous_value
    );
    let toValue = extractSdpNamedValue(
      item.new_value ?? item.to_value ?? item.new_user ?? item.current_value
    );
    const details = htmlToSafePlainText(
      item.description ?? item.message ?? item.remarks ?? item.comments ?? '',
      600
    );

    // Extract "from X to Y" pattern if SDP embeds narrative text instead of separate fields
    if (!fromValue && !toValue && details) {
      const m = details.match(/(?:changed|assigned|moved|transferred)\s+from\s+["']?([^"']+?)["']?\s+to\s+["']?([^"'.]+)["']?/i);
      if (m) {
        fromValue = m[1].trim();
        toValue = m[2].trim();
      } else {
        const assignMatch = details.match(/(?:assigned|issued)\s+to\s+["']?([^"'.]+)["']?/i);
        if (assignMatch) {
          toValue = assignMatch[1].trim();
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
  let assetResp: InvokeExternalApiResponse<any>;
  let auditResp: InvokeExternalApiResponse<any> | null = null;
  let historyResp: InvokeExternalApiResponse<any> | null = null;

  try {
    [assetResp, auditResp, historyResp] = await Promise.all([
      invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: `/api/v3/assets/${encodeURIComponent(cleanId)}`,
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 14000,
      }),
      invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: `/api/v3/assets/${encodeURIComponent(cleanId)}/audit_history`,
        query: buildSdpInputQuery({ row_count: 100, start_index: 1 }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 10000,
      }).catch(() => null),
      invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: `/api/v3/assets/${encodeURIComponent(cleanId)}/history`,
        query: buildSdpInputQuery({ row_count: 100, start_index: 1 }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 10000,
      }).catch(() => null),
    ]);
  } catch (err: any) {
    throw classifySdpConnectionError(err, connector.baseUrl);
  }

  const assetErr = extractSdpResponseError(assetResp.data, assetResp.httpCode, assetResp.rawText);
  const rawAsset = assetResp.data?.asset ?? assetResp.data?.cmdb_asset ?? null;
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

  const pickHistoryArray = (resp: InvokeExternalApiResponse<any> | null): any[] => {
    if (!resp || !resp.ok || !resp.data || extractSdpResponseError(resp.data, resp.httpCode, resp.rawText)) {
      return [];
    }
    const d = resp.data;
    const candidates = [
      d.audit_history,
      d.asset_audit_history,
      d.history,
      d.histories,
      d.asset_history,
      d.ci_history,
    ];
    for (const c of candidates) {
      if (Array.isArray(c)) return c;
    }
    return [];
  };

  let historySource: SdpAssetDetailPayload['historySource'] = 'unavailable';
  let rawHistoryRows: any[] = pickHistoryArray(auditResp);
  if (rawHistoryRows.length > 0) {
    historySource = 'audit_history';
  } else {
    rawHistoryRows = pickHistoryArray(historyResp);
    if (rawHistoryRows.length > 0) {
      historySource = 'history';
    }
  }

  // Inline history fallback if embedded on rawAsset
  if (rawHistoryRows.length === 0) {
    const inlineCandidate =
      rawAsset.audit_history ?? rawAsset.history ?? rawAsset.ownership_history ?? null;
    if (Array.isArray(inlineCandidate) && inlineCandidate.length > 0) {
      rawHistoryRows = inlineCandidate;
      historySource = 'inline';
    }
  }

  // CMDB CI history fallback if asset references a CI ID
  if (rawHistoryRows.length === 0 && asset.ciId) {
    try {
      const ciHistResp = await invokeExternalApiConnector<any>(connector.id, {
        method: 'GET',
        relativePath: `/api/v3/cmdb/cis/${encodeURIComponent(asset.ciId)}/audit_history`,
        query: buildSdpInputQuery({ row_count: 100, start_index: 1 }),
        headers: { Accept: SDP_ACCEPT_HEADER },
        timeoutMs: 9000,
      });
      const ciRows = pickHistoryArray(ciHistResp);
      if (ciRows.length > 0) {
        rawHistoryRows = ciRows;
        historySource = 'cmdb_history';
      }
    } catch {
      // keep existing status cleanly
    }
  }

  const auditHttpOk = Boolean(auditResp && auditResp.ok && !extractSdpResponseError(auditResp.data, auditResp.httpCode, auditResp.rawText));
  const histHttpOk = Boolean(historyResp && historyResp.ok && !extractSdpResponseError(historyResp.data, historyResp.httpCode, historyResp.rawText));
  const historySupported = historySource !== 'unavailable' || auditHttpOk || histHttpOk;

  if (!historySupported) {
    const code = auditResp?.httpCode || historyResp?.httpCode || 404;
    warnings.push(
      `ManageEngine ServiceDesk Plus did not expose an Asset Audit History endpoint for this instance/role (HTTP ${code}). Current holder information is live, while past custody transitions require SDP Audit History API access.`
    );
  }

  const allHistoryEvents = parseAssetHistoryItems(rawHistoryRows);
  const custodyTimeline = allHistoryEvents.filter((ev) => ev.isOwnershipChange);

  // Derive chronological previous holders list from custodyTimeline (oldest -> newest)
  const chronologicalCustody = [...custodyTimeline].sort(
    (a, b) => (a.timestampMs ?? 0) - (b.timestampMs ?? 0)
  );
  const holderSpans: SdpAssetCustodyHolderSpan[] = [];
  for (let i = 0; i < chronologicalCustody.length; i++) {
    const ev = chronologicalCustody[i];
    const nextEv = chronologicalCustody[i + 1];
    const fromClean = ev.fromValue.trim();
    const toClean = ev.toValue.trim();
    if (
      fromClean &&
      !/^(none|unassigned|-|null)$/i.test(fromClean) &&
      holderSpans.length === 0
    ) {
      holderSpans.push({
        holderName: fromClean,
        fromDisplay: '',
        untilDisplay: ev.displayTime || ev.timestamp || '',
        changedBy: ev.changedBy,
        details: ev.details,
      });
    }
    if (toClean && !/^(none|unassigned|-|null)$/i.test(toClean)) {
      holderSpans.push({
        holderName: toClean,
        fromDisplay: ev.displayTime || ev.timestamp || '',
        untilDisplay: nextEv ? nextEv.displayTime || nextEv.timestamp || '' : 'CURRENT',
        changedBy: ev.changedBy,
        details: ev.details,
      });
    }
  }

  // Reverse so newest holder comes first, and deduplicate exact consecutive repeats if needed
  const previousHolders = [...holderSpans].reverse();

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
  ];
  for (const [key, label] of interestingKeys) {
    const val = rawAsset[key];
    if (val === null || val === undefined) continue;
    if (typeof val === 'object') {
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
    rawFields,
    warnings,
  };
}

