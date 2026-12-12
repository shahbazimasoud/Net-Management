import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  extractBaseUsernameForBlockMatch,
  getAllDevices,
  getAllRemoteServers,
  getImagicleDirectoryCacheFromDb,
  getImagicleKnownMembersFromDb,
  getPgPool,
  getUserLoginReports,
  isPostgresConnected,
  listAuthBlocklist,
  normalizeAuditIpAddress,
} from './db';
import { getCommsPresenceSnapshot, getLivePanelSessionsSnapshot } from './commsWs';
import {
  collectHomeAdWidgetsSnapshot,
  HomeAdWidgetsSnapshot,
} from './helpdeskAdAuditService';
import {
  collectFortigateMonitorSnapshot,
  FortigateMonitorSnapshot,
  listAvailableFortigateConnectors,
} from './fortigateMonitorService';
import {
  collectHomeExchangeOver5GbWidget,
  ExchangeMailboxOver5GbWidgetData,
} from './helpdeskExchangeMonitorService';
import type {
  HomeAuditWidgetTimeframe,
  ManageEngineSdpDateRangePreset,
  PanelActiveSessionsWidgetData,
  PanelFailedLoginsBlockedWidgetData,
  PanelHostResourcesWidgetData,
  PanelLoginActivityWidgetData,
} from '../src/types';
import { getScopedSslCertificatesTelemetry } from './sslCertificateService';
import {
  getScopedContractsTelemetry,
  getScopedLicensesTelemetry,
} from './licenseContractService';
import {
  buildSdpFirstResponseSlaWidgetData,
  buildSdpMostResolvedWidgetData,
  buildSdpQueueStatusCompetitionWidgetData,
  buildSdpReopenedTicketsWidgetData,
  buildSdpResolutionSpeedWidgetData,
  buildSdpTechnicianArenaWidgetData,
  fetchSdpCompetitiveDataset,
  fetchSdpOverview,
  listAvailableSdpConnectors,
  resolveSdpCompetitiveWindow,
  SdpApiServiceError,
  SdpCompetitiveDataset,
  SdpCompetitiveEnrichLevel,
} from './manageEngineSdpService';
import {
  collectImagicleOverview,
  ImagicleOverviewSnapshot,
  listAvailableImagicleConnectors,
} from './imagicleService';

const execFileAsync = promisify(execFile);

export type HomeWidgetId =
  | 'panel_host_resources'
  | 'devices_status'
  | 'servers_fleet'
  | 'ad_locked_users'
  | 'ad_password_expiring'
  | 'ad_password_expired'
  | 'exchange_mailboxes_over_5gb'
  | 'fortigate_ports'
  | 'fortigate_auth_users'
  | 'forticlient_vpn_users'
  | 'forticlient_top_durations'
  | 'fortigate_top_bandwidth'
  | 'ssl_certificates'
  | 'contracts_overview'
  | 'licenses_overview'
  | 'sdp_technician_ticket_load'
  | 'sdp_queue_status_competition'
  | 'sdp_resolution_speed'
  | 'sdp_most_resolved'
  | 'sdp_reopened_tickets'
  | 'sdp_first_response_sla'
  | 'sdp_technician_arena'
  | 'panel_active_sessions'
  | 'panel_login_activity_24h'
  | 'panel_failed_logins_blocked'
  | 'imagicle_total_calls'
  | 'imagicle_user_leaderboard';

export type HomeWidgetChartMode = 'number' | 'bar' | 'donut' | 'table';
export type HomeWidgetSize = '1' | '2' | '3' | '4';
export type HomeImagicleTimeRange = 'today' | 'yesterday' | '7d' | '30d' | '90d' | '180d';
export type HomeImagicleScope = 'org' | 'department';
export type HomeImagicleLeaderboardTab = 'callees' | 'internal' | 'external' | 'self' | 'missed' | 'total';

export interface HomeWidgetConfig {
  instanceId: string;
  widgetId: HomeWidgetId;
  chartMode: HomeWidgetChartMode;
  size: HomeWidgetSize;
  refreshIntervalSeconds?: number;
  minHeightPx?: number;
  connectorId?: string;
  selectedInterfaces?: string[];
  expiryDays?: 3 | 7 | 30;
  timeframe?: HomeAuditWidgetTimeframe;
  topLimit?: number;
  exchangeServer?: string;
  titleOverride?: string;
  imagicleScope?: HomeImagicleScope;
  imagicleDepartment?: string;
  imagicleUsers?: string[];
  imagicleRange?: HomeImagicleTimeRange;
  imagicleLeaderboardTab?: HomeImagicleLeaderboardTab;
  imagicleLeaderboardTabs?: HomeImagicleLeaderboardTab[];
  imagicleShowUserCount?: boolean;
  imagicleMinInbound?: number;
  imagicleIncludeZeroCallUsers?: boolean;
  imagicleShowDuration?: boolean;
  imagicleShowDepartment?: boolean;
  imagicleShowTotalCalls?: boolean;
  sdpTimeframe?: ManageEngineSdpDateRangePreset;
  sdpTechnicians?: string[];
  sdpStatuses?: string[];
  sdpVisibleColumns?: string[];
  sdpRecentTicketCount?: number;
  sdpRecentScope?: 'per_tech' | 'overall';
}

export interface UserHomeDashboardLayout {
  version: number;
  autoRefreshSeconds?: number;
  widgets: HomeWidgetConfig[];
  updatedAt: string;
}

export interface HomeDashboardPermissions {
  canViewHomeDashboard: boolean;
  canViewDevicesWidget: boolean;
  canViewServersWidget: boolean;
  canViewAdWidgets: boolean;
  canViewFortigateWidgets: boolean;
  canViewSslWidget: boolean;
  canViewContractsWidget: boolean;
  canViewLicensesWidget: boolean;
  canViewSdpWidgets: boolean;
  canViewAuditWidgets: boolean;
  canViewImagicleWidgets: boolean;
}

const VALID_WIDGET_IDS = new Set<HomeWidgetId>([
  'panel_host_resources',
  'devices_status',
  'servers_fleet',
  'ad_locked_users',
  'ad_password_expiring',
  'ad_password_expired',
  'exchange_mailboxes_over_5gb',
  'fortigate_ports',
  'fortigate_auth_users',
  'forticlient_vpn_users',
  'forticlient_top_durations',
  'fortigate_top_bandwidth',
  'ssl_certificates',
  'contracts_overview',
  'licenses_overview',
  'sdp_technician_ticket_load',
  'sdp_queue_status_competition',
  'sdp_resolution_speed',
  'sdp_most_resolved',
  'sdp_reopened_tickets',
  'sdp_first_response_sla',
  'sdp_technician_arena',
  'panel_active_sessions',
  'panel_login_activity_24h',
  'panel_failed_logins_blocked',
  'imagicle_total_calls',
  'imagicle_user_leaderboard',
]);

const SDP_COMPETITIVE_WIDGET_IDS = new Set<HomeWidgetId>([
  'sdp_queue_status_competition',
  'sdp_resolution_speed',
  'sdp_most_resolved',
  'sdp_reopened_tickets',
  'sdp_first_response_sla',
  'sdp_technician_arena',
]);

const SDP_WIDGET_TIMEFRAMES = new Set<ManageEngineSdpDateRangePreset>([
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

function resolveDefaultSdpCompetitiveTimeframe(widgetId: HomeWidgetId): ManageEngineSdpDateRangePreset {
  switch (widgetId) {
    case 'sdp_queue_status_competition':
    case 'sdp_resolution_speed':
      return 'all';
    case 'sdp_reopened_tickets':
      return '30d';
    case 'sdp_most_resolved':
    case 'sdp_first_response_sla':
    case 'sdp_technician_arena':
    default:
      return '7d';
  }
}

const VALID_CHART_MODES = new Set<HomeWidgetChartMode>(['number', 'bar', 'donut', 'table']);
const VALID_SIZES = new Set<HomeWidgetSize>(['1', '2', '3', '4']);
export const DEFAULT_WIDGET_REFRESH_SECONDS = 30;
export const ALLOWED_WIDGET_REFRESH_INTERVALS = new Set<number>([
  0,
  15,
  30,
  60,
  120,
  180,
  300,
  600,
  1200,
  3600,
  7200,
  10800,
  21600,
  36000,
  43200,
  86400,
]);

export function computeHomeDashboardPolicySignature(
  permissions: HomeDashboardPermissions,
  allowedDeviceIds: string[] | null,
  allowedServerIds: string[] | null
): string {
  const normList = (arr: string[] | null) =>
    arr === null ? null : [...arr].map((x) => String(x)).sort();
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        permissions,
        allowedDeviceIds: normList(allowedDeviceIds),
        allowedServerIds: normList(allowedServerIds),
      })
    )
    .digest('hex')
    .slice(0, 32);
}

export function computeWidgetConfigSignature(w: HomeWidgetConfig): string {
  return JSON.stringify({
    widgetId: w.widgetId,
    connectorId: w.connectorId || '',
    selectedInterfaces: Array.isArray(w.selectedInterfaces) ? [...w.selectedInterfaces].sort() : [],
    expiryDays: w.expiryDays ?? null,
    timeframe: w.timeframe || '',
    topLimit: w.topLimit ?? null,
    exchangeServer: w.exchangeServer || '',
    imagicleScope: w.imagicleScope || '',
    imagicleDepartment: w.imagicleDepartment || '',
    imagicleUsers: Array.isArray(w.imagicleUsers) ? [...w.imagicleUsers].sort() : [],
    imagicleRange: w.imagicleRange || '',
    imagicleLeaderboardTab: w.imagicleLeaderboardTab || '',
    imagicleLeaderboardTabs: Array.isArray(w.imagicleLeaderboardTabs)
      ? [...w.imagicleLeaderboardTabs]
      : [],
    imagicleShowUserCount: w.imagicleShowUserCount ?? null,
    imagicleMinInbound: w.imagicleMinInbound ?? null,
    imagicleIncludeZeroCallUsers: w.imagicleIncludeZeroCallUsers ?? null,
    imagicleShowDuration: w.imagicleShowDuration ?? null,
    imagicleShowDepartment: w.imagicleShowDepartment ?? null,
    sdpTimeframe: w.sdpTimeframe || '',
    sdpTechnicians: Array.isArray(w.sdpTechnicians) ? [...w.sdpTechnicians].sort() : [],
    sdpStatuses: Array.isArray(w.sdpStatuses) ? [...w.sdpStatuses].sort() : [],
    sdpVisibleColumns: Array.isArray(w.sdpVisibleColumns) ? [...w.sdpVisibleColumns].sort() : [],
    sdpRecentTicketCount: w.sdpRecentTicketCount ?? null,
    sdpRecentScope: w.sdpRecentScope || '',
  });
}

export function extractAuthorizedCachedTelemetry(params: {
  cachedEntry: { policySignature: string; results: Record<string, any>; collectedAt: string | null } | null;
  layout: UserHomeDashboardLayout;
  permissions: HomeDashboardPermissions;
  policySignature: string;
}): {
  cachedTelemetry: Record<string, any>;
  cachedCollectedAt: string | null;
} {
  const { cachedEntry, layout, permissions, policySignature } = params;
  if (!cachedEntry || !cachedEntry.results || cachedEntry.policySignature !== policySignature) {
    return { cachedTelemetry: {}, cachedCollectedAt: null };
  }

  const cachedTelemetry: Record<string, any> = {};
  let latestMs = 0;

  for (const w of layout.widgets || []) {
    if (!w || !isWidgetPermitted(w.widgetId, permissions)) continue;
    const rawEntry = cachedEntry.results[w.instanceId];
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    if (rawEntry.widgetId !== w.widgetId) continue;
    if (rawEntry.status !== 'ok' && rawEntry.status !== 'unconfigured') continue;
    if (rawEntry._configSig && rawEntry._configSig !== computeWidgetConfigSignature(w)) {
      continue;
    }

    const { _configSig, ...cleanResult } = rawEntry;
    cachedTelemetry[w.instanceId] = cleanResult;

    const ts = cleanResult.collectedAt ? Date.parse(cleanResult.collectedAt) : 0;
    if (Number.isFinite(ts) && ts > latestMs) {
      latestMs = ts;
    }
  }

  return {
    cachedTelemetry,
    cachedCollectedAt:
      latestMs > 0
        ? new Date(latestMs).toISOString()
        : Object.keys(cachedTelemetry).length > 0
        ? cachedEntry.collectedAt
        : null,
  };
}

export function resolveHomeDashboardUserKey(user: any): string {
  const id = String(user?.id || '').trim();
  const username = String(user?.username || '').trim().toLowerCase();
  if (id) return `user:${id}`;
  if (username) return `username:${username}`;
  return '';
}

export function resolveHomeDashboardPermissions(
  effectivePolicy: any,
  isSuperAdmin: boolean,
  user?: any
): HomeDashboardPermissions {
  if (isSuperAdmin) {
    return {
      canViewHomeDashboard: true,
      canViewDevicesWidget: true,
      canViewServersWidget: true,
      canViewAdWidgets: true,
      canViewFortigateWidgets: true,
      canViewSslWidget: true,
      canViewContractsWidget: true,
      canViewLicensesWidget: true,
      canViewSdpWidgets: true,
      canViewAuditWidgets: true,
      canViewImagicleWidgets: true,
    };
  }

  const isDomAdmin = Boolean(
    user &&
      (String(user.authProvider || '').toLowerCase() === 'ad' ||
        user.isAdDomainAdmin === true ||
        String(user.role || '').toLowerCase().includes('domain admin'))
  );

  const canViewHomeDashboard =
    effectivePolicy?.canViewHomeDashboard !== undefined
      ? Boolean(effectivePolicy.canViewHomeDashboard)
      : true;

  const canViewDevicesWidget =
    Boolean(effectivePolicy?.canViewDevices) || Boolean(effectivePolicy?.canViewDashboard);

  const canViewServersWidget =
    effectivePolicy?.canViewServers !== undefined
      ? Boolean(effectivePolicy.canViewServers)
      : Boolean(effectivePolicy?.canViewDevices);

  const canViewAdWidgets =
    isDomAdmin ||
    Boolean(effectivePolicy?.canViewHelpdeskAdAudit) ||
    Boolean(effectivePolicy?.canViewHelpdeskUsers) ||
    (Boolean(effectivePolicy?.canViewHelpdesk) && Boolean(effectivePolicy?.canInspectHelpdeskDomainUsers));

  const canViewFortigateWidgets =
    isDomAdmin ||
    Boolean(effectivePolicy?.canViewHelpdeskFortigateMonitor) ||
    Boolean(effectivePolicy?.canViewHelpdeskFortigate);

  const canViewSslWidget = effectivePolicy?.canViewSslCertificates !== false;
  const canViewContractsWidget = effectivePolicy?.canViewContracts !== false;
  const canViewLicensesWidget = effectivePolicy?.canViewLicenses !== false;
  const canViewSdpWidgets =
    isDomAdmin ||
    (effectivePolicy?.canViewManageEngineSdp !== undefined
      ? effectivePolicy.canViewManageEngineSdp === true
      : Boolean(effectivePolicy?.canViewHelpdesk) ||
        Boolean(effectivePolicy?.canViewHelpdeskFortigate) ||
        Boolean(effectivePolicy?.canViewHelpdeskFortigateMonitor) ||
        Boolean(effectivePolicy?.canViewHelpdeskAdUsers) ||
        Boolean(effectivePolicy?.canViewHelpdeskAdGroups));
  const canViewAuditWidgets =
    effectivePolicy?.canViewLogs !== undefined
      ? Boolean(effectivePolicy.canViewLogs)
      : isDomAdmin;
  const canViewImagicleWidgets =
    isDomAdmin ||
    (effectivePolicy?.canViewVoipImagicle !== undefined
      ? effectivePolicy.canViewVoipImagicle === true
      : Boolean(effectivePolicy?.canViewHelpdesk) || Boolean(effectivePolicy?.canViewDashboard));

  return {
    canViewHomeDashboard,
    canViewDevicesWidget,
    canViewServersWidget,
    canViewAdWidgets,
    canViewFortigateWidgets,
    canViewSslWidget,
    canViewContractsWidget,
    canViewLicensesWidget,
    canViewSdpWidgets,
    canViewAuditWidgets,
    canViewImagicleWidgets,
  };
}

