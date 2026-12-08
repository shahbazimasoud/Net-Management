import type {
  ImagicleOverviewSnapshot,
  ImagicleUserDetailPayload,
  ImagicleUserSummary,
} from './imagicleService';

export interface GenerateImagicleReportInput {
  language: 'en' | 'fa';
  format: 'html' | 'pdf';
  generatedBy: string;
  generatedByRole: string;
  snapshot: ImagicleOverviewSnapshot;
  userDetail?: ImagicleUserDetailPayload | null;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(sec: number | null | undefined, isEn: boolean): string {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return isEn ? `${h}h ${m}m ${rem}s` : `${h} ساعت ${m} دقیقه`;
  if (m > 0) return isEn ? `${m}m ${rem}s` : `${m} دقیقه ${rem} ثانیه`;
  return isEn ? `${s}s` : `${s} ثانیه`;
}

function formatDateTime(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return String(iso);
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function buildWeeklyBarSvg(
  weeks: Array<{ weekLabel: string; weekKey: string; totalCalls: number; missedCalls: number; isPeakWeek: boolean }>,
  isEn: boolean
): string {
  if (!weeks || weeks.length === 0) {
    return `<p class="muted">${isEn ? 'No weekly trend points in selected window.' : 'داده هفتگی برای بازه انتخاب‌شده ثبت نشده است.'}</p>`;
  }
  const width = 760;
  const height = 210;
  const padL = 42;
  const padR = 14;
  const padT = 18;
  const padB = 42;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const maxVal = Math.max(1, ...weeks.map((w) => w.totalCalls));
  const slice = weeks.slice(-16);
  const barSlot = chartW / slice.length;
  const barW = Math.max(10, Math.min(34, barSlot * 0.62));

  const bars = slice
    .map((w, idx) => {
      const x = padL + idx * barSlot + (barSlot - barW) / 2;
      const totalH = (w.totalCalls / maxVal) * chartH;
      const missedH = (w.missedCalls / maxVal) * chartH;
      const yTotal = padT + chartH - totalH;
      const yMissed = padT + chartH - missedH;
      const fillTotal = w.isPeakWeek ? '#0284c7' : '#38bdf8';
      return `<g>
        <rect x="${x.toFixed(1)}" y="${yTotal.toFixed(1)}" width="${barW.toFixed(1)}" height="${totalH.toFixed(1)}" rx="3" fill="${fillTotal}" />
        ${missedH > 0 ? `<rect x="${x.toFixed(1)}" y="${yMissed.toFixed(1)}" width="${barW.toFixed(1)}" height="${missedH.toFixed(1)}" rx="2" fill="#f43f5e" />` : ''}
        <text x="${(x + barW / 2).toFixed(1)}" y="${(yTotal - 4).toFixed(1)}" text-anchor="middle" font-size="9" fill="#0f172a" font-weight="700">${w.totalCalls}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(height - 14).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="#475569">${escapeHtml(w.weekKey)}</text>
      </g>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:220px;display:block">
    <line x1="${padL}" y1="${padT + chartH}" x2="${width - padR}" y2="${padT + chartH}" stroke="#cbd5e1" stroke-width="1"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + chartH}" stroke="#cbd5e1" stroke-width="1"/>
    ${bars}
  </svg>`;
}

function renderUserLeaderboardTable(
  title: string,
  rows: ImagicleUserSummary[],
  metricMode: 'callee' | 'internal_caller' | 'external_caller' | 'missed_ratio',
  isEn: boolean
): string {
  const thMetric =
    metricMode === 'callee'
      ? isEn
        ? 'Received Calls'
        : 'تماس دریافتی'
      : metricMode === 'internal_caller'
      ? isEn
        ? 'Internal Placed'
        : 'تماس خروجی داخلی'
      : metricMode === 'external_caller'
      ? isEn
        ? 'External Placed'
        : 'تماس خروجی بیرون سازمان'
      : isEn
      ? 'Missed / Incoming'
      : 'بی‌پاسخ / ورودی';

  const body =
    rows.length === 0
      ? `<tr><td colspan="5" class="muted center">${isEn ? 'No data' : 'داده‌ای نیست'}</td></tr>`
      : rows
          .slice(0, 15)
          .map((u, idx) => {
            const metricCell =
              metricMode === 'callee'
                ? `${u.inboundCalls.toLocaleString()} (${isEn ? 'Ans' : 'پاسخ'}: ${u.answeredInboundCalls}, ${isEn ? 'Miss' : 'بی‌پاسخ'}: ${u.missedInboundCalls})`
                : metricMode === 'internal_caller'
                ? `${u.internalOutboundCalls.toLocaleString()}`
                : metricMode === 'external_caller'
                ? `${u.externalOutboundCalls.toLocaleString()}`
                : `${u.missedInboundCalls} / ${u.inboundCalls} (${u.missedRatePct}%)`;
            return `<tr>
              <td class="num">${idx + 1}</td>
              <td><strong>${escapeHtml(u.displayName)}</strong></td>
              <td class="mono">${escapeHtml(u.primaryExtension || '—')}</td>
              <td>${escapeHtml(u.department || '—')}</td>
              <td><strong>${escapeHtml(metricCell)}</strong></td>
            </tr>`;
          })
          .join('');

  return `<div class="section">
    <h3>${escapeHtml(title)}</h3>
    <table>
      <thead>
        <tr>
          <th style="width:36px">#</th>
          <th>${isEn ? 'User' : 'کاربر'}</th>
          <th>${isEn ? 'Ext.' : 'داخلی'}</th>
          <th>${isEn ? 'Department' : 'واحد'}</th>
          <th>${escapeHtml(thMetric)}</th>
        </tr>
      </thead>
      <tbody>${body}</tbody>
    </table>
  </div>`;
}

export function buildImagicleReportDocument(input: GenerateImagicleReportInput): {
  html: string;
  filenameBase: string;
} {
  const isEn = input.language === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const align = isEn ? 'left' : 'right';
  const { snapshot, userDetail } = input;
  const s = snapshot.summary;
  const safeSlug = String(
    userDetail ? `imagicle-user-${userDetail.user.primaryExtension || userDetail.user.displayName}` : `imagicle-org-${snapshot.connectorSlug || 'voip'}`
  )
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .toLowerCase();

  const title = userDetail
    ? isEn
      ? `Imagicle VoIP User Report — ${userDetail.user.displayName}`
      : `گزارش جامع تماس کاربر Imagicle — ${userDetail.user.displayName}`
    : isEn
    ? `Imagicle UCX Suite Organization Call Report — ${snapshot.connectorName}`
    : `گزارش تحلیلی تماس‌های سازمانی Imagicle — ${snapshot.connectorName}`;

  const kpiCards = userDetail
    ? [
        [isEn ? 'Total Calls' : 'کل تماس‌ها', userDetail.user.totalCalls.toLocaleString()],
        [isEn ? 'Inbound / Missed' : 'ورودی / بی‌پاسخ', `${userDetail.user.inboundCalls} / ${userDetail.user.missedInboundCalls} (${userDetail.user.missedRatePct}%)`],
        [isEn ? 'Outbound (Int / Ext)' : 'خروجی (داخلی / بیرون)', `${userDetail.user.internalOutboundCalls} / ${userDetail.user.externalOutboundCalls}`],
        [isEn ? 'Total Talk Time' : 'مجموع زمان مکالمه', formatDuration(userDetail.user.totalDurationSec, isEn)],
        [isEn ? 'Average Duration' : 'میانگین زمان تماس', formatDuration(userDetail.user.avgDurationSec, isEn)],
        [isEn ? 'Department' : 'واحد سازمانی', userDetail.user.department || '—'],
      ]
    : [
        [isEn ? 'Total Calls' : 'کل تماس‌های سازمان', s.totalCalls.toLocaleString()],
        [isEn ? 'Answered vs Missed' : 'پاسخ‌داده‌شده / بی‌پاسخ', `${s.answeredCalls.toLocaleString()} / ${s.missedCalls.toLocaleString()} (${s.answerRatePct}%)`],
        [isEn ? 'Total Talk Time' : 'مجموع زمان تماس‌ها', formatDuration(s.totalDurationSec, isEn)],
        [isEn ? 'Avg / Max Call' : 'میانگین / طولانی‌ترین', `${formatDuration(s.avgDurationSec, isEn)} / ${formatDuration(s.maxDurationSec, isEn)}`],
        [isEn ? 'Internal / External' : 'داخلی / برون‌سازمانی', `${s.internalCalls.toLocaleString()} / ${s.externalCalls.toLocaleString()}`],
        [
          isEn ? 'Peak Call Week' : 'پرتماس‌ترین هفته',
          s.peakWeek ? `${s.peakWeek.weekLabel} (${s.peakWeek.totalCalls.toLocaleString()})` : '—',
        ],
      ];

  const mainBody = userDetail
    ? `
      <div class="section">
        <h3>${isEn ? 'Weekly Call Activity' : 'روند هفتگی تماس‌های کاربر'}</h3>
        ${buildWeeklyBarSvg(userDetail.weeklyTrend, isEn)}
      </div>
      <div class="section">
        <h3>${isEn ? 'Top Contacts' : 'بیشترین مخاطبین تماس'}</h3>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>${isEn ? 'Number / Party' : 'شماره / طرف تماس'}</th>
              <th>${isEn ? 'Scope' : 'نوع'}</th>
              <th>${isEn ? 'Total' : 'کل'}</th>
              <th>${isEn ? 'Out / In' : 'خروجی / ورودی'}</th>
              <th>${isEn ? 'Missed' : 'بی‌پاسخ'}</th>
              <th>${isEn ? 'Talk Time' : 'مدت زمان'}</th>
            </tr>
          </thead>
          <tbody>
            ${userDetail.topContacts
              .map(
                (c, i) => `<tr>
                  <td>${i + 1}</td>
                  <td><strong>${escapeHtml(c.partyName)}</strong> <span class="mono muted">${escapeHtml(c.partyNumber)}</span></td>
                  <td>${c.scope === 'internal' ? (isEn ? 'Internal' : 'داخلی') : (isEn ? 'External' : 'بیرون سازمان')}</td>
                  <td><strong>${c.totalCalls}</strong></td>
                  <td>${c.outboundCalls} / ${c.inboundCalls}</td>
                  <td>${c.missedCalls}</td>
                  <td>${formatDuration(c.totalDurationSec, isEn)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
      <div class="section">
        <h3>${isEn ? 'Recent User Call Records' : 'ریز تماس‌های اخیر کاربر'}</h3>
        <table>
          <thead>
            <tr>
              <th>${isEn ? 'Date / Time' : 'زمان'}</th>
              <th>${isEn ? 'Caller' : 'تماس‌گیرنده'}</th>
              <th>${isEn ? 'Callee' : 'مقصد'}</th>
              <th>${isEn ? 'Direction' : 'جهت'}</th>
              <th>${isEn ? 'Status' : 'وضعیت'}</th>
              <th>${isEn ? 'Duration' : 'مدت'}</th>
            </tr>
          </thead>
          <tbody>
            ${userDetail.calls
              .slice(0, 150)
              .map(
                (c) => `<tr>
                  <td class="mono">${escapeHtml(formatDateTime(c.startedAt, isEn))}</td>
                  <td>${escapeHtml(c.callerName)} <span class="mono muted">(${escapeHtml(c.callerNumber)})</span></td>
                  <td>${escapeHtml(c.calleeName)} <span class="mono muted">(${escapeHtml(c.calleeNumber)})</span></td>
                  <td>${escapeHtml(c.direction)}</td>
                  <td>${c.status === 'answered' ? (isEn ? 'Answered' : 'پاسخ') : (isEn ? 'Missed' : 'بی‌پاسخ')}</td>
                  <td>${formatDuration(c.durationSec, isEn)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
    : `
      <div class="section">
        <h3>${isEn ? 'Weekly Call Volume & Peak Weeks (Blue = Total, Red = Missed)' : 'روند هفتگی تماس‌ها و هفته‌های اوج (آبی: کل، قرمز: بی‌پاسخ)'}</h3>
        ${buildWeeklyBarSvg(snapshot.weeklyTrend, isEn)}
      </div>
      <div class="grid2">
        ${renderUserLeaderboardTable(isEn ? 'Most Called Users (Inbound Volume)' : 'بیشترین تماس دریافتی (کی بیشترین تماس را داشته)', snapshot.topCallees, 'callee', isEn)}
        ${renderUserLeaderboardTable(isEn ? 'Highest Unanswered Ratio' : 'بیشترین نسبت عدم پاسخ‌گویی به تماس‌های ورودی', snapshot.highestMissedUsers, 'missed_ratio', isEn)}
      </div>
      <div class="grid2">
        ${renderUserLeaderboardTable(isEn ? 'Top Internal Callers' : 'بیشترین تماس‌گیرنده به داخلی‌ها', snapshot.topInternalCallers, 'internal_caller', isEn)}
        ${renderUserLeaderboardTable(isEn ? 'Top External Callers (Outside Org)' : 'بیشترین تماس‌گیرنده به بیرون سازمان', snapshot.topExternalCallers, 'external_caller', isEn)}
      </div>
      <div class="section">
        <h3>${isEn ? 'Department / Organizational Unit Analytics' : 'گزارش تماس بر اساس واحد سازمانی (Department)'}</h3>
        <table>
          <thead>
            <tr>
              <th>${isEn ? 'Department' : 'واحد'}</th>
              <th>${isEn ? 'Users' : 'کاربران'}</th>
              <th>${isEn ? 'Total Calls' : 'کل تماس'}</th>
              <th>${isEn ? 'Internal' : 'داخلی'}</th>
              <th>${isEn ? 'Ext Out / In' : 'خروجی/ورودی بیرون'}</th>
              <th>${isEn ? 'Missed (%)' : 'بی‌پاسخ (%)'}</th>
              <th>${isEn ? 'Total Talk Time' : 'مجموع مکالمه'}</th>
            </tr>
          </thead>
          <tbody>
            ${snapshot.departmentStats
              .map(
                (d) => `<tr>
                  <td><strong>${escapeHtml(d.department)}</strong></td>
                  <td>${d.userCount}</td>
                  <td><strong>${d.totalCalls.toLocaleString()}</strong></td>
                  <td>${d.internalCalls.toLocaleString()}</td>
                  <td>${d.externalOutboundCalls.toLocaleString()} / ${d.externalInboundCalls.toLocaleString()}</td>
                  <td>${d.missedCalls} (${d.missedRatePct}%)</td>
                  <td>${formatDuration(d.totalDurationSec, isEn)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

  const html = `<!doctype html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 24px;
      direction: ${dir};
      text-align: ${align};
      font-size: 12px;
      line-height: 1.5;
    }
    .header {
      border-bottom: 2px solid #0284c7;
      padding-bottom: 12px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
    }
    .header h1 { margin: 0 0 4px 0; font-size: 18px; color: #0f172a; }
    .meta { font-size: 11px; color: #475569; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .kpi .label { font-size: 10px; color: #64748b; font-weight: 600; }
    .kpi .val { font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .section { margin-bottom: 18px; break-inside: avoid; }
    .section h3 { margin: 0 0 8px 0; font-size: 13px; color: #0369a1; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: ${align}; }
    th { background: #f1f5f9; font-weight: 700; color: #334155; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .muted { color: #64748b; }
    .center { text-align: center; }
    @media print {
      body { padding: 10px; }
      .grid2 { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">
        ${isEn ? 'Connector' : 'کانکتور'}: <strong>${escapeHtml(snapshot.connectorName)}</strong> •
        ${isEn ? 'Window' : 'بازه زمانی'}: ${escapeHtml(formatDateTime(snapshot.fromIso, isEn))} → ${escapeHtml(formatDateTime(snapshot.toIso, isEn))} •
        ${isEn ? 'Source' : 'منبع'}: ${escapeHtml(snapshot.apiSourceLabel)}
      </div>
    </div>
    <div class="meta">
      ${isEn ? 'Generated by' : 'تهیه‌کننده'}: ${escapeHtml(input.generatedBy)} (${escapeHtml(input.generatedByRole)})<br/>
      ${escapeHtml(formatDateTime(new Date().toISOString(), isEn))}
    </div>
  </div>
  <div class="kpis">
    ${kpiCards
      .map(
        ([label, val]) => `<div class="kpi"><div class="label">${escapeHtml(label)}</div><div class="val">${escapeHtml(val)}</div></div>`
      )
      .join('')}
  </div>
  ${mainBody}
</body>
</html>`;

  return {
    html,
    filenameBase: `${safeSlug}-${new Date().toISOString().slice(0, 10)}`,
  };
}
