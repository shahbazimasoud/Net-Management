import nodemailer from 'nodemailer';
import {
  getEmailConfig,
  getAuditReportSchedule,
  getAuditEmailReportById,
  saveAuditEmailReport,
  saveAuditReportSchedule,
  sanitizeAuditEmailImagicleConfig,
  normalizeAuditEmailReportType,
  addAuditLog,
  AuditReportScheduleConfig,
  AuditEmailReportType,
  AuditEmailImagicleConfig,
  getServerCommandLogs,
} from './db';
import { createMailTransport } from './emailService';
import {
  collectImagicleOverview,
  collectImagicleUserDetail,
  listAvailableImagicleConnectors,
  ImagicleOverviewSnapshot,
  ImagicleTimeRange,
  ImagicleUserDetailPayload,
} from './imagicleService';
import {
  buildImagicleReportDocument,
  ImagicleCustomReportConfig,
} from './imagicleReportService';
import {
  generateSdpTicketingEmailReportBundle,
  generateSdpAssetsEmailReportBundle,
} from './sdpEmailReportService';

export interface AuditReportDataPayload {
  config?: Partial<AuditReportScheduleConfig>;
  portalLogs?: any[];
  commandLogs?: any[];
  serverCommandLogs?: any[];
  isEn?: boolean;
  generatedBy?: string;
  generatedByRole?: string;
}

