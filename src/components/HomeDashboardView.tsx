import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Trash2,
  BarChart3,
  BarChart2,
  PieChart,
  Hash,
  Network,
  Server,
  ExternalLink,
  Loader2,
  Save,
  Lock,
  CalendarClock,
  KeyRound,
  Activity,
  Users,
  ShieldCheck,
  Clock,
  Gauge,
  Download,
  Settings2,
  Timer,
  GripVertical,
  Filter,
  Mail,
  Cpu,
  Shield,
  FileText,
  Award,
  Headphones,
  UserCheck,
  LogIn,
  Smartphone,
  Monitor,
  Tablet,
  Terminal,
  PhoneCall,
  Building2,
  ListFilter,
  Trophy,
  Check,
  Search,
  ArrowDown,
} from 'lucide-react';
import {
  AccessPolicy,
  AdLockedUsersWidgetData,
  AdPasswordExpiredWidgetData,
  AdPasswordExpiringWidgetData,
  ContractsOverviewWidgetData,
  DEFAULT_HOME_WIDGET_REFRESH_SECONDS,
  DevicesStatusWidgetData,
  ExchangeMailboxOver5GbWidgetData,
  ForticlientTopDurationsWidgetData,
  ForticlientVpnUsersWidgetData,
  FortigateAuthUsersWidgetData,
  FortigatePortsWidgetData,
  FortigateTopBandwidthWidgetData,
  HOME_WIDGET_REFRESH_OPTIONS,
  HomeAuditWidgetTimeframe,
  HomeDashboardPermissions,
  HomeFortigateConnectorOption,
  HomeImagicleConnectorOption,
  HomeImagicleLeaderboardTab,
  HomeImagicleScope,
  HomeImagicleTimeRange,
  HomeSdpConnectorOption,
  HomeWidgetChartMode,
  HomeWidgetConfig,
  HomeWidgetSize,
  HomeWidgetTelemetryResult,
  ImagicleTotalCallsWidgetData,
  ImagicleUserLeaderboardWidgetData,
  LicensesOverviewWidgetData,
  PanelActiveSessionsWidgetData,
  PanelFailedLoginsBlockedWidgetData,
  PanelHostResourcesWidgetData,
  PanelLoginActivityWidgetData,
  SdpTechnicianTicketLoadWidgetData,
  ServersFleetWidgetData,
  SslCertificatesWidgetData,
  UserHomeDashboardLayout,
} from '../types';
import { AuthUser, useAuth } from '../context/AuthContext';
import { useModalDock } from '../context/ModalDockContext';
import {
  fetchHomeDashboardLayout,
  fetchHomeDashboardTelemetry,
  fetchHomeFortigateConnectors,
  fetchHomeImagicleConnectors,
  fetchHomeSdpConnectors,
  resetHomeDashboardLayout,
  saveHomeDashboardLayout,
} from '../services/api';
import { isTabAllowed } from '../services/settingsStorage';
import { ActiveTab } from './Sidebar';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import {
  HomeBarChart,
  HomeChartDatum,
  HomeColumnChart,
  HomeDonutChart,
  HomeKpiHero,
  HomeStatusMatrix,
  HomeStatusTileItem,
} from './home/HomeDashboardCharts';
import {
  HOME_WIDGET_CATALOG,
  HomeWidgetAddExtras,
  HomeWidgetCatalogModal,
  HomeWidgetDefinition,
} from './home/HomeWidgetCatalogModal';
import {
  SdpCompetitiveConfigDrawer,
  SdpCompetitiveWidgetBody,
  formatSdpDurationMs,
  getEffectiveSdpVisibleColumns,
  isSdpCompetitiveWidgetId,
  resolveDefaultSdpWidgetTimeframe,
} from './home/SdpCompetitiveWidgets';
import { getSdpPresetLabel } from '../utils/sdpDatePresets';

interface HomeDashboardViewProps {
  isActive?: boolean;
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateTab: (tab: ActiveTab) => void;
  onNavigateAuditSection?: (section: 'logins' | 'blocked') => void;
  onInvestigateAdUser?: (username: string) => void;
}

const DEFAULT_PERMS: HomeDashboardPermissions = {
  canViewHomeDashboard: true,
  canViewDevicesWidget: true,
  canViewServersWidget: true,
  canViewAdWidgets: false,
  canViewFortigateWidgets: false,
  canViewSslWidget: true,
  canViewContractsWidget: true,
  canViewLicensesWidget: true,
  canViewSdpWidgets: false,
  canViewAuditWidgets: false,
  canViewImagicleWidgets: false,
};

function formatImagicleRangeLabel(range: HomeImagicleTimeRange | string | undefined, isEn: boolean): string {
  switch (range) {
    case 'today':
      return isEn ? 'Today' : 'امروز';
    case 'yesterday':
      return isEn ? 'Yesterday' : 'دیروز';
    case '7d':
      return isEn ? 'Last 7d' : '۷ روز گذشته';
    case '90d':
      return isEn ? 'Last 90d' : '۹۰ روز گذشته';
    case '180d':
      return isEn ? 'Last 180d' : '۱۸۰ روز گذشته';
    case '30d':
    default:
      return isEn ? 'Last 30d' : '۳۰ روز گذشته';
  }
}

function formatImagicleLeaderboardTabLabel(
  tab: HomeImagicleLeaderboardTab | string | undefined,
  isEn: boolean
): string {
  switch (tab) {
    case 'total':
      return isEn ? 'Total Calls' : 'کل تماس‌ها';
    case 'internal':
      return isEn ? 'Top Internal Callers' : 'بیشترین تماس داخلی';
    case 'external':
      return isEn ? 'Top External Callers' : 'بیشترین تماس بیرون سازمان';
    case 'self':
      return isEn ? 'Top Self-Call Users' : 'تماس با خود';
    case 'missed':
      return isEn ? 'Highest Missed Rate' : 'بیشترین نرخ بی‌پاسخ';
    case 'callees':
    default:
      return isEn ? 'Most Called (Inbound)' : 'پرتماس‌ترین ورودی‌ها';
  }
}

function formatImagicleLeaderboardTabShortLabel(
  tab: HomeImagicleLeaderboardTab | string | undefined,
  isEn: boolean
): string {
  switch (tab) {
    case 'total':
      return isEn ? 'Total Calls' : 'کل تماس‌ها';
    case 'internal':
      return isEn ? 'Internal' : 'داخلی';
    case 'external':
      return isEn ? 'External' : 'بیرون سازمان';
    case 'self':
      return isEn ? 'Self Calls' : 'تماس با خود';
    case 'missed':
      return isEn ? 'Missed %' : 'نرخ بی‌پاسخ';
    case 'callees':
    default:
      return isEn ? 'Inbound' : 'ورودی';
  }
}

function resolveImagicleTabsList(
  tabs: HomeImagicleLeaderboardTab[] | undefined,
  singleTab: HomeImagicleLeaderboardTab | undefined
): { tabs: HomeImagicleLeaderboardTab[]; primary: HomeImagicleLeaderboardTab } {
  const valid = new Set<HomeImagicleLeaderboardTab>([
    'callees',
    'internal',
    'external',
    'self',
    'missed',
    'total',
  ]);
  const list = Array.isArray(tabs)
    ? Array.from(new Set(tabs.filter((t): t is HomeImagicleLeaderboardTab => valid.has(t))))
    : [];
  const fallback: HomeImagicleLeaderboardTab = valid.has(singleTab as any)
    ? (singleTab as HomeImagicleLeaderboardTab)
    : 'callees';
  const resolved = list.length > 0 ? list : [fallback];
  const primary =
    valid.has(singleTab as any) && resolved.includes(singleTab as HomeImagicleLeaderboardTab)
      ? (singleTab as HomeImagicleLeaderboardTab)
      : resolved[0];
  return { tabs: resolved, primary };
}

function computeFilteredImagicleUserCalls(
  r: {
    totalCalls?: number;
    inboundCalls?: number;
    internalOutboundCalls?: number;
    externalOutboundCalls?: number;
    selfCalls?: number;
    filteredCalls?: number;
  },
  activeTabs: HomeImagicleLeaderboardTab[]
): number {
  if (activeTabs.includes('total')) return r.totalCalls ?? 0;
  const hasInbound = activeTabs.includes('callees');
  const hasInternalOut = activeTabs.includes('internal');
  const hasExternalOut = activeTabs.includes('external');
  const hasSelf = activeTabs.includes('self');
  const hasMissedOnly =
    !hasInbound && !hasInternalOut && !hasExternalOut && !hasSelf && activeTabs.includes('missed');
  if (hasMissedOnly) return r.inboundCalls ?? 0;

  let sum = 0;
  if (hasInbound) sum += r.inboundCalls ?? 0;
  if (hasInternalOut) sum += r.internalOutboundCalls ?? 0;
  if (hasExternalOut) sum += r.externalOutboundCalls ?? 0;
  if (hasInbound && hasInternalOut) {
    sum -= Math.min(
      r.selfCalls ?? 0,
      Math.min(r.inboundCalls ?? 0, r.internalOutboundCalls ?? 0)
    );
  } else if (hasSelf && !hasInbound && !hasInternalOut) {
    sum += r.selfCalls ?? 0;
  }
  return Math.max(0, sum);
}

function formatImagicleLeaderboardMultiLabel(
  tabs: HomeImagicleLeaderboardTab[],
  isEn: boolean
): string {
  if (tabs.length <= 1) {
    return formatImagicleLeaderboardTabLabel(tabs[0], isEn);
  }
  return tabs.map((t) => formatImagicleLeaderboardTabShortLabel(t, isEn)).join(' · ');
}

const VALID_WIDGET_REFRESH_SET = new Set<number>(
  HOME_WIDGET_REFRESH_OPTIONS.map((o) => o.seconds)
);

function resolveWidgetRefreshSeconds(w: HomeWidgetConfig): number {
  const n = Number(w.refreshIntervalSeconds);
  return VALID_WIDGET_REFRESH_SET.has(n) ? n : DEFAULT_HOME_WIDGET_REFRESH_SECONDS;
}

function hasPersianChars(value: unknown): boolean {
  return typeof value === 'string' && /[\u0600-\u06FF]/.test(value);
}

interface WidgetRefreshHealth {
  state: 'stale_warning' | 'disconnected';
  errorEn: string;
  errorFa: string;
  failedAt: string;
  consecutiveFailures: number;
}

function classifyWidgetRefreshFailure(
  errorEn: string,
  errorFa: string,
  httpStatus: number | undefined,
  prevFailures: number
): 'stale_warning' | 'disconnected' {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'disconnected';
  }
  const combined = `${errorEn} ${errorFa}`.toLowerCase();
  const isTimeout =
    combined.includes('timed out') ||
    combined.includes('timeout') ||
    combined.includes('پایان رسید') ||
    combined.includes('مهلت زمانی');
  const isDisconnected =
    httpStatus === 0 ||
    httpStatus === 502 ||
    httpStatus === 503 ||
    httpStatus === 504 ||
    combined.includes('failed to fetch') ||
    combined.includes('networkerror') ||
    combined.includes('network error') ||
    combined.includes('econnrefused') ||
    combined.includes('econnreset') ||
    combined.includes('ehostunreach') ||
    combined.includes('enetunreach') ||
    combined.includes('enotfound') ||
    combined.includes('socket hang up') ||
    combined.includes('offline') ||
    combined.includes('disconnected') ||
    combined.includes('unreachable') ||
    combined.includes('قطع') ||
    combined.includes('عدم اتصال');

  if (isDisconnected && !isTimeout) {
    return 'disconnected';
  }
  if (prevFailures + 1 >= 3 && !isTimeout) {
    return 'disconnected';
  }
  if (isDisconnected && prevFailures + 1 >= 2) {
    return 'disconnected';
  }
  return 'stale_warning';
}

function hasAuthenticWidgetData(entry?: HomeWidgetTelemetryResult | null): boolean {
  return Boolean(entry && entry.status === 'ok' && entry.data !== undefined && entry.data !== null);
}

function buildDashboardError(
  err: any,
  fallbackEn: string,
  fallbackFa: string
): { en: string; fa: string; status?: number } {
  const status = typeof err?.status === 'number' ? err.status : undefined;
  const rawMessage = typeof err?.message === 'string' ? err.message.trim() : '';
  const isAuthError =
    status === 401 ||
    /authentication\s+is\s+required/i.test(rawMessage) ||
    /احراز\s+هویت\s+الزامی/.test(rawMessage);

  if (isAuthError) {
    const rawEn =
      typeof err?.errorEn === 'string' && err.errorEn.trim() && !hasPersianChars(err.errorEn)
        ? err.errorEn.trim()
        : rawMessage && !hasPersianChars(rawMessage)
        ? rawMessage
        : 'Authentication is required.';
    const rawFa =
      typeof err?.errorFa === 'string' && err.errorFa.trim() && hasPersianChars(err.errorFa)
        ? err.errorFa.trim()
        : rawMessage && hasPersianChars(rawMessage)
        ? rawMessage
        : 'احراز هویت الزامی است.';
    return { en: rawEn, fa: rawFa, status: status ?? 401 };
  }

  const enMsg =
    (typeof err?.errorEn === 'string' && err.errorEn.trim() && !hasPersianChars(err.errorEn)
      ? err.errorEn.trim()
      : '') ||
    (rawMessage && !hasPersianChars(rawMessage) ? rawMessage : '') ||
    fallbackEn;
  const faMsg =
    (typeof err?.errorFa === 'string' && err.errorFa.trim() && hasPersianChars(err.errorFa)
      ? err.errorFa.trim()
      : '') ||
    (rawMessage && hasPersianChars(rawMessage) ? rawMessage : '') ||
    fallbackFa;
  return { en: enMsg, fa: faMsg, status };
}

function formatDisplayTimestamp(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleTimeString(isEn ? 'en-US' : 'fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return d.toISOString().slice(11, 19);
  }
}

function formatAuditTimeframeLabel(tf: HomeAuditWidgetTimeframe | undefined, isEn: boolean): string {
  switch (tf) {
    case '1h':
      return isEn ? 'Last 1 Hour' : '۱ ساعت اخیر';
    case '7d':
      return isEn ? 'Last 7 Days' : '۷ روز اخیر';
    case '30d':
      return isEn ? 'Last 30 Days' : '۳۰ روز اخیر';
    case '24h':
    default:
      return isEn ? 'Last 24 Hours' : '۲۴ ساعت اخیر';
  }
}

function formatDeviceTypeLabel(dt: string | undefined, isEn: boolean): string {
  switch (dt) {
    case 'desktop':
      return isEn ? 'Desktop' : 'دسکتاپ';
    case 'mobile':
      return isEn ? 'Mobile' : 'موبایل';
    case 'tablet':
      return isEn ? 'Tablet' : 'تبلت';
    case 'api_client':
      return isEn ? 'API / CLI' : 'API / ترمینال';
    default:
      return isEn ? 'Other' : 'نامشخص';
  }
}

function formatAuthMethodShortLabel(method: string | undefined, isEn: boolean): string {
  switch (method) {
    case 'ad':
      return 'Active Directory';
    case '2fa':
      return isEn ? '2FA TOTP' : 'تایید دومرحله‌ای';
    case 'trusted_device':
      return isEn ? 'Trusted Device' : 'دستگاه مورداعتماد';
    case 'local':
      return isEn ? 'Local Auth' : 'حساب محلی';
    default:
      return method || (isEn ? 'Other' : 'سایر');
  }
}

function formatBytesCompact(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

function formatDurationCompact(sec: number | null | undefined, isEn: boolean): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return '—';
  const s = Math.floor(sec);
  const days = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (days > 0) {
    return isEn ? `${days}d ${hrs}h` : `${days} روز ${hrs} ساعت`;
  }
  if (hrs > 0) {
    return isEn ? `${hrs}h ${mins}m` : `${hrs} ساعت ${mins} دقیقه`;
  }
  return isEn ? `${Math.max(1, mins)}m` : `${Math.max(1, mins)} دقیقه`;
}

function escapeHtmlStr(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function exportHomeDashboardHtmlReport(params: {
  isEn: boolean;
  greetingName: string;
  lastCollectedAt: string | null;
  layout: UserHomeDashboardLayout;
  telemetry: Record<string, HomeWidgetTelemetryResult>;
}) {
  const { isEn, greetingName, lastCollectedAt, layout, telemetry } = params;
  const dir = isEn ? 'ltr' : 'rtl';
  const lang = isEn ? 'en' : 'fa';

  const widgetSections = layout.widgets
    .map((w) => {
      const def = HOME_WIDGET_CATALOG.find((c) => c.widgetId === w.widgetId);
      const title = w.titleOverride || (def ? (isEn ? def.titleEn : def.titleFa) : w.widgetId);
      const res = telemetry[w.instanceId];

      let bodyHtml = `<p class="muted">${escapeHtmlStr(
        isEn ? 'Telemetry unavailable.' : 'داده‌ای دریافت نشده است.'
      )}</p>`;

      if (res && res.status !== 'ok') {
        const safeErrEn =
          res.errorEn && !hasPersianChars(res.errorEn)
            ? res.errorEn
            : 'Telemetry unavailable.';
        const safeErrFa = res.errorFa || res.errorEn || 'داده‌ای دریافت نشده است.';
        bodyHtml = `<p class="warn">${escapeHtmlStr(isEn ? safeErrEn : safeErrFa)}</p>`;
      } else if (res && res.data) {
        const d: any = res.data;
        if (w.widgetId === 'panel_host_resources') {
          const ifacesRows = (d.network?.interfaces || [])
            .slice(0, 6)
            .map(
              (n: any) =>
                `<tr><td>${escapeHtmlStr(n.name)}</td><td>${n.rxMbps} Mbps</td><td>${n.txMbps} Mbps</td><td>${escapeHtmlStr(
                  formatBytesCompact((n.rxBytes || 0) + (n.txBytes || 0))
                )}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.hostname)} (${escapeHtmlStr(d.distro)}) · CPU: <strong>${
            d.cpu?.usagePct
          }%</strong> · RAM: <strong>${d.memory?.usagePct}%</strong> (${escapeHtmlStr(
            formatBytesCompact(d.memory?.usedBytes)
          )} / ${escapeHtmlStr(formatBytesCompact(d.memory?.totalBytes))}) · ${
            isEn ? 'DB Disk' : 'دیسک دیتابیس'
          } (<code>${escapeHtmlStr(d.dbDisk?.mount)}</code>): <strong>${
            d.dbDisk?.usagePct
          }%</strong> (${escapeHtmlStr(formatBytesCompact(d.dbDisk?.usedBytes))} / ${escapeHtmlStr(
            formatBytesCompact(d.dbDisk?.totalBytes)
          )}) · Net: <strong>↓ ${d.network?.totalRxMbps ?? 0} / ↑ ${
            d.network?.totalTxMbps ?? 0
          } Mbps</strong></p>${
            ifacesRows
              ? `<table><thead><tr><th>NIC</th><th>Rx</th><th>Tx</th><th>${
                  isEn ? 'Total Traffic' : 'حجم کل'
                }</th></tr></thead><tbody>${ifacesRows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'devices_status') {
          bodyHtml = `<p>${isEn ? 'Total' : 'کل'}: <strong>${d.total}</strong> · ${
            isEn ? 'Online' : 'آنلاین'
          }: <strong style="color:#16a34a">${d.online}</strong> · ${
            isEn ? 'Offline' : 'آفلاین'
          }: <strong style="color:#dc2626">${d.offline}</strong> (${d.availabilityPct}%)</p>`;
        } else if (w.widgetId === 'servers_fleet') {
          bodyHtml = `<p>${isEn ? 'Total Servers' : 'کل سرورها'}: <strong>${
            d.total
          }</strong> · Windows: <strong>${d.windowsCount}</strong> · Linux: <strong>${
            d.linuxCount
          }</strong></p>`;
        } else if (w.widgetId === 'ad_locked_users') {
          const rows = (d.users || [])
            .slice(0, 20)
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.samAccountName)}</td><td>${escapeHtmlStr(
                  u.displayName
                )}</td><td>${escapeHtmlStr(u.department || '—')}</td><td>${u.badPwdCount}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${isEn ? 'Locked Out' : 'قفل‌شده فعلی'}: <strong>${
            d.lockedCount
          }</strong> · ${isEn ? 'Imminent Risk' : 'آستانه قفل'}: <strong>${
            d.imminentRiskCount
          }</strong></p>${
            rows
              ? `<table><thead><tr><th>SAM</th><th>${isEn ? 'Name' : 'نام'}</th><th>${
                  isEn ? 'Dept' : 'دپارتمان'
                }</th><th>Bad Pwd</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'ad_password_expiring') {
          bodyHtml = `<p>${isEn ? '≤ 3 Days' : '≤ ۳ روز'}: <strong>${
            d.within3DaysCount
          }</strong> · ${isEn ? '≤ 7 Days' : '≤ ۷ روز'}: <strong>${
            d.within7DaysCount
          }</strong> · ${isEn ? '≤ 30 Days' : '≤ ۳۰ روز'}: <strong>${d.within30DaysCount}</strong></p>`;
        } else if (w.widgetId === 'ad_password_expired') {
          const rows = (d.users || [])
            .slice(0, 25)
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.samAccountName)}</td><td>${escapeHtmlStr(
                  u.displayName
                )}</td><td>${escapeHtmlStr(u.department || '—')}</td><td>${escapeHtmlStr(
                  u.reasonType === 'must_change_next_logon'
                    ? isEn
                      ? 'Must change'
                      : 'تغییر اجباری'
                    : `${u.expiredDaysAgo ?? '—'}d`
                )}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${isEn ? 'Total Expired' : 'کل منقضی‌شده'}: <strong>${
            d.totalExpired
          }</strong></p>${
            rows
              ? `<table><thead><tr><th>SAM</th><th>${isEn ? 'Name' : 'نام'}</th><th>${
                  isEn ? 'Dept' : 'دپارتمان'
                }</th><th>${isEn ? 'Status' : 'وضعیت'}</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'exchange_mailboxes_over_5gb') {
          const rows = (d.users || [])
            .slice(0, 7)
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.samAccountName)}</td><td>${escapeHtmlStr(
                  u.displayName
                )}</td><td>${escapeHtmlStr(u.databaseName || '—')}</td><td><strong>${escapeHtmlStr(
                  `${u.usedGb} GB`
                )}</strong></td></tr>`
            )
            .join('');
          bodyHtml = `<p>${isEn ? 'Mailboxes > 5 GB' : 'میل‌باکس‌های بالای ۵ گیگ'}: <strong>${
            d.over5GbCount
          }</strong> / ${d.totalMailboxesScanned} (${escapeHtmlStr(d.exchangeHostUsed || '')})</p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'Username' : 'نام کاربری'}</th><th>${
                  isEn ? 'Name' : 'نام'
                }</th><th>DB</th><th>${isEn ? 'Used' : 'مصرف'}</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'fortigate_ports') {
          const rows = (d.interfaces || [])
            .slice(0, 20)
            .map(
              (i: any) =>
                `<tr><td>${escapeHtmlStr(i.name)}</td><td>${escapeHtmlStr(
                  i.status.toUpperCase()
                )}</td><td>${
                  i.rxMbps !== null ? `${i.rxMbps} Mbps` : formatBytesCompact(i.rxBytes)
                }</td><td>${
                  i.txMbps !== null ? `${i.txMbps} Mbps` : formatBytesCompact(i.txBytes)
                }</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.hostname)} · Up: <strong>${d.upCount}</strong> / ${
            d.monitoredCount
          }</p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'Port' : 'پورت'}</th><th>${
                  isEn ? 'Link' : 'لینک'
                }</th><th>Rx</th><th>Tx</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'fortigate_auth_users') {
          bodyHtml = `<p>${escapeHtmlStr(d.hostname)} · ${
            isEn ? 'Authenticated Users' : 'کاربران احرازهویت‌شده'
          }: <strong>${d.totalAuthenticated}</strong> (Firewall: ${
            d.firewallAuthCount
          } · FSSO: ${d.fssoCount})</p>`;
        } else if (w.widgetId === 'forticlient_vpn_users') {
          bodyHtml = `<p>${escapeHtmlStr(d.hostname)} · ${
            isEn ? 'Connected VPN' : 'کاربران متصل VPN'
          }: <strong>${d.totalVpnUsers}</strong> (SSL: ${d.sslVpnUsers} · IPsec: ${
            d.ipsecVpnUsers
          })</p>`;
        } else if (w.widgetId === 'forticlient_top_durations') {
          const rows = (d.users || [])
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.username)}</td><td>${escapeHtmlStr(
                  u.vpnType
                )}</td><td>${escapeHtmlStr(
                  formatDurationCompact(u.durationSec, isEn)
                )}</td><td>${escapeHtmlStr(formatBytesCompact(u.totalBytes))}</td></tr>`
            )
            .join('');
          bodyHtml = rows
            ? `<table><thead><tr><th>${isEn ? 'User' : 'کاربر'}</th><th>VPN</th><th>${
                isEn ? 'Duration' : 'مدت اتصال'
              }</th><th>${isEn ? 'Volume' : 'حجم'}</th></tr></thead><tbody>${rows}</tbody></table>`
            : `<p class="muted">${isEn ? 'No active VPN sessions.' : 'نشست فعالی ثبت نشده است.'}</p>`;
        } else if (w.widgetId === 'fortigate_top_bandwidth') {
          const rows = (d.users || [])
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.username)}</td><td>${escapeHtmlStr(
                  u.primaryIp || '—'
                )}</td><td>${escapeHtmlStr(formatBytesCompact(u.rxBytes))}</td><td>${escapeHtmlStr(
                  formatBytesCompact(u.txBytes)
                )}</td><td><strong>${escapeHtmlStr(
                  formatBytesCompact(u.totalBytes)
                )}</strong></td></tr>`
            )
            .join('');
          bodyHtml = rows
            ? `<table><thead><tr><th>${isEn ? 'User' : 'کاربر'}</th><th>IP</th><th>Rx</th><th>Tx</th><th>${
                isEn ? 'Total' : 'کل'
              }</th></tr></thead><tbody>${rows}</tbody></table>`
            : `<p class="muted">${isEn ? 'No active user traffic recorded.' : 'مصرف ترافیکی ثبت نشده است.'}</p>`;
        } else if (w.widgetId === 'ssl_certificates') {
          const rows = (d.certificates || [])
            .slice(0, 15)
            .map(
              (c: any) =>
                `<tr><td>${escapeHtmlStr(c.title)}</td><td>${escapeHtmlStr(
                  c.domain
                )}</td><td>${escapeHtmlStr(c.status)}</td><td>${
                  c.daysRemaining !== null && c.daysRemaining !== undefined ? `${c.daysRemaining}d` : '—'
                }</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${isEn ? 'Total' : 'کل'}: <strong>${d.total}</strong> · ${
            isEn ? 'Valid' : 'معتبر'
          }: <strong style="color:#16a34a">${d.validCount}</strong> · ${
            isEn ? 'Expiring/Critical' : 'نزدیک انقضا/بحرانی'
          }: <strong style="color:#d97706">${
            (d.expiringSoonCount || 0) + (d.criticalCount || 0)
          }</strong> · ${isEn ? 'Expired/Failed' : 'منقضی/خطا'}: <strong style="color:#dc2626">${
            (d.expiredCount || 0) + (d.checkFailedCount || 0)
          }</strong></p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'Title' : 'عنوان'}</th><th>${
                  isEn ? 'Domain' : 'دامنه'
                }</th><th>${isEn ? 'Status' : 'وضعیت'}</th><th>${
                  isEn ? 'Remaining' : 'باقیمانده'
                }</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'contracts_overview') {
          const rows = (d.items || [])
            .slice(0, 15)
            .map(
              (c: any) =>
                `<tr><td>${escapeHtmlStr(c.title)}</td><td>${escapeHtmlStr(
                  c.vendorName
                )}</td><td>${escapeHtmlStr(c.status)}</td><td>${escapeHtmlStr(c.endDate || '—')}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${isEn ? 'Total Contracts' : 'کل قراردادها'}: <strong>${
            d.total
          }</strong> · ${isEn ? 'Active' : 'فعال'}: <strong style="color:#16a34a">${
            d.activeCount
          }</strong> · ${isEn ? 'Expiring Soon' : 'نزدیک سررسید'}: <strong style="color:#d97706">${
            d.expiringSoonCount
          }</strong> · ${isEn ? 'Expired' : 'منقضی'}: <strong style="color:#dc2626">${
            d.expiredCount
          }</strong></p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'Contract' : 'قرارداد'}</th><th>${
                  isEn ? 'Vendor' : 'تأمین‌کننده'
                }</th><th>${isEn ? 'Status' : 'وضعیت'}</th><th>${
                  isEn ? 'End Date' : 'پایان'
                }</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'licenses_overview') {
          const rows = (d.items || [])
            .slice(0, 15)
            .map(
              (l: any) =>
                `<tr><td>${escapeHtmlStr(l.title)}</td><td>${escapeHtmlStr(
                  l.vendor
                )}</td><td>${escapeHtmlStr(l.status)}</td><td>${escapeHtmlStr(l.endDate || '—')}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${isEn ? 'Total Licenses' : 'کل لایسنس‌ها'}: <strong>${
            d.total
          }</strong> · ${isEn ? 'Active' : 'فعال'}: <strong style="color:#16a34a">${
            d.activeCount
          }</strong> · ${isEn ? 'Expiring Soon' : 'نزدیک انقضا'}: <strong style="color:#d97706">${
            d.expiringSoonCount
          }</strong> · ${isEn ? 'Expired' : 'منقضی'}: <strong style="color:#dc2626">${
            d.expiredCount
          }</strong></p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'License' : 'لایسنس'}</th><th>${
                  isEn ? 'Vendor' : 'سازنده'
                }</th><th>${isEn ? 'Status' : 'وضعیت'}</th><th>${
                  isEn ? 'End Date' : 'پایان'
                }</th></tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'sdp_technician_ticket_load') {
          const rows = (d.technicians || [])
            .map(
              (t: any) =>
                `<tr><td>${escapeHtmlStr(
                  t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName
                )}</td><td><strong>${t.total}</strong></td><td>${t.openCount}</td><td>${
                  t.inProgressCount
                }</td><td>${t.onHoldCount}</td><td style="color:#dc2626">${
                  t.overdueCount
                }</td><td>${t.resolvedClosedCount}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'ServiceDesk Plus')} · ${
            isEn ? 'Loaded Tickets' : 'تیکت‌های بارگذاری‌شده'
          }: <strong>${d.loadedCount}</strong> · ${
            isEn ? 'Active' : 'فعال'
          }: <strong style="color:#0284c7">${d.summary?.active ?? 0}</strong> · ${
            isEn ? 'Overdue SLA' : 'تاخیر SLA'
          }: <strong style="color:#dc2626">${d.summary?.overdue ?? 0}</strong></p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'Technician' : 'کارشناس'}</th><th>${
                  isEn ? 'Total' : 'کل'
                }</th><th>${isEn ? 'Open' : 'باز'}</th><th>${
                  isEn ? 'In Progress' : 'در حال انجام'
                }</th><th>${isEn ? 'On Hold' : 'تعلیق'}</th><th>${
                  isEn ? 'Overdue' : 'تاخیر SLA'
                }</th><th>${isEn ? 'Closed' : 'بسته/حل'}</th></tr></thead><tbody>${rows}</tbody></table>`
              : `<p class="muted">${
                  isEn ? 'No technician ticket load found.' : 'آماری برای کارشناسان یافت نشد.'
                }</p>`
          }`;
        } else if (w.widgetId === 'sdp_queue_status_competition') {
          const cols = getEffectiveSdpVisibleColumns(w.widgetId, w.sdpVisibleColumns);
          const rows = (d.technicians || [])
            .map(
              (r: any) =>
                `<tr>${cols.has('rank') ? `<td>#${r.rank}</td>` : ''}<td>${escapeHtmlStr(r.technicianName)}</td>${
                  cols.has('total') ? `<td><strong>${r.total}</strong></td>` : ''
                }${cols.has('overdue') ? `<td style="color:#dc2626">${r.overdueCount}</td>` : ''}${
                  cols.has('statuses')
                    ? `<td>${escapeHtmlStr(
                        (r.statusBreakdown || []).map((s: any) => `${s.name}: ${s.count}`).join(' · ') || '—'
                      )}</td>`
                    : ''
                }</tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'ServiceDesk Plus')} · ${escapeHtmlStr(
            getSdpPresetLabel(d.timeframe, isEn)
          )} · ${isEn ? 'Statuses' : 'وضعیت‌ها'}: <strong>${escapeHtmlStr(
            (d.selectedStatuses || []).join(', ') || (isEn ? 'All Open' : 'تمامی بازها')
          )}</strong> · ${isEn ? 'Total Matching' : 'مجموع کل'}: <strong>${
            d.totalMatchingTickets ?? 0
          }</strong></p>${
            rows
              ? `<table><thead><tr>${cols.has('rank') ? '<th>#</th>' : ''}<th>${
                  isEn ? 'Technician' : 'کارشناس'
                }</th>${cols.has('total') ? `<th>${isEn ? 'Tickets' : 'تیکت'}</th>` : ''}${
                  cols.has('overdue') ? `<th>${isEn ? 'Overdue' : 'تاخیر SLA'}</th>` : ''
                }${cols.has('statuses') ? `<th>${isEn ? 'Breakdown' : 'تفکیک وضعیت'}</th>` : ''}</tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'sdp_resolution_speed') {
          const cols = getEffectiveSdpVisibleColumns(w.widgetId, w.sdpVisibleColumns);
          const rows = (d.technicians || [])
            .map(
              (r: any) =>
                `<tr>${cols.has('rank') ? `<td>#${r.rank}</td>` : ''}<td>${escapeHtmlStr(r.technicianName)}</td>${
                  cols.has('samples') ? `<td>${r.resolvedSampleCount}</td>` : ''
                }${
                  cols.has('avg')
                    ? `<td><strong>${escapeHtmlStr(formatSdpDurationMs(r.avgResolutionMs, isEn))}</strong></td>`
                    : ''
                }${
                  cols.has('median')
                    ? `<td>${escapeHtmlStr(formatSdpDurationMs(r.medianResolutionMs, isEn))}</td>`
                    : ''
                }${
                  cols.has('min')
                    ? `<td>${escapeHtmlStr(formatSdpDurationMs(r.fastestResolutionMs, isEn))}</td>`
                    : ''
                }${cols.has('sla') ? `<td>${r.slaOnTimePct ?? '—'}%</td>` : ''}</tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'ServiceDesk Plus')} · ${
            isEn ? `Last ${d.recentTicketCount} Tickets` : `${d.recentTicketCount} تیکت آخر`
          } (${
            d.recentScope === 'overall'
              ? isEn
                ? 'Team Pool'
                : 'کل تیم'
              : isEn
              ? 'Per Technician'
              : 'به ازای هر کارشناس'
          }) · ${isEn ? 'Team Avg' : 'میانگین تیم'}: <strong>${escapeHtmlStr(
            formatSdpDurationMs(d.overallAvgMs, isEn)
          )}</strong></p>${
            rows
              ? `<table><thead><tr>${cols.has('rank') ? '<th>#</th>' : ''}<th>${
                  isEn ? 'Technician' : 'کارشناس'
                }</th>${cols.has('samples') ? `<th>${isEn ? 'Sample' : 'تعداد'}</th>` : ''}${
                  cols.has('avg') ? `<th>${isEn ? 'Avg' : 'میانگین'}</th>` : ''
                }${cols.has('median') ? `<th>${isEn ? 'Median' : 'میانه'}</th>` : ''}${
                  cols.has('min') ? `<th>${isEn ? 'Fastest' : 'حداقل'}</th>` : ''
                }${cols.has('sla') ? '<th>SLA</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'sdp_most_resolved') {
          const cols = getEffectiveSdpVisibleColumns(w.widgetId, w.sdpVisibleColumns);
          const rows = (d.technicians || [])
            .map(
              (r: any) =>
                `<tr>${cols.has('rank') ? `<td>#${r.rank}</td>` : ''}<td>${escapeHtmlStr(r.technicianName)}</td>${
                  cols.has('resolved') ? `<td><strong>${r.resolvedCount}</strong></td>` : ''
                }${cols.has('share') ? `<td>${r.sharePct}%</td>` : ''}${
                  cols.has('sla') ? `<td>${r.slaOnTimePct}%</td>` : ''
                }${
                  cols.has('avg_time')
                    ? `<td>${escapeHtmlStr(formatSdpDurationMs(r.avgResolutionMs, isEn))}</td>`
                    : ''
                }</tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'ServiceDesk Plus')} · ${escapeHtmlStr(
            getSdpPresetLabel(d.timeframe, isEn)
          )} · ${isEn ? 'Total Resolved' : 'کل حل‌شده'}: <strong>${
            d.totalResolvedInWindow ?? 0
          }</strong></p>${
            rows
              ? `<table><thead><tr>${cols.has('rank') ? '<th>#</th>' : ''}<th>${
                  isEn ? 'Technician' : 'کارشناس'
                }</th>${cols.has('resolved') ? `<th>${isEn ? 'Resolved' : 'حل‌شده'}</th>` : ''}${
                  cols.has('share') ? `<th>${isEn ? 'Share' : 'سهم'}</th>` : ''
                }${cols.has('sla') ? '<th>SLA</th>' : ''}${
                  cols.has('avg_time') ? `<th>${isEn ? 'Avg Time' : 'میانگین زمان'}</th>` : ''
                }</tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'sdp_reopened_tickets') {
          const cols = getEffectiveSdpVisibleColumns(w.widgetId, w.sdpVisibleColumns);
          const rows = (d.technicians || [])
            .map(
              (r: any) =>
                `<tr>${cols.has('rank') ? `<td>#${r.rank}</td>` : ''}<td>${escapeHtmlStr(r.technicianName)}</td>${
                  cols.has('reopened')
                    ? `<td style="color:#dc2626"><strong>${r.reopenedTicketsCount}</strong></td>`
                    : ''
                }${cols.has('handled') ? `<td>${r.totalHandled}</td>` : ''}${
                  cols.has('rate') ? `<td>${r.reopenRatePct}%</td>` : ''
                }</tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'ServiceDesk Plus')} · ${escapeHtmlStr(
            getSdpPresetLabel(d.timeframe, isEn)
          )} · ${isEn ? 'Total Reopened' : 'کل بازگشایی‌شده'}: <strong style="color:#dc2626">${
            d.totalReopenedInWindow ?? 0
          }</strong> · ${isEn ? 'Clean Techs' : 'بدون بازگشایی'}: <strong style="color:#16a34a">${
            (d.cleanChampionKeys || []).length
          }</strong></p>${
            rows
              ? `<table><thead><tr>${cols.has('rank') ? '<th>#</th>' : ''}<th>${
                  isEn ? 'Technician' : 'کارشناس'
                }</th>${cols.has('reopened') ? `<th>${isEn ? 'Reopened' : 'بازگشایی'}</th>` : ''}${
                  cols.has('handled') ? `<th>${isEn ? 'Handled' : 'بررسی‌شده'}</th>` : ''
                }${cols.has('rate') ? `<th>${isEn ? 'Rate' : 'نرخ'}</th>` : ''}</tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'sdp_first_response_sla') {
          const cols = getEffectiveSdpVisibleColumns(w.widgetId, w.sdpVisibleColumns);
          const rows = (d.technicians || [])
            .map(
              (r: any) =>
                `<tr>${cols.has('rank') ? `<td>#${r.rank}</td>` : ''}<td>${escapeHtmlStr(r.technicianName)}</td>${
                  cols.has('first_response')
                    ? `<td><strong>${escapeHtmlStr(formatSdpDurationMs(r.avgFirstResponseMs, isEn))}</strong></td>`
                    : ''
                }${cols.has('sla_pct') ? `<td>${r.slaOnTimePct}%</td>` : ''}${
                  cols.has('breached') ? `<td style="color:#dc2626">${r.firstResponseOverdueCount}</td>` : ''
                }${cols.has('total') ? `<td>${r.totalAssigned}</td>` : ''}</tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'ServiceDesk Plus')} · ${escapeHtmlStr(
            getSdpPresetLabel(d.timeframe, isEn)
          )} · ${isEn ? 'Team First Response' : 'میانگین پاسخ اول'}: <strong>${escapeHtmlStr(
            formatSdpDurationMs(d.overallAvgResponseMs, isEn)
          )}</strong> · SLA: <strong>${d.overallSlaCompliancePct ?? 0}%</strong></p>${
            rows
              ? `<table><thead><tr>${cols.has('rank') ? '<th>#</th>' : ''}<th>${
                  isEn ? 'Technician' : 'کارشناس'
                }</th>${
                  cols.has('first_response')
                    ? `<th>${isEn ? 'Avg First Response' : 'میانگین پاسخ'}</th>`
                    : ''
                }${cols.has('sla_pct') ? '<th>SLA %</th>' : ''}${
                  cols.has('breached') ? `<th>${isEn ? 'Breached' : 'تخلف'}</th>` : ''
                }${cols.has('total') ? `<th>${isEn ? 'Assigned' : 'کل تیکت'}</th>` : ''}</tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'sdp_technician_arena') {
          const cols = getEffectiveSdpVisibleColumns(w.widgetId, w.sdpVisibleColumns);
          const champRow = (d.technicians || []).find((t: any) => t.key === d.championKey);
          const rows = (d.technicians || [])
            .map(
              (r: any) =>
                `<tr>${cols.has('rank') ? `<td>#${r.rank}</td>` : ''}<td>${escapeHtmlStr(r.technicianName)}</td>${
                  cols.has('score') ? `<td><strong>${r.score}/100</strong></td>` : ''
                }${cols.has('resolved') ? `<td>${r.resolvedCount}</td>` : ''}${
                  cols.has('avg_time')
                    ? `<td>${escapeHtmlStr(formatSdpDurationMs(r.avgResolutionMs, isEn))}</td>`
                    : ''
                }${cols.has('sla') ? `<td>${r.slaOnTimePct}%</td>` : ''}${
                  cols.has('reopened') ? `<td>${r.reopenedCount}</td>` : ''
                }</tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'ServiceDesk Plus')} · ${escapeHtmlStr(
            getSdpPresetLabel(d.timeframe, isEn)
          )} · ${isEn ? 'Top Performer' : 'برتر اول'}: <strong>${escapeHtmlStr(
            champRow?.technicianName || '—'
          )}</strong> (${champRow?.score ?? 0}/100)</p>${
            rows
              ? `<table><thead><tr>${cols.has('rank') ? '<th>#</th>' : ''}<th>${
                  isEn ? 'Technician' : 'کارشناس'
                }</th>${cols.has('score') ? `<th>${isEn ? 'Score' : 'امتیاز'}</th>` : ''}${
                  cols.has('resolved') ? `<th>${isEn ? 'Resolved' : 'حل‌شده'}</th>` : ''
                }${cols.has('avg_time') ? `<th>${isEn ? 'Avg Time' : 'میانگین زمان'}</th>` : ''}${
                  cols.has('sla') ? '<th>SLA %</th>' : ''
                }${cols.has('reopened') ? `<th>${isEn ? 'Reopened' : 'بازگشایی'}</th>` : ''}</tr></thead><tbody>${rows}</tbody></table>`
              : ''
          }`;
        } else if (w.widgetId === 'imagicle_total_calls') {
          const scopeLabel =
            d.scope === 'department' && d.department
              ? `${isEn ? 'Department' : 'واحد'}: ${escapeHtmlStr(d.department)}`
              : isEn
              ? 'Whole Organization'
              : 'کل سازمان';
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'Imagicle')} · ${scopeLabel} · ${escapeHtmlStr(
            formatImagicleRangeLabel(d.range, isEn)
          )}</p><table><thead><tr><th>${isEn ? 'Total' : 'کل تماس'}</th><th>${
            isEn ? 'Answered' : 'پاسخ‌داده‌شده'
          }</th><th>${isEn ? 'Missed' : 'بی‌پاسخ'}</th><th>${
            isEn ? 'Internal' : 'داخلی'
          }</th><th>${isEn ? 'Ext Out' : 'خروجی بیرون'}</th><th>${
            isEn ? 'Ext In' : 'ورودی بیرون'
          }</th><th>${isEn ? 'Duration' : 'مدت مکالمه'}</th></tr></thead><tbody><tr><td><strong>${
            d.totalCalls ?? 0
          }</strong></td><td style="color:#16a34a">${d.answeredCalls ?? 0} (${
            d.answerRatePct ?? 0
          }%)</td><td style="color:#dc2626">${d.missedCalls ?? 0} (${
            d.missedRatePct ?? 0
          }%)</td><td>${d.internalCalls ?? 0}</td><td>${
            d.externalOutboundCalls ?? 0
          }</td><td>${d.externalInboundCalls ?? 0}</td><td>${escapeHtmlStr(
            formatDurationCompact(d.totalDurationSec ?? 0, isEn)
          )}</td></tr></tbody></table>`;
        } else if (w.widgetId === 'imagicle_user_leaderboard') {
          const scopeLabel =
            d.scope === 'department' && d.department
              ? `${isEn ? 'Department' : 'واحد'}: ${escapeHtmlStr(d.department)}`
              : isEn
              ? 'Whole Organization'
              : 'کل سازمان';
          const resolved = resolveImagicleTabsList(d.leaderboardTabs, d.leaderboardTab);
          const tabLabel = formatImagicleLeaderboardMultiLabel(resolved.tabs, isEn);
          const showCallsCol = d.showTotalCalls !== false && !resolved.tabs.includes('total');
          const formatMetricCell = (r: any, tb: HomeImagicleLeaderboardTab): string => {
            if (tb === 'total') return `${r.totalCalls ?? 0}`;
            if (tb === 'internal') return `${r.internalOutboundCalls ?? 0}`;
            if (tb === 'external') return `${r.externalOutboundCalls ?? 0}`;
            if (tb === 'self') return `${r.selfCalls ?? 0}`;
            if (tb === 'missed') {
              return `${r.missedRatePct ?? 0}% (${r.missedInboundCalls ?? 0}/${r.inboundCalls ?? 0})`;
            }
            return `${r.inboundCalls ?? 0}`;
          };
          const rowsHtml = (d.rows || [])
            .map((r: any, idx: number) => {
              const metricColsHtml = resolved.tabs
                .map((tb) => `<td><strong>${escapeHtmlStr(formatMetricCell(r, tb))}</strong></td>`)
                .join('');
              const rowFilteredCalls = computeFilteredImagicleUserCalls(r, resolved.tabs);
              return `<tr><td>#${idx + 1}</td><td>${escapeHtmlStr(r.displayName)} (${escapeHtmlStr(
                r.primaryExtension || '—'
              )})</td>${
                d.showDepartment !== false ? `<td>${escapeHtmlStr(r.department || '—')}</td>` : ''
              }${metricColsHtml}${
                showCallsCol ? `<td><strong>${rowFilteredCalls}</strong></td>` : ''
              }${
                d.showDuration !== false
                  ? `<td>${escapeHtmlStr(formatDurationCompact(r.totalDurationSec ?? 0, isEn))}</td>`
                  : ''
              }</tr>`;
            })
            .join('');
          const metricHeadersHtml = resolved.tabs
            .map(
              (tb) =>
                `<th>${escapeHtmlStr(
                  resolved.tabs.length > 1
                    ? formatImagicleLeaderboardTabShortLabel(tb, isEn)
                    : formatImagicleLeaderboardTabLabel(tb, isEn)
                )}</th>`
            )
            .join('');
          const selectedUsersHint =
            Array.isArray(d.selectedUsers) && d.selectedUsers.length > 0
              ? ` · ${isEn ? 'Selected Users' : 'کاربران انتخابی'}: ${d.selectedUsers.length}`
              : '';
          const totalFilteredSum =
            d.matchedSummary?.filteredCalls ??
            (d.rows || []).reduce(
              (acc: number, r: any) => acc + computeFilteredImagicleUserCalls(r, resolved.tabs),
              0
            );
          bodyHtml = `<p>${escapeHtmlStr(d.connectorName || 'Imagicle')} · ${escapeHtmlStr(
            tabLabel
          )} · ${scopeLabel}${selectedUsersHint} · ${escapeHtmlStr(formatImagicleRangeLabel(d.range, isEn))}${
            d.showUserCount !== false
              ? ` · ${isEn ? 'Users' : 'کاربران'}: <strong>${d.totalMatchingUsers ?? 0}</strong>`
              : ''
          }${
            d.showTotalCalls !== false
              ? ` · ${isEn ? 'Filtered Calls' : 'تعداد تماس (فیلترشده)'}: <strong>${totalFilteredSum}</strong>`
              : ''
          }</p>${
            rowsHtml
              ? `<table><thead><tr><th>#</th><th>${isEn ? 'User' : 'کاربر'}</th>${
                  d.showDepartment !== false ? `<th>${isEn ? 'Department' : 'واحد'}</th>` : ''
                }${metricHeadersHtml}${
                  showCallsCol ? `<th>${isEn ? 'Calls' : 'تعداد تماس'}</th>` : ''
                }${
                  d.showDuration !== false ? `<th>${isEn ? 'Duration' : 'مدت'}</th>` : ''
                }</tr></thead><tbody>${rowsHtml}</tbody></table>`
              : `<p class="muted">${
                  isEn ? 'No users matched these filters.' : 'کاربری با این فیلترها یافت نشد.'
                }</p>`
          }`;
        } else if (w.widgetId === 'panel_active_sessions') {
          const rows = (d.users || [])
            .map((u: any) => {
              const devText = (u.devices || [])
                .map(
                  (dev: any) =>
                    `${formatDeviceTypeLabel(dev.deviceType, isEn)} (${dev.browserLabel} · ${dev.ipAddress} · ${formatDurationCompact(dev.durationSec, isEn)})`
                )
                .join('; ');
              return `<tr><td>${escapeHtmlStr(u.fullName || u.username)} (<code>${escapeHtmlStr(
                u.username
              )}</code>)</td><td>${escapeHtmlStr(
                u.presence === 'online'
                  ? isEn
                    ? 'Online'
                    : 'آنلاین'
                  : isEn
                  ? 'Idle'
                  : 'کم‌فعال'
              )}</td><td><strong>${u.sessionCount}</strong> (${u.tabCount} ${
                isEn ? 'tabs' : 'تب'
              })</td><td>${escapeHtmlStr(formatDisplayTimestamp(u.earliestLoginAt, isEn))}</td><td>${escapeHtmlStr(
                devText || '—'
              )}</td></tr>`;
            })
            .join('');
          bodyHtml = `<p>${isEn ? 'Logged-in Users' : 'کاربران لاگین‌شده'}: <strong>${
            d.loggedInUsersCount ?? 0
          }</strong> (${isEn ? 'Online' : 'آنلاین'}: <strong style="color:#16a34a">${
            d.onlineUsersCount ?? 0
          }</strong> · ${isEn ? 'Idle' : 'کم‌فعال'}: <strong style="color:#d97706">${
            d.idleUsersCount ?? 0
          }</strong>) · ${isEn ? 'Active Sessions' : 'سشن‌های فعال'}: <strong>${
            d.activeSessionsCount ?? 0
          }</strong> · ${isEn ? 'Multi-Device Users' : 'کاربران چنددستگاهی'}: <strong>${
            d.multiSessionUsersCount ?? 0
          }</strong></p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'User' : 'کاربر'}</th><th>${
                  isEn ? 'State' : 'وضعیت'
                }</th><th>${isEn ? 'Sessions' : 'سشن'}</th><th>${
                  isEn ? 'Login Time' : 'زمان ورود'
                }</th><th>${isEn ? 'Devices & IPs' : 'دستگاه‌ها و IP'}</th></tr></thead><tbody>${rows}</tbody></table>`
              : `<p class="muted">${
                  isEn ? 'No active panel sessions.' : 'در حال حاضر نشست فعالی وجود ندارد.'
                }</p>`
          }`;
        } else if (w.widgetId === 'panel_login_activity_24h') {
          const rows = (d.topUsers || [])
            .map(
              (u: any) =>
                `<tr><td>${escapeHtmlStr(u.fullName || u.username)} (<code>${escapeHtmlStr(
                  u.username
                )}</code>)</td><td><strong>${u.totalLogins}</strong></td><td>${escapeHtmlStr(
                  formatDisplayTimestamp(u.lastLoginAt, isEn)
                )}</td><td>${escapeHtmlStr(u.lastIp)}</td><td>${escapeHtmlStr(
                  `${u.lastBrowser} · ${u.lastOs}`
                )}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(formatAuditTimeframeLabel(d.timeframe, isEn))} · ${
            isEn ? 'Successful Logins' : 'ورودهای موفق'
          }: <strong style="color:#16a34a">${d.successfulLogins ?? 0}</strong> · ${
            isEn ? 'Unique Users' : 'کاربران یکتا'
          }: <strong>${d.uniqueLoggedInUsers ?? 0}</strong> · ${
            isEn ? 'Unique IPs' : 'IPهای یکتا'
          }: <strong>${d.uniqueIps ?? 0}</strong></p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'User' : 'کاربر'}</th><th>${
                  isEn ? 'Logins' : 'ورود'
                }</th><th>${isEn ? 'Last Login' : 'آخرین ورود'}</th><th>IP</th><th>${
                  isEn ? 'Client' : 'دستگاه/مرورگر'
                }</th></tr></thead><tbody>${rows}</tbody></table>`
              : `<p class="muted">${
                  isEn ? 'No login activity recorded.' : 'ورودی در این بازه ثبت نشده است.'
                }</p>`
          }`;
        } else if (w.widgetId === 'panel_failed_logins_blocked') {
          const rows = (d.recentEvents || [])
            .map(
              (ev: any) =>
                `<tr><td>${escapeHtmlStr(ev.outcome)}</td><td>${escapeHtmlStr(
                  ev.username
                )}</td><td>${escapeHtmlStr(ev.ipAddress)}</td><td>${escapeHtmlStr(
                  formatDisplayTimestamp(ev.timestamp, isEn)
                )}</td><td>${escapeHtmlStr(ev.browserLabel)}</td></tr>`
            )
            .join('');
          bodyHtml = `<p>${escapeHtmlStr(formatAuditTimeframeLabel(d.timeframe, isEn))} · ${
            isEn ? 'Failed Attempts' : 'ورود ناموفق'
          }: <strong style="color:#d97706">${d.failedAttempts ?? 0}</strong> · ${
            isEn ? 'Blocked Hits' : 'تلاش مسدودشده'
          }: <strong style="color:#dc2626">${d.blockedAttempts ?? 0}</strong> · ${
            isEn ? 'Active Bans' : 'مسدودیت فعال'
          }: <strong>${d.activeBlockedTotal ?? 0}</strong></p>${
            rows
              ? `<table><thead><tr><th>${isEn ? 'Outcome' : 'رویداد'}</th><th>${
                  isEn ? 'Username' : 'نام کاربری'
                }</th><th>IP</th><th>${isEn ? 'Time' : 'زمان'}</th><th>${
                  isEn ? 'Browser' : 'مرورگر'
                }</th></tr></thead><tbody>${rows}</tbody></table>`
              : `<p class="muted">${
                  isEn ? 'No failed or blocked logins in window.' : 'رویداد ناموفق یا مسدودی ثبت نشده است.'
                }</p>`
          }`;
        }
      }

      return `<section class="card"><h2>${escapeHtmlStr(title)}</h2>${bodyHtml}</section>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtmlStr(isEn ? 'Dashboard Summary Report' : 'گزارش جامع داشبورد')}</title>
<style>
  body { font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; margin: 24px; color: #0f172a; background: #f8fafc; }
  .toolbar { display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #cbd5e1; border-radius:10px; padding:12px 16px; margin-bottom:18px; }
  .btn { background:#4f46e5; color:#fff; border:none; border-radius:8px; padding:8px 14px; font-size:13px; font-weight:600; cursor:pointer; }
  .card { background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:16px; margin-bottom:14px; page-break-inside: avoid; }
  h1 { margin:0; font-size:20px; }
  h2 { margin:0 0 10px 0; font-size:15px; border-bottom:1px solid #e2e8f0; padding-bottom:6px; }
  .muted { color:#475569; font-size:12px; }
  .warn { color:#b45309; font-size:12px; }
  table { width:100%; border-collapse:collapse; font-size:12px; margin-top:8px; }
  th, td { border:1px solid #e2e8f0; padding:6px 8px; text-align:start; }
  th { background:#f1f5f9; font-weight:600; }
  @media print { .toolbar { display:none; } body { margin:0; background:#fff; } }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <h1>${escapeHtmlStr(
        isEn ? `Dashboard Report — ${greetingName}` : `گزارش داشبورد — ${greetingName}`
      )}</h1>
      <div class="muted">${escapeHtmlStr(
        isEn
          ? `Collected: ${lastCollectedAt || new Date().toISOString()}`
          : `زمان جمع‌آوری: ${lastCollectedAt || new Date().toISOString()}`
      )}</div>
    </div>
    <button class="btn" onclick="window.print()">${escapeHtmlStr(
      isEn ? 'Print / Save PDF' : 'چاپ / ذخیره PDF'
    )}</button>
  </div>
  ${widgetSections}
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `home-dashboard-report-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const FAST_LOCAL_WIDGET_IDS = new Set<string>([
  'panel_host_resources',
  'devices_status',
  'servers_fleet',
  'ssl_certificates',
  'contracts_overview',
  'licenses_overview',
  'panel_active_sessions',
]);

