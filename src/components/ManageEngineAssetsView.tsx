import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Boxes,
  Search,
  RefreshCw,
  Download,
  Printer,
  FileCode2,
  FileSpreadsheet,
  FileJson,
  UserCheck,
  Tag,
  Barcode,
  History,
  Layers,
  X,
  Minus,
  Maximize2,
  Minimize2,
  Loader2,
  AlertTriangle,
  ExternalLink,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ArrowUpDown,
  ArrowRightLeft,
  ServerCog,
  Clock,
  Database,
  Building2,
  Check,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AccessPolicy,
  SdpAssetDetailPayload,
  SdpAssetItem,
  SdpAssetsOverviewPayload,
  SdpAssetsSyncStatus,
  SdpConnectorSummary,
} from '../types';
import { AuthUser } from '../context/AuthContext';
import { isTabAllowed } from '../services/settingsStorage';
import { useModalDock } from '../context/ModalDockContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import { ReportExportMenuButton } from './common/ReportExportMenuButton';
import {
  fetchManageEngineAssetSyncStatus,
  fetchManageEngineSdpAssetDetail,
  fetchManageEngineSdpAssetsOverview,
  fetchManageEngineSdpConnectors,
  triggerManageEngineAssetManualSync,
  updateManageEngineAssetSyncSettings,
} from '../services/api';
import {
  ASSET_EXPORT_COLUMN_DEFS,
  buildAssetsInventoryHtmlReport,
  buildAssetTypeAllocationHtmlReport,
  buildSingleAssetCustodyHtmlReport,
  buildUserHandoverHtmlReport,
  downloadAssetsCsv,
  downloadHtmlReport,
  ESSENTIAL_ASSET_EXPORT_COLUMNS,
  extractAssetUdfColumns,
  printHtmlViaHiddenFrame,
  resolveAssetManufacturer,
  resolveAssetModel,
} from '../utils/manageEngineAssetsReportExport';

interface ManageEngineAssetsViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToApiSettings?: () => void;
  onNavigateToTicketing?: () => void;
  onInvestigateAdUser?: (username: string) => void;
}

type SearchFocusMode = 'all' | 'user' | 'type' | 'code';
type AssetWorkspaceTab = 'register' | 'by_user' | 'by_type';
type AssetSortKey = 'name_asc' | 'tag_asc' | 'user_asc' | 'type_asc' | 'updated_desc';

