import type {
  FortigateMonitorAuthUser,
  FortigateMonitorHistoryResponse,
  FortigateMonitorSecurityBlock,
  FortigateMonitorSnapshot,
  FortigateMonitorTopApplication,
  FortigateMonitorTopUser,
  FortigateMonitorTopWebsite,
  FortigateMonitorVpnUser,
  FortigateMonitorWanLink,
} from './fortigateMonitorService';

export interface FortigateMonitorReportLivePoint {
  timestamp: string;
  txBps: number | null;
  rxBps: number | null;
  authUsers?: number;
  vpnUsers?: number;
  activeSessions?: number;
}

export interface GenerateFortigateMonitorReportInput {
  language: 'en' | 'fa';
  format: 'html' | 'pdf';
  timeRange: string;
  fromIso?: string;
  toIso?: string;
  focusUser?: string | null;
  generatedBy: string;
  generatedByRole: string;
  snapshot: FortigateMonitorSnapshot | null;
  history: FortigateMonitorHistoryResponse | null;
  liveSeries?: FortigateMonitorReportLivePoint[];
}

function escapeHtml(raw: any): string {
  const s = String(raw ?? '');
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeUserKey(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.includes('\\')) return clean.split('\\').pop()!.trim().toLowerCase();
  if (clean.includes('@')) return clean.split('@')[0].trim().toLowerCase();
  return clean.toLowerCase();
}

function formatBytes(bytes: number | null | undefined): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = n;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

function formatBps(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return '—';
  if (bps < 1000) return `${Math.round(bps)} bps`;
  if (bps < 1_000_000) return `${(bps / 1000).toFixed(1)} Kbps`;
  if (bps < 1_000_000_000) return `${(bps / 1_000_000).toFixed(2)} Mbps`;
  return `${(bps / 1_000_000_000).toFixed(2)} Gbps`;
}

function formatDuration(sec: number | null | undefined, isEn: boolean): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return '—';
  const s = Math.floor(sec);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return isEn ? `${d}d ${h}h` : `${d} روز ${h} ساعت`;
  if (h > 0) return isEn ? `${h}h ${m}m` : `${h} ساعت ${m} دقیقه`;
  if (m > 0) return isEn ? `${m}m ${s % 60}s` : `${m} دقیقه`;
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
      second: '2-digit',
    });
  } catch {
    return d.toISOString();
  }
}