function escapeHtmlSafe(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeEmailHeaderValue(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
  return cleaned || fallback;
}

function formatImagicleDurationCompact(sec: number | null | undefined, isEn: boolean): string {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return isEn ? `${h}h ${m}m` : `${h} ساعت ${m} دقیقه`;
  if (m > 0) return isEn ? `${m}m ${rem}s` : `${m} دقیقه ${rem} ثانیه`;
  return isEn ? `${s}s` : `${s} ثانیه`;
}

function getImagicleRangeLabel(
  range: ImagicleTimeRange,
  from: string | undefined,
  to: string | undefined,
  isEn: boolean
): string {
  switch (range) {
    case 'today':
      return isEn ? 'Today' : 'امروز';
    case 'yesterday':
      return isEn ? 'Yesterday' : 'دیروز';
    case '7d':
      return isEn ? 'Last 7 Days' : '۷ روز گذشته';
    case '30d':
      return isEn ? 'Last 30 Days' : '۳۰ روز گذشته';
    case '90d':
      return isEn ? 'Last 90 Days' : '۹۰ روز گذشته';
    case '180d':
      return isEn ? 'Last 180 Days' : '۱۸۰ روز گذشته';
    case 'custom':
      return from || to
        ? `${from || '—'} → ${to || '—'}`
        : isEn
        ? 'Custom Range'
        : 'بازه سفارشی';
    default:
      return isEn ? 'Last 7 Days' : '۷ روز گذشته';
  }
}

export interface ImagicleEmailBundleResult {
  subject: string;
  emailBodyHtml: string;
  attachmentHtml: string;
  attachmentFilename: string;
  totalCalls: number;
  summary: {
    totalEvents: number;
    portalEvents: number;
    commandEvents: number;
    serverCommandEvents: number;
    criticalCount: number;
    warningCount: number;
    failedCount: number;
    categoryCounts: Record<string, number>;
    imagicleSummary: {
      connectorName: string;
      scopeLabel: string;
      rangeLabel: string;
      totalCalls: number;
      answeredCalls: number;
      missedCalls: number;
      answerRatePct: number;
      totalDurationSec: number;
      departmentsCount: number;
      usersCount: number;
    };
  };
}

/**
 * Collects live authentic Imagicle data and builds both an email-client-safe
 * executive HTML summary body and the complete standalone engineering HTML attachment.
 */
export async function generateImagicleEmailReportBundle(options: {
  config: AuditReportScheduleConfig;
  isEn: boolean;
  generatedBy?: string;
  generatedByRole?: string;
  smtpSenderEmail?: string;
}): Promise<ImagicleEmailBundleResult> {
  const {
    config,
    isEn,
    generatedBy = 'Scheduled Report Daemon',
    generatedByRole = 'System',
    smtpSenderEmail = '',
  } = options;

  const imgCfg: AuditEmailImagicleConfig = sanitizeAuditEmailImagicleConfig(config.imagicleConfig);

  // 1. Resolve target Imagicle connector (never fabricate data if none configured)
  const connectors = await listAvailableImagicleConnectors();
  const healthyConnectors = connectors.filter((c) => c.lastTestStatus === 'ok');
  let targetConnector = imgCfg.connectorId
    ? connectors.find((c) => c.id === imgCfg.connectorId)
    : healthyConnectors[0] || connectors[0];

  if (!targetConnector) {
    const err = new Error(
      isEn
        ? 'No Imagicle VoIP connector is configured. Please configure an Imagicle integration first.'
        : 'هیچ اتصال‌دهنده Imagicle پیکربندی نشده است. لطفاً ابتدا اتصال Imagicle را در تنظیمات ثبت نمایید.'
    );
    (err as any).errorEn =
      'No Imagicle VoIP connector is configured. Please configure an Imagicle integration first.';
    (err as any).errorFa =
      'هیچ اتصال‌دهنده Imagicle پیکربندی نشده است. لطفاً ابتدا اتصال Imagicle را در تنظیمات ثبت نمایید.';
    throw err;
  }

  const effectiveRange: ImagicleTimeRange = imgCfg.range || 'yesterday';
  const effectiveFrom = effectiveRange === 'custom' ? imgCfg.from || undefined : undefined;
  const effectiveTo = effectiveRange === 'custom' ? imgCfg.to || undefined : undefined;

  // 2. Collect live authentic Imagicle overview
  const snapshot: ImagicleOverviewSnapshot = await collectImagicleOverview({
    connectorId: targetConnector.id,
    range: effectiveRange,
    from: effectiveFrom,
    to: effectiveTo,
  });

  // 3. Collect per-user details when scoped to specific users (up to 10)
  const selectedUserDetails: ImagicleUserDetailPayload[] = [];
  if (imgCfg.scopeType === 'users' && Array.isArray(imgCfg.userKeys) && imgCfg.userKeys.length > 0) {
    const uniqueKeys = Array.from(new Set(imgCfg.userKeys)).slice(0, 10);
    for (const uk of uniqueKeys) {
      const detail = await collectImagicleUserDetail({
        connectorId: targetConnector.id,
        userKey: uk,
        range: effectiveRange,
        from: effectiveFrom,
        to: effectiveTo,
      }).catch(() => null);
      if (detail) selectedUserDetails.push(detail);
    }
  }

  const customReportConfig: ImagicleCustomReportConfig = {
    reportTitle: config.reportTitle || undefined,
    notes: imgCfg.notes || undefined,
    theme: imgCfg.theme || 'executive_light',
    scopeType: imgCfg.scopeType,
    departments: imgCfg.departments || [],
    userKeys: imgCfg.userKeys || [],
    range: effectiveRange,
    from: effectiveFrom,
    to: effectiveTo,
    callScopeFilter: imgCfg.callScopeFilter || 'all',
    callStatusFilter: imgCfg.callStatusFilter || 'all',
    minDurationSec: imgCfg.minDurationSec || 0,
    includeZeroCallUsers: imgCfg.includeZeroCallUsers !== false,
    departmentSortBy: imgCfg.departmentSortBy || 'totalCalls',
    leaderboardTopN: imgCfg.leaderboardTopN || 10,
    leaderboardMinInbound: imgCfg.leaderboardMinInbound || 0,
    maxCallLogRows: imgCfg.maxCallLogRows || 200,
    sections: imgCfg.sections,
  };

  // 4. Generate full standalone rich engineering HTML report for attachment
  const { html: attachmentHtml, filenameBase } = buildImagicleReportDocument({
    language: isEn ? 'en' : 'fa',
    format: 'html',
    generatedBy,
    generatedByRole,
    snapshot,
    selectedUserDetails,
    customConfig: customReportConfig,
  });

  const safeFileSlug = String(filenameBase || `imagicle_voip_report_${new Date().toISOString().slice(0, 10)}`)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 120);
  const attachmentFilename = `${safeFileSlug}.html`;

  // 5. Compute scoped metrics for the email-client-safe inline-styled summary
  const selectedDeptSet = new Set(
    (imgCfg.departments || []).map((d) => d.trim().toLowerCase()).filter(Boolean)
  );
  const selectedUserSet = new Set(
    (imgCfg.userKeys || []).map((u) => u.trim().toLowerCase()).filter(Boolean)
  );

  let scopedUsers = Array.isArray(snapshot.users) ? snapshot.users : [];
  let scopedDepts = Array.isArray(snapshot.departmentStats) ? snapshot.departmentStats : [];

  if (imgCfg.scopeType === 'departments' && selectedDeptSet.size > 0) {
    scopedDepts = scopedDepts.filter((d) => selectedDeptSet.has((d.department || '').trim().toLowerCase()));
    scopedUsers = scopedUsers.filter((u) => selectedDeptSet.has((u.department || '').trim().toLowerCase()));
  } else if (imgCfg.scopeType === 'users' && selectedUserSet.size > 0) {
    scopedUsers = scopedUsers.filter(
      (u) =>
        selectedUserSet.has((u.key || '').trim().toLowerCase()) ||
        selectedUserSet.has((u.primaryExtension || '').trim().toLowerCase()) ||
        selectedUserSet.has((u.username || '').trim().toLowerCase())
    );
    const userDeptSet = new Set(scopedUsers.map((u) => (u.department || '').trim().toLowerCase()).filter(Boolean));
    scopedDepts = scopedDepts.filter((d) => userDeptSet.has((d.department || '').trim().toLowerCase()));
  }

  if (imgCfg.includeZeroCallUsers === false) {
    scopedUsers = scopedUsers.filter((u) => u.totalCalls > 0);
  }

  let totalCalls = snapshot.summary.totalCalls;
  let answeredCalls = snapshot.summary.answeredCalls;
  let missedCalls = snapshot.summary.missedCalls;
  let internalCalls = snapshot.summary.internalCalls;
  let externalOutboundCalls = snapshot.summary.externalOutboundCalls;
  let externalInboundCalls = snapshot.summary.externalInboundCalls;
  let totalDurationSec = snapshot.summary.totalDurationSec;

  if (imgCfg.scopeType === 'departments' && selectedDeptSet.size > 0) {
    totalCalls = scopedDepts.reduce((acc, d) => acc + d.totalCalls, 0);
    answeredCalls = scopedDepts.reduce((acc, d) => acc + d.answeredCalls, 0);
    missedCalls = scopedDepts.reduce((acc, d) => acc + d.missedCalls, 0);
    internalCalls = scopedDepts.reduce((acc, d) => acc + d.internalCalls, 0);
    externalOutboundCalls = scopedDepts.reduce((acc, d) => acc + d.externalOutboundCalls, 0);
    externalInboundCalls = scopedDepts.reduce((acc, d) => acc + d.externalInboundCalls, 0);
    totalDurationSec = scopedDepts.reduce((acc, d) => acc + d.totalDurationSec, 0);
  } else if (imgCfg.scopeType === 'users' && selectedUserSet.size > 0) {
    totalCalls = scopedUsers.reduce((acc, u) => acc + u.totalCalls, 0);
    missedCalls = scopedUsers.reduce((acc, u) => acc + u.missedInboundCalls, 0);
    answeredCalls = Math.max(0, totalCalls - missedCalls);
    internalCalls = scopedUsers.reduce((acc, u) => acc + u.internalInboundCalls + u.internalOutboundCalls, 0);
    externalOutboundCalls = scopedUsers.reduce((acc, u) => acc + u.externalOutboundCalls, 0);
    externalInboundCalls = scopedUsers.reduce((acc, u) => acc + u.externalInboundCalls, 0);
    totalDurationSec = scopedUsers.reduce((acc, u) => acc + u.totalDurationSec, 0);
  }

  const answerRatePct = totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 1000) / 10 : 0;
  const missedRatePct = totalCalls > 0 ? Math.round((missedCalls / totalCalls) * 1000) / 10 : 0;

  const rangeLabel = getImagicleRangeLabel(effectiveRange, effectiveFrom, effectiveTo, isEn);
  const scopeLabel =
    imgCfg.scopeType === 'departments' && (imgCfg.departments || []).length > 0
      ? isEn
        ? `Departments (${(imgCfg.departments || []).slice(0, 3).join(', ')}${(imgCfg.departments || []).length > 3 ? ` +${(imgCfg.departments || []).length - 3}` : ''})`
        : `واحدها (${(imgCfg.departments || []).slice(0, 3).join('، ')}${(imgCfg.departments || []).length > 3 ? ` +${(imgCfg.departments || []).length - 3}` : ''})`
      : imgCfg.scopeType === 'users' && (imgCfg.userKeys || []).length > 0
      ? isEn
        ? `Selected Users (${(imgCfg.userKeys || []).length})`
        : `کاربران منتخب (${(imgCfg.userKeys || []).length})`
      : isEn
      ? 'Whole Organization'
      : 'کل سازمان';

  const dateStr = new Date().toISOString().substring(0, 10);
  const rawTitle =
    config.reportTitle && config.reportTitle.trim()
      ? config.reportTitle.trim()
      : isEn
      ? `Imagicle VoIP Call Analytics Report (${rangeLabel})`
      : `گزارش تحلیل تماس‌های ایمجیکل (${rangeLabel})`;
  const subject = sanitizeEmailHeaderValue(`${rawTitle} [${dateStr}]`, `[NetTopology] Imagicle Call Report [${dateStr}]`);

  const dir = isEn ? 'ltr' : 'rtl';
  const textAlign = isEn ? 'left' : 'right';
  const oppAlign = isEn ? 'right' : 'left';
  const fontStack = isEn
    ? "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    : "Tahoma, 'Segoe UI', Arial, sans-serif";
  const generatedTimeStr = new Date().toLocaleString(isEn ? 'en-US' : 'fa-IR');

  // Sort departments per config
  const sortedDepts = [...scopedDepts].sort((a, b) => {
    switch (imgCfg.departmentSortBy) {
      case 'missedRatePct':
        return b.missedRatePct - a.missedRatePct;
      case 'totalDurationSec':
        return b.totalDurationSec - a.totalDurationSec;
      case 'externalOutboundCalls':
        return b.externalOutboundCalls - a.externalOutboundCalls;
      default:
        return b.totalCalls - a.totalCalls;
    }
  });

  const topDeptsSlice = sortedDepts.slice(0, Math.min(12, imgCfg.leaderboardTopN || 10));
  const topUsersSlice = [...scopedUsers]
    .sort((a, b) => b.totalCalls - a.totalCalls)
    .slice(0, Math.min(12, imgCfg.leaderboardTopN || 10));

  const minInbound = imgCfg.leaderboardMinInbound || 0;
  const highestMissedSlice = [...scopedUsers]
    .filter((u) => u.missedInboundCalls > 0 && u.inboundCalls >= minInbound)
    .sort((a, b) => b.missedInboundCalls - a.missedInboundCalls || b.missedRatePct - a.missedRatePct)
    .slice(0, Math.min(10, imgCfg.leaderboardTopN || 10));

  const deptRowsHtml = topDeptsSlice
    .map(
      (d, i) => `
      <tr style="border-bottom: 1px solid #1e293b;">
        <td style="padding: 9px 10px; color: #94a3b8; font-size: 12px; font-weight: 700;">#${i + 1}</td>
        <td style="padding: 9px 10px; color: #f8fafc; font-size: 12px; font-weight: 600;">${escapeHtmlSafe(d.department || (isEn ? 'Unassigned' : 'بدون واحد'))}</td>
        <td style="padding: 9px 10px; color: #cbd5e1; font-size: 12px; text-align: center;">${d.userCount}</td>
        <td style="padding: 9px 10px; color: #38bdf8; font-size: 12px; font-weight: 700; text-align: center;">${d.totalCalls.toLocaleString()}</td>
        <td style="padding: 9px 10px; color: #34d399; font-size: 12px; text-align: center;">${d.answeredCalls.toLocaleString()}</td>
        <td style="padding: 9px 10px; color: ${d.missedCalls > 0 ? '#f87171' : '#64748b'}; font-size: 12px; font-weight: 700; text-align: center;">${d.missedCalls.toLocaleString()} (${d.missedRatePct.toFixed(1)}%)</td>
        <td style="padding: 9px 10px; color: #e2e8f0; font-size: 12px; text-align: ${oppAlign};">${escapeHtmlSafe(formatImagicleDurationCompact(d.totalDurationSec, isEn))}</td>
      </tr>`
    )
    .join('');

  const userRowsHtml = topUsersSlice
    .map(
      (u, i) => `
      <tr style="border-bottom: 1px solid #1e293b;">
        <td style="padding: 9px 10px; color: #94a3b8; font-size: 12px; font-weight: 700;">#${i + 1}</td>
        <td style="padding: 9px 10px; color: #f8fafc; font-size: 12px; font-weight: 600;">
          ${escapeHtmlSafe(u.displayName || u.username || u.primaryExtension)}
          ${u.primaryExtension ? `<span style="color: #64748b; font-size: 11px; font-family: monospace;"> (${escapeHtmlSafe(u.primaryExtension)})</span>` : ''}
        </td>
        <td style="padding: 9px 10px; color: #94a3b8; font-size: 11px;">${escapeHtmlSafe(u.department || '—')}</td>
        <td style="padding: 9px 10px; color: #38bdf8; font-size: 12px; font-weight: 700; text-align: center;">${u.totalCalls.toLocaleString()}</td>
        <td style="padding: 9px 10px; color: #60a5fa; font-size: 12px; text-align: center;">${u.outboundCalls.toLocaleString()}</td>
        <td style="padding: 9px 10px; color: #34d399; font-size: 12px; text-align: center;">${u.answeredInboundCalls.toLocaleString()}</td>
        <td style="padding: 9px 10px; color: ${u.missedInboundCalls > 0 ? '#f87171' : '#64748b'}; font-size: 12px; font-weight: 700; text-align: center;">${u.missedInboundCalls.toLocaleString()}</td>
        <td style="padding: 9px 10px; color: #e2e8f0; font-size: 12px; text-align: ${oppAlign};">${escapeHtmlSafe(formatImagicleDurationCompact(u.totalDurationSec, isEn))}</td>
      </tr>`
    )
    .join('');

  const missedRowsHtml = highestMissedSlice
    .map(
      (u, i) => `
      <tr style="border-bottom: 1px solid #1e293b;">
        <td style="padding: 8px 10px; color: #f87171; font-size: 12px; font-weight: 700;">#${i + 1}</td>
        <td style="padding: 8px 10px; color: #f8fafc; font-size: 12px; font-weight: 600;">${escapeHtmlSafe(u.displayName || u.username || u.primaryExtension)} <span style="color:#64748b;font-family:monospace;font-size:11px;">(${escapeHtmlSafe(u.primaryExtension || '-')})</span></td>
        <td style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">${escapeHtmlSafe(u.department || '—')}</td>
        <td style="padding: 8px 10px; color: #cbd5e1; font-size: 12px; text-align: center;">${u.inboundCalls.toLocaleString()}</td>
        <td style="padding: 8px 10px; color: #f87171; font-size: 12px; font-weight: 800; text-align: center;">${u.missedInboundCalls.toLocaleString()}</td>
        <td style="padding: 8px 10px; color: #fbbf24; font-size: 12px; font-weight: 700; text-align: ${oppAlign};">${u.missedRatePct.toFixed(1)}%</td>
      </tr>`
    )
    .join('');

  const peakHourLabel = snapshot.summary.peakHour
    ? `${escapeHtmlSafe(snapshot.summary.peakHour.label)} (${snapshot.summary.peakHour.totalCalls})`
    : '—';

  const notesBannerHtml = imgCfg.notes
    ? `
      <div style="background: rgba(56, 189, 248, 0.08); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 10px; padding: 12px 16px; margin-bottom: 20px;">
        <div style="color: #38bdf8; font-size: 12px; font-weight: 700; margin-bottom: 4px;">${isEn ? 'Report Notes' : 'یادداشت مدیریتی گزارش'}</div>
        <div style="color: #cbd5e1; font-size: 12px; line-height: 1.6;">${escapeHtmlSafe(imgCfg.notes)}</div>
      </div>`
    : '';

  const attachmentCalloutHtml =
    imgCfg.attachHtml !== false
      ? `
      <div style="background: linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(6, 182, 212, 0.12)); border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 10px; padding: 14px 16px; margin-bottom: 22px;">
        <div style="color: #34d399; font-size: 13px; font-weight: 700;">
          ${isEn ? 'Full Interactive Engineering HTML Report Attached' : 'فایل کامل گزارش مهندسی HTML به این ایمیل پیوست شده است'}
        </div>
        <div style="color: #cbd5e1; font-size: 12px; margin-top: 4px; line-height: 1.6;">
          ${
            isEn
              ? `Open the attached file <strong style="color:#f8fafc;font-family:monospace;">${escapeHtmlSafe(attachmentFilename)}</strong> in any web browser for interactive SVG charts (24h peak, weekly trends, traffic breakdown), complete user directory, and detailed call logs (print/PDF ready).`
              : `برای مشاهده نمودارهای کامل SVG (ساعت اوج ۲۴ ساعته، روند هفتگی، تفکیک ترافیک)، فهرست کامل کاربران و ریز مکالمات با قابلیت چاپ/ذخیره PDF، فایل پیوست <strong style="color:#f8fafc;font-family:monospace;">${escapeHtmlSafe(attachmentFilename)}</strong> را در مرورگر باز کنید.`
          }
        </div>
      </div>`
      : '';

  const deptSectionHtml =
    imgCfg.sections.departmentRanking !== false && topDeptsSlice.length > 0
      ? `
      <div style="background: #0b1120; border: 1px solid #1e293b; border-radius: 10px; padding: 18px; margin-bottom: 22px;">
        <h3 style="color: #f1f5f9; font-size: 15px; margin: 0 0 12px 0; font-weight: 700;">
          ${isEn ? 'Department Performance Summary' : 'خلاصه عملکرد واحدهای سازمانی (دپارتمان‌ها)'}
          <span style="color: #64748b; font-size: 12px; font-weight: 400;"> (${scopedDepts.length})</span>
        </h3>
        <table style="width: 100%; border-collapse: collapse; text-align: ${textAlign};">
          <thead>
            <tr style="background: #111827; border-bottom: 2px solid #1e293b;">
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">#</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">${isEn ? 'Department' : 'واحد سازمانی'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Users' : 'کاربران'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Total' : 'کل تماس'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Answered' : 'پاسخ‌داده‌شده'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Missed' : 'بی‌پاسخ'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: ${oppAlign};">${isEn ? 'Talk Time' : 'مدت مکالمه'}</th>
            </tr>
          </thead>
          <tbody>${deptRowsHtml}</tbody>
        </table>
      </div>`
      : '';

  const usersSectionHtml =
    imgCfg.sections.userLeaderboards !== false && topUsersSlice.length > 0
      ? `
      <div style="background: #0b1120; border: 1px solid #1e293b; border-radius: 10px; padding: 18px; margin-bottom: 22px;">
        <h3 style="color: #f1f5f9; font-size: 15px; margin: 0 0 12px 0; font-weight: 700;">
          ${isEn ? 'Top Active Users & Extensions' : 'برترین کاربران و داخلی‌های پرتماس'}
          <span style="color: #64748b; font-size: 12px; font-weight: 400;"> (${scopedUsers.length})</span>
        </h3>
        <table style="width: 100%; border-collapse: collapse; text-align: ${textAlign};">
          <thead>
            <tr style="background: #111827; border-bottom: 2px solid #1e293b;">
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">#</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">${isEn ? 'User / Ext' : 'کاربر / داخلی'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">${isEn ? 'Department' : 'واحد'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Total' : 'کل'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Out' : 'خروجی'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Ans In' : 'ورودی پاسخ'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Missed' : 'بی‌پاسخ'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: ${oppAlign};">${isEn ? 'Talk Time' : 'مکالمه'}</th>
            </tr>
          </thead>
          <tbody>${userRowsHtml}</tbody>
        </table>
      </div>`
      : '';

  const missedSectionHtml =
    imgCfg.sections.userLeaderboards !== false && highestMissedSlice.length > 0
      ? `
      <div style="background: #0b1120; border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 10px; padding: 18px; margin-bottom: 22px;">
        <h3 style="color: #fca5a5; font-size: 15px; margin: 0 0 12px 0; font-weight: 700;">
          ${isEn ? 'Highest Missed Inbound Calls Attention List' : 'کاربران با بیشترین تماس ورودی بی‌پاسخ'}
        </h3>
        <table style="width: 100%; border-collapse: collapse; text-align: ${textAlign};">
          <thead>
            <tr style="background: #111827; border-bottom: 2px solid #1e293b;">
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">#</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">${isEn ? 'User / Ext' : 'کاربر / داخلی'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px;">${isEn ? 'Department' : 'واحد'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Inbound' : 'ورودی'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: center;">${isEn ? 'Missed' : 'بی‌پاسخ'}</th>
              <th style="padding: 8px 10px; color: #94a3b8; font-size: 11px; text-align: ${oppAlign};">${isEn ? 'Miss Rate' : 'نرخ بی‌پاسخ'}</th>
            </tr>
          </thead>
          <tbody>${missedRowsHtml}</tbody>
        </table>
      </div>`
      : '';

  const emailBodyHtml = `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtmlSafe(rawTitle)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #030712; font-family: ${fontStack}; color: #f1f5f9; direction: ${dir};">
  <div style="max-width: 960px; margin: 0 auto; padding: 24px 16px;">
    <!-- Header -->
    <div style="background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #0c4a6e 100%); border: 1px solid #1e3a8a; border-radius: 12px; padding: 24px; margin-bottom: 22px;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="vertical-align: top; text-align: ${textAlign};">
            <div style="margin-bottom: 10px;">
              <span style="display: inline-block; background: #0284c7; color: #ffffff; padding: 5px 11px; border-radius: 7px; font-weight: 800; font-size: 13px; letter-spacing: 0.4px;">IMAGICLE VOIP ANALYTICS</span>
              <span style="display: inline-block; background: rgba(56, 189, 248, 0.16); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.35); padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; margin: 0 6px;">${escapeHtmlSafe(scopeLabel)}</span>
            </div>
            <h1 style="color: #ffffff; font-size: 21px; margin: 0 0 6px 0; font-weight: 800;">${escapeHtmlSafe(rawTitle)}</h1>
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">
              ${isEn ? 'Connector:' : 'سرور متصل:'} <strong style="color: #e2e8f0;">${escapeHtmlSafe(snapshot.connectorName || targetConnector.name)}</strong>
              &nbsp;•&nbsp;
              ${isEn ? 'Window:' : 'بازه زمانی:'} <strong style="color: #38bdf8;">${escapeHtmlSafe(rangeLabel)}</strong>
            </p>
          </td>
          <td style="vertical-align: top; text-align: ${oppAlign};">
            <div style="background: #0b1120; border: 1px solid #1e293b; padding: 10px 14px; border-radius: 8px; display: inline-block; text-align: ${textAlign};">
              <div style="color: #64748b; font-size: 10px; text-transform: uppercase; font-weight: 700;">${isEn ? 'Generated At' : 'زمان تولید گزارش'}</div>
              <div style="color: #e2e8f0; font-size: 12px; font-weight: 600; margin-top: 3px;">${escapeHtmlSafe(generatedTimeStr)}</div>
              <div style="color: #38bdf8; font-size: 11px; margin-top: 3px;">${isEn ? 'Peak Hour:' : 'ساعت اوج:'} ${peakHourLabel}</div>
            </div>
          </td>
        </tr>
      </table>
    </div>

    ${attachmentCalloutHtml}
    ${notesBannerHtml}

    <!-- Executive KPI Cards -->
    <div style="margin-bottom: 22px;">
      <table style="width: 100%; border-collapse: separate; border-spacing: 8px 0;">
        <tr>
          <td style="background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 14px; text-align: center; width: 20%;">
            <div style="color: #94a3b8; font-size: 11px; font-weight: 700;">${isEn ? 'Total Calls' : 'کل تماس‌ها'}</div>
            <div style="color: #f8fafc; font-size: 24px; font-weight: 800; margin: 5px 0 2px 0;">${totalCalls.toLocaleString()}</div>
            <div style="color: #38bdf8; font-size: 10px;">${isEn ? 'In Scope' : 'در محدوده انتخابی'}</div>
          </td>
          <td style="background: #0f172a; border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 10px; padding: 14px; text-align: center; width: 20%;">
            <div style="color: #34d399; font-size: 11px; font-weight: 700;">${isEn ? 'Answered' : 'پاسخ‌داده‌شده'}</div>
            <div style="color: #10b981; font-size: 24px; font-weight: 800; margin: 5px 0 2px 0;">${answeredCalls.toLocaleString()}</div>
            <div style="color: #6ee7b7; font-size: 10px;">${answerRatePct.toFixed(1)}%</div>
          </td>
          <td style="background: #0f172a; border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 10px; padding: 14px; text-align: center; width: 20%;">
            <div style="color: #f87171; font-size: 11px; font-weight: 700;">${isEn ? 'Missed Calls' : 'بی‌پاسخ'}</div>
            <div style="color: #ef4444; font-size: 24px; font-weight: 800; margin: 5px 0 2px 0;">${missedCalls.toLocaleString()}</div>
            <div style="color: #fca5a5; font-size: 10px;">${missedRatePct.toFixed(1)}%</div>
          </td>
          <td style="background: #0f172a; border: 1px solid rgba(59, 130, 246, 0.35); border-radius: 10px; padding: 14px; text-align: center; width: 20%;">
            <div style="color: #60a5fa; font-size: 11px; font-weight: 700;">${isEn ? 'Traffic Mix' : 'تفکیک ترافیک'}</div>
            <div style="color: #e2e8f0; font-size: 13px; font-weight: 700; margin: 6px 0 2px 0;">
              ${isEn ? 'Int' : 'داخلی'}: ${internalCalls.toLocaleString()}<br/>
              ${isEn ? 'Out' : 'خروجی'}: ${externalOutboundCalls.toLocaleString()} • ${isEn ? 'In' : 'ورودی'}: ${externalInboundCalls.toLocaleString()}
            </div>
          </td>
          <td style="background: #0f172a; border: 1px solid rgba(168, 85, 247, 0.35); border-radius: 10px; padding: 14px; text-align: center; width: 20%;">
            <div style="color: #c084fc; font-size: 11px; font-weight: 700;">${isEn ? 'Total Talk Time' : 'مجموع مکالمه'}</div>
            <div style="color: #f3e8ff; font-size: 17px; font-weight: 800; margin: 7px 0 2px 0;">${escapeHtmlSafe(formatImagicleDurationCompact(totalDurationSec, isEn))}</div>
            <div style="color: #d8b4fe; font-size: 10px;">${scopedUsers.length} ${isEn ? 'Users' : 'کاربر'}</div>
          </td>
        </tr>
      </table>
    </div>

    ${deptSectionHtml}
    ${usersSectionHtml}
    ${missedSectionHtml}

    <!-- Footer -->
    <div style="border-top: 1px solid #1e293b; padding-top: 18px; margin-top: 28px; text-align: center;">
      <p style="color: #64748b; font-size: 12px; margin: 0 0 4px 0;">
        ${
          isEn
            ? 'Automated Imagicle VoIP Call Analytics Dispatch via Corporate SMTP Gateway.'
            : 'ارسال خودکار گزارش تحلیل تماس‌های ایمجیکل از طریق درگاه ایمیل سازمانی SMTP.'
        }
      </p>
      <p style="color: #475569; font-size: 11px; margin: 0;">
        ${escapeHtmlSafe(smtpSenderEmail || 'Core Gateway')} • ${escapeHtmlSafe(snapshot.apiSourceLabel || 'Imagicle Live Data')}
      </p>
    </div>
  </div>
</body>
</html>`;

  return {
    subject,
    emailBodyHtml,
    attachmentHtml,
    attachmentFilename,
    totalCalls,
    summary: {
      totalEvents: totalCalls,
      portalEvents: 0,
      commandEvents: 0,
      serverCommandEvents: 0,
      criticalCount: missedCalls,
      warningCount: 0,
      failedCount: missedCalls,
      categoryCounts: {
        imagicle_internal: internalCalls,
        imagicle_external_outbound: externalOutboundCalls,
        imagicle_external_inbound: externalInboundCalls,
      },
      imagicleSummary: {
        connectorName: snapshot.connectorName || targetConnector.name,
        scopeLabel,
        rangeLabel,
        totalCalls,
        answeredCalls,
        missedCalls,
        answerRatePct,
        totalDurationSec,
        departmentsCount: scopedDepts.length,
        usersCount: scopedUsers.length,
      },
    },
  };
}

