import {
  AdComputerDeletedItem,
  AdComputerEventLogItem,
  AdComputerItem,
  AdComputerOsFamily,
  AdComputerReportResult,
  AdComputerUserSource,
  AdGpoDeletedItem,
  AdGpoEventLogItem,
  AdGpoItem,
  AdGpoOuLinkItem,
  AdGpoReportResult,
  AdGpoStatusType,
  AdReportAttributeMeta,
  AdReportScanResult,
  AdReportUserRecord,
} from '../services/api';

export type AdReportExportScope = 'full' | 'filtered';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDate(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return d.toISOString().replace('T', ' ').slice(0, 16);
  }
}

function buildSharedStylesAndHead(params: {
  title: string;
  isEn: boolean;
  isLightMode: boolean;
  accentHex: string;
  accent2Hex: string;
}): string {
  const { title, isEn, isLightMode, accentHex, accent2Hex } = params;
  return `<!doctype html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${isEn ? 'ltr' : 'rtl'}" data-theme="${isLightMode ? 'light' : 'dark'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --bg: #070d19;
      --bg-elev: #0f172a;
      --bg-card: #131f35;
      --bg-soft: rgba(15, 23, 42, 0.72);
      --border: rgba(148, 163, 184, 0.22);
      --text: #f1f5f9;
      --text-muted: #94a3b8;
      --accent: ${accentHex};
      --accent-2: ${accent2Hex};
      --row-hover: rgba(56, 189, 248, 0.08);
      --th-bg: #0b1324;
      --input-bg: #09101f;
    }
    html[data-theme="light"] {
      --bg: #f1f5f9;
      --bg-elev: #ffffff;
      --bg-card: #ffffff;
      --bg-soft: #f8fafc;
      --border: #cbd5e1;
      --text: #0f172a;
      --text-muted: #475569;
      --accent: ${accentHex};
      --accent-2: ${accent2Hex};
      --row-hover: rgba(37, 99, 235, 0.05);
      --th-bg: #f1f5f9;
      --input-bg: #ffffff;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: ${isEn ? "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif" : "'Vazirmatn', 'Tahoma', 'Segoe UI', system-ui, sans-serif"};
      line-height: 1.55;
      font-size: 13px;
    }
    .page-wrap {
      max-width: 1580px;
      margin: 0 auto;
      padding: 18px 20px 56px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .hero {
      border-radius: 18px;
      padding: 20px 24px;
      background: linear-gradient(135deg, var(--accent), var(--accent-2));
      color: #ffffff;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.35);
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
    }
    .hero h1 {
      margin: 0;
      font-size: 21px;
      font-weight: 800;
      letter-spacing: -0.01em;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .hero-badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      background: rgba(255, 255, 255, 0.18);
      border: 1px solid rgba(255, 255, 255, 0.32);
      color: #fff;
      backdrop-filter: blur(6px);
    }
    .hero-meta {
      margin-top: 8px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 12px;
      color: rgba(255, 255, 255, 0.92);
    }
    .hero-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 10px;
      border-radius: 8px;
      background: rgba(15, 23, 42, 0.25);
      border: 1px solid rgba(255, 255, 255, 0.22);
    }
    .hero-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .hero-btn {
      background: rgba(15, 23, 42, 0.28);
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.32);
      border-radius: 10px;
      padding: 7px 13px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .hero-btn:hover { background: rgba(255, 255, 255, 0.22); }
    .scope-banner {
      background: var(--bg-elev);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 11px 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 11px;
    }
    .kpi-card {
      background: var(--bg-elev);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 12px 14px;
      text-align: start;
      cursor: pointer;
      transition: transform 0.14s ease, border-color 0.14s ease;
      position: relative;
      overflow: hidden;
    }
    .kpi-card:hover { transform: translateY(-1px); border-color: var(--accent); }
    .kpi-card::before {
      content: "";
      position: absolute;
      inset-inline-start: 0;
      top: 0;
      bottom: 0;
      width: 4px;
      background: var(--kpi-accent, var(--accent));
    }
    .kpi-lbl { font-size: 11px; color: var(--text-muted); font-weight: 600; }
    .kpi-val { font-size: 22px; font-weight: 800; margin-top: 2px; color: var(--kpi-accent, var(--text)); }
    .kpi-sub { font-size: 11px; color: var(--text-muted); margin-top: 2px; }
    .panel {
      background: var(--bg-elev);
      border: 1px solid var(--border);
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.1);
    }
    .panel-head {
      padding: 13px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: var(--bg-soft);
    }
    .panel-title {
      font-size: 14px;
      font-weight: 800;
      margin: 0;
    }
    .dist-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 10px;
      padding: 14px 16px;
    }
    .dist-item {
      background: var(--bg-soft);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 12px;
    }
    .dist-top {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      font-weight: 700;
    }
    .bar-track {
      height: 7px;
      border-radius: 999px;
      background: rgba(148, 163, 184, 0.2);
      margin-top: 7px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 999px;
    }
    .toolbar {
      position: sticky;
      top: 8px;
      z-index: 30;
      background: var(--bg-elev);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
    }
    .tabs-row {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
    }
    .tab-btn {
      background: var(--bg-soft);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    .tab-btn:hover { border-color: var(--accent); }
    .tab-btn.active {
      background: linear-gradient(135deg, var(--accent), var(--accent-2));
      color: #ffffff;
      border-color: transparent;
    }
    .tab-cnt {
      font-size: 10px;
      padding: 1px 7px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.25);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .controls-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .search-box {
      position: relative;
      flex: 1;
      min-width: 240px;
      max-width: 480px;
    }
    .search-input, .filter-select {
      background: var(--input-bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 7px 12px;
      font-size: 12px;
      outline: none;
    }
    .search-input { width: 100%; }
    .search-input:focus, .filter-select:focus { border-color: var(--accent); }
    .filter-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .btn-reset {
      background: var(--bg-soft);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 7px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-reset:hover { border-color: var(--accent); color: var(--accent); }
    .count-pill {
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.14);
      color: var(--accent);
      border: 1px solid rgba(56, 189, 248, 0.35);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .section-pane { display: none; }
    .section-pane.active { display: block; }
    .table-wrap { overflow-x: auto; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    th, td {
      border-bottom: 1px solid var(--border);
      padding: 9px 11px;
      text-align: ${isEn ? 'left' : 'right'};
      vertical-align: top;
    }
    th {
      background: var(--th-bg);
      font-size: 11px;
      font-weight: 800;
      color: var(--text-muted);
      white-space: nowrap;
    }
    tbody tr:hover { background: var(--row-hover); }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      direction: ltr;
      unicode-bidi: isolate;
    }
    .muted { color: var(--text-muted); font-size: 11px; }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .b-blue { background: rgba(59, 130, 246, 0.16); color: #60a5fa; border-color: rgba(59, 130, 246, 0.35); }
    .b-cyan { background: rgba(6, 182, 212, 0.16); color: #22d3ee; border-color: rgba(6, 182, 212, 0.35); }
    .b-indigo { background: rgba(99, 102, 241, 0.16); color: #818cf8; border-color: rgba(99, 102, 241, 0.35); }
    .b-emerald { background: rgba(16, 185, 129, 0.16); color: #34d399; border-color: rgba(16, 185, 129, 0.35); }
    .b-amber { background: rgba(245, 158, 11, 0.16); color: #fbbf24; border-color: rgba(245, 158, 11, 0.35); }
    .b-rose { background: rgba(244, 63, 94, 0.16); color: #fb7185; border-color: rgba(244, 63, 94, 0.35); }
    .b-violet { background: rgba(139, 92, 246, 0.16); color: #a78bfa; border-color: rgba(139, 92, 246, 0.35); }
    .b-slate { background: rgba(148, 163, 184, 0.16); color: #94a3b8; border-color: rgba(148, 163, 184, 0.32); }
    html[data-theme="light"] .b-blue { color: #1d4ed8; background: #eff6ff; border-color: #bfdbfe; }
    html[data-theme="light"] .b-cyan { color: #0e7490; background: #ecfeff; border-color: #a5f3fc; }
    html[data-theme="light"] .b-indigo { color: #4338ca; background: #eef2ff; border-color: #c7d2fe; }
    html[data-theme="light"] .b-emerald { color: #047857; background: #ecfdf5; border-color: #a7f3d0; }
    html[data-theme="light"] .b-amber { color: #b45309; background: #fffbeb; border-color: #fde68a; }
    html[data-theme="light"] .b-rose { color: #be123c; background: #fff1f2; border-color: #fecdd3; }
    html[data-theme="light"] .b-violet { color: #6d28d9; background: #f5f3ff; border-color: #ddd6fe; }
    html[data-theme="light"] .b-slate { color: #334155; background: #f1f5f9; border-color: #cbd5e1; }
    .empty-msg {
      padding: 28px 16px;
      text-align: center;
      color: var(--text-muted);
      font-size: 12px;
    }
    @media print {
      body { background: #ffffff !important; color: #0f172a !important; }
      .hero-actions, .toolbar { display: none !important; }
      .section-pane { display: block !important; margin-bottom: 18px; page-break-inside: avoid; }
      .panel { box-shadow: none !important; border: 1px solid #cbd5e1 !important; }
    }
  </style>
</head>`;
}

