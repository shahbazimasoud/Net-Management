import {
  ManageEngineSdpDateRangePreset,
  ManageEngineSdpUserPreferences,
  SdpConnectorSummary,
  SdpDepartmentInvolvementReportPayload,
  SdpOverviewPayload,
  SdpReportDateFacetsPayload,
  SdpReportDraftConfig,
  SdpTechnicianDirectoryEntry,
  SdpTicketsReportPayload,
  SdpUserDirectoryEntry,
  SdpUserTicketHistoryPayload,
} from '../types';

export type SdpWorkspaceTab = 'queue' | 'report' | 'involvement' | 'user_history';
export type SdpReportsTab = 'report' | 'involvement' | 'user_history';

export type SdpUserHistoryStatusFilter =
  | 'all'
  | 'resolved'
  | 'open'
  | 'reopened'
  | 'overdue'
  | 'unreplied';

export type SdpUserHistoryDelayFilter =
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

export interface SdpUserHistoryConnectorSessionState {
  searchInput: string;
  dateRangePreset: ManageEngineSdpDateRangePreset;
  directoryUsers: SdpUserDirectoryEntry[];
  report: SdpUserTicketHistoryPayload | null;
  error: string | null;
  ticketSearch: string;
  statusFilter: SdpUserHistoryStatusFilter;
  delayFilter: SdpUserHistoryDelayFilter;
  tagFilter: string;
  sortOrder: 'newest' | 'oldest' | 'id_desc';
  pageSize: number;
  currentPage: number;
}

export interface SdpDeptInvolvementUiSessionState {
  selectedTechNames: string[];
  selectedDepartments: string[];
  techSearch: string;
  deptSearch: string;
  deptTableSearch: string;
  topReqScope: 'all' | 'selected_depts';
  topRequesterLimit: number;
  issuesScope: 'scope' | 'top10';
  expandedTechKey: string | null;
}

export interface ManageEngineSdpSessionBucket {
  hydratedOnce: boolean;
  connectors: SdpConnectorSummary[];
  serverCanManage: boolean;
  prefs: ManageEngineSdpUserPreferences | null;
  workspaceTab: SdpWorkspaceTab;
  reportsTab: SdpReportsTab;
  overview: SdpOverviewPayload | null;
  loadedOverviewKey: string | null;
  reportData: SdpTicketsReportPayload | null;
  loadedReportKey: string | null;
  reportDateFacets: SdpReportDateFacetsPayload | null;
  loadedDateFacetsKey: string | null;
  reportDraftConfig: SdpReportDraftConfig | null;
  ictHeadcountOverride: number | null;
  deptInvData: SdpDepartmentInvolvementReportPayload | null;
  loadedDeptInvKey: string | null;
  deptInvDateRangePreset: ManageEngineSdpDateRangePreset;
  deptInvDateField: 'created' | 'lastResponse';
  deptInvDateFrom: string;
  deptInvDateTo: string;
  techViewMode: 'cards' | 'matrix';
  techSectionCollapsed: boolean;
  currentPage: number;
  pageSize: number;
  userHistoryByConnector: Record<string, SdpUserHistoryConnectorSessionState>;
  requesterDirectoryByConnector: Record<string, SdpUserDirectoryEntry[]>;
  technicianDirectoryByConnector: Record<string, SdpTechnicianDirectoryEntry[]>;
  deptInvolvementUi: SdpDeptInvolvementUiSessionState;
}

const sessionBuckets = new Map<string, ManageEngineSdpSessionBucket>();

export function resolveSdpSessionUserKey(user?: { id?: string | number; username?: string } | null): string {
  if (user?.id !== undefined && user?.id !== null && String(user.id).trim()) {
    return `u:${String(user.id).trim()}`;
  }
  if (user?.username) {
    return `n:${String(user.username).trim()}`;
  }
  return 'default';
}

export function getManageEngineSdpSessionBucket(userKey: string): ManageEngineSdpSessionBucket {
  const existing = sessionBuckets.get(userKey);
  if (existing) return existing;
  const created: ManageEngineSdpSessionBucket = {
    hydratedOnce: false,
    connectors: [],
    serverCanManage: false,
    prefs: null,
    workspaceTab: 'queue',
    reportsTab: 'report',
    overview: null,
    loadedOverviewKey: null,
    reportData: null,
    loadedReportKey: null,
    reportDateFacets: null,
    loadedDateFacetsKey: null,
    reportDraftConfig: null,
    ictHeadcountOverride: null,
    deptInvData: null,
    loadedDeptInvKey: null,
    deptInvDateRangePreset: '30d',
    deptInvDateField: 'created',
    deptInvDateFrom: '',
    deptInvDateTo: '',
    techViewMode: 'cards',
    techSectionCollapsed: false,
    currentPage: 1,
    pageSize: 25,
    userHistoryByConnector: {},
    requesterDirectoryByConnector: {},
    technicianDirectoryByConnector: {},
    deptInvolvementUi: {
      selectedTechNames: [],
      selectedDepartments: [],
      techSearch: '',
      deptSearch: '',
      deptTableSearch: '',
      topReqScope: 'all',
      topRequesterLimit: 10,
      issuesScope: 'scope',
      expandedTechKey: null,
    },
  };
  sessionBuckets.set(userKey, created);
  return created;
}

export function getOrCreateUserHistorySession(
  userKey: string,
  connectorId: string
): SdpUserHistoryConnectorSessionState {
  const bucket = getManageEngineSdpSessionBucket(userKey);
  const key = connectorId || '__default__';
  if (!bucket.userHistoryByConnector[key]) {
    bucket.userHistoryByConnector[key] = {
      searchInput: '',
      dateRangePreset: 'all',
      directoryUsers: [],
      report: null,
      error: null,
      ticketSearch: '',
      statusFilter: 'all',
      delayFilter: 'all',
      tagFilter: '',
      sortOrder: 'newest',
      pageSize: 25,
      currentPage: 1,
    };
  }
  return bucket.userHistoryByConnector[key];
}

export function clearManageEngineSdpSessionStore(): void {
  sessionBuckets.clear();
}