function formatAxisTime(iso: string, includeDate: boolean): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return String(iso).slice(11, 19);
  try {
    return d.toLocaleString('en-US', {
      ...(includeDate ? { month: 'short', day: 'numeric' } : {}),
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return d.toISOString().slice(11, 16);
  }
}

function rangeLabel(range: string, isEn: boolean): string {
  const r = String(range || 'live').toLowerCase();
  const map: Record<string, { en: string; fa: string }> = {
    live: { en: 'Live Real-Time Telemetry', fa: 'تلمتری زنده لحظه‌ای (Live)' },
    '1h': { en: 'Last 1 Hour (Retained)', fa: '۱ ساعت گذشته (آرشیو دیتابیس)' },
    '6h': { en: 'Last 6 Hours (Retained)', fa: '۶ ساعت گذشته (آرشیو دیتابیس)' },
    '24h': { en: 'Last 24 Hours (Retained)', fa: '۲۴ ساعت گذشته (آرشیو دیتابیس)' },
    '7d': { en: 'Last 7 Days (Retained)', fa: '۷ روز گذشته (آرشیو دیتابیس)' },
    '30d': { en: 'Last 30 Days (Retained)', fa: '۳۰ روز گذشته (آرشیو دیتابیس)' },
    custom: { en: 'Custom Historical Window', fa: 'بازه زمانی دلخواه' },
  };
  const entry = map[r] || { en: r, fa: r };
  return isEn ? entry.en : entry.fa;
}

export function buildFortigateMonitorReportDocument(input: GenerateFortigateMonitorReportInput): {
  html: string;
  filenameBase: string;
} {
  const isEn = input.language !== 'fa';
  const dir = isEn ? 'ltr' : 'rtl';
  const snap = input.snapshot || input.history?.latestSnapshot || null;
  const hist = input.history || null;
  const focusRaw = String(input.focusUser || '').trim();
  const focusKey = normalizeUserKey(focusRaw);
  const generatedAtIso = new Date().toISOString();

  // Resolve top users, websites, apps, auth users, vpn users, interfaces, blocks
  const baseTopUsers: FortigateMonitorTopUser[] =
    input.timeRange === 'live'
      ? snap?.topUsers || []
      : hist?.aggregatedTopUsers || snap?.topUsers || [];

  const focusedUserObj: FortigateMonitorTopUser | null = focusKey
    ? baseTopUsers.find(
        (u) =>
          u.key === focusKey ||
          normalizeUserKey(u.username) === focusKey ||
          u.primaryIp === focusRaw ||
          (u.allIps || []).includes(focusRaw)
      ) || null
    : null;

  const focusSummary = hist?.focusUserSummary || null;

  const filteredTopUsers: FortigateMonitorTopUser[] = focusKey
    ? baseTopUsers.filter(
        (u) =>
          u.key === focusKey ||
          normalizeUserKey(u.username) === focusKey ||
          u.primaryIp === focusRaw ||
          (u.allIps || []).includes(focusRaw)
      )
    : baseTopUsers;

  const filteredAuthUsers: FortigateMonitorAuthUser[] = (snap?.authenticatedUsers || []).filter((u) =>
    focusKey
      ? normalizeUserKey(u.username) === focusKey ||
        u.ipAddress === focusRaw ||
        (u.allIps || []).includes(focusRaw)
      : true
  );

  const filteredVpnUsers: FortigateMonitorVpnUser[] = (snap?.vpnUsers || []).filter((v) =>
    focusKey
      ? normalizeUserKey(v.username) === focusKey ||
        v.assignedTunnelIp === focusRaw ||
        v.remotePublicIp === focusRaw
      : true
  );

  const topWebsites: FortigateMonitorTopWebsite[] = (() => {
    if (focusKey) {
      const userSites =
        input.timeRange === 'live'
          ? focusedUserObj?.topSites || []
          : focusSummary?.topSites || focusedUserObj?.topSites || [];
      return userSites.map((s) => ({
        domain: s.domain,
        category: s.category,
        hits: s.hits,
        blockedCount: s.blocked,
        txBytes: Math.round(s.bytes / 2),
        rxBytes: Math.round(s.bytes / 2),
        totalBytes: s.bytes,
        uniqueUsersCount: 1,
        users: [focusSummary?.username || focusedUserObj?.username || focusRaw],
        lastSeen: s.lastSeen,
        actionSummary: s.blocked === 0 ? 'allowed' : s.blocked >= s.hits ? 'blocked' : 'mixed',
      }));
    }
    return input.timeRange === 'live'
      ? snap?.topWebsites || []
      : hist?.aggregatedTopWebsites || snap?.topWebsites || [];
  })();

  const topApps: FortigateMonitorTopApplication[] = (() => {
    if (focusKey) {
      const uApps =
        input.timeRange === 'live'
          ? focusedUserObj?.topApps || []
          : focusSummary?.topApps || focusedUserObj?.topApps || [];
      return uApps.map((a) => ({
        name: a.name,
        category: a.category,
        sessionCount: a.sessions,
        txBytes: Math.round(a.bytes / 2),
        rxBytes: Math.round(a.bytes / 2),
        totalBytes: a.bytes,
        uniqueUsersCount: 1,
      }));
    }
    return input.timeRange === 'live'
      ? snap?.topApplications || []
      : hist?.aggregatedTopApplications || snap?.topApplications || [];
  })();

  const interfaces: FortigateMonitorWanLink[] = snap?.interfaces || [];
  const wanInterfaces = interfaces.filter((i) => i.isWan);
  const displayedIfaces = wanInterfaces.length > 0 ? wanInterfaces : interfaces.slice(0, 8);

  const recentBlocks: FortigateMonitorSecurityBlock[] = (snap?.security?.recentBlocks || []).filter((b) =>
    focusKey
      ? normalizeUserKey(b.username) === focusKey ||
        b.srcIp === focusRaw ||
        (focusedUserObj?.allIps || []).includes(b.srcIp)
      : true
  );
  const bannedIps = focusKey ? [] : snap?.security?.bannedIps || [];

  // Series for chart
  const chartPoints: Array<{ timestamp: string; txBps: number | null; rxBps: number | null }> = (() => {
    if (input.timeRange === 'live') {
      const src = Array.isArray(input.liveSeries) ? input.liveSeries : [];
      if (focusKey && focusedUserObj && src.length > 0) {
        return src.map((p, i) =>
          i === src.length - 1
            ? { timestamp: p.timestamp, txBps: focusedUserObj.txBps, rxBps: focusedUserObj.rxBps }
            : { timestamp: p.timestamp, txBps: null, rxBps: null }
        );
      }
      if (src.length === 0 && snap) {
        return [
          {
            timestamp: snap.collectedAt,
            txBps: focusKey && focusedUserObj ? focusedUserObj.txBps : snap.wanSummary?.totalTxBps ?? null,
            rxBps: focusKey && focusedUserObj ? focusedUserObj.rxBps : snap.wanSummary?.totalRxBps ?? null,
          },
        ];
      }
      return src.map((p) => ({ timestamp: p.timestamp, txBps: p.txBps, rxBps: p.rxBps }));
    }
    return (hist?.timeSeries || []).map((p) => ({
      timestamp: p.timestamp,
      txBps: p.txBps,
      rxBps: p.rxBps,
    }));
  })();

  const validRates = chartPoints.filter((p) => p.txBps !== null || p.rxBps !== null);
  const chartSvg = (() => {
    if (chartPoints.length < 2 || validRates.length === 0) {
      return `<div class="empty-box">${escapeHtml(
        isEn
          ? `Trend chart requires at least 2 consecutive rate-calculated samples (${chartPoints.length} sample available in this selection). Authentic live rates are shown without simulation.`
          : `رسم نمودار روند نیازمند حداقل ۲ نمونه متوالی با محاسبه نرخ واقعی است (${chartPoints.length} نمونه در این بازه موجود بود). از داده‌های ساختگی استفاده نمی‌شود.`
      )}</div>`;
    }
    const w = 740;
    const h = 210;
    const padL = 62;
    const padR = 18;
    const padT = 18;
    const padB = 30;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;
    const maxBps = Math.max(1_000_000, ...chartPoints.map((p) => Math.max(p.txBps || 0, p.rxBps || 0)));

    const gridSvg = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = (padT + innerH * (1 - ratio)).toFixed(1);
        const label = formatBps(maxBps * ratio)
          .replace(' Mbps', 'M')
          .replace(' Kbps', 'K')
          .replace(' Gbps', 'G');
        return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3 3" />
          <text x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end" font-size="10" fill="#64748b" font-family="ui-monospace, monospace">${escapeHtml(label)}</text>`;
      })
      .join('');

    const buildPts = (getter: (p: (typeof chartPoints)[number]) => number | null) => {
      const coords: Array<{ x: number; y: number }> = [];
      chartPoints.forEach((p, idx) => {
        const val = getter(p);
        if (val === null || !Number.isFinite(val)) return;
        const x = padL + (idx / Math.max(1, chartPoints.length - 1)) * innerW;
        const y = padT + innerH - Math.min(1, Math.max(0, val / maxBps)) * innerH;
        coords.push({ x, y });
      });
      return coords;
    };

    const rxCoords = buildPts((p) => p.rxBps);
    const txCoords = buildPts((p) => p.txBps);
    const rxPoly = rxCoords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const txPoly = txCoords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const rxArea =
      rxCoords.length >= 2
        ? `${rxPoly} ${rxCoords[rxCoords.length - 1].x.toFixed(1)},${padT + innerH} ${rxCoords[0].x.toFixed(1)},${padT + innerH}`
        : '';

    const includeDate = input.timeRange === '7d' || input.timeRange === '30d' || input.timeRange === 'custom';
    const axisIdxs = [0, Math.floor(chartPoints.length / 2), chartPoints.length - 1].filter(
      (idx, pos, arr) => chartPoints[idx] && arr.indexOf(idx) === pos
    );
    const xLabelsSvg = axisIdxs
      .map((idx) => {
        const x = (padL + (idx / Math.max(1, chartPoints.length - 1)) * innerW).toFixed(1);
        const anchor = idx === 0 ? 'start' : idx === chartPoints.length - 1 ? 'end' : 'middle';
        return `<text x="${x}" y="${h - 8}" text-anchor="${anchor}" font-size="10" fill="#64748b" font-family="ui-monospace, monospace">${escapeHtml(
          formatAxisTime(chartPoints[idx].timestamp, includeDate)
        )}</text>`;
      })
      .join('');

    return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="210" xmlns="http://www.w3.org/2000/svg" dir="ltr" style="display:block;">
      ${gridSvg}
      ${rxArea ? `<polygon points="${rxArea}" fill="#10b981" fill-opacity="0.12" />` : ''}
      ${rxPoly ? `<polyline fill="none" stroke="#059669" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${rxPoly}" />` : ''}
      ${txPoly ? `<polyline fill="none" stroke="#0284c7" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${txPoly}" />` : ''}
      ${xLabelsSvg}
    </svg>`;
  })();

  // Bar visualization (Top Users in Global mode, Top Sites in Single-User Focus)
  const barChartHtml = (() => {
    if (focusKey) {
      const list = topWebsites.slice(0, 8);
      if (list.length === 0) {
        return `<div class="empty-box">${escapeHtml(
          isEn ? 'No website activity logged for this user in this window.' : 'رکورد بازدید وب‌سایت برای این کاربر در این بازه ثبت نشده است.'
        )}</div>`;
      }
      const maxHits = Math.max(1, list[0].hits || 1);
      return list
        .map((s) => {
          const pct = Math.max(5, Math.round((s.hits / maxHits) * 100));
          const barColor = s.blockedCount > 0 ? '#e11d48' : '#0d9488';
          return `<div class="bar-row">
            <div class="bar-head">
              <span class="mono" dir="ltr">${escapeHtml(s.domain)}</span>
              <span class="mono muted" dir="ltr">${s.hits} hits · ${escapeHtml(formatBytes(s.totalBytes))}</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${barColor};"></div></div>
          </div>`;
        })
        .join('');
    }
    const list = filteredTopUsers.slice(0, 8);
    if (list.length === 0) {
      return `<div class="empty-box">${escapeHtml(
        isEn ? 'No active user bandwidth telemetry in this window.' : 'اطلاعات مصرف پهنای‌باند کاربران در این بازه ثبت نشده است.'
      )}</div>`;
    }
    const maxBytes = Math.max(1, list[0].totalBytes || 1);
    return list
      .map((u) => {
        const pct = Math.max(5, Math.round((u.totalBytes / maxBytes) * 100));
        return `<div class="bar-row">
          <div class="bar-head">
            <span><strong>${escapeHtml(u.username)}</strong> <span class="mono muted" dir="ltr">${escapeHtml(u.primaryIp)}</span></span>
            <span class="mono muted" dir="ltr">${escapeHtml(formatBytes(u.totalBytes))}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:#4f46e5;"></div></div>
        </div>`;
      })
      .join('');
  })();

  const focusDisplayName =
    focusSummary?.displayName ||
    focusedUserObj?.displayName ||
    focusSummary?.username ||
    focusedUserObj?.username ||
    focusRaw;

  // KPI Card values
  const kpi1Val = focusKey
    ? formatBytes(focusedUserObj?.totalBytes ?? focusSummary?.totalObservedBytes ?? 0)
    : `↓ ${formatBps(snap?.wanSummary?.totalRxBps)} / ↑ ${formatBps(snap?.wanSummary?.totalTxBps)}`;
  const kpi1Sub = focusKey
    ? `↓ ${formatBps(input.timeRange === 'live' ? focusedUserObj?.rxBps : focusSummary?.peakRxBps)} · ↑ ${formatBps(
        input.timeRange === 'live' ? focusedUserObj?.txBps : focusSummary?.peakTxBps
      )}`
    : `${isEn ? 'WAN UP' : 'لینک فعال'}: ${snap?.wanSummary?.upWanCount ?? 0}/${snap?.wanSummary?.totalWanCount ?? 0} · ${formatBytes(
        (snap?.wanSummary?.totalTxBytes || 0) + (snap?.wanSummary?.totalRxBytes || 0)
      )}`;

  const kpi2Val = focusKey
    ? focusedUserObj?.isAuthenticated || focusSummary?.isAuthenticated
      ? isEn
        ? 'Authenticated'
        : 'احرازهویت‌شده'
      : isEn
      ? 'Not Auth'
      : 'بدون Auth'
    : String(snap?.counts?.authenticatedUsers ?? filteredAuthUsers.length);
  const kpi2Sub = focusKey
    ? `${isEn ? 'Method' : 'روش'}: ${focusedUserObj?.authMethod || focusSummary?.authMethod || '—'} · IP: ${
        focusedUserObj?.primaryIp || focusSummary?.primaryIp || '—'
      }`
    : `FSSO: ${snap?.counts?.fssoUsers ?? 0} · Firewall Auth: ${snap?.counts?.firewallAuthUsers ?? 0}`;

  const kpi3Val = focusKey
    ? focusedUserObj?.isVpnConnected || focusSummary?.isVpnConnected
      ? isEn
        ? 'VPN Active'
        : 'متصل به VPN'
      : isEn
      ? 'Offline'
      : 'متصل نیست'
    : String(snap?.counts?.vpnUsers ?? filteredVpnUsers.length);
  const kpi3Sub = focusKey
    ? `${isEn ? 'Tunnel IP' : 'IP تونل'}: ${focusedUserObj?.vpnTunnelIp || focusSummary?.vpnTunnelIp || '—'}`
    : `SSL-VPN: ${snap?.counts?.sslVpnUsers ?? 0} · IPsec: ${snap?.counts?.ipsecVpnUsers ?? 0}`;

  const kpi4Val = focusKey
    ? `${focusedUserObj?.sessionCount ?? focusSummary?.maxSessions ?? 0} / ${
        focusedUserObj?.blockedCount ?? focusSummary?.totalBlockedCount ?? 0
      }`
    : `${snap?.system?.sessionCount ?? snap?.counts?.activeSessions ?? 0} / ${snap?.counts?.blockedEvents ?? 0}`;
  const kpi4Sub = focusKey
    ? isEn
      ? 'Active Sessions / Blocked Events'
      : 'تعداد سشن / رویدادهای مسدودشده'
    : `${isEn ? 'CPU' : 'پردازنده'}: ${snap?.system?.cpuPct ?? '—'}% · ${isEn ? 'RAM' : 'حافظه'}: ${
        snap?.system?.memoryPct ?? '—'
      }% · ${isEn ? 'Banned' : 'بن‌شده'}: ${snap?.counts?.bannedIps ?? 0}`;

  const reportTitle = focusKey
    ? isEn
      ? `FortiGate User Intelligence Report — ${focusDisplayName}`
      : `گزارش جامع ترافیک و فعالیت کاربر در فورتی‌گیت — ${focusDisplayName}`
    : isEn
    ? 'FortiGate Network Operations & HelpDesk Report'
    : 'گزارش جامع پایش اینترنت، کاربران و VPN فورتی‌گیت';

  const safeSlug = (focusKey ? `user_${focusDisplayName}` : 'global_overview')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 48);
  const dateStamp = generatedAtIso.slice(0, 10);
  const filenameBase = `FortiGate_Monitor_${safeSlug}_${dateStamp}`;

  // Table builders
  const wanRowsHtml = displayedIfaces
    .map(
      (iface) => `<tr>
      <td class="mono bold">${escapeHtml(iface.name)}${iface.alias ? `<div class="muted small">${escapeHtml(iface.alias)}</div>` : ''}</td>
      <td class="mono" dir="ltr">${escapeHtml(iface.ip || iface.role.toUpperCase())}${iface.speedMbps ? ` (${iface.speedMbps}M)` : ''}</td>
      <td><span class="badge ${iface.linkUp ? 'badge-ok' : 'badge-bad'}">${iface.linkUp ? 'UP' : 'DOWN'}</span></td>
      <td class="mono num" dir="ltr">${escapeHtml(formatBps(iface.rxBps))}</td>
      <td class="mono num" dir="ltr">${escapeHtml(formatBps(iface.txBps))}</td>
      <td class="mono num" dir="ltr">${escapeHtml(formatBytes(iface.totalBytes))}</td>
      <td class="mono small" dir="ltr">${
        iface.sdwanHealth
          ? `${iface.sdwanHealth.latencyMs !== null ? `${iface.sdwanHealth.latencyMs.toFixed(1)}ms` : '—'} · ${
              iface.sdwanHealth.packetLossPct !== null ? `${iface.sdwanHealth.packetLossPct}%` : '0%'
            }`
          : '—'
      }</td>
    </tr>`
    )
    .join('');

  const authRowsHtml = filteredAuthUsers
    .slice(0, 80)
    .map(
      (u) => `<tr>
      <td class="bold">${escapeHtml(u.username)}${u.hostname ? `<div class="muted small mono">${escapeHtml(u.hostname)}</div>` : ''}</td>
      <td class="mono" dir="ltr">${escapeHtml((u.allIps && u.allIps.length > 0 ? u.allIps : [u.ipAddress]).join(', '))}</td>
      <td>${escapeHtml(u.method)}</td>
      <td class="small">${escapeHtml(u.groups.join(', ') || '—')}</td>
      <td class="mono num" dir="ltr">${escapeHtml(formatBytes(u.totalBytes))}</td>
    </tr>`
    )
    .join('');

  const vpnRowsHtml = filteredVpnUsers
    .slice(0, 80)
    .map(
      (v) => `<tr>
      <td class="bold">${escapeHtml(v.username)}<div class="muted small">${escapeHtml(v.tunnelName)}${
        v.userGroup ? ` · ${escapeHtml(v.userGroup)}` : ''
      }</div></td>
      <td class="mono" dir="ltr">${escapeHtml(v.assignedTunnelIp || '—')}</td>
      <td class="mono" dir="ltr">${escapeHtml(v.remotePublicIp || '—')}${v.remotePort ? `:${v.remotePort}` : ''}</td>
      <td class="mono small">${escapeHtml(v.vpnType)}</td>
      <td class="mono num" dir="ltr">${escapeHtml(formatDuration(v.durationSec, isEn))}</td>
      <td class="mono num" dir="ltr">${escapeHtml(formatBytes(v.totalBytes))}</td>
    </tr>`
    )
    .join('');

  const siteRowsHtml = topWebsites
    .slice(0, 60)
    .map(
      (s) => `<tr>
      <td class="mono bold" dir="ltr">${escapeHtml(s.domain)}</td>
      <td>${escapeHtml(s.category || 'Uncategorized')}</td>
      <td class="mono num">${s.hits}</td>
      <td class="mono num ${s.blockedCount > 0 ? 'bad-text bold' : ''}">${s.blockedCount}</td>
      <td class="small">${escapeHtml(s.users.slice(0, 4).join(', '))}${s.uniqueUsersCount > 4 ? ` +${s.uniqueUsersCount - 4}` : ''}</td>
      <td class="mono num" dir="ltr">${escapeHtml(formatBytes(s.totalBytes))}</td>
    </tr>`
    )
    .join('');

  const topUserRowsHtml = filteredTopUsers
    .slice(0, 60)
    .map(
      (u) => `<tr>
      <td class="bold">${escapeHtml(u.username)}${u.hostname ? `<div class="muted small mono">${escapeHtml(u.hostname)}</div>` : ''}</td>
      <td class="mono" dir="ltr">${escapeHtml(u.primaryIp)}</td>
      <td class="small">${u.isAuthenticated ? escapeHtml(u.authMethod || 'Auth') : isEn ? 'No Auth' : 'بدون Auth'} · ${
        u.isVpnConnected ? `VPN (${escapeHtml(u.vpnTunnelIp || u.vpnType)})` : isEn ? 'Local' : 'داخلی'
      }</td>
      <td class="mono num">${u.sessionCount}</td>
      <td class="mono num" dir="ltr">${escapeHtml(u.rxBps !== null ? formatBps(u.rxBps) : formatBytes(u.rxBytes))}</td>
      <td class="mono num" dir="ltr">${escapeHtml(u.txBps !== null ? formatBps(u.txBps) : formatBytes(u.txBytes))}</td>
      <td class="mono num bold" dir="ltr">${escapeHtml(formatBytes(u.totalBytes))}</td>
    </tr>`
    )
    .join('');

  const appsRowsHtml = topApps
    .slice(0, 30)
    .map(
      (a) => `<tr>
      <td class="bold">${escapeHtml(a.name)}</td>
      <td>${escapeHtml(a.category || '—')}</td>
      <td class="mono num">${a.sessionCount}</td>
      <td class="mono num" dir="ltr">${escapeHtml(formatBytes(a.totalBytes))}</td>
    </tr>`
    )
    .join('');

  const blockRowsHtml = recentBlocks
    .slice(0, 40)
    .map(
      (b) => `<tr>
      <td class="mono small" dir="ltr">${escapeHtml(formatDateTime(b.timestamp, isEn))}</td>
      <td class="bold">${escapeHtml(b.username)}</td>
      <td class="mono" dir="ltr">${escapeHtml(b.srcIp)}</td>
      <td class="mono" dir="ltr">${escapeHtml(b.domain !== '-' ? b.domain : b.dstIp)}</td>
      <td><span class="badge badge-bad">${escapeHtml(b.utmAction || b.action)}</span></td>
    </tr>`
    )
    .join('');

  const applianceStr = snap?.system?.hostname
    ? `${snap.system.hostname}${snap.system.model ? ` · ${snap.system.model}` : ''}${
        snap.system.version ? ` · FortiOS ${snap.system.version}` : ''
      }${snap.system.vdom ? ` · VDOM ${snap.system.vdom}` : ''}`
    : snap?.connector?.name || 'FortiGate Appliance';

  const html = `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(reportTitle)} — ${escapeHtml(dateStamp)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: #f1f5f9;
      color: #0f172a;
      font-family: ${
        isEn
          ? "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
          : "'Vazirmatn', 'Tahoma', 'Segoe UI', system-ui, sans-serif"
      };
      font-size: 12.5px;
      line-height: 1.55;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 1020px;
      margin: 0 auto 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      background: #0f172a;
      color: #f8fafc;
      padding: 10px 16px;
      border-radius: 10px;
    }
    .toolbar button {
      background: #0d9488;
      color: #fff;
      border: 0;
      padding: 7px 14px;
      border-radius: 7px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
      font-family: inherit;
    }
    .toolbar button:hover { background: #0f766e; }
    .sheet {
      max-width: 1020px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
    }
    .hero {
      background: linear-gradient(135deg, #0f172a 0%, #134e4a 100%);
      color: #f8fafc;
      padding: 24px 28px;
      border-bottom: 3px solid #14b8a6;
    }
    .hero-top {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 14px;
      align-items: flex-start;
    }
    .hero-kicker {
      font-size: 11px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #5eead4;
      font-weight: 700;
      margin-bottom: 4px;
    }
    .hero h1 {
      margin: 0 0 6px;
      font-size: 20px;
      line-height: 1.3;
    }
    .hero-meta {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid rgba(255, 255, 255, 0.16);
      font-size: 11.5px;
    }
    .hero-meta-item span { display: block; color: #94a3b8; font-size: 10.5px; }
    .hero-meta-item strong { color: #f8fafc; font-weight: 600; }
    .content { padding: 22px 28px; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 20px;
      break-inside: avoid;
    }
    .kpi {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
    }
    .kpi-label { font-size: 11px; color: #64748b; font-weight: 600; margin-bottom: 6px; }
    .kpi-val { font-size: 16px; font-weight: 800; color: #0f172a; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 11px; color: #475569; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .charts-grid {
      display: grid;
      grid-template-columns: 1.35fr 1fr;
      gap: 14px;
      margin-bottom: 22px;
      break-inside: avoid;
    }
    .panel {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px 16px;
      background: #ffffff;
      margin-bottom: 18px;
    }
    .panel-title {
      margin: 0 0 4px;
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .panel-sub { margin: 0 0 12px; font-size: 11.5px; color: #64748b; }
    .legend { display: flex; gap: 14px; font-size: 11px; font-weight: 600; }
    .legend span { display: inline-flex; align-items: center; gap: 5px; }
    .dot { width: 9px; height: 9px; border-radius: 2px; display: inline-block; }
    .bar-row { margin-bottom: 9px; }
    .bar-head { display: flex; justify-content: space-between; gap: 8px; font-size: 11.5px; margin-bottom: 3px; }
    .bar-track { height: 7px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .empty-box {
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 18px;
      text-align: center;
      font-size: 11.5px;
      color: #64748b;
      background: #f8fafc;
    }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    thead { display: table-header-group; }
    th, td {
      padding: 7px 9px;
      border-bottom: 1px solid #e2e8f0;
      text-align: start;
      vertical-align: top;
    }
    th {
      background: #f8fafc;
      color: #475569;
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    tr { break-inside: avoid; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
    .num { text-align: end; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .small { font-size: 10.5px; }
    .muted { color: #64748b; }
    .bad-text { color: #be123c; }
    .badge {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 5px;
      font-size: 10px;
      font-weight: 700;
      font-family: ui-monospace, monospace;
    }
    .badge-ok { background: #d1fae5; color: #065f46; }
    .badge-bad { background: #ffe4e6; color: #be123c; }
    .split-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .footer {
      padding: 14px 28px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 10px;
      font-size: 11px;
      color: #64748b;
    }
    @media (max-width: 860px) {
      .kpi-grid { grid-template-columns: repeat(2, 1fr); }
      .charts-grid, .split-2 { grid-template-columns: 1fr; }
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .no-print { display: none !important; }
      .sheet { border: 0; border-radius: 0; box-shadow: none; max-width: none; }
      .panel { break-inside: auto; }
      .hero { border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <span>${escapeHtml(
      isEn
        ? 'FortiGate Monitor Standalone Interactive Report — Ready for Archive or Print-to-PDF'
        : 'گزارش مستقل مانیتورینگ فورتی‌گیت — آماده بایگانی یا ذخیره به عنوان PDF'
    )}</span>
    <button type="button" onclick="window.print()">${escapeHtml(isEn ? 'Print / Save PDF' : 'چاپ / ذخیره PDF')}</button>
  </div>

  <div class="sheet">
    <div class="hero">
      <div class="hero-top">
        <div>
          <div class="hero-kicker">${escapeHtml(
            focusKey
              ? isEn
                ? 'SINGLE-USER FOCUS SECURITY & BANDWIDTH DOSSIER'
                : 'پرونده اختصاصی ترافیک، VPN و وب‌گردی کاربر'
              : isEn
              ? 'HELPDESK & NOC FIREWALL TELEMETRY BRIEF'
              : 'گزارش عملیاتی فایروال و اینترنت سازمانی'
          )}</div>
          <h1>${escapeHtml(reportTitle)}</h1>
          <div style="font-size:12px;color:#cbd5e1;">${escapeHtml(applianceStr)}</div>
        </div>
        <div style="text-align:${isEn ? 'right' : 'left'};font-size:11.5px;color:#cbd5e1;">
          <div><strong>${escapeHtml(isEn ? 'Generated At:' : 'تاریخ تولید:')}</strong> ${escapeHtml(
            formatDateTime(generatedAtIso, isEn)
          )}</div>
          <div><strong>${escapeHtml(isEn ? 'Generated By:' : 'تهیه‌کننده:')}</strong> ${escapeHtml(
            input.generatedBy
          )} (${escapeHtml(input.generatedByRole)})</div>
        </div>
      </div>

      <div class="hero-meta">
        <div class="hero-meta-item">
          <span>${escapeHtml(isEn ? 'Time Window' : 'بازه زمانی گزارش')}</span>
          <strong>${escapeHtml(rangeLabel(input.timeRange, isEn))}</strong>
        </div>
        <div class="hero-meta-item">
          <span>${escapeHtml(isEn ? 'Report Scope' : 'محدوده گزارش')}</span>
          <strong>${escapeHtml(
            focusKey
              ? `${isEn ? 'User' : 'کاربر'}: ${focusDisplayName}`
              : isEn
              ? 'All Users (Global Overview)'
              : 'همه کاربران (نمای کلی)'
          )}</strong>
        </div>
        <div class="hero-meta-item">
          <span>${escapeHtml(isEn ? 'Connector Endpoint' : 'آدرس کانکتور فورتی‌گیت')}</span>
          <strong class="mono" dir="ltr">${escapeHtml(snap?.connector?.baseUrl || '—')}</strong>
        </div>
        <div class="hero-meta-item">
          <span>${escapeHtml(isEn ? 'Retained Snapshots / Timestamp' : 'زمان آخرین نمونه / اسنپ‌شات‌ها')}</span>
          <strong>${escapeHtml(
            hist
              ? `${hist.snapshotCount} ${isEn ? 'DB snapshots' : 'اسنپ‌شات'} (${formatDateTime(snap?.collectedAt, isEn)})`
              : formatDateTime(snap?.collectedAt, isEn)
          )}</strong>
        </div>
      </div>
    </div>

    <div class="content">
      <div class="kpi-grid">
        <div class="kpi">
          <div class="kpi-label">${escapeHtml(
            focusKey
              ? isEn
                ? 'User Volume & Peak Rate'
                : 'حجم و نرخ مصرف کاربر'
              : isEn
              ? 'Internet / WAN Bandwidth'
              : 'پهنای باند کل اینترنت'
          )}</div>
          <div class="kpi-val" dir="ltr">${escapeHtml(kpi1Val)}</div>
          <div class="kpi-sub" dir="ltr">${escapeHtml(kpi1Sub)}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">${escapeHtml(isEn ? 'Authenticated Users' : 'کاربران احرازهویت‌شده (Auth)')}</div>
          <div class="kpi-val">${escapeHtml(kpi2Val)}</div>
          <div class="kpi-sub">${escapeHtml(kpi2Sub)}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">${escapeHtml(isEn ? 'VPN Connections' : 'اتصالات VPN')}</div>
          <div class="kpi-val">${escapeHtml(kpi3Val)}</div>
          <div class="kpi-sub">${escapeHtml(kpi3Sub)}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">${escapeHtml(isEn ? 'Sessions & Security Blocks' : 'نشست‌ها و رویدادهای مسدود')}</div>
          <div class="kpi-val" dir="ltr">${escapeHtml(kpi4Val)}</div>
          <div class="kpi-sub">${escapeHtml(kpi4Sub)}</div>
        </div>
      </div>

      <div class="charts-grid">
        <div class="panel" style="margin-bottom:0;">
          <div class="panel-title">
            <span>${escapeHtml(
              focusKey
                ? isEn
                  ? `Bandwidth Timeline — ${focusDisplayName}`
                  : `روند مصرف پهنای‌باند — ${focusDisplayName}`
                : isEn
                ? 'Internet / WAN Bandwidth Trend (RX / TX)'
                : 'نمودار روند پهنای‌باند اینترنت (دریافت / ارسال)'
            )}</span>
            <div class="legend">
              <span style="color:#059669;"><i class="dot" style="background:#059669;"></i>RX ↓</span>
              <span style="color:#0284c7;"><i class="dot" style="background:#0284c7;"></i>TX ↑</span>
            </div>
          </div>
          <p class="panel-sub">${escapeHtml(
            `${chartPoints.length} ${isEn ? 'observed data points' : 'نقطه داده واقعی ثبت‌شده'}`
          )}</p>
          ${chartSvg}
        </div>

        <div class="panel" style="margin-bottom:0;">
          <div class="panel-title">
            <span>${escapeHtml(
              focusKey
                ? isEn
                  ? 'Top Websites Visited by User'
                  : 'پربازدیدترین سایت‌های این کاربر'
                : isEn
                ? 'Top Bandwidth Consumers'
                : 'کاربران دارای بیشترین مصرف'
            )}</span>
          </div>
          <p class="panel-sub">${escapeHtml(
            focusKey
              ? isEn
                ? 'Ranked by hits & volume'
                : 'مرتب‌شده بر اساس تعداد بازدید و حجم'
              : isEn
              ? 'Ranked by observed session bytes'
              : 'مرتب‌شده بر اساس حجم کل مصرف'
          )}</p>
          ${barChartHtml}
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>${escapeHtml(
            isEn ? '1. Internet / WAN Links & SD-WAN SLA Health' : '۱. وضعیت لینک‌های اینترنت (WAN) و سلامت SD-WAN'
          )}</span>
        </div>
        ${
          wanRowsHtml
            ? `<table>
                <thead>
                  <tr>
                    <th>${escapeHtml(isEn ? 'Interface' : 'اینترفیس')}</th>
                    <th>${escapeHtml(isEn ? 'IP / Speed' : 'آدرس IP / سرعت')}</th>
                    <th>${escapeHtml(isEn ? 'Status' : 'وضعیت')}</th>
                    <th class="num">RX ↓</th>
                    <th class="num">TX ↑</th>
                    <th class="num">${escapeHtml(isEn ? 'Total Volume' : 'حجم کل')}</th>
                    <th>SD-WAN SLA</th>
                  </tr>
                </thead>
                <tbody>${wanRowsHtml}</tbody>
              </table>`
            : `<div class="empty-box">${escapeHtml(
                isEn ? 'No interface telemetry recorded.' : 'اطلاعات اینترفیس ثبت نشده است.'
              )}</div>`
        }
      </div>

      <div class="split-2">
        <div class="panel">
          <div class="panel-title">
            <span>${escapeHtml(
              isEn
                ? `2. Authenticated Users (${filteredAuthUsers.length})`
                : `۲. کاربران احرازهویت‌شده (${filteredAuthUsers.length})`
            )}</span>
          </div>
          ${
            authRowsHtml
              ? `<table>
                  <thead>
                    <tr>
                      <th>${escapeHtml(isEn ? 'Username' : 'نام کاربری')}</th>
                      <th>IP</th>
                      <th>${escapeHtml(isEn ? 'Method' : 'روش')}</th>
                      <th>${escapeHtml(isEn ? 'Groups' : 'گروه‌ها')}</th>
                      <th class="num">${escapeHtml(isEn ? 'Traffic' : 'ترافیک')}</th>
                    </tr>
                  </thead>
                  <tbody>${authRowsHtml}</tbody>
                </table>`
              : `<div class="empty-box">${escapeHtml(
                  isEn ? 'No authenticated users matched.' : 'کاربر احرازهویت‌شده‌ای ثبت نشده است.'
                )}</div>`
          }
        </div>

        <div class="panel">
          <div class="panel-title">
            <span>${escapeHtml(
              isEn
                ? `3. VPN Connected Users (${filteredVpnUsers.length})`
                : `۳. کاربران متصل به VPN (${filteredVpnUsers.length})`
            )}</span>
          </div>
          ${
            vpnRowsHtml
              ? `<table>
                  <thead>
                    <tr>
                      <th>${escapeHtml(isEn ? 'User / Tunnel' : 'کاربر / تونل')}</th>
                      <th>${escapeHtml(isEn ? 'Tunnel IP' : 'IP تونل')}</th>
                      <th>${escapeHtml(isEn ? 'Remote IP' : 'IP مبدا')}</th>
                      <th>${escapeHtml(isEn ? 'Type' : 'نوع')}</th>
                      <th class="num">${escapeHtml(isEn ? 'Duration' : 'مدت')}</th>
                      <th class="num">${escapeHtml(isEn ? 'Traffic' : 'ترافیک')}</th>
                    </tr>
                  </thead>
                  <tbody>${vpnRowsHtml}</tbody>
                </table>`
              : `<div class="empty-box">${escapeHtml(
                  isEn ? 'No active VPN tunnels matched.' : 'کاربر متصل به VPN یافت نشد.'
                )}</div>`
          }
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>${escapeHtml(
            isEn
              ? `4. Top Visited / Seen Websites (${topWebsites.length})`
              : `۴. بیشترین سایت‌ها و دامنه‌های دیده‌شده (${topWebsites.length})`
          )}</span>
        </div>
        ${
          siteRowsHtml
            ? `<table>
                <thead>
                  <tr>
                    <th>${escapeHtml(isEn ? 'Domain' : 'دامنه / سایت')}</th>
                    <th>${escapeHtml(isEn ? 'Category' : 'دسته‌بندی')}</th>
                    <th class="num">${escapeHtml(isEn ? 'Hits' : 'تعداد')}</th>
                    <th class="num">${escapeHtml(isEn ? 'Blocked' : 'مسدود')}</th>
                    <th>${escapeHtml(isEn ? 'Users' : 'کاربران')}</th>
                    <th class="num">${escapeHtml(isEn ? 'Volume' : 'حجم')}</th>
                  </tr>
                </thead>
                <tbody>${siteRowsHtml}</tbody>
              </table>`
            : `<div class="empty-box">${escapeHtml(
                isEn ? 'No website domains recorded in logs.' : 'دامنه‌ای در لاگ‌های این بازه ثبت نشده است.'
              )}</div>`
        }
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>${escapeHtml(
            isEn
              ? `5. Active & Top Bandwidth Users Directory (${filteredTopUsers.length})`
              : `۵. فهرست کاربران فعال و مصرف پهنای‌باند (${filteredTopUsers.length})`
          )}</span>
        </div>
        ${
          topUserRowsHtml
            ? `<table>
                <thead>
                  <tr>
                    <th>${escapeHtml(isEn ? 'User' : 'کاربر')}</th>
                    <th>${escapeHtml(isEn ? 'IP Address' : 'آدرس IP')}</th>
                    <th>${escapeHtml(isEn ? 'Auth / VPN' : 'احرازهویت / VPN')}</th>
                    <th class="num">${escapeHtml(isEn ? 'Sessions' : 'نشست')}</th>
                    <th class="num">RX ↓</th>
                    <th class="num">TX ↑</th>
                    <th class="num">${escapeHtml(isEn ? 'Total' : 'حجم کل')}</th>
                  </tr>
                </thead>
                <tbody>${topUserRowsHtml}</tbody>
              </table>`
            : `<div class="empty-box">${escapeHtml(
                isEn ? 'No user traffic records found.' : 'اطلاعات ترافیک کاربری ثبت نشده است.'
              )}</div>`
        }
      </div>

      <div class="split-2">
        <div class="panel">
          <div class="panel-title">
            <span>${escapeHtml(
              isEn ? `6. Top Applications (${topApps.length})` : `۶. پرمصرف‌ترین برنامه‌ها (${topApps.length})`
            )}</span>
          </div>
          ${
            appsRowsHtml
              ? `<table>
                  <thead>
                    <tr>
                      <th>${escapeHtml(isEn ? 'Application' : 'برنامه / سرویس')}</th>
                      <th>${escapeHtml(isEn ? 'Category' : 'دسته')}</th>
                      <th class="num">${escapeHtml(isEn ? 'Sessions' : 'نشست')}</th>
                      <th class="num">${escapeHtml(isEn ? 'Volume' : 'حجم')}</th>
                    </tr>
                  </thead>
                  <tbody>${appsRowsHtml}</tbody>
                </table>`
              : `<div class="empty-box">${escapeHtml(
                  isEn ? 'No application records captured.' : 'اطلاعات برنامه‌ای ثبت نشده است.'
                )}</div>`
          }
        </div>

        <div class="panel">
          <div class="panel-title">
            <span>${escapeHtml(
              isEn
                ? `7. Security Blocks & Banned IPs (${recentBlocks.length + bannedIps.length})`
                : `۷. رویدادهای مسدودسازی و IPهای قرنطینه (${recentBlocks.length + bannedIps.length})`
            )}</span>
          </div>
          ${
            bannedIps.length > 0
              ? `<div style="margin-bottom:10px;padding:8px 10px;background:#fff1f2;border:1px solid #fecdd3;border-radius:8px;font-size:11px;">
                  <strong style="color:#be123c;">${escapeHtml(isEn ? 'Quarantined / Banned IPs:' : 'IPهای بن‌شده:')}</strong>
                  <span class="mono" dir="ltr">${escapeHtml(bannedIps.map((b) => `${b.ip} (${b.cause})`).join(' · '))}</span>
                </div>`
              : ''
          }
          ${
            blockRowsHtml
              ? `<table>
                  <thead>
                    <tr>
                      <th>${escapeHtml(isEn ? 'Time' : 'زمان')}</th>
                      <th>${escapeHtml(isEn ? 'User' : 'کاربر')}</th>
                      <th>Src IP</th>
                      <th>${escapeHtml(isEn ? 'Target' : 'مقصد')}</th>
                      <th>${escapeHtml(isEn ? 'Action' : 'وضعیت')}</th>
                    </tr>
                  </thead>
                  <tbody>${blockRowsHtml}</tbody>
                </table>`
              : `<div class="empty-box">${escapeHtml(
                  isEn ? 'No recent security blocks recorded.' : 'مورد مسدودسازی اخیری ثبت نشده است.'
                )}</div>`
          }
        </div>
      </div>
    </div>

    <div class="footer">
      <span>${escapeHtml(
        isEn
          ? 'Authentic telemetry sourced directly from FortiOS REST API & PostgreSQL 30-Day Archive — Zero Simulated Data'
          : 'تمامی داده‌ها مستقیماً از REST API فورتی‌گیت و آرشیو ۳۰ روزه PostgreSQL استخراج شده‌اند (بدون داده ساختگی)'
      )}</span>
      <span class="mono">${escapeHtml(filenameBase)} · ${escapeHtml(input.format.toUpperCase())}</span>
    </div>
  </div>
</body>
</html>`;

  return { html, filenameBase };
}