function formatDisplayDate(raw: string | null | undefined, fallback: string, isEn: boolean): string {
  if (fallback && fallback.trim()) return fallback.trim();
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function formatDisplayDateTime(raw: string | null | undefined, fallback: string, isEn: boolean): string {
  if (fallback && fallback.trim()) return fallback.trim();
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function stateTextTone(bucket: SdpAssetItem['state']['bucket'], isLightMode: boolean): string {
  switch (bucket) {
    case 'in_use':
      return isLightMode ? 'text-emerald-700' : 'text-emerald-400';
    case 'in_store':
      return isLightMode ? 'text-sky-700' : 'text-sky-400';
    case 'repair':
      return isLightMode ? 'text-amber-700' : 'text-amber-400';
    case 'disposed':
      return isLightMode ? 'text-rose-700' : 'text-rose-400';
    default:
      return isLightMode ? 'text-slate-600' : 'text-slate-300';
  }
}

function stateIndicatorTone(bucket: SdpAssetItem['state']['bucket']): string {
  switch (bucket) {
    case 'in_use':
      return 'bg-emerald-500';
    case 'in_store':
      return 'bg-sky-500';
    case 'repair':
      return 'bg-amber-500';
    case 'disposed':
      return 'bg-rose-500';
    default:
      return 'bg-slate-400';
  }
}

type AssetStreamStatus = 'idle' | 'initial' | 'streaming' | 'paused' | 'complete' | 'error';

function recomputeAssetsOverview(
  latestBatch: SdpAssetsOverviewPayload,
  mergedAssets: SdpAssetItem[],
  cumulativeLatencyMs: number,
  warningsList: string[]
): SdpAssetsOverviewPayload {
  let inUse = 0;
  let inStore = 0;
  let underRepair = 0;
  let disposed = 0;
  let otherState = 0;
  let assignedCount = 0;
  let unassignedCount = 0;
  let warrantyExpiringSoon = 0;
  let warrantyExpired = 0;

  const typeMap = new Map<string, { id: string; name: string; count: number }>();
  const productMap = new Map<string, { id: string; name: string; count: number }>();
  const stateMap = new Map<
    string,
    { id: string; name: string; count: number; bucket: SdpAssetItem['state']['bucket'] }
  >();
  const userMap = new Map<
    string,
    { id: string; name: string; email?: string; department?: string; count: number }
  >();
  const deptMap = new Map<string, { id: string; name: string; count: number }>();
  const siteMap = new Map<string, { id: string; name: string; count: number }>();

  for (const asset of mergedAssets) {
    switch (asset.state.bucket) {
      case 'in_use':
        inUse++;
        break;
      case 'in_store':
        inStore++;
        break;
      case 'repair':
        underRepair++;
        break;
      case 'disposed':
        disposed++;
        break;
      default:
        otherState++;
        break;
    }

    if (asset.assignedUser.isAssigned) assignedCount++;
    else unassignedCount++;

    if (asset.isWarrantyExpired) warrantyExpired++;
    else if (asset.isWarrantyExpiringSoon) warrantyExpiringSoon++;

    const tKey = (asset.assetType || 'Asset').toLowerCase();
    const existingType = typeMap.get(tKey);
    if (existingType) existingType.count++;
    else typeMap.set(tKey, { id: tKey, name: asset.assetType || 'Asset', count: 1 });

    if (asset.productName) {
      const pKey = asset.productName.toLowerCase();
      const existingProd = productMap.get(pKey);
      if (existingProd) existingProd.count++;
      else productMap.set(pKey, { id: pKey, name: asset.productName, count: 1 });
    }

    const sKey = (asset.state.name || 'Unknown').toLowerCase();
    const existingState = stateMap.get(sKey);
    if (existingState) existingState.count++;
    else
      stateMap.set(sKey, {
        id: sKey,
        name: asset.state.name || 'Unknown',
        count: 1,
        bucket: asset.state.bucket,
      });

    if (asset.assignedUser.isAssigned && asset.assignedUser.name) {
      const uKey = asset.assignedUser.name.toLowerCase();
      const existingUser = userMap.get(uKey);
      if (existingUser) existingUser.count++;
      else {
        userMap.set(uKey, {
          id: asset.assignedUser.id || uKey,
          name: asset.assignedUser.name,
          email: asset.assignedUser.email,
          department: asset.department || asset.assignedUser.department,
          count: 1,
        });
      }
    }

    if (asset.department) {
      const dKey = asset.department.toLowerCase();
      const existingDept = deptMap.get(dKey);
      if (existingDept) existingDept.count++;
      else deptMap.set(dKey, { id: dKey, name: asset.department, count: 1 });
    }

    if (asset.site) {
      const stKey = asset.site.toLowerCase();
      const existingSite = siteMap.get(stKey);
      if (existingSite) existingSite.count++;
      else siteMap.set(stKey, { id: stKey, name: asset.site, count: 1 });
    }
  }

  const sortFacets = <T extends { name: string; count: number }>(arr: T[]) =>
    arr.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const totalAvailableInSdp = Math.max(latestBatch.totalAvailableInSdp || 0, mergedAssets.length);
  const hasMore = Boolean(latestBatch.hasMore);

  return {
    connector: latestBatch.connector,
    fetchedAt: latestBatch.fetchedAt,
    latencyMs: cumulativeLatencyMs,
    dataSource: latestBatch.dataSource,
    syncStatus: latestBatch.syncStatus,
    totalAvailableInSdp,
    loadedCount: mergedAssets.length,
    startIndex: 1,
    nextStartIndex: latestBatch.nextStartIndex ?? null,
    hasMore,
    truncated: hasMore,
    searchApplied: latestBatch.searchApplied,
    assets: mergedAssets,
    summary: {
      total: mergedAssets.length,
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
      types: sortFacets(Array.from(typeMap.values())),
      products: sortFacets(Array.from(productMap.values())),
      states: sortFacets(Array.from(stateMap.values())),
      users: sortFacets(Array.from(userMap.values())),
      departments: sortFacets(Array.from(deptMap.values())),
      sites: sortFacets(Array.from(siteMap.values())),
    },
    warnings: warningsList,
  };
}

export const ManageEngineAssetsView: React.FC<ManageEngineAssetsViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToApiSettings,
  onNavigateToTicketing,
  onInvestigateAdUser,
}) => {
  const canAccessView = isTabAllowed(
    'manageengine-assets',
    effectivePolicy || undefined,
    currentUser
  );
  const { dockModal, undockModal } = useModalDock();

  // Connectors & live SDP overview state
  const [connectors, setConnectors] = useState<SdpConnectorSummary[]>([]);
  const [connectorsLoading, setConnectorsLoading] = useState(true);
  const [selectedConnectorId, setSelectedConnectorId] = useState('');
  const [serverSearchQuery, setServerSearchQuery] = useState('');

  const [overview, setOverview] = useState<SdpAssetsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Progressive full-catalog streaming state
  const [streamStatus, setStreamStatus] = useState<AssetStreamStatus>('idle');
  const [streamError, setStreamError] = useState<string | null>(null);

  // Persistent DB Sync & Scheduler State
  const [syncStatus, setSyncStatus] = useState<SdpAssetsSyncStatus | null>(null);
  const [savingSyncSettings, setSavingSyncSettings] = useState(false);
  const [syncTriggerLoading, setSyncTriggerLoading] = useState(false);
  const [auditFilterMode, setAuditFilterMode] = useState<'all' | 'custody'>('all');

  // Interactive Search & Filters
  const [searchMode, setSearchMode] = useState<SearchFocusMode>('all');
  const [searchText, setSearchText] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('');
  const [selectedStateFilter, setSelectedStateFilter] = useState('');
  const [selectedUserFilter, setSelectedUserFilter] = useState('');
  const [selectedDeptFilters, setSelectedDeptFilters] = useState<string[]>([]);
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);
  const [deptSearchText, setDeptSearchText] = useState('');
  const [selectedExportColumns, setSelectedExportColumns] = useState<string[] | null>(null);
  const [exportColsOpen, setExportColsOpen] = useState(false);
  const [sortBy, setSortBy] = useState<AssetSortKey>('name_asc');
  const [workspaceTab, setWorkspaceTab] = useState<AssetWorkspaceTab>('register');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Responsive Table Pagination & Group Windowing
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState<number>(100);
  const [visibleUserGroupsCount, setVisibleUserGroupsCount] = useState<number>(60);
  const [visibleTypeGroupsCount, setVisibleTypeGroupsCount] = useState<number>(60);

  // Asset Detail & Custody History Modal state (Universal Modal compliant + dockable)
  const [selectedAsset, setSelectedAsset] = useState<SdpAssetItem | null>(null);
  const [assetDetail, setAssetDetail] = useState<SdpAssetDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isDetailMinimized, setIsDetailMinimized] = useState(false);
  const [isDetailMaximized, setIsDetailMaximized] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const deptDropdownRef = useRef<HTMLDivElement | null>(null);
  const exportColsRef = useRef<HTMLDivElement | null>(null);
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;
  const overviewRef = useRef(overview);
  overviewRef.current = overview;
  const syncPollTimerRef = useRef<number | null>(null);
  const wasSyncingRef = useRef(false);

  // Streaming refs (keep cancellation & chunk accumulation immune to renders/tab switches)
  const streamGenRef = useRef(0);
  const streamAbortRef = useRef<AbortController | null>(null);
  const streamAssetsRef = useRef<SdpAssetItem[]>([]);
  const streamSeenIdsRef = useRef<Set<string>>(new Set());
  const streamWarningsRef = useRef<Set<string>>(new Set());
  const streamStartMsRef = useRef<number>(0);
  const streamNextStartIndexRef = useRef<number | null>(null);
  const streamSearchRef = useRef<string>('');
  const streamForceRef = useRef<boolean>(false);

  // Shared surface tokens
  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900 border-slate-800 text-slate-100';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/70 border-slate-800 text-slate-200';
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-500'
    : 'bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const tableHeaderCls = isLightMode
    ? 'bg-slate-50 text-slate-600 border-b border-slate-200'
    : 'bg-slate-950/80 text-slate-400 border-b border-slate-800';
  const rowHoverCls = isLightMode
    ? 'border-b border-slate-100 hover:bg-slate-50/90'
    : 'border-b border-slate-800/80 hover:bg-slate-800/40';
  const btnSecondaryCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
    : 'bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700';

  const assetModalDockId = selectedAsset ? `manageengine-asset-${selectedAsset.id}` : '';

  const showTimedNotice = useCallback((msg: string) => {
    setExportNotice(msg);
    window.setTimeout(() => {
      setExportNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  // Cleanup active stream and sync poll timer on unmount
  useEffect(() => {
    return () => {
      streamGenRef.current += 1;
      streamAbortRef.current?.abort();
      if (syncPollTimerRef.current !== null) {
        window.clearInterval(syncPollTimerRef.current);
        syncPollTimerRef.current = null;
      }
    };
  }, []);

  // Close multi-department & export-columns popovers on outside click / Escape
  useEffect(() => {
    if (!deptDropdownOpen && !exportColsOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (deptDropdownOpen && deptDropdownRef.current && !deptDropdownRef.current.contains(target)) {
        setDeptDropdownOpen(false);
      }
      if (exportColsOpen && exportColsRef.current && !exportColsRef.current.contains(target)) {
        setExportColsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDeptDropdownOpen(false);
        setExportColsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [deptDropdownOpen, exportColsOpen]);

  // Load available ManageEngine SDP connectors once when allowed
  useEffect(() => {
    if (!canAccessView) return;
    let cancelled = false;
    setConnectorsLoading(true);
    fetchManageEngineSdpConnectors()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.connectors) ? res.connectors : [];
        setConnectors(list);
        if (list.length > 0) {
          setSelectedConnectorId((prev) =>
            prev && list.some((c) => c.id === prev) ? prev : list[0].id
          );
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setLoadError(
          isEnRef.current
            ? err?.message || 'Failed to load ManageEngine ServiceDesk Plus connectors.'
            : err?.errorFa || err?.message || 'خطا در دریافت لیست کانکتورهای ManageEngine.'
        );
      })
      .finally(() => {
        if (!cancelled) setConnectorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canAccessView]);

  const continueAssetStream = useCallback(
    async (
      gen: number,
      controller: AbortController,
      connectorId: string,
      searchQuery: string,
      force: boolean
    ) => {
      setStreamStatus('streaming');
      setStreamError(null);

      while (
        streamNextStartIndexRef.current !== null &&
        gen === streamGenRef.current &&
        !controller.signal.aborted
      ) {
        const cursor = streamNextStartIndexRef.current;
        try {
          const res = await fetchManageEngineSdpAssetsOverview({
            connectorId,
            startIndex: cursor,
            maxAssets: 400,
            search: searchQuery || undefined,
            force,
            signal: controller.signal,
          });
          if (gen !== streamGenRef.current || controller.signal.aborted) return;

          const batch = res.overview;
          let addedCount = 0;
          for (const item of batch.assets) {
            if (!streamSeenIdsRef.current.has(item.id)) {
              streamSeenIdsRef.current.add(item.id);
              streamAssetsRef.current.push(item);
              addedCount++;
            }
          }
          for (const w of batch.warnings || []) {
            streamWarningsRef.current.add(w);
          }

          const mergedCopy = [...streamAssetsRef.current];
          const elapsedMs = Math.max(
            batch.latencyMs,
            Date.now() - streamStartMsRef.current
          );
          const nextCursor =
            batch.hasMore &&
            typeof batch.nextStartIndex === 'number' &&
            batch.nextStartIndex > cursor &&
            addedCount > 0
              ? batch.nextStartIndex
              : null;

          const patchedBatch: SdpAssetsOverviewPayload = {
            ...batch,
            hasMore: Boolean(nextCursor),
            nextStartIndex: nextCursor,
          };

          setOverview(
            recomputeAssetsOverview(
              patchedBatch,
              mergedCopy,
              elapsedMs,
              Array.from(streamWarningsRef.current)
            )
          );

          streamNextStartIndexRef.current = nextCursor;
          if (!nextCursor) {
            setStreamStatus('complete');
            return;
          }

          // Yield frame so user input / filtering stays smooth
          await new Promise<void>((resolve) => window.setTimeout(resolve, 35));
        } catch (err: any) {
          if (gen !== streamGenRef.current || controller.signal.aborted || err?.name === 'AbortError') {
            return;
          }
          setStreamStatus('error');
          setStreamError(
            isEnRef.current
              ? err?.message || 'Background asset streaming interrupted; partial catalog loaded.'
              : err?.errorFa ||
                  err?.message ||
                  'دریافت ادامه دارایی‌ها متوقف شد؛ داده‌های دریافت‌شده تا این لحظه در دسترس است.'
          );
          return;
        }
      }
    },
    []
  );

  const loadAssets = useCallback(
    async (opts?: { force?: boolean; silent?: boolean; liveSearch?: string }) => {
      if (!selectedConnectorId || !canAccessView) return;

      streamAbortRef.current?.abort();
      const gen = streamGenRef.current + 1;
      streamGenRef.current = gen;
      const controller = new AbortController();
      streamAbortRef.current = controller;

      const resolvedSearch =
        opts?.liveSearch !== undefined ? opts.liveSearch : serverSearchQuery;
      const useForce = Boolean(opts?.force);

      streamAssetsRef.current = [];
      streamSeenIdsRef.current = new Set();
      streamWarningsRef.current = new Set();
      streamStartMsRef.current = Date.now();
      streamNextStartIndexRef.current = null;
      streamSearchRef.current = resolvedSearch;
      streamForceRef.current = useForce;

      if (opts?.silent && overviewRef.current) {
        setRefreshing(true);
      } else if (!overviewRef.current) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setLoadError(null);
      setStreamError(null);
      setStreamStatus('initial');

      try {
        // First fast batch (200 items) for immediate interactive rendering
        const res = await fetchManageEngineSdpAssetsOverview({
          connectorId: selectedConnectorId,
          startIndex: 1,
          maxAssets: 200,
          search: resolvedSearch || undefined,
          force: useForce,
          signal: controller.signal,
        });
        if (gen !== streamGenRef.current || controller.signal.aborted) return;

        const firstBatch = res.overview;
        if (firstBatch.syncStatus) {
          setSyncStatus(firstBatch.syncStatus);
        }
        for (const item of firstBatch.assets) {
          if (!streamSeenIdsRef.current.has(item.id)) {
            streamSeenIdsRef.current.add(item.id);
            streamAssetsRef.current.push(item);
          }
        }
        for (const w of firstBatch.warnings || []) {
          streamWarningsRef.current.add(w);
        }

        const mergedInitial = [...streamAssetsRef.current];
        const nextCursor =
          firstBatch.hasMore &&
          typeof firstBatch.nextStartIndex === 'number' &&
          firstBatch.nextStartIndex > 1 &&
          mergedInitial.length > 0
            ? firstBatch.nextStartIndex
            : null;

        setOverview(
          recomputeAssetsOverview(
            {
              ...firstBatch,
              hasMore: Boolean(nextCursor),
              nextStartIndex: nextCursor,
            },
            mergedInitial,
            firstBatch.latencyMs,
            Array.from(streamWarningsRef.current)
          )
        );
        setLoading(false);
        setRefreshing(false);

        if (!nextCursor) {
          setStreamStatus('complete');
          return;
        }

        streamNextStartIndexRef.current = nextCursor;
        void continueAssetStream(
          gen,
          controller,
          selectedConnectorId,
          resolvedSearch,
          useForce
        );
      } catch (err: any) {
        if (gen !== streamGenRef.current || controller.signal.aborted || err?.name === 'AbortError') {
          return;
        }
        setLoading(false);
        setRefreshing(false);
        setStreamStatus('error');
        setLoadError(
          isEnRef.current
            ? err?.message || 'Failed to fetch assets from ManageEngine ServiceDesk Plus.'
            : err?.errorFa ||
                err?.message ||
                'خطا در دریافت اطلاعات دارایی‌ها از ManageEngine ServiceDesk Plus.'
        );
      }
    },
    [canAccessView, continueAssetStream, selectedConnectorId, serverSearchQuery]
  );

  const refreshSyncStatus = useCallback(async (connectorId: string) => {
    if (!connectorId) return null;
    try {
      const res = await fetchManageEngineAssetSyncStatus(connectorId);
      setSyncStatus(res.syncStatus);
      return res.syncStatus;
    } catch {
      return null;
    }
  }, []);

  const handlePauseStream = useCallback(() => {
    streamGenRef.current += 1;
    streamAbortRef.current?.abort();
    setStreamStatus('paused');
  }, []);

  const handleResumeStream = useCallback(() => {
    if (!selectedConnectorId || streamNextStartIndexRef.current === null) return;
    streamAbortRef.current?.abort();
    const gen = streamGenRef.current + 1;
    streamGenRef.current = gen;
    const controller = new AbortController();
    streamAbortRef.current = controller;
    void continueAssetStream(
      gen,
      controller,
      selectedConnectorId,
      streamSearchRef.current,
      streamForceRef.current
    );
  }, [continueAssetStream, selectedConnectorId]);

  useEffect(() => {
    if (!selectedConnectorId || !canAccessView) return;
    wasSyncingRef.current = false;
    setSelectedDeptFilters([]);
    setDeptDropdownOpen(false);
    void loadAssets({ force: false });
    void refreshSyncStatus(selectedConnectorId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConnectorId, canAccessView]);

  // Poll sync status cleanly only while a background/manual DB sync is actively running
  useEffect(() => {
    if (syncPollTimerRef.current !== null) {
      window.clearInterval(syncPollTimerRef.current);
      syncPollTimerRef.current = null;
    }
    if (!selectedConnectorId || !canAccessView) return;

    if (syncStatus?.isSyncing) {
      wasSyncingRef.current = true;
      syncPollTimerRef.current = window.setInterval(async () => {
        const latest = await refreshSyncStatus(selectedConnectorId);
        if (latest && !latest.isSyncing) {
          if (syncPollTimerRef.current !== null) {
            window.clearInterval(syncPollTimerRef.current);
            syncPollTimerRef.current = null;
          }
          wasSyncingRef.current = false;
          await loadAssets({ force: false, silent: true });
          if (latest.lastSyncStatus === 'error') {
            showTimedNotice(
              isEnRef.current
                ? `Sync finished with warning: ${latest.lastSyncError || 'check SDP connectivity'}`
                : `همگام‌سازی با خطا مواجه شد: ${latest.lastSyncError || 'اتصال SDP را بررسی کنید'}`
            );
          } else {
            showTimedNotice(
              isEnRef.current
                ? `Database synced (${latest.cachedAssetsCount} assets saved).`
                : `همگام‌سازی کامل شد (${latest.cachedAssetsCount} دارایی در دیتابیس ذخیره شد).`
            );
          }
        }
      }, 2200);
    }

    return () => {
      if (syncPollTimerRef.current !== null) {
        window.clearInterval(syncPollTimerRef.current);
        syncPollTimerRef.current = null;
      }
    };
  }, [
    canAccessView,
    loadAssets,
    refreshSyncStatus,
    selectedConnectorId,
    showTimedNotice,
    syncStatus?.isSyncing,
  ]);

  const handleManualSync = useCallback(async () => {
    if (!selectedConnectorId || syncTriggerLoading || syncStatus?.isSyncing) return;
    setSyncTriggerLoading(true);
    try {
      const res = await triggerManageEngineAssetManualSync(selectedConnectorId);
      setSyncStatus(res.syncStatus);
      if (res.syncStatus.isSyncing) {
        wasSyncingRef.current = true;
        showTimedNotice(
          isEnRef.current
            ? 'Background database sync started — polling progress automatically...'
            : 'همگام‌سازی دستی در پس‌زمینه شروع شد — پس از پایان به‌طور خودکار بارگذاری می‌شود...'
        );
      } else {
        await loadAssets({ force: false, silent: true });
        if (res.syncStatus.lastSyncStatus === 'error') {
          showTimedNotice(
            isEnRef.current
              ? `Sync error: ${res.syncStatus.lastSyncError || 'failed'}`
              : `خطای همگام‌سازی: ${res.syncStatus.lastSyncError || 'ناموفق'}`
          );
        } else {
          showTimedNotice(
            isEnRef.current
              ? `Manual sync complete (${res.syncStatus.cachedAssetsCount} assets in DB).`
              : `همگام‌سازی دستی با موفقیت انجام شد (${res.syncStatus.cachedAssetsCount} دارایی در دیتابیس).`
          );
        }
      }
    } catch (err: any) {
      showTimedNotice(
        isEnRef.current
          ? err?.message || 'Failed to start ManageEngine assets manual sync.'
          : err?.errorFa || err?.message || 'خطا در اجرای همگام‌سازی دستی دارایی‌ها.'
      );
    } finally {
      setSyncTriggerLoading(false);
    }
  }, [loadAssets, selectedConnectorId, showTimedNotice, syncStatus?.isSyncing, syncTriggerLoading]);

  const handleUpdateSyncSchedule = useCallback(
    async (patch: { autoSyncEnabled?: boolean; syncIntervalMinutes?: number }) => {
      if (!selectedConnectorId || savingSyncSettings) return;
      setSavingSyncSettings(true);
      try {
        const res = await updateManageEngineAssetSyncSettings({
          connectorId: selectedConnectorId,
          ...patch,
        });
        setSyncStatus(res.syncStatus);
        showTimedNotice(
          isEnRef.current
            ? res.syncStatus.autoSyncEnabled && res.syncStatus.syncIntervalMinutes > 0
              ? `Auto-sync saved: every ${res.syncStatus.syncIntervalMinutes} min.`
              : 'Auto-sync schedule disabled (manual sync mode).'
            : res.syncStatus.autoSyncEnabled && res.syncStatus.syncIntervalMinutes > 0
            ? `همگام‌سازی خودکار ذخیره شد: هر ${res.syncStatus.syncIntervalMinutes} دقیقه.`
            : 'همگام‌سازی خودکار غیرفعال شد (حالت دستی).'
        );
      } catch (err: any) {
        showTimedNotice(
          isEnRef.current
            ? err?.message || 'Failed to save auto-sync schedule.'
            : err?.errorFa || err?.message || 'خطا در ذخیره تنظیمات همگام‌سازی خودکار.'
        );
      } finally {
        setSavingSyncSettings(false);
      }
    },
    [savingSyncSettings, selectedConnectorId, showTimedNotice]
  );

  // Open Asset Detail & Fetch Custody History
  const handleInspectAsset = useCallback(
    async (asset: SdpAssetItem) => {
      if (!selectedConnectorId) return;
      if (assetModalDockId) undockModal(assetModalDockId);
      setSelectedAsset(asset);
      setIsDetailMinimized(false);
      setAssetDetail(null);
      setDetailError(null);
      setDetailLoading(true);

      try {
        const res = await fetchManageEngineSdpAssetDetail(asset.id, selectedConnectorId);
        setAssetDetail(res.detail);
      } catch (err: any) {
        setDetailError(
          isEn
            ? err?.message || 'Failed to load asset custody history from ManageEngine SDP.'
            : err?.errorFa ||
                err?.message ||
                'خطا در دریافت سوابق و جزئیات دارایی از ManageEngine.'
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [assetModalDockId, isEn, selectedConnectorId, undockModal]
  );

  const handleCloseDetailModal = useCallback(() => {
    if (assetModalDockId) undockModal(assetModalDockId);
    setSelectedAsset(null);
    setAssetDetail(null);
    setDetailError(null);
    setIsDetailMinimized(false);
    setIsDetailMaximized(false);
  }, [assetModalDockId, undockModal]);

  const handleMinimizeDetailModal = useCallback(() => {
    if (!selectedAsset) return;
    const dockId = `manageengine-asset-${selectedAsset.id}`;
    setIsDetailMinimized(true);
    const labelSuffix = selectedAsset.assetTag || selectedAsset.name;
    dockModal({
      id: dockId,
      labelEn: `Asset: ${labelSuffix}`,
      labelFa: `دارایی: ${labelSuffix}`,
      badge: 'Asset',
      category: 'device',
      ownerTab: 'manageengine-assets',
      keepCurrentTab: true,
      onRestore: () => {
        setIsDetailMinimized(false);
        undockModal(dockId);
      },
      onClose: () => {
        setSelectedAsset(null);
        setAssetDetail(null);
        setIsDetailMinimized(false);
        setIsDetailMaximized(false);
      },
    });
  }, [dockModal, selectedAsset, undockModal]);

  // Trigger Live Server Query in SDP (e.g., if searching an asset code/user beyond cached batch)
  const handleServerSearch = useCallback(() => {
    const q = searchText.trim();
    setServerSearchQuery(q);
    void loadAssets({ force: true, silent: Boolean(overview), liveSearch: q });
  }, [loadAssets, overview, searchText]);

  const handleResetFilters = useCallback(() => {
    setSearchText('');
    setSelectedTypeFilter('');
    setSelectedStateFilter('');
    setSelectedUserFilter('');
    setSelectedDeptFilters([]);
    setDeptSearchText('');
    if (serverSearchQuery) {
      setServerSearchQuery('');
      void loadAssets({ force: false, silent: Boolean(overview), liveSearch: '' });
    }
  }, [loadAssets, overview, serverSearchQuery]);

  const toggleDepartmentFilter = useCallback((deptName: string) => {
    const clean = String(deptName || '').trim();
    if (!clean) return;
    setSelectedDeptFilters((prev) =>
      prev.some((d) => d.toLowerCase() === clean.toLowerCase())
        ? prev.filter((d) => d.toLowerCase() !== clean.toLowerCase())
        : [...prev, clean]
    );
  }, []);

  const noDeptAssetsCount = useMemo(() => {
    const list = overview?.assets || [];
    return list.filter((a) => !String(a.department || '').trim()).length;
  }, [overview?.assets]);

  const availableExportColumns = useMemo(() => {
    const udfCols = extractAssetUdfColumns(overview?.assets || []);
    return [...ASSET_EXPORT_COLUMN_DEFS, ...udfCols];
  }, [overview?.assets]);

  const activeExportColumnKeys = useMemo(() => {
    if (selectedExportColumns === null) {
      return availableExportColumns.map((c) => c.key);
    }
    const valid = new Set(availableExportColumns.map((c) => c.key));
    const filtered = selectedExportColumns.filter((k) => valid.has(k));
    return filtered.length > 0 ? filtered : availableExportColumns.map((c) => c.key);
  }, [availableExportColumns, selectedExportColumns]);

  const toggleExportColumn = useCallback(
    (colKey: string) => {
      const allKeys = availableExportColumns.map((c) => c.key);
      setSelectedExportColumns((prev) => {
        const current = prev === null ? allKeys : prev;
        if (current.includes(colKey)) {
          if (current.length <= 1) return current;
          return current.filter((k) => k !== colKey);
        }
        return allKeys.filter((k) => current.includes(k) || k === colKey);
      });
    },
    [availableExportColumns]
  );

  // Client-side filtered & sorted assets
  const filteredAssets = useMemo(() => {
    const list = overview?.assets || [];
    const q = searchText.trim().toLowerCase();
    const deptFilterSet =
      selectedDeptFilters.length > 0
        ? new Set(selectedDeptFilters.map((d) => d.toLowerCase()))
        : null;

    const matched = list.filter((a) => {
      if (selectedTypeFilter && a.assetType.toLowerCase() !== selectedTypeFilter.toLowerCase()) {
        return false;
      }
      if (selectedStateFilter && a.state.name.toLowerCase() !== selectedStateFilter.toLowerCase()) {
        return false;
      }
      if (selectedUserFilter) {
        if (selectedUserFilter === '__unassigned__') {
          if (a.assignedUser.isAssigned) return false;
        } else if (a.assignedUser.name.toLowerCase() !== selectedUserFilter.toLowerCase()) {
          return false;
        }
      }
      if (deptFilterSet) {
        const assetDept = (a.department || '').trim().toLowerCase();
        const matchNoDept = deptFilterSet.has('__no_dept__') && !assetDept;
        if (!matchNoDept && !deptFilterSet.has(assetDept)) {
          return false;
        }
      }

      if (!q) return true;
      const pastHoldersText = (a.pastHolders || []).join(' ').toLowerCase();
      const resolvedModelLower = resolveAssetModel(a).toLowerCase();
      if (searchMode === 'user') {
        return (
          a.assignedUser.name.toLowerCase().includes(q) ||
          (a.assignedUser.email || '').toLowerCase().includes(q) ||
          a.department.toLowerCase().includes(q) ||
          pastHoldersText.includes(q)
        );
      }
      if (searchMode === 'type') {
        return (
          a.assetType.toLowerCase().includes(q) ||
          a.productName.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          resolvedModelLower.includes(q)
        );
      }
      if (searchMode === 'code') {
        return (
          a.assetTag.toLowerCase().includes(q) ||
          a.barcode.toLowerCase().includes(q) ||
          a.serialNumber.toLowerCase().includes(q) ||
          a.id.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          pastHoldersText.includes(q)
        );
      }
      return (
        a.name.toLowerCase().includes(q) ||
        a.assetTag.toLowerCase().includes(q) ||
        a.barcode.toLowerCase().includes(q) ||
        a.serialNumber.toLowerCase().includes(q) ||
        a.assetType.toLowerCase().includes(q) ||
        a.productName.toLowerCase().includes(q) ||
        resolvedModelLower.includes(q) ||
        a.manufacturer.toLowerCase().includes(q) ||
        a.assignedUser.name.toLowerCase().includes(q) ||
        (a.assignedUser.email || '').toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q) ||
        a.site.toLowerCase().includes(q) ||
        a.ipAddress.toLowerCase().includes(q) ||
        pastHoldersText.includes(q)
      );
    });

    return [...matched].sort((a, b) => {
      switch (sortBy) {
        case 'tag_asc':
          return (a.assetTag || a.id).localeCompare(b.assetTag || b.id);
        case 'user_asc':
          return a.assignedUser.name.localeCompare(b.assignedUser.name);
        case 'type_asc':
          return a.assetType.localeCompare(b.assetType);
        case 'updated_desc':
          return (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
        case 'name_asc':
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [
    overview?.assets,
    searchMode,
    searchText,
    selectedDeptFilters,
    selectedStateFilter,
    selectedTypeFilter,
    selectedUserFilter,
    sortBy,
  ]);

  // Grouped Users Roster from filteredAssets
  const groupedByUser = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        email: string;
        department: string;
        isAssigned: boolean;
        assets: SdpAssetItem[];
        typeCounts: Array<{ type: string; count: number }>;
      }
    >();

    for (const a of filteredAssets) {
      const key = a.assignedUser.isAssigned ? a.assignedUser.name.toLowerCase() : '__unassigned__';
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          name: a.assignedUser.isAssigned
            ? a.assignedUser.name
            : isEn
            ? 'Unassigned / In Store'
            : 'بدون تحویل‌گیرنده (انبار)',
          email: a.assignedUser.email || '',
          department: a.department || a.assignedUser.department || '',
          isAssigned: a.assignedUser.isAssigned,
          assets: [],
          typeCounts: [],
        };
        map.set(key, entry);
      }
      entry.assets.push(a);
    }

    for (const entry of map.values()) {
      const tMap = new Map<string, number>();
      for (const item of entry.assets) {
        tMap.set(item.assetType, (tMap.get(item.assetType) || 0) + 1);
      }
      entry.typeCounts = Array.from(tMap.entries())
        .map(([type, count]) => ({ type, count }))
        .sort((a, b) => b.count - a.count);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.isAssigned !== b.isAssigned) return a.isAssigned ? -1 : 1;
      return b.assets.length - a.assets.length || a.name.localeCompare(b.name);
    });
  }, [filteredAssets, isEn]);

  // Grouped Asset Types Roster from filteredAssets ("who holds this type")
  const groupedByType = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        typeName: string;
        total: number;
        inUse: number;
        inStore: number;
        repair: number;
        holders: Array<{ userName: string; dept: string; items: SdpAssetItem[] }>;
        assets: SdpAssetItem[];
      }
    >();

    for (const a of filteredAssets) {
      const key = a.assetType.toLowerCase();
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          typeName: a.assetType,
          total: 0,
          inUse: 0,
          inStore: 0,
          repair: 0,
          holders: [],
          assets: [],
        };
        map.set(key, entry);
      }
      entry.total++;
      if (a.state.bucket === 'in_use') entry.inUse++;
      else if (a.state.bucket === 'in_store') entry.inStore++;
      else if (a.state.bucket === 'repair') entry.repair++;
      entry.assets.push(a);
    }

    for (const entry of map.values()) {
      const hMap = new Map<string, { userName: string; dept: string; items: SdpAssetItem[] }>();
      for (const item of entry.assets) {
        const hKey = item.assignedUser.isAssigned
          ? item.assignedUser.name.toLowerCase()
          : '__unassigned__';
        const hLabel = item.assignedUser.isAssigned
          ? item.assignedUser.name
          : isEn
          ? 'Unassigned / In Store'
          : 'انبار / بدون کاربر';
        const existing = hMap.get(hKey);
        if (existing) existing.items.push(item);
        else {
          hMap.set(hKey, {
            userName: hLabel,
            dept: item.department || item.assignedUser.department || '',
            items: [item],
          });
        }
      }
      entry.holders = Array.from(hMap.values()).sort(
        (a, b) => b.items.length - a.items.length || a.userName.localeCompare(b.userName)
      );
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total || a.typeName.localeCompare(b.typeName));
  }, [filteredAssets, isEn]);

  // Reset pagination when filter criteria change
  useEffect(() => {
    setTablePage(1);
    setVisibleUserGroupsCount(60);
    setVisibleTypeGroupsCount(60);
  }, [
    searchMode,
    searchText,
    selectedTypeFilter,
    selectedStateFilter,
    selectedUserFilter,
    selectedDeptFilters,
    sortBy,
    selectedConnectorId,
  ]);

  const totalTablePages = Math.max(1, Math.ceil(filteredAssets.length / tablePageSize));
  const safeTablePage = Math.min(tablePage, totalTablePages);
  const paginatedAssets = useMemo(() => {
    const start = (safeTablePage - 1) * tablePageSize;
    return filteredAssets.slice(start, start + tablePageSize);
  }, [filteredAssets, safeTablePage, tablePageSize]);

  const visibleUserGroups = useMemo(
    () => groupedByUser.slice(0, visibleUserGroupsCount),
    [groupedByUser, visibleUserGroupsCount]
  );

  const visibleTypeGroups = useMemo(
    () => groupedByType.slice(0, visibleTypeGroupsCount),
    [groupedByType, visibleTypeGroupsCount]
  );

  const connectorDisplayName = overview?.connector?.name || 'ManageEngine SDP';

  const activeFilterDescription = useMemo(() => {
    const parts: string[] = [];
    if (searchText.trim()) {
      const modeLabel =
        searchMode === 'user'
          ? isEn
            ? 'User'
            : 'کاربر'
          : searchMode === 'type'
          ? isEn
            ? 'Type'
            : 'نوع دارایی'
          : searchMode === 'code'
          ? isEn
            ? 'Code/Tag'
            : 'کد دارایی'
          : isEn
          ? 'Search'
          : 'جستجو';
      parts.push(`${modeLabel}: "${searchText.trim()}"`);
    }
    if (selectedUserFilter) {
      parts.push(
        `${isEn ? 'Custodian' : 'تحویل‌گیرنده'}: ${
          selectedUserFilter === '__unassigned__'
            ? isEn
              ? 'Unassigned'
              : 'بدون کاربر'
            : selectedUserFilter
        }`
      );
    }
    if (selectedTypeFilter) parts.push(`${isEn ? 'Type' : 'نوع'}: ${selectedTypeFilter}`);
    if (selectedStateFilter) parts.push(`${isEn ? 'State' : 'وضعیت'}: ${selectedStateFilter}`);
    if (selectedDeptFilters.length > 0) {
      const deptLabels = selectedDeptFilters.map((d) =>
        d === '__no_dept__' ? (isEn ? 'No Department' : 'بدون دپارتمان') : d
      );
      parts.push(`${isEn ? 'Departments' : 'دپارتمان‌ها'}: ${deptLabels.join('، ')}`);
    }
    return parts.join(' · ');
  }, [
    isEn,
    searchMode,
    searchText,
    selectedDeptFilters,
    selectedStateFilter,
    selectedTypeFilter,
    selectedUserFilter,
  ]);

  // Context-aware HTML report builder for current view / filter
  const buildContextualHtmlReport = useCallback(() => {
    const colsArg = selectedExportColumns ?? undefined;
    if (
      (selectedUserFilter && selectedUserFilter !== '__unassigned__') ||
      (searchMode === 'user' && groupedByUser.length === 1 && groupedByUser[0].isAssigned)
    ) {
      const targetGroup =
        groupedByUser.find((g) => g.isAssigned) || groupedByUser[0];
      if (targetGroup) {
        return {
          filename: `asset-handover-${targetGroup.name.replace(/[^a-z0-9_-]+/gi, '-')}`,
          html: buildUserHandoverHtmlReport({
            userName: targetGroup.name,
            userEmail: targetGroup.email,
            department: targetGroup.department,
            assets: targetGroup.assets,
            isEn,
            connectorName: connectorDisplayName,
            selectedColumns: colsArg,
          }),
        };
      }
    }

    if (
      selectedTypeFilter ||
      (searchMode === 'type' && groupedByType.length === 1)
    ) {
      const targetType = selectedTypeFilter || groupedByType[0]?.typeName || 'Assets';
      return {
        filename: `asset-type-holders-${targetType.replace(/[^a-z0-9_-]+/gi, '-')}`,
        html: buildAssetTypeAllocationHtmlReport({
          assetTypeName: targetType,
          assets: filteredAssets,
          isEn,
          connectorName: connectorDisplayName,
          selectedColumns: colsArg,
        }),
      };
    }

    return {
      filename: `manageengine-assets-report-${new Date().toISOString().slice(0, 10)}`,
      html: buildAssetsInventoryHtmlReport({
        assets: filteredAssets,
        isEn,
        connectorName: connectorDisplayName,
        filterSummary: activeFilterDescription,
        selectedColumns: colsArg,
      }),
    };
  }, [
    activeFilterDescription,
    connectorDisplayName,
    filteredAssets,
    groupedByType,
    groupedByUser,
    isEn,
    searchMode,
    selectedExportColumns,
    selectedTypeFilter,
    selectedUserFilter,
  ]);

  const handleDownloadContextualHtml = () => {
    if (filteredAssets.length === 0) return;
    const { filename, html } = buildContextualHtmlReport();
    downloadHtmlReport(filename, html);
    showTimedNotice(
      isEn
        ? `HTML report exported (${filename}.html).`
        : `فایل گزارش HTML با موفقیت ذخیره شد (${filename}.html).`
    );
  };

  const handlePrintContextualReport = () => {
    if (filteredAssets.length === 0) return;
    const { html } = buildContextualHtmlReport();
    printHtmlViaHiddenFrame(html);
    showTimedNotice(
      isEn
        ? 'Print preview / PDF dialog prepared cleanly.'
        : 'نسخه چاپی گزارش در پنجره چاپ/PDF آماده شد.'
    );
  };

  const handleExportUserHandover = (
    userGroup: { name: string; email: string; department: string; assets: SdpAssetItem[] },
    mode: 'html' | 'print'
  ) => {
    const html = buildUserHandoverHtmlReport({
      userName: userGroup.name,
      userEmail: userGroup.email,
      department: userGroup.department,
      assets: userGroup.assets,
      isEn,
      connectorName: connectorDisplayName,
      selectedColumns: selectedExportColumns ?? undefined,
    });
    if (mode === 'html') {
      const safe = userGroup.name.replace(/[^a-z0-9_-]+/gi, '-').slice(0, 48);
      downloadHtmlReport(`user-assets-${safe}`, html);
      showTimedNotice(
        isEn
          ? `User handover HTML saved for ${userGroup.name}.`
          : `برگه تحویل دارایی ${userGroup.name} به صورت HTML ذخیره شد.`
      );
    } else {
      printHtmlViaHiddenFrame(html);
    }
  };

  const handleExportTypeAllocation = (
    typeGroup: { typeName: string; assets: SdpAssetItem[] },
    mode: 'html' | 'print'
  ) => {
    const html = buildAssetTypeAllocationHtmlReport({
      assetTypeName: typeGroup.typeName,
      assets: typeGroup.assets,
      isEn,
      connectorName: connectorDisplayName,
      selectedColumns: selectedExportColumns ?? undefined,
    });
    if (mode === 'html') {
      const safe = typeGroup.typeName.replace(/[^a-z0-9_-]+/gi, '-').slice(0, 48);
      downloadHtmlReport(`asset-type-${safe}`, html);
      showTimedNotice(
        isEn
          ? `Asset type allocation HTML saved (${typeGroup.typeName}).`
          : `گزارش دارندگان ${typeGroup.typeName} به صورت HTML ذخیره شد.`
      );
    } else {
      printHtmlViaHiddenFrame(html);
    }
  };

  const handleExportSingleAssetCustody = (mode: 'html' | 'print') => {
    if (!selectedAsset) return;
    const payload: SdpAssetDetailPayload = assetDetail || {
      asset: selectedAsset,
      currentHolder: selectedAsset.assignedUser.isAssigned
        ? selectedAsset.assignedUser.name
        : 'Unassigned',
      currentHolderEmail: selectedAsset.assignedUser.email || '',
      previousHolders: [],
      custodyTimeline: [],
      allHistoryEvents: [],
      historySource: 'unavailable',
      historySupported: false,
      rawFields: [],
      warnings: [],
    };
    const html = buildSingleAssetCustodyHtmlReport({
      detail: payload,
      isEn,
      connectorName: connectorDisplayName,
    });
    if (mode === 'html') {
      const safe = (selectedAsset.assetTag || selectedAsset.id).replace(/[^a-z0-9_-]+/gi, '-');
      downloadHtmlReport(`asset-custody-${safe}`, html);
    } else {
      printHtmlViaHiddenFrame(html);
    }
  };

  const hasActiveFilters = Boolean(
    searchText.trim() ||
      selectedTypeFilter ||
      selectedStateFilter ||
      selectedUserFilter ||
      selectedDeptFilters.length > 0 ||
      serverSearchQuery
  );

  if (!canAccessView) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10" dir={isEn ? 'ltr' : 'rtl'}>
        <div className={`rounded-xl border p-8 text-center space-y-3 ${surfaceBg}`}>
          <ShieldAlert className="w-11 h-11 mx-auto text-rose-500" />
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn ? 'Access Denied — ManageEngine Assets' : 'عدم دسترسی — دارایی‌های ManageEngine'}
          </h2>
          <p className={`text-xs max-w-xl mx-auto ${textMuted}`}>
            {isEn
              ? 'Your active RBAC policy does not permit viewing ManageEngine Assets.'
              : 'پالیسی دسترسی فعلی شما فاقد مجوز مشاهده بخش دارایی‌های ManageEngine است.'}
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
      {/* Top Header & Global Toolbar */}
      <div className={`rounded-xl border p-4 sm:p-5 ${surfaceBg}`}>
        <div className="flex flex-col gap-3.5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Boxes className="w-6 h-6 text-teal-500 shrink-0" />
              <h1 className={`text-xl font-bold tracking-tight ${textPrimary}`}>
                {isEn ? 'ManageEngine — Assets' : 'ManageEngine — دارایی‌ها'}
              </h1>
              {overview?.connector && (
                <span className={`text-xs font-mono truncate ${textMuted}`}>
                  {overview.connector.name} · {overview.connector.baseUrl}
                </span>
              )}
            </div>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Live CMDB & Asset Register from ServiceDesk Plus — search by user holdings, asset type owners, or asset tag custody history with instant HTML & Print reports.'
                : 'نمای جامع دارایی‌های ثبت‌شده در ServiceDesk Plus — جستجو بر اساس کاربر، نوع دارایی (مشاهده دارندگان) و ردیابی کد دارایی (سوابق تحویل) با خروجی فوری HTML، CSV و چاپ.'}
            </p>
          </div>

          <div
            className={`flex flex-wrap items-center gap-2 pt-3 border-t ${
              isLightMode ? 'border-slate-200/70' : 'border-slate-800/70'
            }`}
          >
            <select
              value={selectedConnectorId}
              onChange={(e) => setSelectedConnectorId(e.target.value)}
              disabled={connectors.length === 0}
              className={`px-3 py-2 rounded-lg text-xs font-medium min-w-[180px] ${inputCls}`}
              aria-label={isEn ? 'ManageEngine Connector' : 'کانکتور ManageEngine'}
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

            <button
              type="button"
              onClick={() => void loadAssets({ force: false, silent: Boolean(overview) })}
              disabled={!selectedConnectorId || loading || refreshing}
              title={
                isEn
                  ? 'Reload saved snapshot from panel internal database (no repeated SDP fetch)'
                  : 'بارگذاری سریع از دیتابیس داخلی پنل بدون درخواست تکراری به سرور SDP'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${btnSecondaryCls}`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin text-teal-500' : ''}`}
              />
              <span>{isEn ? 'Reload DB' : 'تازه‌سازی'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleManualSync()}
              disabled={!selectedConnectorId || syncTriggerLoading || Boolean(syncStatus?.isSyncing)}
              title={
                isEn
                  ? 'Manually sync latest assets and custody changes from ManageEngine SDP into internal DB'
                  : 'اجرای همگام‌سازی دستی و دریافت آخرین تغییرات اقلام و تحویل‌گیرندگان به دیتابیس پنل'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                syncStatus?.isSyncing || syncTriggerLoading
                  ? 'bg-teal-600/20 border border-teal-500/40 text-teal-500'
                  : btnSecondaryCls
              }`}
            >
              <Database
                className={`w-3.5 h-3.5 text-teal-500 ${
                  syncStatus?.isSyncing || syncTriggerLoading ? 'animate-pulse' : ''
                }`}
              />
              <span>
                {syncStatus?.isSyncing || syncTriggerLoading
                  ? isEn
                    ? 'Syncing...'
                    : 'در حال همگام‌سازی...'
                  : isEn
                  ? 'Sync Now'
                  : 'همگام‌سازی دستی'}
              </span>
            </button>

            {overview && filteredAssets.length > 0 && (
              <>
                {/* Export Columns Selector Popover */}
                <div className="relative" ref={exportColsRef}>
                  <button
                    type="button"
                    onClick={() => setExportColsOpen((v) => !v)}
                    title={
                      isEn
                        ? 'Choose which columns to include in HTML, Print/PDF, and CSV reports'
                        : 'انتخاب ستون‌های قابل نمایش در گزارش‌های HTML، چاپ/PDF و CSV'
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                      exportColsOpen
                        ? 'bg-teal-600/15 border border-teal-500/50 text-teal-500'
                        : btnSecondaryCls
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-teal-500" />
                    <span>
                      {isEn
                        ? `Columns (${activeExportColumnKeys.length}/${availableExportColumns.length})`
                        : `ستون‌ها (${activeExportColumnKeys.length}/${availableExportColumns.length})`}
                    </span>
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </button>

                  {exportColsOpen && (
                    <div
                      className={`absolute top-full mt-1.5 ${
                        isEn ? 'left-0' : 'right-0'
                      } z-50 w-72 sm:w-80 rounded-xl border shadow-2xl p-3 space-y-2.5 ${
                        isLightMode
                          ? 'bg-white border-slate-200 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800">
                        <span className="text-xs font-bold">
                          {isEn ? 'Export Report Columns' : 'ستون‌های گزارش خروجی'}
                        </span>
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSelectedExportColumns(null)}
                            className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-500 font-semibold cursor-pointer hover:bg-teal-500/25"
                          >
                            {isEn ? 'All' : 'همه'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedExportColumns([...ESSENTIAL_ASSET_EXPORT_COLUMNS])
                            }
                            className={`px-2 py-0.5 rounded border cursor-pointer ${btnSecondaryCls}`}
                          >
                            {isEn ? 'Essential' : 'اصلی'}
                          </button>
                        </div>
                      </div>
                      <div className="max-h-64 overflow-y-auto grid grid-cols-1 gap-1 pe-1">
                        {availableExportColumns.map((col) => {
                          const checked = activeExportColumnKeys.includes(col.key);
                          return (
                            <label
                              key={col.key}
                              className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                                isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800/70'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleExportColumn(col.key)}
                                  className="rounded border-slate-400 text-teal-600 focus:ring-teal-500 cursor-pointer"
                                />
                                <span className="truncate">
                                  {isEn ? col.labelEn : col.labelFa}
                                </span>
                              </span>
                              {col.isUdf && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 shrink-0">
                                  UDF
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <ReportExportMenuButton
                  label={isEn ? 'Export' : 'خروجی'}
                  menuTitle={isEn ? 'Select Export Format' : 'انتخاب نوع خروجی گزارش'}
                  statusBadge={`${filteredAssets.length.toLocaleString()} ${isEn ? 'assets' : 'دارایی'}`}
                  isLightMode={isLightMode}
                  isRtl={!isEn}
                  disabled={filteredAssets.length === 0}
                  footerNote={
                    isEn
                      ? `Using ${activeExportColumnKeys.length} selected export columns.`
                      : `خروجی بر اساس ${activeExportColumnKeys.length} ستون انتخاب‌شده تولید می‌شود.`
                  }
                  options={[
                    {
                      id: 'html',
                      label: isEn ? 'Interactive HTML Report' : 'گزارش تعاملی HTML',
                      description: isEn
                        ? 'Standalone formatted HTML report for current view & filters'
                        : 'فایل گزارش مستقل و شکیل مطابق نمای فعلی و فیلترها',
                      icon: <FileCode2 className="w-4 h-4" />,
                      tone: 'sky',
                      badge: 'HTML',
                      onSelect: handleDownloadContextualHtml,
                    },
                    {
                      id: 'csv',
                      label: isEn ? 'Excel / CSV Spreadsheet' : 'فایل اکسل / CSV',
                      description: isEn
                        ? 'UTF-8 spreadsheet with selected asset & UDF columns'
                        : 'خروجی استاندارد اکسل (UTF-8) شامل ستون‌های انتخاب‌شده',
                      icon: <FileSpreadsheet className="w-4 h-4" />,
                      tone: 'emerald',
                      badge: 'CSV',
                      onSelect: () => {
                        downloadAssetsCsv(
                          `manageengine-assets-${new Date().toISOString().slice(0, 10)}`,
                          filteredAssets,
                          isEn,
                          selectedExportColumns ?? undefined
                        );
                        showTimedNotice(
                          isEn
                            ? 'CSV inventory exported.'
                            : 'فایل اکسل CSV با موفقیت دانلود شد.'
                        );
                      },
                    },
                    {
                      id: 'pdf',
                      label: isEn ? 'Print / Save as PDF' : 'چاپ / ذخیره PDF',
                      description: isEn
                        ? 'Formatted print layout via hidden print frame'
                        : 'صفحه‌بندی تمیز و استاندارد آماده چاپ یا ذخیره PDF',
                      icon: <Printer className="w-4 h-4" />,
                      tone: 'violet',
                      badge: 'PDF',
                      onSelect: handlePrintContextualReport,
                    },
                    {
                      id: 'json',
                      label: isEn ? 'Inventory JSON' : 'داده کامل JSON',
                      description: isEn
                        ? 'Structured JSON payload of filtered assets for integration'
                        : 'خروجی ساختاریافته JSON شامل اطلاعات کامل دارایی‌های فیلترشده',
                      icon: <FileJson className="w-4 h-4" />,
                      tone: 'amber',
                      badge: 'JSON',
                      onSelect: () => {
                        const payload = {
                          exportedAt: new Date().toISOString(),
                          totalAssets: filteredAssets.length,
                          selectedColumns: activeExportColumnKeys,
                          assets: filteredAssets,
                        };
                        const blob = new Blob([JSON.stringify(payload, null, 2)], {
                          type: 'application/json;charset=utf-8',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `manageengine-assets-${new Date().toISOString().slice(0, 10)}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        showTimedNotice(
                          isEn
                            ? 'JSON inventory exported.'
                            : 'فایل JSON دارایی‌ها با موفقیت دانلود شد.'
                        );
                      },
                    },
                  ]}
                />
              </>
            )}

            {onNavigateToTicketing && (
              <button
                type="button"
                onClick={onNavigateToTicketing}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{isEn ? 'Ticketing' : 'تیکتینگ'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Persistent Database Cache & Background Auto-Sync Bar */}
        {selectedConnectorId && (
          <div
            className={`mt-3.5 pt-3 border-t flex flex-wrap items-center justify-between gap-2.5 text-xs ${
              isLightMode ? 'border-slate-200/80' : 'border-slate-800/80'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  syncStatus?.isSyncing
                    ? 'text-teal-500'
                    : syncStatus?.lastSyncStatus === 'error'
                    ? 'text-amber-500'
                    : overview?.dataSource === 'database_cache'
                    ? isLightMode
                      ? 'text-emerald-700'
                      : 'text-emerald-400'
                    : textMuted
                }`}
              >
                {syncStatus?.isSyncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Database className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {syncStatus?.isSyncing
                    ? isEn
                      ? 'Background Syncing to Panel DB...'
                      : 'در حال همگام‌سازی پس‌زمینه با دیتابیس پنل...'
                    : overview?.dataSource === 'database_cache'
                    ? isEn
                      ? `Loaded from Internal DB (${overview.loadedCount.toLocaleString('en-US')})`
                      : `خوانده‌شده از دیتابیس داخلی پنل (${overview.loadedCount.toLocaleString('fa-IR')})`
                    : isEn
                    ? 'Internal Database Sync'
                    : 'همگام‌سازی دیتابیس داخلی'}
                </span>
              </span>

              {syncStatus?.lastSyncCompletedAt && (
                <span className={`font-mono text-[11px] ${textMuted}`}>
                  {isEn ? 'Last sync:' : 'آخرین همگام‌سازی:'}{' '}
                  {formatDisplayDateTime(syncStatus.lastSyncCompletedAt, '', isEn)}
                </span>
              )}

              {syncStatus?.autoSyncEnabled &&
                syncStatus.syncIntervalMinutes > 0 &&
                syncStatus.nextSyncAt && (
                  <span className={`font-mono text-[11px] ${textMuted}`}>
                    {isEn ? 'Next:' : 'بعدی:'}{' '}
                    {formatDisplayDateTime(syncStatus.nextSyncAt, '', isEn)}
                  </span>
                )}

              {syncStatus?.lastSyncStatus === 'error' && syncStatus.lastSyncError && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-rose-500">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate max-w-[320px]">{syncStatus.lastSyncError}</span>
                  <button
                    type="button"
                    onClick={() => void handleManualSync()}
                    className="underline font-semibold cursor-pointer hover:opacity-80"
                  >
                    {isEn ? 'Retry' : 'تلاش مجدد'}
                  </button>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <FieldInfoTooltip
                title={isEn ? 'Persistent Database Sync & Custody Tracker' : 'همگام‌سازی دیتابیس و ردیابی تحویل'}
                infoWhatEn="Stores ManageEngine assets and ownership transitions inside the panel's internal PostgreSQL database so login, logout, browser refresh, and server restarts never require re-fetching."
                infoWhatFa="لیست اقلام و سوابق تغییر تحویل‌گیرنده در دیتابیس داخلی پنل ذخیره می‌شود تا پس از خروج، ورود مجدد، Refresh مرورگر یا ریستارت سرور، اطلاعات بدون معطلی نمایش داده شوند."
                infoWhyEn="Eliminates waiting after login, protects against temporary SDP downtime, and automatically logs user-to-user custody transfers on every sync."
                infoWhyFa="از انتظار مجدد کاربران پس از لاگین جلوگیری می‌کند و با هر همگام‌سازی، جابجایی اقلام بین نفرات را در تاریخچه تحویل ثبت می‌نماید."
                infoExampleEn="Set interval to Every 15 min for automatic background updates, or click Sync Now anytime."
                infoExampleFa="بازه را روی «هر ۱۵ دقیقه» بگذارید یا هر زمان خواستید دکمه «همگام‌سازی دستی» را بزنید."
                isEn={isEn}
                isLightMode={isLightMode}
              />

              <button
                type="button"
                disabled={savingSyncSettings}
                onClick={() =>
                  void handleUpdateSyncSchedule({
                    autoSyncEnabled: !(syncStatus?.autoSyncEnabled ?? true),
                    syncIntervalMinutes:
                      !(syncStatus?.autoSyncEnabled ?? true) &&
                      (syncStatus?.syncIntervalMinutes || 0) === 0
                        ? 15
                        : syncStatus?.syncIntervalMinutes,
                  })
                }
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                  syncStatus?.autoSyncEnabled && (syncStatus?.syncIntervalMinutes ?? 15) > 0
                    ? 'bg-teal-600/15 border-teal-500/40 text-teal-500'
                    : btnSecondaryCls
                }`}
              >
                {syncStatus?.autoSyncEnabled && (syncStatus?.syncIntervalMinutes ?? 15) > 0
                  ? isEn
                    ? 'Auto-Sync: ON'
                    : 'خودکار: فعال'
                  : isEn
                  ? 'Auto-Sync: OFF'
                  : 'خودکار: غیرفعال'}
              </button>

              <select
                aria-label={isEn ? 'Auto-sync interval (minutes)' : 'بازه همگام‌سازی خودکار (دقیقه)'}
                disabled={savingSyncSettings}
                value={
                  syncStatus?.autoSyncEnabled === false
                    ? 0
                    : syncStatus?.syncIntervalMinutes ?? 15
                }
                onChange={(e) => {
                  const mins = Number(e.target.value);
                  void handleUpdateSyncSchedule({
                    autoSyncEnabled: mins > 0,
                    syncIntervalMinutes: mins,
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${inputCls}`}
              >
                <option value={0}>{isEn ? 'Manual only (0m)' : 'فقط دستی (۰ دقیقه)'}</option>
                <option value={5}>{isEn ? 'Every 5 min' : 'هر ۵ دقیقه'}</option>
                <option value={10}>{isEn ? 'Every 10 min' : 'هر ۱۰ دقیقه'}</option>
                <option value={15}>{isEn ? 'Every 15 min' : 'هر ۱۵ دقیقه'}</option>
                <option value={30}>{isEn ? 'Every 30 min' : 'هر ۳۰ دقیقه'}</option>
                <option value={60}>{isEn ? 'Every 1 hour' : 'هر ۱ ساعت'}</option>
                <option value={240}>{isEn ? 'Every 4 hours' : 'هر ۴ ساعت'}</option>
                <option value={720}>{isEn ? 'Every 12 hours' : 'هر ۱۲ ساعت'}</option>
                <option value={1440}>{isEn ? 'Every 24 hours' : 'هر ۲۴ ساعت'}</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Timed Feedback Notice */}
      {exportNotice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between gap-2 ${
            isLightMode
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{exportNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* No Connector Empty State */}
      {!connectorsLoading && connectors.length === 0 && (
        <div className={`rounded-xl border p-8 text-center space-y-4 ${surfaceBg}`}>
          <Boxes className="w-11 h-11 mx-auto text-teal-500 opacity-90" />
          <div className="space-y-1.5 max-w-xl mx-auto">
            <h2 className={`text-base font-bold ${textPrimary}`}>
              {isEn
                ? 'No ManageEngine ServiceDesk Plus API Connector Configured'
                : 'هنوز کانکتور API مربوط به ManageEngine تعریف نشده است'}
            </h2>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Go to Settings -> API Integrations and add/enable a ManageEngine ServiceDesk Plus connector to query live assets and custody records.'
                : 'برای دریافت زنده دارایی‌ها و سوابق تحویل از ServiceDesk Plus، ابتدا از بخش تنظیمات عمومی -> یکپارچه‌سازی API کانکتور ManageEngine را فعال کنید.'}
            </p>
          </div>
          {onNavigateToApiSettings && (
            <button
              type="button"
              onClick={onNavigateToApiSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
            >
              <ServerCog className="w-4 h-4" />
              <span>{isEn ? 'Open API Settings' : 'ورود به تنظیمات API'}</span>
            </button>
          )}
        </div>
      )}

      {/* Authentic Connection Error State */}
      {loadError && (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-rose-950/30 border-rose-500/30 text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">
                {isEn
                  ? 'ManageEngine ServiceDesk Plus Assets Error'
                  : 'خطا در ارتباط با بخش دارایی‌های ManageEngine'}
              </div>
              <div className="opacity-90 leading-relaxed">{loadError}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onNavigateToApiSettings && (
              <button
                type="button"
                onClick={onNavigateToApiSettings}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${btnSecondaryCls}`}
              >
                {isEn ? 'API Settings' : 'تنظیمات API'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAssets({ force: true })}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
            >
              {isEn ? 'Retry' : 'تلاش مجدد'}
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !overview && (
        <div className={`rounded-xl border p-10 text-center space-y-3 ${surfaceBg}`}>
          <Loader2 className="w-7 h-7 animate-spin text-teal-500 mx-auto" />
          <div className={`text-xs ${textMuted}`}>
            {isEn
              ? 'Fetching live assets inventory from ManageEngine ServiceDesk Plus...'
              : 'در حال دریافت لیست دارایی‌ها و تحویل‌گیرندگان از ManageEngine ServiceDesk Plus...'}
          </div>
        </div>
      )}

      {/* Main Content When Overview Is Loaded */}
      {overview && (
        <>
          {/* Progressive Full-Catalog Streaming Telemetry Bar */}
          {(streamStatus === 'streaming' ||
            streamStatus === 'paused' ||
            (streamStatus === 'error' && overview.loadedCount > 0)) && (
            <div
              className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${surfaceBg}`}
            >
              <div className="flex items-center gap-2.5 text-xs min-w-0 flex-1">
                {streamStatus === 'streaming' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-500 shrink-0" />
                ) : streamStatus === 'paused' ? (
                  <Pause className="w-4 h-4 text-amber-500 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`font-semibold ${textPrimary}`}>
                      {streamStatus === 'streaming'
                        ? isEn
                          ? 'Streaming remaining ManageEngine SDP assets in background — you can search & inspect immediately'
                          : 'در حال دریافت تدریجی بقیه دارایی‌ها در پس‌زمینه — هم‌اکنون می‌توانید جستجو و بررسی کنید'
                        : streamStatus === 'paused'
                        ? isEn
                          ? 'Background asset loading paused'
                          : 'دریافت بقیه دارایی‌ها متوقف شد'
                        : streamError ||
                          (isEn
                            ? 'Background loading interrupted'
                            : 'دریافت ادامه دارایی‌ها دچار وقفه شد')}
                    </span>
                    <span className={`font-mono tabular-nums text-[11px] ${textMuted}`}>
                      {overview.totalAvailableInSdp > overview.loadedCount
                        ? `${overview.loadedCount.toLocaleString(
                            isEn ? 'en-US' : 'fa-IR'
                          )} / ${overview.totalAvailableInSdp.toLocaleString(
                            isEn ? 'en-US' : 'fa-IR'
                          )}`
                        : `${overview.loadedCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')} ${
                            isEn ? 'loaded' : 'دریافت شده'
                          }`}
                    </span>
                  </div>
                  {overview.totalAvailableInSdp > 0 && (
                    <div
                      className={`w-full h-1.5 rounded-full overflow-hidden ${
                        isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                      }`}
                    >
                      <div
                        className={`h-full transition-all duration-300 ${
                          streamStatus === 'paused'
                            ? 'bg-amber-500'
                            : streamStatus === 'error'
                            ? 'bg-rose-500'
                            : 'bg-teal-500'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (overview.loadedCount / overview.totalAvailableInSdp) * 100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {streamStatus === 'streaming' ? (
                  <button
                    type="button"
                    onClick={handlePauseStream}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                  >
                    <Pause className="w-3 h-3" />
                    <span>{isEn ? 'Pause' : 'توقف'}</span>
                  </button>
                ) : (
                  streamNextStartIndexRef.current !== null && (
                    <button
                      type="button"
                      onClick={handleResumeStream}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>{isEn ? 'Resume' : 'ادامه دریافت'}</span>
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {/* Non-blocking Warnings */}
          {overview.warnings.length > 0 && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs flex items-start gap-2 ${
                isLightMode
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {overview.warnings.map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            </div>
          )}

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                label: isEn ? 'Loaded Assets' : 'دارایی‌های دریافت‌شده',
                value: overview.summary.total,
                sub:
                  overview.totalAvailableInSdp > overview.loadedCount
                    ? `${isEn ? 'of' : 'از'} ${overview.totalAvailableInSdp}`
                    : `${overview.latencyMs}ms`,
                accent: textPrimary,
                onClick: () => setSelectedStateFilter(''),
              },
              {
                label: isEn ? 'In Use / Assigned' : 'در حال استفاده',
                value: overview.summary.inUse,
                sub: `${overview.summary.assignedCount} ${isEn ? 'assigned' : 'تخصیص‌یافته'}`,
                accent: isLightMode ? 'text-emerald-700' : 'text-emerald-400',
                onClick: () => {
                  const s = overview.facets.states.find((x) => x.bucket === 'in_use');
                  if (s) setSelectedStateFilter(s.name);
                },
              },
              {
                label: isEn ? 'In Store' : 'موجود در انبار',
                value: overview.summary.inStore,
                sub: `${overview.summary.unassignedCount} ${isEn ? 'unassigned' : 'آزاد'}`,
                accent: isLightMode ? 'text-sky-700' : 'text-sky-400',
                onClick: () => {
                  const s = overview.facets.states.find((x) => x.bucket === 'in_store');
                  if (s) setSelectedStateFilter(s.name);
                },
              },
              {
                label: isEn ? 'Repair / Disposed' : 'تعمیر / اسقاط',
                value: overview.summary.underRepair + overview.summary.disposed,
                sub: `${overview.summary.underRepair} / ${overview.summary.disposed}`,
                accent: isLightMode ? 'text-amber-700' : 'text-amber-400',
                onClick: () => {
                  const s = overview.facets.states.find(
                    (x) => x.bucket === 'repair' || x.bucket === 'disposed'
                  );
                  if (s) setSelectedStateFilter(s.name);
                },
              },
              {
                label: isEn ? 'Assigned Users' : 'کاربران دارای دارایی',
                value: overview.summary.uniqueUsersCount,
                sub: isEn ? 'View user matrix' : 'مشاهده لیست کاربران',
                accent: isLightMode ? 'text-indigo-700' : 'text-indigo-400',
                onClick: () => setWorkspaceTab('by_user'),
              },
              {
                label: isEn ? 'Asset Types' : 'انواع دارایی',
                value: overview.summary.uniqueTypesCount,
                sub: isEn ? 'View holders by type' : 'تفکیک نوع و دارندگان',
                accent: isLightMode ? 'text-teal-700' : 'text-teal-400',
                onClick: () => setWorkspaceTab('by_type'),
              },
            ].map((kpi, idx) => (
              <button
                key={idx}
                type="button"
                onClick={kpi.onClick}
                className={`rounded-xl border p-3.5 text-start transition cursor-pointer ${surfaceBg} hover:border-teal-500/60`}
              >
                <div className={`text-[11px] font-medium ${textMuted}`}>{kpi.label}</div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${kpi.accent}`}>
                  {kpi.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </div>
                <div className={`text-[11px] mt-0.5 truncate ${textMuted}`}>{kpi.sub}</div>
              </button>
            ))}
          </div>

          {/* Smart 4-Mode Lookup & Filter Workbench */}
          <div className={`rounded-xl border p-4 space-y-3.5 ${surfaceBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  {
                    id: 'all' as SearchFocusMode,
                    label: isEn ? 'Smart Search' : 'جستجوی جامع',
                    icon: Search,
                    hintEn: 'Search across name, tag, serial, user, type, IP, and custom fields',
                    hintFa: 'جستجو در نام، کد دارایی، سریال، کاربر، نوع و IP',
                  },
                  {
                    id: 'user' as SearchFocusMode,
                    label: isEn ? 'By User (Holdings)' : 'بر اساس نام کاربر',
                    icon: UserCheck,
                    hintEn: 'Enter a username or name to list all assets assigned to them',
                    hintFa: 'نام کاربر را بزنید تا تمام دارایی‌های دست او نمایش داده شود',
                  },
                  {
                    id: 'type' as SearchFocusMode,
                    label: isEn ? 'By Asset Type (Who Has It)' : 'بر اساس نوع دارایی',
                    icon: Tag,
                    hintEn: 'Search an asset type (Laptop, Monitor, etc.) to see everyone who holds it',
                    hintFa: 'نوع دارایی را انتخاب/جستجو کنید تا ببینید چه کسانی این دارایی را دارند',
                  },
                  {
                    id: 'code' as SearchFocusMode,
                    label: isEn ? 'By Asset Code / Serial (Custody Trace)' : 'کد دارایی (دست کی بوده؟)',
                    icon: Barcode,
                    hintEn: 'Look up an asset tag/barcode/serial and inspect who held it now and previously',
                    hintFa: 'کد یا بارکد دارایی را بزنید تا تحویل‌گیرنده فعلی و مالکین قبلی آن را ببینید',
                  },
                ].map((mode) => {
                  const Icon = mode.icon;
                  const active = searchMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setSearchMode(mode.id);
                        if (mode.id === 'user') setWorkspaceTab('by_user');
                        else if (mode.id === 'type') setWorkspaceTab('by_type');
                        else setWorkspaceTab('register');
                        window.setTimeout(() => searchInputRef.current?.focus(), 40);
                      }}
                      title={isEn ? mode.hintEn : mode.hintFa}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-700 hover:border-teal-500/50'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-teal-500/50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <FieldInfoTooltip
                  title={isEn ? 'Asset Search & Custody Modes' : 'راهنمای جستجو و ردیابی دارایی'}
                  infoWhatEn="Switch between User lookup, Asset Type allocation, or Asset Code/Serial custody trace."
                  infoWhatFa="حالت‌های جستجو به شما امکان می‌دهند اموال یک کاربر خاص، دارندگان یک نوع تجهیز، یا سوابق مالکیت یک کد دارایی را بررسی کنید."
                  infoWhyEn="Lets IT support answer 'what does Ali have?', 'who has a MacBook?', or 'who held AST-1042 before?' in seconds."
                  infoWhyFa="پاسخ فوری به سه نیاز اصلی واحد اموال و هلپ‌دسک: «فلانی چه چیزهایی دارد؟»، «کیا لپ‌تاپ دارند؟» و «این کد دارایی دست چه‌کسانی بوده؟»."
                  infoExampleEn="Select 'By Asset Code', enter AST-1042, click Custody History."
                  infoExampleFa="حالت «کد دارایی» را انتخاب کرده، کد را وارد کنید و دکمه «سوابق تحویل» را بزنید."
                  isEn={isEn}
                  isLightMode={isLightMode}
                />
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${btnSecondaryCls}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isEn ? 'Reset' : 'پاک کردن فیلترها'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Search Bar + Facet Dropdowns */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5 flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search
                    className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 ${
                      isEn ? 'left-3' : 'right-3'
                    } ${textMuted}`}
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchMode === 'code' && filteredAssets.length === 1) {
                        void handleInspectAsset(filteredAssets[0]);
                      }
                    }}
                    placeholder={
                      searchMode === 'user'
                        ? isEn
                          ? 'Type user name, email, or department...'
                          : 'نام کاربر، ایمیل یا واحد سازمانی را وارد کنید...'
                        : searchMode === 'type'
                        ? isEn
                          ? 'Type asset type or product (e.g. Laptop, Monitor)...'
                          : 'نوع دارایی یا مدل (مثلاً Laptop، مانیتور، پرینتر)...'
                        : searchMode === 'code'
                        ? isEn
                          ? 'Enter Asset Tag, Barcode, Serial Number, or ID...'
                          : 'کد دارایی، بارکد یا شماره سریال را وارد کنید...'
                        : isEn
                        ? 'Search assets by name, code, serial, user, type, or IP...'
                        : 'جستجو در نام، کد دارایی، سریال، نام کاربر، نوع یا IP...'
                    }
                    className={`w-full py-2 rounded-lg text-xs ${
                      isEn ? 'pl-9 pr-8' : 'pr-9 pl-8'
                    } ${inputCls}`}
                  />
                  {searchText && (
                    <button
                      type="button"
                      onClick={() => setSearchText('')}
                      className={`absolute top-1/2 -translate-y-1/2 ${
                        isEn ? 'right-2.5' : 'left-2.5'
                      } ${textMuted} hover:text-teal-500 cursor-pointer`}
                      aria-label={isEn ? 'Clear search' : 'پاک کردن'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleServerSearch}
                  disabled={loading || refreshing}
                  title={
                    isEn
                      ? 'Query ManageEngine SDP server directly with this search text'
                      : 'جستجوی مستقیم روی سرور ManageEngine ServiceDesk Plus (مناسب برای کل دیتابیس)'
                  }
                  className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${btnSecondaryCls}`}
                >
                  {isEn ? 'Query SDP' : 'جستجو در SDP'}
                </button>
              </div>

              {/* Quick User Dropdown */}
              <div className="md:col-span-2">
                <select
                  value={selectedUserFilter}
                  onChange={(e) => setSelectedUserFilter(e.target.value)}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs ${inputCls}`}
                  aria-label={isEn ? 'Filter by user' : 'فیلتر بر اساس کاربر'}
                >
                  <option value="">
                    {isEn
                      ? `All Users (${overview.facets.users.length})`
                      : `همه کاربران (${overview.facets.users.length})`}
                  </option>
                  <option value="__unassigned__">
                    {isEn ? 'Unassigned / In Store' : 'بدون تحویل‌گیرنده (انبار)'}
                  </option>
                  {overview.facets.users.map((u) => (
                    <option key={u.name} value={u.name}>
                      {u.name} ({u.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick Asset Type Dropdown */}
              <div className="md:col-span-2">
                <select
                  value={selectedTypeFilter}
                  onChange={(e) => setSelectedTypeFilter(e.target.value)}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs ${inputCls}`}
                  aria-label={isEn ? 'Filter by asset type' : 'فیلتر بر اساس نوع دارایی'}
                >
                  <option value="">
                    {isEn
                      ? `All Types (${overview.facets.types.length})`
                      : `همه انواع (${overview.facets.types.length})`}
                  </option>
                  {overview.facets.types.map((tp) => (
                    <option key={tp.name} value={tp.name}>
                      {tp.name} ({tp.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* State Filter */}
              <div className="md:col-span-2">
                <select
                  value={selectedStateFilter}
                  onChange={(e) => setSelectedStateFilter(e.target.value)}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs ${inputCls}`}
                  aria-label={isEn ? 'Filter by state' : 'فیلتر وضعیت'}
                >
                  <option value="">{isEn ? 'All States' : 'همه وضعیت‌ها'}</option>
                  {overview.facets.states.map((st) => (
                    <option key={st.name} value={st.name}>
                      {st.name} ({st.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort Selector */}
              <div className="md:col-span-1">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as AssetSortKey)}
                  className={`w-full px-2 py-2 rounded-lg text-xs ${inputCls}`}
                  aria-label={isEn ? 'Sort assets' : 'مرتب‌سازی'}
                >
                  <option value="name_asc">{isEn ? 'Name' : 'نام'}</option>
                  <option value="tag_asc">{isEn ? 'Code' : 'کد'}</option>
                  <option value="user_asc">{isEn ? 'User' : 'کاربر'}</option>
                  <option value="type_asc">{isEn ? 'Type' : 'نوع'}</option>
                  <option value="updated_desc">{isEn ? 'Recent' : 'بروزترین'}</option>
                </select>
              </div>
            </div>

            {/* Multi-Department Selector & Quick Trace Shortcut Row */}
            {(overview.facets.departments.length > 0 ||
              noDeptAssetsCount > 0 ||
              (searchMode === 'code' && filteredAssets.length === 1)) && (
              <div className="flex flex-col gap-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {(overview.facets.departments.length > 0 || noDeptAssetsCount > 0) && (
                      <div className="relative" ref={deptDropdownRef}>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDeptDropdownOpen((o) => !o)}
                            aria-expanded={deptDropdownOpen}
                            aria-label={
                              isEn ? 'Filter by departments (multi-select)' : 'انتخاب چند دپارتمان'
                            }
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                              selectedDeptFilters.length > 0
                                ? 'bg-teal-600/15 border border-teal-500/50 text-teal-600 dark:text-teal-300'
                                : inputCls
                            }`}
                          >
                            <Building2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                            <span>
                              {selectedDeptFilters.length === 0
                                ? isEn
                                  ? `All Departments (${overview.facets.departments.length})`
                                  : `همه دپارتمان‌ها (${overview.facets.departments.length})`
                                : selectedDeptFilters.length === 1
                                ? selectedDeptFilters[0] === '__no_dept__'
                                  ? isEn
                                    ? 'No Department'
                                    : 'بدون دپارتمان'
                                  : selectedDeptFilters[0]
                                : isEn
                                ? `${selectedDeptFilters.length} Departments Selected`
                                : `${selectedDeptFilters.length} دپارتمان انتخاب‌شده`}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 opacity-70 transition-transform ${
                                deptDropdownOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {selectedDeptFilters.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedDeptFilters([])}
                              title={isEn ? 'Clear selected departments' : 'حذف فیلتر دپارتمان‌ها'}
                              className={`p-1.5 rounded-lg border cursor-pointer ${btnSecondaryCls}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {deptDropdownOpen && (
                          <div
                            className={`absolute top-full mt-1.5 ${
                              isEn ? 'left-0' : 'right-0'
                            } z-40 w-80 rounded-xl border shadow-2xl p-2.5 space-y-2 ${
                              isLightMode
                                ? 'bg-white border-slate-200 text-slate-900'
                                : 'bg-slate-900 border-slate-700 text-slate-100'
                            }`}
                          >
                            <div className="relative">
                              <Search
                                className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 ${
                                  isEn ? 'left-2.5' : 'right-2.5'
                                } ${textMuted}`}
                              />
                              <input
                                type="text"
                                value={deptSearchText}
                                onChange={(e) => setDeptSearchText(e.target.value)}
                                placeholder={
                                  isEn ? 'Search departments...' : 'جستجو در نام دپارتمان‌ها...'
                                }
                                className={`w-full py-1.5 rounded-lg text-xs ${
                                  isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'
                                } ${inputCls}`}
                              />
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[11px] px-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const allNames = overview.facets.departments.map((d) => d.name);
                                  if (noDeptAssetsCount > 0) allNames.push('__no_dept__');
                                  setSelectedDeptFilters(allNames);
                                }}
                                className="text-teal-500 hover:underline font-semibold cursor-pointer"
                              >
                                {isEn ? 'Select All' : 'انتخاب همه'}
                              </button>
                              <span className={textMuted}>
                                {isEn
                                  ? `${selectedDeptFilters.length} selected`
                                  : `${selectedDeptFilters.length} انتخاب‌شده`}
                              </span>
                              <button
                                type="button"
                                onClick={() => setSelectedDeptFilters([])}
                                className="text-rose-500 hover:underline font-semibold cursor-pointer"
                              >
                                {isEn ? 'Clear All' : 'پاک کردن همه'}
                              </button>
                            </div>

                            <div className="max-h-60 overflow-y-auto space-y-0.5 pe-0.5">
                              {overview.facets.departments
                                .filter((d) =>
                                  deptSearchText.trim()
                                    ? d.name
                                        .toLowerCase()
                                        .includes(deptSearchText.trim().toLowerCase())
                                    : true
                                )
                                .map((d) => {
                                  const checked = selectedDeptFilters.some(
                                    (x) => x.toLowerCase() === d.name.toLowerCase()
                                  );
                                  return (
                                    <button
                                      key={d.name}
                                      type="button"
                                      onClick={() => toggleDepartmentFilter(d.name)}
                                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-start transition cursor-pointer ${
                                        checked
                                          ? isLightMode
                                            ? 'bg-teal-50 text-teal-900 font-semibold'
                                            : 'bg-teal-500/15 text-teal-200 font-semibold'
                                          : isLightMode
                                          ? 'hover:bg-slate-100'
                                          : 'hover:bg-slate-800/70'
                                      }`}
                                    >
                                      <span className="flex items-center gap-2 min-w-0">
                                        <span
                                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                            checked
                                              ? 'bg-teal-600 border-teal-600 text-white'
                                              : isLightMode
                                              ? 'border-slate-300 bg-white'
                                              : 'border-slate-600 bg-slate-950'
                                          }`}
                                        >
                                          {checked && <Check className="w-3 h-3" />}
                                        </span>
                                        <span className="truncate">{d.name}</span>
                                      </span>
                                      <span
                                        className={`font-mono text-[11px] tabular-nums shrink-0 ${textMuted}`}
                                      >
                                        {d.count}
                                      </span>
                                    </button>
                                  );
                                })}

                              {noDeptAssetsCount > 0 &&
                                (!deptSearchText.trim() ||
                                  (isEn ? 'no department' : 'بدون دپارتمان').includes(
                                    deptSearchText.trim().toLowerCase()
                                  )) && (
                                  <button
                                    type="button"
                                    onClick={() => toggleDepartmentFilter('__no_dept__')}
                                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-start transition cursor-pointer ${
                                      selectedDeptFilters.includes('__no_dept__')
                                        ? isLightMode
                                          ? 'bg-teal-50 text-teal-900 font-semibold'
                                          : 'bg-teal-500/15 text-teal-200 font-semibold'
                                        : isLightMode
                                        ? 'hover:bg-slate-100'
                                        : 'hover:bg-slate-800/70'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                          selectedDeptFilters.includes('__no_dept__')
                                            ? 'bg-teal-600 border-teal-600 text-white'
                                            : isLightMode
                                            ? 'border-slate-300 bg-white'
                                            : 'border-slate-600 bg-slate-950'
                                        }`}
                                      >
                                        {selectedDeptFilters.includes('__no_dept__') && (
                                          <Check className="w-3 h-3" />
                                        )}
                                      </span>
                                      <span className="truncate italic">
                                        {isEn ? 'No Department Assigned' : 'بدون دپارتمان'}
                                      </span>
                                    </span>
                                    <span
                                      className={`font-mono text-[11px] tabular-nums shrink-0 ${textMuted}`}
                                    >
                                      {noDeptAssetsCount}
                                    </span>
                                  </button>
                                )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <span className={`font-mono tabular-nums ${textMuted}`}>
                      {isEn
                        ? `Showing ${filteredAssets.length} of ${overview.loadedCount} loaded assets`
                        : `نمایش ${filteredAssets.length} از ${overview.loadedCount} دارایی`}
                      {serverSearchQuery
                        ? isEn
                          ? ` · SDP Server Filter: "${serverSearchQuery}"`
                          : ` · جستجوی سرور SDP: «${serverSearchQuery}»`
                        : ''}
                    </span>
                  </div>

                  {searchMode === 'code' && filteredAssets.length === 1 && (
                    <button
                      type="button"
                      onClick={() => void handleInspectAsset(filteredAssets[0])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>
                        {isEn
                          ? `Inspect Custody History (${filteredAssets[0].assetTag || filteredAssets[0].name})`
                          : `مشاهده زنجیره تحویل و مالکین قبلی (${filteredAssets[0].assetTag || filteredAssets[0].name})`}
                      </span>
                    </button>
                  )}
                </div>

                {/* Active Selected Departments Chip Strip */}
                {selectedDeptFilters.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className={`font-medium ${textMuted}`}>
                      {isEn ? 'Selected departments:' : 'دپارتمان‌های انتخاب‌شده:'}
                    </span>
                    {selectedDeptFilters.map((dept) => {
                      const label =
                        dept === '__no_dept__'
                          ? isEn
                            ? 'No Department'
                            : 'بدون دپارتمان'
                          : dept;
                      return (
                        <button
                          key={dept}
                          type="button"
                          onClick={() => toggleDepartmentFilter(dept)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-medium cursor-pointer transition ${
                            isLightMode
                              ? 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                              : 'bg-teal-500/15 border-teal-500/35 text-teal-300 hover:bg-teal-500/25'
                          }`}
                        >
                          <span>{label}</span>
                          <X className="w-3 h-3" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Workspace View Switcher Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className={`inline-flex rounded-xl border p-1 ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              {[
                {
                  id: 'register' as AssetWorkspaceTab,
                  label: isEn
                    ? `Asset Register (${filteredAssets.length})`
                    : `لیست دارایی‌ها (${filteredAssets.length})`,
                  icon: Boxes,
                },
                {
                  id: 'by_user' as AssetWorkspaceTab,
                  label: isEn
                    ? `By User (${groupedByUser.length})`
                    : `تفکیک بر اساس کاربر (${groupedByUser.length})`,
                  icon: UserCheck,
                },
                {
                  id: 'by_type' as AssetWorkspaceTab,
                  label: isEn
                    ? `By Asset Type (${groupedByType.length})`
                    : `تفکیک بر اساس نوع دارایی (${groupedByType.length})`,
                  icon: Tag,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = workspaceTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setWorkspaceTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-teal-600 text-white'
                        : isLightMode
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {selectedUserFilter && selectedUserFilter !== '__unassigned__' && groupedByUser[0] && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportUserHandover(groupedByUser[0], 'html')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${btnSecondaryCls}`}
                >
                  <FileCode2 className="w-3.5 h-3.5 text-teal-500" />
                  <span>
                    {isEn
                      ? `User Handover HTML (${groupedByUser[0].name})`
                      : `برگه تحویل HTML (${groupedByUser[0].name})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportUserHandover(groupedByUser[0], 'print')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${btnSecondaryCls}`}
                >
                  <Printer className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{isEn ? 'Print User Sheet' : 'چاپ برگه کاربر'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Empty Filtered State */}
          {filteredAssets.length === 0 ? (
            <div className={`rounded-xl border p-10 text-center space-y-3 ${surfaceBg}`}>
              <Search className="w-10 h-10 mx-auto text-slate-400 opacity-70" />
              <div className={`text-sm font-semibold ${textPrimary}`}>
                {isEn ? 'No matching assets found' : 'هیچ دارایی مطابق جستجو یا فیلتر فعلی یافت نشد'}
              </div>
              <p className={`text-xs max-w-md mx-auto ${textMuted}`}>
                {isEn
                  ? 'Try clearing filters or click "Query SDP" to run the search directly against ManageEngine ServiceDesk Plus server.'
                  : 'فیلترها را تغییر دهید یا با کلیک روی دکمه «جستجو در SDP»، عبارت مورد نظر را مستقیماً از سرور ManageEngine استعلام بگیرید.'}
              </p>
              <div className="flex items-center justify-center gap-2">
                {searchText.trim() && (
                  <button
                    type="button"
                    onClick={handleServerSearch}
                    className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    {isEn ? 'Query ManageEngine Server' : 'استعلام مستقیم از سرور SDP'}
                  </button>
                )}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${btnSecondaryCls}`}
                  >
                    {isEn ? 'Reset Filters' : 'پاک کردن فیلترها'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* TAB 1: ASSET REGISTER TABLE */}
              {workspaceTab === 'register' && (
                <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className={tableHeaderCls}>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSortBy(sortBy === 'tag_asc' ? 'name_asc' : 'tag_asc')}
                              className="inline-flex items-center gap-1 hover:text-teal-500 cursor-pointer"
                            >
                              <span>{isEn ? 'Code / Tag' : 'کد / تگ دارایی'}</span>
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {isEn ? 'Asset Name' : 'نام دارایی'}
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {isEn ? 'Model / Brand' : 'مدل / سازنده'}
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {isEn ? 'Type / Product' : 'نوع / محصول'}
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {isEn ? 'Current Custodian' : 'تحویل‌گیرنده فعلی'}
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {isEn ? 'Dept / Site' : 'واحد / محل'}
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {isEn ? 'Serial / IP' : 'سریال / IP'}
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {isEn ? 'State' : 'وضعیت'}
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold whitespace-nowrap">
                            {isEn ? 'Custody & Actions' : 'سوابق تحویل'}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedAssets.map((asset) => {
                          const resolvedModel = resolveAssetModel(asset);
                          const resolvedMfg = resolveAssetManufacturer(asset);
                          return (
                            <tr
                              key={asset.id}
                              onClick={() => void handleInspectAsset(asset)}
                              className={`transition cursor-pointer ${rowHoverCls}`}
                            >
                              <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap font-semibold">
                                <span className="text-teal-500">
                                  {asset.assetTag || asset.barcode || `#${asset.id}`}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 max-w-[230px]">
                                <div className={`font-semibold truncate ${textPrimary}`}>
                                  {asset.name}
                                </div>
                                {asset.barcode && asset.barcode !== asset.assetTag && (
                                  <div className={`text-[10.5px] font-mono truncate ${textMuted}`}>
                                    {asset.barcode}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 max-w-[210px]">
                                <div className={`font-medium truncate ${textPrimary}`}>
                                  {resolvedModel || '—'}
                                </div>
                                {resolvedMfg && (
                                  <div className={`text-[11px] truncate ${textMuted}`}>
                                    {resolvedMfg}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTypeFilter(asset.assetType);
                                    setWorkspaceTab('by_type');
                                  }}
                                  className="text-start hover:text-teal-500 cursor-pointer"
                                  title={
                                    isEn
                                      ? `See everyone holding "${asset.assetType}"`
                                      : `مشاهده تمام دارندگان «${asset.assetType}»`
                                  }
                                >
                                  <div className="font-medium">{asset.assetType}</div>
                                  {asset.productName && asset.productName !== asset.assetType && (
                                    <div className={`text-[11px] ${textMuted}`}>{asset.productName}</div>
                                  )}
                                </button>
                              </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {asset.assignedUser.isAssigned ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedUserFilter(asset.assignedUser.name);
                                  }}
                                  className="text-start hover:text-teal-500 cursor-pointer"
                                  title={
                                    isEn
                                      ? `Filter all assets of ${asset.assignedUser.name}`
                                      : `مشاهده تمام دارایی‌های ${asset.assignedUser.name}`
                                  }
                                >
                                  <div className={`font-semibold ${textPrimary}`}>
                                    {asset.assignedUser.name}
                                  </div>
                                  {asset.assignedUser.email && (
                                    <div className={`text-[11px] font-mono ${textMuted}`}>
                                      {asset.assignedUser.email}
                                    </div>
                                  )}
                                </button>
                              ) : (
                                <span className={textMuted}>
                                  {isEn ? 'Unassigned' : 'بدون تحویل‌گیرنده'}
                                </span>
                              )}
                              {asset.pastHolders && asset.pastHolders.length > 0 && (
                                <div className={`text-[10.5px] mt-0.5 truncate max-w-[200px] ${textMuted}`}>
                                  {isEn ? 'Prior:' : 'قبلی:'} {asset.pastHolders.slice(0, 2).join(', ')}
                                  {asset.pastHolders.length > 2 ? ` (+${asset.pastHolders.length - 2})` : ''}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div>{asset.department || '—'}</div>
                              {(asset.site || asset.location) && (
                                <div className={`text-[11px] ${textMuted}`}>
                                  {[asset.site, asset.location].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                              <div>{asset.serialNumber || '—'}</div>
                              {asset.ipAddress && (
                                <div className={`text-[11px] ${textMuted}`}>{asset.ipAddress}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 font-semibold ${stateTextTone(
                                  asset.state.bucket,
                                  isLightMode
                                )}`}
                              >
                                <span
                                  className={`w-2 h-2 rounded-full ${stateIndicatorTone(
                                    asset.state.bucket
                                  )}`}
                                />
                                <span>{asset.state.name}</span>
                              </span>
                            </td>
                              <td
                                className="py-2.5 px-3 text-end whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => void handleInspectAsset(asset)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                                >
                                  <History className="w-3 h-3 text-teal-500" />
                                  <span>{isEn ? 'Custody & Details' : 'سوابق تحویل'}</span>
                                  {(asset.transferCount || 0) > 0 && (
                                    <span className="font-mono text-[10px] px-1 rounded bg-teal-500/15 text-teal-500">
                                      {asset.transferCount}
                                    </span>
                                  )}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Table Pagination Footer */}
                  <div
                    className={`px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`font-mono tabular-nums ${textMuted}`}>
                        {isEn
                          ? `Rows ${(safeTablePage - 1) * tablePageSize + 1}–${Math.min(
                              filteredAssets.length,
                              safeTablePage * tablePageSize
                            )} of ${filteredAssets.length.toLocaleString('en-US')}`
                          : `ردیف ${(safeTablePage - 1) * tablePageSize + 1} تا ${Math.min(
                              filteredAssets.length,
                              safeTablePage * tablePageSize
                            )} از ${filteredAssets.length.toLocaleString('fa-IR')}`}
                      </span>
                      <select
                        value={tablePageSize}
                        onChange={(e) => {
                          setTablePageSize(Number(e.target.value) || 100);
                          setTablePage(1);
                        }}
                        className={`px-2 py-1 rounded-lg text-xs font-mono tabular-nums ${inputCls}`}
                        aria-label={isEn ? 'Rows per page' : 'تعداد در صفحه'}
                      >
                        <option value={50}>50 / {isEn ? 'page' : 'صفحه'}</option>
                        <option value={100}>100 / {isEn ? 'page' : 'صفحه'}</option>
                        <option value={250}>250 / {isEn ? 'page' : 'صفحه'}</option>
                        <option value={500}>500 / {isEn ? 'page' : 'صفحه'}</option>
                      </select>
                    </div>

                    {totalTablePages > 1 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeTablePage <= 1}
                          onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 ${btnSecondaryCls}`}
                        >
                          {isEn ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          <span>{isEn ? 'Prev' : 'قبلی'}</span>
                        </button>
                        <span className={`px-2 font-mono tabular-nums ${textPrimary}`}>
                          {safeTablePage} / {totalTablePages}
                        </span>
                        <button
                          type="button"
                          disabled={safeTablePage >= totalTablePages}
                          onClick={() => setTablePage((p) => Math.min(totalTablePages, p + 1))}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 ${btnSecondaryCls}`}
                        >
                          <span>{isEn ? 'Next' : 'بعدی'}</span>
                          {isEn ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: GROUPED BY USER (CUSTODIANS & ASSETS) */}
              {workspaceTab === 'by_user' && (
                <div className="space-y-3">
                  {visibleUserGroups.map((grp) => {
                    const isOpen =
                      expandedGroups[`u:${grp.key}`] !== undefined
                        ? expandedGroups[`u:${grp.key}`]
                        : groupedByUser.length <= 8;
                    return (
                      <div key={grp.key} className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
                        <div
                          className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                            isLightMode ? 'bg-slate-50/70' : 'bg-slate-950/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedGroups((prev) => ({
                                ...prev,
                                [`u:${grp.key}`]: !isOpen,
                              }))
                            }
                            className="flex items-center gap-2.5 text-start min-w-0 cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-teal-500 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <UserCheck
                              className={`w-4 h-4 shrink-0 ${
                                grp.isAssigned ? 'text-teal-500' : 'text-slate-400'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-sm font-bold ${textPrimary}`}>{grp.name}</span>
                                {grp.department && (
                                  <span className={`text-xs ${textMuted}`}>· {grp.department}</span>
                                )}
                                {grp.email && (
                                  <span className={`text-xs font-mono ${textMuted}`}>
                                    · {grp.email}
                                  </span>
                                )}
                              </div>
                              <div className={`text-[11px] mt-0.5 ${textMuted}`}>
                                {grp.typeCounts.map((tc) => `${tc.type} (${tc.count})`).join(' · ')}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-xs font-mono tabular-nums font-bold px-2.5 py-1 rounded-lg border ${
                                isLightMode
                                  ? 'bg-white border-slate-200 text-slate-800'
                                  : 'bg-slate-900 border-slate-700 text-slate-100'
                              }`}
                            >
                              {grp.assets.length} {isEn ? 'assets' : 'قلم'}
                            </span>

                            {onInvestigateAdUser && grp.isAssigned && (
                              <button
                                type="button"
                                onClick={() => {
                                  const candidate = grp.email?.split('@')[0] || grp.name;
                                  onInvestigateAdUser(candidate);
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                              >
                                <ExternalLink className="w-3 h-3 text-teal-500" />
                                <span>{isEn ? 'AD Audit' : 'بررسی AD'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleExportUserHandover(grp, 'html')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                            >
                              <FileCode2 className="w-3 h-3 text-teal-500" />
                              <span>{isEn ? 'Handover HTML' : 'خروجی HTML'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleExportUserHandover(grp, 'print')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                            >
                              <Printer className="w-3 h-3 text-indigo-400" />
                              <span>{isEn ? 'Print' : 'چاپ'}</span>
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="overflow-x-auto border-t border-slate-200/70 dark:border-slate-800">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className={tableHeaderCls}>
                                  <th className="py-2 px-3 text-start">{isEn ? 'Code / Tag' : 'کد / تگ'}</th>
                                  <th className="py-2 px-3 text-start">{isEn ? 'Asset Name' : 'نام دارایی'}</th>
                                  <th className="py-2 px-3 text-start">{isEn ? 'Type' : 'نوع'}</th>
                                  <th className="py-2 px-3 text-start">{isEn ? 'Model' : 'مدل'}</th>
                                  <th className="py-2 px-3 text-start">{isEn ? 'Serial / IP' : 'سریال / IP'}</th>
                                  <th className="py-2 px-3 text-start">{isEn ? 'State' : 'وضعیت'}</th>
                                  <th className="py-2 px-3 text-end">{isEn ? 'Custody' : 'سوابق'}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {grp.assets.map((item) => {
                                  const itemModel = resolveAssetModel(item);
                                  const itemMfg = resolveAssetManufacturer(item);
                                  return (
                                    <tr
                                      key={item.id}
                                      onClick={() => void handleInspectAsset(item)}
                                      className={`cursor-pointer ${rowHoverCls}`}
                                    >
                                      <td className="py-2 px-3 font-mono font-semibold text-teal-500 whitespace-nowrap">
                                        {item.assetTag || item.barcode || `#${item.id}`}
                                      </td>
                                      <td className="py-2 px-3 font-semibold">{item.name}</td>
                                      <td className="py-2 px-3">{item.assetType}</td>
                                      <td className="py-2 px-3">
                                        {[itemMfg, itemModel].filter(Boolean).join(' · ') || '—'}
                                      </td>
                                      <td className="py-2 px-3 font-mono">
                                        {item.serialNumber || '—'}
                                        {item.ipAddress ? ` · ${item.ipAddress}` : ''}
                                      </td>
                                    <td className="py-2 px-3 whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center gap-1.5 font-semibold ${stateTextTone(
                                          item.state.bucket,
                                          isLightMode
                                        )}`}
                                      >
                                        <span
                                          className={`w-2 h-2 rounded-full ${stateIndicatorTone(
                                            item.state.bucket
                                          )}`}
                                        />
                                        <span>{item.state.name}</span>
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 text-end">
                                      <span className="inline-flex items-center gap-1 text-teal-500 font-semibold">
                                        <History className="w-3 h-3" />
                                        <span>{isEn ? 'Trace' : 'ردیابی'}</span>
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {groupedByUser.length > visibleUserGroupsCount && (
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleUserGroupsCount((c) => c + 60)}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${btnSecondaryCls}`}
                      >
                        {isEn
                          ? `Show 60 more users (${groupedByUser.length - visibleUserGroupsCount} remaining)`
                          : `نمایش ۶۰ کاربر بعدی (${groupedByUser.length - visibleUserGroupsCount} مورد باقی‌مانده)`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisibleUserGroupsCount(groupedByUser.length)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${btnSecondaryCls}`}
                      >
                        {isEn ? 'Show All' : 'نمایش همه'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: GROUPED BY ASSET TYPE (WHO HOLDS EACH ASSET TYPE) */}
              {workspaceTab === 'by_type' && (
                <div className="space-y-3">
                  {visibleTypeGroups.map((tp) => {
                    const isOpen =
                      expandedGroups[`t:${tp.key}`] !== undefined
                        ? expandedGroups[`t:${tp.key}`]
                        : groupedByType.length <= 8;
                    return (
                      <div key={tp.key} className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
                        <div
                          className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                            isLightMode ? 'bg-slate-50/70' : 'bg-slate-950/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedGroups((prev) => ({
                                ...prev,
                                [`t:${tp.key}`]: !isOpen,
                              }))
                            }
                            className="flex items-center gap-2.5 text-start min-w-0 cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-teal-500 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <Tag className="w-4 h-4 text-teal-500 shrink-0" />
                            <div>
                              <div className={`text-sm font-bold ${textPrimary}`}>{tp.typeName}</div>
                              <div className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                                {isEn
                                  ? `Total: ${tp.total} · In Use: ${tp.inUse} · In Store: ${tp.inStore} · Holders: ${tp.holders.length}`
                                  : `کل: ${tp.total} · در حال استفاده: ${tp.inUse} · انبار: ${tp.inStore} · دارندگان: ${tp.holders.length}`}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleExportTypeAllocation(tp, 'html')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                            >
                              <FileCode2 className="w-3 h-3 text-teal-500" />
                              <span>{isEn ? 'Holders HTML' : 'خروجی HTML'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportTypeAllocation(tp, 'print')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                            >
                              <Printer className="w-3 h-3 text-indigo-400" />
                              <span>{isEn ? 'Print' : 'چاپ'}</span>
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="overflow-x-auto border-t border-slate-200/70 dark:border-slate-800">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className={tableHeaderCls}>
                                  <th className="py-2 px-3 text-start">
                                    {isEn ? 'User / Custodian' : 'نام کاربر / تحویل‌گیرنده'}
                                  </th>
                                  <th className="py-2 px-3 text-start">{isEn ? 'Dept' : 'واحد'}</th>
                                  <th className="py-2 px-3 text-start">{isEn ? 'Qty' : 'تعداد'}</th>
                                  <th className="py-2 px-3 text-start">
                                    {isEn ? 'Assigned Units (Click to Trace Custody)' : 'اقلام تخصیص‌یافته (کلیک برای سوابق تحویل)'}
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {tp.holders.map((holder) => (
                                  <tr key={holder.userName} className={rowHoverCls}>
                                    <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedUserFilter(
                                            holder.items[0]?.assignedUser.isAssigned
                                              ? holder.userName
                                              : '__unassigned__'
                                          );
                                          setWorkspaceTab('register');
                                        }}
                                        className="hover:text-teal-500 cursor-pointer"
                                      >
                                        {holder.userName}
                                      </button>
                                    </td>
                                    <td className={`py-2.5 px-3 whitespace-nowrap ${textMuted}`}>
                                      {holder.dept || '—'}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                                      {holder.items.length}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="flex flex-wrap gap-1.5">
                                        {holder.items.map((unit) => (
                                          <button
                                            key={unit.id}
                                            type="button"
                                            onClick={() => void handleInspectAsset(unit)}
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition cursor-pointer hover:border-teal-500 ${subSurfaceBg}`}
                                          >
                                            <span className="font-mono font-semibold text-teal-500">
                                              {unit.assetTag || unit.barcode || `#${unit.id}`}
                                            </span>
                                            <span>· {unit.name}</span>
                                            {unit.serialNumber && (
                                              <span className={`font-mono ${textMuted}`}>
                                                (S/N: {unit.serialNumber})
                                              </span>
                                            )}
                                          </button>
                                        ))}
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {groupedByType.length > visibleTypeGroupsCount && (
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleTypeGroupsCount((c) => c + 60)}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${btnSecondaryCls}`}
                      >
                        {isEn
                          ? `Show 60 more asset types (${groupedByType.length - visibleTypeGroupsCount} remaining)`
                          : `نمایش ۶۰ نوع بعدی (${groupedByType.length - visibleTypeGroupsCount} مورد باقی‌مانده)`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisibleTypeGroupsCount(groupedByType.length)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${btnSecondaryCls}`}
                      >
                        {isEn ? 'Show All' : 'نمایش همه'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Universal Modal: Asset Dossier & Custody History ("دست کی یا کیا بوده") */}
      {selectedAsset &&
        !isDetailMinimized &&
        createPortal(
          <div
            className="fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5"
            dir={isEn ? 'ltr' : 'rtl'}
            onClick={handleCloseDetailModal}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`flex flex-col border shadow-2xl overflow-hidden transition-all ${
                isDetailMaximized
                  ? 'w-full h-full rounded-none'
                  : 'w-full max-w-4xl max-h-full rounded-2xl'
              } ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
            >
              {/* Modal Header: Export + Universal 3-Button Controls (Minimize, Maximize, Close) */}
              <div
                className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <History className="w-4 h-4 text-teal-500 shrink-0" />
                    <span className="font-mono text-xs font-bold text-teal-500">
                      {selectedAsset.assetTag || selectedAsset.barcode || `#${selectedAsset.id}`}
                    </span>
                    <span className={`text-sm font-bold truncate ${textPrimary}`}>
                      {selectedAsset.name}
                    </span>
                  </div>
                  <div className={`text-[11px] mt-0.5 ${textMuted}`}>
                    {selectedAsset.assetType}
                    {selectedAsset.serialNumber ? ` · S/N: ${selectedAsset.serialNumber}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleExportSingleAssetCustody('html')}
                    className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-teal-500" />
                    <span>{isEn ? 'HTML' : 'HTML'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportSingleAssetCustody('print')}
                    className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${btnSecondaryCls}`}
                  >
                    <Printer className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{isEn ? 'Print' : 'چاپ'}</span>
                  </button>

                  {/* Minimize to ToolsDock */}
                  <button
                    type="button"
                    onClick={handleMinimizeDetailModal}
                    title={isEn ? 'Minimize' : 'کوچک کردن'}
                    className={`p-1.5 rounded-lg border transition cursor-pointer ${
                      isLightMode
                        ? 'border-slate-200 text-slate-600 hover:bg-slate-200/70'
                        : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Minus className="w-4 h-4" />
                  </button>

                  {/* Fullscreen Toggle */}
                  <button
                    type="button"
                    onClick={() => setIsDetailMaximized((v) => !v)}
                    title={isEn ? 'Toggle Fullscreen' : 'تمام‌صفحه'}
                    className={`p-1.5 rounded-lg border transition cursor-pointer ${
                      isLightMode
                        ? 'border-slate-200 text-slate-600 hover:bg-slate-200/70'
                        : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {isDetailMaximized ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>

                  {/* Close */}
                  <button
                    type="button"
                    onClick={handleCloseDetailModal}
                    title={isEn ? 'Close' : 'بستن'}
                    className={`p-1.5 rounded-lg border transition cursor-pointer ${
                      isLightMode
                        ? 'border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600'
                        : 'border-slate-700 text-slate-300 hover:bg-rose-950/40 hover:text-rose-400'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-5">
                {/* Asset Snapshot Summary */}
                {(() => {
                  const activeAsset = assetDetail?.asset || selectedAsset;
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                        <div className={`text-[11px] ${textMuted}`}>
                          {isEn ? 'Current Holder' : 'تحویل‌گیرنده فعلی'}
                        </div>
                        <div className={`text-xs font-bold mt-1 ${textPrimary}`}>
                          {activeAsset.assignedUser.isAssigned
                            ? activeAsset.assignedUser.name
                            : isEn
                            ? 'Unassigned'
                            : 'بدون تحویل‌گیرنده'}
                        </div>
                        {activeAsset.assignedUser.email && (
                          <div className={`text-[10.5px] font-mono mt-0.5 truncate ${textMuted}`}>
                            {activeAsset.assignedUser.email}
                          </div>
                        )}
                      </div>
                      <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                        <div className={`text-[11px] ${textMuted}`}>{isEn ? 'State' : 'وضعیت'}</div>
                        <div
                          className={`text-xs font-bold mt-1 inline-flex items-center gap-1.5 ${stateTextTone(
                            activeAsset.state.bucket,
                            isLightMode
                          )}`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${stateIndicatorTone(
                              activeAsset.state.bucket
                            )}`}
                          />
                          <span>{activeAsset.state.name}</span>
                        </div>
                        <div className={`text-[10.5px] mt-0.5 ${textMuted}`}>
                          {[activeAsset.department, activeAsset.site].filter(Boolean).join(' · ') ||
                            '—'}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                        <div className={`text-[11px] ${textMuted}`}>
                          {isEn ? 'Serial / Code' : 'سریال / کد دارایی'}
                        </div>
                        <div className={`text-xs font-mono font-bold mt-1 ${textPrimary}`}>
                          {activeAsset.serialNumber || '—'}
                        </div>
                        <div className={`text-[10.5px] font-mono mt-0.5 ${textMuted}`}>
                          {activeAsset.assetTag || activeAsset.barcode || `#${activeAsset.id}`}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                        <div className={`text-[11px] ${textMuted}`}>
                          {isEn ? 'Acquisition / Warranty' : 'خرید / گارانتی'}
                        </div>
                        <div className={`text-xs font-mono font-bold mt-1 ${textPrimary}`}>
                          {formatDisplayDate(
                            activeAsset.acquisitionDate,
                            activeAsset.acquisitionDisplay,
                            isEn
                          )}
                        </div>
                        <div className={`text-[10.5px] font-mono mt-0.5 ${textMuted}`}>
                          {isEn ? 'Warranty:' : 'گارانتی:'}{' '}
                          {formatDisplayDate(
                            activeAsset.warrantyExpiry,
                            activeAsset.warrantyDisplay,
                            isEn
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Live Custody Loading / Error / Authentic History */}
                {detailLoading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                    <span>
                      {isEn
                        ? 'Querying ManageEngine SDP asset record & audit custody history...'
                        : 'در حال دریافت سوابق تحویل و مالکیت قبلی از ManageEngine ServiceDesk Plus...'}
                    </span>
                  </div>
                ) : detailError ? (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-400">
                    {detailError}
                  </div>
                ) : (
                  assetDetail && (
                    <>
                      {assetDetail.warnings.length > 0 && (
                        <div
                          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                            isLightMode
                              ? 'bg-amber-50 border-amber-200 text-amber-900'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                          }`}
                        >
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            {assetDetail.warnings.map((w, idx) => (
                              <div key={idx}>
                                {!isEn && w.startsWith('ManageEngine SDP live lookup unavailable')
                                  ? 'ارتباط لحظه‌ای با سرور ManageEngine SDP برقرار نشد؛ اطلاعات و سوابق تحویل ذخیره‌شده از دیتابیس داخلی پنل نمایش داده می‌شوند.'
                                  : w}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Custody & Ownership Chain ("دست کی یا کیا بوده") */}
                      <div className={`rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}>
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className={`text-xs font-bold flex items-center gap-2 ${textPrimary}`}>
                            <ArrowRightLeft className="w-4 h-4 text-teal-500" />
                            <span>
                              {isEn
                                ? `Custody & Ownership History (${assetDetail.previousHolders.length})`
                                : `سوابق تحویل و مالکین دارایی (${assetDetail.previousHolders.length})`}
                            </span>
                          </div>
                          <span className={`text-[11px] font-mono ${textMuted}`}>
                            {isEn ? 'Source:' : 'منبع:'}{' '}
                            {assetDetail.historySource === 'panel_sync_diff'
                              ? isEn
                                ? 'Panel DB Sync Custody Tracker'
                                : 'ردیاب همگام‌سازی دیتابیس پنل'
                              : assetDetail.historySource === 'audit_history' ||
                                assetDetail.historySource === 'history' ||
                                assetDetail.historySource === 'inline'
                              ? isEn
                                ? 'ManageEngine Audit History'
                                : 'تاریخچه ممیزی ManageEngine'
                              : assetDetail.historySource === 'cmdb_history'
                              ? isEn
                                ? 'ManageEngine CMDB History'
                                : 'تاریخچه CMDB در ManageEngine'
                              : isEn
                              ? 'Panel Sync Custody Tracker'
                              : 'ردیاب همگام‌سازی پنل'}
                          </span>
                        </div>

                        {assetDetail.previousHolders.length === 0 ? (
                          <div
                            className={`rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
                              assetDetail.historyProbeInfo?.reason === 'permission_denied'
                                ? isLightMode
                                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                                  : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                                : isLightMode
                                ? 'bg-slate-50 border-slate-200 text-slate-600'
                                : 'bg-slate-900/60 border-slate-800 text-slate-300'
                            }`}
                          >
                            {assetDetail.historyProbeInfo?.reason === 'permission_denied'
                              ? isEn
                                ? `The configured ManageEngine API key does not have permission to read Asset Audit History (HTTP ${assetDetail.historyProbeInfo.httpCode || 403}). Future custodian changes detected across syncs are automatically recorded here.`
                                : `کلید API تنظیم‌شده در ManageEngine فاقد مجوز خواندن سابقه ممیزی دارایی است (کد ${assetDetail.historyProbeInfo.httpCode || 403}). با این حال جابجایی‌های کاربر در همگام‌سازی‌های پنل به‌طور خودکار در اینجا ثبت می‌شوند.`
                              : assetDetail.historySupported
                              ? isEn
                                ? 'No previous user reassignment events recorded for this asset.'
                                : 'هیچ سابقه تغییر تحویل‌گیرنده قبلی برای این دارایی ثبت نشده است.'
                              : isEn
                              ? 'This ManageEngine ServiceDesk Plus build does not expose an Asset Audit History REST API endpoint. Any custodian transfers detected across background/manual syncs are automatically captured and preserved in the panel database.'
                              : 'نسخه فعلی ManageEngine ServiceDesk Plus سابقه ممیزی دارایی (Audit History) را از طریق REST API ارائه نمی‌دهد. تمامی جابجایی‌ها و تغییرات تحویل‌گیرنده در همگام‌سازی‌های پنل به‌طور خودکار در دیتابیس داخلی ثبت و نگهداری می‌شوند.'}
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className={tableHeaderCls}>
                                  <th className="py-2 px-2.5 text-start">#</th>
                                  <th className="py-2 px-2.5 text-start">
                                    {isEn ? 'Holder / Custodian' : 'تحویل‌گیرنده'}
                                  </th>
                                  <th className="py-2 px-2.5 text-start">
                                    {isEn ? 'From' : 'از تاریخ'}
                                  </th>
                                  <th className="py-2 px-2.5 text-start">
                                    {isEn ? 'Until' : 'تا تاریخ'}
                                  </th>
                                  <th className="py-2 px-2.5 text-start">
                                    {isEn ? 'Changed By' : 'تغییردهنده'}
                                  </th>
                                  <th className="py-2 px-2.5 text-start">
                                    {isEn ? 'Details' : 'توضیحات'}
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {assetDetail.previousHolders.map((h, i) => (
                                  <tr key={`${h.holderName}-${i}`} className={rowHoverCls}>
                                    <td className="py-2 px-2.5 font-mono">{i + 1}</td>
                                    <td className="py-2 px-2.5 font-semibold">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span>{h.holderName}</span>
                                        {h.source === 'panel_sync_diff' && (
                                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-500">
                                            {isEn ? 'Sync Diff' : 'همگام‌سازی'}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2.5 font-mono whitespace-nowrap">
                                      {h.fromDisplay || '—'}
                                    </td>
                                    <td className="py-2 px-2.5 font-mono whitespace-nowrap">
                                      {h.untilDisplay === 'CURRENT'
                                        ? isEn
                                          ? 'Current'
                                          : 'تاکنون (فعلی)'
                                        : h.untilDisplay || '—'}
                                    </td>
                                    <td className="py-2 px-2.5">{h.changedBy || '—'}</td>
                                    <td className="py-2 px-2.5">{h.details || '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      {/* Additional Asset Specs & Custom Fields */}
                      {assetDetail.rawFields.length > 0 && (
                        <div className={`rounded-xl border p-4 space-y-2.5 ${subSurfaceBg}`}>
                          <div className={`text-xs font-bold ${textPrimary}`}>
                            {isEn ? 'Technical & Custom Asset Attributes' : 'مشخصات فنی و فیلدهای تکمیلی'}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {assetDetail.rawFields.map((rf, i) => (
                              <div
                                key={`${rf.label}-${i}`}
                                className={`rounded-lg border px-3 py-2 ${surfaceBg}`}
                              >
                                <div className={`text-[10.5px] ${textMuted}`}>{rf.label}</div>
                                <div className="text-xs font-medium mt-0.5 break-words">
                                  {rf.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Full Audit Events Timeline */}
                      {assetDetail.allHistoryEvents.length > 0 && (
                        <div className={`rounded-xl border p-4 space-y-2.5 ${subSurfaceBg}`}>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className={`text-xs font-bold flex items-center gap-2 ${textPrimary}`}>
                              <Clock className="w-4 h-4 text-indigo-400" />
                              <span>
                                {isEn
                                  ? `Full Audit Log (${assetDetail.allHistoryEvents.length})`
                                  : `گزارش کامل تغییرات ثبت‌شده (${assetDetail.allHistoryEvents.length})`}
                              </span>
                            </div>

                            <div className="inline-flex items-center gap-1 text-[11px]">
                              <button
                                type="button"
                                onClick={() => setAuditFilterMode('custody')}
                                className={`px-2 py-1 rounded-md border font-semibold cursor-pointer ${
                                  auditFilterMode === 'custody'
                                    ? 'bg-teal-600 border-teal-600 text-white'
                                    : btnSecondaryCls
                                }`}
                              >
                                {isEn
                                  ? `Custody Only (${assetDetail.custodyTimeline.length})`
                                  : `فقط تغییرات تحویل (${assetDetail.custodyTimeline.length})`}
                              </button>
                              <button
                                type="button"
                                onClick={() => setAuditFilterMode('all')}
                                className={`px-2 py-1 rounded-md border font-semibold cursor-pointer ${
                                  auditFilterMode === 'all'
                                    ? 'bg-teal-600 border-teal-600 text-white'
                                    : btnSecondaryCls
                                }`}
                              >
                                {isEn
                                  ? `All Events (${assetDetail.allHistoryEvents.length})`
                                  : `همه رویدادها (${assetDetail.allHistoryEvents.length})`}
                              </button>
                            </div>
                          </div>
                          <div className="overflow-x-auto max-h-64">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className={tableHeaderCls}>
                                  <th className="py-2 px-2.5 text-start">{isEn ? 'Time' : 'زمان'}</th>
                                  <th className="py-2 px-2.5 text-start">{isEn ? 'Field' : 'فیلد'}</th>
                                  <th className="py-2 px-2.5 text-start">{isEn ? 'From' : 'مقدار قبلی'}</th>
                                  <th className="py-2 px-2.5 text-start">{isEn ? 'To' : 'مقدار جدید'}</th>
                                  <th className="py-2 px-2.5 text-start">{isEn ? 'Actor' : 'اپراتور'}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(auditFilterMode === 'custody'
                                  ? assetDetail.custodyTimeline
                                  : assetDetail.allHistoryEvents
                                ).map((ev) => (
                                  <tr key={ev.id} className={rowHoverCls}>
                                    <td className="py-2 px-2.5 font-mono whitespace-nowrap">
                                      {formatDisplayDateTime(ev.timestamp, ev.displayTime, isEn)}
                                    </td>
                                    <td className="py-2 px-2.5 font-medium">
                                      <span>{ev.fieldName}</span>
                                      {ev.isOwnershipChange && (
                                        <span className="ms-1.5 text-[10px] px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-500 font-semibold">
                                          {isEn ? 'Custody' : 'تحویل'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2 px-2.5">{ev.fromValue || '—'}</td>
                                    <td className="py-2 px-2.5 font-semibold">{ev.toValue || '—'}</td>
                                    <td className="py-2 px-2.5">{ev.changedBy}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </>
                  )
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default ManageEngineAssetsView;