export interface CategorySummaryItem {
  category: string;
  labelEn: string;
  labelFa: string;
  color: string;
  count: number;
  percentage: number;
}

const CATEGORY_META: Record<string, { labelEn: string; labelFa: string; color: string }> = {
  user_management: { labelEn: 'User Management', labelFa: 'مدیریت کاربران', color: '#3b82f6' },
  rbac_policy: { labelEn: 'RBAC & Policies', labelFa: 'خط‌مشی‌ها و دسترسی', color: '#8b5cf6' },
  device_inventory: { labelEn: 'Device Inventory', labelFa: 'تجهیزات و دارایی‌ها', color: '#06b6d4' },
  backup_recovery: { labelEn: 'Backup & Recovery', labelFa: 'پشتیبان‌گیری و بازیابی', color: '#10b981' },
  topology_network: { labelEn: 'Topology & Network', labelFa: 'توپولوژی و نقشه شبکه', color: '#f59e0b' },
  port_interface: { labelEn: 'Port & Interfaces', labelFa: 'پورت‌ها و اینترفیس‌ها', color: '#ec4899' },
  system_auth: { labelEn: 'System & Security', labelFa: 'امنیت و احراز هویت', color: '#6366f1' },
  device_commands: { labelEn: 'Terminal Commands', labelFa: 'دستورات ترمینال', color: '#ef4444' },
  server_fleet: { labelEn: 'Server Fleet Audit', labelFa: 'ممیزی ناوگان سرورها', color: '#14b8a6' },
};

/**
 * Filter logs based on schedule configuration (Portal, Device Commands, Server Fleet Commands)
 */
export function filterLogsForReport(
  portalLogs: any[] = [],
  commandLogs: any[] = [],
  config: AuditReportScheduleConfig,
  serverCommandLogs: any[] = []
): { filteredPortal: any[]; filteredCommands: any[]; filteredServerCommands: any[] } {
  const cutoffTime = config.timeframeHours > 0
    ? Date.now() - (config.timeframeHours * 3600 * 1000)
    : 0;

  const safePortalLogs = Array.isArray(portalLogs) ? portalLogs : [];
  const safeCommandLogs = Array.isArray(commandLogs) ? commandLogs : [];

  // Filter Portal logs
  const filteredPortal = safePortalLogs.filter((log) => {
    // 1. Timeframe
    if (cutoffTime > 0) {
      const logTime = new Date(log.timestamp).getTime();
      if (logTime < cutoffTime) return false;
    }

    // 2. Category
    if (config.selectedCategories && config.selectedCategories.length > 0) {
      if (!config.selectedCategories.includes(log.category)) {
        return false;
      }
    }

    // 3. Minimum Severity
    if (config.minSeverity && config.minSeverity !== 'all') {
      const severityWeights: Record<string, number> = { info: 1, notice: 2, warning: 3, critical: 4 };
      const minWeight = severityWeights[config.minSeverity] || 1;
      const logWeight = severityWeights[log.severity] || 1;
      if (logWeight < minWeight) return false;
    }

    // 4. Status Filter
    if (config.statusFilter === 'failed_only') {
      if (log.status !== 'failed' && log.status !== 'denied') return false;
    } else if (config.statusFilter === 'success_and_failed') {
      if (log.status !== 'success' && log.status !== 'failed' && log.status !== 'denied') return false;
    }

    return true;
  });

  // Filter Command logs
  let filteredCommands: any[] = [];
  if (config.includeCommands) {
    filteredCommands = safeCommandLogs.filter((cmd) => {
      if (cutoffTime > 0) {
        const cmdTime = new Date(cmd.timestamp).getTime();
        if (cmdTime < cutoffTime) return false;
      }

      if (config.statusFilter === 'failed_only') {
        if (cmd.status !== 'failed' && cmd.status !== 'denied') return false;
      }

      if (config.minSeverity === 'critical') {
        if (cmd.riskLevel !== 'critical') return false;
      } else if (config.minSeverity === 'warning') {
        if (cmd.riskLevel !== 'critical' && cmd.riskLevel !== 'high') return false;
      } else if (config.minSeverity === 'notice') {
        if (cmd.riskLevel === 'low') return false;
      }

      return true;
    });
  }

  // Filter Server Fleet Command logs
  let filteredServerCommands: any[] = [];
  if (config.includeServerCommands !== false) {
    const rawServerLogs = Array.isArray(serverCommandLogs) ? serverCommandLogs : [];
    filteredServerCommands = rawServerLogs.filter((sc) => {
      // 1. Timeframe
      if (cutoffTime > 0) {
        const scTime = new Date(sc.timestamp).getTime();
        if (scTime < cutoffTime) return false;
      }

      // 2. Server IDs filter
      const srvId = sc.serverId || sc.server_id || '';
      if (config.selectedServerIds && config.selectedServerIds.length > 0) {
        if (!config.selectedServerIds.includes(srvId)) {
          return false;
        }
      }

      // 3. Server Channels filter
      const ch = sc.channel || 'SSH_SHELL';
      if (config.selectedServerChannels && config.selectedServerChannels.length > 0) {
        if (!config.selectedServerChannels.includes(ch)) {
          return false;
        }
      }

      // 4. Server Modules filter
      const actMod = sc.actionModule || sc.action_module || sc.module || '';
      if (config.selectedServerModules && config.selectedServerModules.length > 0) {
        if (!config.selectedServerModules.includes(actMod)) {
          return false;
        }
      }

      // 5. Server Risk filter
      const rLevel = String(sc.riskLevel || sc.risk_level || 'low').toLowerCase();
      if (config.serverRiskFilter === 'critical_only') {
        if (rLevel !== 'critical') return false;
      } else if (config.serverRiskFilter === 'high_critical') {
        if (rLevel !== 'critical' && rLevel !== 'high') return false;
      } else if (config.minSeverity === 'critical') {
        if (rLevel !== 'critical') return false;
      } else if (config.minSeverity === 'warning') {
        if (rLevel !== 'critical' && rLevel !== 'high') return false;
      } else if (config.minSeverity === 'notice') {
        if (rLevel === 'low') return false;
      }

      // 6. Status filter
      const st = String(sc.status || 'SUCCESS').toUpperCase();
      if (config.statusFilter === 'failed_only') {
        if (st === 'SUCCESS') return false;
      }

      return true;
    });
  }

  return { filteredPortal, filteredCommands, filteredServerCommands };
}