function buildInteractiveReportScript(defaultSectionId: string): string {
  return `<script>
(function() {
  var activeSection = ${JSON.stringify(defaultSectionId)};
  var searchEl = document.getElementById('reportSearch');
  var filterEl = document.getElementById('reportQuickFilter');
  var countEl = document.getElementById('visibleRowCount');
  var resetBtn = document.getElementById('resetFiltersBtn');

  window.__switchSection = function(secId) {
    activeSection = secId;
    document.querySelectorAll('.tab-btn').forEach(function(btn) {
      btn.classList.toggle('active', btn.getAttribute('data-sec') === secId);
    });
    document.querySelectorAll('.section-pane').forEach(function(pane) {
      pane.classList.toggle('active', pane.getAttribute('data-sec') === secId);
    });
    applyFilters();
  };

  window.__toggleTheme = function() {
    var root = document.documentElement;
    var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
  };

  function applyFilters() {
    var q = (searchEl ? searchEl.value : '').trim().toLowerCase();
    var f = filterEl ? filterEl.value : 'all';
    var pane = document.querySelector('.section-pane[data-sec="' + activeSection + '"]');
    if (!pane) return;
    var rows = pane.querySelectorAll('tbody tr[data-row]');
    var visible = 0;
    rows.forEach(function(tr) {
      var text = (tr.getAttribute('data-search') || tr.textContent || '').toLowerCase();
      var tags = (tr.getAttribute('data-tags') || '').split(',').filter(Boolean);
      var matchQ = !q || text.indexOf(q) !== -1;
      var matchF = !f || f === 'all' || tags.indexOf(f) !== -1;
      var show = matchQ && matchF;
      tr.style.display = show ? '' : 'none';
      if (show) visible++;
    });
    if (countEl) {
      countEl.textContent = visible + ' / ' + rows.length;
    }
    var emptyBox = pane.querySelector('.dynamic-empty');
    if (emptyBox) {
      emptyBox.style.display = rows.length > 0 && visible === 0 ? 'block' : 'none';
    }
  }

  document.querySelectorAll('.tab-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      window.__switchSection(btn.getAttribute('data-sec'));
    });
  });
  document.querySelectorAll('.kpi-card[data-jump]').forEach(function(card) {
    card.addEventListener('click', function() {
      var target = card.getAttribute('data-jump');
      var quick = card.getAttribute('data-quick');
      if (filterEl && quick) filterEl.value = quick;
      if (target) window.__switchSection(target);
      var toolbar = document.getElementById('reportToolbar');
      if (toolbar) toolbar.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  if (searchEl) searchEl.addEventListener('input', applyFilters);
  if (filterEl) filterEl.addEventListener('change', applyFilters);
  if (resetBtn) {
    resetBtn.addEventListener('click', function() {
      if (searchEl) searchEl.value = '';
      if (filterEl) filterEl.value = 'all';
      applyFilters();
    });
  }

  window.__switchSection(activeSection);
})();
</script>`;
}

// ============================================================================
// 1. Active Directory Computer Reports — Rich Interactive Standalone HTML
// ============================================================================

function osBadgeHtml(family: AdComputerOsFamily, isEn: boolean): string {
  switch (family) {
    case 'windows_11':
      return '<span class="badge b-blue">Windows 11</span>';
    case 'windows_10':
      return '<span class="badge b-cyan">Windows 10</span>';
    case 'windows_server':
      return '<span class="badge b-indigo">Windows Server</span>';
    case 'windows_legacy':
      return `<span class="badge b-amber">${isEn ? 'Legacy Windows' : 'ویندوز قدیمی'}</span>`;
    case 'other_os':
      return `<span class="badge b-slate">${isEn ? 'Other OS' : 'سایر سیستم‌عامل'}</span>`;
    default:
      return `<span class="badge b-slate">${isEn ? 'Unknown OS' : 'نامشخص'}</span>`;
  }
}

function userSourceBadgeHtml(source: AdComputerUserSource | 'none' | undefined, isEn: boolean): string {
  switch (source) {
    case 'last_logon_event':
      return `<span class="badge b-emerald">${isEn ? 'Recent Logon (DC)' : 'آخرین لاگین DC'}</span>`;
    case 'managed_by':
      return `<span class="badge b-blue">${isEn ? 'Managed By (AD)' : 'مسئول (ManagedBy)'}</span>`;
    case 'logon_to_restriction':
      return `<span class="badge b-violet">${isEn ? 'Log On To (AD)' : 'محدودیت LogOnTo'}</span>`;
    case 'description_match':
      return `<span class="badge b-amber">${isEn ? 'Description Match' : 'تطبیق توضیحات'}</span>`;
    default:
      return `<span class="badge b-slate">${isEn ? 'Unattributed' : 'نامشخص'}</span>`;
  }
}

function renderComputerTableHtml(
  items: AdComputerItem[],
  isEn: boolean,
  emptyLabel: string
): string {
  if (items.length === 0) {
    return `<div class="empty-msg">${escapeHtml(emptyLabel)}</div>`;
  }

  const rowsHtml = items
    .map((c) => {
      const userSearch = [
        c.primaryUser,
        c.primaryUserSam,
        c.primaryUserDisplayName,
        ...(c.associatedUsers || []).map((u) => `${u.displayName} ${u.samAccountName}`),
      ]
        .filter(Boolean)
        .join(' ');
      const searchBlob = [
        c.name,
        c.samAccountName,
        c.dnsHostName,
        c.operatingSystem,
        c.operatingSystemVersion,
        c.ouPath,
        c.role,
        c.description,
        c.location,
        userSearch,
      ]
        .filter(Boolean)
        .join(' ');

      const tags = [
        c.osFamily,
        c.accountEnabled ? 'enabled' : 'disabled',
        c.isInactive ? 'inactive' : 'active_recent',
        c.role,
        c.primaryUserSam ? 'has_user' : 'no_user',
      ].join(',');

      const extraUsersCount = Math.max(0, (c.associatedUsers?.length || 0) - 1);

      return `<tr data-row="1" data-search="${escapeHtml(searchBlob)}" data-tags="${escapeHtml(tags)}">
        <td>
          <div style="font-weight:800;">${escapeHtml(c.name)} ${
            c.isRecentlyCreated
              ? `<span class="badge b-emerald">${isEn ? 'NEW' : 'جدید'}</span>`
              : ''
          } ${
            c.isInactive
              ? `<span class="badge b-amber">${isEn ? 'INACTIVE' : 'غیرفعال'}</span>`
              : ''
          }</div>
          <div class="mono muted">${escapeHtml(c.dnsHostName || c.samAccountName)}</div>
        </td>
        <td>
          ${
            c.primaryUserSam
              ? `<div style="font-weight:700;">${escapeHtml(c.primaryUserDisplayName || c.primaryUserSam)}</div>
                 <div class="mono muted">@${escapeHtml(c.primaryUserSam)}</div>
                 <div style="margin-top:3px;">${userSourceBadgeHtml(c.primaryUserSource, isEn)}${
                   extraUsersCount > 0 ? ` <span class="badge b-slate">+${extraUsersCount}</span>` : ''
                 }</div>`
              : `<span class="muted">${isEn ? 'Not identified' : 'کاربر شناسایی نشد'}</span>`
          }
        </td>
        <td>
          <div>${osBadgeHtml(c.osFamily, isEn)}</div>
          <div style="margin-top:3px;font-weight:600;">${escapeHtml(c.operatingSystem)}</div>
          ${c.operatingSystemVersion ? `<div class="mono muted">${escapeHtml(c.operatingSystemVersion)}</div>` : ''}
        </td>
        <td>
          <div>${
            c.accountEnabled
              ? `<span class="badge b-emerald">${isEn ? 'Enabled' : 'فعال'}</span>`
              : `<span class="badge b-rose">${isEn ? 'Disabled' : 'غیرفعال'}</span>`
          }</div>
          <div class="mono muted" style="margin-top:3px;">${escapeHtml(c.role)}</div>
        </td>
        <td style="max-width:250px;word-break:break-word;">${escapeHtml(c.ouPath)}</td>
        <td>
          <div>${c.neverLoggedOn ? (isEn ? 'Never logged on' : 'هرگز متصل نشده') : escapeHtml(fmtDate(c.lastLogon, isEn))}</div>
          ${c.inactiveDays !== null ? `<div class="muted">${c.inactiveDays}d</div>` : ''}
        </td>
        <td>
          <div>${escapeHtml(fmtDate(c.whenCreated, isEn))}</div>
          <div class="muted">${isEn ? 'Mod:' : 'تغییر:'} ${escapeHtml(fmtDate(c.whenChanged, isEn))}</div>
        </td>
      </tr>`;
    })
    .join('\n');

  return `<div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>${isEn ? 'Computer & DNS' : 'نام کامپیوتر و DNS'}</th>
          <th>${isEn ? 'Computer User (Owner / Logon)' : 'کاربر سیستم (مالک / آخرین لاگین)'}</th>
          <th>${isEn ? 'Operating System' : 'سیستم‌عامل'}</th>
          <th>${isEn ? 'Status & Role' : 'وضعیت / نقش'}</th>
          <th>${isEn ? 'OU Container' : 'مسیر OU'}</th>
          <th>${isEn ? 'Last Logon / Inactivity' : 'آخرین اتصال / عدم فعالیت'}</th>
          <th>${isEn ? 'Created / Modified' : 'ایجاد / تغییر'}</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="empty-msg dynamic-empty" style="display:none;">${
      isEn ? 'No rows match the current search or filter.' : 'هیچ ردیفی با جستجو یا فیلتر فعلی مطابقت ندارد.'
    }</div>
  </div>`;
}

