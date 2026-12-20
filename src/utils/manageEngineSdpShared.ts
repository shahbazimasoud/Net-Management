import { AuthUser } from '../context/AuthContext';
import {
  ManageEngineSdpDateRangePreset,
  ManageEngineSdpFilterState,
  ManageEngineSdpSavedPreset,
  ManageEngineSdpUserPreferences,
  SdpApprovalState,
  SdpReportDraftConfig,
  SdpRowAlertTimeUnit,
  SdpStatusBucket,
  SdpTicketItem,
} from '../types';

export const DEFAULT_SDP_FILTERS: ManageEngineSdpFilterState = {
  search: '',
  statuses: [],
  technicians: [],
  priorities: [],
  groups: [],
  overdueOnly: false,
  unassignedOnly: false,
  unansweredOnly: false,
  hideClosed: false,
  dateField: 'created',
  dateRangePreset: 'all',
  dateFrom: '',
  dateTo: '',
  sortBy: 'created_desc',
  alertCreatedOlderThanValue: null,
  alertCreatedOlderThanUnit: 'hours',
  alertLastResponseOlderThanValue: null,
  alertLastResponseOlderThanUnit: 'hours',
};

export const ALLOWED_SDP_REFRESH_INTERVALS = new Set<number>([0, 30, 60, 120, 300, 600, 900]);

