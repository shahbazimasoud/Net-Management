import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  FolderKanban,
  Headphones,
  Layers,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  UserSearch,
} from 'lucide-react';
import {
  fetchManageEngineSdpConnectors,
  fetchManageEngineSdpDepartmentInvolvement,
  fetchManageEngineSdpOverview,
  fetchManageEngineSdpPreferences,
  fetchManageEngineSdpReportDateFacets,
  fetchManageEngineSdpRequesterDirectory,
  fetchManageEngineSdpTechnicianDirectory,
  fetchManageEngineSdpTicketsReport,
  saveManageEngineSdpPreferences,
} from '../services/api';
import {
  AccessPolicy,
  ManageEngineSdpDateRangePreset,
  ManageEngineSdpUserPreferences,
  SdpConnectorSummary,
  SdpDepartmentInvolvementReportPayload,
  SdpNamedOption,
  SdpOverviewPayload,
  SdpReportDateFacetsPayload,
  SdpReportDraftConfig,
  SdpTechnicianDirectoryEntry,
  SdpTicketItem,
  SdpTicketsReportPayload,
  SdpUserDirectoryEntry,
  SdpUserTicketRow,
} from '../types';
import { AuthUser } from '../context/AuthContext';
import { isTabAllowed } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';
import { ManageEngineSdpReportTab } from './ManageEngineSdpReportTab';
import { ManageEngineSdpDepartmentInvolvementTab } from './ManageEngineSdpDepartmentInvolvementTab';
import { ManageEngineSdpUserHistoryTab } from './ManageEngineSdpUserHistoryTab';
import { SdpMultiFilterOption } from './ManageEngineSdpMultiFilterDropdown';
import { ManageEngineSdpTicketDrawer } from './ManageEngineSdpTicketDrawer';
import {
  buildFallbackSdpTicketItem,
  computeClientDateBounds,
  createDefaultReportDraftConfig,
  DEFAULT_SDP_FILTERS,
  DEFAULT_SDP_PREFS,
  getSdpPrefsLocalStorageKey,
  sanitizeSdpPrefs,
} from '../utils/manageEngineSdpShared';
import {
  getManageEngineSdpSessionBucket,
  resolveSdpSessionUserKey,
  SdpReportsTab,
} from '../utils/manageEngineSdpSessionStore';

interface ManageEngineSdpReportsViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToApiSettings?: () => void;
  onNavigateToTicketing?: () => void;
  onNavigateToHelpdeskUsers?: () => void;
  onInvestigateAdUser?: (username: string) => void;
}

