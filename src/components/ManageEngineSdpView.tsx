import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BarChart3,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Filter,
  FolderKanban,
  Headphones,
  Layers,
  Loader2,
  MessageSquare,
  Pause,
  Pin,
  Play,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  createManageEngineSdpTicket,
  fetchManageEngineSdpConnectors,
  fetchManageEngineSdpOverview,
  fetchManageEngineSdpPreferences,
  fetchManageEngineSdpTicketSyncStatus,
  saveManageEngineSdpPreferences,
  startManageEngineSdpTicketSync,
  stopManageEngineSdpTicketSync,
} from '../services/api';
import {
  AccessPolicy,
  ManageEngineSdpFilterState,
  ManageEngineSdpSavedPreset,
  ManageEngineSdpUserPreferences,
  SdpConnectorSummary,
  SdpOverviewPayload,
  SdpRowAlertTimeUnit,
  SdpTechnicianStat,
  SdpTicketItem,
  SdpTicketSyncProgress,
} from '../types';
import { AuthUser } from '../context/AuthContext';
import { isTabAllowed } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';
import { ManageEngineSdpMultiFilterDropdown } from './ManageEngineSdpMultiFilterDropdown';
import { ManageEngineSdpTicketDrawer } from './ManageEngineSdpTicketDrawer';
import { FieldInfoTooltip } from './vpn/FieldInfoTooltip';
import { ReportExportMenuButton } from './common/ReportExportMenuButton';
import { printHtmlViaHiddenFrame } from '../utils/manageEngineAssetsReportExport';
import {
  ALLOWED_SDP_REFRESH_INTERVALS,
  computeClientDateBounds,
  DEFAULT_SDP_FILTERS,
  DEFAULT_SDP_PREFS,
  formatRelativeAge,
  formatSdpDateTime,
  getApprovalVisualMeta,
  getSdpPrefsLocalStorageKey,
  getStatusBadgeClasses,
  sanitizeAlertThresholdUnit,
  sanitizeAlertThresholdValue,
  sanitizeSdpFilterState,
  sanitizeSdpMaxTickets,
  sanitizeSdpPrefs,
} from '../utils/manageEngineSdpShared';
import {
  getManageEngineSdpSessionBucket,
  resolveSdpSessionUserKey,
} from '../utils/manageEngineSdpSessionStore';

interface ManageEngineSdpViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToApiSettings?: () => void;
  onNavigateToReports?: () => void;
  onNavigateToHelpdeskUsers?: () => void;
  onInvestigateAdUser?: (username: string) => void;
}

function hasClientApprovalPeople(a?: SdpTicketItem['approvalStatus']): boolean {
  if (!a) return false;
  return Boolean(
    (a.pendingApprovers && a.pendingApprovers.length > 0) ||
      (a.approvedBy && a.approvedBy.length > 0) ||
      (a.rejectedBy && a.rejectedBy.length > 0) ||
      (a.approvers && a.approvers.length > 0)
  );
}

function mergeOverviewTicketsPreservingEnriched(
  prevOverview: SdpOverviewPayload | null,
  nextOverview: SdpOverviewPayload
): SdpOverviewPayload {
  if (!prevOverview || prevOverview.connector.id !== nextOverview.connector.id) {
    return nextOverview;
  }
  const prevById = new Map<string, SdpTicketItem>();
  for (const row of prevOverview.tickets) {
    if (row?.id) prevById.set(row.id, row);
  }
  let changedAny = false;
  const mergedTickets = nextOverview.tickets.map((nextTk) => {
    const prevTk = prevById.get(nextTk.id);
    if (!prevTk) return nextTk;
    let out = nextTk;
    const prevRespMs = prevTk.lastResponseAtMs || 0;
    const nextRespMs = nextTk.lastResponseAtMs || 0;
    const prevHasResp = Boolean(
      prevRespMs > 0 || prevTk.lastResponseAt || prevTk.lastResponseDisplay
    );
    const nextHasResp = Boolean(
      nextRespMs > 0 || nextTk.lastResponseAt || nextTk.lastResponseDisplay
    );
    if (prevHasResp && (!nextHasResp || (prevRespMs > 0 && prevRespMs > nextRespMs))) {
      out = {
        ...out,
        lastResponseAt: prevTk.lastResponseAt,
        lastResponseAtMs: prevTk.lastResponseAtMs,
        lastResponseDisplay: prevTk.lastResponseDisplay,
        lastResponseSource: prevTk.lastResponseSource,
        hasUnrepliedResponse: false,
      };
      changedAny = true;
    }
    if ((prevTk.hasConversation && !out.hasConversation) || (prevTk.hasNotes && !out.hasNotes)) {
      out = {
        ...out,
        hasConversation: Boolean(out.hasConversation || prevTk.hasConversation),
        hasNotes: Boolean(out.hasNotes || prevTk.hasNotes),
        hasUnrepliedResponse:
          out.hasConversation || prevTk.hasConversation ? false : out.hasUnrepliedResponse,
      };
      changedAny = true;
    }
    const prevApp = prevTk.approvalStatus;
    const nextApp = out.approvalStatus;
    if (prevApp && !nextApp) {
      out = { ...out, approvalStatus: prevApp };
      changedAny = true;
    } else if (
      prevApp &&
      nextApp &&
      (prevApp.state === nextApp.state || !nextApp.state || nextApp.state === 'unknown') &&
      hasClientApprovalPeople(prevApp) &&
      !hasClientApprovalPeople(nextApp)
    ) {
      out = {
        ...out,
        approvalStatus: {
          ...prevApp,
          ...nextApp,
          state: nextApp.state && nextApp.state !== 'unknown' ? nextApp.state : prevApp.state,
          label: nextApp.label || prevApp.label,
          pendingApprovers: prevApp.pendingApprovers,
          approvedBy: prevApp.approvedBy,
          rejectedBy: prevApp.rejectedBy,
          approvers: prevApp.approvers,
          stageName: nextApp.stageName || prevApp.stageName,
          totalCount: nextApp.totalCount ?? prevApp.totalCount,
          approvedCount: nextApp.approvedCount ?? prevApp.approvedCount,
          pendingCount: nextApp.pendingCount ?? prevApp.pendingCount,
          rejectedCount: nextApp.rejectedCount ?? prevApp.rejectedCount,
        },
      };
      changedAny = true;
    }
    return out;
  });
  return changedAny ? { ...nextOverview, tickets: mergedTickets } : nextOverview;
}