/**
 * Calculates comprehensive summary metrics across Portal, Devices, and Server Fleet
 */
export function calculateReportSummary(
  portalLogs: any[],
  commandLogs: any[],
  serverCommandLogs: any[] = []
) {
  const totalEvents = portalLogs.length + commandLogs.length + serverCommandLogs.length;
  let criticalCount = 0;
  let warningCount = 0;
  let failedCount = 0;
  const categoryCounts: Record<string, number> = {};
  const activeActors = new Set<string>();
  const targetAssets = new Set<string>();

  for (const log of portalLogs) {
    if (log.severity === 'critical') criticalCount++;
    if (log.severity === 'warning') warningCount++;
    if (log.status === 'failed' || log.status === 'denied') failedCount++;
    const cat = log.category || 'general';
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    if (log.actor?.username) activeActors.add(log.actor.username);
    if (log.target?.name) targetAssets.add(log.target.name);
  }

  for (const cmd of commandLogs) {
    if (cmd.riskLevel === 'critical') criticalCount++;
    if (cmd.riskLevel === 'high') warningCount++;
    if (cmd.status === 'failed' || cmd.status === 'denied') failedCount++;
    categoryCounts['device_commands'] = (categoryCounts['device_commands'] || 0) + 1;
    if (cmd.actor?.username) activeActors.add(cmd.actor.username);
    if (cmd.deviceName) targetAssets.add(cmd.deviceName);
  }

  // Server Fleet Specific Indicators
  let serverRemoteSessionsCount = 0;
  let serverSshSessionsCount = 0;
  let serverRdpVncSessionsCount = 0;
  let server3DotsActionsCount = 0;
  let serverSuspiciousCommandsCount = 0;
  let serverBlockedActionsCount = 0;
  const serverActorCounts: Record<string, number> = {};
  const serverTargetCounts: Record<string, number> = {};
  const serverChannelCounts: Record<string, number> = {};
  const serverModuleCounts: Record<string, number> = {};

  const rawServerLogs = Array.isArray(serverCommandLogs) ? serverCommandLogs : [];
  for (const sc of rawServerLogs) {
    const rLevel = String(sc.riskLevel || sc.risk_level || 'low').toLowerCase();
    const st = String(sc.status || 'SUCCESS').toUpperCase();
    const ch = String(sc.channel || 'SSH_SHELL');
    const mod = String(sc.actionModule || sc.action_module || 'GENERAL_FLEET_ACTION');
    const uName = sc.actor?.username || sc.userName || sc.user_name || 'admin';
    const sName = sc.serverName || sc.server_name || sc.serverIp || sc.server_ip || 'Server';

    if (rLevel === 'critical') criticalCount++;
    if (rLevel === 'high') warningCount++;
    if (st !== 'SUCCESS') failedCount++;

    categoryCounts['server_fleet'] = (categoryCounts['server_fleet'] || 0) + 1;
    serverChannelCounts[ch] = (serverChannelCounts[ch] || 0) + 1;
    serverModuleCounts[mod] = (serverModuleCounts[mod] || 0) + 1;

    serverActorCounts[uName] = (serverActorCounts[uName] || 0) + 1;
    serverTargetCounts[sName] = (serverTargetCounts[sName] || 0) + 1;
    activeActors.add(uName);
    targetAssets.add(sName);

    // Channel specific metrics
    if (ch === 'SSH_SHELL') {
      serverSshSessionsCount++;
      serverRemoteSessionsCount++;
    } else if (ch === 'REMOTE_DESKTOP_RDP' || ch === 'REMOTE_DESKTOP_VNC') {
      serverRdpVncSessionsCount++;
      serverRemoteSessionsCount++;
    } else if (ch === '3DOTS_ACTION') {
      server3DotsActionsCount++;
    }

    // Security flags
    if (rLevel === 'critical' || rLevel === 'high' || st === 'FAILED' || st === 'ACCESS_DENIED' || st === 'DENIED' || st === 'BLOCKED') {
      serverSuspiciousCommandsCount++;
    }
    if (st === 'ACCESS_DENIED' || st === 'DENIED' || st === 'BLOCKED' || st === 'FAILED') {
      serverBlockedActionsCount++;
    }
  }

  // Rank Top Actors and Target Servers
  const topServerActors = Object.entries(serverActorCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([username, count]) => ({ username, count }));

  const topTargetServers = Object.entries(serverTargetCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([serverName, count]) => ({ serverName, count }));

  return {
    totalEvents,
    portalEvents: portalLogs.length,
    commandEvents: commandLogs.length,
    serverCommandEvents: serverCommandLogs.length,
    criticalCount,
    warningCount,
    failedCount,
    categoryCounts,
    uniqueActorsCount: activeActors.size,
    targetAssetsCount: targetAssets.size,
    // Fleet-Specific Indicators
    serverRemoteSessionsCount,
    serverSshSessionsCount,
    serverRdpVncSessionsCount,
    server3DotsActionsCount,
    serverSuspiciousCommandsCount,
    serverBlockedActionsCount,
    topServerActors,
    topTargetServers,
    serverChannelCounts,
    serverModuleCounts,
  };
}

/**
 * Generates an executive, beautifully styled HTML email report
 */
