import type {
  ImagicleCallRecord,
  ImagicleDepartmentSummary,
  ImagicleHourlyPoint,
  ImagicleOverviewSnapshot,
  ImagicleTimeRange,
  ImagicleUserDetailPayload,
  ImagicleUserSummary,
} from './imagicleService';
import {
  formatImagicleDateKeyInTimeZone,
  formatImagicleDateTimeInTimeZone,
  getPanelServerTimeZoneInfo,
  getZonedDateParts,
} from '../src/utils/imagicleTimeZone';

export interface ImagicleCustomReportSections {
  executiveKpis: boolean;
  weeklyTrendChart: boolean;
  hourlyPeakChart: boolean;
  callBreakdownChart: boolean;
  departmentRanking: boolean;
  userLeaderboards: boolean;
  fullUsersDirectory: boolean;
  topExternalOrContacts: boolean;
  detailedCallLogs: boolean;
}

export interface ImagicleCustomReportConfig {
  reportTitle?: string;
  notes?: string;
  theme?: 'executive_light' | 'dark_noc';
  scopeType: 'organization' | 'departments' | 'users';
  departments?: string[];
  userKeys?: string[];
  range?: ImagicleTimeRange;
  from?: string;
  to?: string;
  callScopeFilter?: 'all' | 'internal' | 'external' | 'external_outbound' | 'external_inbound';
  callStatusFilter?: 'all' | 'answered' | 'missed';
  minDurationSec?: number;
  includeZeroCallUsers?: boolean;
  departmentSortBy?: 'totalCalls' | 'missedRatePct' | 'totalDurationSec' | 'externalOutboundCalls';
  leaderboardTopN?: number;
  leaderboardMinInbound?: number;
  maxCallLogRows?: number;
  sections: ImagicleCustomReportSections;
}

export interface GenerateImagicleReportInput {
  language: 'en' | 'fa';
  format: 'html' | 'pdf';
  generatedBy: string;
  generatedByRole: string;
  snapshot: ImagicleOverviewSnapshot;
  userDetail?: ImagicleUserDetailPayload | null;
  selectedUserDetails?: ImagicleUserDetailPayload[];
  customConfig?: ImagicleCustomReportConfig | null;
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

function formatDateTime(
  iso: string | null | undefined,
  isEn: boolean,
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null
): string {
  return formatImagicleDateTimeInTimeZone(iso, isEn, timeZone, fallbackOffsetMinutes);
}

function buildWeeklyBarSvg(
  weeks: Array<{
    weekLabel: string;
    weekKey: string;
    totalCalls: number;
    missedCalls: number;
    isPeakWeek: boolean;
    inboundMissedRatePct?: number;
    outboundMissedRatePct?: number;
  }>,
  isEn: boolean,
  isDark = false,
  showMissedRateLines = false
): string {
  if (!weeks || weeks.length === 0) {
    return `<p class="muted">${isEn ? 'No weekly trend points in selected window.' : 'داده هفتگی برای بازه انتخاب‌شده ثبت نشده است.'}</p>`;
  }
  const width = 760;
  const height = showMissedRateLines ? 245 : 210;
  const padL = 42;
  const padR = showMissedRateLines ? 42 : 14;
  const padT = 22;
  const padB = showMissedRateLines ? 52 : 42;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const slice = weeks.slice(-16);
  const maxVal = Math.max(1, ...slice.map((w) => w.totalCalls));
  const barSlot = chartW / slice.length;
  const barW = Math.max(10, Math.min(34, barSlot * 0.58));
  const axisColor = isDark ? '#334155' : '#cbd5e1';
  const gridColor = isDark ? '#1e293b' : '#f1f5f9';
  const labelColor = isDark ? '#e2e8f0' : '#0f172a';
  const subLabelColor = isDark ? '#94a3b8' : '#475569';

  const gridLines = [0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = padT + chartH - ratio * chartH;
      const pctTick = Math.round(ratio * 100);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="3,3"/>
        ${
          showMissedRateLines
            ? `<text x="${(width - padR + 5).toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="start" font-size="8" fill="#ec4899">${pctTick}%</text>`
            : ''
        }`;
    })
    .join('');

  const bars = slice
    .map((w, idx) => {
      const x = padL + idx * barSlot + (barSlot - barW) / 2;
      const totalH = (w.totalCalls / maxVal) * chartH;
      const missedH = (w.missedCalls / maxVal) * chartH;
      const yTotal = padT + chartH - totalH;
      const yMissed = padT + chartH - missedH;
      const fillTotal = w.isPeakWeek ? '#0284c7' : '#38bdf8';
      return `<g>
        <rect x="${x.toFixed(1)}" y="${yTotal.toFixed(1)}" width="${barW.toFixed(1)}" height="${totalH.toFixed(1)}" rx="3" fill="${fillTotal}" opacity="0.88" />
        ${missedH > 0 ? `<rect x="${x.toFixed(1)}" y="${yMissed.toFixed(1)}" width="${barW.toFixed(1)}" height="${missedH.toFixed(1)}" rx="2" fill="#f43f5e" />` : ''}
        <text x="${(x + barW / 2).toFixed(1)}" y="${(yTotal - 4).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="${labelColor}" font-weight="700">${w.totalCalls}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(padT + chartH + 14).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="${subLabelColor}">${escapeHtml(w.weekKey)}</text>
      </g>`;
    })
    .join('');

  let rateOverlays = '';
  if (showMissedRateLines && slice.length > 0) {
    const inPts = slice.map((w, idx) => {
      const cx = padL + idx * barSlot + barSlot / 2;
      const pct = Math.max(0, Math.min(100, Number(w.inboundMissedRatePct || 0)));
      const cy = padT + chartH - (pct / 100) * chartH;
      return { cx, cy, pct };
    });
    const outPts = slice.map((w, idx) => {
      const cx = padL + idx * barSlot + barSlot / 2;
      const pct = Math.max(0, Math.min(100, Number(w.outboundMissedRatePct || 0)));
      const cy = padT + chartH - (pct / 100) * chartH;
      return { cx, cy, pct };
    });
    const inPoly = inPts.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');
    const outPoly = outPts.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');
    rateOverlays = `
      <line x1="${width - padR}" y1="${padT}" x2="${width - padR}" y2="${padT + chartH}" stroke="${axisColor}" stroke-width="1"/>
      ${slice.length > 1 ? `<polyline fill="none" stroke="#ec4899" stroke-width="2.2" points="${inPoly}" />` : ''}
      ${slice.length > 1 ? `<polyline fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="5,3" points="${outPoly}" />` : ''}
      ${inPts
        .map(
          (p) => `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="3.4" fill="#ec4899" stroke="#ffffff" stroke-width="1" />
          ${p.pct > 0 ? `<text x="${p.cx.toFixed(1)}" y="${(p.cy - 6).toFixed(1)}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#be185d">${p.pct}%</text>` : ''}`
        )
        .join('')}
      ${outPts
        .map(
          (p) => `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="3.4" fill="#f59e0b" stroke="#ffffff" stroke-width="1" />
          ${p.pct > 0 ? `<text x="${p.cx.toFixed(1)}" y="${(p.cy + 11).toFixed(1)}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#b45309">${p.pct}%</text>` : ''}`
        )
        .join('')}
    `;
  }

  const legendHtml = showMissedRateLines
    ? `<div class="chart-legend">
        <span><i style="background:#38bdf8"></i>${isEn ? 'Total Calls' : 'کل تماس‌ها'}</span>
        <span><i style="background:#f43f5e"></i>${isEn ? 'Missed Calls' : 'تماس بی‌پاسخ'}</span>
        <span><i style="background:#ec4899"></i>${isEn ? 'Inbound Missed Rate % (To User)' : 'نرخ بی‌پاسخ ورودی (تماس به کاربر ٪)'}</span>
        <span><i style="background:#f59e0b"></i>${isEn ? 'Outbound Missed Rate % (By User)' : 'نرخ بی‌پاسخ خروجی (تماس توسط کاربر ٪)'}</span>
      </div>`
    : '';

  return `${legendHtml}<svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:${showMissedRateLines ? 250 : 220}px;display:block">
    ${gridLines}
    <line x1="${padL}" y1="${padT + chartH}" x2="${width - padR}" y2="${padT + chartH}" stroke="${axisColor}" stroke-width="1"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + chartH}" stroke="${axisColor}" stroke-width="1"/>
    ${bars}
    ${rateOverlays}
  </svg>`;
}

function buildHourlyBarSvg(buckets: ImagicleHourlyPoint[], isEn: boolean, isDark = false): string {
  if (!buckets || buckets.length === 0 || buckets.every((b) => b.totalCalls === 0)) {
    return `<p class="muted">${isEn ? 'No hourly call traffic recorded in selected scope.' : 'ترافیک ساعتی در محدوده انتخاب‌شده ثبت نشده است.'}</p>`;
  }
  const width = 760;
  const height = 200;
  const padL = 36;
  const padR = 12;
  const padT = 18;
  const padB = 34;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const maxVal = Math.max(1, ...buckets.map((b) => b.totalCalls));
  const peakVal = Math.max(...buckets.map((b) => b.totalCalls));
  const slot = chartW / buckets.length;
  const barW = Math.max(8, Math.min(20, slot * 0.68));
  const axisColor = isDark ? '#334155' : '#cbd5e1';
  const labelColor = isDark ? '#e2e8f0' : '#0f172a';
  const subColor = isDark ? '#94a3b8' : '#64748b';

  const bars = buckets
    .map((b, idx) => {
      const x = padL + idx * slot + (slot - barW) / 2;
      const totalH = (b.totalCalls / maxVal) * chartH;
      const missedH = (b.missedCalls / maxVal) * chartH;
      const yTotal = padT + chartH - totalH;
      const yMissed = padT + chartH - missedH;
      const isPeak = b.totalCalls > 0 && b.totalCalls === peakVal;
      const fill = isPeak ? '#f59e0b' : '#0ea5e9';
      return `<g>
        <rect x="${x.toFixed(1)}" y="${yTotal.toFixed(1)}" width="${barW.toFixed(1)}" height="${totalH.toFixed(1)}" rx="3" fill="${fill}" />
        ${missedH > 0 ? `<rect x="${x.toFixed(1)}" y="${yMissed.toFixed(1)}" width="${barW.toFixed(1)}" height="${missedH.toFixed(1)}" rx="2" fill="#f43f5e" />` : ''}
        ${b.totalCalls > 0 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(yTotal - 4).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="${labelColor}" font-weight="${isPeak ? '800' : '600'}">${b.totalCalls}</text>` : ''}
        <text x="${(x + barW / 2).toFixed(1)}" y="${(height - 12).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="${subColor}">${String(b.hour).padStart(2, '0')}</text>
      </g>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:210px;display:block">
    <line x1="${padL}" y1="${padT + chartH}" x2="${width - padR}" y2="${padT + chartH}" stroke="${axisColor}" stroke-width="1"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + chartH}" stroke="${axisColor}" stroke-width="1"/>
    ${bars}
  </svg>`;
}

function buildCallCompositionSvg(
  counts: { internal: number; extOut: number; extIn: number; missed: number; answered: number },
  isEn: boolean,
  isDark = false
): string {
  const totalDir = Math.max(1, counts.internal + counts.extOut + counts.extIn);
  const totalSt = Math.max(1, counts.answered + counts.missed);
  const items = [
    {
      label: isEn ? 'Internal (Ext ↔ Ext)' : 'داخلی سازمان',
      val: counts.internal,
      pct: Math.round((counts.internal / totalDir) * 1000) / 10,
      color: '#38bdf8',
    },
    {
      label: isEn ? 'External Outbound' : 'خروجی بیرون سازمان',
      val: counts.extOut,
      pct: Math.round((counts.extOut / totalDir) * 1000) / 10,
      color: '#6366f1',
    },
    {
      label: isEn ? 'External Inbound' : 'ورودی از بیرون',
      val: counts.extIn,
      pct: Math.round((counts.extIn / totalDir) * 1000) / 10,
      color: '#10b981',
    },
    {
      label: isEn ? 'Answered Calls' : 'پاسخ‌داده‌شده',
      val: counts.answered,
      pct: Math.round((counts.answered / totalSt) * 1000) / 10,
      color: '#22c55e',
    },
    {
      label: isEn ? 'Missed / Unanswered' : 'بی‌پاسخ',
      val: counts.missed,
      pct: Math.round((counts.missed / totalSt) * 1000) / 10,
      color: '#f43f5e',
    },
  ];
  const trackBg = isDark ? '#1e293b' : '#e2e8f0';
  return `<div class="bars-grid">
    ${items
      .map(
        (it) => `<div class="bar-item">
          <div class="bar-head">
            <span>${escapeHtml(it.label)}</span>
            <strong>${it.val.toLocaleString()} (${it.pct}%)</strong>
          </div>
          <div class="bar-track" style="background:${trackBg}">
            <div class="bar-fill" style="width:${Math.min(100, it.pct)}%;background:${it.color}"></div>
          </div>
        </div>`
      )
      .join('')}
  </div>`;
}

function renderUserLeaderboardTable(
  title: string,
  rows: ImagicleUserSummary[],
  metricMode: 'callee' | 'internal_caller' | 'external_caller' | 'missed_ratio',
  isEn: boolean,
  topN = 15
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
          .slice(0, Math.max(1, topN))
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

function filterCallRecords(
  calls: ImagicleCallRecord[],
  cfg: ImagicleCustomReportConfig,
  allowedDepts: Set<string> | null,
  allowedUsers: Set<string> | null,
  allowedExts: Set<string> | null
): ImagicleCallRecord[] {
  const minDur = Math.max(0, Number(cfg.minDurationSec || 0));
  const scopeFilter = cfg.callScopeFilter || 'all';
  const statusFilter = cfg.callStatusFilter || 'all';

  return calls.filter((c) => {
    if (allowedDepts && allowedDepts.size > 0) {
      const cDept = String(c.callerDepartment || '').trim().toLowerCase();
      const tDept = String(c.calleeDepartment || '').trim().toLowerCase();
      if (!allowedDepts.has(cDept) && !allowedDepts.has(tDept)) return false;
    }
    if (allowedUsers && allowedUsers.size > 0) {
      const cNum = String(c.callerNumber || '').trim().toLowerCase();
      const tNum = String(c.calleeNumber || '').trim().toLowerCase();
      const cName = String(c.callerName || '').trim().toLowerCase();
      const tName = String(c.calleeName || '').trim().toLowerCase();
      const matchesUser =
        (allowedExts && (allowedExts.has(cNum) || allowedExts.has(tNum))) ||
        allowedUsers.has(cNum) ||
        allowedUsers.has(tNum) ||
        allowedUsers.has(cName) ||
        allowedUsers.has(tName);
      if (!matchesUser) return false;
    }
    if (statusFilter === 'answered' && c.status !== 'answered') return false;
    if (statusFilter === 'missed' && c.status !== 'missed') return false;
    if (minDur > 0 && Number(c.durationSec || 0) < minDur) return false;

    if (scopeFilter === 'internal' && c.scope !== 'internal') return false;
    if (scopeFilter === 'external' && c.scope !== 'external') return false;
    if (scopeFilter === 'external_outbound' && !(c.scope === 'external' && c.direction === 'outbound')) return false;
    if (scopeFilter === 'external_inbound' && !(c.scope === 'external' && c.direction === 'inbound')) return false;
    return true;
  });
}

function buildHourlyFromCalls(
  calls: ImagicleCallRecord[],
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null
): ImagicleHourlyPoint[] {
  const buckets: ImagicleHourlyPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    totalCalls: 0,
    answeredCalls: 0,
    missedCalls: 0,
    internalCalls: 0,
    externalCalls: 0,
  }));
  for (const c of calls) {
    const ms = Number.isFinite(c.startedAtMs) ? c.startedAtMs : Date.parse(c.startedAt);
    if (!Number.isFinite(ms)) continue;
    const zp = getZonedDateParts(ms, timeZone, fallbackOffsetMinutes);
    const h = zp?.hour ?? new Date(ms).getHours();
    const b = buckets[h];
    if (!b) continue;
    b.totalCalls += 1;
    if (c.status === 'answered') b.answeredCalls += 1;
    else b.missedCalls += 1;
    if (c.scope === 'internal') b.internalCalls += 1;
    else b.externalCalls += 1;
  }
  return buckets;
}