export const ManageEngineSdpReportsView: React.FC<ManageEngineSdpReportsViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToApiSettings,
  onNavigateToTicketing,
  onNavigateToHelpdeskUsers,
  onInvestigateAdUser,
}) => {
  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const isDomAdmin = isUserDomainAdmin(currentUser);
  const canAccessView =
    isSuper ||
    isDomAdmin ||
    isTabAllowed('manageengine-sdp-reports', effectivePolicy || undefined, currentUser);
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
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 focus:border-teal-500 outline-none'
    : 'bg-slate-950 border border-slate-700 text-slate-100 focus:border-teal-500 outline-none';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  // Connector & Preferences State (shared via sessionBucket with Ticketing view)
  const [connectors, setConnectors] = useState<SdpConnectorSummary[]>(() => sessionBucket.connectors);
  const [connectorsLoading, setConnectorsLoading] = useState(() => !sessionBucket.hydratedOnce);
  const [serverCanManage, setServerCanManage] = useState(() => sessionBucket.serverCanManage);

  const [prefs, setPrefs] = useState<ManageEngineSdpUserPreferences>(() => {
    if (sessionBucket.prefs) return sessionBucket.prefs;
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) return sanitizeSdpPrefs(JSON.parse(cached));
    } catch {}
    return DEFAULT_SDP_PREFS;
  });
  const [prefsHydratedFromDb, setPrefsHydratedFromDb] = useState(() => sessionBucket.hydratedOnce);
  const saveTimerRef = useRef<number | null>(null);

  // Overview facets state (used for filter dropdown options & drawer triage dropdowns)
  const [overview, setOverview] = useState<SdpOverviewPayload | null>(() => sessionBucket.overview);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;
  const overviewRef = useRef(overview);
  overviewRef.current = overview;
  const loadedOverviewKeyRef = useRef<string | null>(sessionBucket.loadedOverviewKey);

  // Reports Sub-Navigation (Report | Dept Involvement | User Ticket History)
  const [reportsTab, setReportsTab] = useState<SdpReportsTab>(() => sessionBucket.reportsTab);
  const [userHistoryJumpReq, setUserHistoryJumpReq] = useState<{
    query: string;
    nonce: number;
  } | null>(null);

  // Report Tab State
  const [reportData, setReportData] = useState<SdpTicketsReportPayload | null>(
    () => sessionBucket.reportData
  );
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportDraftConfig, setReportDraftConfig] = useState<SdpReportDraftConfig>(() =>
    sessionBucket.reportDraftConfig ??
    createDefaultReportDraftConfig(
      prefs.activeFilters,
      prefs.maxTickets,
      sessionBucket.ictHeadcountOverride
    )
  );
  const [loadedReportKey, setLoadedReportKey] = useState<string | null>(
    () => sessionBucket.loadedReportKey
  );
  const [reportDateFacets, setReportDateFacets] = useState<SdpReportDateFacetsPayload | null>(
    () => sessionBucket.reportDateFacets
  );
  const [loadedDateFacetsKey, setLoadedDateFacetsKey] = useState<string | null>(
    () => sessionBucket.loadedDateFacetsKey
  );
  const [dateFacetsLoading, setDateFacetsLoading] = useState(false);
  const [dateFacetsError, setDateFacetsError] = useState<string | null>(null);
  const dateFacetsRequestSeqRef = useRef(0);
  const [requesterDirectory, setRequesterDirectory] = useState<SdpUserDirectoryEntry[]>([]);
  const [requesterDirLoading, setRequesterDirLoading] = useState(false);
  const [technicianDirectory, setTechnicianDirectory] = useState<SdpTechnicianDirectoryEntry[]>([]);
  const [technicianDirLoading, setTechnicianDirLoading] = useState(false);
  const reportRequestSeqRef = useRef(0);

  // Department Involvement & Top Requesters Tab State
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

  // Selected ticket for drawer inspection
  const [selectedTicketSummary, setSelectedTicketSummary] = useState<SdpTicketItem | null>(null);

  const effectiveCanManage = canManageTickets || serverCanManage;

  // Sync key state back into sessionBucket so navigating between Reports & Ticketing preserves everything
  useEffect(() => {
    sessionBucket.connectors = connectors;
    sessionBucket.serverCanManage = serverCanManage;
    sessionBucket.prefs = prefs;
    sessionBucket.reportsTab = reportsTab;
    sessionBucket.overview = overview;
    sessionBucket.loadedOverviewKey = loadedOverviewKeyRef.current;
    sessionBucket.reportData = reportData;
    sessionBucket.reportDraftConfig = reportDraftConfig;
    sessionBucket.loadedReportKey = loadedReportKey;
    sessionBucket.reportDateFacets = reportDateFacets;
    sessionBucket.loadedDateFacetsKey = loadedDateFacetsKey;
    sessionBucket.ictHeadcountOverride = reportDraftConfig.ictHeadcountOverride;
    sessionBucket.deptInvData = deptInvData;
    sessionBucket.loadedDeptInvKey = loadedDeptInvKeyRef.current;
    sessionBucket.deptInvDateRangePreset = deptInvDateRangePreset;
    sessionBucket.deptInvDateField = deptInvDateField;
    sessionBucket.deptInvDateFrom = deptInvDateFrom;
    sessionBucket.deptInvDateTo = deptInvDateTo;
  }, [
    sessionBucket,
    connectors,
    serverCanManage,
    prefs,
    reportsTab,
    overview,
    reportData,
    reportDraftConfig,
    loadedReportKey,
    reportDateFacets,
    loadedDateFacetsKey,
    deptInvData,
    deptInvDateRangePreset,
    deptInvDateField,
    deptInvDateFrom,
    deptInvDateTo,
  ]);

  const schedulePrefsSave = useCallback(
    (nextPrefs: ManageEngineSdpUserPreferences) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(nextPrefs));
      } catch {}

      if (!prefsHydratedFromDb) return;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const payloadToSave: ManageEngineSdpUserPreferences = {
            ...nextPrefs,
            activeFilters: nextPrefs.rememberFilters ? nextPrefs.activeFilters : DEFAULT_SDP_FILTERS,
          };
          await saveManageEngineSdpPreferences(payloadToSave);
        } catch {
          // Non-fatal preference persistence failure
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

  // Initial Load: Connectors + PostgreSQL Saved Preferences (skipped if already hydrated by Ticketing view)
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
          const finalPrefs: ManageEngineSdpUserPreferences = {
            ...dbPrefs,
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

  // Background fetch of overview metadata/facets when Reports is opened directly without visiting Ticketing first
  const loadOverviewFacets = useCallback(
    async (force?: boolean) => {
      if (!activeConnectorId) return;
      const { dateField, dateRangePreset, dateFrom, dateTo } = prefs.activeFilters;
      const targetKey = `${activeConnectorId}::${prefs.maxTickets}::${dateField}::${dateRangePreset}::${dateFrom || ''}::${dateTo || ''}`;
      if (!force && overviewRef.current && loadedOverviewKeyRef.current === targetKey) {
        return;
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
          force: Boolean(force),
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
        if (!overviewRef.current) {
          setErrorMsg(
            isEnRef.current
              ? err?.message || 'Failed to fetch connector metadata from ManageEngine ServiceDesk Plus.'
              : err?.errorFa ||
                  err?.message ||
                  'خطا در دریافت اطلاعات پایه از ManageEngine ServiceDesk Plus.'
          );
        }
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
      void loadOverviewFacets(false);
    }
  }, [connectorsLoading, activeConnectorId, loadOverviewFacets]);

  // Lazy-fetch Requester directory once per connector when viewing Report tab
  useEffect(() => {
    if (reportsTab !== 'report' || connectorsLoading || !activeConnectorId) return;
    const cached = sessionBucket.requesterDirectoryByConnector[activeConnectorId];
    if (cached && cached.length > 0) {
      setRequesterDirectory(cached);
      return;
    }
    setRequesterDirectory([]);
    let cancelled = false;
    setRequesterDirLoading(true);
    fetchManageEngineSdpRequesterDirectory({ connectorId: activeConnectorId })
      .then((res) => {
        if (cancelled) return;
        const users = Array.isArray(res.users) ? res.users : [];
        sessionBucket.requesterDirectoryByConnector[activeConnectorId] = users;
        setRequesterDirectory(users);
      })
      .catch(() => {
        // Non-fatal: overview.tickets requesters still remain available
      })
      .finally(() => {
        if (!cancelled) setRequesterDirLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reportsTab, connectorsLoading, activeConnectorId, sessionBucket]);

  // Fetch FULL Technician Directory (all SDP technicians across pages & cached records) when viewing Report tab
  const loadTechnicianDirectory = useCallback(
    async (forceRefresh = false) => {
      if (!activeConnectorId) return;
      if (!forceRefresh) {
        const cached = sessionBucket.technicianDirectoryByConnector[activeConnectorId];
        if (cached && cached.length > 0) {
          setTechnicianDirectory(cached);
          return;
        }
      }
      setTechnicianDirLoading(true);
      try {
        const res = await fetchManageEngineSdpTechnicianDirectory({
          connectorId: activeConnectorId,
          forceRefresh,
        });
        const list = Array.isArray(res.technicians) ? res.technicians : [];
        sessionBucket.technicianDirectoryByConnector[activeConnectorId] = list;
        setTechnicianDirectory(list);
      } catch {
        // Non-fatal: overview.facets.technicians & reportData.technicianMetrics remain available
      } finally {
        setTechnicianDirLoading(false);
      }
    },
    [activeConnectorId, sessionBucket]
  );

  useEffect(() => {
    if (reportsTab !== 'report' || connectorsLoading || !activeConnectorId) return;
    void loadTechnicianDirectory(false);
  }, [reportsTab, connectorsLoading, activeConnectorId, loadTechnicianDirectory]);

  const reportQueryKey = useMemo(() => {
    const f = reportDraftConfig;
    return JSON.stringify([
      activeConnectorId,
      f.dateField,
      f.dateRangePreset,
      f.dateFrom,
      f.dateTo,
      f.technicians,
      f.requesters,
      f.statuses,
      f.priorities,
      f.groups,
      f.search,
      f.hideClosed,
      f.overdueOnly,
      f.unassignedOnly,
      f.unansweredOnly,
      f.dateRangePreset !== 'all' ? 'bounded' : f.maxScanTickets,
      f.ictHeadcountOverride,
      prefs.surveyQueryReportId || '',
    ]);
  }, [activeConnectorId, reportDraftConfig, prefs.surveyQueryReportId]);

  const currentDateWindowKey = useMemo(
    () =>
      JSON.stringify([
        activeConnectorId,
        reportDraftConfig.dateField,
        reportDraftConfig.dateRangePreset,
        reportDraftConfig.dateFrom,
        reportDraftConfig.dateTo,
        reportDraftConfig.dateRangePreset !== 'all'
          ? 'bounded'
          : reportDraftConfig.maxScanTickets,
      ]),
    [
      activeConnectorId,
      reportDraftConfig.dateField,
      reportDraftConfig.dateRangePreset,
      reportDraftConfig.dateFrom,
      reportDraftConfig.dateTo,
      reportDraftConfig.maxScanTickets,
    ]
  );

  const isDateRangeFacetsApplied = Boolean(
    reportDateFacets && loadedDateFacetsKey === currentDateWindowKey
  );
  const isDateRangeDirtySinceFacets = Boolean(
    reportDateFacets &&
      loadedDateFacetsKey !== null &&
      loadedDateFacetsKey !== currentDateWindowKey
  );

  const loadReportDateFacets = useCallback(
    async (force?: boolean) => {
      if (!activeConnectorId) return;
      const cfg = reportDraftConfig;
      if (cfg.dateRangePreset === 'custom' && !cfg.dateFrom.trim() && !cfg.dateTo.trim()) {
        setDateFacetsError(
          isEnRef.current
            ? 'Please specify at least a From Date or To Date for Custom Range.'
            : 'برای بازه تاریخ دلخواه، لطفاً حداقل یکی از تاریخ‌های شروع یا پایان را مشخص کنید.'
        );
        return;
      }
      const keySnapshot = currentDateWindowKey;
      const reqSeq = ++dateFacetsRequestSeqRef.current;
      setDateFacetsLoading(true);
      setDateFacetsError(null);
      try {
        const { minDateMs, maxDateMs } = computeClientDateBounds(cfg);
        const isDateBoundedReport = cfg.dateRangePreset !== 'all';
        const res = await fetchManageEngineSdpReportDateFacets({
          connectorId: activeConnectorId,
          dateField: cfg.dateField,
          dateRangePreset: cfg.dateRangePreset,
          dateFrom: cfg.dateFrom || undefined,
          dateTo: cfg.dateTo || undefined,
          clientRangeStartMs: minDateMs,
          clientRangeEndMs: maxDateMs,
          ...(isDateBoundedReport
            ? {}
            : {
                maxScanTickets:
                  cfg.maxScanTickets === -1 ? -1 : Math.max(cfg.maxScanTickets, 500),
              }),
          forceRefresh: Boolean(force),
        });
        if (reqSeq !== dateFacetsRequestSeqRef.current) return;
        const loadedFacets = res.facets;
        setReportDateFacets(loadedFacets);
        setLoadedDateFacetsKey(keySnapshot);
        sessionBucket.reportDateFacets = loadedFacets;
        sessionBucket.loadedDateFacetsKey = keySnapshot;

        // Keep only selected filter values that actually exist in the newly applied date window
        const validTechNames = new Set(loadedFacets.technicians.map((t) => t.name));
        const validRequesters = new Set(loadedFacets.requesters.map((r) => r.value));
        const validStatuses = new Set(loadedFacets.statuses.map((s) => s.value));
        const validPriorities = new Set(loadedFacets.priorities.map((p) => p.value));
        const validGroups = new Set(loadedFacets.groups.map((g) => g.value));
        setReportDraftConfig((prev) => ({
          ...prev,
          technicians: prev.technicians.filter(
            (t) => t === '__unassigned__' || validTechNames.has(t)
          ),
          requesters: prev.requesters.filter((r) => validRequesters.has(r)),
          statuses: prev.statuses.filter((s) => validStatuses.has(s)),
          priorities: prev.priorities.filter((p) => validPriorities.has(p)),
          groups: prev.groups.filter((g) => validGroups.has(g)),
        }));
      } catch (err: any) {
        if (reqSeq !== dateFacetsRequestSeqRef.current) return;
        setDateFacetsError(
          isEnRef.current
            ? err?.message || 'Failed to load technicians and filters for the selected date range.'
            : err?.errorFa ||
                err?.message ||
                'خطا در بارگذاری کارشناسان و فیلترهای بازه زمانی انتخاب‌شده.'
        );
      } finally {
        if (reqSeq === dateFacetsRequestSeqRef.current) {
          setDateFacetsLoading(false);
        }
      }
    },
    [activeConnectorId, reportDraftConfig, currentDateWindowKey, sessionBucket]
  );

  const hasUnappliedReportChanges = Boolean(
    reportData && loadedReportKey !== null && loadedReportKey !== reportQueryKey
  );

  // Execute Comprehensive Report Analytics ONLY when explicitly invoked by the user
  const loadReport = useCallback(
    async (
      force?: boolean,
      overrides?: { config?: SdpReportDraftConfig; surveyQueryReportId?: string }
    ) => {
      if (!activeConnectorId) return;
      const cfg = overrides?.config ?? reportDraftConfig;
      if (cfg.dateRangePreset === 'custom' && !cfg.dateFrom.trim() && !cfg.dateTo.trim()) {
        setReportError(
          isEnRef.current
            ? 'Please specify at least a From Date or To Date for Custom Range.'
            : 'برای بازه تاریخ دلخواه، لطفاً حداقل یکی از تاریخ‌های شروع یا پایان را مشخص کنید.'
        );
        return;
      }
      const effectiveSurveyId =
        overrides?.surveyQueryReportId !== undefined
          ? overrides.surveyQueryReportId
          : prefs.surveyQueryReportId || '';
      const keySnapshot = JSON.stringify([
        activeConnectorId,
        cfg.dateField,
        cfg.dateRangePreset,
        cfg.dateFrom,
        cfg.dateTo,
        cfg.technicians,
        cfg.requesters,
        cfg.statuses,
        cfg.priorities,
        cfg.groups,
        cfg.search,
        cfg.hideClosed,
        cfg.overdueOnly,
        cfg.unassignedOnly,
        cfg.unansweredOnly,
        cfg.dateRangePreset !== 'all' ? 'bounded' : cfg.maxScanTickets,
        cfg.ictHeadcountOverride,
        effectiveSurveyId,
      ]);
      const reqSeq = ++reportRequestSeqRef.current;
      setReportLoading(true);
      setReportError(null);
      try {
        const { minDateMs, maxDateMs } = computeClientDateBounds(cfg);
        const isDateBoundedReport = cfg.dateRangePreset !== 'all';
        const res = await fetchManageEngineSdpTicketsReport({
          connectorId: activeConnectorId,
          dateField: cfg.dateField,
          dateRangePreset: cfg.dateRangePreset,
          dateFrom: cfg.dateFrom || undefined,
          dateTo: cfg.dateTo || undefined,
          clientRangeStartMs: minDateMs,
          clientRangeEndMs: maxDateMs,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
          technicians: cfg.technicians,
          requesters: cfg.requesters,
          statuses: cfg.statuses,
          priorities: cfg.priorities,
          groups: cfg.groups,
          search: cfg.search,
          hideClosed: cfg.hideClosed,
          overdueOnly: cfg.overdueOnly,
          unassignedOnly: cfg.unassignedOnly,
          unansweredOnly: cfg.unansweredOnly,
          ...(isDateBoundedReport
            ? {}
            : {
                maxScanTickets:
                  cfg.maxScanTickets === -1 ? -1 : Math.max(cfg.maxScanTickets, 500),
              }),
          ictHeadcountOverride: cfg.ictHeadcountOverride,
          surveyQueryReportId: effectiveSurveyId || undefined,
          forceRefresh: Boolean(force),
        });
        if (reqSeq !== reportRequestSeqRef.current) return;
        setReportData(res.report);
        setLoadedReportKey(keySnapshot);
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
    [activeConnectorId, reportDraftConfig, prefs.surveyQueryReportId, sessionBucket]
  );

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
    if (reportsTab === 'involvement' && !connectorsLoading && activeConnectorId) {
      if (deptInvData && loadedDeptInvKeyRef.current === deptInvQueryKey) {
        return;
      }
      void loadDeptInvolvement(false);
    }
  }, [
    reportsTab,
    connectorsLoading,
    activeConnectorId,
    deptInvData,
    deptInvQueryKey,
    loadDeptInvolvement,
  ]);

  // Build facet option lists for Report filters — strictly driven by applied date-range facets when loaded
  const statusFilterOptions: SdpMultiFilterOption[] = useMemo(() => {
    if (reportDateFacets) {
      return reportDateFacets.statuses.map((s) => ({
        value: s.value,
        label: s.label,
        count: s.count,
      }));
    }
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
  }, [reportDateFacets, overview]);

  const priorityFilterOptions: SdpMultiFilterOption[] = useMemo(() => {
    if (reportDateFacets) {
      return reportDateFacets.priorities.map((p) => ({
        value: p.value,
        label: p.label,
        count: p.count,
      }));
    }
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
  }, [reportDateFacets, overview]);

  const groupFilterOptions: SdpMultiFilterOption[] = useMemo(() => {
    if (reportDateFacets) {
      return reportDateFacets.groups.map((g) => ({
        value: g.value,
        label: g.label,
        count: g.count,
      }));
    }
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
  }, [reportDateFacets, overview]);

  const requesterFilterOptions: SdpMultiFilterOption[] = useMemo(() => {
    if (reportDateFacets) {
      return reportDateFacets.requesters.map((r) => ({
        value: r.value,
        label: r.label,
        subLabel: r.subLabel,
        count: r.count,
      }));
    }
    const counts = new Map<string, number>();
    for (const tk of overview?.tickets || []) {
      const rName = String(tk.requester?.name || '').trim();
      if (rName && rName !== '-') {
        counts.set(rName.toLowerCase(), (counts.get(rName.toLowerCase()) || 0) + 1);
      }
    }
    const optsMap = new Map<string, SdpMultiFilterOption>();
    for (const u of requesterDirectory) {
      const name = String(u.name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      optsMap.set(key, {
        value: name,
        label: name,
        subLabel: u.department || u.email || undefined,
        count: counts.get(key),
      });
    }
    for (const tk of overview?.tickets || []) {
      const name = String(tk.requester?.name || '').trim();
      if (!name || name === '-') continue;
      const key = name.toLowerCase();
      if (!optsMap.has(key)) {
        optsMap.set(key, {
          value: name,
          label: name,
          subLabel: tk.requester?.department || tk.requester?.email || undefined,
          count: counts.get(key) || 1,
        });
      }
    }
    return Array.from(optsMap.values()).sort((a, b) => {
      const cDiff = (b.count ?? 0) - (a.count ?? 0);
      if (cDiff !== 0) return cDiff;
      return a.label.localeCompare(b.label);
    });
  }, [reportDateFacets, overview, requesterDirectory]);

  // When date-range facets have been applied, return the exact technicians present in that date range
  // (including former/inactive technicians who handled tickets in that period!).
  const reportTechnicianOptions: SdpNamedOption[] = useMemo(() => {
    if (reportDateFacets) {
      const byKey = new Map<string, SdpNamedOption>();
      const canon = (raw: string) =>
        String(raw || '')
          .normalize('NFKC')
          .replace(/[\u200c\u200f\u200e\u00a0]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
      for (const t of reportDateFacets.technicians) {
        const key = canon(t.name);
        if (key) byKey.set(key, t);
      }
      for (const sel of reportDraftConfig.technicians || []) {
        if (sel && sel !== '__unassigned__') {
          const key = canon(sel);
          if (key && !byKey.has(key)) {
            byKey.set(key, { id: sel, name: sel, count: 0 });
          }
        }
      }
      return Array.from(byKey.values()).sort(
        (a, b) => (b.count ?? 0) - (a.count ?? 0) || a.name.localeCompare(b.name)
      );
    }

    const byKey = new Map<string, SdpNamedOption>();
    const canon = (raw: string) =>
      String(raw || '')
        .normalize('NFKC')
        .replace(/[\u200c\u200f\u200e\u00a0]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    const upsert = (entry: SdpNamedOption) => {
      const name = String(entry.name || '').trim();
      if (!name || name === '-' || entry.id === '__unassigned__' || name === '__unassigned__') {
        return;
      }
      const key = canon(name);
      if (!key) return;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, {
          id: String(entry.id || name),
          name,
          email: entry.email,
          department: entry.department,
          supportGroups: entry.supportGroups,
        });
      } else {
        const groups = Array.from(
          new Set([...(existing.supportGroups || []), ...(entry.supportGroups || [])].filter(Boolean))
        );
        byKey.set(key, {
          id: existing.id === existing.name && entry.id && entry.id !== entry.name ? String(entry.id) : existing.id,
          name: existing.name.length >= name.length ? existing.name : name,
          email: existing.email || entry.email,
          department: existing.department || entry.department,
          supportGroups: groups.length > 0 ? groups : undefined,
        });
      }
    };

    for (const t of technicianDirectory) {
      upsert({
        id: t.id || t.name,
        name: t.name,
        email: t.email,
        department: t.department,
        supportGroups: t.supportGroups,
      });
    }
    for (const t of overview?.facets.technicians || []) {
      upsert(t);
    }
    for (const tm of reportData?.technicianMetrics || []) {
      if (tm.isUnassigned) continue;
      upsert({
        id: tm.technicianId,
        name: tm.technicianName,
        email: tm.email,
        department: tm.department && tm.department !== '—' ? tm.department : undefined,
      });
    }
    for (const sel of reportDraftConfig.technicians || []) {
      if (sel && sel !== '__unassigned__') {
        upsert({ id: sel, name: sel });
      }
    }

    return Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [
    reportDateFacets,
    technicianDirectory,
    overview?.facets.technicians,
    reportData?.technicianMetrics,
    reportDraftConfig.technicians,
  ]);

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
              ? 'Access Denied — ManageEngine Reports'
              : 'عدم دسترسی — گزارشات ManageEngine'}
          </h2>
          <p className={`text-sm max-w-xl mx-auto ${textMuted}`}>
            {isEn
              ? 'Your active RBAC policy does not permit viewing ManageEngine ServiceDesk Plus reports (canViewManageEngineSdp).'
              : 'پالیسی دسترسی فعلی شما فاقد مجوز مشاهده بخش گزارشات ManageEngine ServiceDesk Plus (canViewManageEngineSdp) است.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5 pb-10"
      dir={isEn ? 'ltr' : 'rtl'}
    >
      {/* Top Page Header & Action Controls */}
      <div className={`rounded-xl border p-4 sm:p-5 ${surfaceBg}`}>
        <div className="flex flex-col gap-3.5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <BarChart3 className="w-6 h-6 text-teal-500 shrink-0" />
              <h1 className={`text-xl font-bold tracking-tight ${textPrimary}`}>
                {isEn ? 'ManageEngine — Reports' : 'ManageEngine — گزارشات'}
              </h1>
              {overview?.connector && (
                <span className={`text-xs font-mono truncate ${textMuted}`}>
                  {overview.connector.name} · {overview.connector.baseUrl}
                </span>
              )}
            </div>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Dedicated ManageEngine ServiceDesk Plus analytics workspace: comprehensive ticket KPIs, department involvement breakdown, and full user ticket history lookup.'
                : 'محیط اختصاصی گزارش‌گیری ManageEngine ServiceDesk Plus: گزارش عملکرد تیکت‌ها، درصد درگیری دپارتمان‌ها و جستجوی سوابق تیکت‌های کاربر.'}
            </p>
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-2 pt-3 border-t ${
              isLightMode ? 'border-slate-200/80' : 'border-slate-800/80'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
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

            {/* Full Date / Lookup Window Indicator */}
            <div
              title={
                reportsTab === 'user_history'
                  ? isEn
                    ? 'User Ticket History searches all tickets ever submitted by the selected requester up to today without the recent-tickets cap.'
                    : 'در نمای جستجوی تیکت‌های کاربر، تمام تیکت‌های ثبت‌شده توسط آن کاربر تا امروز بدون محدودیت تعداد تیکت اخیر بررسی می‌شوند.'
                  : isEn
                  ? 'Report and Department Involvement queries bypass the recent-tickets cap and fetch full records within your selected filter window.'
                  : 'در بخش گزارشات و تحلیل درصد درگیری با بازه تاریخ مشخص، محدودیت «تعداد تیکت اخیر» اعمال نمی‌شود و تمام تیکت‌های موجود محاسبه می‌گردند.'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium whitespace-nowrap ${
                isLightMode
                  ? 'bg-teal-50 border-teal-200 text-teal-800'
                  : 'bg-teal-950/40 border-teal-500/30 text-teal-300'
              }`}
            >
              {reportsTab === 'user_history' ? (
                <UserSearch className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Calendar className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {reportsTab === 'user_history'
                  ? isEn
                    ? 'All-Time User Lookup (No Cap)'
                    : 'کل تاریخچه کاربر (بدون محدودیت)'
                  : isEn
                  ? 'Full Date Window (No Recent Cap)'
                  : 'کل بازه تاریخ (بدون محدودیت اخیر)'}
              </span>
            </div>

            {/* Force Refresh */}
            <button
              type="button"
              onClick={() => {
                void loadOverviewFacets(true);
                void loadTechnicianDirectory(true);
                if (reportsTab === 'report' && reportData) {
                  void loadReport(true);
                } else if (reportsTab === 'involvement') {
                  void loadDeptInvolvement(true);
                }
              }}
              disabled={
                !activeConnectorId ||
                (reportsTab === 'report' && reportLoading) ||
                (reportsTab === 'involvement' && deptInvLoading)
              }
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  (reportsTab === 'report' && reportLoading) ||
                  (reportsTab === 'involvement' && deptInvLoading)
                    ? 'animate-spin text-teal-500'
                    : ''
                }`}
              />
              <span>{isEn ? 'Refresh' : 'تازه‌سازی'}</span>
            </button>
            </div>

            {onNavigateToTicketing && (
              <button
                type="button"
                onClick={onNavigateToTicketing}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  isLightMode
                    ? 'bg-slate-50 border-slate-300 text-slate-700 hover:border-teal-500 hover:text-teal-700'
                    : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-teal-500 hover:text-teal-300'
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5 text-teal-500" />
                <span>{isEn ? 'Open Ticketing Queue' : 'رفتن به صفحه تیکتینگ'}</span>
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
                : 'برای دریافت گزارش‌های تحلیلی و سوابق کاربران، ابتدا از بخش تنظیمات عمومی -> یکپارچه‌سازی API یک کانکتور از نوع ManageEngine ServiceDesk Plus اضافه و فعال کنید.'}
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
            <div className="space-y-1 min-w-0">
              <div className="font-semibold">
                {isEn
                  ? 'ServiceDesk Plus Connection Error'
                  : 'خطا در دریافت اطلاعات از ServiceDesk Plus'}
              </div>
              <div className="opacity-95 break-words">{errorMsg}</div>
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
              onClick={() => void loadOverviewFacets(true)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {isEn ? 'Retry' : 'تلاش مجدد'}
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {connectorsLoading && connectors.length === 0 && (
        <div className="space-y-4 animate-pulse">
          <div
            className={`h-12 rounded-xl border ${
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

      {/* Dedicated 3-Tab Reports Navigation & Workspace */}
      {!connectorsLoading && connectors.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className={`inline-flex flex-wrap rounded-xl border p-1 ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setReportsTab('report')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  reportsTab === 'report'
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
                onClick={() => setReportsTab('involvement')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  reportsTab === 'involvement'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-teal-600 text-white'
                    : textMuted
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>
                  {isEn ? 'Dept Involvement & Top Requesters' : 'درصد درگیری و دپارتمان‌ها'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setReportsTab('user_history')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  reportsTab === 'user_history'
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

          <div className={reportsTab === 'report' ? '' : 'hidden'}>
            <ManageEngineSdpReportTab
              report={reportData}
              loading={reportLoading}
              error={reportError}
              isLightMode={isLightMode}
              isEn={isEn}
              draftConfig={reportDraftConfig}
              onChangeDraftConfig={(patch) =>
                setReportDraftConfig((prev) => ({ ...prev, ...patch }))
              }
              onRunReport={(force, overrides) => void loadReport(force, overrides)}
              onResetReportFilters={() => {
                setReportDraftConfig(
                  createDefaultReportDraftConfig(DEFAULT_SDP_FILTERS, prefs.maxTickets, null)
                );
                setReportDateFacets(null);
                setLoadedDateFacetsKey(null);
                setDateFacetsError(null);
                sessionBucket.reportDateFacets = null;
                sessionBucket.loadedDateFacetsKey = null;
              }}
              onSyncFromQueueFilters={() =>
                setReportDraftConfig((prev) => ({
                  ...createDefaultReportDraftConfig(
                    prefs.activeFilters,
                    prefs.maxTickets,
                    prev.ictHeadcountOverride
                  ),
                  requesters: prev.requesters,
                }))
              }
              hasUnappliedChanges={hasUnappliedReportChanges}
              dateFacets={reportDateFacets}
              dateFacetsLoading={dateFacetsLoading}
              dateFacetsError={dateFacetsError}
              isDateRangeFacetsApplied={isDateRangeFacetsApplied}
              isDateRangeDirtySinceFacets={isDateRangeDirtySinceFacets}
              onApplyDateRange={(force) => void loadReportDateFacets(force)}
              technicianOptions={reportTechnicianOptions}
              techniciansLoading={dateFacetsLoading || technicianDirLoading}
              statusOptions={statusFilterOptions}
              priorityOptions={priorityFilterOptions}
              groupOptions={groupFilterOptions}
              requesterOptions={requesterFilterOptions}
              requestersLoading={dateFacetsLoading || requesterDirLoading}
              surveyQueryReportId={prefs.surveyQueryReportId || ''}
              onChangeSurveyQueryReportId={(id) =>
                updatePrefs((prev) => ({ ...prev, surveyQueryReportId: id }))
              }
              onOpenTicketById={(idOrDisplayId) => {
                const existing = (overview?.tickets || []).find(
                  (t) => t.id === idOrDisplayId || t.displayId === idOrDisplayId
                );
                if (existing) {
                  setSelectedTicketSummary(existing);
                  return;
                }
                const repRow = (reportData?.ticketMetrics || []).find(
                  (t) => t.id === idOrDisplayId || t.displayId === idOrDisplayId
                );
                setSelectedTicketSummary(
                  buildFallbackSdpTicketItem({
                    id: repRow?.id || idOrDisplayId,
                    displayId: repRow?.displayId || idOrDisplayId,
                    subject: repRow?.subject || `#${idOrDisplayId}`,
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
                    createdAt: repRow?.createdAt || null,
                    createdAtMs: repRow?.createdAtMs || null,
                    createdDisplay: repRow?.createdDisplay || '',
                  })
                );
              }}
            />
          </div>

          <div className={reportsTab === 'involvement' ? '' : 'hidden'}>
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
                  setSelectedTicketSummary(existing);
                  return;
                }
                const compactRow = (deptInvData?.tickets || []).find(
                  (t) => t.id === idOrDisplayId || t.displayId === idOrDisplayId
                );
                setSelectedTicketSummary(
                  buildFallbackSdpTicketItem({
                    id: compactRow?.id || idOrDisplayId,
                    displayId: compactRow?.displayId || idOrDisplayId,
                    subject: compactRow?.subject || `#${idOrDisplayId}`,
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
                    category: compactRow?.category || '',
                  })
                );
              }}
              onInspectRequesterHistory={(requesterQuery) => {
                setUserHistoryJumpReq({ query: requesterQuery, nonce: Date.now() });
                setReportsTab('user_history');
              }}
            />
          </div>

          <div className={reportsTab === 'user_history' ? '' : 'hidden'}>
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
                  setSelectedTicketSummary(existing);
                  return;
                }
                setSelectedTicketSummary(
                  buildFallbackSdpTicketItem({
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
                    dueByAt: userRow?.dueByAt || null,
                    dueByAtMs: userRow?.dueByAtMs || null,
                    isOverdue: Boolean(userRow?.isOverdue),
                    isFirstResponseOverdue: Boolean(userRow?.isFirstResponseOverdue),
                    hasNotes: Boolean(userRow?.hasNotes),
                    hasConversation: Boolean(userRow?.hasConversation),
                    hasUnrepliedResponse: Boolean(userRow?.hasUnrepliedResponse),
                  })
                );
              }}
            />
          </div>
        </>
      )}

      {/* Shared Ticket Detail & Response Slide-Over Drawer */}
      <ManageEngineSdpTicketDrawer
        ticket={selectedTicketSummary}
        activeConnectorId={activeConnectorId}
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
        onRefreshOverview={() => loadOverviewFacets(true)}
        onNavigateToHelpdeskUsers={onNavigateToHelpdeskUsers}
        onInvestigateAdUser={onInvestigateAdUser}
      />
    </div>
  );
};

export default ManageEngineSdpReportsView;