function getTicketApprovalActors(
  approvalStatus: SdpTicketItem['approvalStatus'],
  isEn: boolean
): { prefix: string; names: string[]; tone: 'amber' | 'emerald' | 'rose' | 'slate' } | null {
  if (!approvalStatus) return null;
  if (approvalStatus.state === 'pending' && approvalStatus.pendingApprovers?.length) {
    return {
      prefix: isEn ? 'Waiting for:' : 'در انتظار:',
      names: approvalStatus.pendingApprovers,
      tone: 'amber',
    };
  }
  if (approvalStatus.state === 'rejected' && approvalStatus.rejectedBy?.length) {
    return {
      prefix: isEn ? 'Rejected by:' : 'رد شده توسط:',
      names: approvalStatus.rejectedBy,
      tone: 'rose',
    };
  }
  if (approvalStatus.state === 'approved' && approvalStatus.approvedBy?.length) {
    return {
      prefix: isEn ? 'Approved by:' : 'تایید توسط:',
      names: approvalStatus.approvedBy,
      tone: 'emerald',
    };
  }
  if (approvalStatus.approvers?.length) {
    return {
      prefix: isEn ? 'Approver:' : 'تاییدکننده:',
      names: approvalStatus.approvers,
      tone: 'slate',
    };
  }
  return null;
}

