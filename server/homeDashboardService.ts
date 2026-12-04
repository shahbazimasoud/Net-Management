import { getAllDevices, getAllRemoteServers } from './db';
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

export type HomeWidgetId =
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
  | 'fortigate_top_bandwidth';

export type HomeWidgetChartMode = 'number' | 'bar' | 'donut' | 'table';
export type HomeWidgetSize = '1' | '2' | '3';

export interface HomeWidgetConfig {
  instanceId: string;
  widgetId: HomeWidgetId;
  chartMode: HomeWidgetChartMode;
  size: HomeWidgetSize;
  minHeightPx?: number;
  connectorId?: string;
  selectedInterfaces?: string[];
  expiryDays?: 3 | 7 | 30;
  topLimit?: number;
  exchangeServer?: string;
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
  'exchange_mailboxes_over_5gb',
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
    case 'exchange_mailboxes_over_5gb':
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
  return {
    version: 1,
    autoRefreshSeconds: 60,
    widgets,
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

    const cleaned: HomeWidgetConfig = {
      instanceId,
      widgetId,
      chartMode,
      size,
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
    if (typeof item.topLimit === 'number' && Number.isFinite(item.topLimit)) {
      cleaned.topLimit = Math.min(25, Math.max(3, Math.round(item.topLimit)));
    }
    if (typeof item.exchangeServer === 'string' && item.exchangeServer.trim()) {
      const safeExch = item.exchangeServer.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 128);
      if (safeExch) cleaned.exchangeServer = safeExch;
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
          const data = await collectHomeExchangeOver5GbWidget({
            exchangeServer: hostKey || undefined,
          });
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
            const snap = await collectFortigateMonitorSnapshot({
              connectorId: cid,
              window: 'live',
            });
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
    }
  }

  return {
    collectedAt,
    permissions,
    results,
  };
}
