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
  weeks: Array<{ weekLabel: string; weekKey: string; totalCalls: number; missedCalls: number; isPeakWeek: boolean }>,
  isEn: boolean,
  isDark = false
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
  const axisColor = isDark ? '#334155' : '#cbd5e1';
  const labelColor = isDark ? '#e2e8f0' : '#0f172a';
  const subLabelColor = isDark ? '#94a3b8' : '#475569';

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
        <text x="${(x + barW / 2).toFixed(1)}" y="${(yTotal - 4).toFixed(1)}" text-anchor="middle" font-size="9" fill="${labelColor}" font-weight="700">${w.totalCalls}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(height - 14).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="${subLabelColor}">${escapeHtml(w.weekKey)}</text>
      </g>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:220px;display:block">
    <line x1="${padL}" y1="${padT + chartH}" x2="${width - padR}" y2="${padT + chartH}" stroke="${axisColor}" stroke-width="1"/>
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + chartH}" stroke="${axisColor}" stroke-width="1"/>
    ${bars}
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
                  <td class="mono">${escapeHtml(formatDateTime(c.startedAt, isEn, tz, tzOffset))}</td>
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
    filenameBase: `${safeSlug}-${formatImagicleDateKeyInTimeZone(Date.now(), tz, tzOffset) || new Date().toISOString().slice(0, 10)}`,
  };
}
