import {
  ManageEngineSdpDateRangePreset,
  SdpReportStatusColumn,
  SdpReportTechnicianMetric,
  SdpReportTicketMetric,
  SdpTicketsReportPayload,
} from '../types';
import { printHtmlViaHiddenFrame } from './manageEngineAssetsReportExport';

export type SdpReportExportSection =
  | 'comparison'
  | 'time_hold'
  | 'tags'
  | 'detailed_metrics'
  | 'reopened'
  | 'top_time'
  | 'tickets_detail';

export interface SdpReportExportOptions {
  sections?: SdpReportExportSection[] | 'all';
}

function formatReportDateTime(ms: number | null | undefined, isEn: boolean, fallback?: string): string {
  if (ms && Number.isFinite(ms)) {
    try {
      return new Intl.DateTimeFormat(isEn ? 'en-GB' : 'fa-IR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toISOString().replace('T', ' ').slice(0, 16);
    }
  }
  if (fallback && fallback.trim()) return fallback.trim();
  return '—';
}

export function formatReportDuration(ms: number | null | undefined, isEn: boolean): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return '—';
  }
  const totalSec = Math.round(ms / 1000);
  if (totalSec === 0) return isEn ? '0m' : '۰ دقیقه';
  if (totalSec < 60) return isEn ? `${totalSec}s` : `${totalSec} ثانیه`;
  const totalMin = Math.floor(totalSec / 60);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(isEn ? `${days}d` : `${days} روز`);
  if (hours > 0) parts.push(isEn ? `${hours}h` : `${hours} ساعت`);
  if (mins > 0 && days === 0) parts.push(isEn ? `${mins}m` : `${mins} دقیقه`);
  return parts.join(' ') || (isEn ? '< 1m' : 'کمتر از ۱ دقیقه');
}

