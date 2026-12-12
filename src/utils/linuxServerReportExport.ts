import {
  LinuxCronJob,
  LinuxCronOverview,
  LinuxLogCategory,
  LinuxLogEntry,
  LinuxLoggedInUser,
  LinuxNetworkInterfaceDetail,
  LinuxNetworkStackInfo,
  LinuxServerLiveMetrics,
  LinuxStorageOverview,
  LinuxSystemDetailedInfo,
  LinuxSystemGroup,
  LinuxSystemLogsResponse,
  LinuxSystemService,
  LinuxSystemUser,
  RemoteServer,
} from '../types';

export type LinuxExportableTab =
  | 'users'
  | 'cron'
  | 'services'
  | 'network'
  | 'disks'
  | 'logs';

export const LINUX_EXPORTABLE_TABS = new Set<LinuxExportableTab>([
  'users',
  'cron',
  'services',
  'network',
  'disks',
  'logs',
]);

export interface LinuxTimelineSample {
  timeStr: string;
  cpu: number;
  memory: number;
}

export interface LinuxUsersReportSnapshot {
  loggedInUsers: LinuxLoggedInUser[];
  systemUsers: LinuxSystemUser[];
  systemGroups: LinuxSystemGroup[];
  filteredSystemUsers?: LinuxSystemUser[];
  filteredGroups?: LinuxSystemGroup[];
  userCategory?: string;
  userSearch?: string;
  activeSubView?: 'users' | 'groups';
}

export interface LinuxCronReportSnapshot {
  overview: LinuxCronOverview | null;
  filteredJobs?: LinuxCronJob[];
  statusFilter?: string;
  userFilter?: string;
  sourceFilter?: string;
  searchQuery?: string;
}

export interface LinuxServicesReportSnapshot {
  services: LinuxSystemService[];
  filteredServices?: LinuxSystemService[];
  statusFilter?: string;
  searchQuery?: string;
}

export interface LinuxNetworkReportSnapshot {
  interfaces: LinuxNetworkInterfaceDetail[];
  networkStackInfo: LinuxNetworkStackInfo | null;
}

export interface LinuxStorageReportSnapshot {
  storage: LinuxStorageOverview | null;
  activeSubTab?: string;
}

export interface LinuxLogsReportSnapshot {
  logsResponse: LinuxSystemLogsResponse | null;
  filteredLogs?: LinuxLogEntry[];
  selectedCategory?: LinuxLogCategory;
  levelFilter?: string;
  searchQuery?: string;
  lines?: number;
}