export function sanitizeSdpMaxTickets(raw: unknown): number {
  if (
    raw === -1 ||
    raw === '-1' ||
    raw === 0 ||
    raw === '0' ||
    String(raw ?? '').trim().toLowerCase() === 'all'
  ) {
    return -1;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 100;
  if (parsed < 0) return -1;
  return Math.min(100_000, Math.max(50, Math.round(parsed)));
}

export const DEFAULT_SDP_PREFS: ManageEngineSdpUserPreferences = {
  selectedConnectorId: '',
  maxTickets: 100,
  refreshIntervalSec: 300,
  refreshDefaultApplied: true,
  rememberFilters: true,
  activeFilters: DEFAULT_SDP_FILTERS,
  savedPresets: [],
  activePresetId: null,
  visibleDashboardTechnicians: [],
  surveyQueryReportId: '',
};

const VALID_DATE_RANGE_PRESETS = new Set<ManageEngineSdpDateRangePreset>([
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
  'custom',
]);

export function computeClientDateBounds(
  f: Pick<ManageEngineSdpFilterState, 'dateRangePreset' | 'dateFrom' | 'dateTo'>
): { minDateMs: number | null; maxDateMs: number | null } {
  const nowMs = Date.now();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayStartMs = startOfToday.getTime();

  let minDateMs: number | null = null;
  let maxDateMs: number | null = null;
  if (f.dateRangePreset === 'today') {
    minDateMs = todayStartMs;
  } else if (f.dateRangePreset === 'yesterday') {
    minDateMs = todayStartMs - 86_400_000;
    maxDateMs = todayStartMs - 1;
  } else if (f.dateRangePreset === '7d') {
    minDateMs = nowMs - 7 * 86_400_000;
  } else if (f.dateRangePreset === '14d') {
    minDateMs = nowMs - 14 * 86_400_000;
  } else if (f.dateRangePreset === '30d') {
    minDateMs = nowMs - 30 * 86_400_000;
  } else if (f.dateRangePreset === '60d') {
    minDateMs = nowMs - 60 * 86_400_000;
  } else if (f.dateRangePreset === '90d') {
    minDateMs = nowMs - 90 * 86_400_000;
  } else if (f.dateRangePreset === '180d') {
    minDateMs = nowMs - 180 * 86_400_000;
  } else if (f.dateRangePreset === '270d') {
    minDateMs = nowMs - 270 * 86_400_000;
  } else if (f.dateRangePreset === '1y') {
    minDateMs = nowMs - 365 * 86_400_000;
  } else if (f.dateRangePreset === '2y') {
    minDateMs = nowMs - 730 * 86_400_000;
  } else if (f.dateRangePreset === 'custom') {
    if (f.dateFrom) {
      const d = Date.parse(`${f.dateFrom}T00:00:00`);
      if (Number.isFinite(d)) minDateMs = d;
    }
    if (f.dateTo) {
      const d = Date.parse(`${f.dateTo}T23:59:59.999`);
      if (Number.isFinite(d)) maxDateMs = d;
    }
  }
  return { minDateMs, maxDateMs };
}

export function sanitizeAlertThresholdValue(raw: unknown): number | null {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(100_000, Math.round(n * 100) / 100);
}

export function sanitizeAlertThresholdUnit(raw: unknown): SdpRowAlertTimeUnit {
  if (raw === 'minutes' || raw === 'days') return raw;
  return 'hours';
}

export function sanitizeSdpFilterState(raw: any): ManageEngineSdpFilterState {
  const f = raw && typeof raw === 'object' ? raw : {};
  const presetRaw = String(f.dateRangePreset || '') as ManageEngineSdpDateRangePreset;
  return {
    search: typeof f.search === 'string' ? f.search : '',
    statuses: Array.isArray(f.statuses) ? f.statuses.map(String).filter(Boolean) : [],
    technicians: Array.isArray(f.technicians) ? f.technicians.map(String).filter(Boolean) : [],
    priorities: Array.isArray(f.priorities) ? f.priorities.map(String).filter(Boolean) : [],
    groups: Array.isArray(f.groups) ? f.groups.map(String).filter(Boolean) : [],
    overdueOnly: Boolean(f.overdueOnly),
    unassignedOnly: Boolean(f.unassignedOnly),
    unansweredOnly: Boolean(f.unansweredOnly),
    hideClosed: Boolean(f.hideClosed),
    dateField: f.dateField === 'lastResponse' ? 'lastResponse' : 'created',
    dateRangePreset: VALID_DATE_RANGE_PRESETS.has(presetRaw) ? presetRaw : 'all',
    dateFrom: typeof f.dateFrom === 'string' ? f.dateFrom : '',
    dateTo: typeof f.dateTo === 'string' ? f.dateTo : '',
    sortBy:
      f.sortBy === 'created_asc' ||
      f.sortBy === 'last_response_desc' ||
      f.sortBy === 'last_response_asc' ||
      f.sortBy === 'id_desc'
        ? f.sortBy
        : 'created_desc',
    alertCreatedOlderThanValue: sanitizeAlertThresholdValue(f.alertCreatedOlderThanValue),
    alertCreatedOlderThanUnit: sanitizeAlertThresholdUnit(f.alertCreatedOlderThanUnit),
    alertLastResponseOlderThanValue: sanitizeAlertThresholdValue(
      f.alertLastResponseOlderThanValue
    ),
    alertLastResponseOlderThanUnit: sanitizeAlertThresholdUnit(f.alertLastResponseOlderThanUnit),
  };
}

export function sanitizeSdpPrefs(raw: any): ManageEngineSdpUserPreferences {
  const p = raw && typeof raw === 'object' ? raw : {};
  const savedPresets: ManageEngineSdpSavedPreset[] = Array.isArray(p.savedPresets)
    ? p.savedPresets
        .filter((x: any) => x && typeof x === 'object' && x.id && x.name)
        .map((x: any) => ({
          id: String(x.id),
          name: String(x.name).slice(0, 80),
          filters: sanitizeSdpFilterState(x.filters),
          isDefault: Boolean(x.isDefault),
          updatedAt: String(x.updatedAt || new Date().toISOString()),
        }))
    : [];

  const rawInterval = Number(p.refreshIntervalSec);
  const parsedInterval = ALLOWED_SDP_REFRESH_INTERVALS.has(rawInterval)
    ? (rawInterval as ManageEngineSdpUserPreferences['refreshIntervalSec'])
    : 300;
  const effectiveInterval =
    !p.refreshDefaultApplied && parsedInterval === 0 ? 300 : parsedInterval;

  return {
    selectedConnectorId: typeof p.selectedConnectorId === 'string' ? p.selectedConnectorId : '',
    maxTickets: sanitizeSdpMaxTickets(p.maxTickets),
    refreshIntervalSec: effectiveInterval,
    refreshDefaultApplied: true,
    rememberFilters: p.rememberFilters !== false,
    activeFilters: sanitizeSdpFilterState(p.activeFilters),
    savedPresets,
    activePresetId: p.activePresetId ? String(p.activePresetId) : null,
    visibleDashboardTechnicians: Array.isArray(p.visibleDashboardTechnicians)
      ? Array.from(
          new Set<string>(
            p.visibleDashboardTechnicians
              .map((v: any) => String(v || '').trim())
              .filter(Boolean)
          )
        ).slice(0, 200)
      : [],
    surveyQueryReportId:
      typeof p.surveyQueryReportId === 'string' ? p.surveyQueryReportId.trim().slice(0, 80) : '',
    updatedAt: p.updatedAt || null,
  };
}

export function getSdpPrefsLocalStorageKey(user?: AuthUser | null): string {
  const id = String(user?.id || user?.username || 'anon')
    .trim()
    .toLowerCase();
  return `nettopo_manageengine_sdp_prefs_${id}`;
}

export function formatSdpDateTime(
  iso: string | null,
  fallbackDisplay: string,
  isEn: boolean
): string {
  if (iso) {
    const d = new Date(iso);
    if (Number.isFinite(d.getTime())) {
      try {
        return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
      } catch {
        return d.toISOString().slice(0, 16).replace('T', ' ');
      }
    }
  }
  return fallbackDisplay || '—';
}

export function formatRelativeAge(ms: number | null, isEn: boolean): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return isEn ? 'just now' : 'لحظاتی پیش';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isEn ? `${mins}m ago` : `${mins} دقیقه پیش`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isEn ? `${hrs}h ago` : `${hrs} ساعت پیش`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return isEn ? `${days}d ago` : `${days} روز پیش`;
  const months = Math.floor(days / 30);
  return isEn ? `${months}mo ago` : `${months} ماه پیش`;
}

