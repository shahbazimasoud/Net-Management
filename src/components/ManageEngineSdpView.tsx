import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Filter,
  FolderKanban,
  Headphones,
  History,
  Layers,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pin,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  StickyNote,
  Tag,
  Timer,
  UserCheck,
  Users,
  UserSearch,
  UserX,
  X,
} from 'lucide-react';
import {
  createManageEngineSdpTicket,
  fetchManageEngineSdpConnectors,
  fetchManageEngineSdpDepartmentInvolvement,
  fetchManageEngineSdpOverview,
  fetchManageEngineSdpPreferences,
  fetchManageEngineSdpTicketDetail,
  fetchManageEngineSdpTicketsReport,
  replyManageEngineSdpTicket,
  saveManageEngineSdpPreferences,
  updateManageEngineSdpTicket,
} from '../services/api';
import {
  AccessPolicy,
  ManageEngineSdpDateRangePreset,
  ManageEngineSdpFilterState,
  ManageEngineSdpSavedPreset,
  ManageEngineSdpUserPreferences,
  SdpApprovalState,
  SdpConnectorSummary,
  SdpDepartmentInvolvementReportPayload,
  SdpOverviewPayload,
  SdpRowAlertTimeUnit,
  SdpStatusBucket,
  SdpTechnicianStat,
  SdpTicketDetailPayload,
  SdpTicketItem,
  SdpTicketsReportPayload,
  SdpUserTicketRow,
} from '../types';
import { AuthUser } from '../context/AuthContext';
import { isTabAllowed } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';
import { ManageEngineSdpReportTab } from './ManageEngineSdpReportTab';
import { ManageEngineSdpDepartmentInvolvementTab } from './ManageEngineSdpDepartmentInvolvementTab';
import { ManageEngineSdpUserHistoryTab } from './ManageEngineSdpUserHistoryTab';
import { formatReportDuration } from '../utils/manageEngineSdpReportExport';
import { FieldInfoTooltip } from './vpn/FieldInfoTooltip';
import {
  getManageEngineSdpSessionBucket,
  resolveSdpSessionUserKey,
  SdpWorkspaceTab,
} from '../utils/manageEngineSdpSessionStore';

interface ManageEngineSdpViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToApiSettings?: () => void;
  onNavigateToHelpdeskUsers?: () => void;
  onInvestigateAdUser?: (username: string) => void;
}