export function buildAdComputersHtmlReport(params: {
  data: AdComputerReportResult;
  scope: AdReportExportScope;
  activeSubTab: 'all' | 'inactive' | 'created' | 'modified' | 'deleted' | 'workstations';
  filteredItems: {
    all: AdComputerItem[];
    inactive: AdComputerItem[];
    created: AdComputerItem[];
    modified: AdComputerItem[];
    deleted: AdComputerDeletedItem[];
    workstations: AdComputerItem[];
    events: AdComputerEventLogItem[];
  };
  filterSummaryText: string;
  isEn: boolean;
  isLightMode: boolean;
}): string {
  const { data, scope, activeSubTab, filteredItems, filterSummaryText, isEn, isLightMode } = params;
  const isFiltered = scope === 'filtered';

  const allList = isFiltered ? filteredItems.all : data.allComputers;
  const inactiveList = isFiltered ? filteredItems.inactive : data.inactiveComputers;
  const createdList = isFiltered ? filteredItems.created : data.recentlyCreatedComputers;
  const modifiedList = isFiltered ? filteredItems.modified : data.recentlyModifiedComputers;
  const deletedList = isFiltered ? filteredItems.deleted : data.recentlyDeletedComputers;
  const workstationList = isFiltered ? filteredItems.workstations : data.workstationComputers;
  const eventList = isFiltered ? filteredItems.events : data.computerAuditEvents;

  const identifiedCount =
    data.summary.computersWithIdentifiedUserCount ??
    data.allComputers.filter((c) => Boolean(c.primaryUserSam)).length;

  const head = buildSharedStylesAndHead({
    title: `${isEn ? 'AD Computer Report' : 'گزارش کامپیوترهای اکتیو دایرکتوری'} — ${data.connectionInfo.domainName}`,
    isEn,
    isLightMode,
    accentHex: '#4f46e5',
    accent2Hex: '#0284c7',
  });

  const sections = [
    {
      id: 'all',
      label: isEn ? 'All Computers' : 'همه کامپیوترها',
      count: allList.length,
      show: !isFiltered || activeSubTab === 'all',
      html: renderComputerTableHtml(
        allList,
        isEn,
        isEn ? 'No computers match this scope.' : 'هیچ کامپیوتری در این بازه یافت نشد.'
      ),
    },
    {
      id: 'inactive',
      label: isEn ? 'Inactive Computers' : 'سیستم‌های غیرفعال',
      count: inactiveList.length,
      show: !isFiltered || activeSubTab === 'inactive',
      html: renderComputerTableHtml(
        inactiveList,
        isEn,
        isEn ? 'No inactive computers found.' : 'سیستم غیرفعالی یافت نشد.'
      ),
    },
    {
      id: 'created',
      label: isEn ? 'Recently Created' : 'اخیراً اضافه‌شده',
      count: createdList.length,
      show: !isFiltered || activeSubTab === 'created',
      html: renderComputerTableHtml(
        createdList,
        isEn,
        isEn ? 'No recently created computers found.' : 'کامپیوتر جدیدی یافت نشد.'
      ),
    },
    {
      id: 'modified',
      label: isEn ? 'Recently Modified' : 'تغییر داده‌شده',
      count: modifiedList.length,
      show: !isFiltered || activeSubTab === 'modified',
      html: renderComputerTableHtml(
        modifiedList,
        isEn,
        isEn ? 'No recently modified computers found.' : 'کامپیوتر تغییریافته‌ای یافت نشد.'
      ),
    },
    {
      id: 'deleted',
      label: isEn ? 'Recently Deleted' : 'حذف‌شده',
      count: deletedList.length,
      show: !isFiltered || activeSubTab === 'deleted',
      html:
        deletedList.length === 0
          ? `<div class="empty-msg">${isEn ? 'No deleted computers found.' : 'کامپیوتر حذف‌شده‌ای یافت نشد.'}</div>`
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>${isEn ? 'Computer Name' : 'نام کامپیوتر'}</th>
                <th>OS</th>
                <th>${isEn ? 'Last Known Parent' : 'مسیر قبلی OU'}</th>
                <th>${isEn ? 'Deleted At' : 'زمان حذف'}</th>
                <th>${isEn ? 'Deleted By' : 'حذف‌کننده'}</th>
                <th>${isEn ? 'Source' : 'منبع'}</th>
              </tr></thead>
              <tbody>${deletedList
                .map(
                  (d) =>
                    `<tr data-row="1" data-search="${escapeHtml(`${d.name} ${d.samAccountName} ${d.operatingSystem} ${d.deletedBy} ${d.lastKnownParent}`)}" data-tags="deleted">
                      <td><strong>${escapeHtml(d.name)}</strong><div class="mono muted">${escapeHtml(d.samAccountName)}</div></td>
                      <td>${escapeHtml(d.operatingSystem || '—')}</td>
                      <td class="mono muted">${escapeHtml(d.lastKnownParent || d.dn || '—')}</td>
                      <td>${escapeHtml(fmtDate(d.deletedAt || d.whenChanged, isEn))}</td>
                      <td><span class="badge b-rose mono">${escapeHtml(d.deletedBy || '—')}</span></td>
                      <td><span class="badge b-slate">${escapeHtml(d.source)}</span></td>
                    </tr>`
                )
                .join('')}</tbody>
            </table><div class="empty-msg dynamic-empty" style="display:none;">${
              isEn ? 'No rows match filter.' : 'موردی یافت نشد.'
            }</div></div>`,
    },
    {
      id: 'workstations',
      label: isEn ? 'Workstations' : 'ورک‌استیشن‌ها',
      count: workstationList.length,
      show: !isFiltered || activeSubTab === 'workstations',
      html: renderComputerTableHtml(
        workstationList,
        isEn,
        isEn ? 'No workstations found.' : 'ورک‌استیشنی یافت نشد.'
      ),
    },
    {
      id: 'events',
      label: isEn ? 'DC Security Events (4741/4742/4743)' : 'رویدادهای Security (4741/4742/4743)',
      count: eventList.length,
      show: !isFiltered || ['created', 'modified', 'deleted'].includes(activeSubTab),
      html:
        eventList.length === 0
          ? `<div class="empty-msg">${isEn ? 'No computer audit events collected.' : 'رویداد Security کامپیوتری ثبت نشده است.'}</div>`
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>Event</th>
                <th>${isEn ? 'Timestamp' : 'زمان'}</th>
                <th>${isEn ? 'Actor (Admin)' : 'انجام‌دهنده'}</th>
                <th>${isEn ? 'Computer' : 'کامپیوتر'}</th>
                <th>${isEn ? 'Detail' : 'جزئیات'}</th>
                <th>DC</th>
              </tr></thead>
              <tbody>${eventList
                .map(
                  (ev) =>
                    `<tr data-row="1" data-search="${escapeHtml(`${ev.eventId} ${ev.actor} ${ev.targetComputer} ${ev.detail} ${ev.dcHost}`)}" data-tags="${escapeHtml(ev.action)}">
                      <td><span class="badge ${
                        ev.action === 'created' ? 'b-emerald' : ev.action === 'deleted' ? 'b-rose' : 'b-amber'
                      } mono">${ev.eventId}</span></td>
                      <td>${escapeHtml(fmtDate(ev.timestamp, isEn))}</td>
                      <td class="mono">${escapeHtml(ev.actor)}</td>
                      <td><strong>${escapeHtml(ev.targetComputer)}</strong></td>
                      <td>${escapeHtml(ev.detail)}</td>
                      <td class="mono muted">${escapeHtml(ev.dcHost)}</td>
                    </tr>`
                )
                .join('')}</tbody>
            </table><div class="empty-msg dynamic-empty" style="display:none;">${
              isEn ? 'No rows match filter.' : 'موردی یافت نشد.'
            }</div></div>`,
    },
  ].filter((s) => s.show);

  const initialSectionId =
    sections.find((s) => s.id === activeSubTab)?.id || sections[0]?.id || 'all';

  const osColors: Record<AdComputerOsFamily, string> = {
    windows_11: '#3b82f6',
    windows_10: '#06b6d4',
    windows_server: '#6366f1',
    windows_legacy: '#f59e0b',
    other_os: '#64748b',
    unknown: '#64748b',
  };

  return `${head}
<body>
  <div class="page-wrap">
    <header class="hero">
      <div>
        <h1>
          <span>${isEn ? 'Active Directory Computer Reports' : 'گزارش جامع کامپیوترهای اکتیو دایرکتوری'}</span>
          <span class="hero-badge">${
            isFiltered
              ? isEn
                ? 'Filtered Report'
                : 'گزارش بر اساس فیلتر فعلی'
              : isEn
              ? 'Full Domain Report'
              : 'گزارش کامل (کلی)'
          }</span>
        </h1>
        <div class="hero-meta">
          <span class="hero-chip">${isEn ? 'Domain' : 'دامین'}: <strong>${escapeHtml(data.connectionInfo.domainName)}</strong></span>
          <span class="hero-chip">DC: <strong class="mono">${escapeHtml(data.connectionInfo.domainController)}</strong></span>
          <span class="hero-chip">${data.connectionInfo.ldapMethod.toUpperCase()}:${data.connectionInfo.ldapPort}</span>
          <span class="hero-chip">${isEn ? 'Inactive >=' : 'عدم فعالیت ≥'} ${data.inactiveDaysThreshold}d</span>
          <span class="hero-chip">${isEn ? 'Recent Window:' : 'بازه تغییرات:'} ${data.recentDaysThreshold}d</span>
          <span class="hero-chip">${isEn ? 'Collected:' : 'زمان:'} ${escapeHtml(fmtDate(data.collectedAt, isEn))}</span>
        </div>
      </div>
      <div class="hero-actions">
        <button type="button" class="hero-btn" onclick="window.__toggleTheme()">🌗 ${isEn ? 'Theme' : 'تغییر تم'}</button>
        <button type="button" class="hero-btn" onclick="window.print()">🖨️ ${isEn ? 'Print / PDF' : 'چاپ / PDF'}</button>
      </div>
    </header>

    <div class="scope-banner">
      <div>
        <strong>${isEn ? 'Export Scope:' : 'محدوده خروجی گزارش:'}</strong>
        <span class="badge ${isFiltered ? 'b-amber' : 'b-emerald'}">${
          isFiltered
            ? isEn
              ? `Filtered (${activeSubTab})`
              : `فیلترشده (${activeSubTab})`
            : isEn
            ? 'Full Report (All Sections)'
            : 'گزارش کلی (همه تب‌ها و بخش‌ها)'
        }</span>
        <span class="muted" style="margin-inline-start:8px;">${escapeHtml(filterSummaryText)}</span>
      </div>
      <div class="muted">${escapeHtml(isEn ? data.connectionInfo.eventLogNoteEn : data.connectionInfo.eventLogNoteFa)}</div>
    </div>

    <section class="kpi-grid">
      <button type="button" class="kpi-card" style="--kpi-accent:#6366f1;" data-jump="all" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'Domain Computers' : 'کل سیستم‌های دامین'}</div>
        <div class="kpi-val">${data.summary.totalComputers}</div>
        <div class="kpi-sub">${data.summary.enabledComputers} ${isEn ? 'enabled' : 'فعال'} / ${data.summary.disabledComputers} ${isEn ? 'disabled' : 'غیرفعال'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#3b82f6;" data-jump="all" data-quick="windows_11">
        <div class="kpi-lbl">Windows 11</div>
        <div class="kpi-val">${data.summary.windows11Count}</div>
        <div class="kpi-sub">${data.summary.totalComputers ? Math.round((data.summary.windows11Count / data.summary.totalComputers) * 100) : 0}%</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#06b6d4;" data-jump="all" data-quick="windows_10">
        <div class="kpi-lbl">Windows 10</div>
        <div class="kpi-val">${data.summary.windows10Count}</div>
        <div class="kpi-sub">${data.summary.totalComputers ? Math.round((data.summary.windows10Count / data.summary.totalComputers) * 100) : 0}%</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#10b981;" data-jump="all" data-quick="has_user">
        <div class="kpi-lbl">${isEn ? 'User Attributed' : 'کاربر شناسایی‌شده'}</div>
        <div class="kpi-val">${identifiedCount}</div>
        <div class="kpi-sub">${data.summary.totalComputers ? Math.round((identifiedCount / data.summary.totalComputers) * 100) : 0}% ${isEn ? 'mapped' : 'تطبیق داده‌شده'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#f59e0b;" data-jump="inactive" data-quick="all">
        <div class="kpi-lbl">${isEn ? `Inactive >=${data.inactiveDaysThreshold}d` : `غیرفعال ≥${data.inactiveDaysThreshold} روز`}</div>
        <div class="kpi-val">${data.summary.inactiveCount}</div>
        <div class="kpi-sub">${data.summary.neverLoggedOnCount} ${isEn ? 'never logged on' : 'بدون لاگین'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#22c55e;" data-jump="created" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'Recently Created' : 'اخیراً اضافه‌شده'}</div>
        <div class="kpi-val">${data.summary.recentlyCreatedCount}</div>
        <div class="kpi-sub">${data.recentDaysThreshold}d</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#fb923c;" data-jump="modified" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'Recently Modified' : 'اخیراً تغییریافته'}</div>
        <div class="kpi-val">${data.summary.recentlyModifiedCount}</div>
        <div class="kpi-sub">${data.recentDaysThreshold}d</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#f43f5e;" data-jump="deleted" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'Recently Deleted' : 'اخیراً حذف‌شده'}</div>
        <div class="kpi-val">${data.summary.recentlyDeletedCount}</div>
        <div class="kpi-sub">Recycle Bin / 4743</div>
      </button>
    </section>

    ${
      data.osBreakdown.length > 0
        ? `<section class="panel">
            <div class="panel-head">
              <h2 class="panel-title">${isEn ? 'Operating System Breakdown' : 'توزیع سیستم‌عامل‌ها'}</h2>
              <span class="muted">${isEn ? 'Total Domain Computers:' : 'کل سیستم‌ها:'} ${data.summary.totalComputers}</span>
            </div>
            <div class="dist-grid">
              ${data.osBreakdown
                .slice(0, 9)
                .map((o) => {
                  const pct = data.summary.totalComputers
                    ? Math.max(2, Math.round((o.count / data.summary.totalComputers) * 100))
                    : 0;
                  return `<div class="dist-item">
                    <div class="dist-top">
                      <span>${escapeHtml(o.label)}</span>
                      <span class="mono">${o.count} (${pct}%)</span>
                    </div>
                    <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${osColors[o.family]};"></div></div>
                  </div>`;
                })
                .join('')}
            </div>
          </section>`
        : ''
    }

    <div class="toolbar" id="reportToolbar">
      <div class="tabs-row">
        ${sections
          .map(
            (s) =>
              `<button type="button" class="tab-btn${s.id === initialSectionId ? ' active' : ''}" data-sec="${escapeHtml(s.id)}">
                <span>${escapeHtml(s.label)}</span>
                <span class="tab-cnt">${s.count}</span>
              </button>`
          )
          .join('')}
      </div>
      <div class="controls-row">
        <div class="search-box">
          <input type="search" id="reportSearch" class="search-input" placeholder="${
            isEn
              ? 'Live search computer, user, OS, OU, event, admin...'
              : 'جستجوی زنده نام کامپیوتر، کاربر سیستم، سیستم‌عامل، OU یا رویداد...'
          }" />
        </div>
        <div class="filter-group">
          <select id="reportQuickFilter" class="filter-select">
            <option value="all">${isEn ? 'All Items' : 'همه موارد'}</option>
            <option value="windows_11">Windows 11</option>
            <option value="windows_10">Windows 10</option>
            <option value="windows_server">Windows Server</option>
            <option value="enabled">${isEn ? 'Enabled Only' : 'فقط فعال'}</option>
            <option value="disabled">${isEn ? 'Disabled Only' : 'فقط غیرفعال'}</option>
            <option value="inactive">${isEn ? 'Inactive Only' : 'فقط غیرفعال طولانی'}</option>
            <option value="has_user">${isEn ? 'With Identified User' : 'دارای کاربر شناسایی‌شده'}</option>
            <option value="no_user">${isEn ? 'Unknown User' : 'بدون کاربر مشخص'}</option>
          </select>
          <button type="button" id="resetFiltersBtn" class="btn-reset">${isEn ? 'Reset' : 'بازنشانی'}</button>
          <span id="visibleRowCount" class="count-pill">0 / 0</span>
        </div>
      </div>
    </div>

    ${sections
      .map(
        (s) =>
          `<section class="panel section-pane${s.id === initialSectionId ? ' active' : ''}" data-sec="${escapeHtml(s.id)}">
            <div class="panel-head">
              <h2 class="panel-title">${escapeHtml(s.label)}</h2>
              <span class="count-pill">${s.count}</span>
            </div>
            ${s.html}
          </section>`
      )
      .join('\n')}
  </div>
  ${buildInteractiveReportScript(initialSectionId)}
</body>
</html>`;
}