export function getStatusBadgeClasses(bucket: SdpStatusBucket, isLightMode: boolean): string {
  switch (bucket) {
    case 'open':
      return isLightMode
        ? 'bg-sky-50 text-sky-700 border-sky-200'
        : 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'in_progress':
      return isLightMode
        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
        : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
    case 'on_hold':
      return isLightMode
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'resolved':
      return isLightMode
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'closed':
      return isLightMode
        ? 'bg-slate-100 text-slate-600 border-slate-200'
        : 'bg-slate-800 text-slate-300 border-slate-700';
    default:
      return isLightMode
        ? 'bg-teal-50 text-teal-700 border-teal-200'
        : 'bg-teal-500/15 text-teal-300 border-teal-500/30';
  }
}

export function getApprovalVisualMeta(
  state: SdpApprovalState | undefined,
  rawLabel: string | undefined,
  isLightMode: boolean,
  isEn: boolean
): {
  label: string;
  dotColor: string;
  pingColor: string;
  pillCls: string;
  shouldBlink: boolean;
} {
  switch (state) {
    case 'approved':
      return {
        label: rawLabel || (isEn ? 'Approved' : 'تایید شده'),
        dotColor: 'bg-emerald-500',
        pingColor: 'bg-emerald-400',
        pillCls: isLightMode
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
          : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
        shouldBlink: true,
      };
    case 'pending':
      return {
        label: rawLabel || (isEn ? 'Pending Approval' : 'در انتظار تایید'),
        dotColor: 'bg-amber-500',
        pingColor: 'bg-amber-400',
        pillCls: isLightMode
          ? 'bg-amber-50 border-amber-300 text-amber-800'
          : 'bg-amber-500/15 border-amber-500/40 text-amber-300',
        shouldBlink: true,
      };
    case 'rejected':
      return {
        label: rawLabel || (isEn ? 'Rejected' : 'رد شده / عدم تایید'),
        dotColor: 'bg-rose-500',
        pingColor: 'bg-rose-400',
        pillCls: isLightMode
          ? 'bg-rose-50 border-rose-300 text-rose-800'
          : 'bg-rose-500/15 border-rose-500/40 text-rose-300',
        shouldBlink: true,
      };
    case 'not_sent':
      return {
        label: rawLabel || (isEn ? 'Not Sent for Approval' : 'ارسال نشده برای تایید'),
        dotColor: 'bg-sky-500',
        pingColor: 'bg-sky-400',
        pillCls: isLightMode
          ? 'bg-sky-50 border-sky-200 text-sky-800'
          : 'bg-sky-500/15 border-sky-500/35 text-sky-300',
        shouldBlink: true,
      };
    case 'none':
      return {
        label: rawLabel || (isEn ? 'No Approval Required' : 'بدون نیاز به تایید'),
        dotColor: 'bg-slate-400',
        pingColor: 'bg-slate-400',
        pillCls: isLightMode
          ? 'bg-slate-100 border-slate-200 text-slate-700'
          : 'bg-slate-800 border-slate-700 text-slate-300',
        shouldBlink: false,
      };
    default:
      return {
        label: rawLabel || (isEn ? 'Checking approval...' : 'در حال بررسی وضعیت تایید...'),
        dotColor: 'bg-slate-400',
        pingColor: 'bg-slate-400',
        pillCls: isLightMode
          ? 'bg-slate-100 border-slate-200 text-slate-600'
          : 'bg-slate-800 border-slate-700 text-slate-400',
        shouldBlink: false,
      };
  }
}