export interface LinuxTabExportInput {
  tab: LinuxExportableTab;
  server: RemoteServer;
  metrics: LinuxServerLiveMetrics | null;
  sysInfo: LinuxSystemDetailedInfo | null;
  history: LinuxTimelineSample[];
  isEn: boolean;
  isLightMode: boolean;
  usersData?: LinuxUsersReportSnapshot;
  cronData?: LinuxCronReportSnapshot;
  servicesData?: LinuxServicesReportSnapshot;
  networkData?: LinuxNetworkReportSnapshot;
  storageData?: LinuxStorageReportSnapshot;
  logsData?: LinuxLogsReportSnapshot;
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

function fmtNum(val: number | undefined | null, isEn: boolean, decimals = 0): string {
  if (val === undefined || val === null || !Number.isFinite(val)) return '0';
  return val.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatBytesHuman(bytes: number | undefined | null): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

function fmtNow(isEn: boolean): string {
  const d = new Date();
  try {
    return new Intl.DateTimeFormat(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString().replace('T', ' ').slice(0, 19);
  }
}

export function getLinuxTabReportLabel(tab: LinuxExportableTab, isEn: boolean): string {
  switch (tab) {
    case 'users':
      return isEn ? 'Users & Active Sessions' : 'کاربران و نشست‌های فعال';
    case 'cron':
      return isEn ? 'Scheduled Cron Jobs' : 'کرون‌جاب‌ها و زمان‌بندی';
    case 'services':
      return isEn ? 'Systemd Services & Daemons' : 'سرویس‌های سیستم';
    case 'network':
      return isEn ? 'Network Interfaces & Stack' : 'کارت‌های شبکه سیستم';
    case 'disks':
      return isEn ? 'Storage, Disks & LVM' : 'ذخیره‌سازی و دیسک‌ها';
    case 'logs':
      return isEn ? 'Linux System & Service Logs' : 'لاگ‌های سیستم و سرویس‌های لینوکس';
  }
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function sanitizeFilenameSegment(raw: string): string {
  return (
    String(raw || 'linux-server')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'linux-server'
  );
}

// ============================================================================
// INLINE SVG CHARTS
// ============================================================================

function buildTimelineSvgChart(history: LinuxTimelineSample[], isEn: boolean): string {
  const width = 680;
  const height = 195;
  const padL = 40;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  if (!history || history.length < 2) {
    return `<div class="chart-empty">${escapeHtml(
      isEn
        ? 'Insufficient live timeline samples collected yet (requires >= 2 polling ticks). Current instant gauges are shown beside.'
        : 'تعداد نمونه‌های زنده جمع‌آوری‌شده کمتر از ۲ نقطه است؛ گیج‌های لحظه‌ای فعلی در نمودار کنار نمایش داده شده‌اند.'
    )}</div>`;
  }

  const pts = history.slice(-30);
  const xStep = pts.length > 1 ? plotW / (pts.length - 1) : plotW;
  const mapPt = (val: number, idx: number) => ({
    x: padL + idx * xStep,
    y: padT + plotH - (Math.min(100, Math.max(0, val)) / 100) * plotH,
  });

  const cpuPts = pts.map((p, idx) => mapPt(p.cpu, idx));
  const memPts = pts.map((p, idx) => mapPt(p.memory, idx));

  const toLine = (arr: Array<{ x: number; y: number }>) =>
    arr.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const cpuPath = toLine(cpuPts);
  const memPath = toLine(memPts);
  const cpuArea = `${cpuPath} L ${cpuPts[cpuPts.length - 1].x.toFixed(1)} ${padT + plotH} L ${cpuPts[0].x.toFixed(1)} ${padT + plotH} Z`;
  const memArea = `${memPath} L ${memPts[memPts.length - 1].x.toFixed(1)} ${padT + plotH} L ${memPts[0].x.toFixed(1)} ${padT + plotH} Z`;

  const grid = [0, 25, 50, 75, 100]
    .map((pct) => {
      const y = padT + plotH - (pct / 100) * plotH;
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.22)" stroke-dasharray="${pct === 0 ? '' : '3 3'}" />
        <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="10" font-family="monospace">${pct}%</text>`;
    })
    .join('');

  const labelStep = Math.max(1, Math.ceil(pts.length / 6));
  const xLabels = pts
    .map((p, idx) => {
      if (idx % labelStep !== 0 && idx !== pts.length - 1) return '';
      const x = padL + idx * xStep;
      return `<text x="${x.toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">${escapeHtml(p.timeStr)}</text>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" style="direction:ltr;unicode-bidi:bidi-override;" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="cpuG" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#06b6d4" stop-opacity="0.32" />
        <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.02" />
      </linearGradient>
      <linearGradient id="memG" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#10b981" stop-opacity="0.28" />
        <stop offset="100%" stop-color="#10b981" stop-opacity="0.02" />
      </linearGradient>
    </defs>
    ${grid}
    <path d="${memArea}" fill="url(#memG)" />
    <path d="${memPath}" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    <path d="${cpuArea}" fill="url(#cpuG)" />
    <path d="${cpuPath}" fill="none" stroke="#06b6d4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="${cpuPts[cpuPts.length - 1].x.toFixed(1)}" cy="${cpuPts[cpuPts.length - 1].y.toFixed(1)}" r="3.5" fill="#06b6d4" />
    <circle cx="${memPts[memPts.length - 1].x.toFixed(1)}" cy="${memPts[memPts.length - 1].y.toFixed(1)}" r="3.5" fill="#10b981" />
    ${xLabels}
  </svg>`;
}

function buildHorizontalBarSvgChart(params: {
  items: Array<{ label: string; value: number; displayValue: string; color: string }>;
  maxValue?: number;
  emptyText: string;
}): string {
  const items = params.items.slice(0, 10);
  if (items.length === 0) {
    return `<div class="chart-empty">${escapeHtml(params.emptyText)}</div>`;
  }
  const maxVal = params.maxValue ?? Math.max(1, ...items.map((i) => i.value));

  const rowsHtml = items
    .map((item) => {
      const ratio = maxVal > 0 ? Math.min(1, Math.max(0, item.value / maxVal)) : 0;
      const pct = item.value <= 0 ? 0 : Math.max(2, ratio * 100);
      return `<div class="hbar-row">
        <span class="hbar-label">${escapeHtml(item.label)}</span>
        <div class="hbar-track"><div class="hbar-fill" style="width:${pct.toFixed(1)}%;background:${item.color}"></div></div>
        <span class="hbar-val">${escapeHtml(item.displayValue)}</span>
      </div>`;
    })
    .join('');

  return `<div class="hbar-list">${rowsHtml}</div>`;
}

// ============================================================================
// TAB-SPECIFIC SECTION BUILDERS (HTML)
// ============================================================================

function buildTabSpecificHtml(input: LinuxTabExportInput): {
  chartTitle: string;
  chartHtml: string;
  bodyHtml: string;
} {
  const { tab, isEn, metrics } = input;

  if (tab === 'users') {
    const snap = input.usersData;
    const sessions = snap?.loggedInUsers || [];
    const users = snap?.filteredSystemUsers || snap?.systemUsers || [];
    const allUsers = snap?.systemUsers || [];
    const groups = snap?.filteredGroups || snap?.systemGroups || [];

    const humanCnt = allUsers.filter((u) => !u.isSystem && u.uid !== 0).length;
    const sysCnt = allUsers.filter((u) => u.isSystem).length;
    const rootCnt = allUsers.filter((u) => u.uid === 0).length;
    const lockedCnt = allUsers.filter((u) => u.isLocked).length;

    const chartHtml = buildHorizontalBarSvgChart({
      emptyText: isEn ? 'No user statistics available' : 'آمار کاربری یافت نشد',
      items: [
        { label: isEn ? 'Active Sessions' : 'نشست‌های فعال', value: sessions.length, displayValue: fmtNum(sessions.length, isEn), color: '#10b981' },
        { label: isEn ? 'Human Users' : 'کاربران عادی', value: humanCnt, displayValue: fmtNum(humanCnt, isEn), color: '#06b6d4' },
        { label: isEn ? 'System Accounts' : 'حساب‌های سیستمی', value: sysCnt, displayValue: fmtNum(sysCnt, isEn), color: '#6366f1' },
        { label: isEn ? 'Root Accounts' : 'کاربر Root', value: rootCnt, displayValue: fmtNum(rootCnt, isEn), color: '#f59e0b' },
        { label: isEn ? 'Locked Accounts' : 'حساب‌های قفل‌شده', value: lockedCnt, displayValue: fmtNum(lockedCnt, isEn), color: '#f43f5e' },
        { label: isEn ? 'System Groups' : 'گروه‌های سیستم', value: groups.length, displayValue: fmtNum(groups.length, isEn), color: '#8b5cf6' },
      ],
    });

    const sessionRows = sessions.length
      ? sessions
          .map(
            (s) => `<tr>
              <td class="mono"><strong>${escapeHtml(s.user)}</strong></td>
              <td class="mono">${escapeHtml(s.tty)}</td>
              <td class="mono">${escapeHtml(s.from || '—')}</td>
              <td class="mono">${escapeHtml(s.loginTime)}</td>
              <td class="mono">${escapeHtml(s.idleTime)}</td>
              <td class="mono">${escapeHtml(s.what || '—')}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="6" class="empty">${escapeHtml(isEn ? 'No active login sessions detected.' : 'هیچ نشست فعالی در حال حاضر شناسایی نشد.')}</td></tr>`;

    const userRows = users.length
      ? users
          .map((u) => {
            const cat = u.uid === 0 ? 'Root' : u.isSystem ? (isEn ? 'System' : 'سیستمی') : (isEn ? 'Human' : 'عادی');
            const stateBadge = u.isLocked
              ? `<span class="badge badge-rose">${isEn ? 'Locked' : 'قفل‌شده'}</span>`
              : u.isExpired
              ? `<span class="badge badge-amber">${isEn ? 'Expired' : 'منقضی'}</span>`
              : `<span class="badge badge-emerald">${isEn ? 'Active' : 'فعال'}</span>`;
            return `<tr class="searchable-row">
              <td class="mono"><strong>${escapeHtml(u.username)}</strong></td>
              <td class="mono num">${escapeHtml(u.uid)}</td>
              <td class="mono num">${escapeHtml(u.gid)}</td>
              <td>${escapeHtml(cat)}</td>
              <td>${stateBadge}</td>
              <td class="mono">${escapeHtml(u.primaryGroup || '—')}</td>
              <td class="mono">${escapeHtml((u.groups || []).join(', ') || '—')}</td>
              <td class="mono">${escapeHtml(u.shell)}</td>
              <td class="mono">${escapeHtml(u.homeDir)}</td>
              <td>${escapeHtml(u.expireDate || '—')}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="10" class="empty">${escapeHtml(isEn ? 'No user accounts available.' : 'حساب کاربری یافت نشد.')}</td></tr>`;

    const groupRows = groups.length
      ? groups
          .map(
            (g) => `<tr class="searchable-row">
              <td class="mono"><strong>${escapeHtml(g.name)}</strong></td>
              <td class="mono num">${escapeHtml(g.gid)}</td>
              <td class="mono">${escapeHtml(g.members.join(', ') || '—')}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="3" class="empty">${escapeHtml(isEn ? 'No groups found.' : 'گروهی یافت نشد.')}</td></tr>`;

    return {
      chartTitle: isEn ? 'Users & Sessions Breakdown' : 'توزیع کاربران، گروه‌ها و نشست‌ها',
      chartHtml,
      bodyHtml: `
        <div class="kpi-grid">
          <div class="kpi"><span class="kpi-label">${isEn ? 'Active Sessions' : 'نشست‌های فعال'}</span><span class="kpi-val text-emerald">${fmtNum(sessions.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Total Users' : 'کل کاربران'}</span><span class="kpi-val text-cyan">${fmtNum(allUsers.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Human Accounts' : 'کاربران عادی'}</span><span class="kpi-val">${fmtNum(humanCnt, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Locked Accounts' : 'حساب‌های قفل'}</span><span class="kpi-val text-rose">${fmtNum(lockedCnt, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Groups' : 'گروه‌های سیستم'}</span><span class="kpi-val">${fmtNum(groups.length, isEn)}</span></div>
        </div>

        <div class="card">
          <div class="card-head"><h3>${isEn ? 'Active Logged-In Terminal Sessions' : 'نشست‌های فعال واردشده به سیستم'}</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr>
                <th>${isEn ? 'User' : 'کاربر'}</th>
                <th>TTY</th>
                <th>${isEn ? 'Source / IP' : 'مبدأ / IP'}</th>
                <th>${isEn ? 'Login Time' : 'زمان ورود'}</th>
                <th>${isEn ? 'Idle' : 'بیکاری'}</th>
                <th>${isEn ? 'Running Command' : 'فرمان در حال اجرا'}</th>
              </tr></thead>
              <tbody>${sessionRows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>${isEn ? 'System Users Inventory' : 'فهرست کاربران سیستم'} (${fmtNum(users.length, isEn)})</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr>
                <th>${isEn ? 'Username' : 'نام کاربری'}</th>
                <th>UID</th>
                <th>GID</th>
                <th>${isEn ? 'Category' : 'دسته'}</th>
                <th>${isEn ? 'Status' : 'وضعیت'}</th>
                <th>${isEn ? 'Primary Group' : 'گروه اصلی'}</th>
                <th>${isEn ? 'Groups' : 'گروه‌ها'}</th>
                <th>${isEn ? 'Shell' : 'شل'}</th>
                <th>${isEn ? 'Home Directory' : 'دایرکتوری خانه'}</th>
                <th>${isEn ? 'Expiry' : 'انقضا'}</th>
              </tr></thead>
              <tbody>${userRows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>${isEn ? 'System Groups' : 'گروه‌های سیستم‌عامل'} (${fmtNum(groups.length, isEn)})</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr>
                <th>${isEn ? 'Group Name' : 'نام گروه'}</th>
                <th>GID</th>
                <th>${isEn ? 'Members' : 'اعضا'}</th>
              </tr></thead>
              <tbody>${groupRows}</tbody>
            </table>
          </div>
        </div>
      `,
    };
  }

  if (tab === 'cron') {
    const snap = input.cronData;
    const overview = snap?.overview;
    const allJobs = overview?.jobs || [];
    const jobs = snap?.filteredJobs || allJobs;
    const enabledCnt = allJobs.filter((j) => j.isEnabled).length;
    const pausedCnt = allJobs.length - enabledCnt;
    const userCnt = allJobs.filter((j) => j.source === 'user_crontab').length;
    const systemCnt = allJobs.length - userCnt;

    const chartHtml = buildHorizontalBarSvgChart({
      emptyText: isEn ? 'No cron jobs configured' : 'کرون‌جابی ثبت نشده است',
      items: [
        { label: isEn ? 'Active / Enabled' : 'فعال', value: enabledCnt, displayValue: fmtNum(enabledCnt, isEn), color: '#10b981' },
        { label: isEn ? 'Paused / Disabled' : 'متوقف / غیرفعال', value: pausedCnt, displayValue: fmtNum(pausedCnt, isEn), color: '#f59e0b' },
        { label: isEn ? 'User Crontab' : 'کرون کاربر', value: userCnt, displayValue: fmtNum(userCnt, isEn), color: '#06b6d4' },
        { label: isEn ? 'System (/etc/cron*)' : 'کرون سیستمی', value: systemCnt, displayValue: fmtNum(systemCnt, isEn), color: '#6366f1' },
      ],
    });

    const rows = jobs.length
      ? jobs
          .map(
            (j) => `<tr class="searchable-row">
              <td>${
                j.isEnabled
                  ? `<span class="badge badge-emerald">${isEn ? 'Enabled' : 'فعال'}</span>`
                  : `<span class="badge badge-amber">${isEn ? 'Paused' : 'متوقف'}</span>`
              }</td>
              <td class="mono"><strong>${escapeHtml(j.user)}</strong></td>
              <td class="mono">${escapeHtml(j.schedule)}</td>
              <td class="mono">${escapeHtml(j.command)}</td>
              <td class="mono">${escapeHtml(j.sourceFile || j.source)}</td>
              <td>${escapeHtml(j.comment || '—')}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="6" class="empty">${escapeHtml(isEn ? 'No cron jobs returned from host.' : 'کرون‌جابی از سرور دریافت نشد.')}</td></tr>`;

    const daemon = overview?.cronDaemonStatus;
    return {
      chartTitle: isEn ? 'Cron Jobs Distribution' : 'پراکندگی کرون‌جاب‌ها',
      chartHtml,
      bodyHtml: `
        <div class="kpi-grid">
          <div class="kpi"><span class="kpi-label">${isEn ? 'Cron Daemon' : 'وضعیت سرویس Cron'}</span><span class="kpi-val ${daemon?.running ? 'text-emerald' : 'text-rose'}">${escapeHtml(daemon ? `${daemon.serviceName}: ${daemon.running ? (isEn ? 'Running' : 'در حال اجرا') : (isEn ? 'Stopped' : 'متوقف')}` : '—')}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Total Jobs' : 'کل کرون‌جاب‌ها'}</span><span class="kpi-val text-cyan">${fmtNum(allJobs.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Enabled' : 'فعال'}</span><span class="kpi-val text-emerald">${fmtNum(enabledCnt, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Paused' : 'متوقف'}</span><span class="kpi-val text-amber">${fmtNum(pausedCnt, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'System Jobs' : 'کرون‌های سیستمی'}</span><span class="kpi-val">${fmtNum(systemCnt, isEn)}</span></div>
        </div>
        <div class="card">
          <div class="card-head"><h3>${isEn ? 'Cron Jobs Schedule & Commands' : 'جدول زمان‌بندی و دستورات کرون‌جاب‌ها'} (${fmtNum(jobs.length, isEn)})</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr>
                <th>${isEn ? 'Status' : 'وضعیت'}</th>
                <th>${isEn ? 'User' : 'کاربر'}</th>
                <th>${isEn ? 'Schedule' : 'زمان‌بندی'}</th>
                <th>${isEn ? 'Command' : 'دستور'}</th>
                <th>${isEn ? 'Source / File' : 'منبع / فایل'}</th>
                <th>${isEn ? 'Comment' : 'توضیح'}</th>
              </tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      `,
    };
  }

  if (tab === 'services') {
    const snap = input.servicesData;
    const allServices = snap?.services || [];
    const services = snap?.filteredServices || allServices;
    const isAct = (s: LinuxSystemService) => {
      const a = (s.activeState || '').toLowerCase();
      const sub = (s.subState || '').toLowerCase();
      return a !== 'failed' && sub !== 'failed' && a !== 'inactive' && sub !== 'dead' && (a === 'active' || a === 'activating' || sub === 'running');
    };
    const isFail = (s: LinuxSystemService) =>
      (s.activeState || '').toLowerCase() === 'failed' || (s.subState || '').toLowerCase() === 'failed';

    const activeCnt = allServices.filter(isAct).length;
    const failedCnt = allServices.filter(isFail).length;
    const inactiveCnt = allServices.length - activeCnt - failedCnt;
    const enabledBootCnt = allServices.filter((s) => s.unitFileState === 'enabled').length;
    const watchdogCnt = allServices.filter((s) => s.hasWatchdog).length;

    const chartHtml = buildHorizontalBarSvgChart({
      emptyText: isEn ? 'No systemd unit metrics available' : 'داده سرویس‌های سیستم موجود نیست',
      items: [
        { label: isEn ? 'Active / Running' : 'فعال و در حال اجرا', value: activeCnt, displayValue: fmtNum(activeCnt, isEn), color: '#10b981' },
        { label: isEn ? 'Inactive / Dead' : 'متوقف / غیرفعال', value: inactiveCnt, displayValue: fmtNum(inactiveCnt, isEn), color: '#64748b' },
        { label: isEn ? 'Failed Units' : 'خطادار (Failed)', value: failedCnt, displayValue: fmtNum(failedCnt, isEn), color: '#f43f5e' },
        { label: isEn ? 'Boot Enabled' : 'فعال در بوت', value: enabledBootCnt, displayValue: fmtNum(enabledBootCnt, isEn), color: '#06b6d4' },
        { label: isEn ? 'Watchdog Protected' : 'تحت ناظر خودکار', value: watchdogCnt, displayValue: fmtNum(watchdogCnt, isEn), color: '#8b5cf6' },
      ],
    });

    const rows = services.length
      ? services
          .map((s) => {
            const act = isAct(s);
            const fail = isFail(s);
            const badge = fail
              ? `<span class="badge badge-rose">${escapeHtml(s.activeState || 'failed')}</span>`
              : act
              ? `<span class="badge badge-emerald">${escapeHtml(s.activeState || 'active')}</span>`
              : `<span class="badge badge-slate">${escapeHtml(s.activeState || 'inactive')}</span>`;
            return `<tr class="searchable-row">
              <td class="mono"><strong>${escapeHtml(s.name)}</strong></td>
              <td>${badge}</td>
              <td class="mono">${escapeHtml(s.subState || '—')}</td>
              <td class="mono">${escapeHtml(s.unitFileState || 'static')}</td>
              <td>${s.hasWatchdog ? `<span class="badge badge-cyan">${escapeHtml(s.watchdogStatus || 'ON')}</span>` : '—'}</td>
              <td>${escapeHtml(s.description || '—')}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="6" class="empty">${escapeHtml(isEn ? 'No system services loaded.' : 'سرویسی بارگذاری نشده است.')}</td></tr>`;

    return {
      chartTitle: isEn ? 'Systemd Services Status Breakdown' : 'توزیع وضعیت سرویس‌های سیستم',
      chartHtml,
      bodyHtml: `
        <div class="kpi-grid">
          <div class="kpi"><span class="kpi-label">${isEn ? 'Total Units' : 'کل سرویس‌ها'}</span><span class="kpi-val text-cyan">${fmtNum(allServices.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Active / Running' : 'در حال اجرا'}</span><span class="kpi-val text-emerald">${fmtNum(activeCnt, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Inactive / Stopped' : 'متوقف'}</span><span class="kpi-val">${fmtNum(inactiveCnt, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Failed' : 'خطادار'}</span><span class="kpi-val text-rose">${fmtNum(failedCnt, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Boot Enabled' : 'فعال در بوت'}</span><span class="kpi-val">${fmtNum(enabledBootCnt, isEn)}</span></div>
        </div>
        <div class="card">
          <div class="card-head"><h3>${isEn ? 'Linux Systemd Units List' : 'فهرست کامل سرویس‌ها و دیمون‌های سیستم'} (${fmtNum(services.length, isEn)})</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr>
                <th>${isEn ? 'Service Name' : 'نام سرویس'}</th>
                <th>${isEn ? 'Active State' : 'وضعیت اجرا'}</th>
                <th>${isEn ? 'Sub State' : 'زیروضعیت'}</th>
                <th>${isEn ? 'Boot Startup' : 'وضعیت بوت'}</th>
                <th>${isEn ? 'Watchdog' : 'ناظر خودکار'}</th>
                <th>${isEn ? 'Description' : 'توضیحات'}</th>
              </tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      `,
    };
  }

  if (tab === 'network') {
    const snap = input.networkData;
    const stack = snap?.networkStackInfo;
    const ifaces = snap?.interfaces || [];
    const upCnt = ifaces.filter((i) => i.state === 'UP').length;
    const totalRx = ifaces.reduce((acc, i) => acc + (i.rxBytes || 0), 0);
    const totalTx = ifaces.reduce((acc, i) => acc + (i.txBytes || 0), 0);

    const chartHtml = buildHorizontalBarSvgChart({
      emptyText: isEn ? 'No network interfaces available' : 'کارت شبکه‌ای یافت نشد',
      items: ifaces.slice(0, 10).map((i) => {
        const total = (i.rxBytes || 0) + (i.txBytes || 0);
        return {
          label: i.name,
          value: total,
          displayValue: `${formatBytesHuman(i.rxBytes)} / ${formatBytesHuman(i.txBytes)}`,
          color: i.state === 'UP' ? '#06b6d4' : '#64748b',
        };
      }),
    });

    const rows = ifaces.length
      ? ifaces
          .map((i) => {
            const stateBadge =
              i.state === 'UP'
                ? `<span class="badge badge-emerald">UP</span>`
                : `<span class="badge badge-rose">${escapeHtml(i.state)}</span>`;
            const flags: string[] = [];
            if (i.isDefaultRoute) flags.push(isEn ? 'Default Route' : 'مسیر پیش‌فرض');
            if (i.isManagement) flags.push(isEn ? 'Management' : 'مدیریتی');
            return `<tr class="searchable-row">
              <td class="mono"><strong>${escapeHtml(i.name)}</strong>${flags.length ? ` <span class="badge badge-cyan">${escapeHtml(flags.join(', '))}</span>` : ''}</td>
              <td>${stateBadge}</td>
              <td class="mono">${escapeHtml(i.type || '—')}</td>
              <td class="mono">${escapeHtml(i.ipv4 ? `${i.ipv4}/${i.cidr || 24}` : '—')}</td>
              <td class="mono">${escapeHtml(i.gateway || '—')}</td>
              <td class="mono">${escapeHtml(i.ipMode || '—')}</td>
              <td class="mono">${escapeHtml(i.mac || '—')}</td>
              <td class="mono num">${escapeHtml(i.mtu || '—')}</td>
              <td class="mono">${escapeHtml(i.speed || '—')}</td>
              <td class="mono">${escapeHtml(i.driver || '—')}</td>
              <td class="mono">${escapeHtml(formatBytesHuman(i.rxBytes))} (${fmtNum(i.rxPackets, isEn)} pkts)</td>
              <td class="mono">${escapeHtml(formatBytesHuman(i.txBytes))} (${fmtNum(i.txPackets, isEn)} pkts)</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="12" class="empty">${escapeHtml(isEn ? 'No network interfaces returned.' : 'اطلاعات کارت شبکه‌ای دریافت نشد.')}</td></tr>`;

    return {
      chartTitle: isEn ? 'Interface Total Traffic (RX / TX)' : 'ترافیک تجمعی کارت‌های شبکه (دریافت / ارسال)',
      chartHtml,
      bodyHtml: `
        <div class="kpi-grid">
          <div class="kpi"><span class="kpi-label">${isEn ? 'Interfaces (UP / Total)' : 'کارت‌ها (فعال / کل)'}</span><span class="kpi-val text-cyan">${fmtNum(upCnt, isEn)} / ${fmtNum(ifaces.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Total RX' : 'مجموع دریافت (RX)'}</span><span class="kpi-val text-emerald">${escapeHtml(formatBytesHuman(totalRx))}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Total TX' : 'مجموع ارسال (TX)'}</span><span class="kpi-val text-cyan">${escapeHtml(formatBytesHuman(totalTx))}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Active Stack' : 'پشته شبکه فعال'}</span><span class="kpi-val">${escapeHtml(stack?.activeStack || '—')}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Default Gateway' : 'دروازه پیش‌فرض'}</span><span class="kpi-val mono">${escapeHtml(stack?.defaultGateway || '—')}</span></div>
        </div>
        ${
          stack
            ? `<div class="card">
                <div class="card-head"><h3>${isEn ? 'Linux Network Stack & DNS Configuration' : 'پیکربندی پشته شبکه و DNS لینوکس'}</h3></div>
                <div class="meta-grid">
                  <div><span>${isEn ? 'DNS Manager' : 'مدیریت DNS'}:</span> <strong>${escapeHtml(stack.dnsManager)}</strong></div>
                  <div><span>${isEn ? 'Effective DNS' : 'سرورهای DNS فعال'}:</span> <strong class="mono">${escapeHtml((stack.effectiveDns || []).join(', ') || '—')}</strong></div>
                  <div><span>${isEn ? 'Default Interface' : 'کارت مسیر پیش‌فرض'}:</span> <strong class="mono">${escapeHtml(stack.defaultInterface || '—')}</strong></div>
                  <div><span>${isEn ? 'Management Interface' : 'اینترفیس مدیریتی'}:</span> <strong class="mono">${escapeHtml(stack.managementInterface || '—')}</strong></div>
                  <div><span>${isEn ? 'Init System' : 'سیستم Init'}:</span> <strong class="mono">${escapeHtml(stack.initSystem || '—')}</strong></div>
                  <div><span>${isEn ? 'Config Files' : 'فایل‌های پیکربندی'}:</span> <strong class="mono">${escapeHtml((stack.configFiles || []).join(', ') || '—')}</strong></div>
                </div>
              </div>`
            : ''
        }
        <div class="card">
          <div class="card-head"><h3>${isEn ? 'Network Interfaces Inventory' : 'جدول مشخصات کارت‌های شبکه سیستم'} (${fmtNum(ifaces.length, isEn)})</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr>
                <th>${isEn ? 'Interface' : 'کارت شبکه'}</th>
                <th>${isEn ? 'State' : 'وضعیت'}</th>
                <th>${isEn ? 'Type' : 'نوع'}</th>
                <th>IPv4 / CIDR</th>
                <th>${isEn ? 'Gateway' : 'گیت‌وی'}</th>
                <th>${isEn ? 'Mode' : 'حالت IP'}</th>
                <th>MAC</th>
                <th>MTU</th>
                <th>${isEn ? 'Speed' : 'سرعت'}</th>
                <th>${isEn ? 'Driver' : 'درایور'}</th>
                <th>RX</th>
                <th>TX</th>
              </tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      `,
    };
  }

  if (tab === 'disks') {
    const st = input.storageData?.storage || null;
    const filesystems = st?.filesystems || [];
    const physicalDisks = st?.physicalDisks || [];
    const pvs = st?.physicalVolumes || [];
    const vgs = st?.volumeGroups || [];
    const lvs = st?.logicalVolumes || [];

    const chartItems =
      filesystems.length > 0
        ? filesystems.map((fs) => ({
            label: fs.mountPoint || fs.device,
            value: fs.usagePercent || 0,
            displayValue: `${fs.usedSize} / ${fs.totalSize} (${fs.usagePercent}%)`,
            color: fs.usagePercent > 90 ? '#f43f5e' : fs.usagePercent > 75 ? '#f59e0b' : '#06b6d4',
          }))
        : (metrics?.disks || []).map((d) => ({
            label: d.mount,
            value: d.usagePercent,
            displayValue: `${d.usedHuman} / ${d.sizeHuman} (${d.usagePercent}%)`,
            color: d.usagePercent > 90 ? '#f43f5e' : d.usagePercent > 75 ? '#f59e0b' : '#06b6d4',
          }));

    const chartHtml = buildHorizontalBarSvgChart({
      maxValue: 100,
      emptyText: isEn ? 'No mounted filesystems reported' : 'فایل‌سیستم مانت‌شده‌ای یافت نشد',
      items: chartItems,
    });

    const fsRows = filesystems.length
      ? filesystems
          .map(
            (fs) => `<tr class="searchable-row">
              <td class="mono"><strong>${escapeHtml(fs.mountPoint)}</strong></td>
              <td class="mono">${escapeHtml(fs.device)}</td>
              <td class="mono">${escapeHtml(fs.fsType)}</td>
              <td class="mono">${escapeHtml(fs.totalSize)}</td>
              <td class="mono">${escapeHtml(fs.usedSize)}</td>
              <td class="mono">${escapeHtml(fs.freeSize)}</td>
              <td class="mono num"><strong>${fmtNum(fs.usagePercent, isEn)}%</strong></td>
              <td>${fs.isLvm ? `<span class="badge badge-cyan">${escapeHtml(`${fs.vgName || ''}/${fs.lvName || ''}`)}</span>` : '—'}</td>
              <td><span class="badge ${fs.isReadOnly ? 'badge-amber' : 'badge-emerald'}">${escapeHtml(fs.isReadOnly ? (isEn ? 'Read-Only' : 'فقط خواندنی') : fs.status)}</span></td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="9" class="empty">${escapeHtml(isEn ? 'No mounted filesystems found.' : 'فایل‌سیستمی یافت نشد.')}</td></tr>`;

    const diskRows = physicalDisks.length
      ? physicalDisks
          .map(
            (d) => `<tr class="searchable-row">
              <td class="mono"><strong>${escapeHtml(d.name)}</strong></td>
              <td class="mono">${escapeHtml(d.size)}</td>
              <td>${escapeHtml(d.mediaType)}</td>
              <td class="mono">${escapeHtml(d.transport || '—')}</td>
              <td>${escapeHtml(d.model || '—')}</td>
              <td class="mono">${escapeHtml(d.serial || '—')}</td>
              <td class="mono num">${fmtNum(d.partitionCount, isEn)}</td>
              <td>${
                d.isInLvm
                  ? `<span class="badge badge-cyan">LVM</span>`
                  : d.isAvailable
                  ? `<span class="badge badge-emerald">${isEn ? 'Available' : 'آزاد / جدید'}</span>`
                  : `<span class="badge badge-slate">${isEn ? 'In Use' : 'در حال استفاده'}</span>`
              }</td>
              <td>${escapeHtml(d.health || '—')}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="9" class="empty">${escapeHtml(isEn ? 'No physical block disks found.' : 'دیسک فیزیکی یافت نشد.')}</td></tr>`;

    const lvRows = lvs.length
      ? lvs
          .map(
            (lv) => `<tr class="searchable-row">
              <td class="mono"><strong>${escapeHtml(lv.name)}</strong></td>
              <td class="mono">${escapeHtml(lv.vgName)}</td>
              <td class="mono">${escapeHtml(lv.path)}</td>
              <td class="mono">${escapeHtml(lv.size)}</td>
              <td class="mono">${escapeHtml(lv.mountPoint || '—')}</td>
              <td class="mono">${escapeHtml(lv.fsType || '—')}</td>
              <td class="mono">${escapeHtml(lv.usagePercent !== undefined ? `${lv.usagePercent}%` : '—')}</td>
              <td>${escapeHtml(lv.status)}</td>
            </tr>`
          )
          .join('')
      : '';

    return {
      chartTitle: isEn ? 'Filesystems & Disk Capacity Utilization (%)' : 'درصد اشغال فایل‌سیستم‌ها و دیسک‌ها',
      chartHtml,
      bodyHtml: `
        <div class="kpi-grid">
          <div class="kpi"><span class="kpi-label">${isEn ? 'Physical Disks' : 'دیسک‌های فیزیکی'}</span><span class="kpi-val text-cyan">${fmtNum(physicalDisks.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Mounted Filesystems' : 'فایل‌سیستم‌های مانت'}</span><span class="kpi-val text-emerald">${fmtNum(filesystems.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Physical Volumes (PV)' : 'حجم‌های فیزیکی (PV)'}</span><span class="kpi-val">${fmtNum(pvs.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Volume Groups (VG)' : 'گروه‌های حجمی (VG)'}</span><span class="kpi-val">${fmtNum(vgs.length, isEn)}</span></div>
          <div class="kpi"><span class="kpi-label">${isEn ? 'Logical Volumes (LV)' : 'حجم‌های منطقی (LV)'}</span><span class="kpi-val">${fmtNum(lvs.length, isEn)}</span></div>
        </div>
        <div class="card">
          <div class="card-head"><h3>${isEn ? 'Physical Block Disks' : 'دیسک‌های فیزیکی و درایوها'} (${fmtNum(physicalDisks.length, isEn)})</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr>
                <th>${isEn ? 'Device' : 'نام دیسک'}</th>
                <th>${isEn ? 'Size' : 'ظرفیت'}</th>
                <th>${isEn ? 'Media' : 'نوع رسانه'}</th>
                <th>${isEn ? 'Bus / Transport' : 'باس'}</th>
                <th>${isEn ? 'Model' : 'مدل'}</th>
                <th>${isEn ? 'Serial' : 'سریال'}</th>
                <th>${isEn ? 'Partitions' : 'پارتیشن‌ها'}</th>
                <th>${isEn ? 'Allocation' : 'تخصیص'}</th>
                <th>${isEn ? 'Health' : 'سلامت'}</th>
              </tr></thead>
              <tbody>${diskRows}</tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h3>${isEn ? 'Mounted Filesystems & Partitions' : 'فایل‌سیستم‌ها و پارتیشن‌های مانت‌شده'} (${fmtNum(filesystems.length, isEn)})</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr>
                <th>${isEn ? 'Mount Point' : 'نقطه مانت'}</th>
                <th>${isEn ? 'Device' : 'دستگاه'}</th>
                <th>${isEn ? 'FS Type' : 'نوع فایل‌سیستم'}</th>
                <th>${isEn ? 'Total' : 'کل فضا'}</th>
                <th>${isEn ? 'Used' : 'مصرف‌شده'}</th>
                <th>${isEn ? 'Free' : 'آزاد'}</th>
                <th>${isEn ? 'Usage %' : 'درصد مصرف'}</th>
                <th>LVM</th>
                <th>${isEn ? 'Status' : 'وضعیت'}</th>
              </tr></thead>
              <tbody>${fsRows}</tbody>
            </table>
          </div>
        </div>
        ${
          lvs.length > 0
            ? `<div class="card">
                <div class="card-head"><h3>${isEn ? 'LVM Logical Volumes (LV)' : 'حجم‌های منطقی LVM'} (${fmtNum(lvs.length, isEn)})</h3></div>
                <div class="table-wrap">
                  <table>
                    <thead><tr>
                      <th>LV</th><th>VG</th><th>${isEn ? 'Path' : 'مسیر'}</th><th>${isEn ? 'Size' : 'حجم'}</th><th>${isEn ? 'Mount' : 'مانت'}</th><th>FS</th><th>${isEn ? 'Usage' : 'مصرف'}</th><th>${isEn ? 'Status' : 'وضعیت'}</th>
                    </tr></thead>
                    <tbody>${lvRows}</tbody>
                  </table>
                </div>
              </div>`
            : ''
        }
      `,
    };
  }

  // logs
  const logsSnap = input.logsData;
  const resp = logsSnap?.logsResponse;
  const logs = logsSnap?.filteredLogs || resp?.logs || [];
  const errCnt = logs.filter((l) => l.level === 'error' || l.level === 'critical' || l.level === 'alert' || l.level === 'emergency').length;
  const warnCnt = logs.filter((l) => l.level === 'warning').length;
  const infoCnt = logs.length - errCnt - warnCnt;

  const chartHtml = buildHorizontalBarSvgChart({
    emptyText: isEn ? 'No log entries available' : 'رکورد لاگی یافت نشد',
    items: [
      { label: isEn ? 'Errors / Critical' : 'خطا و بحرانی', value: errCnt, displayValue: fmtNum(errCnt, isEn), color: '#f43f5e' },
      { label: isEn ? 'Warnings' : 'هشدارها (Warning)', value: warnCnt, displayValue: fmtNum(warnCnt, isEn), color: '#f59e0b' },
      { label: isEn ? 'Info / Notice / Debug' : 'اطلاعات و عادی', value: infoCnt, displayValue: fmtNum(infoCnt, isEn), color: '#06b6d4' },
    ],
  });

  const logRows = logs.length
    ? logs
        .map((l, idx) => {
          const lvl = (l.level || 'info').toLowerCase();
          const badgeCls =
            lvl === 'error' || lvl === 'critical' || lvl === 'alert' || lvl === 'emergency'
              ? 'badge-rose'
              : lvl === 'warning'
              ? 'badge-amber'
              : 'badge-cyan';
          return `<tr class="searchable-row">
            <td class="mono num">${idx + 1}</td>
            <td class="mono">${escapeHtml(l.timestamp || '—')}</td>
            <td><span class="badge ${badgeCls}">${escapeHtml(lvl.toUpperCase())}</span></td>
            <td class="mono">${escapeHtml(l.service || '—')}</td>
            <td class="mono">${escapeHtml(l.hostname || '—')}</td>
            <td class="mono">${escapeHtml(l.message || l.raw)}</td>
          </tr>`;
        })
        .join('')
    : `<tr><td colspan="6" class="empty">${escapeHtml(isEn ? 'No log entries matched.' : 'لاگی یافت نشد.')}</td></tr>`;

  return {
    chartTitle: isEn ? 'Log Severity Distribution' : 'توزیع سطح اهمیت لاگ‌ها',
    chartHtml,
    bodyHtml: `
      <div class="kpi-grid">
        <div class="kpi"><span class="kpi-label">${isEn ? 'Log Category' : 'دسته لاگ'}</span><span class="kpi-val text-cyan">${escapeHtml(logsSnap?.selectedCategory || resp?.category || 'journal')}</span></div>
        <div class="kpi"><span class="kpi-label">${isEn ? 'Total Lines Exported' : 'تعداد خطوط خروجی'}</span><span class="kpi-val">${fmtNum(logs.length, isEn)}</span></div>
        <div class="kpi"><span class="kpi-label">${isEn ? 'Errors / Critical' : 'تعداد خطاها'}</span><span class="kpi-val text-rose">${fmtNum(errCnt, isEn)}</span></div>
        <div class="kpi"><span class="kpi-label">${isEn ? 'Warnings' : 'تعداد هشدارها'}</span><span class="kpi-val text-amber">${fmtNum(warnCnt, isEn)}</span></div>
        <div class="kpi"><span class="kpi-label">${isEn ? 'Source File / Path' : 'مسیر فایل لاگ'}</span><span class="kpi-val mono">${escapeHtml(resp?.filePath || 'systemd-journal')}</span></div>
      </div>
      <div class="card">
        <div class="card-head"><h3>${isEn ? 'Linux System & Service Log Entries' : 'فهرست رکوردهای لاگ سیستم و سرویس‌ها'} (${fmtNum(logs.length, isEn)})</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr>
              <th>#</th>
              <th>${isEn ? 'Timestamp' : 'زمان'}</th>
              <th>${isEn ? 'Level' : 'سطح'}</th>
              <th>${isEn ? 'Service' : 'سرویس'}</th>
              <th>${isEn ? 'Host' : 'هاست'}</th>
              <th>${isEn ? 'Message' : 'پیام لاگ'}</th>
            </tr></thead>
            <tbody>${logRows}</tbody>
          </table>
        </div>
      </div>
    `,
  };
}

// ============================================================================
// MAIN HTML BUILDER & DOWNLOADER
// ============================================================================

export function buildLinuxServerTabReportHtml(input: LinuxTabExportInput): string {
  const { tab, server, metrics, sysInfo, history, isEn, isLightMode } = input;
  const tabLabel = getLinuxTabReportLabel(tab, isEn);
  const title = isEn
    ? `${server.name} — ${tabLabel} Report`
    : `گزارش ${tabLabel} — ${server.name}`;

  const distro = sysInfo?.distro || metrics?.os?.distro || server.os_distro || 'Linux';
  const kernel = sysInfo?.kernelRelease || metrics?.os?.kernel || '—';
  const arch = sysInfo?.arch || metrics?.os?.arch || 'x86_64';
  const hostname = metrics?.hostname || sysInfo?.hostname || server.hostname || server.ip;
  const uptime = metrics?.uptimeFormatted || sysInfo?.uptime || '—';

  const cpuPct = metrics?.cpu?.usagePercent ?? 0;
  const ramPct = metrics?.memory?.usagePercent ?? 0;
  const swapPct = metrics?.memory?.swapUsagePercent ?? 0;
  const maxDiskPct =
    metrics?.disks && metrics.disks.length > 0
      ? Math.max(...metrics.disks.map((d) => d.usagePercent || 0))
      : 0;

  const timelineSvg = buildTimelineSvgChart(history, isEn);
  const overviewResourcesChart = buildHorizontalBarSvgChart({
    maxValue: 100,
    emptyText: isEn ? 'Live metrics unavailable' : 'متریک‌های زنده در دسترس نیست',
    items: metrics
      ? [
          {
            label: isEn ? `CPU (${metrics.cpu.cores} vCPU)` : `پردازنده (${metrics.cpu.cores} هسته)`,
            value: cpuPct,
            displayValue: `${cpuPct}%`,
            color: cpuPct > 85 ? '#f43f5e' : cpuPct > 65 ? '#f59e0b' : '#06b6d4',
          },
          {
            label: isEn ? `RAM (${metrics.memory.usedHuman}/${metrics.memory.totalHuman})` : `رم (${metrics.memory.usedHuman})`,
            value: ramPct,
            displayValue: `${ramPct}%`,
            color: ramPct > 85 ? '#f43f5e' : ramPct > 70 ? '#f59e0b' : '#10b981',
          },
          {
            label: isEn ? 'Virtual Swap' : 'حافظه Swap',
            value: swapPct,
            displayValue: `${swapPct}%`,
            color: swapPct > 70 ? '#f43f5e' : '#8b5cf6',
          },
          ...(metrics.disks || []).slice(0, 4).map((d) => ({
            label: `${isEn ? 'Disk' : 'دیسک'} ${d.mount}`,
            value: d.usagePercent,
            displayValue: `${d.usagePercent}% (${d.usedHuman}/${d.sizeHuman})`,
            color: d.usagePercent > 90 ? '#f43f5e' : d.usagePercent > 75 ? '#f59e0b' : '#3b82f6',
          })),
        ]
      : [],
  });

  const tabSection = buildTabSpecificHtml(input);

  const topProcessRows = (metrics?.processes || []).slice(0, 8).map(
    (p) => `<tr>
      <td class="mono num">${escapeHtml(p.pid)}</td>
      <td class="mono">${escapeHtml(p.user)}</td>
      <td class="mono num">${escapeHtml(p.cpuPercent)}%</td>
      <td class="mono num">${escapeHtml(p.memPercent)}%</td>
      <td class="mono">${escapeHtml(p.command)}</td>
    </tr>`
  ).join('');

  return `<!doctype html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${isEn ? 'ltr' : 'rtl'}" data-theme="${isLightMode ? 'light' : 'dark'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --bg: #070d19;
      --bg-card: #0f172a;
      --bg-soft: rgba(15, 23, 42, 0.72);
      --border: rgba(148, 163, 184, 0.22);
      --text: #f1f5f9;
      --text-muted: #94a3b8;
      --th-bg: #0b1324;
      --row-hover: rgba(6, 182, 212, 0.08);
    }
    html[data-theme="light"] {
      --bg: #f1f5f9;
      --bg-card: #ffffff;
      --bg-soft: #f8fafc;
      --border: #cbd5e1;
      --text: #0f172a;
      --text-muted: #475569;
      --th-bg: #f1f5f9;
      --row-hover: rgba(6, 182, 212, 0.06);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: ${isEn ? "'Inter', 'Segoe UI', system-ui, sans-serif" : "'Vazirmatn', 'Tahoma', 'Segoe UI', system-ui, sans-serif"};
      font-size: 13px;
      line-height: 1.55;
    }
    .page { max-width: 1520px; margin: 0 auto; padding: 20px 22px 52px; display: flex; flex-direction: column; gap: 18px; }
    .hero {
      border-radius: 18px; padding: 20px 24px;
      background: linear-gradient(135deg, #0891b2, #0f766e);
      color: #fff; box-shadow: 0 12px 28px rgba(15, 23, 42, 0.35);
      display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 16px;
    }
    .hero h1 { margin: 0; font-size: 20px; font-weight: 800; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .hero-badge { padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background: rgba(255,255,255,0.2); border: 1px solid rgba(255,255,255,0.34); }
    .hero-meta { margin-top: 8px; display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; color: rgba(255,255,255,0.94); }
    .hero-chip { padding: 3px 10px; border-radius: 8px; background: rgba(15,23,42,0.26); border: 1px solid rgba(255,255,255,0.2); font-family: monospace; font-size: 11px; }
    .hero-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .btn {
      border: 1px solid rgba(255,255,255,0.35); background: rgba(15,23,42,0.28); color: #fff;
      padding: 7px 13px; border-radius: 10px; font-size: 12px; font-weight: 600; cursor: pointer; font-family: inherit;
    }
    .btn:hover { background: rgba(15,23,42,0.45); }
    .section-title {
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;
      padding: 8px 14px; border-radius: 12px; border: 1px solid var(--border); background: var(--bg-card);
    }
    .section-title h2 { margin: 0; font-size: 15px; font-weight: 800; }
    .section-sub { font-size: 11px; color: var(--text-muted); }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 12px; }
    .kpi { background: var(--bg-card); border: 1px solid var(--border); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }
    .kpi-label { font-size: 11px; color: var(--text-muted); font-weight: 600; }
    .kpi-val { font-size: 18px; font-weight: 800; font-family: monospace; }
    .kpi-sub { font-size: 11px; color: var(--text-muted); font-family: monospace; }
    .bar-bg { width: 100%; height: 6px; border-radius: 999px; background: rgba(148,163,184,0.22); overflow: hidden; margin-top: 4px; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px; }
    .card { background: var(--bg-card); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; }
    .card-head {
      padding: 12px 16px; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .card-head h3 { margin: 0; font-size: 13.5px; font-weight: 700; }
    .card-body { padding: 14px 16px; }
    .chart-empty { padding: 28px 12px; text-align: center; color: var(--text-muted); font-size: 12px; }
    .hbar-list { display: flex; flex-direction: column; gap: 10px; }
    .hbar-row {
      display: grid;
      grid-template-columns: minmax(120px, 185px) minmax(90px, 1fr) auto;
      align-items: center;
      gap: 10px;
      font-size: 12px;
    }
    .hbar-label {
      color: var(--text);
      font-weight: 600;
      text-align: start;
      line-height: 1.4;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .hbar-track {
      width: 100%;
      height: 12px;
      border-radius: 999px;
      background: rgba(148, 163, 184, 0.18);
      overflow: hidden;
    }
    .hbar-fill { height: 100%; border-radius: 999px; }
    .hbar-val {
      color: var(--text-muted);
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      direction: ltr;
      text-align: ${isEn ? 'right' : 'left'};
      white-space: nowrap;
    }
    @media (max-width: 560px) {
      .hbar-row { grid-template-columns: 1fr auto; gap: 6px 10px; }
      .hbar-track { grid-column: 1 / -1; }
    }
    .legend { display: flex; align-items: center; gap: 14px; font-size: 11px; color: var(--text-muted); font-family: monospace; }
    .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-inline-end: 5px; }
    .meta-grid { padding: 14px 16px; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; font-size: 12px; }
    .meta-grid > div { padding: 8px 10px; border-radius: 10px; background: var(--bg-soft); border: 1px solid var(--border); }
    .meta-grid span { color: var(--text-muted); font-size: 11px; display: block; }
    .table-wrap { width: 100%; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 9px 12px; border-bottom: 1px solid var(--border); text-align: start; vertical-align: top; }
    th { background: var(--th-bg); font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; color: var(--text-muted); white-space: nowrap; }
    tbody tr:hover { background: var(--row-hover); }
    .empty { text-align: center; padding: 24px; color: var(--text-muted); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11.5px; word-break: break-word; }
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700; white-space: nowrap; }
    .badge-emerald { background: rgba(16,185,129,0.18); color: #10b981; border: 1px solid rgba(16,185,129,0.35); }
    .badge-rose { background: rgba(244,63,94,0.18); color: #f43f5e; border: 1px solid rgba(244,63,94,0.35); }
    .badge-amber { background: rgba(245,158,11,0.18); color: #f59e0b; border: 1px solid rgba(245,158,11,0.35); }
    .badge-cyan { background: rgba(6,182,212,0.18); color: #06b6d4; border: 1px solid rgba(6,182,212,0.35); }
    .badge-slate { background: rgba(148,163,184,0.18); color: #94a3b8; border: 1px solid rgba(148,163,184,0.35); }
    .text-cyan { color: #06b6d4; }
    .text-emerald { color: #10b981; }
    .text-rose { color: #f43f5e; }
    .text-amber { color: #f59e0b; }
    .search-bar {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
    }
    .search-input {
      background: var(--bg-card); color: var(--text); border: 1px solid var(--border);
      border-radius: 10px; padding: 7px 12px; font-size: 12px; min-width: 240px; font-family: inherit;
    }
    @media print {
      .no-print { display: none !important; }
      body { background: #fff !important; color: #0f172a !important; }
      .page { padding: 0; max-width: none; }
      .card, .kpi { break-inside: avoid; border-color: #cbd5e1 !important; }
      .hbar-fill, .bar-fill, .badge, .hero { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="page">
    <header class="hero">
      <div>
        <h1>
          <span>${escapeHtml(server.name)}</span>
          <span class="hero-badge">${escapeHtml(tabLabel)}</span>
        </h1>
        <div class="hero-meta">
          <span class="hero-chip">${escapeHtml(server.ip)}:${escapeHtml(server.ssh_port || 22)}</span>
          <span class="hero-chip">${escapeHtml(hostname)}</span>
          <span class="hero-chip">${escapeHtml(distro)}</span>
          <span class="hero-chip">Kernel: ${escapeHtml(kernel)} (${escapeHtml(arch)})</span>
          <span class="hero-chip">${isEn ? 'Uptime' : 'آپ‌تایم'}: ${escapeHtml(uptime)}</span>
          <span class="hero-chip">${isEn ? 'Generated' : 'تاریخ گزارش'}: ${escapeHtml(fmtNow(isEn))}</span>
        </div>
      </div>
      <div class="hero-actions no-print">
        <button class="btn" onclick="toggleTheme()">${isEn ? 'Toggle Theme' : 'تغییر تم تیره/روشن'}</button>
        <button class="btn" onclick="window.print()">${isEn ? 'Print / Save PDF' : 'چاپ / ذخیره PDF'}</button>
      </div>
    </header>

    <!-- SECTION 1: ALWAYS OVERVIEW & CHARTS AT TOP -->
    <div class="section-title">
      <div>
        <h2>${isEn ? '1. System Overview & Live Telemetry Charts' : '۱. نمای کلی سرور و نمودارهای زنده منابع'}</h2>
        <span class="section-sub">${isEn ? 'Real-time processor, memory, swap, storage, and process telemetry snapshot' : 'خلاصه وضعیت پردازنده، حافظه رم، سواپ، دیسک‌ها و پردازش‌های لحظه‌ای سرور'}</span>
      </div>
    </div>

    ${
      metrics
        ? `<div class="kpi-grid">
            <div class="kpi">
              <span class="kpi-label">${isEn ? 'CPU Utilization' : 'مصرف پردازنده (CPU)'}</span>
              <span class="kpi-val text-cyan">${fmtNum(cpuPct, isEn)}%</span>
              <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, cpuPct)}%;background:${cpuPct > 85 ? '#f43f5e' : cpuPct > 65 ? '#f59e0b' : '#06b6d4'}"></div></div>
              <span class="kpi-sub">${fmtNum(metrics.cpu.cores, isEn)} Cores • Load: ${escapeHtml(metrics.cpu.loadAvg.join(', '))}</span>
            </div>
            <div class="kpi">
              <span class="kpi-label">${isEn ? 'Physical Memory (RAM)' : 'حافظه فیزیکی (RAM)'}</span>
              <span class="kpi-val text-emerald">${fmtNum(ramPct, isEn)}%</span>
              <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, ramPct)}%;background:${ramPct > 85 ? '#f43f5e' : ramPct > 70 ? '#f59e0b' : '#10b981'}"></div></div>
              <span class="kpi-sub">${escapeHtml(metrics.memory.usedHuman)} / ${escapeHtml(metrics.memory.totalHuman)} (Free: ${escapeHtml(metrics.memory.freeHuman)})</span>
            </div>
            <div class="kpi">
              <span class="kpi-label">${isEn ? 'Virtual Swap' : 'حافظه مجازی (Swap)'}</span>
              <span class="kpi-val">${fmtNum(swapPct, isEn)}%</span>
              <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, swapPct)}%;background:#8b5cf6"></div></div>
              <span class="kpi-sub">${metrics.memory.swapTotalBytes > 0 ? `${escapeHtml(metrics.memory.swapUsedHuman)} / ${escapeHtml(metrics.memory.swapTotalHuman)}` : (isEn ? 'No Swap' : 'بدون سواپ')}</span>
            </div>
            <div class="kpi">
              <span class="kpi-label">${isEn ? 'Peak Mount Usage' : 'بیشترین اشغال پارتیشن'}</span>
              <span class="kpi-val ${maxDiskPct > 90 ? 'text-rose' : maxDiskPct > 75 ? 'text-amber' : 'text-cyan'}">${fmtNum(maxDiskPct, isEn)}%</span>
              <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, maxDiskPct)}%;background:${maxDiskPct > 90 ? '#f43f5e' : '#3b82f6'}"></div></div>
              <span class="kpi-sub">${fmtNum(metrics.disks.length, isEn)} ${isEn ? 'Mounts' : 'پارتیشن'} • ${fmtNum(metrics.networks.length, isEn)} ${isEn ? 'NICs' : 'کارت شبکه'}</span>
            </div>
          </div>`
        : `<div class="card"><div class="card-body">${escapeHtml(isEn ? 'Live host telemetry was unreachable or requires authentication during export.' : 'متریک‌های لحظه‌ای سرور در زمان خروجی در دسترس نبود یا نیازمند احراز هویت است.')}</div></div>`
    }

    <div class="charts-grid">
      <div class="card">
        <div class="card-head">
          <h3>${isEn ? 'CPU & Memory Live Telemetry Timeline' : 'نمودار روند زنده پردازنده و حافظه رم'}</h3>
          <div class="legend">
            <span><i class="dot" style="background:#06b6d4"></i>CPU%</span>
            <span><i class="dot" style="background:#10b981"></i>RAM%</span>
          </div>
        </div>
        <div class="card-body">${timelineSvg}</div>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>${isEn ? 'Resource Saturation Overview' : 'نمودار وضعیت اشغال منابع سیستم'}</h3>
        </div>
        <div class="card-body">${overviewResourcesChart}</div>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>${escapeHtml(tabSection.chartTitle)}</h3>
        </div>
        <div class="card-body">${tabSection.chartHtml}</div>
      </div>
    </div>

    ${
      topProcessRows
        ? `<div class="card">
            <div class="card-head"><h3>${isEn ? 'Top Active Processes Snapshot' : 'نمای سریع پردازش‌های پرمصرف'}</h3></div>
            <div class="table-wrap">
              <table>
                <thead><tr>
                  <th>PID</th>
                  <th>${isEn ? 'User' : 'کاربر'}</th>
                  <th>CPU %</th>
                  <th>MEM %</th>
                  <th>${isEn ? 'Command' : 'دستور'}</th>
                </tr></thead>
                <tbody>${topProcessRows}</tbody>
              </table>
            </div>
          </div>`
        : ''
    }

    <!-- SECTION 2: TAB-SPECIFIC DETAILED REPORT -->
    <div class="section-title">
      <div>
        <h2>${isEn ? `2. ${tabLabel} — Detailed Report` : `۲. گزارش تفصیلی بخش ${tabLabel}`}</h2>
        <span class="section-sub">${isEn ? 'Authentic live telemetry and records collected from the target Linux host' : 'داده‌ها و سوابق واقعی دریافت‌شده از سرور لینوکس'}</span>
      </div>
      <div class="search-bar no-print">
        <input id="reportFilter" class="search-input" type="search" oninput="filterRows(this.value)" placeholder="${escapeHtml(isEn ? 'Filter rows in report...' : 'جستجو در ردیف‌های گزارش...')}" />
      </div>
    </div>

    ${tabSection.bodyHtml}
  </div>
  <script>
    function toggleTheme() {
      var el = document.documentElement;
      el.setAttribute('data-theme', el.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
    }
    function filterRows(q) {
      var term = String(q || '').toLowerCase().trim();
      var rows = document.querySelectorAll('tr.searchable-row');
      for (var i = 0; i < rows.length; i++) {
        var txt = (rows[i].textContent || '').toLowerCase();
        rows[i].style.display = !term || txt.indexOf(term) !== -1 ? '' : 'none';
      }
    }
  </script>
</body>
</html>`;
}

export function exportLinuxServerTabHtml(input: LinuxTabExportInput): void {
  const html = buildLinuxServerTabReportHtml(input);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const dateStamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const filename = `${sanitizeFilenameSegment(input.server.name)}-${input.tab}-report-${dateStamp}.html`;
  triggerFileDownload(blob, filename);
}

// ============================================================================
// CSV BUILDER & DOWNLOADER (OVERVIEW + CHARTS SNAPSHOT FIRST, THEN TAB DATA)
// ============================================================================

export function exportLinuxServerTabCsv(input: LinuxTabExportInput): void {
  const { tab, server, metrics, sysInfo, history, isEn } = input;
  const rows: string[][] = [];
  const tabLabel = getLinuxTabReportLabel(tab, isEn);

  // SECTION 1: SYSTEM OVERVIEW & TIMELINE CHART SAMPLES FIRST
  rows.push([isEn ? '=== 1. SYSTEM OVERVIEW & TELEMETRY SUMMARY ===' : '=== ۱. نمای کلی سیستم و خلاصه متریک‌های زنده ===']);
  rows.push([isEn ? 'Report Type' : 'نوع گزارش', tabLabel]);
  rows.push([isEn ? 'Server Name' : 'نام سرور', server.name]);
  rows.push([isEn ? 'Host / Port' : 'آدرس و پورت', `${server.ip}:${server.ssh_port || 22}`]);
  rows.push([isEn ? 'Hostname' : 'نام هاست', metrics?.hostname || sysInfo?.hostname || server.hostname || server.ip]);
  rows.push([isEn ? 'Linux Distribution' : 'توزیع لینوکس', sysInfo?.distro || metrics?.os?.distro || server.os_distro || 'Linux']);
  rows.push([isEn ? 'Kernel Release' : 'نسخه کرنل', sysInfo?.kernelRelease || metrics?.os?.kernel || '—']);
  rows.push([isEn ? 'Architecture' : 'معماری', sysInfo?.arch || metrics?.os?.arch || '—']);
  rows.push([isEn ? 'Uptime' : 'آپ‌تایم', metrics?.uptimeFormatted || sysInfo?.uptime || '—']);
  rows.push([isEn ? 'Generated At' : 'زمان خروجی', fmtNow(isEn)]);

  if (metrics) {
    rows.push([isEn ? 'CPU Usage %' : 'مصرف پردازنده %', `${metrics.cpu.usagePercent}%`, `${metrics.cpu.cores} Cores`, `Load: ${metrics.cpu.loadAvg.join(', ')}`]);
    rows.push([isEn ? 'RAM Usage %' : 'مصرف رم %', `${metrics.memory.usagePercent}%`, `${metrics.memory.usedHuman} / ${metrics.memory.totalHuman}`, `Free: ${metrics.memory.freeHuman}`]);
    rows.push([isEn ? 'Swap Usage %' : 'مصرف سواپ %', `${metrics.memory.swapUsagePercent}%`, `${metrics.memory.swapUsedHuman} / ${metrics.memory.swapTotalHuman}`]);
  }
  rows.push([]);

  if (history.length > 0) {
    rows.push([isEn ? '--- Overview Timeline Chart Data (CPU & RAM) ---' : '--- داده‌های نمودار روند زنده (CPU و RAM) ---']);
    rows.push([isEn ? 'Time' : 'زمان', 'CPU %', 'RAM %']);
    for (const h of history) {
      rows.push([h.timeStr, String(h.cpu), String(h.memory)]);
    }
    rows.push([]);
  }

  if (metrics?.disks?.length) {
    rows.push([isEn ? '--- Overview Disks Snapshot ---' : '--- نمای کلی دیسک‌ها ---']);
    rows.push([isEn ? 'Mount' : 'نقطه مانت', isEn ? 'Filesystem' : 'فایل‌سیستم', isEn ? 'Total' : 'کل', isEn ? 'Used' : 'مصرف‌شده', isEn ? 'Available' : 'آزاد', isEn ? 'Usage %' : 'درصد مصرف']);
    for (const d of metrics.disks) {
      rows.push([d.mount, d.filesystem, d.sizeHuman, d.usedHuman, d.availHuman, `${d.usagePercent}%`]);
    }
    rows.push([]);
  }

  if (metrics?.processes?.length) {
    rows.push([isEn ? '--- Overview Top Processes ---' : '--- نمای کلی پردازش‌های پرمصرف ---']);
    rows.push(['PID', isEn ? 'User' : 'کاربر', 'CPU %', 'MEM %', isEn ? 'Command' : 'دستور']);
    for (const p of metrics.processes.slice(0, 10)) {
      rows.push([String(p.pid), p.user, String(p.cpuPercent), String(p.memPercent), p.command]);
    }
    rows.push([]);
  }

  // SECTION 2: TAB-SPECIFIC REPORT
  rows.push([isEn ? `=== 2. ${tabLabel.toUpperCase()} ===` : `=== ۲. گزارش تفصیلی ${tabLabel} ===`]);

  if (tab === 'users') {
    const snap = input.usersData;
    const sessions = snap?.loggedInUsers || [];
    const users = snap?.filteredSystemUsers || snap?.systemUsers || [];
    const groups = snap?.filteredGroups || snap?.systemGroups || [];

    rows.push([isEn ? '--- Active Terminal Sessions ---' : '--- نشست‌های فعال ---']);
    rows.push([isEn ? 'User' : 'کاربر', 'TTY', isEn ? 'From' : 'مبدأ', isEn ? 'Login Time' : 'زمان ورود', isEn ? 'Idle' : 'بیکاری', isEn ? 'Command' : 'دستور']);
    for (const s of sessions) {
      rows.push([s.user, s.tty, s.from || '—', s.loginTime, s.idleTime, s.what || '—']);
    }
    rows.push([]);

    rows.push([isEn ? '--- System Users ---' : '--- کاربران سیستم ---']);
    rows.push([isEn ? 'Username' : 'نام کاربری', 'UID', 'GID', isEn ? 'Type' : 'نوع', isEn ? 'Locked' : 'قفل‌شده', isEn ? 'Expired' : 'منقضی', isEn ? 'Primary Group' : 'گروه اصلی', isEn ? 'Groups' : 'گروه‌ها', 'Shell', 'Home']);
    for (const u of users) {
      rows.push([
        u.username,
        String(u.uid),
        String(u.gid),
        u.uid === 0 ? 'Root' : u.isSystem ? 'System' : 'Human',
        u.isLocked ? 'Yes' : 'No',
        u.isExpired ? 'Yes' : 'No',
        u.primaryGroup || '',
        (u.groups || []).join('; '),
        u.shell,
        u.homeDir,
      ]);
    }
    rows.push([]);

    rows.push([isEn ? '--- System Groups ---' : '--- گروه‌های سیستم ---']);
    rows.push([isEn ? 'Group Name' : 'نام گروه', 'GID', isEn ? 'Members' : 'اعضا']);
    for (const g of groups) {
      rows.push([g.name, String(g.gid), g.members.join('; ')]);
    }
  } else if (tab === 'cron') {
    const snap = input.cronData;
    const jobs = snap?.filteredJobs || snap?.overview?.jobs || [];
    rows.push([isEn ? 'Status' : 'وضعیت', isEn ? 'User' : 'کاربر', isEn ? 'Schedule' : 'زمان‌بندی', isEn ? 'Command' : 'دستور', isEn ? 'Source' : 'منبع', isEn ? 'Comment' : 'توضیح']);
    for (const j of jobs) {
      rows.push([
        j.isEnabled ? (isEn ? 'Enabled' : 'فعال') : (isEn ? 'Paused' : 'متوقف'),
        j.user,
        j.schedule,
        j.command,
        j.sourceFile || j.source,
        j.comment || '',
      ]);
    }
  } else if (tab === 'services') {
    const snap = input.servicesData;
    const services = snap?.filteredServices || snap?.services || [];
    rows.push([isEn ? 'Service Name' : 'نام سرویس', isEn ? 'Active State' : 'وضعیت اجرا', isEn ? 'Sub State' : 'زیروضعیت', isEn ? 'Boot State' : 'وضعیت بوت', isEn ? 'Watchdog' : 'ناظر خودکار', isEn ? 'Description' : 'توضیحات']);
    for (const s of services) {
      rows.push([
        s.name,
        s.activeState || '',
        s.subState || '',
        s.unitFileState || 'static',
        s.hasWatchdog ? s.watchdogStatus || 'active' : 'off',
        s.description || '',
      ]);
    }
  } else if (tab === 'network') {
    const ifaces = input.networkData?.interfaces || [];
    rows.push([isEn ? 'Interface' : 'کارت شبکه', isEn ? 'State' : 'وضعیت', isEn ? 'Type' : 'نوع', 'IPv4/CIDR', isEn ? 'Gateway' : 'گیت‌وی', isEn ? 'IP Mode' : 'حالت IP', 'MAC', 'MTU', isEn ? 'Speed' : 'سرعت', isEn ? 'Driver' : 'درایور', 'RX Bytes', 'TX Bytes', 'RX Packets', 'TX Packets']);
    for (const i of ifaces) {
      rows.push([
        i.name,
        i.state,
        i.type || '',
        i.ipv4 ? `${i.ipv4}/${i.cidr || 24}` : '',
        i.gateway || '',
        i.ipMode || '',
        i.mac || '',
        String(i.mtu || ''),
        i.speed || '',
        i.driver || '',
        String(i.rxBytes || 0),
        String(i.txBytes || 0),
        String(i.rxPackets || 0),
        String(i.txPackets || 0),
      ]);
    }
  } else if (tab === 'disks') {
    const st = input.storageData?.storage;
    if (st?.physicalDisks?.length) {
      rows.push([isEn ? '--- Physical Disks ---' : '--- دیسک‌های فیزیکی ---']);
      rows.push([isEn ? 'Device' : 'دیسک', isEn ? 'Size' : 'حجم', isEn ? 'Media' : 'نوع', isEn ? 'Transport' : 'باس', isEn ? 'Model' : 'مدل', isEn ? 'Serial' : 'سریال', isEn ? 'Partitions' : 'پارتیشن‌ها', isEn ? 'In LVM' : 'LVM', isEn ? 'Available' : 'آزاد', isEn ? 'Health' : 'سلامت']);
      for (const d of st.physicalDisks) {
        rows.push([
          d.name,
          d.size,
          d.mediaType,
          d.transport || '',
          d.model || '',
          d.serial || '',
          String(d.partitionCount),
          d.isInLvm ? 'Yes' : 'No',
          d.isAvailable ? 'Yes' : 'No',
          d.health || '',
        ]);
      }
      rows.push([]);
    }

    if (st?.filesystems?.length) {
      rows.push([isEn ? '--- Mounted Filesystems ---' : '--- فایل‌سیستم‌های مانت‌شده ---']);
      rows.push([isEn ? 'Mount Point' : 'نقطه مانت', isEn ? 'Device' : 'دستگاه', isEn ? 'FS Type' : 'نوع', isEn ? 'Total' : 'کل', isEn ? 'Used' : 'مصرف', isEn ? 'Free' : 'آزاد', isEn ? 'Usage %' : 'درصد', isEn ? 'Status' : 'وضعیت', 'VG', 'LV']);
      for (const fs of st.filesystems) {
        rows.push([
          fs.mountPoint,
          fs.device,
          fs.fsType,
          fs.totalSize,
          fs.usedSize,
          fs.freeSize,
          `${fs.usagePercent}%`,
          fs.status,
          fs.vgName || '',
          fs.lvName || '',
        ]);
      }
      rows.push([]);
    }

    if (st?.logicalVolumes?.length) {
      rows.push([isEn ? '--- LVM Logical Volumes ---' : '--- حجم‌های منطقی LVM ---']);
      rows.push(['LV', 'VG', isEn ? 'Path' : 'مسیر', isEn ? 'Size' : 'حجم', isEn ? 'Mount' : 'مانت', 'FS', isEn ? 'Usage %' : 'درصد', isEn ? 'Status' : 'وضعیت']);
      for (const lv of st.logicalVolumes) {
        rows.push([
          lv.name,
          lv.vgName,
          lv.path,
          lv.size,
          lv.mountPoint || '',
          lv.fsType || '',
          lv.usagePercent !== undefined ? `${lv.usagePercent}%` : '',
          lv.status,
        ]);
      }
    }
  } else if (tab === 'logs') {
    const logsSnap = input.logsData;
    const logs = logsSnap?.filteredLogs || logsSnap?.logsResponse?.logs || [];
    rows.push(['#', isEn ? 'Timestamp' : 'زمان', isEn ? 'Level' : 'سطح', isEn ? 'Service' : 'سرویس', isEn ? 'Host' : 'هاست', isEn ? 'Message' : 'پیام']);
    logs.forEach((l, idx) => {
      rows.push([
        String(idx + 1),
        l.timestamp || '',
        l.level || 'info',
        l.service || '',
        l.hostname || '',
        l.message || l.raw,
      ]);
    });
  }

  const csv = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const dateStamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const filename = `${sanitizeFilenameSegment(server.name)}-${tab}-report-${dateStamp}.csv`;
  triggerFileDownload(blob, filename);
}