function formatApprovalLabelStrict(
  approvalStatus: SdpTicketItem['approvalStatus'],
  isLightMode: boolean,
  isEn: boolean
) {
  if (!approvalStatus) return null;
  const rawLbl = String(approvalStatus.label || '').trim();
  const hasPersian = /[\u0600-\u06FF]/.test(rawLbl);
  const safeLabel = isEn && hasPersian ? undefined : rawLbl || undefined;
  return getApprovalVisualMeta(approvalStatus.state, safeLabel, isLightMode, isEn);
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

export const ManageEngineSdpView: React.FC<ManageEngineSdpViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToApiSettings,
  onNavigateToReports,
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

  const storageKey = useMemo(() => getSdpPrefsLocalStorageKey(currentUser), [currentUser]);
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
      if (cached) return sanitizeSdpPrefs(JSON.parse(cached));
    } catch {}
    return DEFAULT_SDP_PREFS;
  });
  const [prefsHydratedFromDb, setPrefsHydratedFromDb] = useState(() => sessionBucket.hydratedOnce);
  const [prefsSyncState, setPrefsSyncState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveTimerRef = useRef<number | null>(null);

  // Overview Data
  const [overview, setOverview] = useState<SdpOverviewPayload | null>(() => sessionBucket.overview);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncActionBusy, setSyncActionBusy] = useState<'start' | 'stop' | 'full' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;
  const overviewRef = useRef(overview);
  overviewRef.current = overview;
  const loadedOverviewKeyRef = useRef<string | null>(sessionBucket.loadedOverviewKey);
  const lastSyncOverviewPullRef = useRef<{ count: number; atMs: number }>({
    count: 0,
    atMs: 0,
  });

  // UI View States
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
    sessionBucket.overview = overview;
    sessionBucket.loadedOverviewKey = loadedOverviewKeyRef.current;
    sessionBucket.techViewMode = techViewMode;
    sessionBucket.techSectionCollapsed = techSectionCollapsed;
    sessionBucket.currentPage = currentPage;
    sessionBucket.pageSize = pageSize;
  }, [
    sessionBucket,
    connectors,
    serverCanManage,
    prefs,
    overview,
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
            activeFilters: nextPrefs.rememberFilters ? nextPrefs.activeFilters : DEFAULT_SDP_FILTERS,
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
          const dbPrefs = sanitizeSdpPrefs(prefRes.preferences);
          // If rememberFilters is off and there is a default preset, apply default preset
          let resolvedFilters = dbPrefs.rememberFilters
            ? dbPrefs.activeFilters
            : DEFAULT_SDP_FILTERS;
          let resolvedPresetId = dbPrefs.activePresetId;
          if (!dbPrefs.rememberFilters) {
            const defPreset = dbPrefs.savedPresets.find((p) => p.isDefault);
            if (defPreset) {
              resolvedFilters = sanitizeSdpFilterState(defPreset.filters);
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
        setOverview((prev) => mergeOverviewTicketsPreservingEnriched(prev, res.overview));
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

  const loadOverviewRef = useRef(loadOverview);
  loadOverviewRef.current = loadOverview;

  const isBgTicketSyncing = Boolean(overview?.syncProgress?.isSyncing);

  // Live polling while ManageEngine SDP background chunked sync is active
  useEffect(() => {
    if (!activeConnectorId || !isBgTicketSyncing) return;
    let cancelled = false;

    const pollTick = async () => {
      try {
        const res = await fetchManageEngineSdpTicketSyncStatus(activeConnectorId);
        if (cancelled || !res?.syncProgress) return;
        const nextProg = res.syncProgress;

        setOverview((prev) =>
          prev
            ? {
                ...prev,
                syncProgress: nextProg,
                totalAvailableInSdp: Math.max(
                  prev.totalAvailableInSdp,
                  nextProg.totalAvailableInSdp || 0
                ),
              }
            : prev
        );

        const nowMs = Date.now();
        const prevPull = lastSyncOverviewPullRef.current;
        const deltaLoaded = nextProg.loadedCount - prevPull.count;
        const enoughGrowth = deltaLoaded >= 500 || (deltaLoaded >= 100 && nowMs - prevPull.atMs >= 8_000);

        if (!nextProg.isSyncing) {
          lastSyncOverviewPullRef.current = { count: nextProg.loadedCount, atMs: nowMs };
          void loadOverviewRef.current({ force: false, silent: true });
        } else if (enoughGrowth && nowMs - prevPull.atMs >= 4_000) {
          lastSyncOverviewPullRef.current = { count: nextProg.loadedCount, atMs: nowMs };
          void loadOverviewRef.current({ force: false, silent: true });
        }
      } catch {
        // Silently retry on next polling tick
      }
    };

    const intervalId = window.setInterval(() => {
      void pollTick();
    }, 2_500);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [activeConnectorId, isBgTicketSyncing]);

  const handlePauseTicketSync = useCallback(async () => {
    if (!activeConnectorId || syncActionBusy) return;
    setSyncActionBusy('stop');
    try {
      const res = await stopManageEngineSdpTicketSync(activeConnectorId);
      setOverview((prev) => (prev ? { ...prev, syncProgress: res.syncProgress } : prev));
      void loadOverviewRef.current({ force: false, silent: true });
    } catch (err: any) {
      setErrorMsg(
        isEnRef.current
          ? err?.message || 'Failed to pause background ticket sync.'
          : err?.errorFa || err?.message || 'خطا در توقف موقت همگام‌سازی تیکت‌ها.'
      );
    } finally {
      setSyncActionBusy(null);
    }
  }, [activeConnectorId, syncActionBusy]);

  const handleStartTicketSync = useCallback(
    async (fullResync: boolean) => {
      if (!activeConnectorId || syncActionBusy) return;
      setSyncActionBusy(fullResync ? 'full' : 'start');
      setErrorMsg(null);
      try {
        const { dateField, dateRangePreset, dateFrom, dateTo } = prefs.activeFilters;
        const { minDateMs, maxDateMs } =
          dateRangePreset !== 'all'
            ? computeClientDateBounds({ dateRangePreset, dateFrom, dateTo })
            : { minDateMs: null, maxDateMs: null };
        const res = await startManageEngineSdpTicketSync({
          connectorId: activeConnectorId,
          maxTickets: prefs.maxTickets,
          fullResync,
          dateField,
          dateRangePreset,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          clientRangeStartMs: minDateMs,
          clientRangeEndMs: maxDateMs,
        });
        lastSyncOverviewPullRef.current = {
          count: res.syncProgress?.loadedCount || 0,
          atMs: Date.now(),
        };
        setOverview((prev) => (prev ? { ...prev, syncProgress: res.syncProgress } : prev));
        if (!res.syncProgress?.isSyncing) {
          void loadOverviewRef.current({ force: false, silent: true });
        }
      } catch (err: any) {
        setErrorMsg(
          isEnRef.current
            ? err?.message || 'Failed to start background ticket sync.'
            : err?.errorFa || err?.message || 'خطا در آغاز همگام‌سازی پس‌زمینه تیکت‌ها.'
        );
      } finally {
        setSyncActionBusy(null);
      }
    },
    [activeConnectorId, prefs.maxTickets, prefs.activeFilters, syncActionBusy]
  );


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
          tk.approvalStatus?.label || '',
          ...(tk.approvalStatus?.pendingApprovers || []),
          ...(tk.approvalStatus?.approvers || []),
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
      activeFilters: sanitizeSdpFilterState(preset.filters),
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
      activeFilters: DEFAULT_SDP_FILTERS,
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
  const openTicketDrawer = useCallback((ticket: SdpTicketItem) => {
    setSelectedTicketSummary(ticket);
  }, []);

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

  const [sdpExportScope, setSdpExportScope] = useState<'filtered' | 'all'>('filtered');

  const sdpExportTargetTickets = useMemo(() => {
    if (sdpExportScope === 'all' && overview?.tickets) {
      return overview.tickets;
    }
    return filteredTickets;
  }, [sdpExportScope, overview?.tickets, filteredTickets]);

  const buildSdpTicketsHtmlReport = useCallback(
    (tickets: SdpTicketItem[]) => {
      const esc = (v: unknown) =>
        String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      const overdueCount = tickets.filter((t) => t.isOverdue).length;
      const openCount = tickets.filter((t) => !t.isClosed).length;
      const closedCount = tickets.length - openCount;
      const dirAttr = isEn ? 'ltr' : 'rtl';
      const title = isEn
        ? 'ManageEngine ServiceDesk Plus — Tickets Report'
        : 'گزارش تیکت‌های ManageEngine ServiceDesk Plus';
      const generatedAt = new Date().toLocaleString(isEn ? 'en-US' : 'fa-IR');

      const rowsHtml = tickets
        .map(
          (tk, idx) => `<tr>
            <td class="mono">${idx + 1}</td>
            <td class="mono bold">#${esc(tk.displayId)}</td>
            <td>${esc(tk.subject)}</td>
            <td><span class="badge">${esc(tk.status.name)}</span></td>
            <td>${esc(
              tk.approvalStatus
                ? [
                    tk.approvalStatus.label,
                    tk.approvalStatus.pendingApprovers?.length
                      ? `(${isEn ? 'Waiting for' : 'در انتظار'}: ${tk.approvalStatus.pendingApprovers.join(', ')})`
                      : tk.approvalStatus.rejectedBy?.length
                      ? `(${isEn ? 'Rejected by' : 'رد توسط'}: ${tk.approvalStatus.rejectedBy.join(', ')})`
                      : tk.approvalStatus.approvedBy?.length
                      ? `(${isEn ? 'Approved by' : 'تایید توسط'}: ${tk.approvalStatus.approvedBy.join(', ')})`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                : '—'
            )}</td>
            <td>${esc(tk.technician.name || '—')}</td>
            <td>${esc(tk.requester.name || '—')}</td>
            <td>${esc(tk.priority.name || '—')}</td>
            <td>${esc(tk.group.name || '—')}</td>
            <td class="mono">${esc(tk.createdDisplay || tk.createdAt || '—')}</td>
            <td class="mono">${esc(tk.lastResponseDisplay || tk.lastResponseAt || '—')}</td>
            <td class="${tk.isOverdue ? 'danger bold' : ''}">${
              tk.isOverdue ? (isEn ? 'Overdue' : 'تاخیر دارد') : isEn ? 'On Time' : 'عادی'
            }</td>
          </tr>`
        )
        .join('');

      return `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dirAttr}">
<head>
  <meta charset="UTF-8" />
  <title>${esc(title)}</title>
  <style>
    body { font-family: Tahoma, Segoe UI, Arial, sans-serif; margin: 20px; background: #f8fafc; color: #0f172a; font-size: 12px; }
    .header { background: #0f172a; color: #fff; padding: 16px 20px; border-radius: 12px; margin-bottom: 16px; }
    .header h1 { margin: 0 0 6px; font-size: 17px; }
    .meta { font-size: 11px; color: #cbd5e1; }
    .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }
    .kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; }
    .kpi .lbl { font-size: 11px; color: #64748b; }
    .kpi .val { font-size: 18px; font-weight: 700; margin-top: 4px; font-family: monospace; }
    table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 10px; overflow: hidden; border: 1px solid #e2e8f0; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 7px 9px; text-align: start; }
    th { background: #f1f5f9; font-weight: 700; font-size: 11px; color: #334155; }
    .mono { font-family: monospace; white-space: nowrap; }
    .bold { font-weight: 700; }
    .danger { color: #dc2626; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 6px; background: #e2e8f0; font-size: 11px; font-weight: 600; }
    @media print { body { margin: 8px; background: #fff; } .header { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>${esc(title)}</h1>
    <div class="meta">${isEn ? 'Generated' : 'تاریخ تولید'}: ${esc(generatedAt)} · ${
        sdpExportScope === 'all'
          ? isEn
            ? 'Scope: All Loaded Tickets'
            : 'محدوده: همه تیکت‌های بارگذاری‌شده'
          : isEn
            ? 'Scope: Filtered View'
            : 'محدوده: نمای فیلترشده فعلی'
      }</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="lbl">${isEn ? 'Total Tickets' : 'کل تیکت‌ها'}</div><div class="val">${tickets.length.toLocaleString()}</div></div>
    <div class="kpi"><div class="lbl">${isEn ? 'Open / Active' : 'باز / فعال'}</div><div class="val">${openCount.toLocaleString()}</div></div>
    <div class="kpi"><div class="lbl">${isEn ? 'Closed / Resolved' : 'بسته / حل‌شده'}</div><div class="val">${closedCount.toLocaleString()}</div></div>
    <div class="kpi"><div class="lbl">${isEn ? 'Overdue' : 'دارای تاخیر'}</div><div class="val danger">${overdueCount.toLocaleString()}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>${isEn ? 'Ticket ID' : 'شناسه'}</th>
        <th>${isEn ? 'Subject' : 'موضوع'}</th>
        <th>${isEn ? 'Status' : 'وضعیت'}</th>
        <th>${isEn ? 'Approval Status' : 'وضعیت تایید'}</th>
        <th>${isEn ? 'Technician' : 'کارشناس'}</th>
        <th>${isEn ? 'Requester' : 'درخواست‌کننده'}</th>
        <th>${isEn ? 'Priority' : 'اولویت'}</th>
        <th>${isEn ? 'Group' : 'گروه'}</th>
        <th>${isEn ? 'Created' : 'زمان ایجاد'}</th>
        <th>${isEn ? 'Last Response' : 'آخرین پاسخ'}</th>
        <th>${isEn ? 'SLA' : 'تاخیر'}</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;
    },
    [isEn, sdpExportScope]
  );

  // Export CSV (UTF-8 BOM)
  const handleExportCsv = () => {
    const headers = [
      'Ticket ID',
      'Subject',
      'Status',
      'Approval Status',
      'Pending / Approvers',
      'Technician',
      'Requester',
      'Priority',
      'Group',
      'Category',
      'Created Date',
      'Last Response Date',
      'Overdue',
    ];
    const rows = sdpExportTargetTickets.map((tk) => [
      tk.displayId,
      tk.subject,
      tk.status.name,
      tk.approvalStatus?.label || '',
      (
        tk.approvalStatus?.pendingApprovers ||
        tk.approvalStatus?.rejectedBy ||
        tk.approvalStatus?.approvedBy ||
        tk.approvalStatus?.approvers ||
        []
      ).join(' | '),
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
    a.download = `servicedesk-plus-tickets-${sdpExportScope}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHtml = () => {
    if (sdpExportTargetTickets.length === 0) return;
    const html = buildSdpTicketsHtmlReport(sdpExportTargetTickets);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `servicedesk-plus-tickets-${sdpExportScope}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    if (sdpExportTargetTickets.length === 0) return;
    const html = buildSdpTicketsHtmlReport(sdpExportTargetTickets);
    printHtmlViaHiddenFrame(html);
  };

  const handleExportJson = () => {
    if (sdpExportTargetTickets.length === 0) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      scope: sdpExportScope,
      totalTickets: sdpExportTargetTickets.length,
      tickets: sdpExportTargetTickets,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `servicedesk-plus-tickets-${sdpExportScope}-${new Date().toISOString().slice(0, 10)}.json`;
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
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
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

            {onNavigateToReports && (
              <button
                type="button"
                onClick={onNavigateToReports}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  isLightMode
                    ? 'bg-slate-50 border-slate-300 text-slate-700 hover:border-teal-500 hover:text-teal-700'
                    : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-teal-500 hover:text-teal-300'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5 text-teal-500" />
                <span>{isEn ? 'Open Reports Page' : 'صفحه گزارشات'}</span>
              </button>
            )}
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

            {/* Fetch Window Size */}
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

            {/* Header Date Range Selector */}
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

            {/* Auto-Refresh Interval */}
            <select
              value={prefs.refreshIntervalSec}
              onChange={(e) => {
                const rawVal = Number(e.target.value);
                const nextSec = ALLOWED_SDP_REFRESH_INTERVALS.has(rawVal)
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
              onClick={() => void loadOverview({ force: true, silent: Boolean(overview) })}
              disabled={!activeConnectorId || loading || refreshing}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loading || refreshing ? 'animate-spin text-teal-500' : ''
                }`}
              />
              <span>{isEn ? 'Refresh' : 'تازه‌سازی'}</span>
            </button>

            {/* Unified Report Export Menu (Rule #24) */}
            {overview && (overview.tickets?.length || 0) > 0 && (
              <ReportExportMenuButton
                label={isEn ? 'Export' : 'خروجی'}
                menuTitle={isEn ? 'Select Export Format' : 'انتخاب نوع خروجی گزارش'}
                statusBadge={`${sdpExportTargetTickets.length.toLocaleString()} ${isEn ? 'tickets' : 'تیکت'}`}
                isLightMode={isLightMode}
                isRtl={!isEn}
                disabled={sdpExportTargetTickets.length === 0}
                scopeLabel={isEn ? 'Export Scope' : 'محدوده خروجی'}
                scopeOptions={[
                  {
                    id: 'filtered',
                    label: isEn ? 'Filtered' : 'فیلترشده',
                    count: filteredTickets.length,
                  },
                  {
                    id: 'all',
                    label: isEn ? 'All Tickets' : 'همه تیکت‌ها',
                    count: overview.tickets?.length || filteredTickets.length,
                  },
                ]}
                activeScopeId={sdpExportScope}
                onScopeChange={(id) => setSdpExportScope(id === 'all' ? 'all' : 'filtered')}
                options={[
                  {
                    id: 'html',
                    label: isEn ? 'Interactive HTML Report' : 'گزارش تعاملی HTML',
                    description: isEn
                      ? 'Standalone formatted report with KPI summary & tickets table'
                      : 'فایل گزارش مستقل همراه با خلاصه آماری و جدول تیکت‌ها',
                    icon: <FileCode2 className="w-4 h-4" />,
                    tone: 'sky',
                    badge: 'HTML',
                    onSelect: handleExportHtml,
                  },
                  {
                    id: 'csv',
                    label: isEn ? 'Excel / CSV Spreadsheet' : 'فایل اکسل / CSV',
                    description: isEn
                      ? 'UTF-8 spreadsheet ready for Microsoft Excel'
                      : 'فایل استاندارد اکسل (UTF-8) برای تحلیل و بایگانی',
                    icon: <FileSpreadsheet className="w-4 h-4" />,
                    tone: 'emerald',
                    badge: 'CSV',
                    onSelect: handleExportCsv,
                  },
                  {
                    id: 'pdf',
                    label: isEn ? 'Print / Save as PDF' : 'چاپ / ذخیره PDF',
                    description: isEn
                      ? 'Clean print layout via hidden print frame'
                      : 'صفحه‌بندی تمیز و استاندارد آماده چاپ یا ذخیره PDF',
                    icon: <Printer className="w-4 h-4" />,
                    tone: 'violet',
                    badge: 'PDF',
                    onSelect: handlePrintPdf,
                  },
                  {
                    id: 'json',
                    label: isEn ? 'Tickets JSON' : 'داده کامل JSON',
                    description: isEn
                      ? 'Complete structured JSON payload of selected tickets'
                      : 'خروجی ساختاریافته JSON شامل جزئیات کامل تیکت‌ها',
                    icon: <FileJson className="w-4 h-4" />,
                    tone: 'amber',
                    badge: 'JSON',
                    onSelect: handleExportJson,
                  },
                ]}
              />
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
          {/* Progressive Rate-Limited Background Ticket Sync Status Banner */}
          {(() => {
            const sp: SdpTicketSyncProgress | undefined = overview.syncProgress;
            if (!sp) return null;
            const isDeepDepth = prefs.maxTickets === -1 || prefs.maxTickets > 1500;
            const shouldShowBanner =
              sp.isSyncing ||
              sp.status === 'cooldown' ||
              sp.status === 'paused' ||
              sp.status === 'partial' ||
              sp.status === 'error' ||
              isDeepDepth;
            if (!shouldShowBanner) return null;

            const denominator =
              sp.targetCount > 0
                ? sp.totalAvailableInSdp > 0
                  ? Math.min(sp.targetCount, sp.totalAvailableInSdp)
                  : sp.targetCount
                : sp.totalAvailableInSdp > 0
                ? sp.totalAvailableInSdp
                : sp.loadedCount;
            const pct =
              denominator > 0
                ? Math.min(100, Math.max(sp.isSyncing ? 2 : 0, Math.round((sp.loadedCount / denominator) * 100)))
                : sp.status === 'completed'
                ? 100
                : 0;

            const isCooldown = sp.status === 'cooldown' || (sp.cooldownRemainingSec ?? 0) > 0;
            const formatEta = (sec: number | null) => {
              if (!sec || sec <= 0) return null;
              const mins = Math.floor(sec / 60);
              const remSec = sec % 60;
              if (mins >= 60) {
                const hrs = Math.floor(mins / 60);
                const remMin = mins % 60;
                return isEn ? `~${hrs}h ${remMin}m left` : `حدود ${hrs} ساعت و ${remMin} دقیقه باقیمانده`;
              }
              if (mins > 0) {
                return isEn ? `~${mins}m ${remSec}s left` : `حدود ${mins} دقیقه و ${remSec} ثانیه باقیمانده`;
              }
              return isEn ? `~${remSec}s left` : `حدود ${remSec} ثانیه باقیمانده`;
            };
            const etaLabel = formatEta(sp.etaSeconds);

            const bannerTone = isCooldown
              ? isLightMode
                ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
              : sp.status === 'error'
              ? isLightMode
                ? 'bg-rose-50/90 border-rose-300 text-rose-950'
                : 'bg-rose-950/35 border-rose-500/40 text-rose-100'
              : sp.isSyncing
              ? isLightMode
                ? 'bg-teal-50/85 border-teal-300 text-slate-900'
                : 'bg-teal-950/30 border-teal-500/35 text-slate-100'
              : sp.status === 'paused' || sp.status === 'partial'
              ? isLightMode
                ? 'bg-sky-50/90 border-sky-300 text-slate-900'
                : 'bg-sky-950/30 border-sky-500/35 text-slate-100'
              : isLightMode
              ? 'bg-emerald-50/75 border-emerald-200 text-slate-900'
              : 'bg-slate-900/90 border-emerald-500/30 text-slate-100';

            const statusTitle = isCooldown
              ? isEn
                ? `Rate-Limit Cooldown — Auto-resuming in ${sp.cooldownRemainingSec}s`
                : `وقفه محافظتی محدودیت درخواست — ادامه خودکار تا ${sp.cooldownRemainingSec} ثانیه دیگر`
              : sp.isSyncing
              ? isEn
                ? 'Progressive Chunked Ticket Sync Active'
                : 'در حال دریافت تدریجی و کنترل‌شده تیکت‌ها در پس‌زمینه'
              : sp.status === 'paused' || sp.status === 'partial'
              ? isEn
                ? 'Ticket Sync Paused (Saved Progress Preserved)'
                : 'دریافت تدریجی متوقف شده (پیشرفت در دیتابیس ذخیره شد)'
              : sp.status === 'error'
              ? isEn
                ? 'Background Ticket Sync Interrupted'
                : 'همگام‌سازی پس‌زمینه با وقفه مواجه شد'
              : isEn
              ? 'Deep Ticket Cache Synced'
              : 'کش کامل تیکت‌ها در پایگاه‌داده آماده است';

            const sourceLabel =
              sp.dataSource === 'database_cache'
                ? isEn
                  ? 'DB Cache'
                  : 'کش پایگاه‌داده'
                : sp.dataSource === 'incremental_sync'
                ? isEn
                  ? 'Streaming + DB'
                  : 'دریافت تدریجی + DB'
                : isEn
                ? 'Live API'
                : 'API زنده';

            return (
              <div className={`rounded-xl border px-4 py-3 space-y-2.5 ${bannerTone}`}>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                  <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    <div className="shrink-0 mt-0.5 sm:mt-0">
                      {isCooldown ? (
                        <Clock className="w-4 h-4 text-amber-500 animate-pulse" />
                      ) : sp.isSyncing ? (
                        <Loader2 className="w-4 h-4 text-teal-500 animate-spin" />
                      ) : sp.status === 'error' ? (
                        <AlertTriangle className="w-4 h-4 text-rose-500" />
                      ) : sp.status === 'paused' || sp.status === 'partial' ? (
                        <Pause className="w-4 h-4 text-sky-500" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                        <span>{statusTitle}</span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={
                            isEn
                              ? 'Rate-Limited Chunked Ticket Sync'
                              : 'معماری دریافت تدریجی و محدودسازی نرخ درخواست (Rate-Limit Aware)'
                          }
                          infoWhatEn="A background pagination engine that fetches 10,000+ or all ManageEngine ServiceDesk Plus tickets in smooth, rate-controlled batches and persists them in PostgreSQL."
                          infoWhatFa="موتور دریافت صفحه‌به‌صفحه در پس‌زمینه که بیش از ۱۰٬۰۰۰ یا کل تیکت‌های ManageEngine ServiceDesk Plus را در بسته‌های کنترل‌شده دریافت و در پایگاه‌داده PostgreSQL ذخیره می‌کند."
                          infoWhyEn="ManageEngine SDP caps API bursts (~180 requests/min). Smooth pacing (≤150 req/min), adaptive 200/100 page sizing, and automatic HTTP 429 cooldown prevent rate-limit lockouts and UI timeouts."
                          infoWhyFa="سرور ManageEngine SDP حدود ۱۸۰ درخواست در دقیقه محدودیت دارد. کنترل نرم سرعت (حداکثر ۱۵۰ درخواست در دقیقه)، تنظیم خودکار سایز صفحه (۲۰۰ یا ۱۰۰ تیکت) و وقفه خودکار در خطای 429 مانع خطای بودجه یا بلاک شدن پنل می‌شود."
                          infoExampleEn="Select 20,000, 100,000, or All Tickets: the initial batch displays within seconds while the remaining history streams safely across minute windows."
                          infoExampleFa="با انتخاب ۲۰٬۰۰۰، ۱۰۰٬۰۰۰ یا همه تیکت‌ها، دسته اول بلافاصله نمایش داده شده و مابقی صفحات بدون وقفه در بازه‌های دقیقه‌ای بعدی تکمیل می‌شوند."
                        />
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono ${
                            isLightMode
                              ? 'bg-white/80 border border-slate-300 text-slate-700'
                              : 'bg-slate-900/80 border border-slate-700 text-slate-300'
                          }`}
                        >
                          <Database className="w-3 h-3 text-teal-500" />
                          {sourceLabel}
                        </span>
                      </div>
                      <div className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                        <span>
                          {sp.loadedCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                          {denominator > 0
                            ? ` / ${denominator.toLocaleString(isEn ? 'en-US' : 'fa-IR')} (${pct}%)`
                            : ''}
                        </span>
                        <span>
                          {isEn
                            ? `Page ${sp.currentPage} · ${sp.effectivePageSize} rows/req`
                            : `صفحه ${sp.currentPage.toLocaleString('fa-IR')} · ${sp.effectivePageSize.toLocaleString('fa-IR')} تیکت/درخواست`}
                        </span>
                        <span>
                          {isEn
                            ? `Rate ${sp.requestsLastMinute}/${sp.rateLimitPerMin} req/min`
                            : `سرعت ${sp.requestsLastMinute.toLocaleString('fa-IR')}/${sp.rateLimitPerMin.toLocaleString('fa-IR')} req/min`}
                        </span>
                        {etaLabel && <span>{etaLabel}</span>}
                      </div>
                      {sp.lastError && sp.status === 'error' && (
                        <div className="mt-1 text-[11px] text-rose-500 break-words">
                          {sp.lastError}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {sp.isSyncing ? (
                      <button
                        type="button"
                        onClick={() => void handlePauseTicketSync()}
                        disabled={syncActionBusy !== null}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {syncActionBusy === 'stop' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Pause className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        <span>{isEn ? 'Pause Sync' : 'توقف موقت'}</span>
                      </button>
                    ) : (sp.status === 'paused' || sp.status === 'partial' || sp.status === 'error') ? (
                      <button
                        type="button"
                        onClick={() => void handleStartTicketSync(false)}
                        disabled={syncActionBusy !== null}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {syncActionBusy === 'start' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>{isEn ? 'Resume Sync' : 'ادامه همگام‌سازی'}</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => void handleStartTicketSync(true)}
                      disabled={syncActionBusy !== null}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {syncActionBusy === 'full' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-500" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5 text-teal-500" />
                      )}
                      <span>{isEn ? 'Full Re-sync' : 'دریافت کامل مجدد'}</span>
                    </button>
                  </div>
                </div>

                {/* Progress Track */}
                <div
                  className={`h-2 w-full rounded-full overflow-hidden ${
                    isLightMode ? 'bg-slate-200/90' : 'bg-slate-800'
                  }`}
                >
                  <div
                    className={`h-full transition-all duration-500 ${
                      isCooldown
                        ? 'bg-amber-500'
                        : sp.status === 'error'
                        ? 'bg-rose-500'
                        : sp.status === 'paused' || sp.status === 'partial'
                        ? 'bg-sky-500'
                        : sp.status === 'completed'
                        ? 'bg-emerald-500'
                        : 'bg-teal-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}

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

              <ManageEngineSdpMultiFilterDropdown
                label={isEn ? 'Status' : 'وضعیت'}
                selectedValues={prefs.activeFilters.statuses}
                options={statusFilterOptions}
                onChange={(next) => updateFilters({ statuses: next })}
                isLightMode={isLightMode}
                isEn={isEn}
              />

              <ManageEngineSdpMultiFilterDropdown
                label={isEn ? 'Technician' : 'کارشناس'}
                selectedValues={prefs.activeFilters.technicians}
                options={techFilterOptions}
                onChange={(next) => updateFilters({ technicians: next })}
                isLightMode={isLightMode}
                isEn={isEn}
                searchable
              />

              <ManageEngineSdpMultiFilterDropdown
                label={isEn ? 'Priority' : 'اولویت'}
                selectedValues={prefs.activeFilters.priorities}
                options={priorityFilterOptions}
                onChange={(next) => updateFilters({ priorities: next })}
                isLightMode={isLightMode}
                isEn={isEn}
              />

              {groupFilterOptions.length > 0 && (
                <ManageEngineSdpMultiFilterDropdown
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
                      <th className="py-2.5 px-3 text-start min-w-[175px]">
                        {isEn ? 'Approval Status' : 'وضعیت تایید'}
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

                            <td className="py-3 px-3 align-top max-w-[230px]">
                              {(() => {
                                const approvalMeta = formatApprovalLabelStrict(
                                  tk.approvalStatus,
                                  isLightMode,
                                  isEn
                                );
                                if (!approvalMeta || !tk.approvalStatus) {
                                  return (
                                    <span className={`text-[11px] ${textMuted}`}>—</span>
                                  );
                                }
                                const actors = getTicketApprovalActors(tk.approvalStatus, isEn);
                                const actorNamesText = actors ? actors.names.join(isEn ? ', ' : '، ') : '';
                                const actorToneCls =
                                  actors?.tone === 'amber'
                                    ? isLightMode
                                      ? 'text-amber-700'
                                      : 'text-amber-300'
                                    : actors?.tone === 'rose'
                                    ? isLightMode
                                      ? 'text-rose-700'
                                      : 'text-rose-300'
                                    : actors?.tone === 'emerald'
                                    ? isLightMode
                                      ? 'text-emerald-700'
                                      : 'text-emerald-300'
                                    : textMuted;
                                return (
                                  <div className="space-y-1">
                                    <span
                                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${approvalMeta.pillCls}`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${approvalMeta.dotColor}`}
                                      />
                                      <span className="truncate max-w-[165px]">{approvalMeta.label}</span>
                                    </span>
                                    {actors && actorNamesText ? (
                                      <div
                                        title={`${actors.prefix} ${actorNamesText}${
                                          tk.approvalStatus.stageName
                                            ? ` (${tk.approvalStatus.stageName})`
                                            : ''
                                        }`}
                                        className={`text-[10px] leading-snug line-clamp-2 font-medium ${actorToneCls}`}
                                      >
                                        <span>{actors.prefix} </span>
                                        <span>{actorNamesText}</span>
                                      </div>
                                    ) : tk.approvalStatus.state === 'pending' ? (
                                      <div className={`text-[10px] leading-snug ${textMuted}`}>
                                        {isEn
                                          ? 'Open ticket to load approver'
                                          : 'برای مشاهده تاییدکننده باز کنید'}
                                      </div>
                                    ) : null}
                                  </div>
                                );
                              })()}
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
                                {formatSdpDateTime(tk.createdAt, tk.createdDisplay, isEn)}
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
                                    {formatSdpDateTime(tk.lastResponseAt, tk.lastResponseDisplay, isEn)}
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
        </>
      )}

      {/* Shared Ticket Detail & Response Slide-Over Drawer */}
      <ManageEngineSdpTicketDrawer
        ticket={selectedTicketSummary}
        activeConnectorId={activeConnectorId}
        connectorBaseUrl={
          connectors.find((c) => c.id === activeConnectorId)?.baseUrl ||
          overview?.connector?.baseUrl
        }
        overview={overview}
        effectiveCanManage={effectiveCanManage}
        isLightMode={isLightMode}
        isEn={isEn}
        onClose={() => setSelectedTicketSummary(null)}
        onTicketUpdated={(updatedTicket) => {
          setOverview((prev) =>
            prev
              ? {
                  ...prev,
                  tickets: prev.tickets.map((row) =>
                    row.id === updatedTicket.id ? updatedTicket : row
                  ),
                }
              : prev
          );
        }}
        onRefreshOverview={() => loadOverview({ force: true, silent: true })}
        onNavigateToHelpdeskUsers={onNavigateToHelpdeskUsers}
        onInvestigateAdUser={onInvestigateAdUser}
      />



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
