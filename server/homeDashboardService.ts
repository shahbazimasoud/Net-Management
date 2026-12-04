import { getAllDevices, getAllRemoteServers } from './db';
import {
  collectHomeAdWidgetsSnapshot,
  HomeAdWidgetsSnapshot,
} from './helpdeskAdAuditService';

export type HomeWidgetId =
  | 'devices_status'
  | 'servers_fleet'
  | 'ad_locked_users'
  | 'ad_password_expiring'
  | 'ad_password_expired'
  | 'fortigate_ports'
  | 'fortigate_auth_users'
  | 'forticlient_vpn_users'
  | 'forticlient_top_durations'
  | 'fortigate_top_bandwidth';

export type HomeWidgetChartMode = 'number' | 'bar' | 'donut' | 'table';
export type HomeWidgetSize = '1' | '2' | '3';

export interface HomeWidgetConfig {
  instanceId: string;
  widgetId: HomeWidgetId;
  chartMode: HomeWidgetChartMode;
  size: HomeWidgetSize;
  connectorId?: string;
  selectedInterfaces?: string[];
  expiryDays?: 3 | 7 | 30;
  topLimit?: number;
  titleOverride?: string;
}

export interface UserHomeDashboardLayout {
  version: number;
  autoRefreshSeconds: number;
  widgets: HomeWidgetConfig[];
  updatedAt: string;
}

export interface HomeDashboardPermissions {
  canViewHomeDashboard: boolean;
  canViewDevicesWidget: boolean;
  canViewServersWidget: boolean;
  canViewAdWidgets: boolean;
  canViewFortigateWidgets: boolean;
}

const VALID_WIDGET_IDS = new Set<HomeWidgetId>([
  'devices_status',
  'servers_fleet',
  'ad_locked_users',
  'ad_password_expiring',
  'ad_password_expired',
  'fortigate_ports',
  'fortigate_auth_users',
  'forticlient_vpn_users',
  'forticlient_top_durations',
  'fortigate_top_bandwidth',
]);

const VALID_CHART_MODES = new Set<HomeWidgetChartMode>(['number', 'bar', 'donut', 'table']);
const VALID_SIZES = new Set<HomeWidgetSize>(['1', '2', '3']);
const ALLOWED_REFRESH_INTERVALS = new Set<number>([0, 15, 30, 60, 120, 300]);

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

  return {
    canViewHomeDashboard,
    canViewDevicesWidget,
    canViewServersWidget,
    canViewAdWidgets,
    canViewFortigateWidgets,
  };
}

export function isWidgetPermitted(
  widgetId: HomeWidgetId,
  perms: HomeDashboardPermissions
): boolean {
  if (!perms.canViewHomeDashboard) return false;
  switch (widgetId) {
    case 'devices_status':
      return perms.canViewDevicesWidget;
    case 'servers_fleet':
      return perms.canViewServersWidget;
    case 'ad_locked_users':
    case 'ad_password_expiring':
    case 'ad_password_expired':
      return perms.canViewAdWidgets;
    case 'fortigate_ports':
    case 'fortigate_auth_users':
    case 'forticlient_vpn_users':
    case 'forticlient_top_durations':
    case 'fortigate_top_bandwidth':
      return perms.canViewFortigateWidgets;
    default:
      return false;
  }
}

export function buildStarterHomeLayout(perms: HomeDashboardPermissions): UserHomeDashboardLayout {
  const widgets: HomeWidgetConfig[] = [];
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
  return {
    version: 1,
    autoRefreshSeconds: 60,
    widgets,
    updatedAt: new Date().toISOString(),
  };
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
      ? 'table'
      : 'bar';

    const size = VALID_SIZES.has(String(item.size) as HomeWidgetSize)
      ? (String(item.size) as HomeWidgetSize)
      : '1';

    const cleaned: HomeWidgetConfig = {
      instanceId,
      widgetId,
      chartMode,
      size,
    };

    if (typeof item.connectorId === 'string' && item.connectorId.trim()) {
      cleaned.connectorId = item.connectorId.trim().slice(0, 128);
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
    if (typeof item.topLimit === 'number' && Number.isFinite(item.topLimit)) {
      cleaned.topLimit = Math.min(25, Math.max(3, Math.round(item.topLimit)));
    }
    if (typeof item.titleOverride === 'string' && item.titleOverride.trim()) {
      cleaned.titleOverride = item.titleOverride.trim().slice(0, 80);
    }

    sanitizedWidgets.push(cleaned);
  }

  const rawRefresh = Number(rawLayout.autoRefreshSeconds);
  const autoRefreshSeconds = ALLOWED_REFRESH_INTERVALS.has(rawRefresh) ? rawRefresh : 60;

  return {
    version: 1,
    autoRefreshSeconds,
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

export async function collectHomeDashboardTelemetry(params: {
  requestedWidgets: HomeWidgetConfig[];
  allowedDeviceIds: string[] | null;
  allowedServerIds: string[] | null;
  permissions: HomeDashboardPermissions;
}): Promise<{
  collectedAt: string;
  permissions: HomeDashboardPermissions;
  results: Record<string, any>;
}> {
  const { requestedWidgets, allowedDeviceIds, allowedServerIds, permissions } = params;
  const collectedAt = new Date().toISOString();
  const results: Record<string, any> = {};

  const neededTypes = new Set<HomeWidgetId>();
  for (const w of requestedWidgets) {
    if (w && VALID_WIDGET_IDS.has(w.widgetId)) {
      neededTypes.add(w.widgetId);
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
      adSnapshot = await collectHomeAdWidgetsSnapshot();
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

    if (w.widgetId === 'devices_status') {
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
    } else {
      results[w.instanceId] = {
        instanceId: w.instanceId,
        widgetId: w.widgetId,
        status: 'unconfigured',
        collectedAt,
        errorEn: 'Widget telemetry collector not yet enabled in this build phase.',
        errorFa: 'ماژول جمع‌آوری داده این ویجت در فاز بعدی فعال می‌شود.',
      };
    }
  }

  return {
    collectedAt,
    permissions,
    results,
  };
}