export function formatSdpHistoryOperation(operation: string, isEn: boolean): string {
  const op = operation.trim().toUpperCase();
  if (!op) return isEn ? 'Update' : 'بروزرسانی';
  if (op === 'STARTTIMER') return isEn ? 'Timer Started' : 'شروع تایمر SLA';
  if (op === 'STOPTIMER') return isEn ? 'Timer Stopped' : 'توقف تایمر SLA';
  if (op === 'WORKFLOW_APPLIED_BUSINESS_RULE') {
    return isEn ? 'Business Rule Applied' : 'اعمال قانون خودکار (Business Rule)';
  }
  if (op.startsWith('WORKFLOW_')) {
    return isEn
      ? op.replace(/_/g, ' ')
      : `گردش کار (${op.replace('WORKFLOW_', '').replace(/_/g, ' ')})`;
  }
  if (op === 'CREATE' || op === 'ADD') return isEn ? 'Ticket Created' : 'ایجاد تیکت';
  if (op === 'UPDATE') return isEn ? 'Ticket Updated' : 'بروزرسانی تیکت';
  if (op === 'ASSIGN') return isEn ? 'Assigned' : 'ارجاع کارشناس';
  if (op === 'PICKUP' || op === 'PICK_UP') return isEn ? 'Picked Up' : 'برعهده‌گرفتن تیکت';
  if (op === 'REPLY' || op === 'CONVERSATION') return isEn ? 'Reply' : 'ارسال پاسخ';
  if (op === 'ADDNOTE' || op === 'NOTE_ADD' || op === 'NOTE') {
    return isEn ? 'Note Added' : 'ثبت یادداشت';
  }
  if (op === 'RESOLVE' || op === 'RESOLVED') return isEn ? 'Resolved' : 'حل‌شده';
  if (op === 'CLOSE' || op === 'CLOSED') return isEn ? 'Closed' : 'بسته‌شده';
  if (op === 'REOPEN') return isEn ? 'Reopened' : 'بازگشایی مجدد';
  if (op.includes('APPROVAL')) return isEn ? 'Approval Action' : 'تاییدیه';
  return operation;
}