export function getDatePresetLabel(
  preset: ManageEngineSdpDateRangePreset,
  isEn: boolean
): string {
  switch (preset) {
    case 'all':
      return isEn ? 'All Dates' : 'همه تاریخ‌ها';
    case 'today':
      return isEn ? 'Today' : 'امروز';
    case 'yesterday':
      return isEn ? 'Yesterday' : 'دیروز';
    case '7d':
      return isEn ? 'Last 7 Days' : '۷ روز گذشته';
    case '14d':
      return isEn ? 'Last 14 Days' : '۱۴ روز گذشته';
    case '30d':
      return isEn ? 'Last 1 Month (30d)' : '۱ ماه گذشته';
    case '60d':
      return isEn ? 'Last 2 Months (60d)' : '۲ ماه گذشته';
    case '90d':
      return isEn ? 'Last 3 Months (90d)' : '۳ ماه گذشته';
    case '180d':
      return isEn ? 'Last 6 Months (180d)' : '۶ ماه گذشته';
    case '270d':
      return isEn ? 'Last 9 Months (270d)' : '۹ ماه گذشته';
    case '1y':
      return isEn ? 'Last 1 Year' : '۱ سال گذشته';
    case '2y':
      return isEn ? 'Last 2 Years' : '۲ سال گذشته';
    case 'custom':
      return isEn ? 'Custom Range' : 'بازه دلخواه';
    default:
      return String(preset);
  }
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(raw: unknown): string {
  const s = String(raw ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function fmtNum(val: number, isEn: boolean, decimals = 0): string {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtIsoDateTime(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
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

function buildSvgDualBarChart(params: {
  items: Array<{ label: string; primary: number; secondary?: number }>;
  primaryColor: string;
  secondaryColor?: string;
  primaryLabel: string;
  secondaryLabel?: string;
  width?: number;
  height?: number;
}): string {
  const width = params.width || 760;
  const height = params.height || 210;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const items = params.items.slice(0, 48);
  if (items.length === 0) {
    return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}"><text x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="#64748b" font-size="12">—</text></svg>`;
  }

  const maxVal = Math.max(
    1,
    ...items.map((i) => Math.max(i.primary, i.secondary || 0))
  );
  const slotW = plotW / items.length;
  const hasSecondary = items.some((i) => i.secondary !== undefined);
  const barW = hasSecondary
    ? Math.max(3, Math.min(18, (slotW * 0.68) / 2))
    : Math.max(4, Math.min(26, slotW * 0.68));

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = padT + plotH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/><text x="${padL - 6}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="10" font-family="monospace">${val}</text>`;
    })
    .join('');

  const labelStep = Math.max(1, Math.ceil(items.length / 10));
  const bars = items
    .map((item, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const h1 = (item.primary / maxVal) * plotH;
      const y1 = padT + plotH - h1;
      const x1 = hasSecondary ? cx - barW - 1 : cx - barW / 2;
      let out = `<rect x="${x1.toFixed(1)}" y="${y1.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h1).toFixed(1)}" rx="2" fill="${params.primaryColor}"/>`;
      if (hasSecondary) {
        const v2 = item.secondary || 0;
        const h2 = (v2 / maxVal) * plotH;
        const y2 = padT + plotH - h2;
        const x2 = cx + 1;
        out += `<rect x="${x2.toFixed(1)}" y="${y2.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h2).toFixed(1)}" rx="2" fill="${params.secondaryColor || '#10b981'}"/>`;
      }
      if (idx % labelStep === 0 || idx === items.length - 1) {
        out += `<text x="${cx.toFixed(1)}" y="${height - 10}" text-anchor="middle" fill="#475569" font-size="9" font-family="monospace">${escapeHtml(item.label.slice(-5))}</text>`;
      }
      return out;
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" xmlns="http://www.w3.org/2000/svg">${gridLines}${bars}</svg>`;
}

export function buildSdpTicketsReportHtml(
  report: SdpTicketsReportPayload,
  isEn: boolean,
  options?: SdpReportExportOptions
): string {
  const dir = isEn ? 'ltr' : 'rtl';
  const lang = isEn ? 'en' : 'fa';
  const title = isEn
    ? `ManageEngine ServiceDesk Plus — Ticketing Analytics Report`
    : `گزارش جامع تحلیلی تیکتینگ — ManageEngine ServiceDesk Plus`;

  const rawSections = options?.sections;
  const isFullReport =
    !rawSections || rawSections === 'all' || (Array.isArray(rawSections) && rawSections.length === 0);
  const sectionSet = new Set<SdpReportExportSection>(
    Array.isArray(rawSections) ? rawSections : []
  );
  const includeSection = (id: SdpReportExportSection) => isFullReport || sectionSet.has(id);

  const techRows =
    report.isComparisonMode || report.selectedTechnicians.length > 0
      ? report.selectedTechnicianMetrics
      : report.technicianMetrics;
  const comparisonCols =
    report.selectedTechnicianMetrics.length >= 2 ? report.selectedTechnicianMetrics : techRows;

  const dailySvg = isFullReport
    ? buildSvgDualBarChart({
        items: report.dailySeries.map((d) => ({
          label: d.label,
          primary: report.selectedTechnicians.length > 0 ? d.selectedIncomingCount : d.incomingCount,
          secondary: report.selectedTechnicians.length > 0 ? d.selectedResolvedCount : d.resolvedCount,
        })),
        primaryColor: '#0d9488',
        secondaryColor: '#0284c7',
        primaryLabel: isEn ? 'Incoming' : 'ورودی',
        secondaryLabel: isEn ? 'Resolved' : 'حل‌شده',
      })
    : '';

  const hourlySvg = isFullReport
    ? buildSvgDualBarChart({
        items: report.hourlySeries.map((h) => ({
          label: h.label,
          primary: report.selectedTechnicians.length > 0 ? h.selectedIncomingCount : h.incomingCount,
        })),
        primaryColor: '#6366f1',
        primaryLabel: isEn ? 'Tickets/Hour' : 'تیکت در ساعت',
      })
    : '';

  const monthlySvg = isFullReport
    ? buildSvgDualBarChart({
        items: report.monthlySeries.map((m) => ({
          label: m.monthKey,
          primary: m.incomingCount,
          secondary:
            report.selectedTechnicians.length > 0
              ? m.selectedResolvedClosedCount
              : m.resolvedClosedCount,
        })),
        primaryColor: '#0f766e',
        secondaryColor: '#16a34a',
        primaryLabel: isEn ? 'Incoming' : 'ورودی ماهانه',
        secondaryLabel: isEn ? 'Closed/Resolved' : 'بسته/حل‌شده',
        height: 190,
      })
    : '';

  const getAvgTechMinVal = (t: SdpReportTechnicianMetric): number | null => {
    const refCnt = t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0;
    if (refCnt <= 0) return null;
    if (typeof t.avgTechnicianMinutes === 'number') return t.avgTechnicianMinutes;
    const sMs = t.totalSpentMs ?? Math.round((t.totalSpentMinutes ?? 0) * 60_000);
    const hMs = t.totalHoldMs ?? Math.round((t.totalHoldMinutes ?? 0) * 60_000);
    return Math.round(((sMs + hMs) / 60_000 / refCnt) * 100) / 100;
  };

  const renderTechRow = (t: SdpReportTechnicianMetric) => {
    const avgTechMin = getAvgTechMinVal(t);
    return `
    <tr>
      <td><strong>${escapeHtml(t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName)}</strong></td>
      <td class="num">${fmtNum(t.totalTickets, isEn)} <span class="muted">(${fmtNum(t.sharePct, isEn, 1)}%)</span></td>
      <td class="num">${fmtNum(t.resolvedCount, isEn)} <span class="muted">(${fmtNum(t.resolutionRatePct, isEn, 1)}%)</span></td>
      <td class="num">${escapeHtml(formatReportDuration(t.avgResolutionMs, isEn))}</td>
      <td class="num">${escapeHtml(formatReportDuration(t.avgFirstResponseLatencyMs, isEn))}</td>
      <td class="num">${escapeHtml(formatReportDuration(t.avgFirstStatusChangeLatencyMs, isEn))}</td>
      <td class="num"><strong>${avgTechMin !== null ? fmtNum(avgTechMin, isEn, 2) : '—'}</strong></td>
      <td class="num">${fmtNum(t.totalWorklogEntries, isEn)} (${escapeHtml(formatReportDuration(t.totalWorklogTimeMs, isEn))})</td>
      <td class="num">${fmtNum(t.worklogCoveragePct, isEn, 1)}% <span class="muted">(${t.ticketsWithWorklogCount}/${t.totalTickets})</span></td>
      <td class="num">${fmtNum(t.reopenedCount, isEn)}</td>
      <td class="num">${t.surveyCount > 0 ? `${fmtNum(t.satisfiedPct, isEn, 1)}% / ${fmtNum(t.dissatisfiedPct, isEn, 1)}% (${t.surveyCount})` : '0 (—)'}</td>
    </tr>
  `;
  };

  const timeHoldRows =
    report.selectedTechnicians.length > 0
      ? report.selectedTechnicianMetrics
      : report.technicianMetrics.filter((t) => !t.isUnassigned);
  const getClosedResStats = (t: SdpReportTechnicianMetric) => {
    const closedCnt =
      typeof t.closedWithResolutionCount === 'number'
        ? t.closedWithResolutionCount
        : t.avgResolutionMs !== null
        ? t.resolvedCount ?? 0
        : 0;
    const totalResMs =
      typeof t.totalResolutionMs === 'number'
        ? t.totalResolutionMs
        : t.avgResolutionMs !== null && closedCnt > 0
        ? t.avgResolutionMs * closedCnt
        : 0;
    const avgCloseHr =
      closedCnt > 0
        ? typeof t.avgCloseHours === 'number'
          ? t.avgCloseHours
          : Math.round((totalResMs / 3_600_000 / closedCnt) * 100) / 100
        : 0;
    return { closedCnt, totalResMs, avgCloseHr };
  };
  const exportStatusCols: SdpReportStatusColumn[] = (() => {
    if (Array.isArray(report.statusColumns) && report.statusColumns.length > 0) {
      return report.statusColumns;
    }
    const seen = new Map<string, SdpReportStatusColumn>();
    for (const row of timeHoldRows) {
      for (const [stName, durMs] of Object.entries(row.statusDurationsMs || {})) {
        const ms = Math.max(0, Number(durMs) || 0);
        const prev = seen.get(stName);
        if (prev) {
          prev.totalDurationMs += ms;
          prev.totalDurationMinutes = Math.round((prev.totalDurationMs / 60_000) * 100) / 100;
        } else {
          seen.set(stName, {
            name: stName,
            bucket: 'other',
            totalDurationMs: ms,
            totalDurationMinutes: Math.round((ms / 60_000) * 100) / 100,
            ticketCount: 0,
          });
        }
      }
    }
    return Array.from(seen.values()).sort(
      (a, b) => b.totalDurationMs - a.totalDurationMs || a.name.localeCompare(b.name)
    );
  })();
  const thStatusSumMs: Record<string, number> = {};
  for (const st of exportStatusCols) thStatusSumMs[st.name] = 0;

  const thSum = timeHoldRows.reduce(
    (acc, t) => {
      const refCnt = t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0;
      const sMs = t.totalSpentMs ?? Math.round((t.totalSpentMinutes ?? 0) * 60_000);
      const hMs = t.totalHoldMs ?? Math.round((t.totalHoldMinutes ?? 0) * 60_000);
      const totMs = t.totalCombinedMs ?? sMs + hMs;
      const { closedCnt, totalResMs } = getClosedResStats(t);
      acc.refs += refCnt;
      acc.spentMs += sMs;
      acc.holdMs += hMs;
      acc.totalMs += totMs;
      acc.closedCnt += closedCnt;
      acc.totalResMs += totalResMs;
      for (const st of exportStatusCols) {
        const stMs =
          t.statusDurationsMs?.[st.name] ??
          Math.round((t.statusDurationsMinutes?.[st.name] ?? 0) * 60_000);
        if (stMs > 0) thStatusSumMs[st.name] = (thStatusSumMs[st.name] || 0) + stMs;
      }
      return acc;
    },
    { refs: 0, spentMs: 0, holdMs: 0, totalMs: 0, closedCnt: 0, totalResMs: 0 }
  );
  const renderTimeHoldRow = (t: SdpReportTechnicianMetric) => {
    const refCnt = t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0;
    const spentMin = t.totalSpentMinutes ?? 0;
    const holdMin = t.totalHoldMinutes ?? 0;
    const totMin = t.totalMinutes ?? Math.round((spentMin + holdMin) * 100) / 100;
    const avgTechMin = getAvgTechMinVal(t);
    const { closedCnt, totalResMs, avgCloseHr } = getClosedResStats(t);
    const weightedCloseHr = thSum.closedCnt > 0 ? totalResMs / thSum.closedCnt / 3_600_000 : 0;
    const statusCellsHtml = exportStatusCols
      .map((st) => {
        const stMs =
          t.statusDurationsMs?.[st.name] ??
          Math.round((t.statusDurationsMinutes?.[st.name] ?? 0) * 60_000);
        if (stMs <= 0) return '<td class="num muted">—</td>';
        const stMin =
          typeof t.statusDurationsMinutes?.[st.name] === 'number'
            ? t.statusDurationsMinutes[st.name]
            : Math.round((stMs / 60_000) * 100) / 100;
        const stHr = Math.round((stMs / 3_600_000) * 100) / 100;
        return `<td class="num"><strong>${fmtNum(stMin, isEn, 2)}</strong><span class="sub-muted">${fmtNum(stHr, isEn, 2)}${isEn ? 'h' : ' س'}</span></td>`;
      })
      .join('');
    return `
      <tr>
        <td class="name-cell"><strong>${escapeHtml(t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName)}</strong></td>
        <td class="name-cell">${escapeHtml(t.department && t.department !== '-' ? t.department : '—')}</td>
        <td class="num"><strong>${fmtNum(refCnt, isEn)}</strong></td>
        <td class="num">${fmtNum(spentMin, isEn, 2)}</td>
        <td class="num">${fmtNum(holdMin, isEn, 2)}</td>
        <td class="num"><strong>${fmtNum(totMin, isEn, 2)}</strong></td>
        <td class="num">${fmtNum(t.avgSpentMinutes ?? 0, isEn, 2)}</td>
        <td class="num">${fmtNum(t.avgHoldMinutes ?? 0, isEn, 2)}</td>
        <td class="num"><strong>${fmtNum(t.avgTotalMinutes ?? 0, isEn, 2)}</strong></td>
        <td class="num">${fmtNum(t.avgTotalHours ?? 0, isEn, 2)}</td>
        <td class="num">${fmtNum(t.avgTotalDays ?? 0, isEn, 3)}</td>
        <td class="num">${closedCnt > 0 ? `<strong>${fmtNum(avgCloseHr, isEn, 2)}</strong>` : '—'}</td>
        <td class="num">${closedCnt > 0 ? `<strong>${fmtNum(weightedCloseHr, isEn, 3)}</strong><span class="sub-muted">${fmtNum(avgCloseHr, isEn, 2)}h / ${fmtNum(closedCnt, isEn)}</span>` : '—'}</td>
        <td class="num"><strong>${avgTechMin !== null ? fmtNum(avgTechMin, isEn, 2) : '—'}</strong></td>
        ${statusCellsHtml}
      </tr>
    `;
  };

  const renderTopTimeRow = (tk: SdpReportTicketMetric) => `
    <tr>
      <td class="mono">#${escapeHtml(tk.displayId)}</td>
      <td>${escapeHtml(tk.subject)}</td>
      <td>${escapeHtml(tk.technicianName)}</td>
      <td>${escapeHtml(tk.statusName)}</td>
      <td class="num">${fmtNum(tk.worklogEntriesCount, isEn)}</td>
      <td class="num"><strong>${escapeHtml(formatReportDuration(tk.effectiveTimeSpentMs, isEn))}</strong></td>
      <td class="num">${escapeHtml(formatReportDuration(tk.resolutionDurationMs, isEn))}</td>
      <td class="num">${escapeHtml(formatReportDuration(tk.firstResponseLatencyMs, isEn))}</td>
      <td class="num">${escapeHtml(formatReportDuration(tk.firstStatusChangeLatencyMs, isEn))}</td>
    </tr>
  `;

  const renderSurveyRow = (t: SdpReportTechnicianMetric) => `
    <tr>
      <td><strong>${escapeHtml(t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName)}</strong></td>
      <td class="num">${fmtNum(t.resolvedCount, isEn)}</td>
      <td class="num">${fmtNum(t.surveyCount, isEn)}</td>
      <td class="num" style="color:#047857;font-weight:700">${fmtNum(t.satisfiedPct, isEn, 1)}% (${fmtNum(t.satisfiedCount, isEn)})</td>
      <td class="mono">${t.satisfiedTicketIds.length ? t.satisfiedTicketIds.map((id) => `#${escapeHtml(id)}`).join(', ') : '—'}</td>
      <td class="num" style="color:#be123c;font-weight:700">${fmtNum(t.dissatisfiedPct, isEn, 1)}% (${fmtNum(t.dissatisfiedCount, isEn)})</td>
      <td class="mono">${t.dissatisfiedTicketIds.length ? t.dissatisfiedTicketIds.map((id) => `#${escapeHtml(id)}`).join(', ') : '—'}</td>
    </tr>
  `;

  const tagChartSvg =
    report.tagMetrics.length > 0
      ? buildSvgDualBarChart({
          items: report.tagMetrics.slice(0, 16).map((tg) => ({
            label: tg.tagName.slice(0, 12),
            primary: tg.ticketCount,
            secondary: tg.resolvedCount,
          })),
          primaryColor: '#0284c7',
          secondaryColor: '#10b981',
          primaryLabel: isEn ? 'Tickets with Tag' : 'تیکت‌های دارای تگ',
          secondaryLabel: isEn ? 'Resolved' : 'مرتفع‌شده',
          height: 185,
        })
      : '';

  const wlLeader = report.worklogLeaderByEntries.leader;
  const wlRunner = report.worklogLeaderByEntries.runnerUp;

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: "Vazirmatn", "Segoe UI", Tahoma, Arial, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      font-size: 12px;
      line-height: 1.55;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .container { max-width: 1440px; width: 100%; margin: 0 auto; }
    .header {
      background: linear-gradient(135deg, #0f172a 0%, #134e4a 100%);
      color: #f8fafc;
      padding: 22px 26px;
      border-radius: 14px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }
    .header h1 { margin: 0 0 6px 0; font-size: 19px; font-weight: 800; }
    .header .meta { font-size: 11px; color: #cbd5e1; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    @media (max-width: 900px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .kpi {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 13px 15px;
    }
    .kpi-label { font-size: 11px; color: #64748b; font-weight: 600; }
    .kpi-value { font-size: 21px; font-weight: 800; margin-top: 4px; color: #0f172a; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 10.5px; color: #475569; margin-top: 4px; }
    .section {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 16px 18px;
      margin-bottom: 16px;
      overflow: hidden;
    }
    .section h2 {
      margin: 0 0 10px 0;
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      border-bottom: 1px solid #f1f5f9;
      padding-bottom: 8px;
    }
    .charts-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 16px;
    }
    @media (max-width: 900px) {
      .charts-row { grid-template-columns: 1fr; }
    }
    .table-wrap {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      border-radius: 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    th, td {
      padding: 7px 8px;
      border-bottom: 1px solid #e2e8f0;
      text-align: start;
      vertical-align: top;
    }
    th {
      background: #f8fafc;
      color: #475569;
      font-weight: 700;
      font-size: 10.5px;
      text-transform: uppercase;
    }
    .compact-table { font-size: 10.5px; }
    .compact-table th {
      font-size: 9.5px;
      padding: 6px 5px;
      white-space: normal;
      line-height: 1.35;
      vertical-align: bottom;
      text-transform: none;
    }
    .compact-table td {
      padding: 6px 5px;
      vertical-align: middle;
    }
    .compact-table td.name-cell {
      white-space: normal;
      min-width: 105px;
      max-width: 180px;
      word-break: break-word;
    }
    .sub-muted {
      display: block;
      font-size: 9px;
      color: #64748b;
      font-weight: 400;
      margin-top: 2px;
      white-space: nowrap;
    }
    .num { text-align: end; font-family: ui-monospace, SFMono-Regular, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; font-variant-numeric: tabular-nums; }
    .muted { color: #64748b; font-weight: 400; }
    .note {
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 11px;
      margin-bottom: 16px;
    }
    @page { size: A4 landscape; margin: 10mm; }
    @media print {
      body { padding: 0; background: #fff; }
      .container { max-width: none; width: 100%; }
      .section { overflow: visible; padding: 10px 12px; box-shadow: none; }
      .kpi { box-shadow: none; }
      .table-wrap { overflow: visible; }
      .compact-table { font-size: 9px; }
      .compact-table th { font-size: 8.5px; padding: 4px 3px; }
      .compact-table td { padding: 4px 3px; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>${escapeHtml(title)}</h1>
        <div class="meta">
          ${escapeHtml(report.connector.name)} (${escapeHtml(report.connector.baseUrl)}) ·
          ${isEn ? 'Date Range:' : 'بازه زمانی:'} <strong>${escapeHtml(getDatePresetLabel(report.dateRangePreset, isEn))}</strong>
          (${fmtNum(report.rangeDays, isEn)} ${isEn ? 'days' : 'روز'} / ${fmtNum(report.rangeMonths, isEn, 1)} ${isEn ? 'months' : 'ماه'})
          ${
            report.selectedTechnicians.length > 0
              ? ` · ${isEn ? 'Technicians:' : 'کارشناسان:'} <strong>${escapeHtml(report.selectedTechnicians.join(', '))}</strong>`
              : ` · ${isEn ? 'Scope: All Technicians' : 'محدوده: همه کارشناسان'}`
          }
          ${
            report.selectedRequesters && report.selectedRequesters.length > 0
              ? ` · ${isEn ? 'Requesters:' : 'درخواست‌کنندگان:'} <strong>${escapeHtml(report.selectedRequesters.join(', '))}</strong>`
              : ''
          }
          ${report.isComparisonMode ? ` · <strong>${isEn ? 'Comparison Mode' : 'حالت مقایسه‌ای'}</strong>` : ''}
        </div>
      </div>
      <div class="meta">
        <div>${isEn ? 'Generated:' : 'زمان تهیه گزارش:'} ${escapeHtml(fmtIsoDateTime(report.generatedAt, isEn))}</div>
        <div>${isEn ? 'Analyzed Tickets:' : 'تیکت‌های بررسی‌شده:'} ${fmtNum(report.inRangeAllCount, isEn)}</div>
      </div>
    </div>

    ${
      isFullReport && !report.capabilities.surveyApiSupported
        ? `<div class="note">${escapeHtml(isEn ? report.capabilities.surveySourceNote : report.capabilities.surveySourceNoteFa)}</div>`
        : ''
    }

    ${
      isFullReport
        ? `<div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">${isEn ? 'Total Incoming (All Staff)' : 'کل تیکت‌های ورودی (همه)'}</div>
        <div class="kpi-value">${fmtNum(report.summary.totalAllIncoming, isEn)}</div>
        <div class="kpi-sub">${isEn ? 'Daily Avg:' : 'میانگین روزانه:'} ${fmtNum(report.summary.avgTicketsPerDay, isEn, 2)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${isEn ? 'Per-Capita / ICT Staff' : 'سرانه به ازای نفر ICT'}</div>
        <div class="kpi-value">${fmtNum(report.summary.perCapitaAllTickets, isEn, 2)}</div>
        <div class="kpi-sub">${isEn ? `Staff count: ${report.ictStaffHeadcount}` : `تعداد نفرات ICT: ${fmtNum(report.ictStaffHeadcount, isEn)}`}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${isEn ? 'Selected Technician(s)' : 'تیکت‌های نفرات انتخاب‌شده'}</div>
        <div class="kpi-value">${fmtNum(report.summary.selectedTechTotal, isEn)}</div>
        <div class="kpi-sub">${fmtNum(report.summary.selectedTechSharePct, isEn, 1)}% ${isEn ? 'of incoming' : 'از کل ورودی'} · ${fmtNum(report.summary.totalResolvedClosedSelected, isEn)} ${isEn ? 'resolved' : 'مرتفع'}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${isEn ? 'Monthly Closed Avg' : 'میانگین بستن در ماه'}</div>
        <div class="kpi-value">${fmtNum(report.summary.avgMonthlyClosedAll, isEn, 1)}</div>
        <div class="kpi-sub">${isEn ? 'Selected avg:' : 'میانگین انتخابی:'} ${fmtNum(report.summary.avgMonthlyClosedSelected, isEn, 1)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${isEn ? 'Avg Resolution Time' : 'میانگین زمان حل تیکت'}</div>
        <div class="kpi-value" style="font-size:16px">${escapeHtml(formatReportDuration(report.summary.avgResolutionMsSelected ?? report.summary.avgResolutionMsAll, isEn))}</div>
        <div class="kpi-sub">${isEn ? 'All staff avg:' : 'میانگین کل:'} ${escapeHtml(formatReportDuration(report.summary.avgResolutionMsAll, isEn))}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${isEn ? 'Arrival -> First Response / Status' : 'ورود تا پاسخ / تغییر وضعیت'}</div>
        <div class="kpi-value" style="font-size:15px">${escapeHtml(formatReportDuration(report.summary.avgFirstResponseLatencyMsSelected ?? report.summary.avgFirstResponseLatencyMsAll, isEn))} / ${escapeHtml(formatReportDuration(report.summary.avgFirstStatusChangeLatencyMsSelected ?? report.summary.avgFirstStatusChangeLatencyMsAll, isEn))}</div>
        <div class="kpi-sub">${isEn ? 'Response vs Status change latency' : 'تاخیر اولین پاسخ / اولین تغییر وضعیت'}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${isEn ? 'Survey Participation' : 'مشارکت در نظرسنجی'}</div>
        <div class="kpi-value">${fmtNum(report.summary.surveyParticipationAllPct, isEn, 1)}%</div>
        <div class="kpi-sub">${fmtNum(report.summary.surveyRespondedAll, isEn)} / ${fmtNum(report.summary.totalAllIncoming, isEn)} ${isEn ? 'tickets' : 'تیکت'}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${isEn ? 'Worklog Leader (#1 vs #2)' : 'برترین ثبت تایم‌لاگ (اختلاف)'}</div>
        <div class="kpi-value" style="font-size:15px">${wlLeader ? escapeHtml(wlLeader.technicianName) : '—'}</div>
        <div class="kpi-sub">${wlLeader ? `${fmtNum(wlLeader.totalWorklogEntries, isEn)} ${isEn ? 'logs' : 'ثبت'} (+${fmtNum(report.worklogLeaderByEntries.marginEntries, isEn)} ${isEn ? 'more vs' : 'بیشتر از'} ${wlRunner ? escapeHtml(wlRunner.technicianName) : '—'})` : (isEn ? 'No worklogs' : 'تایم‌لاگ ثبت نشده')}</div>
      </div>
    </div>

    <div class="charts-row">
      <div class="section">
        <h2>${isEn ? 'Daily Incoming vs Resolved Tickets' : 'تعداد تیکت‌های روزانه (ورودی در برابر حل‌شده)'}</h2>
        ${dailySvg}
      </div>
      <div class="section">
        <h2>${isEn ? 'Hourly Distribution (00:00 – 23:00)' : 'پراکندگی ساعتی ورود تیکت‌ها (۰۰:۰۰ تا ۲۳:۰۰)'}</h2>
        ${hourlySvg}
      </div>
    </div>

    <div class="section">
      <h2>${isEn ? 'Monthly Closed & Incoming Trend' : 'روند ماهانه تیکت‌های ورودی و بسته‌شده'}</h2>
      ${monthlySvg}
    </div>`
        : ''
    }

    ${
      !isFullReport && includeSection('comparison')
        ? `<div class="section">
      <h2>${
        isEn
          ? `Multi-Technician Comparison Matrix (${fmtNum(comparisonCols.length, isEn)} Selected)`
          : `مقایسه هم‌زمان کارشناسان انتخاب‌شده (${fmtNum(comparisonCols.length, isEn)} نفر)`
      }</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${isEn ? 'Metric' : 'شاخص'}</th>
              ${comparisonCols
                .map(
                  (t) =>
                    `<th class="num">${escapeHtml(
                      t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName
                    )}</th>`
                )
                .join('')}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>${isEn ? 'Total Tickets (% Share)' : 'کل تیکت‌ها (سهم %)'}</strong></td>
              ${comparisonCols
                .map(
                  (t) =>
                    `<td class="num"><strong>${fmtNum(t.totalTickets, isEn)}</strong> (${fmtNum(t.sharePct, isEn, 1)}%)</td>`
                )
                .join('')}
            </tr>
            <tr>
              <td><strong>${isEn ? 'Resolved / Closed (%)' : 'مرتفع / بسته‌شده (%)'}</strong></td>
              ${comparisonCols
                .map(
                  (t) =>
                    `<td class="num">${fmtNum(t.resolvedCount, isEn)} (${fmtNum(t.resolutionRatePct, isEn, 1)}%)</td>`
                )
                .join('')}
            </tr>
            <tr>
              <td><strong>${isEn ? 'Avg Resolution Duration' : 'میانگین زمان حل تیکت'}</strong></td>
              ${comparisonCols
                .map((t) => `<td class="num">${escapeHtml(formatReportDuration(t.avgResolutionMs, isEn))}</td>`)
                .join('')}
            </tr>
            <tr>
              <td><strong>${isEn ? 'Arrival -> 1st Response' : 'زمان رسیدن تا اولین پاسخ'}</strong></td>
              ${comparisonCols
                .map(
                  (t) =>
                    `<td class="num">${escapeHtml(formatReportDuration(t.avgFirstResponseLatencyMs, isEn))}</td>`
                )
                .join('')}
            </tr>
            <tr>
              <td><strong>${isEn ? 'Arrival -> 1st Status Change' : 'زمان رسیدن تا تغییر وضعیت'}</strong></td>
              ${comparisonCols
                .map(
                  (t) =>
                    `<td class="num">${escapeHtml(formatReportDuration(t.avgFirstStatusChangeLatencyMs, isEn))}</td>`
                )
                .join('')}
            </tr>
            <tr>
              <td><strong>${isEn ? 'Worklog Entries / Time' : 'تعداد و زمان تایم‌لاگ'}</strong></td>
              ${comparisonCols
                .map(
                  (t) =>
                    `<td class="num">${fmtNum(t.totalWorklogEntries, isEn)} · ${escapeHtml(
                      formatReportDuration(t.totalWorklogTimeMs, isEn)
                    )}</td>`
                )
                .join('')}
            </tr>
            <tr>
              <td><strong>${isEn ? 'Worklog Coverage (%)' : 'پوشش تایم‌لاگ (% تیکت‌ها)'}</strong></td>
              ${comparisonCols
                .map(
                  (t) =>
                    `<td class="num">${fmtNum(t.worklogCoveragePct, isEn, 1)}% (${fmtNum(
                      t.ticketsWithWorklogCount,
                      isEn
                    )}/${fmtNum(t.totalTickets, isEn)})</td>`
                )
                .join('')}
            </tr>
            <tr>
              <td><strong>${isEn ? 'Reopened Tickets' : 'تیکت‌های بازگشایی‌شده'}</strong></td>
              ${comparisonCols
                .map(
                  (t) =>
                    `<td class="num">${fmtNum(t.reopenedCount, isEn)} (${fmtNum(t.reopenedRatePct, isEn, 1)}%)</td>`
                )
                .join('')}
            </tr>
            <tr>
              <td><strong>${isEn ? 'Survey Satisfied / Dissatisfied' : 'نظرسنجی راضی / ناراضی'}</strong></td>
              ${comparisonCols
                .map(
                  (t) =>
                    `<td class="num">${
                      t.surveyCount > 0
                        ? `${fmtNum(t.satisfiedPct, isEn, 1)}% / ${fmtNum(t.dissatisfiedPct, isEn, 1)}% (${fmtNum(
                            t.surveyCount,
                            isEn
                          )})`
                        : '0 (—)'
                    }</td>`
                )
                .join('')}
            </tr>
          </tbody>
        </table>
      </div>
    </div>`
        : ''
    }

    ${
      isFullReport || includeSection('detailed_metrics')
        ? `<div class="section">
      <h2>${
        isFullReport && report.isComparisonMode
          ? isEn
            ? `Multi-Technician Comparison Matrix (${techRows.length} Selected)`
            : `جدول مقایسه‌ای عملکرد کارشناسان انتخاب‌شده (${fmtNum(techRows.length, isEn)} نفر)`
          : isEn
          ? 'Full Technician Resolution, Response Latency & Status Breakdown'
          : 'جدول تفصیلی حل تیکت، تاخیر پاسخ و تغییر وضعیت هر کارشناس'
      }</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${isEn ? 'Technician' : 'کارشناس'}</th>
              <th class="num">${isEn ? 'Tickets' : 'تیکت‌ها'}</th>
              <th class="num">${isEn ? 'Resolved' : 'مرتفع‌شده'}</th>
              <th class="num">${isEn ? 'Avg Resolution' : 'میانگین حل'}</th>
              <th class="num">${isEn ? '1st Response' : 'اولین پاسخ'}</th>
              <th class="num">${isEn ? '1st Status Chg' : 'تغییر وضعیت'}</th>
              <th class="num">${isEn ? 'Avg Technician Time (min)' : 'میانگین زمان کارشناسان (دقیقه)'}</th>
              <th class="num">${isEn ? 'Self Worklogs' : 'تایم‌لاگ (خود فرد)'}</th>
              <th class="num">${isEn ? 'Self WL Coverage' : 'پوشش تایم‌لاگ'}</th>
              <th class="num">${isEn ? 'Reopened' : 'بازگشایی'}</th>
              <th class="num">${isEn ? 'Survey + / -' : 'نظرسنجی +/-'}</th>
            </tr>
          </thead>
          <tbody>
            ${techRows.map(renderTechRow).join('')}
          </tbody>
        </table>
      </div>
    </div>`
        : ''
    }

    ${
      includeSection('time_hold')
        ? `<div class="section">
      <h2>${isEn ? 'Technician Referrals, Spent Time, On-Hold & Per-Status Duration Breakdown' : 'جدول ارجاعات، دقایق صرف‌شده، دقایق Hold، میانگین زمانی و مدت زمان هر وضعیت کارشناسان'}</h2>
      <div class="table-wrap">
        <table class="compact-table">
          <thead>
            <tr>
              <th>${isEn ? 'Technician Name' : 'اسم کارشناس'}</th>
              <th>${isEn ? 'Unit / Dept' : 'واحد کارشناس'}</th>
              <th class="num">${isEn ? 'Referrals' : 'تعداد ارجاع'}</th>
              <th class="num">${isEn ? 'Total Spent (min)' : 'مجموع دقایق صرف شده'}</th>
              <th class="num">${isEn ? 'Total Hold (min)' : 'مجموع دقایق hold شده'}</th>
              <th class="num">${isEn ? 'Total All (min)' : 'مجموع دقایق کل'}</th>
              <th class="num">${isEn ? 'Avg Spent (min)' : 'میانگین دقایق صرف شده'}</th>
              <th class="num">${isEn ? 'Avg Hold (min)' : 'میانگین دقایق hold شده'}</th>
              <th class="num">${isEn ? 'Avg Total (min)' : 'میانگین دقایق کل'}</th>
              <th class="num">${isEn ? 'Avg Total (hr)' : 'میانگین ساعات کل'}</th>
              <th class="num">${isEn ? 'Avg Total (day)' : 'میانگین روز های کل'}</th>
              <th class="num">${isEn ? 'Avg Close Time (hr)' : 'میانگین زمان بستن درخواست (ساعت)'}</th>
              <th class="num">${isEn ? 'Weighted Avg Close (hr)' : 'میانگین وزنی بستن درخواست (ساعت)'}</th>
              <th class="num">${isEn ? 'Avg Technician Time (min)' : 'میانگین زمان کارشناسان (دقیقه)'}</th>
              ${exportStatusCols
                .map(
                  (st) =>
                    `<th class="num">${escapeHtml(
                      isEn ? `${st.name} (min)` : `زمان «${st.name}» (دقیقه)`
                    )}</th>`
                )
                .join('')}
            </tr>
          </thead>
          <tbody>
            ${timeHoldRows.map(renderTimeHoldRow).join('')}
          </tbody>
          ${
            timeHoldRows.length > 0
              ? `<tfoot>
                  <tr style="background:#f1f5f9;font-weight:700;">
                    <td>${isEn ? 'Total / Weighted Avg' : 'جمع کل / میانگین وزنی'}</td>
                    <td>${fmtNum(timeHoldRows.length, isEn)} ${isEn ? 'staff' : 'نفر'}</td>
                    <td class="num">${fmtNum(thSum.refs, isEn)}</td>
                    <td class="num">${fmtNum(thSum.spentMs / 60000, isEn, 2)}</td>
                    <td class="num">${fmtNum(thSum.holdMs / 60000, isEn, 2)}</td>
                    <td class="num">${fmtNum(thSum.totalMs / 60000, isEn, 2)}</td>
                    <td class="num">${fmtNum(thSum.refs > 0 ? thSum.spentMs / thSum.refs / 60000 : 0, isEn, 2)}</td>
                    <td class="num">${fmtNum(thSum.refs > 0 ? thSum.holdMs / thSum.refs / 60000 : 0, isEn, 2)}</td>
                    <td class="num">${fmtNum(thSum.refs > 0 ? thSum.totalMs / thSum.refs / 60000 : 0, isEn, 2)}</td>
                    <td class="num">${fmtNum(thSum.refs > 0 ? thSum.totalMs / thSum.refs / 3600000 : 0, isEn, 2)}</td>
                    <td class="num">${fmtNum(thSum.refs > 0 ? thSum.totalMs / thSum.refs / 86400000 : 0, isEn, 3)}</td>
                    <td class="num">${thSum.closedCnt > 0 ? fmtNum(thSum.totalResMs / thSum.closedCnt / 3600000, isEn, 2) : '—'}</td>
                    <td class="num">${thSum.closedCnt > 0 ? fmtNum(thSum.totalResMs / thSum.closedCnt / 3600000, isEn, 3) : '—'}</td>
                    <td class="num">${thSum.refs > 0 ? fmtNum(thSum.totalMs / thSum.refs / 60000, isEn, 2) : '—'}</td>
                    ${exportStatusCols
                      .map((st) => {
                        const totStMs = thStatusSumMs[st.name] || 0;
                        if (totStMs <= 0) return '<td class="num muted">—</td>';
                        return `<td class="num">${fmtNum(totStMs / 60000, isEn, 2)}<span class="sub-muted">${fmtNum(totStMs / 3600000, isEn, 2)}${isEn ? 'h' : ' س'}</span></td>`;
                      })
                      .join('')}
                  </tr>
                </tfoot>`
              : ''
          }
        </table>
      </div>
    </div>`
        : ''
    }

    ${
      includeSection('tags')
        ? `<div class="section">
      <h2>${isEn ? `Ticket Tags & Access Follow-Up Frequency (${report.tagMetrics.length} Tags)` : `تحلیل تگ‌های تیکت و درصد فراوانی (${fmtNum(report.tagMetrics.length, isEn)} تگ · ${fmtNum(report.summary.taggedTicketsPct, isEn, 1)}٪ تیکت‌ها)`}</h2>
      ${
        report.tagMetrics.length === 0
          ? `<p class="muted">${isEn ? 'No ticket tags found in this date window.' : 'تگی برای تیکت‌های این بازه زمانی ثبت نشده است.'}</p>`
          : `${tagChartSvg}
             <div class="table-wrap" style="margin-top:12px;">
               <table>
                 <thead>
                   <tr>
                     <th>${isEn ? 'Tag' : 'نام تگ'}</th>
                     <th class="num">${isEn ? 'Tickets' : 'تعداد تیکت'}</th>
                     <th class="num">${isEn ? '% of All Tickets' : 'درصد از کل'}</th>
                     <th class="num">${isEn ? '% of Tagged' : 'سهم بین تگ‌ها'}</th>
                     <th class="num">${isEn ? 'Resolved' : 'مرتفع‌شده'}</th>
                     <th>${isEn ? 'Top Technicians' : 'کارشناسان مرتبط'}</th>
                     <th>${isEn ? 'Ticket #IDs' : 'شماره تیکت‌ها'}</th>
                   </tr>
                 </thead>
                 <tbody>
                   ${report.tagMetrics
                     .map(
                       (tg) => `<tr>
                         <td><strong>${escapeHtml(tg.tagName)}</strong></td>
                         <td class="num">${fmtNum(tg.ticketCount, isEn)}</td>
                         <td class="num" style="color:#0284c7;font-weight:700">${fmtNum(tg.shareOfAllTicketsPct, isEn, 1)}%</td>
                         <td class="num">${fmtNum(tg.shareOfTaggedTicketsPct, isEn, 1)}%</td>
                         <td class="num">${fmtNum(tg.resolvedCount, isEn)}</td>
                         <td>${tg.topTechnicians.map((x) => `${escapeHtml(x.technicianName)} (${fmtNum(x.count, isEn)})`).join(', ') || '—'}</td>
                         <td class="mono">${tg.ticketIds.map((id) => `#${escapeHtml(id)}`).join(', ') || '—'}</td>
                       </tr>`
                     )
                     .join('')}
                 </tbody>
               </table>
             </div>`
      }
    </div>`
        : ''
    }

    ${
      isFullReport
        ? `<div class="section">
      <h2>${isEn ? 'Customer Survey Breakdown on Resolved Tickets (with Ticket IDs)' : 'جزئیات نظرسنجی تیکت‌های مرتفع‌شده کارشناسان (درصد رضایت، نارضایتی و شماره تیکت‌ها)'}</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${isEn ? 'Technician' : 'کارشناس'}</th>
              <th class="num">${isEn ? 'Resolved' : 'مرتفع‌شده'}</th>
              <th class="num">${isEn ? 'Rated' : 'دارای نظر'}</th>
              <th class="num">${isEn ? 'Satisfied %' : 'درصد راضی'}</th>
              <th>${isEn ? 'Satisfied Ticket #IDs' : 'شماره تیکت‌های راضی'}</th>
              <th class="num">${isEn ? 'Dissatisfied %' : 'درصد ناراضی'}</th>
              <th>${isEn ? 'Dissatisfied Ticket #IDs' : 'شماره تیکت‌های ناراضی'}</th>
            </tr>
          </thead>
          <tbody>
            ${techRows.map(renderSurveyRow).join('')}
          </tbody>
        </table>
      </div>
    </div>`
        : ''
    }

    ${
      includeSection('top_time')
        ? `<div class="section">
      <h2>${isEn ? 'Top Time-Consuming Tickets' : 'تیکت‌هایی که بیشترین زمان روی آن‌ها گذاشته شده'}</h2>
      ${
        report.topTimeConsumingTickets.length === 0
          ? `<p class="muted">${isEn ? 'No ticket worklog or resolution durations recorded in this range.' : 'در این بازه زمانی تیکت دارای زمان ثبت‌شده یافت نشد.'}</p>`
          : `<div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#ID</th>
                    <th>${isEn ? 'Subject' : 'موضوع'}</th>
                    <th>${isEn ? 'Technician' : 'کارشناس'}</th>
                    <th>${isEn ? 'Status' : 'وضعیت'}</th>
                    <th class="num">${isEn ? 'Logs' : 'تایم‌لاگ'}</th>
                    <th class="num">${isEn ? 'Time Spent' : 'زمان صرف‌شده'}</th>
                    <th class="num">${isEn ? 'Resolution Time' : 'زمان کل حل'}</th>
                    <th class="num">${isEn ? '1st Response' : 'اولین پاسخ'}</th>
                    <th class="num">${isEn ? '1st Status' : 'تغییر وضعیت'}</th>
                  </tr>
                </thead>
                <tbody>
                  ${report.topTimeConsumingTickets.map(renderTopTimeRow).join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>`
        : ''
    }

    ${
      includeSection('reopened')
        ? `<div class="section">
      <h2>${isEn ? `Reopened Tickets (${report.reopenedTickets.length})` : `تیکت‌هایی که دوباره باز شده‌اند (${fmtNum(report.reopenedTickets.length, isEn)})`}</h2>
      ${
        report.reopenedTickets.length === 0
          ? `<p class="muted">${isEn ? 'No reopened tickets detected in this date window.' : 'در این بازه زمانی تیکت بازگشایی‌شده‌ای مشاهده نشد.'}</p>`
          : `<div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#ID</th>
                    <th>${isEn ? 'Subject' : 'موضوع'}</th>
                    <th>${isEn ? 'Technician' : 'کارشناس'}</th>
                    <th>${isEn ? 'Status' : 'وضعیت فعلی'}</th>
                    <th class="num">${isEn ? 'Reopens' : 'دفعات بازگشایی'}</th>
                  </tr>
                </thead>
                <tbody>
                  ${report.reopenedTickets
                    .map(
                      (tk) => `<tr>
                        <td class="mono">#${escapeHtml(tk.displayId)}</td>
                        <td>${escapeHtml(tk.subject)}</td>
                        <td>${escapeHtml(tk.technicianName)}</td>
                        <td>${escapeHtml(tk.statusName)}</td>
                        <td class="num">${fmtNum(tk.reopenedCount, isEn)}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>`
        : ''
    }

    ${
      includeSection('tickets_detail')
        ? `<div class="section">
      <h2>${isEn ? `Detailed Tickets Breakdown (${report.ticketMetrics.length})` : `جدول جزئیات کامل تیکت‌ها (${fmtNum(report.ticketMetrics.length, isEn)})`}</h2>
      ${
        report.ticketMetrics.length === 0
          ? `<p class="muted">${isEn ? 'No tickets matched the selected report filters.' : 'تیکتی مطابق فیلترهای گزارش یافت نشد.'}</p>`
          : `<div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>${isEn ? 'Ticket ID' : 'شناسه تیکت'}</th>
                    <th>${isEn ? 'Created Time' : 'زمان ایجاد'}</th>
                    <th>${isEn ? 'Resolved Time' : 'زمان رفع'}</th>
                    <th>${isEn ? 'Completed Time (if any)' : 'زمان تکمیل (در صورت وجود)'}</th>
                    <th class="num">${isEn ? 'Spent Time' : 'زمان صرف‌شده'}</th>
                    <th class="num">${isEn ? 'On-Hold Time' : 'زمان توقف'}</th>
                    <th>${isEn ? 'Technician ID' : 'شناسه کارشناس'}</th>
                    <th>${isEn ? 'Ticket Status' : 'وضعیت تیکت'}</th>
                  </tr>
                </thead>
                <tbody>
                  ${report.ticketMetrics
                    .map((tk) => {
                      const holdMs = Math.max(0, tk.onHoldTimeMs ?? 0);
                      const techIdLabel = tk.isUnassigned
                        ? isEn
                          ? 'Unassigned'
                          : 'بدون کارشناس'
                        : `${escapeHtml(tk.technicianId && tk.technicianId !== '__unassigned__' ? tk.technicianId : '—')}${
                            tk.technicianName ? ` (${escapeHtml(tk.technicianName)})` : ''
                          }`;
                      return `<tr>
                        <td class="mono">#${escapeHtml(tk.displayId)}</td>
                        <td class="mono">${escapeHtml(formatReportDateTime(tk.createdAtMs, isEn, tk.createdDisplay))}</td>
                        <td class="mono">${escapeHtml(formatReportDateTime(tk.resolvedAtMs, isEn))}</td>
                        <td class="mono">${escapeHtml(formatReportDateTime(tk.completedAtMs, isEn))}</td>
                        <td class="num">${escapeHtml(formatReportDuration(tk.spentTimeMs, isEn))}</td>
                        <td class="num">${holdMs > 0 ? escapeHtml(formatReportDuration(holdMs, isEn)) : '—'}</td>
                        <td class="mono">${techIdLabel}</td>
                        <td>${escapeHtml(tk.statusName || '—')}</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>`
        : ''
    }
  </div>
</body>
</html>`;
}

function getExportFilenameSuffix(options?: SdpReportExportOptions): string {
  const s = options?.sections;
  if (!s || s === 'all' || (Array.isArray(s) && s.length === 0)) {
    return '';
  }
  if (s.length === 1) {
    return `-${s[0]}`;
  }
  return `-${s.length}sections`;
}

export function downloadSdpTicketsReportHtml(
  report: SdpTicketsReportPayload,
  isEn: boolean,
  options?: SdpReportExportOptions
): void {
  const html = buildSdpTicketsReportHtml(report, isEn, options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const suffix = getExportFilenameSuffix(options);
  a.download = `sdp-ticketing-report${suffix}-${report.dateRangePreset}-${new Date().toISOString().slice(0, 10)}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function printSdpTicketsReportPdf(
  report: SdpTicketsReportPayload,
  isEn: boolean,
  options?: SdpReportExportOptions
): void {
  const html = buildSdpTicketsReportHtml(report, isEn, options);
  printHtmlViaHiddenFrame(html);
}

export function downloadSdpTicketsReportCsv(
  report: SdpTicketsReportPayload,
  isEn: boolean,
  options?: SdpReportExportOptions
): void {
  const rawSections = options?.sections;
  const isFullReport =
    !rawSections || rawSections === 'all' || (Array.isArray(rawSections) && rawSections.length === 0);
  const sectionSet = new Set<SdpReportExportSection>(
    Array.isArray(rawSections) ? rawSections : []
  );
  const includeSection = (id: SdpReportExportSection) => isFullReport || sectionSet.has(id);

  const techRows =
    report.isComparisonMode || report.selectedTechnicians.length > 0
      ? report.selectedTechnicianMetrics
      : report.technicianMetrics;
  const comparisonCols =
    report.selectedTechnicianMetrics.length >= 2 ? report.selectedTechnicianMetrics : techRows;

  const rows: string[][] = [];
  rows.push([
    isEn ? 'Report Summary' : 'خلاصه گزارش',
    report.connector.name,
    getDatePresetLabel(report.dateRangePreset, isEn),
  ]);

  if (isFullReport) {
    rows.push([
      isEn ? 'Total Incoming (All)' : 'کل تیکت‌های ورودی',
      String(report.summary.totalAllIncoming),
    ]);
    rows.push([
      isEn ? 'ICT Staff Headcount' : 'تعداد نفرات ICT',
      String(report.ictStaffHeadcount),
    ]);
    rows.push([
      isEn ? 'Per-Capita Tickets (All / ICT Staff)' : 'سرانه تیکت به ازای نفر ICT',
      String(report.summary.perCapitaAllTickets),
    ]);
    rows.push([
      isEn ? 'Selected Technician(s) Tickets' : 'تیکت‌های نفرات انتخاب‌شده',
      String(report.summary.selectedTechTotal),
    ]);
    rows.push([
      isEn ? 'Avg Tickets Per Day' : 'میانگین تیکت در روز',
      String(report.summary.avgTicketsPerDay),
    ]);
    rows.push([
      isEn ? 'Avg Monthly Closed Tickets' : 'میانگین بستن تیکت در ماه',
      String(report.summary.avgMonthlyClosedAll),
    ]);
    rows.push([
      isEn ? 'Survey Participation %' : 'درصد مشارکت نظرسنجی',
      `${report.summary.surveyParticipationAllPct}%`,
    ]);
  }

  if (!isFullReport && includeSection('comparison') && comparisonCols.length > 0) {
    rows.push([]);
    rows.push([
      isEn
        ? `Multi-Technician Comparison Matrix (${comparisonCols.length})`
        : `مقایسه هم‌زمان کارشناسان انتخاب‌شده (${comparisonCols.length})`,
    ]);
    rows.push([
      isEn ? 'Metric' : 'شاخص',
      ...comparisonCols.map((t) => (t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName)),
    ]);
    rows.push([
      isEn ? 'Total Tickets (% Share)' : 'کل تیکت‌ها (سهم %)',
      ...comparisonCols.map((t) => `${t.totalTickets} (${t.sharePct}%)`),
    ]);
    rows.push([
      isEn ? 'Resolved / Closed (%)' : 'مرتفع / بسته‌شده (%)',
      ...comparisonCols.map((t) => `${t.resolvedCount} (${t.resolutionRatePct}%)`),
    ]);
    rows.push([
      isEn ? 'Avg Resolution Duration' : 'میانگین زمان حل تیکت',
      ...comparisonCols.map((t) => formatReportDuration(t.avgResolutionMs, isEn)),
    ]);
    rows.push([
      isEn ? 'Arrival -> 1st Response' : 'زمان رسیدن تا اولین پاسخ',
      ...comparisonCols.map((t) => formatReportDuration(t.avgFirstResponseLatencyMs, isEn)),
    ]);
    rows.push([
      isEn ? 'Arrival -> 1st Status Change' : 'زمان رسیدن تا تغییر وضعیت',
      ...comparisonCols.map((t) => formatReportDuration(t.avgFirstStatusChangeLatencyMs, isEn)),
    ]);
    rows.push([
      isEn ? 'Worklog Entries / Time' : 'تعداد و زمان تایم‌لاگ',
      ...comparisonCols.map(
        (t) => `${t.totalWorklogEntries} (${formatReportDuration(t.totalWorklogTimeMs, isEn)})`
      ),
    ]);
    rows.push([
      isEn ? 'Worklog Coverage (%)' : 'پوشش تایم‌لاگ (% تیکت‌ها)',
      ...comparisonCols.map(
        (t) => `${t.worklogCoveragePct}% (${t.ticketsWithWorklogCount}/${t.totalTickets})`
      ),
    ]);
    rows.push([
      isEn ? 'Reopened Tickets' : 'تیکت‌های بازگشایی‌شده',
      ...comparisonCols.map((t) => `${t.reopenedCount} (${t.reopenedRatePct}%)`),
    ]);
    rows.push([
      isEn ? 'Survey Satisfied / Dissatisfied' : 'نظرسنجی راضی / ناراضی',
      ...comparisonCols.map((t) =>
        t.surveyCount > 0 ? `${t.satisfiedPct}% / ${t.dissatisfiedPct}% (${t.surveyCount})` : '0'
      ),
    ]);
  }

  if (isFullReport || includeSection('detailed_metrics')) {
    rows.push([]);
    rows.push([
      isEn
        ? 'Full Technician Resolution & Latency Breakdown'
        : 'جدول تفصیلی حل تیکت، تاخیر پاسخ و تغییر وضعیت هر کارشناس',
    ]);
    rows.push([
      isEn ? 'Technician' : 'کارشناس',
      isEn ? 'Total Tickets' : 'تعداد تیکت',
      isEn ? 'Share %' : 'سهم %',
      isEn ? 'Resolved' : 'مرتفع‌شده',
      isEn ? 'Avg Resolution Time' : 'میانگین زمان حل',
      isEn ? 'Avg First Response Latency' : 'میانگین اولین پاسخ',
      isEn ? 'Avg First Status Change Latency' : 'میانگین تغییر وضعیت',
      isEn ? 'Avg Technician Time (min)' : 'میانگین زمان کارشناسان (دقیقه)',
      isEn ? 'Worklog Entries' : 'تعداد تایم‌لاگ',
      isEn ? 'Worklog Duration' : 'مدت تایم‌لاگ',
      isEn ? 'Worklog Coverage %' : 'درصد پوشش تایم‌لاگ',
      isEn ? 'Reopened Count' : 'تعداد بازگشایی',
      isEn ? 'Reopened Ticket IDs' : 'شماره تیکت‌های بازگشایی‌شده',
      isEn ? 'Survey Count' : 'تعداد نظرسنجی',
      isEn ? 'Satisfied %' : 'درصد راضی',
      isEn ? 'Satisfied Ticket IDs' : 'شماره تیکت‌های راضی',
      isEn ? 'Dissatisfied %' : 'درصد ناراضی',
      isEn ? 'Dissatisfied Ticket IDs' : 'شماره تیکت‌های ناراضی',
    ]);

    for (const t of isFullReport ? report.technicianMetrics : techRows) {
      const refCntCsv = t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0;
      const sMsCsv = t.totalSpentMs ?? Math.round((t.totalSpentMinutes ?? 0) * 60_000);
      const hMsCsv = t.totalHoldMs ?? Math.round((t.totalHoldMinutes ?? 0) * 60_000);
      const avgTechMinCsv =
        typeof t.avgTechnicianMinutes === 'number'
          ? t.avgTechnicianMinutes
          : refCntCsv > 0
          ? Math.round(((sMsCsv + hMsCsv) / 60_000 / refCntCsv) * 100) / 100
          : 0;
      rows.push([
        t.technicianName,
        String(t.totalTickets),
        `${t.sharePct}%`,
        String(t.resolvedCount),
        formatReportDuration(t.avgResolutionMs, isEn),
        formatReportDuration(t.avgFirstResponseLatencyMs, isEn),
        formatReportDuration(t.avgFirstStatusChangeLatencyMs, isEn),
        refCntCsv > 0 ? String(avgTechMinCsv) : '0',
        String(t.totalWorklogEntries),
        formatReportDuration(t.totalWorklogTimeMs, isEn),
        `${t.worklogCoveragePct}%`,
        String(t.reopenedCount),
        t.reopenedTicketIds.map((id) => `#${id}`).join('; '),
        String(t.surveyCount),
        `${t.satisfiedPct}%`,
        t.satisfiedTicketIds.map((id) => `#${id}`).join('; '),
        `${t.dissatisfiedPct}%`,
        t.dissatisfiedTicketIds.map((id) => `#${id}`).join('; '),
      ]);
    }
  }

  const csvTimeHoldRows =
    report.selectedTechnicians.length > 0
      ? report.selectedTechnicianMetrics
      : report.technicianMetrics.filter((t) => !t.isUnassigned);
  if (includeSection('time_hold') && csvTimeHoldRows.length > 0) {
    const csvClosedCnt = (t: SdpReportTechnicianMetric) =>
      typeof t.closedWithResolutionCount === 'number'
        ? t.closedWithResolutionCount
        : t.avgResolutionMs !== null
        ? t.resolvedCount ?? 0
        : 0;
    const csvTotalResMs = (t: SdpReportTechnicianMetric) => {
      const c = csvClosedCnt(t);
      return typeof t.totalResolutionMs === 'number'
        ? t.totalResolutionMs
        : t.avgResolutionMs !== null && c > 0
        ? t.avgResolutionMs * c
        : 0;
    };
    const totalClosedSum = csvTimeHoldRows.reduce((s, t) => s + csvClosedCnt(t), 0);
    const totalResMsSum = csvTimeHoldRows.reduce((s, t) => s + csvTotalResMs(t), 0);

    const csvStatusCols: SdpReportStatusColumn[] = (() => {
      if (Array.isArray(report.statusColumns) && report.statusColumns.length > 0) {
        return report.statusColumns;
      }
      const seen = new Map<string, SdpReportStatusColumn>();
      for (const row of csvTimeHoldRows) {
        for (const [stName, durMs] of Object.entries(row.statusDurationsMs || {})) {
          const ms = Math.max(0, Number(durMs) || 0);
          const prev = seen.get(stName);
          if (prev) {
            prev.totalDurationMs += ms;
            prev.totalDurationMinutes = Math.round((prev.totalDurationMs / 60_000) * 100) / 100;
          } else {
            seen.set(stName, {
              name: stName,
              bucket: 'other',
              totalDurationMs: ms,
              totalDurationMinutes: Math.round((ms / 60_000) * 100) / 100,
              ticketCount: 0,
            });
          }
        }
      }
      return Array.from(seen.values()).sort(
        (a, b) => b.totalDurationMs - a.totalDurationMs || a.name.localeCompare(b.name)
      );
    })();
    const csvStatusSumMs: Record<string, number> = {};
    for (const st of csvStatusCols) csvStatusSumMs[st.name] = 0;

    rows.push([]);
    rows.push([
      isEn
        ? 'Technician Referrals, Spent Time, On-Hold & Per-Status Duration Breakdown'
        : 'جدول ارجاعات، دقایق صرف‌شده، دقایق Hold، میانگین زمانی و مدت زمان هر وضعیت کارشناسان',
    ]);
    rows.push([
      isEn ? 'Technician Name' : 'اسم کارشناس',
      isEn ? 'Unit / Department' : 'واحد کارشناس',
      isEn ? 'Referrals' : 'تعداد ارجاع',
      isEn ? 'Total Spent (min)' : 'مجموع دقایق صرف شده',
      isEn ? 'Total Hold (min)' : 'مجموع دقایق hold شده',
      isEn ? 'Total All (min)' : 'مجموع دقایق کل',
      isEn ? 'Avg Spent (min)' : 'میانگین دقایق صرف شده',
      isEn ? 'Avg Hold (min)' : 'میانگین دقایق hold شده',
      isEn ? 'Avg Total (min)' : 'میانگین دقایق کل',
      isEn ? 'Avg Total (hr)' : 'میانگین ساعات کل',
      isEn ? 'Avg Total (day)' : 'میانگین روز های کل',
      isEn ? 'Avg Close Time (hr)' : 'میانگین زمان بستن درخواست (ساعت)',
      isEn ? 'Weighted Avg Close (hr)' : 'میانگین وزنی بستن درخواست (ساعت)',
      isEn ? 'Avg Technician Time (min)' : 'میانگین زمان کارشناسان (دقیقه)',
      ...csvStatusCols.map((st) =>
        isEn ? `${st.name} (min)` : `زمان «${st.name}» (دقیقه)`
      ),
    ]);
    for (const t of csvTimeHoldRows) {
      const refCnt = t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0;
      const spentMin = t.totalSpentMinutes ?? 0;
      const holdMin = t.totalHoldMinutes ?? 0;
      const totMin = t.totalMinutes ?? Math.round((spentMin + holdMin) * 100) / 100;
      const sMsRow = t.totalSpentMs ?? Math.round(spentMin * 60_000);
      const hMsRow = t.totalHoldMs ?? Math.round(holdMin * 60_000);
      const avgTechMin =
        typeof t.avgTechnicianMinutes === 'number'
          ? t.avgTechnicianMinutes
          : refCnt > 0
          ? Math.round(((sMsRow + hMsRow) / 60_000 / refCnt) * 100) / 100
          : 0;
      const closedCntRow =
        typeof t.closedWithResolutionCount === 'number'
          ? t.closedWithResolutionCount
          : t.avgResolutionMs !== null
          ? t.resolvedCount ?? 0
          : 0;
      const avgCloseHrRow =
        closedCntRow > 0
          ? typeof t.avgCloseHours === 'number'
            ? t.avgCloseHours
            : Math.round((csvTotalResMs(t) / 3_600_000 / closedCntRow) * 100) / 100
          : 0;
      const weightedCloseHr =
        totalClosedSum > 0
          ? Math.round((csvTotalResMs(t) / totalClosedSum / 3_600_000) * 1000) / 1000
          : 0;
      const statusMinVals = csvStatusCols.map((st) => {
        const stMs =
          t.statusDurationsMs?.[st.name] ??
          Math.round((t.statusDurationsMinutes?.[st.name] ?? 0) * 60_000);
        if (stMs > 0) csvStatusSumMs[st.name] = (csvStatusSumMs[st.name] || 0) + stMs;
        const stMin =
          typeof t.statusDurationsMinutes?.[st.name] === 'number'
            ? t.statusDurationsMinutes[st.name]
            : Math.round((stMs / 60_000) * 100) / 100;
        return String(stMs > 0 ? stMin : 0);
      });
      rows.push([
        t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName,
        t.department && t.department !== '-' ? t.department : '—',
        String(refCnt),
        String(spentMin),
        String(holdMin),
        String(totMin),
        String(t.avgSpentMinutes ?? 0),
        String(t.avgHoldMinutes ?? 0),
        String(t.avgTotalMinutes ?? 0),
        String(t.avgTotalHours ?? 0),
        String(t.avgTotalDays ?? 0),
        String(closedCntRow > 0 ? avgCloseHrRow : 0),
        String(weightedCloseHr),
        String(refCnt > 0 ? avgTechMin : 0),
        ...statusMinVals,
      ]);
    }
    const sumRefsCsv = csvTimeHoldRows.reduce(
      (s, t) => s + (t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0),
      0
    );
    const sumSpentMsCsv = csvTimeHoldRows.reduce(
      (s, t) => s + (t.totalSpentMs ?? Math.round((t.totalSpentMinutes ?? 0) * 60_000)),
      0
    );
    const sumHoldMsCsv = csvTimeHoldRows.reduce(
      (s, t) => s + (t.totalHoldMs ?? Math.round((t.totalHoldMinutes ?? 0) * 60_000)),
      0
    );
    const sumTotMsCsv = sumSpentMsCsv + sumHoldMsCsv;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const r3 = (n: number) => Math.round(n * 1000) / 1000;
    rows.push([
      isEn ? 'Total / Weighted Avg' : 'جمع کل / میانگین وزنی',
      `${csvTimeHoldRows.length} ${isEn ? 'staff' : 'نفر'}`,
      String(sumRefsCsv),
      String(r2(sumSpentMsCsv / 60_000)),
      String(r2(sumHoldMsCsv / 60_000)),
      String(r2(sumTotMsCsv / 60_000)),
      String(sumRefsCsv > 0 ? r2(sumSpentMsCsv / sumRefsCsv / 60_000) : 0),
      String(sumRefsCsv > 0 ? r2(sumHoldMsCsv / sumRefsCsv / 60_000) : 0),
      String(sumRefsCsv > 0 ? r2(sumTotMsCsv / sumRefsCsv / 60_000) : 0),
      String(sumRefsCsv > 0 ? r2(sumTotMsCsv / sumRefsCsv / 3_600_000) : 0),
      String(sumRefsCsv > 0 ? r3(sumTotMsCsv / sumRefsCsv / 86_400_000) : 0),
      String(totalClosedSum > 0 ? r2(totalResMsSum / totalClosedSum / 3_600_000) : 0),
      String(totalClosedSum > 0 ? r3(totalResMsSum / totalClosedSum / 3_600_000) : 0),
      String(sumRefsCsv > 0 ? r2(sumTotMsCsv / sumRefsCsv / 60_000) : 0),
      ...csvStatusCols.map((st) => String(r2((csvStatusSumMs[st.name] || 0) / 60_000))),
    ]);
  }

  if (includeSection('tags') && report.tagMetrics.length > 0) {
    rows.push([]);
    rows.push([
      isEn
        ? 'Ticket Tags & Access Follow-Up Frequency (%)'
        : 'تحلیل تگ‌های تیکت و درصد فراوانی (پیگیری دسترسی و سایر موضوعات)',
    ]);
    rows.push([
      isEn ? 'Tag Name' : 'نام تگ',
      isEn ? 'Ticket Count' : 'تعداد تیکت',
      isEn ? '% of All Tickets' : 'درصد از کل تیکت‌ها',
      isEn ? '% of Tagged Tickets' : 'سهم از تیکت‌های تگ‌دار',
      isEn ? 'Resolved Count' : 'تعداد مرتفع‌شده',
      isEn ? 'Top Technicians' : 'کارشناسان مرتبط',
      isEn ? 'Ticket IDs' : 'شماره تیکت‌ها',
    ]);
    for (const tg of report.tagMetrics) {
      rows.push([
        tg.tagName,
        String(tg.ticketCount),
        `${tg.shareOfAllTicketsPct}%`,
        `${tg.shareOfTaggedTicketsPct}%`,
        String(tg.resolvedCount),
        tg.topTechnicians.map((x) => `${x.technicianName} (${x.count})`).join('; '),
        tg.ticketIds.map((id) => `#${id}`).join('; '),
      ]);
    }
  }

  if (includeSection('top_time') && report.topTimeConsumingTickets.length > 0) {
    rows.push([]);
    rows.push([
      isEn
        ? 'Top Time-Consuming Tickets'
        : 'تیکت‌هایی که بیشترین زمان روی آن‌ها گذاشته شده',
    ]);
    rows.push([
      '#ID',
      isEn ? 'Subject' : 'موضوع',
      isEn ? 'Technician' : 'کارشناس',
      isEn ? 'Status' : 'وضعیت',
      isEn ? 'Worklogs' : 'تایم‌لاگ',
      isEn ? 'Time Spent' : 'زمان صرف‌شده',
      isEn ? 'Resolution Time' : 'زمان حل',
      isEn ? '1st Response' : 'اولین پاسخ',
      isEn ? '1st Status Change' : 'تغییر وضعیت',
    ]);
    for (const tk of report.topTimeConsumingTickets) {
      rows.push([
        `#${tk.displayId}`,
        tk.subject,
        tk.technicianName,
        tk.statusName,
        String(tk.worklogEntriesCount),
        formatReportDuration(tk.effectiveTimeSpentMs, isEn),
        formatReportDuration(tk.resolutionDurationMs, isEn),
        formatReportDuration(tk.firstResponseLatencyMs, isEn),
        formatReportDuration(tk.firstStatusChangeLatencyMs, isEn),
      ]);
    }
  }

  if (includeSection('reopened') && report.reopenedTickets.length > 0) {
    rows.push([]);
    rows.push([isEn ? 'Reopened Tickets' : 'تیکت‌هایی که دوباره باز شده‌اند']);
    rows.push([
      '#ID',
      isEn ? 'Subject' : 'موضوع',
      isEn ? 'Technician' : 'کارشناس',
      isEn ? 'Status' : 'وضعیت',
      isEn ? 'Reopens' : 'دفعات بازگشایی',
    ]);
    for (const tk of report.reopenedTickets) {
      rows.push([
        `#${tk.displayId}`,
        tk.subject,
        tk.technicianName,
        tk.statusName,
        String(tk.reopenedCount),
      ]);
    }
  }

  if (includeSection('tickets_detail') && report.ticketMetrics.length > 0) {
    rows.push([]);
    rows.push([
      isEn
        ? 'Detailed Tickets Breakdown'
        : 'جدول جزئیات کامل تیکت‌ها',
    ]);
    rows.push([
      isEn ? 'Ticket ID' : 'شناسه تیکت',
      isEn ? 'Created Time' : 'زمان ایجاد',
      isEn ? 'Resolved Time' : 'زمان رفع',
      isEn ? 'Completed Time (if any)' : 'زمان تکمیل (در صورت وجود)',
      isEn ? 'Spent Time' : 'زمان صرف‌شده',
      isEn ? 'Spent Minutes' : 'دقایق صرف‌شده',
      isEn ? 'On-Hold Time' : 'زمان توقف',
      isEn ? 'On-Hold Minutes' : 'دقایق توقف',
      isEn ? 'Technician ID' : 'شناسه کارشناس',
      isEn ? 'Technician Name' : 'نام کارشناس',
      isEn ? 'Ticket Status' : 'وضعیت تیکت',
    ]);
    for (const tk of report.ticketMetrics) {
      const holdMs = Math.max(0, tk.onHoldTimeMs ?? 0);
      rows.push([
        `#${tk.displayId}`,
        formatReportDateTime(tk.createdAtMs, isEn, tk.createdDisplay),
        formatReportDateTime(tk.resolvedAtMs, isEn),
        formatReportDateTime(tk.completedAtMs, isEn),
        formatReportDuration(tk.spentTimeMs, isEn),
        String(Math.round(((tk.spentTimeMs ?? 0) / 60_000) * 100) / 100),
        holdMs > 0 ? formatReportDuration(holdMs, isEn) : '—',
        String(Math.round((holdMs / 60_000) * 100) / 100),
        tk.isUnassigned ? '' : tk.technicianId && tk.technicianId !== '__unassigned__' ? tk.technicianId : '',
        tk.isUnassigned ? (isEn ? 'Unassigned' : 'بدون کارشناس') : tk.technicianName,
        tk.statusName || '—',
      ]);
    }
  }

  const csv = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const suffix = getExportFilenameSuffix(options);
  a.download = `sdp-ticketing-report${suffix}-${report.dateRangePreset}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