export function isWidgetPermitted(
  widgetId: HomeWidgetId,
  perms: HomeDashboardPermissions
): boolean {
  if (!perms.canViewHomeDashboard) return false;
  switch (widgetId) {
    case 'panel_host_resources':
      return true;
    case 'devices_status':
      return perms.canViewDevicesWidget;
    case 'servers_fleet':
      return perms.canViewServersWidget;
    case 'ad_locked_users':
    case 'ad_password_expiring':
    case 'ad_password_expired':
    case 'exchange_mailboxes_over_5gb':
      return perms.canViewAdWidgets;
    case 'fortigate_ports':
    case 'fortigate_auth_users':
    case 'forticlient_vpn_users':
    case 'forticlient_top_durations':
    case 'fortigate_top_bandwidth':
      return perms.canViewFortigateWidgets;
    case 'ssl_certificates':
      return perms.canViewSslWidget;
    case 'contracts_overview':
      return perms.canViewContractsWidget;
    case 'licenses_overview':
      return perms.canViewLicensesWidget;
    case 'sdp_technician_ticket_load':
    case 'sdp_queue_status_competition':
    case 'sdp_resolution_speed':
    case 'sdp_most_resolved':
    case 'sdp_reopened_tickets':
    case 'sdp_first_response_sla':
    case 'sdp_technician_arena':
      return perms.canViewSdpWidgets;
    case 'panel_active_sessions':
    case 'panel_login_activity_24h':
    case 'panel_failed_logins_blocked':
      return perms.canViewAuditWidgets;
    case 'imagicle_total_calls':
    case 'imagicle_user_leaderboard':
      return perms.canViewImagicleWidgets;
    default:
      return false;
  }
}

export function buildStarterHomeLayout(perms: HomeDashboardPermissions): UserHomeDashboardLayout {
  const widgets: HomeWidgetConfig[] = [];
  if (perms.canViewHomeDashboard) {
    widgets.push({
      instanceId: 'w-panel-host-default',
      widgetId: 'panel_host_resources',
      chartMode: 'number',
      size: '2',
    });
  }
  if (perms.canViewDevicesWidget) {
    widgets.push({
      instanceId: 'w-devices-status-default',
      widgetId: 'devices_status',
      chartMode: 'donut',
      size: '1',
    });
  }
  if (perms.canViewServersWidget) {
    widgets.push({
      instanceId: 'w-servers-fleet-default',
      widgetId: 'servers_fleet',
      chartMode: 'bar',
      size: '1',
    });
  }
  if (perms.canViewAdWidgets) {
    widgets.push({
      instanceId: 'w-ad-locked-default',
      widgetId: 'ad_locked_users',
      chartMode: 'donut',
      size: '1',
    });
    widgets.push({
      instanceId: 'w-ad-expiring-default',
      widgetId: 'ad_password_expiring',
      chartMode: 'bar',
      size: '2',
      expiryDays: 30,
    });
  }
  if (perms.canViewFortigateWidgets) {
    widgets.push({
      instanceId: 'w-fg-ports-default',
      widgetId: 'fortigate_ports',
      chartMode: 'bar',
      size: '1',
    });
    widgets.push({
      instanceId: 'w-fg-vpn-default',
      widgetId: 'forticlient_vpn_users',
      chartMode: 'donut',
      size: '1',
    });
  }
  if (perms.canViewSslWidget) {
    widgets.push({
      instanceId: 'w-ssl-certs-default',
      widgetId: 'ssl_certificates',
      chartMode: 'donut',
      size: '1',
    });
  }
  if (perms.canViewContractsWidget) {
    widgets.push({
      instanceId: 'w-contracts-default',
      widgetId: 'contracts_overview',
      chartMode: 'number',
      size: '1',
    });
  }
  if (perms.canViewLicensesWidget) {
    widgets.push({
      instanceId: 'w-licenses-default',
      widgetId: 'licenses_overview',
      chartMode: 'number',
      size: '1',
    });
  }
  return {
    version: 1,
    widgets: widgets.map((w) => ({
      ...w,
      refreshIntervalSeconds: DEFAULT_WIDGET_REFRESH_SECONDS,
    })),
    updatedAt: new Date().toISOString(),
  };
}

export async function listHomeFortigateConnectors() {
  const list = await listAvailableFortigateConnectors();
  return list.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    baseUrl: c.baseUrl,
    lastTestStatus: c.lastTestStatus,
  }));
}

export async function listHomeSdpConnectors() {
  const list = await listAvailableSdpConnectors();
  return list.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    baseUrl: c.baseUrl,
    authType: c.authType,
    lastTestStatus: c.lastTestStatus,
  }));
}

export async function listHomeImagicleConnectors() {
  const list = await listAvailableImagicleConnectors();
  return Promise.all(
    list.map(async (c) => {
      let departments: string[] = [];
      const departmentMembers: Record<
        string,
        Array<{ key: string; displayName: string; primaryExtension: string; department: string }>
      > = {};
      const allUsersMap = new Map<
        string,
        { key: string; displayName: string; primaryExtension: string; department: string }
      >();
      const registerOrgUser = (raw: {
        key?: string;
        displayName?: string;
        primaryExtension?: string;
        department?: string;
      }) => {
        const ext = String(raw.primaryExtension || '').trim();
        const keyVal = String(raw.key || ext || '').trim();
        if (!keyVal) return;
        const name = String(raw.displayName || ext || keyVal).trim();
        const dept = String(raw.department || '').trim();
        const cleanDept = dept && !/^unassigned$/i.test(dept) ? dept : '';
        const dedupId = (ext || keyVal).toLowerCase();
        const existing = allUsersMap.get(dedupId);
        if (!existing) {
          allUsersMap.set(dedupId, {
            key: keyVal,
            displayName: name,
            primaryExtension: ext,
            department: cleanDept,
          });
        } else {
          if (
            (!existing.displayName || existing.displayName === existing.primaryExtension) &&
            name &&
            name !== existing.primaryExtension
          ) {
            existing.displayName = name;
          }
          if (!existing.department && cleanDept) {
            existing.department = cleanDept;
          }
          if (!existing.primaryExtension && ext) {
            existing.primaryExtension = ext;
          }
        }
      };

      try {
        const [known, cachedDir] = await Promise.all([
          getImagicleKnownMembersFromDb(c.id),
          getImagicleDirectoryCacheFromDb(c.id).catch(() => []),
        ]);
        if (Array.isArray(cachedDir)) {
          for (const du of cachedDir as any[]) {
            registerOrgUser({
              key: du?.key || du?.primaryExtension || du?.username,
              displayName: du?.displayName || du?.username || du?.primaryExtension,
              primaryExtension: du?.primaryExtension || '',
              department: du?.department || '',
            });
          }
        }
        for (const m of known) {
          registerOrgUser({
            key: m.extension,
            displayName: m.displayName || m.extension,
            primaryExtension: m.extension,
            department: m.department || '',
          });
        }

        const deptSet = new Set<string>();
        for (const u of allUsersMap.values()) {
          if (u.department) {
            deptSet.add(u.department);
            if (!departmentMembers[u.department]) departmentMembers[u.department] = [];
            departmentMembers[u.department].push({ ...u });
          }
        }
        departments = Array.from(deptSet).sort((a, b) => a.localeCompare(b));
        for (const d of Object.keys(departmentMembers)) {
          departmentMembers[d].sort((a, b) => a.displayName.localeCompare(b.displayName));
        }
      } catch {
        departments = [];
      }

      const allUsers = Array.from(allUsersMap.values()).sort((a, b) =>
        a.displayName.localeCompare(b.displayName)
      );

      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        baseUrl: c.baseUrl,
        authType: c.authType,
        lastTestStatus: c.lastTestStatus,
        departments,
        departmentMembers,
        allUsers,
      };
    })
  );
}