// ============================================================================
// 2. Active Directory Group Policy (GPO) Reports — Rich Interactive HTML
// ============================================================================

function gpoStatusBadgeHtml(status: AdGpoStatusType | 'missing_or_deleted', isEn: boolean): string {
  switch (status) {
    case 'enabled':
      return `<span class="badge b-emerald">${isEn ? 'Enabled (Comp + User)' : 'فعال (Computer + User)'}</span>`;
    case 'user_disabled':
      return `<span class="badge b-amber">${isEn ? 'User Disabled' : 'تنظیمات User غیرفعال'}</span>`;
    case 'computer_disabled':
      return `<span class="badge b-amber">${isEn ? 'Computer Disabled' : 'تنظیمات Computer غیرفعال'}</span>`;
    case 'all_disabled':
      return `<span class="badge b-slate">${isEn ? 'All Disabled' : 'کاملاً غیرفعال'}</span>`;
    case 'missing_or_deleted':
      return `<span class="badge b-rose">${isEn ? 'Missing / Deleted' : 'حذف‌شده / ناموجود'}</span>`;
  }
}

function renderGpoTableHtml(items: AdGpoItem[], isEn: boolean, emptyMsg: string): string {
  if (items.length === 0) {
    return `<div class="empty-msg">${escapeHtml(emptyMsg)}</div>`;
  }

  const rowsHtml = items
    .map((g) => {
      const linkedNames = g.linkedTargets.map((t) => t.ouBreadcrumb).join(' | ');
      const searchBlob = `${g.displayName} ${g.guid} ${g.owner} ${g.description} ${g.wmiFilter} ${linkedNames}`;
      const tags = [
        g.gpoStatus,
        g.linkedOuCount === 0 ? 'unlinked' : 'linked',
        g.isNew ? 'new' : '',
        g.isModified ? 'modified' : '',
      ]
        .filter(Boolean)
        .join(',');

      return `<tr data-row="1" data-search="${escapeHtml(searchBlob)}" data-tags="${escapeHtml(tags)}">
        <td>
          <div style="font-weight:800;">${escapeHtml(g.displayName)} ${
            g.isNew ? `<span class="badge b-emerald">${isEn ? 'NEW' : 'جدید'}</span>` : ''
          } ${
            g.isModified ? `<span class="badge b-amber">${isEn ? 'MODIFIED' : 'تغییریافته'}</span>` : ''
          }</div>
          <div class="mono muted">${escapeHtml(g.guid)}</div>
        </td>
        <td>${gpoStatusBadgeHtml(g.gpoStatus, isEn)}</td>
        <td class="mono">C:${g.computerVersion} / U:${g.userVersion}</td>
        <td>
          ${
            g.linkedOuCount > 0
              ? `<span class="badge b-indigo">${g.linkedOuCount} OU</span>
                 <div class="muted" style="margin-top:3px;max-width:260px;">${escapeHtml(
                   g.linkedTargets
                     .slice(0, 3)
                     .map((t) => t.ouBreadcrumb)
                     .join(' • ')
                 )}${g.linkedTargets.length > 3 ? ` (+${g.linkedTargets.length - 3})` : ''}</div>`
              : `<span class="badge b-slate">${isEn ? 'Unlinked' : 'بدون لینک'}</span>`
          }
        </td>
        <td>${escapeHtml(g.owner || '—')}</td>
        <td>${escapeHtml(fmtDate(g.whenCreated, isEn))}</td>
        <td>${escapeHtml(fmtDate(g.whenChanged, isEn))}</td>
      </tr>`;
    })
    .join('\n');

  return `<div class="table-wrap">
    <table>
      <thead><tr>
        <th>${isEn ? 'GPO Name & GUID' : 'نام GPO و GUID'}</th>
        <th>${isEn ? 'Status' : 'وضعیت'}</th>
        <th>${isEn ? 'Version (C/U)' : 'نسخه (C/U)'}</th>
        <th>${isEn ? 'Linked OUs' : 'OUهای متصل'}</th>
        <th>${isEn ? 'Owner' : 'مالک'}</th>
        <th>${isEn ? 'Created' : 'زمان ایجاد'}</th>
        <th>${isEn ? 'Last Modified' : 'آخرین تغییر'}</th>
      </tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="empty-msg dynamic-empty" style="display:none;">${
      isEn ? 'No GPOs match the current search or filter.' : 'هیچ GPO مطابق با جستجو یا فیلتر فعلی یافت نشد.'
    }</div>
  </div>`;
}