function directionLabel(c: ImagicleCallRecord, isEn: boolean): string {
  if (c.scope === 'internal') return isEn ? 'Internal' : 'داخلی سازمان';
  if (c.direction === 'inbound') return isEn ? 'External Inbound' : 'ورودی بیرون';
  if (c.direction === 'outbound') return isEn ? 'External Outbound' : 'خروجی بیرون';
  return isEn ? 'External' : 'بیرون سازمان';
}

function buildCustomImagicleReportDocument(
  input: GenerateImagicleReportInput,
  cfg: ImagicleCustomReportConfig
): { html: string; filenameBase: string } {
  const isEn = input.language === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const align = isEn ? 'left' : 'right';
  const isDark = cfg.theme === 'dark_noc';
  const { snapshot, selectedUserDetails = [] } = input;
  const fallbackTz = getPanelServerTimeZoneInfo();
  const tz = snapshot.serverTimeZone ?? fallbackTz.timeZone;
  const tzOffset = snapshot.serverUtcOffsetMinutes ?? fallbackTz.utcOffsetMinutes;
  const tzLabel = snapshot.serverTimeZoneLabel || fallbackTz.label;
  const sections = cfg.sections;
  const topN = Math.max(5, Math.min(50, Number(cfg.leaderboardTopN || 15)));
  const minInbound = Math.max(1, Math.min(100, Number(cfg.leaderboardMinInbound || 1)));
  const maxRows = Math.max(25, Math.min(1000, Number(cfg.maxCallLogRows || 200)));

  const selectedDepts = Array.isArray(cfg.departments)
    ? cfg.departments.map((d) => String(d || '').trim()).filter(Boolean)
    : [];
  const selectedDeptsLower = new Set(selectedDepts.map((d) => d.toLowerCase()));

  const selectedUserKeys = Array.isArray(cfg.userKeys)
    ? cfg.userKeys.map((k) => String(k || '').trim()).filter(Boolean)
    : [];
  const selectedUserKeysLower = new Set(selectedUserKeys.map((k) => k.toLowerCase()));

  // Scoped users
  let scopedUsers: ImagicleUserSummary[] = [...(snapshot.users || [])];
  if (cfg.scopeType === 'departments' && selectedDeptsLower.size > 0) {
    scopedUsers = scopedUsers.filter((u) =>
      selectedDeptsLower.has(String(u.department || '').trim().toLowerCase())
    );
  } else if (cfg.scopeType === 'users' && selectedUserKeysLower.size > 0) {
    scopedUsers = scopedUsers.filter(
      (u) =>
        selectedUserKeysLower.has(String(u.key || '').trim().toLowerCase()) ||
        selectedUserKeysLower.has(String(u.primaryExtension || '').trim().toLowerCase()) ||
        selectedUserKeysLower.has(String(u.displayName || '').trim().toLowerCase())
    );
  }

  const scopedUsersActive =
    cfg.includeZeroCallUsers === false
      ? scopedUsers.filter((u) => u.totalCalls > 0)
      : scopedUsers;

  // Extensions belonging to selected users
  const allowedExts = new Set<string>();
  const allowedUserMatch = new Set<string>();
  if (cfg.scopeType === 'users') {
    for (const u of scopedUsers) {
      if (u.primaryExtension) allowedExts.add(u.primaryExtension.trim().toLowerCase());
      for (const ext of u.extensions || []) {
        if (ext) allowedExts.add(String(ext).trim().toLowerCase());
      }
      if (u.displayName) allowedUserMatch.add(u.displayName.trim().toLowerCase());
      if (u.key) allowedUserMatch.add(u.key.trim().toLowerCase());
    }
    for (const k of selectedUserKeysLower) allowedUserMatch.add(k);
  }

  // Scoped departments
  let scopedDepartments: ImagicleDepartmentSummary[] = [...(snapshot.departmentStats || [])];
  if (cfg.scopeType === 'departments' && selectedDeptsLower.size > 0) {
    scopedDepartments = scopedDepartments.filter((d) =>
      selectedDeptsLower.has(String(d.department || '').trim().toLowerCase())
    );
  } else if (cfg.scopeType === 'users' && scopedUsers.length > 0) {
    const userDeptSet = new Set(
      scopedUsers.map((u) => String(u.department || '').trim().toLowerCase()).filter(Boolean)
    );
    scopedDepartments = scopedDepartments.filter((d) =>
      userDeptSet.has(String(d.department || '').trim().toLowerCase())
    );
  }
  const deptSortKey = cfg.departmentSortBy || 'totalCalls';
  scopedDepartments.sort((a, b) => Number(b[deptSortKey] || 0) - Number(a[deptSortKey] || 0));

  // Authoritative call records pool (merge selectedUserDetails calls if user scope has full per-user CDRs)
  const rawCallsMap = new Map<string, ImagicleCallRecord>();
  if (cfg.scopeType === 'users' && selectedUserDetails.length > 0) {
    for (const detail of selectedUserDetails) {
      for (const c of detail.calls || []) {
        const dedupKey = c.id || `${c.startedAt}|${c.callerNumber}|${c.calleeNumber}|${c.durationSec}`;
        if (!rawCallsMap.has(dedupKey)) rawCallsMap.set(dedupKey, c);
      }
    }
  }
  if (rawCallsMap.size === 0) {
    for (const c of snapshot.recentCalls || []) {
      const dedupKey = c.id || `${c.startedAt}|${c.callerNumber}|${c.calleeNumber}|${c.durationSec}`;
      if (!rawCallsMap.has(dedupKey)) rawCallsMap.set(dedupKey, c);
    }
  }
  const allScopedCalls = filterCallRecords(
    Array.from(rawCallsMap.values()),
    cfg,
    cfg.scopeType === 'departments' ? selectedDeptsLower : null,
    cfg.scopeType === 'users' ? allowedUserMatch : null,
    cfg.scopeType === 'users' ? allowedExts : null
  ).sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  // Compute authentic scoped KPIs
  const hasCallFilter =
    (cfg.callScopeFilter && cfg.callScopeFilter !== 'all') ||
    (cfg.callStatusFilter && cfg.callStatusFilter !== 'all') ||
    Number(cfg.minDurationSec || 0) > 0;

  let totalCalls = snapshot.summary.totalCalls;
  let answeredCalls = snapshot.summary.answeredCalls;
  let missedCalls = snapshot.summary.missedCalls;
  let internalCalls = snapshot.summary.internalCalls;
  let extOutCalls = snapshot.summary.externalOutboundCalls;
  let extInCalls = snapshot.summary.externalInboundCalls;
  let totalDurationSec = snapshot.summary.totalDurationSec;
  let maxDurationSec = snapshot.summary.maxDurationSec;

  if (cfg.scopeType === 'departments' && selectedDeptsLower.size > 0 && !hasCallFilter) {
    totalCalls = scopedDepartments.reduce((acc, d) => acc + d.totalCalls, 0);
    answeredCalls = scopedDepartments.reduce((acc, d) => acc + d.answeredCalls, 0);
    missedCalls = scopedDepartments.reduce((acc, d) => acc + d.missedCalls, 0);
    internalCalls = scopedDepartments.reduce((acc, d) => acc + d.internalCalls, 0);
    extOutCalls = scopedDepartments.reduce((acc, d) => acc + d.externalOutboundCalls, 0);
    extInCalls = scopedDepartments.reduce((acc, d) => acc + d.externalInboundCalls, 0);
    totalDurationSec = scopedDepartments.reduce((acc, d) => acc + d.totalDurationSec, 0);
    maxDurationSec = allScopedCalls.reduce((mx, c) => Math.max(mx, c.durationSec || 0), 0);
  } else if (cfg.scopeType === 'users' && scopedUsers.length > 0 && !hasCallFilter) {
    totalCalls = scopedUsers.reduce((acc, u) => acc + u.totalCalls, 0);
    answeredCalls = scopedUsers.reduce((acc, u) => acc + u.answeredInboundCalls + u.outboundCalls, 0);
    missedCalls = scopedUsers.reduce((acc, u) => acc + u.missedInboundCalls, 0);
    if (answeredCalls + missedCalls > totalCalls) answeredCalls = Math.max(0, totalCalls - missedCalls);
    internalCalls = scopedUsers.reduce((acc, u) => acc + u.internalOutboundCalls + u.internalInboundCalls, 0);
    extOutCalls = scopedUsers.reduce((acc, u) => acc + u.externalOutboundCalls, 0);
    extInCalls = scopedUsers.reduce((acc, u) => acc + u.externalInboundCalls, 0);
    totalDurationSec = scopedUsers.reduce((acc, u) => acc + u.totalDurationSec, 0);
    maxDurationSec = allScopedCalls.reduce((mx, c) => Math.max(mx, c.durationSec || 0), 0);
  } else if (hasCallFilter) {
    totalCalls = allScopedCalls.length;
    answeredCalls = allScopedCalls.filter((c) => c.status === 'answered').length;
    missedCalls = allScopedCalls.filter((c) => c.status === 'missed').length;
    internalCalls = allScopedCalls.filter((c) => c.scope === 'internal').length;
    extOutCalls = allScopedCalls.filter((c) => c.scope === 'external' && c.direction === 'outbound').length;
    extInCalls = allScopedCalls.filter((c) => c.scope === 'external' && c.direction === 'inbound').length;
    totalDurationSec = allScopedCalls.reduce((acc, c) => acc + (c.durationSec || 0), 0);
    maxDurationSec = allScopedCalls.reduce((mx, c) => Math.max(mx, c.durationSec || 0), 0);
  }

  const answerRatePct = totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 1000) / 10 : 0;
  const missedRatePct = totalCalls > 0 ? Math.round((missedCalls / totalCalls) * 1000) / 10 : 0;
  const avgDurationSec = answeredCalls > 0 ? Math.round(totalDurationSec / answeredCalls) : 0;

  // Hourly distribution (use scoped calls when filtered/scoped, else snapshot hourlyDistribution)
  const hourlyBuckets: ImagicleHourlyPoint[] =
    cfg.scopeType === 'organization' && !hasCallFilter
      ? snapshot.hourlyDistribution || []
      : cfg.scopeType === 'users' && selectedUserDetails.length === 1 && !hasCallFilter
      ? selectedUserDetails[0].hourlyDistribution || buildHourlyFromCalls(allScopedCalls, tz, tzOffset)
      : buildHourlyFromCalls(allScopedCalls, tz, tzOffset);
  const peakHourPoint = [...hourlyBuckets].sort((a, b) => b.totalCalls - a.totalCalls)[0];
  const peakHourText =
    peakHourPoint && peakHourPoint.totalCalls > 0
      ? `${String(peakHourPoint.hour).padStart(2, '0')}:00–${String((peakHourPoint.hour + 1) % 24).padStart(2, '0')}:00 (${peakHourPoint.totalCalls.toLocaleString()})`
      : '—';

  const weeklyPoints =
    cfg.scopeType === 'users' && selectedUserDetails.length === 1
      ? selectedUserDetails[0].weeklyTrend
      : snapshot.weeklyTrend;

  // Scope description badge
  const scopeLabel =
    cfg.scopeType === 'departments' && selectedDepts.length > 0
      ? isEn
        ? `Departments (${selectedDepts.length}): ${selectedDepts.join(', ')}`
        : `واحدهای انتخابی (${selectedDepts.length}): ${selectedDepts.join('، ')}`
      : cfg.scopeType === 'users' && scopedUsers.length > 0
      ? isEn
        ? `Users (${scopedUsers.length}): ${scopedUsers.slice(0, 6).map((u) => `${u.displayName}${u.primaryExtension ? ` (${u.primaryExtension})` : ''}`).join(', ')}${scopedUsers.length > 6 ? ' ...' : ''}`
        : `کاربران انتخابی (${scopedUsers.length}): ${scopedUsers.slice(0, 6).map((u) => `${u.displayName}${u.primaryExtension ? ` (${u.primaryExtension})` : ''}`).join('، ')}${scopedUsers.length > 6 ? ' ...' : ''}`
      : isEn
      ? 'Entire Organization'
      : 'کل سازمان';

  const filterBadges: string[] = [];
  if (cfg.callScopeFilter && cfg.callScopeFilter !== 'all') {
    const mapEn: Record<string, string> = {
      internal: 'Internal Calls Only',
      external: 'External Calls Only',
      external_outbound: 'External Outbound Only',
      external_inbound: 'External Inbound Only',
    };
    const mapFa: Record<string, string> = {
      internal: 'فقط تماس‌های داخلی',
      external: 'فقط تماس‌های بیرون سازمان',
      external_outbound: 'فقط خروجی بیرون سازمان',
      external_inbound: 'فقط ورودی از بیرون',
    };
    filterBadges.push(isEn ? mapEn[cfg.callScopeFilter] || cfg.callScopeFilter : mapFa[cfg.callScopeFilter] || cfg.callScopeFilter);
  }
  if (cfg.callStatusFilter && cfg.callStatusFilter !== 'all') {
    filterBadges.push(
      cfg.callStatusFilter === 'answered'
        ? isEn ? 'Answered Only' : 'فقط پاسخ‌داده‌شده'
        : isEn ? 'Missed Only' : 'فقط بی‌پاسخ'
    );
  }
  if (Number(cfg.minDurationSec || 0) > 0) {
    filterBadges.push(
      isEn ? `Min Duration ≥ ${cfg.minDurationSec}s` : `حداقل مدت ≥ ${cfg.minDurationSec} ثانیه`
    );
  }

  const reportTitle =
    (cfg.reportTitle || '').trim() ||
    (isEn
      ? `Imagicle Engineering Call Analytics Report — ${snapshot.connectorName}`
      : `گزارش مهندسی و سفارشی تماس‌های Imagicle — ${snapshot.connectorName}`);

  const safeSlug = String(
    cfg.scopeType === 'departments' && selectedDepts.length === 1
      ? `imagicle-dept-${selectedDepts[0]}`
      : cfg.scopeType === 'users' && scopedUsers.length === 1
      ? `imagicle-user-${scopedUsers[0].primaryExtension || scopedUsers[0].displayName}`
      : `imagicle-custom-${snapshot.connectorSlug || 'voip'}`
  )
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'imagicle-custom-report';

  // Scoped leaderboards
  const topCallees = [...scopedUsers]
    .filter((u) => u.inboundCalls > 0)
    .sort((a, b) => b.inboundCalls - a.inboundCalls)
    .slice(0, topN);
  const topInternalCallers = [...scopedUsers]
    .filter((u) => u.internalOutboundCalls > 0)
    .sort((a, b) => b.internalOutboundCalls - a.internalOutboundCalls)
    .slice(0, topN);
  const topExternalCallers = [...scopedUsers]
    .filter((u) => u.externalOutboundCalls > 0)
    .sort((a, b) => b.externalOutboundCalls - a.externalOutboundCalls)
    .slice(0, topN);
  const highestMissed = [...scopedUsers]
    .filter((u) => u.inboundCalls >= minInbound && u.missedInboundCalls > 0)
    .sort((a, b) => b.missedRatePct - a.missedRatePct || b.missedInboundCalls - a.missedInboundCalls)
    .slice(0, topN);

  const sectionHtmlBlocks: string[] = [];

  if (cfg.notes && cfg.notes.trim()) {
    sectionHtmlBlocks.push(`<div class="notes-box">
      <div class="notes-title">${isEn ? 'Engineering Notes & Report Context' : 'توضیحات مهندسی و هدف گزارش'}</div>
      <div class="notes-text">${escapeHtml(cfg.notes.trim()).replace(/\n/g, '<br/>')}</div>
    </div>`);
  }

  if (sections.executiveKpis) {
    const kpiCards: Array<[string, string, string]> = [
      [isEn ? 'Total Calls' : 'تعداد کل تماس‌ها', totalCalls.toLocaleString(), isEn ? `Scoped Users: ${scopedUsersActive.length}` : `کاربران محدوده: ${scopedUsersActive.length}`],
      [isEn ? 'Answer Rate' : 'نرخ پاسخ‌گویی', `${answerRatePct}%`, `${isEn ? 'Answered' : 'پاسخ'}: ${answeredCalls.toLocaleString()}`],
      [isEn ? 'Missed Rate' : 'نرخ بی‌پاسخ', `${missedRatePct}%`, `${isEn ? 'Missed' : 'بی‌پاسخ'}: ${missedCalls.toLocaleString()}`],
      [isEn ? 'Total Talk Time' : 'مجموع زمان مکالمه', formatDuration(totalDurationSec, isEn), `${isEn ? 'Avg' : 'میانگین'}: ${formatDuration(avgDurationSec, isEn)}`],
      [isEn ? 'Internal / External' : 'داخلی / برون‌سازمانی', `${internalCalls.toLocaleString()} / ${(extOutCalls + extInCalls).toLocaleString()}`, `${isEn ? 'Out' : 'خروجی'}: ${extOutCalls} · ${isEn ? 'In' : 'ورودی'}: ${extInCalls}`],
      [isEn ? 'Peak Hour / Max Call' : 'ساعت اوج / بیشینه مکالمه', peakHourText, `${isEn ? 'Max' : 'طولانی‌ترین'}: ${formatDuration(maxDurationSec, isEn)}`],
    ];
    sectionHtmlBlocks.push(`<div class="kpis">
      ${kpiCards
        .map(
          ([lbl, val, sub]) => `<div class="kpi">
            <div class="label">${escapeHtml(lbl)}</div>
            <div class="val">${escapeHtml(val)}</div>
            <div class="sub">${escapeHtml(sub)}</div>
          </div>`
        )
        .join('')}
    </div>`);
  }

  if (sections.callBreakdownChart) {
    sectionHtmlBlocks.push(`<div class="section">
      <h3>${isEn ? 'Traffic Composition & Answer Distribution' : 'تفکیک ترافیک تماس‌ها (داخلی، برون‌سازمانی و پاسخ‌گویی)'}</h3>
      ${buildCallCompositionSvg(
        { internal: internalCalls, extOut: extOutCalls, extIn: extInCalls, missed: missedCalls, answered: answeredCalls },
        isEn,
        isDark
      )}
    </div>`);
  }

  if (sections.hourlyPeakChart) {
    sectionHtmlBlocks.push(`<div class="section">
      <h3>${isEn ? '24-Hour Call Distribution & Peak Hour (Amber = Peak, Red = Missed)' : 'توزیع ۲۴ ساعته تماس‌ها و ساعت اوج (نارنجی: ساعت اوج، قرمز: بی‌پاسخ)'}</h3>
      ${buildHourlyBarSvg(hourlyBuckets, isEn, isDark)}
    </div>`);
  }

  if (sections.weeklyTrendChart) {
    sectionHtmlBlocks.push(`<div class="section">
      <h3>${isEn ? 'Weekly Call Volume Trend (Blue = Total, Red = Missed)' : 'روند هفتگی حجم تماس‌ها (آبی: کل، قرمز: بی‌پاسخ)'}</h3>
      ${buildWeeklyBarSvg(weeklyPoints, isEn, isDark)}
    </div>`);
  }

  if (sections.departmentRanking) {
    sectionHtmlBlocks.push(`<div class="section">
      <h3>${isEn ? `Department Performance Ranking (${scopedDepartments.length})` : `رتبه‌بندی عملکرد واحدهای سازمانی (${scopedDepartments.length} واحد)`}</h3>
      <table>
        <thead>
          <tr>
            <th style="width:36px">#</th>
            <th>${isEn ? 'Department' : 'واحد سازمانی'}</th>
            <th>${isEn ? 'Members' : 'اعضا'}</th>
            <th>${isEn ? 'Total Calls' : 'کل تماس‌ها'}</th>
            <th>${isEn ? 'Internal' : 'داخلی'}</th>
            <th>${isEn ? 'Ext Out / In' : 'خروجی / ورودی بیرون'}</th>
            <th>${isEn ? 'Missed (%)' : 'بی‌پاسخ (٪)'}</th>
            <th>${isEn ? 'Talk Time' : 'مجموع مکالمه'}</th>
            <th>${isEn ? 'Top Member' : 'فعال‌ترین عضو'}</th>
          </tr>
        </thead>
        <tbody>
          ${
            scopedDepartments.length === 0
              ? `<tr><td colspan="9" class="muted center">${isEn ? 'No departments match selected scope.' : 'هیچ واحدی در محدوده انتخابی یافت نشد.'}</td></tr>`
              : scopedDepartments
                  .map(
                    (d, idx) => `<tr>
                      <td class="num">${idx + 1}</td>
                      <td><strong>${escapeHtml(d.department)}</strong></td>
                      <td>${d.userCount}</td>
                      <td><strong>${d.totalCalls.toLocaleString()}</strong></td>
                      <td>${d.internalCalls.toLocaleString()}</td>
                      <td>${d.externalOutboundCalls.toLocaleString()} / ${d.externalInboundCalls.toLocaleString()}</td>
                      <td>${d.missedCalls} (${d.missedRatePct}%)</td>
                      <td>${formatDuration(d.totalDurationSec, isEn)}</td>
                      <td>${escapeHtml(d.topUserName || '—')}</td>
                    </tr>`
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>`);
  }

  if (sections.userLeaderboards) {
    sectionHtmlBlocks.push(`<div class="grid2">
      ${renderUserLeaderboardTable(isEn ? `Most Called Users (Top ${topN})` : `بیشترین تماس ورودی (برترین ${topN} نفر)`, topCallees, 'callee', isEn, topN)}
      ${renderUserLeaderboardTable(isEn ? `Highest Unanswered Ratio (Min ${minInbound} In)` : `بیشترین نرخ بی‌پاسخ (حداقل ${minInbound} ورودی)`, highestMissed, 'missed_ratio', isEn, topN)}
    </div>
    <div class="grid2">
      ${renderUserLeaderboardTable(isEn ? `Top Internal Callers (Top ${topN})` : `بیشترین تماس‌گیرنده داخلی (برترین ${topN} نفر)`, topInternalCallers, 'internal_caller', isEn, topN)}
      ${renderUserLeaderboardTable(isEn ? `Top External Callers (Top ${topN})` : `بیشترین تماس‌گیرنده بیرون سازمان (برترین ${topN} نفر)`, topExternalCallers, 'external_caller', isEn, topN)}
    </div>`);
  }

  if (sections.fullUsersDirectory) {
    const sortedUsers = [...scopedUsersActive].sort((a, b) => b.totalCalls - a.totalCalls);
    sectionHtmlBlocks.push(`<div class="section">
      <h3>${isEn ? `Users & Extensions Directory (${sortedUsers.length})` : `فهرست کامل کاربران و داخلی‌های محدوده (${sortedUsers.length} نفر)`}</h3>
      <table>
        <thead>
          <tr>
            <th style="width:36px">#</th>
            <th>${isEn ? 'User' : 'نام کاربر'}</th>
            <th>${isEn ? 'Ext.' : 'داخلی'}</th>
            <th>${isEn ? 'Department' : 'واحد'}</th>
            <th>${isEn ? 'Total' : 'کل'}</th>
            <th>${isEn ? 'In (Ans/Miss)' : 'ورودی (پاسخ/بی‌پاسخ)'}</th>
            <th>${isEn ? 'Out (Int/Ext)' : 'خروجی (داخلی/بیرون)'}</th>
            <th>${isEn ? 'Missed %' : 'بی‌پاسخ ٪'}</th>
            <th>${isEn ? 'Talk Time' : 'مدت مکالمه'}</th>
          </tr>
        </thead>
        <tbody>
          ${
            sortedUsers.length === 0
              ? `<tr><td colspan="9" class="muted center">${isEn ? 'No users in selected scope.' : 'کاربری در محدوده انتخابی یافت نشد.'}</td></tr>`
              : sortedUsers
                  .map(
                    (u, idx) => `<tr>
                      <td class="num">${idx + 1}</td>
                      <td><strong>${escapeHtml(u.displayName)}</strong></td>
                      <td class="mono">${escapeHtml(u.primaryExtension || '—')}</td>
                      <td>${escapeHtml(u.department || '—')}</td>
                      <td><strong>${u.totalCalls.toLocaleString()}</strong></td>
                      <td>${u.inboundCalls} (${u.answeredInboundCalls}/${u.missedInboundCalls})</td>
                      <td>${u.outboundCalls} (${u.internalOutboundCalls}/${u.externalOutboundCalls})</td>
                      <td>${u.missedRatePct}%</td>
                      <td>${formatDuration(u.totalDurationSec, isEn)}</td>
                    </tr>`
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>`);
  }

  if (sections.topExternalOrContacts) {
    if (cfg.scopeType === 'users' && selectedUserDetails.length > 0) {
      for (const detail of selectedUserDetails) {
        sectionHtmlBlocks.push(`<div class="section">
          <h3>${isEn ? `Top Contacts — ${detail.user.displayName}` : `بیشترین مخاطبین تماس — ${detail.user.displayName}`}</h3>
          <table>
            <thead>
              <tr>
                <th style="width:36px">#</th>
                <th>${isEn ? 'Party / Number' : 'نام / شماره طرف تماس'}</th>
                <th>${isEn ? 'Scope' : 'نوع'}</th>
                <th>${isEn ? 'Total' : 'کل'}</th>
                <th>${isEn ? 'Out / In' : 'خروجی / ورودی'}</th>
                <th>${isEn ? 'Missed' : 'بی‌پاسخ'}</th>
                <th>${isEn ? 'Talk Time' : 'مدت زمان'}</th>
              </tr>
            </thead>
            <tbody>
              ${
                detail.topContacts.length === 0
                  ? `<tr><td colspan="7" class="muted center">${isEn ? 'No contacts recorded.' : 'مخاطبی ثبت نشده است.'}</td></tr>`
                  : detail.topContacts
                      .slice(0, topN)
                      .map(
                        (c, i) => `<tr>
                          <td class="num">${i + 1}</td>
                          <td><strong>${escapeHtml(c.partyName)}</strong> <span class="mono muted">${escapeHtml(c.partyNumber)}</span></td>
                          <td>${c.scope === 'internal' ? (isEn ? 'Internal' : 'داخلی') : (isEn ? 'External' : 'بیرون سازمان')}</td>
                          <td><strong>${c.totalCalls}</strong></td>
                          <td>${c.outboundCalls} / ${c.inboundCalls}</td>
                          <td>${c.missedCalls}</td>
                          <td>${formatDuration(c.totalDurationSec, isEn)}</td>
                        </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>`);
      }
    } else if ((snapshot.topExternalNumbers || []).length > 0) {
      sectionHtmlBlocks.push(`<div class="section">
        <h3>${isEn ? `Top External Numbers (Top ${topN})` : `پرتکرارترین شماره‌های برون‌سازمانی (برترین ${topN})`}</h3>
        <table>
          <thead>
            <tr>
              <th style="width:36px">#</th>
              <th>${isEn ? 'External Number / Label' : 'شماره / عنوان'}</th>
              <th>${isEn ? 'Total' : 'کل تماس'}</th>
              <th>${isEn ? 'Outbound / Inbound' : 'خروجی / ورودی'}</th>
              <th>${isEn ? 'Missed' : 'بی‌پاسخ'}</th>
              <th>${isEn ? 'Talk Time' : 'مجموع مکالمه'}</th>
            </tr>
          </thead>
          <tbody>
            ${snapshot.topExternalNumbers
              .slice(0, topN)
              .map(
                (n, i) => `<tr>
                  <td class="num">${i + 1}</td>
                  <td><strong class="mono">${escapeHtml(n.number)}</strong> ${n.label && n.label !== n.number ? `<span class="muted">(${escapeHtml(n.label)})</span>` : ''}</td>
                  <td><strong>${n.totalCalls.toLocaleString()}</strong></td>
                  <td>${n.outboundCalls} / ${n.inboundCalls}</td>
                  <td>${n.missedCalls}</td>
                  <td>${formatDuration(n.totalDurationSec, isEn)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`);
    }
  }

  if (sections.detailedCallLogs) {
    const shownCalls = allScopedCalls.slice(0, maxRows);
    sectionHtmlBlocks.push(`<div class="section">
      <h3>${
        isEn
          ? `Detailed Call Logs (Showing ${shownCalls.length.toLocaleString()} of ${allScopedCalls.length.toLocaleString()} matched records)`
          : `ریز مکالمات فیلترشده (نمایش ${shownCalls.length.toLocaleString()} از ${allScopedCalls.length.toLocaleString()} رکورد منطبق)`
      }</h3>
      <table>
        <thead>
          <tr>
            <th style="width:36px">#</th>
            <th>${isEn ? 'Date / Time' : 'تاریخ و زمان'}</th>
            <th>${isEn ? 'Caller' : 'تماس‌گیرنده'}</th>
            <th>${isEn ? 'Callee' : 'مقصد'}</th>
            <th>${isEn ? 'Type' : 'نوع تماس'}</th>
            <th>${isEn ? 'Status' : 'وضعیت'}</th>
            <th>${isEn ? 'Duration' : 'مدت'}</th>
          </tr>
        </thead>
        <tbody>
          ${
            shownCalls.length === 0
              ? `<tr><td colspan="7" class="muted center">${isEn ? 'No call records match the selected filters.' : 'هیچ رکورد تماسی با فیلترهای انتخابی مطابقت ندارد.'}</td></tr>`
              : shownCalls
                  .map(
                    (c, i) => `<tr>
                      <td class="num">${i + 1}</td>
                      <td class="mono">${escapeHtml(formatDateTime(c.startedAt, isEn, tz, tzOffset))}</td>
                      <td><strong>${escapeHtml(c.callerName || '—')}</strong> <span class="mono muted">(${escapeHtml(c.callerNumber || '—')})</span>${c.callerDepartment ? `<div class="tiny muted">${escapeHtml(c.callerDepartment)}</div>` : ''}</td>
                      <td><strong>${escapeHtml(c.calleeName || '—')}</strong> <span class="mono muted">(${escapeHtml(c.calleeNumber || '—')})</span>${c.calleeDepartment ? `<div class="tiny muted">${escapeHtml(c.calleeDepartment)}</div>` : ''}</td>
                      <td><span class="tag tag-${c.scope === 'internal' ? 'int' : c.direction === 'inbound' ? 'in' : 'out'}">${escapeHtml(directionLabel(c, isEn))}</span></td>
                      <td><span class="tag tag-${c.status === 'answered' ? 'ok' : 'miss'}">${c.status === 'answered' ? (isEn ? 'Answered' : 'پاسخ') : (isEn ? 'Missed' : 'بی‌پاسخ')}</span></td>
                      <td class="mono">${formatDuration(c.durationSec, isEn)}</td>
                    </tr>`
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>`);
  }

  const palette = isDark
    ? {
        bg: '#0b1220',
        fg: '#e2e8f0',
        muted: '#94a3b8',
        cardBg: '#111c30',
        cardBorder: '#1e293b',
        thBg: '#162338',
        thFg: '#cbd5e1',
        accent: '#38bdf8',
        border: '#1e293b',
        notesBg: '#0f1d33',
      }
    : {
        bg: '#ffffff',
        fg: '#0f172a',
        muted: '#64748b',
        cardBg: '#f8fafc',
        cardBorder: '#cbd5e1',
        thBg: '#f1f5f9',
        thFg: '#334155',
        accent: '#0284c7',
        border: '#e2e8f0',
        notesBg: '#f0f9ff',
      };

  const html = `<!doctype html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(reportTitle)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, Arial, sans-serif;
      color: ${palette.fg};
      background: ${palette.bg};
      margin: 0;
      padding: 24px;
      direction: ${dir};
      text-align: ${align};
      font-size: 12px;
      line-height: 1.55;
    }
    .header {
      border-bottom: 2px solid ${palette.accent};
      padding-bottom: 14px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      flex-wrap: wrap;
    }
    .header h1 { margin: 0 0 6px 0; font-size: 19px; color: ${palette.fg}; }
    .meta { font-size: 11px; color: ${palette.muted}; }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .badge {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 600;
      border: 1px solid ${palette.cardBorder};
      background: ${palette.cardBg};
      color: ${palette.fg};
    }
    .badge-accent {
      border-color: ${palette.accent};
      color: ${palette.accent};
    }
    .notes-box {
      border: 1px solid ${palette.cardBorder};
      border-${isEn ? 'left' : 'right'}: 4px solid ${palette.accent};
      border-radius: 8px;
      padding: 10px 14px;
      background: ${palette.notesBg};
      margin-bottom: 16px;
    }
    .notes-title { font-size: 11px; font-weight: 700; color: ${palette.accent}; margin-bottom: 4px; }
    .notes-text { font-size: 11.5px; color: ${palette.fg}; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi {
      border: 1px solid ${palette.cardBorder};
      border-radius: 10px;
      padding: 11px 13px;
      background: ${palette.cardBg};
    }
    .kpi .label { font-size: 10.5px; color: ${palette.muted}; font-weight: 600; }
    .kpi .val { font-size: 16px; font-weight: 800; color: ${palette.fg}; margin-top: 3px; }
    .kpi .sub { font-size: 10px; color: ${palette.muted}; margin-top: 2px; }
    .section { margin-bottom: 20px; break-inside: avoid; }
    .section h3 {
      margin: 0 0 9px 0;
      font-size: 13px;
      color: ${palette.accent};
      border-bottom: 1px solid ${palette.border};
      padding-bottom: 5px;
    }
    .grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .bars-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px; }
    .bar-track { height: 8px; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid ${palette.border}; padding: 6px 8px; text-align: ${align}; vertical-align: top; }
    th { background: ${palette.thBg}; font-weight: 700; color: ${palette.thFg}; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .muted { color: ${palette.muted}; }
    .tiny { font-size: 10px; }
    .center { text-align: center; }
    .num { text-align: center; width: 34px; font-weight: 700; color: ${palette.muted}; }
    .tag { display: inline-block; padding: 1px 7px; border-radius: 6px; font-size: 10px; font-weight: 700; }
    .tag-ok { background: rgba(16,185,129,0.16); color: #10b981; }
    .tag-miss { background: rgba(244,63,94,0.16); color: #f43f5e; }
    .tag-int { background: rgba(56,189,248,0.16); color: #0284c7; }
    .tag-in { background: rgba(16,185,129,0.16); color: #059669; }
    .tag-out { background: rgba(99,102,241,0.16); color: #4f46e5; }
    .footer-note {
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px solid ${palette.border};
      font-size: 10px;
      color: ${palette.muted};
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    @media print {
      body { padding: 10px; background: #ffffff; color: #0f172a; }
      .grid2, .bars-grid { grid-template-columns: 1fr; }
      .section { break-inside: auto; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(reportTitle)}</h1>
      <div class="meta">
        ${isEn ? 'Connector' : 'کانکتور'}: <strong>${escapeHtml(snapshot.connectorName)}</strong> •
        ${isEn ? 'Window' : 'بازه زمانی'}: ${escapeHtml(formatDateTime(snapshot.fromIso, isEn, tz, tzOffset))} → ${escapeHtml(formatDateTime(snapshot.toIso, isEn, tz, tzOffset))} •
        ${isEn ? 'Timezone' : 'تایم‌زون سرور'}: <strong dir="ltr">${escapeHtml(tzLabel)}</strong> •
        ${isEn ? 'Source' : 'منبع'}: ${escapeHtml(snapshot.apiSourceLabel)}
      </div>
      <div class="badges">
        <span class="badge badge-accent">${escapeHtml(scopeLabel)}</span>
        ${filterBadges.map((b) => `<span class="badge">${escapeHtml(b)}</span>`).join('')}
      </div>
    </div>
    <div class="meta">
      ${isEn ? 'Generated by' : 'تهیه‌کننده'}: <strong>${escapeHtml(input.generatedBy)}</strong> (${escapeHtml(input.generatedByRole)})<br/>
      ${escapeHtml(formatDateTime(new Date().toISOString(), isEn, tz, tzOffset))}
    </div>
  </div>
  ${sectionHtmlBlocks.join('\n')}
  <div class="footer-note">
    <span>${isEn ? 'Imagicle Engineering Analytics Report — Authentic Live CDR Data' : 'گزارش مهندسی تحلیل تماس‌های Imagicle — مبتنی بر داده‌های واقعی CDR'}</span>
    <span>${escapeHtml(snapshot.connectorBaseUrl || snapshot.connectorName)}</span>
  </div>
</body>
</html>`;

  return {
    html,
    filenameBase: `${safeSlug}-${formatImagicleDateKeyInTimeZone(Date.now(), tz, tzOffset) || new Date().toISOString().slice(0, 10)}`,
  };
}

interface ComputedOrgHighlights {
  worstUnanswered: ImagicleUserSummary | null;
  bestResponder: ImagicleUserSummary | null;
  mostTalkTime: ImagicleUserSummary | null;
  mostOutboundCalls: ImagicleUserSummary | null;
  mostTotalCalls: ImagicleUserSummary | null;
  minInboundThreshold: number;
  orgInboundTotal: number;
  orgInboundAnswered: number;
  orgInboundMissed: number;
  orgAnswerRatePct: number;
  orgMissedRatePct: number;
}

function getUserOutboundTotal(u: ImagicleUserSummary): number {
  return Math.max(u.outboundCalls || 0, (u.internalOutboundCalls || 0) + (u.externalOutboundCalls || 0));
}

function getUserInboundTotal(u: ImagicleUserSummary): number {
  return Math.max(u.inboundCalls || 0, (u.answeredInboundCalls || 0) + (u.missedInboundCalls || 0));
}

function computeOrgUserHighlights(users: ImagicleUserSummary[]): ComputedOrgHighlights {
  const list = Array.isArray(users) ? users : [];
  const with3In = list.filter((u) => getUserInboundTotal(u) >= 3);
  const with1In = list.filter((u) => getUserInboundTotal(u) >= 1);
  const inboundPool = with3In.length >= 2 ? with3In : with1In;
  const minInboundThreshold = with3In.length >= 2 ? 3 : 1;

  const getMissedPct = (u: ImagicleUserSummary) => {
    const inTot = getUserInboundTotal(u);
    if (inTot <= 0) return 0;
    return Math.round(((u.missedInboundCalls || 0) / inTot) * 1000) / 10;
  };
  const getAnswerPct = (u: ImagicleUserSummary) => {
    const inTot = getUserInboundTotal(u);
    if (inTot <= 0) return 0;
    return Math.round(((u.answeredInboundCalls || 0) / inTot) * 1000) / 10;
  };

  const worstUnanswered =
    [...inboundPool]
      .filter((u) => (u.missedInboundCalls || 0) > 0)
      .sort(
        (a, b) =>
          getMissedPct(b) - getMissedPct(a) ||
          (b.missedInboundCalls || 0) - (a.missedInboundCalls || 0) ||
          getUserInboundTotal(b) - getUserInboundTotal(a)
      )[0] ||
    [...inboundPool].sort(
      (a, b) => getMissedPct(b) - getMissedPct(a) || (b.missedInboundCalls || 0) - (a.missedInboundCalls || 0)
    )[0] ||
    null;

  const bestResponder =
    [...inboundPool]
      .filter((u) => (u.answeredInboundCalls || 0) > 0)
      .sort(
        (a, b) =>
          getAnswerPct(b) - getAnswerPct(a) ||
          (b.answeredInboundCalls || 0) - (a.answeredInboundCalls || 0) ||
          (b.totalDurationSec || 0) - (a.totalDurationSec || 0)
      )[0] ||
    inboundPool[0] ||
    null;

  const mostTalkTime =
    [...list]
      .filter((u) => (u.totalDurationSec || 0) > 0)
      .sort((a, b) => (b.totalDurationSec || 0) - (a.totalDurationSec || 0) || (b.totalCalls || 0) - (a.totalCalls || 0))[0] ||
    null;

  const mostOutboundCalls =
    [...list]
      .filter((u) => getUserOutboundTotal(u) > 0)
      .sort(
        (a, b) =>
          getUserOutboundTotal(b) - getUserOutboundTotal(a) || (b.totalCalls || 0) - (a.totalCalls || 0)
      )[0] || null;

  const mostTotalCalls =
    [...list]
      .filter((u) => (u.totalCalls || 0) > 0)
      .sort((a, b) => (b.totalCalls || 0) - (a.totalCalls || 0))[0] || null;

  const orgInboundTotal = list.reduce((acc, u) => acc + getUserInboundTotal(u), 0);
  const orgInboundAnswered = list.reduce((acc, u) => acc + (u.answeredInboundCalls || 0), 0);
  const orgInboundMissed = list.reduce((acc, u) => acc + (u.missedInboundCalls || 0), 0);
  const orgAnswerRatePct =
    orgInboundTotal > 0 ? Math.round((orgInboundAnswered / orgInboundTotal) * 1000) / 10 : 0;
  const orgMissedRatePct =
    orgInboundTotal > 0 ? Math.round((orgInboundMissed / orgInboundTotal) * 1000) / 10 : 0;

  return {
    worstUnanswered,
    bestResponder,
    mostTalkTime,
    mostOutboundCalls,
    mostTotalCalls,
    minInboundThreshold,
    orgInboundTotal,
    orgInboundAnswered,
    orgInboundMissed,
    orgAnswerRatePct,
    orgMissedRatePct,
  };
}

function renderOrgHighlightsHtml(
  highlights: ComputedOrgHighlights,
  isEn: boolean,
  focusUserKey?: string | null
): string {
  const isSame = (u: ImagicleUserSummary | null) =>
    Boolean(u && focusUserKey && u.key && u.key.toLowerCase() === focusUserKey.toLowerCase());

  const worst = highlights.worstUnanswered;
  const best = highlights.bestResponder;
  const talk = highlights.mostTalkTime;
  const out = highlights.mostOutboundCalls;

  const worstIn = worst ? getUserInboundTotal(worst) : 0;
  const worstMiss = worst ? worst.missedInboundCalls || 0 : 0;
  const worstPct = worstIn > 0 ? Math.round((worstMiss / worstIn) * 1000) / 10 : 0;

  const bestIn = best ? getUserInboundTotal(best) : 0;
  const bestAns = best ? best.answeredInboundCalls || 0 : 0;
  const bestPct = bestIn > 0 ? Math.round((bestAns / bestIn) * 1000) / 10 : 0;

  const outTotal = out ? getUserOutboundTotal(out) : 0;

  const cards = [
    {
      tone: 'rose',
      badge: isEn ? 'Worst Unanswered Rate' : 'بدترین عملکرد عدم پاسخ‌گویی',
      user: worst,
      primary: worst ? `${worstPct}% ${isEn ? 'Missed' : 'بی‌پاسخ'}` : '—',
      detail: worst
        ? isEn
          ? `Inbound: ${worstIn.toLocaleString()} / Missed: ${worstMiss.toLocaleString()}`
          : `ورودی: ${worstIn.toLocaleString()} / بی‌پاسخ: ${worstMiss.toLocaleString()}`
        : isEn
          ? 'No missed inbound calls'
          : 'تماس ورودی بی‌پاسخ ثبت نشده',
      isCurrent: isSame(worst),
    },
    {
      tone: 'emerald',
      badge: isEn ? 'Best Responder' : 'بهترین نفر از نظر پاسخ‌گویی',
      user: best,
      primary: best ? `${bestPct}% ${isEn ? 'Answered' : 'پاسخ‌گویی'}` : '—',
      detail: best
        ? isEn
          ? `Inbound: ${bestIn.toLocaleString()} / Answered: ${bestAns.toLocaleString()}`
          : `ورودی: ${bestIn.toLocaleString()} / پاسخ‌داده‌شده: ${bestAns.toLocaleString()}`
        : '—',
      isCurrent: isSame(best),
    },
    {
      tone: 'violet',
      badge: isEn ? 'Most Talk Time' : 'بیشترین زمان مکالمه',
      user: talk,
      primary: talk ? formatDuration(talk.totalDurationSec, isEn) : '—',
      detail: talk
        ? isEn
          ? `${talk.totalCalls.toLocaleString()} calls · Avg ${formatDuration(talk.avgDurationSec, isEn)}`
          : `${talk.totalCalls.toLocaleString()} تماس · میانگین ${formatDuration(talk.avgDurationSec, isEn)}`
        : '—',
      isCurrent: isSame(talk),
    },
    {
      tone: 'indigo',
      badge: isEn ? 'Most Calls Placed (Outbound)' : 'بیشترین تماس گرفته‌شده (خروجی)',
      user: out,
      primary: out ? `${outTotal.toLocaleString()} ${isEn ? 'Outbound' : 'تماس خروجی'}` : '—',
      detail: out
        ? isEn
          ? `Internal: ${out.internalOutboundCalls.toLocaleString()} · External: ${out.externalOutboundCalls.toLocaleString()}`
          : `داخلی: ${out.internalOutboundCalls.toLocaleString()} · بیرون: ${out.externalOutboundCalls.toLocaleString()}`
        : '—',
      isCurrent: isSame(out),
    },
  ];

  return `<div class="section">
    <h3>${
      isEn
        ? `Organization Performance Leaders & Benchmarks (Min ${highlights.minInboundThreshold} Inbound for Answer/Missed Ranking)`
        : `برترین و بدترین عملکرد کاربران در سازمان (حداقل ${highlights.minInboundThreshold} تماس ورودی برای رتبه‌بندی پاسخ‌گویی)`
    }</h3>
    <div class="highlights-grid">
      ${cards
        .map(
          (c) => `<div class="hl-card hl-${c.tone}">
            <div class="hl-head">
              <span class="hl-badge">${escapeHtml(c.badge)}</span>
              ${
                c.isCurrent
                  ? `<span class="hl-self">${isEn ? 'This User' : 'همین کاربر'}</span>`
                  : ''
              }
            </div>
            <div class="hl-name">${escapeHtml(c.user?.displayName || '—')}</div>
            <div class="hl-meta">
              ${
                c.user
                  ? `${isEn ? 'Ext' : 'داخلی'}: <strong class="mono">${escapeHtml(c.user.primaryExtension || '—')}</strong> · ${escapeHtml(c.user.department || '—')}`
                  : '—'
              }
            </div>
            <div class="hl-primary">${escapeHtml(c.primary)}</div>
            <div class="hl-detail">${escapeHtml(c.detail)}</div>
          </div>`
        )
        .join('')}
    </div>
  </div>`;
}

function buildUserDonutAndBreakdownHtml(
  m: {
    inboundTotal: number;
    inboundAnswered: number;
    inboundMissed: number;
    inboundAnswerRatePct: number;
    inboundMissedRatePct: number;
    outboundTotal: number;
    outboundAnswered: number;
    outboundMissed: number;
    outboundAnswerRatePct: number;
    outboundMissedRatePct: number;
    internalOutbound: number;
    externalOutbound: number;
    internalOutboundSharePct: number;
    externalOutboundSharePct: number;
    totalCalls: number;
  },
  highlights: ComputedOrgHighlights,
  isEn: boolean
): string {
  const segments = [
    {
      label: isEn ? 'Inbound Answered' : 'ورودی پاسخ‌داده‌شده',
      val: m.inboundAnswered,
      color: '#10b981',
    },
    {
      label: isEn ? 'Inbound Missed (To User)' : 'ورودی بی‌پاسخ (به کاربر)',
      val: m.inboundMissed,
      color: '#ec4899',
    },
    {
      label: isEn ? 'Outbound Answered' : 'خروجی پاسخ‌داده‌شده',
      val: m.outboundAnswered,
      color: '#6366f1',
    },
    {
      label: isEn ? 'Outbound Missed (By User)' : 'خروجی بی‌پاسخ (توسط کاربر)',
      val: m.outboundMissed,
      color: '#f59e0b',
    },
  ];
  const segSum = Math.max(1, segments.reduce((acc, s) => acc + s.val, 0));
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const circles = segments
    .filter((s) => s.val > 0)
    .map((s) => {
      const len = (s.val / segSum) * circumference;
      const el = `<circle cx="76" cy="76" r="${radius}" fill="none" stroke="${s.color}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(circumference - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 76 76)" />`;
      offset += len;
      return el;
    })
    .join('');

  const donutSvg = `<div class="donut-wrap">
    <svg viewBox="0 0 152 152" width="146" height="146" style="flex-shrink:0">
      <circle cx="76" cy="76" r="${radius}" fill="none" stroke="#e2e8f0" stroke-width="18" />
      ${circles}
      <text x="76" y="72" text-anchor="middle" font-size="18" font-weight="800" fill="#0f172a">${m.totalCalls.toLocaleString()}</text>
      <text x="76" y="88" text-anchor="middle" font-size="9" fill="#64748b">${isEn ? 'Total Calls' : 'کل تماس‌ها'}</text>
    </svg>
    <div class="donut-legend">
      ${segments
        .map((s) => {
          const pct = Math.round((s.val / segSum) * 1000) / 10;
          return `<div class="dl-row">
            <span class="dl-label"><i style="background:${s.color}"></i>${escapeHtml(s.label)}</span>
            <strong class="mono">${s.val.toLocaleString()} (${pct}%)</strong>
          </div>`;
        })
        .join('')}
    </div>
  </div>`;

  const meters = `
    <div class="meter-stack">
      <div class="meter-box">
        <div class="meter-head">
          <span>${isEn ? 'Inbound Calls (To User) — Answered vs Missed' : 'تماس‌های ورودی به کاربر — پاسخ‌داده‌شده در برابر بی‌پاسخ'}</span>
          <strong class="mono">${m.inboundTotal.toLocaleString()} ${isEn ? 'In' : 'ورودی'} / ${m.inboundAnswered.toLocaleString()} ${isEn ? 'Ans' : 'پاسخ'} / ${m.inboundMissed.toLocaleString()} ${isEn ? 'Miss' : 'بی‌پاسخ'}</strong>
        </div>
        <div class="stacked-bar">
          <div style="width:${m.inboundAnswerRatePct}%;background:#10b981"></div>
          <div style="width:${m.inboundMissedRatePct}%;background:#ec4899"></div>
        </div>
        <div class="meter-foot">
          <span style="color:#059669">${isEn ? 'Answered' : 'پاسخ‌داده‌شده'}: <strong>${m.inboundAnswerRatePct}%</strong></span>
          <span style="color:#be185d">${isEn ? 'Unanswered (To User)' : 'بی‌پاسخِ تماس به کاربر'}: <strong>${m.inboundMissedRatePct}%</strong></span>
        </div>
      </div>

      <div class="meter-box">
        <div class="meter-head">
          <span>${isEn ? 'Outbound Calls (Placed By User) — Answered vs Missed' : 'تماس‌های خروجی توسط کاربر — پاسخ‌داده‌شده در برابر بی‌پاسخ'}</span>
          <strong class="mono">${m.outboundTotal.toLocaleString()} ${isEn ? 'Out' : 'خروجی'} / ${m.outboundAnswered.toLocaleString()} ${isEn ? 'Ans' : 'پاسخ'} / ${m.outboundMissed.toLocaleString()} ${isEn ? 'Miss' : 'بی‌پاسخ'}</strong>
        </div>
        <div class="stacked-bar">
          <div style="width:${m.outboundAnswerRatePct}%;background:#6366f1"></div>
          <div style="width:${m.outboundMissedRatePct}%;background:#f59e0b"></div>
        </div>
        <div class="meter-foot">
          <span style="color:#4338ca">${isEn ? 'Callee Answered' : 'پاسخ مخاطب'}: <strong>${m.outboundAnswerRatePct}%</strong></span>
          <span style="color:#b45309">${isEn ? 'Unanswered (By User)' : 'بی‌پاسخِ تماس کاربر'}: <strong>${m.outboundMissedRatePct}%</strong></span>
        </div>
      </div>

      <div class="meter-box">
        <div class="meter-head">
          <span>${isEn ? 'Outbound Scope — Internal vs External' : 'تفکیک تماس‌های خروجی — داخلی در برابر بیرون سازمان'}</span>
          <strong class="mono">${m.outboundTotal.toLocaleString()} ${isEn ? 'Out' : 'خروجی'} / ${m.internalOutbound.toLocaleString()} ${isEn ? 'Int' : 'داخلی'} / ${m.externalOutbound.toLocaleString()} ${isEn ? 'Ext' : 'بیرون'}</strong>
        </div>
        <div class="stacked-bar">
          <div style="width:${m.internalOutboundSharePct}%;background:#0ea5e9"></div>
          <div style="width:${m.externalOutboundSharePct}%;background:#8b5cf6"></div>
        </div>
        <div class="meter-foot">
          <span style="color:#0369a1">${isEn ? 'Internal' : 'داخلی'}: <strong>${m.internalOutboundSharePct}%</strong></span>
          <span style="color:#6d28d9">${isEn ? 'External' : 'بیرون سازمان'}: <strong>${m.externalOutboundSharePct}%</strong></span>
        </div>
      </div>

      <div class="meter-box">
        <div class="meter-head">
          <span>${isEn ? 'User Answer Rate vs Organization Average' : 'مقایسه نرخ پاسخ‌گویی کاربر با میانگین سازمان'}</span>
          <strong class="mono">${m.inboundAnswerRatePct}% ${isEn ? 'vs' : 'در برابر'} ${highlights.orgAnswerRatePct}%</strong>
        </div>
        <div class="meter-foot">
          <span>${isEn ? 'User Missed Rate' : 'بی‌پاسخ ورودی کاربر'}: <strong style="color:#be185d">${m.inboundMissedRatePct}%</strong></span>
          <span>${isEn ? 'Org Avg Missed Rate' : 'میانگین بی‌پاسخ سازمان'}: <strong style="color:#475569">${highlights.orgMissedRatePct}%</strong></span>
        </div>
      </div>
    </div>
  `;

  return `<div class="grid2-asym">${donutSvg}${meters}</div>`;
}

function buildTopContactsBarSvg(
  contacts: Array<{
    partyName: string;
    partyNumber: string;
    scope: string;
    totalCalls: number;
    outboundCalls: number;
    inboundCalls: number;
    missedCalls: number;
  }>,
  isEn: boolean
): string {
  const top = (contacts || []).slice(0, 8);
  if (top.length === 0) return '';
  const maxVal = Math.max(1, ...top.map((c) => c.totalCalls));
  return `<div class="hbars">
    ${top
      .map((c) => {
        const outW = Math.round((c.outboundCalls / maxVal) * 100);
        const inW = Math.round((c.inboundCalls / maxVal) * 100);
        return `<div class="hbar-row">
          <div class="hbar-label">
            <strong>${escapeHtml(c.partyName || c.partyNumber)}</strong>
            <span class="mono muted">${escapeHtml(c.partyNumber)}</span>
          </div>
          <div class="hbar-track">
            <div class="hbar-seg" style="width:${outW}%;background:#6366f1" title="Outbound"></div>
            <div class="hbar-seg" style="width:${inW}%;background:#10b981" title="Inbound"></div>
          </div>
          <div class="hbar-val mono">
            <strong>${c.totalCalls}</strong>
            <span class="muted">(${isEn ? 'Out' : 'خ'}:${c.outboundCalls} / ${isEn ? 'In' : 'و'}:${c.inboundCalls}${c.missedCalls > 0 ? ` · ${isEn ? 'Miss' : 'ب'}:${c.missedCalls}` : ''})</span>
          </div>
        </div>`;
      })
      .join('')}
  </div>`;
}

function buildUserVsOrgLeadersSvg(
  user: ImagicleUserSummary,
  m: {
    inboundAnswerRatePct: number;
    inboundMissedRatePct: number;
    outboundTotal: number;
  },
  highlights: ComputedOrgHighlights,
  isEn: boolean
): string {
  const bestAnsPct =
    highlights.bestResponder && getUserInboundTotal(highlights.bestResponder) > 0
      ? Math.round(
          ((highlights.bestResponder.answeredInboundCalls || 0) /
            getUserInboundTotal(highlights.bestResponder)) *
            1000
        ) / 10
      : 100;
  const maxTalkSec = Math.max(1, highlights.mostTalkTime?.totalDurationSec || 1, user.totalDurationSec || 0);
  const maxOut = Math.max(
    1,
    highlights.mostOutboundCalls ? getUserOutboundTotal(highlights.mostOutboundCalls) : 1,
    m.outboundTotal
  );

  const talkPct = Math.round(((user.totalDurationSec || 0) / maxTalkSec) * 1000) / 10;
  const outPct = Math.round((m.outboundTotal / maxOut) * 1000) / 10;

  return `<div class="compare-grid">
    <div class="cmp-item">
      <div class="cmp-head">
        <span>${isEn ? 'Inbound Answer Rate (User vs Best Responder)' : 'نرخ پاسخ‌گویی ورودی (این کاربر در برابر بهترین نفر)'}</span>
        <strong class="mono">${m.inboundAnswerRatePct}% / ${bestAnsPct}%</strong>
      </div>
      <div class="cmp-bar"><div style="width:${Math.min(100, m.inboundAnswerRatePct)}%;background:#10b981"></div></div>
      <div class="cmp-sub">${isEn ? 'Best' : 'بهترین نفر'}: <strong>${escapeHtml(highlights.bestResponder?.displayName || '—')}</strong> (${bestAnsPct}%)</div>
    </div>
    <div class="cmp-item">
      <div class="cmp-head">
        <span>${isEn ? 'Talk Time vs Organization #1 Talker' : 'زمان مکالمه در برابر نفر اول مکالمه سازمان'}</span>
        <strong class="mono">${formatDuration(user.totalDurationSec, isEn)} / ${formatDuration(highlights.mostTalkTime?.totalDurationSec || 0, isEn)}</strong>
      </div>
      <div class="cmp-bar"><div style="width:${Math.min(100, talkPct)}%;background:#8b5cf6"></div></div>
      <div class="cmp-sub">${isEn ? 'Most Talk Time' : 'بیشترین مکالمه'}: <strong>${escapeHtml(highlights.mostTalkTime?.displayName || '—')}</strong> (${talkPct}%)</div>
    </div>
    <div class="cmp-item">
      <div class="cmp-head">
        <span>${isEn ? 'Outbound Calls Placed vs Organization #1 Caller' : 'تماس‌های گرفته‌شده در برابر نفر اول تماس خروجی'}</span>
        <strong class="mono">${m.outboundTotal.toLocaleString()} / ${(highlights.mostOutboundCalls ? getUserOutboundTotal(highlights.mostOutboundCalls) : 0).toLocaleString()}</strong>
      </div>
      <div class="cmp-bar"><div style="width:${Math.min(100, outPct)}%;background:#6366f1"></div></div>
      <div class="cmp-sub">${isEn ? 'Most Outbound Calls' : 'بیشترین تماس گرفته‌شده'}: <strong>${escapeHtml(highlights.mostOutboundCalls?.displayName || '—')}</strong> (${outPct}%)</div>
    </div>
  </div>`;
}

export function buildImagicleReportDocument(input: GenerateImagicleReportInput): {
  html: string;
  filenameBase: string;
} {
  if (input.customConfig) {
    return buildCustomImagicleReportDocument(input, input.customConfig);
  }

  const isEn = input.language === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const align = isEn ? 'left' : 'right';
  const { snapshot, userDetail } = input;
  const fallbackTz = getPanelServerTimeZoneInfo();
  const tz = snapshot.serverTimeZone ?? userDetail?.serverTimeZone ?? fallbackTz.timeZone;
  const tzOffset = snapshot.serverUtcOffsetMinutes ?? userDetail?.serverUtcOffsetMinutes ?? fallbackTz.utcOffsetMinutes;
  const tzLabel = snapshot.serverTimeZoneLabel || userDetail?.serverTimeZoneLabel || fallbackTz.label;
  const s = snapshot.summary;
  const safeSlug = String(
    userDetail ? `imagicle-user-${userDetail.user.primaryExtension || userDetail.user.displayName}` : `imagicle-org-${snapshot.connectorSlug || 'voip'}`
  )
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .toLowerCase();

  const title = userDetail
    ? isEn
      ? `Imagicle VoIP User Comprehensive Report — ${userDetail.user.displayName}`
      : `گزارش جامع و تحلیلی تماس‌های کاربر Imagicle — ${userDetail.user.displayName}`
    : isEn
    ? `Imagicle UCX Suite Organization Call Report — ${snapshot.connectorName}`
    : `گزارش تحلیلی تماس‌های سازمانی Imagicle — ${snapshot.connectorName}`;

  const orgHighlights = computeOrgUserHighlights(snapshot.users || []);

  // Build focused user analytics when userDetail is present
  let kpiCardsHtml = '';
  let mainBody = '';

  if (userDetail) {
    const u = userDetail.user;
    const userIds = new Set(
      [u.key, u.username, u.primaryExtension, ...(u.extensions || []), u.displayName]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase())
    );
    const classifyUserCall = (c: ImagicleCallRecord) => {
      const isFromUser =
        userIds.has((c.callerNumber || '').trim().toLowerCase()) ||
        userIds.has((c.callerName || '').trim().toLowerCase());
      const isToUser =
        userIds.has((c.calleeNumber || '').trim().toLowerCase()) ||
        userIds.has((c.calleeName || '').trim().toLowerCase());
      const isIncomingToUser = (isToUser && !isFromUser) || (!isFromUser && c.direction === 'inbound');
      const isOutgoingFromUser = (isFromUser && !isToUser) || (!isToUser && c.direction === 'outbound');
      return { isIncomingToUser, isOutgoingFromUser };
    };

    const inboundAnswered = u.answeredInboundCalls || 0;
    const inboundMissed = u.missedInboundCalls || 0;
    const inboundTotal = Math.max(u.inboundCalls || 0, inboundAnswered + inboundMissed);
    const inboundAnswerRatePct =
      inboundTotal > 0 ? Math.round((inboundAnswered / inboundTotal) * 1000) / 10 : 0;
    const inboundMissedRatePct =
      inboundTotal > 0 ? Math.round((inboundMissed / inboundTotal) * 1000) / 10 : 0;

    const internalOutbound = u.internalOutboundCalls || 0;
    const externalOutbound = u.externalOutboundCalls || 0;
    let outboundTotal = Math.max(u.outboundCalls || 0, internalOutbound + externalOutbound);
    let outboundMissed = typeof u.missedOutboundCalls === 'number' ? u.missedOutboundCalls : -1;
    let outboundAnswered = typeof u.answeredOutboundCalls === 'number' ? u.answeredOutboundCalls : -1;

    if (outboundMissed < 0 || outboundAnswered < 0) {
      let calcOutTot = 0;
      let calcOutAns = 0;
      let calcOutMiss = 0;
      for (const c of userDetail.calls || []) {
        const { isIncomingToUser, isOutgoingFromUser } = classifyUserCall(c);
        if (isOutgoingFromUser || !isIncomingToUser) {
          calcOutTot += 1;
          if (c.status === 'answered') calcOutAns += 1;
          else calcOutMiss += 1;
        }
      }
      if (outboundTotal === 0) outboundTotal = calcOutTot;
      if (outboundMissed < 0) outboundMissed = calcOutMiss;
      if (outboundAnswered < 0) outboundAnswered = Math.max(0, outboundTotal - outboundMissed);
    }
    if (outboundTotal < outboundAnswered + outboundMissed) {
      outboundTotal = outboundAnswered + outboundMissed;
    }

    const outboundMissedRatePct =
      typeof u.outboundMissedRatePct === 'number'
        ? u.outboundMissedRatePct
        : outboundTotal > 0
          ? Math.round((outboundMissed / outboundTotal) * 1000) / 10
          : 0;
    const outboundAnswerRatePct =
      outboundTotal > 0 ? Math.round((outboundAnswered / outboundTotal) * 1000) / 10 : 0;
    const internalOutboundSharePct =
      outboundTotal > 0 ? Math.round((internalOutbound / outboundTotal) * 1000) / 10 : 0;
    const externalOutboundSharePct =
      outboundTotal > 0 ? Math.round((externalOutbound / outboundTotal) * 1000) / 10 : 0;

    const userMetrics = {
      inboundTotal,
      inboundAnswered,
      inboundMissed,
      inboundAnswerRatePct,
      inboundMissedRatePct,
      outboundTotal,
      outboundAnswered,
      outboundMissed,
      outboundAnswerRatePct,
      outboundMissedRatePct,
      internalOutbound,
      externalOutbound,
      internalOutboundSharePct,
      externalOutboundSharePct,
      totalCalls: u.totalCalls || inboundTotal + outboundTotal,
    };

    // Ensure weekly trend has inbound/outbound missed rates for dual-line SVG overlay
    const hasServerWeeklyRates = (userDetail.weeklyTrend || []).some(
      (w) => typeof w.inboundMissedRatePct === 'number' || typeof w.outboundMissedRatePct === 'number'
    );
    const fbWeekMap = new Map<string, { inTot: number; inMiss: number; outTot: number; outMiss: number }>();
    if (!hasServerWeeklyRates) {
      for (const w of userDetail.weeklyTrend || []) {
        fbWeekMap.set(w.weekKey, { inTot: 0, inMiss: 0, outTot: 0, outMiss: 0 });
      }
      for (const c of userDetail.calls || []) {
        const dKey = (c.startedAt || '').slice(0, 10);
        const matchW = (userDetail.weeklyTrend || []).find((w) => dKey >= w.startDate && dKey <= w.endDate);
        if (!matchW) continue;
        const acc = fbWeekMap.get(matchW.weekKey);
        if (!acc) continue;
        const { isIncomingToUser, isOutgoingFromUser } = classifyUserCall(c);
        if (isIncomingToUser) {
          acc.inTot += 1;
          if (c.status !== 'answered') acc.inMiss += 1;
        }
        if (isOutgoingFromUser || !isIncomingToUser) {
          acc.outTot += 1;
          if (c.status !== 'answered') acc.outMiss += 1;
        }
      }
    }
    const weeklyWithRates = (userDetail.weeklyTrend || []).map((w) => {
      const fb = fbWeekMap.get(w.weekKey);
      return {
        ...w,
        inboundMissedRatePct:
          typeof w.inboundMissedRatePct === 'number'
            ? w.inboundMissedRatePct
            : fb && fb.inTot > 0
              ? Math.round((fb.inMiss / fb.inTot) * 1000) / 10
              : 0,
        outboundMissedRatePct:
          typeof w.outboundMissedRatePct === 'number'
            ? w.outboundMissedRatePct
            : fb && fb.outTot > 0
              ? Math.round((fb.outMiss / fb.outTot) * 1000) / 10
              : 0,
      };
    });

    const userHourlyBuckets =
      userDetail.hourlyDistribution && userDetail.hourlyDistribution.some((b) => b.totalCalls > 0)
        ? userDetail.hourlyDistribution
        : buildHourlyFromCalls(userDetail.calls || [], tz, tzOffset);

    kpiCardsHtml = `<div class="user-banner">
      <div>
        <div class="ub-name">${escapeHtml(u.displayName)}</div>
        <div class="ub-sub">
          ${isEn ? 'Department' : 'واحد سازمانی'}: <strong>${escapeHtml(u.department || '—')}</strong> •
          ${isEn ? 'Primary Extension' : 'داخلی اصلی'}: <strong class="mono">${escapeHtml(u.primaryExtension || '—')}</strong>
          ${u.extensions && u.extensions.length > 1 ? ` • ${isEn ? 'All Ext' : 'سایر داخلی‌ها'}: <span class="mono">${escapeHtml(u.extensions.join(', '))}</span>` : ''}
        </div>
      </div>
      <div class="ub-pills">
        <span class="pill pill-emerald">${isEn ? 'Answer Rate' : 'نرخ پاسخ‌گویی'}: <strong>${inboundAnswerRatePct}%</strong></span>
        <span class="pill pill-pink">${isEn ? 'In-Missed' : 'بی‌پاسخ ورودی'}: <strong>${inboundMissedRatePct}%</strong></span>
        <span class="pill pill-amber">${isEn ? 'Out-Missed' : 'بی‌پاسخ خروجی'}: <strong>${outboundMissedRatePct}%</strong></span>
      </div>
    </div>
    <div class="kpis kpis-4">
      <div class="kpi">
        <div class="label">${isEn ? 'Total Calls' : 'کل تماس‌ها'}</div>
        <div class="val">${userMetrics.totalCalls.toLocaleString()}</div>
        <div class="sub">${isEn ? `Inbound: ${inboundTotal.toLocaleString()} · Outbound: ${outboundTotal.toLocaleString()}` : `ورودی: ${inboundTotal.toLocaleString()} · خروجی: ${outboundTotal.toLocaleString()}`}</div>
      </div>
      <div class="kpi">
        <div class="label">${isEn ? 'Inbound / Answered Inbound' : 'ورودی / ورودی پاسخ‌داده‌شده'}</div>
        <div class="val ratio-val"><span class="muted">${inboundTotal.toLocaleString()}</span><span class="sep">/</span><span class="c-emerald">${inboundAnswered.toLocaleString()}</span></div>
        <div class="sub">${isEn ? `${inboundAnswerRatePct}% answered of ${inboundTotal.toLocaleString()} inbound` : `${inboundAnswerRatePct}% پاسخ از ${inboundTotal.toLocaleString()} تماس ورودی`}</div>
      </div>
      <div class="kpi">
        <div class="label">${isEn ? 'Inbound / Missed Inbound' : 'ورودی / ورودی بی‌پاسخ'}</div>
        <div class="val ratio-val"><span class="muted">${inboundTotal.toLocaleString()}</span><span class="sep">/</span><span class="c-rose">${inboundMissed.toLocaleString()}</span></div>
        <div class="sub">${isEn ? `${inboundMissedRatePct}% missed of ${inboundTotal.toLocaleString()} inbound` : `${inboundMissedRatePct}% بی‌پاسخ از ${inboundTotal.toLocaleString()} تماس ورودی`}</div>
      </div>
      <div class="kpi">
        <div class="label">${isEn ? 'Outbound / Internal Outbound' : 'خروجی / خروجی داخلی'}</div>
        <div class="val ratio-val"><span class="muted">${outboundTotal.toLocaleString()}</span><span class="sep">/</span><span class="c-indigo">${internalOutbound.toLocaleString()}</span></div>
        <div class="sub">${isEn ? `${internalOutboundSharePct}% of ${outboundTotal.toLocaleString()} outbound` : `${internalOutboundSharePct}% از ${outboundTotal.toLocaleString()} تماس خروجی`}</div>
      </div>
      <div class="kpi">
        <div class="label">${isEn ? 'Outbound / External Outbound' : 'خروجی / خروجی بیرون'}</div>
        <div class="val ratio-val"><span class="muted">${outboundTotal.toLocaleString()}</span><span class="sep">/</span><span class="c-violet">${externalOutbound.toLocaleString()}</span></div>
        <div class="sub">${isEn ? `${externalOutboundSharePct}% of ${outboundTotal.toLocaleString()} outbound` : `${externalOutboundSharePct}% از ${outboundTotal.toLocaleString()} تماس خروجی`}</div>
      </div>
      <div class="kpi">
        <div class="label">${isEn ? 'Total Talk Time' : 'مجموع زمان مکالمه'}</div>
        <div class="val">${escapeHtml(formatDuration(u.totalDurationSec, isEn))}</div>
        <div class="sub">${isEn ? `Avg: ${formatDuration(u.avgDurationSec, isEn)} · Max: ${formatDuration(u.maxDurationSec, isEn)}` : `میانگین: ${formatDuration(u.avgDurationSec, isEn)} · بیشینه: ${formatDuration(u.maxDurationSec, isEn)}`}</div>
      </div>
      <div class="kpi kpi-pink">
        <div class="label c-pink">${isEn ? 'Inbound Missed Rate (Calls To User)' : 'نرخ تماس‌های بی‌پاسخ ورودی (به کاربر)'}</div>
        <div class="val c-pink">${inboundMissedRatePct}%</div>
        <div class="sub">${isEn ? `${inboundTotal.toLocaleString()} inbound / ${inboundMissed.toLocaleString()} unanswered` : `${inboundTotal.toLocaleString()} ورودی / ${inboundMissed.toLocaleString()} بی‌پاسخ`}</div>
      </div>
      <div class="kpi kpi-amber">
        <div class="label c-amber">${isEn ? 'Outbound Missed Rate (Calls By User)' : 'نرخ تماس‌های بی‌پاسخ خروجی (توسط کاربر)'}</div>
        <div class="val c-amber">${outboundMissedRatePct}%</div>
        <div class="sub">${isEn ? `${outboundTotal.toLocaleString()} outbound / ${outboundMissed.toLocaleString()} unanswered` : `${outboundTotal.toLocaleString()} خروجی / ${outboundMissed.toLocaleString()} بی‌پاسخ`}</div>
      </div>
    </div>`;

    const shownUserCalls = (userDetail.calls || []).slice(0, 300);

    mainBody = `
      <div class="section">
        <h3>${isEn ? 'Call Distribution, Answer Efficiency & Inbound/Outbound Missed Ratios' : 'نمودار تفکیک تماس‌ها، راندمان پاسخ‌گویی و نسبت بی‌پاسخ ورودی و خروجی'}</h3>
        ${buildUserDonutAndBreakdownHtml(userMetrics, orgHighlights, isEn)}
      </div>

      ${renderOrgHighlightsHtml(orgHighlights, isEn, u.key)}

      <div class="section">
        <h3>${isEn ? 'User vs Organization Leaders Comparison' : 'مقایسه عملکرد این کاربر با برترین‌های سازمان'}</h3>
        ${buildUserVsOrgLeadersSvg(u, userMetrics, orgHighlights, isEn)}
      </div>

      <div class="section">
        <h3>${isEn ? 'Weekly Call Volume & Dual Missed-Call Rate Trend (%)' : 'نمودار روند هفتگی تماس‌ها همراه با نرخ بی‌پاسخ ورودی و خروجی (٪)'}</h3>
        ${buildWeeklyBarSvg(weeklyWithRates, isEn, false, true)}
      </div>

      <div class="section">
        <h3>${isEn ? '24-Hour User Call Activity & Peak Hours (Amber = Peak, Red = Missed)' : 'نمودار توزیع ۲۴ ساعته تماس‌های کاربر و ساعات اوج (نارنجی: ساعت اوج، قرمز: بی‌پاسخ)'}</h3>
        ${buildHourlyBarSvg(userHourlyBuckets, isEn, false)}
      </div>

      <div class="section">
        <h3>${isEn ? 'Top Frequent Contacts — Visual Breakdown & Table' : 'پرتکرارترین مخاطبین این کاربر — نمودار و جدول کامل'}</h3>
        ${buildTopContactsBarSvg(userDetail.topContacts || [], isEn)}
        <table style="margin-top:10px">
          <thead>
            <tr>
              <th style="width:34px">#</th>
              <th>${isEn ? 'Number / Party' : 'شماره / طرف تماس'}</th>
              <th>${isEn ? 'Scope' : 'نوع'}</th>
              <th>${isEn ? 'Total' : 'کل'}</th>
              <th>${isEn ? 'Out / In' : 'خروجی / ورودی'}</th>
              <th>${isEn ? 'Missed' : 'بی‌پاسخ'}</th>
              <th>${isEn ? 'Talk Time' : 'مدت زمان'}</th>
            </tr>
          </thead>
          <tbody>
            ${
              (userDetail.topContacts || []).length === 0
                ? `<tr><td colspan="7" class="muted center">${isEn ? 'No contacts recorded.' : 'مخاطبی ثبت نشده است.'}</td></tr>`
                : userDetail.topContacts
                    .map(
                      (c, i) => `<tr>
                        <td class="num">${i + 1}</td>
                        <td><strong>${escapeHtml(c.partyName)}</strong> <span class="mono muted">${escapeHtml(c.partyNumber)}</span></td>
                        <td>${c.scope === 'internal' ? (isEn ? 'Internal' : 'داخلی') : (isEn ? 'External' : 'بیرون سازمان')}</td>
                        <td><strong>${c.totalCalls}</strong></td>
                        <td>${c.outboundCalls} / ${c.inboundCalls}</td>
                        <td>${c.missedCalls}</td>
                        <td>${formatDuration(c.totalDurationSec, isEn)}</td>
                      </tr>`
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>

      <div class="section">
        <h3>${
          isEn
            ? `User Call History (Showing ${shownUserCalls.length.toLocaleString()} of ${(userDetail.calls || []).length.toLocaleString()} records)`
            : `تاریخچه کامل تماس‌های کاربر (نمایش ${shownUserCalls.length.toLocaleString()} از ${(userDetail.calls || []).length.toLocaleString()} رکورد)`
        }</h3>
        <table>
          <thead>
            <tr>
              <th style="width:34px">#</th>
              <th>${isEn ? 'Date / Time' : 'تاریخ و زمان'}</th>
              <th>${isEn ? 'Direction' : 'جهت'}</th>
              <th>${isEn ? 'Caller' : 'تماس‌گیرنده'}</th>
              <th>${isEn ? 'Callee' : 'مخاطب'}</th>
              <th>${isEn ? 'Duration' : 'مدت'}</th>
              <th>${isEn ? 'Status' : 'وضعیت'}</th>
            </tr>
          </thead>
          <tbody>
            ${
              shownUserCalls.length === 0
                ? `<tr><td colspan="7" class="muted center">${isEn ? 'No call records in selected range.' : 'رکورد تماسی در بازه انتخاب‌شده ثبت نشده است.'}</td></tr>`
                : shownUserCalls
                    .map((c, i) => {
                      const { isIncomingToUser } = classifyUserCall(c);
                      const dirTxt = isIncomingToUser
                        ? c.scope === 'external'
                          ? isEn
                            ? 'Inbound (External)'
                            : 'ورودی به کاربر (بیرون)'
                          : isEn
                            ? 'Inbound (Internal)'
                            : 'ورودی به کاربر (داخلی)'
                        : c.scope === 'external'
                          ? isEn
                            ? 'Outbound (External)'
                            : 'خروجی کاربر (بیرون)'
                          : isEn
                            ? 'Outbound (Internal)'
                            : 'خروجی کاربر (داخلی)';
                      const statusTag =
                        c.status === 'answered'
                          ? `<span class="tag tag-ok">${isEn ? 'Answered' : 'پاسخ‌داده‌شده'}</span>`
                          : isIncomingToUser
                            ? `<span class="tag tag-pink">${isEn ? 'Missed by User' : 'بی‌پاسخِ کاربر'}</span>`
                            : `<span class="tag tag-amber">${isEn ? 'Missed by Callee' : 'بی‌پاسخِ مخاطب'}</span>`;
                      return `<tr>
                        <td class="num">${i + 1}</td>
                        <td class="mono">${escapeHtml(formatDateTime(c.startedAt, isEn, tz, tzOffset))}</td>
                        <td><span class="tag ${isIncomingToUser ? 'tag-in' : 'tag-out'}">${escapeHtml(dirTxt)}</span></td>
                        <td><strong>${escapeHtml(c.callerName || '—')}</strong> <span class="mono muted">(${escapeHtml(c.callerNumber || '—')})</span></td>
                        <td><strong>${escapeHtml(c.calleeName || '—')}</strong> <span class="mono muted">(${escapeHtml(c.calleeNumber || '—')})</span></td>
                        <td class="mono">${formatDuration(c.durationSec, isEn)}</td>
                        <td>${statusTag}</td>
                      </tr>`;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    `;
  } else {
    const orgCards: Array<[string, string, string]> = [
      [
        isEn ? 'Total Calls' : 'کل تماس‌های سازمان',
        s.totalCalls.toLocaleString(),
        isEn ? `Users: ${(snapshot.users || []).length}` : `تعداد کاربران: ${(snapshot.users || []).length}`,
      ],
      [
        isEn ? 'Total / Answered Calls' : 'کل / پاسخ‌داده‌شده',
        `${s.totalCalls.toLocaleString()} / ${s.answeredCalls.toLocaleString()}`,
        `${s.answerRatePct}% ${isEn ? 'Answer Rate' : 'نرخ پاسخ‌گویی'}`,
      ],
      [
        isEn ? 'Total / Missed Calls' : 'کل / بی‌پاسخ',
        `${s.totalCalls.toLocaleString()} / ${s.missedCalls.toLocaleString()}`,
        `${(Math.round((100 - s.answerRatePct) * 10) / 10)}% ${isEn ? 'Missed Rate' : 'نرخ بی‌پاسخ'}`,
      ],
      [
        isEn ? 'Total Talk Time' : 'مجموع زمان تماس‌ها',
        formatDuration(s.totalDurationSec, isEn),
        `${isEn ? 'Avg' : 'میانگین'}: ${formatDuration(s.avgDurationSec, isEn)} · ${isEn ? 'Max' : 'بیشینه'}: ${formatDuration(s.maxDurationSec, isEn)}`,
      ],
      [
        isEn ? 'Internal / External' : 'داخلی / برون‌سازمانی',
        `${s.internalCalls.toLocaleString()} / ${s.externalCalls.toLocaleString()}`,
        `${isEn ? 'Out' : 'خروجی'}: ${s.externalOutboundCalls.toLocaleString()} · ${isEn ? 'In' : 'ورودی'}: ${s.externalInboundCalls.toLocaleString()}`,
      ],
      [
        isEn ? 'Peak Call Week' : 'پرتماس‌ترین هفته',
        s.peakWeek ? `${s.peakWeek.weekLabel}` : '—',
        s.peakWeek ? `${s.peakWeek.totalCalls.toLocaleString()} ${isEn ? 'calls' : 'تماس'}` : '—',
      ],
    ];

    kpiCardsHtml = `<div class="kpis">
      ${orgCards
        .map(
          ([label, val, sub]) => `<div class="kpi">
            <div class="label">${escapeHtml(label)}</div>
            <div class="val">${escapeHtml(val)}</div>
            <div class="sub">${escapeHtml(sub)}</div>
          </div>`
        )
        .join('')}
    </div>`;

    mainBody = `
      ${renderOrgHighlightsHtml(orgHighlights, isEn, null)}
      <div class="section">
        <h3>${isEn ? 'Traffic Composition & Answer Distribution' : 'تفکیک ترافیک تماس‌ها و پاسخ‌گویی'}</h3>
        ${buildCallCompositionSvg(
          {
            internal: s.internalCalls,
            extOut: s.externalOutboundCalls,
            extIn: s.externalInboundCalls,
            missed: s.missedCalls,
            answered: s.answeredCalls,
          },
          isEn,
          false
        )}
      </div>
      <div class="section">
        <h3>${isEn ? 'Weekly Call Volume & Peak Weeks (Blue = Total, Red = Missed)' : 'روند هفتگی تماس‌ها و هفته‌های اوج (آبی: کل، قرمز: بی‌پاسخ)'}</h3>
        ${buildWeeklyBarSvg(snapshot.weeklyTrend, isEn)}
      </div>
      <div class="section">
        <h3>${isEn ? '24-Hour Call Distribution & Peak Hour' : 'توزیع ۲۴ ساعته تماس‌ها و ساعت اوج'}</h3>
        ${buildHourlyBarSvg(snapshot.hourlyDistribution || [], isEn, false)}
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
  }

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
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      flex-wrap: wrap;
    }
    .header h1 { margin: 0 0 4px 0; font-size: 18px; color: #0f172a; }
    .meta { font-size: 11px; color: #475569; }
    .user-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid #bae6fd;
      background: #f0f9ff;
      margin-bottom: 14px;
    }
    .ub-name { font-size: 15px; font-weight: 800; color: #0c4a6e; }
    .ub-sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .ub-pills { display: flex; flex-wrap: wrap; gap: 6px; }
    .pill { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid transparent; }
    .pill-emerald { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
    .pill-pink { background: #fdf2f8; color: #be185d; border-color: #fbcfe8; }
    .pill-amber { background: #fffbeb; color: #b45309; border-color: #fde68a; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpis-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .kpi {
      border: 1px solid #cbd5e1;
      border-radius: 9px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .kpi-pink { background: #fdf2f8; border-color: #f9a8d4; }
    .kpi-amber { background: #fffbeb; border-color: #fcd34d; }
    .kpi .label { font-size: 10px; color: #64748b; font-weight: 700; }
    .kpi .val { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 3px; }
    .kpi .sub { font-size: 10px; color: #64748b; margin-top: 2px; }
    .ratio-val { display: flex; align-items: baseline; gap: 5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .ratio-val .sep { font-size: 12px; opacity: 0.4; font-weight: 400; }
    .c-emerald { color: #059669; }
    .c-rose { color: #e11d48; }
    .c-indigo { color: #4f46e5; }
    .c-violet { color: #7c3aed; }
    .c-pink { color: #be185d; }
    .c-amber { color: #b45309; }
    .section { margin-bottom: 18px; break-inside: avoid; }
    .section h3 { margin: 0 0 9px 0; font-size: 13px; color: #0369a1; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .grid2-asym { display: grid; grid-template-columns: minmax(240px, 0.95fr) minmax(300px, 1.35fr); gap: 16px; align-items: center; }
    .donut-wrap { display: flex; align-items: center; gap: 14px; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc; }
    .donut-legend { flex: 1; display: flex; flex-direction: column; gap: 7px; }
    .dl-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11px; }
    .dl-label { display: inline-flex; align-items: center; gap: 6px; color: #334155; }
    .dl-label i, .chart-legend i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; flex-shrink: 0; }
    .chart-legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 10.5px; color: #475569; margin-bottom: 6px; }
    .chart-legend span { display: inline-flex; align-items: center; gap: 5px; }
    .meter-stack { display: flex; flex-direction: column; gap: 9px; }
    .meter-box { border: 1px solid #e2e8f0; border-radius: 9px; padding: 8px 11px; background: #ffffff; }
    .meter-head { display: flex; justify-content: space-between; gap: 8px; font-size: 10.5px; color: #334155; margin-bottom: 5px; flex-wrap: wrap; }
    .stacked-bar { height: 9px; border-radius: 999px; background: #e2e8f0; overflow: hidden; display: flex; }
    .meter-foot { display: flex; justify-content: space-between; gap: 8px; font-size: 10px; color: #64748b; margin-top: 4px; }
    .highlights-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .hl-card { border-radius: 10px; padding: 10px 12px; border: 1px solid #e2e8f0; background: #f8fafc; }
    .hl-rose { background: #fff1f2; border-color: #fecdd3; }
    .hl-emerald { background: #ecfdf5; border-color: #a7f3d0; }
    .hl-violet { background: #f5f3ff; border-color: #ddd6fe; }
    .hl-indigo { background: #eef2ff; border-color: #c7d2fe; }
    .hl-head { display: flex; justify-content: space-between; align-items: center; gap: 4px; margin-bottom: 5px; }
    .hl-badge { font-size: 10px; font-weight: 800; color: #334155; }
    .hl-rose .hl-badge { color: #be123c; }
    .hl-emerald .hl-badge { color: #047857; }
    .hl-violet .hl-badge { color: #6d28d9; }
    .hl-indigo .hl-badge { color: #3730a3; }
    .hl-self { font-size: 9px; font-weight: 700; padding: 1px 6px; border-radius: 999px; background: #0284c7; color: #fff; }
    .hl-name { font-size: 13px; font-weight: 800; color: #0f172a; }
    .hl-meta { font-size: 10px; color: #64748b; margin-top: 1px; }
    .hl-primary { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .hl-detail { font-size: 10px; color: #475569; margin-top: 2px; }
    .compare-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .cmp-item { border: 1px solid #e2e8f0; border-radius: 9px; padding: 9px 11px; background: #f8fafc; }
    .cmp-head { display: flex; justify-content: space-between; gap: 6px; font-size: 10.5px; color: #334155; margin-bottom: 5px; }
    .cmp-bar { height: 8px; border-radius: 999px; background: #e2e8f0; overflow: hidden; }
    .cmp-bar > div { height: 100%; border-radius: 999px; }
    .cmp-sub { font-size: 10px; color: #64748b; margin-top: 4px; }
    .hbars { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc; }
    .hbar-row { display: grid; grid-template-columns: minmax(140px, 1.2fr) minmax(160px, 2fr) minmax(130px, 1fr); align-items: center; gap: 10px; font-size: 10.5px; }
    .hbar-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hbar-track { height: 10px; border-radius: 999px; background: #e2e8f0; overflow: hidden; display: flex; }
    .hbar-seg { height: 100%; }
    .hbar-val { text-align: ${isEn ? 'right' : 'left'}; font-size: 10px; }
    .bars-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px; }
    .bar-track { height: 8px; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 5px 8px; text-align: ${align}; }
    th { background: #f1f5f9; font-weight: 700; color: #334155; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .muted { color: #64748b; }
    .center { text-align: center; }
    .num { text-align: center; width: 34px; font-weight: 700; color: #64748b; }
    .tag { display: inline-block; padding: 1px 6px; border-radius: 5px; font-size: 10px; font-weight: 700; }
    .tag-ok { background: #dcfce7; color: #15803d; }
    .tag-pink { background: #fce7f3; color: #be185d; }
    .tag-amber { background: #fef3c7; color: #b45309; }
    .tag-in { background: #e0f2fe; color: #0369a1; }
    .tag-out { background: #e0e7ff; color: #4338ca; }
    @media print {
      body { padding: 10px; }
      .kpis-4, .highlights-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid2, .grid2-asym, .compare-grid { grid-template-columns: 1fr; }
      .section { break-inside: auto; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">
        ${isEn ? 'Connector' : 'کانکتور'}: <strong>${escapeHtml(snapshot.connectorName)}</strong> •
        ${isEn ? 'Window' : 'بازه زمانی'}: ${escapeHtml(formatDateTime(snapshot.fromIso, isEn, tz, tzOffset))} → ${escapeHtml(formatDateTime(snapshot.toIso, isEn, tz, tzOffset))} •
        ${isEn ? 'Timezone' : 'تایم‌زون سرور'}: <strong dir="ltr">${escapeHtml(tzLabel)}</strong> •
        ${isEn ? 'Source' : 'منبع'}: ${escapeHtml(snapshot.apiSourceLabel)}
      </div>
    </div>
    <div class="meta">
      ${isEn ? 'Generated by' : 'تهیه‌کننده'}: ${escapeHtml(input.generatedBy)} (${escapeHtml(input.generatedByRole)})<br/>
      ${escapeHtml(formatDateTime(new Date().toISOString(), isEn, tz, tzOffset))}
    </div>
  </div>
  ${kpiCardsHtml}
  ${mainBody}
</body>
</html>`;

  return {
    html,
    filenameBase: `${safeSlug}-${formatImagicleDateKeyInTimeZone(Date.now(), tz, tzOffset) || new Date().toISOString().slice(0, 10)}`,
  };
}
