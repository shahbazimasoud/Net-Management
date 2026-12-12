import {
  AuditReportScheduleConfig,
  AuditEmailTicketingConfig,
  AuditEmailAssetsConfig,
  sanitizeAuditEmailTicketingConfig,
  sanitizeAuditEmailAssetsConfig,
} from './db';
import {
  listAvailableSdpConnectors,
  fetchSdpTicketsReport,
  fetchSdpAssetsOverview,
  getManageEngineAssetsOverviewFromDb,
  SdpAssetItem,
} from './manageEngineSdpService';
import type { SdpReportTicketMetric, SdpReportTechnicianMetric } from '../src/types';

function escapeHtmlSafe(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeEmailHeaderValue(raw: unknown, fallback: string): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 200);
  return cleaned || fallback;
}

function escapeCsvCellSafe(raw: unknown): string {
  let s = String(raw ?? '').replace(/\r?\n/g, ' ');
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

function formatDurationMsCompact(ms: number | null | undefined, isEn: boolean): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) {
    return isEn ? '—' : '—';
  }
  const totalSec = Math.round(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return isEn ? `${days}d ${hours}h` : `${days} روز ${hours} ساعت`;
  if (hours > 0) return isEn ? `${hours}h ${mins}m` : `${hours} ساعت ${mins} دقیقه`;
  if (mins > 0) return isEn ? `${mins}m` : `${mins} دقیقه`;
  return isEn ? `${totalSec}s` : `${totalSec} ثانیه`;
}

const TICKETING_RANGE_LABELS: Record<string, { en: string; fa: string }> = {
  today: { en: 'Today', fa: 'امروز' },
  yesterday: { en: 'Yesterday', fa: 'دیروز' },
  '7d': { en: 'Last 7 Days', fa: '۷ روز گذشته' },
  '14d': { en: 'Last 14 Days', fa: '۱۴ روز گذشته' },
  '30d': { en: 'Last 1 Month (30d)', fa: '۱ ماه گذشته' },
  '60d': { en: 'Last 2 Months (60d)', fa: '۲ ماه گذشته' },
  '90d': { en: 'Last 3 Months (90d)', fa: '۳ ماه گذشته' },
  '180d': { en: 'Last 6 Months (180d)', fa: '۶ ماه گذشته' },
  '270d': { en: 'Last 9 Months (270d)', fa: '۹ ماه گذشته' },
  '1y': { en: 'Last 1 Year', fa: '۱ سال گذشته' },
  '2y': { en: 'Last 2 Years', fa: '۲ سال گذشته' },
  all: { en: 'All Available', fa: 'همه تیکت‌های در دسترس' },
  custom: { en: 'Custom Range', fa: 'بازه سفارشی' },
};

export interface SdpTicketingEmailReportBundle {
  subject: string;
  emailBodyHtml: string;
  attachmentHtml: string;
  attachmentFilename: string;
  attachmentCsv: string;
  csvFilename: string;
  totalTickets: number;
  summary: {
    totalEvents: number;
    portalEvents: number;
    commandEvents: number;
    serverCommandEvents: number;
    criticalCount: number;
    warningCount: number;
    failedCount: number;
    categoryCounts: Record<string, number>;
    ticketingSummary: {
      connectorName: string;
      rangeLabel: string;
      totalTickets: number;
      resolvedClosedCount: number;
      activeCount: number;
      overdueCount: number;
      reopenedCount: number;
      techniciansCount: number;
      surveySatisfiedPct: number;
    };
  };
}

export interface SdpAssetsEmailReportBundle {
  subject: string;
  emailBodyHtml: string;
  attachmentHtml: string;
  attachmentFilename: string;
  attachmentCsv: string;
  csvFilename: string;
  totalAssets: number;
  summary: {
    totalEvents: number;
    portalEvents: number;
    commandEvents: number;
    serverCommandEvents: number;
    criticalCount: number;
    warningCount: number;
    failedCount: number;
    categoryCounts: Record<string, number>;
    assetsSummary: {
      connectorName: string;
      dataSourceLabel: string;
      totalAssets: number;
      inUseCount: number;
      inStoreCount: number;
      underRepairCount: number;
      assignedCount: number;
      unassignedCount: number;
      warrantyExpiredCount: number;
      warrantyExpiringSoonCount: number;
    };
  };
}

/**
 * Generates an authentic live ManageEngine ServiceDesk Plus Ticketing scheduled email bundle
 * (executive HTML email body + standalone HTML report + optional CSV attachment).
 * Never generates fake or simulated data.
 */
