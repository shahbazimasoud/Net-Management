import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileCode2,
  Filter,
  HardDrive,
  History,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Timer,
  TrendingUp,
  UserCheck,
  UserSearch,
  Users,
  X,
} from 'lucide-react';
import {
  fetchManageEngineSdpRequesterDirectory,
  fetchManageEngineSdpUserTicketHistory,
} from '../services/api';
import {
  ManageEngineSdpDateRangePreset,
  SdpUserDirectoryEntry,
  SdpUserTicketHistoryPayload,
  SdpUserTicketRow,
} from '../types';
import {
  computeSdpClientDateBounds,
  getSdpPresetLabel,
  SDP_TIMEFRAME_PRESETS,
} from '../utils/sdpDatePresets';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import { getOrCreateUserHistorySession } from '../utils/manageEngineSdpSessionStore';

export interface ManageEngineSdpUserHistoryTabProps {
  connectorId: string;
  isLightMode: boolean;
  isEn: boolean;
  onOpenTicketById: (ticketId: string, ticketSummary?: SdpUserTicketRow) => void;
  initialSearchRequest?: { query: string; nonce: number } | null;
  sessionUserKey?: string;
}

function escapeHtmlSafe(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCellSafe(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

function formatTicketDate(
  iso?: string | null,
  fallbackDisplay?: string,
  isEn?: boolean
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
  return (fallbackDisplay || '').trim() || '—';
}

type DelayFilterValue =
  | 'all'
  | 'has_approval'
  | 'pending_approval'
  | 'dispatch_gt2h'
  | 'dispatch_gt4h'
  | 'dispatch_gt5h'
  | 'decision_gt2h'
  | 'decision_gt4h'
  | 'decision_gt5h'
  | 'decision_gt24h';

export const ManageEngineSdpUserHistoryTab: React.FC<ManageEngineSdpUserHistoryTabProps> = ({
  connectorId,
  isLightMode,
  isEn,
  onOpenTicketById,
  initialSearchRequest,
  sessionUserKey = 'default',
}) => {
  const initialSession = getOrCreateUserHistorySession(sessionUserKey, connectorId);

  const [searchInput, setSearchInput] = useState(() => initialSession.searchInput);
  const [dateRangePreset, setDateRangePreset] = useState<ManageEngineSdpDateRangePreset>(
    () => initialSession.dateRangePreset
  );
  const [directoryUsers, setDirectoryUsers] = useState<SdpUserDirectoryEntry[]>(
    () => initialSession.directoryUsers
  );
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);

  const [report, setReport] = useState<SdpUserTicketHistoryPayload | null>(
    () => initialSession.report
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(() => initialSession.error);

  // Table Filters & Pagination
  const [ticketSearch, setTicketSearch] = useState(() => initialSession.ticketSearch);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'resolved' | 'open' | 'reopened' | 'overdue' | 'unreplied'
  >(() => initialSession.statusFilter);
  const [delayFilter, setDelayFilter] = useState<DelayFilterValue>(
    () => initialSession.delayFilter
  );
  const [tagFilter, setTagFilter] = useState<string>(() => initialSession.tagFilter);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'id_desc'>(
    () => initialSession.sortOrder
  );
  const [pageSize, setPageSize] = useState<number>(() => initialSession.pageSize);
  const [currentPage, setCurrentPage] = useState(() => initialSession.currentPage);

  const prevConnectorRef = useRef(connectorId);
  useEffect(() => {
    if (prevConnectorRef.current !== connectorId) {
      prevConnectorRef.current = connectorId;
      const nextSess = getOrCreateUserHistorySession(sessionUserKey, connectorId);
      setSearchInput(nextSess.searchInput);
      setDateRangePreset(nextSess.dateRangePreset);
      setDirectoryUsers(nextSess.directoryUsers);
      setReport(nextSess.report);
      setError(nextSess.error);
      setTicketSearch(nextSess.ticketSearch);
      setStatusFilter(nextSess.statusFilter);
      setDelayFilter(nextSess.delayFilter);
      setTagFilter(nextSess.tagFilter);
      setSortOrder(nextSess.sortOrder);
      setPageSize(nextSess.pageSize);
      setCurrentPage(nextSess.currentPage);
    }
  }, [connectorId, sessionUserKey]);

  useEffect(() => {
    const sess = getOrCreateUserHistorySession(sessionUserKey, connectorId);
    sess.searchInput = searchInput;
    sess.dateRangePreset = dateRangePreset;
    sess.directoryUsers = directoryUsers;
    sess.report = report;
    sess.error = error;
    sess.ticketSearch = ticketSearch;
    sess.statusFilter = statusFilter;
    sess.delayFilter = delayFilter;
    sess.tagFilter = tagFilter;
    sess.sortOrder = sortOrder;
    sess.pageSize = pageSize;
    sess.currentPage = currentPage;
  }, [
    sessionUserKey,
    connectorId,
    searchInput,
    dateRangePreset,
    directoryUsers,
    report,
    error,
    ticketSearch,
    statusFilter,
    delayFilter,
    tagFilter,
    sortOrder,
    pageSize,
    currentPage,
  ]);

  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const ticketsSectionRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef(0);
  const lastConsumedNonceRef = useRef<number | null>(null);

  const getCreatedText = useCallback(
    (tk: SdpUserTicketRow) => formatTicketDate(tk.createdAt, tk.createdDisplay, isEn),
    [isEn]
  );

  const getResolvedText = useCallback(
    (tk: SdpUserTicketRow) => {
      if (!tk.isClosed) return isEn ? 'Open' : 'در حال پیگیری';
      return formatTicketDate(tk.resolvedAt, tk.resolvedDisplay, isEn);
    },
    [isEn]
  );

  const handleKpiFilterClick = useCallback(
    (nextFilter: 'all' | 'resolved' | 'open' | 'reopened' | 'overdue' | 'unreplied') => {
      setStatusFilter((prev) =>
        nextFilter === 'all' ? 'all' : prev === nextFilter ? 'all' : nextFilter
      );
      setCurrentPage(1);
      window.setTimeout(() => {
        ticketsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    },
    []
  );

  const handleDelayFilterClick = useCallback((nextDelay: DelayFilterValue) => {
    setDelayFilter((prev) => (prev === nextDelay ? 'all' : nextDelay));
    setCurrentPage(1);
    window.setTimeout(() => {
      ticketsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200'
    : 'bg-slate-900/95 border-slate-800';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 focus:border-teal-500 outline-none'
    : 'bg-slate-950 border border-slate-700 text-slate-100 focus:border-teal-500 outline-none';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const fmt = useCallback(
    (n: number, decimals = 0) =>
      n.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
    [isEn]
  );

  const formatDurationHours = useCallback(
    (hours: number | null | undefined): string => {
      if (hours === null || hours === undefined || !Number.isFinite(hours)) return '—';
      if (hours < 1) {
        const mins = Math.max(1, Math.round(hours * 60));
        return isEn ? `${fmt(mins)}m` : `${fmt(mins)} دقیقه`;
      }
      if (hours < 24) {
        return isEn ? `${fmt(hours, 1)}h` : `${fmt(hours, 1)} ساعت`;
      }
      const days = Math.floor(hours / 24);
      const remHours = Math.round((hours - days * 24) * 10) / 10;
      if (remHours <= 0.1) {
        return isEn
          ? `${fmt(days)}d (${fmt(hours, 1)}h)`
          : `${fmt(days)} روز (${fmt(hours, 1)} ساعت)`;
      }
      return isEn
        ? `${fmt(days)}d ${fmt(remHours, 1)}h (${fmt(hours, 1)}h)`
        : `${fmt(days)} روز و ${fmt(remHours, 1)} ساعت`;
    },
    [fmt, isEn]
  );

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (ev: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(ev.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Load requester directory for live autocomplete when connector changes (skip if already cached for connector)
  const loadDirectory = useCallback(async (force?: boolean) => {
    if (!connectorId) {
      setDirectoryUsers([]);
      return;
    }
    const existingSess = getOrCreateUserHistorySession(sessionUserKey, connectorId);
    if (!force && existingSess.directoryUsers.length > 0) {
      return;
    }
    setDirectoryLoading(true);
    setDirectoryError(null);
    try {
      const resp = await fetchManageEngineSdpRequesterDirectory({ connectorId });
      setDirectoryUsers(Array.isArray(resp.users) ? resp.users : []);
    } catch (err: any) {
      setDirectoryError(
        isEn
          ? err?.message || 'Failed to load requester directory.'
          : err?.errorFa || err?.message || 'خطا در دریافت فهرست کاربران از سرویس‌دسک.'
      );
    } finally {
      setDirectoryLoading(false);
    }
  }, [connectorId, sessionUserKey, isEn]);

  useEffect(() => {
    void loadDirectory(false);
  }, [loadDirectory]);

  const runUserSearch = useCallback(
    async (opts: {
      query: string;
      user?: SdpUserDirectoryEntry;
      presetOverride?: ManageEngineSdpDateRangePreset;
      forceRefresh?: boolean;
    }) => {
      const cleanQuery = (opts.query || opts.user?.name || opts.user?.email || '').trim();
      if (!connectorId || !cleanQuery) return;

      const activePreset = opts.presetOverride ?? dateRangePreset;
      const bounds =
        activePreset === 'all'
          ? { minDateMs: null, maxDateMs: null }
          : computeSdpClientDateBounds(activePreset);

      const seq = ++requestSeqRef.current;
      setLoading(true);
      setError(null);
      setShowDropdown(false);

      try {
        const resp = await fetchManageEngineSdpUserTicketHistory({
          connectorId,
          userQuery: cleanQuery,
          requesterId: opts.user?.id || undefined,
          requesterEmail: opts.user?.email || undefined,
          requesterName: opts.user?.name || undefined,
          dateRangePreset: activePreset,
          clientRangeStartMs: bounds.minDateMs,
          clientRangeEndMs: bounds.maxDateMs,
          forceRefresh: opts.forceRefresh,
        });
        if (seq !== requestSeqRef.current) return;
        setReport(resp.report);
        setTicketSearch('');
        setStatusFilter('all');
        setDelayFilter('all');
        setTagFilter('');
        setCurrentPage(1);
      } catch (err: any) {
        if (seq !== requestSeqRef.current) return;
        setError(
          isEn
            ? err?.message || 'Failed to retrieve user ticket history.'
            : err?.errorFa || err?.message || 'خطا در بازیابی تاریخچه تیکت‌های کاربر.'
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [connectorId, dateRangePreset, isEn]
  );

  const handleChangeTimeframe = useCallback(
    (nextPreset: ManageEngineSdpDateRangePreset) => {
      setDateRangePreset(nextPreset);
      const q = report?.query || searchInput.trim();
      if (report && q) {
        void runUserSearch({
          query: q,
          user: report.selectedUser || undefined,
          presetOverride: nextPreset,
        });
      }
    },
    [report, searchInput, runUserSearch]
  );

  // Trigger external jump requests (e.g., clicking a requester from Department Involvement tab)
  useEffect(() => {
    if (
      initialSearchRequest &&
      initialSearchRequest.query.trim() &&
      initialSearchRequest.nonce !== lastConsumedNonceRef.current &&
      connectorId
    ) {
      lastConsumedNonceRef.current = initialSearchRequest.nonce;
      setSearchInput(initialSearchRequest.query);
      void runUserSearch({ query: initialSearchRequest.query });
    }
  }, [initialSearchRequest, connectorId, runUserSearch]);

  // Autocomplete matching suggestions
  const filteredDirectorySuggestions = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return directoryUsers.slice(0, 30);
    return directoryUsers
      .filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.department.toLowerCase().includes(q) ||
          (u.loginName && u.loginName.toLowerCase().includes(q))
      )
      .slice(0, 40);
  }, [directoryUsers, searchInput]);

  // Filtered & sorted tickets table
  const filteredTickets = useMemo(() => {
    if (!report) return [];
    const q = ticketSearch.trim().toLowerCase();

    const rows = report.tickets.filter((tk) => {
      if (statusFilter === 'resolved' && !tk.isClosed) return false;
      if (statusFilter === 'open' && tk.isClosed) return false;
      if (statusFilter === 'reopened' && !tk.isReopened) return false;
      if (statusFilter === 'overdue' && !tk.isOverdue) return false;
      if (statusFilter === 'unreplied' && !tk.hasUnrepliedResponse) return false;

      if (delayFilter === 'has_approval' && !tk.hasApproval) return false;
      if (delayFilter === 'pending_approval' && (!tk.hasApproval || tk.approvalState !== 'pending'))
        return false;
      if (
        delayFilter === 'dispatch_gt2h' &&
        (tk.ticketToApprovalSentHours === null || tk.ticketToApprovalSentHours <= 2)
      )
        return false;
      if (
        delayFilter === 'dispatch_gt4h' &&
        (tk.ticketToApprovalSentHours === null || tk.ticketToApprovalSentHours <= 4)
      )
        return false;
      if (
        delayFilter === 'dispatch_gt5h' &&
        (tk.ticketToApprovalSentHours === null || tk.ticketToApprovalSentHours <= 5)
      )
        return false;
      if (
        delayFilter === 'decision_gt2h' &&
        (tk.approvalDecisionHours === null || tk.approvalDecisionHours <= 2)
      )
        return false;
      if (
        delayFilter === 'decision_gt4h' &&
        (tk.approvalDecisionHours === null || tk.approvalDecisionHours <= 4)
      )
        return false;
      if (
        delayFilter === 'decision_gt5h' &&
        (tk.approvalDecisionHours === null || tk.approvalDecisionHours <= 5)
      )
        return false;
      if (
        delayFilter === 'decision_gt24h' &&
        (tk.approvalDecisionHours === null || tk.approvalDecisionHours <= 24)
      )
        return false;

      if (tagFilter && !tk.tags.some((tg) => tg.toLowerCase() === tagFilter.toLowerCase())) {
        return false;
      }
      if (q) {
        const hay = [
          tk.displayId,
          tk.id,
          tk.subject,
          tk.shortDescription,
          tk.statusName,
          tk.priorityName,
          tk.technicianName,
          tk.category,
          tk.groupName,
          tk.createdDisplay || '',
          tk.resolvedDisplay || '',
          tk.approvalStatusName || '',
          ...(tk.approverNames || []),
          ...tk.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    rows.sort((a, b) => {
      if (sortOrder === 'oldest') {
        const am = a.createdAtMs ?? 0;
        const bm = b.createdAtMs ?? 0;
        if (am !== bm) return am - bm;
        return Number(a.displayId || a.id || 0) - Number(b.displayId || b.id || 0);
      }
      if (sortOrder === 'id_desc') {
        return Number(b.displayId || b.id || 0) - Number(a.displayId || a.id || 0);
      }
      // newest
      const am = a.createdAtMs ?? 0;
      const bm = b.createdAtMs ?? 0;
      if (am !== bm) return bm - am;
      return Number(b.displayId || b.id || 0) - Number(a.displayId || a.id || 0);
    });

    return rows;
  }, [report, ticketSearch, statusFilter, delayFilter, tagFilter, sortOrder]);

  const filterKeyForPageReset = `${ticketSearch}||${statusFilter}||${delayFilter}||${tagFilter}||${sortOrder}||${pageSize}`;
  const prevFilterKeyRef = useRef(filterKeyForPageReset);
  useEffect(() => {
    if (prevFilterKeyRef.current !== filterKeyForPageReset) {
      prevFilterKeyRef.current = filterKeyForPageReset;
      setCurrentPage(1);
    }
  }, [filterKeyForPageReset]);

  const totalPages = pageSize <= 0 ? 1 : Math.max(1, Math.ceil(filteredTickets.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTickets = useMemo(() => {
    if (pageSize <= 0) return filteredTickets;
    const start = (safePage - 1) * pageSize;
    return filteredTickets.slice(start, start + pageSize);
  }, [filteredTickets, pageSize, safePage]);

  const maxMonthlyCount = useMemo(() => {
    if (!report || report.monthlyTrend.length === 0) return 1;
    return Math.max(1, ...report.monthlyTrend.map((m) => m.submittedCount));
  }, [report]);

  // CSV Export (all matched or filtered tickets)
  const handleExportCsv = () => {
    if (!report) return;
    const rowsToExport = filteredTickets;
    const headers = isEn
      ? [
          'Ticket ID',
          'Subject',
          'Status',
          'Closed',
          'Reopened',
          'Priority',
          'Technician',
          'Category',
          'Subcategory',
          'Access Follow-Up Tags',
          'Created Date',
          'First Response Date',
          'Arrival -> First Response (h)',
          'Approval Status',
          'Approvers',
          'Approval Sent Date',
          'Arrival -> Approval Sent (h)',
          'First Response -> Approval Sent (h)',
          'Approved/Decision Date',
          'Approval Sent -> Approved (h)',
          'Resolved Date',
          'Resolution Hours',
          'Overdue',
        ]
      : [
          'شناسه تیکت',
          'عنوان',
          'وضعیت',
          'بسته‌شده',
          'بازگشایی مجدد',
          'اولویت',
          'کارشناس مسئول',
          'دسته‌بندی',
          'زیردسته',
          'تگ‌های پیگیری دسترسی',
          'تاریخ ثبت شده',
          'تاریخ اولین پاسخ',
          'فاصله ورود تا اولین پاسخ (ساعت)',
          'وضعیت تاییدیه',
          'تاییدکنندگان',
          'تاریخ ارسال تاییدیه',
          'فاصله ورود تا ارسال تایید (ساعت)',
          'فاصله اولین پاسخ تا ارسال تایید (ساعت)',
          'تاریخ تایید/رد شدن',
          'مدت زمان تایید شدن (ساعت)',
          'تاریخ مرتفع شده',
          'مدت زمان حل (ساعت)',
          'تاخیر (Overdue)',
        ];

    const body = rowsToExport.map((tk) => [
      `#${tk.displayId || tk.id}`,
      tk.subject,
      tk.statusName,
      tk.isClosed ? (isEn ? 'Yes' : 'بله') : isEn ? 'No' : 'خیر',
      tk.isReopened
        ? isEn
          ? `Yes (${tk.reopenedCount}x)`
          : `بله (${tk.reopenedCount} بار)`
        : isEn
        ? 'No'
        : 'خیر',
      tk.priorityName,
      tk.isUnassigned ? (isEn ? 'Unassigned' : 'بدون کارشناس') : tk.technicianName,
      tk.category || '-',
      tk.subcategory || '-',
      tk.tags.join(' | ') || '-',
      getCreatedText(tk),
      tk.firstResponseAt ? formatTicketDate(tk.firstResponseAt, tk.firstResponseDisplay, isEn) : '-',
      tk.firstResponseHours !== null ? String(tk.firstResponseHours) : '-',
      tk.hasApproval ? tk.approvalStatusName || tk.approvalState : '-',
      tk.approverNames?.join(' | ') || '-',
      tk.approvalSentAt ? formatTicketDate(tk.approvalSentAt, tk.approvalSentDisplay, isEn) : '-',
      tk.ticketToApprovalSentHours !== null ? String(tk.ticketToApprovalSentHours) : '-',
      tk.firstResponseToApprovalSentHours !== null
        ? String(tk.firstResponseToApprovalSentHours)
        : '-',
      tk.approvalActedAt
        ? formatTicketDate(tk.approvalActedAt, tk.approvalActedDisplay, isEn)
        : '-',
      tk.approvalDecisionHours !== null ? String(tk.approvalDecisionHours) : '-',
      getResolvedText(tk),
      tk.resolutionHours !== null ? String(tk.resolutionHours) : '-',
      tk.isOverdue ? (isEn ? 'Yes' : 'بله') : isEn ? 'No' : 'خیر',
    ]);

    const csv =
      '\uFEFF' + [headers, ...body].map((r) => r.map(escapeCsvCellSafe).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeSlug = (report.selectedUser?.name || report.query || 'user')
      .replace(/[^a-z0-9\u0600-\u06FF_-]+/gi, '_')
      .slice(0, 40);
    a.download = `sdp-user-history-${safeSlug}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Standalone HTML Report Export
  const handleExportHtml = () => {
    if (!report) return;
    const dir = isEn ? 'ltr' : 'rtl';
    const userDisplay = report.selectedUser?.name || report.query;
    const timeframeText = getSdpPresetLabel(report.dateRangePreset || dateRangePreset, isEn);
    const title = isEn
      ? `Ticket History (${timeframeText}) — ${userDisplay}`
      : `گزارش سوابق تیکت کاربر (${timeframeText}) — ${userDisplay}`;
    const la = report.lifecycleAnalytics;

    const assetsHtml = report.assignedAssets.length
      ? `<table>
          <thead><tr>
            <th>${escapeHtmlSafe(isEn ? 'Asset Name' : 'نام تجهیز')}</th>
            <th>${escapeHtmlSafe(isEn ? 'Asset Tag' : 'کد اموال')}</th>
            <th>${escapeHtmlSafe(isEn ? 'Serial Number' : 'شماره سریال')}</th>
            <th>${escapeHtmlSafe(isEn ? 'Product / Type' : 'مدل / نوع')}</th>
            <th>${escapeHtmlSafe(isEn ? 'State' : 'وضعیت')}</th>
            <th>${escapeHtmlSafe(isEn ? 'Assigned Date' : 'تاریخ تحویل')}</th>
          </tr></thead>
          <tbody>
            ${report.assignedAssets
              .map(
                (a) => `<tr>
                  <td><strong>${escapeHtmlSafe(a.name)}</strong></td>
                  <td>${escapeHtmlSafe(a.assetTag || '-')}</td>
                  <td>${escapeHtmlSafe(a.serialNumber || '-')}</td>
                  <td>${escapeHtmlSafe(a.productName || a.assetType || '-')}</td>
                  <td>${escapeHtmlSafe(a.stateName || '-')}</td>
                  <td>${escapeHtmlSafe(a.assignedDateDisplay || '-')}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : `<p class="muted">${escapeHtmlSafe(isEn ? 'No IT assets assigned to this user.' : 'هیچ تجهیز/اموال IT به نام این کاربر ثبت نشده است.')}</p>`;

    const ticketsHtml = filteredTickets
      .map(
        (tk) => `<tr>
          <td>#${escapeHtmlSafe(tk.displayId || tk.id)}</td>
          <td>${escapeHtmlSafe(tk.subject)}</td>
          <td>${escapeHtmlSafe(tk.statusName)}${
          tk.isReopened
            ? ` <span class="badge-reopen">${escapeHtmlSafe(
                isEn ? `Reopened ${tk.reopenedCount}x` : `بازگشایی ${tk.reopenedCount}×`
              )}</span>`
            : ''
        }</td>
          <td>${escapeHtmlSafe(tk.isUnassigned ? (isEn ? 'Unassigned' : 'بدون کارشناس') : tk.technicianName)}</td>
          <td>${escapeHtmlSafe(tk.tags.join(', ') || '-')}</td>
          <td>${escapeHtmlSafe(getCreatedText(tk))}</td>
          <td>${escapeHtmlSafe(
            tk.firstResponseAt
              ? `${formatTicketDate(tk.firstResponseAt, tk.firstResponseDisplay, isEn)} (${formatDurationHours(tk.firstResponseHours)})`
              : '-'
          )}</td>
          <td>${escapeHtmlSafe(
            tk.hasApproval
              ? `${tk.approvalStatusName || tk.approvalState}${
                  tk.ticketToApprovalSentHours !== null
                    ? ` · Sent +${formatDurationHours(tk.ticketToApprovalSentHours)}`
                    : ''
                }${
                  tk.approvalDecisionHours !== null
                    ? ` · Decided +${formatDurationHours(tk.approvalDecisionHours)}`
                    : ''
                }`
              : '-'
          )}</td>
          <td>${escapeHtmlSafe(getResolvedText(tk))}</td>
          <td>${escapeHtmlSafe(tk.resolutionHours !== null ? formatDurationHours(tk.resolutionHours) : '-')}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtmlSafe(title)}</title>
  <style>
    body { font-family: Tahoma, Segoe UI, sans-serif; margin: 24px; color: #0f172a; background: #f8fafc; font-size: 12px; }
    h1 { font-size: 20px; margin: 0 0 6px; color: #0f766e; }
    h2 { font-size: 15px; margin: 22px 0 8px; color: #0f172a; border-bottom: 2px solid #cbd5e1; padding-bottom: 4px; }
    .meta { color: #475569; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: repeat(5, minmax(130px, 1fr)); gap: 10px; margin: 12px 0; }
    .kpi { background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
    .kpi .label { color: #64748b; font-size: 11px; }
    .kpi .val { font-size: 16px; font-weight: bold; margin-top: 4px; color: #0f172a; }
    .badge-reopen { display: inline-block; background: #fef3c7; color: #b45309; border: 1px solid #fcd34d; border-radius: 4px; padding: 1px 5px; font-size: 10px; margin-inline-start: 4px; }
    table { width: 100%; border-collapse: collapse; background: #fff; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: start; }
    th { background: #f1f5f9; font-weight: bold; }
    .muted { color: #64748b; }
    @media print { body { background: #fff; margin: 12px; } }
  </style>
</head>
<body>
  <h1>${escapeHtmlSafe(title)}</h1>
  <div class="meta">
    ${escapeHtmlSafe(report.connector.name)} · ${escapeHtmlSafe(report.connector.baseUrl)} ·
    <strong>${escapeHtmlSafe(isEn ? 'Timeframe:' : 'بازه زمانی:')}</strong> ${escapeHtmlSafe(timeframeText)} ·
    ${escapeHtmlSafe(isEn ? 'Generated:' : 'زمان تولید گزارش:')} ${escapeHtmlSafe(new Date(report.generatedAt).toLocaleString(isEn ? 'en-US' : 'fa-IR'))}
  </div>
  ${
    report.selectedUser
      ? `<p>
          <strong>${escapeHtmlSafe(isEn ? 'Department:' : 'دپارتمان:')}</strong> ${escapeHtmlSafe(report.selectedUser.department || '-')} |
          <strong>${escapeHtmlSafe(isEn ? 'Email:' : 'ایمیل:')}</strong> ${escapeHtmlSafe(report.selectedUser.email || '-')} |
          <strong>${escapeHtmlSafe(isEn ? 'Job Title:' : 'عنوان شغلی:')}</strong> ${escapeHtmlSafe(report.selectedUser.jobTitle || '-')}
        </p>`
      : ''
  }
  <div class="grid">
    <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Total Tickets Ever Submitted' : 'کل تیکت‌های ثبت‌شده تا امروز')}</div><div class="val">${escapeHtmlSafe(report.summary.totalTickets)}</div></div>
    <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Resolved' : 'حل‌شده')}</div><div class="val">${escapeHtmlSafe(report.summary.resolvedTickets)} (${escapeHtmlSafe(report.summary.resolutionRatePct)}%)</div></div>
    <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Open / Active' : 'باز / در جریان')}</div><div class="val">${escapeHtmlSafe(report.summary.openTickets)}</div></div>
    <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Reopened Tickets' : 'تیکت‌های بازگشایی‌شده')}</div><div class="val">${escapeHtmlSafe(report.summary.reopenedTickets || 0)} (${escapeHtmlSafe(report.summary.reopenedRatePct || 0)}%)</div></div>
    <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Avg Resolution' : 'میانگین زمان حل')}</div><div class="val">${escapeHtmlSafe(formatDurationHours(report.summary.avgResolutionHours))}</div></div>
  </div>

  ${
    la
      ? `<h2>${escapeHtmlSafe(isEn ? 'Response & Approval Lifecycle Timings' : 'تحلیل زمانی پاسخ‌گویی و تاییدیه‌ها')}</h2>
         <div class="grid">
           <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Arrival -> 1st Response' : 'ورود تا اولین پاسخ')}</div><div class="val">${escapeHtmlSafe(formatDurationHours(la.averages.ticketToFirstResponseHours))}</div></div>
           <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Arrival -> Approval Sent' : 'ورود تا ارسال تایید')}</div><div class="val">${escapeHtmlSafe(formatDurationHours(la.averages.ticketToApprovalSentHours))}</div></div>
           <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? '1st Response -> Approval Sent' : 'اولین پاسخ تا ارسال تایید')}</div><div class="val">${escapeHtmlSafe(formatDurationHours(la.averages.firstResponseToApprovalSentHours))}</div></div>
           <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Approval Sent -> Approved' : 'ارسال تا تایید شدن')}</div><div class="val">${escapeHtmlSafe(formatDurationHours(la.averages.approvalSentToApprovedHours))}</div></div>
           <div class="kpi"><div class="label">${escapeHtmlSafe(isEn ? 'Delayed Approvals' : 'تاییدیه‌های تاخیردار')}</div><div class="val">${escapeHtmlSafe(`${isEn ? 'Sent>5h' : 'ارسال>5h'}: ${la.dispatchDelayBuckets.gt5hTotal} · ${isEn ? 'Dec>1d' : 'تایید>1d'}: ${la.decisionDelayBuckets.gt24hTotal}`)}</div></div>
         </div>`
      : ''
  }

  <h2>${escapeHtmlSafe(isEn ? 'Most Frequent Problems (Access Follow-Up Tags)' : 'بیشترین مشکلات ثبت‌شده (تگ‌های پیگیری دسترسی)')}</h2>
  ${
    report.topTags.length
      ? `<table><thead><tr><th>${escapeHtmlSafe(isEn ? 'Tag' : 'تگ')}</th><th>${escapeHtmlSafe(isEn ? 'Tickets' : 'تعداد')}</th><th>${escapeHtmlSafe(isEn ? 'Share %' : 'درصد')}</th></tr></thead><tbody>
          ${report.topTags
            .map(
              (tg) =>
                `<tr><td>${escapeHtmlSafe(tg.tagName)}</td><td>${escapeHtmlSafe(tg.count)}</td><td>${escapeHtmlSafe(tg.sharePct)}%</td></tr>`
            )
            .join('')}
        </tbody></table>`
      : `<p class="muted">${escapeHtmlSafe(isEn ? 'No Access Follow-Up tags found.' : 'تگ پیگیری دسترسی در تیکت‌ها یافت نشد.')}</p>`
  }

  <h2>${escapeHtmlSafe(isEn ? 'Assigned IT Assets' : 'تجهیزات و اموال تحویلی کاربر')}</h2>
  ${assetsHtml}

  <h2>${escapeHtmlSafe(isEn ? `Tickets (${filteredTickets.length})` : `فهرست تیکت‌ها (${filteredTickets.length})`)}</h2>
  <table>
    <thead><tr>
      <th>#</th>
      <th>${escapeHtmlSafe(isEn ? 'Subject' : 'عنوان')}</th>
      <th>${escapeHtmlSafe(isEn ? 'Status' : 'وضعیت')}</th>
      <th>${escapeHtmlSafe(isEn ? 'Technician' : 'کارشناس')}</th>
      <th>${escapeHtmlSafe(isEn ? 'Access Tags' : 'تگ دسترسی')}</th>
      <th>${escapeHtmlSafe(isEn ? 'Created Date' : 'تاریخ ثبت شده')}</th>
      <th>${escapeHtmlSafe(isEn ? 'First Response' : 'اولین پاسخ')}</th>
      <th>${escapeHtmlSafe(isEn ? 'Approval & Delay' : 'تاییدیه و تاخیر')}</th>
      <th>${escapeHtmlSafe(isEn ? 'Resolved Date' : 'تاریخ مرتفع شده')}</th>
      <th>${escapeHtmlSafe(isEn ? 'Resolution' : 'مدت حل')}</th>
    </tr></thead>
    <tbody>${ticketsHtml}</tbody>
  </table>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeSlug = (userDisplay || 'user').replace(/[^a-z0-9\u0600-\u06FF_-]+/gi, '_').slice(0, 40);
    a.download = `sdp-user-report-${safeSlug}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Search & Requester Lookup Bar */}
      <div className={`rounded-xl border p-4 sm:p-5 space-y-3 ${surfaceBg}`}>
        <div className="flex flex-col gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <UserSearch className="w-5 h-5 text-teal-500 shrink-0" />
              <h2 className={`text-base font-bold ${textPrimary}`}>
                {isEn
                  ? 'User All-Time Ticket History & Operational Profile'
                  : 'جستجوی جامع تمام تیکت‌های کاربر از ابتدا تا امروز و پرونده عملیاتی'}
              </h2>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                title={
                  isEn
                    ? 'User All-Time Ticket History Lookup'
                    : 'نمای سابقه کامل تیکت‌های کاربر'
                }
                infoWhatEn="Searches ManageEngine ServiceDesk Plus for every ticket submitted by a specific requester from day one up to today, along with their directory profile and assigned IT assets."
                infoWhatFa="با وارد کردن نام، ایمیل یا نام کاربری یک شخص، تمام تیکت‌هایی که از ابتدا تا امروز در سرویس‌دسک‌پلاس ثبت کرده همراه با پروفایل سازمانی، تجهیزات تحویلی، تگ‌های پیگیری دسترسی و تحلیل روند زمانی استخراج می‌شود."
                infoWhyEn="Helps IT leads audit recurring user issues, hardware custody, SLA responsiveness, and historical support load for any employee before escalation or asset handover."
                infoWhyFa="برای بررسی مشکلات تکراری هر کاربر، تشخیص نیاز به آموزش یا تعویض سیستم، مشاهده تجهیزات تحویلی هنگام تسویه حساب و ارزیابی کیفیت پشتیبانی کارشناسان ضروری است."
                infoExampleEn="Type 'Ali Rezaei' or 'rezaei@company.local' and press Enter."
                infoExampleFa="نام کاربر (مثلاً «علی رضایی») یا ایمیل وی را تایپ کرده و دکمه جستجو را بزنید."
              />
            </div>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Type a user name, email, or login ID to inspect every ticket submitted up to today, assigned IT assets, recurring problems, handling technicians, and monthly trend.'
                : 'نام، ایمیل یا شناسه یک کاربر را وارد یا از فهرست انتخاب کنید تا تمام تیکت‌های ثبت‌شده تا امروز، اموال تحویلی، بیشترین مشکلات (پیگیری دسترسی)، کارشناسان پاسخ‌گو و روند ماهانه نمایش داده شود.'}
            </p>
          </div>

          {report && (
            <div
              className={`flex flex-wrap items-center gap-2 pt-3 border-t ${
                isLightMode ? 'border-slate-200/80' : 'border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredTickets.length === 0}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Download className="w-3.5 h-3.5 text-teal-500" />
                <span>{isEn ? 'Export CSV' : 'خروجی CSV'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportHtml}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5 text-sky-500" />
                <span>{isEn ? 'Export HTML Report' : 'خروجی گزارش HTML'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Search Input + Directory Autocomplete Dropdown */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const exact = directoryUsers.find(
              (u) =>
                u.name.toLowerCase() === searchInput.trim().toLowerCase() ||
                u.email.toLowerCase() === searchInput.trim().toLowerCase()
            );
            void runUserSearch({ query: searchInput, user: exact });
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div ref={searchWrapperRef} className="relative flex-1">
            <Search
              className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 ${
                isEn ? 'left-3' : 'right-3'
              } ${textMuted}`}
            />
            <input
              type="text"
              value={searchInput}
              onFocus={() => setShowDropdown(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setShowDropdown(true);
              }}
              placeholder={
                isEn
                  ? 'Enter requester name, email, department or username...'
                  : 'نام کاربر، ایمیل یا نام کاربری را وارد کنید (مثلاً: علی رضایی)...'
              }
              className={`w-full py-2.5 rounded-lg text-sm ${
                isEn ? 'pl-9 pr-9' : 'pr-9 pl-9'
              } ${inputCls}`}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setShowDropdown(true);
                }}
                aria-label={isEn ? 'Clear search input' : 'پاک کردن ورودی'}
                className={`absolute top-1/2 -translate-y-1/2 p-1 rounded hover:bg-slate-500/20 cursor-pointer ${
                  isEn ? 'right-2' : 'left-2'
                } ${textMuted}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Autocomplete Directory Dropdown */}
            {showDropdown && (filteredDirectorySuggestions.length > 0 || directoryLoading) && (
              <div
                className={`absolute z-40 mt-1 w-full max-h-72 overflow-y-auto rounded-xl border shadow-xl ${
                  isLightMode
                    ? 'bg-white border-slate-200'
                    : 'bg-slate-900 border-slate-700'
                }`}
              >
                <div
                  className={`px-3 py-1.5 text-[11px] font-semibold border-b flex items-center justify-between ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-600'
                      : 'bg-slate-950/70 border-slate-800 text-slate-400'
                  }`}
                >
                  <span>
                    {directoryLoading
                      ? isEn
                        ? 'Loading requester directory...'
                        : 'در حال دریافت فهرست کاربران...'
                      : isEn
                      ? `Directory Suggestions (${filteredDirectorySuggestions.length} of ${directoryUsers.length})`
                      : `پیشنهادهای فهرست کاربران (${fmt(filteredDirectorySuggestions.length)} از ${fmt(directoryUsers.length)})`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDropdown(false)}
                    className="text-[10px] hover:underline cursor-pointer"
                  >
                    {isEn ? 'Close' : 'بستن'}
                  </button>
                </div>
                {filteredDirectorySuggestions.map((u) => (
                  <button
                    key={`${u.id}-${u.email}-${u.name}`}
                    type="button"
                    onClick={() => {
                      setSearchInput(u.name || u.email);
                      void runUserSearch({ query: u.name || u.email, user: u });
                    }}
                    className={`w-full px-3 py-2 text-start flex items-center justify-between gap-2 text-xs border-b last:border-b-0 transition cursor-pointer ${
                      isLightMode
                        ? 'border-slate-100 hover:bg-teal-50/70'
                        : 'border-slate-800/80 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`font-bold truncate ${textPrimary}`}>{u.name}</div>
                      <div className={`text-[11px] truncate ${textMuted}`}>
                        {[u.email, u.loginName].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                    {u.department && (
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-medium shrink-0 ${
                          isLightMode
                            ? 'bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-950 border-slate-700 text-slate-300'
                        }`}
                      >
                        {u.department}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!connectorId || !searchInput.trim() || loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>
              {dateRangePreset === 'all'
                ? isEn
                  ? 'Search All Tickets to Date'
                  : 'جستجوی کل تیکت‌ها تا امروز'
                : isEn
                ? `Search (${getSdpPresetLabel(dateRangePreset, true)})`
                : `جستجو (${getSdpPresetLabel(dateRangePreset, false)})`}
            </span>
          </button>

          {report && (
            <button
              type="button"
              onClick={() =>
                void runUserSearch({
                  query: report.query || searchInput,
                  user: report.selectedUser || undefined,
                  forceRefresh: true,
                })
              }
              disabled={loading}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-500' : ''}`} />
              <span>{isEn ? 'Force Re-scan' : 'اسکن مجدد زنده'}</span>
            </button>
          )}
        </form>

        {/* Timeframe Selector Bar (All / Today / Yesterday / 7d / 14d / 30d / 60d / 90d / 180d / 1y) */}
        <div
          className={`rounded-lg border p-2.5 flex flex-wrap items-center gap-2 ${subSurfaceBg}`}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <Calendar className="w-4 h-4 text-teal-500" />
            <span className={`text-xs font-bold ${textPrimary}`}>
              {isEn ? 'Timeframe:' : 'بازه زمانی جستجو:'}
            </span>
            <FieldInfoTooltip
              isEn={isEn}
              isLightMode={isLightMode}
              title={isEn ? 'User Ticket Timeframe Filter' : 'فیلتر بازه زمانی تیکت‌های کاربر'}
              infoWhatEn="Restricts all retrieved tickets, lifecycle charts, approval delay metrics, and recurring tags for the selected user to the chosen date window."
              infoWhatFa="تمامی تیکت‌ها، نمودارها، میانگین‌های پاسخ‌گویی، تاخیر تاییدیه‌ها و تگ‌های کاربر را دقیقاً در بازه زمانی انتخاب‌شده محاسبه و فیلتر می‌کند."
              infoWhyEn="Useful for comparing recent workload (today, yesterday, last 7/14/30/60 days) against 6-month or 1-year historical trends."
              infoWhyFa="برای بررسی وضعیت اخیر کاربر (امروز، دیروز، ۷ تا ۶۰ روز گذشته) و مقایسه آن با عملکرد ۹۰ روزه، ۶ ماهه یا ۱ ساله بسیار کاربردی است."
              infoExampleEn="Select 'Last 30 Days' or 'Last 60 Days' to audit recent user issues."
              infoExampleFa="بازه «۳۰ روز گذشته» یا «۶۰ روز گذشته» را بزنید تا تیکت‌های ثبت‌شده کاربر در آن دوره فوراً نمایش داده شود."
            />
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {SDP_TIMEFRAME_PRESETS.map((p) => {
              const active = dateRangePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleChangeTimeframe(p.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                    active
                      ? 'bg-teal-600 text-white shadow-sm'
                      : isLightMode
                      ? 'bg-white border border-slate-200 text-slate-700 hover:bg-teal-50 hover:border-teal-300'
                      : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? p.labelEn : p.labelFa}
                </button>
              );
            })}
          </div>
        </div>

        {directoryError && (
          <div className="text-[11px] text-amber-500 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{directoryError}</span>
          </div>
        )}
      </div>

      {/* Loading State */}
      {loading && (
        <div className={`rounded-xl border p-10 text-center space-y-3 ${surfaceBg}`}>
          <Loader2 className="w-8 h-8 animate-spin text-teal-500 mx-auto" />
          <div className={`text-sm font-bold ${textPrimary}`}>
            {isEn
              ? 'Querying ManageEngine ServiceDesk Plus for user ticket history...'
              : 'در حال جستجو و استخراج تمام تیکت‌های کاربر از ManageEngine ServiceDesk Plus...'}
          </div>
          <p className={`text-xs ${textMuted}`}>
            {isEn
              ? 'Scanning SDP API tickets, Access Follow-Up tags, and assigned IT assets. This may take a few seconds for large mailboxes.'
              : 'در حال بررسی تیکت‌ها، استخراج تگ‌های پیگیری دسترسی و تطبیق تجهیزات تحویلی کاربر. برای آرشیوهای بزرگ چند ثانیه زمان نیاز است.'}
          </p>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div
          className={`rounded-xl border p-5 flex items-start gap-3 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
          }`}
        >
          <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-sm font-bold">
              {isEn ? 'Failed to Retrieve User History' : 'خطا در دریافت سوابق تیکت کاربر'}
            </div>
            <div className="text-xs">{error}</div>
          </div>
        </div>
      )}

      {/* Empty Initial Prompt */}
      {!report && !loading && !error && (
        <div className={`rounded-xl border p-10 text-center space-y-3 ${surfaceBg}`}>
          <UserSearch className="w-10 h-10 text-teal-500/80 mx-auto" />
          <h3 className={`text-sm font-bold ${textPrimary}`}>
            {isEn
              ? 'Select or Enter a User Name to Inspect Full History'
              : 'نام یک کاربر را وارد یا از فهرست انتخاب کنید'}
          </h3>
          <p className={`text-xs max-w-xl mx-auto ${textMuted}`}>
            {isEn
              ? 'This view retrieves every ticket ever submitted by that user in ManageEngine ServiceDesk Plus, along with their organization profile, assigned hardware assets, top recurring issues, and resolution metrics.'
              : 'این بخش تمام تیکت‌هایی که کاربر تا امروز ثبت کرده، دپارتمان، اموال و تجهیزات تحویلی، پرتکرارترین مشکلات (پیگیری دسترسی)، میانگین زمان حل و کارشناسان رسیدگی‌کننده را به صورت زنده نمایش می‌دهد.'}
          </p>
          {directoryUsers.length > 0 && (
            <div className="pt-2 flex flex-wrap justify-center gap-1.5 max-w-3xl mx-auto">
              <span className={`text-[11px] self-center me-1 ${textMuted}`}>
                {isEn ? 'Quick directory samples:' : 'نمونه کاربران فهرست:'}
              </span>
              {directoryUsers.slice(0, 8).map((u) => (
                <button
                  key={`sample-${u.id}-${u.name}`}
                  type="button"
                  onClick={() => {
                    setSearchInput(u.name || u.email);
                    void runUserSearch({ query: u.name || u.email, user: u });
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-teal-50 hover:border-teal-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-teal-500/40'
                  }`}
                >
                  {u.name}
                  {u.department ? ` (${u.department})` : ''}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Results View */}
      {report && !loading && (
        <>
          {/* Warnings Banner (e.g., scan truncation notice) */}
          {report.warnings.length > 0 && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
                isLightMode
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-950/40 border-amber-500/30 text-amber-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <ul className="space-y-1 list-disc list-inside">
                {report.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Disambiguation Strip when multiple directory users match */}
          {report.matchedUsers.length > 1 && (
            <div className={`rounded-xl border p-3.5 space-y-2 ${surfaceBg}`}>
              <div className={`text-xs font-bold flex items-center gap-1.5 ${textPrimary}`}>
                <Users className="w-4 h-4 text-sky-500" />
                <span>
                  {isEn
                    ? `Multiple users matched "${report.query}" — select exact person:`
                    : `چند کاربر مشابه «${report.query}» یافت شد — برای تفکیک دقیق انتخاب کنید:`}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {report.matchedUsers.map((u) => {
                  const isActive =
                    report.selectedUser &&
                    ((u.id && report.selectedUser.id === u.id) ||
                      (u.email && report.selectedUser.email === u.email) ||
                      u.name === report.selectedUser.name);
                  return (
                    <button
                      key={`match-${u.id}-${u.email}-${u.name}`}
                      type="button"
                      onClick={() => {
                        setSearchInput(u.name || u.email);
                        void runUserSearch({ query: u.name || u.email, user: u });
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                        isActive
                          ? 'bg-teal-600 text-white border-teal-600'
                          : isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-bold">{u.name}</span>
                      {u.department && <span className="opacity-80"> · {u.department}</span>}
                      {u.email && <span className="opacity-70 font-mono text-[11px]"> · {u.email}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* User Profile & Metadata Banner */}
          <div className={`rounded-xl border p-4 sm:p-5 ${surfaceBg}`}>
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-500 font-bold text-base shrink-0">
                    {(report.selectedUser?.name || report.query || '?').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className={`text-base font-bold truncate ${textPrimary}`}>
                      {report.selectedUser?.name || report.query}
                    </h3>
                    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${textMuted}`}>
                      {report.selectedUser?.department && (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-teal-500" />
                          <span>{report.selectedUser.department}</span>
                        </span>
                      )}
                      {report.selectedUser?.email && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Mail className="w-3.5 h-3.5 text-sky-500" />
                          <span>{report.selectedUser.email}</span>
                        </span>
                      )}
                      {report.selectedUser?.phone && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{report.selectedUser.phone}</span>
                        </span>
                      )}
                      {report.selectedUser?.jobTitle && (
                        <span>
                          {isEn ? 'Role:' : 'سمت:'} <strong className={textPrimary}>{report.selectedUser.jobTitle}</strong>
                        </span>
                      )}
                      {report.selectedUser?.site && (
                        <span>
                          {isEn ? 'Site:' : 'شعبه/سایت:'} <strong className={textPrimary}>{report.selectedUser.site}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className={`flex flex-wrap items-center gap-2 text-[11px] font-mono ${textMuted}`}>
                <span
                  className={`px-2.5 py-1 rounded-lg border font-sans ${
                    report.dateRangePreset && report.dateRangePreset !== 'all'
                      ? isLightMode
                        ? 'bg-teal-50 border-teal-200 text-teal-800'
                        : 'bg-teal-950/50 border-teal-500/40 text-teal-200'
                      : isLightMode
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  {isEn ? 'Window:' : 'بازه:'}{' '}
                  <strong>{getSdpPresetLabel(report.dateRangePreset || dateRangePreset, isEn)}</strong>
                  {report.dateRangePreset &&
                    report.dateRangePreset !== 'all' &&
                    typeof report.allTimeTotalMatched === 'number' &&
                    report.allTimeTotalMatched >= report.totalFound && (
                      <span className="opacity-80">
                        {' '}
                        ({fmt(report.totalFound)} / {fmt(report.allTimeTotalMatched)}{' '}
                        {isEn ? 'all-time' : 'کل'})
                      </span>
                    )}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg border ${
                    isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  {isEn ? 'Source:' : 'روش بازیابی:'}{' '}
                  <strong className="text-teal-500">
                    {report.scanSource === 'server_filtered'
                      ? isEn
                        ? 'Server Filter'
                        : 'فیلتر مستقیم سرور'
                      : report.scanSource === 'hybrid'
                      ? isEn
                        ? 'Hybrid Filter'
                        : 'ترکیبی'
                      : isEn
                      ? 'Full Archive Scan'
                      : 'اسکن کامل آرشیو'}
                  </strong>
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg border ${
                    isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  {isEn ? 'Scanned:' : 'بررسی‌شده:'} {fmt(report.scannedCount)} / {fmt(report.totalAvailableInSdp)} · {fmt(report.latencyMs)}ms
                </span>
              </div>
            </div>
          </div>

          {/* All-Time KPI Summary Grid (Clickable Filter Cards) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
            <button
              type="button"
              onClick={() => handleKpiFilterClick('all')}
              className={`rounded-xl border p-3.5 text-start transition cursor-pointer ${surfaceBg} ${
                statusFilter === 'all'
                  ? 'ring-2 ring-teal-500/70 border-teal-500/50'
                  : 'hover:border-teal-500/40'
              }`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {report.dateRangePreset && report.dateRangePreset !== 'all'
                  ? isEn
                    ? `Tickets (${getSdpPresetLabel(report.dateRangePreset, true)})`
                    : `تیکت‌های بازه (${getSdpPresetLabel(report.dateRangePreset, false)})`
                  : isEn
                  ? 'Total Tickets Submitted'
                  : 'کل تیکت‌ها تا امروز'}
              </div>
              <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                {fmt(report.summary.totalTickets)}
              </div>
              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                {report.dateRangePreset &&
                report.dateRangePreset !== 'all' &&
                typeof report.allTimeTotalMatched === 'number'
                  ? isEn
                    ? `Of ${fmt(report.allTimeTotalMatched)} all-time`
                    : `از مجموع ${fmt(report.allTimeTotalMatched)} تیکت`
                  : report.summary.activeDaysSpan > 0
                  ? isEn
                    ? `Across ${fmt(report.summary.activeDaysSpan)} days`
                    : `در بازه ${fmt(report.summary.activeDaysSpan)} روز`
                  : isEn
                  ? 'All-time count'
                  : 'آمار کل تاریخچه'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleKpiFilterClick('resolved')}
              className={`rounded-xl border p-3.5 text-start transition cursor-pointer ${surfaceBg} ${
                statusFilter === 'resolved'
                  ? 'ring-2 ring-emerald-500/80 border-emerald-500/60'
                  : 'hover:border-emerald-500/40'
              }`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Resolved & Rate' : 'تیکت‌های حل‌شده'}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-emerald-500">
                {fmt(report.summary.resolvedTickets)}
              </div>
              <div className={`text-[10px] font-mono mt-0.5 ${textMuted}`}>
                {fmt(report.summary.resolutionRatePct, 1)}% {isEn ? 'resolved' : 'نرخ حل'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleKpiFilterClick('open')}
              className={`rounded-xl border p-3.5 text-start transition cursor-pointer ${surfaceBg} ${
                statusFilter === 'open'
                  ? 'ring-2 ring-sky-500/80 border-sky-500/60'
                  : 'hover:border-sky-500/40'
              }`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Open / Active' : 'باز / در دست اقدام'}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-sky-500">
                {fmt(report.summary.openTickets)}
              </div>
              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                {isEn ? 'Currently non-closed' : 'هنوز بسته نشده'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleKpiFilterClick('reopened')}
              className={`rounded-xl border p-3.5 text-start transition cursor-pointer ${surfaceBg} ${
                statusFilter === 'reopened'
                  ? 'ring-2 ring-amber-500/85 border-amber-500/70'
                  : 'hover:border-amber-500/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`text-[11px] font-medium ${textMuted}`}>
                  {isEn ? 'Reopened Tickets' : 'بازگشایی مجدد'}
                </span>
                <RotateCcw className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-amber-500">
                {fmt(report.summary.reopenedTickets || 0)}
              </div>
              <div className={`text-[10px] font-mono mt-0.5 ${textMuted}`}>
                {fmt(report.summary.reopenedRatePct || 0, 1)}% ·{' '}
                {statusFilter === 'reopened'
                  ? isEn
                    ? 'Filtered ✓'
                    : 'فیلتر فعال ✓'
                  : isEn
                  ? 'Click to filter'
                  : 'کلیک برای فیلتر'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleKpiFilterClick('overdue')}
              className={`rounded-xl border p-3.5 text-start transition cursor-pointer ${surfaceBg} ${
                statusFilter === 'overdue'
                  ? 'ring-2 ring-rose-500/80 border-rose-500/60'
                  : 'hover:border-rose-500/40'
              }`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Overdue / Unreplied' : 'تاخیر SLA / بی‌پاسخ'}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-rose-500">
                {fmt(report.summary.overdueTickets)}
              </div>
              <div className={`text-[10px] font-mono mt-0.5 ${textMuted}`}>
                {fmt(report.summary.unrepliedTickets)} {isEn ? 'unreplied' : 'نیاز به پاسخ'}
              </div>
            </button>

            <div className={`rounded-xl border p-3.5 ${surfaceBg}`}>
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Avg Resolution Time' : 'میانگین زمان حل'}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-teal-500">
                {report.summary.avgResolutionHours !== null
                  ? `${fmt(report.summary.avgResolutionHours, 1)}h`
                  : '—'}
              </div>
              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                {isEn ? 'Mean hours to close' : 'ساعت از ثبت تا حل'}
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${surfaceBg}`}>
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'First & Latest Ticket' : 'اولین و آخرین تیکت'}
              </div>
              <div className={`text-xs font-mono font-bold mt-1.5 truncate ${textPrimary}`}>
                {report.summary.lastTicketDisplay || '—'}
              </div>
              <div className={`text-[10px] font-mono truncate mt-1 ${textMuted}`}>
                {isEn ? 'First:' : 'اولین:'} {report.summary.firstTicketDisplay || '—'}
              </div>
            </div>
          </div>

          {/* Response & Approval Lifecycle Analytics + Interactive Charts */}
          {report.lifecycleAnalytics && (() => {
            const la = report.lifecycleAnalytics;
            const avgStageItems = [
              {
                key: 'fr',
                label: isEn ? 'Arrival → First Response' : 'ورود تیکت ← اولین پاسخ',
                hours: la.averages.ticketToFirstResponseHours,
                count: la.averages.withFirstResponseCount,
                colorClass: 'bg-sky-500',
                textClass: 'text-sky-500',
              },
              {
                key: 'fr_to_sent',
                label: isEn ? 'First Response → Approval Sent' : 'اولین پاسخ ← ارسال تاییدیه',
                hours: la.averages.firstResponseToApprovalSentHours,
                count: la.averages.withApprovalSentCount,
                colorClass: 'bg-indigo-500',
                textClass: 'text-indigo-500',
              },
              {
                key: 't_to_sent',
                label: isEn ? 'Arrival → Approval Sent' : 'ورود تیکت ← ارسال تاییدیه',
                hours: la.averages.ticketToApprovalSentHours,
                count: la.averages.withApprovalSentCount,
                colorClass: 'bg-amber-500',
                textClass: 'text-amber-500',
              },
              {
                key: 'decision',
                label: isEn ? 'Approval Sent → Approved' : 'ارسال تاییدیه ← تایید شدن',
                hours: la.averages.approvalSentToApprovedHours,
                count: la.averages.approvedCount,
                colorClass: 'bg-purple-500',
                textClass: 'text-purple-500',
              },
              {
                key: 'res',
                label: isEn ? 'Arrival → Resolution' : 'ورود تیکت ← حل نهایی',
                hours: la.averages.ticketToResolutionHours,
                count: report.summary.resolvedTickets,
                colorClass: 'bg-emerald-500',
                textClass: 'text-emerald-500',
              },
            ];
            const maxAvgStageHours = Math.max(
              1,
              ...avgStageItems.map((s) => (s.hours !== null && s.hours > 0 ? s.hours : 0))
            );

            const dispatchBars: Array<{
              key: string;
              label: string;
              count: number;
              barCls: string;
              filterVal: DelayFilterValue;
            }> = [
              {
                key: 'w2',
                label: isEn ? '≤ 2h' : 'تا ۲ ساعت',
                count: la.dispatchDelayBuckets.within2h,
                barCls: 'bg-emerald-500',
                filterVal: 'has_approval',
              },
              {
                key: '2to4',
                label: isEn ? '2h – 4h' : '۲ تا ۴ ساعت',
                count: la.dispatchDelayBuckets.gt2To4h,
                barCls: 'bg-amber-500',
                filterVal: 'dispatch_gt2h',
              },
              {
                key: '4to5',
                label: isEn ? '4h – 5h' : '۴ تا ۵ ساعت',
                count: la.dispatchDelayBuckets.gt4To5h,
                barCls: 'bg-orange-500',
                filterVal: 'dispatch_gt4h',
              },
              {
                key: 'gt5',
                label: isEn ? '> 5h' : 'بیش از ۵ ساعت',
                count: la.dispatchDelayBuckets.gt5h,
                barCls: 'bg-rose-500',
                filterVal: 'dispatch_gt5h',
              },
            ];
            const maxDispatchBar = Math.max(1, ...dispatchBars.map((b) => b.count));

            const decisionBars: Array<{
              key: string;
              label: string;
              count: number;
              barCls: string;
              filterVal: DelayFilterValue;
            }> = [
              {
                key: 'w2',
                label: isEn ? '≤ 2h' : 'تا ۲ ساعت',
                count: la.decisionDelayBuckets.within2h,
                barCls: 'bg-emerald-500',
                filterVal: 'has_approval',
              },
              {
                key: '2to4',
                label: isEn ? '2h – 4h' : '۲ تا ۴ ساعت',
                count: la.decisionDelayBuckets.gt2To4h,
                barCls: 'bg-sky-500',
                filterVal: 'decision_gt2h',
              },
              {
                key: '4to5',
                label: isEn ? '4h – 5h' : '۴ تا ۵ ساعت',
                count: la.decisionDelayBuckets.gt4To5h,
                barCls: 'bg-amber-500',
                filterVal: 'decision_gt4h',
              },
              {
                key: '5to24',
                label: isEn ? '5h – 24h' : '۵ تا ۲۴ ساعت',
                count: la.decisionDelayBuckets.gt5To24h,
                barCls: 'bg-orange-500',
                filterVal: 'decision_gt5h',
              },
              {
                key: 'gt24',
                label: isEn ? '> 1 Day (24h+)' : 'بیش از ۱ روز (+۲۴h)',
                count: la.decisionDelayBuckets.gt24h,
                barCls: 'bg-rose-600',
                filterVal: 'decision_gt24h',
              },
            ];
            const maxDecisionBar = Math.max(1, ...decisionBars.map((b) => b.count));

            const totalAppOutcome = Math.max(
              1,
              la.averages.approvedCount +
                la.averages.pendingApprovalCount +
                la.averages.rejectedApprovalCount
            );
            const appCircumference = 2 * Math.PI * 36;
            const approvedDash = (la.averages.approvedCount / totalAppOutcome) * appCircumference;
            const pendingDash =
              (la.averages.pendingApprovalCount / totalAppOutcome) * appCircumference;
            const rejectedDash =
              (la.averages.rejectedApprovalCount / totalAppOutcome) * appCircumference;

            return (
              <div className="space-y-4">
                {/* Stage-by-Stage Lifecycle Intervals + Stage Duration Comparison Chart */}
                <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Timer className="w-4 h-4 text-teal-500 shrink-0" />
                      <h3 className={`text-sm font-bold ${textPrimary}`}>
                        {isEn
                          ? 'Ticket Lifecycle Intervals: Arrival → First Response → Approval Sent → Approved'
                          : 'تحلیل فاصله زمانی چرخه تیکت: ورود ← اولین پاسخ ← ارسال تاییدیه ← تایید شدن'}
                      </h3>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={
                          isEn
                            ? 'Support & Approval Lifecycle Analytics'
                            : 'تحلیل زمانی چرخه پاسخ و تاییدیه‌ها'
                        }
                        infoWhatEn="Calculates exact mean durations from live SDP timestamps: ticket arrival, first technician response, sending an approval request, final approval decision, and closure."
                        infoWhatFa="فاصله زمانی واقعی بین ورود تیکت، اولین پاسخ کارشناس، لحظه ارسال تاییدیه، لحظه تایید نهایی و حل تیکت را بر اساس داده‌های واقعی سرویس‌دسک‌پلاس محاسبه می‌کند."
                        infoWhyEn="Pinpoints bottlenecks cleanly: whether delays occurred before initial acknowledgment, before dispatching an approval request, or while waiting for an approver to sign off."
                        infoWhyFa="مشخص می‌کند گلوگاه تاخیر کجاست؛ آیا تیکت دیر پاسخ اولیه گرفته، دیر برای تایید فرستاده شده (>۲، >۴، >۵ ساعت)، یا تاییدکننده دیر تایید کرده (>۲، >۴، >۵ ساعت یا >۱ روز)."
                        infoExampleEn="Click any > 2h, > 4h, > 5h, or > 1 Day pill below to isolate those exact tickets in the table."
                        infoExampleFa="با کلیک روی هر یک از کارت‌ها یا ستون‌های >۲ ساعت، >۴ ساعت، >۵ ساعت یا >۱ روز، تیکت‌های همان بازه در جدول پایین فیلتر می‌شوند."
                      />
                    </div>
                    {delayFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setDelayFilter('all')}
                        className="text-xs font-semibold text-teal-500 hover:underline cursor-pointer"
                      >
                        {isEn ? 'Clear delay filter' : 'حذف فیلتر تاخیر'}
                      </button>
                    )}
                  </div>

                  {/* 4-Step Connected Lifecycle Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    <div className={`rounded-xl border p-3.5 ${subSurfaceBg}`}>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-sky-500">
                        <span>{isEn ? '1. Arrival → First Response' : '۱. ورود تیکت ← اولین پاسخ'}</span>
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <div className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${textPrimary}`}>
                        {formatDurationHours(la.averages.ticketToFirstResponseHours)}
                      </div>
                      <div className={`text-[10px] mt-1 ${textMuted}`}>
                        {isEn
                          ? `Based on ${fmt(la.averages.withFirstResponseCount)} replied tickets`
                          : `بر اساس ${fmt(la.averages.withFirstResponseCount)} تیکت دارای پاسخ اولیه`}
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3.5 ${subSurfaceBg}`}>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-500">
                        <span>
                          {isEn ? '2. Response → Approval Sent' : '۲. اولین پاسخ ← ارسال تاییدیه'}
                        </span>
                        <Send className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <div className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${textPrimary}`}>
                        {formatDurationHours(la.averages.firstResponseToApprovalSentHours)}
                      </div>
                      <div className={`text-[10px] mt-1 ${textMuted}`}>
                        {isEn ? 'From arrival:' : 'از لحظه ورود تیکت:'}{' '}
                        <strong className={textPrimary}>
                          {formatDurationHours(la.averages.ticketToApprovalSentHours)}
                        </strong>{' '}
                        ({fmt(la.averages.withApprovalSentCount)})
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3.5 ${subSurfaceBg}`}>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-purple-500">
                        <span>
                          {isEn ? '3. Approval Sent → Approved' : '۳. ارسال تاییدیه ← تایید شدن'}
                        </span>
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <div className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${textPrimary}`}>
                        {formatDurationHours(la.averages.approvalSentToApprovedHours)}
                      </div>
                      <div className={`text-[10px] mt-1 ${textMuted}`}>
                        {isEn
                          ? `${fmt(la.averages.approvedCount)} approved · ${fmt(
                              la.averages.pendingApprovalCount
                            )} pending`
                          : `${fmt(la.averages.approvedCount)} تاییدشده · ${fmt(
                              la.averages.pendingApprovalCount
                            )} در انتظار`}
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3.5 ${subSurfaceBg}`}>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-500">
                        <span>{isEn ? '4. Arrival → Resolution' : '۴. ورود تیکت ← حل نهایی'}</span>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <div className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${textPrimary}`}>
                        {formatDurationHours(la.averages.ticketToResolutionHours)}
                      </div>
                      <div className={`text-[10px] mt-1 ${textMuted}`}>
                        {isEn
                          ? `${fmt(la.averages.withApprovalCount)} tickets had approval workflow`
                          : `${fmt(la.averages.withApprovalCount)} تیکت دارای فرآیند تاییدیه`}
                      </div>
                    </div>
                  </div>

                  {/* Visual Chart Grid: Lifecycle Stage Waterfall Bar Chart + Approval Outcome Donut */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
                    <div className={`lg:col-span-8 rounded-xl border p-3.5 space-y-2.5 ${subSurfaceBg}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className={`text-xs font-bold flex items-center gap-1.5 ${textPrimary}`}>
                          <TrendingUp className="w-3.5 h-3.5 text-teal-500" />
                          <span>
                            {isEn
                              ? 'Average Time Comparison Across Lifecycle Stages'
                              : 'نمودار مقایسه‌ای میانگین زمان در هر مرحله از چرخه تیکت'}
                          </span>
                        </div>
                        <span className={`text-[10px] font-mono ${textMuted}`}>
                          {isEn ? 'Scale: Mean hours' : 'مقیاس: میانگین ساعت واقعی'}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {avgStageItems.map((st) => {
                          const widthPct =
                            st.hours !== null && st.hours > 0
                              ? Math.min(100, Math.max(4, Math.round((st.hours / maxAvgStageHours) * 100)))
                              : 0;
                          return (
                            <div key={st.key} className="space-y-1 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className={`font-semibold ${textPrimary}`}>{st.label}</span>
                                <span className={`font-mono tabular-nums font-bold ${st.textClass}`}>
                                  {formatDurationHours(st.hours)}{' '}
                                  <span className={`font-normal text-[10px] ${textMuted}`}>
                                    ({fmt(st.count)})
                                  </span>
                                </span>
                              </div>
                              <div
                                className={`h-2.5 w-full rounded-full overflow-hidden ${
                                  isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                                }`}
                              >
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${st.colorClass}`}
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Approval Outcomes SVG Donut Chart */}
                    <div className={`lg:col-span-4 rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${subSurfaceBg}`}>
                      <div className={`text-xs font-bold flex items-center gap-1.5 ${textPrimary}`}>
                        <ShieldAlert className="w-3.5 h-3.5 text-purple-500" />
                        <span>
                          {isEn ? 'Approval Workflow Mix' : 'وضعیت کلی تاییدیه‌های کاربر'}
                        </span>
                      </div>
                      {la.averages.withApprovalCount === 0 ? (
                        <div className={`text-xs text-center py-6 ${textMuted}`}>
                          {isEn
                            ? 'No approval records found for this user.'
                            : 'هیچ فرآیند تاییدیه‌ای برای تیکت‌های این کاربر ثبت نشده است.'}
                        </div>
                      ) : (
                        <div className="flex items-center gap-4">
                          <div className="relative w-24 h-24 shrink-0">
                            <svg viewBox="0 0 96 96" className="w-24 h-24 -rotate-90">
                              <circle
                                cx="48"
                                cy="48"
                                r="36"
                                fill="none"
                                stroke={isLightMode ? '#e2e8f0' : '#1e293b'}
                                strokeWidth="10"
                              />
                              {la.averages.approvedCount > 0 && (
                                <circle
                                  cx="48"
                                  cy="48"
                                  r="36"
                                  fill="none"
                                  stroke="#10b981"
                                  strokeWidth="10"
                                  strokeDasharray={`${approvedDash} ${appCircumference}`}
                                  strokeDashoffset={0}
                                />
                              )}
                              {la.averages.pendingApprovalCount > 0 && (
                                <circle
                                  cx="48"
                                  cy="48"
                                  r="36"
                                  fill="none"
                                  stroke="#f59e0b"
                                  strokeWidth="10"
                                  strokeDasharray={`${pendingDash} ${appCircumference}`}
                                  strokeDashoffset={-approvedDash}
                                />
                              )}
                              {la.averages.rejectedApprovalCount > 0 && (
                                <circle
                                  cx="48"
                                  cy="48"
                                  r="36"
                                  fill="none"
                                  stroke="#f43f5e"
                                  strokeWidth="10"
                                  strokeDasharray={`${rejectedDash} ${appCircumference}`}
                                  strokeDashoffset={-(approvedDash + pendingDash)}
                                />
                              )}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                              <span className={`text-sm font-bold font-mono ${textPrimary}`}>
                                {fmt(la.averages.withApprovalCount)}
                              </span>
                              <span className={`text-[9px] ${textMuted}`}>
                                {isEn ? 'Approvals' : 'تاییدیه'}
                              </span>
                            </div>
                          </div>

                          <div className="flex-1 space-y-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleDelayFilterClick('has_approval')}
                              className="w-full flex items-center justify-between hover:underline cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                                <span className={textPrimary}>{isEn ? 'Approved' : 'تاییدشده'}</span>
                              </span>
                              <strong className="font-mono text-emerald-500">
                                {fmt(la.averages.approvedCount)}
                              </strong>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelayFilterClick('pending_approval')}
                              className="w-full flex items-center justify-between hover:underline cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                                <span className={textPrimary}>
                                  {isEn ? 'Pending' : 'در انتظار تایید'}
                                </span>
                              </span>
                              <strong className="font-mono text-amber-500">
                                {fmt(la.averages.pendingApprovalCount)}
                              </strong>
                            </button>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                                <span className={textPrimary}>{isEn ? 'Rejected' : 'رد شده'}</span>
                              </span>
                              <strong className="font-mono text-rose-500">
                                {fmt(la.averages.rejectedApprovalCount)}
                              </strong>
                            </div>
                          </div>
                        </div>
                      )}
                      {la.averages.withApprovalCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleDelayFilterClick('has_approval')}
                          className={`w-full py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                            delayFilter === 'has_approval'
                              ? 'bg-purple-600 text-white border-purple-600'
                              : isLightMode
                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                              : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {delayFilter === 'has_approval'
                            ? isEn
                              ? 'Showing Approval Tickets ✓'
                              : 'فیلتر تیکت‌های تاییدیه‌دار فعال ✓'
                            : isEn
                            ? 'Show All Approval Tickets'
                            : 'نمایش تمام تیکت‌های دارای تاییدیه'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Two Interactive Delay Charts: Dispatch Delay (>2h, >4h, >5h) & Decision Delay (>2h, >4h, >5h, >1d) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Chart A: Ticket Arrival -> Approval Sent Delay */}
                  <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Send className="w-4 h-4 text-amber-500 shrink-0" />
                        <div>
                          <h4 className={`text-xs font-bold ${textPrimary}`}>
                            {isEn
                              ? 'Approval Dispatch Delay (Arrival → Approval Sent)'
                              : 'نمودار تاخیر ارسال تاییدیه (از لحظه ورود تیکت تا ارسال تاییدیه)'}
                          </h4>
                          <p className={`text-[10px] ${textMuted}`}>
                            {isEn
                              ? 'Click any threshold badge or bar to filter delayed tickets in the table'
                              : 'برای مشاهده تیکت‌های هر بازه تاخیر روی دکمه‌ها یا ستون‌های نمودار کلیک کنید'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Cumulative Threshold Filter Cards (> 2h, > 4h, > 5h) */}
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          {
                            filter: 'dispatch_gt2h' as DelayFilterValue,
                            label: isEn ? 'Sent > 2h' : 'بیش از ۲ ساعت',
                            count: la.dispatchDelayBuckets.gt2hTotal,
                            tone: 'amber',
                          },
                          {
                            filter: 'dispatch_gt4h' as DelayFilterValue,
                            label: isEn ? 'Sent > 4h' : 'بیش از ۴ ساعت',
                            count: la.dispatchDelayBuckets.gt4hTotal,
                            tone: 'orange',
                          },
                          {
                            filter: 'dispatch_gt5h' as DelayFilterValue,
                            label: isEn ? 'Sent > 5h' : 'بیش از ۵ ساعت',
                            count: la.dispatchDelayBuckets.gt5hTotal,
                            tone: 'rose',
                          },
                        ] as const
                      ).map((t) => {
                        const active = delayFilter === t.filter;
                        const colorCls =
                          t.tone === 'rose'
                            ? 'text-rose-500'
                            : t.tone === 'orange'
                            ? 'text-orange-500'
                            : 'text-amber-500';
                        return (
                          <button
                            key={t.filter}
                            type="button"
                            onClick={() => handleDelayFilterClick(t.filter)}
                            className={`rounded-lg border p-2 text-start transition cursor-pointer ${subSurfaceBg} ${
                              active
                                ? 'ring-2 ring-amber-500 border-amber-500'
                                : 'hover:border-amber-500/50'
                            }`}
                          >
                            <div className={`text-[10px] font-semibold ${textMuted}`}>{t.label}</div>
                            <div className={`text-lg font-bold font-mono tabular-nums ${colorCls}`}>
                              {fmt(t.count)}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Bar Chart */}
                    <div className="grid grid-cols-4 gap-2 pt-2 items-end h-32">
                      {dispatchBars.map((b) => {
                        const heightPct = b.count > 0 ? Math.max(12, Math.round((b.count / maxDispatchBar) * 100)) : 4;
                        return (
                          <button
                            key={b.key}
                            type="button"
                            onClick={() => handleDelayFilterClick(b.filterVal)}
                            className="flex flex-col items-center justify-end h-full gap-1 group cursor-pointer"
                          >
                            <span className={`text-[11px] font-mono font-bold ${textPrimary}`}>
                              {fmt(b.count)}
                            </span>
                            <div
                              className={`w-full rounded-md flex items-end overflow-hidden h-20 p-0.5 ${
                                isLightMode ? 'bg-slate-100' : 'bg-slate-950/70'
                              }`}
                            >
                              <div
                                className={`w-full rounded transition-all duration-500 group-hover:opacity-85 ${b.barCls}`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                            <span className={`text-[10px] text-center leading-tight ${textMuted}`}>
                              {b.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Chart B: Approval Sent -> Approved Decision Delay */}
                  <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-purple-500 shrink-0" />
                        <div>
                          <h4 className={`text-xs font-bold ${textPrimary}`}>
                            {isEn
                              ? 'Approval Sign-Off Delay (Approval Sent → Approved)'
                              : 'نمودار زمان‌بر بودن تایید شدن (از لحظه ارسال تا تایید نهایی)'}
                          </h4>
                          <p className={`text-[10px] ${textMuted}`}>
                            {isEn
                              ? 'Tracks approvals taking >2h, >4h, >5h, or >1 day (24h+)'
                              : 'تیکت‌هایی که تایید شدن آن‌ها بیش از ۲، ۴، ۵ ساعت یا بیش از ۱ روز زمان برده است'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Cumulative Threshold Filter Cards (> 2h, > 4h, > 5h, > 1 day) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          {
                            filter: 'decision_gt2h' as DelayFilterValue,
                            label: isEn ? '> 2h' : 'بیش از ۲ ساعت',
                            count: la.decisionDelayBuckets.gt2hTotal,
                            colorCls: 'text-sky-500',
                          },
                          {
                            filter: 'decision_gt4h' as DelayFilterValue,
                            label: isEn ? '> 4h' : 'بیش از ۴ ساعت',
                            count: la.decisionDelayBuckets.gt4hTotal,
                            colorCls: 'text-amber-500',
                          },
                          {
                            filter: 'decision_gt5h' as DelayFilterValue,
                            label: isEn ? '> 5h' : 'بیش از ۵ ساعت',
                            count: la.decisionDelayBuckets.gt5hTotal,
                            colorCls: 'text-orange-500',
                          },
                          {
                            filter: 'decision_gt24h' as DelayFilterValue,
                            label: isEn ? '> 1 Day' : 'بیش از ۱ روز',
                            count: la.decisionDelayBuckets.gt24hTotal,
                            colorCls: 'text-rose-500',
                          },
                        ] as const
                      ).map((t) => {
                        const active = delayFilter === t.filter;
                        return (
                          <button
                            key={t.filter}
                            type="button"
                            onClick={() => handleDelayFilterClick(t.filter)}
                            className={`rounded-lg border p-2 text-start transition cursor-pointer ${subSurfaceBg} ${
                              active
                                ? 'ring-2 ring-purple-500 border-purple-500'
                                : 'hover:border-purple-500/50'
                            }`}
                          >
                            <div className={`text-[10px] font-semibold ${textMuted}`}>{t.label}</div>
                            <div className={`text-lg font-bold font-mono tabular-nums ${t.colorCls}`}>
                              {fmt(t.count)}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Bar Chart */}
                    <div className="grid grid-cols-5 gap-1.5 pt-2 items-end h-32">
                      {decisionBars.map((b) => {
                        const heightPct = b.count > 0 ? Math.max(12, Math.round((b.count / maxDecisionBar) * 100)) : 4;
                        return (
                          <button
                            key={b.key}
                            type="button"
                            onClick={() => handleDelayFilterClick(b.filterVal)}
                            className="flex flex-col items-center justify-end h-full gap-1 group cursor-pointer"
                          >
                            <span className={`text-[11px] font-mono font-bold ${textPrimary}`}>
                              {fmt(b.count)}
                            </span>
                            <div
                              className={`w-full rounded-md flex items-end overflow-hidden h-20 p-0.5 ${
                                isLightMode ? 'bg-slate-100' : 'bg-slate-950/70'
                              }`}
                            >
                              <div
                                className={`w-full rounded transition-all duration-500 group-hover:opacity-85 ${b.barCls}`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                            <span className={`text-[9.5px] text-center leading-tight ${textMuted}`}>
                              {b.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Analytical Insights Row 1: Top Problems (Access Tags) + Top Technicians + Categories */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Most Frequent Issues (Access Follow-Up Tags) */}
            <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-sky-500 shrink-0" />
                  <h4 className={`text-xs font-bold ${textPrimary}`}>
                    {isEn
                      ? 'Top Recurring Problems (Access Tags)'
                      : 'بیشترین مشکلات ثبت‌شده (پیگیری دسترسی)'}
                  </h4>
                </div>
                {tagFilter && (
                  <button
                    type="button"
                    onClick={() => setTagFilter('')}
                    className="text-[11px] text-teal-500 hover:underline cursor-pointer"
                  >
                    {isEn ? 'Clear filter' : 'حذف فیلتر'}
                  </button>
                )}
              </div>
              <div className="p-4 space-y-2.5 max-h-72 overflow-y-auto">
                {report.topTags.length === 0 ? (
                  <p className={`text-xs text-center py-6 ${textMuted}`}>
                    {isEn
                      ? 'No Access Follow-Up tags present on this user’s tickets.'
                      : 'هیچ تگ پیگیری دسترسی روی تیکت‌های این کاربر ثبت نشده است.'}
                  </p>
                ) : (
                  report.topTags.map((tg) => {
                    const isSelected = tagFilter.toLowerCase() === tg.tagName.toLowerCase();
                    return (
                      <button
                        key={tg.tagName}
                        type="button"
                        onClick={() =>
                          setTagFilter(isSelected ? '' : tg.tagName)
                        }
                        className={`w-full text-start p-2 rounded-lg border transition cursor-pointer ${
                          isSelected
                            ? isLightMode
                              ? 'bg-sky-50 border-sky-300'
                              : 'bg-sky-950/50 border-sky-500/40'
                            : isLightMode
                            ? 'bg-slate-50/70 border-slate-200/70 hover:bg-slate-100/70'
                            : 'bg-slate-950/50 border-slate-800 hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <span className={`font-bold flex items-center gap-1.5 ${textPrimary}`}>
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: tg.color || '#0ea5e9' }}
                            />
                            <span>{tg.tagName}</span>
                          </span>
                          <span className="font-mono tabular-nums font-bold text-sky-500">
                            {fmt(tg.count)} ({fmt(tg.sharePct, 1)}%)
                          </span>
                        </div>
                        <div
                          className={`h-1.5 w-full rounded-full overflow-hidden ${
                            isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                          }`}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, Math.max(4, tg.sharePct))}%`,
                              backgroundColor: tg.color || '#0ea5e9',
                            }}
                          />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Technicians Handling This User */}
            <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-teal-500 shrink-0" />
                <h4 className={`text-xs font-bold ${textPrimary}`}>
                  {isEn
                    ? 'Technicians Who Handled Tickets'
                    : 'کارشناسانی که تیکت‌های این کاربر را انجام داده‌اند'}
                </h4>
              </div>
              <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
                {report.topTechnicians.length === 0 ? (
                  <p className={`text-xs text-center py-6 ${textMuted}`}>
                    {isEn ? 'No technician data.' : 'داده‌ای برای کارشناسان موجود نیست.'}
                  </p>
                ) : (
                  report.topTechnicians.map((tc) => (
                    <div
                      key={tc.technicianName}
                      className={`p-2 rounded-lg border text-xs ${subSurfaceBg}`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={`font-bold truncate ${textPrimary}`}>
                          {tc.technicianName}
                        </span>
                        <span className="font-mono tabular-nums text-[11px]">
                          <strong className="text-teal-500">{fmt(tc.totalCount)}</strong>{' '}
                          <span className={textMuted}>
                            ({fmt(tc.resolvedCount)} {isEn ? 'res' : 'حل'} · {fmt(tc.sharePct, 1)}%)
                          </span>
                        </span>
                      </div>
                      <div
                        className={`h-1.5 w-full rounded-full overflow-hidden ${
                          isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                        }`}
                      >
                        <div
                          className="h-full rounded-full bg-teal-500"
                          style={{ width: `${Math.min(100, Math.max(4, tc.sharePct))}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Categories + Priorities + Status Breakdown */}
            <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-500 shrink-0" />
                <h4 className={`text-xs font-bold ${textPrimary}`}>
                  {isEn ? 'Categories, Statuses & Priorities' : 'تفکیک موضوعات، وضعیت‌ها و اولویت'}
                </h4>
              </div>
              <div className="p-4 space-y-4 max-h-72 overflow-y-auto text-xs">
                <div>
                  <div className={`text-[11px] font-semibold mb-1.5 ${textMuted}`}>
                    {isEn ? 'Top Categories' : 'پرتکرارترین دسته‌بندی‌ها'}
                  </div>
                  {report.topCategories.length === 0 ? (
                    <div className={`text-[11px] ${textMuted}`}>—</div>
                  ) : (
                    <div className="space-y-1">
                      {report.topCategories.slice(0, 6).map((c) => (
                        <div key={c.category} className="flex items-center justify-between gap-2">
                          <span className={`truncate ${textPrimary}`}>{c.category}</span>
                          <span className="font-mono tabular-nums text-indigo-500 font-semibold shrink-0">
                            {fmt(c.count)} ({fmt(c.sharePct, 1)}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className={`text-[11px] font-semibold mb-1.5 ${textMuted}`}>
                    {isEn ? 'Priority Distribution' : 'توزیع اولویت'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {report.priorityBreakdown.map((p) => (
                      <span
                        key={p.priorityName}
                        className={`px-2 py-0.5 rounded border text-[11px] font-mono ${subSurfaceBg} ${textPrimary}`}
                      >
                        {p.priorityName}: <strong>{fmt(p.count)}</strong>
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className={`text-[11px] font-semibold mb-1.5 ${textMuted}`}>
                    {isEn ? 'Status Breakdown' : 'توزیع وضعیت‌ها'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {report.statusBreakdown.map((st) => (
                      <span
                        key={st.statusName}
                        className={`px-2 py-0.5 rounded border text-[11px] font-mono ${subSurfaceBg} ${textPrimary}`}
                      >
                        {st.statusName}: <strong>{fmt(st.count)}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Monthly Trend & Assigned IT Assets */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Monthly Trend */}
            <div className={`xl:col-span-6 rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-teal-500 shrink-0" />
                  <h4 className={`text-xs font-bold ${textPrimary}`}>
                    {isEn ? 'Monthly Ticket Trend (Submitted vs Resolved)' : 'روند ماهانه ثبت و حل تیکت‌های کاربر'}
                  </h4>
                </div>
                <span className={`text-[11px] font-mono ${textMuted}`}>
                  {fmt(report.monthlyTrend.length)} {isEn ? 'months' : 'ماه'}
                </span>
              </div>
              <div className="p-4 max-h-64 overflow-y-auto space-y-2">
                {report.monthlyTrend.length === 0 ? (
                  <p className={`text-xs text-center py-6 ${textMuted}`}>
                    {isEn ? 'No dated ticket timeline.' : 'روند زمانی در دسترس نیست.'}
                  </p>
                ) : (
                  report.monthlyTrend
                    .slice()
                    .reverse()
                    .map((m) => (
                      <div key={m.monthKey} className="space-y-1 text-[11px]">
                        <div className="flex items-center justify-between font-mono tabular-nums">
                          <span className={`font-bold ${textPrimary}`}>{m.monthKey}</span>
                          <span className={textMuted}>
                            {isEn ? 'Submitted:' : 'ثبت:'}{' '}
                            <strong className={textPrimary}>{fmt(m.submittedCount)}</strong> ·{' '}
                            {isEn ? 'Resolved:' : 'حل:'}{' '}
                            <strong className="text-emerald-500">{fmt(m.resolvedCount)}</strong>
                          </span>
                        </div>
                        <div
                          className={`h-2 w-full rounded-full overflow-hidden flex ${
                            isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                          }`}
                        >
                          <div
                            className="h-full bg-emerald-500"
                            style={{
                              width: `${Math.round((m.resolvedCount / maxMonthlyCount) * 100)}%`,
                            }}
                          />
                          <div
                            className="h-full bg-sky-500/70"
                            style={{
                              width: `${Math.round(
                                (Math.max(0, m.submittedCount - m.resolvedCount) / maxMonthlyCount) * 100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* Assigned IT Assets (PostgreSQL Synced) */}
            <div className={`xl:col-span-6 rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-amber-500 shrink-0" />
                  <h4 className={`text-xs font-bold ${textPrimary}`}>
                    {isEn
                      ? `Assigned IT Assets & Custody (${report.assignedAssets.length})`
                      : `اموال و تجهیزات تحویلی کاربر (${fmt(report.assignedAssets.length)})`}
                  </h4>
                </div>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Assigned IT Assets' : 'اموال تحویلی کاربر'}
                  infoWhatEn="Hardware and CMDB assets linked to this user inside synced ManageEngine ServiceDesk Plus asset custody records."
                  infoWhatFa="تجهیزات و سیستم‌هایی که در بخش اموال (Assets) سرویس‌دسک‌پلاس به نام این کاربر تخصیص داده شده‌اند."
                  infoWhyEn="Correlates frequent hardware/access complaints with the exact workstation, laptop, or serial number assigned to the requester."
                  infoWhyFa="کمک می‌کند مشکلات پرتکرار کاربر را سریعاً با سیستم یا لپ‌تاپ تحویلی وی (شماره اموال و سریال) تطبیق دهید."
                />
              </div>
              <div className="max-h-64 overflow-y-auto overflow-x-auto">
                {report.assignedAssets.length === 0 ? (
                  <p className={`text-xs text-center py-8 px-4 ${textMuted}`}>
                    {isEn
                      ? 'No synced IT assets are currently assigned to this user.'
                      : 'در داده‌های همگام‌شده اموال، تجهیز فعالی به نام این کاربر ثبت نشده است.'}
                  </p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr
                        className={`border-b text-[11px] font-semibold ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-500'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400'
                        }`}
                      >
                        <th className="py-2 px-3 text-start">{isEn ? 'Asset' : 'نام تجهیز'}</th>
                        <th className="py-2 px-3 text-start">{isEn ? 'Tag / Serial' : 'کد اموال / سریال'}</th>
                        <th className="py-2 px-3 text-start">{isEn ? 'Model' : 'مدل / نوع'}</th>
                        <th className="py-2 px-3 text-start">{isEn ? 'State' : 'وضعیت'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                      {report.assignedAssets.map((asset) => (
                        <tr key={asset.id}>
                          <td className={`py-2 px-3 font-semibold ${textPrimary}`}>{asset.name}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            <div>{asset.assetTag || '—'}</div>
                            {asset.serialNumber && (
                              <div className={`text-[10px] ${textMuted}`}>{asset.serialNumber}</div>
                            )}
                          </td>
                          <td className={`py-2 px-3 text-[11px] ${textMuted}`}>
                            {asset.productName || asset.assetType || '—'}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${subSurfaceBg} ${textPrimary}`}
                            >
                              {asset.stateName || '—'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>

          {/* All-Time Tickets Data Grid */}
          <div ref={ticketsSectionRef} className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
            <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-teal-500 shrink-0" />
                <div>
                  <h3 className={`text-sm font-bold ${textPrimary}`}>
                    {isEn
                      ? `All Submitted Tickets (${filteredTickets.length} of ${report.tickets.length})`
                      : `فهرست کامل تیکت‌های ثبت‌شده (${fmt(filteredTickets.length)} از ${fmt(report.tickets.length)})`}
                  </h3>
                  <p className={`text-[11px] ${textMuted}`}>
                    {isEn
                      ? 'Click any ticket #ID or Details button to inspect the complete ManageEngine conversation and replies.'
                      : 'برای مشاهده متن کامل تیکت، پیوست‌ها و سوابق مکالمه، روی شماره تیکت یا دکمه جزئیات کلیک کنید.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 ${
                      isEn ? 'left-2.5' : 'right-2.5'
                    } ${textMuted}`}
                  />
                  <input
                    type="text"
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    placeholder={isEn ? 'Filter tickets...' : 'جستجو در تیکت‌ها...'}
                    className={`py-1.5 rounded-lg text-xs w-48 ${
                      isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'
                    } ${inputCls}`}
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as
                        | 'all'
                        | 'resolved'
                        | 'open'
                        | 'reopened'
                        | 'overdue'
                        | 'unreplied'
                    )
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${inputCls}`}
                >
                  <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
                  <option value="resolved">{isEn ? 'Resolved / Closed' : 'حل‌شده / بسته'}</option>
                  <option value="open">{isEn ? 'Open / Active' : 'باز / در جریان'}</option>
                  <option value="reopened">{isEn ? 'Reopened Tickets' : 'تیکت‌های بازگشایی‌شده'}</option>
                  <option value="overdue">{isEn ? 'Overdue SLA' : 'تاخیر SLA'}</option>
                  <option value="unreplied">{isEn ? 'Unreplied' : 'نیاز به پاسخ'}</option>
                </select>

                <select
                  value={delayFilter}
                  onChange={(e) => setDelayFilter(e.target.value as DelayFilterValue)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${inputCls}`}
                >
                  <option value="all">
                    {isEn ? 'All Approvals & Delays' : 'همه تاییدیه‌ها و زمان‌ها'}
                  </option>
                  <option value="has_approval">
                    {isEn ? 'Has Approval Workflow' : 'دارای فرآیند تاییدیه'}
                  </option>
                  <option value="pending_approval">
                    {isEn ? 'Pending Approval' : 'در انتظار تایید'}
                  </option>
                  <option value="dispatch_gt2h">
                    {isEn ? 'Approval Sent > 2h after arrival' : 'ارسال تاییدیه > ۲ ساعت'}
                  </option>
                  <option value="dispatch_gt4h">
                    {isEn ? 'Approval Sent > 4h after arrival' : 'ارسال تاییدیه > ۴ ساعت'}
                  </option>
                  <option value="dispatch_gt5h">
                    {isEn ? 'Approval Sent > 5h after arrival' : 'ارسال تاییدیه > ۵ ساعت'}
                  </option>
                  <option value="decision_gt2h">
                    {isEn ? 'Approved > 2h after sent' : 'تایید شدن > ۲ ساعت'}
                  </option>
                  <option value="decision_gt4h">
                    {isEn ? 'Approved > 4h after sent' : 'تایید شدن > ۴ ساعت'}
                  </option>
                  <option value="decision_gt5h">
                    {isEn ? 'Approved > 5h after sent' : 'تایید شدن > ۵ ساعت'}
                  </option>
                  <option value="decision_gt24h">
                    {isEn ? 'Approved > 1 Day (24h+)' : 'تایید شدن > ۱ روز (+۲۴h)'}
                  </option>
                </select>

                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest' | 'id_desc')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${inputCls}`}
                >
                  <option value="newest">{isEn ? 'Newest First' : 'جدیدترین ابتدا'}</option>
                  <option value="oldest">{isEn ? 'Oldest First' : 'قدیمی‌ترین ابتدا'}</option>
                  <option value="id_desc">{isEn ? 'Highest #ID' : 'بیشترین شماره تیکت'}</option>
                </select>

                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono ${inputCls}`}
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={0}>{isEn ? 'All' : 'همه'}</option>
                </select>

                {(ticketSearch || statusFilter !== 'all' || delayFilter !== 'all' || tagFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setTicketSearch('');
                      setStatusFilter('all');
                      setDelayFilter('all');
                      setTagFilter('');
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isEn ? 'Reset' : 'پاک‌سازی'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className={`border-b text-[11px] font-semibold uppercase ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-500'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    <th className="py-2.5 px-3 text-start font-mono">#ID</th>
                    <th className="py-2.5 px-3 text-start">{isEn ? 'Subject' : 'عنوان تیکت'}</th>
                    <th className="py-2.5 px-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                    <th className="py-2.5 px-3 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                    <th className="py-2.5 px-3 text-start">
                      {isEn ? 'Access Tags' : 'تگ پیگیری دسترسی'}
                    </th>
                    <th className="py-2.5 px-3 text-start">
                      {isEn ? 'Created Date' : 'تاریخ ثبت شده'}
                    </th>
                    <th className="py-2.5 px-3 text-start">
                      {isEn ? 'First Response' : 'اولین پاسخ'}
                    </th>
                    <th className="py-2.5 px-3 text-start">
                      {isEn ? 'Approval Lifecycle & Delays' : 'تاییدیه و تاخیر مراحل'}
                    </th>
                    <th className="py-2.5 px-3 text-start">
                      {isEn ? 'Resolved Date' : 'تاریخ مرتفع شده'}
                    </th>
                    <th className="py-2.5 px-3 text-end">{isEn ? 'Open' : 'جزئیات'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                  {paginatedTickets.map((tk) => (
                    <tr
                      key={tk.id || tk.displayId}
                      className={`transition ${
                        isLightMode ? 'hover:bg-slate-50/80' : 'hover:bg-slate-800/35'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenTicketById(tk.id || tk.displayId, tk)}
                          className="text-teal-500 hover:underline cursor-pointer"
                        >
                          #{tk.displayId || tk.id}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 min-w-[210px] max-w-[320px]">
                        <div className={`font-semibold leading-snug ${textPrimary}`}>
                          {tk.subject}
                        </div>
                        {tk.category && (
                          <div className={`text-[10px] mt-0.5 ${textMuted}`}>{tk.category}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            tk.isClosed
                              ? isLightMode
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/30'
                              : isLightMode
                              ? 'bg-sky-50 text-sky-700 border border-sky-200'
                              : 'bg-sky-950/60 text-sky-300 border border-sky-500/30'
                          }`}
                        >
                          {tk.isClosed ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{tk.statusName}</span>
                        </span>
                        {tk.isReopened && (
                          <div className="mt-1">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                isLightMode
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-amber-950/50 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                              <span>
                                {isEn ? 'Reopened' : 'بازگشایی مجدد'}
                                {tk.reopenedCount > 1 ? ` ×${fmt(tk.reopenedCount)}` : ''}
                              </span>
                            </span>
                          </div>
                        )}
                        {tk.isOverdue && (
                          <div className="text-[10px] font-bold text-rose-500 mt-0.5">
                            {isEn ? 'Overdue' : 'تاخیر SLA'}
                          </div>
                        )}
                      </td>
                      <td className={`py-2.5 px-3 whitespace-nowrap ${textPrimary}`}>
                        {tk.isUnassigned ? (
                          <span className={textMuted}>
                            {isEn ? 'Unassigned' : 'بدون کارشناس'}
                          </span>
                        ) : (
                          tk.technicianName
                        )}
                      </td>
                      <td className="py-2.5 px-3 min-w-[130px]">
                        {tk.tags.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {tk.tags.map((tg) => (
                              <span
                                key={`${tk.id}-${tg}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-sky-500/30 bg-sky-500/10 text-sky-500"
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{
                                    backgroundColor: report.tagColors[tg] || '#0ea5e9',
                                  }}
                                />
                                {tg}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className={textMuted}>—</span>
                        )}
                      </td>
                      <td className={`py-2.5 px-3 font-mono text-[11px] whitespace-nowrap ${textMuted}`}>
                        {getCreatedText(tk)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                        {tk.firstResponseAt ? (
                          <>
                            <div className={textPrimary}>
                              {formatTicketDate(tk.firstResponseAt, tk.firstResponseDisplay, isEn)}
                            </div>
                            {tk.firstResponseHours !== null && (
                              <div className="text-[10px] text-sky-500 font-semibold">
                                +{formatDurationHours(tk.firstResponseHours)}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className={textMuted}>—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 min-w-[215px]">
                        {!tk.hasApproval && !tk.approvalSentAt && !tk.approvalActedAt ? (
                          <span className={textMuted}>—</span>
                        ) : (
                          <div className="space-y-1 text-[10.5px]">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`px-1.5 py-0.5 rounded font-bold border ${
                                  tk.approvalState === 'approved'
                                    ? isLightMode
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30'
                                    : tk.approvalState === 'rejected'
                                    ? isLightMode
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-rose-950/60 text-rose-300 border-rose-500/30'
                                    : isLightMode
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-amber-950/60 text-amber-300 border-amber-500/30'
                                }`}
                              >
                                {tk.approvalStatusName || tk.approvalState}
                              </span>
                              {tk.approverNames?.length > 0 && (
                                <span className={`truncate max-w-[140px] ${textMuted}`}>
                                  {tk.approverNames.join(', ')}
                                </span>
                              )}
                            </div>

                            {(tk.approvalSentAt || tk.ticketToApprovalSentHours !== null) && (
                              <div className="font-mono flex flex-wrap items-center gap-1">
                                <span className={textMuted}>
                                  {isEn ? 'Sent:' : 'ارسال:'}{' '}
                                  {tk.approvalSentAt
                                    ? formatTicketDate(tk.approvalSentAt, tk.approvalSentDisplay, isEn)
                                    : '—'}
                                </span>
                                {tk.ticketToApprovalSentHours !== null && (
                                  <span
                                    className={`font-bold ${
                                      tk.ticketToApprovalSentHours > 5
                                        ? 'text-rose-500'
                                        : tk.ticketToApprovalSentHours > 4
                                        ? 'text-orange-500'
                                        : tk.ticketToApprovalSentHours > 2
                                        ? 'text-amber-500'
                                        : 'text-emerald-500'
                                    }`}
                                  >
                                    (+{formatDurationHours(tk.ticketToApprovalSentHours)})
                                  </span>
                                )}
                                {tk.firstResponseToApprovalSentHours !== null && (
                                  <span className={`text-[10px] ${textMuted}`}>
                                    · {isEn ? 'After 1st:' : 'از پاسخ:'}{' '}
                                    {formatDurationHours(tk.firstResponseToApprovalSentHours)}
                                  </span>
                                )}
                              </div>
                            )}

                            {(tk.approvalActedAt ||
                              tk.approvalDecisionHours !== null ||
                              tk.isApprovalPendingWaitHours !== null) && (
                              <div className="font-mono flex flex-wrap items-center gap-1">
                                {tk.approvalActedAt ? (
                                  <>
                                    <span className={textMuted}>
                                      {isEn ? 'Decided:' : 'تایید:'}{' '}
                                      {formatTicketDate(
                                        tk.approvalActedAt,
                                        tk.approvalActedDisplay,
                                        isEn
                                      )}
                                    </span>
                                    {tk.approvalDecisionHours !== null && (
                                      <span
                                        className={`font-bold ${
                                          tk.approvalDecisionHours > 24
                                            ? 'text-rose-500'
                                            : tk.approvalDecisionHours > 5
                                            ? 'text-orange-500'
                                            : tk.approvalDecisionHours > 2
                                            ? 'text-amber-500'
                                            : 'text-emerald-500'
                                        }`}
                                      >
                                        (+{formatDurationHours(tk.approvalDecisionHours)})
                                      </span>
                                    )}
                                  </>
                                ) : tk.isApprovalPendingWaitHours !== null ? (
                                  <span className="text-amber-500 font-semibold">
                                    {isEn ? 'Waiting:' : 'در انتظار:'}{' '}
                                    {formatDurationHours(tk.isApprovalPendingWaitHours)}
                                  </span>
                                ) : null}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                        <div className={tk.isClosed ? textPrimary : textMuted}>
                          {getResolvedText(tk)}
                        </div>
                        {tk.resolutionHours !== null && (
                          <div className="text-[10px] text-teal-500 font-semibold">
                            {formatDurationHours(tk.resolutionHours)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-end whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenTicketById(tk.id || tk.displayId, tk)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                              : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          <ExternalLink className="w-3 h-3 text-teal-500" />
                          <span>{isEn ? 'Details' : 'جزئیات'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {paginatedTickets.length === 0 && (
                    <tr>
                      <td colSpan={10} className={`py-8 text-center ${textMuted}`}>
                        {isEn
                          ? 'No tickets match your current filter criteria for this user.'
                          : 'هیچ تیکتی با فیلترهای فعلی برای این کاربر یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            {pageSize > 0 && totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className={textMuted}>
                  {isEn
                    ? `Page ${safePage} of ${totalPages} (${filteredTickets.length} tickets)`
                    : `صفحه ${fmt(safePage)} از ${fmt(totalPages)} (${fmt(filteredTickets.length)} تیکت)`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-40 ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700'
                        : 'bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-40 ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700'
                        : 'bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