export function generateAuditReportHtml(options: {
  config: AuditReportScheduleConfig;
  portalLogs: any[];
  commandLogs: any[];
  serverCommandLogs?: any[];
  smtpSenderEmail?: string;
  isEn?: boolean;
}): string {
  const { config, portalLogs, commandLogs, serverCommandLogs = [], smtpSenderEmail, isEn = true } = options;
  const summary = calculateReportSummary(portalLogs, commandLogs, serverCommandLogs);
  const nowStr = new Date().toUTCString();
  const reportTitle = config.reportTitle || (isEn ? 'NetTopology Enterprise Audit & Activity Report' : 'گزارش جامع ممیزی، وقایع و دستورات شبکه');

  // Build category stats rows
  const catEntries = Object.entries(summary.categoryCounts);
  const catRowsHtml = catEntries.map(([catKey, count]) => {
    const meta = CATEGORY_META[catKey] || { labelEn: catKey, labelFa: catKey, color: '#64748b' };
    const pct = summary.totalEvents > 0 ? Math.round((count / summary.totalEvents) * 100) : 0;
    const catLabel = isEn ? meta.labelEn : meta.labelFa;
    return `
      <tr style="border-bottom: 1px solid #1e293b;">
        <td style="padding: 10px 14px; color: #f1f5f9; font-weight: 600; font-size: 13px;">
          <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background-color: ${meta.color}; margin-right: 8px;"></span>
          ${catLabel}
        </td>
        <td style="padding: 10px 14px; text-align: center; color: #94a3b8; font-size: 13px; font-weight: bold;">
          ${count}
        </td>
        <td style="padding: 10px 14px; text-align: right; color: #38bdf8; font-size: 13px;">
          ${pct}%
        </td>
      </tr>
    `;
  }).join('');

  // Build portal events rows (top 40 most recent for email legibility)
  const displayPortal = portalLogs.slice(0, 40);
  const portalRowsHtml = displayPortal.map((log) => {
    const severityColor =
      log.severity === 'critical' ? '#ef4444' :
      log.severity === 'warning' ? '#f59e0b' :
      log.severity === 'notice' ? '#06b6d4' : '#64748b';

    const statusBadge =
      log.status === 'success'
        ? '<span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: 600;">SUCCESS</span>'
        : log.status === 'failed'
        ? '<span style="background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3); padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: 600;">FAILED</span>'
        : '<span style="background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: 600;">DENIED</span>';

    const catMeta = CATEGORY_META[log.category] || { labelEn: log.category, labelFa: log.category, color: '#64748b' };
    const catLabel = isEn ? catMeta.labelEn : catMeta.labelFa;
    const logTitle = isEn ? (log.title_en || log.title) : (log.title || log.title_en);
    const actorStr = `${log.actor?.username || 'system'}${log.actor?.ipAddress ? ` (${log.actor.ipAddress})` : ''}`;
    const targetStr = log.target?.name || log.target?.id || '-';
    const timeFormatted = new Date(log.timestamp).toISOString().replace('T', ' ').substring(0, 19);

    return `
      <tr style="border-bottom: 1px solid #1e293b;">
        <td style="padding: 10px 12px; color: #94a3b8; font-size: 11px; white-space: nowrap; font-family: monospace;">
          ${timeFormatted}
        </td>
        <td style="padding: 10px 12px;">
          <span style="background: ${severityColor}22; color: ${severityColor}; border: 1px solid ${severityColor}44; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; text-transform: uppercase;">
            ${log.severity}
          </span>
        </td>
        <td style="padding: 10px 12px; color: #cbd5e1; font-size: 12px;">
          <span style="color: ${catMeta.color}; font-weight: 600;">${catLabel}</span>
        </td>
        <td style="padding: 10px 12px; color: #e2e8f0; font-size: 12px; font-weight: 500;">
          ${actorStr}
        </td>
        <td style="padding: 10px 12px; color: #38bdf8; font-size: 12px;">
          ${targetStr}
        </td>
        <td style="padding: 10px 12px; color: #f1f5f9; font-size: 12px;">
          <div style="font-weight: 600; margin-bottom: 2px;">${logTitle}</div>
          <div style="color: #94a3b8; font-size: 11px; line-height: 1.4;">${isEn ? (log.details_en || log.details) : (log.details || log.details_en)}</div>
        </td>
        <td style="padding: 10px 12px; text-align: center;">
          ${statusBadge}
        </td>
      </tr>
    `;
  }).join('');

  // Build command events rows (if included)
  let commandSectionHtml = '';
  if (config.includeCommands && commandLogs.length > 0) {
    const displayCommands = commandLogs.slice(0, 30);
    const commandRowsHtml = displayCommands.map((cmd) => {
      const riskColor =
        cmd.riskLevel === 'critical' ? '#ef4444' :
        cmd.riskLevel === 'high' ? '#f59e0b' :
        cmd.riskLevel === 'medium' ? '#38bdf8' : '#64748b';

      const timeFormatted = new Date(cmd.timestamp).toISOString().replace('T', ' ').substring(0, 19);
      const statusBadge =
        cmd.status === 'success'
          ? '<span style="color: #34d399; font-size: 11px; font-weight: bold;">PASS</span>'
          : '<span style="color: #f87171; font-size: 11px; font-weight: bold;">FAIL</span>';

      return `
        <tr style="border-bottom: 1px solid #1e293b;">
          <td style="padding: 8px 10px; color: #94a3b8; font-size: 11px; font-family: monospace;">
            ${timeFormatted}
          </td>
          <td style="padding: 8px 10px; color: #f1f5f9; font-size: 12px; font-weight: 600;">
            ${cmd.deviceName} <span style="color: #64748b; font-size: 11px;">(${cmd.deviceIp})</span>
          </td>
          <td style="padding: 8px 10px; color: #cbd5e1; font-size: 11px; text-transform: uppercase;">
            ${cmd.deviceVendor}
          </td>
          <td style="padding: 8px 10px; color: #e2e8f0; font-size: 12px;">
            ${cmd.actor?.username || 'admin'}
          </td>
          <td style="padding: 8px 10px;">
            <span style="color: ${riskColor}; font-size: 11px; font-weight: 700; text-transform: uppercase;">
              ${cmd.riskLevel}
            </span>
          </td>
          <td style="padding: 8px 10px; font-family: monospace; font-size: 11px; color: #38bdf8;">
            <code style="background: #0f172a; padding: 3px 6px; border-radius: 4px; border: 1px solid #334155; display: inline-block;">${cmd.command}</code>
          </td>
          <td style="padding: 8px 10px; text-align: center;">
            ${statusBadge}
          </td>
        </tr>
      `;
    }).join('');

    commandSectionHtml = `
      <div style="margin-top: 32px;">
        <h3 style="color: #f1f5f9; font-size: 16px; margin: 0 0 12px 0; display: flex; align-items: center;">
          <span style="display: inline-block; width: 4px; height: 18px; background: #ef4444; margin-right: 8px; border-radius: 2px;"></span>
          ${isEn ? 'Device Interactive Terminal & CLI Executions' : 'دستورات اجرایی کنسول و ترمینال تجهیزات'}
          <span style="font-size: 12px; font-weight: normal; color: #94a3b8; margin-left: 8px;">(${commandLogs.length} ${isEn ? 'Commands' : 'دستور'})</span>
        </h3>
        <table style="width: 100%; border-collapse: collapse; background: #0b1120; border: 1px solid #1e293b; border-radius: 8px; overflow: hidden;">
          <thead>
            <tr style="background: #111827; border-bottom: 2px solid #1e293b; text-align: left;">
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Time' : 'زمان'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Device' : 'تجهیز'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Vendor' : 'سازنده'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Operator' : 'اپراتور'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Risk' : 'سطح ریسک'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Command' : 'دستور'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase; text-align: center;">${isEn ? 'Status' : 'وضعیت'}</th>
            </tr>
          </thead>
          <tbody>
            ${commandRowsHtml}
          </tbody>
        </table>
      </div>
    `;
  }

  // Build Server Fleet section if included and events exist
  let serverFleetSectionHtml = '';
  let serverFleetKpiDashboardHtml = '';
  if (config.includeServerCommands !== false && serverCommandLogs.length > 0) {
    const displayServerCommands = serverCommandLogs.slice(0, 40);
    const serverRowsHtml = displayServerCommands.map((sc) => {
      const rLevel = String(sc.riskLevel || sc.risk_level || 'low').toLowerCase();
      const riskColor =
        rLevel === 'critical' ? '#ef4444' :
        rLevel === 'high' ? '#f59e0b' :
        rLevel === 'medium' ? '#38bdf8' : '#64748b';

      const st = String(sc.status || 'SUCCESS').toUpperCase();
      const statusBadge =
        st === 'SUCCESS'
          ? '<span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700;">PASS</span>'
          : st === 'FAILED'
          ? '<span style="background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3); padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700;">FAIL</span>'
          : '<span style="background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700;">BLOCKED</span>';

      const os = String(sc.osType || sc.os_type || 'linux').toLowerCase();
      const osBadge = os === 'windows'
        ? '<span style="background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.3); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700;">🪟 WIN</span>'
        : '<span style="background: rgba(20, 184, 166, 0.15); color: #2dd4bf; border: 1px solid rgba(20, 184, 166, 0.3); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700;">🐧 LINUX</span>';

      const ch = String(sc.channel || 'SSH_SHELL');
      const channelBadge =
        ch === 'SSH_SHELL'
          ? `<span style="background: rgba(6, 182, 212, 0.15); color: #22d3ee; border: 1px solid rgba(6, 182, 212, 0.3); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600;">💻 ${isEn ? 'SSH Shell' : 'شل SSH'}</span>`
          : ch === 'REMOTE_DESKTOP_RDP'
          ? `<span style="background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.3); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600;">🖥️ ${isEn ? 'RDP Desktop' : 'دسکتاپ RDP'}</span>`
          : ch === 'REMOTE_DESKTOP_VNC'
          ? `<span style="background: rgba(139, 92, 246, 0.15); color: #a78bfa; border: 1px solid rgba(139, 92, 246, 0.3); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600;">🖥️ ${isEn ? 'VNC Desktop' : 'دسکتاپ VNC'}</span>`
          : ch === '3DOTS_ACTION'
          ? `<span style="background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.3); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600;">⚡ ${isEn ? '3-Dots Action' : 'اقدام ۳‌نقطه'}</span>`
          : `<span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600;">🔌 ${isEn ? 'API Dispatch' : 'فراخوانی API'}</span>`;

      const mod = String(sc.actionModule || sc.action_module || 'GENERAL_FLEET_ACTION');
      const modLabel =
        mod === 'SYSTEM_SERVICES' ? (isEn ? 'Services' : 'سرویس‌ها') :
        mod === 'CRON_MANAGER' ? (isEn ? 'Cron Jobs' : 'کرون‌جاب') :
        mod === 'FIREWALL_UFW' ? (isEn ? 'UFW Firewall' : 'فایروال') :
        mod === 'STORAGE_LVM' ? (isEn ? 'Storage & LVM' : 'دیسک و LVM') :
        mod === 'FILE_EXPLORER' ? (isEn ? 'File Explorer' : 'فایل منیجر') :
        mod === 'NGINX_MANAGEMENT' ? (isEn ? 'Nginx Web' : 'وب‌سرور Nginx') :
        mod === 'APACHE_MANAGEMENT' ? (isEn ? 'Apache Web' : 'وب‌سرور Apache') :
        mod === 'POSTGRESQL_MANAGEMENT' ? (isEn ? 'PostgreSQL' : 'دیتابیس پستگرس') :
        mod === 'MYSQL_MANAGEMENT' ? (isEn ? 'MySQL' : 'دیتابیس MySQL') :
        mod === 'REMOTE_DESKTOP' ? (isEn ? 'Remote GUI' : 'دسکتاپ ریموت') :
        (isEn ? 'Fleet Action' : 'عملیات سرور');

      const timeFormatted = new Date(sc.timestamp).toISOString().replace('T', ' ').substring(0, 19);
      const serverName = sc.serverName || sc.server_name || 'Server';
      const serverIp = sc.serverIp || sc.server_ip || '';
      const userName = sc.actor?.username || sc.userName || sc.user_name || 'admin';
      const clientIp = sc.actor?.ipAddress || sc.clientIp || sc.client_ip || '';
      const commandText = sc.command || sc.actionNameEn || sc.actionName || '-';

      return `
        <tr style="border-bottom: 1px solid #1e293b;">
          <td style="padding: 10px 10px; color: #94a3b8; font-size: 11px; white-space: nowrap; font-family: monospace;">
            ${timeFormatted}
          </td>
          <td style="padding: 10px 10px; text-align: center;">
            ${osBadge}
          </td>
          <td style="padding: 10px 10px; color: #f1f5f9; font-size: 12px;">
            <div style="font-weight: 600;">${serverName}</div>
            ${serverIp ? `<div style="color: #64748b; font-size: 11px; font-family: monospace;">${serverIp}</div>` : ''}
          </td>
          <td style="padding: 10px 10px; color: #e2e8f0; font-size: 12px;">
            <div style="font-weight: 500;">${userName}</div>
            ${clientIp ? `<div style="color: #64748b; font-size: 10px; font-family: monospace;">${clientIp}</div>` : ''}
          </td>
          <td style="padding: 10px 10px;">
            ${channelBadge}
          </td>
          <td style="padding: 10px 10px; color: #cbd5e1; font-size: 11px; font-weight: 500;">
            ${modLabel}
          </td>
          <td style="padding: 10px 10px;">
            <code style="background: #0f172a; padding: 4px 8px; border-radius: 4px; border: 1px solid #334155; font-family: monospace; font-size: 11px; color: #38bdf8; display: inline-block; max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${commandText}</code>
          </td>
          <td style="padding: 10px 10px; text-align: center;">
            <span style="color: ${riskColor}; font-size: 11px; font-weight: 700; text-transform: uppercase;">
              ${rLevel}
            </span>
          </td>
          <td style="padding: 10px 10px; text-align: center;">
            ${statusBadge}
          </td>
        </tr>
      `;
    }).join('');

    serverFleetSectionHtml = `
      <div style="margin-top: 32px;">
        <h3 style="color: #f1f5f9; font-size: 16px; margin: 0 0 12px 0; display: flex; align-items: center;">
          <span style="display: inline-block; width: 4px; height: 18px; background: #2dd4bf; margin-right: 8px; border-radius: 2px;"></span>
          ${isEn ? 'Server Fleet Command & Management Activity Trail' : 'ثبت تفصیلی فعالیت‌ها و دستورات ناوگان سرورها'}
          <span style="font-size: 12px; font-weight: normal; color: #94a3b8; margin-left: 8px;">(${displayServerCommands.length} ${isEn ? 'of' : 'از'} ${serverCommandLogs.length} ${isEn ? 'Events' : 'رویداد'})</span>
        </h3>
        <table style="width: 100%; border-collapse: collapse; background: #0b1120; border: 1px solid #1e293b; border-radius: 8px; overflow: hidden;">
          <thead>
            <tr style="background: #111827; border-bottom: 2px solid #1e293b; text-align: left;">
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Time (UTC)' : 'زمان'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase; text-align: center;">${isEn ? 'OS' : 'سیستم‌عامل'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Target Server' : 'سرور مقصد'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Operator' : 'کاربر'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Channel' : 'کانال'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Module' : 'ماژول'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Command / Action' : 'دستور / اقدام'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase; text-align: center;">${isEn ? 'Risk' : 'سطح ریسک'}</th>
              <th style="padding: 10px 10px; color: #94a3b8; font-size: 11px; text-transform: uppercase; text-align: center;">${isEn ? 'Status' : 'وضعیت'}</th>
            </tr>
          </thead>
          <tbody>
            ${serverRowsHtml}
          </tbody>
        </table>
      </div>
    `;

    const topActorsPills = summary.topServerActors.map(a =>
      `<span style="display: inline-block; background: #0b151f; border: 1px solid rgba(20, 184, 166, 0.3); color: #5eead4; padding: 2px 8px; border-radius: 9999px; font-size: 11px; margin: 2px 4px;"><strong>${a.username}</strong>: ${a.count}</span>`
    ).join('') || `<span style="color: #64748b; font-size: 11px;">${isEn ? 'None' : 'موردی ثبت نشده'}</span>`;

    const topServersPills = summary.topTargetServers.map(s =>
      `<span style="display: inline-block; background: #0b151f; border: 1px solid rgba(56, 189, 248, 0.3); color: #7dd3fc; padding: 2px 8px; border-radius: 9999px; font-size: 11px; margin: 2px 4px;"><strong>${s.serverName}</strong>: ${s.count}</span>`
    ).join('') || `<span style="color: #64748b; font-size: 11px;">${isEn ? 'None' : 'موردی ثبت نشده'}</span>`;

    serverFleetKpiDashboardHtml = `
    <!-- Server Fleet Intelligence & KPI Section -->
    <div style="background: linear-gradient(135deg, #091e28 0%, #0c1a24 100%); border: 1px solid rgba(20, 184, 166, 0.4); border-radius: 12px; padding: 20px; margin-bottom: 24px; box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.4);">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; border-bottom: 1px solid rgba(20, 184, 166, 0.2); padding-bottom: 12px;">
        <div>
          <h3 style="color: #2dd4bf; font-size: 16px; margin: 0; font-weight: 700;">
            🖥️ ${isEn ? 'Server Fleet & Remote Sessions KPI Summary' : 'شاخص‌های کلیدی ممیزی ناوگان سرورها و نشست‌های ریموت'}
          </h3>
          <p style="color: #94a3b8; font-size: 12px; margin: 4px 0 0 0;">
            ${isEn ? 'Aggregated telemetry across Linux & Windows fleet instances, interactive shells, and desktop sessions' : 'آمار تجمیعی سرورهای لینوکس و ویندوز، شل‌های تعاملی و نشست‌های ریموت دسکتاپ'}
          </p>
        </div>
        <span style="background: rgba(20, 184, 166, 0.15); color: #2dd4bf; border: 1px solid rgba(20, 184, 166, 0.35); padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 700;">
          ${serverCommandLogs.length} ${isEn ? 'Fleet Operations' : 'عملیات ناوگان'}
        </span>
      </div>

      <!-- 6 Fleet Sub-Cards Grid -->
      <table style="width: 100%; border-collapse: separate; border-spacing: 10px 0; margin-bottom: 16px;">
        <tr>
          <!-- SSH Sessions -->
          <td style="background: #0b151f; border: 1px solid rgba(6, 182, 212, 0.3); border-radius: 8px; padding: 12px; text-align: center; width: 16.6%;">
            <div style="color: #22d3ee; font-size: 10px; text-transform: uppercase; font-weight: 700;">💻 ${isEn ? 'SSH Shell' : 'شل SSH'}</div>
            <div style="color: #e0f2fe; font-size: 22px; font-weight: 800; margin: 4px 0 2px 0;">${summary.serverSshSessionsCount}</div>
            <div style="color: #67e8f9; font-size: 10px;">${isEn ? 'Interactive' : 'تعاملی'}</div>
          </td>
          <!-- RDP/VNC Desktops -->
          <td style="background: #0b151f; border: 1px solid rgba(59, 130, 246, 0.3); border-radius: 8px; padding: 12px; text-align: center; width: 16.6%;">
            <div style="color: #60a5fa; font-size: 10px; text-transform: uppercase; font-weight: 700;">🖥️ ${isEn ? 'RDP / VNC' : 'ریموت گرافیکی'}</div>
            <div style="color: #dbeafe; font-size: 22px; font-weight: 800; margin: 4px 0 2px 0;">${summary.serverRdpVncSessionsCount}</div>
            <div style="color: #93c5fd; font-size: 10px;">${isEn ? 'GUI Desktops' : 'دسکتاپ'}</div>
          </td>
          <!-- 3-Dots Quick Actions -->
          <td style="background: #0b151f; border: 1px solid rgba(245, 158, 11, 0.3); border-radius: 8px; padding: 12px; text-align: center; width: 16.6%;">
            <div style="color: #fbbf24; font-size: 10px; text-transform: uppercase; font-weight: 700;">⚡ ${isEn ? '3-Dots Action' : 'اقدام ۳‌نقطه'}</div>
            <div style="color: #fef3c7; font-size: 22px; font-weight: 800; margin: 4px 0 2px 0;">${summary.server3DotsActionsCount}</div>
            <div style="color: #fde68a; font-size: 10px;">${isEn ? 'Quick Ops' : 'مدیریتی'}</div>
          </td>
          <!-- High/Critical Risk -->
          <td style="background: #0b151f; border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 8px; padding: 12px; text-align: center; width: 16.6%;">
            <div style="color: #f87171; font-size: 10px; text-transform: uppercase; font-weight: 700;">⚠️ ${isEn ? 'Suspicious / Risk' : 'ریسک امنیتی'}</div>
            <div style="color: #fee2e2; font-size: 22px; font-weight: 800; margin: 4px 0 2px 0;">${summary.serverSuspiciousCommandsCount}</div>
            <div style="color: #fca5a5; font-size: 10px;">${isEn ? 'High Priority' : 'اولویت بالا'}</div>
          </td>
          <!-- Blocked / Denied -->
          <td style="background: #0b151f; border: 1px solid rgba(168, 85, 247, 0.3); border-radius: 8px; padding: 12px; text-align: center; width: 16.6%;">
            <div style="color: #c084fc; font-size: 10px; text-transform: uppercase; font-weight: 700;">🛡️ ${isEn ? 'Blocked / Denied' : 'بلاک / خطا'}</div>
            <div style="color: #f3e8ff; font-size: 22px; font-weight: 800; margin: 4px 0 2px 0;">${summary.serverBlockedActionsCount}</div>
            <div style="color: #e9d5ff; font-size: 10px;">${isEn ? 'Denied / Failed' : 'منع شده'}</div>
          </td>
          <!-- Unique Operators -->
          <td style="background: #0b151f; border: 1px solid rgba(20, 184, 166, 0.3); border-radius: 8px; padding: 12px; text-align: center; width: 16.6%;">
            <div style="color: #2dd4bf; font-size: 10px; text-transform: uppercase; font-weight: 700;">👥 ${isEn ? 'Active Actors' : 'کاربران فعال'}</div>
            <div style="color: #ccfbf1; font-size: 22px; font-weight: 800; margin: 4px 0 2px 0;">${summary.topServerActors.length}</div>
            <div style="color: #5eead4; font-size: 10px;">${isEn ? 'Operators' : 'اپراتور'}</div>
          </td>
        </tr>
      </table>

      <!-- Top Actors & Top Servers pills -->
      <table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px;">
        <tr>
          <td style="width: 50%; padding: 6px 8px; vertical-align: top;">
            <div style="color: #94a3b8; font-size: 11px; margin-bottom: 4px; font-weight: 600;">
              👤 ${isEn ? 'Top Active Server Operators:' : 'فعال‌ترین کاربران ناوگان سرورها:'}
            </div>
            <div>${topActorsPills}</div>
          </td>
          <td style="width: 50%; padding: 6px 8px; vertical-align: top;">
            <div style="color: #94a3b8; font-size: 11px; margin-bottom: 4px; font-weight: 600;">
              🖥️ ${isEn ? 'Most Managed Target Servers:' : 'پرترددترین سرورهای تحت مدیریت:'}
            </div>
            <div>${topServersPills}</div>
          </td>
        </tr>
      </table>
    </div>
    `;
  }

  // High risk callout banner if critical events exist
  let alertBannerHtml = '';
  if (summary.criticalCount > 0 || summary.warningCount > 0) {
    alertBannerHtml = `
      <div style="background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.35); border-left: 5px solid #ef4444; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
        <div style="display: flex; align-items: center;">
          <strong style="color: #f87171; font-size: 14px;">⚠️ ${isEn ? 'Security Attention Required' : 'توجه امنیتی مورد نیاز'}</strong>
        </div>
        <p style="color: #cbd5e1; font-size: 13px; margin: 6px 0 0 0; line-height: 1.5;">
          ${isEn 
            ? `This report includes <strong>${summary.criticalCount} critical</strong> and <strong>${summary.warningCount} warning</strong> events, as well as <strong>${summary.failedCount} failed or denied</strong> operations during the selected monitoring window.`
            : `این گزارش شامل <strong>${summary.criticalCount} رخداد بحرانی</strong>، <strong>${summary.warningCount} هشدار</strong> و <strong>${summary.failedCount} عملیات ناموفق یا منع‌شده</strong> در بازه زمانی پایش شده است.`
          }
        </p>
      </div>
    `;
  }

  return `
<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${isEn ? 'ltr' : 'rtl'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${reportTitle}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #030712; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f1f5f9; -webkit-font-smoothing: antialiased;">
  <div style="max-width: 960px; margin: 0 auto; padding: 24px 16px;">
    
    <!-- Top Corporate Header -->
    <div style="background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); border: 1px solid #312e81; border-radius: 12px; padding: 28px 24px; margin-bottom: 24px; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5);">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="vertical-align: middle;">
            <div style="display: flex; align-items: center;">
              <div style="display: inline-block; background: #6366f1; color: #ffffff; padding: 8px 12px; border-radius: 8px; font-weight: 800; font-size: 18px; letter-spacing: 0.5px; margin-right: 12px;">
                NET•TOPOLOGY
              </div>
              <span style="background: rgba(99, 102, 241, 0.2); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.4); padding: 4px 10px; border-radius: 9999px; font-size: 12px; font-weight: 600;">
                ${isEn ? 'Audit & Command Center' : 'مرکز ممیزی و وقایع'}
              </span>
            </div>
            <h1 style="color: #ffffff; font-size: 22px; margin: 12px 0 6px 0; font-weight: 700;">
              ${reportTitle}
            </h1>
            <p style="color: #94a3b8; font-size: 13px; margin: 0;">
              ${isEn ? 'Automated Periodic Infrastructure & Security Governance Audit Dispatch' : 'گزارش ممیزی خودکار زیرساخت شبکه و تغییرات امنیتی'}
            </p>
          </td>
          <td style="text-align: right; vertical-align: middle;">
            <div style="background: #0b0f19; border: 1px solid #1e293b; padding: 10px 14px; border-radius: 8px; display: inline-block; text-align: left;">
              <div style="color: #64748b; font-size: 11px; text-transform: uppercase; font-weight: 600;">${isEn ? 'Generated At' : 'تاریخ صدور'}</div>
              <div style="color: #e2e8f0; font-size: 12px; font-weight: 600; margin-top: 2px;">${nowStr}</div>
              <div style="color: #38bdf8; font-size: 11px; margin-top: 4px;">
                ${isEn ? `Window: Last ${config.timeframeHours}h` : `بازه: ${config.timeframeHours} ساعت گذشته`}
              </div>
            </div>
          </td>
        </tr>
      </table>
    </div>

    ${alertBannerHtml}

    <!-- Executive Metric Cards -->
    <div style="margin-bottom: 24px;">
      <table style="width: 100%; border-collapse: separate; border-spacing: 12px 0;">
        <tr>
          <!-- Total Events -->
          <td style="background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 16px; text-align: center; width: 20%;">
            <div style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: 600;">${isEn ? 'Total Events' : 'کل رویدادها'}</div>
            <div style="color: #f8fafc; font-size: 26px; font-weight: 800; margin: 6px 0 2px 0;">${summary.totalEvents}</div>
            <div style="color: #38bdf8; font-size: 11px;">${isEn ? 'Logged operations' : 'وقایع ثبت‌شده'}</div>
          </td>
          <!-- Critical / High -->
          <td style="background: #0f172a; border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 10px; padding: 16px; text-align: center; width: 20%;">
            <div style="color: #f87171; font-size: 11px; text-transform: uppercase; font-weight: 600;">${isEn ? 'Critical Alerts' : 'شدت بحرانی'}</div>
            <div style="color: #ef4444; font-size: 26px; font-weight: 800; margin: 6px 0 2px 0;">${summary.criticalCount}</div>
            <div style="color: #fca5a5; font-size: 11px;">${isEn ? 'High priority' : 'اولویت بالا'}</div>
          </td>
          <!-- Warnings -->
          <td style="background: #0f172a; border: 1px solid rgba(245, 158, 11, 0.3); border-radius: 10px; padding: 16px; text-align: center; width: 20%;">
            <div style="color: #fbbf24; font-size: 11px; text-transform: uppercase; font-weight: 600;">${isEn ? 'Warnings' : 'هشدارها'}</div>
            <div style="color: #f59e0b; font-size: 26px; font-weight: 800; margin: 6px 0 2px 0;">${summary.warningCount}</div>
            <div style="color: #fde68a; font-size: 11px;">${isEn ? 'Modifications' : 'تغییرات حساس'}</div>
          </td>
          <!-- Failed / Denied -->
          <td style="background: #0f172a; border: 1px solid rgba(168, 85, 247, 0.3); border-radius: 10px; padding: 16px; text-align: center; width: 20%;">
            <div style="color: #c084fc; font-size: 11px; text-transform: uppercase; font-weight: 600;">${isEn ? 'Failed / Denied' : 'ناموفق / رد شده'}</div>
            <div style="color: #a855f7; font-size: 26px; font-weight: 800; margin: 6px 0 2px 0;">${summary.failedCount}</div>
            <div style="color: #e9d5ff; font-size: 11px;">${isEn ? 'Exceptions' : 'خطا یا منع دسترسی'}</div>
          </td>
          <!-- Target Assets -->
          <td style="background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 16px; text-align: center; width: 20%;">
            <div style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: 600;">${isEn ? 'Target Assets' : 'دارایی‌های هدف'}</div>
            <div style="color: #34d399; font-size: 26px; font-weight: 800; margin: 6px 0 2px 0;">${summary.targetAssetsCount}</div>
            <div style="color: #6ee7b7; font-size: 11px;">${isEn ? 'Devices & Objects' : 'تجهیزات و اشیاء'}</div>
          </td>
        </tr>
      </table>
    </div>

    ${serverFleetKpiDashboardHtml}

    <!-- Category Distribution Breakdown -->
    <div style="background: #0b1120; border: 1px solid #1e293b; border-radius: 10px; padding: 18px 20px; margin-bottom: 24px;">
      <h3 style="color: #f1f5f9; font-size: 15px; margin: 0 0 14px 0; font-weight: 600;">
        📊 ${isEn ? 'Distribution by Operational Category' : 'تفکیک رخدادها بر اساس دسته‌بندی‌های عملیاتی'}
      </h3>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 1px solid #334155; text-align: left;">
            <th style="padding: 8px 14px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Category' : 'دسته‌بندی'}</th>
            <th style="padding: 8px 14px; color: #94a3b8; font-size: 11px; text-transform: uppercase; text-align: center;">${isEn ? 'Events Count' : 'تعداد'}</th>
            <th style="padding: 8px 14px; color: #94a3b8; font-size: 11px; text-transform: uppercase; text-align: right;">${isEn ? 'Share (%)' : 'سهم'}</th>
          </tr>
        </thead>
        <tbody>
          ${catRowsHtml || '<tr><td colspan="3" style="padding: 12px; text-align: center; color: #64748b;">No events logged for selected categories</td></tr>'}
        </tbody>
      </table>
    </div>

    <!-- Detailed Audit Events Table -->
    <div style="background: #0b1120; border: 1px solid #1e293b; border-radius: 10px; padding: 20px; margin-bottom: 24px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
        <h3 style="color: #f1f5f9; font-size: 16px; margin: 0; font-weight: 600;">
          📜 ${isEn ? 'Infrastructure & Security Audit Trail' : 'ثبت تفصیلی وقایع ممیزی و امنیت'}
          <span style="font-size: 12px; font-weight: normal; color: #94a3b8; margin-left: 8px;">(${portalLogs.length} ${isEn ? 'Events' : 'رویداد'})</span>
        </h3>
      </div>
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #1e293b; border-radius: 8px; overflow: hidden;">
        <thead>
          <tr style="background: #111827; border-bottom: 2px solid #1e293b; text-align: left;">
            <th style="padding: 10px 12px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Timestamp (UTC)' : 'زمان'}</th>
            <th style="padding: 10px 12px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Severity' : 'شدت'}</th>
            <th style="padding: 10px 12px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Category' : 'دسته'}</th>
            <th style="padding: 10px 12px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Actor' : 'اپراتور'}</th>
            <th style="padding: 10px 12px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Target' : 'هدف'}</th>
            <th style="padding: 10px 12px; color: #94a3b8; font-size: 11px; text-transform: uppercase;">${isEn ? 'Action & Description' : 'عملیات و شرح'}</th>
            <th style="padding: 10px 12px; color: #94a3b8; font-size: 11px; text-transform: uppercase; text-align: center;">${isEn ? 'Status' : 'وضعیت'}</th>
          </tr>
        </thead>
        <tbody>
          ${portalRowsHtml || '<tr><td colspan="7" style="padding: 24px; text-align: center; color: #64748b;">No audit records matching the specified filters</td></tr>'}
        </tbody>
      </table>
    </div>

    <!-- Commands Section (if enabled) -->
    ${commandSectionHtml}

    <!-- Server Fleet Section (if enabled) -->
    ${serverFleetSectionHtml}

    <!-- Enterprise Confidentiality Footer -->
    <div style="border-top: 1px solid #1e293b; padding-top: 20px; margin-top: 36px; text-align: center;">
      <p style="color: #64748b; font-size: 12px; margin: 0 0 6px 0;">
        ${isEn 
          ? 'Automated delivery powered by NetTopology SMTP Gateway. This is a strictly confidential network security audit document intended exclusively for authorized system administrators.' 
          : 'ارسال خودکار از طریق درگاه SMTP نت‌توپولوژی. این گزارش یک سند محرمانه امنیتی بوده و صرفاً جهت استفاده مدیران مجاز سامانه است.'}
      </p>
      <p style="color: #475569; font-size: 11px; margin: 0;">
        NetTopology Management Suite • System Architecture v1.364.0 • Host: ${smtpSenderEmail || 'Core Gateway'}
      </p>
    </div>

  </div>
</body>
</html>
  `;
}