const AUDIT_LOGIN_WIDGET_IDS = new Set<string>([
  'panel_login_activity_24h',
  'panel_failed_logins_blocked',
]);

function splitWidgetExecutionBatches(widgets: HomeWidgetConfig[]): {
  fastLocalBatch: HomeWidgetConfig[];
  auditLoginBatch: HomeWidgetConfig[];
  externalBatches: HomeWidgetConfig[][];
} {
  const fastLocalBatch: HomeWidgetConfig[] = [];
  const auditLoginBatch: HomeWidgetConfig[] = [];
  const externalGroups = new Map<string, HomeWidgetConfig[]>();

  for (const w of widgets) {
    if (FAST_LOCAL_WIDGET_IDS.has(w.widgetId)) {
      fastLocalBatch.push(w);
    } else if (AUDIT_LOGIN_WIDGET_IDS.has(w.widgetId)) {
      auditLoginBatch.push(w);
    } else {
      let groupKey = `single:${w.instanceId}`;
      if (
        w.widgetId === 'ad_locked_users' ||
        w.widgetId === 'ad_password_expiring' ||
        w.widgetId === 'ad_password_expired'
      ) {
        groupKey = 'ext:ad_directory';
      } else if (w.widgetId === 'exchange_mailboxes_over_5gb') {
        groupKey = `ext:exchange:${String(w.exchangeServer || '').trim().toLowerCase()}`;
      } else if (w.widgetId.startsWith('forti')) {
        groupKey = `ext:fortigate:${String(w.connectorId || '__default__').trim()}`;
      } else if (
        w.widgetId === 'sdp_technician_ticket_load' ||
        isSdpCompetitiveWidgetId(w.widgetId)
      ) {
        groupKey = `ext:sdp:${String(w.connectorId || '__default__').trim()}`;
      } else if (
        w.widgetId === 'imagicle_total_calls' ||
        w.widgetId === 'imagicle_user_leaderboard'
      ) {
        groupKey = `ext:imagicle:${String(w.connectorId || '__default__').trim()}:${String(
          w.imagicleRange || '30d'
        )}`;
      }
      const bucket = externalGroups.get(groupKey);
      if (bucket) {
        bucket.push(w);
      } else {
        externalGroups.set(groupKey, [w]);
      }
    }
  }

  return {
    fastLocalBatch,
    auditLoginBatch,
    externalBatches: Array.from(externalGroups.values()),
  };
}