export function sanitizeHomeDashboardLayout(
  rawLayout: any,
  perms: HomeDashboardPermissions
): UserHomeDashboardLayout {
  const fallback = buildStarterHomeLayout(perms);
  if (!rawLayout || typeof rawLayout !== 'object') {
    return fallback;
  }

  const rawWidgets: any[] = Array.isArray(rawLayout.widgets) ? rawLayout.widgets : [];
  const seenIds = new Set<string>();
  const sanitizedWidgets: HomeWidgetConfig[] = [];

  for (let i = 0; i < rawWidgets.length && sanitizedWidgets.length < 24; i++) {
    const item = rawWidgets[i];
    if (!item || typeof item !== 'object') continue;
    const widgetId = String(item.widgetId || '').trim() as HomeWidgetId;
    if (!VALID_WIDGET_IDS.has(widgetId)) continue;
    if (!isWidgetPermitted(widgetId, perms)) continue;

    let instanceId = String(item.instanceId || `w-${widgetId}-${i + 1}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
    if (!instanceId || seenIds.has(instanceId)) {
      instanceId = `w-${widgetId}-${Date.now().toString(36)}-${i}`;
    }
    seenIds.add(instanceId);

    const chartMode = VALID_CHART_MODES.has(item.chartMode)
      ? (item.chartMode as HomeWidgetChartMode)
      : widgetId === 'ad_password_expired'
      ? 'donut'
      : 'bar';

    const size = VALID_SIZES.has(String(item.size) as HomeWidgetSize)
      ? (String(item.size) as HomeWidgetSize)
      : '1';

    const rawWidgetRefresh = Number(item.refreshIntervalSeconds);
    const refreshIntervalSeconds = ALLOWED_WIDGET_REFRESH_INTERVALS.has(rawWidgetRefresh)
      ? rawWidgetRefresh
      : DEFAULT_WIDGET_REFRESH_SECONDS;

    const cleaned: HomeWidgetConfig = {
      instanceId,
      widgetId,
      chartMode,
      size,
      refreshIntervalSeconds,
    };

    if (typeof item.connectorId === 'string' && item.connectorId.trim()) {
      cleaned.connectorId = item.connectorId.trim().slice(0, 128);
    }
    if (typeof item.minHeightPx === 'number' && Number.isFinite(item.minHeightPx) && item.minHeightPx > 0) {
      cleaned.minHeightPx = Math.min(960, Math.max(180, Math.round(item.minHeightPx)));
    }
    if (Array.isArray(item.selectedInterfaces)) {
      cleaned.selectedInterfaces = item.selectedInterfaces
        .map((x: any) => String(x || '').trim().slice(0, 64))
        .filter(Boolean)
        .slice(0, 24);
    }
    if (item.expiryDays === 3 || item.expiryDays === 7 || item.expiryDays === 30) {
      cleaned.expiryDays = item.expiryDays;
    }
    if (
      item.timeframe === '1h' ||
      item.timeframe === '24h' ||
      item.timeframe === '7d' ||
      item.timeframe === '30d'
    ) {
      cleaned.timeframe = item.timeframe;
    }
    if (typeof item.topLimit === 'number' && Number.isFinite(item.topLimit)) {
      const maxLim = widgetId === 'imagicle_user_leaderboard' ? 50 : 25;
      cleaned.topLimit = Math.min(maxLim, Math.max(3, Math.round(item.topLimit)));
    }
    if (typeof item.exchangeServer === 'string' && item.exchangeServer.trim()) {
      const safeExch = item.exchangeServer.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 128);
      if (safeExch) cleaned.exchangeServer = safeExch;
    }
    if (typeof item.titleOverride === 'string' && item.titleOverride.trim()) {
      cleaned.titleOverride = item.titleOverride.trim().slice(0, 80);
    }
    if (item.imagicleScope === 'org' || item.imagicleScope === 'department') {
      cleaned.imagicleScope = item.imagicleScope;
    }
    if (typeof item.imagicleDepartment === 'string' && item.imagicleDepartment.trim()) {
      cleaned.imagicleDepartment = item.imagicleDepartment.trim().slice(0, 128);
    }
    if (Array.isArray(item.imagicleUsers)) {
      cleaned.imagicleUsers = Array.from(
        new Set<string>(
          item.imagicleUsers
            .map((x: any) => String(x || '').trim().slice(0, 128))
            .filter(Boolean)
        )
      ).slice(0, 200);
    }
    if (
      item.imagicleRange === 'today' ||
      item.imagicleRange === 'yesterday' ||
      item.imagicleRange === '7d' ||
      item.imagicleRange === '30d' ||
      item.imagicleRange === '90d' ||
      item.imagicleRange === '180d'
    ) {
      cleaned.imagicleRange = item.imagicleRange;
    }
    if (
      item.imagicleLeaderboardTab === 'callees' ||
      item.imagicleLeaderboardTab === 'internal' ||
      item.imagicleLeaderboardTab === 'external' ||
      item.imagicleLeaderboardTab === 'self' ||
      item.imagicleLeaderboardTab === 'missed' ||
      item.imagicleLeaderboardTab === 'total'
    ) {
      cleaned.imagicleLeaderboardTab = item.imagicleLeaderboardTab;
    }
    if (Array.isArray(item.imagicleLeaderboardTabs)) {
      const validTabs = Array.from(
        new Set<HomeImagicleLeaderboardTab>(
          item.imagicleLeaderboardTabs.filter(
            (t: any): t is HomeImagicleLeaderboardTab =>
              t === 'callees' ||
              t === 'internal' ||
              t === 'external' ||
              t === 'self' ||
              t === 'missed' ||
              t === 'total'
          )
        )
      ).slice(0, 6);
      if (validTabs.length > 0) {
        cleaned.imagicleLeaderboardTabs = validTabs;
        if (!cleaned.imagicleLeaderboardTab || !validTabs.includes(cleaned.imagicleLeaderboardTab)) {
          cleaned.imagicleLeaderboardTab = validTabs[0];
        }
      }
    }
    if (typeof item.imagicleShowUserCount === 'boolean') {
      cleaned.imagicleShowUserCount = item.imagicleShowUserCount;
    }
    if (typeof item.imagicleMinInbound === 'number' && Number.isFinite(item.imagicleMinInbound)) {
      cleaned.imagicleMinInbound = Math.min(500, Math.max(0, Math.round(item.imagicleMinInbound)));
    }
    if (typeof item.imagicleIncludeZeroCallUsers === 'boolean') {
      cleaned.imagicleIncludeZeroCallUsers = item.imagicleIncludeZeroCallUsers;
    }
    if (typeof item.imagicleShowDuration === 'boolean') {
      cleaned.imagicleShowDuration = item.imagicleShowDuration;
    }
    if (typeof item.imagicleShowDepartment === 'boolean') {
      cleaned.imagicleShowDepartment = item.imagicleShowDepartment;
    }
    if (typeof item.imagicleShowTotalCalls === 'boolean') {
      cleaned.imagicleShowTotalCalls = item.imagicleShowTotalCalls;
    }
    if (
      typeof item.sdpTimeframe === 'string' &&
      SDP_WIDGET_TIMEFRAMES.has(item.sdpTimeframe as ManageEngineSdpDateRangePreset)
    ) {
      cleaned.sdpTimeframe = item.sdpTimeframe as ManageEngineSdpDateRangePreset;
    }
    if (Array.isArray(item.sdpTechnicians)) {
      cleaned.sdpTechnicians = Array.from(
        new Set<string>(
          item.sdpTechnicians
            .map((x: any) => String(x || '').trim().slice(0, 100))
            .filter(Boolean)
        )
      ).slice(0, 60);
    }
    if (Array.isArray(item.sdpStatuses)) {
      cleaned.sdpStatuses = Array.from(
        new Set<string>(
          item.sdpStatuses
            .map((x: any) => String(x || '').trim().slice(0, 80))
            .filter(Boolean)
        )
      ).slice(0, 40);
    }
    if (Array.isArray(item.sdpVisibleColumns)) {
      cleaned.sdpVisibleColumns = Array.from(
        new Set<string>(
          item.sdpVisibleColumns
            .map((x: any) => String(x || '').trim().replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 24);
    }
    if (typeof item.sdpRecentTicketCount === 'number' && Number.isFinite(item.sdpRecentTicketCount)) {
      cleaned.sdpRecentTicketCount = Math.min(500, Math.max(1, Math.round(item.sdpRecentTicketCount)));
    }
    if (item.sdpRecentScope === 'per_tech' || item.sdpRecentScope === 'overall') {
      cleaned.sdpRecentScope = item.sdpRecentScope;
    }

    sanitizedWidgets.push(cleaned);
  }

  return {
    version: 1,
    widgets: sanitizedWidgets,
    updatedAt: new Date().toISOString(),
  };
}

function classifyDeviceType(rawType: any): 'switch' | 'router' | 'access_point' | 'firewall' | 'other' {
  const t = String(rawType || '').toLowerCase().trim();
  if (t === 'switch') return 'switch';
  if (t === 'router') return 'router';
  if (t === 'access_point' || t === 'ap') return 'access_point';
  if (t === 'firewall' || t === 'fortigate') return 'firewall';
  return 'other';
}

function classifyServerOs(rawServer: any): 'linux' | 'windows' | 'other' {
  const raw = String(rawServer?.server_type || rawServer?.osType || rawServer?.os_type || '')
    .toLowerCase()
    .trim();
  if (raw.includes('win')) return 'windows';
  if (
    raw.includes('linux') ||
    raw.includes('ubuntu') ||
    raw.includes('debian') ||
    raw.includes('centos') ||
    raw.includes('rhel') ||
    raw.includes('rocky') ||
    raw.includes('alma') ||
    raw.includes('alpine')
  ) {
    return 'linux';
  }
  return 'linux'; // Default schema default for remote_servers when unset is linux
}

// ============================================================================
// Panel Host Server Live Resource Telemetry (CPU, RAM, DB Disk & Bandwidth)
// ============================================================================

const HOST_RESOURCES_TTL_MS = 2000;
let hostResourcesCache: { data: PanelHostResourcesWidgetData; cachedAt: number } | null = null;
let hostResourcesInFlight: Promise<PanelHostResourcesWidgetData> | null = null;
let cachedDistroLabel: string | null = null;
let cachedPgDataDir: { dir: string; checkedAt: number } | null = null;
let prevHostCpuSample: { idle: number; total: number; ts: number } | null = null;
let prevHostNetSample: {
  ts: number;
  byIface: Map<string, { rxBytes: number; txBytes: number }>;
} | null = null;

function withCollectorTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMsgEn: string,
  timeoutMsgFa: string
): Promise<T> {
  let handle: ReturnType<typeof setTimeout> | null = null;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      handle = setTimeout(() => {
        const err: any = new Error(timeoutMsgEn);
        err.reasonFa = timeoutMsgFa;
        err.statusCode = 504;
        reject(err);
      }, timeoutMs);
    }),
  ]).finally(() => {
    if (handle) clearTimeout(handle);
  });
}

async function readHostDistroLabel(): Promise<string> {
  if (cachedDistroLabel) return cachedDistroLabel;
  try {
    const raw = await fs.promises.readFile('/etc/os-release', 'utf8');
    for (const line of raw.split('\n')) {
      const t = line.trim();
      if (t.startsWith('PRETTY_NAME=')) {
        cachedDistroLabel = t.replace(/^PRETTY_NAME=["']?/, '').replace(/["']?$/, '');
        return cachedDistroLabel;
      }
    }
  } catch {}
  cachedDistroLabel = `${os.type()} ${os.release()}`;
  return cachedDistroLabel;
}

async function readProcStatCpu(): Promise<{ idle: number; total: number } | null> {
  try {
    const raw = await fs.promises.readFile('/proc/stat', 'utf8');
    const firstLine = raw.split('\n')[0] || '';
    if (!firstLine.startsWith('cpu')) return null;
    const nums = firstLine
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((n) => Number(n) || 0);
    if (nums.length < 4) return null;
    const idle = (nums[3] || 0) + (nums[4] || 0);
    const total = nums.reduce((acc, v) => acc + v, 0);
    return { idle, total };
  } catch {
    return null;
  }
}

async function readProcNetDev(): Promise<Map<string, { rxBytes: number; txBytes: number }> | null> {
  try {
    const raw = await fs.promises.readFile('/proc/net/dev', 'utf8');
    const out = new Map<string, { rxBytes: number; txBytes: number }>();
    const lines = raw.split('\n');
    for (let i = 2; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || !line.includes(':')) continue;
      const colonIdx = line.indexOf(':');
      const iface = line.slice(0, colonIdx).trim();
      if (!iface || iface === 'lo') continue;
      const fields = line
        .slice(colonIdx + 1)
        .trim()
        .split(/\s+/);
      if (fields.length < 9) continue;
      const rxBytes = Number(fields[0]) || 0;
      const txBytes = Number(fields[8]) || 0;
      out.set(iface, { rxBytes, txBytes });
    }
    return out;
  } catch {
    return null;
  }
}

async function resolveExistingDirPath(candidate: string): Promise<string> {
  let curr = path.resolve(candidate || '/');
  for (let i = 0; i < 8; i++) {
    try {
      await fs.promises.access(curr, fs.constants.R_OK);
      return curr;
    } catch {
      const parent = path.dirname(curr);
      if (!parent || parent === curr) break;
      curr = parent;
    }
  }
  return '/';
}

async function resolveDbStorageLocation(): Promise<{
  dataDirectory: string;
  probePath: string;
  dbEngine: 'postgresql' | 'fallback_json';
}> {
  const pgPool = getPgPool();
  if (isPostgresConnected() && pgPool) {
    const now = Date.now();
    if (cachedPgDataDir && now - cachedPgDataDir.checkedAt < 60_000) {
      return {
        dataDirectory: cachedPgDataDir.dir,
        probePath: await resolveExistingDirPath(cachedPgDataDir.dir),
        dbEngine: 'postgresql',
      };
    }
    try {
      const res = await Promise.race([
        pgPool.query('SHOW data_directory'),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 1500)),
      ]);
      const dir = String(res?.rows?.[0]?.data_directory || '').trim();
      if (dir) {
        cachedPgDataDir = { dir, checkedAt: now };
        return {
          dataDirectory: dir,
          probePath: await resolveExistingDirPath(dir),
          dbEngine: 'postgresql',
        };
      }
    } catch {}
  }

  const fallbackDir = process.env.PGDATA
    ? String(process.env.PGDATA).trim()
    : fs.existsSync('/var/lib/postgresql')
    ? '/var/lib/postgresql'
    : path.join(process.cwd(), 'backend');

  return {
    dataDirectory: fallbackDir,
    probePath: await resolveExistingDirPath(fallbackDir),
    dbEngine: isPostgresConnected() ? 'postgresql' : 'fallback_json',
  };
}

interface ParsedDfRow {
  filesystem: string;
  mount: string;
  totalBytes: number;
  usedBytes: number;
  availBytes: number;
  usagePct: number;
}

function parseDfPosixOutput(stdout: string): ParsedDfRow[] {
  const rows: ParsedDfRow[] = [];
  const lines = stdout.split('\n');
  for (let i = 1; i < lines.length; i++) {
    const row = lines[i].trim();
    if (!row) continue;
    const parts = row.split(/\s+/);
    if (parts.length < 6) continue;
    const filesystem = parts[0];
    const totalKb = parseInt(parts[1], 10);
    const usedKb = parseInt(parts[2], 10);
    const availKb = parseInt(parts[3], 10);
    if (!Number.isFinite(totalKb) || totalKb <= 0) continue;
    const pctRaw = parseFloat(parts[4].replace('%', ''));
    const mount = parts.slice(5).join(' ');
    const totalBytes = totalKb * 1024;
    const usedBytes = Math.max(0, (Number.isFinite(usedKb) ? usedKb : 0) * 1024);
    const availBytes = Math.max(0, (Number.isFinite(availKb) ? availKb : 0) * 1024);
    const usagePct = Number.isFinite(pctRaw)
      ? Math.round(pctRaw * 10) / 10
      : totalBytes > 0
      ? Math.round((usedBytes / totalBytes) * 1000) / 10
      : 0;
    rows.push({
      filesystem,
      mount,
      totalBytes,
      usedBytes,
      availBytes,
      usagePct,
    });
  }
  return rows;
}

export async function collectPanelHostResources(): Promise<PanelHostResourcesWidgetData> {
  if (hostResourcesCache && Date.now() - hostResourcesCache.cachedAt < HOST_RESOURCES_TTL_MS) {
    return hostResourcesCache.data;
  }
  if (hostResourcesInFlight) {
    return hostResourcesInFlight;
  }

  const runPromise = (async (): Promise<PanelHostResourcesWidgetData> => {
    const now = Date.now();
    const needFreshBaseline =
      (!prevHostCpuSample || now - prevHostCpuSample.ts > 60_000) ||
      (!prevHostNetSample || now - prevHostNetSample.ts > 60_000);

    let baselineCpu: { idle: number; total: number; ts: number } | null = prevHostCpuSample;
    let baselineNet: {
      ts: number;
      byIface: Map<string, { rxBytes: number; txBytes: number }>;
    } | null = prevHostNetSample;

    if (needFreshBaseline) {
      const [c1, n1] = await Promise.all([readProcStatCpu(), readProcNetDev()]);
      const t1 = Date.now();
      if (c1) baselineCpu = { ...c1, ts: t1 };
      if (n1) baselineNet = { ts: t1, byIface: n1 };
      await new Promise((r) => setTimeout(r, 180));
    }

    const [distro, meminfoRaw, cpu2, net2, dbLoc, allDfRes] = await Promise.all([
      readHostDistroLabel(),
      fs.promises.readFile('/proc/meminfo', 'utf8').catch(() => ''),
      readProcStatCpu(),
      readProcNetDev(),
      resolveDbStorageLocation(),
      execFileAsync('df', ['-k', '-P', '-x', 'tmpfs', '-x', 'devtmpfs', '-x', 'squashfs', '-x', 'overlay'], {
        timeout: 2500,
      }).catch(() =>
        execFileAsync('df', ['-k', '-P'], { timeout: 2500 }).catch(() => ({ stdout: '' }))
      ),
    ]);

    const t2 = Date.now();
    const cpus = os.cpus() || [];
    const cores = Math.max(1, cpus.length);
    const model = String(cpus[0]?.model || 'Host CPU').trim();
    const load = os.loadavg();
    const loadAvg1m = Math.round((load[0] || 0) * 100) / 100;
    const loadAvg5m = Math.round((load[1] || 0) * 100) / 100;
    const loadAvg15m = Math.round((load[2] || 0) * 100) / 100;

    let cpuUsagePct = Math.max(0, Math.min(100, Math.round((loadAvg1m / cores) * 1000) / 10));
    if (cpu2 && baselineCpu) {
      const totalDelta = cpu2.total - baselineCpu.total;
      const idleDelta = cpu2.idle - baselineCpu.idle;
      if (totalDelta > 0) {
        cpuUsagePct = Math.max(
          0,
          Math.min(100, Math.round(((totalDelta - idleDelta) / totalDelta) * 1000) / 10)
        );
      }
    }
    if (cpu2) {
      prevHostCpuSample = { ...cpu2, ts: t2 };
    }

    // Memory & Swap
    let memTotalBytes = os.totalmem();
    let memAvailableBytes = os.freemem();
    let swapTotalBytes = 0;
    let swapUsedBytes = 0;
    if (meminfoRaw) {
      let memTotalKb = 0;
      let memFreeKb = 0;
      let memAvailKb = 0;
      let swapTotalKb = 0;
      let swapFreeKb = 0;
      for (const line of meminfoRaw.split('\n')) {
        const m = line.match(/^([A-Za-z0-9_()]+):\s+(\d+)\s+kB/);
        if (!m) continue;
        const val = parseInt(m[2], 10);
        if (m[1] === 'MemTotal') memTotalKb = val;
        else if (m[1] === 'MemFree') memFreeKb = val;
        else if (m[1] === 'MemAvailable') memAvailKb = val;
        else if (m[1] === 'SwapTotal') swapTotalKb = val;
        else if (m[1] === 'SwapFree') swapFreeKb = val;
      }
      if (memTotalKb > 0) {
        memTotalBytes = memTotalKb * 1024;
        memAvailableBytes = (memAvailKb > 0 ? memAvailKb : memFreeKb) * 1024;
      }
      swapTotalBytes = swapTotalKb * 1024;
      swapUsedBytes = Math.max(0, (swapTotalKb - swapFreeKb) * 1024);
    }
    const memUsedBytes = Math.max(0, memTotalBytes - memAvailableBytes);
    const memUsagePct =
      memTotalBytes > 0 ? Math.round((memUsedBytes / memTotalBytes) * 1000) / 10 : 0;
    const swapUsagePct =
      swapTotalBytes > 0 ? Math.round((swapUsedBytes / swapTotalBytes) * 1000) / 10 : 0;

    // DB Disk Partition + Mounted Filesystems
    let dbDiskRow: ParsedDfRow | null = null;
    try {
      const dbDf = await execFileAsync('df', ['-k', '-P', dbLoc.probePath], { timeout: 2500 });
      const parsedDb = parseDfPosixOutput(dbDf.stdout || '');
      if (parsedDb[0]) {
        dbDiskRow = parsedDb[0];
      }
    } catch {}

    if (!dbDiskRow) {
      try {
        const st = await fs.promises.statfs(dbLoc.probePath);
        const bSize = Number(st.bsize) || 4096;
        const totalBytes = Number(st.blocks) * bSize;
        const availBytes = Number(st.bavail) * bSize;
        const usedBytes = Math.max(0, totalBytes - Number(st.bfree) * bSize);
        dbDiskRow = {
          filesystem: 'local',
          mount: dbLoc.probePath,
          totalBytes,
          usedBytes,
          availBytes,
          usagePct: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0,
        };
      } catch {}
    }

    const parsedAllDf = parseDfPosixOutput(allDfRes.stdout || '');
    const seenMounts = new Set<string>();
    const disks: PanelHostResourcesWidgetData['disks'] = [];
    if (dbDiskRow) {
      seenMounts.add(dbDiskRow.mount);
      disks.push({ ...dbDiskRow, isDbDisk: true });
    }
    for (const row of parsedAllDf) {
      if (
        row.filesystem === 'tmpfs' ||
        row.filesystem === 'devtmpfs' ||
        row.filesystem === 'udev' ||
        row.mount.startsWith('/snap/')
      ) {
        continue;
      }
      if (seenMounts.has(row.mount)) continue;
      seenMounts.add(row.mount);
      disks.push({
        ...row,
        isDbDisk: dbDiskRow ? row.mount === dbDiskRow.mount : false,
      });
    }

    // Network Bandwidth
    const netInterfaces: PanelHostResourcesWidgetData['network']['interfaces'] = [];
    let totalRxMbps = 0;
    let totalTxMbps = 0;
    let totalRxBytes = 0;
    let totalTxBytes = 0;

    if (net2 && net2.size > 0) {
      const elapsedSec =
        baselineNet && t2 > baselineNet.ts ? Math.max(0.05, (t2 - baselineNet.ts) / 1000) : 0;

      const entries = Array.from(net2.entries());
      const hasNonVirtual = entries.some(
        ([name]) => !/^(veth|docker|br-|virbr|cni|flannel|tunl|dummy)/i.test(name)
      );

      for (const [name, curr] of entries) {
        if (hasNonVirtual && /^(veth|docker|br-|virbr|cni|flannel|tunl|dummy)/i.test(name)) {
          continue;
        }
        const prev = baselineNet?.byIface.get(name);
        const deltaRx = prev && curr.rxBytes >= prev.rxBytes ? curr.rxBytes - prev.rxBytes : 0;
        const deltaTx = prev && curr.txBytes >= prev.txBytes ? curr.txBytes - prev.txBytes : 0;
        const rxMbps =
          elapsedSec > 0 ? Math.round(((deltaRx * 8) / elapsedSec / 1_000_000) * 1000) / 1000 : 0;
        const txMbps =
          elapsedSec > 0 ? Math.round(((deltaTx * 8) / elapsedSec / 1_000_000) * 1000) / 1000 : 0;
        const totalMbps = Math.round((rxMbps + txMbps) * 1000) / 1000;

        totalRxMbps += rxMbps;
        totalTxMbps += txMbps;
        totalRxBytes += curr.rxBytes;
        totalTxBytes += curr.txBytes;

        netInterfaces.push({
          name,
          rxMbps,
          txMbps,
          totalMbps,
          rxBytes: curr.rxBytes,
          txBytes: curr.txBytes,
        });
      }

      netInterfaces.sort((a, b) => {
        if (b.totalMbps !== a.totalMbps) return b.totalMbps - a.totalMbps;
        return b.rxBytes + b.txBytes - (a.rxBytes + a.txBytes);
      });

      prevHostNetSample = { ts: t2, byIface: net2 };
    }

    const result: PanelHostResourcesWidgetData = {
      hostname: os.hostname(),
      platform: os.platform(),
      distro,
      uptimeSec: Math.max(0, Math.floor(os.uptime())),
      cpu: {
        usagePct: cpuUsagePct,
        cores,
        model,
        loadAvg1m,
        loadAvg5m,
        loadAvg15m,
      },
      memory: {
        totalBytes: memTotalBytes,
        usedBytes: memUsedBytes,
        availableBytes: memAvailableBytes,
        usagePct: memUsagePct,
        swapTotalBytes,
        swapUsedBytes,
        swapUsagePct,
      },
      dbDisk: {
        mount: dbDiskRow?.mount || '/',
        filesystem: dbDiskRow?.filesystem || 'local',
        dataDirectory: dbLoc.dataDirectory,
        dbEngine: dbLoc.dbEngine,
        totalBytes: dbDiskRow?.totalBytes || 0,
        usedBytes: dbDiskRow?.usedBytes || 0,
        availBytes: dbDiskRow?.availBytes || 0,
        usagePct: dbDiskRow?.usagePct || 0,
      },
      disks: disks.slice(0, 8),
      network: {
        totalRxMbps: Math.round(totalRxMbps * 1000) / 1000,
        totalTxMbps: Math.round(totalTxMbps * 1000) / 1000,
        totalMbps: Math.round((totalRxMbps + totalTxMbps) * 1000) / 1000,
        totalRxBytes,
        totalTxBytes,
        interfaces: netInterfaces.slice(0, 8),
      },
    };

    hostResourcesCache = { data: result, cachedAt: Date.now() };
    return result;
  })();

  hostResourcesInFlight = runPromise;
  try {
    return await runPromise;
  } finally {
    if (hostResourcesInFlight === runPromise) {
      hostResourcesInFlight = null;
    }
  }
}

const HOME_LOGIN_REPORT_TTL_MS = 25_000;
const homeLoginReportCache = new Map<
  HomeAuditWidgetTimeframe,
  { data: Awaited<ReturnType<typeof getUserLoginReports>>; cachedAt: number }
>();
const homeLoginReportInFlight = new Map<
  HomeAuditWidgetTimeframe,
  Promise<Awaited<ReturnType<typeof getUserLoginReports>>>
>();

async function getCachedHomeLoginReport(
  tf: HomeAuditWidgetTimeframe,
  forceRefresh: boolean
): Promise<Awaited<ReturnType<typeof getUserLoginReports>>> {
  if (!forceRefresh) {
    const cached = homeLoginReportCache.get(tf);
    if (cached && Date.now() - cached.cachedAt < HOME_LOGIN_REPORT_TTL_MS) {
      return cached.data;
    }
  }
  const existing = homeLoginReportInFlight.get(tf);
  if (existing) {
    return existing;
  }
  const runPromise = (async () => {
    const rep = await getUserLoginReports({ timeframe: tf, limit: 2500 });
    homeLoginReportCache.set(tf, { data: rep, cachedAt: Date.now() });
    return rep;
  })();
  homeLoginReportInFlight.set(tf, runPromise);
  try {
    return await runPromise;
  } finally {
    if (homeLoginReportInFlight.get(tf) === runPromise) {
      homeLoginReportInFlight.delete(tf);
    }
  }
}

export async function collectHomeDashboardTelemetry(params: {
  requestedWidgets: HomeWidgetConfig[];
  allowedDeviceIds: string[] | null;
  allowedServerIds: string[] | null;
  permissions: HomeDashboardPermissions;
  effectivePolicy?: any;
  isSuperAdmin?: boolean;
  forceRefresh?: boolean;
}): Promise<{
  collectedAt: string;
  permissions: HomeDashboardPermissions;
  results: Record<string, any>;
}> {
  const {
    requestedWidgets,
    allowedDeviceIds,
    allowedServerIds,
    permissions,
    effectivePolicy,
    isSuperAdmin = false,
    forceRefresh = false,
  } = params;
  const collectedAt = new Date().toISOString();
  const results: Record<string, any> = {};

  const neededTypes = new Set<HomeWidgetId>();
  for (const w of requestedWidgets) {
    if (w && VALID_WIDGET_IDS.has(w.widgetId)) {
      neededTypes.add(w.widgetId);
    }
  }

  let panelHostCache: PanelHostResourcesWidgetData | null = null;
  let panelHostError: { errorEn: string; errorFa: string } | null = null;
  if (neededTypes.has('panel_host_resources') && permissions.canViewHomeDashboard) {
    try {
      panelHostCache = await collectPanelHostResources();
    } catch (err: any) {
      panelHostError = {
        errorEn: String(err?.message || 'Failed to collect panel host resource metrics.'),
        errorFa: 'خطا در دریافت وضعیت منابع سرور میزبان پنل.',
      };
    }
  }

  let devicesWidgetCache: any = null;
  if (neededTypes.has('devices_status') && permissions.canViewDevicesWidget) {
    const allDevices = await getAllDevices();
    const allowedSet = allowedDeviceIds ? new Set(allowedDeviceIds) : null;
    const filteredDevices = allowedSet
      ? allDevices.filter((d: any) => allowedSet.has(String(d?.id || '')))
      : allDevices;

    const byType = { switch: 0, router: 0, access_point: 0, firewall: 0, other: 0 };
    const onlineByType = { switch: 0, router: 0, access_point: 0, firewall: 0, other: 0 };
    let online = 0;
    let offline = 0;

    const mapped = filteredDevices.map((d: any) => {
      const devOnline = Boolean(d?.is_online);
      const kind = classifyDeviceType(d?.type);
      byType[kind]++;
      if (devOnline) {
        online++;
        onlineByType[kind]++;
      } else {
        offline++;
      }
      return {
        id: String(d?.id || ''),
        name: String(d?.name || d?.hostname || d?.ip || 'Device'),
        ip: String(d?.ip || ''),
        type: kind,
        vendor: String(d?.vendor || ''),
        isOnline: devOnline,
        latencyMs:
          typeof d?.last_latency === 'number' && Number.isFinite(d.last_latency)
            ? d.last_latency
            : null,
        lastSeen: d?.last_seen || null,
      };
    });

    mapped.sort((a: any, b: any) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? 1 : -1;
      return a.name.localeCompare(b.name);
    });

    const total = mapped.length;
    devicesWidgetCache = {
      total,
      online,
      offline,
      availabilityPct: total > 0 ? Math.round((online / total) * 1000) / 10 : 0,
      byType,
      onlineByType,
      devices: mapped.slice(0, 100),
    };
  }

  let serversWidgetCache: any = null;
  if (neededTypes.has('servers_fleet') && permissions.canViewServersWidget) {
    const allServers = await getAllRemoteServers();
    const allowedSet = allowedServerIds ? new Set(allowedServerIds) : null;
    const filteredServers = allowedSet
      ? allServers.filter((s: any) => allowedSet.has(String(s?.id || '')))
      : allServers;

    let linuxCount = 0;
    let windowsCount = 0;
    let otherCount = 0;
    let linuxOnlineCount = 0;
    let windowsOnlineCount = 0;

    const mapped = filteredServers.map((s: any) => {
      const osType = classifyServerOs(s);
      const isOnline =
        typeof s?.is_online === 'boolean'
          ? s.is_online
          : typeof s?.isOnline === 'boolean'
          ? s.isOnline
          : null;

      if (osType === 'windows') {
        windowsCount++;
        if (isOnline === true) windowsOnlineCount++;
      } else if (osType === 'linux') {
        linuxCount++;
        if (isOnline === true) linuxOnlineCount++;
      } else {
        otherCount++;
      }

      const hasWeb =
        Boolean(s?.has_apache) ||
        Boolean(s?.has_nginx) ||
        (Array.isArray(s?.installed_web_servers) && s.installed_web_servers.length > 0);
      const hasDb =
        Boolean(s?.has_postgresql) ||
        Boolean(s?.has_mysql) ||
        (Array.isArray(s?.installed_databases) && s.installed_databases.length > 0);

      return {
        id: String(s?.id || ''),
        name: String(s?.name || s?.hostname || s?.ip || 'Server'),
        ip: String(s?.ip || ''),
        osType,
        port: Number(s?.port) || (osType === 'windows' ? 3389 : 22),
        isOnline,
        hasWeb,
        hasDb,
        description: String(s?.description || ''),
      };
    });

    serversWidgetCache = {
      total: mapped.length,
      linuxCount,
      windowsCount,
      otherCount,
      linuxOnlineCount,
      windowsOnlineCount,
      servers: mapped.slice(0, 100),
    };
  }

  const needsAdSnapshot =
    permissions.canViewAdWidgets &&
    (neededTypes.has('ad_locked_users') ||
      neededTypes.has('ad_password_expiring') ||
      neededTypes.has('ad_password_expired'));

  let adSnapshot: HomeAdWidgetsSnapshot | null = null;
  let adSnapshotError: { status: 'unconfigured' | 'error'; errorEn: string; errorFa: string } | null = null;

  if (needsAdSnapshot) {
    try {
      adSnapshot = await withCollectorTimeout(
        collectHomeAdWidgetsSnapshot(),
        22_000,
        'Active Directory query timed out.',
        'زمان پاسخ‌گویی دامین کنترلر Active Directory به پایان رسید.'
      );
    } catch (err: any) {
      const isUnconfigured = err?.code === 'AD_UNCONFIGURED' || err?.statusCode === 400;
      adSnapshotError = {
        status: isUnconfigured ? 'unconfigured' : 'error',
        errorEn: String(
          err?.message ||
            (isUnconfigured
              ? 'Active Directory integration is not configured.'
              : 'Failed to query Active Directory domain controller.')
        ),
        errorFa: String(
          err?.reasonFa ||
            (isUnconfigured
              ? 'اتصال اکتیودایرکتوری در تنظیمات پنل پیکربندی نشده است.'
              : 'خطا در برقراری ارتباط یا دریافت اطلاعات از دامین کنترلر Active Directory.')
        ),
      };
    }
  }

  const requestedExchangeWidgets =
    permissions.canViewAdWidgets && neededTypes.has('exchange_mailboxes_over_5gb')
      ? requestedWidgets.filter((w) => w && w.widgetId === 'exchange_mailboxes_over_5gb')
      : [];

  const exchangeSnapshotsByKey = new Map<
    string,
    {
      data?: ExchangeMailboxOver5GbWidgetData;
      status?: 'unconfigured' | 'error';
      errorEn?: string;
      errorFa?: string;
    }
  >();

  if (requestedExchangeWidgets.length > 0) {
    const distinctHosts = Array.from(
      new Set(
        requestedExchangeWidgets.map((w) => String(w.exchangeServer || '').trim().toLowerCase())
      )
    );
    await Promise.all(
      distinctHosts.map(async (hostKey) => {
        try {
          const data = await withCollectorTimeout(
            collectHomeExchangeOver5GbWidget({
              exchangeServer: hostKey || undefined,
            }),
            22_000,
            'Exchange mailbox telemetry timed out.',
            'زمان دریافت آمار میل‌باکس‌های Exchange به پایان رسید.'
          );
          exchangeSnapshotsByKey.set(hostKey, { data });
        } catch (err: any) {
          const isUnconfigured = err?.code === 'AD_UNCONFIGURED' || err?.statusCode === 400;
          exchangeSnapshotsByKey.set(hostKey, {
            status: isUnconfigured ? 'unconfigured' : 'error',
            errorEn: String(
              err?.message ||
                (isUnconfigured
                  ? 'Active Directory / Exchange integration is not configured.'
                  : 'Failed to collect Exchange mailbox usage statistics.')
            ),
            errorFa: String(
              err?.reasonFa ||
                (isUnconfigured
                  ? 'اتصال اکتیودایرکتوری یا سرور Exchange پیکربندی نشده است.'
                  : 'خطا در دریافت آمار مصرف فضای میل‌باکس‌های Exchange.')
            ),
          });
        }
      })
    );
  }

  const fortigateWidgetIds = new Set<HomeWidgetId>([
    'fortigate_ports',
    'fortigate_auth_users',
    'forticlient_vpn_users',
    'forticlient_top_durations',
    'fortigate_top_bandwidth',
  ]);

  const requestedFortigateWidgets = permissions.canViewFortigateWidgets
    ? requestedWidgets.filter((w) => w && fortigateWidgetIds.has(w.widgetId))
    : [];

  let fgConnectors: Awaited<ReturnType<typeof listAvailableFortigateConnectors>> = [];
  const fgSnapshotsByConnectorId = new Map<
    string,
    { snapshot: FortigateMonitorSnapshot | null; errorEn?: string; errorFa?: string }
  >();

  if (requestedFortigateWidgets.length > 0) {
    try {
      fgConnectors = await listAvailableFortigateConnectors();
    } catch {
      fgConnectors = [];
    }

    if (fgConnectors.length > 0) {
      const connectorIdsToFetch = new Set<string>();
      for (const w of requestedFortigateWidgets) {
        const matched =
          (w.connectorId &&
            fgConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
          fgConnectors[0];
        if (matched) {
          connectorIdsToFetch.add(matched.id);
        }
      }

      await Promise.all(
        Array.from(connectorIdsToFetch).map(async (cid) => {
          try {
            const snap = await withCollectorTimeout(
              collectFortigateMonitorSnapshot({
                connectorId: cid,
                window: 'live',
                allowShortCache: !forceRefresh,
              }),
              22_000,
              'FortiGate telemetry request timed out.',
              'زمان دریافت اطلاعات از فایروال FortiGate به پایان رسید.'
            );
            fgSnapshotsByConnectorId.set(cid, { snapshot: snap });
          } catch (err: any) {
            fgSnapshotsByConnectorId.set(cid, {
              snapshot: null,
              errorEn: String(
                err?.message || 'Failed to retrieve live telemetry from FortiGate firewall.'
              ),
              errorFa: String(
                err?.reasonFa ||
                  err?.message ||
                  'خطا در دریافت داده‌های زنده از فایروال FortiGate.'
              ),
            });
          }
        })
      );
    }
  }

  let sslWidgetCache: any = null;
  let sslWidgetError: { errorEn: string; errorFa: string } | null = null;
  if (neededTypes.has('ssl_certificates') && permissions.canViewSslWidget) {
    try {
      sslWidgetCache = await getScopedSslCertificatesTelemetry(effectivePolicy, Boolean(isSuperAdmin));
    } catch (err: any) {
      sslWidgetError = {
        errorEn: String(err?.message || 'Failed to collect SSL certificates summary.'),
        errorFa: 'خطا در دریافت وضعیت گواهینامه‌های SSL/TLS.',
      };
    }
  }

  let contractsWidgetCache: any = null;
  let contractsWidgetError: { errorEn: string; errorFa: string } | null = null;
  if (neededTypes.has('contracts_overview') && permissions.canViewContractsWidget) {
    try {
      contractsWidgetCache = getScopedContractsTelemetry(effectivePolicy, Boolean(isSuperAdmin));
    } catch (err: any) {
      contractsWidgetError = {
        errorEn: String(err?.message || 'Failed to collect contracts overview.'),
        errorFa: 'خطا در دریافت خلاصه قراردادها.',
      };
    }
  }

  let licensesWidgetCache: any = null;
  let licensesWidgetError: { errorEn: string; errorFa: string } | null = null;
  if (neededTypes.has('licenses_overview') && permissions.canViewLicensesWidget) {
    try {
      licensesWidgetCache = getScopedLicensesTelemetry(effectivePolicy, Boolean(isSuperAdmin));
    } catch (err: any) {
      licensesWidgetError = {
        errorEn: String(err?.message || 'Failed to collect licenses overview.'),
        errorFa: 'خطا در دریافت خلاصه لایسنس‌ها.',
      };
    }
  }

  const requestedSdpWidgets = permissions.canViewSdpWidgets
    ? requestedWidgets.filter((w) => w && w.widgetId === 'sdp_technician_ticket_load')
    : [];
  const requestedSdpCompetitiveWidgets = permissions.canViewSdpWidgets
    ? requestedWidgets.filter((w) => w && SDP_COMPETITIVE_WIDGET_IDS.has(w.widgetId))
    : [];

  let sdpConnectors: Awaited<ReturnType<typeof listAvailableSdpConnectors>> = [];
  const sdpOverviewsByConnectorId = new Map<
    string,
    {
      overview: Awaited<ReturnType<typeof fetchSdpOverview>> | null;
      errorEn?: string;
      errorFa?: string;
    }
  >();
  const sdpCompetitiveByConnectorId = new Map<
    string,
    {
      dataset: SdpCompetitiveDataset | null;
      errorEn?: string;
      errorFa?: string;
    }
  >();

  if (requestedSdpWidgets.length > 0 || requestedSdpCompetitiveWidgets.length > 0) {
    try {
      sdpConnectors = await listAvailableSdpConnectors();
    } catch {
      sdpConnectors = [];
    }

    if (sdpConnectors.length > 0 && requestedSdpWidgets.length > 0) {
      const connectorIdsToFetch = new Set<string>();
      for (const w of requestedSdpWidgets) {
        const matched =
          (w.connectorId &&
            sdpConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
          sdpConnectors[0];
        if (matched) {
          connectorIdsToFetch.add(matched.id);
        }
      }

      await Promise.all(
        Array.from(connectorIdsToFetch).map(async (cid) => {
          try {
            const overview = await withCollectorTimeout(
              fetchSdpOverview({
                connectorId: cid,
                maxTickets: 250,
                forceRefresh,
              }),
              22_000,
              'ManageEngine ServiceDesk Plus ticket request timed out.',
              'زمان دریافت آمار تیکت‌ها از ManageEngine ServiceDesk Plus به پایان رسید.'
            );
            sdpOverviewsByConnectorId.set(cid, { overview });
          } catch (err: any) {
            const sdpErr = err instanceof SdpApiServiceError ? err : null;
            sdpOverviewsByConnectorId.set(cid, {
              overview: null,
              errorEn: String(
                sdpErr?.message ||
                  err?.message ||
                  'Failed to retrieve live ticket load from ManageEngine ServiceDesk Plus.'
              ),
              errorFa: String(
                sdpErr?.errorFa ||
                  err?.reasonFa ||
                  err?.message ||
                  'خطا در دریافت آمار تیکت‌ها از ManageEngine ServiceDesk Plus.'
              ),
            });
          }
        })
      );
    }

    if (sdpConnectors.length > 0 && requestedSdpCompetitiveWidgets.length > 0) {
      const batchPlan = new Map<
        string,
        {
          enrichLevel: SdpCompetitiveEnrichLevel;
          hasAllTime: boolean;
          minDateMs: number | null;
          targetPerTechCloseCount: number;
        }
      >();
      const rankLevel: Record<SdpCompetitiveEnrichLevel, number> = {
        none: 0,
        timing: 1,
        reopen: 2,
      };

      for (const w of requestedSdpCompetitiveWidgets) {
        const matched =
          (w.connectorId &&
            sdpConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
          sdpConnectors[0];
        if (!matched) continue;

        const wLevel: SdpCompetitiveEnrichLevel =
          w.widgetId === 'sdp_reopened_tickets' || w.widgetId === 'sdp_technician_arena'
            ? 'reopen'
            : w.widgetId === 'sdp_resolution_speed' ||
              w.widgetId === 'sdp_most_resolved' ||
              w.widgetId === 'sdp_first_response_sla'
            ? 'timing'
            : 'none';

        const defaultTf = resolveDefaultSdpCompetitiveTimeframe(w.widgetId);
        const win = resolveSdpCompetitiveWindow(w.sdpTimeframe || defaultTf);
        const wRecentCount =
          w.widgetId === 'sdp_resolution_speed'
            ? Math.min(100, Math.max(25, Math.round(Number(w.sdpRecentTicketCount) || 20) + 5))
            : 25;

        const cur = batchPlan.get(matched.id);
        if (!cur) {
          batchPlan.set(matched.id, {
            enrichLevel: wLevel,
            hasAllTime: win.minDateMs === null,
            minDateMs: win.minDateMs,
            targetPerTechCloseCount: wRecentCount,
          });
        } else {
          if (rankLevel[wLevel] > rankLevel[cur.enrichLevel]) {
            cur.enrichLevel = wLevel;
          }
          if (wRecentCount > cur.targetPerTechCloseCount) {
            cur.targetPerTechCloseCount = wRecentCount;
          }
          if (win.minDateMs === null) {
            cur.hasAllTime = true;
            cur.minDateMs = null;
          } else if (!cur.hasAllTime) {
            cur.minDateMs =
              cur.minDateMs === null ? win.minDateMs : Math.min(cur.minDateMs, win.minDateMs);
          }
        }
      }

      await Promise.all(
        Array.from(batchPlan.entries()).map(async ([cid, plan]) => {
          try {
            const dataset = await withCollectorTimeout(
              fetchSdpCompetitiveDataset({
                connectorId: cid,
                minDateMs: plan.hasAllTime ? null : plan.minDateMs,
                maxDateMs: null,
                enrichLevel: plan.enrichLevel,
                targetPerTechCloseCount: plan.targetPerTechCloseCount,
                forceRefresh,
              }),
              36_000,
              'ManageEngine ServiceDesk Plus technician performance telemetry request timed out.',
              'زمان دریافت آمار عملکرد کارشناسان از ManageEngine ServiceDesk Plus به پایان رسید.'
            );
            sdpCompetitiveByConnectorId.set(cid, { dataset });
          } catch (err: any) {
            const sdpErr = err instanceof SdpApiServiceError ? err : null;
            sdpCompetitiveByConnectorId.set(cid, {
              dataset: null,
              errorEn: String(
                sdpErr?.message ||
                  err?.message ||
                  'Failed to retrieve ServiceDesk Plus technician performance telemetry.'
              ),
              errorFa: String(
                sdpErr?.errorFa ||
                  err?.reasonFa ||
                  err?.message ||
                  'خطا در دریافت آمار عملکرد تیکت‌ها از ManageEngine ServiceDesk Plus.'
              ),
            });
          }
        })
      );
    }
  }

  // Imagicle VoIP Call Analytics Widgets (deduplicated per connectorId + range across multi-instance widgets)
  const requestedImagicleWidgets = permissions.canViewImagicleWidgets
    ? requestedWidgets.filter(
        (w) =>
          w &&
          (w.widgetId === 'imagicle_total_calls' || w.widgetId === 'imagicle_user_leaderboard')
      )
    : [];

  let imagicleConnectors: Awaited<ReturnType<typeof listAvailableImagicleConnectors>> = [];
  const imagicleOverviewsByKey = new Map<
    string,
    {
      overview: ImagicleOverviewSnapshot | null;
      errorEn?: string;
      errorFa?: string;
    }
  >();

  if (requestedImagicleWidgets.length > 0) {
    try {
      imagicleConnectors = await listAvailableImagicleConnectors();
    } catch {
      imagicleConnectors = [];
    }

    if (imagicleConnectors.length > 0) {
      const fetchPairs = new Map<string, { connectorId: string; range: HomeImagicleTimeRange }>();
      for (const w of requestedImagicleWidgets) {
        const matched =
          (w.connectorId &&
            imagicleConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
          imagicleConnectors[0];
        if (!matched) continue;
        const range: HomeImagicleTimeRange =
          w.imagicleRange === 'today' ||
          w.imagicleRange === 'yesterday' ||
          w.imagicleRange === '7d' ||
          w.imagicleRange === '30d' ||
          w.imagicleRange === '90d' ||
          w.imagicleRange === '180d'
            ? w.imagicleRange
            : '30d';
        const pairKey = `${matched.id}::${range}`;
        if (!fetchPairs.has(pairKey)) {
          fetchPairs.set(pairKey, { connectorId: matched.id, range });
        }
      }

      await Promise.all(
        Array.from(fetchPairs.entries()).map(async ([pairKey, pair]) => {
          try {
            const overview = await withCollectorTimeout(
              collectImagicleOverview({
                connectorId: pair.connectorId,
                range: pair.range,
                forceRefresh,
                syncMode: 'incremental',
              }),
              25_000,
              'Imagicle VoIP Call Analytics request timed out.',
              'زمان دریافت آمار تماس‌ها از سرور Imagicle به پایان رسید.'
            );
            imagicleOverviewsByKey.set(pairKey, { overview });
          } catch (err: any) {
            imagicleOverviewsByKey.set(pairKey, {
              overview: null,
              errorEn: String(
                err?.message ||
                  'Failed to retrieve live call statistics from Imagicle.'
              ),
              errorFa: String(
                err?.errorFa ||
                  err?.reasonFa ||
                  err?.message ||
                  'خطا در دریافت آمار تماس‌ها از سرور Imagicle.'
              ),
            });
          }
        })
      );
    }
  }

  // Audit & Panel Login Session Widgets (Real commsWs + PostgreSQL audit_logs + auth_blocklist)
  const needsLivePanelSessions =
    permissions.canViewAuditWidgets && neededTypes.has('panel_active_sessions');
  const requestedAuditLoginWidgets = permissions.canViewAuditWidgets
    ? requestedWidgets.filter(
        (w) =>
          w &&
          (w.widgetId === 'panel_login_activity_24h' ||
            w.widgetId === 'panel_failed_logins_blocked')
      )
    : [];

  let liveSessionsCache: PanelActiveSessionsWidgetData | null = null;
  let liveSessionsError: { errorEn: string; errorFa: string } | null = null;
  if (needsLivePanelSessions) {
    try {
      liveSessionsCache = getLivePanelSessionsSnapshot();
    } catch (err: any) {
      liveSessionsError = {
        errorEn: String(err?.message || 'Failed to read active panel sessions.'),
        errorFa: 'خطا در دریافت نشست‌های فعال کاربران پنل.',
      };
    }
  }

  const loginReportsByTimeframe = new Map<
    HomeAuditWidgetTimeframe,
    Awaited<ReturnType<typeof getUserLoginReports>> | null
  >();
  const loginReportErrorsByTimeframe = new Map<
    HomeAuditWidgetTimeframe,
    { errorEn: string; errorFa: string }
  >();
  let authBlocklistCache: Awaited<ReturnType<typeof listAuthBlocklist>> | null = null;
  let commsPresenceCache: ReturnType<typeof getCommsPresenceSnapshot> | null = null;

  if (requestedAuditLoginWidgets.length > 0) {
    const distinctTimeframes = Array.from(
      new Set<HomeAuditWidgetTimeframe>(
        requestedAuditLoginWidgets.map((w) =>
          w.timeframe === '1h' ||
          w.timeframe === '24h' ||
          w.timeframe === '7d' ||
          w.timeframe === '30d'
            ? w.timeframe
            : '24h'
        )
      )
    );

    try {
      commsPresenceCache = getCommsPresenceSnapshot();
    } catch {
      commsPresenceCache = {};
    }

    const needsBlocklist = requestedAuditLoginWidgets.some(
      (w) => w.widgetId === 'panel_failed_logins_blocked'
    );

    await Promise.all([
      ...distinctTimeframes.map(async (tf) => {
        try {
          const rep = await withCollectorTimeout(
            getCachedHomeLoginReport(tf, forceRefresh),
            24_000,
            'Panel login audit query timed out.',
            'زمان دریافت گزارشات ورود کاربران پنل به پایان رسید.'
          );
          loginReportsByTimeframe.set(tf, rep);
        } catch (err: any) {
          loginReportsByTimeframe.set(tf, null);
          loginReportErrorsByTimeframe.set(tf, {
            errorEn: String(err?.message || 'Failed to query panel login audit reports.'),
            errorFa: 'خطا در دریافت گزارشات ورود و خروج کاربران پنل.',
          });
        }
      }),
      ...(needsBlocklist
        ? [
            listAuthBlocklist({ status: 'all' })
              .then((bl) => {
                authBlocklistCache = bl;
              })
              .catch(() => {
                authBlocklistCache = null;
              }),
          ]
        : []),
    ]);
  }

  for (const w of requestedWidgets) {
    if (!w || !VALID_WIDGET_IDS.has(w.widgetId)) continue;
    if (!isWidgetPermitted(w.widgetId, permissions)) {
      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'forbidden',
        collectedAt,
        errorEn: 'Access denied by your PostgreSQL RBAC policy.',
        errorFa: 'عدم دسترسی بر اساس پالیسی RBAC در پایگاه‌داده.',
      };
      continue;
    }

    if (w.widgetId === 'panel_host_resources') {
      if (panelHostError || !panelHostCache) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: panelHostError?.errorEn || 'Panel host resource telemetry unavailable.',
          errorFa: panelHostError?.errorFa || 'اطلاعات منابع سرور میزبان پنل در دسترس نیست.',
        };
      } else {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: panelHostCache,
        };
      }
    } else if (w.widgetId === 'devices_status') {
      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'ok',
        collectedAt,
        data: devicesWidgetCache,
      };
    } else if (w.widgetId === 'servers_fleet') {
      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'ok',
        collectedAt,
        data: serversWidgetCache,
      };
    } else if (w.widgetId === 'ssl_certificates') {
      if (sslWidgetError || !sslWidgetCache) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: sslWidgetError?.errorEn || 'SSL certificates telemetry unavailable.',
          errorFa: sslWidgetError?.errorFa || 'اطلاعات گواهینامه‌های SSL در دسترس نیست.',
        };
      } else {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: sslWidgetCache,
        };
      }
    } else if (w.widgetId === 'contracts_overview') {
      if (contractsWidgetError || !contractsWidgetCache) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: contractsWidgetError?.errorEn || 'Contracts overview telemetry unavailable.',
          errorFa: contractsWidgetError?.errorFa || 'اطلاعات قراردادها در دسترس نیست.',
        };
      } else {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: contractsWidgetCache,
        };
      }
    } else if (w.widgetId === 'licenses_overview') {
      if (licensesWidgetError || !licensesWidgetCache) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: licensesWidgetError?.errorEn || 'Licenses overview telemetry unavailable.',
          errorFa: licensesWidgetError?.errorFa || 'اطلاعات لایسنس‌ها در دسترس نیست.',
        };
      } else {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: licensesWidgetCache,
        };
      }
    } else if (
      w.widgetId === 'ad_locked_users' ||
      w.widgetId === 'ad_password_expiring' ||
      w.widgetId === 'ad_password_expired'
    ) {
      if (adSnapshotError || !adSnapshot) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: adSnapshotError?.status || 'error',
          collectedAt,
          errorEn: adSnapshotError?.errorEn || 'Active Directory snapshot unavailable.',
          errorFa: adSnapshotError?.errorFa || 'اطلاعات اکتیودایرکتوری در دسترس نیست.',
        };
      } else {
        const dataMap = {
          ad_locked_users: adSnapshot.lockedUsers,
          ad_password_expiring: adSnapshot.passwordExpiring,
          ad_password_expired: adSnapshot.passwordExpired,
        };
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: dataMap[w.widgetId],
        };
      }
    } else if (w.widgetId === 'exchange_mailboxes_over_5gb') {
      const hostKey = String(w.exchangeServer || '').trim().toLowerCase();
      const exEntry = exchangeSnapshotsByKey.get(hostKey);
      if (!exEntry || !exEntry.data) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: exEntry?.status || 'error',
          collectedAt,
          errorEn: exEntry?.errorEn || 'Exchange mailbox telemetry unavailable.',
          errorFa: exEntry?.errorFa || 'اطلاعات حجم میل‌باکس‌های Exchange در دسترس نیست.',
        };
      } else {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: exEntry.data,
        };
      }
    } else if (fortigateWidgetIds.has(w.widgetId)) {
      if (fgConnectors.length === 0) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'unconfigured',
          collectedAt,
          errorEn: 'No enabled FortiGate API connector found in Settings -> External APIs.',
          errorFa: 'هیچ کانکتور فعال FortiGate در تنظیمات -> APIهای خارجی ثبت نشده است.',
        };
        continue;
      }

      const matchedConnector =
        (w.connectorId &&
          fgConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
        fgConnectors[0];

      const snapEntry = matchedConnector
        ? fgSnapshotsByConnectorId.get(matchedConnector.id)
        : undefined;

      if (!snapEntry || !snapEntry.snapshot) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: snapEntry?.errorEn || 'FortiGate live telemetry unavailable.',
          errorFa: snapEntry?.errorFa || 'داده‌های زنده فورتی‌گیت در دسترس نیست.',
        };
        continue;
      }

      const snap = snapEntry.snapshot;
      const topLimit = Math.min(25, Math.max(3, Number(w.topLimit) || 10));

      if (w.widgetId === 'fortigate_ports') {
        const selectedSet = new Set(
          (w.selectedInterfaces || []).map((n) => n.trim().toLowerCase()).filter(Boolean)
        );
        const allAvailable = snap.interfaces.map((iface) => ({
          name: iface.name,
          alias: iface.alias || '',
          role: iface.role,
          status: iface.status,
        }));

        const filteredIfaces =
          selectedSet.size > 0
            ? snap.interfaces.filter((i) => selectedSet.has(i.name.trim().toLowerCase()))
            : [...snap.interfaces]
                .sort((a, b) => {
                  if (a.isWan !== b.isWan) return a.isWan ? -1 : 1;
                  if (a.status !== b.status) return a.status === 'up' ? -1 : 1;
                  const aRate = (a.rxBps ?? 0) + (a.txBps ?? 0);
                  const bRate = (b.rxBps ?? 0) + (b.txBps ?? 0);
                  if (bRate !== aRate) return bRate - aRate;
                  return b.totalBytes - a.totalBytes;
                })
                .slice(0, 12);

        let rxMbpsSum = 0;
        let txMbpsSum = 0;
        let hasAnyRate = false;
        let upCount = 0;
        let downCount = 0;

        const mappedIfaces = filteredIfaces.map((iface) => {
          if (iface.status === 'up') upCount++;
          else downCount++;
          const rxM =
            typeof iface.rxBps === 'number' && Number.isFinite(iface.rxBps)
              ? Math.round((iface.rxBps / 1_000_000) * 100) / 100
              : null;
          const txM =
            typeof iface.txBps === 'number' && Number.isFinite(iface.txBps)
              ? Math.round((iface.txBps / 1_000_000) * 100) / 100
              : null;
          if (rxM !== null) {
            rxMbpsSum += rxM;
            hasAnyRate = true;
          }
          if (txM !== null) {
            txMbpsSum += txM;
            hasAnyRate = true;
          }
          const totalM =
            rxM !== null || txM !== null
              ? Math.round(((rxM ?? 0) + (txM ?? 0)) * 100) / 100
              : null;
          return {
            name: iface.name,
            alias: iface.alias || '',
            role: iface.role,
            status: iface.status,
            ip: iface.ip || '',
            speedMbps: iface.speedMbps,
            rxMbps: rxM,
            txMbps: txM,
            totalMbps: totalM,
            rxBytes: iface.rxBytes,
            txBytes: iface.txBytes,
            totalBytes: iface.totalBytes,
          };
        });

        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: {
            connectorId: snap.connector.id,
            connectorName: snap.connector.name,
            hostname: snap.system.hostname || snap.connector.name,
            model: snap.system.model || '',
            totalInterfacesCount: snap.interfaces.length,
            monitoredCount: mappedIfaces.length,
            upCount,
            downCount,
            totalRxMbps: hasAnyRate ? Math.round(rxMbpsSum * 100) / 100 : null,
            totalTxMbps: hasAnyRate ? Math.round(txMbpsSum * 100) / 100 : null,
            selectedInterfaces: w.selectedInterfaces || [],
            availableInterfaces: allAvailable,
            interfaces: mappedIfaces,
          },
        };
      } else if (w.widgetId === 'fortigate_auth_users') {
        const methodCounts = new Map<string, number>();
        const groupCounts = new Map<string, number>();

        for (const u of snap.authenticatedUsers) {
          const m = String(u.method || 'Firewall').trim() || 'Firewall';
          methodCounts.set(m, (methodCounts.get(m) || 0) + 1);
          const groups = u.groups && u.groups.length > 0 ? u.groups : ['Ungrouped'];
          for (const g of groups.slice(0, 2)) {
            groupCounts.set(g, (groupCounts.get(g) || 0) + 1);
          }
        }

        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: {
            connectorId: snap.connector.id,
            connectorName: snap.connector.name,
            hostname: snap.system.hostname || snap.connector.name,
            totalAuthenticated: snap.counts.authenticatedUsers,
            firewallAuthCount: snap.counts.firewallAuthUsers,
            fssoCount: snap.counts.fssoUsers,
            byMethod: Array.from(methodCounts.entries())
              .map(([method, count]) => ({ method, count }))
              .sort((a, b) => b.count - a.count)
              .slice(0, 8),
            byGroup: Array.from(groupCounts.entries())
              .map(([group, count]) => ({ group, count }))
              .sort((a, b) => b.count - a.count)
              .slice(0, 10),
            users: snap.authenticatedUsers.slice(0, 150).map((u) => ({
              key: u.key,
              username: u.username,
              ipAddress: u.ipAddress,
              method: u.method,
              sourceInterface: u.sourceInterface,
              groups: u.groups,
              durationSec: u.durationSec,
              totalBytes: u.totalBytes,
            })),
          },
        };
      } else if (w.widgetId === 'forticlient_vpn_users') {
        const groupCounts = new Map<string, number>();
        for (const v of snap.vpnUsers) {
          const g = String(v.userGroup || 'Default').trim() || 'Default';
          groupCounts.set(g, (groupCounts.get(g) || 0) + 1);
        }

        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: {
            connectorId: snap.connector.id,
            connectorName: snap.connector.name,
            hostname: snap.system.hostname || snap.connector.name,
            totalVpnUsers: snap.counts.vpnUsers,
            sslVpnUsers: snap.counts.sslVpnUsers,
            ipsecVpnUsers: snap.counts.ipsecVpnUsers,
            byGroup: Array.from(groupCounts.entries())
              .map(([group, count]) => ({ group, count }))
              .sort((a, b) => b.count - a.count)
              .slice(0, 10),
            users: snap.vpnUsers.slice(0, 150).map((v) => ({
              key: v.key,
              username: v.username,
              vpnType: v.vpnType,
              tunnelName: v.tunnelName,
              userGroup: v.userGroup,
              assignedTunnelIp: v.assignedTunnelIp,
              remotePublicIp: v.remotePublicIp,
              status: v.status,
              durationSec: v.durationSec,
              rxBytes: v.rxBytes,
              txBytes: v.txBytes,
              totalBytes: v.totalBytes,
            })),
          },
        };
      } else if (w.widgetId === 'forticlient_top_durations') {
        const sortedVpn = [...snap.vpnUsers].sort((a, b) => {
          const ad = a.durationSec ?? -1;
          const bd = b.durationSec ?? -1;
          if (bd !== ad) return bd - ad;
          return b.totalBytes - a.totalBytes;
        });
        const topList = sortedVpn.slice(0, topLimit);
        const validDurations = sortedVpn
          .map((u) => u.durationSec)
          .filter((d): d is number => typeof d === 'number' && Number.isFinite(d) && d >= 0);

        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: {
            connectorId: snap.connector.id,
            connectorName: snap.connector.name,
            hostname: snap.system.hostname || snap.connector.name,
            totalActiveVpnUsers: snap.vpnUsers.length,
            topLimit,
            longestDurationSec: validDurations.length > 0 ? Math.max(...validDurations) : null,
            averageDurationSec:
              validDurations.length > 0
                ? Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length)
                : null,
            users: topList.map((v) => ({
              key: v.key,
              username: v.username,
              vpnType: v.vpnType,
              tunnelName: v.tunnelName,
              userGroup: v.userGroup,
              assignedTunnelIp: v.assignedTunnelIp,
              remotePublicIp: v.remotePublicIp,
              durationSec: v.durationSec,
              totalBytes: v.totalBytes,
            })),
          },
        };
      } else if (w.widgetId === 'fortigate_top_bandwidth') {
        const sortedUsers = [...snap.topUsers].sort((a, b) => {
          if (b.totalBytes !== a.totalBytes) return b.totalBytes - a.totalBytes;
          const aBps = (a.rxBps ?? 0) + (a.txBps ?? 0);
          const bBps = (b.rxBps ?? 0) + (b.txBps ?? 0);
          return bBps - aBps;
        });
        const topList = sortedUsers.slice(0, topLimit);
        let totalTopBytes = 0;
        let totalMbpsAcc = 0;
        let hasLiveRate = false;

        const mappedTop = topList.map((u) => {
          totalTopBytes += u.totalBytes;
          const rxM =
            typeof u.rxBps === 'number' && Number.isFinite(u.rxBps)
              ? Math.round((u.rxBps / 1_000_000) * 100) / 100
              : null;
          const txM =
            typeof u.txBps === 'number' && Number.isFinite(u.txBps)
              ? Math.round((u.txBps / 1_000_000) * 100) / 100
              : null;
          const totalM =
            rxM !== null || txM !== null
              ? Math.round(((rxM ?? 0) + (txM ?? 0)) * 100) / 100
              : null;
          if (totalM !== null) {
            totalMbpsAcc += totalM;
            hasLiveRate = true;
          }
          return {
            key: u.key,
            username: u.username,
            displayName: u.displayName || u.username,
            primaryIp: u.primaryIp || '',
            groups: u.groups || [],
            isVpnConnected: Boolean(u.isVpnConnected),
            sessionCount: u.sessionCount || 0,
            rxBytes: u.rxBytes,
            txBytes: u.txBytes,
            totalBytes: u.totalBytes,
            rxMbps: rxM,
            txMbps: txM,
            totalMbps: totalM,
          };
        });

        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: {
            connectorId: snap.connector.id,
            connectorName: snap.connector.name,
            hostname: snap.system.hostname || snap.connector.name,
            totalTrackedUsers: snap.topUsers.length,
            topLimit,
            totalTopBytes,
            totalTopMbps: hasLiveRate ? Math.round(totalMbpsAcc * 100) / 100 : null,
            users: mappedTop,
          },
        };
      }
    } else if (w.widgetId === 'sdp_technician_ticket_load') {
      if (sdpConnectors.length === 0) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'unconfigured',
          collectedAt,
          errorEn:
            'No enabled ManageEngine ServiceDesk Plus API connector found in Settings -> External APIs.',
          errorFa:
            'هیچ کانکتور فعال ManageEngine ServiceDesk Plus در تنظیمات -> APIهای خارجی ثبت نشده است.',
        };
        continue;
      }

      const matchedConnector =
        (w.connectorId &&
          sdpConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
        sdpConnectors[0];

      const sdpEntry = matchedConnector
        ? sdpOverviewsByConnectorId.get(matchedConnector.id)
        : undefined;

      if (!sdpEntry || !sdpEntry.overview) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn:
            sdpEntry?.errorEn ||
            'ManageEngine ServiceDesk Plus technician workload unavailable.',
          errorFa:
            sdpEntry?.errorFa ||
            'اطلاعات تیکت‌های کارشناسان ManageEngine ServiceDesk Plus در دسترس نیست.',
        };
        continue;
      }

      const ov = sdpEntry.overview;
      const topLimit = Math.min(25, Math.max(3, Number(w.topLimit) || 10));

      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'ok',
        collectedAt,
        data: {
          connectorId: ov.connector.id,
          connectorName: ov.connector.name,
          baseUrl: ov.connector.baseUrl,
          totalAvailableInSdp: ov.totalAvailableInSdp,
          loadedCount: ov.loadedCount,
          truncated: ov.truncated,
          topLimit,
          summary: ov.summary,
          technicians: ov.technicianStats.slice(0, topLimit),
        },
      };
    } else if (SDP_COMPETITIVE_WIDGET_IDS.has(w.widgetId)) {
      if (sdpConnectors.length === 0) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'unconfigured',
          collectedAt,
          errorEn:
            'No enabled ManageEngine ServiceDesk Plus API connector found in Settings -> External APIs.',
          errorFa:
            'هیچ کانکتور فعال ManageEngine ServiceDesk Plus در تنظیمات -> APIهای خارجی ثبت نشده است.',
        };
        continue;
      }

      const matchedConnector =
        (w.connectorId &&
          sdpConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
        sdpConnectors[0];

      const compEntry = matchedConnector
        ? sdpCompetitiveByConnectorId.get(matchedConnector.id)
        : undefined;

      if (!compEntry || !compEntry.dataset) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn:
            compEntry?.errorEn ||
            'ManageEngine ServiceDesk Plus technician performance telemetry unavailable.',
          errorFa:
            compEntry?.errorFa ||
            'اطلاعات عملکرد کارشناسان ManageEngine ServiceDesk Plus در دسترس نیست.',
        };
        continue;
      }

      const dataset = compEntry.dataset;
      const defaultTf = resolveDefaultSdpCompetitiveTimeframe(w.widgetId);
      const win = resolveSdpCompetitiveWindow(w.sdpTimeframe || defaultTf);
      const selectedTechs = Array.isArray(w.sdpTechnicians) ? w.sdpTechnicians : [];
      const selectedStatuses = Array.isArray(w.sdpStatuses) ? w.sdpStatuses : [];

      let payload: any;
      if (w.widgetId === 'sdp_queue_status_competition') {
        payload = buildSdpQueueStatusCompetitionWidgetData(dataset, {
          timeframe: win.preset,
          minDateMs: win.minDateMs,
          maxDateMs: win.maxDateMs,
          technicians: selectedTechs,
          statuses: selectedStatuses,
        });
      } else if (w.widgetId === 'sdp_resolution_speed') {
        payload = buildSdpResolutionSpeedWidgetData(dataset, {
          timeframe: win.preset,
          minDateMs: win.minDateMs,
          maxDateMs: win.maxDateMs,
          technicians: selectedTechs,
          recentTicketCount: w.sdpRecentTicketCount ?? 20,
          recentScope: w.sdpRecentScope === 'overall' ? 'overall' : 'per_tech',
        });
      } else if (w.widgetId === 'sdp_most_resolved') {
        payload = buildSdpMostResolvedWidgetData(dataset, {
          timeframe: win.preset,
          minDateMs: win.minDateMs,
          maxDateMs: win.maxDateMs,
          technicians: selectedTechs,
        });
      } else if (w.widgetId === 'sdp_reopened_tickets') {
        payload = buildSdpReopenedTicketsWidgetData(dataset, {
          timeframe: win.preset,
          minDateMs: win.minDateMs,
          maxDateMs: win.maxDateMs,
          technicians: selectedTechs,
        });
      } else if (w.widgetId === 'sdp_first_response_sla') {
        payload = buildSdpFirstResponseSlaWidgetData(dataset, {
          timeframe: win.preset,
          minDateMs: win.minDateMs,
          maxDateMs: win.maxDateMs,
          technicians: selectedTechs,
        });
      } else {
        payload = buildSdpTechnicianArenaWidgetData(dataset, {
          timeframe: win.preset,
          minDateMs: win.minDateMs,
          maxDateMs: win.maxDateMs,
          technicians: selectedTechs,
        });
      }

      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'ok',
        collectedAt,
        data: payload,
      };
    } else if (w.widgetId === 'imagicle_total_calls') {
      if (imagicleConnectors.length === 0) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'unconfigured',
          collectedAt,
          errorEn: 'No enabled Imagicle VoIP API connector found in Settings -> External APIs.',
          errorFa: 'هیچ کانکتور فعال Imagicle در تنظیمات -> APIهای خارجی ثبت نشده است.',
        };
        continue;
      }

      const matchedConnector =
        (w.connectorId &&
          imagicleConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
        imagicleConnectors[0];

      const range: HomeImagicleTimeRange =
        w.imagicleRange === 'today' ||
        w.imagicleRange === 'yesterday' ||
        w.imagicleRange === '7d' ||
        w.imagicleRange === '30d' ||
        w.imagicleRange === '90d' ||
        w.imagicleRange === '180d'
          ? w.imagicleRange
          : '30d';

      const pairKey = matchedConnector ? `${matchedConnector.id}::${range}` : '';
      const entry = pairKey ? imagicleOverviewsByKey.get(pairKey) : undefined;

      if (!entry || !entry.overview) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: entry?.errorEn || 'Imagicle call analytics data unavailable.',
          errorFa: entry?.errorFa || 'اطلاعات تماس‌های سرور Imagicle در دسترس نیست.',
        };
        continue;
      }

      const ov = entry.overview;
      const availableDepartments = (ov.departmentStats || [])
        .map((d) => d.department)
        .filter((d) => Boolean(d))
        .sort((a, b) => a.localeCompare(b));

      const targetDept = String(w.imagicleDepartment || '').trim();
      const scope: HomeImagicleScope =
        w.imagicleScope === 'department' && targetDept ? 'department' : 'org';

      if (scope === 'department') {
        const deptRow = (ov.departmentStats || []).find(
          (d) => d.department.toLowerCase() === targetDept.toLowerCase()
        );
        const totalCalls = deptRow?.totalCalls ?? 0;
        const answeredCalls = deptRow?.answeredCalls ?? 0;
        const missedCalls = deptRow?.missedCalls ?? 0;
        const internalCalls = deptRow?.internalCalls ?? 0;
        const externalOutboundCalls = deptRow?.externalOutboundCalls ?? 0;
        const externalInboundCalls = deptRow?.externalInboundCalls ?? 0;
        const externalCalls = externalOutboundCalls + externalInboundCalls;
        const totalDurationSec = deptRow?.totalDurationSec ?? 0;
        const avgDurationSec =
          deptRow?.avgDurationSec ?? (totalCalls > 0 ? Math.round(totalDurationSec / totalCalls) : 0);
        const answerRatePct =
          totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 1000) / 10 : 0;
        const missedRatePct =
          deptRow?.missedRatePct ??
          (totalCalls > 0 ? Math.round((missedCalls / totalCalls) * 1000) / 10 : 0);
        const deptUsersCount =
          deptRow?.userCount ??
          (ov.users || []).filter((u) => u.department.toLowerCase() === targetDept.toLowerCase()).length;

        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: {
            connectorId: ov.connectorId,
            connectorName: ov.connectorName,
            baseUrl: ov.connectorBaseUrl,
            range,
            fromIso: ov.fromIso,
            toIso: ov.toIso,
            scope: 'department',
            department: deptRow?.department || targetDept,
            availableDepartments,
            totalCalls,
            answeredCalls,
            missedCalls,
            answerRatePct,
            missedRatePct,
            internalCalls,
            externalOutboundCalls,
            externalInboundCalls,
            externalCalls,
            totalDurationSec,
            avgDurationSec,
            userCount: deptUsersCount,
            topUserName: deptRow?.topUserName || '',
            servedFromDb: ov.servedFromDb,
          },
        };
      } else {
        const s = ov.summary;
        const totalCalls = s.totalCalls || 0;
        const answeredCalls = s.answeredCalls || 0;
        const missedCalls = s.missedCalls || 0;
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: {
            connectorId: ov.connectorId,
            connectorName: ov.connectorName,
            baseUrl: ov.connectorBaseUrl,
            range,
            fromIso: ov.fromIso,
            toIso: ov.toIso,
            scope: 'org',
            department: '',
            availableDepartments,
            totalCalls,
            answeredCalls,
            missedCalls,
            answerRatePct: s.answerRatePct || 0,
            missedRatePct:
              totalCalls > 0 ? Math.round((missedCalls / totalCalls) * 1000) / 10 : 0,
            internalCalls: s.internalCalls || 0,
            externalOutboundCalls: s.externalOutboundCalls || 0,
            externalInboundCalls: s.externalInboundCalls || 0,
            externalCalls: s.externalCalls || 0,
            totalDurationSec: s.totalDurationSec || 0,
            avgDurationSec: s.avgDurationSec || 0,
            userCount: (ov.users || []).length || s.uniqueUsersCount || 0,
            servedFromDb: ov.servedFromDb,
          },
        };
      }
    } else if (w.widgetId === 'imagicle_user_leaderboard') {
      if (imagicleConnectors.length === 0) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'unconfigured',
          collectedAt,
          errorEn: 'No enabled Imagicle VoIP API connector found in Settings -> External APIs.',
          errorFa: 'هیچ کانکتور فعال Imagicle در تنظیمات -> APIهای خارجی ثبت نشده است.',
        };
        continue;
      }

      const matchedConnector =
        (w.connectorId &&
          imagicleConnectors.find((c) => c.id === w.connectorId || c.slug === w.connectorId)) ||
        imagicleConnectors[0];

      const range: HomeImagicleTimeRange =
        w.imagicleRange === 'today' ||
        w.imagicleRange === 'yesterday' ||
        w.imagicleRange === '7d' ||
        w.imagicleRange === '30d' ||
        w.imagicleRange === '90d' ||
        w.imagicleRange === '180d'
          ? w.imagicleRange
          : '30d';

      const pairKey = matchedConnector ? `${matchedConnector.id}::${range}` : '';
      const entry = pairKey ? imagicleOverviewsByKey.get(pairKey) : undefined;

      if (!entry || !entry.overview) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: entry?.errorEn || 'Imagicle user leaderboard data unavailable.',
          errorFa: entry?.errorFa || 'اطلاعات رتبه‌بندی کاربران Imagicle در دسترس نیست.',
        };
        continue;
      }

      const ov = entry.overview;
      const availableDepartments = (ov.departmentStats || [])
        .map((d) => d.department)
        .filter((d) => Boolean(d))
        .sort((a, b) => a.localeCompare(b));

      const targetDept = String(w.imagicleDepartment || '').trim();
      const scope: HomeImagicleScope =
        w.imagicleScope === 'department' && targetDept ? 'department' : 'org';
      const validLbSet = new Set<HomeImagicleLeaderboardTab>([
        'callees',
        'internal',
        'external',
        'self',
        'missed',
        'total',
      ]);
      const rawTabs = Array.isArray(w.imagicleLeaderboardTabs)
        ? Array.from(
            new Set<HomeImagicleLeaderboardTab>(
              w.imagicleLeaderboardTabs.filter((t): t is HomeImagicleLeaderboardTab =>
                validLbSet.has(t)
              )
            )
          )
        : [];
      const fallbackSingleTab: HomeImagicleLeaderboardTab = validLbSet.has(
        w.imagicleLeaderboardTab as any
      )
        ? (w.imagicleLeaderboardTab as HomeImagicleLeaderboardTab)
        : 'callees';
      const leaderboardTabs: HomeImagicleLeaderboardTab[] =
        rawTabs.length > 0 ? rawTabs : [fallbackSingleTab];
      const leaderboardTab: HomeImagicleLeaderboardTab =
        validLbSet.has(w.imagicleLeaderboardTab as any) &&
        leaderboardTabs.includes(w.imagicleLeaderboardTab as HomeImagicleLeaderboardTab)
          ? (w.imagicleLeaderboardTab as HomeImagicleLeaderboardTab)
          : leaderboardTabs[0];

      const minInbound =
        typeof w.imagicleMinInbound === 'number' && Number.isFinite(w.imagicleMinInbound)
          ? Math.max(0, Math.min(500, Math.round(w.imagicleMinInbound)))
          : 2;
      const topLimit = Math.min(50, Math.max(3, Number(w.topLimit) || 10));
      const showUserCount = w.imagicleShowUserCount !== false;
      const selectedUsers = Array.isArray(w.imagicleUsers)
        ? Array.from(new Set(w.imagicleUsers.map((x) => String(x || '').trim()).filter(Boolean)))
        : [];
      const includeZeroCallUsers =
        typeof w.imagicleIncludeZeroCallUsers === 'boolean'
          ? w.imagicleIncludeZeroCallUsers
          : scope === 'department' || selectedUsers.length > 0;
      const showDuration = w.imagicleShowDuration !== false;
      const showDepartment = w.imagicleShowDepartment !== false;
      const showTotalCalls = w.imagicleShowTotalCalls !== false;

      const allOrgUsers = [...(ov.users || [])];
      const scopedUsers =
        scope === 'department'
          ? allOrgUsers.filter((u) => u.department.toLowerCase() === targetDept.toLowerCase())
          : allOrgUsers;

      // Return ALL organization users so global search & cross-department user selection works regardless of selected department
      const availableUsers = [...allOrgUsers]
        .sort((a, b) => a.displayName.localeCompare(b.displayName))
        .slice(0, 2000)
        .map((u) => ({
          key: u.key,
          displayName: u.displayName,
          primaryExtension: u.primaryExtension || '',
          department: u.department || '',
        }));

      const totalDepartmentUsers = scopedUsers.length;
      const selectedUserSet = new Set(selectedUsers.map((x) => x.toLowerCase()));
      // When explicit users are chosen for monitoring, match across the entire organization so cross-department users work regardless of department filter
      const userFilteredScopedUsers =
        selectedUserSet.size > 0
          ? allOrgUsers.filter((u) => {
              const keys = [
                u.key,
                u.primaryExtension,
                u.username,
                u.displayName,
                ...(u.extensions || []),
              ]
                .map((v) => String(v || '').trim().toLowerCase())
                .filter(Boolean);
              return keys.some((k) => selectedUserSet.has(k));
            })
          : scopedUsers;

      const userMatchesTab = (u: (typeof scopedUsers)[number], tab: HomeImagicleLeaderboardTab) => {
        if (tab === 'total') {
          return includeZeroCallUsers ? true : (u.totalCalls || 0) > 0;
        }
        if (tab === 'missed') {
          if (minInbound > 0 && u.inboundCalls < minInbound) return false;
          if (!includeZeroCallUsers && u.missedInboundCalls <= 0) return false;
          return true;
        }
        if (tab === 'callees') {
          if (minInbound > 0 && !includeZeroCallUsers) return u.inboundCalls >= minInbound;
          return includeZeroCallUsers ? true : u.inboundCalls > 0;
        }
        if (tab === 'internal') {
          return includeZeroCallUsers ? true : u.internalOutboundCalls > 0;
        }
        if (tab === 'external') {
          return includeZeroCallUsers ? true : u.externalOutboundCalls > 0;
        }
        if (tab === 'self') {
          return includeZeroCallUsers ? true : (u.selfCalls || 0) > 0;
        }
        return true;
      };

      let ranked = userFilteredScopedUsers.filter((u) => {
        if (includeZeroCallUsers) {
          if (leaderboardTabs.length === 1 && leaderboardTabs[0] === 'missed' && minInbound > 0) {
            return u.inboundCalls >= minInbound;
          }
          return true;
        }
        return leaderboardTabs.some((tb) => userMatchesTab(u, tb));
      });

      if (leaderboardTab === 'total') {
        ranked.sort(
          (a, b) =>
            b.totalCalls - a.totalCalls ||
            b.inboundCalls - a.inboundCalls ||
            a.displayName.localeCompare(b.displayName)
        );
      } else if (leaderboardTab === 'callees') {
        ranked.sort(
          (a, b) =>
            b.inboundCalls - a.inboundCalls ||
            b.totalCalls - a.totalCalls ||
            a.displayName.localeCompare(b.displayName)
        );
      } else if (leaderboardTab === 'internal') {
        ranked.sort(
          (a, b) =>
            b.internalOutboundCalls - a.internalOutboundCalls ||
            b.totalCalls - a.totalCalls ||
            a.displayName.localeCompare(b.displayName)
        );
      } else if (leaderboardTab === 'external') {
        ranked.sort(
          (a, b) =>
            b.externalOutboundCalls - a.externalOutboundCalls ||
            b.totalCalls - a.totalCalls ||
            a.displayName.localeCompare(b.displayName)
        );
      } else if (leaderboardTab === 'self') {
        ranked.sort(
          (a, b) =>
            (b.selfCalls || 0) - (a.selfCalls || 0) ||
            (b.selfDurationSec || 0) - (a.selfDurationSec || 0) ||
            b.totalCalls - a.totalCalls ||
            a.displayName.localeCompare(b.displayName)
        );
      } else {
        ranked.sort(
          (a, b) =>
            b.missedRatePct - a.missedRatePct ||
            b.missedInboundCalls - a.missedInboundCalls ||
            b.inboundCalls - a.inboundCalls ||
            a.displayName.localeCompare(b.displayName)
        );
      }

      const computeFilteredUserCalls = (u: (typeof scopedUsers)[number]): number => {
        if (leaderboardTabs.includes('total')) return u.totalCalls || 0;
        const hasInbound = leaderboardTabs.includes('callees');
        const hasInternalOut = leaderboardTabs.includes('internal');
        const hasExternalOut = leaderboardTabs.includes('external');
        const hasSelf = leaderboardTabs.includes('self');
        const hasMissedOnly =
          !hasInbound && !hasInternalOut && !hasExternalOut && !hasSelf && leaderboardTabs.includes('missed');
        if (hasMissedOnly) return u.inboundCalls || 0;

        let sum = 0;
        if (hasInbound) sum += u.inboundCalls || 0;
        if (hasInternalOut) sum += u.internalOutboundCalls || 0;
        if (hasExternalOut) sum += u.externalOutboundCalls || 0;
        if (hasInbound && hasInternalOut) {
          sum -= Math.min(
            u.selfCalls || 0,
            Math.min(u.inboundCalls || 0, u.internalOutboundCalls || 0)
          );
        } else if (hasSelf && !hasInbound && !hasInternalOut) {
          sum += u.selfCalls || 0;
        }
        return Math.max(0, sum);
      };

      const matchedSummary = ranked.reduce(
        (acc, u) => {
          acc.totalCalls += u.totalCalls || 0;
          acc.filteredCalls += computeFilteredUserCalls(u);
          acc.inboundCalls += u.inboundCalls || 0;
          acc.answeredInboundCalls += u.answeredInboundCalls || 0;
          acc.missedInboundCalls += u.missedInboundCalls || 0;
          acc.internalOutboundCalls += u.internalOutboundCalls || 0;
          acc.externalOutboundCalls += u.externalOutboundCalls || 0;
          acc.selfCalls += u.selfCalls || 0;
          return acc;
        },
        {
          totalCalls: 0,
          filteredCalls: 0,
          inboundCalls: 0,
          answeredInboundCalls: 0,
          missedInboundCalls: 0,
          internalOutboundCalls: 0,
          externalOutboundCalls: 0,
          selfCalls: 0,
        }
      );

      const totalMatchingUsers = ranked.length;
      const effectiveLimit =
        selectedUsers.length > 0
          ? Math.min(100, Math.max(topLimit, selectedUsers.length))
          : topLimit;
      const rows = ranked.slice(0, effectiveLimit).map((u) => ({
        key: u.key,
        displayName: u.displayName,
        primaryExtension: u.primaryExtension || '',
        department: u.department || '',
        totalCalls: u.totalCalls || 0,
        outboundCalls: u.outboundCalls || 0,
        inboundCalls: u.inboundCalls || 0,
        internalInboundCalls: u.internalInboundCalls || 0,
        externalInboundCalls: u.externalInboundCalls || 0,
        answeredInboundCalls: u.answeredInboundCalls || 0,
        missedInboundCalls: u.missedInboundCalls || 0,
        missedRatePct: u.missedRatePct || 0,
        internalOutboundCalls: u.internalOutboundCalls || 0,
        externalOutboundCalls: u.externalOutboundCalls || 0,
        filteredCalls: computeFilteredUserCalls(u),
        selfCalls: u.selfCalls || 0,
        selfDurationSec: u.selfDurationSec || 0,
        totalDurationSec: u.totalDurationSec || 0,
      }));

      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'ok',
        collectedAt,
        data: {
          connectorId: ov.connectorId,
          connectorName: ov.connectorName,
          baseUrl: ov.connectorBaseUrl,
          range,
          fromIso: ov.fromIso,
          toIso: ov.toIso,
          scope,
          department:
            scope === 'department'
              ? availableDepartments.find((d) => d.toLowerCase() === targetDept.toLowerCase()) ||
                targetDept
              : '',
          availableDepartments,
          availableUsers,
          selectedUsers,
          leaderboardTab,
          leaderboardTabs,
          minInbound,
          topLimit,
          showUserCount,
          includeZeroCallUsers,
          showDuration,
          showDepartment,
          showTotalCalls,
          totalMatchingUsers,
          totalDepartmentUsers,
          matchedSummary,
          rows,
          servedFromDb: ov.servedFromDb,
        },
      };
    } else if (w.widgetId === 'panel_active_sessions') {
      if (liveSessionsError || !liveSessionsCache) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: liveSessionsError?.errorEn || 'Active panel sessions unavailable.',
          errorFa: liveSessionsError?.errorFa || 'اطلاعات نشست‌های فعال کاربران پنل در دسترس نیست.',
        };
      } else {
        const topLimit = Math.min(25, Math.max(3, Number(w.topLimit) || 15));
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'ok',
          collectedAt,
          data: {
            ...liveSessionsCache,
            users: liveSessionsCache.users.slice(0, topLimit),
          },
        };
      }
    } else if (w.widgetId === 'panel_login_activity_24h') {
      const tf: HomeAuditWidgetTimeframe =
        w.timeframe === '1h' || w.timeframe === '24h' || w.timeframe === '7d' || w.timeframe === '30d'
          ? w.timeframe
          : '24h';
      const rep = loginReportsByTimeframe.get(tf);
      const repErr = loginReportErrorsByTimeframe.get(tf);
      if (!rep || repErr) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: repErr?.errorEn || 'Panel login activity report unavailable.',
          errorFa: repErr?.errorFa || 'گزارش ورود کاربران پنل در دسترس نیست.',
        };
        continue;
      }

      const topLimit = Math.min(25, Math.max(3, Number(w.topLimit) || 10));
      const presenceMap = commsPresenceCache || {};
      const methodCounts = new Map<string, number>();
      const deviceCounts = { desktop: 0, mobile: 0, tablet: 0, api_client: 0, unknown: 0 };

      for (const ev of rep.events) {
        if (ev.outcome !== 'login_success') continue;
        const m = String(ev.authMethod || 'local');
        methodCounts.set(m, (methodCounts.get(m) || 0) + 1);
        const dt = ev.deviceType || 'unknown';
        if (dt in deviceCounts) {
          deviceCounts[dt as keyof typeof deviceCounts] += 1;
        } else {
          deviceCounts.unknown += 1;
        }
      }

      const resolvePresence = (username: string): 'online' | 'idle' | 'offline' => {
        const clean = (username || '').trim().toLowerCase();
        if (!clean) return 'offline';
        if (presenceMap[clean]) return presenceMap[clean];
        const base = extractBaseUsernameForBlockMatch(clean);
        if (base && presenceMap[base]) return presenceMap[base];
        return 'offline';
      };

      const mappedUsers = [...rep.users]
        .sort((a, b) => {
          if (b.totalLogins !== a.totalLogins) return b.totalLogins - a.totalLogins;
          return (
            new Date(b.lastLoginAt || b.lastEventAt).getTime() -
            new Date(a.lastLoginAt || a.lastEventAt).getTime()
          );
        })
        .slice(0, topLimit)
        .map((u) => ({
          username: u.username,
          fullName: u.fullName,
          role: u.role,
          userType: u.userType,
          totalLogins: u.totalLogins,
          failedAttempts: u.failedAttempts,
          blockedAttempts: u.blockedAttempts,
          lastLoginAt: u.lastLoginAt,
          lastIp: u.lastIp,
          lastBrowser: u.lastBrowser,
          lastOs: u.lastOs,
          lastDeviceType: u.lastDeviceType,
          lastAuthMethod: u.lastAuthMethod,
          distinctIpsCount: u.ips.length,
          distinctDevicesCount: u.browsers.length,
          presence: resolvePresence(u.username),
        }));

      const activeOnlineNow = rep.users.filter((u) => {
        const st = resolvePresence(u.username);
        return st === 'online' || st === 'idle';
      }).length;

      const payload: PanelLoginActivityWidgetData = {
        timeframe: tf,
        totalEvents: rep.summary.totalEvents,
        successfulLogins: rep.summary.successfulLogins,
        failedAttempts: rep.summary.failedAttempts,
        blockedAttempts: rep.summary.blockedAttempts,
        twoFactorChallenges: rep.summary.twoFactorChallenges,
        logoutEvents: rep.summary.logoutEvents,
        uniqueUsers: rep.summary.uniqueUsers,
        uniqueLoggedInUsers: rep.summary.uniqueLoggedInUsers,
        uniqueIps: rep.summary.uniqueIps,
        uniqueBrowsers: rep.summary.uniqueBrowsers,
        activeOnlineNow,
        byAuthMethod: Array.from(methodCounts.entries())
          .map(([method, count]) => ({ method, count }))
          .sort((a, b) => b.count - a.count),
        byDeviceType: deviceCounts,
        topUsers: mappedUsers,
      };

      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'ok',
        collectedAt,
        data: payload,
      };
    } else if (w.widgetId === 'panel_failed_logins_blocked') {
      const tf: HomeAuditWidgetTimeframe =
        w.timeframe === '1h' || w.timeframe === '24h' || w.timeframe === '7d' || w.timeframe === '30d'
          ? w.timeframe
          : '24h';
      const rep = loginReportsByTimeframe.get(tf);
      const repErr = loginReportErrorsByTimeframe.get(tf);
      if (!rep || repErr) {
        results[w.instanceId] = {
          instanceId: w.instanceId,
          widgetId: w.widgetId,
          status: 'error',
          collectedAt,
          errorEn: repErr?.errorEn || 'Failed logins & security blocks telemetry unavailable.',
          errorFa: repErr?.errorFa || 'آمار ورودهای ناموفق و دسترسی‌های مسدودشده در دسترس نیست.',
        };
        continue;
      }

      const topLimit = Math.min(25, Math.max(3, Number(w.topLimit) || 10));
      const activeBlockEntries = (authBlocklistCache?.entries || []).filter((e) => e.isActive);
      const blockedIpSet = new Set(
        activeBlockEntries
          .filter((e) => e.targetType === 'ip')
          .map((e) => e.targetValue.trim().toLowerCase())
      );
      const blockedUserSet = new Set(
        activeBlockEntries
          .filter((e) => e.targetType === 'user')
          .map((e) => e.targetValue.trim().toLowerCase())
      );

      const alertEvents = rep.events.filter(
        (ev): ev is (typeof rep.events)[number] & { outcome: 'login_failed' | 'login_blocked' } =>
          ev.outcome === 'login_failed' || ev.outcome === 'login_blocked'
      );

      const ipMap = new Map<
        string,
        { ip: string; count: number; lastSeenAt: string; usernamesSet: Set<string> }
      >();
      const affectedUserSet = new Set<string>();

      for (const ev of alertEvents) {
        const uKey = (ev.username || '').trim();
        if (uKey && uKey.toLowerCase() !== 'unknown') {
          affectedUserSet.add(uKey.toLowerCase());
        }
        const ip = normalizeAuditIpAddress(ev.ipAddress);
        if (!ip || ip === 'Unknown') continue;
        let ipEntry = ipMap.get(ip);
        if (!ipEntry) {
          ipEntry = { ip, count: 0, lastSeenAt: ev.timestamp, usernamesSet: new Set() };
          ipMap.set(ip, ipEntry);
        }
        ipEntry.count += 1;
        if (uKey) ipEntry.usernamesSet.add(uKey);
        if (new Date(ev.timestamp).getTime() > new Date(ipEntry.lastSeenAt).getTime()) {
          ipEntry.lastSeenAt = ev.timestamp;
        }
      }

      const topOffendingIps = Array.from(ipMap.values())
        .sort((a, b) => {
          if (b.count !== a.count) return b.count - a.count;
          return new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime();
        })
        .slice(0, topLimit)
        .map((item) => ({
          ip: item.ip,
          count: item.count,
          lastSeenAt: item.lastSeenAt,
          usernames: Array.from(item.usernamesSet).slice(0, 5),
          isBlockedNow: blockedIpSet.has(item.ip.toLowerCase()),
        }));

      const topTargetedUsers = rep.users
        .filter((u) => u.failedAttempts + u.blockedAttempts > 0)
        .sort((a, b) => {
          const aSum = a.failedAttempts + a.blockedAttempts;
          const bSum = b.failedAttempts + b.blockedAttempts;
          if (bSum !== aSum) return bSum - aSum;
          return (
            new Date(b.lastFailedAt || b.lastEventAt).getTime() -
            new Date(a.lastFailedAt || a.lastEventAt).getTime()
          );
        })
        .slice(0, topLimit)
        .map((u) => {
          const clean = (u.username || '').trim().toLowerCase();
          const base = extractBaseUsernameForBlockMatch(clean);
          return {
            username: u.username,
            fullName: u.fullName,
            failedAttempts: u.failedAttempts,
            blockedAttempts: u.blockedAttempts,
            lastFailedAt: u.lastFailedAt,
            lastIp: u.lastIp,
            isBlockedNow: blockedUserSet.has(clean) || Boolean(base && blockedUserSet.has(base)),
          };
        });

      const payload: PanelFailedLoginsBlockedWidgetData = {
        timeframe: tf,
        failedAttempts: rep.summary.failedAttempts,
        blockedAttempts: rep.summary.blockedAttempts,
        totalAlertEvents: alertEvents.length,
        affectedUsersCount: affectedUserSet.size,
        uniqueOffendingIps: ipMap.size,
        activeBlockedTotal: authBlocklistCache?.summary.activeTotal ?? activeBlockEntries.length,
        activeBlockedUsers:
          authBlocklistCache?.summary.activeUsers ??
          activeBlockEntries.filter((e) => e.targetType === 'user').length,
        activeBlockedIps:
          authBlocklistCache?.summary.activeIps ??
          activeBlockEntries.filter((e) => e.targetType === 'ip').length,
        totalHitsPrevented: authBlocklistCache?.summary.totalHitsPrevented ?? 0,
        topOffendingIps,
        topTargetedUsers,
        recentEvents: alertEvents.slice(0, topLimit).map((ev) => ({
          id: ev.id,
          timestamp: ev.timestamp,
          username: ev.username,
          outcome: ev.outcome,
          authMethod: ev.authMethod,
          ipAddress: ev.ipAddress,
          browserLabel: ev.browserLabel,
          osLabel: ev.osLabel,
          deviceType: ev.deviceType,
          details: ev.details,
        })),
        activeBlocks: activeBlockEntries.slice(0, topLimit).map((b) => ({
          id: b.id,
          targetType: b.targetType,
          displayValue: b.displayValue || b.targetValue,
          reason: b.reason,
          blockedBy: b.blockedBy,
          blockedAt: b.blockedAt,
          expiresAt: b.expiresAt,
          hitCount: b.hitCount,
        })),
      };

      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'ok',
        collectedAt,
        data: payload,
      };
    }
  }

  return {
    collectedAt,
    permissions,
    results,
  };
}