/**
 * Creates CSV export string of logs for attachment
 */
export function generateAuditReportCsv(
  portalLogs: any[] = [],
  commandLogs: any[] = [],
  serverCommandLogs: any[] = []
): string {
  const lines: string[] = [];
  lines.push('Type,Timestamp,Severity_Or_Risk,Category_Or_Module,Actor,Actor_IP,Target,Action_Or_Channel,Details_Or_Command,Status');

  for (const log of portalLogs) {
    const row = [
      'PORTAL_AUDIT',
      `"${log.timestamp || ''}"`,
      `"${log.severity || ''}"`,
      `"${log.category || ''}"`,
      `"${log.actor?.username || ''}"`,
      `"${log.actor?.ipAddress || ''}"`,
      `"${(log.target?.name || log.target?.id || '').replace(/"/g, '""')}"`,
      `"${(log.action || '').replace(/"/g, '""')}"`,
      `"${(log.details || log.title || '').replace(/"/g, '""')}"`,
      `"${log.status || ''}"`,
    ];
    lines.push(row.join(','));
  }

  for (const cmd of commandLogs) {
    const row = [
      'DEVICE_COMMAND',
      `"${cmd.timestamp || ''}"`,
      `"${cmd.riskLevel || ''}"`,
      '"device_commands"',
      `"${cmd.actor?.username || ''}"`,
      `"${cmd.actor?.ipAddress || ''}"`,
      `"${(cmd.deviceName || cmd.deviceIp || '').replace(/"/g, '""')}"`,
      `"${(cmd.channel || '').replace(/"/g, '""')}"`,
      `"${(cmd.command || cmd.outputSummary || cmd.notes || '').replace(/"/g, '""')}"`,
      `"${cmd.status || ''}"`,
    ];
    lines.push(row.join(','));
  }

  const rawServerLogs = Array.isArray(serverCommandLogs) ? serverCommandLogs : [];
  for (const sc of rawServerLogs) {
    const row = [
      'SERVER_COMMAND',
      `"${sc.timestamp || ''}"`,
      `"${sc.riskLevel || sc.risk_level || ''}"`,
      `"${sc.actionModule || sc.action_module || 'SERVER_FLEET'}"`,
      `"${sc.actor?.username || sc.userName || sc.user_name || ''}"`,
      `"${sc.actor?.ipAddress || sc.clientIp || sc.client_ip || ''}"`,
      `"${(sc.serverName || sc.server_name || sc.serverIp || sc.server_ip || '').replace(/"/g, '""')}"`,
      `"${(sc.channel || sc.actionNameEn || sc.actionName || '').replace(/"/g, '""')}"`,
      `"${(sc.command || sc.outputSummaryEn || sc.outputSummary || '').replace(/"/g, '""')}"`,
      `"${sc.status || ''}"`,
    ];
    lines.push(row.join(','));
  }

  return lines.join('\n');
}