const DEFAULT_FILTERS: ManageEngineSdpFilterState = {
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

const ALLOWED_REFRESH_INTERVALS = new Set<number>([0, 30, 60, 120, 300, 600, 900]);

function sanitizeSdpMaxTickets(raw: unknown): number {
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

const DEFAULT_PREFS: ManageEngineSdpUserPreferences = {
  selectedConnectorId: '',
  maxTickets: 100,
  refreshIntervalSec: 300,
  refreshDefaultApplied: true,
  rememberFilters: true,
  activeFilters: DEFAULT_FILTERS,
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

function computeClientDateBounds(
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

function sanitizeAlertThresholdValue(raw: unknown): number | null {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(100_000, Math.round(n * 100) / 100);
}

function sanitizeAlertThresholdUnit(raw: unknown): SdpRowAlertTimeUnit {
  if (raw === 'minutes' || raw === 'days') return raw;
  return 'hours';
}

function thresholdToMs(
  value: number | null | undefined,
  unit: SdpRowAlertTimeUnit | undefined
): number | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  const mult = unit === 'minutes' ? 60_000 : unit === 'days' ? 86_400_000 : 3_600_000;
  return value * mult;
}

function formatThresholdShort(
  value: number | null | undefined,
  unit: SdpRowAlertTimeUnit | undefined,
  isEn: boolean
): string {
  if (!value || value <= 0) return '';
  const unitLabel =
    unit === 'minutes'
      ? isEn
        ? 'm'
        : 'دقیقه'
      : unit === 'days'
      ? isEn
        ? 'd'
        : 'روز'
      : isEn
      ? 'h'
      : 'ساعت';
  const valStr = isEn ? String(value) : value.toLocaleString('fa-IR');
  return isEn ? `${valStr}${unitLabel}` : `${valStr} ${unitLabel}`;
}

function evaluateTicketRowAlert(
  tk: SdpTicketItem,
  filters: ManageEngineSdpFilterState,
  nowMs: number
): {
  isAlert: boolean;
  createdBreached: boolean;
  responseBreached: boolean;
  responseMissingBreached: boolean;
} {
  const createdLimitMs = thresholdToMs(
    filters.alertCreatedOlderThanValue,
    filters.alertCreatedOlderThanUnit
  );
  const responseLimitMs = thresholdToMs(
    filters.alertLastResponseOlderThanValue,
    filters.alertLastResponseOlderThanUnit
  );
  const createdBreached = Boolean(
    createdLimitMs && tk.createdAtMs && nowMs - tk.createdAtMs > createdLimitMs
  );
  const responseBreached = Boolean(
    responseLimitMs && tk.lastResponseAtMs && nowMs - tk.lastResponseAtMs > responseLimitMs
  );
  const responseMissingBreached = Boolean(
    responseLimitMs &&
      !tk.lastResponseAtMs &&
      !tk.hasConversation &&
      !tk.hasNotes &&
      tk.createdAtMs &&
      nowMs - tk.createdAtMs > responseLimitMs
  );
  return {
    isAlert: createdBreached || responseBreached || responseMissingBreached,
    createdBreached,
    responseBreached,
    responseMissingBreached,
  };
}

function sanitizeFilterState(raw: any): ManageEngineSdpFilterState {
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

function sanitizePrefs(raw: any): ManageEngineSdpUserPreferences {
  const p = raw && typeof raw === 'object' ? raw : {};
  const savedPresets: ManageEngineSdpSavedPreset[] = Array.isArray(p.savedPresets)
    ? p.savedPresets
        .filter((x: any) => x && typeof x === 'object' && x.id && x.name)
        .map((x: any) => ({
          id: String(x.id),
          name: String(x.name).slice(0, 80),
          filters: sanitizeFilterState(x.filters),
          isDefault: Boolean(x.isDefault),
          updatedAt: String(x.updatedAt || new Date().toISOString()),
        }))
    : [];

  const rawInterval = Number(p.refreshIntervalSec);
  const parsedInterval = ALLOWED_REFRESH_INTERVALS.has(rawInterval)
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
    activeFilters: sanitizeFilterState(p.activeFilters),
    savedPresets,
    activePresetId: p.activePresetId ? String(p.activePresetId) : null,
    visibleDashboardTechnicians: Array.isArray(p.visibleDashboardTechnicians)
      ? Array.from(new Set<string>(p.visibleDashboardTechnicians.map((v: any) => String(v || '').trim()).filter(Boolean))).slice(0, 200)
      : [],
    surveyQueryReportId:
      typeof p.surveyQueryReportId === 'string' ? p.surveyQueryReportId.trim().slice(0, 80) : '',
    updatedAt: p.updatedAt || null,
  };
}

function getLocalStorageKey(user?: AuthUser | null): string {
  const id = String(user?.id || user?.username || 'anon')
    .trim()
    .toLowerCase();
  return `nettopo_manageengine_sdp_prefs_${id}`;
}

function formatDateTime(iso: string | null, fallbackDisplay: string, isEn: boolean): string {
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

function formatRelativeAge(ms: number | null, isEn: boolean): string {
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

function getStatusBadgeClasses(bucket: SdpStatusBucket, isLightMode: boolean): string {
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

function getApprovalVisualMeta(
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

function formatSdpHistoryOperation(operation: string, isEn: boolean): string {
  const op = operation.trim().toUpperCase();
  if (!op) return isEn ? 'Update' : 'بروزرسانی';
  if (op === 'STARTTIMER') return isEn ? 'Timer Started' : 'شروع تایمر SLA';
  if (op === 'STOPTIMER') return isEn ? 'Timer Stopped' : 'توقف تایمر SLA';
  if (op === 'WORKFLOW_APPLIED_BUSINESS_RULE') {
    return isEn ? 'Business Rule Applied' : 'اعمال قانون خودکار (Business Rule)';
  }
  if (op.startsWith('WORKFLOW_')) {
    return isEn ? op.replace(/_/g, ' ') : `گردش کار (${op.replace('WORKFLOW_', '').replace(/_/g, ' ')})`;
  }
  if (op === 'CREATE' || op === 'ADD') return isEn ? 'Ticket Created' : 'ایجاد تیکت';
  if (op === 'UPDATE') return isEn ? 'Ticket Updated' : 'بروزرسانی تیکت';
  if (op === 'ASSIGN') return isEn ? 'Assigned' : 'ارجاع کارشناس';
  if (op === 'PICKUP' || op === 'PICK_UP') return isEn ? 'Picked Up' : 'برعهده‌گرفتن تیکت';
  if (op === 'REPLY' || op === 'CONVERSATION') return isEn ? 'Reply' : 'ارسال پاسخ';
  if (op === 'ADDNOTE' || op === 'NOTE_ADD' || op === 'NOTE') return isEn ? 'Note Added' : 'ثبت یادداشت';
  if (op === 'RESOLVE' || op === 'RESOLVED') return isEn ? 'Resolved' : 'حل‌شده';
  if (op === 'CLOSE' || op === 'CLOSED') return isEn ? 'Closed' : 'بسته‌شده';
  if (op === 'REOPEN') return isEn ? 'Reopened' : 'بازگشایی مجدد';
  if (op.includes('APPROVAL')) return isEn ? 'Approval Action' : 'تاییدیه';
  return operation;
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function countActiveFilters(f: ManageEngineSdpFilterState): number {
  let n = 0;
  if (f.search.trim()) n++;
  if (f.statuses.length > 0) n++;
  if (f.technicians.length > 0) n++;
  if (f.priorities.length > 0) n++;
  if (f.groups.length > 0) n++;
  if (f.overdueOnly) n++;
  if (f.unassignedOnly) n++;
  if (f.unansweredOnly) n++;
  if (f.hideClosed) n++;
  if (f.dateRangePreset !== 'all') n++;
  if (f.alertCreatedOlderThanValue && f.alertCreatedOlderThanValue > 0) n++;
  if (f.alertLastResponseOlderThanValue && f.alertLastResponseOlderThanValue > 0) n++;
  return n;
}

interface MultiFilterDropdownProps {
  label: string;
  selectedValues: string[];
  options: Array<{ value: string; label: string; count?: number; muted?: boolean }>;
  onChange: (next: string[]) => void;
  isLightMode: boolean;
  isEn: boolean;
  searchable?: boolean;
}

const MultiFilterDropdown: React.FC<MultiFilterDropdownProps> = ({
  label,
  selectedValues,
  options,
  onChange,
  isLightMode,
  isEn,
  searchable = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filteredOpts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const toggleVal = (val: string) => {
    if (selectedValues.includes(val)) {
      onChange(selectedValues.filter((v) => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const hasSelected = selectedValues.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
          hasSelected
            ? isLightMode
              ? 'bg-teal-50 border-teal-400 text-teal-800'
              : 'bg-teal-500/15 border-teal-500/50 text-teal-300'
            : isLightMode
            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
        }`}
      >
        <span>{label}</span>
        {hasSelected && (
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-bold ${
              isLightMode ? 'bg-teal-600 text-white' : 'bg-teal-500 text-slate-950'
            }`}
          >
            {selectedValues.length}
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
      </button>

      {open && (
        <div
          className={`absolute z-40 mt-1.5 w-64 rounded-xl border shadow-xl overflow-hidden ${
            isEn ? 'left-0' : 'right-0'
          } ${
            isLightMode
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-slate-900 border-slate-700 text-slate-100'
          }`}
        >
          {searchable && (
            <div className={`p-2 border-b ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 left-2.5" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isEn ? 'Search...' : 'جستجو...'}
                  className={`w-full pl-8 pr-2.5 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-teal-500'
                      : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                  }`}
                />
              </div>
            </div>
          )}

          <div
            className={`flex items-center justify-between px-3 py-1.5 border-b text-[11px] ${
              isLightMode ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'
            }`}
          >
            <button
              type="button"
              onClick={() => onChange(options.map((o) => o.value))}
              className="text-teal-500 hover:text-teal-400 font-medium cursor-pointer"
            >
              {isEn ? 'Select All' : 'انتخاب همه'}
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-slate-400 hover:text-rose-400 font-medium cursor-pointer"
            >
              {isEn ? 'Clear' : 'پاک کردن'}
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar">
            {filteredOpts.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                {isEn ? 'No matching options' : 'موردی یافت نشد'}
              </div>
            ) : (
              filteredOpts.map((opt) => {
                const checked = selectedValues.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleVal(opt.value)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-start transition cursor-pointer ${
                      checked
                        ? isLightMode
                          ? 'bg-teal-50 text-teal-900 font-semibold'
                          : 'bg-teal-500/15 text-teal-200 font-semibold'
                        : isLightMode
                        ? 'hover:bg-slate-100 text-slate-700'
                        : 'hover:bg-slate-800 text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-teal-500 border-teal-500 text-white'
                            : isLightMode
                            ? 'border-slate-300 bg-white'
                            : 'border-slate-600 bg-slate-950'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span className={`truncate ${opt.muted ? 'text-amber-500' : ''}`}>
                        {opt.label}
                      </span>
                    </span>
                    {opt.count !== undefined && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {opt.count}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const ManageEngineSdpView: React.FC<ManageEngineSdpViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToApiSettings,
  onNavigateToHelpdeskUsers,
  onInvestigateAdUser,
}) => {
  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const isDomAdmin = isUserDomainAdmin(currentUser);
  const canAccessView =
    isSuper ||
    isDomAdmin ||
    isTabAllowed('manageengine-sdp', effectivePolicy || undefined, currentUser);
  const canManageTickets =
    isSuper ||
    isDomAdmin ||
    (effectivePolicy?.canManageManageEngineSdpTickets !== undefined
      ? effectivePolicy.canManageManageEngineSdpTickets === true
      : Boolean(effectivePolicy?.canExecuteHelpdeskActions));

  const storageKey = useMemo(() => getLocalStorageKey(currentUser), [currentUser]);
  const sessionUserKey = useMemo(() => resolveSdpSessionUserKey(currentUser), [currentUser]);
  const sessionBucket = getManageEngineSdpSessionBucket(sessionUserKey);

  // Surface tokens aligned with HelpDesk dark & light polarity
  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/95 border-slate-800 shadow-lg shadow-slate-950/30';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 focus:border-teal-500 outline-none'
    : 'bg-slate-950 border border-slate-700 text-slate-100 focus:border-teal-500 outline-none';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  // Connector & Data States
  const [connectors, setConnectors] = useState<SdpConnectorSummary[]>(() => sessionBucket.connectors);
  const [connectorsLoading, setConnectorsLoading] = useState(() => !sessionBucket.hydratedOnce);
  const [serverCanManage, setServerCanManage] = useState(() => sessionBucket.serverCanManage);

  // Persisted Preferences State (hydrates from session store, then localStorage, then PostgreSQL)
  const [prefs, setPrefs] = useState<ManageEngineSdpUserPreferences>(() => {
    if (sessionBucket.prefs) return sessionBucket.prefs;
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) return sanitizePrefs(JSON.parse(cached));
    } catch {}
    return DEFAULT_PREFS;
  });
  const [prefsHydratedFromDb, setPrefsHydratedFromDb] = useState(() => sessionBucket.hydratedOnce);
  const [prefsSyncState, setPrefsSyncState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveTimerRef = useRef<number | null>(null);

  // Overview Data
  const [overview, setOverview] = useState<SdpOverviewPayload | null>(() => sessionBucket.overview);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;
  const overviewRef = useRef(overview);
  overviewRef.current = overview;
  const loadedOverviewKeyRef = useRef<string | null>(sessionBucket.loadedOverviewKey);

  // UI View States
  const [workspaceTab, setWorkspaceTab] = useState<SdpWorkspaceTab>(
    () => sessionBucket.workspaceTab
  );
  const [userHistoryJumpReq, setUserHistoryJumpReq] = useState<{
    query: string;
    nonce: number;
  } | null>(null);
  const [reportData, setReportData] = useState<SdpTicketsReportPayload | null>(
    () => sessionBucket.reportData
  );
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [ictHeadcountOverride, setIctHeadcountOverride] = useState<number | null>(
    () => sessionBucket.ictHeadcountOverride
  );
  const reportRequestSeqRef = useRef(0);
  const loadedReportKeyRef = useRef<string | null>(sessionBucket.loadedReportKey);

  // Department Involvement & Top Requesters Analytics Tab State
  const [deptInvData, setDeptInvData] = useState<SdpDepartmentInvolvementReportPayload | null>(
    () => sessionBucket.deptInvData
  );
  const [deptInvLoading, setDeptInvLoading] = useState(false);
  const [deptInvError, setDeptInvError] = useState<string | null>(null);
  const [deptInvDateRangePreset, setDeptInvDateRangePreset] =
    useState<ManageEngineSdpDateRangePreset>(() => sessionBucket.deptInvDateRangePreset);
  const [deptInvDateField, setDeptInvDateField] = useState<'created' | 'lastResponse'>(
    () => sessionBucket.deptInvDateField
  );
  const [deptInvDateFrom, setDeptInvDateFrom] = useState(() => sessionBucket.deptInvDateFrom);
  const [deptInvDateTo, setDeptInvDateTo] = useState(() => sessionBucket.deptInvDateTo);
  const deptInvRequestSeqRef = useRef(0);
  const loadedDeptInvKeyRef = useRef<string | null>(sessionBucket.loadedDeptInvKey);

  const maxTicketsRef = useRef(prefs.maxTickets);
  maxTicketsRef.current = prefs.maxTickets;
  const [techViewMode, setTechViewMode] = useState<'cards' | 'matrix'>(
    () => sessionBucket.techViewMode
  );
  const [techSectionCollapsed, setTechSectionCollapsed] = useState(
    () => sessionBucket.techSectionCollapsed
  );
  const [showDashboardTechSettings, setShowDashboardTechSettings] = useState(false);
  const [dashboardTechSearch, setDashboardTechSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(() => sessionBucket.currentPage);
  const [pageSize, setPageSize] = useState<number>(() => sessionBucket.pageSize);

  // Sync key ticketing state into sessionBucket so navigating to any other page preserves everything
  useEffect(() => {
    sessionBucket.connectors = connectors;
    sessionBucket.serverCanManage = serverCanManage;
    sessionBucket.prefs = prefs;
    sessionBucket.workspaceTab = workspaceTab;
    sessionBucket.overview = overview;
    sessionBucket.loadedOverviewKey = loadedOverviewKeyRef.current;
    sessionBucket.reportData = reportData;
    sessionBucket.loadedReportKey = loadedReportKeyRef.current;
    sessionBucket.ictHeadcountOverride = ictHeadcountOverride;
    sessionBucket.deptInvData = deptInvData;
    sessionBucket.loadedDeptInvKey = loadedDeptInvKeyRef.current;
    sessionBucket.deptInvDateRangePreset = deptInvDateRangePreset;
    sessionBucket.deptInvDateField = deptInvDateField;
    sessionBucket.deptInvDateFrom = deptInvDateFrom;
    sessionBucket.deptInvDateTo = deptInvDateTo;
    sessionBucket.techViewMode = techViewMode;
    sessionBucket.techSectionCollapsed = techSectionCollapsed;
    sessionBucket.currentPage = currentPage;
    sessionBucket.pageSize = pageSize;
  }, [
    sessionBucket,
    connectors,
    serverCanManage,
    prefs,
    workspaceTab,
    overview,
    reportData,
    ictHeadcountOverride,
    deptInvData,
    deptInvDateRangePreset,
    deptInvDateField,
    deptInvDateFrom,
    deptInvDateTo,
    techViewMode,
    techSectionCollapsed,
    currentPage,
    pageSize,
  ]);

  // Save Filter Preset Inline Form
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [presetDefaultDraft, setPresetDefaultDraft] = useState(false);

  // Ticket Detail Drawer State
  const [selectedTicketSummary, setSelectedTicketSummary] = useState<SdpTicketItem | null>(null);
  const [ticketDetail, setTicketDetail] = useState<SdpTicketDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'details' | 'approvals' | 'history'>('details');
  const [isDrawerMaximized, setIsDrawerMaximized] = useState(false);

  // Ticket Triage Mutation State inside Drawer
  const [editStatusName, setEditStatusName] = useState('');
  const [editTechId, setEditTechId] = useState('');
  const [editPriorityName, setEditPriorityName] = useState('');
  const [updatingTicket, setUpdatingTicket] = useState(false);

  // Reply / Note Composer inside Drawer
  const [replyMode, setReplyMode] = useState<'reply' | 'note'>('reply');
  const [replyContent, setReplyContent] = useState('');
  const [showNoteToRequester, setShowNoteToRequester] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [drawerFeedback, setDrawerFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Create New Ticket Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newRequesterName, setNewRequesterName] = useState('');
  const [newRequesterEmail, setNewRequesterEmail] = useState('');
  const [newTechId, setNewTechId] = useState('');
  const [newPriorityName, setNewPriorityName] = useState('');
  const [newStatusName, setNewStatusName] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const effectiveCanManage = canManageTickets || serverCanManage;

  // Persist Preferences helper (localStorage immediately + debounced PostgreSQL PUT)
  const schedulePrefsSave = useCallback(
    (nextPrefs: ManageEngineSdpUserPreferences) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(nextPrefs));
      } catch {}

      if (!prefsHydratedFromDb) return;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      setPrefsSyncState('saving');
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const payloadToSave: ManageEngineSdpUserPreferences = {
            ...nextPrefs,
            activeFilters: nextPrefs.rememberFilters ? nextPrefs.activeFilters : DEFAULT_FILTERS,
          };
          await saveManageEngineSdpPreferences(payloadToSave);
          setPrefsSyncState('saved');
        } catch {
          setPrefsSyncState('error');
        }
      }, 450);
    },
    [storageKey, prefsHydratedFromDb]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const updatePrefs = useCallback(
    (updater: (prev: ManageEngineSdpUserPreferences) => ManageEngineSdpUserPreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        schedulePrefsSave(next);
        return next;
      });
    },
    [schedulePrefsSave]
  );

  const updateFilters = useCallback(
    (patch: Partial<ManageEngineSdpFilterState>) => {
      setCurrentPage(1);
      updatePrefs((prev) => ({
        ...prev,
        activePresetId: null,
        activeFilters: { ...prev.activeFilters, ...patch },
      }));
    },
    [updatePrefs]
  );

  // Initial Load: Connectors + PostgreSQL Saved Filter Preferences (skipped on remount if already hydrated)
  useEffect(() => {
    if (!canAccessView) return;
    if (sessionBucket.hydratedOnce && sessionBucket.connectors.length > 0) {
      setConnectorsLoading(false);
      setPrefsHydratedFromDb(true);
      return;
    }
    let cancelled = false;

    const init = async () => {
      setConnectorsLoading(true);
      try {
        const [connRes, prefRes] = await Promise.all([
          fetchManageEngineSdpConnectors(),
          fetchManageEngineSdpPreferences().catch(() => ({ success: false, preferences: null })),
        ]);
        if (cancelled) return;
        setConnectors(connRes.connectors || []);
        setServerCanManage(Boolean(connRes.canManageTickets));

        if (prefRes.success && prefRes.preferences) {
          const dbPrefs = sanitizePrefs(prefRes.preferences);
          // If rememberFilters is off and there is a default preset, apply default preset
          let resolvedFilters = dbPrefs.rememberFilters
            ? dbPrefs.activeFilters
            : DEFAULT_FILTERS;
          let resolvedPresetId = dbPrefs.activePresetId;
          if (!dbPrefs.rememberFilters) {
            const defPreset = dbPrefs.savedPresets.find((p) => p.isDefault);
            if (defPreset) {
              resolvedFilters = sanitizeFilterState(defPreset.filters);
              resolvedPresetId = defPreset.id;
            }
          }
          const finalPrefs: ManageEngineSdpUserPreferences = {
            ...dbPrefs,
            activeFilters: resolvedFilters,
            activePresetId: resolvedPresetId,
            selectedConnectorId:
              dbPrefs.selectedConnectorId &&
              (connRes.connectors || []).some((c) => c.id === dbPrefs.selectedConnectorId)
                ? dbPrefs.selectedConnectorId
                : connRes.connectors?.[0]?.id || '',
          };
          setPrefs(finalPrefs);
          try {
            localStorage.setItem(storageKey, JSON.stringify(finalPrefs));
          } catch {}
        } else if (connRes.connectors?.length) {
          setPrefs((prev) => ({
            ...prev,
            selectedConnectorId:
              prev.selectedConnectorId &&
              connRes.connectors.some((c) => c.id === prev.selectedConnectorId)
                ? prev.selectedConnectorId
                : connRes.connectors[0].id,
          }));
        }
        sessionBucket.hydratedOnce = true;
        setPrefsHydratedFromDb(true);
      } catch (err: any) {
        if (!cancelled) {
          setErrorMsg(
            isEnRef.current
              ? err?.message || 'Failed to load ManageEngine ServiceDesk Plus configuration.'
              : err?.errorFa || err?.message || 'خطا در بارگذاری تنظیمات سرویس‌دسک پلاس.'
          );
          setPrefsHydratedFromDb(true);
        }
      } finally {
        if (!cancelled) setConnectorsLoading(false);
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [canAccessView, storageKey, sessionBucket]);

  const activeConnectorId = useMemo(() => {
    if (
      prefs.selectedConnectorId &&
      connectors.some((c) => c.id === prefs.selectedConnectorId)
    ) {
      return prefs.selectedConnectorId;
    }
    return connectors[0]?.id || '';
  }, [prefs.selectedConnectorId, connectors]);

  // Fetch Overview Tickets & Technician Stats
  const loadOverview = useCallback(
    async (options?: { force?: boolean; silent?: boolean }) => {
      if (!activeConnectorId) return;
      const { dateField, dateRangePreset, dateFrom, dateTo } = prefs.activeFilters;
      const targetKey = `${activeConnectorId}::${prefs.maxTickets}::${dateField}::${dateRangePreset}::${dateFrom || ''}::${dateTo || ''}`;
      if (options?.silent && overviewRef.current) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const { minDateMs, maxDateMs } =
          dateRangePreset !== 'all'
            ? computeClientDateBounds({ dateRangePreset, dateFrom, dateTo })
            : { minDateMs: null, maxDateMs: null };
        const res = await fetchManageEngineSdpOverview({
          connectorId: activeConnectorId,
          maxTickets: prefs.maxTickets,
          force: options?.force,
          dateField,
          dateRangePreset,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          clientRangeStartMs: minDateMs,
          clientRangeEndMs: maxDateMs,
        });
        setOverview(res.overview);
        loadedOverviewKeyRef.current = targetKey;
        sessionBucket.loadedOverviewKey = targetKey;
        setServerCanManage(Boolean(res.canManageTickets));
      } catch (err: any) {
        setErrorMsg(
          isEnRef.current
            ? err?.message || 'Failed to fetch tickets from ManageEngine ServiceDesk Plus.'
            : err?.errorFa ||
                err?.message ||
                'خطا در دریافت لیست تیکت‌ها از ManageEngine ServiceDesk Plus.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      activeConnectorId,
      prefs.maxTickets,
      prefs.activeFilters.dateField,
      prefs.activeFilters.dateRangePreset,
      prefs.activeFilters.dateFrom,
      prefs.activeFilters.dateTo,
      sessionBucket,
    ]
  );

  useEffect(() => {
    if (!connectorsLoading && activeConnectorId) {
      const { dateField, dateRangePreset, dateFrom, dateTo } = prefs.activeFilters;
      if (dateRangePreset === 'custom' && !dateFrom && !dateTo) {
        return;
      }
      const targetKey = `${activeConnectorId}::${prefs.maxTickets}::${dateField}::${dateRangePreset}::${dateFrom || ''}::${dateTo || ''}`;
      if (overviewRef.current && loadedOverviewKeyRef.current === targetKey) {
        return;
      }
      void loadOverview({ force: false, silent: Boolean(overviewRef.current) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    connectorsLoading,
    activeConnectorId,
    prefs.maxTickets,
    prefs.activeFilters.dateField,
    prefs.activeFilters.dateRangePreset,
    prefs.activeFilters.dateFrom,
    prefs.activeFilters.dateTo,
  ]);

  // Auto-Refresh Interval
  useEffect(() => {
    if (!activeConnectorId || !prefs.refreshIntervalSec) return;
    const timer = window.setInterval(() => {
      void loadOverview({ force: true, silent: true });
    }, prefs.refreshIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [activeConnectorId, prefs.refreshIntervalSec, loadOverview]);

  const reportQueryKey = useMemo(() => {
    const f = prefs.activeFilters;
    return JSON.stringify([
      activeConnectorId,
      f.dateField,
      f.dateRangePreset,
      f.dateFrom,
      f.dateTo,
      f.technicians,
      f.statuses,
      f.priorities,
      f.groups,
      f.search,
      f.hideClosed,
      f.overdueOnly,
      f.unassignedOnly,
      f.unansweredOnly,
      f.dateRangePreset !== 'all' ? 'bounded' : prefs.maxTickets,
      ictHeadcountOverride,
      prefs.surveyQueryReportId || '',
    ]);
  }, [activeConnectorId, prefs.activeFilters, prefs.maxTickets, ictHeadcountOverride, prefs.surveyQueryReportId]);

  // Fetch Comprehensive Report Analytics when Report tab is active
  const loadReport = useCallback(
    async (force?: boolean) => {
      if (!activeConnectorId) return;
      const keySnapshot = reportQueryKey;
      const reqSeq = ++reportRequestSeqRef.current;
      setReportLoading(true);
      setReportError(null);
      try {
        const f = prefs.activeFilters;
        const { minDateMs, maxDateMs } = computeClientDateBounds(f);
        const isDateBoundedReport = f.dateRangePreset !== 'all';
        const res = await fetchManageEngineSdpTicketsReport({
          connectorId: activeConnectorId,
          dateField: f.dateField,
          dateRangePreset: f.dateRangePreset,
          dateFrom: f.dateFrom || undefined,
          dateTo: f.dateTo || undefined,
          clientRangeStartMs: minDateMs,
          clientRangeEndMs: maxDateMs,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
          technicians: f.technicians,
          statuses: f.statuses,
          priorities: f.priorities,
          groups: f.groups,
          search: f.search,
          hideClosed: f.hideClosed,
          overdueOnly: f.overdueOnly,
          unassignedOnly: f.unassignedOnly,
          unansweredOnly: f.unansweredOnly,
          ...(isDateBoundedReport
            ? {}
            : {
                maxScanTickets:
                  maxTicketsRef.current === -1
                    ? -1
                    : Math.max(maxTicketsRef.current, 1000),
              }),
          ictHeadcountOverride,
          surveyQueryReportId: prefs.surveyQueryReportId || undefined,
          forceRefresh: Boolean(force),
        });
        if (reqSeq !== reportRequestSeqRef.current) return;
        setReportData(res.report);
        loadedReportKeyRef.current = keySnapshot;
        sessionBucket.loadedReportKey = keySnapshot;
      } catch (err: any) {
        if (reqSeq !== reportRequestSeqRef.current) return;
        setReportError(
          isEnRef.current
            ? err?.message || 'Failed to compute ticketing analytics report.'
            : err?.errorFa ||
                err?.message ||
                'خطا در تهیه گزارش تحلیلی تیکت‌های ManageEngine ServiceDesk Plus.'
        );
      } finally {
        if (reqSeq === reportRequestSeqRef.current) {
          setReportLoading(false);
        }
      }
    },
    [
      activeConnectorId,
      prefs.activeFilters,
      ictHeadcountOverride,
      prefs.surveyQueryReportId,
      reportQueryKey,
      sessionBucket,
    ]
  );

  useEffect(() => {
    if (workspaceTab === 'report' && !connectorsLoading && activeConnectorId) {
      if (reportData && loadedReportKeyRef.current === reportQueryKey) {
        return;
      }
      void loadReport(false);
    }
  }, [workspaceTab, connectorsLoading, activeConnectorId, reportData, reportQueryKey, loadReport]);

  const deptInvQueryKey = useMemo(
    () =>
      JSON.stringify([
        activeConnectorId,
        deptInvDateField,
        deptInvDateRangePreset,
        deptInvDateFrom,
        deptInvDateTo,
      ]),
    [activeConnectorId, deptInvDateField, deptInvDateRangePreset, deptInvDateFrom, deptInvDateTo]
  );

  // Fetch Department Involvement, Department Ticket Volumes & Top Requesters Report
  const loadDeptInvolvement = useCallback(
    async (force?: boolean) => {
      if (!activeConnectorId) return;
      if (deptInvDateRangePreset === 'custom' && !deptInvDateFrom && !deptInvDateTo) {
        return;
      }
      const keySnapshot = deptInvQueryKey;
      const reqSeq = ++deptInvRequestSeqRef.current;
      setDeptInvLoading(true);
      setDeptInvError(null);
      try {
        const { minDateMs, maxDateMs } = computeClientDateBounds({
          dateRangePreset: deptInvDateRangePreset,
          dateFrom: deptInvDateFrom,
          dateTo: deptInvDateTo,
        });
        const res = await fetchManageEngineSdpDepartmentInvolvement({
          connectorId: activeConnectorId,
          dateField: deptInvDateField,
          dateRangePreset: deptInvDateRangePreset,
          dateFrom: deptInvDateFrom || undefined,
          dateTo: deptInvDateTo || undefined,
          clientRangeStartMs: minDateMs,
          clientRangeEndMs: maxDateMs,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
          forceRefresh: Boolean(force),
        });
        if (reqSeq !== deptInvRequestSeqRef.current) return;
        setDeptInvData(res.report);
        loadedDeptInvKeyRef.current = keySnapshot;
        sessionBucket.loadedDeptInvKey = keySnapshot;
      } catch (err: any) {
        if (reqSeq !== deptInvRequestSeqRef.current) return;
        setDeptInvError(
          isEnRef.current
            ? err?.message || 'Failed to compute department involvement analytics.'
            : err?.errorFa ||
                err?.message ||
                'خطا در محاسبه آمار درصد درگیری دپارتمان‌ها و کاربران پرتیکت.'
        );
      } finally {
        if (reqSeq === deptInvRequestSeqRef.current) {
          setDeptInvLoading(false);
        }
      }
    },
    [
      activeConnectorId,
      deptInvDateField,
      deptInvDateRangePreset,
      deptInvDateFrom,
      deptInvDateTo,
      deptInvQueryKey,
      sessionBucket,
    ]
  );

  useEffect(() => {
    if (workspaceTab === 'involvement' && !connectorsLoading && activeConnectorId) {
      if (deptInvData && loadedDeptInvKeyRef.current === deptInvQueryKey) {
        return;
      }
      void loadDeptInvolvement(false);
    }
  }, [
    workspaceTab,
    connectorsLoading,
    activeConnectorId,
    deptInvData,
    deptInvQueryKey,
    loadDeptInvolvement,
  ]);

  // Build facet option lists with live ticket counts
  const statusFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tk of overview?.tickets || []) {
      counts.set(tk.status.name, (counts.get(tk.status.name) || 0) + 1);
    }
    const opts = new Map<string, { value: string; label: string; count: number }>();
    for (const st of overview?.facets.statuses || []) {
      opts.set(st.name, { value: st.name, label: st.name, count: counts.get(st.name) || 0 });
    }
    for (const [name, cnt] of counts.entries()) {
      if (!opts.has(name)) opts.set(name, { value: name, label: name, count: cnt });
    }
    return Array.from(opts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [overview]);

  const techFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    let unassignedCnt = 0;
    for (const tk of overview?.tickets || []) {
      if (tk.technician.isUnassigned) {
        unassignedCnt++;
      } else {
        counts.set(tk.technician.name, (counts.get(tk.technician.name) || 0) + 1);
      }
    }
    const opts = new Map<string, { value: string; label: string; count: number; muted?: boolean }>();
    if (unassignedCnt > 0 || (overview?.facets.technicians || []).length > 0) {
      opts.set('__unassigned__', {
        value: '__unassigned__',
        label: isEn ? 'Unassigned' : 'بدون کارشناس (Unassigned)',
        count: unassignedCnt,
        muted: true,
      });
    }
    for (const t of overview?.facets.technicians || []) {
      opts.set(t.name, {
        value: t.name,
        label: t.name,
        count: counts.get(t.name) || 0,
      });
    }
    for (const [name, cnt] of counts.entries()) {
      if (!opts.has(name)) opts.set(name, { value: name, label: name, count: cnt });
    }
    return Array.from(opts.values()).sort((a, b) => {
      if (a.value === '__unassigned__') return -1;
      if (b.value === '__unassigned__') return 1;
      return b.count - a.count || a.label.localeCompare(b.label);
    });
  }, [overview, isEn]);

  const priorityFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tk of overview?.tickets || []) {
      if (tk.priority.name && tk.priority.name !== '-') {
        counts.set(tk.priority.name, (counts.get(tk.priority.name) || 0) + 1);
      }
    }
    const opts = new Map<string, { value: string; label: string; count: number }>();
    for (const p of overview?.facets.priorities || []) {
      opts.set(p.name, { value: p.name, label: p.name, count: counts.get(p.name) || 0 });
    }
    for (const [name, cnt] of counts.entries()) {
      if (!opts.has(name)) opts.set(name, { value: name, label: name, count: cnt });
    }
    return Array.from(opts.values());
  }, [overview]);

  const groupFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tk of overview?.tickets || []) {
      if (tk.group.name && tk.group.name !== '-') {
        counts.set(tk.group.name, (counts.get(tk.group.name) || 0) + 1);
      }
    }
    const opts = new Map<string, { value: string; label: string; count: number }>();
    for (const g of overview?.facets.groups || []) {
      opts.set(g.name, { value: g.name, label: g.name, count: counts.get(g.name) || 0 });
    }
    for (const [name, cnt] of counts.entries()) {
      if (!opts.has(name)) opts.set(name, { value: name, label: name, count: cnt });
    }
    return Array.from(opts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [overview]);

  const visibleDashboardTechStats = useMemo(() => {
    const allStats = overview?.technicianStats || [];
    const customList = prefs.visibleDashboardTechnicians || [];
    if (customList.length === 0) return allStats;
    const allowed = new Set(customList);
    return allStats.filter((st) =>
      allowed.has(st.isUnassigned ? '__unassigned__' : st.technicianName)
    );
  }, [overview, prefs.visibleDashboardTechnicians]);

  const handleToggleVisibleDashboardTech = useCallback(
    (techKey: string) => {
      const allKeys = (overview?.technicianStats || []).map((st) =>
        st.isUnassigned ? '__unassigned__' : st.technicianName
      );
      updatePrefs((prev) => {
        const current = prev.visibleDashboardTechnicians || [];
        if (current.length === 0) {
          // Currently showing all: unchecking one creates explicit list of remaining techs
          const next = allKeys.filter((k) => k !== techKey);
          return { ...prev, visibleDashboardTechnicians: next };
        }
        if (current.includes(techKey)) {
          // If unchecking the last remaining one would make empty, keep at least 1 or let Show All reset
          if (current.length <= 1) return prev;
          return {
            ...prev,
            visibleDashboardTechnicians: current.filter((k) => k !== techKey),
          };
        }
        const next = [...current, techKey];
        // If user re-checked every technician, normalize back to [] ("Show All")
        if (allKeys.length > 0 && allKeys.every((k) => next.includes(k))) {
          return { ...prev, visibleDashboardTechnicians: [] };
        }
        return { ...prev, visibleDashboardTechnicians: next };
      });
    },
    [overview, updatePrefs]
  );

  // Filtered & Sorted Tickets
  const filteredTickets = useMemo(() => {
    const list = overview?.tickets || [];
    const f = prefs.activeFilters;
    const q = f.search.trim().toLowerCase();
    const { minDateMs, maxDateMs } = computeClientDateBounds(f);

    const filtered = list.filter((tk) => {
      if (f.hideClosed && tk.status.isClosed) return false;
      if (f.overdueOnly && (!tk.isOverdue || tk.status.isClosed)) return false;
      if (f.unassignedOnly && !tk.technician.isUnassigned) return false;
      if (f.unansweredOnly && !tk.hasUnrepliedResponse) return false;

      if (f.statuses.length > 0 && !f.statuses.includes(tk.status.name)) {
        return false;
      }
      if (f.technicians.length > 0) {
        const techKey = tk.technician.isUnassigned ? '__unassigned__' : tk.technician.name;
        if (!f.technicians.includes(techKey)) return false;
      }
      if (f.priorities.length > 0 && !f.priorities.includes(tk.priority.name)) {
        return false;
      }
      if (f.groups.length > 0 && !f.groups.includes(tk.group.name)) {
        return false;
      }

      if (minDateMs !== null || maxDateMs !== null) {
        const targetMs = f.dateField === 'lastResponse' ? tk.lastResponseAtMs : tk.createdAtMs;
        if (!targetMs) return false;
        if (minDateMs !== null && targetMs < minDateMs) return false;
        if (maxDateMs !== null && targetMs > maxDateMs) return false;
      }

      if (q) {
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
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (f.sortBy) {
        case 'created_asc':
          return (a.createdAtMs || 0) - (b.createdAtMs || 0);
        case 'last_response_desc':
          return (b.lastResponseAtMs || 0) - (a.lastResponseAtMs || 0);
        case 'last_response_asc': {
          const av = a.lastResponseAtMs ?? Number.MAX_SAFE_INTEGER;
          const bv = b.lastResponseAtMs ?? Number.MAX_SAFE_INTEGER;
          return av - bv;
        }
        case 'id_desc':
          return Number(b.displayId || b.id || 0) - Number(a.displayId || a.id || 0);
        case 'created_desc':
        default:
          return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      }
    });

    return sorted;
  }, [overview, prefs.activeFilters]);

  const hasAnyRowAlertThreshold = Boolean(
    (prefs.activeFilters.alertCreatedOlderThanValue &&
      prefs.activeFilters.alertCreatedOlderThanValue > 0) ||
      (prefs.activeFilters.alertLastResponseOlderThanValue &&
        prefs.activeFilters.alertLastResponseOlderThanValue > 0)
  );

  const rowAlertCountInFiltered = useMemo(() => {
    if (!hasAnyRowAlertThreshold || filteredTickets.length === 0) return 0;
    const nowMs = Date.now();
    let count = 0;
    for (const tk of filteredTickets) {
      if (evaluateTicketRowAlert(tk, prefs.activeFilters, nowMs).isAlert) {
        count++;
      }
    }
    return count;
  }, [filteredTickets, hasAnyRowAlertThreshold, prefs.activeFilters]);

  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTickets = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredTickets.slice(start, start + pageSize);
  }, [filteredTickets, safePage, pageSize]);

  // Preset Handlers
  const handleSavePreset = () => {
    const cleanName = presetNameDraft.trim();
    if (!cleanName) return;
    const id = `preset_${Date.now()}`;
    const newPreset: ManageEngineSdpSavedPreset = {
      id,
      name: cleanName.slice(0, 64),
      filters: { ...prefs.activeFilters },
      isDefault: presetDefaultDraft,
      updatedAt: new Date().toISOString(),
    };
    updatePrefs((prev) => ({
      ...prev,
      activePresetId: id,
      savedPresets: [
        ...(presetDefaultDraft
          ? prev.savedPresets.map((p) => ({ ...p, isDefault: false }))
          : prev.savedPresets),
        newPreset,
      ].slice(-24),
    }));
    setPresetNameDraft('');
    setPresetDefaultDraft(false);
    setIsSavingPreset(false);
  };

  const handleApplyPreset = (preset: ManageEngineSdpSavedPreset) => {
    setCurrentPage(1);
    updatePrefs((prev) => ({
      ...prev,
      activePresetId: preset.id,
      activeFilters: sanitizeFilterState(preset.filters),
    }));
  };

  const handleDeletePreset = (presetId: string) => {
    updatePrefs((prev) => ({
      ...prev,
      activePresetId: prev.activePresetId === presetId ? null : prev.activePresetId,
      savedPresets: prev.savedPresets.filter((p) => p.id !== presetId),
    }));
  };

  const handleToggleDefaultPreset = (presetId: string) => {
    updatePrefs((prev) => ({
      ...prev,
      savedPresets: prev.savedPresets.map((p) => ({
        ...p,
        isDefault: p.id === presetId ? !p.isDefault : false,
      })),
    }));
  };

  const handleClearFilters = () => {
    setCurrentPage(1);
    updatePrefs((prev) => ({
      ...prev,
      activePresetId: null,
      activeFilters: DEFAULT_FILTERS,
    }));
  };

  // Toggle a technician from the Workload Breakdown card/matrix
  const handleToggleTechnicianCard = (stat: SdpTechnicianStat) => {
    const key = stat.isUnassigned ? '__unassigned__' : stat.technicianName;
    const current = prefs.activeFilters.technicians;
    const next = current.includes(key)
      ? current.filter((x) => x !== key)
      : [...current, key];
    updateFilters({ technicians: next });
  };

  // Open Ticket Detail Drawer
  const openTicketDrawer = useCallback(
    async (ticket: SdpTicketItem) => {
      setSelectedTicketSummary(ticket);
      setTicketDetail(null);
      setDetailError(null);
      setDrawerFeedback(null);
      setDrawerTab('details');
      setReplyContent('');
      setEditStatusName(ticket.status.name);
      setEditTechId(ticket.technician.isUnassigned ? '__unassigned__' : ticket.technician.id);
      setEditPriorityName(ticket.priority.name === '-' ? '' : ticket.priority.name);
      setDetailLoading(true);
      try {
        const res = await fetchManageEngineSdpTicketDetail(ticket.id, activeConnectorId);
        setTicketDetail(res.detail);
        setSelectedTicketSummary(res.detail.ticket);
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                tickets: prev.tickets.map((row) =>
                  row.id === res.detail.ticket.id ? res.detail.ticket : row
                ),
              }
            : prev
        );
        setEditStatusName(res.detail.ticket.status.name);
        setEditTechId(
          res.detail.ticket.technician.isUnassigned ? '__unassigned__' : res.detail.ticket.technician.id
        );
        setEditPriorityName(
          res.detail.ticket.priority.name === '-' ? '' : res.detail.ticket.priority.name
        );
      } catch (err: any) {
        setDetailError(
          isEn
            ? err?.message || 'Failed to load full ticket conversations & notes.'
            : err?.errorFa || err?.message || 'خطا در دریافت جزئیات و مکاتبات تیکت.'
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [activeConnectorId, isEn]
  );

  // Update Status / Technician / Priority from Drawer
  const handleSaveTicketChanges = async () => {
    if (!selectedTicketSummary || !activeConnectorId || !effectiveCanManage) return;
    setUpdatingTicket(true);
    setDrawerFeedback(null);
    try {
      const selectedTechOpt = overview?.facets.technicians.find(
        (t) => t.id === editTechId || t.name === editTechId
      );
      const isUnassign = !editTechId || editTechId === '__unassigned__';
      const res = await updateManageEngineSdpTicket(selectedTicketSummary.id, {
        connectorId: activeConnectorId,
        statusName: editStatusName || undefined,
        unassign: isUnassign,
        technicianId: !isUnassign && selectedTechOpt?.id ? selectedTechOpt.id : undefined,
        technicianName: !isUnassign
          ? selectedTechOpt?.name || editTechId
          : undefined,
        priorityName: editPriorityName || undefined,
      });

      setSelectedTicketSummary(res.ticket);
      setTicketDetail((prev) => (prev ? { ...prev, ticket: res.ticket } : prev));
      setDrawerFeedback({
        ok: true,
        text: isEn ? 'Ticket updated in ServiceDesk Plus.' : 'تغییرات تیکت در ServiceDesk Plus ذخیره شد.',
      });
      await loadOverview({ force: true, silent: true });
    } catch (err: any) {
      setDrawerFeedback({
        ok: false,
        text: isEn
          ? err?.message || 'Failed to update ticket.'
          : err?.errorFa || err?.message || 'خطا در بروزرسانی تیکت.',
      });
    } finally {
      setUpdatingTicket(false);
    }
  };

  // Send Reply or Internal Note
  const handlePostReplyOrNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketSummary || !activeConnectorId || !effectiveCanManage) return;
    const text = replyContent.trim();
    if (!text) return;
    setSendingReply(true);
    setDrawerFeedback(null);
    try {
      const targetEmail = ticketDetail?.ticket.requester.email || selectedTicketSummary.requester.email;
      await replyManageEngineSdpTicket(selectedTicketSummary.id, {
        connectorId: activeConnectorId,
        mode: replyMode,
        content: text,
        toEmails: replyMode === 'reply' && targetEmail ? [targetEmail] : undefined,
        showToRequester: replyMode === 'note' ? showNoteToRequester : undefined,
      });
      setReplyContent('');
      setDrawerFeedback({
        ok: true,
        text:
          replyMode === 'note'
            ? isEn
              ? 'Note added to ticket.'
              : 'یادداشت با موفقیت روی تیکت ثبت شد.'
            : isEn
            ? 'Reply sent to requester.'
            : 'پاسخ با موفقیت برای درخواست‌کننده ارسال شد.',
      });
      // Refresh both detail timeline & overview lastResponseAt
      const refreshedDetail = await fetchManageEngineSdpTicketDetail(
        selectedTicketSummary.id,
        activeConnectorId
      );
      setTicketDetail(refreshedDetail.detail);
      setSelectedTicketSummary(refreshedDetail.detail.ticket);
      void loadOverview({ force: true, silent: true });
    } catch (err: any) {
      setDrawerFeedback({
        ok: false,
        text: isEn
          ? err?.message || 'Failed to send response.'
          : err?.errorFa || err?.message || 'خطا در ارسال پاسخ یا یادداشت.',
      });
    } finally {
      setSendingReply(false);
    }
  };

  // Create New Ticket Submit
  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConnectorId || !effectiveCanManage) return;
    if (!newSubject.trim()) return;
    setCreatingTicket(true);
    setCreateError(null);
    try {
      const selectedTechOpt = overview?.facets.technicians.find(
        (t) => t.id === newTechId || t.name === newTechId
      );
      await createManageEngineSdpTicket({
        connectorId: activeConnectorId,
        subject: newSubject.trim(),
        description: newDescription.trim() || newSubject.trim(),
        requesterName: newRequesterName.trim() || undefined,
        requesterEmail: newRequesterEmail.trim() || undefined,
        technicianId: selectedTechOpt?.id,
        technicianName: selectedTechOpt?.name,
        statusName: newStatusName || undefined,
        priorityName: newPriorityName || undefined,
        groupName: newGroupName || undefined,
      });
      setIsCreateOpen(false);
      setNewSubject('');
      setNewDescription('');
      setNewRequesterName('');
      setNewRequesterEmail('');
      await loadOverview({ force: true, silent: true });
    } catch (err: any) {
      setCreateError(
        isEn
          ? err?.message || 'Failed to create ticket.'
          : err?.errorFa || err?.message || 'خطا در ایجاد تیکت جدید.'
      );
    } finally {
      setCreatingTicket(false);
    }
  };

  // Export CSV (UTF-8 BOM)
  const handleExportCsv = () => {
    const headers = [
      'Ticket ID',
      'Subject',
      'Status',
      'Technician',
      'Requester',
      'Priority',
      'Group',
      'Category',
      'Created Date',
      'Last Response Date',
      'Overdue',
    ];
    const rows = filteredTickets.map((tk) => [
      tk.displayId,
      tk.subject,
      tk.status.name,
      tk.technician.name,
      tk.requester.name,
      tk.priority.name,
      tk.group.name,
      tk.category,
      tk.createdAt || tk.createdDisplay || '',
      tk.lastResponseAt || tk.lastResponseDisplay || '',
      tk.isOverdue ? 'Yes' : 'No',
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `servicedesk-plus-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeFilterCount = countActiveFilters(prefs.activeFilters);

  if (!canAccessView) {
    return (
      <div
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10"
        dir={isEn ? 'ltr' : 'rtl'}
      >
        <div className={`rounded-2xl border p-8 text-center space-y-3 ${surfaceBg}`}>
          <ShieldAlert className="w-12 h-12 mx-auto text-rose-500" />
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn
              ? 'Access Denied — ManageEngine ServiceDesk Plus'
              : 'عدم دسترسی — ManageEngine ServiceDesk Plus'}
          </h2>
          <p className={`text-sm max-w-xl mx-auto ${textMuted}`}>
            {isEn
              ? 'Your active RBAC policy does not permit viewing ManageEngine ServiceDesk Plus (canViewManageEngineSdp).'
              : 'پالیسی دسترسی فعلی شما فاقد مجوز مشاهده بخش ManageEngine ServiceDesk Plus (canViewManageEngineSdp) است.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6 pb-10"
      dir={isEn ? 'ltr' : 'rtl'}
    >
      {/* Top Page Header & Action Controls */}
      <div className={`rounded-xl border p-4 sm:p-5 ${surfaceBg}`}>
        <div className="flex flex-col gap-3.5">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Layers className="w-6 h-6 text-teal-500 shrink-0" />
              <h1 className={`text-xl font-bold tracking-tight ${textPrimary}`}>
                {isEn ? 'ManageEngine — Ticketing' : 'ManageEngine — تیکتینگ'}
              </h1>
              {overview?.connector && (
                <span className={`text-xs font-mono truncate ${textMuted}`}>
                  {overview.connector.name} · {overview.connector.baseUrl}
                </span>
              )}
            </div>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Technician ticket workloads, live ticket statuses, creation & last response timestamps, and auto-remembered multi-filters.'
                : 'نمای جامع تعداد تیکت‌های هر کارشناس، وضعیت و سوابق پاسخ تیکت‌ها با فیلترهای ترکیبی دائمی و مدیریت مستقیم تیکتینگ.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-800/80">
            {/* Connector Selector */}
            <select
              value={activeConnectorId}
              onChange={(e) =>
                updatePrefs((prev) => ({ ...prev, selectedConnectorId: e.target.value }))
              }
              disabled={connectors.length === 0}
              className={`px-3 py-2 rounded-lg text-xs font-medium min-w-[190px] ${inputCls}`}
              aria-label={isEn ? 'ServiceDesk Plus API Connector' : 'کانکتور API سرویس‌دسک‌پلاس'}
            >
              {connectors.length === 0 ? (
                <option value="">
                  {isEn ? 'No SDP API connector configured' : 'کانکتور SDP تعریف نشده'}
                </option>
              ) : (
                connectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.baseUrl})
                  </option>
                ))
              )}
            </select>

            {/* Fetch Window Size (bypassed automatically for date-bounded reports, involvement & user history) */}
            {(workspaceTab === 'report' && prefs.activeFilters.dateRangePreset !== 'all') ||
            workspaceTab === 'involvement' ||
            workspaceTab === 'user_history' ? (
              <div
                title={
                  workspaceTab === 'user_history'
                    ? isEn
                      ? 'User Ticket History searches all tickets ever submitted by the selected requester up to today without the recent-tickets cap.'
                      : 'در نمای جستجوی تیکت‌های کاربر، تمام تیکت‌های ثبت‌شده توسط آن کاربر تا امروز بدون محدودیت تعداد تیکت اخیر بررسی می‌شوند.'
                    : isEn
                    ? 'When a date range is selected in Report or Department Involvement mode, the recent-tickets limit is ignored and all tickets within the selected date window are fetched.'
                    : 'در حالت گزارش یا تحلیل درصد درگیری با بازه تاریخ مشخص، محدودیت «تعداد تیکت اخیر» اعمال نمی‌شود و تمام تیکت‌های موجود در آن بازه تاریخ محاسبه می‌گردند.'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium whitespace-nowrap ${
                  isLightMode
                    ? 'bg-teal-50 border-teal-200 text-teal-800'
                    : 'bg-teal-950/40 border-teal-500/30 text-teal-300'
                }`}
              >
                {workspaceTab === 'user_history' ? (
                  <UserSearch className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {workspaceTab === 'user_history'
                    ? isEn
                      ? 'All-Time User Lookup (No Cap)'
                      : 'کل تاریخچه کاربر (بدون محدودیت)'
                    : isEn
                    ? 'Full Date Window (No Recent Cap)'
                    : 'کل بازه تاریخ (بدون محدودیت اخیر)'}
                </span>
              </div>
            ) : (
              <select
                value={prefs.maxTickets}
                onChange={(e) =>
                  updatePrefs((prev) => ({
                    ...prev,
                    maxTickets: sanitizeSdpMaxTickets(e.target.value),
                  }))
                }
                className={`px-2.5 py-2 rounded-lg text-xs font-mono tabular-nums ${inputCls}`}
                aria-label={isEn ? 'Tickets to load' : 'حجم دریافت تیکت'}
              >
                <option value={50}>{isEn ? 'Latest 50' : '۵۰ تیکت اخیر'}</option>
                <option value={100}>{isEn ? 'Latest 100' : '۱۰۰ تیکت اخیر'}</option>
                <option value={200}>{isEn ? 'Latest 200' : '۲۰۰ تیکت اخیر'}</option>
                <option value={300}>{isEn ? 'Latest 300' : '۳۰۰ تیکت اخیر'}</option>
                <option value={500}>{isEn ? 'Latest 500' : '۵۰۰ تیکت اخیر'}</option>
                <option value={1000}>{isEn ? 'Latest 1,000' : '۱٬۰۰۰ تیکت اخیر'}</option>
                <option value={2000}>{isEn ? 'Latest 2,000' : '۲٬۰۰۰ تیکت اخیر'}</option>
                <option value={5000}>{isEn ? 'Latest 5,000' : '۵٬۰۰۰ تیکت اخیر'}</option>
                <option value={10000}>{isEn ? 'Latest 10,000' : '۱۰٬۰۰۰ تیکت اخیر'}</option>
                <option value={20000}>{isEn ? 'Latest 20,000' : '۲۰٬۰۰۰ تیکت اخیر'}</option>
                <option value={100000}>{isEn ? 'Latest 100,000' : '۱۰۰٬۰۰۰ تیکت اخیر'}</option>
                <option value={-1}>{isEn ? 'All Tickets' : 'همه'}</option>
              </select>
            )}

            {/* Header Date Range Selector (right next to Recent Tickets volume control) */}
            {workspaceTab !== 'involvement' && workspaceTab !== 'user_history' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                    prefs.activeFilters.dateRangePreset !== 'all'
                      ? isLightMode
                        ? 'bg-teal-50/70 border-teal-300'
                        : 'bg-teal-950/30 border-teal-500/40'
                      : isLightMode
                      ? 'bg-white border-slate-300'
                      : 'bg-slate-950 border-slate-700'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                  <select
                    value={prefs.activeFilters.dateRangePreset}
                    onChange={(e) =>
                      updateFilters({
                        dateRangePreset: e.target.value as ManageEngineSdpFilterState['dateRangePreset'],
                      })
                    }
                    className={`bg-transparent text-xs font-medium outline-none cursor-pointer ${
                      isLightMode ? 'text-slate-900' : 'text-slate-100'
                    }`}
                    aria-label={isEn ? 'Ticket date range' : 'بازه تاریخ تیکت‌ها'}
                  >
                    <option value="all" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'All Dates' : 'همه تاریخ‌ها'}
                    </option>
                    <option value="today" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Today' : 'امروز'}
                    </option>
                    <option value="yesterday" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Yesterday' : 'دیروز'}
                    </option>
                    <option value="7d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 7 Days' : '۷ روز گذشته'}
                    </option>
                    <option value="14d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 14 Days' : '۱۴ روز گذشته'}
                    </option>
                    <option value="30d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 1 Month (30d)' : '۱ ماه گذشته'}
                    </option>
                    <option value="60d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 2 Months (60d)' : '۲ ماه گذشته'}
                    </option>
                    <option value="90d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 3 Months (90d)' : '۳ ماه گذشته'}
                    </option>
                    <option value="180d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 6 Months (180d)' : '۶ ماه گذشته'}
                    </option>
                    <option value="270d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 9 Months (270d)' : '۹ ماه گذشته'}
                    </option>
                    <option value="1y" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 1 Year' : '۱ سال گذشته'}
                    </option>
                    <option value="2y" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Last 2 Years' : '۲ سال گذشته'}
                    </option>
                    <option value="custom" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                      {isEn ? 'Custom Range' : 'بازه دلخواه'}
                    </option>
                  </select>
                </div>

                {prefs.activeFilters.dateRangePreset === 'custom' && (
                  <>
                    <input
                      type="date"
                      value={prefs.activeFilters.dateFrom}
                      onChange={(e) => updateFilters({ dateFrom: e.target.value })}
                      className={`px-2 py-1.5 rounded-lg text-xs font-mono ${inputCls}`}
                      aria-label={isEn ? 'Custom start date' : 'تاریخ شروع بازه دلخواه'}
                    />
                    <span className={`text-xs ${textMuted}`}>—</span>
                    <input
                      type="date"
                      value={prefs.activeFilters.dateTo}
                      onChange={(e) => updateFilters({ dateTo: e.target.value })}
                      className={`px-2 py-1.5 rounded-lg text-xs font-mono ${inputCls}`}
                      aria-label={isEn ? 'Custom end date' : 'تاریخ پایان بازه دلخواه'}
                    />
                  </>
                )}
              </div>
            )}

            {/* Auto-Refresh Interval */}
            <select
              value={prefs.refreshIntervalSec}
              onChange={(e) => {
                const rawVal = Number(e.target.value);
                const nextSec = ALLOWED_REFRESH_INTERVALS.has(rawVal)
                  ? (rawVal as ManageEngineSdpUserPreferences['refreshIntervalSec'])
                  : 300;
                updatePrefs((prev) => ({
                  ...prev,
                  refreshIntervalSec: nextSec,
                  refreshDefaultApplied: true,
                }));
              }}
              className={`px-2.5 py-2 rounded-lg text-xs font-medium ${inputCls}`}
              aria-label={isEn ? 'Auto refresh interval' : 'بازه بروزرسانی خودکار'}
            >
              <option value={0}>{isEn ? 'Auto: Manual' : 'بروزرسانی: دستی'}</option>
              <option value={30}>{isEn ? 'Auto: 30s' : 'خودکار: ۳۰ ثانیه'}</option>
              <option value={60}>{isEn ? 'Auto: 1m' : 'خودکار: ۱ دقیقه'}</option>
              <option value={120}>{isEn ? 'Auto: 2m' : 'خودکار: ۲ دقیقه'}</option>
              <option value={300}>{isEn ? 'Auto: 5m (Default)' : 'خودکار: ۵ دقیقه (پیش‌فرض)'}</option>
              <option value={600}>{isEn ? 'Auto: 10m' : 'خودکار: ۱۰ دقیقه'}</option>
              <option value={900}>{isEn ? 'Auto: 15m' : 'خودکار: ۱۵ دقیقه'}</option>
            </select>

            {/* Force Refresh */}
            <button
              type="button"
              onClick={() => {
                void loadOverview({ force: true, silent: Boolean(overview) });
                if (workspaceTab === 'report') {
                  void loadReport(true);
                } else if (workspaceTab === 'involvement') {
                  void loadDeptInvolvement(true);
                }
              }}
              disabled={
                !activeConnectorId ||
                loading ||
                refreshing ||
                (workspaceTab === 'report' && reportLoading) ||
                (workspaceTab === 'involvement' && deptInvLoading)
              }
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loading ||
                  refreshing ||
                  (workspaceTab === 'report' && reportLoading) ||
                  (workspaceTab === 'involvement' && deptInvLoading)
                    ? 'animate-spin text-teal-500'
                    : ''
                }`}
              />
              <span>{isEn ? 'Refresh' : 'تازه‌سازی'}</span>
            </button>

            {/* Export CSV */}
            {overview && filteredTickets.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Download className="w-3.5 h-3.5 text-teal-500" />
                  <span>{isEn ? 'CSV' : 'خروجی CSV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className={`hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isEn ? 'Print' : 'چاپ'}</span>
                </button>
              </>
            )}

            {/* Create Ticket */}
            {effectiveCanManage && activeConnectorId && (
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setIsCreateOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'New Ticket' : 'تیکت جدید'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Onboarding Empty State if No ManageEngine SDP Connector Exists */}
      {!connectorsLoading && connectors.length === 0 && (
        <div className={`rounded-xl border p-8 text-center space-y-4 ${surfaceBg}`}>
          <Headphones className="w-11 h-11 mx-auto text-teal-500 opacity-90" />
          <div className="space-y-1.5 max-w-xl mx-auto">
            <h2 className={`text-base font-bold ${textPrimary}`}>
              {isEn
                ? 'No ManageEngine ServiceDesk Plus API Connector Configured'
                : 'هنوز کانکتور API مربوط به ManageEngine ServiceDesk Plus تعریف نشده است'}
            </h2>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Go to Settings -> API Integrations and add a connector with provider "ManageEngine ServiceDesk Plus", your SDP base URL, and your Technician API Key (authtoken header).'
                : 'برای دریافت لحظه‌ای تیکت‌ها، آمار کارشناسان و ثبت پاسخ، ابتدا از بخش تنظیمات عمومی -> یکپارچه‌سازی API یک کانکتور از نوع ManageEngine ServiceDesk Plus با کلید authtoken اضافه و فعال کنید.'}
            </p>
          </div>
          {onNavigateToApiSettings && (
            <button
              type="button"
              onClick={onNavigateToApiSettings}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isEn ? 'Open API Integrations Settings' : 'باز کردن تنظیمات API'}</span>
            </button>
          )}
        </div>
      )}

      {/* Error Alert Banner */}
      {errorMsg && (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <div className="space-y-1.5 min-w-0">
              <div className="font-semibold">
                {isEn ? 'ServiceDesk Plus Connection Error' : 'خطا در دریافت اطلاعات از ServiceDesk Plus'}
              </div>
              <div className="opacity-95 break-words">{errorMsg}</div>
              {(() => {
                const activeConn = connectors.find((c) => c.id === activeConnectorId);
                if (!activeConn) return null;
                const authLabel =
                  activeConn.authType === 'basic'
                    ? isEn
                      ? 'SDP User Session (Username/Password)'
                      : 'نشست کاربری SDP (نام کاربری و رمز)'
                    : activeConn.authType === 'api_key_header'
                    ? isEn
                      ? 'API Key (authtoken)'
                      : 'کلید API (authtoken)'
                    : activeConn.authType;
                const isAuthRelated = /authtoken|احراز هویت|authentication|401|403|412|session/i.test(
                  errorMsg || ''
                );
                return (
                  <div className="space-y-1">
                    <div className="text-[11px] opacity-80 font-mono break-all">
                      {activeConn.name} · {activeConn.baseUrl} ({authLabel})
                    </div>
                    {isAuthRelated && (
                      <div className="text-[11px] opacity-90">
                        {isEn
                          ? 'Tip: Open Settings → API → Edit this ManageEngine connector, verify your User Session credentials (and Login Domain if AD is used) or switch to Technician / Integration API Key (Header: authtoken), then click Test Connection.'
                          : 'راهنما: به بخش تنظیمات ← API بروید و این کانکتور ManageEngine را ویرایش کنید؛ اطلاعات نشست کاربری (و Login Domain در صورت استفاده از AD) را بررسی کنید یا روش «کلید API در هدر (authtoken)» را انتخاب کرده و دکمه «تست اتصال» را بزنید.'}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onNavigateToApiSettings && (
              <button
                type="button"
                onClick={onNavigateToApiSettings}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-rose-300 text-rose-700 hover:bg-rose-100'
                    : 'bg-slate-900/60 border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
                }`}
              >
                {isEn ? 'Check API Settings' : 'بررسی تنظیمات API'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadOverview({ force: true })}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {isEn ? 'Retry' : 'تلاش مجدد'}
            </button>
          </div>
        </div>
      )}

      {/* Non-fatal Pagination / API Warnings */}
      {overview && overview.warnings && overview.warnings.length > 0 && (
        <div
          className={`rounded-xl border px-4 py-2.5 flex items-start gap-2.5 text-xs ${
            isLightMode
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            {overview.warnings.map((w, idx) => (
              <div key={idx} className="break-words">
                {w}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Loading Skeleton (Initial Load) */}
      {(connectorsLoading || (loading && !overview)) && connectors.length > 0 && (
        <div className="space-y-5 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className={`h-20 rounded-xl border ${
                  isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
                }`}
              />
            ))}
          </div>
          <div
            className={`h-48 rounded-xl border ${
              isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}
          />
          <div
            className={`h-72 rounded-xl border ${
              isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}
          />
        </div>
      )}

      {/* Main Content once overview is available */}
      {overview && (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Showing / Loaded' : 'نمایش / کل بارگذاری'}
              </div>
              <div className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${textPrimary}`}>
                {filteredTickets.length.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                <span className={`text-sm font-normal ${textMuted}`}>
                  {' '}
                  / {overview.loadedCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </span>
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {overview.truncated
                  ? isEn
                    ? `Total in SDP: ${overview.totalAvailableInSdp.toLocaleString()}`
                    : `کل در SDP: ${overview.totalAvailableInSdp.toLocaleString('fa-IR')}`
                  : isEn
                  ? `Latency ${overview.latencyMs}ms`
                  : `پاسخ API: ${overview.latencyMs}ms`}
              </div>
            </div>

            <button
              type="button"
              onClick={() => updateFilters({ hideClosed: !prefs.activeFilters.hideClosed })}
              className={`rounded-xl border p-4 text-start transition cursor-pointer ${
                prefs.activeFilters.hideClosed
                  ? isLightMode
                    ? 'bg-sky-50 border-sky-300'
                    : 'bg-sky-500/10 border-sky-500/40'
                  : surfaceBg
              }`}
            >
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Active Queue (Open)' : 'تیکت‌های باز / در جریان'}
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-sky-500">
                {overview.summary.active.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${overview.summary.open} Open · ${overview.summary.onHold} Hold`
                  : `${overview.summary.open} باز · ${overview.summary.onHold} تعلیق`}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                updateFilters({ unassignedOnly: !prefs.activeFilters.unassignedOnly })
              }
              className={`rounded-xl border p-4 text-start transition cursor-pointer ${
                prefs.activeFilters.unassignedOnly
                  ? isLightMode
                    ? 'bg-amber-50 border-amber-300'
                    : 'bg-amber-500/10 border-amber-500/40'
                  : surfaceBg
              }`}
            >
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Unassigned Tickets' : 'تیکت‌های بدون کارشناس'}
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-500">
                {overview.summary.unassigned.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn ? 'Click to filter unassigned' : 'کلیک برای فیلتر بدون کارشناس'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => updateFilters({ overdueOnly: !prefs.activeFilters.overdueOnly })}
              className={`rounded-xl border p-4 text-start transition cursor-pointer ${
                prefs.activeFilters.overdueOnly
                  ? isLightMode
                    ? 'bg-rose-50 border-rose-300'
                    : 'bg-rose-500/10 border-rose-500/40'
                  : surfaceBg
              }`}
            >
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'SLA Overdue (Active)' : 'تیکت‌های دارای تاخیر SLA'}
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-rose-500">
                {overview.summary.overdue.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${overview.summary.unanswered} awaiting response`
                  : `${overview.summary.unanswered} بدون پاسخ`}
              </div>
            </button>

            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Active Technicians' : 'کارشناسان فعال'}
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-500">
                {overview.summary.activeTechnicians.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${overview.summary.resolvedClosed} resolved/closed`
                  : `${overview.summary.resolvedClosed} حل‌شده/بسته`}
              </div>
            </div>
          </div>

          {/* Per-Technician Workload Breakdown */}
          <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceBg}`}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5 text-teal-500 shrink-0" />
                <div>
                  <h2 className={`text-sm font-bold ${textPrimary}`}>
                    {isEn
                      ? 'Ticket Load by Technician & Status'
                      : 'تعداد تیکت‌های هر کارشناس و وضعیت تیکت‌ها'}
                  </h2>
                  <p className={`text-[11px] ${textMuted}`}>
                    {isEn
                      ? 'Click any technician to filter their tickets (supports multi-select & remembers selection).'
                      : 'با کلیک روی نام هر کارشناس می‌توانید تیکت‌های او را فیلتر کنید (انتخاب هم‌زمان چند کارشناس و ذخیره دائمی فعال است).'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowDashboardTechSettings((s) => !s)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    showDashboardTechSettings || (prefs.visibleDashboardTechnicians || []).length > 0
                      ? 'bg-teal-600/15 border-teal-500/40 text-teal-500'
                      : isLightMode
                      ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Technicians' : 'تنظیم کارشناسان'}</span>
                  {(prefs.visibleDashboardTechnicians || []).length > 0 && (
                    <span className="px-1.5 py-0.2 rounded bg-teal-600 text-white text-[10px] font-mono tabular-nums">
                      {visibleDashboardTechStats.length}/{overview.technicianStats.length}
                    </span>
                  )}
                </button>
                <div
                  className={`inline-flex rounded-lg border p-0.5 ${
                    isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setTechViewMode('cards')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                      techViewMode === 'cards'
                        ? isLightMode
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'bg-slate-800 text-slate-100'
                        : textMuted
                    }`}
                  >
                    {isEn ? 'Cards' : 'کارت‌ها'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTechViewMode('matrix')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                      techViewMode === 'matrix'
                        ? isLightMode
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'bg-slate-800 text-slate-100'
                        : textMuted
                    }`}
                  >
                    {isEn ? 'Matrix Table' : 'جدول آماری'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setTechSectionCollapsed((c) => !c)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {techSectionCollapsed
                    ? isEn
                      ? 'Expand'
                      : 'نمایش'
                    : isEn
                    ? 'Collapse'
                    : 'جمع کردن'}
                </button>
              </div>
            </div>

            {showDashboardTechSettings && overview.technicianStats.length > 0 && (
              <div className={`rounded-xl border p-3.5 space-y-3 ${subSurfaceBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className={`text-xs font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Select Technicians Shown in Dashboard Widget (Saved Per User)'
                        : 'انتخاب کارشناسان قابل نمایش در ویجت داشبورد (ذخیره دائمی)'}
                    </div>
                    <div className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? 'Uncheck technicians to hide them from this widget, or click Show All to reset.'
                        : 'کارشناسانی که می‌خواهید در ویجت بالا دیده شوند را انتخاب یا مخفی کنید.'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5" />
                      <input
                        type="text"
                        value={dashboardTechSearch}
                        onChange={(e) => setDashboardTechSearch(e.target.value)}
                        placeholder={isEn ? 'Search technician...' : 'جستجوی کارشناس...'}
                        className={`ps-8 pe-2.5 py-1 rounded-lg text-xs ${inputCls}`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => updatePrefs((prev) => ({ ...prev, visibleDashboardTechnicians: [] }))}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {isEn ? 'Show All' : 'نمایش همه'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const firstActive = overview.technicianStats.find((s) => !s.isUnassigned);
                        if (firstActive) {
                          updatePrefs((prev) => ({
                            ...prev,
                            visibleDashboardTechnicians: [firstActive.technicianName],
                          }));
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {isEn ? 'Pick 1st Only' : 'شروع انتخاب تکی'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 max-h-48 overflow-y-auto">
                  {overview.technicianStats
                    .filter((st) => {
                      const q = dashboardTechSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        st.technicianName.toLowerCase().includes(q) ||
                        (st.email || '').toLowerCase().includes(q)
                      );
                    })
                    .map((st) => {
                      const key = st.isUnassigned ? '__unassigned__' : st.technicianName;
                      const customList = prefs.visibleDashboardTechnicians || [];
                      const checked = customList.length === 0 || customList.includes(key);
                      return (
                        <label
                          key={`vis-${key}`}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                            checked
                              ? isLightMode
                                ? 'bg-teal-50/70 border-teal-400 text-slate-900'
                                : 'bg-teal-500/10 border-teal-500/40 text-slate-100'
                              : isLightMode
                              ? 'bg-white border-slate-200 text-slate-500'
                              : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleVisibleDashboardTech(key)}
                              className="accent-teal-500 shrink-0"
                            />
                            <span className="truncate font-medium">
                              {st.isUnassigned && !isEn ? 'بدون کارشناس' : st.technicianName}
                            </span>
                          </span>
                          <span className={`font-mono text-[11px] shrink-0 ${textMuted}`}>
                            {st.total}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            )}

            {!techSectionCollapsed && visibleDashboardTechStats.length > 0 && (
              <>
                {techViewMode === 'cards' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {visibleDashboardTechStats.map((stat) => {
                      const filterKey = stat.isUnassigned ? '__unassigned__' : stat.technicianName;
                      const isSelected = prefs.activeFilters.technicians.includes(filterKey);
                      const activePct = stat.total > 0 ? Math.round((stat.activeCount / stat.total) * 100) : 0;

                      return (
                        <button
                          key={filterKey}
                          type="button"
                          onClick={() => handleToggleTechnicianCard(stat)}
                          className={`text-start rounded-xl border p-3.5 transition cursor-pointer ${
                            isSelected
                              ? isLightMode
                                ? 'bg-teal-50/70 border-teal-500 ring-1 ring-teal-500/40'
                                : 'bg-teal-500/10 border-teal-500 ring-1 ring-teal-500/40'
                              : isLightMode
                              ? 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                              : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {stat.isUnassigned ? (
                                  <UserX className="w-4 h-4 text-amber-500 shrink-0" />
                                ) : (
                                  <UserCheck className="w-4 h-4 text-teal-500 shrink-0" />
                                )}
                                <span
                                  className={`text-sm font-bold truncate ${
                                    stat.isUnassigned ? 'text-amber-500' : textPrimary
                                  }`}
                                >
                                  {stat.isUnassigned && !isEn ? 'بدون کارشناس' : stat.technicianName}
                                </span>
                              </div>
                              {stat.email && (
                                <div className={`text-[11px] truncate mt-0.5 ${textMuted}`}>
                                  {stat.email}
                                </div>
                              )}
                            </div>
                            <div className="text-end shrink-0">
                              <div className={`text-lg font-bold font-mono tabular-nums leading-none ${textPrimary}`}>
                                {stat.total}
                              </div>
                              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                                {isEn ? 'tickets' : 'تیکت'}
                              </div>
                            </div>
                          </div>

                          {/* Today's Cartable Strip */}
                          <div
                            className={`mt-2.5 rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
                              stat.todayCount > 0
                                ? isLightMode
                                  ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                : isLightMode
                                ? 'bg-white border-slate-200 text-slate-500'
                                : 'bg-slate-900/80 border-slate-800 text-slate-400'
                            }`}
                          >
                            <span className="font-sans font-semibold">
                              {isEn ? "Today's Queue:" : 'کارتابل امروز:'}
                            </span>
                            <span>
                              <strong>{stat.todayCount}</strong>
                              {stat.todayCount > 0 && (
                                <span className="opacity-80 ms-1.5">
                                  ({isEn ? 'Open' : 'باز'}: {stat.todayActiveCount} ·{' '}
                                  {isEn ? 'Done' : 'حل'}: {stat.todayResolvedCount})
                                </span>
                              )}
                            </span>
                          </div>

                          {/* Active ratio bar */}
                          <div
                            className={`mt-2.5 h-1.5 w-full rounded-full overflow-hidden ${
                              isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                            }`}
                          >
                            <div
                              className={`h-full rounded-full ${
                                stat.overdueCount > 0 ? 'bg-rose-500' : 'bg-teal-500'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(4, activePct))}%` }}
                            />
                          </div>

                          {/* Clean tabular counters */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
                            <span className="text-sky-500">
                              {isEn ? 'Active' : 'باز'}: {stat.activeCount}
                            </span>
                            {stat.onHoldCount > 0 && (
                              <span className="text-amber-500">
                                {isEn ? 'Hold' : 'تعلیق'}: {stat.onHoldCount}
                              </span>
                            )}
                            {stat.overdueCount > 0 && (
                              <span className="text-rose-500 font-semibold">
                                {isEn ? 'Overdue' : 'تاخیر'}: {stat.overdueCount}
                              </span>
                            )}
                            <span className={textMuted}>
                              {isEn ? 'Closed' : 'بسته'}: {stat.resolvedClosedCount}
                            </span>
                          </div>

                          {/* Exact SDP status breakdown text line */}
                          {stat.statusBreakdown.length > 0 && (
                            <div className={`mt-1.5 text-[11px] truncate ${textMuted}`}>
                              {stat.statusBreakdown
                                .slice(0, 3)
                                .map((sb) => `${sb.name}: ${sb.count}`)
                                .join(' · ')}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr
                          className={`border-b text-[11px] font-semibold uppercase tracking-wide ${
                            isLightMode
                              ? 'border-slate-200 text-slate-500'
                              : 'border-slate-800 text-slate-400'
                          }`}
                        >
                          <th className="py-2.5 px-3 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                          <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Today' : 'کارتابل امروز'}</th>
                          <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Total' : 'کل'}</th>
                          <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Open' : 'باز'}</th>
                          <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'In Progress' : 'در حال انجام'}</th>
                          <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'On Hold' : 'تعلیق'}</th>
                          <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Overdue' : 'تاخیر SLA'}</th>
                          <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Closed' : 'بسته/حل‌شده'}</th>
                          <th className="py-2.5 px-3 text-start">{isEn ? 'Status Breakdown' : 'تفکیک وضعیت'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/40">
                        {visibleDashboardTechStats.map((stat) => {
                          const filterKey = stat.isUnassigned ? '__unassigned__' : stat.technicianName;
                          const isSelected = prefs.activeFilters.technicians.includes(filterKey);
                          return (
                            <tr
                              key={filterKey}
                              onClick={() => handleToggleTechnicianCard(stat)}
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? isLightMode
                                    ? 'bg-teal-50/80'
                                    : 'bg-teal-500/10'
                                  : isLightMode
                                  ? 'hover:bg-slate-50'
                                  : 'hover:bg-slate-800/40'
                              }`}
                            >
                              <td className="py-2.5 px-3 font-semibold">
                                <span className={stat.isUnassigned ? 'text-amber-500' : textPrimary}>
                                  {stat.isUnassigned && !isEn ? 'بدون کارشناس' : stat.technicianName}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums font-bold text-emerald-500">
                                {stat.todayCount}
                                {stat.todayCount > 0 && (
                                  <span className={`font-normal text-[10px] ms-1 ${textMuted}`}>
                                    ({stat.todayActiveCount}/{stat.todayResolvedCount})
                                  </span>
                                )}
                              </td>
                              <td className={`py-2.5 px-3 text-end font-mono tabular-nums font-bold ${textPrimary}`}>
                                {stat.total}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums text-sky-500">
                                {stat.openCount}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums text-indigo-400">
                                {stat.inProgressCount}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums text-amber-500">
                                {stat.onHoldCount}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums text-rose-500 font-semibold">
                                {stat.overdueCount}
                              </td>
                              <td className={`py-2.5 px-3 text-end font-mono tabular-nums ${textMuted}`}>
                                {stat.resolvedClosedCount}
                              </td>
                              <td className={`py-2.5 px-3 ${textMuted}`}>
                                {stat.statusBreakdown
                                  .map((sb) => `${sb.name} (${sb.count})`)
                                  .join(' · ')}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Persistent Multi-Filter & Pinned Presets Section */}
          <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceBg}`}>
            {/* Saved Filter Views / Pinned Presets Bar + Remember Switch */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${textPrimary}`}>
                  <Bookmark className="w-3.5 h-3.5 text-teal-500" />
                  <span>{isEn ? 'Saved Filter Views:' : 'فیلترهای ذخیره‌شده (دائمی):'}</span>
                </span>

                <button
                  type="button"
                  onClick={handleClearFilters}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    activeFilterCount === 0 && !prefs.activePresetId
                      ? isLightMode
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-teal-500/20 text-teal-300 border-teal-500/50'
                      : isLightMode
                      ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? 'All Tickets' : 'همه تیکت‌ها'}
                </button>

                {prefs.savedPresets.map((preset) => {
                  const isActive = prefs.activePresetId === preset.id;
                  const hasPresetAlert = Boolean(
                    (preset.filters.alertCreatedOlderThanValue &&
                      preset.filters.alertCreatedOlderThanValue > 0) ||
                      (preset.filters.alertLastResponseOlderThanValue &&
                        preset.filters.alertLastResponseOlderThanValue > 0)
                  );
                  return (
                    <div
                      key={preset.id}
                      className={`inline-flex items-center rounded-lg border text-xs overflow-hidden ${
                        isActive
                          ? isLightMode
                            ? 'bg-teal-50 border-teal-500 text-teal-900'
                            : 'bg-teal-500/15 border-teal-500 text-teal-200'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        className="px-2.5 py-1 font-medium hover:opacity-85 cursor-pointer flex items-center gap-1.5"
                      >
                        {preset.isDefault && <Pin className="w-3 h-3 text-teal-500" />}
                        {hasPresetAlert && (
                          <AlertTriangle
                            className="w-3 h-3 text-rose-500 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span>{preset.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleDefaultPreset(preset.id)}
                        title={isEn ? 'Pin as default view' : 'تنظیم به عنوان نمای پیش‌فرض'}
                        className="px-1.5 py-1 border-s border-slate-200/70 dark:border-slate-800 hover:text-teal-500 cursor-pointer"
                      >
                        <Pin className={`w-3 h-3 ${preset.isDefault ? 'text-teal-500' : 'opacity-40'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(preset.id)}
                        title={isEn ? 'Remove saved view' : 'حذف فیلتر ذخیره‌شده'}
                        className="px-1.5 py-1 border-s border-slate-200/70 dark:border-slate-800 hover:text-rose-500 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}

                {!isSavingPreset ? (
                  <button
                    type="button"
                    onClick={() => setIsSavingPreset(true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed text-xs font-medium transition cursor-pointer ${
                      isLightMode
                        ? 'border-teal-400 text-teal-700 hover:bg-teal-50'
                        : 'border-teal-500/50 text-teal-300 hover:bg-teal-500/10'
                    }`}
                  >
                    <Save className="w-3 h-3" />
                    <span>{isEn ? 'Save Current Filters as View' : 'ذخیره فیلتر فعلی'}</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={presetNameDraft}
                      onChange={(e) => setPresetNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSavePreset();
                        if (e.key === 'Escape') setIsSavingPreset(false);
                      }}
                      placeholder={isEn ? 'View name (e.g. Open SLA)' : 'نام فیلتر (مثلاً تیکت‌های باز فوری)'}
                      className={`px-2.5 py-1 rounded-lg text-xs w-48 ${inputCls}`}
                      autoFocus
                    />
                    <label className={`inline-flex items-center gap-1 text-[11px] cursor-pointer ${textMuted}`}>
                      <input
                        type="checkbox"
                        checked={presetDefaultDraft}
                        onChange={(e) => setPresetDefaultDraft(e.target.checked)}
                        className="accent-teal-500"
                      />
                      <span>{isEn ? 'Default' : 'پیش‌فرض'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleSavePreset}
                      disabled={!presetNameDraft.trim()}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {isEn ? 'Save' : 'ثبت'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSavingPreset(false)}
                      className={`px-2 py-1 rounded-lg text-xs cursor-pointer ${textMuted}`}
                    >
                      {isEn ? 'Cancel' : 'لغو'}
                    </button>
                  </div>
                )}
              </div>

              {/* Auto-Remember Switch + Sync Badge */}
              <div className="flex items-center gap-3 shrink-0">
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={prefs.rememberFilters}
                    onChange={(e) =>
                      updatePrefs((prev) => ({ ...prev, rememberFilters: e.target.checked }))
                    }
                    className="accent-teal-500 w-3.5 h-3.5"
                  />
                  <span className={textPrimary}>
                    {isEn ? 'Always remember active filters' : 'به‌خاطرسپاری خودکار فیلترها'}
                  </span>
                </label>

                <span className={`text-[11px] font-mono ${textMuted}`}>
                  {prefsSyncState === 'saving'
                    ? isEn
                      ? 'Saving...'
                      : 'در حال ذخیره...'
                    : prefsSyncState === 'saved'
                    ? isEn
                      ? 'Synced'
                      : 'ذخیره شد'
                    : ''}
                </span>
              </div>
            </div>

            {/* Primary Multi-Filter Controls Row */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search Box */}
              <div className="relative flex-1 min-w-[230px]">
                <Search className={`w-3.5 h-3.5 text-slate-400 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'}`} />
                <input
                  type="text"
                  value={prefs.activeFilters.search}
                  onChange={(e) => updateFilters({ search: e.target.value })}
                  placeholder={
                    isEn
                      ? 'Search #ID, subject, requester, technician...'
                      : 'جستجوی شماره تیکت، موضوع، درخواست‌کننده یا کارشناس...'
                  }
                  className={`w-full py-2 rounded-lg text-xs ${
                    isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'
                  } ${inputCls}`}
                />
              </div>

              <MultiFilterDropdown
                label={isEn ? 'Status' : 'وضعیت'}
                selectedValues={prefs.activeFilters.statuses}
                options={statusFilterOptions}
                onChange={(next) => updateFilters({ statuses: next })}
                isLightMode={isLightMode}
                isEn={isEn}
              />

              <MultiFilterDropdown
                label={isEn ? 'Technician' : 'کارشناس'}
                selectedValues={prefs.activeFilters.technicians}
                options={techFilterOptions}
                onChange={(next) => updateFilters({ technicians: next })}
                isLightMode={isLightMode}
                isEn={isEn}
                searchable
              />

              <MultiFilterDropdown
                label={isEn ? 'Priority' : 'اولویت'}
                selectedValues={prefs.activeFilters.priorities}
                options={priorityFilterOptions}
                onChange={(next) => updateFilters({ priorities: next })}
                isLightMode={isLightMode}
                isEn={isEn}
              />

              {groupFilterOptions.length > 0 && (
                <MultiFilterDropdown
                  label={isEn ? 'Group' : 'گروه پشتیبانی'}
                  selectedValues={prefs.activeFilters.groups}
                  options={groupFilterOptions}
                  onChange={(next) => updateFilters({ groups: next })}
                  isLightMode={isLightMode}
                  isEn={isEn}
                  searchable
                />
              )}

              {/* Sort Order */}
              <select
                value={prefs.activeFilters.sortBy}
                onChange={(e) =>
                  updateFilters({
                    sortBy: e.target.value as ManageEngineSdpFilterState['sortBy'],
                  })
                }
                className={`px-3 py-2 rounded-lg text-xs font-medium ${inputCls}`}
                aria-label={isEn ? 'Sort tickets' : 'مرتب‌سازی'}
              >
                <option value="created_desc">
                  {isEn ? 'Sort: Newest Created' : 'مرتب‌سازی: جدیدترین ایجاد'}
                </option>
                <option value="created_asc">
                  {isEn ? 'Sort: Oldest Created' : 'مرتب‌سازی: قدیمی‌ترین ایجاد'}
                </option>
                <option value="last_response_desc">
                  {isEn ? 'Sort: Latest Response' : 'مرتب‌سازی: آخرین پاسخ'}
                </option>
                <option value="last_response_asc">
                  {isEn ? 'Sort: Oldest Response' : 'مرتب‌سازی: قدیمی‌ترین پاسخ'}
                </option>
                <option value="id_desc">
                  {isEn ? 'Sort: Ticket # Desc' : 'مرتب‌سازی: شماره تیکت نزولی'}
                </option>
              </select>

              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    isLightMode
                      ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? `Reset (${activeFilterCount})` : `حذف فیلترها (${activeFilterCount})`}
                  </span>
                </button>
              )}
            </div>

            {/* Secondary Quick Toggles & Date Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateFilters({ hideClosed: !prefs.activeFilters.hideClosed })}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    prefs.activeFilters.hideClosed
                      ? 'bg-teal-600 text-white border-teal-600'
                      : isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? 'Hide Closed / Resolved' : 'مخفی کردن بسته‌شده‌ها'}
                </button>

                <button
                  type="button"
                  onClick={() => updateFilters({ overdueOnly: !prefs.activeFilters.overdueOnly })}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    prefs.activeFilters.overdueOnly
                      ? 'bg-rose-600 text-white border-rose-600'
                      : isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? 'SLA Overdue Only' : 'فقط دارای تاخیر SLA'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateFilters({ unassignedOnly: !prefs.activeFilters.unassignedOnly })
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    prefs.activeFilters.unassignedOnly
                      ? 'bg-amber-600 text-white border-amber-600'
                      : isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? 'Unassigned Only' : 'فقط بدون کارشناس'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateFilters({ unansweredOnly: !prefs.activeFilters.unansweredOnly })
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    prefs.activeFilters.unansweredOnly
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? 'Unanswered Only' : 'فقط بدون پاسخ اولیه'}
                </button>
              </div>

              {/* Date Field & Date Window Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={prefs.activeFilters.dateField}
                  onChange={(e) =>
                    updateFilters({
                      dateField: e.target.value === 'lastResponse' ? 'lastResponse' : 'created',
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                >
                  <option value="created">{isEn ? 'Created Date' : 'تاریخ ایجاد'}</option>
                  <option value="lastResponse">{isEn ? 'Last Response Date' : 'تاریخ آخرین پاسخ'}</option>
                </select>
                <select
                  value={prefs.activeFilters.dateRangePreset}
                  onChange={(e) =>
                    updateFilters({
                      dateRangePreset: e.target.value as ManageEngineSdpFilterState['dateRangePreset'],
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                >
                  <option value="all">{isEn ? 'All Dates' : 'همه تاریخ‌ها'}</option>
                  <option value="today">{isEn ? 'Today' : 'امروز'}</option>
                  <option value="yesterday">{isEn ? 'Yesterday' : 'دیروز'}</option>
                  <option value="7d">{isEn ? 'Last 7 Days' : '۷ روز گذشته'}</option>
                  <option value="14d">{isEn ? 'Last 14 Days' : '۱۴ روز گذشته'}</option>
                  <option value="30d">{isEn ? 'Last 1 Month (30d)' : '۱ ماه گذشته'}</option>
                  <option value="60d">{isEn ? 'Last 2 Months (60d)' : '۲ ماه گذشته'}</option>
                  <option value="90d">{isEn ? 'Last 3 Months (90d)' : '۳ ماه گذشته'}</option>
                  <option value="180d">{isEn ? 'Last 6 Months (180d)' : '۶ ماه گذشته'}</option>
                  <option value="270d">{isEn ? 'Last 9 Months (270d)' : '۹ ماه گذشته'}</option>
                  <option value="1y">{isEn ? 'Last 1 Year' : '۱ سال گذشته'}</option>
                  <option value="2y">{isEn ? 'Last 2 Years' : '۲ سال گذشته'}</option>
                  <option value="custom">{isEn ? 'Custom Range' : 'بازه دلخواه'}</option>
                </select>

                {prefs.activeFilters.dateRangePreset === 'custom' && (
                  <>
                    <input
                      type="date"
                      value={prefs.activeFilters.dateFrom}
                      onChange={(e) => updateFilters({ dateFrom: e.target.value })}
                      className={`px-2 py-1.5 rounded-lg text-xs font-mono ${inputCls}`}
                    />
                    <span className={`text-xs ${textMuted}`}>—</span>
                    <input
                      type="date"
                      value={prefs.activeFilters.dateTo}
                      onChange={(e) => updateFilters({ dateTo: e.target.value })}
                      className={`px-2 py-1.5 rounded-lg text-xs font-mono ${inputCls}`}
                    />
                  </>
                )}
              </div>
            </div>

            {/* Red Row Alert Thresholds (Saved automatically inside Saved Views / Presets) */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t ${
                isLightMode ? 'border-slate-200/80' : 'border-slate-800/80'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className={textPrimary}>
                    {isEn ? 'Red Row Alert:' : 'هشدار قرمز سطرها:'}
                  </span>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Red Row Alert Thresholds' : 'قوانین قرمز شدن سطر تیکت'}
                    infoWhatEn="Highlights ticket rows in red whenever Created Date age or Last Response age exceeds the threshold you configure here."
                    infoWhatFa="اگر سن تاریخ ایجاد یا زمان سپری‌شده از آخرین پاسخ تیکت بیشتر از مقدار مشخص‌شده شود، کل سطر جدول به رنگ قرمز مشخص می‌شود."
                    infoWhyEn="Helps spot aging or neglected tickets immediately in queues and Saved Filter Views."
                    infoWhyFa="برای شناسایی سریع تیکت‌های معطل‌مانده یا بی‌جواب در صف و ذخیره دائمی این شرط در فیلترهای ذخیره‌شده ضروری است."
                    infoExampleEn="Created > 48 Hours OR Last Response > 12 Hours -> saves into any Saved View preset."
                    infoExampleFa="مثال: تاریخ ایجاد بیشتر از ۲ روز یا آخرین پاسخ بیشتر از ۱۲ ساعت (با کلیک روی ذخیره فیلتر فعلی برای همیشه ذخیره می‌شود)."
                  />
                </div>

                {/* Created Age Threshold */}
                <div className="flex items-center gap-1.5">
                  <span className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Created >' : 'تاریخ ایجاد بیشتر از'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step="any"
                    value={prefs.activeFilters.alertCreatedOlderThanValue ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      updateFilters({
                        alertCreatedOlderThanValue:
                          raw === '' ? null : sanitizeAlertThresholdValue(raw),
                      });
                    }}
                    placeholder={isEn ? 'Off' : 'غیرفعال'}
                    className={`w-20 px-2 py-1 rounded-lg text-xs font-mono tabular-nums ${inputCls}`}
                    aria-label={isEn ? 'Highlight red if created older than' : 'هشدار قرمز اگر تاریخ ایجاد بیشتر از'}
                  />
                  <select
                    value={prefs.activeFilters.alertCreatedOlderThanUnit || 'hours'}
                    onChange={(e) =>
                      updateFilters({
                        alertCreatedOlderThanUnit: sanitizeAlertThresholdUnit(e.target.value),
                      })
                    }
                    className={`px-2 py-1 rounded-lg text-xs ${inputCls}`}
                    aria-label={isEn ? 'Created threshold unit' : 'واحد زمان تاریخ ایجاد'}
                  >
                    <option value="minutes">{isEn ? 'Minutes' : 'دقیقه'}</option>
                    <option value="hours">{isEn ? 'Hours' : 'ساعت'}</option>
                    <option value="days">{isEn ? 'Days' : 'روز'}</option>
                  </select>
                  {prefs.activeFilters.alertCreatedOlderThanValue ? (
                    <button
                      type="button"
                      onClick={() => updateFilters({ alertCreatedOlderThanValue: null })}
                      title={isEn ? 'Clear created alert threshold' : 'پاک کردن شرط تاریخ ایجاد'}
                      className={`p-1 rounded hover:text-rose-500 cursor-pointer ${textMuted}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>

                {/* Last Response Age Threshold */}
                <div className="flex items-center gap-1.5">
                  <span className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Last Response >' : 'آخرین پاسخ بیشتر از'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step="any"
                    value={prefs.activeFilters.alertLastResponseOlderThanValue ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      updateFilters({
                        alertLastResponseOlderThanValue:
                          raw === '' ? null : sanitizeAlertThresholdValue(raw),
                      });
                    }}
                    placeholder={isEn ? 'Off' : 'غیرفعال'}
                    className={`w-20 px-2 py-1 rounded-lg text-xs font-mono tabular-nums ${inputCls}`}
                    aria-label={isEn ? 'Highlight red if last response older than' : 'هشدار قرمز اگر آخرین پاسخ بیشتر از'}
                  />
                  <select
                    value={prefs.activeFilters.alertLastResponseOlderThanUnit || 'hours'}
                    onChange={(e) =>
                      updateFilters({
                        alertLastResponseOlderThanUnit: sanitizeAlertThresholdUnit(e.target.value),
                      })
                    }
                    className={`px-2 py-1 rounded-lg text-xs ${inputCls}`}
                    aria-label={isEn ? 'Last response threshold unit' : 'واحد زمان آخرین پاسخ'}
                  >
                    <option value="minutes">{isEn ? 'Minutes' : 'دقیقه'}</option>
                    <option value="hours">{isEn ? 'Hours' : 'ساعت'}</option>
                    <option value="days">{isEn ? 'Days' : 'روز'}</option>
                  </select>
                  {prefs.activeFilters.alertLastResponseOlderThanValue ? (
                    <button
                      type="button"
                      onClick={() => updateFilters({ alertLastResponseOlderThanValue: null })}
                      title={isEn ? 'Clear last response alert threshold' : 'پاک کردن شرط آخرین پاسخ'}
                      className={`p-1 rounded hover:text-rose-500 cursor-pointer ${textMuted}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {hasAnyRowAlertThreshold && (
                <div
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold font-mono tabular-nums ${
                    rowAlertCountInFiltered > 0
                      ? isLightMode
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-600'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <AlertTriangle className="w-3 h-3 shrink-0 text-rose-500" />
                  <span>
                    {isEn
                      ? `${rowAlertCountInFiltered.toLocaleString()} row(s) flagged red`
                      : `${rowAlertCountInFiltered.toLocaleString('fa-IR')} سطر قرمز شده`}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Workspace View Switcher: Tickets Queue | Report | Department Involvement | User Ticket History */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className={`inline-flex flex-wrap rounded-xl border p-1 ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setWorkspaceTab('queue')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  workspaceTab === 'queue'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-teal-600 text-white'
                    : textMuted
                }`}
              >
                <FolderKanban className="w-4 h-4" />
                <span>
                  {isEn
                    ? `Tickets Queue (${filteredTickets.length})`
                    : `صف تیکت‌ها (${filteredTickets.length.toLocaleString('fa-IR')})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab('report')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  workspaceTab === 'report'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-teal-600 text-white'
                    : textMuted
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>{isEn ? 'Report' : 'ریپورت'}</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab('involvement')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  workspaceTab === 'involvement'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-teal-600 text-white'
                    : textMuted
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>{isEn ? 'Dept Involvement & Top Requesters' : 'درصد درگیری و دپارتمان‌ها'}</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab('user_history')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  workspaceTab === 'user_history'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-teal-600 text-white'
                    : textMuted
                }`}
              >
                <UserSearch className="w-4 h-4" />
                <span>{isEn ? 'User Ticket History' : 'جستجوی تیکت‌های کاربر'}</span>
              </button>
            </div>
          </div>

          <div className={workspaceTab === 'report' ? '' : 'hidden'}>
            <ManageEngineSdpReportTab
              report={reportData}
              loading={reportLoading}
              error={reportError}
              isLightMode={isLightMode}
              isEn={isEn}
              dateRangePreset={prefs.activeFilters.dateRangePreset}
              selectedTechnicians={prefs.activeFilters.technicians}
              technicianOptions={overview.facets.technicians}
              ictHeadcountOverride={ictHeadcountOverride}
              onChangeIctHeadcountOverride={setIctHeadcountOverride}
              surveyQueryReportId={prefs.surveyQueryReportId || ''}
              onChangeSurveyQueryReportId={(id) =>
                updatePrefs((prev) => ({ ...prev, surveyQueryReportId: id }))
              }
              onToggleTechnician={(techName) => {
                const curr = prefs.activeFilters.technicians;
                const next = curr.includes(techName)
                  ? curr.filter((x) => x !== techName)
                  : [...curr, techName];
                updateFilters({ technicians: next });
              }}
              onClearTechnicians={() => updateFilters({ technicians: [] })}
              onRefreshReport={(force) => void loadReport(force)}
              onOpenTicketById={(idOrDisplayId) => {
                const existing = (overview?.tickets || []).find(
                  (t) => t.id === idOrDisplayId || t.displayId === idOrDisplayId
                );
                if (existing) {
                  void openTicketDrawer(existing);
                  return;
                }
                const repRow = (reportData?.ticketMetrics || []).find(
                  (t) => t.id === idOrDisplayId || t.displayId === idOrDisplayId
                );
                const fallbackItem: SdpTicketItem = {
                  id: repRow?.id || idOrDisplayId,
                  displayId: repRow?.displayId || idOrDisplayId,
                  subject: repRow?.subject || `#${idOrDisplayId}`,
                  shortDescription: '',
                  status: {
                    id: repRow?.statusName || 'open',
                    name: repRow?.statusName || 'Open',
                    isClosed: Boolean(repRow?.isClosed),
                    bucket: repRow?.statusBucket || 'open',
                  },
                  technician: {
                    id: repRow?.technicianId || '__unassigned__',
                    name: repRow?.technicianName || 'Unassigned',
                    isUnassigned: Boolean(repRow?.isUnassigned),
                  },
                  requester: {
                    id: '',
                    name: repRow?.requesterName || '-',
                  },
                  group: {
                    id: repRow?.groupName || '-',
                    name: repRow?.groupName || '-',
                  },
                  priority: {
                    id: repRow?.priorityName || '-',
                    name: repRow?.priorityName || '-',
                  },
                  category: repRow?.category || '',
                  subcategory: '',
                  requestType: '',
                  site: '',
                  createdAt: repRow?.createdAt || null,
                  createdAtMs: repRow?.createdAtMs || null,
                  createdDisplay: repRow?.createdDisplay || '',
                  lastResponseAt: null,
                  lastResponseAtMs: null,
                  lastResponseDisplay: '',
                  lastResponseSource: 'none',
                  lastUpdatedAt: null,
                  lastUpdatedAtMs: null,
                  dueByAt: null,
                  dueByAtMs: null,
                  isOverdue: false,
                  isFirstResponseOverdue: false,
                  hasNotes: false,
                  hasConversation: false,
                  hasUnrepliedResponse: false,
                };
                void openTicketDrawer(fallbackItem);
              }}
            />
          </div>
          <div className={workspaceTab === 'involvement' ? '' : 'hidden'}>
            <ManageEngineSdpDepartmentInvolvementTab
              report={deptInvData}
              sessionUserKey={sessionUserKey}
              loading={deptInvLoading}
              error={deptInvError}
              isLightMode={isLightMode}
              isEn={isEn}
              dateRangePreset={deptInvDateRangePreset}
              dateField={deptInvDateField}
              dateFrom={deptInvDateFrom}
              dateTo={deptInvDateTo}
              onChangeDateRange={(patch) => {
                if (patch.dateRangePreset !== undefined) {
                  setDeptInvDateRangePreset(patch.dateRangePreset);
                }
                if (patch.dateField !== undefined) {
                  setDeptInvDateField(patch.dateField);
                }
                if (patch.dateFrom !== undefined) {
                  setDeptInvDateFrom(patch.dateFrom);
                }
                if (patch.dateTo !== undefined) {
                  setDeptInvDateTo(patch.dateTo);
                }
              }}
              onRefresh={(force) => void loadDeptInvolvement(force)}
              onOpenTicketById={(idOrDisplayId) => {
                const existing = (overview?.tickets || []).find(
                  (t) => t.id === idOrDisplayId || t.displayId === idOrDisplayId
                );
                if (existing) {
                  void openTicketDrawer(existing);
                  return;
                }
                const compactRow = (deptInvData?.tickets || []).find(
                  (t) => t.id === idOrDisplayId || t.displayId === idOrDisplayId
                );
                const fallbackItem: SdpTicketItem = {
                  id: compactRow?.id || idOrDisplayId,
                  displayId: compactRow?.displayId || idOrDisplayId,
                  subject: compactRow?.subject || `#${idOrDisplayId}`,
                  shortDescription: '',
                  status: {
                    id: compactRow?.isClosed ? 'closed' : 'open',
                    name: compactRow?.isClosed ? 'Closed' : 'Open',
                    isClosed: Boolean(compactRow?.isClosed),
                    bucket: compactRow?.isClosed ? 'closed' : 'open',
                  },
                  technician: {
                    id: compactRow?.technicianId || '__unassigned__',
                    name: compactRow?.technicianName || 'Unassigned',
                    isUnassigned: Boolean(compactRow?.isUnassigned),
                  },
                  requester: {
                    id: compactRow?.requesterKey || '',
                    name: compactRow?.requesterName || '-',
                    email: compactRow?.requesterEmail || undefined,
                    department: compactRow?.isUnspecifiedDept ? undefined : compactRow?.department,
                  },
                  group: {
                    id: '-',
                    name: '-',
                  },
                  priority: {
                    id: '-',
                    name: '-',
                  },
                  category: compactRow?.category || '',
                  subcategory: '',
                  requestType: '',
                  site: '',
                  createdAt: null,
                  createdAtMs: null,
                  createdDisplay: '',
                  lastResponseAt: null,
                  lastResponseAtMs: null,
                  lastResponseDisplay: '',
                  lastResponseSource: 'none',
                  lastUpdatedAt: null,
                  lastUpdatedAtMs: null,
                  dueByAt: null,
                  dueByAtMs: null,
                  isOverdue: false,
                  isFirstResponseOverdue: false,
                  hasNotes: false,
                  hasConversation: false,
                  hasUnrepliedResponse: false,
                };
                void openTicketDrawer(fallbackItem);
              }}
              onInspectRequesterHistory={(requesterQuery) => {
                setUserHistoryJumpReq({ query: requesterQuery, nonce: Date.now() });
                setWorkspaceTab('user_history');
              }}
            />
          </div>
          <div className={workspaceTab === 'user_history' ? '' : 'hidden'}>
            <ManageEngineSdpUserHistoryTab
              connectorId={activeConnectorId}
              sessionUserKey={sessionUserKey}
              isLightMode={isLightMode}
              isEn={isEn}
              initialSearchRequest={userHistoryJumpReq}
              onOpenTicketById={(idOrDisplayId, userRow?: SdpUserTicketRow) => {
                const existing = (overview?.tickets || []).find(
                  (t) => t.id === idOrDisplayId || t.displayId === idOrDisplayId
                );
                if (existing) {
                  void openTicketDrawer(existing);
                  return;
                }
                const fallbackItem: SdpTicketItem = {
                  id: userRow?.id || idOrDisplayId,
                  displayId: userRow?.displayId || idOrDisplayId,
                  subject: userRow?.subject || `#${idOrDisplayId}`,
                  shortDescription: userRow?.shortDescription || '',
                  status: {
                    id: userRow?.statusName || (userRow?.isClosed ? 'closed' : 'open'),
                    name: userRow?.statusName || (userRow?.isClosed ? 'Closed' : 'Open'),
                    isClosed: Boolean(userRow?.isClosed),
                    bucket: userRow?.statusBucket || (userRow?.isClosed ? 'closed' : 'open'),
                  },
                  technician: {
                    id: userRow?.technicianId || '__unassigned__',
                    name: userRow?.technicianName || 'Unassigned',
                    isUnassigned: Boolean(userRow?.isUnassigned),
                  },
                  requester: {
                    id: '',
                    name: '-',
                  },
                  group: {
                    id: userRow?.groupName || '-',
                    name: userRow?.groupName || '-',
                  },
                  priority: {
                    id: userRow?.priorityName || '-',
                    name: userRow?.priorityName || '-',
                  },
                  category: userRow?.category || '',
                  subcategory: userRow?.subcategory || '',
                  requestType: userRow?.requestType || '',
                  site: userRow?.site || '',
                  createdAt: userRow?.createdAt || null,
                  createdAtMs: userRow?.createdAtMs || null,
                  createdDisplay: userRow?.createdDisplay || '',
                  lastResponseAt: userRow?.lastResponseAt || null,
                  lastResponseAtMs: userRow?.lastResponseAtMs || null,
                  lastResponseDisplay: userRow?.lastResponseDisplay || '',
                  lastResponseSource: 'none',
                  lastUpdatedAt: null,
                  lastUpdatedAtMs: null,
                  dueByAt: userRow?.dueByAt || null,
                  dueByAtMs: userRow?.dueByAtMs || null,
                  isOverdue: Boolean(userRow?.isOverdue),
                  isFirstResponseOverdue: Boolean(userRow?.isFirstResponseOverdue),
                  hasNotes: Boolean(userRow?.hasNotes),
                  hasConversation: Boolean(userRow?.hasConversation),
                  hasUnrepliedResponse: Boolean(userRow?.hasUnrepliedResponse),
                };
                void openTicketDrawer(fallbackItem);
              }}
            />
          </div>
          <div className={workspaceTab === 'queue' ? '' : 'hidden'}>
          {/* Tickets Data Grid Table */}
          <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
            <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <Filter className="w-3.5 h-3.5 text-teal-500" />
                <span className={`font-semibold ${textPrimary}`}>
                  {isEn
                    ? `Tickets Queue (${filteredTickets.length})`
                    : `لیست تیکت‌ها (${filteredTickets.length.toLocaleString('fa-IR')})`}
                </span>
                {refreshing && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-teal-500">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>{isEn ? 'Syncing...' : 'در حال همگام‌سازی...'}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className={textMuted}>{isEn ? 'Rows:' : 'تعداد در صفحه:'}</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value) || 25);
                    setCurrentPage(1);
                  }}
                  className={`px-2 py-1 rounded-md text-xs font-mono ${inputCls}`}
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            {paginatedTickets.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <FolderKanban className="w-10 h-10 mx-auto text-slate-400 opacity-70" />
                <div className={`text-sm font-semibold ${textPrimary}`}>
                  {isEn
                    ? 'No tickets match your active filters'
                    : 'هیچ تیکتی با فیلترهای انتخاب‌شده یافت نشد'}
                </div>
                <p className={`text-xs ${textMuted}`}>
                  {isEn
                    ? 'Adjust your search, status, technician, or date filters above.'
                    : 'فیلترهای وضعیت، کارشناس، بازه زمانی یا جستجو را تغییر دهید یا فیلترها را بازنشانی کنید.'}
                </p>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Reset Filters' : 'بازنشانی فیلترها'}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase tracking-wide ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2.5 px-3 text-start w-24">#ID</th>
                      <th className="py-2.5 px-3 text-start min-w-[260px]">
                        {isEn ? 'Subject & Requester' : 'موضوع و درخواست‌کننده'}
                      </th>
                      <th className="py-2.5 px-3 text-start min-w-[140px]">
                        {isEn ? 'Technician' : 'کارشناس مسئول'}
                      </th>
                      <th className="py-2.5 px-3 text-start min-w-[130px]">
                        {isEn ? 'Status' : 'وضعیت'}
                      </th>
                      <th className="py-2.5 px-3 text-start min-w-[100px]">
                        {isEn ? 'Priority' : 'اولویت'}
                      </th>
                      <th className="py-2.5 px-3 text-start min-w-[150px]">
                        {isEn ? 'Created Date' : 'تاریخ ایجاد'}
                      </th>
                      <th className="py-2.5 px-3 text-start min-w-[155px]">
                        {isEn ? 'Last Response' : 'آخرین پاسخ'}
                      </th>
                      <th className="py-2.5 px-3 text-end w-24">{isEn ? 'Action' : 'عملیات'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {(() => {
                      const alertNowMs = Date.now();
                      const createdThreshTag = formatThresholdShort(
                        prefs.activeFilters.alertCreatedOlderThanValue,
                        prefs.activeFilters.alertCreatedOlderThanUnit,
                        isEn
                      );
                      const responseThreshTag = formatThresholdShort(
                        prefs.activeFilters.alertLastResponseOlderThanValue,
                        prefs.activeFilters.alertLastResponseOlderThanUnit,
                        isEn
                      );
                      return paginatedTickets.map((tk) => {
                        const rowAlert = evaluateTicketRowAlert(
                          tk,
                          prefs.activeFilters,
                          alertNowMs
                        );
                        return (
                          <tr
                            key={tk.id}
                            onClick={() => void openTicketDrawer(tk)}
                            className={`cursor-pointer transition ${
                              rowAlert.isAlert
                                ? isLightMode
                                  ? 'bg-rose-50/90 hover:bg-rose-100/90 border-s-4 border-s-rose-600'
                                  : 'bg-rose-950/45 hover:bg-rose-900/50 border-s-4 border-s-rose-500'
                                : isLightMode
                                ? 'hover:bg-slate-50/90'
                                : 'hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="py-3 px-3 align-top font-mono tabular-nums whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                {rowAlert.isAlert && (
                                  <span
                                    title={
                                      isEn
                                        ? 'Age alert threshold exceeded'
                                        : 'هشدار عبور از آستانه زمانی'
                                    }
                                    className="inline-flex items-center shrink-0"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                  </span>
                                )}
                                <span
                                  className={`font-bold ${
                                    rowAlert.isAlert
                                      ? isLightMode
                                        ? 'text-rose-700'
                                        : 'text-rose-300'
                                      : textPrimary
                                  }`}
                                >
                                  #{tk.displayId}
                                </span>
                                {tk.isOverdue && !tk.status.isClosed && (
                                  <span
                                    className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                                    title={isEn ? 'SLA Overdue' : 'تاخیر SLA'}
                                  />
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top">
                              <div className={`font-semibold leading-snug line-clamp-2 ${textPrimary}`}>
                                {tk.subject}
                              </div>
                              <div
                                className={`mt-1 text-[11px] flex flex-wrap items-center gap-x-1.5 ${textMuted}`}
                              >
                                <span>{tk.requester.name}</span>
                                {tk.group.name !== '-' && <span>· {tk.group.name}</span>}
                                {tk.category && <span>· {tk.category}</span>}
                                {tk.isOverdue && !tk.status.isClosed && (
                                  <span className="text-rose-500 font-semibold">
                                    · {isEn ? 'Overdue' : 'تاخیر SLA'}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top whitespace-nowrap">
                              <span
                                className={`font-medium ${
                                  tk.technician.isUnassigned ? 'text-amber-500' : textPrimary
                                }`}
                              >
                                {tk.technician.isUnassigned && !isEn
                                  ? 'بدون کارشناس'
                                  : tk.technician.name}
                              </span>
                            </td>

                            <td className="py-3 px-3 align-top whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${getStatusBadgeClasses(
                                  tk.status.bucket,
                                  isLightMode
                                )}`}
                              >
                                {tk.status.name}
                              </span>
                            </td>

                            <td className="py-3 px-3 align-top whitespace-nowrap">
                              <span className={textPrimary}>{tk.priority.name}</span>
                            </td>

                            <td className="py-3 px-3 align-top whitespace-nowrap font-mono tabular-nums">
                              <div
                                className={
                                  rowAlert.createdBreached
                                    ? isLightMode
                                      ? 'text-rose-700 font-semibold'
                                      : 'text-rose-300 font-semibold'
                                    : textPrimary
                                }
                              >
                                {formatDateTime(tk.createdAt, tk.createdDisplay, isEn)}
                              </div>
                              {tk.createdAtMs && (
                                <div
                                  className={`text-[10px] mt-0.5 flex items-center gap-1.5 ${
                                    rowAlert.createdBreached
                                      ? 'text-rose-500 font-semibold'
                                      : textMuted
                                  }`}
                                >
                                  <span>{formatRelativeAge(tk.createdAtMs, isEn)}</span>
                                  {rowAlert.createdBreached && createdThreshTag && (
                                    <span>
                                      · &gt; {createdThreshTag}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-3 align-top whitespace-nowrap font-mono tabular-nums">
                              {tk.lastResponseAt || tk.lastResponseDisplay ? (
                                <>
                                  <div
                                    className={
                                      rowAlert.responseBreached
                                        ? isLightMode
                                          ? 'text-rose-700 font-semibold'
                                          : 'text-rose-300 font-semibold'
                                        : textPrimary
                                    }
                                  >
                                    {formatDateTime(tk.lastResponseAt, tk.lastResponseDisplay, isEn)}
                                  </div>
                                  {tk.lastResponseAtMs && (
                                    <div
                                      className={`text-[10px] mt-0.5 flex items-center gap-1.5 ${
                                        rowAlert.responseBreached
                                          ? 'text-rose-500 font-semibold'
                                          : textMuted
                                      }`}
                                    >
                                      <span>{formatRelativeAge(tk.lastResponseAtMs, isEn)}</span>
                                      {rowAlert.responseBreached && responseThreshTag && (
                                        <span>· &gt; {responseThreshTag}</span>
                                      )}
                                    </div>
                                  )}
                                </>
                              ) : tk.hasConversation || tk.hasNotes ? (
                                <span className="inline-flex items-center gap-1 text-teal-500 font-sans text-[11px] font-medium">
                                  <MessageSquare className="w-3 h-3 shrink-0" />
                                  <span>
                                    {tk.hasConversation
                                      ? isEn
                                        ? 'Has conversation'
                                        : 'دارای مکاتبه'
                                      : isEn
                                      ? 'Has notes'
                                      : 'دارای یادداشت'}
                                  </span>
                                </span>
                              ) : (
                                <span
                                  className={`font-sans text-[11px] ${
                                    rowAlert.responseMissingBreached
                                      ? 'text-rose-500 font-semibold'
                                      : 'text-amber-500'
                                  }`}
                                >
                                  {isEn ? 'No response yet' : 'بدون پاسخ'}
                                  {rowAlert.responseMissingBreached && responseThreshTag
                                    ? ` (> ${responseThreshTag})`
                                    : ''}
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-3 align-top text-end whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void openTicketDrawer(tk);
                                }}
                                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition cursor-pointer ${
                                  isLightMode
                                    ? 'bg-white border-slate-300 text-slate-700 hover:border-teal-500 hover:text-teal-700'
                                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-teal-500 hover:text-teal-300'
                                }`}
                              >
                                {isEn ? 'Open' : 'مشاهده'}
                              </button>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Footer */}
            {filteredTickets.length > pageSize && (
              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <div className={`font-mono tabular-nums ${textMuted}`}>
                  {isEn
                    ? `Page ${safePage} of ${totalPages} (${filteredTickets.length} tickets)`
                    : `صفحه ${safePage} از ${totalPages} (${filteredTickets.length} تیکت)`}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700'
                        : 'bg-slate-950 border-slate-700 text-slate-200'
                    }`}
                  >
                    {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700'
                        : 'bg-slate-950 border-slate-700 text-slate-200'
                    }`}
                  >
                    {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
        </>
      )}

      {/* Ticket Detail & Response Slide-Over Drawer (Portaled above Navbar & respecting bottom-8 footer clearance) */}
      {selectedTicketSummary &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const activeApprovalState =
              ticketDetail?.approvalSummary?.state ?? selectedTicketSummary.approvalStatus?.state;
            const activeApprovalLabel =
              ticketDetail?.approvalSummary?.statusName ?? selectedTicketSummary.approvalStatus?.label;
            const approvalMeta = getApprovalVisualMeta(
              activeApprovalState,
              activeApprovalLabel,
              isLightMode,
              isEn
            );
            const activeTicket = ticketDetail?.ticket ?? selectedTicketSummary;

            return (
              <div
                dir={isEn ? 'ltr' : 'rtl'}
                className="fixed top-0 left-0 right-0 bottom-8 z-[9999] flex justify-end bg-slate-950/65 backdrop-blur-[2px]"
                onClick={() => setSelectedTicketSummary(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`w-full ${
                    isDrawerMaximized ? 'max-w-full' : 'max-w-2xl'
                  } h-full border-s shadow-2xl flex flex-col overflow-hidden transition-all duration-150 ${
                    isLightMode
                      ? 'bg-white border-slate-200 text-slate-900'
                      : 'bg-slate-900 border-slate-800 text-slate-100'
                  }`}
                >
                  {/* Solid Sticky Drawer Header */}
                  <div
                    className={`px-5 py-3.5 border-b flex items-start justify-between gap-3 shrink-0 ${
                      isLightMode
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-teal-500">
                          #{activeTicket.displayId}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${getStatusBadgeClasses(
                            activeTicket.status.bucket,
                            isLightMode
                          )}`}
                        >
                          {activeTicket.status.name}
                        </span>
                        {activeTicket.isOverdue && !activeTicket.status.isClosed && (
                          <span className="text-[11px] font-semibold text-rose-500">
                            {isEn ? 'SLA Overdue' : 'تاخیر SLA'}
                          </span>
                        )}
                        {/* Live Blinking Approval Status Indicator right in header strip */}
                        <button
                          type="button"
                          onClick={() => setDrawerTab('approvals')}
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer transition hover:opacity-90 ${approvalMeta.pillCls}`}
                          title={isEn ? 'View Approvals tab' : 'مشاهده تب تاییدیه‌ها'}
                        >
                          <span className="relative flex h-2 w-2 shrink-0">
                            {approvalMeta.shouldBlink && (
                              <span
                                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${approvalMeta.pingColor}`}
                              />
                            )}
                            <span
                              className={`relative inline-flex rounded-full h-2 w-2 ${approvalMeta.dotColor}`}
                            />
                          </span>
                          <span>{approvalMeta.label}</span>
                        </button>
                      </div>
                      <h3 className={`text-base font-bold leading-snug ${textPrimary}`}>
                        {activeTicket.subject}
                      </h3>
                      <div className={`text-xs flex flex-wrap items-center gap-x-2 ${textMuted}`}>
                        <span>
                          {isEn ? 'Requester:' : 'درخواست‌کننده:'}{' '}
                          <strong className={textPrimary}>{activeTicket.requester.name}</strong>
                          {activeTicket.requester.email
                            ? ` (${activeTicket.requester.email})`
                            : ''}
                        </span>
                        {activeTicket.group.name !== '-' && (
                          <span>· {activeTicket.group.name}</span>
                        )}
                      </div>
                      {activeTicket.tags && activeTicket.tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <Tag className="w-3 h-3 text-sky-500 shrink-0" />
                          {activeTicket.tags.map((tg) => (
                            <span
                              key={tg.id || tg.name}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                                isLightMode
                                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                                  : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                              }`}
                            >
                              {tg.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsDrawerMaximized((prev) => !prev)}
                        title={
                          isDrawerMaximized
                            ? isEn
                              ? 'Restore Drawer Size'
                              : 'حالت عادی'
                            : isEn
                            ? 'Expand Full Width'
                            : 'بزرگ‌نمایی تمام‌عرض'
                        }
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isLightMode
                            ? 'border-slate-200 text-slate-500 hover:bg-slate-100'
                            : 'border-slate-700 text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        {isDrawerMaximized ? (
                          <Minimize2 className="w-4 h-4" />
                        ) : (
                          <Maximize2 className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTicketSummary(null)}
                        title={isEn ? 'Close' : 'بستن'}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isLightMode
                            ? 'border-slate-200 text-slate-500 hover:bg-slate-100'
                            : 'border-slate-700 text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Drawer Sub-Navigation Tabs */}
                  <div
                    className={`px-5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0 ${
                      isLightMode
                        ? 'bg-slate-50/90 border-slate-200'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setDrawerTab('details')}
                      className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
                        drawerTab === 'details'
                          ? 'border-teal-500 text-teal-500'
                          : isLightMode
                          ? 'border-transparent text-slate-500 hover:text-slate-800'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Details & Conversations' : 'جزئیات و مکاتبات'}</span>
                      {ticketDetail && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                            isLightMode
                              ? 'bg-slate-200/80 text-slate-700'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {ticketDetail.conversations.length + ticketDetail.notes.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrawerTab('approvals')}
                      className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
                        drawerTab === 'approvals'
                          ? 'border-teal-500 text-teal-500'
                          : isLightMode
                          ? 'border-transparent text-slate-500 hover:text-slate-800'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Approvals' : 'تاییدیه‌ها'}</span>
                      <span className="relative flex h-2 w-2 shrink-0">
                        {approvalMeta.shouldBlink && (
                          <span
                            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${approvalMeta.pingColor}`}
                          />
                        )}
                        <span
                          className={`relative inline-flex rounded-full h-2 w-2 ${approvalMeta.dotColor}`}
                        />
                      </span>
                      {ticketDetail && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                            isLightMode
                              ? 'bg-slate-200/80 text-slate-700'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {ticketDetail.approvals.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrawerTab('history')}
                      className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
                        drawerTab === 'history'
                          ? 'border-teal-500 text-teal-500'
                          : isLightMode
                          ? 'border-transparent text-slate-500 hover:text-slate-800'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>{isEn ? 'History' : 'تاریخچه تغییرات'}</span>
                      {ticketDetail && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                            isLightMode
                              ? 'bg-slate-200/80 text-slate-700'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {ticketDetail.history.length}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Scrollable Tab Body */}
                  <div className="p-5 space-y-5 flex-1 overflow-y-auto custom-scrollbar">
                    {drawerTab === 'details' && (
                      <>
                        {/* Key Timestamps, Approval Status Card & Cross-Navigation */}
                        <div className={`grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border p-3.5 ${subSurfaceBg}`}>
                          <div>
                            <div className={`text-[11px] ${textMuted}`}>{isEn ? 'Created' : 'تاریخ ایجاد'}</div>
                            <div className={`text-xs font-mono tabular-nums font-semibold mt-0.5 ${textPrimary}`}>
                              {formatDateTime(
                                activeTicket.createdAt,
                                activeTicket.createdDisplay,
                                isEn
                              )}
                            </div>
                          </div>
                          <div>
                            <div className={`text-[11px] ${textMuted}`}>
                              {isEn ? 'Last Response' : 'آخرین پاسخ'}
                            </div>
                            <div className={`text-xs font-mono tabular-nums font-semibold mt-0.5 ${textPrimary}`}>
                              {activeTicket.lastResponseAt || activeTicket.lastResponseDisplay ? (
                                formatDateTime(
                                  activeTicket.lastResponseAt,
                                  activeTicket.lastResponseDisplay,
                                  isEn
                                )
                              ) : activeTicket.hasConversation || activeTicket.hasNotes ? (
                                <span className="text-teal-500 font-sans">
                                  {isEn ? 'Has conversation' : 'دارای مکاتبه'}
                                </span>
                              ) : (
                                <span className="text-amber-500 font-sans">
                                  {isEn ? 'No response yet' : 'بدون پاسخ'}
                                </span>
                              )}
                            </div>
                          </div>
                          <div>
                            <div className={`text-[11px] ${textMuted}`}>
                              {isEn ? 'Approval Status' : 'وضعیت تایید'}
                            </div>
                            <button
                              type="button"
                              onClick={() => setDrawerTab('approvals')}
                              className={`mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer transition hover:opacity-90 ${approvalMeta.pillCls}`}
                            >
                              <span className="relative flex h-2 w-2 shrink-0">
                                {approvalMeta.shouldBlink && (
                                  <span
                                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${approvalMeta.pingColor}`}
                                  />
                                )}
                                <span
                                  className={`relative inline-flex rounded-full h-2 w-2 ${approvalMeta.dotColor}`}
                                />
                              </span>
                              <span className="truncate max-w-[140px]">{approvalMeta.label}</span>
                            </button>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            {onInvestigateAdUser && activeTicket.requester.name !== '-' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const candidate =
                                    activeTicket.requester.email?.split('@')[0] ||
                                    activeTicket.requester.name;
                                  setSelectedTicketSummary(null);
                                  onInvestigateAdUser(candidate);
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                                  isLightMode
                                    ? 'bg-white border-slate-300 text-slate-700 hover:border-teal-500'
                                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-teal-500'
                                }`}
                              >
                                <ExternalLink className="w-3 h-3 text-teal-500" />
                                <span>{isEn ? 'Check Requester AD' : 'بررسی کاربر در AD'}</span>
                              </button>
                            )}
                            {onNavigateToHelpdeskUsers && !onInvestigateAdUser && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTicketSummary(null);
                                  onNavigateToHelpdeskUsers();
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                                  isLightMode
                                    ? 'bg-white border-slate-300 text-slate-700 hover:border-teal-500'
                                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-teal-500'
                                }`}
                              >
                                <ExternalLink className="w-3 h-3 text-teal-500" />
                                <span>{isEn ? 'AD Support' : 'پشتیبانی کاربران AD'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Feedback Banner */}
                        {drawerFeedback && (
                          <div
                            className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                              drawerFeedback.ok
                                ? isLightMode
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                : isLightMode
                                ? 'bg-rose-50 border-rose-200 text-rose-800'
                                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                            }`}
                          >
                            {drawerFeedback.ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                            )}
                            <span>{drawerFeedback.text}</span>
                          </div>
                        )}

                        {/* Quick Triage Assignment / Status / Priority Bar */}
                        {effectiveCanManage && overview && (
                          <div className={`rounded-xl border p-3.5 space-y-3 ${subSurfaceBg}`}>
                            <div className={`text-xs font-semibold ${textPrimary}`}>
                              {isEn ? 'Quick Ticket Update' : 'بروزرسانی سریع وضعیت و کارشناس'}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className={`block text-[11px] mb-1 ${textMuted}`}>
                                  {isEn ? 'Status' : 'وضعیت'}
                                </label>
                                <select
                                  value={editStatusName}
                                  onChange={(e) => setEditStatusName(e.target.value)}
                                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                                >
                                  {overview.facets.statuses.map((s) => (
                                    <option key={s.name} value={s.name}>
                                      {s.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className={`block text-[11px] mb-1 ${textMuted}`}>
                                  {isEn ? 'Technician' : 'کارشناس'}
                                </label>
                                <select
                                  value={editTechId}
                                  onChange={(e) => setEditTechId(e.target.value)}
                                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                                >
                                  <option value="__unassigned__">
                                    {isEn ? 'Unassigned' : 'بدون کارشناس'}
                                  </option>
                                  {overview.facets.technicians.map((t) => (
                                    <option key={t.id || t.name} value={t.id || t.name}>
                                      {t.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className={`block text-[11px] mb-1 ${textMuted}`}>
                                  {isEn ? 'Priority' : 'اولویت'}
                                </label>
                                <select
                                  value={editPriorityName}
                                  onChange={(e) => setEditPriorityName(e.target.value)}
                                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                                >
                                  <option value="">{isEn ? 'Keep current' : 'بدون تغییر'}</option>
                                  {overview.facets.priorities.map((p) => (
                                    <option key={p.name} value={p.name}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => void handleSaveTicketChanges()}
                                disabled={updatingTicket}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                              >
                                {updatingTicket ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                                <span>{isEn ? 'Apply Changes' : 'اعمال تغییرات در SDP'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Full Ticket Description & Conversations */}
                        {detailLoading ? (
                          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                            <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                            <span>
                              {isEn
                                ? 'Loading description, conversations, approvals & history...'
                                : 'در حال دریافت متن، مکاتبات، تاییدیه‌ها و تاریخچه تیکت...'}
                            </span>
                          </div>
                        ) : detailError ? (
                          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-400">
                            {detailError}
                          </div>
                        ) : (
                          ticketDetail && (
                            <>
                              {/* Initial Description */}
                              <div className="space-y-1.5">
                                <div className={`text-xs font-semibold ${textPrimary}`}>
                                  {isEn ? 'Description' : 'شرح درخواست'}
                                </div>
                                <div
                                  className={`rounded-xl border p-3.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${subSurfaceBg}`}
                                >
                                  {ticketDetail.description ||
                                    (isEn ? 'No description provided.' : 'توضیحاتی ثبت نشده است.')}
                                </div>
                              </div>

                              {/* Resolution (if present) */}
                              {ticketDetail.resolution && ticketDetail.resolution.content && (
                                <div className="space-y-1.5">
                                  <div className="text-xs font-semibold text-emerald-500 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>{isEn ? 'Resolution' : 'راه‌حل ثبت‌شده'}</span>
                                    {ticketDetail.resolution.submittedBy && (
                                      <span className={`font-normal ${textMuted}`}>
                                        · {ticketDetail.resolution.submittedBy}
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className={`rounded-xl border p-3.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                                      isLightMode
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100'
                                    }`}
                                  >
                                    {ticketDetail.resolution.content}
                                  </div>
                                </div>
                              )}

                              {/* Technician Worklogs / Self-Logged Work Time */}
                              <div className="space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                                    <Timer className="w-3.5 h-3.5 text-teal-500" />
                                    <span>
                                      {isEn
                                        ? `Worklogs by Technician (${ticketDetail.worklogs.length})`
                                        : `ورک‌تایم ثبت‌شده توسط کارشناسان (${ticketDetail.worklogs.length})`}
                                    </span>
                                  </div>
                                  {ticketDetail.totalWorklogTimeMs > 0 && (
                                    <span className="text-xs font-mono font-bold text-teal-500">
                                      {isEn ? 'Total:' : 'مجموع:'}{' '}
                                      {formatReportDuration(ticketDetail.totalWorklogTimeMs, isEn)}
                                    </span>
                                  )}
                                </div>

                                {ticketDetail.worklogError && (
                                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-500 flex items-center gap-2">
                                    <AlertTriangle className="w-4 h-4 shrink-0" />
                                    <span>{ticketDetail.worklogError}</span>
                                  </div>
                                )}

                                {ticketDetail.worklogs.length === 0 ? (
                                  <div className={`rounded-xl border p-3.5 text-xs ${subSurfaceBg} ${textMuted}`}>
                                    {isEn
                                      ? 'No worklog entries recorded for this ticket yet.'
                                      : 'هنوز هیچ کارکرد (Worklog) برای این تیکت ثبت نشده است.'}
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {ticketDetail.worklogSummaryByTech.length > 0 && (
                                      <div className="flex flex-wrap gap-2">
                                        {ticketDetail.worklogSummaryByTech.map((wsum) => (
                                          <div
                                            key={`wsum-${wsum.technicianId}-${wsum.technicianName}`}
                                            className={`rounded-lg border px-3 py-1.5 text-xs flex items-center gap-2 ${
                                              isLightMode
                                                ? 'bg-teal-50/70 border-teal-200 text-teal-950'
                                                : 'bg-teal-500/10 border-teal-500/30 text-teal-100'
                                            }`}
                                          >
                                            <UserCheck className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                                            <span className="font-semibold">{wsum.technicianName}</span>
                                            <span className="font-mono font-bold text-teal-500">
                                              {formatReportDuration(wsum.totalDurationMs, isEn)}
                                            </span>
                                            <span className={`text-[11px] ${textMuted}`}>
                                              ({wsum.entriesCount} {isEn ? 'logs' : 'ثبت'})
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    <div className="space-y-1.5">
                                      {ticketDetail.worklogs.map((wl) => (
                                        <div
                                          key={`wl-${wl.id}`}
                                          className={`rounded-xl border p-3 text-xs space-y-1 ${subSurfaceBg}`}
                                        >
                                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                            <div className="flex items-center gap-2">
                                              <span className={`font-semibold ${textPrimary}`}>
                                                {wl.technicianName}
                                              </span>
                                              <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-500 font-mono font-bold">
                                                {formatReportDuration(wl.durationMs, isEn)}
                                              </span>
                                            </div>
                                            <span className={`font-mono tabular-nums ${textMuted}`}>
                                              {formatDateTime(wl.startAt || wl.recordedAt, wl.startDisplay || wl.recordedDisplay, isEn)}
                                            </span>
                                          </div>
                                          {wl.description && (
                                            <div className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${textPrimary}`}>
                                              {wl.description}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Conversations & Internal Notes Timeline */}
                              <div className="space-y-3">
                                <div className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                                  <MessageSquare className="w-3.5 h-3.5 text-teal-500" />
                                  <span>
                                    {isEn
                                      ? `Conversations (${ticketDetail.conversations.length}) & Notes (${ticketDetail.notes.length})`
                                      : `مکاتبات (${ticketDetail.conversations.length}) و یادداشت‌ها (${ticketDetail.notes.length})`}
                                  </span>
                                </div>

                                {ticketDetail.conversations.length === 0 &&
                                ticketDetail.notes.length === 0 ? (
                                  <div className={`rounded-xl border p-4 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                                    {isEn
                                      ? 'No replies or internal notes recorded yet.'
                                      : 'هنوز هیچ پاسخ یا یادداشتی برای این تیکت ثبت نشده است.'}
                                  </div>
                                ) : (
                                  <div className="space-y-2.5">
                                    {ticketDetail.conversations.map((c) => (
                                      <div
                                        key={`conv-${c.id}`}
                                        className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceBg}`}
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span
                                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                                c.isTechnician
                                                  ? isLightMode
                                                    ? 'bg-teal-100 text-teal-800'
                                                    : 'bg-teal-500/20 text-teal-300'
                                                  : isLightMode
                                                  ? 'bg-slate-200 text-slate-700'
                                                  : 'bg-slate-800 text-slate-300'
                                              }`}
                                            >
                                              {c.type === 'notification'
                                                ? isEn
                                                  ? 'Notification'
                                                  : 'اعلان'
                                                : c.isTechnician
                                                ? isEn
                                                  ? 'Technician'
                                                  : 'کارشناس'
                                                : isEn
                                                ? 'Reply'
                                                : 'پاسخ'}
                                            </span>
                                            <span className={`font-semibold ${textPrimary}`}>
                                              {c.senderName}
                                              {c.senderEmail ? ` (${c.senderEmail})` : ''}
                                            </span>
                                          </div>
                                          <span className={`font-mono tabular-nums ${textMuted}`}>
                                            {formatDateTime(c.createdAt, c.createdDisplay, isEn)}
                                          </span>
                                        </div>

                                        {c.toEmails.length > 0 && (
                                          <div className={`text-[11px] truncate ${textMuted}`}>
                                            {isEn ? 'To:' : 'به:'} {c.toEmails.join(', ')}
                                          </div>
                                        )}

                                        {c.subject && (
                                          <div className={`text-xs font-semibold ${textPrimary}`}>
                                            {c.subject}
                                          </div>
                                        )}

                                        <div className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                                          {c.content ? (
                                            c.content
                                          ) : (
                                            <span className={`italic ${textMuted}`}>
                                              {isEn
                                                ? '(No plain-text message body returned by ServiceDesk Plus)'
                                                : '(متن پیام در خروجی ServiceDesk Plus ثبت نشده است)'}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    ))}

                                    {ticketDetail.notes.map((n) => (
                                      <div
                                        key={`note-${n.id}`}
                                        className={`rounded-xl border p-3.5 space-y-1.5 ${
                                          isLightMode
                                            ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                                            : 'bg-amber-500/10 border-amber-500/25 text-amber-100'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2 text-[11px]">
                                          <span className="font-semibold flex items-center gap-1.5">
                                            <StickyNote className="w-3.5 h-3.5 text-amber-500" />
                                            <span>{n.addedBy}</span>
                                            <span className="opacity-70">
                                              ·{' '}
                                              {n.showToRequester
                                                ? isEn
                                                  ? 'Public Note'
                                                  : 'یادداشت عمومی'
                                                : isEn
                                                ? 'Internal Note'
                                                : 'یادداشت داخلی'}
                                            </span>
                                          </span>
                                          <span className="font-mono tabular-nums opacity-75">
                                            {formatDateTime(n.createdAt, n.createdDisplay, isEn)}
                                          </span>
                                        </div>
                                        <div className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                                          {n.content ? (
                                            n.content
                                          ) : (
                                            <span className={`italic ${textMuted}`}>
                                              {isEn
                                                ? '(No note body returned by ServiceDesk Plus)'
                                                : '(متن یادداشت در خروجی ServiceDesk Plus خالی است)'}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </>
                          )
                        )}

                        {/* Reply / Internal Note Composer */}
                        {effectiveCanManage && (
                          <form
                            onSubmit={handlePostReplyOrNote}
                            className={`rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5">
                                <button
                                  type="button"
                                  onClick={() => setReplyMode('reply')}
                                  className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                                    replyMode === 'reply'
                                      ? 'bg-teal-600 text-white'
                                      : textMuted
                                  }`}
                                >
                                  {isEn ? 'Reply to Requester' : 'ارسال پاسخ به کاربر'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReplyMode('note')}
                                  className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                                    replyMode === 'note'
                                      ? 'bg-amber-600 text-white'
                                      : textMuted
                                  }`}
                                >
                                  {isEn ? 'Add Note' : 'ثبت یادداشت'}
                                </button>
                              </div>

                              {replyMode === 'note' && (
                                <label
                                  className={`inline-flex items-center gap-1.5 text-[11px] cursor-pointer ${textMuted}`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={showNoteToRequester}
                                    onChange={(e) => setShowNoteToRequester(e.target.checked)}
                                    className="accent-amber-500"
                                  />
                                  <span>
                                    {isEn ? 'Visible to requester' : 'قابل مشاهده برای درخواست‌کننده'}
                                  </span>
                                </label>
                              )}
                            </div>

                            <textarea
                              rows={3}
                              value={replyContent}
                              onChange={(e) => setReplyContent(e.target.value)}
                              placeholder={
                                replyMode === 'note'
                                  ? isEn
                                    ? 'Write an internal technician note...'
                                    : 'متن یادداشت فنی را بنویسید...'
                                  : isEn
                                  ? 'Write your reply to the requester...'
                                  : 'پاسخ خود به درخواست‌کننده تیکت را بنویسید...'
                              }
                              className={`w-full px-3 py-2 rounded-lg text-xs resize-y ${inputCls}`}
                            />

                            <div className="flex justify-end">
                              <button
                                type="submit"
                                disabled={sendingReply || !replyContent.trim()}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                              >
                                {sendingReply ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Send className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {replyMode === 'note'
                                    ? isEn
                                      ? 'Save Note'
                                      : 'ثبت یادداشت'
                                    : isEn
                                    ? 'Send Reply'
                                    : 'ارسال پاسخ'}
                                </span>
                              </button>
                            </div>
                          </form>
                        )}
                      </>
                    )}

                    {/* TAB 2: APPROVALS */}
                    {drawerTab === 'approvals' && (
                      <div className="space-y-4">
                        {detailLoading ? (
                          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                            <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                            <span>
                              {isEn ? 'Loading approval workflow from SDP...' : 'در حال دریافت وضعیت تاییدیه‌ها از SDP...'}
                            </span>
                          </div>
                        ) : detailError ? (
                          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-400">
                            {detailError}
                          </div>
                        ) : (
                          ticketDetail && (
                            <>
                              {/* Summary Banner with Blinking Status Dot */}
                              <div className={`rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5">
                                    <span className="relative flex h-3 w-3 shrink-0">
                                      {approvalMeta.shouldBlink && (
                                        <span
                                          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${approvalMeta.pingColor}`}
                                        />
                                      )}
                                      <span
                                        className={`relative inline-flex rounded-full h-3 w-3 ${approvalMeta.dotColor}`}
                                      />
                                    </span>
                                    <div>
                                      <div className={`text-[11px] ${textMuted}`}>
                                        {isEn ? 'Overall Approval Status' : 'وضعیت کلی تاییدیه'}
                                      </div>
                                      <div className={`text-sm font-bold ${textPrimary}`}>
                                        {approvalMeta.label}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-semibold">
                                      {isEn ? 'Approved:' : 'تایید:'} {ticketDetail.approvalSummary.approvedCount}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 font-semibold">
                                      {isEn ? 'Pending:' : 'در انتظار:'} {ticketDetail.approvalSummary.pendingCount}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 font-semibold">
                                      {isEn ? 'Rejected:' : 'رد شده:'} {ticketDetail.approvalSummary.rejectedCount}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {ticketDetail.approvalsError && (
                                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-500 flex items-center gap-2">
                                  <AlertTriangle className="w-4 h-4 shrink-0" />
                                  <span>{ticketDetail.approvalsError}</span>
                                </div>
                              )}

                              {ticketDetail.approvals.length === 0 ? (
                                <div className={`rounded-xl border p-8 text-center space-y-2 ${subSurfaceBg}`}>
                                  <ShieldCheck className="w-8 h-8 mx-auto text-slate-400 opacity-70" />
                                  <div className={`text-xs font-semibold ${textPrimary}`}>
                                    {isEn
                                      ? 'No approval stages attached to this ticket'
                                      : 'هیچ مرحله تاییدیه‌ای برای این تیکت ثبت نشده است'}
                                  </div>
                                  <div className={`text-[11px] ${textMuted}`}>
                                    {isEn
                                      ? `Reported status by ServiceDesk Plus: ${approvalMeta.label}`
                                      : `وضعیت اعلام‌شده توسط ServiceDesk Plus: ${approvalMeta.label}`}
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-2.5">
                                  {ticketDetail.approvals.map((ap) => {
                                    const rowMeta = getApprovalVisualMeta(
                                      ap.state,
                                      ap.statusName,
                                      isLightMode,
                                      isEn
                                    );
                                    return (
                                      <div
                                        key={`ap-${ap.id}`}
                                        className={`rounded-xl border p-4 space-y-2.5 ${subSurfaceBg}`}
                                      >
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                          <div className="space-y-0.5">
                                            <div className="flex items-center gap-2">
                                              <span className={`text-xs font-bold ${textPrimary}`}>
                                                {ap.approverName}
                                              </span>
                                              {ap.stageName && (
                                                <span
                                                  className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                                    isLightMode
                                                      ? 'bg-slate-200/80 text-slate-700'
                                                      : 'bg-slate-800 text-slate-300'
                                                  }`}
                                                >
                                                  {ap.stageName}
                                                </span>
                                              )}
                                            </div>
                                            {ap.approverEmail && (
                                              <div className={`text-[11px] font-mono ${textMuted}`}>
                                                {ap.approverEmail}
                                              </div>
                                            )}
                                          </div>

                                          <span
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${rowMeta.pillCls}`}
                                          >
                                            <span className="relative flex h-2 w-2 shrink-0">
                                              {rowMeta.shouldBlink && (
                                                <span
                                                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${rowMeta.pingColor}`}
                                                />
                                              )}
                                              <span
                                                className={`relative inline-flex rounded-full h-2 w-2 ${rowMeta.dotColor}`}
                                              />
                                            </span>
                                            <span>{rowMeta.label}</span>
                                          </span>
                                        </div>

                                        <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] ${textMuted}`}>
                                          <div>
                                            <span>{isEn ? 'Sent On:' : 'زمان ارسال:'} </span>
                                            <span className={`font-mono ${textPrimary}`}>
                                              {formatDateTime(ap.sentOn, ap.sentOnDisplay, isEn)}
                                            </span>
                                            {ap.sentBy && <span> ({ap.sentBy})</span>}
                                          </div>
                                          <div>
                                            <span>{isEn ? 'Actioned On:' : 'زمان اقدام:'} </span>
                                            <span className={`font-mono ${textPrimary}`}>
                                              {ap.actedOn || ap.actedOnDisplay
                                                ? formatDateTime(ap.actedOn, ap.actedOnDisplay, isEn)
                                                : '—'}
                                            </span>
                                          </div>
                                        </div>

                                        {ap.comments && (
                                          <div
                                            className={`rounded-lg border px-3 py-2 text-xs whitespace-pre-wrap break-words ${
                                              isLightMode
                                                ? 'bg-white border-slate-200 text-slate-800'
                                                : 'bg-slate-900 border-slate-800 text-slate-200'
                                            }`}
                                          >
                                            {ap.comments}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          )
                        )}
                      </div>
                    )}

                    {/* TAB 3: HISTORY */}
                    {drawerTab === 'history' && (
                      <div className="space-y-4">
                        {detailLoading ? (
                          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                            <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                            <span>
                              {isEn ? 'Loading ticket history from SDP...' : 'در حال دریافت تاریخچه تیکت از SDP...'}
                            </span>
                          </div>
                        ) : detailError ? (
                          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-400">
                            {detailError}
                          </div>
                        ) : (
                          ticketDetail && (
                            <>
                              {ticketDetail.historyError && (
                                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-500 flex items-center gap-2">
                                  <AlertTriangle className="w-4 h-4 shrink-0" />
                                  <span>{ticketDetail.historyError}</span>
                                </div>
                              )}

                              {ticketDetail.history.length === 0 ? (
                                <div className={`rounded-xl border p-8 text-center space-y-2 ${subSurfaceBg}`}>
                                  <History className="w-8 h-8 mx-auto text-slate-400 opacity-70" />
                                  <div className={`text-xs font-semibold ${textPrimary}`}>
                                    {isEn
                                      ? 'No history log entries returned by ServiceDesk Plus'
                                      : 'هیچ رکورد تاریخچه‌ای توسط ServiceDesk Plus بازگردانده نشد'}
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-2.5">
                                  {ticketDetail.history.map((h) => (
                                    <div
                                      key={`hist-${h.id}`}
                                      className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceBg}`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span
                                            className={`px-2 py-0.5 rounded font-semibold tracking-wide text-[10px] ${
                                              isLightMode
                                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                                : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                                            }`}
                                            title={h.operation}
                                          >
                                            {formatSdpHistoryOperation(h.operation, isEn)}
                                          </span>
                                          <span className={`font-semibold ${textPrimary}`}>
                                            {h.performedBy}
                                            {h.performedByEmail ? ` (${h.performedByEmail})` : ''}
                                          </span>
                                        </div>
                                        <div className={`font-mono tabular-nums flex items-center gap-1.5 ${textMuted}`}>
                                          <Clock className="w-3 h-3 opacity-70" />
                                          <span>{formatDateTime(h.createdAt, h.createdDisplay, isEn)}</span>
                                        </div>
                                      </div>

                                      {h.description && (
                                        <div className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                                          {h.description}
                                        </div>
                                      )}

                                      {h.changes.length > 0 && (
                                        <div className="space-y-1 pt-1">
                                          {h.changes.map((chg, cIdx) => (
                                            <div
                                              key={`chg-${h.id}-${cIdx}`}
                                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] flex flex-wrap items-center gap-1.5 ${
                                                isLightMode
                                                  ? 'bg-white border-slate-200'
                                                  : 'bg-slate-900 border-slate-800'
                                              }`}
                                            >
                                              <span className={`font-semibold ${textPrimary}`}>
                                                {chg.field}:
                                              </span>
                                              {chg.oldValue ? (
                                                <>
                                                  <span className="line-through text-rose-500/80 break-all">
                                                    {chg.oldValue}
                                                  </span>
                                                  {isEn ? (
                                                    <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                                                  ) : (
                                                    <ArrowLeft className="w-3 h-3 text-slate-400 shrink-0" />
                                                  )}
                                                  <span className="font-semibold text-emerald-500 break-all">
                                                    {chg.newValue || (isEn ? '(Cleared)' : '(پاک شد)')}
                                                  </span>
                                                </>
                                              ) : (
                                                <span className="font-semibold text-teal-500 break-all">
                                                  {chg.newValue}
                                                </span>
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      )}

                                      {!h.description && h.changes.length === 0 && (
                                        <div className={`text-[11px] italic ${textMuted}`}>
                                          {h.operation.toUpperCase() === 'STARTTIMER'
                                            ? isEn
                                              ? 'SLA response/resolution timer started.'
                                              : 'تایمر زمان‌سنج SLA برای این تیکت آغاز شد.'
                                            : h.operation.toUpperCase() === 'STOPTIMER'
                                            ? isEn
                                              ? 'SLA timer paused/stopped.'
                                              : 'تایمر زمان‌سنج SLA متوقف شد.'
                                            : h.operation.toUpperCase() === 'WORKFLOW_APPLIED_BUSINESS_RULE'
                                            ? isEn
                                              ? 'Automated ServiceDesk Plus business rule triggered on this ticket.'
                                              : 'قانون خودکار (Business Rule) توسط ServiceDesk Plus روی این تیکت اعمال شد.'
                                            : isEn
                                            ? 'Event recorded in ServiceDesk Plus audit log.'
                                            : 'رویداد در گزارش تاریخچه ServiceDesk Plus ثبت شد.'}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}

      {/* Create New Ticket Modal (Portaled above Navbar & respecting bottom-8 footer clearance) */}
      {isCreateOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={isEn ? 'ltr' : 'rtl'}
            className="fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px] overflow-y-auto"
            onClick={() => setIsCreateOpen(false)}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreateTicket}
              className={`w-full max-w-lg max-h-full rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-800 text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-teal-500" />
                  <h3 className={`text-sm font-bold ${textPrimary}`}>
                    {isEn ? 'Create ServiceDesk Plus Ticket' : 'ثبت تیکت جدید در ServiceDesk Plus'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className={`p-1 rounded-lg ${textMuted} hover:text-rose-500 cursor-pointer`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs overflow-y-auto custom-scrollbar">
                {createError && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-400">
                    {createError}
                  </div>
                )}

                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${textPrimary}`}>
                    {isEn ? 'Subject *' : 'موضوع تیکت *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder={isEn ? 'Brief summary of the issue' : 'عنوان کوتاه درخواست یا مشکل'}
                    className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'Requester Name' : 'نام درخواست‌کننده'}
                    </label>
                    <input
                      type="text"
                      value={newRequesterName}
                      onChange={(e) => setNewRequesterName(e.target.value)}
                      placeholder={isEn ? 'Optional' : 'اختیاری'}
                      className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'Requester Email' : 'ایمیل درخواست‌کننده'}
                    </label>
                    <input
                      type="email"
                      value={newRequesterEmail}
                      onChange={(e) => setNewRequesterEmail(e.target.value)}
                      placeholder="user@domain.local"
                      className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'Assign Technician' : 'ارجاع به کارشناس'}
                    </label>
                    <select
                      value={newTechId}
                      onChange={(e) => setNewTechId(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                    >
                      <option value="">{isEn ? 'Default / Unassigned' : 'پیش‌فرض / بدون کارشناس'}</option>
                      {(overview?.facets.technicians || []).map((t) => (
                        <option key={t.id || t.name} value={t.id || t.name}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'Priority' : 'اولویت'}
                    </label>
                    <select
                      value={newPriorityName}
                      onChange={(e) => setNewPriorityName(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                    >
                      <option value="">{isEn ? 'Default' : 'پیش‌فرض'}</option>
                      {(overview?.facets.priorities || []).map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'Status' : 'وضعیت'}
                    </label>
                    <select
                      value={newStatusName}
                      onChange={(e) => setNewStatusName(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                    >
                      <option value="">{isEn ? 'Default (Open)' : 'پیش‌فرض (Open)'}</option>
                      {(overview?.facets.statuses || []).map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'Support Group' : 'گروه پشتیبانی'}
                    </label>
                    <select
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg text-xs ${inputCls}`}
                    >
                      <option value="">{isEn ? 'Default' : 'پیش‌فرض'}</option>
                      {(overview?.facets.groups || []).map((g) => (
                        <option key={g.name} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${textPrimary}`}>
                    {isEn ? 'Description' : 'شرح تیکت'}
                  </label>
                  <textarea
                    rows={4}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder={isEn ? 'Detailed ticket description...' : 'شرح کامل مشکل یا درخواست...'}
                    className={`w-full px-3 py-2 rounded-lg text-xs resize-y ${inputCls}`}
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                    isLightMode
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="submit"
                  disabled={creatingTicket || !newSubject.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {creatingTicket ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>{isEn ? 'Create Ticket' : 'ثبت تیکت'}</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