export function createDefaultReportDraftConfig(
  filters?: ManageEngineSdpFilterState,
  maxTickets?: number,
  ictHeadcountOverride?: number | null
): SdpReportDraftConfig {
  return {
    dateField: filters?.dateField ?? 'created',
    dateRangePreset: filters?.dateRangePreset ?? 'all',
    dateFrom: filters?.dateFrom ?? '',
    dateTo: filters?.dateTo ?? '',
    technicians: filters?.technicians ? [...filters.technicians] : [],
    requesters: [],
    statuses: filters?.statuses ? [...filters.statuses] : [],
    priorities: filters?.priorities ? [...filters.priorities] : [],
    groups: filters?.groups ? [...filters.groups] : [],
    search: filters?.search ?? '',
    hideClosed: Boolean(filters?.hideClosed),
    overdueOnly: Boolean(filters?.overdueOnly),
    unassignedOnly: Boolean(filters?.unassignedOnly),
    unansweredOnly: Boolean(filters?.unansweredOnly),
    maxScanTickets: maxTickets === -1 ? -1 : Math.max(maxTickets ?? 1000, 1000),
    ictHeadcountOverride: ictHeadcountOverride ?? null,
  };
}

export function buildFallbackSdpTicketItem(
  partial: Partial<SdpTicketItem> & { id: string }
): SdpTicketItem {
  return {
    id: partial.id,
    displayId: partial.displayId || partial.id,
    subject: partial.subject || `#${partial.displayId || partial.id}`,
    shortDescription: partial.shortDescription || '',
    status: partial.status || {
      id: 'open',
      name: 'Open',
      isClosed: false,
      bucket: 'open',
    },
    technician: partial.technician || {
      id: '__unassigned__',
      name: 'Unassigned',
      isUnassigned: true,
    },
    requester: partial.requester || {
      id: '',
      name: '-',
    },
    group: partial.group || {
      id: '-',
      name: '-',
    },
    priority: partial.priority || {
      id: '-',
      name: '-',
    },
    category: partial.category || '',
    subcategory: partial.subcategory || '',
    requestType: partial.requestType || '',
    site: partial.site || '',
    createdAt: partial.createdAt ?? null,
    createdAtMs: partial.createdAtMs ?? null,
    createdDisplay: partial.createdDisplay || '',
    lastResponseAt: partial.lastResponseAt ?? null,
    lastResponseAtMs: partial.lastResponseAtMs ?? null,
    lastResponseDisplay: partial.lastResponseDisplay || '',
    lastResponseSource: partial.lastResponseSource || 'none',
    lastUpdatedAt: partial.lastUpdatedAt ?? null,
    lastUpdatedAtMs: partial.lastUpdatedAtMs ?? null,
    dueByAt: partial.dueByAt ?? null,
    dueByAtMs: partial.dueByAtMs ?? null,
    isOverdue: Boolean(partial.isOverdue),
    isFirstResponseOverdue: Boolean(partial.isFirstResponseOverdue),
    hasNotes: Boolean(partial.hasNotes),
    hasConversation: Boolean(partial.hasConversation),
    hasUnrepliedResponse: Boolean(partial.hasUnrepliedResponse),
  };
}

export function buildSdpTicketWebUrl(
  baseUrl: string | null | undefined,
  ticketId: string | null | undefined,
  displayId?: string | null | undefined
): string | null {
  const rawBase = String(baseUrl || '').trim();
  const rawId = String(ticketId || displayId || '').trim();
  if (!rawBase || !rawId) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawBase);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const cleanPath = parsed.pathname
    .replace(/\/+$/, '')
    .replace(/\/api(?:\/v\d+)?(?:\/requests)?$/i, '')
    .replace(/\/+$/, '');

  const encodedId = encodeURIComponent(rawId);

  if (
    /sdpondemand\.manageengine\./i.test(parsed.hostname) ||
    /\/app\//i.test(`${cleanPath}/`)
  ) {
    const appPath = /\/app\//i.test(`${cleanPath}/`)
      ? cleanPath
      : `${cleanPath}/app/itdesk`;
    return `${parsed.origin}${appPath}/ui/requests/${encodedId}/details`;
  }

  return `${parsed.origin}${cleanPath}/WorkOrder.do?woMode=viewWO&woID=${encodedId}`;
}