/**
 * Creates dedicated CSV export string of server fleet command & activity logs for attachment
 */
export function generateServerFleetAuditCsv(serverCommandLogs: any[] = []): string {
  const lines: string[] = [];
  lines.push('ID,Timestamp,OS_Type,Server_ID,Server_Name,Server_IP,Actor_Username,Client_IP,Channel,Action_Module,Command_Or_Action,Risk_Level,Status');

  const rawServerLogs = Array.isArray(serverCommandLogs) ? serverCommandLogs : [];
  for (const sc of rawServerLogs) {
    const row = [
      `"${sc.id || ''}"`,
      `"${sc.timestamp || ''}"`,
      `"${sc.osType || sc.os_type || 'linux'}"`,
      `"${sc.serverId || sc.server_id || ''}"`,
      `"${(sc.serverName || sc.server_name || '').replace(/"/g, '""')}"`,
      `"${sc.serverIp || sc.server_ip || ''}"`,
      `"${(sc.actor?.username || sc.userName || sc.user_name || '').replace(/"/g, '""')}"`,
      `"${sc.actor?.ipAddress || sc.clientIp || sc.client_ip || ''}"`,
      `"${(sc.channel || '').replace(/"/g, '""')}"`,
      `"${(sc.actionModule || sc.action_module || '').replace(/"/g, '""')}"`,
      `"${(sc.command || sc.actionNameEn || sc.actionName || '').replace(/"/g, '""')}"`,
      `"${sc.riskLevel || sc.risk_level || 'low'}"`,
      `"${sc.status || 'SUCCESS'}"`,
    ];
    lines.push(row.join(','));
  }

  return lines.join('\n');
}

/**
 * Sends the audit report email to configured recipients using the system SMTP configuration
 */