export function buildAdGpoHtmlReport(params: {
  data: AdGpoReportResult;
  scope: AdReportExportScope;
  activeSubTab: 'all' | 'new' | 'modified' | 'deleted' | 'ou_links';
  filteredItems: {
    all: AdGpoItem[];
    new: AdGpoItem[];
    modified: AdGpoItem[];
    deleted: AdGpoDeletedItem[];
    ouLinks: AdGpoOuLinkItem[];
    events: AdGpoEventLogItem[];
  };
  filterSummaryText: string;
  isEn: boolean;
  isLightMode: boolean;
}): string {
  const { data, scope, activeSubTab, filteredItems, filterSummaryText, isEn, isLightMode } = params;
  const isFiltered = scope === 'filtered';

  const allList = isFiltered ? filteredItems.all : data.allGpos;
  const newList = isFiltered ? filteredItems.new : data.newGpos;
  const modList = isFiltered ? filteredItems.modified : data.modifiedGpos;
  const delList = isFiltered ? filteredItems.deleted : data.deletedGpos;
  const linksList = isFiltered ? filteredItems.ouLinks : data.ouLinks;
  const evtList = isFiltered ? filteredItems.events : data.gpoAuditEvents;

  const head = buildSharedStylesAndHead({
    title: `${isEn ? 'AD Group Policy (GPO) Report' : 'گزارش Group Policy (GPO)'} — ${data.connectionInfo.domainName}`,
    isEn,
    isLightMode,
    accentHex: '#2563eb',
    accent2Hex: '#4f46e5',
  });

  const sections = [
    {
      id: 'all',
      label: isEn ? 'All GPOs' : 'فهرست تمام GPOها',
      count: allList.length,
      show: !isFiltered || activeSubTab === 'all',
      html: renderGpoTableHtml(allList, isEn, isEn ? 'No GPOs match this scope.' : 'هیچ GPO در این بازه یافت نشد.'),
    },
    {
      id: 'new',
      label: isEn ? 'New GPOs' : 'GPOهای جدید',
      count: newList.length,
      show: !isFiltered || activeSubTab === 'new',
      html: renderGpoTableHtml(newList, isEn, isEn ? 'No new GPOs found.' : 'GPO جدیدی یافت نشد.'),
    },
    {
      id: 'modified',
      label: isEn ? 'Modified GPOs' : 'GPOهای تغییر داده‌شده',
      count: modList.length,
      show: !isFiltered || activeSubTab === 'modified',
      html: renderGpoTableHtml(modList, isEn, isEn ? 'No modified GPOs found.' : 'GPO تغییر داده‌شده‌ای یافت نشد.'),
    },
    {
      id: 'deleted',
      label: isEn ? 'Deleted GPOs' : 'GPOهای حذف‌شده',
      count: delList.length,
      show: !isFiltered || activeSubTab === 'deleted',
      html:
        delList.length === 0
          ? `<div class="empty-msg">${isEn ? 'No deleted GPOs found.' : 'هیچ GPO حذف‌شده‌ای یافت نشد.'}</div>`
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>${isEn ? 'Deleted GPO' : 'GPO حذف‌شده'}</th>
                <th>${isEn ? 'Deleted By' : 'حذف‌کننده'}</th>
                <th>${isEn ? 'Deleted At' : 'زمان حذف'}</th>
                <th>${isEn ? 'Last Known Parent' : 'مسیر قبلی'}</th>
                <th>${isEn ? 'Source' : 'منبع'}</th>
              </tr></thead>
              <tbody>${delList
                .map(
                  (d) =>
                    `<tr data-row="1" data-search="${escapeHtml(`${d.displayName} ${d.guid} ${d.deletedBy} ${d.lastKnownParent}`)}" data-tags="deleted">
                      <td><strong style="color:#fb7185;">${escapeHtml(d.displayName)}</strong><div class="mono muted">${escapeHtml(d.guid)}</div></td>
                      <td><span class="badge b-cyan mono">${escapeHtml(d.deletedBy || '—')}</span></td>
                      <td>${escapeHtml(fmtDate(d.deletedAt || d.whenChanged, isEn))}</td>
                      <td class="mono muted">${escapeHtml(d.lastKnownParent || '—')}</td>
                      <td><span class="badge b-rose">${escapeHtml(d.source)}</span></td>
                    </tr>`
                )
                .join('')}</tbody>
            </table><div class="empty-msg dynamic-empty" style="display:none;">${
              isEn ? 'No rows match filter.' : 'موردی یافت نشد.'
            }</div></div>`,
    },
    {
      id: 'ou_links',
      label: isEn ? 'GPOs Linked to OUs' : 'GPOهای متصل به OUها',
      count: linksList.length,
      show: !isFiltered || activeSubTab === 'ou_links',
      html:
        linksList.length === 0
          ? `<div class="empty-msg">${isEn ? 'No OU links found.' : 'اتصال OU یافت نشد.'}</div>`
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>${isEn ? 'OU / Container' : 'OU / کانتینر'}</th>
                <th>${isEn ? 'Order' : 'ترتیب'}</th>
                <th>${isEn ? 'Linked GPO' : 'GPO متصل'}</th>
                <th>${isEn ? 'Link State' : 'وضعیت لینک'}</th>
                <th>${isEn ? 'Flags' : 'پرچم‌ها'}</th>
                <th>${isEn ? 'GPO Status' : 'وضعیت GPO'}</th>
              </tr></thead>
              <tbody>${linksList
                .map((l) => {
                  const tags = [
                    l.gpoStatus,
                    l.enforced ? 'enforced' : '',
                    l.blockInheritance ? 'block_inheritance' : '',
                    l.isOrphanedLink ? 'orphaned' : '',
                    l.linkEnabled ? 'enabled' : 'disabled_link',
                  ]
                    .filter(Boolean)
                    .join(',');
                  return `<tr data-row="1" data-search="${escapeHtml(`${l.ouBreadcrumb} ${l.containerDn} ${l.gpoDisplayName} ${l.gpoGuid}`)}" data-tags="${escapeHtml(tags)}">
                    <td>
                      <span class="badge b-blue mono">${escapeHtml(l.containerType)}</span>
                      <strong>${escapeHtml(l.ouBreadcrumb)}</strong>
                      <div class="mono muted">${escapeHtml(l.containerDn)}</div>
                    </td>
                    <td class="mono">#${l.linkOrder}</td>
                    <td>
                      <strong${l.isOrphanedLink ? ' style="color:#fb7185;"' : ''}>${escapeHtml(l.gpoDisplayName)}</strong>
                      <div class="mono muted">${escapeHtml(l.gpoGuid)}</div>
                    </td>
                    <td>${
                      l.linkEnabled
                        ? `<span class="badge b-emerald">${isEn ? 'Link Enabled' : 'لینک فعال'}</span>`
                        : `<span class="badge b-slate">${isEn ? 'Link Disabled' : 'لینک غیرفعال'}</span>`
                    }</td>
                    <td>
                      ${l.enforced ? '<span class="badge b-rose">Enforced</span>' : ''}
                      ${l.blockInheritance ? '<span class="badge b-amber">Block Inheritance</span>' : ''}
                      ${!l.enforced && !l.blockInheritance ? '<span class="muted">—</span>' : ''}
                    </td>
                    <td>${gpoStatusBadgeHtml(l.gpoStatus, isEn)}</td>
                  </tr>`;
                })
                .join('')}</tbody>
            </table><div class="empty-msg dynamic-empty" style="display:none;">${
              isEn ? 'No OU links match filter.' : 'اتصال OU مطابق فیلتر یافت نشد.'
            }</div></div>`,
    },
    {
      id: 'events',
      label: isEn ? 'DC Security Events (5136/5137/5141)' : 'رویدادهای Security (5136/5137/5141)',
      count: evtList.length,
      show: !isFiltered || ['new', 'modified', 'deleted'].includes(activeSubTab),
      html:
        evtList.length === 0
          ? `<div class="empty-msg">${isEn ? 'No GPO audit events collected.' : 'رویداد Security برای GPO ثبت نشده است.'}</div>`
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>Event</th>
                <th>${isEn ? 'Timestamp' : 'زمان'}</th>
                <th>${isEn ? 'Actor (Admin)' : 'انجام‌دهنده'}</th>
                <th>${isEn ? 'GPO / Object' : 'GPO / شیء'}</th>
                <th>${isEn ? 'Attribute / Op' : 'ویژگی / عملیات'}</th>
                <th>DC</th>
              </tr></thead>
              <tbody>${evtList
                .map(
                  (ev) =>
                    `<tr data-row="1" data-search="${escapeHtml(`${ev.eventId} ${ev.actor} ${ev.gpoDisplayName} ${ev.gpoGuid} ${ev.attributeName} ${ev.dcHost}`)}" data-tags="${escapeHtml(ev.action)}">
                      <td><span class="badge ${
                        ev.action === 'created' ? 'b-emerald' : ev.action === 'deleted' ? 'b-rose' : 'b-amber'
                      } mono">${ev.eventId}</span></td>
                      <td>${escapeHtml(fmtDate(ev.timestamp, isEn))}</td>
                      <td class="mono">${escapeHtml(ev.actor)}</td>
                      <td><strong>${escapeHtml(ev.gpoDisplayName)}</strong><div class="mono muted">${escapeHtml(ev.gpoGuid || ev.objectDn)}</div></td>
                      <td class="mono">${escapeHtml(ev.attributeName ? `${ev.attributeName} (${ev.operationType})` : ev.operationType || '—')}</td>
                      <td class="mono muted">${escapeHtml(ev.dcHost)}</td>
                    </tr>`
                )
                .join('')}</tbody>
            </table><div class="empty-msg dynamic-empty" style="display:none;">${
              isEn ? 'No events match filter.' : 'رویدادی یافت نشد.'
            }</div></div>`,
    },
  ].filter((s) => s.show);

  const initialSectionId =
    sections.find((s) => s.id === activeSubTab)?.id || sections[0]?.id || 'all';

  const gpoDistItems = [
    {
      label: isEn ? 'Enabled GPOs' : 'GPOهای فعال',
      count: data.summary.enabledGpos,
      total: Math.max(1, data.summary.totalGpos),
      color: '#10b981',
    },
    {
      label: isEn ? 'Partially / Fully Disabled' : 'نیمه‌غیرفعال یا کاملاً غیرفعال',
      count: data.summary.partialDisabledGpos + data.summary.disabledGpos,
      total: Math.max(1, data.summary.totalGpos),
      color: '#f59e0b',
    },
    {
      label: isEn ? 'Unlinked GPOs' : 'GPOهای بدون لینک',
      count: data.summary.unlinkedGpos,
      total: Math.max(1, data.summary.totalGpos),
      color: '#64748b',
    },
    {
      label: isEn ? 'Enforced Links' : 'لینک‌های Enforced',
      count: data.summary.enforcedLinksCount,
      total: Math.max(1, data.summary.totalLinksCount),
      color: '#f43f5e',
    },
    {
      label: isEn ? 'Block Inheritance OUs' : 'OUهای Block Inheritance',
      count: data.summary.blockInheritanceOuCount,
      total: Math.max(1, data.summary.linkedOuCount),
      color: '#fb923c',
    },
    {
      label: isEn ? 'Orphaned Links' : 'لینک‌های یتیم / حذف‌شده',
      count: data.summary.orphanedLinksCount,
      total: Math.max(1, data.summary.totalLinksCount),
      color: '#e11d48',
    },
  ];

  return `${head}
<body>
  <div class="page-wrap">
    <header class="hero">
      <div>
        <h1>
          <span>${isEn ? 'Active Directory Group Policy (GPO) Report' : 'گزارش Group Policy (GPO) اکتیو دایرکتوری'}</span>
          <span class="hero-badge">${
            isFiltered
              ? isEn
                ? 'Filtered Report'
                : 'گزارش بر اساس فیلتر فعلی'
              : isEn
              ? 'Full Domain Report'
              : 'گزارش کامل (کلی)'
          }</span>
        </h1>
        <div class="hero-meta">
          <span class="hero-chip">${isEn ? 'Domain' : 'دامین'}: <strong>${escapeHtml(data.connectionInfo.domainName)}</strong></span>
          <span class="hero-chip">DC: <strong class="mono">${escapeHtml(data.connectionInfo.domainController)}</strong></span>
          <span class="hero-chip">${data.connectionInfo.ldapMethod.toUpperCase()}:${data.connectionInfo.ldapPort}</span>
          <span class="hero-chip">${isEn ? 'Lookback Window:' : 'بازه بررسی:'} ${data.lookbackDays}d</span>
          <span class="hero-chip">${isEn ? 'Collected:' : 'زمان:'} ${escapeHtml(fmtDate(data.collectedAt, isEn))}</span>
        </div>
      </div>
      <div class="hero-actions">
        <button type="button" class="hero-btn" onclick="window.__toggleTheme()">🌗 ${isEn ? 'Theme' : 'تغییر تم'}</button>
        <button type="button" class="hero-btn" onclick="window.print()">🖨️ ${isEn ? 'Print / PDF' : 'چاپ / PDF'}</button>
      </div>
    </header>

    <div class="scope-banner">
      <div>
        <strong>${isEn ? 'Export Scope:' : 'محدوده خروجی گزارش:'}</strong>
        <span class="badge ${isFiltered ? 'b-amber' : 'b-emerald'}">${
          isFiltered
            ? isEn
              ? `Filtered (${activeSubTab})`
              : `فیلترشده (${activeSubTab})`
            : isEn
            ? 'Full Report (All Sections)'
            : 'گزارش کلی (همه تب‌ها و بخش‌ها)'
        }</span>
        <span class="muted" style="margin-inline-start:8px;">${escapeHtml(filterSummaryText)}</span>
      </div>
      <div class="muted">${escapeHtml(isEn ? data.connectionInfo.eventLogNoteEn : data.connectionInfo.eventLogNoteFa)}</div>
    </div>

    <section class="kpi-grid">
      <button type="button" class="kpi-card" style="--kpi-accent:#3b82f6;" data-jump="all" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'All GPOs' : 'کل GPOها'}</div>
        <div class="kpi-val">${data.summary.totalGpos}</div>
        <div class="kpi-sub">${data.summary.enabledGpos} ${isEn ? 'enabled' : 'فعال'} • ${data.summary.unlinkedGpos} ${isEn ? 'unlinked' : 'بدون لینک'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#10b981;" data-jump="new" data-quick="all">
        <div class="kpi-lbl">${isEn ? `New (${data.lookbackDays}d)` : `GPOهای جدید (${data.lookbackDays} روز)`}</div>
        <div class="kpi-val">${data.summary.newGposCount}</div>
        <div class="kpi-sub">${isEn ? 'Recently created' : 'اخیراً ایجاد شده'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#f59e0b;" data-jump="modified" data-quick="all">
        <div class="kpi-lbl">${isEn ? `Modified (${data.lookbackDays}d)` : `تغییر داده‌شده (${data.lookbackDays} روز)`}</div>
        <div class="kpi-val">${data.summary.modifiedGposCount}</div>
        <div class="kpi-sub">${isEn ? 'Settings/Version updated' : 'به‌روزرسانی‌شده'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#f43f5e;" data-jump="deleted" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'Deleted GPOs' : 'GPOهای حذف‌شده'}</div>
        <div class="kpi-val">${data.summary.deletedGposCount}</div>
        <div class="kpi-sub">Recycle Bin / 5141</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#6366f1;" data-jump="ou_links" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'OU / Domain Links' : 'لینک‌های OU / دامین'}</div>
        <div class="kpi-val">${data.summary.totalLinksCount}</div>
        <div class="kpi-sub">${data.summary.linkedOuCount} OUs • ${data.summary.enforcedLinksCount} Enforced</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#e11d48;" data-jump="ou_links" data-quick="orphaned">
        <div class="kpi-lbl">${isEn ? 'Policy Health Alerts' : 'هشدارهای وضعیت'}</div>
        <div class="kpi-val">${data.summary.orphanedLinksCount}</div>
        <div class="kpi-sub">${isEn ? `${data.summary.blockInheritanceOuCount} Block-Inh OUs` : `${data.summary.blockInheritanceOuCount} OU مسدود ارث‌بری`}</div>
      </button>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">${isEn ? 'Policy Health & OU Linkage Overview' : 'نمای کلی سلامت سیاست‌ها و لینک‌های OU'}</h2>
        <span class="muted">${escapeHtml(isEn ? data.connectionInfo.deletedObjectsNoteEn : data.connectionInfo.deletedObjectsNoteFa)}</span>
      </div>
      <div class="dist-grid">
        ${gpoDistItems
          .map((d) => {
            const pct = Math.min(100, Math.round((d.count / d.total) * 100));
            return `<div class="dist-item">
              <div class="dist-top">
                <span>${escapeHtml(d.label)}</span>
                <span class="mono">${d.count} (${pct}%)</span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.max(d.count > 0 ? 4 : 0, pct)}%;background:${d.color};"></div></div>
            </div>`;
          })
          .join('')}
      </div>
    </section>

    <div class="toolbar" id="reportToolbar">
      <div class="tabs-row">
        ${sections
          .map(
            (s) =>
              `<button type="button" class="tab-btn${s.id === initialSectionId ? ' active' : ''}" data-sec="${escapeHtml(s.id)}">
                <span>${escapeHtml(s.label)}</span>
                <span class="tab-cnt">${s.count}</span>
              </button>`
          )
          .join('')}
      </div>
      <div class="controls-row">
        <div class="search-box">
          <input type="search" id="reportSearch" class="search-input" placeholder="${
            isEn
              ? 'Live search GPO name, GUID, OU, owner, event actor...'
              : 'جستجوی زنده نام GPO، GUID، OU، مالک یا انجام‌دهنده رویداد...'
          }" />
        </div>
        <div class="filter-group">
          <select id="reportQuickFilter" class="filter-select">
            <option value="all">${isEn ? 'All Items' : 'همه موارد'}</option>
            <option value="enabled">${isEn ? 'Enabled' : 'فعال'}</option>
            <option value="user_disabled">${isEn ? 'User Disabled' : 'User غیرفعال'}</option>
            <option value="computer_disabled">${isEn ? 'Computer Disabled' : 'Computer غیرفعال'}</option>
            <option value="all_disabled">${isEn ? 'All Disabled' : 'کاملاً غیرفعال'}</option>
            <option value="unlinked">${isEn ? 'Unlinked GPOs' : 'بدون لینک'}</option>
            <option value="enforced">Enforced Links</option>
            <option value="block_inheritance">Block Inheritance OUs</option>
            <option value="orphaned">${isEn ? 'Orphaned Links' : 'لینک‌های یتیم'}</option>
          </select>
          <button type="button" id="resetFiltersBtn" class="btn-reset">${isEn ? 'Reset' : 'بازنشانی'}</button>
          <span id="visibleRowCount" class="count-pill">0 / 0</span>
        </div>
      </div>
    </div>

    ${sections
      .map(
        (s) =>
          `<section class="panel section-pane${s.id === initialSectionId ? ' active' : ''}" data-sec="${escapeHtml(s.id)}">
            <div class="panel-head">
              <h2 class="panel-title">${escapeHtml(s.label)}</h2>
              <span class="count-pill">${s.count}</span>
            </div>
            ${s.html}
          </section>`
      )
      .join('\n')}
  </div>
  ${buildInteractiveReportScript(initialSectionId)}
</body>
</html>`;
}

function getUserAttrForHtml(user: AdReportUserRecord, key: string): unknown {
  if (key in user && key !== 'attributes') {
    return (user as any)[key];
  }
  const low = key.toLowerCase();
  for (const [k, v] of Object.entries(user)) {
    if (k !== 'attributes' && k.toLowerCase() === low) return v;
  }
  return user.attributes?.[low] ?? '';
}

function formatCustomCellHtml(
  val: unknown,
  meta: AdReportAttributeMeta | undefined,
  isEn: boolean
): string {
  if (meta?.valueType === 'boolean' || typeof val === 'boolean') {
    const boolVal = Boolean(val);
    if (meta?.key === 'accountEnabled') {
      return boolVal
        ? `<span class="badge b-emerald">${isEn ? 'Enabled' : 'فعال'}</span>`
        : `<span class="badge b-rose">${isEn ? 'Disabled' : 'غیرفعال'}</span>`;
    }
    if (
      meta?.key === 'passwordNeverExpires' ||
      meta?.key === 'accountLocked' ||
      meta?.key === 'passwordExpired' ||
      meta?.key === 'dontRequirePreauth' ||
      meta?.key === 'passwordNotRequired' ||
      meta?.key === 'desKeyOnly'
    ) {
      return boolVal
        ? `<span class="badge b-amber">${isEn ? 'Yes' : 'بله'}</span>`
        : `<span class="badge b-slate">${isEn ? 'No' : 'خیر'}</span>`;
    }
    return boolVal
      ? `<span class="badge b-indigo">${isEn ? 'Yes' : 'بله'}</span>`
      : `<span class="muted">${isEn ? 'No' : 'خیر'}</span>`;
  }
  if (meta?.valueType === 'date' && typeof val === 'string' && val) {
    return `<span class="mono">${escapeHtml(fmtDate(val, isEn))}</span>`;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return '<span class="muted">—</span>';
    return escapeHtml(val.slice(0, 8).join(', ')) + (val.length > 8 ? ` (+${val.length - 8})` : '');
  }
  const str = String(val ?? '').trim();
  if (!str) return '<span class="muted">—</span>';
  if (
    [
      'samAccountName',
      'telephoneNumber',
      'ipPhone',
      'mobile',
      'employeeID',
      'employeeNumber',
      'userPrincipalName',
      'mail',
      'objectSid',
      'objectGuid',
      'primaryGroupID',
    ].includes(meta?.key || '')
  ) {
    return `<span class="mono" dir="ltr">${escapeHtml(str)}</span>`;
  }
  return escapeHtml(str);
}

export function buildAdCustomUserHtmlReport(params: {
  data: AdReportScanResult;
  users: AdReportUserRecord[];
  columns: string[];
  catalogMap: Record<string, AdReportAttributeMeta>;
  reportTitle: string;
  scope: AdReportExportScope;
  filterSummaryText: string;
  isEn: boolean;
  isLightMode: boolean;
}): string {
  const { data, users, columns, catalogMap, reportTitle, scope, filterSummaryText, isEn, isLightMode } = params;
  const activeColumns =
    columns.length > 0
      ? columns
      : ['displayName', 'samAccountName', 'department', 'title', 'mail', 'telephoneNumber', 'ipPhone', 'accountEnabled', 'passwordNeverExpires'];

  const head = buildSharedStylesAndHead({
    title: `${reportTitle} — ${data.connectionInfo.domainName}`,
    isEn,
    isLightMode,
    accentHex: '#059669',
    accent2Hex: '#0284c7',
  });

  const deptCountsMap = new Map<string, { total: number; enabled: number; pne: number; noPhone: number }>();
  for (const u of users) {
    const key = u.department.trim() || (isEn ? '(No Department)' : '(بدون دپارتمان)');
    const cur = deptCountsMap.get(key) || { total: 0, enabled: 0, pne: 0, noPhone: 0 };
    cur.total += 1;
    if (u.accountEnabled) cur.enabled += 1;
    if (u.passwordNeverExpires) cur.pne += 1;
    if (!u.telephoneNumber && !u.ipPhone && !u.mobile) cur.noPhone += 1;
    deptCountsMap.set(key, cur);
  }
  const deptRows = Array.from(deptCountsMap.entries()).sort((a, b) => b[1].total - a[1].total);

  const usersTableRowsHtml = users
    .map((u, idx) => {
      const cellsHtml = activeColumns
        .map((colKey) => {
          const meta = catalogMap[colKey] || catalogMap[colKey.toLowerCase()];
          const val = getUserAttrForHtml(u, colKey);
          return `<td>${formatCustomCellHtml(val, meta, isEn)}</td>`;
        })
        .join('');

      const tags = [
        u.accountEnabled ? 'enabled' : 'disabled',
        u.accountLocked ? 'locked' : '',
        u.passwordNeverExpires ? 'never_expires' : '',
        !u.telephoneNumber && !u.ipPhone ? 'missing_phone' : '',
        !u.mail ? 'missing_mail' : '',
        !u.title ? 'missing_title' : '',
      ]
        .filter(Boolean)
        .join(',');

      const searchParts = [
        u.displayName,
        u.samAccountName,
        u.userPrincipalName,
        u.department,
        u.title,
        u.mail,
        u.telephoneNumber,
        u.ipPhone,
        u.mobile,
        u.ouPath,
        ...activeColumns.map((k) => String(getUserAttrForHtml(u, k) ?? '')),
      ];

      return `<tr data-row="1" data-search="${escapeHtml(searchParts.join(' '))}" data-tags="${escapeHtml(tags)}">
        <td class="mono muted">${idx + 1}</td>
        ${cellsHtml}
      </tr>`;
    })
    .join('\n');

  const deptTableRowsHtml = deptRows
    .map(([deptName, stat]) => {
      const tags = [stat.pne > 0 ? 'never_expires' : '', stat.noPhone > 0 ? 'missing_phone' : '']
        .filter(Boolean)
        .join(',');
      return `<tr data-row="1" data-search="${escapeHtml(deptName)}" data-tags="${escapeHtml(tags)}">
        <td><strong>${escapeHtml(deptName)}</strong></td>
        <td class="mono">${stat.total}</td>
        <td class="mono"><span class="badge b-emerald">${stat.enabled}</span></td>
        <td class="mono"><span class="badge ${stat.total - stat.enabled > 0 ? 'b-rose' : 'b-slate'}">${stat.total - stat.enabled}</span></td>
        <td class="mono"><span class="badge ${stat.pne > 0 ? 'b-amber' : 'b-slate'}">${stat.pne}</span></td>
        <td class="mono"><span class="badge ${stat.noPhone > 0 ? 'b-amber' : 'b-slate'}">${stat.noPhone}</span></td>
      </tr>`;
    })
    .join('\n');

  const enabledMatched = users.filter((u) => u.accountEnabled).length;
  const pneMatched = users.filter((u) => u.passwordNeverExpires).length;
  const missingPhoneMatched = users.filter((u) => !u.telephoneNumber && !u.ipPhone).length;
  const missingMailMatched = users.filter((u) => !u.mail).length;

  return `${head}
<body>
  <div class="page-wrap">
    <header class="hero">
      <div>
        <h1>
          <span>${escapeHtml(reportTitle)}</span>
          <span class="hero-badge">${
            scope === 'filtered'
              ? isEn
                ? 'Custom Filtered Report'
                : 'گزارش سفارشی فیلترشده'
              : isEn
              ? 'Full Domain AD Report'
              : 'گزارش کامل کاربران دامین'
          }</span>
        </h1>
        <div class="hero-meta">
          <span class="hero-chip">${isEn ? 'Domain' : 'دامین'}: <strong>${escapeHtml(data.connectionInfo.domainName)}</strong></span>
          <span class="hero-chip">DC: <strong class="mono">${escapeHtml(data.connectionInfo.domainController)}</strong></span>
          <span class="hero-chip">${data.connectionInfo.method.toUpperCase()}:${data.connectionInfo.port}</span>
          <span class="hero-chip">${isEn ? 'Columns:' : 'ستون‌ها:'} <strong>${activeColumns.length}</strong></span>
          <span class="hero-chip">${isEn ? 'Generated:' : 'زمان:'} ${escapeHtml(fmtDate(data.collectedAt, isEn))}</span>
        </div>
      </div>
      <div class="hero-actions">
        <button type="button" class="hero-btn" onclick="window.__toggleTheme()">🌗 ${isEn ? 'Theme' : 'تغییر تم'}</button>
        <button type="button" class="hero-btn" onclick="window.print()">🖨️ ${isEn ? 'Print / PDF' : 'چاپ / PDF'}</button>
      </div>
    </header>

    <div class="scope-banner">
      <div>
        <strong>${isEn ? 'Active Criteria & Scope:' : 'شرایط و فیلترهای گزارش:'}</strong>
        <span class="badge ${scope === 'filtered' ? 'b-amber' : 'b-emerald'}">${
          scope === 'filtered'
            ? isEn
              ? `Filtered (${users.length} / ${data.summary.totalUsersScanned})`
              : `فیلترشده (${users.length} از ${data.summary.totalUsersScanned})`
            : isEn
            ? `All Scanned (${users.length})`
            : `کل کاربران (${users.length})`
        }</span>
        <span class="muted" style="margin-inline-start:8px;">${escapeHtml(filterSummaryText)}</span>
      </div>
      <div class="muted">${isEn ? 'Records:' : 'تعداد رکورد:'} <strong>${users.length}</strong></div>
    </div>

    <section class="kpi-grid">
      <button type="button" class="kpi-card" style="--kpi-accent:#0284c7;" data-jump="users" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'Exported Users' : 'کاربران خروجی'}</div>
        <div class="kpi-val">${users.length}</div>
        <div class="kpi-sub">${enabledMatched} ${isEn ? 'enabled' : 'فعال'} • ${users.length - enabledMatched} ${isEn ? 'disabled' : 'غیرفعال'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#10b981;" data-jump="departments" data-quick="all">
        <div class="kpi-lbl">${isEn ? 'Departments' : 'دپارتمان‌ها'}</div>
        <div class="kpi-val">${deptRows.length}</div>
        <div class="kpi-sub">${isEn ? 'Distinct departments' : 'دپارتمان یکتا'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#f59e0b;" data-jump="users" data-quick="never_expires">
        <div class="kpi-lbl">${isEn ? 'Password Never Expires' : 'رمز بدون انقضا'}</div>
        <div class="kpi-val">${pneMatched}</div>
        <div class="kpi-sub">${isEn ? 'UAC 0x10000 Flag' : 'پرچم DONT_EXPIRE_PASSWORD'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#6366f1;" data-jump="users" data-quick="missing_phone">
        <div class="kpi-lbl">${isEn ? 'Missing Phone / Ext' : 'فاقد تلفن / داخلی'}</div>
        <div class="kpi-val">${missingPhoneMatched}</div>
        <div class="kpi-sub">${isEn ? 'No telephoneNumber & ipPhone' : 'بدون شماره تلفن و داخلی'}</div>
      </button>
      <button type="button" class="kpi-card" style="--kpi-accent:#e11d48;" data-jump="users" data-quick="missing_mail">
        <div class="kpi-lbl">${isEn ? 'Missing Email' : 'فاقد ایمیل'}</div>
        <div class="kpi-val">${missingMailMatched}</div>
        <div class="kpi-sub">${isEn ? 'Empty mail attribute' : 'فیلد mail خالی'}</div>
      </button>
    </section>

    <div class="toolbar" id="reportToolbar">
      <div class="tabs-row">
        <button type="button" class="tab-btn active" data-sec="users">
          <span>${isEn ? 'Users & Extracted Attributes' : 'کاربران و ویژگی‌های استخراج‌شده'}</span>
          <span class="tab-cnt">${users.length}</span>
        </button>
        <button type="button" class="tab-btn" data-sec="departments">
          <span>${isEn ? 'Department Breakdown' : 'خلاصه تفکیک دپارتمان‌ها'}</span>
          <span class="tab-cnt">${deptRows.length}</span>
        </button>
      </div>
      <div class="controls-row">
        <div class="search-box">
          <input type="search" id="reportSearch" class="search-input" placeholder="${
            isEn
              ? 'Live search name, username, department, phone, extension, email...'
              : 'جستجوی زنده نام، نام کاربری، دپارتمان، تلفن، داخلی، ایمیل و سایر فیلدها...'
          }" />
        </div>
        <div class="filter-group">
          <select id="reportQuickFilter" class="filter-select">
            <option value="all">${isEn ? 'All Records' : 'همه موارد'}</option>
            <option value="enabled">${isEn ? 'Enabled Only' : 'فقط فعال'}</option>
            <option value="disabled">${isEn ? 'Disabled Only' : 'فقط غیرفعال'}</option>
            <option value="never_expires">${isEn ? 'Password Never Expires' : 'رمز بدون انقضا'}</option>
            <option value="missing_phone">${isEn ? 'Missing Phone & Ext' : 'فاقد تلفن و داخلی'}</option>
            <option value="missing_mail">${isEn ? 'Missing Email' : 'فاقد ایمیل'}</option>
            <option value="missing_title">${isEn ? 'Missing Job Title' : 'فاقد سمت سازمانی'}</option>
          </select>
          <button type="button" id="resetFiltersBtn" class="btn-reset">${isEn ? 'Reset' : 'بازنشانی'}</button>
          <span id="visibleRowCount" class="count-pill">0 / 0</span>
        </div>
      </div>
    </div>

    <section class="panel section-pane active" data-sec="users">
      <div class="panel-head">
        <h2 class="panel-title">${isEn ? 'Active Directory Users Report' : 'جدول گزارش کاربران اکتیو دایرکتوری'}</h2>
        <span class="count-pill">${users.length}</span>
      </div>
      ${
        users.length === 0
          ? `<div class="empty-msg">${isEn ? 'No users matched your report criteria.' : 'هیچ کاربری مطابق شرایط گزارش یافت نشد.'}</div>`
          : `<div class="table-wrap">
              <table>
                <thead><tr>
                  <th>#</th>
                  ${activeColumns
                    .map((colKey) => {
                      const meta = catalogMap[colKey] || catalogMap[colKey.toLowerCase()];
                      const lbl = meta ? (isEn ? meta.labelEn : meta.labelFa) : colKey;
                      return `<th>${escapeHtml(lbl)}</th>`;
                    })
                    .join('')}
                </tr></thead>
                <tbody>${usersTableRowsHtml}</tbody>
              </table>
              <div class="empty-msg dynamic-empty" style="display:none;">${
                isEn ? 'No users match the current search or quick filter.' : 'هیچ کاربری مطابق با جستجو یا فیلتر سریع یافت نشد.'
              }</div>
            </div>`
      }
    </section>

    <section class="panel section-pane" data-sec="departments">
      <div class="panel-head">
        <h2 class="panel-title">${isEn ? 'Department Summary Breakdown' : 'خلاصه وضعیت بر اساس دپارتمان'}</h2>
        <span class="count-pill">${deptRows.length}</span>
      </div>
      ${
        deptRows.length === 0
          ? `<div class="empty-msg">${isEn ? 'No department records available.' : 'دپارتمانی یافت نشد.'}</div>`
          : `<div class="table-wrap">
              <table>
                <thead><tr>
                  <th>${isEn ? 'Department' : 'دپارتمان'}</th>
                  <th>${isEn ? 'Total Users' : 'کل کاربران'}</th>
                  <th>${isEn ? 'Enabled' : 'فعال'}</th>
                  <th>${isEn ? 'Disabled' : 'غیرفعال'}</th>
                  <th>${isEn ? 'Never Expires' : 'رمز بدون انقضا'}</th>
                  <th>${isEn ? 'Missing Phone' : 'فاقد تلفن/موبایل'}</th>
                </tr></thead>
                <tbody>${deptTableRowsHtml}</tbody>
              </table>
              <div class="empty-msg dynamic-empty" style="display:none;">${
                isEn ? 'No departments match filter.' : 'دپارتمانی یافت نشد.'
              }</div>
            </div>`
      }
    </section>
  </div>
  ${buildInteractiveReportScript('users')}
</body>
</html>`;
}