export async function generateSdpTicketingEmailReportBundle(options: {
  config: AuditReportScheduleConfig;
  isEn: boolean;
  generatedBy?: string;
  generatedByRole?: string;
  smtpSenderEmail?: string;
}): Promise<SdpTicketingEmailReportBundle> {
  const { config, isEn, generatedBy = 'Scheduled Report Daemon', smtpSenderEmail = '' } = options;
  const tCfg: AuditEmailTicketingConfig = sanitizeAuditEmailTicketingConfig(config.ticketingConfig);

  const connectors = await listAvailableSdpConnectors();
  const healthy = connectors.filter((c) => c.lastTestStatus === 'ok');
  const targetConnector = tCfg.connectorId
    ? connectors.find((c) => c.id === tCfg.connectorId)
    : healthy[0] || connectors[0];

  if (!targetConnector) {
    const err = new Error(
      isEn
        ? 'No ManageEngine ServiceDesk Plus connector is configured. Please configure a ServiceDesk Plus integration first.'
        : 'هیچ اتصال‌دهنده ManageEngine ServiceDesk Plus پیکربندی نشده است. لطفاً ابتدا اتصال ServiceDesk Plus را در تنظیمات ثبت کنید.'
    );
    (err as any).errorEn =
      'No ManageEngine ServiceDesk Plus connector is configured. Please configure a ServiceDesk Plus integration first.';
    (err as any).errorFa =
      'هیچ اتصال‌دهنده ManageEngine ServiceDesk Plus پیکربندی نشده است. لطفاً ابتدا اتصال ServiceDesk Plus را در تنظیمات ثبت کنید.';
    throw err;
  }

  const report = await fetchSdpTicketsReport({
    connectorId: targetConnector.id,
    dateField: tCfg.dateField,
    dateRangePreset: tCfg.dateRangePreset,
    dateFrom: tCfg.dateRangePreset === 'custom' ? tCfg.dateFrom || undefined : undefined,
    dateTo: tCfg.dateRangePreset === 'custom' ? tCfg.dateTo || undefined : undefined,
    technicians: tCfg.technicians && tCfg.technicians.length > 0 ? tCfg.technicians : undefined,
    statuses: tCfg.statuses && tCfg.statuses.length > 0 ? tCfg.statuses : undefined,
    priorities: tCfg.priorities && tCfg.priorities.length > 0 ? tCfg.priorities : undefined,
    groups: tCfg.groups && tCfg.groups.length > 0 ? tCfg.groups : undefined,
    search: tCfg.search || undefined,
    hideClosed: Boolean(tCfg.hideClosed),
    overdueOnly: Boolean(tCfg.overdueOnly),
    unassignedOnly: Boolean(tCfg.unassignedOnly),
    unansweredOnly: Boolean(tCfg.unansweredOnly),
  });

  const tickets: SdpReportTicketMetric[] = Array.isArray(report.ticketMetrics) ? report.ticketMetrics : [];
  const techList: SdpReportTechnicianMetric[] = (
    report.isComparisonMode && report.selectedTechnicianMetrics.length > 0
      ? report.selectedTechnicianMetrics
      : report.technicianMetrics
  ) || [];

  const totalTickets = tickets.length;
  const resolvedClosedCount = tickets.filter((t) => t.isClosed).length;
  const activeCount = Math.max(0, totalTickets - resolvedClosedCount);
  const reopenedCount = tickets.filter((t) => t.isReopened).length;
  const overdueCount = techList.reduce((acc, tm) => acc + (Number(tm.overdueCount) || 0), 0);
  const unassignedCount = tickets.filter((t) => t.isUnassigned).length;
  const resolutionRatePct = totalTickets > 0 ? Math.round((resolvedClosedCount / totalTickets) * 1000) / 10 : 0;

  // Status & Priority breakdowns computed directly from authentic tickets
  const statusMap = new Map<string, number>();
  const priorityMap = new Map<string, number>();
  for (const t of tickets) {
    const st = t.statusName || (isEn ? 'Unknown' : 'نامشخص');
    statusMap.set(st, (statusMap.get(st) || 0) + 1);
    const pr = t.priorityName || (isEn ? 'Unspecified' : 'تعیین‌نشده');
    priorityMap.set(pr, (priorityMap.get(pr) || 0) + 1);
  }
  const statusRows = Array.from(statusMap.entries()).sort((a, b) => b[1] - a[1]);
  const priorityRows = Array.from(priorityMap.entries()).sort((a, b) => b[1] - a[1]);

  const dateStr = new Date().toISOString().substring(0, 10);
  const generatedTimeStr = new Date().toLocaleString(isEn ? 'en-US' : 'fa-IR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const rangeMeta = TICKETING_RANGE_LABELS[tCfg.dateRangePreset] || TICKETING_RANGE_LABELS['7d'];
  const rangeLabel =
    tCfg.dateRangePreset === 'custom' && (tCfg.dateFrom || tCfg.dateTo)
      ? `${tCfg.dateFrom || '...'} → ${tCfg.dateTo || '...'}`
      : isEn
      ? rangeMeta.en
      : rangeMeta.fa;

  const rawTitle =
    config.reportTitle && config.reportTitle.trim()
      ? config.reportTitle.trim()
      : isEn
      ? 'ServiceDesk Plus Ticketing & HelpDesk Analytics Report'
      : 'گزارش زمان‌بندی‌شده تیکتینگ و عملکرد هلپ‌دسک (ServiceDesk Plus)';

  const subject = sanitizeEmailHeaderValue(
    `${rawTitle} [${dateStr}]`,
    `[NetTopology] ServiceDesk Ticketing Report [${dateStr}]`
  );
  const attachmentFilename = `servicedesk_tickets_report_${dateStr}.html`;
  const csvFilename = `servicedesk_tickets_report_${dateStr}.csv`;

  const dir = isEn ? 'ltr' : 'rtl';
  const align = isEn ? 'left' : 'right';
  const oppAlign = isEn ? 'right' : 'left';
  const sec = tCfg.sections;

  const activeFiltersBadges: string[] = [];
  if (tCfg.technicians?.length) {
    activeFiltersBadges.push(
      isEn ? `Technicians: ${tCfg.technicians.length}` : `کارشناسان: ${tCfg.technicians.length}`
    );
  }
  if (tCfg.statuses?.length) {
    activeFiltersBadges.push(isEn ? `Statuses: ${tCfg.statuses.length}` : `وضعیت‌ها: ${tCfg.statuses.length}`);
  }
  if (tCfg.priorities?.length) {
    activeFiltersBadges.push(
      isEn ? `Priorities: ${tCfg.priorities.length}` : `اولویت‌ها: ${tCfg.priorities.length}`
    );
  }
  if (tCfg.groups?.length) {
    activeFiltersBadges.push(isEn ? `Groups: ${tCfg.groups.length}` : `گروه‌ها: ${tCfg.groups.length}`);
  }
  if (tCfg.hideClosed) activeFiltersBadges.push(isEn ? 'Open/Active Only' : 'فقط تیکت‌های باز');
  if (tCfg.overdueOnly) activeFiltersBadges.push(isEn ? 'Overdue Only' : 'فقط دارای تاخیر SLA');
  if (tCfg.unassignedOnly) activeFiltersBadges.push(isEn ? 'Unassigned Only' : 'فقط بدون کارشناس');
  if (tCfg.unansweredOnly) activeFiltersBadges.push(isEn ? 'Unanswered Only' : 'فقط بی‌پاسخ');
  if (tCfg.search) activeFiltersBadges.push(isEn ? `Search: "${tCfg.search}"` : `جستجو: «${tCfg.search}»`);

  const buildHtmlDoc = (forAttachment: boolean): string => {
    const maxRows = forAttachment ? tCfg.maxTicketRows || 60 : Math.min(20, tCfg.maxTicketRows || 20);
    const displayTickets = tickets.slice(0, maxRows);
    const displayTechs = [...techList]
      .sort((a, b) => b.totalTickets - a.totalTickets)
      .slice(0, forAttachment ? 40 : 12);
    const displayTags = (report.tagMetrics || []).slice(0, forAttachment ? 25 : 10);
    const displayReopened = (report.reopenedTickets || []).slice(0, forAttachment ? 30 : 10);
    const displayTopTime = (report.topTimeConsumingTickets || []).slice(0, forAttachment ? 25 : 8);

    const kpiHtml = sec.executiveKpis
      ? `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 18px;">
        <tr>
          <td width="25%" style="padding: 5px;">
            <div style="background: #172554; border: 1px solid #1d4ed8; border-radius: 10px; padding: 13px; text-align: center;">
              <div style="color: #93c5fd; font-size: 11px; font-weight: 700;">${isEn ? 'TOTAL TICKETS' : 'کل تیکت‌ها'}</div>
              <div style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 5px 0 2px 0;">${totalTickets.toLocaleString()}</div>
              <div style="color: #bfdbfe; font-size: 10px;">${isEn ? `${report.summary.avgTicketsPerDay.toFixed(1)} / day` : `${report.summary.avgTicketsPerDay.toFixed(1)} تیکت در روز`}</div>
            </div>
          </td>
          <td width="25%" style="padding: 5px;">
            <div style="background: #064e3b; border: 1px solid #047857; border-radius: 10px; padding: 13px; text-align: center;">
              <div style="color: #6ee7b7; font-size: 11px; font-weight: 700;">${isEn ? 'RESOLVED / CLOSED' : 'بسته / حل‌شده'}</div>
              <div style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 5px 0 2px 0;">${resolvedClosedCount.toLocaleString()}</div>
              <div style="color: #a7f3d0; font-size: 10px;">${resolutionRatePct}% ${isEn ? 'closure rate' : 'نرخ حل'}</div>
            </div>
          </td>
          <td width="25%" style="padding: 5px;">
            <div style="background: #451a03; border: 1px solid #b45309; border-radius: 10px; padding: 13px; text-align: center;">
              <div style="color: #fcd34d; font-size: 11px; font-weight: 700;">${isEn ? 'ACTIVE / UNASSIGNED' : 'باز / بدون کارشناس'}</div>
              <div style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 5px 0 2px 0;">${activeCount.toLocaleString()}</div>
              <div style="color: #fde68a; font-size: 10px;">${unassignedCount.toLocaleString()} ${isEn ? 'unassigned' : 'بدون کارشناس'}</div>
            </div>
          </td>
          <td width="25%" style="padding: 5px;">
            <div style="background: #4c0519; border: 1px solid #be123c; border-radius: 10px; padding: 13px; text-align: center;">
              <div style="color: #fda4af; font-size: 11px; font-weight: 700;">${isEn ? 'OVERDUE / REOPENED' : 'تاخیر SLA / بازگشایی'}</div>
              <div style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 5px 0 2px 0;">${overdueCount.toLocaleString()}</div>
              <div style="color: #fecdd3; font-size: 10px;">${reopenedCount.toLocaleString()} ${isEn ? 'reopened' : 'بازگشایی‌شده'}</div>
            </div>
          </td>
        </tr>
      </table>
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 18px; background: #1e293b; border: 1px solid #334155; border-radius: 10px;">
        <tr>
          <td style="padding: 10px 14px; font-size: 12px; color: #cbd5e1;">
            <strong style="color: #38bdf8;">${isEn ? 'Avg First Response:' : 'میانگین اولین پاسخ:'}</strong>
            ${escapeHtmlSafe(formatDurationMsCompact(report.summary.avgFirstResponseLatencyMsAll, isEn))}
            &nbsp;&nbsp;|&nbsp;&nbsp;
            <strong style="color: #34d399;">${isEn ? 'Avg Resolution:' : 'میانگین زمان حل:'}</strong>
            ${escapeHtmlSafe(formatDurationMsCompact(report.summary.avgResolutionMsAll, isEn))}
            &nbsp;&nbsp;|&nbsp;&nbsp;
            <strong style="color: #c084fc;">${isEn ? 'Worklog Coverage:' : 'پوشش کارکرد (Worklog):'}</strong>
            ${report.summary.worklogCoverageAllPct.toFixed(1)}% (${report.summary.totalWorklogEntriesAll.toLocaleString()} ${isEn ? 'entries' : 'ثبت'})
            &nbsp;&nbsp;|&nbsp;&nbsp;
            <strong style="color: #fbbf24;">${isEn ? 'CSAT:' : 'رضایت نظرسنجی:'}</strong>
            ${report.summary.surveyRespondedAll > 0 ? `${report.summary.surveySatisfiedSelectedPct.toFixed(1)}% (${report.summary.surveyRespondedAll})` : isEn ? 'N/A' : 'ثبت نشده'}
          </td>
        </tr>
      </table>`
      : '';

    const techTableHtml =
      sec.technicianRanking && displayTechs.length > 0
        ? `
      <div style="margin-bottom: 20px;">
        <h3 style="color: #e2e8f0; font-size: 14px; margin: 0 0 10px 0; border-${align}: 3px solid #8b5cf6; padding-${align}: 10px;">
          ${isEn ? 'Technician Performance Ranking' : 'رتبه‌بندی عملکرد کارشناسان (تکنسین‌ها)'}
        </h3>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
          <thead>
            <tr style="background: #1e293b; color: #94a3b8; font-size: 11px;">
              <th style="padding: 9px 10px; text-align: ${align};">${isEn ? 'Technician' : 'کارشناس'}</th>
              <th style="padding: 9px 8px; text-align: center;">${isEn ? 'Total' : 'کل'}</th>
              <th style="padding: 9px 8px; text-align: center;">${isEn ? 'Resolved' : 'حل‌شده'}</th>
              <th style="padding: 9px 8px; text-align: center;">${isEn ? 'Active' : 'باز'}</th>
              <th style="padding: 9px 8px; text-align: center;">${isEn ? 'Overdue' : 'تاخیر'}</th>
              <th style="padding: 9px 8px; text-align: center;">${isEn ? 'Rate %' : 'نرخ حل'}</th>
              <th style="padding: 9px 10px; text-align: ${oppAlign};">${isEn ? 'Worklog Time' : 'زمان کارکرد'}</th>
            </tr>
          </thead>
          <tbody>
            ${displayTechs
              .map(
                (tm, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                <td style="padding: 8px 10px; color: #f8fafc; font-size: 12px; font-weight: 600;">${escapeHtmlSafe(tm.technicianName)}</td>
                <td style="padding: 8px 8px; color: #e2e8f0; font-size: 12px; text-align: center; font-weight: 700;">${tm.totalTickets.toLocaleString()}</td>
                <td style="padding: 8px 8px; color: #34d399; font-size: 12px; text-align: center;">${tm.resolvedCount.toLocaleString()}</td>
                <td style="padding: 8px 8px; color: #fbbf24; font-size: 12px; text-align: center;">${tm.activeCount.toLocaleString()}</td>
                <td style="padding: 8px 8px; color: ${tm.overdueCount > 0 ? '#fb7185' : '#64748b'}; font-size: 12px; text-align: center; font-weight: 700;">${tm.overdueCount.toLocaleString()}</td>
                <td style="padding: 8px 8px; color: #38bdf8; font-size: 12px; text-align: center;">${tm.resolutionRatePct.toFixed(1)}%</td>
                <td style="padding: 8px 10px; color: #cbd5e1; font-size: 11px; text-align: ${oppAlign};">${escapeHtmlSafe(formatDurationMsCompact(tm.totalWorklogTimeMs, isEn))}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
        : '';

    const breakdownHtml =
      sec.statusAndPriorityBreakdown && (statusRows.length > 0 || priorityRows.length > 0)
        ? `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 20px;">
        <tr>
          <td width="50%" valign="top" style="padding-${oppAlign}: 8px;">
            <h3 style="color: #e2e8f0; font-size: 13px; margin: 0 0 8px 0; border-${align}: 3px solid #06b6d4; padding-${align}: 8px;">
              ${isEn ? 'Tickets by Status' : 'تفکیک بر اساس وضعیت'}
            </h3>
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
              ${statusRows
                .slice(0, 10)
                .map(
                  ([st, cnt], idx) => `
                <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                  <td style="padding: 7px 10px; color: #e2e8f0; font-size: 12px;">${escapeHtmlSafe(st)}</td>
                  <td style="padding: 7px 10px; color: #38bdf8; font-size: 12px; font-weight: 700; text-align: ${oppAlign};">${cnt.toLocaleString()} (${totalTickets > 0 ? Math.round((cnt / totalTickets) * 100) : 0}%)</td>
                </tr>`
                )
                .join('')}
            </table>
          </td>
          <td width="50%" valign="top" style="padding-${align}: 8px;">
            <h3 style="color: #e2e8f0; font-size: 13px; margin: 0 0 8px 0; border-${align}: 3px solid #f59e0b; padding-${align}: 8px;">
              ${isEn ? 'Tickets by Priority' : 'تفکیک بر اساس اولویت'}
            </h3>
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
              ${priorityRows
                .slice(0, 10)
                .map(
                  ([pr, cnt], idx) => `
                <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                  <td style="padding: 7px 10px; color: #e2e8f0; font-size: 12px;">${escapeHtmlSafe(pr)}</td>
                  <td style="padding: 7px 10px; color: #fbbf24; font-size: 12px; font-weight: 700; text-align: ${oppAlign};">${cnt.toLocaleString()} (${totalTickets > 0 ? Math.round((cnt / totalTickets) * 100) : 0}%)</td>
                </tr>`
                )
                .join('')}
            </table>
          </td>
        </tr>
      </table>`
        : '';

    const tagsHtml =
      sec.tagsSummary && displayTags.length > 0
        ? `
      <div style="margin-bottom: 20px;">
        <h3 style="color: #e2e8f0; font-size: 14px; margin: 0 0 8px 0; border-${align}: 3px solid #10b981; padding-${align}: 10px;">
          ${isEn ? 'Top Ticket Tags' : 'پرتکرارترین برچسب‌های تیکت (Tags)'}
        </h3>
        <div style="background: #0f172a; border: 1px solid #334155; border-radius: 10px; padding: 12px;">
          ${displayTags
            .map(
              (tg) =>
                `<span style="display:inline-block; margin: 3px; padding: 4px 10px; border-radius: 999px; background: #1e293b; border: 1px solid #475569; color: #e2e8f0; font-size: 11px;"><strong>${escapeHtmlSafe(tg.tagName)}</strong>: ${tg.ticketCount.toLocaleString()} (${tg.shareOfAllTicketsPct.toFixed(1)}%)</span>`
            )
            .join('')}
        </div>
      </div>`
        : '';

    const reopenedHtml =
      sec.overdueAndReopened && displayReopened.length > 0
        ? `
      <div style="margin-bottom: 20px;">
        <h3 style="color: #fda4af; font-size: 14px; margin: 0 0 10px 0; border-${align}: 3px solid #f43f5e; padding-${align}: 10px;">
          ${isEn ? 'Reopened Tickets Alert' : 'تیکت‌های بازگشایی‌شده (Reopened)'}
        </h3>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #881337;">
          <thead>
            <tr style="background: #2c0b16; color: #fda4af; font-size: 11px;">
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'ID' : 'شناسه'}</th>
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'Subject' : 'موضوع'}</th>
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'Technician' : 'کارشناس'}</th>
              <th style="padding: 8px 10px; text-align: center;">${isEn ? 'Reopens' : 'دفعات بازگشایی'}</th>
            </tr>
          </thead>
          <tbody>
            ${displayReopened
              .map(
                (t, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#1b0d14'}; border-bottom: 1px solid #3f1320;">
                <td style="padding: 7px 10px; color: #fda4af; font-family: monospace; font-size: 11px;">#${escapeHtmlSafe(t.displayId || t.id)}</td>
                <td style="padding: 7px 10px; color: #f8fafc; font-size: 12px;">${escapeHtmlSafe(t.subject)}</td>
                <td style="padding: 7px 10px; color: #cbd5e1; font-size: 11px;">${escapeHtmlSafe(t.technicianName)}</td>
                <td style="padding: 7px 10px; color: #fb7185; font-size: 12px; font-weight: 700; text-align: center;">${t.reopenedCount}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
        : '';

    const topTimeHtml =
      sec.topTimeConsuming && displayTopTime.length > 0
        ? `
      <div style="margin-bottom: 20px;">
        <h3 style="color: #e2e8f0; font-size: 14px; margin: 0 0 10px 0; border-${align}: 3px solid #f59e0b; padding-${align}: 10px;">
          ${isEn ? 'Most Time-Consuming Tickets' : 'زمان‌برترین تیکت‌ها'}
        </h3>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
          <thead>
            <tr style="background: #1e293b; color: #94a3b8; font-size: 11px;">
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'ID' : 'شناسه'}</th>
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'Subject' : 'موضوع'}</th>
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'Technician' : 'کارشناس'}</th>
              <th style="padding: 8px 10px; text-align: ${oppAlign};">${isEn ? 'Time Spent' : 'زمان صرف‌شده'}</th>
            </tr>
          </thead>
          <tbody>
            ${displayTopTime
              .map(
                (t, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                <td style="padding: 7px 10px; color: #fbbf24; font-family: monospace; font-size: 11px;">#${escapeHtmlSafe(t.displayId || t.id)}</td>
                <td style="padding: 7px 10px; color: #f8fafc; font-size: 12px;">${escapeHtmlSafe(t.subject)}</td>
                <td style="padding: 7px 10px; color: #cbd5e1; font-size: 11px;">${escapeHtmlSafe(t.technicianName)}</td>
                <td style="padding: 7px 10px; color: #fde68a; font-size: 12px; font-weight: 700; text-align: ${oppAlign};">${escapeHtmlSafe(formatDurationMsCompact(t.effectiveTimeSpentMs || t.resolutionDurationMs, isEn))}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
        : '';

    const ticketsTableHtml =
      sec.recentTicketsTable && displayTickets.length > 0
        ? `
      <div style="margin-bottom: 18px;">
        <h3 style="color: #e2e8f0; font-size: 14px; margin: 0 0 10px 0; border-${align}: 3px solid #38bdf8; padding-${align}: 10px;">
          ${isEn ? `Tickets List (${displayTickets.length} of ${totalTickets})` : `فهرست تیکت‌ها (${displayTickets.length} از ${totalTickets})`}
        </h3>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
          <thead>
            <tr style="background: #1e293b; color: #94a3b8; font-size: 11px;">
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'ID' : 'شناسه'}</th>
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'Subject' : 'موضوع'}</th>
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'Status' : 'وضعیت'}</th>
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'Technician' : 'کارشناس'}</th>
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'Requester' : 'درخواست‌کننده'}</th>
              <th style="padding: 8px 8px; text-align: ${oppAlign};">${isEn ? 'Created' : 'تاریخ ثبت'}</th>
            </tr>
          </thead>
          <tbody>
            ${displayTickets
              .map(
                (t, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                <td style="padding: 7px 8px; color: #38bdf8; font-family: monospace; font-size: 11px;">#${escapeHtmlSafe(t.displayId || t.id)}</td>
                <td style="padding: 7px 8px; color: #f8fafc; font-size: 11px; font-weight: 600;">${escapeHtmlSafe(t.subject)}</td>
                <td style="padding: 7px 8px; color: ${t.isClosed ? '#34d399' : '#fbbf24'}; font-size: 11px;">${escapeHtmlSafe(t.statusName)}</td>
                <td style="padding: 7px 8px; color: #cbd5e1; font-size: 11px;">${escapeHtmlSafe(t.technicianName)}</td>
                <td style="padding: 7px 8px; color: #94a3b8; font-size: 11px;">${escapeHtmlSafe(t.requesterName)}</td>
                <td style="padding: 7px 8px; color: #94a3b8; font-size: 10px; text-align: ${oppAlign};">${escapeHtmlSafe(t.createdDisplay || t.createdAt || '—')}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
        : '';

    const notesHtml = tCfg.notes
      ? `
      <div style="margin-bottom: 18px; padding: 12px 14px; background: #1e293b; border-${align}: 4px solid #8b5cf6; border-radius: 8px;">
        <div style="color: #c4b5fd; font-size: 11px; font-weight: 700; margin-bottom: 4px;">${isEn ? 'MANAGEMENT NOTES' : 'یادداشت مدیریتی'}</div>
        <div style="color: #e2e8f0; font-size: 12px; line-height: 1.6;">${escapeHtmlSafe(tCfg.notes)}</div>
      </div>`
      : '';

    const attachmentNoticeHtml =
      !forAttachment && (tCfg.attachHtml !== false || tCfg.attachCsv)
        ? `
      <div style="margin-top: 16px; padding: 12px 14px; background: #172554; border: 1px solid #1d4ed8; border-radius: 10px; font-size: 12px; color: #bfdbfe;">
        <strong style="color: #ffffff;">${isEn ? 'Attached Files:' : 'فایل‌های پیوست:'}</strong>
        ${tCfg.attachHtml !== false ? `<span style="font-family: monospace; color: #7dd3fc;">${escapeHtmlSafe(attachmentFilename)}</span>` : ''}
        ${tCfg.attachHtml !== false && tCfg.attachCsv ? ' &nbsp;+&nbsp; ' : ''}
        ${tCfg.attachCsv ? `<span style="font-family: monospace; color: #6ee7b7;">${escapeHtmlSafe(csvFilename)}</span>` : ''}
      </div>`
        : '';

    return `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlSafe(rawTitle)}</title>
</head>
<body style="margin:0; padding:0; background:#020617; color:#f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, sans-serif; direction:${dir};">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#020617; padding: 20px 12px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: ${forAttachment ? '1100px' : '780px'}; background:#0b1220; border: 1px solid #1e293b; border-radius: 14px; overflow: hidden;">
          <tr>
            <td style="background: linear-gradient(135deg, #1e1b4b 0%, #0f172a 60%, #164e63 100%); padding: 22px 24px; border-bottom: 1px solid #334155;">
              <div style="margin-bottom: 8px;">
                <span style="display:inline-block; background: rgba(139, 92, 246, 0.2); color: #ddd6fe; border: 1px solid rgba(139, 92, 246, 0.4); padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;">
                  ${isEn ? 'SERVICEDESK PLUS TICKETING' : 'گزارش تیکتینگ هلپ‌دسک'}
                </span>
                <span style="display:inline-block; background: rgba(56, 189, 248, 0.16); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.35); padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; margin: 0 6px;">
                  ${escapeHtmlSafe(rangeLabel)}
                </span>
              </div>
              <h1 style="margin: 0 0 6px 0; font-size: 20px; color: #ffffff; font-weight: 800;">${escapeHtmlSafe(rawTitle)}</h1>
              <div style="font-size: 12px; color: #94a3b8;">
                ${isEn ? 'Connector:' : 'سرور متصل:'} <strong style="color: #e2e8f0;">${escapeHtmlSafe(report.connector.name)}</strong>
                &nbsp;•&nbsp;
                ${isEn ? 'Generated:' : 'زمان تولید:'} <strong style="color: #38bdf8;">${escapeHtmlSafe(generatedTimeStr)}</strong>
                &nbsp;•&nbsp;
                ${isEn ? 'By:' : 'توسط:'} <strong style="color: #cbd5e1;">${escapeHtmlSafe(generatedBy)}</strong>
              </div>
              ${
                activeFiltersBadges.length > 0
                  ? `<div style="margin-top: 10px;">${activeFiltersBadges
                      .map(
                        (b) =>
                          `<span style="display:inline-block; margin: 2px; padding: 2px 8px; border-radius: 6px; background: rgba(15,23,42,0.7); border: 1px solid #334155; color: #cbd5e1; font-size: 10px;">${escapeHtmlSafe(b)}</span>`
                      )
                      .join('')}</div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 22px;">
              ${kpiHtml}
              ${notesHtml}
              ${techTableHtml}
              ${breakdownHtml}
              ${tagsHtml}
              ${reopenedHtml}
              ${topTimeHtml}
              ${ticketsTableHtml}
              ${attachmentNoticeHtml}
            </td>
          </tr>
          <tr>
            <td style="padding: 14px 22px; background: #070d19; border-top: 1px solid #1e293b; font-size: 11px; color: #64748b; text-align: center;">
              ${escapeHtmlSafe(smtpSenderEmail || 'NetTopology Core Gateway')} • ${isEn ? 'Live ManageEngine ServiceDesk Plus Data' : 'داده‌های زنده و واقعی ManageEngine ServiceDesk Plus'}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  };

  // Build CSV attachment with UTF-8 BOM & formula neutralization
  const csvHeader = [
    'Ticket ID',
    'Subject',
    'Status',
    'Priority',
    'Technician',
    'Requester',
    'Group',
    'Category',
    'Created',
    'Reopened',
    'Worklog Entries',
    'Worklog Minutes',
    'Tags',
  ];
  const csvRows = [
    csvHeader.map(escapeCsvCellSafe).join(','),
    ...tickets.slice(0, 1000).map((t) =>
      [
        t.displayId || t.id,
        t.subject,
        t.statusName,
        t.priorityName,
        t.technicianName,
        t.requesterName,
        t.groupName,
        t.category,
        t.createdDisplay || t.createdAt || '',
        t.isReopened ? `Yes (${t.reopenedCount})` : 'No',
        t.worklogEntriesCount,
        Math.round((t.worklogTimeMs || 0) / 60000),
        (t.tags || []).join('; '),
      ]
        .map(escapeCsvCellSafe)
        .join(',')
    ),
  ];
  const attachmentCsv = '\uFEFF' + csvRows.join('\n');

  return {
    subject,
    emailBodyHtml: buildHtmlDoc(false),
    attachmentHtml: buildHtmlDoc(true),
    attachmentFilename,
    attachmentCsv,
    csvFilename,
    totalTickets,
    summary: {
      totalEvents: totalTickets,
      portalEvents: 0,
      commandEvents: 0,
      serverCommandEvents: 0,
      criticalCount: overdueCount,
      warningCount: reopenedCount,
      failedCount: 0,
      categoryCounts: Object.fromEntries(statusRows.slice(0, 8)),
      ticketingSummary: {
        connectorName: report.connector.name,
        rangeLabel,
        totalTickets,
        resolvedClosedCount,
        activeCount,
        overdueCount,
        reopenedCount,
        techniciansCount: techList.length,
        surveySatisfiedPct: Number(report.summary.surveySatisfiedSelectedPct || 0),
      },
    },
  };
}

/**
 * Generates an authentic live ManageEngine ServiceDesk Plus Assets scheduled email bundle
 * (executive HTML email body + standalone HTML report + optional CSV attachment).
 * Never generates fake or simulated data.
 */
export async function generateSdpAssetsEmailReportBundle(options: {
  config: AuditReportScheduleConfig;
  isEn: boolean;
  generatedBy?: string;
  generatedByRole?: string;
  smtpSenderEmail?: string;
}): Promise<SdpAssetsEmailReportBundle> {
  const { config, isEn, generatedBy = 'Scheduled Report Daemon', smtpSenderEmail = '' } = options;
  const aCfg: AuditEmailAssetsConfig = sanitizeAuditEmailAssetsConfig(config.assetsConfig);

  const connectors = await listAvailableSdpConnectors();
  const healthy = connectors.filter((c) => c.lastTestStatus === 'ok');
  const targetConnector = aCfg.connectorId
    ? connectors.find((c) => c.id === aCfg.connectorId)
    : healthy[0] || connectors[0];

  if (!targetConnector) {
    const err = new Error(
      isEn
        ? 'No ManageEngine ServiceDesk Plus connector is configured. Please configure a ServiceDesk Plus integration first.'
        : 'هیچ اتصال‌دهنده ManageEngine ServiceDesk Plus پیکربندی نشده است. لطفاً ابتدا اتصال ServiceDesk Plus را در تنظیمات ثبت کنید.'
    );
    (err as any).errorEn =
      'No ManageEngine ServiceDesk Plus connector is configured. Please configure a ServiceDesk Plus integration first.';
    (err as any).errorFa =
      'هیچ اتصال‌دهنده ManageEngine ServiceDesk Plus پیکربندی نشده است. لطفاً ابتدا اتصال ServiceDesk Plus را در تنظیمات ثبت کنید.';
    throw err;
  }

  let payload = null as Awaited<ReturnType<typeof getManageEngineAssetsOverviewFromDb>>;
  if (aCfg.dataSourceMode !== 'live_sdp') {
    payload = await getManageEngineAssetsOverviewFromDb({
      connectorId: targetConnector.id,
      search: aCfg.search || undefined,
    });
  }

  if (!payload && aCfg.dataSourceMode === 'database_cache') {
    const err = new Error(
      isEn
        ? 'No synced assets snapshot exists in the PostgreSQL database yet. Please run an Assets sync or switch Data Source to Auto / Live SDP.'
        : 'هیچ نسخه همگام‌سازی‌شده‌ای از دارایی‌ها در دیتابیس PostgreSQL ثبت نشده است. لطفاً ابتدا همگام‌سازی دارایی‌ها را اجرا کنید یا منبع داده را روی خودکار / زنده قرار دهید.'
    );
    (err as any).errorEn = err.message;
    (err as any).errorFa =
      'هیچ نسخه همگام‌سازی‌شده‌ای از دارایی‌ها در دیتابیس PostgreSQL ثبت نشده است. لطفاً ابتدا همگام‌سازی دارایی‌ها را اجرا کنید یا منبع داده را روی خودکار / زنده قرار دهید.';
    throw err;
  }

  if (!payload) {
    payload = await fetchSdpAssetsOverview({
      connectorId: targetConnector.id,
      search: aCfg.search || undefined,
      maxAssets: 1000,
    });
  }

  const normalizeLowerSet = (list?: string[]) =>
    new Set((list || []).map((v) => String(v || '').trim().toLowerCase()).filter(Boolean));

  const typeSet = normalizeLowerSet(aCfg.assetTypes);
  const stateSet = normalizeLowerSet(aCfg.states);
  const deptSet = normalizeLowerSet(aCfg.departments);
  const siteSet = normalizeLowerSet(aCfg.sites);
  const userSet = normalizeLowerSet(aCfg.assignedUsers);

  const filteredAssets: SdpAssetItem[] = (payload.assets || []).filter((asset) => {
    if (typeSet.size > 0 && !typeSet.has(String(asset.assetType || '').trim().toLowerCase())) {
      return false;
    }
    if (
      stateSet.size > 0 &&
      !stateSet.has(String(asset.state?.name || '').trim().toLowerCase()) &&
      !stateSet.has(String(asset.state?.bucket || '').trim().toLowerCase())
    ) {
      return false;
    }
    const resolvedDept = String(asset.department || asset.assignedUser?.department || '').trim().toLowerCase();
    if (deptSet.size > 0 && !deptSet.has(resolvedDept)) {
      return false;
    }
    if (siteSet.size > 0 && !siteSet.has(String(asset.site || '').trim().toLowerCase())) {
      return false;
    }
    if (userSet.size > 0 && !userSet.has(String(asset.assignedUser?.name || '').trim().toLowerCase())) {
      return false;
    }
    if (aCfg.assignmentFilter === 'assigned' && !asset.assignedUser?.isAssigned) return false;
    if (aCfg.assignmentFilter === 'unassigned' && asset.assignedUser?.isAssigned) return false;
    if (aCfg.warrantyFilter === 'expired' && !asset.isWarrantyExpired) return false;
    if (aCfg.warrantyFilter === 'expiring_soon' && !asset.isWarrantyExpiringSoon) return false;
    if (aCfg.warrantyFilter === 'expired_or_soon' && !asset.isWarrantyExpired && !asset.isWarrantyExpiringSoon) {
      return false;
    }
    return true;
  });

  // Compute authentic filtered KPIs & aggregations
  const totalAssets = filteredAssets.length;
  let inUseCount = 0;
  let inStoreCount = 0;
  let underRepairCount = 0;
  let disposedCount = 0;
  let assignedCount = 0;
  let warrantyExpiredCount = 0;
  let warrantyExpiringSoonCount = 0;

  const stateCounts = new Map<string, number>();
  const typeCounts = new Map<string, number>();
  const deptCounts = new Map<string, number>();
  const holderCounts = new Map<string, { name: string; dept: string; count: number }>();

  for (const a of filteredAssets) {
    const bucket = a.state?.bucket || 'other';
    if (bucket === 'in_use') inUseCount++;
    else if (bucket === 'in_store') inStoreCount++;
    else if (bucket === 'repair') underRepairCount++;
    else if (bucket === 'disposed') disposedCount++;

    if (a.assignedUser?.isAssigned) {
      assignedCount++;
      const uName = a.assignedUser.name || (isEn ? 'Assigned User' : 'کاربر منتسب');
      const key = uName.toLowerCase();
      const prev = holderCounts.get(key) || {
        name: uName,
        dept: a.assignedUser.department || a.department || '—',
        count: 0,
      };
      prev.count++;
      holderCounts.set(key, prev);
    }

    if (a.isWarrantyExpired) warrantyExpiredCount++;
    if (a.isWarrantyExpiringSoon) warrantyExpiringSoonCount++;

    const stName = a.state?.name || (isEn ? 'Unknown' : 'نامشخص');
    stateCounts.set(stName, (stateCounts.get(stName) || 0) + 1);

    const tpName = a.assetType || a.productName || (isEn ? 'Unspecified' : 'تعیین‌نشده');
    typeCounts.set(tpName, (typeCounts.get(tpName) || 0) + 1);

    const dpName = a.department || a.assignedUser?.department || (isEn ? 'Unassigned Dept' : 'بدون واحد');
    deptCounts.set(dpName, (deptCounts.get(dpName) || 0) + 1);
  }

  const unassignedCount = Math.max(0, totalAssets - assignedCount);
  const stateRows = Array.from(stateCounts.entries()).sort((a, b) => b[1] - a[1]);
  const typeRows = Array.from(typeCounts.entries()).sort((a, b) => b[1] - a[1]);
  const deptRows = Array.from(deptCounts.entries()).sort((a, b) => b[1] - a[1]);
  const topHolders = Array.from(holderCounts.values()).sort((a, b) => b.count - a.count);
  const warrantyAlertAssets = filteredAssets.filter((a) => a.isWarrantyExpired || a.isWarrantyExpiringSoon);

  const dateStr = new Date().toISOString().substring(0, 10);
  const generatedTimeStr = new Date().toLocaleString(isEn ? 'en-US' : 'fa-IR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const dataSourceLabel =
    payload.dataSource === 'database_cache'
      ? isEn
        ? 'PostgreSQL Synced Snapshot'
        : 'اسنپ‌شات همگام‌شده دیتابیس'
      : isEn
      ? 'Live ServiceDesk Plus API'
      : 'دریافت زنده از ServiceDesk Plus';

  const rawTitle =
    config.reportTitle && config.reportTitle.trim()
      ? config.reportTitle.trim()
      : isEn
      ? 'ManageEngine ServiceDesk Plus Assets & Inventory Report'
      : 'گزارش زمان‌بندی‌شده دارایی‌ها و موجودی تجهیزات (ServiceDesk Assets)';

  const subject = sanitizeEmailHeaderValue(
    `${rawTitle} [${dateStr}]`,
    `[NetTopology] ServiceDesk Assets Report [${dateStr}]`
  );
  const attachmentFilename = `servicedesk_assets_report_${dateStr}.html`;
  const csvFilename = `servicedesk_assets_report_${dateStr}.csv`;

  const dir = isEn ? 'ltr' : 'rtl';
  const align = isEn ? 'left' : 'right';
  const oppAlign = isEn ? 'right' : 'left';
  const sec = aCfg.sections;

  const activeFiltersBadges: string[] = [];
  if (aCfg.assetTypes?.length) {
    activeFiltersBadges.push(isEn ? `Asset Types: ${aCfg.assetTypes.length}` : `انواع دارایی: ${aCfg.assetTypes.length}`);
  }
  if (aCfg.states?.length) {
    activeFiltersBadges.push(isEn ? `States: ${aCfg.states.length}` : `وضعیت‌ها: ${aCfg.states.length}`);
  }
  if (aCfg.departments?.length) {
    activeFiltersBadges.push(isEn ? `Departments: ${aCfg.departments.length}` : `واحدها: ${aCfg.departments.length}`);
  }
  if (aCfg.sites?.length) {
    activeFiltersBadges.push(isEn ? `Sites: ${aCfg.sites.length}` : `سایت‌ها: ${aCfg.sites.length}`);
  }
  if (aCfg.assignedUsers?.length) {
    activeFiltersBadges.push(isEn ? `Holders: ${aCfg.assignedUsers.length}` : `دارندگان: ${aCfg.assignedUsers.length}`);
  }
  if (aCfg.assignmentFilter === 'assigned') {
    activeFiltersBadges.push(isEn ? 'Assigned Only' : 'فقط تحویل‌شده به کاربران');
  } else if (aCfg.assignmentFilter === 'unassigned') {
    activeFiltersBadges.push(isEn ? 'Unassigned Only' : 'فقط بدون تحویل‌گیرنده');
  }
  if (aCfg.warrantyFilter && aCfg.warrantyFilter !== 'all') {
    activeFiltersBadges.push(
      aCfg.warrantyFilter === 'expired'
        ? isEn
          ? 'Warranty Expired'
          : 'گارانتی منقضی‌شده'
        : aCfg.warrantyFilter === 'expiring_soon'
        ? isEn
          ? 'Warranty Expiring Soon'
          : 'گارانتی رو به اتمام'
        : isEn
        ? 'Warranty Expired / Soon'
        : 'گارانتی منقضی یا رو به اتمام'
    );
  }
  if (aCfg.search) activeFiltersBadges.push(isEn ? `Search: "${aCfg.search}"` : `جستجو: «${aCfg.search}»`);

  const buildHtmlDoc = (forAttachment: boolean): string => {
    const maxRows = forAttachment ? aCfg.maxAssetRows || 100 : Math.min(25, aCfg.maxAssetRows || 25);
    const displayAssets = filteredAssets.slice(0, maxRows);
    const displayHolders = topHolders.slice(0, forAttachment ? 30 : 10);
    const displayWarranty = warrantyAlertAssets.slice(0, forAttachment ? 40 : 12);

    const kpiHtml = sec.executiveKpis
      ? `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 18px;">
        <tr>
          <td width="25%" style="padding: 5px;">
            <div style="background: #083344; border: 1px solid #0e7490; border-radius: 10px; padding: 13px; text-align: center;">
              <div style="color: #67e8f9; font-size: 11px; font-weight: 700;">${isEn ? 'TOTAL ASSETS' : 'کل دارایی‌ها'}</div>
              <div style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 5px 0 2px 0;">${totalAssets.toLocaleString()}</div>
              <div style="color: #a5f3fc; font-size: 10px;">${typeRows.length} ${isEn ? 'asset types' : 'نوع دارایی'}</div>
            </div>
          </td>
          <td width="25%" style="padding: 5px;">
            <div style="background: #064e3b; border: 1px solid #047857; border-radius: 10px; padding: 13px; text-align: center;">
              <div style="color: #6ee7b7; font-size: 11px; font-weight: 700;">${isEn ? 'IN USE / ASSIGNED' : 'در حال استفاده'}</div>
              <div style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 5px 0 2px 0;">${inUseCount.toLocaleString()}</div>
              <div style="color: #a7f3d0; font-size: 10px;">${assignedCount.toLocaleString()} ${isEn ? 'assigned' : 'تحویل‌شده'}</div>
            </div>
          </td>
          <td width="25%" style="padding: 5px;">
            <div style="background: #1e293b; border: 1px solid #475569; border-radius: 10px; padding: 13px; text-align: center;">
              <div style="color: #cbd5e1; font-size: 11px; font-weight: 700;">${isEn ? 'IN STORE / UNASSIGNED' : 'در انبار / آزاد'}</div>
              <div style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 5px 0 2px 0;">${inStoreCount.toLocaleString()}</div>
              <div style="color: #94a3b8; font-size: 10px;">${unassignedCount.toLocaleString()} ${isEn ? 'unassigned' : 'بدون تحویل‌گیرنده'}</div>
            </div>
          </td>
          <td width="25%" style="padding: 5px;">
            <div style="background: #4c0519; border: 1px solid #be123c; border-radius: 10px; padding: 13px; text-align: center;">
              <div style="color: #fda4af; font-size: 11px; font-weight: 700;">${isEn ? 'WARRANTY / REPAIR' : 'گارانتی / تعمیرات'}</div>
              <div style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 5px 0 2px 0;">${(warrantyExpiredCount + warrantyExpiringSoonCount).toLocaleString()}</div>
              <div style="color: #fecdd3; font-size: 10px;">${underRepairCount.toLocaleString()} ${isEn ? 'in repair' : 'در تعمیر'} • ${disposedCount.toLocaleString()} ${isEn ? 'disposed' : 'اسقاط'}</div>
            </div>
          </td>
        </tr>
      </table>`
      : '';

    const stateAndTypesHtml =
      (sec.stateBreakdown && stateRows.length > 0) || (sec.assetTypesBreakdown && typeRows.length > 0)
        ? `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 20px;">
        <tr>
          ${
            sec.stateBreakdown && stateRows.length > 0
              ? `<td width="50%" valign="top" style="padding-${oppAlign}: 8px;">
                <h3 style="color: #e2e8f0; font-size: 13px; margin: 0 0 8px 0; border-${align}: 3px solid #10b981; padding-${align}: 8px;">
                  ${isEn ? 'Assets by Lifecycle State' : 'تفکیک دارایی‌ها بر اساس وضعیت'}
                </h3>
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
                  ${stateRows
                    .slice(0, 10)
                    .map(
                      ([st, cnt], idx) => `
                    <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                      <td style="padding: 7px 10px; color: #e2e8f0; font-size: 12px;">${escapeHtmlSafe(st)}</td>
                      <td style="padding: 7px 10px; color: #34d399; font-size: 12px; font-weight: 700; text-align: ${oppAlign};">${cnt.toLocaleString()} (${totalAssets > 0 ? Math.round((cnt / totalAssets) * 100) : 0}%)</td>
                    </tr>`
                    )
                    .join('')}
                </table>
              </td>`
              : ''
          }
          ${
            sec.assetTypesBreakdown && typeRows.length > 0
              ? `<td width="50%" valign="top" style="padding-${align}: 8px;">
                <h3 style="color: #e2e8f0; font-size: 13px; margin: 0 0 8px 0; border-${align}: 3px solid #06b6d4; padding-${align}: 8px;">
                  ${isEn ? 'Top Asset Types' : 'تفکیک بر اساس نوع دارایی'}
                </h3>
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
                  ${typeRows
                    .slice(0, 12)
                    .map(
                      ([tp, cnt], idx) => `
                    <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                      <td style="padding: 7px 10px; color: #e2e8f0; font-size: 12px;">${escapeHtmlSafe(tp)}</td>
                      <td style="padding: 7px 10px; color: #38bdf8; font-size: 12px; font-weight: 700; text-align: ${oppAlign};">${cnt.toLocaleString()} (${totalAssets > 0 ? Math.round((cnt / totalAssets) * 100) : 0}%)</td>
                    </tr>`
                    )
                    .join('')}
                </table>
              </td>`
              : ''
          }
        </tr>
      </table>`
        : '';

    const deptAndHoldersHtml =
      (sec.departmentBreakdown && deptRows.length > 0) || (sec.topAssetHolders && displayHolders.length > 0)
        ? `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 20px;">
        <tr>
          ${
            sec.departmentBreakdown && deptRows.length > 0
              ? `<td width="50%" valign="top" style="padding-${oppAlign}: 8px;">
                <h3 style="color: #e2e8f0; font-size: 13px; margin: 0 0 8px 0; border-${align}: 3px solid #8b5cf6; padding-${align}: 8px;">
                  ${isEn ? 'Assets by Department' : 'توزیع دارایی‌ها بر اساس واحد سازمانی'}
                </h3>
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
                  ${deptRows
                    .slice(0, 12)
                    .map(
                      ([dp, cnt], idx) => `
                    <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                      <td style="padding: 7px 10px; color: #e2e8f0; font-size: 12px;">${escapeHtmlSafe(dp)}</td>
                      <td style="padding: 7px 10px; color: #c4b5fd; font-size: 12px; font-weight: 700; text-align: ${oppAlign};">${cnt.toLocaleString()}</td>
                    </tr>`
                    )
                    .join('')}
                </table>
              </td>`
              : ''
          }
          ${
            sec.topAssetHolders && displayHolders.length > 0
              ? `<td width="50%" valign="top" style="padding-${align}: 8px;">
                <h3 style="color: #e2e8f0; font-size: 13px; margin: 0 0 8px 0; border-${align}: 3px solid #f59e0b; padding-${align}: 8px;">
                  ${isEn ? 'Top Asset Holders' : 'بیشترین دارندگان دارایی'}
                </h3>
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
                  ${displayHolders
                    .map(
                      (h, idx) => `
                    <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                      <td style="padding: 7px 10px; color: #f8fafc; font-size: 12px;">${escapeHtmlSafe(h.name)} <span style="color:#64748b;font-size:10px;">(${escapeHtmlSafe(h.dept)})</span></td>
                      <td style="padding: 7px 10px; color: #fbbf24; font-size: 12px; font-weight: 700; text-align: ${oppAlign};">${h.count.toLocaleString()}</td>
                    </tr>`
                    )
                    .join('')}
                </table>
              </td>`
              : ''
          }
        </tr>
      </table>`
        : '';

    const warrantyHtml =
      sec.warrantyAlerts && displayWarranty.length > 0
        ? `
      <div style="margin-bottom: 20px;">
        <h3 style="color: #fda4af; font-size: 14px; margin: 0 0 10px 0; border-${align}: 3px solid #f43f5e; padding-${align}: 10px;">
          ${isEn ? `Warranty Alerts (${warrantyAlertAssets.length})` : `هشدارهای گارانتی (${warrantyAlertAssets.length})`}
        </h3>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #881337;">
          <thead>
            <tr style="background: #2c0b16; color: #fda4af; font-size: 11px;">
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'Asset' : 'دارایی'}</th>
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'Tag / Serial' : 'کد / سریال'}</th>
              <th style="padding: 8px 10px; text-align: ${align};">${isEn ? 'Assigned To' : 'تحویل‌گیرنده'}</th>
              <th style="padding: 8px 10px; text-align: ${oppAlign};">${isEn ? 'Warranty Expiry' : 'انقضای گارانتی'}</th>
            </tr>
          </thead>
          <tbody>
            ${displayWarranty
              .map(
                (a, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#1b0d14'}; border-bottom: 1px solid #3f1320;">
                <td style="padding: 7px 10px; color: #f8fafc; font-size: 12px; font-weight: 600;">${escapeHtmlSafe(a.name)}</td>
                <td style="padding: 7px 10px; color: #cbd5e1; font-family: monospace; font-size: 11px;">${escapeHtmlSafe(a.assetTag || a.serialNumber || '—')}</td>
                <td style="padding: 7px 10px; color: #cbd5e1; font-size: 11px;">${escapeHtmlSafe(a.assignedUser?.name || (isEn ? 'Unassigned' : 'بدون تحویل‌گیرنده'))}</td>
                <td style="padding: 7px 10px; color: ${a.isWarrantyExpired ? '#fb7185' : '#fbbf24'}; font-size: 11px; font-weight: 700; text-align: ${oppAlign};">
                  ${escapeHtmlSafe(a.warrantyDisplay || a.warrantyExpiry || '—')}
                  (${a.isWarrantyExpired ? (isEn ? 'Expired' : 'منقضی') : isEn ? 'Soon' : 'رو به اتمام'})
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
        : '';

    const inventoryTableHtml =
      sec.assetsInventoryTable && displayAssets.length > 0
        ? `
      <div style="margin-bottom: 18px;">
        <h3 style="color: #e2e8f0; font-size: 14px; margin: 0 0 10px 0; border-${align}: 3px solid #14b8a6; padding-${align}: 10px;">
          ${isEn ? `Assets Inventory (${displayAssets.length} of ${totalAssets})` : `فهرست دارایی‌ها (${displayAssets.length} از ${totalAssets})`}
        </h3>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; background: #0f172a; border: 1px solid #334155;">
          <thead>
            <tr style="background: #1e293b; color: #94a3b8; font-size: 11px;">
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'Asset Name' : 'نام دارایی'}</th>
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'Type / Model' : 'نوع / مدل'}</th>
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'Asset Tag' : 'کد اموال'}</th>
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'State' : 'وضعیت'}</th>
              <th style="padding: 8px 8px; text-align: ${align};">${isEn ? 'Holder' : 'دارنده'}</th>
              <th style="padding: 8px 8px; text-align: ${oppAlign};">${isEn ? 'Department / Site' : 'واحد / سایت'}</th>
            </tr>
          </thead>
          <tbody>
            ${displayAssets
              .map(
                (a, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#0f172a' : '#131d33'}; border-bottom: 1px solid #1e293b;">
                <td style="padding: 7px 8px; color: #f8fafc; font-size: 11px; font-weight: 600;">${escapeHtmlSafe(a.name)}</td>
                <td style="padding: 7px 8px; color: #cbd5e1; font-size: 11px;">${escapeHtmlSafe(a.assetType || '—')}${a.model ? ` / ${escapeHtmlSafe(a.model)}` : ''}</td>
                <td style="padding: 7px 8px; color: #38bdf8; font-family: monospace; font-size: 11px;">${escapeHtmlSafe(a.assetTag || a.serialNumber || '—')}</td>
                <td style="padding: 7px 8px; color: ${a.state?.bucket === 'in_use' ? '#34d399' : a.state?.bucket === 'repair' ? '#fb7185' : '#fbbf24'}; font-size: 11px;">${escapeHtmlSafe(a.state?.name || '—')}</td>
                <td style="padding: 7px 8px; color: #e2e8f0; font-size: 11px;">${escapeHtmlSafe(a.assignedUser?.name || (isEn ? 'Unassigned' : 'آزاد'))}</td>
                <td style="padding: 7px 8px; color: #94a3b8; font-size: 10px; text-align: ${oppAlign};">${escapeHtmlSafe([a.department || a.assignedUser?.department, a.site].filter(Boolean).join(' / ') || '—')}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
        : '';

    const notesHtml = aCfg.notes
      ? `
      <div style="margin-bottom: 18px; padding: 12px 14px; background: #1e293b; border-${align}: 4px solid #14b8a6; border-radius: 8px;">
        <div style="color: #5eead4; font-size: 11px; font-weight: 700; margin-bottom: 4px;">${isEn ? 'MANAGEMENT NOTES' : 'یادداشت مدیریتی'}</div>
        <div style="color: #e2e8f0; font-size: 12px; line-height: 1.6;">${escapeHtmlSafe(aCfg.notes)}</div>
      </div>`
      : '';

    const attachmentNoticeHtml =
      !forAttachment && (aCfg.attachHtml !== false || aCfg.attachCsv)
        ? `
      <div style="margin-top: 16px; padding: 12px 14px; background: #083344; border: 1px solid #0e7490; border-radius: 10px; font-size: 12px; color: #a5f3fc;">
        <strong style="color: #ffffff;">${isEn ? 'Attached Files:' : 'فایل‌های پیوست:'}</strong>
        ${aCfg.attachHtml !== false ? `<span style="font-family: monospace; color: #67e8f9;">${escapeHtmlSafe(attachmentFilename)}</span>` : ''}
        ${aCfg.attachHtml !== false && aCfg.attachCsv ? ' &nbsp;+&nbsp; ' : ''}
        ${aCfg.attachCsv ? `<span style="font-family: monospace; color: #6ee7b7;">${escapeHtmlSafe(csvFilename)}</span>` : ''}
      </div>`
        : '';

    return `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlSafe(rawTitle)}</title>
</head>
<body style="margin:0; padding:0; background:#020617; color:#f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, sans-serif; direction:${dir};">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#020617; padding: 20px 12px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: ${forAttachment ? '1100px' : '780px'}; background:#0b1220; border: 1px solid #1e293b; border-radius: 14px; overflow: hidden;">
          <tr>
            <td style="background: linear-gradient(135deg, #042f2e 0%, #0f172a 60%, #164e63 100%); padding: 22px 24px; border-bottom: 1px solid #334155;">
              <div style="margin-bottom: 8px;">
                <span style="display:inline-block; background: rgba(20, 184, 166, 0.2); color: #5eead4; border: 1px solid rgba(20, 184, 166, 0.4); padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;">
                  ${isEn ? 'SERVICEDESK PLUS ASSETS' : 'گزارش دارایی‌ها (ASSETS)'}
                </span>
                <span style="display:inline-block; background: rgba(56, 189, 248, 0.16); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.35); padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; margin: 0 6px;">
                  ${escapeHtmlSafe(dataSourceLabel)}
                </span>
              </div>
              <h1 style="margin: 0 0 6px 0; font-size: 20px; color: #ffffff; font-weight: 800;">${escapeHtmlSafe(rawTitle)}</h1>
              <div style="font-size: 12px; color: #94a3b8;">
                ${isEn ? 'Connector:' : 'سرور متصل:'} <strong style="color: #e2e8f0;">${escapeHtmlSafe(payload.connector.name)}</strong>
                &nbsp;•&nbsp;
                ${isEn ? 'Generated:' : 'زمان تولید:'} <strong style="color: #2dd4bf;">${escapeHtmlSafe(generatedTimeStr)}</strong>
                &nbsp;•&nbsp;
                ${isEn ? 'By:' : 'توسط:'} <strong style="color: #cbd5e1;">${escapeHtmlSafe(generatedBy)}</strong>
              </div>
              ${
                activeFiltersBadges.length > 0
                  ? `<div style="margin-top: 10px;">${activeFiltersBadges
                      .map(
                        (b) =>
                          `<span style="display:inline-block; margin: 2px; padding: 2px 8px; border-radius: 6px; background: rgba(15,23,42,0.7); border: 1px solid #334155; color: #cbd5e1; font-size: 10px;">${escapeHtmlSafe(b)}</span>`
                      )
                      .join('')}</div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 22px;">
              ${kpiHtml}
              ${notesHtml}
              ${stateAndTypesHtml}
              ${deptAndHoldersHtml}
              ${warrantyHtml}
              ${inventoryTableHtml}
              ${attachmentNoticeHtml}
            </td>
          </tr>
          <tr>
            <td style="padding: 14px 22px; background: #070d19; border-top: 1px solid #1e293b; font-size: 11px; color: #64748b; text-align: center;">
              ${escapeHtmlSafe(smtpSenderEmail || 'NetTopology Core Gateway')} • ${escapeHtmlSafe(dataSourceLabel)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  };

  // Build CSV attachment with UTF-8 BOM & formula neutralization
  const csvHeader = [
    'Asset ID',
    'Name',
    'Asset Tag',
    'Serial Number',
    'Asset Type',
    'Model',
    'Manufacturer',
    'State',
    'Assigned User',
    'Department',
    'Site',
    'Location',
    'Warranty Expiry',
    'IP Address',
    'MAC Address',
  ];
  const csvRows = [
    csvHeader.map(escapeCsvCellSafe).join(','),
    ...filteredAssets.slice(0, 2000).map((a) =>
      [
        a.id,
        a.name,
        a.assetTag,
        a.serialNumber,
        a.assetType,
        a.model,
        a.manufacturer,
        a.state?.name || '',
        a.assignedUser?.name || '',
        a.department || a.assignedUser?.department || '',
        a.site,
        a.location,
        a.warrantyDisplay || a.warrantyExpiry || '',
        a.ipAddress,
        a.macAddress,
      ]
        .map(escapeCsvCellSafe)
        .join(',')
    ),
  ];
  const attachmentCsv = '\uFEFF' + csvRows.join('\n');

  return {
    subject,
    emailBodyHtml: buildHtmlDoc(false),
    attachmentHtml: buildHtmlDoc(true),
    attachmentFilename,
    attachmentCsv,
    csvFilename,
    totalAssets,
    summary: {
      totalEvents: totalAssets,
      portalEvents: 0,
      commandEvents: 0,
      serverCommandEvents: 0,
      criticalCount: warrantyExpiredCount,
      warningCount: warrantyExpiringSoonCount,
      failedCount: 0,
      categoryCounts: Object.fromEntries(typeRows.slice(0, 8)),
      assetsSummary: {
        connectorName: payload.connector.name,
        dataSourceLabel,
        totalAssets,
        inUseCount,
        inStoreCount,
        underRepairCount,
        assignedCount,
        unassignedCount,
        warrantyExpiredCount,
        warrantyExpiringSoonCount,
      },
    },
  };
}