export async function sendAuditReportEmail(payload: AuditReportDataPayload): Promise<{
  success: boolean;
  messageId?: string;
  reportType?: AuditEmailReportType;
  recipients: string[];
  totalLogs: number;
  portalLogsCount: number;
  commandLogsCount: number;
  serverCommandLogsCount: number;
  imagicleCallsCount?: number;
  ticketingCount?: number;
  assetsCount?: number;
  latencyMs: number;
  timestamp: string;
  error?: string;
  error_fa?: string;
}> {
  const startTime = Date.now();
  const smtpConfig = await getEmailConfig();
  const baseSchedule =
    payload.config?.id
      ? (await getAuditEmailReportById(payload.config.id)) || (await getAuditReportSchedule())
      : await getAuditReportSchedule();

  // Merge override config with stored schedule
  const effectiveConfig: AuditReportScheduleConfig = {
    ...baseSchedule,
    ...(payload.config || {}),
  };

  const resolvedReportType: AuditEmailReportType = normalizeAuditEmailReportType(effectiveConfig.reportType);
  const isImagicleReport = resolvedReportType === 'voip_imagicle';
  const isTicketingReport = resolvedReportType === 'servicedesk_tickets';
  const isAssetsReport = resolvedReportType === 'servicedesk_assets';
  const resolvedIsEn =
    effectiveConfig.reportLanguage === 'fa'
      ? false
      : effectiveConfig.reportLanguage === 'en'
      ? true
      : payload.isEn !== undefined
      ? payload.isEn
      : true;

  const persistLastRunStatus = async (status: 'success' | 'failed', errorMsg?: string) => {
    const patch = {
      lastSentAt: new Date().toISOString(),
      lastSendStatus: status,
      lastSendError: errorMsg,
    };
    if (effectiveConfig.id) {
      await saveAuditEmailReport({ id: effectiveConfig.id, ...patch }, payload.generatedBy || 'system');
    } else {
      await saveAuditReportSchedule(patch, payload.generatedBy || 'system');
    }
  };

  // 1. Validate SMTP Configuration
  if (!smtpConfig.smtp_host || smtpConfig.smtp_host.trim().length === 0) {
    return {
      success: false,
      reportType: resolvedReportType,
      recipients: effectiveConfig.recipients,
      totalLogs: 0,
      portalLogsCount: 0,
      commandLogsCount: 0,
      serverCommandLogsCount: 0,
      latencyMs: Date.now() - startTime,
      timestamp: new Date().toISOString(),
      error: 'SMTP host is not configured. Please configure SMTP Connection & Account Parameters first in Settings > Email.',
      error_fa: 'مشخصات سرور SMTP تنظیم نشده است. لطفاً ابتدا در بخش تنظیمات > ایمیل، اطلاعات سرور SMTP را وارد نمایید.',
    };
  }

  // 2. Validate Recipients
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const validRecipients = Array.from(
    new Set(
      (effectiveConfig.recipients || [])
        .map((r: string) => String(r || '').trim().replace(/[\r\n]+/g, ''))
        .filter((r: string) => r.length <= 254 && emailRegex.test(r))
    )
  ).slice(0, 50);

  if (validRecipients.length === 0) {
    return {
      success: false,
      reportType: resolvedReportType,
      recipients: [],
      totalLogs: 0,
      portalLogsCount: 0,
      commandLogsCount: 0,
      serverCommandLogsCount: 0,
      latencyMs: Date.now() - startTime,
      timestamp: new Date().toISOString(),
      error: 'No valid recipient email addresses configured for this report.',
      error_fa: 'هیچ آدرس ایمیل معتبری برای دریافت گزارش مشخص نشده است.',
    };
  }

  // Branch A: Imagicle VoIP Call Analytics Scheduled Email Report
  if (isImagicleReport) {
    try {
      const bundle = await generateImagicleEmailReportBundle({
        config: effectiveConfig,
        isEn: resolvedIsEn,
        generatedBy: payload.generatedBy || 'Scheduled Report Daemon',
        generatedByRole: payload.generatedByRole || 'System',
        smtpSenderEmail: smtpConfig.from_email || smtpConfig.smtp_user,
      });

      const attachments: any[] = [];
      const attachHtml = effectiveConfig.imagicleConfig?.attachHtml !== false;
      if (attachHtml && bundle.attachmentHtml) {
        attachments.push({
          filename: bundle.attachmentFilename,
          content: bundle.attachmentHtml,
          contentType: 'text/html; charset=utf-8',
        });
      }

      const transport = createMailTransport(smtpConfig);
      const fromName = sanitizeEmailHeaderValue(smtpConfig.from_name, 'NetTopology Alerts');
      const mailOptions = {
        from: `"${fromName}" <${smtpConfig.from_email || smtpConfig.smtp_user}>`,
        to: validRecipients.join(', '),
        subject: bundle.subject,
        html: bundle.emailBodyHtml,
        attachments,
      };

      const info = await transport.sendMail(mailOptions);
      const latencyMs = Date.now() - startTime;

      await persistLastRunStatus('success', undefined);

      await addAuditLog({
        action: 'IMAGICLE_AUDIT_REPORT_EMAIL_SENT',
        category: 'system_auth',
        target: validRecipients.join(', '),
        status: 'success',
        details: `Imagicle VoIP call report dispatched to ${validRecipients.length} recipients (${bundle.totalCalls} calls in scope, range: ${effectiveConfig.imagicleConfig?.range || 'yesterday'}, latency: ${latencyMs}ms).`,
      });

      return {
        success: true,
        reportType: 'voip_imagicle',
        messageId: info.messageId,
        recipients: validRecipients,
        totalLogs: bundle.totalCalls,
        portalLogsCount: 0,
        commandLogsCount: 0,
        serverCommandLogsCount: 0,
        imagicleCallsCount: bundle.totalCalls,
        latencyMs,
        timestamp: new Date().toISOString(),
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      const errorMsg = err?.errorEn || err?.message || String(err);
      const errorMsgFa = err?.errorFa || `خطا در تولید یا ارسال گزارش تماس‌های ایمجیکل: ${errorMsg}`;

      await persistLastRunStatus('failed', errorMsg);

      await addAuditLog({
        action: 'IMAGICLE_AUDIT_REPORT_EMAIL_FAILED',
        category: 'system_auth',
        target: validRecipients.join(', '),
        status: 'failed',
        details: `Failed to dispatch Imagicle VoIP call report: ${errorMsg}`,
      });

      return {
        success: false,
        reportType: 'voip_imagicle',
        recipients: validRecipients,
        totalLogs: 0,
        portalLogsCount: 0,
        commandLogsCount: 0,
        serverCommandLogsCount: 0,
        imagicleCallsCount: 0,
        latencyMs,
        timestamp: new Date().toISOString(),
        error: errorMsg,
        error_fa: errorMsgFa,
      };
    }
  }

  // Branch A2: ManageEngine ServiceDesk Plus Ticketing Scheduled Email Report
  if (isTicketingReport) {
    try {
      const bundle = await generateSdpTicketingEmailReportBundle({
        config: effectiveConfig,
        isEn: resolvedIsEn,
        generatedBy: payload.generatedBy || 'Scheduled Report Daemon',
        generatedByRole: payload.generatedByRole || 'System',
        smtpSenderEmail: smtpConfig.from_email || smtpConfig.smtp_user,
      });

      const attachments: any[] = [];
      if (effectiveConfig.ticketingConfig?.attachHtml !== false && bundle.attachmentHtml) {
        attachments.push({
          filename: bundle.attachmentFilename,
          content: bundle.attachmentHtml,
          contentType: 'text/html; charset=utf-8',
        });
      }
      if (effectiveConfig.ticketingConfig?.attachCsv && bundle.attachmentCsv) {
        attachments.push({
          filename: bundle.csvFilename,
          content: bundle.attachmentCsv,
          contentType: 'text/csv; charset=utf-8',
        });
      }

      const transport = createMailTransport(smtpConfig);
      const fromName = sanitizeEmailHeaderValue(smtpConfig.from_name, 'NetTopology Alerts');
      const info = await transport.sendMail({
        from: `"${fromName}" <${smtpConfig.from_email || smtpConfig.smtp_user}>`,
        to: validRecipients.join(', '),
        subject: bundle.subject,
        html: bundle.emailBodyHtml,
        attachments,
      });
      const latencyMs = Date.now() - startTime;

      await persistLastRunStatus('success', undefined);

      await addAuditLog({
        action: 'SDP_TICKETS_AUDIT_REPORT_EMAIL_SENT',
        category: 'system_auth',
        target: validRecipients.join(', '),
        status: 'success',
        details: `ServiceDesk Plus Ticketing report dispatched to ${validRecipients.length} recipients (${bundle.totalTickets} tickets in scope, latency: ${latencyMs}ms).`,
      });

      return {
        success: true,
        reportType: 'servicedesk_tickets',
        messageId: info.messageId,
        recipients: validRecipients,
        totalLogs: bundle.totalTickets,
        portalLogsCount: 0,
        commandLogsCount: 0,
        serverCommandLogsCount: 0,
        ticketingCount: bundle.totalTickets,
        latencyMs,
        timestamp: new Date().toISOString(),
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      const errorMsg = err?.errorEn || err?.message || String(err);
      const errorMsgFa = err?.errorFa || `خطا در تولید یا ارسال گزارش تیکتینگ هلپ‌دسک: ${errorMsg}`;

      await persistLastRunStatus('failed', errorMsg);

      await addAuditLog({
        action: 'SDP_TICKETS_AUDIT_REPORT_EMAIL_FAILED',
        category: 'system_auth',
        target: validRecipients.join(', '),
        status: 'failed',
        details: `Failed to dispatch ServiceDesk Plus Ticketing report: ${errorMsg}`,
      });

      return {
        success: false,
        reportType: 'servicedesk_tickets',
        recipients: validRecipients,
        totalLogs: 0,
        portalLogsCount: 0,
        commandLogsCount: 0,
        serverCommandLogsCount: 0,
        ticketingCount: 0,
        latencyMs,
        timestamp: new Date().toISOString(),
        error: errorMsg,
        error_fa: errorMsgFa,
      };
    }
  }

  // Branch A3: ManageEngine ServiceDesk Plus Assets Scheduled Email Report
  if (isAssetsReport) {
    try {
      const bundle = await generateSdpAssetsEmailReportBundle({
        config: effectiveConfig,
        isEn: resolvedIsEn,
        generatedBy: payload.generatedBy || 'Scheduled Report Daemon',
        generatedByRole: payload.generatedByRole || 'System',
        smtpSenderEmail: smtpConfig.from_email || smtpConfig.smtp_user,
      });

      const attachments: any[] = [];
      if (effectiveConfig.assetsConfig?.attachHtml !== false && bundle.attachmentHtml) {
        attachments.push({
          filename: bundle.attachmentFilename,
          content: bundle.attachmentHtml,
          contentType: 'text/html; charset=utf-8',
        });
      }
      if (effectiveConfig.assetsConfig?.attachCsv && bundle.attachmentCsv) {
        attachments.push({
          filename: bundle.csvFilename,
          content: bundle.attachmentCsv,
          contentType: 'text/csv; charset=utf-8',
        });
      }

      const transport = createMailTransport(smtpConfig);
      const fromName = sanitizeEmailHeaderValue(smtpConfig.from_name, 'NetTopology Alerts');
      const info = await transport.sendMail({
        from: `"${fromName}" <${smtpConfig.from_email || smtpConfig.smtp_user}>`,
        to: validRecipients.join(', '),
        subject: bundle.subject,
        html: bundle.emailBodyHtml,
        attachments,
      });
      const latencyMs = Date.now() - startTime;

      await persistLastRunStatus('success', undefined);

      await addAuditLog({
        action: 'SDP_ASSETS_AUDIT_REPORT_EMAIL_SENT',
        category: 'system_auth',
        target: validRecipients.join(', '),
        status: 'success',
        details: `ServiceDesk Plus Assets report dispatched to ${validRecipients.length} recipients (${bundle.totalAssets} assets in scope, latency: ${latencyMs}ms).`,
      });

      return {
        success: true,
        reportType: 'servicedesk_assets',
        messageId: info.messageId,
        recipients: validRecipients,
        totalLogs: bundle.totalAssets,
        portalLogsCount: 0,
        commandLogsCount: 0,
        serverCommandLogsCount: 0,
        assetsCount: bundle.totalAssets,
        latencyMs,
        timestamp: new Date().toISOString(),
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      const errorMsg = err?.errorEn || err?.message || String(err);
      const errorMsgFa = err?.errorFa || `خطا در تولید یا ارسال گزارش دارایی‌ها (Assets): ${errorMsg}`;

      await persistLastRunStatus('failed', errorMsg);

      await addAuditLog({
        action: 'SDP_ASSETS_AUDIT_REPORT_EMAIL_FAILED',
        category: 'system_auth',
        target: validRecipients.join(', '),
        status: 'failed',
        details: `Failed to dispatch ServiceDesk Plus Assets report: ${errorMsg}`,
      });

      return {
        success: false,
        reportType: 'servicedesk_assets',
        recipients: validRecipients,
        totalLogs: 0,
        portalLogsCount: 0,
        commandLogsCount: 0,
        serverCommandLogsCount: 0,
        assetsCount: 0,
        latencyMs,
        timestamp: new Date().toISOString(),
        error: errorMsg,
        error_fa: errorMsgFa,
      };
    }
  }

  // Branch B: Standard Audit Logs & Server Fleet Email Report
  // 3. Fetch server command logs if not provided and enabled
  let rawServerCommands = payload.serverCommandLogs || [];
  if (rawServerCommands.length === 0 && effectiveConfig.includeServerCommands !== false) {
    try {
      rawServerCommands = await getServerCommandLogs({ limit: 1000 });
    } catch (err) {
      console.warn('[Audit Report] Could not load server command logs from DB:', err);
    }
  }

  // 4. Filter Logs
  const { filteredPortal, filteredCommands, filteredServerCommands } = filterLogsForReport(
    payload.portalLogs || [],
    payload.commandLogs || [],
    effectiveConfig,
    rawServerCommands
  );

  const totalLogs = filteredPortal.length + filteredCommands.length + filteredServerCommands.length;

  // 5. Generate HTML and optional CSV attachment
  const htmlContent = generateAuditReportHtml({
    config: effectiveConfig,
    portalLogs: filteredPortal,
    commandLogs: filteredCommands,
    serverCommandLogs: filteredServerCommands,
    smtpSenderEmail: smtpConfig.from_email || smtpConfig.smtp_user,
    isEn: resolvedIsEn,
  });

  const attachments: any[] = [];
  if (effectiveConfig.attachCsv) {
    const dateStr = new Date().toISOString().substring(0, 10);
    const csvContent = generateAuditReportCsv(filteredPortal, filteredCommands, filteredServerCommands);
    attachments.push({
      filename: `nettopology_audit_report_${dateStr}.csv`,
      content: csvContent,
      contentType: 'text/csv',
    });

    if (filteredServerCommands.length > 0) {
      const serverFleetCsv = generateServerFleetAuditCsv(filteredServerCommands);
      attachments.push({
        filename: `server_fleet_audit_${dateStr}.csv`,
        content: serverFleetCsv,
        contentType: 'text/csv',
      });
    }
  }

  // 6. Send Email via Mail Transport
  try {
    const transport = createMailTransport(smtpConfig);
    const dateStr = new Date().toISOString().substring(0, 10);
    const resolvedSubject = sanitizeEmailHeaderValue(
      effectiveConfig.reportTitle
        ? `${effectiveConfig.reportTitle} [${dateStr}]`
        : `[NetTopology] Enterprise Audit & Activity Report - ${dateStr}`,
      `[NetTopology] Enterprise Audit & Activity Report - ${dateStr}`
    );

    const fromName = sanitizeEmailHeaderValue(smtpConfig.from_name, 'NetTopology Alerts');
    const mailOptions = {
      from: `"${fromName}" <${smtpConfig.from_email || smtpConfig.smtp_user}>`,
      to: validRecipients.join(', '),
      subject: resolvedSubject,
      html: htmlContent,
      attachments,
    };

    const info = await transport.sendMail(mailOptions);
    const latencyMs = Date.now() - startTime;

    // Update last sent timestamp on the exact schedule ID
    await persistLastRunStatus('success', undefined);

    // Record system audit log
    await addAuditLog({
      action: 'AUDIT_REPORT_EMAIL_SENT',
      category: 'system_auth',
      target: validRecipients.join(', '),
      status: 'success',
      details: `Audit report successfully dispatched to ${validRecipients.length} recipients (${totalLogs} total events included, latency: ${latencyMs}ms).`,
    });

    return {
      success: true,
      reportType: 'audit_fleet',
      messageId: info.messageId,
      recipients: validRecipients,
      totalLogs,
      portalLogsCount: filteredPortal.length,
      commandLogsCount: filteredCommands.length,
      serverCommandLogsCount: filteredServerCommands.length,
      latencyMs,
      timestamp: new Date().toISOString(),
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    const errorMsg = err.message || String(err);

    // Update last sent status as failed on the exact schedule ID
    await persistLastRunStatus('failed', errorMsg);

    // Record system audit log
    await addAuditLog({
      action: 'AUDIT_REPORT_EMAIL_FAILED',
      category: 'system_auth',
      target: validRecipients.join(', '),
      status: 'failed',
      details: `Failed to dispatch audit report: ${errorMsg}`,
    });

    return {
      success: false,
      reportType: 'audit_fleet',
      recipients: validRecipients,
      totalLogs,
      portalLogsCount: filteredPortal.length,
      commandLogsCount: filteredCommands.length,
      serverCommandLogsCount: filteredServerCommands.length,
      latencyMs,
      timestamp: new Date().toISOString(),
      error: `Failed to send email via SMTP: ${errorMsg}`,
      error_fa: `خطا در ارسال ایمیل از طریق سرور SMTP: ${errorMsg}`,
    };
  }
}