const DashboardWidgetShimmerBody: React.FC<{
  isLightMode: boolean;
  chartMode: HomeWidgetChartMode;
}> = ({ isLightMode, chartMode }) => {
  const blockBg = isLightMode ? 'bg-slate-200/85' : 'bg-slate-800/85';
  const softBg = isLightMode ? 'bg-slate-100' : 'bg-slate-800/50';
  const borderCls = isLightMode ? 'border-slate-200/80' : 'border-slate-800';

  return (
    <div className="relative overflow-hidden rounded-lg p-1.5 space-y-3 select-none" aria-busy="true">
      <div className="shimmer-light-beam opacity-65 z-10" />

      {chartMode === 'donut' ? (
        <div className="flex flex-col sm:flex-row items-center gap-4 py-2">
          <div className={`w-28 h-28 rounded-full border-[14px] ${borderCls} ${softBg} shrink-0`} />
          <div className="flex-1 w-full space-y-2.5">
            <div className={`h-3.5 w-3/4 rounded ${blockBg}`} />
            <div className={`h-3 w-1/2 rounded ${softBg}`} />
            <div className={`h-3 w-2/3 rounded ${blockBg}`} />
            <div className={`h-3 w-5/12 rounded ${softBg}`} />
          </div>
        </div>
      ) : chartMode === 'bar' ? (
        <div className="space-y-3 py-1">
          <div className="flex items-center justify-between gap-2">
            <div className={`h-3 w-24 rounded ${blockBg}`} />
            <div className={`h-3 w-12 rounded ${softBg}`} />
          </div>
          {[82, 64, 48, 35].map((pct, i) => (
            <div key={i} className="space-y-1.5">
              <div className="flex justify-between gap-2">
                <div className={`h-2.5 w-28 rounded ${softBg}`} />
                <div className={`h-2.5 w-10 rounded ${softBg}`} />
              </div>
              <div className={`h-2.5 w-full rounded-full ${softBg}`}>
                <div className={`h-2.5 rounded-full ${blockBg}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : chartMode === 'table' ? (
        <div className="space-y-2 py-1">
          <div className="grid grid-cols-4 gap-2 pb-1">
            <div className={`h-3 rounded ${blockBg}`} />
            <div className={`h-3 rounded ${blockBg}`} />
            <div className={`h-3 rounded ${blockBg}`} />
            <div className={`h-3 rounded ${blockBg}`} />
          </div>
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className={`grid grid-cols-4 gap-2 py-2 px-2 rounded-md border ${borderCls} ${softBg}`}
            >
              <div className={`h-2.5 rounded ${blockBg}`} />
              <div className={`h-2.5 rounded ${softBg}`} />
              <div className={`h-2.5 rounded ${blockBg}`} />
              <div className={`h-2.5 rounded ${softBg}`} />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3 py-1">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className={`h-8 w-24 rounded-md ${blockBg}`} />
              <div className={`h-3 w-36 rounded ${softBg}`} />
            </div>
            <div className={`w-16 h-16 rounded-full border-4 ${borderCls} ${softBg} shrink-0`} />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1">
            {[1, 2, 3].map((k) => (
              <div key={k} className={`rounded-lg border p-2.5 space-y-1.5 ${borderCls} ${softBg}`}>
                <div className={`h-2.5 w-12 rounded ${softBg}`} />
                <div className={`h-4 w-10 rounded ${blockBg}`} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const PRE_LAYOUT_SHIMMER_CARDS: Array<{ span: string; mode: HomeWidgetChartMode }> = [
  { span: 'md:col-span-2 lg:col-span-2', mode: 'number' },
  { span: 'lg:col-span-1', mode: 'donut' },
  { span: 'lg:col-span-1', mode: 'bar' },
  { span: 'lg:col-span-1', mode: 'donut' },
  { span: 'md:col-span-2 lg:col-span-2', mode: 'bar' },
  { span: 'lg:col-span-1', mode: 'number' },
  { span: 'lg:col-span-1', mode: 'donut' },
  { span: 'lg:col-span-1', mode: 'number' },
];

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  isActive = true,
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateTab,
  onNavigateAuditSection,
  onInvestigateAdUser,
}) => {
  const { dockModal, undockModal } = useModalDock();
  const { token: authToken, checkAuth } = useAuth();
  const [layout, setLayout] = useState<UserHomeDashboardLayout | null>(null);
  const [permissions, setPermissions] = useState<HomeDashboardPermissions>(DEFAULT_PERMS);
  const [telemetry, setTelemetry] = useState<Record<string, HomeWidgetTelemetryResult>>({});
  const [lastCollectedAt, setLastCollectedAt] = useState<string | null>(null);
  const [loadingLayout, setLoadingLayout] = useState(true);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [loadingWidgetIds, setLoadingWidgetIds] = useState<Record<string, boolean>>({});
  const [widgetRefreshHealth, setWidgetRefreshHealth] = useState<Record<string, WidgetRefreshHealth>>({});
  const [savingLayout, setSavingLayout] = useState(false);
  const [errorInfo, setErrorInfo] = useState<{ en: string; fa: string; status?: number } | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [fortigateConnectors, setFortigateConnectors] = useState<HomeFortigateConnectorOption[]>([]);
  const [sdpConnectors, setSdpConnectors] = useState<HomeSdpConnectorOption[]>([]);
  const [imagicleConnectors, setImagicleConnectors] = useState<HomeImagicleConnectorOption[]>([]);
  const [openConfigInstanceId, setOpenConfigInstanceId] = useState<string | null>(null);
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);
  const [dragOverWidgetId, setDragOverWidgetId] = useState<string | null>(null);
  const [resizePreview, setResizePreview] = useState<{
    instanceId: string;
    size: HomeWidgetSize;
    minHeightPx?: number;
  } | null>(null);
  const [expiring3DaysOnlyByInstance, setExpiring3DaysOnlyByInstance] = useState<
    Record<string, boolean>
  >({});
  const [exchangeServerDraftByInstance, setExchangeServerDraftByInstance] = useState<
    Record<string, string>
  >({});
  const [imagicleUserSearchByInstance, setImagicleUserSearchByInstance] = useState<
    Record<string, string>
  >({});

  const isMountedRef = React.useRef(true);
  const hasLoadedInitialRef = React.useRef(false);
  const inFlightInitialRef = React.useRef(false);
  const authRecoveryAttemptedRef = React.useRef(false);
  const checkAuthRef = React.useRef(checkAuth);
  checkAuthRef.current = checkAuth;
  const telemetryBatchEpochRef = React.useRef(0);
  const activeTelemetryBatchesRef = React.useRef(0);
  const activeAbortControllersRef = React.useRef<Set<AbortController>>(new Set());
  const latestWidgetsRef = React.useRef<HomeWidgetConfig[]>([]);
  const widgetLastFetchedMsRef = React.useRef<Record<string, number>>({});
  const widgetInFlightRef = React.useRef<Set<string>>(new Set());
  const gridContainerRef = React.useRef<HTMLDivElement | null>(null);
  const activeResizeSnapshotRef = React.useRef<{
    size: HomeWidgetSize;
    minHeightPx?: number;
  } | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeAbortControllersRef.current.forEach((c) => c.abort());
      activeAbortControllersRef.current.clear();
      widgetInFlightRef.current.clear();
    };
  }, []);

  useEffect(() => {
    latestWidgetsRef.current = layout?.widgets || [];
  }, [layout?.widgets]);

  const canAccessHome =
    !effectivePolicy || isTabAllowed('home', effectivePolicy, currentUser);

  const loadTelemetry = useCallback(
    async (
      widgets: HomeWidgetConfig[],
      options?: { replaceAll?: boolean; quietGlobalSpinner?: boolean; forceRefresh?: boolean }
    ) => {
      if (!widgets || widgets.length === 0) {
        if (options?.replaceAll) {
          setTelemetry({});
        }
        setLoadingWidgetIds({});
        if (activeTelemetryBatchesRef.current === 0) {
          setLoadingTelemetry(false);
        }
        return;
      }

      if (options?.replaceAll) {
        activeAbortControllersRef.current.forEach((c) => c.abort());
        activeAbortControllersRef.current.clear();
        widgetInFlightRef.current.clear();
      }
      const controller = new AbortController();
      activeAbortControllersRef.current.add(controller);

      const useGlobalSpinner = !options?.quietGlobalSpinner;
      const epoch = useGlobalSpinner ? ++telemetryBatchEpochRef.current : telemetryBatchEpochRef.current;
      if (useGlobalSpinner) {
        activeTelemetryBatchesRef.current += 1;
        setLoadingTelemetry(true);
      }
      const { fastLocalBatch, auditLoginBatch, externalBatches } =
        splitWidgetExecutionBatches(widgets);
      const targetIds = widgets.map((w) => w.instanceId);

      setErrorInfo(null);
      setLoadingWidgetIds((prev) => {
        const next = options?.replaceAll ? {} : { ...prev };
        for (const id of targetIds) {
          next[id] = true;
        }
        return next;
      });

      const fetchBatchWithRetry = async (
        batchWidgets: HomeWidgetConfig[],
        timeoutMs: number
      ) => {
        try {
          return await fetchHomeDashboardTelemetry(batchWidgets, {
            timeoutMs,
            maxRetries: 1,
            signal: controller.signal,
            forceRefresh: options?.forceRefresh,
          });
        } catch (err: any) {
          if (err?.status === 401 && !authRecoveryAttemptedRef.current && !controller.signal.aborted) {
            authRecoveryAttemptedRef.current = true;
            await checkAuthRef.current().catch(() => {});
            return await fetchHomeDashboardTelemetry(batchWidgets, {
              timeoutMs,
              maxRetries: 1,
              signal: controller.signal,
              forceRefresh: options?.forceRefresh,
            });
          }
          throw err;
        }
      };

      const runWidgetBatch = async (batchWidgets: HomeWidgetConfig[], timeoutMs: number) => {
        if (batchWidgets.length === 0) return;
        const nowStart = Date.now();
        for (const w of batchWidgets) {
          widgetInFlightRef.current.add(w.instanceId);
          widgetLastFetchedMsRef.current[w.instanceId] = nowStart;
        }
        try {
          const resp = await fetchBatchWithRetry(batchWidgets, timeoutMs);
          if (!isMountedRef.current || controller.signal.aborted) return;

          if (resp.results) {
            const incomingResults = resp.results;
            const nowIso = new Date().toISOString();
            setTelemetry((prev) => {
              const next = { ...prev };
              for (const [id, result] of Object.entries(incomingResults)) {
                if (result?.status === 'error' && hasAuthenticWidgetData(prev[id])) {
                  // Preserve previously fetched authentic live data instead of blanking the widget with an error
                  continue;
                }
                next[id] = result;
              }
              return next;
            });
            setWidgetRefreshHealth((prev) => {
              let changed = false;
              const next = { ...prev };
              for (const [id, result] of Object.entries(incomingResults)) {
                if (result?.status === 'error') {
                  const prevFailures = prev[id]?.consecutiveFailures || 0;
                  const errEn =
                    result.errorEn && !hasPersianChars(result.errorEn)
                      ? result.errorEn
                      : 'Failed to fetch live telemetry.';
                  const errFa =
                    result.errorFa || 'خطا در دریافت داده‌های زنده ویجت.';
                  next[id] = {
                    state: classifyWidgetRefreshFailure(errEn, errFa, undefined, prevFailures),
                    errorEn: errEn,
                    errorFa: errFa,
                    failedAt: result.collectedAt || nowIso,
                    consecutiveFailures: prevFailures + 1,
                  };
                  changed = true;
                } else if (next[id]) {
                  delete next[id];
                  changed = true;
                }
              }
              return changed ? next : prev;
            });
          }
          if (resp.collectedAt) {
            setLastCollectedAt(resp.collectedAt);
          }
          if (resp.permissions) {
            setPermissions(resp.permissions);
          }
          authRecoveryAttemptedRef.current = false;
        } catch (err: any) {
          if (!isMountedRef.current || controller.signal.aborted || err?.name === 'AbortError') {
            return;
          }
          const parsed = buildDashboardError(
            err,
            'Failed to fetch live telemetry.',
            'خطا در دریافت داده‌های زنده ویجت.'
          );
          if (parsed.status === 401) {
            setErrorInfo(parsed);
          }
          const failedAt = new Date().toISOString();
          setTelemetry((prev) => {
            const next = { ...prev };
            for (const w of batchWidgets) {
              if (hasAuthenticWidgetData(prev[w.instanceId])) {
                // Keep displaying last authentic fetched data while refresh button signals stale/disconnected
                continue;
              }
              next[w.instanceId] = {
                instanceId: w.instanceId,
                widgetId: w.widgetId,
                status: 'error',
                collectedAt: failedAt,
                errorEn: parsed.en,
                errorFa: parsed.fa,
              };
            }
            return next;
          });
          setWidgetRefreshHealth((prev) => {
            const next = { ...prev };
            for (const w of batchWidgets) {
              const prevFailures = prev[w.instanceId]?.consecutiveFailures || 0;
              next[w.instanceId] = {
                state: classifyWidgetRefreshFailure(parsed.en, parsed.fa, parsed.status, prevFailures),
                errorEn: parsed.en,
                errorFa: parsed.fa,
                failedAt,
                consecutiveFailures: prevFailures + 1,
              };
            }
            return next;
          });
        } finally {
          const nowDone = Date.now();
          for (const w of batchWidgets) {
            widgetInFlightRef.current.delete(w.instanceId);
            widgetLastFetchedMsRef.current[w.instanceId] = nowDone;
          }
          if (isMountedRef.current) {
            setLoadingWidgetIds((prev) => {
              let changed = false;
              const next = { ...prev };
              for (const w of batchWidgets) {
                if (next[w.instanceId]) {
                  delete next[w.instanceId];
                  changed = true;
                }
              }
              return changed ? next : prev;
            });
          }
        }
      };

      const runExternalPool = async () => {
        if (externalBatches.length === 0) return;
        const CONCURRENCY = Math.min(2, externalBatches.length);
        let cursor = 0;
        const workers = Array.from({ length: CONCURRENCY }, async () => {
          while (!controller.signal.aborted && isMountedRef.current) {
            const idx = cursor++;
            if (idx >= externalBatches.length) break;
            await runWidgetBatch(externalBatches[idx], 44_000);
          }
        });
        await Promise.all(workers);
      };

      try {
        await Promise.all([
          runWidgetBatch(fastLocalBatch, 28_000),
          runWidgetBatch(auditLoginBatch, 32_000),
          runExternalPool(),
        ]);
      } finally {
        activeAbortControllersRef.current.delete(controller);
        if (useGlobalSpinner) {
          activeTelemetryBatchesRef.current = Math.max(0, activeTelemetryBatchesRef.current - 1);
          if (
            isMountedRef.current &&
            (activeTelemetryBatchesRef.current === 0 ||
              (telemetryBatchEpochRef.current === epoch &&
                activeAbortControllersRef.current.size === 0))
          ) {
            setLoadingTelemetry(false);
          }
        }
      }
    },
    []
  );

  const handleRefreshSingleWidget = useCallback(
    (widget: HomeWidgetConfig) => {
      if (!widget || widgetInFlightRef.current.has(widget.instanceId)) return;
      void loadTelemetry([widget], { quietGlobalSpinner: true, forceRefresh: true });
    },
    [loadTelemetry]
  );

  const hydrateAndFetchMissingWidgets = useCallback(
    (
      loadedLayout: UserHomeDashboardLayout,
      cachedMap?: Record<string, HomeWidgetTelemetryResult>,
      cachedCollectedAt?: string | null
    ) => {
      const validCached = cachedMap && typeof cachedMap === 'object' ? cachedMap : {};
      const widgets = loadedLayout.widgets || [];
      const hydrated: Record<string, HomeWidgetTelemetryResult> = {};
      const missingWidgets: HomeWidgetConfig[] = [];
      const nowMs = Date.now();

      for (const w of widgets) {
        const hit = validCached[w.instanceId];
        if (hit && (hit.status === 'ok' || hit.status === 'unconfigured')) {
          hydrated[w.instanceId] = hit;
          widgetLastFetchedMsRef.current[w.instanceId] = nowMs;
        } else {
          missingWidgets.push(w);
        }
      }

      if (Object.keys(hydrated).length > 0) {
        setTelemetry(hydrated);
        if (cachedCollectedAt) {
          setLastCollectedAt(cachedCollectedAt);
        }
      } else {
        setTelemetry({});
      }

      if (missingWidgets.length > 0) {
        void loadTelemetry(missingWidgets, { replaceAll: false });
      }
    },
    [loadTelemetry]
  );

  const loadInitial = useCallback(async () => {
    if (!canAccessHome) {
      setLoadingLayout(false);
      return;
    }
    if (inFlightInitialRef.current) return;
    inFlightInitialRef.current = true;
    const hasStoredClientToken = (() => {
      try {
        return Boolean(
          authToken ||
            sessionStorage.getItem('nettopology_auth_token_v1') ||
            localStorage.getItem('nettopology_auth_token_v1')
        );
      } catch {
        return Boolean(authToken);
      }
    })();
    if (!authToken || !hasStoredClientToken) {
      await checkAuthRef.current().catch(() => {});
    }
    if (!isMountedRef.current) {
      inFlightInitialRef.current = false;
      return;
    }
    setLoadingLayout(true);
    setErrorInfo(null);
    try {
      const resp = await fetchHomeDashboardLayout();
      if (!isMountedRef.current) return;
      setLayout(resp.layout);
      latestWidgetsRef.current = resp.layout.widgets || [];
      setPermissions(resp.permissions || DEFAULT_PERMS);
      authRecoveryAttemptedRef.current = false;
      hasLoadedInitialRef.current = true;
      setLoadingLayout(false);
      hydrateAndFetchMissingWidgets(
        resp.layout,
        resp.cachedTelemetry,
        resp.cachedCollectedAt
      );
    } catch (err: any) {
      if (!isMountedRef.current) return;
      if (err?.status === 401 && !authRecoveryAttemptedRef.current) {
        authRecoveryAttemptedRef.current = true;
        await checkAuthRef.current().catch(() => {});
        if (!isMountedRef.current) return;
        try {
          const retryResp = await fetchHomeDashboardLayout();
          if (!isMountedRef.current) return;
          setLayout(retryResp.layout);
          latestWidgetsRef.current = retryResp.layout.widgets || [];
          setPermissions(retryResp.permissions || DEFAULT_PERMS);
          hasLoadedInitialRef.current = true;
          setLoadingLayout(false);
          hydrateAndFetchMissingWidgets(
            retryResp.layout,
            retryResp.cachedTelemetry,
            retryResp.cachedCollectedAt
          );
          return;
        } catch (retryErr: any) {
          if (!isMountedRef.current) return;
          setErrorInfo(
            buildDashboardError(
              retryErr,
              'Failed to load dashboard.',
              'خطا در بارگذاری چیدمان داشبورد.'
            )
          );
          return;
        }
      }
      setErrorInfo(
        buildDashboardError(
          err,
          'Failed to load dashboard.',
          'خطا در بارگذاری چیدمان داشبورد.'
        )
      );
    } finally {
      inFlightInitialRef.current = false;
      if (isMountedRef.current) {
        setLoadingLayout(false);
      }
    }
  }, [authToken, canAccessHome, hydrateAndFetchMissingWidgets]);

  useEffect(() => {
    if (!canAccessHome) {
      setLoadingLayout(false);
      return;
    }
    if (hasLoadedInitialRef.current || inFlightInitialRef.current) return;
    if (!authToken) return;
    authRecoveryAttemptedRef.current = false;
    void loadInitial();
  }, [authToken, canAccessHome, loadInitial]);

  useEffect(() => {
    if (!authToken || !canAccessHome || !permissions.canViewFortigateWidgets) return;
    let active = true;
    fetchHomeFortigateConnectors()
      .then((resp) => {
        if (active) setFortigateConnectors(resp.connectors || []);
      })
      .catch(() => {
        if (active) setFortigateConnectors([]);
      });
    return () => {
      active = false;
    };
  }, [authToken, canAccessHome, permissions.canViewFortigateWidgets]);

  useEffect(() => {
    if (!authToken || !canAccessHome || !permissions.canViewSdpWidgets) return;
    let active = true;
    fetchHomeSdpConnectors()
      .then((resp) => {
        if (active) setSdpConnectors(resp.connectors || []);
      })
      .catch(() => {
        if (active) setSdpConnectors([]);
      });
    return () => {
      active = false;
    };
  }, [authToken, canAccessHome, permissions.canViewSdpWidgets]);

  useEffect(() => {
    if (!authToken || !canAccessHome || !permissions.canViewImagicleWidgets) return;
    let active = true;
    fetchHomeImagicleConnectors()
      .then((resp) => {
        if (active) setImagicleConnectors(resp.connectors || []);
      })
      .catch(() => {
        if (active) setImagicleConnectors([]);
      });
    return () => {
      active = false;
    };
  }, [authToken, canAccessHome, permissions.canViewImagicleWidgets]);

  const widgetCount = layout?.widgets?.length ?? 0;

  useEffect(() => {
    if (!isActive || !canAccessHome || widgetCount === 0 || isEditMode || isCatalogOpen) {
      return;
    }
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      const now = Date.now();
      const widgets = latestWidgetsRef.current;
      if (!widgets || widgets.length === 0) return;

      const dueWidgets = widgets.filter((w) => {
        if (widgetInFlightRef.current.has(w.instanceId)) return false;
        const intervalSec = resolveWidgetRefreshSeconds(w);
        if (intervalSec <= 0) return false;
        const lastMs = widgetLastFetchedMsRef.current[w.instanceId];
        if (!lastMs) return false;
        return now - lastMs >= intervalSec * 1000;
      });

      if (dueWidgets.length > 0) {
        void loadTelemetry(dueWidgets, { quietGlobalSpinner: true, forceRefresh: true });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActive, canAccessHome, widgetCount, isEditMode, isCatalogOpen, loadTelemetry]);

  const persistUpdatedLayout = useCallback(
    async (
      nextLayout: UserHomeDashboardLayout,
      shouldFetchTelemetry = false,
      targetWidgets?: HomeWidgetConfig[]
    ) => {
      setLayout(nextLayout);
      setSavingLayout(true);
      try {
        const saved = await saveHomeDashboardLayout(nextLayout);
        setLayout(saved.layout);
        if (saved.permissions) setPermissions(saved.permissions);
        if (shouldFetchTelemetry) {
          const toFetch =
            targetWidgets && targetWidgets.length > 0 ? targetWidgets : saved.layout.widgets;
          void loadTelemetry(toFetch, { forceRefresh: true });
        }
      } catch (err: any) {
        setErrorInfo(
          buildDashboardError(
            err,
            'Failed to save layout.',
            'خطا در ذخیره چیدمان در پایگاه‌داده.'
          )
        );
      } finally {
        setSavingLayout(false);
      }
    },
    [loadTelemetry]
  );

  const handleAddWidget = (
    def: HomeWidgetDefinition,
    chartMode: HomeWidgetChartMode,
    size: HomeWidgetSize,
    extras?: HomeWidgetAddExtras
  ) => {
    if (!layout) return;
    const rawInterval = Number(extras?.refreshIntervalSeconds);
    const refreshIntervalSeconds = VALID_WIDGET_REFRESH_SET.has(rawInterval)
      ? rawInterval
      : DEFAULT_HOME_WIDGET_REFRESH_SECONDS;
    const isAuditDefaultTimeframe =
      def.widgetId === 'panel_login_activity_24h' ||
      def.widgetId === 'panel_failed_logins_blocked';
    const isImagicleDef =
      def.widgetId === 'imagicle_total_calls' || def.widgetId === 'imagicle_user_leaderboard';
    const isImagicleLeaderboardDef = def.widgetId === 'imagicle_user_leaderboard';
    const isSdpCompetitiveDef = isSdpCompetitiveWidgetId(def.widgetId);
    const newWidget: HomeWidgetConfig = {
      instanceId: `w-${def.widgetId}-${Date.now().toString(36)}`,
      widgetId: def.widgetId,
      chartMode,
      size,
      refreshIntervalSeconds,
      ...(isAuditDefaultTimeframe ? { timeframe: '24h' as const } : {}),
      ...(extras?.connectorId ? { connectorId: extras.connectorId } : {}),
      ...(isSdpCompetitiveDef
        ? {
            sdpTimeframe:
              extras?.sdpTimeframe || resolveDefaultSdpWidgetTimeframe(def.widgetId),
            ...(def.widgetId === 'sdp_resolution_speed'
              ? {
                  sdpRecentTicketCount: extras?.sdpRecentTicketCount ?? 20,
                  sdpRecentScope: extras?.sdpRecentScope || 'per_tech',
                }
              : {}),
          }
        : {}),
      ...(isImagicleDef
        ? {
            imagicleScope: extras?.imagicleScope || 'org',
            ...(extras?.imagicleDepartment ? { imagicleDepartment: extras.imagicleDepartment } : {}),
            ...(extras?.imagicleUsers && extras.imagicleUsers.length > 0
              ? { imagicleUsers: extras.imagicleUsers }
              : {}),
            imagicleRange: extras?.imagicleRange || '30d',
            ...(isImagicleLeaderboardDef
              ? (() => {
                  const { tabs: initTabs, primary: initPrimary } = resolveImagicleTabsList(
                    extras?.imagicleLeaderboardTabs,
                    extras?.imagicleLeaderboardTab
                  );
                  return {
                    topLimit: extras?.topLimit ?? 10,
                    imagicleLeaderboardTab: initPrimary,
                    imagicleLeaderboardTabs: initTabs,
                    imagicleShowUserCount: extras?.imagicleShowUserCount ?? true,
                    imagicleMinInbound: extras?.imagicleMinInbound ?? 3,
                    imagicleIncludeZeroCallUsers: extras?.imagicleIncludeZeroCallUsers ?? false,
                    imagicleShowDuration: extras?.imagicleShowDuration ?? true,
                    imagicleShowDepartment: extras?.imagicleShowDepartment ?? true,
                    imagicleShowTotalCalls: extras?.imagicleShowTotalCalls ?? true,
                  };
                })()
              : {}),
          }
        : {}),
      ...(extras?.titleOverride ? { titleOverride: extras.titleOverride } : {}),
    };
    const nextLayout: UserHomeDashboardLayout = {
      ...layout,
      widgets: [...layout.widgets, newWidget],
      updatedAt: new Date().toISOString(),
    };
    void persistUpdatedLayout(nextLayout, true, [newWidget]);
  };

  const handleUpdateWidget = (
    instanceId: string,
    patch: Partial<HomeWidgetConfig>,
    refetchTelemetry = false
  ) => {
    if (!layout) return;
    let updatedTarget: HomeWidgetConfig | undefined;
    const nextWidgets = layout.widgets.map((w) => {
      if (w.instanceId === instanceId) {
        updatedTarget = { ...w, ...patch };
        return updatedTarget;
      }
      return w;
    });
    void persistUpdatedLayout(
      {
        ...layout,
        widgets: nextWidgets,
        updatedAt: new Date().toISOString(),
      },
      refetchTelemetry,
      updatedTarget ? [updatedTarget] : undefined
    );
  };

  const handleMoveWidget = (index: number, delta: -1 | 1) => {
    if (!layout) return;
    const target = index + delta;
    if (target < 0 || target >= layout.widgets.length) return;
    const next = [...layout.widgets];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    void persistUpdatedLayout({
      ...layout,
      widgets: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleReorderWidgetById = (sourceInstanceId: string, targetInstanceId: string) => {
    if (!layout || !sourceInstanceId || !targetInstanceId || sourceInstanceId === targetInstanceId) {
      return;
    }
    const fromIdx = layout.widgets.findIndex((item) => item.instanceId === sourceInstanceId);
    const toIdx = layout.widgets.findIndex((item) => item.instanceId === targetInstanceId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const next = [...layout.widgets];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void persistUpdatedLayout({
      ...layout,
      widgets: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleStartWidgetResize = (
    e: React.PointerEvent<HTMLElement>,
    w: HomeWidgetConfig,
    direction: 'left' | 'right' | 'bottom' | 'corner'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const cardEl = (e.currentTarget as HTMLElement).closest(
      '[data-home-widget-card]'
    ) as HTMLElement | null;
    if (!cardEl) return;

    const cardRect = cardEl.getBoundingClientRect();
    const gridRect = gridContainerRef.current?.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = cardRect.width;
    const startHeight = cardRect.height;
    const gridWidth = gridRect?.width || startWidth * 4;
    const singleColWidth = Math.max(160, (gridWidth - 48) / 4);
    const horizontalEdge: 'left' | 'right' =
      direction === 'corner' ? (isEn ? 'right' : 'left') : direction === 'left' ? 'left' : 'right';
    const allowHorizontal = direction === 'left' || direction === 'right' || direction === 'corner';
    const allowVertical = direction === 'bottom' || direction === 'corner';

    const initialSnapshot = {
      size: w.size,
      minHeightPx: w.minHeightPx,
    };
    activeResizeSnapshotRef.current = { ...initialSnapshot };
    setResizePreview({ instanceId: w.instanceId, ...initialSnapshot });

    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';

    const onPointerMove = (moveEv: PointerEvent) => {
      const prev = activeResizeSnapshotRef.current || initialSnapshot;
      let nextSize: HomeWidgetSize = prev.size;
      let nextHeight = prev.minHeightPx;

      if (allowHorizontal) {
        const expandDx =
          horizontalEdge === 'right'
            ? moveEv.clientX - startX
            : startX - moveEv.clientX;
        const projectedWidth = Math.max(160, startWidth + expandDx);
        const colRatio = projectedWidth / singleColWidth;
        nextSize =
          colRatio >= 3.4
            ? '4'
            : colRatio >= 2.4
            ? '3'
            : colRatio >= 1.42
            ? '2'
            : '1';
      }

      if (allowVertical) {
        const dy = moveEv.clientY - startY;
        nextHeight = Math.min(960, Math.max(200, Math.round(startHeight + dy)));
      }

      activeResizeSnapshotRef.current = { size: nextSize, minHeightPx: nextHeight };
      setResizePreview({ instanceId: w.instanceId, size: nextSize, minHeightPx: nextHeight });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.body.style.userSelect = prevUserSelect;
    };

    const onPointerUp = () => {
      cleanup();
      const finalSnap = activeResizeSnapshotRef.current;
      activeResizeSnapshotRef.current = null;
      setResizePreview(null);
      if (!finalSnap) return;
      if (finalSnap.size !== w.size || finalSnap.minHeightPx !== w.minHeightPx) {
        handleUpdateWidget(
          w.instanceId,
          {
            size: finalSnap.size,
            minHeightPx: finalSnap.minHeightPx,
          },
          false
        );
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const handleRemoveWidget = (instanceId: string) => {
    if (!layout) return;
    delete widgetLastFetchedMsRef.current[instanceId];
    widgetInFlightRef.current.delete(instanceId);
    const next = layout.widgets.filter((w) => w.instanceId !== instanceId);
    void persistUpdatedLayout({
      ...layout,
      widgets: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleResetLayout = async () => {
    setSavingLayout(true);
    try {
      const resp = await resetHomeDashboardLayout();
      widgetLastFetchedMsRef.current = {};
      widgetInFlightRef.current.clear();
      setLayout(resp.layout);
      if (resp.permissions) setPermissions(resp.permissions);
      void loadTelemetry(resp.layout.widgets, { replaceAll: true, forceRefresh: true });
    } catch (err: any) {
      setErrorInfo(
        buildDashboardError(
          err,
          'Failed to reset dashboard layout.',
          'خطا در بازنشانی چیدمان داشبورد.'
        )
      );
    } finally {
      setSavingLayout(false);
    }
  };

  const handleOpenCatalog = () => {
    undockModal('home-widget-catalog');
    setIsCatalogOpen(true);
  };

  const handleMinimizeCatalog = () => {
    setIsCatalogOpen(false);
    dockModal({
      id: 'home-widget-catalog',
      labelEn: 'Widget Catalog',
      labelFa: 'کاتالوگ ویجت‌های داشبورد',
      badge: 'DASHBOARD',
      category: 'tools',
      onRestore: () => setIsCatalogOpen(true),
      onClose: () => setIsCatalogOpen(false),
    });
  };

  const widgetIdsInUse = useMemo(
    () => (layout?.widgets || []).map((w) => w.widgetId),
    [layout?.widgets]
  );

  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200'
    : 'bg-slate-900 border-slate-800';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/75 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  if (!canAccessHome || !permissions.canViewHomeDashboard) {
    return (
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-10" dir={isEn ? 'ltr' : 'rtl'}>
        <div className={`rounded-xl border p-8 text-center max-w-2xl mx-auto space-y-3 ${surfaceBg}`}>
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn ? 'Access Denied — Dashboard' : 'عدم دسترسی — داشبورد'}
          </h2>
          <p className={`text-xs leading-relaxed ${textMuted}`}>
            {isEn
              ? 'Your PostgreSQL RBAC policy does not permit viewing Dashboard (canViewHomeDashboard).'
              : 'پالیسی دسترسی شما در PostgreSQL مجوز مشاهده داشبورد (canViewHomeDashboard) را ندارد.'}
          </p>
        </div>
      </div>
    );
  }

  const greetingName = currentUser?.fullName || currentUser?.username || (isEn ? 'Operator' : 'کاربر');

  const renderWidgetBody = (w: HomeWidgetConfig) => {
    const res = telemetry[w.instanceId];
    const isWidgetLoading = Boolean(loadingWidgetIds[w.instanceId]);

    if (isWidgetLoading && !res) {
      return (
        <DashboardWidgetShimmerBody
          isLightMode={isLightMode}
          chartMode={w.chartMode}
        />
      );
    }

    if (!res) {
      return (
        <div className={`py-8 text-center text-xs ${textMuted}`}>
          {isEn ? 'Click Refresh to fetch latest data.' : 'برای دریافت اطلاعات روی بروزرسانی کلیک کنید.'}
        </div>
      );
    }

    if (res.status !== 'ok' || !res.data) {
      const isAdWidget =
        w.widgetId === 'ad_locked_users' ||
        w.widgetId === 'ad_password_expiring' ||
        w.widgetId === 'ad_password_expired' ||
        w.widgetId === 'exchange_mailboxes_over_5gb';
      const isFgWidget = w.widgetId.startsWith('forti');
      return (
        <div
          className={`rounded-lg border p-4 text-xs space-y-2.5 ${
            res.status === 'forbidden'
              ? isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : isLightMode
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isEn
                ? res.errorEn && !hasPersianChars(res.errorEn)
                  ? res.errorEn
                  : 'Failed to load widget telemetry.'
                : res.errorFa || res.errorEn}
            </span>
          </div>
          {(isAdWidget || isFgWidget) &&
            res.status === 'unconfigured' &&
            isTabAllowed('settings', effectivePolicy, currentUser) && (
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-semibold cursor-pointer"
              >
                <span>
                  {isFgWidget
                    ? isEn
                      ? 'Open External API Settings'
                      : 'تنظیمات کانکتور FortiGate'
                    : isEn
                    ? 'Open AD Settings'
                    : 'تنظیمات اکتیودایرکتوری'}
                </span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
        </div>
      );
    }

    if (w.widgetId === 'panel_host_resources') {
      const h = res.data as PanelHostResourcesWidgetData;
      const usageTone = (pct: number) =>
        pct >= 85 ? '#DC2626' : pct >= 65 ? '#D97706' : '#16A34A';

      const cpuColor = usageTone(h.cpu.usagePct);
      const memColor = usageTone(h.memory.usagePct);
      const diskColor = usageTone(h.dbDisk.usagePct);

      const utilizationBars: HomeChartDatum[] = [
        {
          key: 'cpu',
          labelEn: `CPU (${h.cpu.cores}c · Load ${h.cpu.loadAvg1m})`,
          labelFa: `پردازنده (${h.cpu.cores} هسته · لود ${h.cpu.loadAvg1m})`,
          value: h.cpu.usagePct,
          displayValue: `${h.cpu.usagePct}%`,
          color: cpuColor,
        },
        {
          key: 'ram',
          labelEn: `RAM (${formatBytesCompact(h.memory.usedBytes)} / ${formatBytesCompact(h.memory.totalBytes)})`,
          labelFa: `حافظه رم (${formatBytesCompact(h.memory.usedBytes)} / ${formatBytesCompact(h.memory.totalBytes)})`,
          value: h.memory.usagePct,
          displayValue: `${h.memory.usagePct}%`,
          color: '#4F46E5',
        },
        {
          key: 'dbdisk',
          labelEn: `DB Disk (${h.dbDisk.mount}: ${formatBytesCompact(h.dbDisk.usedBytes)} / ${formatBytesCompact(h.dbDisk.totalBytes)})`,
          labelFa: `دیسک دیتابیس (${h.dbDisk.mount}: ${formatBytesCompact(h.dbDisk.usedBytes)} / ${formatBytesCompact(h.dbDisk.totalBytes)})`,
          value: h.dbDisk.usagePct,
          displayValue: `${h.dbDisk.usagePct}%`,
          color: diskColor,
        },
      ];

      if (h.memory.swapTotalBytes > 0) {
        utilizationBars.push({
          key: 'swap',
          labelEn: `Swap (${formatBytesCompact(h.memory.swapUsedBytes)} / ${formatBytesCompact(h.memory.swapTotalBytes)})`,
          labelFa: `Swap (${formatBytesCompact(h.memory.swapUsedBytes)} / ${formatBytesCompact(h.memory.swapTotalBytes)})`,
          value: h.memory.swapUsagePct,
          displayValue: `${h.memory.swapUsagePct}%`,
          color: '#0891B2',
        });
      }

      for (const dsk of (h.disks || []).filter((x) => !x.isDbDisk).slice(0, 3)) {
        utilizationBars.push({
          key: `disk-${dsk.mount}`,
          labelEn: `Disk ${dsk.mount} (${formatBytesCompact(dsk.usedBytes)} / ${formatBytesCompact(dsk.totalBytes)})`,
          labelFa: `پارتیشن ${dsk.mount} (${formatBytesCompact(dsk.usedBytes)} / ${formatBytesCompact(dsk.totalBytes)})`,
          value: dsk.usagePct,
          displayValue: `${dsk.usagePct}%`,
          color: '#64748B',
        });
      }

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <HomeKpiHero
              gauge={{
                value: h.cpu.usagePct,
                displayValue: `${h.cpu.usagePct}%`,
                labelEn: 'CPU Load',
                labelFa: 'پردازنده',
                color: cpuColor,
              }}
              stats={[
                {
                  key: 'ram',
                  labelEn: 'RAM Used',
                  labelFa: 'مصرف رم',
                  value: `${h.memory.usagePct}%`,
                  color: memColor,
                  subLabelEn: `${formatBytesCompact(h.memory.usedBytes)} / ${formatBytesCompact(h.memory.totalBytes)}`,
                  subLabelFa: `${formatBytesCompact(h.memory.usedBytes)} از ${formatBytesCompact(h.memory.totalBytes)}`,
                },
                {
                  key: 'dbdisk',
                  labelEn: `DB Disk (${h.dbDisk.mount})`,
                  labelFa: `دیسک DB (${h.dbDisk.mount})`,
                  value: `${h.dbDisk.usagePct}%`,
                  color: diskColor,
                  subLabelEn: `${formatBytesCompact(h.dbDisk.usedBytes)} / ${formatBytesCompact(h.dbDisk.totalBytes)}`,
                  subLabelFa: `${formatBytesCompact(h.dbDisk.usedBytes)} از ${formatBytesCompact(h.dbDisk.totalBytes)}`,
                },
                {
                  key: 'net',
                  labelEn: 'Net Bandwidth',
                  labelFa: 'پهنای باند',
                  value: `${h.network.totalMbps}M`,
                  color: '#0891B2',
                  subLabelEn: `↓${h.network.totalRxMbps} / ↑${h.network.totalTxMbps} Mbps`,
                  subLabelFa: `↓${h.network.totalRxMbps} / ↑${h.network.totalTxMbps} Mbps`,
                },
              ]}
              isLightMode={isLightMode}
              isEn={isEn}
            />

            <div className={`pt-3 border-t space-y-2 ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
              <HomeBarChart
                items={utilizationBars.slice(0, 3)}
                isLightMode={isLightMode}
                isEn={isEn}
              />
              <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 ${textMuted}`}>
                <span className="font-mono tabular-nums truncate">
                  {h.distro} · {isEn ? 'Uptime:' : 'آپتایم:'} {formatDurationCompact(h.uptimeSec, isEn)}
                </span>
                <span className="font-mono tabular-nums">
                  {h.network.interfaces[0]
                    ? `${h.network.interfaces[0].name}: Rx ${formatBytesCompact(h.network.totalRxBytes)} · Tx ${formatBytesCompact(h.network.totalTxBytes)}`
                    : `Rx ${formatBytesCompact(h.network.totalRxBytes)} · Tx ${formatBytesCompact(h.network.totalTxBytes)}`}
                </span>
              </div>
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        const memFreeBytes = Math.max(0, h.memory.totalBytes - h.memory.usedBytes);
        const ramDonutItems: HomeChartDatum[] = [
          {
            key: 'ram_used',
            labelEn: 'RAM Used',
            labelFa: 'رم اشغال‌شده',
            value: Math.round((h.memory.usedBytes / 1024 ** 3) * 100) / 100,
            displayValue: formatBytesCompact(h.memory.usedBytes),
            color: memColor,
          },
          {
            key: 'ram_avail',
            labelEn: 'RAM Available',
            labelFa: 'رم آزاد',
            value: Math.round((memFreeBytes / 1024 ** 3) * 100) / 100,
            displayValue: formatBytesCompact(memFreeBytes),
            color: '#16A34A',
          },
        ];
        return (
          <div className="space-y-3">
            <HomeDonutChart
              items={ramDonutItems}
              centerValue={`${h.memory.usagePct}%`}
              centerLabelEn="RAM"
              centerLabelFa="مصرف رم"
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div
              className={`grid grid-cols-3 gap-2 pt-2 border-t text-[11px] font-mono tabular-nums ${
                isLightMode ? 'border-slate-200 text-slate-700' : 'border-slate-800 text-slate-300'
              }`}
            >
              <div className="truncate">
                CPU: <strong>{h.cpu.usagePct}%</strong>
              </div>
              <div className="truncate">
                DB ({h.dbDisk.mount}): <strong>{h.dbDisk.usagePct}%</strong>
              </div>
              <div className="truncate">
                Net: <strong>↓{h.network.totalRxMbps}/↑{h.network.totalTxMbps}M</strong>
              </div>
            </div>
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-3">
            <HomeBarChart
              items={utilizationBars}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <div
              className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[11px] font-mono tabular-nums ${
                isLightMode ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'
              }`}
            >
              <span>
                {isEn ? 'Network Bandwidth:' : 'پهنای باند شبکه:'} ↓ {h.network.totalRxMbps} Mbps · ↑ {h.network.totalTxMbps} Mbps
              </span>
              <span>
                {isEn ? 'DB Data:' : 'مسیر دیتابیس:'} {h.dbDisk.mount}
              </span>
            </div>
          </div>
        );
      }

      return (
        <div className="space-y-4">
          <HomeColumnChart
            items={utilizationBars.slice(0, 5)}
            isLightMode={isLightMode}
            isEn={isEn}
          />
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'}`}>
                  <th className="text-start py-1.5 font-medium">{isEn ? 'Resource / Mount / NIC' : 'منبع / پارتیشن / کارت شبکه'}</th>
                  <th className="text-start py-1.5 font-medium">{isEn ? 'Detail' : 'جزئیات'}</th>
                  <th className="text-end py-1.5 font-medium">{isEn ? 'Usage / Rate' : 'مصرف / سرعت'}</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/80'}`}>
                <tr>
                  <td className="py-1.5 font-medium">CPU ({h.cpu.cores} cores)</td>
                  <td className={`py-1.5 font-mono truncate max-w-[180px] ${textMuted}`}>Load {h.cpu.loadAvg1m}, {h.cpu.loadAvg5m}</td>
                  <td className="py-1.5 text-end font-mono font-semibold tabular-nums">{h.cpu.usagePct}%</td>
                </tr>
                <tr>
                  <td className="py-1.5 font-medium">RAM</td>
                  <td className={`py-1.5 font-mono ${textMuted}`}>{formatBytesCompact(h.memory.usedBytes)} / {formatBytesCompact(h.memory.totalBytes)}</td>
                  <td className="py-1.5 text-end font-mono font-semibold tabular-nums">{h.memory.usagePct}%</td>
                </tr>
                {(h.disks || []).slice(0, 4).map((dsk) => (
                  <tr key={dsk.mount}>
                    <td className="py-1.5 font-mono">
                      {dsk.mount}
                      {dsk.isDbDisk && (
                        <span className="ms-1.5 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500 text-[10px] font-semibold">
                          DB
                        </span>
                      )}
                    </td>
                    <td className={`py-1.5 font-mono ${textMuted}`}>
                      {formatBytesCompact(dsk.usedBytes)} / {formatBytesCompact(dsk.totalBytes)}
                    </td>
                    <td className="py-1.5 text-end font-mono font-semibold tabular-nums">{dsk.usagePct}%</td>
                  </tr>
                ))}
                {(h.network.interfaces || []).slice(0, 3).map((nic) => (
                  <tr key={nic.name}>
                    <td className="py-1.5 font-mono">{nic.name}</td>
                    <td className={`py-1.5 font-mono ${textMuted}`}>
                      Rx {formatBytesCompact(nic.rxBytes)} · Tx {formatBytesCompact(nic.txBytes)}
                    </td>
                    <td className="py-1.5 text-end font-mono font-semibold tabular-nums text-cyan-500">
                      ↓{nic.rxMbps} / ↑{nic.txMbps} Mbps
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'devices_status') {
      const d = res.data as DevicesStatusWidgetData;
      const canJumpDevices = isTabAllowed('devices', effectivePolicy, currentUser);
      const jumpDevices = () => {
        if (canJumpDevices) onNavigateTab('devices');
      };

      const statusItems: HomeChartDatum[] = [
        { key: 'online', labelEn: 'Online', labelFa: 'آنلاین', value: d.online, color: '#16A34A' },
        { key: 'offline', labelEn: 'Offline', labelFa: 'آفلاین', value: d.offline, color: '#DC2626' },
      ];
      const byTypeItems: HomeChartDatum[] = [
        { key: 'switch', labelEn: 'Switch', labelFa: 'سوییچ', value: d.byType.switch, color: '#4F46E5' },
        { key: 'router', labelEn: 'Router', labelFa: 'روتر', value: d.byType.router, color: '#0891B2' },
        { key: 'ap', labelEn: 'AP', labelFa: 'اکسس‌پوینت', value: d.byType.access_point, color: '#16A34A' },
        { key: 'fw', labelEn: 'Firewall', labelFa: 'فایروال', value: d.byType.firewall, color: '#D97706' },
      ].filter((x) => x.value > 0 || d.total === 0);

      const healthColor =
        d.availabilityPct >= 90 ? '#16A34A' : d.availabilityPct >= 60 ? '#D97706' : '#DC2626';

      if (w.chartMode === 'number') {
        return (
          <HomeKpiHero
            gauge={{
              value: d.availabilityPct,
              displayValue: `${d.availabilityPct}%`,
              labelEn: 'Uptime',
              labelFa: 'برخط',
              color: healthColor,
            }}
            stats={[
              { key: 'total', labelEn: 'Total', labelFa: 'کل', value: d.total, onClick: jumpDevices },
              {
                key: 'online',
                labelEn: 'Online',
                labelFa: 'آنلاین',
                value: d.online,
                color: '#16A34A',
                onClick: jumpDevices,
              },
              {
                key: 'offline',
                labelEn: 'Offline',
                labelFa: 'آفلاین',
                value: d.offline,
                color: d.offline > 0 ? '#DC2626' : '#64748B',
                onClick: jumpDevices,
              },
            ]}
            stackedItems={statusItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onSegmentClick={jumpDevices}
          />
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={statusItems}
            centerValue={`${d.availabilityPct}%`}
            centerLabelEn={`${d.online}/${d.total} Up`}
            centerLabelFa={`${d.online}/${d.total} آنلاین`}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpDevices}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={[...statusItems, ...byTypeItems]}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpDevices}
          />
        );
      }

      const tiles: HomeStatusTileItem[] = d.devices.map((dev) => ({
        key: dev.id,
        label: dev.name,
        meta: dev.latencyMs !== null ? `${dev.latencyMs}ms` : dev.ip,
        color: dev.isOnline ? '#16A34A' : '#DC2626',
        statusLabelEn: dev.isOnline ? 'Online' : 'Offline',
        statusLabelFa: dev.isOnline ? 'آنلاین' : 'آفلاین',
      }));

      return (
        <div className="space-y-4">
          <HomeColumnChart
            items={byTypeItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpDevices}
          />
          <HomeStatusMatrix
            items={tiles}
            isLightMode={isLightMode}
            isEn={isEn}
            onTileClick={jumpDevices}
          />
        </div>
      );
    }

    if (w.widgetId === 'servers_fleet') {
      const s = res.data as ServersFleetWidgetData;
      const canJumpServers = isTabAllowed('remote-servers', effectivePolicy, currentUser);
      const jumpOs = (key?: string) => {
        if (!canJumpServers) return;
        onNavigateTab(key === 'windows' ? 'remote-windows' : 'remote-linux');
      };

      const chartItems: HomeChartDatum[] = [
        {
          key: 'windows',
          labelEn: 'Windows',
          labelFa: 'ویندوز',
          value: s.windowsCount,
          color: '#0284C7',
        },
        {
          key: 'linux',
          labelEn: 'Linux',
          labelFa: 'لینوکس',
          value: s.linuxCount,
          color: '#16A34A',
        },
      ];
      if (s.otherCount > 0) {
        chartItems.push({
          key: 'other',
          labelEn: 'Other',
          labelFa: 'سایر',
          value: s.otherCount,
          color: '#D97706',
        });
      }

      if (w.chartMode === 'number') {
        const knownOnline = s.windowsOnlineCount + s.linuxOnlineCount;
        const pct = s.total > 0 && knownOnline > 0 ? Math.round((knownOnline / s.total) * 100) : 100;
        return (
          <HomeKpiHero
            gauge={
              knownOnline > 0
                ? {
                    value: pct,
                    displayValue: `${knownOnline}/${s.total}`,
                    labelEn: 'Reachable',
                    labelFa: 'در دسترس',
                    color: '#0891B2',
                  }
                : undefined
            }
            stats={[
              { key: 'total', labelEn: 'Total', labelFa: 'کل', value: s.total },
              {
                key: 'windows',
                labelEn: 'Windows',
                labelFa: 'ویندوز',
                value: s.windowsCount,
                color: '#0284C7',
                onClick: () => jumpOs('windows'),
              },
              {
                key: 'linux',
                labelEn: 'Linux',
                labelFa: 'لینوکس',
                value: s.linuxCount,
                color: '#16A34A',
                onClick: () => jumpOs('linux'),
              },
            ]}
            stackedItems={chartItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onSegmentClick={(item) => jumpOs(item.key)}
          />
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={chartItems}
            centerValue={s.total}
            centerLabelEn="Servers"
            centerLabelFa="سرور"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={(item) => jumpOs(item.key)}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={chartItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={(item) => jumpOs(item.key)}
          />
        );
      }

      const tiles: HomeStatusTileItem[] = s.servers.map((srv) => ({
        key: srv.id,
        label: srv.name,
        meta: srv.ip,
        color:
          srv.isOnline === false
            ? '#DC2626'
            : srv.osType === 'windows'
            ? '#0284C7'
            : '#16A34A',
        statusLabelEn: srv.osType === 'windows' ? 'Windows' : 'Linux',
        statusLabelFa: srv.osType === 'windows' ? 'ویندوز' : 'لینوکس',
      }));

      return (
        <div className="space-y-4">
          <HomeColumnChart
            items={chartItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={(item) => jumpOs(item.key)}
          />
          <HomeStatusMatrix
            items={tiles}
            isLightMode={isLightMode}
            isEn={isEn}
            onTileClick={(tile) => jumpOs(tile.statusLabelEn.toLowerCase())}
          />
        </div>
      );
    }

    if (w.widgetId === 'ssl_certificates') {
      const ssl = res.data as SslCertificatesWidgetData;
      const canJumpSsl = isTabAllowed('ssl-certificates', effectivePolicy, currentUser);
      const jumpSsl = () => {
        if (canJumpSsl) onNavigateTab('ssl-certificates');
      };

      const statusItems: HomeChartDatum[] = [
        { key: 'valid', labelEn: 'Valid', labelFa: 'معتبر', value: ssl.validCount, color: '#16A34A' },
        { key: 'expiring_soon', labelEn: 'Expiring ≤30d', labelFa: 'نزدیک انقضا', value: ssl.expiringSoonCount, color: '#D97706' },
        { key: 'critical', labelEn: 'Critical ≤7d', labelFa: 'بحرانی ≤۷ روز', value: ssl.criticalCount, color: '#EA580C' },
        { key: 'expired', labelEn: 'Expired', labelFa: 'منقضی‌شده', value: ssl.expiredCount, color: '#DC2626' },
        { key: 'check_failed', labelEn: 'Check Failed', labelFa: 'خطای بررسی', value: ssl.checkFailedCount, color: '#9333EA' },
      ].filter((x) => x.value > 0 || ssl.total === 0);

      const healthColor =
        ssl.expiredCount > 0 || ssl.criticalCount > 0
          ? '#DC2626'
          : ssl.expiringSoonCount > 0 || ssl.checkFailedCount > 0
          ? '#D97706'
          : '#16A34A';

      const urgentCerts = (ssl.certificates || [])
        .filter((c) => c.status !== 'valid' && c.status !== 'inactive')
        .slice(0, 4);

      const renderUrgentSslRows = () => {
        if (ssl.total === 0) {
          return (
            <div className={`py-2 text-center text-[11px] ${textMuted}`}>
              {isEn ? 'No SSL certificates configured yet.' : 'هنوز گواهینامه SSL ثبت نشده است.'}
            </div>
          );
        }
        if (urgentCerts.length === 0) {
          return (
            <div className={`pt-2 border-t flex items-center gap-1.5 text-[11px] text-emerald-500 ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'All monitored certificates are healthy.' : 'تمامی گواهینامه‌های تحت پایش معتبر هستند.'}</span>
            </div>
          );
        }
        return (
          <div className={`pt-2.5 border-t space-y-1.5 ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
            <div className={`text-[10px] font-semibold uppercase tracking-wider ${textMuted}`}>
              {isEn ? 'Certificates Needing Attention' : 'گواهینامه‌های نیازمند بررسی'}
            </div>
            <div className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
              {urgentCerts.map((cert) => {
                const daysText =
                  cert.status === 'check_failed'
                    ? isEn
                      ? 'Failed'
                      : 'خطا'
                    : cert.daysRemaining === null
                    ? '—'
                    : cert.daysRemaining < 0
                    ? isEn
                      ? `${Math.abs(cert.daysRemaining)}d ago`
                      : `${Math.abs(cert.daysRemaining).toLocaleString('fa-IR')} روز قبل`
                    : isEn
                    ? `${cert.daysRemaining}d left`
                    : `${cert.daysRemaining.toLocaleString('fa-IR')} روز`;
                const toneColor =
                  cert.status === 'expired' || cert.status === 'critical'
                    ? 'text-rose-500'
                    : cert.status === 'check_failed'
                    ? 'text-purple-500'
                    : 'text-amber-500';
                return (
                  <button
                    key={cert.id}
                    type="button"
                    onClick={jumpSsl}
                    disabled={!canJumpSsl}
                    className={`w-full py-1.5 flex items-center justify-between gap-2 text-start text-xs ${
                      canJumpSsl ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                    }`}
                  >
                    <span className={`truncate font-medium ${textPrimary}`}>{cert.domain || cert.title}</span>
                    <span className={`shrink-0 font-mono tabular-nums text-[11px] font-semibold ${toneColor}`}>
                      {daysText}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      };

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            <HomeKpiHero
              gauge={{
                value: ssl.healthyPct,
                displayValue: `${ssl.healthyPct}%`,
                labelEn: 'Valid SSL',
                labelFa: 'معتبر',
                color: healthColor,
              }}
              stats={[
                { key: 'total', labelEn: 'Total', labelFa: 'کل', value: ssl.total, onClick: jumpSsl },
                {
                  key: 'valid',
                  labelEn: 'Valid',
                  labelFa: 'سالم',
                  value: ssl.validCount,
                  color: '#16A34A',
                  onClick: jumpSsl,
                },
                {
                  key: 'attention',
                  labelEn: 'Alert',
                  labelFa: 'هشدار',
                  value: ssl.attentionCount,
                  color: ssl.attentionCount > 0 ? healthColor : '#64748B',
                  onClick: jumpSsl,
                },
              ]}
              stackedItems={statusItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpSsl}
            />
            {renderUrgentSslRows()}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            <HomeDonutChart
              items={statusItems}
              centerValue={ssl.total}
              centerLabelEn="SSL Certs"
              centerLabelFa="گواهینامه"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpSsl}
            />
            {urgentCerts.length > 0 && renderUrgentSslRows()}
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-3">
            <HomeBarChart
              items={statusItems}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No SSL certificates registered"
              emptyLabelFa="گواهینامه‌ای ثبت نشده است"
              onItemClick={jumpSsl}
            />
            {urgentCerts.length > 0 && renderUrgentSslRows()}
          </div>
        );
      }

      const tiles: HomeStatusTileItem[] = (ssl.certificates || []).map((cert) => ({
        key: cert.id,
        label: cert.domain || cert.title,
        meta:
          cert.daysRemaining !== null
            ? cert.daysRemaining < 0
              ? isEn
                ? `Expired ${Math.abs(cert.daysRemaining)}d`
                : `${Math.abs(cert.daysRemaining)} روز منقضی`
              : `${cert.daysRemaining}d`
            : cert.status,
        color:
          cert.status === 'valid'
            ? '#16A34A'
            : cert.status === 'expiring_soon'
            ? '#D97706'
            : cert.status === 'critical'
            ? '#EA580C'
            : cert.status === 'expired'
            ? '#DC2626'
            : cert.status === 'check_failed'
            ? '#9333EA'
            : '#64748B',
        statusLabelEn: cert.status.replace('_', ' ').toUpperCase(),
        statusLabelFa:
          cert.status === 'valid'
            ? 'معتبر'
            : cert.status === 'expiring_soon'
            ? 'نزدیک انقضا'
            : cert.status === 'critical'
            ? 'بحرانی'
            : cert.status === 'expired'
            ? 'منقضی'
            : cert.status === 'check_failed'
            ? 'خطا'
            : 'غیرفعال',
      }));

      return (
        <div className="space-y-4">
          <HomeColumnChart
            items={statusItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpSsl}
          />
          <HomeStatusMatrix
            items={tiles}
            isLightMode={isLightMode}
            isEn={isEn}
            onTileClick={jumpSsl}
          />
        </div>
      );
    }

    if (w.widgetId === 'contracts_overview') {
      const cnt = res.data as ContractsOverviewWidgetData;
      const canJumpContracts = isTabAllowed('contracts', effectivePolicy, currentUser);
      const jumpContracts = () => {
        if (canJumpContracts) onNavigateTab('contracts');
      };

      const statusItems: HomeChartDatum[] = [
        { key: 'active', labelEn: 'Active', labelFa: 'فعال', value: cnt.activeCount, color: '#16A34A' },
        { key: 'in_renewal', labelEn: 'In Renewal', labelFa: 'در حال تمدید', value: cnt.inRenewalCount, color: '#0891B2' },
        { key: 'expiring_soon', labelEn: 'Expiring ≤45d', labelFa: 'نزدیک سررسید', value: cnt.expiringSoonCount, color: '#D97706' },
        { key: 'expired', labelEn: 'Expired', labelFa: 'منقضی‌شده', value: cnt.expiredCount, color: '#DC2626' },
      ].filter((x) => x.value > 0 || cnt.total === 0);

      const healthColor =
        cnt.expiredCount > 0 ? '#DC2626' : cnt.expiringSoonCount > 0 ? '#D97706' : '#16A34A';

      const formatPrimaryCost = () => {
        const activeEntries = (cnt.costByCurrency || []).filter((c) => c.totalCost > 0);
        if (activeEntries.length === 0) return null;
        return activeEntries
          .slice(0, 2)
          .map((c) => `${Math.round(c.activeCost || c.totalCost).toLocaleString(isEn ? 'en-US' : 'fa-IR')} ${c.currency}`)
          .join(' · ');
      };
      const costSummary = formatPrimaryCost();
      const attentionItems = (cnt.items || [])
        .filter((i) => i.status === 'expired' || i.status === 'expiring_soon' || i.status === 'in_renewal')
        .slice(0, 4);

      const renderContractFooter = () => (
        <div className={`pt-2.5 border-t space-y-1.5 ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
          {costSummary && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className={textMuted}>{isEn ? 'Active Value:' : 'ارزش قراردادهای فعال:'}</span>
              <span className={`font-mono tabular-nums font-semibold truncate ${textPrimary}`}>{costSummary}</span>
            </div>
          )}
          {attentionItems.length > 0 ? (
            <div className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
              {attentionItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={jumpContracts}
                  disabled={!canJumpContracts}
                  className={`w-full py-1.5 flex items-center justify-between gap-2 text-start text-xs ${
                    canJumpContracts ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                  }`}
                >
                  <span className={`truncate font-medium ${textPrimary}`}>{item.title}</span>
                  <span
                    className={`shrink-0 font-mono tabular-nums text-[11px] font-semibold ${
                      item.status === 'expired'
                        ? 'text-rose-500'
                        : item.status === 'in_renewal'
                        ? 'text-cyan-500'
                        : 'text-amber-500'
                    }`}
                  >
                    {item.daysRemaining === null
                      ? item.endDate
                      : item.daysRemaining < 0
                      ? isEn
                        ? `${Math.abs(item.daysRemaining)}d ago`
                        : `${Math.abs(item.daysRemaining).toLocaleString('fa-IR')} روز قبل`
                      : isEn
                      ? `${item.daysRemaining}d`
                      : `${item.daysRemaining.toLocaleString('fa-IR')} روز`}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            cnt.total > 0 && (
              <div className="text-[11px] text-emerald-500">
                {isEn ? 'No contracts currently overdue.' : 'قرارداد سررسیدگذشته‌ای وجود ندارد.'}
              </div>
            )
          )}
        </div>
      );

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            <HomeKpiHero
              gauge={{
                value: cnt.compliancePct,
                displayValue: `${cnt.compliancePct}%`,
                labelEn: 'Active',
                labelFa: 'فعال',
                color: healthColor,
              }}
              stats={[
                { key: 'total', labelEn: 'Total', labelFa: 'کل', value: cnt.total, onClick: jumpContracts },
                {
                  key: 'active',
                  labelEn: 'Active',
                  labelFa: 'فعال',
                  value: cnt.activeCount,
                  color: '#16A34A',
                  onClick: jumpContracts,
                },
                {
                  key: 'attention',
                  labelEn: 'Due / Exp',
                  labelFa: 'سررسید',
                  value: cnt.attentionCount,
                  color: cnt.attentionCount > 0 ? healthColor : '#64748B',
                  onClick: jumpContracts,
                },
              ]}
              stackedItems={statusItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpContracts}
            />
            {renderContractFooter()}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            <HomeDonutChart
              items={statusItems}
              centerValue={cnt.total}
              centerLabelEn="Contracts"
              centerLabelFa="قرارداد"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpContracts}
            />
            {(costSummary || attentionItems.length > 0) && renderContractFooter()}
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-3">
            <HomeBarChart
              items={statusItems}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No contracts registered"
              emptyLabelFa="قراردادی ثبت نشده است"
              onItemClick={jumpContracts}
            />
            {(costSummary || attentionItems.length > 0) && renderContractFooter()}
          </div>
        );
      }

      const tiles: HomeStatusTileItem[] = (cnt.items || []).map((c) => ({
        key: c.id,
        label: c.title,
        meta: c.vendorName ? `${c.vendorName} · ${c.endDate}` : c.endDate,
        color:
          c.status === 'active'
            ? '#16A34A'
            : c.status === 'in_renewal'
            ? '#0891B2'
            : c.status === 'expiring_soon'
            ? '#D97706'
            : c.status === 'expired'
            ? '#DC2626'
            : '#64748B',
        statusLabelEn: c.status.replace('_', ' ').toUpperCase(),
        statusLabelFa:
          c.status === 'active'
            ? 'فعال'
            : c.status === 'in_renewal'
            ? 'در حال تمدید'
            : c.status === 'expiring_soon'
            ? 'نزدیک سررسید'
            : c.status === 'expired'
            ? 'منقضی‌شده'
            : 'غیرفعال',
      }));

      return (
        <div className="space-y-4">
          <HomeColumnChart
            items={statusItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpContracts}
          />
          <HomeStatusMatrix
            items={tiles}
            isLightMode={isLightMode}
            isEn={isEn}
            onTileClick={jumpContracts}
          />
        </div>
      );
    }

    if (w.widgetId === 'licenses_overview') {
      const lic = res.data as LicensesOverviewWidgetData;
      const canJumpLicenses = isTabAllowed('licenses', effectivePolicy, currentUser);
      const jumpLicenses = () => {
        if (canJumpLicenses) onNavigateTab('licenses');
      };

      const statusItems: HomeChartDatum[] = [
        { key: 'active', labelEn: 'Active', labelFa: 'فعال', value: lic.activeCount, color: '#16A34A' },
        { key: 'expiring_soon', labelEn: 'Expiring ≤30d', labelFa: 'نزدیک انقضا', value: lic.expiringSoonCount, color: '#D97706' },
        { key: 'expired', labelEn: 'Expired', labelFa: 'منقضی‌شده', value: lic.expiredCount, color: '#DC2626' },
        { key: 'suspended', labelEn: 'Suspended', labelFa: 'معلق', value: lic.suspendedCount, color: '#9333EA' },
      ].filter((x) => x.value > 0 || lic.total === 0);

      const vendorItems: HomeChartDatum[] =
        lic.byVendor && lic.byVendor.length > 0
          ? lic.byVendor.slice(0, 6).map((v, i) => ({
              key: `v-${i}`,
              labelEn: v.vendor,
              labelFa: v.vendor,
              value: v.count,
              color: ['#4F46E5', '#0891B2', '#16A34A', '#D97706', '#7C3AED', '#DC2626'][i % 6],
            }))
          : statusItems;

      const healthColor =
        lic.expiredCount > 0 ? '#DC2626' : lic.expiringSoonCount > 0 || lic.suspendedCount > 0 ? '#D97706' : '#16A34A';

      const attentionItems = (lic.items || [])
        .filter((i) => i.status === 'expired' || i.status === 'expiring_soon' || i.status === 'suspended')
        .slice(0, 4);

      const costSummary = (() => {
        const activeEntries = (lic.costByCurrency || []).filter((c) => c.totalCost > 0);
        if (activeEntries.length === 0) return null;
        return activeEntries
          .slice(0, 2)
          .map((c) => `${Math.round(c.activeCost || c.totalCost).toLocaleString(isEn ? 'en-US' : 'fa-IR')} ${c.currency}`)
          .join(' · ');
      })();

      const renderLicenseFooter = () => (
        <div className={`pt-2.5 border-t space-y-1.5 ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
          {costSummary && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className={textMuted}>{isEn ? 'Active Cost:' : 'ارزش لایسنس‌های فعال:'}</span>
              <span className={`font-mono tabular-nums font-semibold truncate ${textPrimary}`}>{costSummary}</span>
            </div>
          )}
          {attentionItems.length > 0 ? (
            <div className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
              {attentionItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={jumpLicenses}
                  disabled={!canJumpLicenses}
                  className={`w-full py-1.5 flex items-center justify-between gap-2 text-start text-xs ${
                    canJumpLicenses ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                  }`}
                >
                  <span className={`truncate font-medium ${textPrimary}`}>{item.title}</span>
                  <span
                    className={`shrink-0 font-mono tabular-nums text-[11px] font-semibold ${
                      item.status === 'expired' ? 'text-rose-500' : 'text-amber-500'
                    }`}
                  >
                    {item.daysRemaining === null
                      ? item.endDate
                      : item.daysRemaining < 0
                      ? isEn
                        ? `${Math.abs(item.daysRemaining)}d ago`
                        : `${Math.abs(item.daysRemaining).toLocaleString('fa-IR')} روز قبل`
                      : isEn
                      ? `${item.daysRemaining}d`
                      : `${item.daysRemaining.toLocaleString('fa-IR')} روز`}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            lic.total > 0 && (
              <div className="text-[11px] text-emerald-500">
                {isEn ? 'All active licenses are within valid terms.' : 'تمامی لایسنس‌ها در دوره اعتبار قرار دارند.'}
              </div>
            )
          )}
        </div>
      );

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            <HomeKpiHero
              gauge={{
                value: lic.compliancePct,
                displayValue: `${lic.compliancePct}%`,
                labelEn: 'Valid',
                labelFa: 'معتبر',
                color: healthColor,
              }}
              stats={[
                { key: 'total', labelEn: 'Total', labelFa: 'کل', value: lic.total, onClick: jumpLicenses },
                {
                  key: 'active',
                  labelEn: 'Active',
                  labelFa: 'فعال',
                  value: lic.activeCount,
                  color: '#16A34A',
                  onClick: jumpLicenses,
                },
                {
                  key: 'attention',
                  labelEn: 'Expiring',
                  labelFa: 'هشدار',
                  value: lic.attentionCount,
                  color: lic.attentionCount > 0 ? healthColor : '#64748B',
                  onClick: jumpLicenses,
                },
              ]}
              stackedItems={statusItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpLicenses}
            />
            {renderLicenseFooter()}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            <HomeDonutChart
              items={statusItems}
              centerValue={lic.total}
              centerLabelEn="Licenses"
              centerLabelFa="لایسنس"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpLicenses}
            />
            {(costSummary || attentionItems.length > 0) && renderLicenseFooter()}
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-3">
            <HomeBarChart
              items={vendorItems}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No licenses registered"
              emptyLabelFa="لایسنسی ثبت نشده است"
              onItemClick={jumpLicenses}
            />
            {(costSummary || attentionItems.length > 0) && renderLicenseFooter()}
          </div>
        );
      }

      const tiles: HomeStatusTileItem[] = (lic.items || []).map((item) => ({
        key: item.id,
        label: item.title,
        meta: item.vendor ? `${item.vendor} · ${item.endDate}` : item.endDate,
        color:
          item.status === 'active'
            ? '#16A34A'
            : item.status === 'expiring_soon'
            ? '#D97706'
            : item.status === 'expired'
            ? '#DC2626'
            : item.status === 'suspended'
            ? '#9333EA'
            : '#64748B',
        statusLabelEn: item.status.replace('_', ' ').toUpperCase(),
        statusLabelFa:
          item.status === 'active'
            ? 'فعال'
            : item.status === 'expiring_soon'
            ? 'نزدیک انقضا'
            : item.status === 'expired'
            ? 'منقضی'
            : item.status === 'suspended'
            ? 'معلق'
            : 'تمدیدشده',
      }));

      return (
        <div className="space-y-4">
          <HomeColumnChart
            items={statusItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpLicenses}
          />
          <HomeStatusMatrix
            items={tiles}
            isLightMode={isLightMode}
            isEn={isEn}
            onTileClick={jumpLicenses}
          />
        </div>
      );
    }

    if (w.widgetId === 'ad_locked_users') {
      const ad = res.data as AdLockedUsersWidgetData;
      const healthyCount = Math.max(0, ad.enabledUsers - ad.enabledLockedCount - ad.imminentRiskCount);
      const canJumpInvestigator = Boolean(onInvestigateAdUser);
      const canJumpAudit = isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);
      const jumpAd = () => {
        if (ad.users[0] && onInvestigateAdUser) {
          onInvestigateAdUser(ad.users[0].samAccountName);
        } else if (canJumpAudit) {
          onNavigateTab('helpdesk-ad-audit');
        }
      };

      const donutItems: HomeChartDatum[] = [
        { key: 'locked', labelEn: 'Locked', labelFa: 'قفل‌شده', value: ad.lockedCount, color: '#DC2626' },
        {
          key: 'imminent',
          labelEn: 'At Risk',
          labelFa: 'آستانه قفل',
          value: ad.imminentRiskCount,
          color: '#D97706',
        },
        { key: 'healthy', labelEn: 'Healthy', labelFa: 'سالم', value: healthyCount, color: '#16A34A' },
      ];

      const barItems: HomeChartDatum[] = [
        {
          key: 'locked',
          labelEn: 'Locked Accounts',
          labelFa: 'اکانت‌های قفل‌شده',
          value: ad.lockedCount,
          color: '#DC2626',
        },
        {
          key: 'imminent',
          labelEn: 'Imminent Risk',
          labelFa: 'در آستانه قفل',
          value: ad.imminentRiskCount,
          color: '#D97706',
        },
        ...ad.byDepartment.slice(0, 4).map((dept, i) => ({
          key: `dept-${i}`,
          labelEn: dept.department,
          labelFa: dept.department === 'Unassigned' ? 'بدون دپارتمان' : dept.department,
          value: dept.lockedCount,
          color: '#4F46E5',
        })),
      ];

      const safePct =
        ad.enabledUsers > 0
          ? Math.max(0, Math.round(((ad.enabledUsers - ad.enabledLockedCount) / ad.enabledUsers) * 100))
          : 100;

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            <HomeKpiHero
              gauge={{
                value: safePct,
                displayValue:
                  ad.lockedCount === 0
                    ? isEn
                      ? 'OK'
                      : 'سالم'
                    : String(ad.lockedCount),
                labelEn: ad.lockedCount === 0 ? 'All Clear' : 'Locked',
                labelFa: ad.lockedCount === 0 ? 'بدون قفل' : 'قفل‌شده',
                color:
                  ad.lockedCount > 0
                    ? '#DC2626'
                    : ad.imminentRiskCount > 0
                    ? '#D97706'
                    : '#16A34A',
              }}
              stats={[
                {
                  key: 'locked',
                  labelEn: 'Locked Now',
                  labelFa: 'قفل فعلی',
                  value: ad.lockedCount,
                  color: ad.lockedCount > 0 ? '#DC2626' : '#16A34A',
                  onClick: canJumpInvestigator || canJumpAudit ? jumpAd : undefined,
                },
                {
                  key: 'imminent',
                  labelEn: 'At Risk',
                  labelFa: 'آستانه قفل',
                  value: ad.imminentRiskCount,
                  color: ad.imminentRiskCount > 0 ? '#D97706' : '#64748B',
                  onClick: canJumpAudit ? () => onNavigateTab('helpdesk-ad-audit') : undefined,
                },
                {
                  key: 'enabled',
                  labelEn: 'Enabled',
                  labelFa: 'کاربران فعال',
                  value: ad.enabledUsers,
                },
              ]}
              stackedItems={donutItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={canJumpInvestigator || canJumpAudit ? jumpAd : undefined}
            />
            {ad.lockedCount > 0 && (canJumpInvestigator || canJumpAudit) && (
              <button
                type="button"
                onClick={jumpAd}
                className="text-[11px] font-semibold text-rose-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isEn ? 'Trace Lockouts (Event 4740)' : 'ردیابی منشأ قفل (Event 4740)'}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={donutItems}
            centerValue={ad.lockedCount}
            centerLabelEn="Locked"
            centerLabelFa="کاربر قفل"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpAd}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={barItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpAd}
          />
        );
      }

      return (
        <HomeColumnChart
          items={barItems}
          isLightMode={isLightMode}
          isEn={isEn}
          onItemClick={jumpAd}
        />
      );
    }

    if (w.widgetId === 'ad_password_expiring') {
      const exp = res.data as AdPasswordExpiringWidgetData;
      const canJumpAudit = isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);
      const jumpAudit = () => {
        if (canJumpAudit) onNavigateTab('helpdesk-ad-audit');
      };
      const show3DaysOnly = Boolean(expiring3DaysOnlyByInstance[w.instanceId]);
      const toggle3DaysOnly = () => {
        setExpiring3DaysOnlyByInstance((prev) => ({
          ...prev,
          [w.instanceId]: !prev[w.instanceId],
        }));
      };
      const users3DaysOrLess = (exp.users || []).filter((u) => u.daysRemaining <= 3);

      const cumulativeBarItems: HomeChartDatum[] = [
        { key: '3d', labelEn: '≤ 3 Days', labelFa: 'تا ۳ روز', value: exp.within3DaysCount, color: '#DC2626' },
        { key: '7d', labelEn: '≤ 7 Days', labelFa: 'تا ۷ روز', value: exp.within7DaysCount, color: '#D97706' },
        { key: '30d', labelEn: '≤ 30 Days', labelFa: 'تا ۳۰ روز', value: exp.within30DaysCount, color: '#0891B2' },
      ];

      const exclusiveItems: HomeChartDatum[] = [
        { key: '0_3', labelEn: '1–3d', labelFa: '۱–۳ روز', value: exp.bucket0To3Count, color: '#DC2626' },
        { key: '4_7', labelEn: '4–7d', labelFa: '۴–۷ روز', value: exp.bucket4To7Count, color: '#D97706' },
        { key: '8_30', labelEn: '8–30d', labelFa: '۸–۳۰ روز', value: exp.bucket8To30Count, color: '#0891B2' },
      ];

      const expiringPct =
        exp.totalEnabledUsers > 0
          ? Math.min(100, Math.round((exp.within30DaysCount / exp.totalEnabledUsers) * 100))
          : 0;

      const chartContent = (() => {
        if (w.chartMode === 'number') {
          return (
            <HomeKpiHero
              gauge={{
                value: expiringPct,
                displayValue: String(exp.within30DaysCount),
                labelEn: '≤ 30 Days',
                labelFa: 'تا ۳۰ روز',
                color:
                  exp.within3DaysCount > 0
                    ? '#DC2626'
                    : exp.within7DaysCount > 0
                    ? '#D97706'
                    : '#0891B2',
              }}
              stats={[
                {
                  key: '3d',
                  labelEn: '≤ 3 Days',
                  labelFa: 'تا ۳ روز',
                  value: exp.within3DaysCount,
                  color: '#DC2626',
                  onClick: toggle3DaysOnly,
                },
                {
                  key: '7d',
                  labelEn: '≤ 7 Days',
                  labelFa: 'تا ۷ روز',
                  value: exp.within7DaysCount,
                  color: '#D97706',
                  onClick: jumpAudit,
                },
                {
                  key: '30d',
                  labelEn: '≤ 30 Days',
                  labelFa: 'تا ۳۰ روز',
                  value: exp.within30DaysCount,
                  color: '#0891B2',
                  onClick: jumpAudit,
                },
              ]}
              stackedItems={exclusiveItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={(seg) => {
                if (seg.key === '0_3') toggle3DaysOnly();
                else jumpAudit();
              }}
            />
          );
        }

        if (w.chartMode === 'bar') {
          return (
            <HomeBarChart
              items={cumulativeBarItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={(item) => {
                if (item.key === '3d') toggle3DaysOnly();
                else jumpAudit();
              }}
            />
          );
        }

        if (w.chartMode === 'donut') {
          return (
            <HomeDonutChart
              items={exclusiveItems}
              centerValue={exp.within30DaysCount}
              centerLabelEn="≤ 30 Days"
              centerLabelFa="تا ۳۰ روز"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={(item) => {
                if (item.key === '0_3') toggle3DaysOnly();
                else jumpAudit();
              }}
            />
          );
        }

        return (
          <HomeColumnChart
            items={exclusiveItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={(item) => {
              if (item.key === '0_3') toggle3DaysOnly();
              else jumpAudit();
            }}
          />
        );
      })();

      return (
        <div className="space-y-3">
          {/* Quick Filter Toolbar: Toggle ≤ 3 Days Users */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={toggle3DaysOnly}
              aria-pressed={show3DaysOnly}
              title={
                isEn
                  ? 'Show users whose password expires in 3 days or less'
                  : 'نمایش کاربرانی که رمز عبورشان کمتر یا مساوی ۳ روز منقضی می‌شود'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                show3DaysOnly
                  ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                  : isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700'
                  : 'bg-slate-950/70 border-slate-700 text-slate-300 hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-300'
              }`}
            >
              <Filter className="w-3 h-3 shrink-0" />
              <span>{isEn ? '≤ 3 Days Users' : 'کاربران ≤ ۳ روز'}</span>
              <span
                className={`px-1.5 py-0.2 rounded font-mono tabular-nums text-[10px] ${
                  show3DaysOnly
                    ? 'bg-white/20 text-white'
                    : exp.within3DaysCount > 0
                    ? isLightMode
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-rose-500/20 text-rose-300'
                    : isLightMode
                    ? 'bg-slate-200 text-slate-600'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {exp.within3DaysCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </span>
            </button>

            <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
              {show3DaysOnly
                ? isEn
                  ? `${users3DaysOrLess.length} listed (≤ 3d)`
                  : `${users3DaysOrLess.length.toLocaleString('fa-IR')} کاربر (≤ ۳ روز)`
                : exp.maxPwdAgeDays !== null
                ? isEn
                  ? `Policy max: ${exp.maxPwdAgeDays}d`
                  : `سقف عمر رمز: ${exp.maxPwdAgeDays.toLocaleString('fa-IR')} روز`
                : ''}
            </span>
          </div>

          {show3DaysOnly ? (
            users3DaysOrLess.length === 0 ? (
              <div
                className={`rounded-lg border px-3 py-5 text-center text-xs flex flex-col items-center gap-1.5 ${
                  isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
                <span className="font-medium">
                  {isEn
                    ? 'No active users have passwords expiring in ≤ 3 days.'
                    : 'هیچ کاربر فعالی با انقضای رمز کمتر یا مساوی ۳ روز وجود ندارد.'}
                </span>
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto custom-scrollbar space-y-1.5 pe-0.5">
                {users3DaysOrLess.map((u) => {
                  const canClickUser = Boolean(onInvestigateAdUser) || canJumpAudit;
                  return (
                    <button
                      key={u.samAccountName}
                      type="button"
                      onClick={() => {
                        if (onInvestigateAdUser) onInvestigateAdUser(u.samAccountName);
                        else if (canJumpAudit) onNavigateTab('helpdesk-ad-audit');
                      }}
                      disabled={!canClickUser}
                      className={`w-full text-start rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 transition ${
                        canClickUser ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 hover:bg-rose-50/70 hover:border-rose-200'
                          : 'bg-slate-950/75 border-slate-800 hover:bg-rose-500/10 hover:border-rose-500/30'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-xs font-mono font-semibold truncate ${
                              isLightMode ? 'text-slate-900' : 'text-slate-100'
                            }`}
                          >
                            {u.samAccountName}
                          </span>
                          {u.department && (
                            <span
                              className={`text-[10px] truncate ${
                                isLightMode ? 'text-slate-500' : 'text-slate-400'
                              }`}
                            >
                              · {u.department}
                            </span>
                          )}
                        </div>
                        {u.displayName && u.displayName !== u.samAccountName && (
                          <div className={`text-[11px] truncate ${textMuted}`}>
                            {u.displayName}
                          </div>
                        )}
                      </div>

                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-bold border ${
                          u.daysRemaining <= 1
                            ? isLightMode
                              ? 'bg-rose-100 border-rose-200 text-rose-700'
                              : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                            : isLightMode
                            ? 'bg-amber-100 border-amber-200 text-amber-800'
                            : 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                        }`}
                      >
                        {isEn
                          ? `${u.daysRemaining}d left`
                          : `${u.daysRemaining.toLocaleString('fa-IR')} روز`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            chartContent
          )}
        </div>
      );
    }

    if (w.widgetId === 'ad_password_expired') {
      const ed = res.data as AdPasswordExpiredWidgetData;
      const canJumpAudit = isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);
      const jumpAudit = () => {
        if (canJumpAudit) onNavigateTab('helpdesk-ad-audit');
      };

      const reasonItems: HomeChartDatum[] = [
        {
          key: 'aged_out',
          labelEn: 'Aged Out',
          labelFa: 'پایان مهلت',
          value: ed.agedOutCount,
          color: '#DC2626',
        },
        {
          key: 'must_change',
          labelEn: 'Force Change',
          labelFa: 'تغییر اجباری',
          value: ed.mustChangeAtNextLogonCount,
          color: '#D97706',
        },
      ];

      const compliancePct =
        ed.totalEnabledUsers > 0
          ? Math.max(0, Math.round(((ed.totalEnabledUsers - ed.totalExpired) / ed.totalEnabledUsers) * 100))
          : ed.totalExpired === 0
          ? 100
          : 0;

      if (w.chartMode === 'number') {
        return (
          <HomeKpiHero
            gauge={{
              value: compliancePct,
              displayValue: `${compliancePct}%`,
              labelEn: 'Valid Pwd',
              labelFa: 'رمز معتبر',
              color: ed.totalExpired === 0 ? '#16A34A' : compliancePct >= 85 ? '#D97706' : '#DC2626',
            }}
            stats={[
              {
                key: 'expired',
                labelEn: 'Expired',
                labelFa: 'منقضی',
                value: ed.totalExpired,
                color: ed.totalExpired > 0 ? '#DC2626' : '#16A34A',
                onClick: jumpAudit,
              },
              {
                key: 'aged',
                labelEn: 'Aged Out',
                labelFa: 'گذشت مهلت',
                value: ed.agedOutCount,
                color: '#B91C1C',
                onClick: jumpAudit,
              },
              {
                key: 'force',
                labelEn: 'Force Change',
                labelFa: 'تغییر اجباری',
                value: ed.mustChangeAtNextLogonCount,
                color: '#D97706',
                onClick: jumpAudit,
              },
            ]}
            stackedItems={reasonItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onSegmentClick={jumpAudit}
          />
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={reasonItems}
            centerValue={ed.totalExpired}
            centerLabelEn="Expired"
            centerLabelFa="منقضی"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpAudit}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={[
              ...reasonItems,
              { key: 'human', labelEn: 'Human', labelFa: 'کاربری', value: ed.humanCount, color: '#4F46E5' },
              { key: 'service', labelEn: 'Service', labelFa: 'سرویسی', value: ed.serviceCount, color: '#0891B2' },
            ]}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpAudit}
          />
        );
      }

      const deptCols: HomeChartDatum[] =
        ed.byDepartment.length > 0
          ? ed.byDepartment.slice(0, 6).map((dept, i) => ({
              key: `d-${i}`,
              labelEn: dept.department,
              labelFa: dept.department === 'Unassigned' ? 'نامشخص' : dept.department,
              value: dept.expiredCount,
              color: ['#DC2626', '#D97706', '#4F46E5', '#0891B2', '#7C3AED', '#16A34A'][i % 6],
            }))
          : reasonItems;

      return (
        <HomeColumnChart
          items={deptCols}
          isLightMode={isLightMode}
          isEn={isEn}
          onItemClick={jumpAudit}
        />
      );
    }

    if (w.widgetId === 'exchange_mailboxes_over_5gb') {
      const ex = res.data as ExchangeMailboxOver5GbWidgetData;
      const canJumpUsers = isTabAllowed('helpdesk-users', effectivePolicy, currentUser);
      const canJumpInvestigator = Boolean(onInvestigateAdUser);
      const jumpMailboxUser = (username?: string) => {
        if (username && onInvestigateAdUser) {
          onInvestigateAdUser(username);
        } else if (canJumpUsers) {
          onNavigateTab('helpdesk-users');
        }
      };

      const last7Users = (ex.users || []).slice(0, 7);
      const withinQuotaCount = Math.max(0, ex.totalMailboxesScanned - ex.over5GbCount);
      const overPct =
        ex.totalMailboxesScanned > 0
          ? Math.min(100, Math.round((ex.over5GbCount / ex.totalMailboxesScanned) * 1000) / 10)
          : 0;
      const palette = ['#DC2626', '#EA580C', '#D97706', '#0891B2', '#4F46E5', '#7C3AED', '#2563EB'];

      const ratioItems: HomeChartDatum[] = [
        {
          key: 'over5',
          labelEn: '> 5 GB',
          labelFa: 'بالای ۵ گیگ',
          value: ex.over5GbCount,
          color: '#DC2626',
        },
        {
          key: 'under5',
          labelEn: '≤ 5 GB',
          labelFa: 'زیر ۵ گیگ',
          value: withinQuotaCount,
          color: '#16A34A',
        },
      ];

      const userBarItems: HomeChartDatum[] = last7Users.map((u, i) => ({
        key: `${u.samAccountName}-${i}`,
        labelEn: u.samAccountName,
        labelFa: u.samAccountName,
        value: Number(u.usedGb.toFixed(2)),
        displayValue: `${u.usedGb.toFixed(2)} GB`,
        color: palette[i % palette.length],
        subLabelEn: u.displayName !== u.samAccountName ? u.displayName : undefined,
        subLabelFa: u.displayName !== u.samAccountName ? u.displayName : undefined,
      }));

      const maxUsedGb = last7Users.reduce((acc, u) => Math.max(acc, u.usedGb), 5);

      const renderLast7UsersList = () => {
        if (last7Users.length === 0) {
          return (
            <div
              className={`rounded-lg border px-3 py-4 text-center text-xs flex flex-col items-center gap-1.5 ${
                isLightMode
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              <span className="font-medium">
                {isEn
                  ? `0 mailboxes exceed 5 GB across ${ex.totalMailboxesScanned} scanned accounts.`
                  : `هیچ کاربری با فضای ایمیل بالای ۵ گیگابایت از میان ${ex.totalMailboxesScanned.toLocaleString('fa-IR')} میل‌باکس یافت نشد.`}
              </span>
            </div>
          );
        }

        return (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className={`font-semibold ${textPrimary}`}>
                {isEn ? 'Last 7 Users (> 5 GB)' : '۷ کاربر آخر (بالای ۵ گیگابایت)'}
              </span>
              <span className={`font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${last7Users.length} of ${ex.over5GbCount}`
                  : `${last7Users.length.toLocaleString('fa-IR')} از ${ex.over5GbCount.toLocaleString('fa-IR')}`}
              </span>
            </div>

            <div className="space-y-1.5">
              {last7Users.map((u, idx) => {
                const canClick = canJumpInvestigator || canJumpUsers;
                const fillPct = Math.min(100, Math.max(8, Math.round((u.usedGb / Math.max(maxUsedGb, 1)) * 100)));
                const barColor = u.usedGb >= 25 ? '#DC2626' : u.usedGb >= 10 ? '#EA580C' : '#D97706';
                return (
                  <button
                    key={`${u.samAccountName}-${idx}`}
                    type="button"
                    onClick={() => jumpMailboxUser(u.samAccountName)}
                    disabled={!canClick}
                    className={`w-full text-start rounded-lg border px-2.5 py-1.5 transition space-y-1 ${
                      canClick ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-200 hover:bg-amber-50/70 hover:border-amber-300'
                        : 'bg-slate-950/75 border-slate-800 hover:bg-amber-500/10 hover:border-amber-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 h-5 rounded text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${
                            isLightMode
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span
                          className={`text-xs font-mono font-semibold truncate ${
                            isLightMode ? 'text-slate-900' : 'text-slate-100'
                          }`}
                        >
                          {u.samAccountName}
                        </span>
                        {u.displayName && u.displayName !== u.samAccountName && (
                          <span className={`text-[11px] truncate hidden sm:inline ${textMuted}`}>
                            · {u.displayName}
                          </span>
                        )}
                      </div>

                      <span
                        className="shrink-0 font-mono tabular-nums text-xs font-bold"
                        style={{ color: barColor }}
                      >
                        {u.usedGb.toFixed(2)} GB
                      </span>
                    </div>

                    <div
                      className={`h-1 w-full rounded-full overflow-hidden ${
                        isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                      }`}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${fillPct}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      };

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <HomeKpiHero
              gauge={{
                value: overPct,
                displayValue: String(ex.over5GbCount),
                labelEn: '> 5 GB',
                labelFa: 'بالای ۵ گیگ',
                color: ex.over5GbCount > 0 ? '#D97706' : '#16A34A',
              }}
              stats={[
                {
                  key: 'over5',
                  labelEn: 'Users > 5 GB',
                  labelFa: 'بالای ۵ گیگ',
                  value: ex.over5GbCount,
                  color: ex.over5GbCount > 0 ? '#DC2626' : '#16A34A',
                  onClick: () => jumpMailboxUser(last7Users[0]?.samAccountName),
                },
                {
                  key: 'scanned',
                  labelEn: 'Mailboxes',
                  labelFa: 'کل میل‌باکس‌ها',
                  value: ex.totalMailboxesScanned,
                },
                {
                  key: 'ratio',
                  labelEn: 'Share',
                  labelFa: 'درصد',
                  value: `${overPct}%`,
                },
              ]}
              stackedItems={ratioItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={() => jumpMailboxUser(last7Users[0]?.samAccountName)}
            />
            {renderLast7UsersList()}
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={textMuted}>
                {isEn ? 'Users > 5 GB:' : 'تعداد کاربران بالای ۵ گیگ:'}{' '}
                <strong className="font-mono tabular-nums text-rose-500">
                  {ex.over5GbCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </strong>
              </span>
              <span className={`font-mono tabular-nums text-[11px] ${textMuted}`}>
                {isEn
                  ? `${ex.totalMailboxesScanned} scanned`
                  : `${ex.totalMailboxesScanned.toLocaleString('fa-IR')} میل‌باکس`}
              </span>
            </div>
            {userBarItems.length > 0 ? (
              <HomeBarChart
                items={userBarItems}
                isLightMode={isLightMode}
                isEn={isEn}
                onItemClick={(item) => jumpMailboxUser(item.labelEn)}
              />
            ) : (
              renderLast7UsersList()
            )}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-4">
            <HomeDonutChart
              items={ratioItems}
              centerValue={ex.over5GbCount}
              centerLabelEn="> 5 GB"
              centerLabelFa="بالای ۵ گیگ"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={() => jumpMailboxUser(last7Users[0]?.samAccountName)}
            />
            {renderLast7UsersList()}
          </div>
        );
      }

      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={textMuted}>
              {isEn ? 'Total Users > 5 GB:' : 'تعداد کل بالای ۵ گیگ:'}{' '}
              <strong className="font-mono tabular-nums text-rose-500">
                {ex.over5GbCount.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </strong>
            </span>
            <span className={`font-mono tabular-nums text-[11px] ${textMuted}`}>
              {isEn ? `Exchange: ${ex.exchangeHostUsed}` : `سرور: ${ex.exchangeHostUsed}`}
            </span>
          </div>
          {userBarItems.length > 0 && (
            <HomeColumnChart
              items={userBarItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={(item) => jumpMailboxUser(item.labelEn)}
            />
          )}
          {renderLast7UsersList()}
        </div>
      );
    }

    if (w.widgetId === 'fortigate_ports') {
      const fg = res.data as FortigatePortsWidgetData;
      const canJumpFg = isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser);
      const jumpFg = () => {
        if (canJumpFg) onNavigateTab('helpdesk-fortigate-monitor');
      };
      const hasRate = fg.totalRxMbps !== null || fg.totalTxMbps !== null;
      const palette = ['#4F46E5', '#0891B2', '#16A34A', '#D97706', '#DC2626', '#7C3AED'];

      const barItems: HomeChartDatum[] = fg.interfaces.slice(0, 8).map((iface, i) => ({
        key: iface.name,
        labelEn: iface.name,
        labelFa: iface.name,
        value: hasRate
          ? Number((iface.totalMbps ?? 0).toFixed(2))
          : Math.round((iface.totalBytes / 1048576) * 10) / 10,
        color: iface.status === 'down' ? '#DC2626' : palette[i % palette.length],
      }));

      const donutItems: HomeChartDatum[] = hasRate
        ? fg.interfaces.slice(0, 6).map((iface, i) => ({
            key: iface.name,
            labelEn: iface.name,
            labelFa: iface.name,
            value: Number((iface.totalMbps ?? 0).toFixed(2)),
            color: iface.status === 'down' ? '#DC2626' : palette[i % palette.length],
          }))
        : [
            { key: 'up', labelEn: 'Links Up', labelFa: 'پورت متصل', value: fg.upCount, color: '#16A34A' },
            { key: 'down', labelEn: 'Links Down', labelFa: 'پورت قطع', value: fg.downCount, color: '#DC2626' },
          ];

      const portTiles: HomeStatusTileItem[] = fg.interfaces.map((iface) => ({
        key: iface.name,
        label: iface.name,
        meta:
          iface.totalMbps !== null
            ? `${iface.totalMbps} Mbps`
            : formatBytesCompact(iface.totalBytes),
        color: iface.status === 'up' ? '#16A34A' : '#DC2626',
        statusLabelEn: iface.status === 'up' ? 'UP' : 'DOWN',
        statusLabelFa: iface.status === 'up' ? 'متصل' : 'قطع',
      }));

      const upPct = fg.monitoredCount > 0 ? Math.round((fg.upCount / fg.monitoredCount) * 100) : 0;
      const rxVal = hasRate
        ? `${(fg.totalRxMbps ?? 0).toFixed(1)}M`
        : `${(fg.interfaces.reduce((a, b) => a + b.rxBytes, 0) / 1024 ** 3).toFixed(1)}G`;
      const txVal = hasRate
        ? `${(fg.totalTxMbps ?? 0).toFixed(1)}M`
        : `${(fg.interfaces.reduce((a, b) => a + b.txBytes, 0) / 1024 ** 3).toFixed(1)}G`;

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <HomeKpiHero
              gauge={{
                value: upPct,
                displayValue: `${fg.upCount}/${fg.monitoredCount}`,
                labelEn: 'Links Up',
                labelFa: 'پورت متصل',
                color: fg.downCount === 0 ? '#16A34A' : '#D97706',
              }}
              stats={[
                {
                  key: 'down',
                  labelEn: 'Down',
                  labelFa: 'قطع',
                  value: fg.downCount,
                  color: fg.downCount > 0 ? '#DC2626' : '#16A34A',
                  onClick: jumpFg,
                },
                {
                  key: 'rx',
                  labelEn: hasRate ? 'Rx Mbps' : 'Rx Vol',
                  labelFa: hasRate ? 'دریافت Mbps' : 'حجم دریافت',
                  value: rxVal,
                  color: '#0891B2',
                  onClick: jumpFg,
                },
                {
                  key: 'tx',
                  labelEn: hasRate ? 'Tx Mbps' : 'Tx Vol',
                  labelFa: hasRate ? 'ارسال Mbps' : 'حجم ارسال',
                  value: txVal,
                  color: '#4F46E5',
                  onClick: jumpFg,
                },
              ]}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            <HomeStatusMatrix
              items={portTiles}
              isLightMode={isLightMode}
              isEn={isEn}
              onTileClick={jumpFg}
            />
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={donutItems}
            centerValue={
              hasRate
                ? `${((fg.totalRxMbps ?? 0) + (fg.totalTxMbps ?? 0)).toFixed(1)}`
                : `${fg.upCount}/${fg.monitoredCount}`
            }
            centerLabelEn={hasRate ? 'Mbps Total' : 'Links Up'}
            centerLabelFa={hasRate ? 'مگابیت/ثانیه' : 'پورت متصل'}
            unitLabel={hasRate ? 'Mbps' : ''}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={barItems}
            unitLabel={hasRate ? ' Mbps' : ' MB'}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
        );
      }

      return (
        <div className="space-y-4">
          <HomeColumnChart
            items={barItems}
            unitLabel={hasRate ? 'M' : 'MB'}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
          <HomeStatusMatrix
            items={portTiles}
            isLightMode={isLightMode}
            isEn={isEn}
            onTileClick={jumpFg}
          />
        </div>
      );
    }

    if (w.widgetId === 'fortigate_auth_users') {
      const au = res.data as FortigateAuthUsersWidgetData;
      const canJumpFg = isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser);
      const jumpFg = () => {
        if (canJumpFg) onNavigateTab('helpdesk-fortigate-monitor');
      };
      const palette = ['#4F46E5', '#0891B2', '#16A34A', '#D97706', '#7C3AED'];

      const methodItems: HomeChartDatum[] =
        au.byMethod.length > 0
          ? au.byMethod.map((m, i) => ({
              key: m.method,
              labelEn: m.method,
              labelFa: m.method,
              value: m.count,
              color: palette[i % palette.length],
            }))
          : [
              { key: 'fw', labelEn: 'Firewall', labelFa: 'فایروال', value: au.firewallAuthCount, color: '#4F46E5' },
              { key: 'fsso', labelEn: 'FSSO', labelFa: 'FSSO', value: au.fssoCount, color: '#0891B2' },
            ];

      const groupItems: HomeChartDatum[] =
        au.byGroup.length > 0
          ? au.byGroup.slice(0, 7).map((g, i) => ({
              key: g.group,
              labelEn: g.group,
              labelFa: g.group === 'Ungrouped' ? 'بدون گروه' : g.group,
              value: g.count,
              color: palette[i % palette.length],
            }))
          : methodItems;

      if (w.chartMode === 'number') {
        return (
          <HomeKpiHero
            stats={[
              {
                key: 'total',
                labelEn: 'Authenticated',
                labelFa: 'احرازشده کل',
                value: au.totalAuthenticated,
                onClick: jumpFg,
              },
              {
                key: 'fw',
                labelEn: 'Firewall',
                labelFa: 'فایروال',
                value: au.firewallAuthCount,
                color: '#4F46E5',
                onClick: jumpFg,
              },
              {
                key: 'fsso',
                labelEn: 'FSSO',
                labelFa: 'FSSO',
                value: au.fssoCount,
                color: '#0891B2',
                onClick: jumpFg,
              },
            ]}
            stackedItems={methodItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onSegmentClick={jumpFg}
          />
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={methodItems}
            centerValue={au.totalAuthenticated}
            centerLabelEn="Users"
            centerLabelFa="کاربر"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={groupItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
        );
      }

      return (
        <HomeColumnChart
          items={groupItems}
          isLightMode={isLightMode}
          isEn={isEn}
          onItemClick={jumpFg}
        />
      );
    }

    if (w.widgetId === 'forticlient_vpn_users') {
      const vpn = res.data as ForticlientVpnUsersWidgetData;
      const canJumpFg = isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser);
      const jumpFg = () => {
        if (canJumpFg) onNavigateTab('helpdesk-fortigate-monitor');
      };

      const tunnelItems: HomeChartDatum[] = [
        { key: 'ssl', labelEn: 'SSL-VPN', labelFa: 'SSL-VPN', value: vpn.sslVpnUsers, color: '#0891B2' },
        { key: 'ipsec', labelEn: 'IPsec', labelFa: 'IPsec', value: vpn.ipsecVpnUsers, color: '#4F46E5' },
      ];

      const groupBars: HomeChartDatum[] = [
        ...tunnelItems,
        ...vpn.byGroup.slice(0, 4).map((g) => ({
          key: `g-${g.group}`,
          labelEn: g.group,
          labelFa: g.group === 'Default' ? 'پیش‌فرض' : g.group,
          value: g.count,
          color: '#16A34A',
        })),
      ];

      if (w.chartMode === 'number') {
        return (
          <HomeKpiHero
            stats={[
              { key: 'total', labelEn: 'VPN Active', labelFa: 'متصل کل', value: vpn.totalVpnUsers, onClick: jumpFg },
              {
                key: 'ssl',
                labelEn: 'SSL-VPN',
                labelFa: 'SSL-VPN',
                value: vpn.sslVpnUsers,
                color: '#0891B2',
                onClick: jumpFg,
              },
              {
                key: 'ipsec',
                labelEn: 'IPsec',
                labelFa: 'IPsec',
                value: vpn.ipsecVpnUsers,
                color: '#4F46E5',
                onClick: jumpFg,
              },
            ]}
            stackedItems={tunnelItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onSegmentClick={jumpFg}
          />
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={tunnelItems}
            centerValue={vpn.totalVpnUsers}
            centerLabelEn="VPN Active"
            centerLabelFa="کاربر VPN"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={groupBars}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
        );
      }

      return (
        <HomeColumnChart
          items={groupBars}
          isLightMode={isLightMode}
          isEn={isEn}
          onItemClick={jumpFg}
        />
      );
    }

    if (w.widgetId === 'forticlient_top_durations') {
      const td = res.data as ForticlientTopDurationsWidgetData;
      const canJumpFg = isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser);
      const jumpFg = () => {
        if (canJumpFg) onNavigateTab('helpdesk-fortigate-monitor');
      };
      const palette = ['#DC2626', '#D97706', '#4F46E5', '#0891B2', '#16A34A', '#7C3AED'];

      const durationItems: HomeChartDatum[] = td.users.map((u, i) => ({
        key: u.key,
        labelEn: u.username,
        labelFa: u.username,
        value: u.durationSec ? Math.max(1, Math.round(u.durationSec / 60)) : 0,
        displayValue: formatDurationCompact(u.durationSec, isEn),
        color: palette[i % palette.length],
      }));

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <HomeKpiHero
              stats={[
                {
                  key: 'active',
                  labelEn: 'Sessions',
                  labelFa: 'نشست فعال',
                  value: td.totalActiveVpnUsers,
                  onClick: jumpFg,
                },
                {
                  key: 'longest',
                  labelEn: 'Longest',
                  labelFa: 'بیشترین زمان',
                  value: formatDurationCompact(td.longestDurationSec, isEn),
                  color: '#DC2626',
                  onClick: jumpFg,
                },
                {
                  key: 'avg',
                  labelEn: 'Average',
                  labelFa: 'میانگین',
                  value: formatDurationCompact(td.averageDurationSec, isEn),
                  color: '#D97706',
                  onClick: jumpFg,
                },
              ]}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            {durationItems.length > 0 && (
              <div className={`pt-2 border-t ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
                <HomeBarChart
                  items={durationItems.slice(0, 3)}
                  isLightMode={isLightMode}
                  isEn={isEn}
                  onItemClick={jumpFg}
                />
              </div>
            )}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={durationItems.slice(0, 6)}
            centerValue={formatDurationCompact(td.longestDurationSec, isEn)}
            centerLabelEn="Longest"
            centerLabelFa="طولانی‌ترین"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={durationItems}
            isLightMode={isLightMode}
            isEn={isEn}
            emptyLabelEn="No active VPN sessions"
            emptyLabelFa="نشست فعال VPN وجود ندارد"
            onItemClick={jumpFg}
          />
        );
      }

      return (
        <HomeColumnChart
          items={durationItems}
          isLightMode={isLightMode}
          isEn={isEn}
          emptyLabelEn="No active VPN sessions"
          emptyLabelFa="نشست فعال VPN وجود ندارد"
          onItemClick={jumpFg}
        />
      );
    }

    if (w.widgetId === 'fortigate_top_bandwidth') {
      const bw = res.data as FortigateTopBandwidthWidgetData;
      const canJumpFg = isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser);
      const jumpFg = () => {
        if (canJumpFg) onNavigateTab('helpdesk-fortigate-monitor');
      };
      const palette = ['#4F46E5', '#0891B2', '#DC2626', '#D97706', '#16A34A', '#7C3AED'];

      const bwItems: HomeChartDatum[] = bw.users.map((u, i) => ({
        key: u.key,
        labelEn: u.username,
        labelFa: u.username,
        value: Math.round((u.totalBytes / 1048576) * 10) / 10,
        displayValue: formatBytesCompact(u.totalBytes),
        color: palette[i % palette.length],
      }));

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-4">
            <HomeKpiHero
              stats={[
                {
                  key: 'vol',
                  labelEn: `Top ${bw.topLimit}`,
                  labelFa: `حجم ${bw.topLimit} برتر`,
                  value: formatBytesCompact(bw.totalTopBytes),
                  color: '#4F46E5',
                  onClick: jumpFg,
                },
                {
                  key: 'rate',
                  labelEn: 'Live Rate',
                  labelFa: 'نرخ لحظه‌ای',
                  value: bw.totalTopMbps !== null ? `${bw.totalTopMbps}M` : '—',
                  color: '#0891B2',
                  onClick: jumpFg,
                },
                {
                  key: 'tracked',
                  labelEn: 'Tracked',
                  labelFa: 'کاربران',
                  value: bw.totalTrackedUsers,
                  onClick: jumpFg,
                },
              ]}
              isLightMode={isLightMode}
              isEn={isEn}
            />
            {bwItems.length > 0 && (
              <div className={`pt-2 border-t ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
                <HomeBarChart
                  items={bwItems.slice(0, 3)}
                  isLightMode={isLightMode}
                  isEn={isEn}
                  onItemClick={jumpFg}
                />
              </div>
            )}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <HomeDonutChart
            items={bwItems.slice(0, 6)}
            centerValue={formatBytesCompact(bw.totalTopBytes)}
            centerLabelEn="Top Traffic"
            centerLabelFa="مجموع ترافیک"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={jumpFg}
          />
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <HomeBarChart
            items={bwItems}
            isLightMode={isLightMode}
            isEn={isEn}
            emptyLabelEn="No active user traffic recorded"
            emptyLabelFa="ترافیک فعالی ثبت نشده است"
            onItemClick={jumpFg}
          />
        );
      }

      return (
        <HomeColumnChart
          items={bwItems}
          isLightMode={isLightMode}
          isEn={isEn}
          emptyLabelEn="No active user traffic recorded"
          emptyLabelFa="ترافیک فعالی ثبت نشده است"
          onItemClick={jumpFg}
        />
      );
    }

    if (w.widgetId === 'imagicle_total_calls') {
      const im = res.data as ImagicleTotalCallsWidgetData;
      const canJumpImagicle = isTabAllowed('voip-imagicle', effectivePolicy, currentUser);
      const jumpImagicle = () => {
        if (canJumpImagicle) onNavigateTab('voip-imagicle');
      };

      const mixItems: HomeChartDatum[] = [
        {
          key: 'internal',
          labelEn: 'Internal',
          labelFa: 'داخلی سازمان',
          value: im.internalCalls,
          color: '#0EA5E9',
        },
        {
          key: 'ext_out',
          labelEn: 'External Out',
          labelFa: 'خروجی بیرون',
          value: im.externalOutboundCalls,
          color: '#7C3AED',
        },
        {
          key: 'ext_in',
          labelEn: 'External In',
          labelFa: 'ورودی بیرون',
          value: im.externalInboundCalls,
          color: '#16A34A',
        },
      ].filter((x) => x.value > 0 || im.totalCalls === 0);

      const barItems: HomeChartDatum[] = [
        {
          key: 'answered',
          labelEn: 'Answered',
          labelFa: 'پاسخ‌داده‌شده',
          value: im.answeredCalls,
          color: '#16A34A',
          subLabelEn: `${im.answerRatePct}%`,
          subLabelFa: `${im.answerRatePct}%`,
        },
        {
          key: 'missed',
          labelEn: 'Missed',
          labelFa: 'بی‌پاسخ',
          value: im.missedCalls,
          color: '#E11D48',
          subLabelEn: `${im.missedRatePct}%`,
          subLabelFa: `${im.missedRatePct}%`,
        },
        {
          key: 'internal',
          labelEn: 'Internal',
          labelFa: 'داخلی سازمان',
          value: im.internalCalls,
          color: '#0EA5E9',
        },
        {
          key: 'ext_out',
          labelEn: 'External Out',
          labelFa: 'خروجی بیرون',
          value: im.externalOutboundCalls,
          color: '#7C3AED',
        },
        {
          key: 'ext_in',
          labelEn: 'External In',
          labelFa: 'ورودی بیرون',
          value: im.externalInboundCalls,
          color: '#0D9488',
        },
      ];

      const scopeBadge = (
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
              im.scope === 'department'
                ? isLightMode
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                : isLightMode
                ? 'bg-slate-100 border-slate-200 text-slate-700'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <Building2 className="w-3 h-3 shrink-0" />
            <span>
              {im.scope === 'department' && im.department
                ? im.department
                : isEn
                ? 'Whole Organization'
                : 'کل سازمان'}
            </span>
          </span>
          <span className={`font-mono tabular-nums ${textMuted}`}>
            {formatImagicleRangeLabel(im.range, isEn)} · {formatDurationCompact(im.totalDurationSec, isEn)}
          </span>
        </div>
      );

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            {scopeBadge}
            <HomeKpiHero
              gauge={{
                value: im.totalCalls > 0 ? Math.round(im.answerRatePct) : 0,
                displayValue: im.totalCalls.toLocaleString(),
                labelEn: 'Total Calls',
                labelFa: 'کل تماس‌ها',
                color: im.missedRatePct >= 25 ? '#E11D48' : '#0EA5E9',
              }}
              stats={[
                {
                  key: 'answered',
                  labelEn: 'Answered',
                  labelFa: 'پاسخ‌داده‌شده',
                  value: im.answeredCalls,
                  color: '#16A34A',
                  onClick: jumpImagicle,
                },
                {
                  key: 'missed',
                  labelEn: 'Missed',
                  labelFa: 'بی‌پاسخ',
                  value: im.missedCalls,
                  color: im.missedCalls > 0 ? '#E11D48' : '#64748B',
                  onClick: jumpImagicle,
                },
                {
                  key: 'members',
                  labelEn: 'Users',
                  labelFa: 'کاربران',
                  value: im.userCount,
                  color: '#6366F1',
                  onClick: jumpImagicle,
                },
              ]}
              stackedItems={mixItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpImagicle}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums pt-1 border-t border-slate-200/60 dark:border-slate-800/80">
              <span className="text-sky-500">
                {isEn ? 'Int' : 'داخلی'}: <strong>{im.internalCalls.toLocaleString()}</strong>
              </span>
              <span className="text-violet-500">
                {isEn ? 'Ext Out' : 'خروجی'}: <strong>{im.externalOutboundCalls.toLocaleString()}</strong>
              </span>
              <span className="text-emerald-500">
                {isEn ? 'Ext In' : 'ورودی'}: <strong>{im.externalInboundCalls.toLocaleString()}</strong>
              </span>
              <span className={textMuted}>
                {isEn ? 'Ans' : 'پاسخ'}: <strong>{im.answerRatePct}%</strong>
              </span>
            </div>
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            {scopeBadge}
            <HomeDonutChart
              items={mixItems}
              centerValue={im.totalCalls}
              centerLabelEn="Calls"
              centerLabelFa="تماس"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpImagicle}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
              <span className="text-emerald-500">
                {isEn ? 'Answered' : 'پاسخ'}: <strong>{im.answeredCalls.toLocaleString()}</strong> ({im.answerRatePct}%)
              </span>
              <span className="text-rose-500">
                {isEn ? 'Missed' : 'بی‌پاسخ'}: <strong>{im.missedCalls.toLocaleString()}</strong> ({im.missedRatePct}%)
              </span>
            </div>
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-3">
            {scopeBadge}
            <HomeBarChart
              items={barItems}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No calls recorded in this window"
              emptyLabelFa="تماسی در این بازه ثبت نشده است"
              onItemClick={jumpImagicle}
            />
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          {scopeBadge}
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-[11px]">
              <tbody className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
                <tr>
                  <td className={`py-1.5 ${textMuted}`}>{isEn ? 'Total Calls' : 'کل تماس‌ها'}</td>
                  <td className={`py-1.5 text-end font-mono tabular-nums font-bold ${textPrimary}`}>
                    {im.totalCalls.toLocaleString()}
                  </td>
                </tr>
                <tr>
                  <td className={`py-1.5 ${textMuted}`}>{isEn ? 'Answered (Rate)' : 'پاسخ‌داده‌شده (نرخ)'}</td>
                  <td className="py-1.5 text-end font-mono tabular-nums font-semibold text-emerald-500">
                    {im.answeredCalls.toLocaleString()} ({im.answerRatePct}%)
                  </td>
                </tr>
                <tr>
                  <td className={`py-1.5 ${textMuted}`}>{isEn ? 'Missed (Rate)' : 'بی‌پاسخ (نرخ)'}</td>
                  <td className="py-1.5 text-end font-mono tabular-nums font-semibold text-rose-500">
                    {im.missedCalls.toLocaleString()} ({im.missedRatePct}%)
                  </td>
                </tr>
                <tr>
                  <td className={`py-1.5 ${textMuted}`}>{isEn ? 'Internal Calls' : 'تماس داخلی سازمان'}</td>
                  <td className="py-1.5 text-end font-mono tabular-nums text-sky-500 font-semibold">
                    {im.internalCalls.toLocaleString()}
                  </td>
                </tr>
                <tr>
                  <td className={`py-1.5 ${textMuted}`}>{isEn ? 'External Out / In' : 'خروجی / ورودی بیرون'}</td>
                  <td className="py-1.5 text-end font-mono tabular-nums">
                    <span className="text-violet-500 font-semibold">{im.externalOutboundCalls.toLocaleString()}</span>
                    <span className={textMuted}> / </span>
                    <span className="text-emerald-500 font-semibold">{im.externalInboundCalls.toLocaleString()}</span>
                  </td>
                </tr>
                <tr>
                  <td className={`py-1.5 ${textMuted}`}>{isEn ? 'Talk Duration / Avg' : 'مدت مکالمه / میانگین'}</td>
                  <td className={`py-1.5 text-end font-mono tabular-nums ${textPrimary}`}>
                    {formatDurationCompact(im.totalDurationSec, isEn)} · {formatDurationCompact(im.avgDurationSec, isEn)}
                  </td>
                </tr>
                <tr>
                  <td className={`py-1.5 ${textMuted}`}>{isEn ? 'Users / Extensions' : 'تعداد کاربران / داخلی'}</td>
                  <td className={`py-1.5 text-end font-mono tabular-nums ${textPrimary}`}>
                    {im.userCount.toLocaleString()}
                  </td>
                </tr>
                {im.topUserName && (
                  <tr>
                    <td className={`py-1.5 ${textMuted}`}>{isEn ? 'Top Active User' : 'فعال‌ترین کاربر'}</td>
                    <td className={`py-1.5 text-end font-semibold ${textPrimary}`}>{im.topUserName}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (w.widgetId === 'imagicle_user_leaderboard') {
      const im = res.data as ImagicleUserLeaderboardWidgetData;
      const canJumpImagicle = isTabAllowed('voip-imagicle', effectivePolicy, currentUser);
      const jumpImagicle = () => {
        if (canJumpImagicle) onNavigateTab('voip-imagicle');
      };

      const rows = Array.isArray(im.rows) ? im.rows : [];
      const resolvedTabsInfo = resolveImagicleTabsList(im.leaderboardTabs, im.leaderboardTab);
      const activeTabs = resolvedTabsInfo.tabs;
      const tab = resolvedTabsInfo.primary;

      const getTabColor = (t: HomeImagicleLeaderboardTab): string =>
        t === 'total'
          ? '#0284C7'
          : t === 'missed'
          ? '#E11D48'
          : t === 'internal'
          ? '#0EA5E9'
          : t === 'external'
          ? '#7C3AED'
          : t === 'self'
          ? '#F59E0B'
          : '#16A34A';

      const tabColor = getTabColor(tab);
      const showTotalCalls = im.showTotalCalls !== false;
      const showDedicatedTotalCol = showTotalCalls && !activeTabs.includes('total');

      const getMetricValue = (
        r: (typeof rows)[number],
        targetTab: HomeImagicleLeaderboardTab
      ): number => {
        if (targetTab === 'total') return r.totalCalls;
        if (targetTab === 'internal') return r.internalOutboundCalls;
        if (targetTab === 'external') return r.externalOutboundCalls;
        if (targetTab === 'self') return r.selfCalls ?? 0;
        if (targetTab === 'missed') return r.missedRatePct;
        return r.inboundCalls;
      };

      const formatMetricValue = (
        r: (typeof rows)[number],
        targetTab: HomeImagicleLeaderboardTab
      ): string => {
        if (targetTab === 'missed') {
          return `${r.missedRatePct}%`;
        }
        return getMetricValue(r, targetTab).toLocaleString();
      };

      const formatMetricHint = (
        r: (typeof rows)[number],
        targetTab: HomeImagicleLeaderboardTab
      ): string => {
        if (targetTab === 'total') {
          const outSum = (r.internalOutboundCalls || 0) + (r.externalOutboundCalls || 0);
          return isEn
            ? `${r.inboundCalls} in · ${outSum} out`
            : `${r.inboundCalls} ورودی · ${outSum} خروجی`;
        }
        if (targetTab === 'missed') {
          return `${r.missedInboundCalls}/${r.inboundCalls}`;
        }
        if (targetTab === 'callees') {
          return isEn
            ? `${r.answeredInboundCalls} ans · ${r.missedInboundCalls} miss`
            : `${r.answeredInboundCalls} پاسخ · ${r.missedInboundCalls} بی‌پاسخ`;
        }
        if (targetTab === 'self') {
          return r.selfDurationSec
            ? formatDurationCompact(r.selfDurationSec, isEn)
            : isEn
            ? `${r.totalCalls} total`
            : `کل: ${r.totalCalls}`;
        }
        return isEn ? `${r.totalCalls} total` : `کل: ${r.totalCalls}`;
      };

      const getPrimaryValue = (r: (typeof rows)[number]): number => getMetricValue(r, tab);
      const formatPrimaryValue = (r: (typeof rows)[number]): string => formatMetricValue(r, tab);

      const getRowFilteredCalls = (r: (typeof rows)[number]): number =>
        computeFilteredImagicleUserCalls(r, activeTabs);

      const summaryTotals = im.matchedSummary ?? rows.reduce(
        (acc, r) => {
          acc.totalCalls += r.totalCalls || 0;
          acc.filteredCalls += getRowFilteredCalls(r);
          acc.inboundCalls += r.inboundCalls || 0;
          acc.answeredInboundCalls += r.answeredInboundCalls || 0;
          acc.missedInboundCalls += r.missedInboundCalls || 0;
          acc.internalOutboundCalls += r.internalOutboundCalls || 0;
          acc.externalOutboundCalls += r.externalOutboundCalls || 0;
          acc.selfCalls += r.selfCalls || 0;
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

      const formatMultiSummaryLine = (r: (typeof rows)[number]): string => {
        const parts = activeTabs.map(
          (t) => `${formatImagicleLeaderboardTabShortLabel(t, isEn)}: ${formatMetricValue(r, t)}`
        );
        if (showDedicatedTotalCol) {
          parts.push(
            isEn
              ? `Calls: ${getRowFilteredCalls(r).toLocaleString()}`
              : `تعداد تماس: ${getRowFilteredCalls(r).toLocaleString()}`
          );
        }
        if (im.showDuration) {
          parts.push(formatDurationCompact(r.totalDurationSec, isEn));
        }
        return parts.join(' · ');
      };

      const maxVal = rows.reduce((acc, r) => Math.max(acc, getPrimaryValue(r)), 0) || 1;
      const palette = [
        '#4F46E5',
        '#0EA5E9',
        '#10B981',
        '#F59E0B',
        '#EC4899',
        '#8B5CF6',
        '#14B8A6',
        '#F97316',
      ];

      const headerMetaBar = (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
                  im.scope === 'department'
                    ? isLightMode
                      ? 'bg-sky-50 border-sky-200 text-sky-700'
                      : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                    : isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <Building2 className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[140px]">
                  {im.scope === 'department' && im.department
                    ? im.department
                    : isEn
                    ? 'Whole Org'
                    : 'کل سازمان'}
                </span>
              </span>
              {Array.isArray(im.selectedUsers) && im.selectedUsers.length > 0 && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-medium ${
                    isLightMode
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  }`}
                >
                  <Users className="w-3 h-3 shrink-0" />
                  {isEn
                    ? `${im.selectedUsers.length} selected`
                    : `${im.selectedUsers.length} کاربر انتخابی`}
                </span>
              )}
              {activeTabs.map((tb) => {
                const isSortTab = tb === tab;
                const badgeCls =
                  tb === 'total'
                    ? isLightMode
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                      : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                    : tb === 'missed'
                    ? isLightMode
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    : tb === 'internal'
                    ? isLightMode
                      ? 'bg-cyan-50 border-cyan-200 text-cyan-700'
                      : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                    : tb === 'external'
                    ? isLightMode
                      ? 'bg-violet-50 border-violet-200 text-violet-700'
                      : 'bg-violet-500/15 border-violet-500/30 text-violet-300'
                    : tb === 'self'
                    ? isLightMode
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    : isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300';
                if (activeTabs.length > 1) {
                  return (
                    <button
                      key={tb}
                      type="button"
                      onClick={() =>
                        handleUpdateWidget(w.instanceId, { imagicleLeaderboardTab: tb }, true)
                      }
                      title={
                        isEn ? 'Sort leaderboard by this metric' : 'مرتب‌سازی بر اساس این معیار'
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-medium cursor-pointer transition ${badgeCls} ${
                        isSortTab ? 'ring-1 ring-indigo-500/70' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      {isSortTab && <ArrowDown className="w-2.5 h-2.5 shrink-0" />}
                      <span>{formatImagicleLeaderboardTabShortLabel(tb, isEn)}</span>
                    </button>
                  );
                }
                return (
                  <span
                    key={tb}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-medium ${badgeCls}`}
                  >
                    {formatImagicleLeaderboardTabLabel(tb, isEn)}
                  </span>
                );
              })}
            </div>
            <div className={`flex flex-wrap items-center gap-2 font-mono tabular-nums ${textMuted}`}>
              {im.showUserCount && (
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3 shrink-0" />
                  {isEn
                    ? `${rows.length} / ${im.totalMatchingUsers}`
                    : `${rows.length} از ${im.totalMatchingUsers} کاربر`}
                </span>
              )}
              {(activeTabs.includes('missed') ||
                (activeTabs.includes('callees') && im.minInbound > 0)) &&
                im.minInbound > 0 && (
                  <span>
                    {isEn ? `Min In ≥${im.minInbound}` : `حداقل ورودی ≥${im.minInbound}`}
                  </span>
                )}
            </div>
          </div>

          {showTotalCalls && rows.length > 0 && (
            <div
              className={`flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] ${
                isLightMode
                  ? 'bg-slate-50/90 border-slate-200 text-slate-700'
                  : 'bg-slate-900/70 border-slate-800 text-slate-200'
              }`}
            >
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold font-mono tabular-nums ${
                  isLightMode
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                }`}
              >
                <PhoneCall className="w-3 h-3 shrink-0" />
                <span>
                  {isEn ? 'Filtered Calls:' : 'جمع تماس‌های فیلترشده:'}{' '}
                  {summaryTotals.filteredCalls.toLocaleString()}
                </span>
                {summaryTotals.totalCalls !== summaryTotals.filteredCalls && (
                  <span className="opacity-75 font-normal">
                    ({isEn ? 'All:' : 'کل:'} {summaryTotals.totalCalls.toLocaleString()})
                  </span>
                )}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono tabular-nums ${
                  isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                }`}
              >
                {isEn ? 'To Specialists:' : 'تماس به کارشناسان:'}{' '}
                <strong>{summaryTotals.inboundCalls.toLocaleString()}</strong>
                <span className="opacity-80">
                  ({summaryTotals.answeredInboundCalls.toLocaleString()}{' '}
                  {isEn ? 'ans' : 'پاسخ'} / {summaryTotals.missedInboundCalls.toLocaleString()}{' '}
                  {isEn ? 'miss' : 'بی‌پاسخ'})
                </span>
              </span>
              {activeTabs.includes('internal') && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono tabular-nums ${
                    isLightMode
                      ? 'bg-cyan-50 border-cyan-200 text-cyan-700'
                      : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                  }`}
                >
                  {isEn ? 'Internal Out:' : 'داخلی:'}{' '}
                  <strong>{summaryTotals.internalOutboundCalls.toLocaleString()}</strong>
                </span>
              )}
              {activeTabs.includes('external') && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono tabular-nums ${
                    isLightMode
                      ? 'bg-violet-50 border-violet-200 text-violet-700'
                      : 'bg-violet-500/10 border-violet-500/30 text-violet-300'
                  }`}
                >
                  {isEn ? 'External Out:' : 'بیرون سازمان:'}{' '}
                  <strong>{summaryTotals.externalOutboundCalls.toLocaleString()}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      );

      const chartItems: HomeChartDatum[] = rows.slice(0, 12).map((r, idx) => ({
        key: r.key,
        labelEn: r.primaryExtension ? `${r.displayName} (${r.primaryExtension})` : r.displayName,
        labelFa: r.primaryExtension ? `${r.displayName} (${r.primaryExtension})` : r.displayName,
        value: getPrimaryValue(r),
        color:
          tab === 'missed'
            ? r.missedRatePct >= 40
              ? '#E11D48'
              : '#F59E0B'
            : palette[idx % palette.length],
        subLabelEn:
          activeTabs.length > 1
            ? formatMultiSummaryLine(r)
            : tab === 'missed'
            ? `${r.missedRatePct}% (${r.missedInboundCalls}/${r.inboundCalls})${
                showDedicatedTotalCol ? ` · Calls: ${getRowFilteredCalls(r).toLocaleString()}` : ''
              }`
            : im.showDuration
            ? `${formatPrimaryValue(r)}${
                showDedicatedTotalCol ? ` · Calls: ${getRowFilteredCalls(r).toLocaleString()}` : ''
              } · ${formatDurationCompact(r.totalDurationSec, isEn)}`
            : `${formatPrimaryValue(r)}${
                showDedicatedTotalCol ? ` · Calls: ${getRowFilteredCalls(r).toLocaleString()}` : ''
              }`,
        subLabelFa:
          activeTabs.length > 1
            ? formatMultiSummaryLine(r)
            : tab === 'missed'
            ? `${r.missedRatePct}% (${r.missedInboundCalls}/${r.inboundCalls})${
                showDedicatedTotalCol ? ` · تعداد تماس: ${getRowFilteredCalls(r).toLocaleString()}` : ''
              }`
            : im.showDuration
            ? `${formatPrimaryValue(r)}${
                showDedicatedTotalCol
                  ? ` · تعداد تماس: ${getRowFilteredCalls(r).toLocaleString()}`
                  : ''
              } · ${formatDurationCompact(r.totalDurationSec, isEn)}`
            : `${formatPrimaryValue(r)}${
                showDedicatedTotalCol
                  ? ` · تعداد تماس: ${getRowFilteredCalls(r).toLocaleString()}`
                  : ''
              }`,
      }));

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-2.5">
            {headerMetaBar}
            <HomeBarChart
              items={chartItems}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No users matched these filters"
              emptyLabelFa="کاربری با این فیلترها یافت نشد"
              onItemClick={jumpImagicle}
            />
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        const donutTotal = rows.reduce((acc, r) => acc + getPrimaryValue(r), 0);
        return (
          <div className="space-y-2.5">
            {headerMetaBar}
            <HomeDonutChart
              items={chartItems.slice(0, 8)}
              centerValue={
                tab === 'missed'
                  ? `${rows.length > 0 ? Math.round(donutTotal / rows.length) : 0}%`
                  : donutTotal
              }
              centerLabelEn={tab === 'missed' ? 'Avg Miss' : 'Top Sum'}
              centerLabelFa={tab === 'missed' ? 'میانگین بی‌پاسخ' : 'مجموع برترها'}
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpImagicle}
            />
          </div>
        );
      }

      if (w.chartMode === 'number') {
        const leader = rows[0];
        const sumCalls = rows.reduce((acc, r) => acc + r.totalCalls, 0);
        const multiMetricStats =
          activeTabs.length > 1
            ? activeTabs.map((tb) => {
                const aggVal =
                  tb === 'missed'
                    ? rows.length > 0
                      ? Math.round(
                          (rows.reduce((a, r) => a + r.missedRatePct, 0) / rows.length) * 10
                        ) / 10
                      : 0
                    : rows.reduce((a, r) => a + getMetricValue(r, tb), 0);
                return {
                  key: `metric-${tb}`,
                  labelEn:
                    tb === 'missed'
                      ? 'Avg Miss %'
                      : formatImagicleLeaderboardTabShortLabel(tb, true),
                  labelFa:
                    tb === 'missed'
                      ? 'میانگین بی‌پاسخ'
                      : formatImagicleLeaderboardTabShortLabel(tb, false),
                  value: aggVal,
                  color: getTabColor(tb),
                  onClick: jumpImagicle,
                };
              })
            : [];
        return (
          <div className="space-y-2.5">
            {headerMetaBar}
            <HomeKpiHero
              gauge={{
                value: leader ? (tab === 'missed' ? Math.round(leader.missedRatePct) : 100) : 0,
                displayValue: leader ? formatPrimaryValue(leader) : '0',
                labelEn: leader ? leader.displayName : 'No Data',
                labelFa: leader ? leader.displayName : 'بدون داده',
                color: tabColor,
              }}
              stats={[
                ...(showTotalCalls
                  ? [
                      {
                        key: 'filtered_total',
                        labelEn: 'Filtered Calls',
                        labelFa: 'تماس‌های فیلترشده',
                        value: summaryTotals.filteredCalls,
                        color: '#0284C7',
                        onClick: jumpImagicle,
                      },
                    ]
                  : []),
                ...(im.showUserCount
                  ? [
                      {
                        key: 'matched',
                        labelEn: 'Matched',
                        labelFa: 'کاربران واجدشرایط',
                        value: im.totalMatchingUsers,
                        color: '#6366F1',
                        onClick: jumpImagicle,
                      },
                    ]
                  : []),
                ...(activeTabs.length > 1
                  ? multiMetricStats
                  : [
                      {
                        key: 'top_sum',
                        labelEn: 'Top Calls',
                        labelFa: 'تماس نفرات برتر',
                        value: sumCalls,
                        color: '#0EA5E9',
                        onClick: jumpImagicle,
                      },
                    ]),
              ]}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpImagicle}
            />
            {rows.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-slate-200/60 dark:border-slate-800/80">
                {rows.slice(0, 5).map((r, idx) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={jumpImagicle}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[11px] transition cursor-pointer ${
                      isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className={`font-mono text-[10px] w-4 text-center font-bold ${textMuted}`}>
                        #{idx + 1}
                      </span>
                      <span className={`font-medium truncate ${textPrimary}`}>{r.displayName}</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold shrink-0 text-end">
                      {activeTabs.length > 1 ? (
                        <span className="inline-flex items-center gap-2">
                          {activeTabs.map((tb) => (
                            <span key={tb} style={{ color: getTabColor(tb) }}>
                              {formatMetricValue(r, tb)}
                            </span>
                          ))}
                          {showDedicatedTotalCol && (
                            <span className="text-sky-500">
                              ({isEn ? 'Calls' : 'تماس'}: {getRowFilteredCalls(r).toLocaleString()})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span style={{ color: tabColor }}>
                          {formatPrimaryValue(r)}
                          {showDedicatedTotalCol && (
                            <span className={`ms-1.5 text-[10px] font-normal ${textMuted}`}>
                              ({isEn ? 'Calls' : 'تماس'}: {getRowFilteredCalls(r).toLocaleString()})
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      }

      // Default: 'table' mode — supports single OR multi-selected metric columns + Filtered Call Count per specialist
      return (
        <div className="space-y-2.5">
          {headerMetaBar}
          {rows.length === 0 ? (
            <div
              className={`rounded-lg border p-4 text-center text-xs ${
                isLightMode
                  ? 'bg-slate-50 border-slate-200 text-slate-500'
                  : 'bg-slate-950/50 border-slate-800 text-slate-400'
              }`}
            >
              {isEn
                ? 'No users matched the current leaderboard filters.'
                : 'کاربری با تنظیمات فعلی رتبه‌بندی یافت نشد.'}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[300px] overflow-y-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead
                  className={`sticky top-0 z-10 ${
                    isLightMode ? 'bg-slate-50 text-slate-500' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  <tr className={`border-b ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
                    <th className="py-1.5 px-1.5 text-start font-semibold w-8">#</th>
                    <th className="py-1.5 px-1.5 text-start font-semibold">
                      {isEn ? 'User' : 'کاربر'}
                    </th>
                    {im.showDepartment && (
                      <th className="py-1.5 px-1.5 text-start font-semibold">
                        {isEn ? 'Dept' : 'واحد'}
                      </th>
                    )}
                    {activeTabs.map((tb) => {
                      const isSortCol = tb === tab;
                      const colLabel = formatImagicleLeaderboardTabShortLabel(tb, isEn);
                      return (
                        <th key={tb} className="py-1.5 px-1.5 text-end font-semibold whitespace-nowrap">
                          {activeTabs.length > 1 ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(w.instanceId, { imagicleLeaderboardTab: tb }, true)
                              }
                              className={`inline-flex items-center gap-0.5 cursor-pointer hover:underline ${
                                isSortCol ? 'text-indigo-500 font-bold' : ''
                              }`}
                            >
                              {isSortCol && <ArrowDown className="w-2.5 h-2.5 shrink-0" />}
                              <span>{colLabel}</span>
                            </button>
                          ) : (
                            colLabel
                          )}
                        </th>
                      );
                    })}
                    {showDedicatedTotalCol && (
                      <th className="py-1.5 px-1.5 text-end font-semibold whitespace-nowrap">
                        <span className="text-sky-500">
                          {isEn ? 'Calls (Filtered)' : 'تعداد تماس'}
                        </span>
                      </th>
                    )}
                    {im.showDuration && (
                      <th className="py-1.5 px-1.5 text-end font-semibold whitespace-nowrap">
                        {isEn ? 'Duration' : 'مدت'}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
                  {rows.map((r, idx) => {
                    const val = getPrimaryValue(r);
                    const pct = Math.max(4, Math.min(100, Math.round((val / maxVal) * 100)));
                    const filteredCallsCount = getRowFilteredCalls(r);
                    const outboundCount =
                      (r.internalOutboundCalls || 0) + (r.externalOutboundCalls || 0);
                    const rankBadgeClass =
                      idx === 0
                        ? 'bg-amber-500/20 text-amber-500 border-amber-500/40'
                        : idx === 1
                        ? 'bg-slate-400/20 text-slate-400 border-slate-400/40'
                        : idx === 2
                        ? 'bg-orange-500/20 text-orange-400 border-orange-500/40'
                        : isLightMode
                        ? 'bg-slate-100 text-slate-500 border-slate-200'
                        : 'bg-slate-800 text-slate-400 border-slate-700';

                    return (
                      <tr
                        key={r.key}
                        onClick={jumpImagicle}
                        className={`transition ${
                          canJumpImagicle ? 'cursor-pointer' : ''
                        } ${isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'}`}
                      >
                        <td className="py-1.5 px-1.5 align-middle">
                          <span
                            className={`inline-flex items-center justify-center w-5 h-5 rounded-md border text-[10px] font-mono font-bold ${rankBadgeClass}`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="py-1.5 px-1.5 min-w-[120px]">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`font-semibold truncate max-w-[160px] ${textPrimary}`}>
                              {r.displayName}
                            </span>
                            {r.primaryExtension && (
                              <span className={`font-mono text-[10px] shrink-0 ${textMuted}`}>
                                {r.primaryExtension}
                              </span>
                            )}
                          </div>
                          <div
                            className={`mt-1 h-1 w-full rounded-full overflow-hidden ${
                              isLightMode ? 'bg-slate-200/80' : 'bg-slate-800'
                            }`}
                          >
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: tabColor }}
                            />
                          </div>
                        </td>
                        {im.showDepartment && (
                          <td className={`py-1.5 px-1.5 truncate max-w-[110px] ${textMuted}`}>
                            {r.department || '—'}
                          </td>
                        )}
                        {activeTabs.map((tb) => (
                          <td key={tb} className="py-1.5 px-1.5 text-end align-middle whitespace-nowrap">
                            <div
                              className="font-mono tabular-nums font-bold"
                              style={{ color: getTabColor(tb) }}
                            >
                              {formatMetricValue(r, tb)}
                            </div>
                            <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
                              {formatMetricHint(r, tb)}
                            </div>
                          </td>
                        ))}
                        {showDedicatedTotalCol && (
                          <td className="py-1.5 px-1.5 text-end align-middle whitespace-nowrap">
                            <div className="font-mono tabular-nums font-bold text-sky-500">
                              {filteredCallsCount.toLocaleString()}
                            </div>
                            <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
                              {filteredCallsCount !== r.totalCalls
                                ? isEn
                                  ? `All: ${r.totalCalls.toLocaleString()}`
                                  : `کل: ${r.totalCalls.toLocaleString()}`
                                : isEn
                                ? `${r.inboundCalls} in · ${outboundCount} out`
                                : `${r.inboundCalls} ورودی · ${outboundCount} خروجی`}
                            </div>
                          </td>
                        )}
                        {im.showDuration && (
                          <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums whitespace-nowrap ${textMuted}`}>
                            {formatDurationCompact(r.totalDurationSec, isEn)}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    if (w.widgetId === 'sdp_technician_ticket_load') {
      const sdp = res.data as SdpTechnicianTicketLoadWidgetData;
      const canJumpSdp = isTabAllowed('manageengine-sdp', effectivePolicy, currentUser);
      const jumpSdp = () => {
        if (canJumpSdp) onNavigateTab('manageengine-sdp');
      };

      const statusItems: HomeChartDatum[] = [
        { key: 'open', labelEn: 'Open', labelFa: 'باز', value: sdp.summary.open, color: '#0EA5E9' },
        {
          key: 'in_progress',
          labelEn: 'In Progress',
          labelFa: 'در حال انجام',
          value: sdp.summary.inProgress,
          color: '#4F46E5',
        },
        { key: 'on_hold', labelEn: 'On Hold', labelFa: 'تعلیق', value: sdp.summary.onHold, color: '#D97706' },
        {
          key: 'closed',
          labelEn: 'Resolved / Closed',
          labelFa: 'حل / بسته',
          value: sdp.summary.resolvedClosed,
          color: '#16A34A',
        },
      ].filter((x) => x.value > 0 || sdp.summary.total === 0);

      const techBarItems: HomeChartDatum[] = (sdp.technicians || []).map((t, i) => {
        const displayName = t.isUnassigned ? (isEn ? 'Unassigned' : 'بدون کارشناس') : t.technicianName;
        const barColors = ['#0D9488', '#4F46E5', '#0284C7', '#0891B2', '#6366F1', '#7C3AED'];
        return {
          key: t.technicianId || `${displayName}-${i}`,
          labelEn: displayName,
          labelFa: displayName,
          value: t.total,
          color: t.isUnassigned
            ? '#D97706'
            : t.overdueCount > 0
            ? '#E11D48'
            : barColors[i % barColors.length],
          subLabelEn: `${t.activeCount} active · ${t.overdueCount} overdue · ${t.resolvedClosedCount} closed`,
          subLabelFa: `${t.activeCount.toLocaleString('fa-IR')} فعال · ${t.overdueCount.toLocaleString('fa-IR')} تاخیر SLA · ${t.resolvedClosedCount.toLocaleString('fa-IR')} بسته`,
        };
      });

      const activeSlaHealthyPct =
        sdp.summary.active > 0
          ? Math.max(
              0,
              Math.round(((sdp.summary.active - sdp.summary.overdue) / sdp.summary.active) * 100)
            )
          : 100;

      const renderSummaryStrip = () => (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
            <span className={textMuted}>
              {isEn ? 'Total' : 'کل'}:{' '}
              <strong className={textPrimary}>{sdp.summary.total}</strong>
            </span>
            <span className="text-sky-500">
              {isEn ? 'Active' : 'فعال'}: <strong>{sdp.summary.active}</strong>
            </span>
            {sdp.summary.onHold > 0 && (
              <span className="text-amber-500">
                {isEn ? 'Hold' : 'تعلیق'}: <strong>{sdp.summary.onHold}</strong>
              </span>
            )}
            <span className={sdp.summary.overdue > 0 ? 'text-rose-500 font-semibold' : textMuted}>
              {isEn ? 'Overdue' : 'تاخیر SLA'}: <strong>{sdp.summary.overdue}</strong>
            </span>
          </div>
          {sdp.summary.unassigned > 0 && (
            <span className="text-amber-500 font-mono tabular-nums">
              {isEn
                ? `${sdp.summary.unassigned} unassigned`
                : `${sdp.summary.unassigned.toLocaleString('fa-IR')} بدون کارشناس`}
            </span>
          )}
        </div>
      );

      const renderCompactTechRows = () => (
        <div className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
          {(sdp.technicians || []).slice(0, 6).map((t, i) => {
            const name = t.isUnassigned ? (isEn ? 'Unassigned' : 'بدون کارشناس') : t.technicianName;
            return (
              <button
                key={t.technicianId || `${name}-${i}`}
                type="button"
                onClick={jumpSdp}
                disabled={!canJumpSdp}
                className={`w-full py-1.5 flex items-center justify-between gap-2 text-start text-xs ${
                  canJumpSdp ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div
                    className={`font-medium truncate ${
                      t.isUnassigned ? 'text-amber-500' : textPrimary
                    }`}
                  >
                    {name}
                  </div>
                  {t.statusBreakdown.length > 0 && (
                    <div className={`text-[10px] truncate ${textMuted}`}>
                      {t.statusBreakdown
                        .slice(0, 3)
                        .map((sb) => `${sb.name}: ${sb.count}`)
                        .join(' · ')}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[11px]">
                  <span className="text-sky-500 font-semibold">{t.activeCount}</span>
                  {t.overdueCount > 0 && (
                    <span className="text-rose-500 font-semibold">!{t.overdueCount}</span>
                  )}
                  <span className={`font-bold ${textPrimary}`}>{t.total}</span>
                </div>
              </button>
            );
          })}
        </div>
      );

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            <HomeKpiHero
              gauge={{
                value: activeSlaHealthyPct,
                displayValue: String(sdp.summary.active),
                labelEn: 'Active',
                labelFa: 'تیکت فعال',
                color: sdp.summary.overdue > 0 ? '#E11D48' : '#0D9488',
              }}
              stats={[
                {
                  key: 'total',
                  labelEn: 'Tickets',
                  labelFa: 'کل تیکت‌ها',
                  value: sdp.summary.total,
                  onClick: jumpSdp,
                },
                {
                  key: 'overdue',
                  labelEn: 'Overdue',
                  labelFa: 'تاخیر SLA',
                  value: sdp.summary.overdue,
                  color: sdp.summary.overdue > 0 ? '#E11D48' : '#16A34A',
                  onClick: jumpSdp,
                },
                {
                  key: 'unassigned',
                  labelEn: 'Unassigned',
                  labelFa: 'بدون کارشناس',
                  value: sdp.summary.unassigned,
                  color: sdp.summary.unassigned > 0 ? '#D97706' : '#64748B',
                  onClick: jumpSdp,
                },
              ]}
              stackedItems={statusItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpSdp}
            />
            {renderCompactTechRows()}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            <HomeDonutChart
              items={statusItems}
              centerValue={sdp.summary.total}
              centerLabelEn="Tickets"
              centerLabelFa="تیکت"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpSdp}
            />
            {renderCompactTechRows()}
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        return (
          <div className="space-y-3">
            {renderSummaryStrip()}
            <HomeBarChart
              items={techBarItems}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No technician ticket activity found"
              emptyLabelFa="تیکتی برای کارشناسان یافت نشد"
              onItemClick={jumpSdp}
            />
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          {renderSummaryStrip()}
          {sdp.technicians.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn ? 'No technician ticket load recorded.' : 'تیکتی برای کارشناسان یافت نشد.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode
                        ? 'border-slate-200 text-slate-500'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                    <th className="py-1.5 px-2 text-end font-mono">{isEn ? 'Total' : 'کل'}</th>
                    <th className="py-1.5 px-2 text-end font-mono">{isEn ? 'Open' : 'باز'}</th>
                    <th className="py-1.5 px-2 text-end font-mono">{isEn ? 'Prog' : 'اقدام'}</th>
                    <th className="py-1.5 px-2 text-end font-mono">{isEn ? 'Hold' : 'تعلیق'}</th>
                    <th className="py-1.5 px-2 text-end font-mono">{isEn ? 'Overdue' : 'تاخیر'}</th>
                    <th className="py-1.5 px-2 text-end font-mono">{isEn ? 'Closed' : 'بسته'}</th>
                  </tr>
                </thead>
                <tbody className={isLightMode ? 'divide-y divide-slate-100' : 'divide-y divide-slate-800/60'}>
                  {sdp.technicians.map((t, i) => (
                    <tr
                      key={t.technicianId || `${t.technicianName}-${i}`}
                      onClick={jumpSdp}
                      className={`${canJumpSdp ? 'cursor-pointer' : ''} ${
                        isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-1.5 px-2 font-medium max-w-[140px]">
                        <div
                          className={`truncate ${t.isUnassigned ? 'text-amber-500' : textPrimary}`}
                          title={t.statusBreakdown.map((sb) => `${sb.name}: ${sb.count}`).join(' · ')}
                        >
                          {t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName}
                        </div>
                      </td>
                      <td className={`py-1.5 px-2 text-end font-mono tabular-nums font-bold ${textPrimary}`}>
                        {t.total}
                      </td>
                      <td className="py-1.5 px-2 text-end font-mono tabular-nums text-sky-500">
                        {t.openCount}
                      </td>
                      <td className="py-1.5 px-2 text-end font-mono tabular-nums text-indigo-400">
                        {t.inProgressCount}
                      </td>
                      <td className="py-1.5 px-2 text-end font-mono tabular-nums text-amber-500">
                        {t.onHoldCount}
                      </td>
                      <td
                        className={`py-1.5 px-2 text-end font-mono tabular-nums font-semibold ${
                          t.overdueCount > 0 ? 'text-rose-500' : textMuted
                        }`}
                      >
                        {t.overdueCount}
                      </td>
                      <td className={`py-1.5 px-2 text-end font-mono tabular-nums ${textMuted}`}>
                        {t.resolvedClosedCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    if (isSdpCompetitiveWidgetId(w.widgetId)) {
      const canJumpSdp = isTabAllowed('manageengine-sdp', effectivePolicy, currentUser);
      return (
        <SdpCompetitiveWidgetBody
          widget={w}
          data={res.data as any}
          isLightMode={isLightMode}
          isEn={isEn}
          canJumpSdp={canJumpSdp}
          onDrillDown={() => onNavigateTab('manageengine-sdp')}
        />
      );
    }

    if (w.widgetId === 'panel_active_sessions') {
      const sessData = res.data as PanelActiveSessionsWidgetData;
      const canJumpAudit = isTabAllowed('logs', effectivePolicy, currentUser);
      const jumpAuditLogins = () => {
        if (!canJumpAudit) return;
        if (onNavigateAuditSection) onNavigateAuditSection('logins');
        else onNavigateTab('logs');
      };

      const renderDevIcon = (dt: string, cls = 'w-3 h-3 shrink-0') => {
        if (dt === 'mobile') return <Smartphone className={cls} />;
        if (dt === 'tablet') return <Tablet className={cls} />;
        if (dt === 'api_client') return <Terminal className={cls} />;
        return <Monitor className={cls} />;
      };

      const onlinePct =
        sessData.loggedInUsersCount > 0
          ? Math.round((sessData.onlineUsersCount / sessData.loggedInUsersCount) * 100)
          : 100;

      const deviceDistItems: HomeChartDatum[] = [
        {
          key: 'desktop',
          labelEn: 'Desktop',
          labelFa: 'دسکتاپ',
          value: sessData.byDeviceType.desktop,
          color: '#4F46E5',
        },
        {
          key: 'mobile',
          labelEn: 'Mobile',
          labelFa: 'موبایل',
          value: sessData.byDeviceType.mobile,
          color: '#0D9488',
        },
        {
          key: 'tablet',
          labelEn: 'Tablet',
          labelFa: 'تبلت',
          value: sessData.byDeviceType.tablet,
          color: '#0EA5E9',
        },
        {
          key: 'api_client',
          labelEn: 'API / CLI',
          labelFa: 'API / ترمینال',
          value: sessData.byDeviceType.api_client + sessData.byDeviceType.unknown,
          color: '#64748B',
        },
      ].filter((x) => x.value > 0 || sessData.activeSessionsCount === 0);

      const renderSummaryStrip = () => (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
            <span className={textMuted}>
              {isEn ? 'Users' : 'کاربران'}:{' '}
              <strong className={textPrimary}>{sessData.loggedInUsersCount}</strong>
            </span>
            <span className="text-emerald-500">
              {isEn ? 'Online' : 'آنلاین'}: <strong>{sessData.onlineUsersCount}</strong>
            </span>
            {sessData.idleUsersCount > 0 && (
              <span className="text-amber-500">
                {isEn ? 'Idle' : 'کم‌فعال'}: <strong>{sessData.idleUsersCount}</strong>
              </span>
            )}
            <span className="text-indigo-400">
              {isEn ? 'Sessions' : 'سشن'}: <strong>{sessData.activeSessionsCount}</strong>
            </span>
          </div>
          {sessData.multiSessionUsersCount > 0 && (
            <span className="text-cyan-500 font-mono tabular-nums">
              {isEn
                ? `${sessData.multiSessionUsersCount} multi-device`
                : `${sessData.multiSessionUsersCount.toLocaleString('fa-IR')} چنددستگاهی`}
            </span>
          )}
        </div>
      );

      const renderCompactSessionUsers = (maxUsers = 6) => {
        if (!sessData.users || sessData.users.length === 0) {
          return (
            <div className={`py-4 text-center text-xs ${textMuted}`}>
              {isEn
                ? 'No active panel user sessions right now.'
                : 'در حال حاضر کاربر فعالی در پنل لاگین نیست.'}
            </div>
          );
        }
        return (
          <div className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
            {sessData.users.slice(0, maxUsers).map((u) => (
              <button
                key={u.username}
                type="button"
                onClick={jumpAuditLogins}
                disabled={!canJumpAudit}
                className={`w-full py-2 flex flex-col gap-1 text-start text-xs ${
                  canJumpAudit ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        u.presence === 'online' ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    <span className={`font-semibold truncate ${textPrimary}`}>
                      {u.fullName || u.username}
                    </span>
                    <span className={`text-[10px] font-mono truncate ${textMuted}`}>
                      @{u.username}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[10px]">
                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-semibold">
                      {u.sessionCount}{' '}
                      {u.sessionCount === 1
                        ? isEn
                          ? 'session'
                          : 'سشن'
                        : isEn
                        ? 'sessions'
                        : 'سشن'}
                    </span>
                    <span className={textMuted}>
                      {formatDisplayTimestamp(u.earliestLoginAt, isEn)} ·{' '}
                      {formatDurationCompact(u.longestDurationSec, isEn)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 ps-3.5">
                  {u.devices.slice(0, 4).map((dev) => (
                    <span
                      key={dev.sessionKey}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                      title={`${dev.browserLabel} · ${dev.osLabel} · ${dev.ipAddress}`}
                    >
                      {renderDevIcon(
                        dev.deviceType,
                        `w-3 h-3 shrink-0 ${
                          dev.status === 'online' ? 'text-emerald-500' : 'text-amber-500'
                        }`
                      )}
                      <span>{formatDeviceTypeLabel(dev.deviceType, isEn)}</span>
                      <span className={textMuted}>({dev.ipAddress})</span>
                      {dev.tabCount > 1 && (
                        <span className="text-cyan-500">×{dev.tabCount}</span>
                      )}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        );
      };

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            <HomeKpiHero
              gauge={{
                value: onlinePct,
                displayValue: String(sessData.loggedInUsersCount),
                labelEn: 'Users In',
                labelFa: 'کاربر لاگین',
                color: '#16A34A',
              }}
              stats={[
                {
                  key: 'sessions',
                  labelEn: 'Sessions',
                  labelFa: 'کل سشن‌ها',
                  value: sessData.activeSessionsCount,
                  color: '#4F46E5',
                  onClick: jumpAuditLogins,
                },
                {
                  key: 'multi',
                  labelEn: 'Multi-Device',
                  labelFa: 'چنددستگاهی',
                  value: sessData.multiSessionUsersCount,
                  color: '#0EA5E9',
                  onClick: jumpAuditLogins,
                },
                {
                  key: 'tabs',
                  labelEn: 'Open Tabs',
                  labelFa: 'تب‌های باز',
                  value: sessData.openTabsCount,
                  onClick: jumpAuditLogins,
                },
              ]}
              stackedItems={deviceDistItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpAuditLogins}
            />
            {renderCompactSessionUsers(6)}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            {renderSummaryStrip()}
            <HomeDonutChart
              items={deviceDistItems}
              centerValue={sessData.activeSessionsCount}
              centerLabelEn="Sessions"
              centerLabelFa="سشن فعال"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpAuditLogins}
            />
            {renderCompactSessionUsers(5)}
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        const userBarItems: HomeChartDatum[] = (sessData.users || []).map((u) => ({
          key: u.username,
          labelEn: u.fullName || u.username,
          labelFa: u.fullName || u.username,
          value: u.sessionCount,
          color: u.presence === 'online' ? '#16A34A' : '#D97706',
          subLabelEn: `${u.presence} · ${u.tabCount} tab(s) · since ${formatDisplayTimestamp(
            u.earliestLoginAt,
            true
          )} (${formatDurationCompact(u.longestDurationSec, true)}) · ${u.devices
            .map((d) => `${formatDeviceTypeLabel(d.deviceType, true)}:${d.ipAddress}`)
            .join(', ')}`,
          subLabelFa: `${u.presence === 'online' ? 'آنلاین' : 'کم‌فعال'} · ${u.tabCount.toLocaleString(
            'fa-IR'
          )} تب · ورود ${formatDisplayTimestamp(
            u.earliestLoginAt,
            false
          )} (${formatDurationCompact(u.longestDurationSec, false)}) · ${u.devices
            .map((d) => `${formatDeviceTypeLabel(d.deviceType, false)}:${d.ipAddress}`)
            .join('، ')}`,
        }));
        return (
          <div className="space-y-3">
            {renderSummaryStrip()}
            <HomeBarChart
              items={userBarItems}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No active panel sessions right now"
              emptyLabelFa="کاربری در حال حاضر لاگین نیست"
              onItemClick={jumpAuditLogins}
            />
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          {renderSummaryStrip()}
          {sessData.users.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn
                ? 'No active panel user sessions detected.'
                : 'در حال حاضر هیچ نشست کاربری فعالی ثبت نشده است.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode
                        ? 'border-slate-200 text-slate-500'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    <th className="py-1.5 px-2 text-start">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                    <th className="py-1.5 px-2 text-end font-mono">{isEn ? 'Sessions' : 'سشن'}</th>
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Logged In / Duration' : 'زمان ورود / مدت'}</th>
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Active Devices & IPs' : 'دستگاه‌ها و IP'}</th>
                  </tr>
                </thead>
                <tbody className={isLightMode ? 'divide-y divide-slate-100' : 'divide-y divide-slate-800/60'}>
                  {sessData.users.map((u) => (
                    <tr
                      key={u.username}
                      onClick={jumpAuditLogins}
                      className={`${canJumpAudit ? 'cursor-pointer' : ''} ${
                        isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-1.5 px-2 max-w-[150px]">
                        <div className={`font-semibold truncate ${textPrimary}`}>
                          {u.fullName || u.username}
                        </div>
                        <div className={`text-[10px] font-mono truncate ${textMuted}`}>
                          @{u.username} · {u.role}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            u.presence === 'online' ? 'text-emerald-500' : 'text-amber-500'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.presence === 'online' ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          {u.presence === 'online'
                            ? isEn
                              ? 'Online'
                              : 'آنلاین'
                            : isEn
                            ? 'Idle'
                            : 'کم‌فعال'}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-end font-mono tabular-nums whitespace-nowrap">
                        <strong className={textPrimary}>{u.sessionCount}</strong>
                        <span className={`ms-1 text-[10px] ${textMuted}`}>
                          ({u.tabCount}t)
                        </span>
                      </td>
                      <td className="py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                        <div className={textPrimary}>
                          {formatDisplayTimestamp(u.earliestLoginAt, isEn)}
                        </div>
                        <div className={`text-[10px] ${textMuted}`}>
                          {formatDurationCompact(u.longestDurationSec, isEn)}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 min-w-[200px]">
                        <div className="flex flex-wrap gap-1">
                          {u.devices.map((dev) => (
                            <span
                              key={dev.sessionKey}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono ${
                                isLightMode
                                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                                  : 'bg-slate-900 border-slate-800 text-slate-300'
                              }`}
                            >
                              {renderDevIcon(dev.deviceType)}
                              <span>{dev.browserLabel}</span>
                              <span className={textMuted}>· {dev.osLabel}</span>
                              <span className="text-cyan-500">· {dev.ipAddress}</span>
                              <span className={textMuted}>
                                ({formatDisplayTimestamp(dev.loggedInAt, isEn)})
                              </span>
                            </span>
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
    }

    if (w.widgetId === 'panel_login_activity_24h') {
      const act = res.data as PanelLoginActivityWidgetData;
      const canJumpAudit = isTabAllowed('logs', effectivePolicy, currentUser);
      const jumpAuditLogins = () => {
        if (!canJumpAudit) return;
        if (onNavigateAuditSection) onNavigateAuditSection('logins');
        else onNavigateTab('logs');
      };

      const totalAttempts = act.successfulLogins + act.failedAttempts + act.blockedAttempts;
      const successRatePct =
        totalAttempts > 0 ? Math.round((act.successfulLogins / totalAttempts) * 100) : 100;

      const methodColors: Record<string, string> = {
        local: '#4F46E5',
        ad: '#0EA5E9',
        '2fa': '#0D9488',
        trusted_device: '#16A34A',
      };
      const authMethodItems: HomeChartDatum[] = (act.byAuthMethod || []).map((m) => ({
        key: m.method,
        labelEn: formatAuthMethodShortLabel(m.method, true),
        labelFa: formatAuthMethodShortLabel(m.method, false),
        value: m.count,
        color: methodColors[m.method] || '#64748B',
      }));

      const renderSummaryStrip = () => (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
            <span className="text-emerald-500">
              {isEn ? 'Success' : 'موفق'}: <strong>{act.successfulLogins}</strong>
            </span>
            <span className={textMuted}>
              {isEn ? 'Users' : 'کاربران'}:{' '}
              <strong className={textPrimary}>{act.uniqueLoggedInUsers}</strong>
            </span>
            <span className={textMuted}>
              {isEn ? 'IPs' : 'IP'}: <strong className={textPrimary}>{act.uniqueIps}</strong>
            </span>
            <span className="text-sky-500">
              {isEn ? 'Online Now' : 'آنلاین فعلی'}: <strong>{act.activeOnlineNow}</strong>
            </span>
          </div>
          <span className={`font-mono text-[10px] ${textMuted}`}>
            {formatAuditTimeframeLabel(act.timeframe, isEn)}
          </span>
        </div>
      );

      const renderCompactTopUsers = () => (
        <div className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
          {(act.topUsers || []).slice(0, 6).map((u) => (
            <button
              key={u.username}
              type="button"
              onClick={jumpAuditLogins}
              disabled={!canJumpAudit}
              className={`w-full py-1.5 flex items-center justify-between gap-2 text-start text-xs ${
                canJumpAudit ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    u.presence === 'online'
                      ? 'bg-emerald-500'
                      : u.presence === 'idle'
                      ? 'bg-amber-500'
                      : 'bg-slate-400'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className={`font-medium truncate ${textPrimary}`}>
                    {u.fullName || u.username}
                  </div>
                  <div className={`text-[10px] font-mono truncate ${textMuted}`}>
                    {u.lastIp} · {u.lastBrowser} · {formatAuthMethodShortLabel(u.lastAuthMethod, isEn)}
                  </div>
                </div>
              </div>
              <div className="text-end shrink-0 font-mono tabular-nums text-[11px]">
                <div className={`font-bold ${textPrimary}`}>
                  {u.totalLogins} {isEn ? 'in' : 'ورود'}
                </div>
                <div className={`text-[10px] ${textMuted}`}>
                  {formatDisplayTimestamp(u.lastLoginAt, isEn)}
                </div>
              </div>
            </button>
          ))}
        </div>
      );

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            <HomeKpiHero
              gauge={{
                value: successRatePct,
                displayValue: String(act.successfulLogins),
                labelEn: 'Logins',
                labelFa: 'ورود موفق',
                color: '#4F46E5',
              }}
              stats={[
                {
                  key: 'users',
                  labelEn: 'Users',
                  labelFa: 'کاربران یکتا',
                  value: act.uniqueLoggedInUsers,
                  onClick: jumpAuditLogins,
                },
                {
                  key: 'ips',
                  labelEn: 'Unique IPs',
                  labelFa: 'IPهای یکتا',
                  value: act.uniqueIps,
                  color: '#0EA5E9',
                  onClick: jumpAuditLogins,
                },
                {
                  key: 'online',
                  labelEn: 'Active Now',
                  labelFa: 'آنلاین اکنون',
                  value: act.activeOnlineNow,
                  color: '#16A34A',
                  onClick: jumpAuditLogins,
                },
              ]}
              stackedItems={authMethodItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpAuditLogins}
            />
            {renderCompactTopUsers()}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            {renderSummaryStrip()}
            <HomeDonutChart
              items={authMethodItems}
              centerValue={act.successfulLogins}
              centerLabelEn="Logins"
              centerLabelFa="ورود موفق"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpAuditLogins}
            />
            {renderCompactTopUsers()}
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        const userBarItems: HomeChartDatum[] = (act.topUsers || []).map((u, idx) => ({
          key: `${u.username}-${idx}`,
          labelEn: u.fullName || u.username,
          labelFa: u.fullName || u.username,
          value: u.totalLogins,
          color:
            u.presence === 'online'
              ? '#16A34A'
              : u.presence === 'idle'
              ? '#D97706'
              : '#4F46E5',
          subLabelEn: `${u.lastIp} · ${u.lastBrowser} (${u.lastOs}) · ${formatDisplayTimestamp(
            u.lastLoginAt,
            true
          )}`,
          subLabelFa: `${u.lastIp} · ${u.lastBrowser} (${u.lastOs}) · ${formatDisplayTimestamp(
            u.lastLoginAt,
            false
          )}`,
        }));
        return (
          <div className="space-y-3">
            {renderSummaryStrip()}
            <HomeBarChart
              items={userBarItems}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No login events recorded in this timeframe"
              emptyLabelFa="ورودی در این بازه زمانی ثبت نشده است"
              onItemClick={jumpAuditLogins}
            />
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          {renderSummaryStrip()}
          {act.topUsers.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn ? 'No user login events recorded.' : 'گزارش ورودی در این بازه ثبت نشده است.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode
                        ? 'border-slate-200 text-slate-500'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    <th className="py-1.5 px-2 text-start">{isEn ? 'User' : 'کاربر'}</th>
                    <th className="py-1.5 px-2 text-end font-mono">{isEn ? 'Logins' : 'ورود'}</th>
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Last Login' : 'آخرین ورود'}</th>
                    <th className="py-1.5 px-2 text-start">IP</th>
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Client / Method' : 'دستگاه / روش'}</th>
                  </tr>
                </thead>
                <tbody className={isLightMode ? 'divide-y divide-slate-100' : 'divide-y divide-slate-800/60'}>
                  {act.topUsers.map((u) => (
                    <tr
                      key={u.username}
                      onClick={jumpAuditLogins}
                      className={`${canJumpAudit ? 'cursor-pointer' : ''} ${
                        isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-1.5 px-2 max-w-[140px]">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              u.presence === 'online'
                                ? 'bg-emerald-500'
                                : u.presence === 'idle'
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                            }`}
                          />
                          <span className={`font-medium truncate ${textPrimary}`}>
                            {u.fullName || u.username}
                          </span>
                        </div>
                      </td>
                      <td className={`py-1.5 px-2 text-end font-mono tabular-nums font-bold ${textPrimary}`}>
                        {u.totalLogins}
                      </td>
                      <td className={`py-1.5 px-2 font-mono tabular-nums whitespace-nowrap ${textMuted}`}>
                        {formatDisplayTimestamp(u.lastLoginAt, isEn)}
                      </td>
                      <td className="py-1.5 px-2 font-mono text-cyan-500 whitespace-nowrap">
                        {u.lastIp}
                      </td>
                      <td className={`py-1.5 px-2 max-w-[170px] truncate ${textMuted}`}>
                        {u.lastBrowser} · {formatAuthMethodShortLabel(u.lastAuthMethod, isEn)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    if (w.widgetId === 'panel_failed_logins_blocked') {
      const sec = res.data as PanelFailedLoginsBlockedWidgetData;
      const canJumpAudit = isTabAllowed('logs', effectivePolicy, currentUser);
      const jumpAuditLogins = () => {
        if (!canJumpAudit) return;
        if (onNavigateAuditSection) onNavigateAuditSection('logins');
        else onNavigateTab('logs');
      };
      const jumpAuditBlocked = () => {
        if (!canJumpAudit) return;
        if (onNavigateAuditSection) onNavigateAuditSection('blocked');
        else onNavigateTab('logs');
      };

      const alertHealthScore = Math.max(
        0,
        100 - Math.min(95, sec.totalAlertEvents * 4 + sec.activeBlockedTotal * 3)
      );

      const secBreakdownItems: HomeChartDatum[] = [
        {
          key: 'failed',
          labelEn: 'Failed Logins',
          labelFa: 'ورود ناموفق',
          value: sec.failedAttempts,
          color: '#D97706',
        },
        {
          key: 'blocked_hits',
          labelEn: 'Blocked Attempts',
          labelFa: 'تلاش مسدودشده',
          value: sec.blockedAttempts,
          color: '#E11D48',
        },
        {
          key: 'active_ip_bans',
          labelEn: 'Blocked IPs',
          labelFa: 'IPهای مسدود',
          value: sec.activeBlockedIps,
          color: '#9333EA',
        },
        {
          key: 'active_user_bans',
          labelEn: 'Blocked Users',
          labelFa: 'کاربران مسدود',
          value: sec.activeBlockedUsers,
          color: '#0EA5E9',
        },
      ].filter((x) => x.value > 0 || (sec.totalAlertEvents === 0 && sec.activeBlockedTotal === 0));

      const renderSummaryStrip = () => (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
            <span className={sec.failedAttempts > 0 ? 'text-amber-500 font-semibold' : textMuted}>
              {isEn ? 'Failed' : 'ناموفق'}: <strong>{sec.failedAttempts}</strong>
            </span>
            <span className={sec.blockedAttempts > 0 ? 'text-rose-500 font-semibold' : textMuted}>
              {isEn ? 'Blocked' : 'مسدودشده'}: <strong>{sec.blockedAttempts}</strong>
            </span>
            <span className={sec.activeBlockedTotal > 0 ? 'text-purple-400 font-semibold' : textMuted}>
              {isEn ? 'Active Bans' : 'لیست سیاه'}: <strong>{sec.activeBlockedTotal}</strong>
            </span>
          </div>
          <span className={`font-mono text-[10px] ${textMuted}`}>
            {formatAuditTimeframeLabel(sec.timeframe, isEn)}
          </span>
        </div>
      );

      const renderCompactSecurityRows = () => (
        <div className={`divide-y ${isLightMode ? 'divide-slate-100' : 'divide-slate-800/70'}`}>
          {sec.topOffendingIps.length === 0 && sec.activeBlocks.length === 0 ? (
            <div className={`py-4 text-center text-xs ${textMuted}`}>
              {isEn
                ? 'No failed logins or active security blocks in this window.'
                : 'ورود ناموفق یا مسدودیت امنیتی فعالی در این بازه ثبت نشده است.'}
            </div>
          ) : (
            sec.topOffendingIps.slice(0, 5).map((ipRow) => (
              <button
                key={ipRow.ip}
                type="button"
                onClick={ipRow.isBlockedNow ? jumpAuditBlocked : jumpAuditLogins}
                disabled={!canJumpAudit}
                className={`w-full py-1.5 flex items-center justify-between gap-2 text-start text-xs ${
                  canJumpAudit ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className={`font-mono font-semibold ${textPrimary}`}>{ipRow.ip}</span>
                    {ipRow.isBlockedNow && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[9px] font-bold uppercase">
                        {isEn ? 'BANNED' : 'مسدود'}
                      </span>
                    )}
                  </div>
                  <div className={`text-[10px] truncate ${textMuted}`}>
                    {ipRow.usernames.length > 0
                      ? ipRow.usernames.join(', ')
                      : isEn
                      ? 'Unknown target'
                      : 'کاربر نامشخص'}
                  </div>
                </div>
                <div className="text-end shrink-0 font-mono tabular-nums text-[11px]">
                  <span className="text-rose-500 font-bold">
                    {ipRow.count} {isEn ? 'hits' : 'مورد'}
                  </span>
                  <div className={`text-[10px] ${textMuted}`}>
                    {formatDisplayTimestamp(ipRow.lastSeenAt, isEn)}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      );

      if (w.chartMode === 'number') {
        return (
          <div className="space-y-3">
            <HomeKpiHero
              gauge={{
                value: alertHealthScore,
                displayValue: String(sec.totalAlertEvents),
                labelEn: 'Alerts',
                labelFa: 'هشدار ورود',
                color: sec.totalAlertEvents > 0 ? '#E11D48' : '#16A34A',
              }}
              stats={[
                {
                  key: 'failed',
                  labelEn: 'Failed',
                  labelFa: 'ناموفق',
                  value: sec.failedAttempts,
                  color: sec.failedAttempts > 0 ? '#D97706' : '#64748B',
                  onClick: jumpAuditLogins,
                },
                {
                  key: 'blocked',
                  labelEn: 'Blocked Hits',
                  labelFa: 'تلاش مسدود',
                  value: sec.blockedAttempts,
                  color: sec.blockedAttempts > 0 ? '#E11D48' : '#64748B',
                  onClick: jumpAuditLogins,
                },
                {
                  key: 'bans',
                  labelEn: 'Active Bans',
                  labelFa: 'مسدودیت فعال',
                  value: sec.activeBlockedTotal,
                  color: sec.activeBlockedTotal > 0 ? '#9333EA' : '#16A34A',
                  onClick: jumpAuditBlocked,
                },
              ]}
              stackedItems={secBreakdownItems}
              isLightMode={isLightMode}
              isEn={isEn}
              onSegmentClick={jumpAuditLogins}
            />
            {renderCompactSecurityRows()}
          </div>
        );
      }

      if (w.chartMode === 'donut') {
        return (
          <div className="space-y-3">
            {renderSummaryStrip()}
            <HomeDonutChart
              items={secBreakdownItems}
              centerValue={sec.totalAlertEvents + sec.activeBlockedTotal}
              centerLabelEn="Events / Bans"
              centerLabelFa="هشدار / مسدود"
              isLightMode={isLightMode}
              isEn={isEn}
              onItemClick={jumpAuditLogins}
            />
            {renderCompactSecurityRows()}
          </div>
        );
      }

      if (w.chartMode === 'bar') {
        const ipBars: HomeChartDatum[] = (sec.topOffendingIps || []).map((row) => ({
          key: row.ip,
          labelEn: row.ip,
          labelFa: row.ip,
          value: row.count,
          color: row.isBlockedNow ? '#E11D48' : '#D97706',
          subLabelEn: `${row.isBlockedNow ? 'BLOCKED · ' : ''}${
            row.usernames.join(', ') || 'Unknown user'
          } · ${formatDisplayTimestamp(row.lastSeenAt, true)}`,
          subLabelFa: `${row.isBlockedNow ? 'مسدود · ' : ''}${
            row.usernames.join('، ') || 'کاربر نامشخص'
          } · ${formatDisplayTimestamp(row.lastSeenAt, false)}`,
        }));
        return (
          <div className="space-y-3">
            {renderSummaryStrip()}
            <HomeBarChart
              items={ipBars}
              isLightMode={isLightMode}
              isEn={isEn}
              emptyLabelEn="No offending source IPs recorded"
              emptyLabelFa="آدرس IP مشکوکی در این بازه ثبت نشده است"
              onItemClick={jumpAuditLogins}
            />
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          {renderSummaryStrip()}
          {sec.recentEvents.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn
                ? 'No failed or blocked login events in this timeframe.'
                : 'رویداد ورود ناموفق یا مسدودشده‌ای ثبت نشده است.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode
                        ? 'border-slate-200 text-slate-500'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Outcome' : 'وضعیت'}</th>
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Username' : 'کاربر'}</th>
                    <th className="py-1.5 px-2 text-start">IP</th>
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Time' : 'زمان'}</th>
                    <th className="py-1.5 px-2 text-start">{isEn ? 'Client' : 'کلاینت'}</th>
                  </tr>
                </thead>
                <tbody className={isLightMode ? 'divide-y divide-slate-100' : 'divide-y divide-slate-800/60'}>
                  {sec.recentEvents.map((ev) => (
                    <tr
                      key={ev.id}
                      onClick={jumpAuditLogins}
                      className={`${canJumpAudit ? 'cursor-pointer' : ''} ${
                        isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            ev.outcome === 'login_blocked'
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-amber-500/15 text-amber-500'
                          }`}
                        >
                          {ev.outcome === 'login_blocked'
                            ? isEn
                              ? 'Blocked'
                              : 'مسدودشده'
                            : isEn
                            ? 'Failed'
                            : 'ناموفق'}
                        </span>
                      </td>
                      <td className={`py-1.5 px-2 font-medium max-w-[120px] truncate ${textPrimary}`}>
                        {ev.username}
                      </td>
                      <td className="py-1.5 px-2 font-mono text-cyan-500 whitespace-nowrap">
                        {ev.ipAddress}
                      </td>
                      <td className={`py-1.5 px-2 font-mono tabular-nums whitespace-nowrap ${textMuted}`}>
                        {formatDisplayTimestamp(ev.timestamp, isEn)}
                      </td>
                      <td className={`py-1.5 px-2 max-w-[150px] truncate ${textMuted}`}>
                        {ev.browserLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <div dir={isEn ? 'ltr' : 'rtl'} className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5 pb-10">
      {/* Workspace Header */}
      <div className={`rounded-xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${surfaceBg}`}>
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500 shrink-0">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${textPrimary}`}>
              {isEn ? `Dashboard — ${greetingName}` : `داشبورد — ${greetingName}`}
            </h1>
            <FieldInfoTooltip
              isLightMode={isLightMode}
              isEn={isEn}
              title={isEn ? 'Per-User Customizable Dashboard' : 'داشبورد شخصی‌سازی‌شده کاربر'}
              infoWhatEn="Your personal operational landing workspace stored specifically for your user account in PostgreSQL."
              infoWhatFa="داشبورد اختصاصی شما که چیدمان، نوع نمودارها و ویجت‌های انتخابی آن منحصراً برای اکانت شما در PostgreSQL ذخیره می‌شود."
              infoWhyEn="Lets each engineer or helpdesk operator monitor only the infrastructure, AD, and firewall metrics relevant to their role."
              infoWhyFa="هر کاربر با حساب کاربری خود می‌تواند ویجت‌ها و نوع نمایش (عددی/میله‌ای/دایره‌ای) دلخواهش را تنظیم و از هر سیستمی مشاهده کند."
              infoExampleEn="Click Add Widget to select metrics, then toggle between KPI & Gauge, Bar, Donut, or Column / Matrix."
              infoExampleFa="دکمه افزودن ویجت را بزنید و بین نمای عددی و گیج، میله‌ای، دایره‌ای و ستونی / ماتریس جابجا شوید."
            />
          </div>
          <div className={`text-xs flex flex-wrap items-center gap-2 ${textMuted}`}>
            <span className="font-mono tabular-nums">
              {isEn ? 'Updated:' : 'بروزرسانی:'} {formatDisplayTimestamp(lastCollectedAt, isEn)}
            </span>
            {savingLayout && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-indigo-500 font-medium">
                  <Save className="w-3 h-3" />
                  {isEn ? 'Saving...' : 'در حال ذخیره...'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <button
            type="button"
            onClick={handleOpenCatalog}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add Widget' : 'افزودن ویجت'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              layout
                ? void loadTelemetry(layout.widgets, { replaceAll: false, forceRefresh: true })
                : void loadInitial()
            }
            disabled={loadingTelemetry || loadingLayout}
            title={
              isEn
                ? 'Manually refresh all widgets together right now'
                : 'بروزرسانی دستی و همزمان داده‌های تمام ویجت‌ها'
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
              isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingTelemetry ? 'animate-spin text-indigo-400' : ''}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>

          {layout && layout.widgets.length > 0 && (
            <button
              type="button"
              onClick={() =>
                exportHomeDashboardHtmlReport({
                  isEn,
                  greetingName,
                  lastCollectedAt,
                  layout,
                  telemetry,
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
              title={isEn ? 'Download HTML / Print PDF summary' : 'خروجی HTML / چاپ PDF داشبورد'}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export Report' : 'خروجی گزارش'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setIsEditMode((p) => {
                const next = !p;
                if (!next) {
                  setOpenConfigInstanceId(null);
                  setDraggedWidgetId(null);
                  setDragOverWidgetId(null);
                }
                return next;
              })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
              isEditMode
                ? 'bg-cyan-600 border-cyan-600 text-white'
                : isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{isEditMode ? (isEn ? 'Done Editing' : 'پایان چیدمان') : (isEn ? 'Customize Layout' : 'چیدمان و ویرایش')}</span>
          </button>

          {isEditMode && (
            <button
              type="button"
              onClick={handleResetLayout}
              disabled={savingLayout}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                isLightMode
                  ? 'bg-white border-rose-200 text-rose-700 hover:bg-rose-50'
                  : 'bg-slate-800 border-rose-500/30 text-rose-300 hover:bg-rose-500/15'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isEn ? 'Reset Default' : 'بازنشانی پیش‌فرض'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {errorInfo && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-2 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
          }`}
        >
          <span>{isEn ? errorInfo.en : errorInfo.fa}</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                authRecoveryAttemptedRef.current = false;
                if (layout) {
                  void loadTelemetry(layout.widgets);
                } else {
                  void loadInitial();
                }
              }}
              className="text-xs font-semibold underline cursor-pointer"
            >
              {isEn ? 'Retry' : 'تلاش مجدد'}
            </button>
            <button
              type="button"
              onClick={() => setErrorInfo(null)}
              className="text-xs underline cursor-pointer"
            >
              {isEn ? 'Dismiss' : 'بستن'}
            </button>
          </div>
        </div>
      )}

      {/* Initial Pre-Layout Shimmer Skeleton Grid (4 columns) */}
      {loadingLayout ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {PRE_LAYOUT_SHIMMER_CARDS.map((card, idx) => (
            <div
              key={idx}
              className={`${card.span} relative overflow-hidden rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-4 ${surfaceBg}`}
            >
              <div className="shimmer-light-beam opacity-50 z-10" />
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg shrink-0 ${
                      isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                    }`}
                  />
                  <div className="space-y-1.5 flex-1">
                    <div
                      className={`h-3.5 w-36 rounded ${
                        isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                      }`}
                    />
                    <div
                      className={`h-2.5 w-20 rounded ${
                        isLightMode ? 'bg-slate-100' : 'bg-slate-800/60'
                      }`}
                    />
                  </div>
                </div>
                <div
                  className={`h-6 w-20 rounded-lg shrink-0 ${
                    isLightMode ? 'bg-slate-100' : 'bg-slate-800/70'
                  }`}
                />
              </div>
              <DashboardWidgetShimmerBody isLightMode={isLightMode} chartMode={card.mode} />
            </div>
          ))}
        </div>
      ) : !layout || layout.widgets.length === 0 ? (
        <div className={`rounded-xl border p-10 text-center space-y-4 ${surfaceBg}`}>
          <div className="w-12 h-12 mx-auto rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500">
            <LayoutDashboard className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className={`text-base font-bold ${textPrimary}`}>
              {isEn ? 'Your Dashboard Is Empty' : 'داشبورد شخصی شما هنوز ویجتی ندارد'}
            </h2>
            <p className={`text-xs ${textMuted}`}>
              {isEn
                ? 'Add live infrastructure, Active Directory, or firewall widgets tailored to your workflow.'
                : 'با زدن دکمه افزودن ویجت، کارت‌ها و نمودارهای دلخواه خود را به داشبورد اضافه کنید.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCatalog}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add Your First Widget' : 'افزودن اولین ویجت'}</span>
          </button>
        </div>
      ) : (
        <div
          ref={gridContainerRef}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
        >
          {layout.widgets.map((w, idx) => {
            const def = HOME_WIDGET_CATALOG.find((c) => c.widgetId === w.widgetId);
            const fallbackIcon =
              w.widgetId === 'panel_host_resources'
                ? Cpu
                : w.widgetId === 'servers_fleet'
                ? Server
                : w.widgetId === 'ssl_certificates'
                ? Shield
                : w.widgetId === 'contracts_overview'
                ? FileText
                : w.widgetId === 'licenses_overview'
                ? Award
                : w.widgetId === 'ad_locked_users'
                ? Lock
                : w.widgetId === 'ad_password_expiring'
                ? CalendarClock
                : w.widgetId === 'ad_password_expired'
                ? KeyRound
                : w.widgetId === 'exchange_mailboxes_over_5gb'
                ? Mail
                : w.widgetId === 'fortigate_ports'
                ? Activity
                : w.widgetId === 'fortigate_auth_users'
                ? Users
                : w.widgetId === 'forticlient_vpn_users'
                ? ShieldCheck
                : w.widgetId === 'forticlient_top_durations'
                ? Clock
                : w.widgetId === 'fortigate_top_bandwidth'
                ? Gauge
                : w.widgetId === 'sdp_technician_ticket_load'
                ? Headphones
                : w.widgetId === 'sdp_queue_status_competition'
                ? ListFilter
                : w.widgetId === 'sdp_resolution_speed'
                ? Clock
                : w.widgetId === 'sdp_most_resolved'
                ? Trophy
                : w.widgetId === 'sdp_reopened_tickets'
                ? RotateCcw
                : w.widgetId === 'sdp_first_response_sla'
                ? Timer
                : w.widgetId === 'sdp_technician_arena'
                ? Award
                : w.widgetId === 'panel_active_sessions'
                ? UserCheck
                : w.widgetId === 'panel_login_activity_24h'
                ? LogIn
                : w.widgetId === 'panel_failed_logins_blocked'
                ? ShieldAlert
                : w.widgetId === 'imagicle_total_calls'
                ? PhoneCall
                : w.widgetId === 'imagicle_user_leaderboard'
                ? Award
                : Network;
            const WidgetIcon = def?.icon || fallbackIcon;
            const isImagicleWidget =
              w.widgetId === 'imagicle_total_calls' ||
              w.widgetId === 'imagicle_user_leaderboard';
            const dynamicImagicleTitle =
              !w.titleOverride && w.widgetId === 'imagicle_total_calls' && w.imagicleScope === 'department' && w.imagicleDepartment
                ? isEn
                  ? `Imagicle Calls — ${w.imagicleDepartment}`
                  : `تماس‌های ایمجیکل — ${w.imagicleDepartment}`
                : !w.titleOverride && w.widgetId === 'imagicle_user_leaderboard'
                ? (() => {
                    const resolved = resolveImagicleTabsList(
                      w.imagicleLeaderboardTabs,
                      w.imagicleLeaderboardTab
                    );
                    const label = formatImagicleLeaderboardMultiLabel(resolved.tabs, isEn);
                    return `${label}${
                      w.imagicleScope === 'department' && w.imagicleDepartment
                        ? ` — ${w.imagicleDepartment}`
                        : ''
                    }`;
                  })()
                : '';
            const title =
              w.titleOverride ||
              dynamicImagicleTitle ||
              (def ? (isEn ? def.titleEn : def.titleFa) : w.widgetId);
            const supportedModes = def?.supportedModes || ['number', 'bar', 'donut', 'table'];
            const isFortiWidget = w.widgetId.startsWith('forti');
            const isExchangeWidget = w.widgetId === 'exchange_mailboxes_over_5gb';
            const isSdpCompetitive = isSdpCompetitiveWidgetId(w.widgetId);
            const isSdpWidget = w.widgetId === 'sdp_technician_ticket_load' || isSdpCompetitive;
            const isAuditLoginWidget =
              w.widgetId === 'panel_active_sessions' ||
              w.widgetId === 'panel_login_activity_24h' ||
              w.widgetId === 'panel_failed_logins_blocked';
            const isConfigOpen = openConfigInstanceId === w.instanceId;
            const portsData =
              w.widgetId === 'fortigate_ports'
                ? (telemetry[w.instanceId]?.data as FortigatePortsWidgetData | undefined)
                : undefined;

            const isActivelyResizing = resizePreview?.instanceId === w.instanceId;
            const activeSize: HomeWidgetSize = isActivelyResizing
              ? resizePreview.size
              : w.size;
            const activeMinHeightPx = isActivelyResizing
              ? resizePreview.minHeightPx
              : w.minHeightPx;

            const colSpanClass =
              activeSize === '4'
                ? 'md:col-span-2 lg:col-span-4'
                : activeSize === '3'
                ? 'md:col-span-2 lg:col-span-3'
                : activeSize === '2'
                ? 'md:col-span-2 lg:col-span-2'
                : 'lg:col-span-1';

            const modeButtons: Array<{ mode: HomeWidgetChartMode; icon: any; titleEn: string; titleFa: string }> = [
              { mode: 'number', icon: Hash, titleEn: 'KPI & Gauge', titleFa: 'عددی و گیج' },
              { mode: 'bar', icon: BarChart3, titleEn: 'Bar Chart', titleFa: 'نمودار میله‌ای' },
              { mode: 'donut', icon: PieChart, titleEn: 'Donut Chart', titleFa: 'نمودار دایره‌ای' },
              { mode: 'table', icon: BarChart2, titleEn: 'Column / Matrix', titleFa: 'ستونی / ماتریس' },
            ];

            const drillTarget: ActiveTab | null =
              w.widgetId === 'devices_status' && isTabAllowed('devices', effectivePolicy, currentUser)
                ? 'devices'
                : w.widgetId === 'servers_fleet' && isTabAllowed('remote-servers', effectivePolicy, currentUser)
                ? 'remote-linux'
                : w.widgetId === 'ssl_certificates' && isTabAllowed('ssl-certificates', effectivePolicy, currentUser)
                ? 'ssl-certificates'
                : w.widgetId === 'contracts_overview' && isTabAllowed('contracts', effectivePolicy, currentUser)
                ? 'contracts'
                : w.widgetId === 'licenses_overview' && isTabAllowed('licenses', effectivePolicy, currentUser)
                ? 'licenses'
                : isExchangeWidget && isTabAllowed('helpdesk-users', effectivePolicy, currentUser)
                ? 'helpdesk-users'
                : (w.widgetId === 'ad_locked_users' ||
                    w.widgetId === 'ad_password_expiring' ||
                    w.widgetId === 'ad_password_expired') &&
                  isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser)
                ? 'helpdesk-ad-audit'
                : isFortiWidget && isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, currentUser)
                ? 'helpdesk-fortigate-monitor'
                : isSdpWidget && isTabAllowed('manageengine-sdp', effectivePolicy, currentUser)
                ? 'manageengine-sdp'
                : isImagicleWidget && isTabAllowed('voip-imagicle', effectivePolicy, currentUser)
                ? 'voip-imagicle'
                : isAuditLoginWidget && isTabAllowed('logs', effectivePolicy, currentUser)
                ? 'logs'
                : null;

            const hostSubtitle =
              w.widgetId === 'panel_host_resources' && (telemetry[w.instanceId]?.data as any)?.hostname
                ? String((telemetry[w.instanceId]?.data as any).hostname)
                : isFortiWidget && (telemetry[w.instanceId]?.data as any)?.hostname
                ? String((telemetry[w.instanceId]?.data as any).hostname)
                : isSdpCompetitive
                ? `${
                    (telemetry[w.instanceId]?.data as any)?.connectorName ||
                    sdpConnectors.find((c) => c.id === w.connectorId)?.name ||
                    'ServiceDesk Plus'
                  } · ${getSdpPresetLabel(
                    w.sdpTimeframe || resolveDefaultSdpWidgetTimeframe(w.widgetId),
                    isEn
                  )}${
                    w.widgetId === 'sdp_resolution_speed'
                      ? isEn
                        ? ` · Last ${w.sdpRecentTicketCount ?? 20}`
                        : ` · ${w.sdpRecentTicketCount ?? 20} تیکت آخر`
                      : ''
                  }`
                : isSdpWidget && (telemetry[w.instanceId]?.data as any)?.connectorName
                ? String((telemetry[w.instanceId]?.data as any).connectorName)
                : isImagicleWidget
                ? `${
                    (telemetry[w.instanceId]?.data as any)?.connectorName ||
                    imagicleConnectors.find((c) => c.id === w.connectorId)?.name ||
                    'Imagicle'
                  } · ${formatImagicleRangeLabel(w.imagicleRange || '30d', isEn)}`
                : isExchangeWidget && (telemetry[w.instanceId]?.data as any)?.exchangeHostUsed
                ? String((telemetry[w.instanceId]?.data as any).exchangeHostUsed)
                : def?.category === 'ad' && (telemetry[w.instanceId]?.data as any)?.domainName
                ? String((telemetry[w.instanceId]?.data as any).domainName)
                : w.widgetId === 'panel_active_sessions' && telemetry[w.instanceId]?.data
                ? isEn
                  ? `${(telemetry[w.instanceId]?.data as PanelActiveSessionsWidgetData).onlineUsersCount ?? 0} online · ${(telemetry[w.instanceId]?.data as PanelActiveSessionsWidgetData).activeSessionsCount ?? 0} sessions`
                  : `${(telemetry[w.instanceId]?.data as PanelActiveSessionsWidgetData).onlineUsersCount ?? 0} آنلاین · ${(telemetry[w.instanceId]?.data as PanelActiveSessionsWidgetData).activeSessionsCount ?? 0} سشن`
                : (w.widgetId === 'panel_login_activity_24h' ||
                    w.widgetId === 'panel_failed_logins_blocked')
                ? formatAuditTimeframeLabel(
                    (telemetry[w.instanceId]?.data as any)?.timeframe || w.timeframe,
                    isEn
                  )
                : '';

            const isBeingDragged = draggedWidgetId === w.instanceId;
            const isDropTarget =
              draggedWidgetId !== null &&
              draggedWidgetId !== w.instanceId &&
              dragOverWidgetId === w.instanceId;
            const isWidgetRefreshingWithData =
              Boolean(loadingWidgetIds[w.instanceId]) && Boolean(telemetry[w.instanceId]);

            return (
              <section
                key={w.instanceId}
                data-home-widget-card={w.instanceId}
                style={activeMinHeightPx ? { minHeight: `${activeMinHeightPx}px` } : undefined}
                onDragOver={(e) => {
                  if (!isEditMode || !draggedWidgetId || draggedWidgetId === w.instanceId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverWidgetId !== w.instanceId) {
                    setDragOverWidgetId(w.instanceId);
                  }
                }}
                onDragLeave={(e) => {
                  if (!isEditMode) return;
                  const related = e.relatedTarget as Node | null;
                  if (related && e.currentTarget.contains(related)) return;
                  if (dragOverWidgetId === w.instanceId) {
                    setDragOverWidgetId(null);
                  }
                }}
                onDrop={(e) => {
                  if (!isEditMode) return;
                  e.preventDefault();
                  const sourceId =
                    e.dataTransfer.getData('text/plain') || draggedWidgetId || '';
                  setDraggedWidgetId(null);
                  setDragOverWidgetId(null);
                  if (sourceId && sourceId !== w.instanceId) {
                    handleReorderWidgetById(sourceId, w.instanceId);
                  }
                }}
                className={`${colSpanClass} min-w-0 max-w-full overflow-hidden @container relative group/card rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all duration-150 ${surfaceBg} ${
                  isBeingDragged ? 'opacity-45 scale-[0.98] ring-2 ring-indigo-500/50' : ''
                } ${
                  isDropTarget
                    ? 'ring-2 ring-cyan-500 border-cyan-500 shadow-lg shadow-cyan-500/15 scale-[1.01]'
                    : ''
                } ${
                  isActivelyResizing
                    ? 'ring-2 ring-indigo-500 border-indigo-500 shadow-xl z-20 transition-none'
                    : ''
                }`}
              >
                {isWidgetRefreshingWithData && (
                  <div className="pointer-events-none absolute inset-0 rounded-xl overflow-hidden z-10 opacity-45">
                    <div className="shimmer-light-beam" />
                  </div>
                )}

                {/* Card Header (Title Row + Edit-Only Customization Toolbar) */}
                <div
                  className={`flex flex-col gap-2.5 pb-3 border-b min-w-0 ${
                    isLightMode ? 'border-slate-200' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div
                      draggable={isEditMode}
                      onDragStart={(e) => {
                        if (!isEditMode) {
                          e.preventDefault();
                          return;
                        }
                        setDraggedWidgetId(w.instanceId);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', w.instanceId);
                        const cardEl = e.currentTarget.closest('[data-home-widget-card]');
                        if (cardEl && e.dataTransfer.setDragImage) {
                          e.dataTransfer.setDragImage(cardEl, 24, 24);
                        }
                      }}
                      onDragEnd={() => {
                        setDraggedWidgetId(null);
                        setDragOverWidgetId(null);
                      }}
                      title={
                        isEditMode
                          ? isEn
                            ? 'Drag & drop to reorder widget'
                            : 'برای تغییر مکان، بکشید و رها کنید'
                          : undefined
                      }
                      className={`flex items-center gap-2 min-w-0 flex-1 ${
                        isEditMode
                          ? 'cursor-grab active:cursor-grabbing select-none group/drag'
                          : ''
                      }`}
                    >
                      {isEditMode && (
                        <span
                          className={`p-1 rounded-md shrink-0 transition-colors ${
                            isLightMode
                              ? 'bg-indigo-50 text-indigo-600'
                              : 'bg-indigo-500/15 text-indigo-300'
                          }`}
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                      )}
                      <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-500 shrink-0">
                        <WidgetIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className={`text-sm font-bold truncate ${textPrimary}`}>{title}</h2>
                        {hostSubtitle && (
                          <div className={`text-[10px] font-mono tabular-nums truncate ${textMuted}`}>
                            {hostSubtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {(() => {
                        const refreshHealth = widgetRefreshHealth[w.instanceId];
                        const isRefreshing = Boolean(loadingWidgetIds[w.instanceId]);
                        const hasPrevValidData = hasAuthenticWidgetData(telemetry[w.instanceId]);
                        const isDisconnected = refreshHealth?.state === 'disconnected';
                        const isStaleWarning = refreshHealth?.state === 'stale_warning';
                        const refreshBtnClasses = isDisconnected
                          ? isLightMode
                            ? 'bg-rose-50 border-rose-400 text-rose-600 hover:bg-rose-100'
                            : 'bg-rose-500/15 border-rose-500/60 text-rose-400 hover:bg-rose-500/25'
                          : isStaleWarning
                          ? isLightMode
                            ? 'bg-amber-50 border-amber-400 text-amber-600 hover:bg-amber-100'
                            : 'bg-amber-500/15 border-amber-500/60 text-amber-400 hover:bg-amber-500/25'
                          : isLightMode
                          ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-indigo-600'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-cyan-300';
                        const refreshTooltip = refreshHealth
                          ? isEn
                            ? `${isDisconnected ? 'Disconnected' : 'Delayed / Timeout'}: ${refreshHealth.errorEn}${
                                hasPrevValidData ? ' — Showing last valid data.' : ''
                              } Click to retry now.`
                            : `${isDisconnected ? 'قطع ارتباط' : 'تاخیر / اتمام مهلت دریافت'}: ${refreshHealth.errorFa}${
                                hasPrevValidData ? ' — آخرین داده معتبر قبلی نمایش داده می‌شود.' : ''
                              } برای دریافت مجدد کلیک کنید.`
                          : isEn
                          ? 'Refresh this widget only'
                          : 'بروزرسانی و دریافت مجدد فقط همین ویجت';

                        return (
                          <button
                            type="button"
                            onClick={() => handleRefreshSingleWidget(w)}
                            disabled={isRefreshing}
                            title={refreshTooltip}
                            aria-label={isEn ? `Refresh ${title}` : `بروزرسانی ${title}`}
                            className={`relative p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-60 disabled:cursor-wait ${refreshBtnClasses}`}
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                isRefreshing
                                  ? isDisconnected
                                    ? 'animate-spin text-rose-500'
                                    : isStaleWarning
                                    ? 'animate-spin text-amber-500'
                                    : 'animate-spin text-indigo-500'
                                  : ''
                              }`}
                            />
                            {(isDisconnected || isStaleWarning) && !isRefreshing && (
                              <span
                                className={`absolute -top-0.5 -end-0.5 w-2 h-2 rounded-full ring-2 ${
                                  isLightMode ? 'ring-white' : 'ring-slate-900'
                                } ${isDisconnected ? 'bg-rose-500' : 'bg-amber-500'}`}
                              />
                            )}
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() =>
                          setOpenConfigInstanceId((prev) =>
                            prev === w.instanceId ? null : w.instanceId
                          )
                        }
                        title={isEn ? 'Widget settings' : 'تنظیمات این ویجت'}
                        aria-label={isEn ? `Settings for ${title}` : `تنظیمات ${title}`}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isConfigOpen
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : isLightMode
                            ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                      </button>

                      {drillTarget && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isAuditLoginWidget && onNavigateAuditSection) {
                              onNavigateAuditSection('logins');
                            } else {
                              onNavigateTab(drillTarget);
                            }
                          }}
                          title={isEn ? 'Open full details' : 'مشاهده جزئیات کامل'}
                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                              : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-Widget Layout & Sizing Controls (Strictly Visible Only in Customize Layout Mode) */}
                  {isEditMode && (
                    <div
                      className={`w-full min-w-0 flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t ${
                        isLightMode ? 'border-slate-200/80' : 'border-slate-800/80'
                      }`}
                    >
                      <div
                        className={`inline-flex flex-wrap items-center gap-0.5 p-0.5 rounded-lg border max-w-full ${
                          isLightMode
                            ? 'bg-slate-100 border-slate-200'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        {modeButtons
                          .filter((mb) => supportedModes.includes(mb.mode))
                          .map((mb) => {
                            const Icon = mb.icon;
                            const active = w.chartMode === mb.mode;
                            return (
                              <button
                                key={mb.mode}
                                type="button"
                                title={isEn ? mb.titleEn : mb.titleFa}
                                onClick={() => handleUpdateWidget(w.instanceId, { chartMode: mb.mode })}
                                className={`p-1.5 rounded-md transition cursor-pointer ${
                                  active
                                    ? isLightMode
                                      ? 'bg-white text-indigo-600 shadow-xs'
                                      : 'bg-indigo-600 text-white'
                                    : isLightMode
                                    ? 'text-slate-500 hover:text-slate-800'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </button>
                            );
                          })}
                      </div>

                      <div className="inline-flex flex-wrap items-center gap-1 max-w-full min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateWidget(w.instanceId, {
                              size:
                                w.size === '1'
                                  ? '2'
                                  : w.size === '2'
                                  ? '3'
                                  : w.size === '3'
                                  ? '4'
                                  : '1',
                            })
                          }
                          title={isEn ? 'Cycle widget width' : 'تغییر عرض ویجت'}
                          className={`px-2 py-1 rounded-md border text-[11px] font-mono cursor-pointer ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-700'
                              : 'bg-slate-800 border-slate-700 text-slate-200'
                          }`}
                        >
                          {activeSize}x
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveWidget(idx, -1)}
                          title={isEn ? 'Move earlier' : 'انتقال به قبل'}
                          className={`p-1 rounded-md border disabled:opacity-40 cursor-pointer ${
                            isLightMode ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          {isEn ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={idx === layout.widgets.length - 1}
                          onClick={() => handleMoveWidget(idx, 1)}
                          title={isEn ? 'Move later' : 'انتقال به بعد'}
                          className={`p-1 rounded-md border disabled:opacity-40 cursor-pointer ${
                            isLightMode ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          {isEn ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveWidget(w.instanceId)}
                          title={isEn ? 'Remove widget' : 'حذف ویجت'}
                          className={`p-1 rounded-md border cursor-pointer ${
                            isLightMode
                              ? 'bg-white border-rose-200 text-rose-600 hover:bg-rose-50'
                              : 'bg-slate-800 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Universal Per-Widget Display Mode & Auto-Refresh Settings (Available on Every Widget) */}
                {isConfigOpen && (
                  <div className={`rounded-lg border p-3 space-y-2.5 text-xs min-w-0 ${subSurfaceBg}`}>
                    {supportedModes.length > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 pb-2 border-b border-slate-200/70 dark:border-slate-800/80">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <BarChart3 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span className={`font-medium ${textMuted}`}>
                            {isEn ? 'Display Mode:' : 'حالت نمایش ویجت:'}
                          </span>
                          <FieldInfoTooltip
                            isLightMode={isLightMode}
                            isEn={isEn}
                            fieldName={isEn ? 'Widget Display Mode' : 'حالت نمایش ویجت'}
                            infoWhatEn="Switch how this widget presents its data between KPI/Numeric cards, Bar Chart, Donut Chart, or Table/Column view."
                            infoWhatFa="نحوه نمایش اطلاعات ویجت را بین حالت عددی و گیج، نمودار میله‌ای، نمودار دایره‌ای یا جدول/ستونی تغییر می‌دهد."
                            infoWhyEn="Lets you tailor each widget for quick numeric glances or visual chart comparisons without leaving the dashboard."
                            infoWhyFa="امکان انتخاب ظاهر عددی یا نموداری برای هر ویجت متناسب با نیاز مانیتور را مستقیماً در تنظیمات ویجت فراهم می‌کند."
                            infoExampleEn="Bar Chart for rankings, KPI & Gauge for live monitor tiles"
                            infoExampleFa="نمودار میله‌ای برای مقایسه گرافیکی یا عددی برای مانیتورینگ سریع"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1 max-w-full">
                          {modeButtons
                            .filter((mb) => supportedModes.includes(mb.mode))
                            .map((mb) => {
                              const Icon = mb.icon;
                              const active = w.chartMode === mb.mode;
                              return (
                                <button
                                  key={mb.mode}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateWidget(w.instanceId, { chartMode: mb.mode }, false)
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium cursor-pointer transition whitespace-nowrap ${
                                    active
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : isLightMode
                                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5 shrink-0" />
                                  <span>{isEn ? mb.titleEn : mb.titleFa}</span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Timer className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                        <span className={`font-medium ${textMuted}`}>
                          {isEn ? 'Auto-Fetch Interval:' : 'بازه زمانی دریافت خودکار ویجت:'}
                        </span>
                        <FieldInfoTooltip
                          isLightMode={isLightMode}
                          isEn={isEn}
                          fieldName={isEn ? 'Widget Auto-Fetch Interval' : 'بازه زمانی دریافت خودکار ویجت'}
                          infoWhatEn="Controls how frequently this widget automatically pulls fresh live telemetry in the background (saved per user)."
                          infoWhatFa="تعیین می‌کند این ویجت هر چند ثانیه یا دقیقه به‌طور خودکار داده‌های زنده جدید دریافت کند (ذخیره اختصاصی برای هر کاربر)."
                          infoWhyEn="Lets you keep critical widgets fresh at shorter intervals while reducing load for slower external connectors."
                          infoWhyFa="امکان پایش سریع‌تر برای ویجت‌های حیاتی و کاهش بار درخواست روی سرویس‌های بیرونی سنگین‌تر را فراهم می‌کند."
                          infoExampleEn="30s for host/firewall monitors, 5m or Manual for heavy reports"
                          infoExampleFa="۳۰ ثانیه برای پایش زنده و ۵ دقیقه یا دستی برای گزارش‌های سنگین‌تر"
                        />
                      </div>
                      <select
                        aria-label={isEn ? 'Widget auto-fetch interval' : 'بازه زمانی دریافت خودکار ویجت'}
                        value={resolveWidgetRefreshSeconds(w)}
                        onChange={(e) => {
                          const nextSec = Number(e.target.value);
                          handleUpdateWidget(
                            w.instanceId,
                            { refreshIntervalSeconds: nextSec },
                            false
                          );
                        }}
                        className={`min-w-0 max-w-full px-2.5 py-1 rounded border text-xs font-mono outline-none cursor-pointer ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-800'
                            : 'bg-slate-900 border-slate-700 text-slate-200'
                        }`}
                      >
                        {HOME_WIDGET_REFRESH_OPTIONS.map((opt) => (
                          <option
                            key={opt.seconds}
                            value={opt.seconds}
                            className={
                              isLightMode
                                ? 'bg-white text-slate-900'
                                : 'bg-slate-900 text-slate-100'
                            }
                          >
                            {isEn ? (opt.seconds === 60 ? '60s (1m)' : opt.shortEn) : opt.labelFa}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Per-Widget Exchange Server Host Drawer */}
                {isExchangeWidget && isConfigOpen && (
                  <div className={`rounded-lg border p-3 space-y-2 text-xs min-w-0 ${subSurfaceBg}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={textMuted}>
                          {isEn ? 'Exchange Server Host:' : 'آدرس سرور Exchange:'}
                        </span>
                        <FieldInfoTooltip
                          isLightMode={isLightMode}
                          isEn={isEn}
                          fieldName={isEn ? 'Exchange Server Host' : 'آدرس سرور Exchange'}
                          infoWhatEn="Optional FQDN or IP address of your Microsoft Exchange Server (leave blank for automatic discovery from Active Directory)."
                          infoWhatFa="نام کامل (FQDN) یا IP سرور مایکروسافت Exchange به صورت اختیاری (در صورت خالی بودن به صورت خودکار از Active Directory شناسایی می‌شود)."
                          infoWhyEn="Allows targeting a specific Exchange Client Access / Mailbox server directly via WinRM PowerShell when auto-discovery cannot reach the default host."
                          infoWhyFa="در صورت محدودیت DNS یا چندسروره بودن Exchange، اتصال دقیق PowerShell به سرور مورد نظر را برقرار می‌کند."
                          infoExampleEn="exch01.corp.local or 192.168.10.25"
                          infoExampleFa="exch01.corp.local یا 192.168.10.25"
                        />
                      </div>
                      {w.exchangeServer && (
                        <button
                          type="button"
                          onClick={() => {
                            setExchangeServerDraftByInstance((prev) => ({
                              ...prev,
                              [w.instanceId]: '',
                            }));
                            handleUpdateWidget(
                              w.instanceId,
                              { exchangeServer: undefined },
                              true
                            );
                          }}
                          className="text-[11px] text-indigo-500 hover:underline cursor-pointer"
                        >
                          {isEn ? 'Auto-discover' : 'شناسایی خودکار'}
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <input
                        type="text"
                        value={
                          exchangeServerDraftByInstance[w.instanceId] ??
                          w.exchangeServer ??
                          ''
                        }
                        onChange={(e) =>
                          setExchangeServerDraftByInstance((prev) => ({
                            ...prev,
                            [w.instanceId]: e.target.value,
                          }))
                        }
                        placeholder={
                          isEn
                            ? 'Auto (from AD) or enter mail.domain.com / IP'
                            : 'خودکار از AD یا وارد کردن mail.domain.com / IP'
                        }
                        className={`flex-1 min-w-[120px] max-w-full px-2.5 py-1.5 rounded border text-xs font-mono outline-none ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-800'
                            : 'bg-slate-900 border-slate-700 text-slate-200'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const raw =
                            exchangeServerDraftByInstance[w.instanceId] ??
                            w.exchangeServer ??
                            '';
                          const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '');
                          handleUpdateWidget(
                            w.instanceId,
                            { exchangeServer: cleaned || undefined },
                            true
                          );
                        }}
                        className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer shrink-0"
                      >
                        {isEn ? 'Apply' : 'اعمال'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Per-Widget FortiGate Connector / Port / Limit Drawer */}
                {isFortiWidget && isConfigOpen && (
                  <div className={`rounded-lg border p-3 space-y-2.5 text-xs min-w-0 ${subSurfaceBg}`}>
                    {fortigateConnectors.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className={textMuted}>
                          {isEn ? 'FortiGate Firewall:' : 'فایروال FortiGate:'}
                        </span>
                        <select
                          value={w.connectorId || fortigateConnectors[0]?.id || ''}
                          onChange={(e) =>
                            handleUpdateWidget(
                              w.instanceId,
                              { connectorId: e.target.value, selectedInterfaces: [] },
                              true
                            )
                          }
                          className={`min-w-0 max-w-full px-2 py-1 rounded border text-xs outline-none ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-800'
                              : 'bg-slate-900 border-slate-700 text-slate-200'
                          }`}
                        >
                          {fortigateConnectors.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {(w.widgetId === 'forticlient_top_durations' ||
                      w.widgetId === 'fortigate_top_bandwidth') && (
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className={textMuted}>
                          {isEn ? 'Show Top Users:' : 'تعداد نفرات برتر:'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1 max-w-full">
                          {[5, 10, 15, 20].map((lim) => (
                            <button
                              key={lim}
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(w.instanceId, { topLimit: lim }, true)
                              }
                              className={`px-2 py-0.5 rounded border font-mono text-[11px] cursor-pointer ${
                                (w.topLimit || 10) === lim
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-700'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              Top {lim}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {w.widgetId === 'fortigate_ports' &&
                      portsData?.availableInterfaces &&
                      portsData.availableInterfaces.length > 0 && (
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={textMuted}>
                              {isEn ? 'Select Ports to Monitor:' : 'پورت‌های انتخابی برای مانیتور:'}
                            </span>
                            {(w.selectedInterfaces || []).length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateWidget(w.instanceId, { selectedInterfaces: [] }, true)
                                }
                                className="text-[11px] text-indigo-500 hover:underline cursor-pointer"
                              >
                                {isEn ? 'Auto Top 12' : 'پورت‌های خودکار'}
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar pt-1">
                            {portsData.availableInterfaces.map((iface) => {
                              const currentSel = w.selectedInterfaces || [];
                              const checked = currentSel.some(
                                (n) => n.toLowerCase() === iface.name.toLowerCase()
                              );
                              return (
                                <button
                                  key={iface.name}
                                  type="button"
                                  onClick={() => {
                                    const nextSel = checked
                                      ? currentSel.filter(
                                          (n) => n.toLowerCase() !== iface.name.toLowerCase()
                                        )
                                      : [...currentSel, iface.name];
                                    handleUpdateWidget(
                                      w.instanceId,
                                      { selectedInterfaces: nextSel },
                                      true
                                    );
                                  }}
                                  className={`px-2 py-1 rounded border text-[11px] font-mono cursor-pointer transition max-w-full truncate ${
                                    checked
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : isLightMode
                                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  {iface.name} ({iface.status})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                  </div>
                )}

                {/* Per-Widget ManageEngine ServiceDesk Plus Connector / Limit Drawer */}
                {w.widgetId === 'sdp_technician_ticket_load' && isConfigOpen && (
                  <div className={`rounded-lg border p-3 space-y-2.5 text-xs min-w-0 ${subSurfaceBg}`}>
                    {sdpConnectors.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className={textMuted}>
                          {isEn ? 'ServiceDesk Connector:' : 'کانکتور سرویس‌دسک:'}
                        </span>
                        <select
                          value={w.connectorId || sdpConnectors[0]?.id || ''}
                          onChange={(e) =>
                            handleUpdateWidget(
                              w.instanceId,
                              { connectorId: e.target.value },
                              true
                            )
                          }
                          className={`min-w-0 max-w-full px-2 py-1 rounded border text-xs outline-none ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-800'
                              : 'bg-slate-900 border-slate-700 text-slate-200'
                          }`}
                        >
                          {sdpConnectors.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <span className={textMuted}>
                        {isEn ? 'Show Technicians:' : 'تعداد کارشناسان:'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1 max-w-full">
                        {[5, 10, 15, 20].map((lim) => (
                          <button
                            key={lim}
                            type="button"
                            onClick={() =>
                              handleUpdateWidget(w.instanceId, { topLimit: lim }, true)
                            }
                            className={`px-2 py-0.5 rounded border font-mono text-[11px] cursor-pointer ${
                              (w.topLimit || 10) === lim
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : isLightMode
                                ? 'bg-white border-slate-300 text-slate-700'
                                : 'bg-slate-900 border-slate-700 text-slate-300'
                            }`}
                          >
                            Top {lim}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Per-Widget Competitive ServiceDesk Plus Configuration Drawer */}
                {isSdpCompetitive && isConfigOpen && (
                  <SdpCompetitiveConfigDrawer
                    widget={w}
                    data={telemetry[w.instanceId]?.data as any}
                    sdpConnectors={sdpConnectors}
                    isLightMode={isLightMode}
                    isEn={isEn}
                    onUpdate={(patch, refetch) => handleUpdateWidget(w.instanceId, patch, refetch)}
                  />
                )}

                {/* Per-Widget Imagicle VoIP Configuration Drawer (Multi-instance Org / Department / Users / Multi-Metric Controls) */}
                {isImagicleWidget && isConfigOpen && (() => {
                  const imData = telemetry[w.instanceId]?.data as
                    | ImagicleTotalCallsWidgetData
                    | ImagicleUserLeaderboardWidgetData
                    | undefined;
                  const connObj = imagicleConnectors.find(
                    (c) => c.id === (w.connectorId || imagicleConnectors[0]?.id)
                  );
                  const mergedDepts = Array.from(
                    new Set<string>([
                      ...(imData?.availableDepartments || []),
                      ...(connObj?.departments || []),
                      ...(w.imagicleDepartment ? [w.imagicleDepartment] : []),
                    ])
                  )
                    .filter(Boolean)
                    .sort((a, b) => a.localeCompare(b));
                  const activeScope: HomeImagicleScope = w.imagicleScope || 'org';
                  const activeRange: HomeImagicleTimeRange = w.imagicleRange || '30d';
                  const isLeaderboard = w.widgetId === 'imagicle_user_leaderboard';
                  const resolvedTabs = resolveImagicleTabsList(
                    w.imagicleLeaderboardTabs,
                    w.imagicleLeaderboardTab
                  );
                  const activeLbTabs = resolvedTabs.tabs;
                  const activeLbTab = resolvedTabs.primary;
                  const activeTopLimit = w.topLimit ?? 10;
                  const activeMinInbound = w.imagicleMinInbound ?? 3;
                  const activeShowUserCount = w.imagicleShowUserCount !== false;
                  const activeSelectedUsers = Array.isArray(w.imagicleUsers) ? w.imagicleUsers : [];
                  const activeIncludeZero =
                    typeof w.imagicleIncludeZeroCallUsers === 'boolean'
                      ? w.imagicleIncludeZeroCallUsers
                      : activeScope === 'department' || activeSelectedUsers.length > 0;
                  const activeShowDuration = w.imagicleShowDuration !== false;
                  const activeShowDept = w.imagicleShowDepartment !== false;
                  const activeShowTotalCalls = w.imagicleShowTotalCalls !== false;

                  const activeDeptName = w.imagicleDepartment || mergedDepts[0] || '';
                  const lbData = isLeaderboard
                    ? (imData as ImagicleUserLeaderboardWidgetData | undefined)
                    : undefined;

                  // Merge ALL organization users across all departments + telemetry availableUsers
                  // so searching by name or extension ALWAYS works regardless of selected department
                  const userOptionMap = new Map<
                    string,
                    { key: string; displayName: string; primaryExtension: string; department: string }
                  >();
                  const addUserOpt = (u: {
                    key: string;
                    displayName: string;
                    primaryExtension: string;
                    department: string;
                  }) => {
                    const dedupKey = (u.primaryExtension || u.key || u.displayName)
                      .trim()
                      .toLowerCase();
                    if (!dedupKey) return;
                    const existing = userOptionMap.get(dedupKey);
                    if (!existing) {
                      userOptionMap.set(dedupKey, u);
                    } else if (!existing.department && u.department) {
                      userOptionMap.set(dedupKey, { ...existing, department: u.department });
                    }
                  };
                  if (lbData && Array.isArray(lbData.availableUsers)) {
                    for (const u of lbData.availableUsers) {
                      addUserOpt(u);
                    }
                  }
                  for (const u of connObj?.allUsers || []) {
                    addUserOpt(u);
                  }
                  for (const members of Object.values(connObj?.departmentMembers || {})) {
                    for (const m of members) {
                      addUserOpt(m);
                    }
                  }
                  const allOrgUserOptions = Array.from(userOptionMap.values()).sort((a, b) =>
                    a.displayName.localeCompare(b.displayName)
                  );
                  const isUserOptChecked = (u: {
                    key: string;
                    displayName: string;
                    primaryExtension: string;
                  }) => {
                    const setLower = new Set(activeSelectedUsers.map((x) => x.trim().toLowerCase()));
                    return [u.key, u.primaryExtension, u.displayName]
                      .map((v) => String(v || '').trim().toLowerCase())
                      .filter(Boolean)
                      .some((v) => setLower.has(v));
                  };

                  const userQuery = (imagicleUserSearchByInstance[w.instanceId] || '')
                    .trim()
                    .toLowerCase();
                  const deptFilteredOptions =
                    activeScope === 'department' && activeDeptName
                      ? allOrgUserOptions.filter(
                          (u) =>
                            u.department.toLowerCase() === activeDeptName.toLowerCase() ||
                            isUserOptChecked(u)
                        )
                      : allOrgUserOptions;
                  const filteredUserOptions = userQuery
                    ? allOrgUserOptions.filter(
                        (u) =>
                          u.displayName.toLowerCase().includes(userQuery) ||
                          u.primaryExtension.toLowerCase().includes(userQuery) ||
                          u.department.toLowerCase().includes(userQuery)
                      )
                    : deptFilteredOptions;

                  const toggleUserOpt = (u: {
                    key: string;
                    displayName: string;
                    primaryExtension: string;
                  }) => {
                    const tokens = new Set(
                      [u.key, u.primaryExtension, u.displayName]
                        .map((v) => String(v || '').trim().toLowerCase())
                        .filter(Boolean)
                    );
                    const checked = isUserOptChecked(u);
                    const nextUsers = checked
                      ? activeSelectedUsers.filter((x) => !tokens.has(x.trim().toLowerCase()))
                      : [...activeSelectedUsers, u.key];
                    handleUpdateWidget(w.instanceId, { imagicleUsers: nextUsers }, true);
                  };

                  const lbTabOptions: Array<{
                    id: HomeImagicleLeaderboardTab;
                    en: string;
                    fa: string;
                  }> = [
                    { id: 'callees', en: 'Inbound', fa: 'ورودی' },
                    { id: 'internal', en: 'Internal', fa: 'داخلی' },
                    { id: 'external', en: 'External', fa: 'بیرون سازمان' },
                    { id: 'self', en: 'Self Calls', fa: 'تماس با خود' },
                    { id: 'missed', en: 'Missed %', fa: 'نرخ بی‌پاسخ' },
                    { id: 'total', en: 'Total Calls', fa: 'کل تماس‌ها' },
                  ];

                  return (
                    <div className={`rounded-lg border p-3 space-y-2.5 text-xs min-w-0 ${subSurfaceBg}`}>
                      {imagicleConnectors.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                          <span className={textMuted}>
                            {isEn ? 'Imagicle Server:' : 'کانکتور ایمجیکل:'}
                          </span>
                          <select
                            value={w.connectorId || imagicleConnectors[0]?.id || ''}
                            onChange={(e) =>
                              handleUpdateWidget(
                                w.instanceId,
                                { connectorId: e.target.value, imagicleUsers: [] },
                                true
                              )
                            }
                            className={`min-w-0 max-w-full px-2 py-1 rounded border text-xs outline-none ${
                              isLightMode
                                ? 'bg-white border-slate-300 text-slate-800'
                                : 'bg-slate-900 border-slate-700 text-slate-200'
                            }`}
                          >
                            {imagicleConnectors.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {isLeaderboard && (
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={textMuted}>
                                {isEn ? 'Metrics (Multi-Select):' : 'معیارهای نمایش (چندانتخابی):'}
                              </span>
                              <FieldInfoTooltip
                                isLightMode={isLightMode}
                                isEn={isEn}
                                fieldName={
                                  isEn
                                    ? 'Leaderboard Multi-Select Metrics'
                                    : 'انتخاب تکی یا چندگانه معیارهای رتبه‌بندی'
                                }
                                infoWhatEn="Choose one or multiple call performance metrics (Inbound, Internal, External, Self Calls, Missed Rate) to display simultaneously in this widget."
                                infoWhatFa="می‌توانید یک یا چند معیار تماس (ورودی، داخلی، بیرون سازمان، تماس با خود، نرخ بی‌پاسخ) را همزمان انتخاب کنید تا ستون‌ها و آمار همه آن‌ها در ویجت نمایش داده شود."
                                infoWhyEn="Allows comparing internal, external, self-dialed calls, and missed-call rate for each employee in a single view."
                                infoWhyFa="به شما امکان می‌دهد عملکرد تماس داخلی، بیرون سازمان، تماس با خود و نرخ بی‌پاسخ هر کاربر را به صورت همزمان در یک ویجت مقایسه کنید."
                                infoExampleEn="Select External + Self Calls + Missed % and sort by External"
                                infoExampleFa="انتخاب همزمان بیرون سازمان + تماس با خود + نرخ بی‌پاسخ و مرتب‌سازی بر اساس بیرون سازمان"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  {
                                    imagicleLeaderboardTabs: ['callees', 'internal', 'external', 'self', 'missed', 'total'],
                                    imagicleLeaderboardTab: activeLbTab,
                                  },
                                  true
                                )
                              }
                              className="text-[11px] text-indigo-500 hover:underline cursor-pointer"
                            >
                              {isEn ? 'Select All 6' : 'انتخاب هر ۶ مورد'}
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 max-w-full">
                            {lbTabOptions.map((tb) => {
                              const isOn = activeLbTabs.includes(tb.id);
                              return (
                                <button
                                  key={tb.id}
                                  type="button"
                                  onClick={() => {
                                    if (isOn && activeLbTabs.length <= 1) return;
                                    const nextTabs = isOn
                                      ? activeLbTabs.filter((t) => t !== tb.id)
                                      : [...activeLbTabs, tb.id];
                                    const nextPrimary = nextTabs.includes(activeLbTab)
                                      ? activeLbTab
                                      : nextTabs[0];
                                    handleUpdateWidget(
                                      w.instanceId,
                                      {
                                        imagicleLeaderboardTabs: nextTabs,
                                        imagicleLeaderboardTab: nextPrimary,
                                      },
                                      true
                                    );
                                  }}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition ${
                                    isOn
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : isLightMode
                                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  {isOn && <Check className="w-3 h-3 shrink-0" />}
                                  <span>{isEn ? tb.en : tb.fa}</span>
                                </button>
                              );
                            })}
                          </div>
                          {activeLbTabs.length > 1 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <span className={textMuted}>
                                {isEn ? 'Primary Sort Metric:' : 'مرتب‌سازی بر اساس:'}
                              </span>
                              <div className="flex flex-wrap items-center gap-1">
                                {lbTabOptions
                                  .filter((tb) => activeLbTabs.includes(tb.id))
                                  .map((tb) => (
                                    <button
                                      key={tb.id}
                                      type="button"
                                      onClick={() =>
                                        handleUpdateWidget(
                                          w.instanceId,
                                          { imagicleLeaderboardTab: tb.id },
                                          true
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${
                                        activeLbTab === tb.id
                                          ? 'bg-cyan-600 border-cyan-600 text-white'
                                          : isLightMode
                                          ? 'bg-white border-slate-300 text-slate-700'
                                          : 'bg-slate-900 border-slate-700 text-slate-300'
                                      }`}
                                    >
                                      {activeLbTab === tb.id && (
                                        <ArrowDown className="w-2.5 h-2.5 shrink-0" />
                                      )}
                                      <span>{isEn ? tb.en : tb.fa}</span>
                                    </button>
                                  ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className={textMuted}>{isEn ? 'Scope:' : 'محدوده:'}</span>
                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              { id: 'org', en: 'Organization', fa: 'کل سازمان' },
                              { id: 'department', en: 'Department', fa: 'واحد خاص' },
                            ] as const
                          ).map((sc) => (
                            <button
                              key={sc.id}
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  {
                                    imagicleScope: sc.id,
                                    ...(sc.id === 'department' && !w.imagicleDepartment && mergedDepts[0]
                                      ? { imagicleDepartment: mergedDepts[0] }
                                      : {}),
                                  },
                                  true
                                )
                              }
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                activeScope === sc.id
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-700'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              {isEn ? sc.en : sc.fa}
                            </button>
                          ))}
                        </div>
                      </div>

                      {activeScope === 'department' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                          <span className={textMuted}>
                            {isEn ? 'Department:' : 'واحد سازمانی:'}
                          </span>
                          {mergedDepts.length > 0 ? (
                            <select
                              value={w.imagicleDepartment || mergedDepts[0] || ''}
                              onChange={(e) =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  {
                                    imagicleScope: 'department',
                                    imagicleDepartment: e.target.value,
                                  },
                                  true
                                )
                              }
                              className={`min-w-0 max-w-full px-2 py-1 rounded border text-xs outline-none ${
                                isLightMode
                                  ? 'bg-white border-slate-300 text-slate-800'
                                  : 'bg-slate-900 border-slate-700 text-slate-200'
                              }`}
                            >
                              {mergedDepts.map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              defaultValue={w.imagicleDepartment || ''}
                              onBlur={(e) =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  {
                                    imagicleScope: 'department',
                                    imagicleDepartment: e.target.value.trim(),
                                  },
                                  true
                                )
                              }
                              placeholder={isEn ? 'Department name...' : 'نام واحد سازمانی...'}
                              className={`min-w-0 max-w-full px-2 py-1 rounded border text-xs outline-none ${
                                isLightMode
                                  ? 'bg-white border-slate-300 text-slate-800'
                                  : 'bg-slate-900 border-slate-700 text-slate-200'
                              }`}
                            />
                          )}
                        </div>
                      )}

                      {isLeaderboard && (
                        <div className="space-y-1.5 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/80 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Users className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span className={textMuted}>
                                {isEn
                                  ? `Monitor Users (${activeSelectedUsers.length || 'Scope Default'} · ${allOrgUserOptions.length} total):`
                                  : `کاربران مانیتور (${activeSelectedUsers.length > 0 ? activeSelectedUsers.length : 'کل محدوده'} · از ${allOrgUserOptions.length} کاربر):`}
                              </span>
                              <FieldInfoTooltip
                                isLightMode={isLightMode}
                                isEn={isEn}
                                fieldName={
                                  isEn ? 'Global User Search & Selection' : 'جستجو و انتخاب کاربران در کل سازمان'
                                }
                                infoWhatEn="Search and pick any user across the entire organization—even from other departments regardless of the selected department—to monitor in this widget."
                                infoWhatFa="می‌توانید فارغ از اینکه کدام دپارتمان انتخاب شده، نام یا داخلی هر کاربر را در کل سازمان جستجو و انتخاب کنید تا در این ویجت مانیتور شود."
                                infoWhyEn="Lets you monitor specific VIPs, supervisors, or cross-team staff together in one leaderboard without being locked to a single department list."
                                infoWhyFa="امکان می‌دهد افراد مشخصی از واحدهای مختلف یا کل سازمان را با هم در یک لیست رتبه‌بندی پایش کنید بدون اینکه محدود به اعضای یک دپارتمان بمانید."
                                infoExampleEn="Search a colleague's name or extension across any department and click to add them to the monitor list."
                                infoExampleFa="نام یا داخلی کاربر را جستجو کرده و بدون وابستگی به دپارتمان انتخاب‌شده به لیست مانیتور اضافه کنید."
                              />
                            </div>
                            <div className="flex items-center gap-2 text-[10px]">
                              {activeSelectedUsers.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateWidget(w.instanceId, { imagicleUsers: [] }, true)
                                  }
                                  className="text-indigo-500 hover:underline cursor-pointer"
                                >
                                  {isEn ? 'All Users (Default)' : 'همه کاربران (پیش‌فرض)'}
                                </button>
                              )}
                              {filteredUserOptions.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateWidget(
                                      w.instanceId,
                                      {
                                        imagicleUsers: Array.from(
                                          new Set([
                                            ...activeSelectedUsers,
                                            ...filteredUserOptions.slice(0, 100).map((u) => u.key),
                                          ])
                                        ),
                                      },
                                      true
                                    )
                                  }
                                  className="text-slate-500 hover:underline cursor-pointer"
                                >
                                  {isEn ? 'Select Shown' : 'انتخاب نمایش‌داده‌شده‌ها'}
                                </button>
                              )}
                            </div>
                          </div>

                          {allOrgUserOptions.length === 0 ? (
                            <div className={`text-[11px] py-0.5 ${textMuted}`}>
                              {isEn
                                ? 'No users loaded yet — refresh the widget to load organization users.'
                                : 'لیست کاربران هنوز بارگذاری نشده است؛ برای دریافت کاربران یک‌بار ویجت را رفرش کنید.'}
                            </div>
                          ) : (
                            <>
                              <div className="relative">
                                <Search
                                  className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 ${
                                    isEn ? 'left-2' : 'right-2'
                                  } ${textMuted}`}
                                />
                                <input
                                  type="text"
                                  value={imagicleUserSearchByInstance[w.instanceId] || ''}
                                  onChange={(e) =>
                                    setImagicleUserSearchByInstance((prev) => ({
                                      ...prev,
                                      [w.instanceId]: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    isEn
                                      ? 'Search any user, ext, or department across org...'
                                      : 'جستجوی نام کاربر، داخلی یا واحد در کل سازمان...'
                                  }
                                  className={`w-full ${
                                    isEn ? 'pl-7 pr-2' : 'pr-7 pl-2'
                                  } py-1 rounded border text-[11px] outline-none ${
                                    isLightMode
                                      ? 'bg-white border-slate-300 text-slate-800'
                                      : 'bg-slate-900 border-slate-700 text-slate-200'
                                  }`}
                                />
                              </div>
                              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto custom-scrollbar pt-0.5">
                                {filteredUserOptions.slice(0, 120).map((u) => {
                                  const checked = isUserOptChecked(u);
                                  const showDeptTag =
                                    Boolean(u.department) &&
                                    (activeScope !== 'department' ||
                                      u.department.toLowerCase() !== activeDeptName.toLowerCase());
                                  return (
                                    <button
                                      key={u.primaryExtension || u.key}
                                      type="button"
                                      onClick={() => toggleUserOpt(u)}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] cursor-pointer transition ${
                                        checked
                                          ? 'bg-indigo-600 border-indigo-600 text-white'
                                          : isLightMode
                                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                      }`}
                                    >
                                      {checked && <Check className="w-3 h-3 shrink-0" />}
                                      <span className="truncate max-w-[140px]">{u.displayName}</span>
                                      {u.primaryExtension && (
                                        <span className="opacity-75 font-mono text-[10px]">
                                          ({u.primaryExtension})
                                        </span>
                                      )}
                                      {showDeptTag && (
                                        <span className="opacity-70 text-[9px] truncate max-w-[90px]">
                                          · {u.department}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                                {filteredUserOptions.length === 0 && (
                                  <span className={`text-[11px] ${textMuted}`}>
                                    {isEn ? 'No matching user found.' : 'کاربری با این جستجو یافت نشد.'}
                                  </span>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className={textMuted}>
                          {isEn ? 'Time Window:' : 'بازه زمانی:'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1 max-w-full">
                          {(
                            [
                              { id: 'today', en: 'Today', fa: 'امروز' },
                              { id: 'yesterday', en: 'Yesterday', fa: 'دیروز' },
                              { id: '7d', en: '7d', fa: '۷ روز' },
                              { id: '30d', en: '30d', fa: '۳۰ روز' },
                              { id: '90d', en: '90d', fa: '۹۰ روز' },
                              { id: '180d', en: '180d', fa: '۱۸۰ روز' },
                            ] as Array<{ id: HomeImagicleTimeRange; en: string; fa: string }>
                          ).map((rg) => (
                            <button
                              key={rg.id}
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(w.instanceId, { imagicleRange: rg.id }, true)
                              }
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                activeRange === rg.id
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-700'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              {isEn ? rg.en : rg.fa}
                            </button>
                          ))}
                        </div>
                      </div>

                      {isLeaderboard && (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                            <span className={textMuted}>
                              {isEn ? 'Top Rows:' : 'تعداد نفرات:'}
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                              {[5, 10, 15, 20, 30, 50].map((n) => (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateWidget(w.instanceId, { topLimit: n }, true)
                                  }
                                  className={`px-2 py-0.5 rounded border text-[11px] font-mono cursor-pointer ${
                                    activeTopLimit === n
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : isLightMode
                                      ? 'bg-white border-slate-300 text-slate-700'
                                      : 'bg-slate-900 border-slate-700 text-slate-300'
                                  }`}
                                >
                                  {n}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                            <span className={textMuted}>
                              {isEn ? 'Min Inbound Calls:' : 'حداقل تماس ورودی:'}
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                              {[0, 1, 2, 3, 5, 10, 20].map((n) => (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateWidget(
                                      w.instanceId,
                                      { imagicleMinInbound: n },
                                      true
                                    )
                                  }
                                  className={`px-2 py-0.5 rounded border text-[11px] font-mono cursor-pointer ${
                                    activeMinInbound === n
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : isLightMode
                                      ? 'bg-white border-slate-300 text-slate-700'
                                      : 'bg-slate-900 border-slate-700 text-slate-300'
                                  }`}
                                >
                                  {n}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  { imagicleShowUserCount: !activeShowUserCount },
                                  true
                                )
                              }
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                activeShowUserCount
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-600'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {isEn ? 'Show User Count' : 'نمایش تعداد کاربران'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  { imagicleIncludeZeroCallUsers: !activeIncludeZero },
                                  true
                                )
                              }
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                activeIncludeZero
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-600'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {isEn ? 'Include Zero-Call' : 'اعضای بدون تماس'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  { imagicleShowDuration: !activeShowDuration },
                                  true
                                )
                              }
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                activeShowDuration
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-600'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {isEn ? 'Show Duration' : 'نمایش مدت مکالمه'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  { imagicleShowDepartment: !activeShowDept },
                                  true
                                )
                              }
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                activeShowDept
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-600'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {isEn ? 'Show Dept' : 'نمایش واحد'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(
                                  w.instanceId,
                                  { imagicleShowTotalCalls: !activeShowTotalCalls },
                                  true
                                )
                              }
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                activeShowTotalCalls
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-600'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {isEn ? 'Show Call Count' : 'نمایش تعداد تماس'}
                            </button>
                          </div>
                        </>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className={textMuted}>
                          {isEn ? 'Custom Title:' : 'عنوان دلخواه:'}
                        </span>
                        <input
                          type="text"
                          defaultValue={w.titleOverride || ''}
                          onBlur={(e) =>
                            handleUpdateWidget(
                              w.instanceId,
                              { titleOverride: e.target.value.trim() || undefined },
                              false
                            )
                          }
                          placeholder={isEn ? 'Auto title...' : 'عنوان خودکار...'}
                          className={`min-w-0 max-w-[200px] px-2 py-1 rounded border text-xs outline-none ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-800'
                              : 'bg-slate-900 border-slate-700 text-slate-200'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Per-Widget Audit / Panel Login Timeframe & Row Limit Drawer */}
                {isAuditLoginWidget && isConfigOpen && (
                  <div className={`rounded-lg border p-3 space-y-2.5 text-xs min-w-0 ${subSurfaceBg}`}>
                    {(w.widgetId === 'panel_login_activity_24h' ||
                      w.widgetId === 'panel_failed_logins_blocked') && (
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className={textMuted}>
                          {isEn ? 'Report Timeframe:' : 'بازه زمانی گزارش:'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1 max-w-full">
                          {(['1h', '24h', '7d', '30d'] as HomeAuditWidgetTimeframe[]).map((tfOpt) => (
                            <button
                              key={tfOpt}
                              type="button"
                              onClick={() =>
                                handleUpdateWidget(w.instanceId, { timeframe: tfOpt }, true)
                              }
                              className={`px-2 py-0.5 rounded border font-mono text-[11px] cursor-pointer ${
                                (w.timeframe || '24h') === tfOpt
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-700'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              {tfOpt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <span className={textMuted}>
                        {isEn ? 'Visible Rows Limit:' : 'حداکثر تعداد ردیف:'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1 max-w-full">
                        {[5, 10, 15, 20].map((lim) => (
                          <button
                            key={lim}
                            type="button"
                            onClick={() =>
                              handleUpdateWidget(
                                w.instanceId,
                                { topLimit: lim },
                                w.widgetId === 'panel_active_sessions' ? true : true
                              )
                            }
                            className={`px-2 py-0.5 rounded border font-mono text-[11px] cursor-pointer ${
                              (w.topLimit || (w.widgetId === 'panel_active_sessions' ? 15 : 10)) === lim
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : isLightMode
                                ? 'bg-white border-slate-300 text-slate-700'
                                : 'bg-slate-900 border-slate-700 text-slate-300'
                            }`}
                          >
                            {lim}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Live Telemetry Body */}
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">{renderWidgetBody(w)}</div>

                {/* Live Mouse Resize Indicator */}
                {isActivelyResizing && (
                  <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-2.5 py-1 rounded-md bg-indigo-600 text-white text-[11px] font-mono tabular-nums shadow-md">
                    {activeSize}x{activeMinHeightPx ? ` · ${activeMinHeightPx}px` : ''}
                  </div>
                )}

                {/* Mouse Edge & Corner Resize Handles (Customize Layout Mode Only) */}
                {isEditMode && (
                  <>
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      onPointerDown={(e) => handleStartWidgetResize(e, w, 'right')}
                      title={isEn ? 'Drag edge horizontally to resize width' : 'لبه کناری را بکشید تا عرض ویجت تغییر کند'}
                      className="hidden lg:flex items-center justify-center absolute top-10 bottom-4 right-0 w-2.5 cursor-ew-resize group/hrz z-10"
                    >
                      <span className="w-1 h-10 rounded-sm bg-transparent group-hover/hrz:bg-indigo-500/70 transition-colors" />
                    </div>
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      onPointerDown={(e) => handleStartWidgetResize(e, w, 'left')}
                      title={isEn ? 'Drag edge horizontally to resize width' : 'لبه کناری را بکشید تا عرض ویجت تغییر کند'}
                      className="hidden lg:flex items-center justify-center absolute top-10 bottom-4 left-0 w-2.5 cursor-ew-resize group/hlz z-10"
                    >
                      <span className="w-1 h-10 rounded-sm bg-transparent group-hover/hlz:bg-indigo-500/70 transition-colors" />
                    </div>
                    <div
                      role="separator"
                      aria-orientation="horizontal"
                      onPointerDown={(e) => handleStartWidgetResize(e, w, 'bottom')}
                      onDoubleClick={() => {
                        if (w.minHeightPx) {
                          handleUpdateWidget(w.instanceId, { minHeightPx: undefined }, false);
                        }
                      }}
                      title={
                        isEn
                          ? 'Drag bottom edge to resize height (double-click to reset)'
                          : 'لبه پایینی را بکشید تا ارتفاع تغییر کند (دابل‌کلیک برای بازنشانی)'
                      }
                      className="flex items-center justify-center absolute bottom-0 left-4 right-4 h-2.5 cursor-ns-resize group/hbz z-10"
                    >
                      <span className="h-1 w-12 rounded-sm bg-transparent group-hover/hbz:bg-indigo-500/70 transition-colors" />
                    </div>
                    <div
                      onPointerDown={(e) => handleStartWidgetResize(e, w, 'corner')}
                      title={
                        isEn
                          ? 'Drag corner to resize width & height'
                          : 'گوشه را بکشید تا عرض و ارتفاع تغییر کند'
                      }
                      className={`hidden lg:flex items-end justify-center absolute bottom-0.5 ${
                        isEn ? 'right-0.5 cursor-nwse-resize' : 'left-0.5 cursor-nesw-resize'
                      } w-4 h-4 z-20 opacity-40 group-hover/card:opacity-100 transition-opacity`}
                    >
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 10 10"
                        className={`${isLightMode ? 'text-slate-500' : 'text-slate-400'} ${isEn ? '' : '-scale-x-100'}`}
                        aria-hidden="true"
                      >
                        <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Universal Modal-Compliant Widget Catalog */}
      <HomeWidgetCatalogModal
        isOpen={isCatalogOpen}
        isLightMode={isLightMode}
        isEn={isEn}
        permissions={permissions}
        existingWidgetIds={widgetIdsInUse}
        fortigateConnectors={fortigateConnectors}
        sdpConnectors={sdpConnectors}
        imagicleConnectors={imagicleConnectors}
        onAddWidget={handleAddWidget}
        onClose={() => setIsCatalogOpen(false)}
        onMinimize={handleMinimizeCatalog}
      />
    </div>
  );
};
