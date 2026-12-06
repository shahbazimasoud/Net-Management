import {
  SdpAssetDetailPayload,
  SdpAssetItem,
} from '../types';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(raw: unknown): string {
  const s = String(raw ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function formatDateLabel(raw: string | null | undefined, displayFallback: string, isEn: boolean): string {
  if (displayFallback && displayFallback.trim()) return displayFallback.trim();
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function formatDateTimeLabel(raw: string | null | undefined, displayFallback: string, isEn: boolean): string {
  if (displayFallback && displayFallback.trim()) return displayFallback.trim();
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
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

function stateBadgeStyle(bucket: SdpAssetItem['state']['bucket']): string {
  switch (bucket) {
    case 'in_use':
      return 'background:#dcfce7;color:#166534;border:1px solid #86efac;';
    case 'in_store':
      return 'background:#e0f2fe;color:#075985;border:1px solid #7dd3fc;';
    case 'repair':
      return 'background:#fef3c7;color:#92400e;border:1px solid #fcd34d;';
    case 'disposed':
      return 'background:#ffe4e6;color:#9f1239;border:1px solid #fda4af;';
    default:
      return 'background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;';
  }
}

function wrapPrintDocument(params: {
  title: string;
  subtitle: string;
  isEn: boolean;
  generatedAt: string;
  bodyHtml: string;
}): string {
  const dir = params.isEn ? 'ltr' : 'rtl';
  const lang = params.isEn ? 'en' : 'fa';
  const printLabel = params.isEn ? 'Print / Save PDF' : 'چاپ / ذخیره PDF';

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(params.title)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; }
  body {
    font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif;
    margin: 0;
    padding: 24px;
    color: #0f172a;
    background: #f8fafc;
    font-size: 12px;
    line-height: 1.5;
  }
  .container { max-width: 1280px; margin: 0 auto; }
  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 12px;
    padding: 16px 20px;
    margin-bottom: 18px;
  }
  .toolbar h1 { margin: 0 0 4px 0; font-size: 18px; font-weight: 700; color: #0f172a; }
  .subtitle { color: #475569; font-size: 12px; }
  .meta-line { color: #64748b; font-size: 11px; margin-top: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .btn-print {
    background: #0d9488;
    color: #ffffff;
    border: none;
    border-radius: 8px;
    padding: 9px 16px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
    margin-bottom: 16px;
  }
  .kpi-box {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px 14px;
  }
  .kpi-label { font-size: 11px; color: #64748b; font-weight: 600; }
  .kpi-value { font-size: 20px; font-weight: 700; color: #0f172a; margin-top: 2px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 16px 18px;
    margin-bottom: 16px;
    page-break-inside: avoid;
  }
  .card h2 {
    margin: 0 0 12px 0;
    font-size: 14px;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 8px;
  }
  .filter-bar {
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 9px 12px;
    margin-bottom: 14px;
    font-size: 11px;
    color: #334155;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11.5px;
    background: #ffffff;
  }
  th, td {
    border: 1px solid #e2e8f0;
    padding: 7px 9px;
    text-align: start;
    vertical-align: top;
  }
  th {
    background: #f8fafc;
    color: #334155;
    font-weight: 700;
    white-space: nowrap;
  }
  tr:nth-child(even) td { background: #fcfcfd; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
  .state-chip {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 4px;
    font-size: 10.5px;
    font-weight: 600;
    white-space: nowrap;
  }
  .spec-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 10px;
  }
  .spec-item {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 8px 10px;
    background: #f8fafc;
  }
  .spec-key { font-size: 10.5px; color: #64748b; margin-bottom: 2px; }
  .spec-val { font-size: 12px; font-weight: 600; color: #0f172a; word-break: break-word; }
  .sign-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
    margin-top: 22px;
  }
  .sign-box {
    border: 1px dashed #94a3b8;
    border-radius: 10px;
    padding: 14px 16px;
    min-height: 92px;
    background: #fafafa;
  }
  .sign-title { font-weight: 700; font-size: 12px; color: #334155; margin-bottom: 6px; }
  .sign-sub { font-size: 11px; color: #64748b; }
  @media print {
    body { background: #ffffff; padding: 0; }
    .btn-print { display: none !important; }
    .toolbar { border-color: #cbd5e1; margin-bottom: 12px; }
    .card { box-shadow: none; }
  }
</style>
</head>
<body>
<div class="container">
  <div class="toolbar">
    <div>
      <h1>${escapeHtml(params.title)}</h1>
      <div class="subtitle">${escapeHtml(params.subtitle)}</div>
      <div class="meta-line">${escapeHtml(
        params.isEn
          ? `Generated: ${params.generatedAt}`
          : `زمان تولید گزارش: ${params.generatedAt}`
      )}</div>
    </div>
    <button type="button" class="btn-print" onclick="window.print()">${escapeHtml(printLabel)}</button>
  </div>
  ${params.bodyHtml}
</div>
</body>
</html>`;
}

export function buildAssetsInventoryHtmlReport(params: {
  assets: SdpAssetItem[];
  isEn: boolean;
  connectorName: string;
  filterSummary: string;
  reportTitle?: string;
}): string {
  const { assets, isEn, connectorName, filterSummary, reportTitle } = params;
  const generatedAt = formatDateTimeLabel(new Date().toISOString(), '', isEn);
  const inUse = assets.filter((a) => a.state.bucket === 'in_use').length;
  const inStore = assets.filter((a) => a.state.bucket === 'in_store').length;
  const repairDisposed = assets.filter(
    (a) => a.state.bucket === 'repair' || a.state.bucket === 'disposed'
  ).length;
  const uniqueUsers = new Set(
    assets.filter((a) => a.assignedUser.isAssigned).map((a) => a.assignedUser.name.toLowerCase())
  ).size;
  const uniqueTypes = new Set(assets.map((a) => a.assetType.toLowerCase())).size;

  const rowsHtml = assets
    .map(
      (a, i) => `<tr>
        <td class="mono">${i + 1}</td>
        <td class="mono"><strong>${escapeHtml(a.assetTag || a.barcode || a.id)}</strong></td>
        <td><strong>${escapeHtml(a.name)}</strong>${
          a.manufacturer || a.model
            ? `<div style="font-size:10.5px;color:#64748b">${escapeHtml(
                [a.manufacturer, a.model].filter(Boolean).join(' · ')
              )}</div>`
            : ''
        }</td>
        <td>${escapeHtml(a.assetType)}${
          a.productName && a.productName !== a.assetType
            ? `<div style="font-size:10.5px;color:#64748b">${escapeHtml(a.productName)}</div>`
            : ''
        }</td>
        <td>${
          a.assignedUser.isAssigned
            ? `<strong>${escapeHtml(a.assignedUser.name)}</strong>${
                a.assignedUser.email
                  ? `<div style="font-size:10.5px;color:#64748b">${escapeHtml(a.assignedUser.email)}</div>`
                  : ''
              }`
            : `<span style="color:#94a3b8">${isEn ? 'Unassigned' : 'بدون تحویل‌گیرنده'}</span>`
        }</td>
        <td>${escapeHtml([a.department, a.site, a.location].filter(Boolean).join(' · ') || '—')}</td>
        <td class="mono">${escapeHtml(a.serialNumber || '—')}</td>
        <td><span class="state-chip" style="${stateBadgeStyle(a.state.bucket)}">${escapeHtml(
        a.state.name
      )}</span></td>
        <td class="mono">${escapeHtml(formatDateLabel(a.warrantyExpiry, a.warrantyDisplay, isEn))}</td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'Listed Assets' : 'تعداد دارایی گزارش'}</div><div class="kpi-value">${assets.length}</div></div>
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'In Use' : 'در حال استفاده'}</div><div class="kpi-value" style="color:#16a34a">${inUse}</div></div>
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'In Store' : 'موجود در انبار'}</div><div class="kpi-value" style="color:#0284c7">${inStore}</div></div>
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'Repair / Disposed' : 'تعمیر / اسقاط'}</div><div class="kpi-value" style="color:#d97706">${repairDisposed}</div></div>
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'Custodians' : 'تحویل‌گیرندگان'}</div><div class="kpi-value">${uniqueUsers}</div></div>
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'Asset Types' : 'انواع دارایی'}</div><div class="kpi-value">${uniqueTypes}</div></div>
    </div>
    <div class="filter-bar">
      <strong>${isEn ? 'Applied Filters:' : 'فیلترهای اعمال‌شده:'}</strong> ${escapeHtml(
    filterSummary || (isEn ? 'All registered assets' : 'کلیه دارایی‌های ثبت‌شده')
  )}
    </div>
    <div class="card">
      <h2>${isEn ? 'Asset Inventory Register' : 'فهرست ثبت دارایی‌ها'}</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>${isEn ? 'Asset Code / Tag' : 'کد / تگ دارایی'}</th>
            <th>${isEn ? 'Asset Name & Model' : 'نام دارایی و مدل'}</th>
            <th>${isEn ? 'Type / Product' : 'نوع / محصول'}</th>
            <th>${isEn ? 'Current Custodian' : 'تحویل‌گیرنده فعلی'}</th>
            <th>${isEn ? 'Dept / Site' : 'واحد / محل'}</th>
            <th>${isEn ? 'Serial Number' : 'شماره سریال'}</th>
            <th>${isEn ? 'State' : 'وضعیت'}</th>
            <th>${isEn ? 'Warranty' : 'گارانتی'}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  return wrapPrintDocument({
    title:
      reportTitle ||
      (isEn ? 'ManageEngine Assets Inventory Report' : 'گزارش جامع دارایی‌های ManageEngine'),
    subtitle: isEn
      ? `Source: ManageEngine ServiceDesk Plus (${connectorName})`
      : `منبع: ManageEngine ServiceDesk Plus (${connectorName})`,
    isEn,
    generatedAt,
    bodyHtml,
  });
}

export function buildUserHandoverHtmlReport(params: {
  userName: string;
  userEmail?: string;
  department?: string;
  assets: SdpAssetItem[];
  isEn: boolean;
  connectorName: string;
}): string {
  const { userName, userEmail, department, assets, isEn, connectorName } = params;
  const generatedAt = formatDateTimeLabel(new Date().toISOString(), '', isEn);

  const typeCounts = new Map<string, number>();
  for (const a of assets) {
    typeCounts.set(a.assetType, (typeCounts.get(a.assetType) || 0) + 1);
  }
  const summaryLine = Array.from(typeCounts.entries())
    .map(([t, c]) => `${t}: ${c}`)
    .join(' · ');

  const rowsHtml = assets
    .map(
      (a, idx) => `<tr>
        <td class="mono">${idx + 1}</td>
        <td class="mono"><strong>${escapeHtml(a.assetTag || a.barcode || a.id)}</strong></td>
        <td><strong>${escapeHtml(a.name)}</strong></td>
        <td>${escapeHtml(a.assetType)}${a.model ? ` (${escapeHtml(a.model)})` : ''}</td>
        <td class="mono">${escapeHtml(a.serialNumber || '—')}</td>
        <td><span class="state-chip" style="${stateBadgeStyle(a.state.bucket)}">${escapeHtml(
        a.state.name
      )}</span></td>
        <td class="mono">${escapeHtml(formatDateLabel(a.acquisitionDate, a.acquisitionDisplay, isEn))}</td>
        <td class="mono">${escapeHtml(a.ipAddress || a.macAddress || '—')}</td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <div class="card">
      <h2>${isEn ? 'Custodian Summary' : 'مشخصات تحویل‌گیرنده'}</h2>
      <div class="spec-grid">
        <div class="spec-item"><div class="spec-key">${isEn ? 'Full Name' : 'نام و نام خانوادگی'}</div><div class="spec-val">${escapeHtml(userName)}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Email' : 'ایمیل'}</div><div class="spec-val mono">${escapeHtml(userEmail || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Department' : 'دپارتمان / واحد'}</div><div class="spec-val">${escapeHtml(department || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Total Assigned Assets' : 'تعداد کل دارایی‌ها'}</div><div class="spec-val mono">${assets.length}</div></div>
      </div>
      ${
        summaryLine
          ? `<div class="filter-bar" style="margin-top:12px;margin-bottom:0"><strong>${
              isEn ? 'Asset Types Breakdown:' : 'خلاصه تفکیک نوع:'
            }</strong> ${escapeHtml(summaryLine)}</div>`
          : ''
      }
    </div>
    <div class="card">
      <h2>${isEn ? 'Assigned Assets Custody Sheet' : 'لیست اقلام و دارایی‌های تحویل‌شده'}</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>${isEn ? 'Asset Code / Tag' : 'کد / تگ دارایی'}</th>
            <th>${isEn ? 'Asset Name' : 'نام دارایی'}</th>
            <th>${isEn ? 'Type / Model' : 'نوع / مدل'}</th>
            <th>${isEn ? 'Serial Number' : 'شماره سریال'}</th>
            <th>${isEn ? 'State' : 'وضعیت'}</th>
            <th>${isEn ? 'Acquisition' : 'تاریخ تخصیص/خرید'}</th>
            <th>${isEn ? 'IP / MAC' : 'آی‌پی / مک'}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="sign-grid">
        <div class="sign-box">
          <div class="sign-title">${isEn ? 'Custodian Acknowledgment' : 'تایید و امضای تحویل‌گیرنده'}</div>
          <div class="sign-sub">${escapeHtml(
            isEn
              ? `I confirm receipt and custody of the ${assets.length} asset(s) listed above.`
              : `تحویل صحیح و سلامت ${assets.length} قلم دارایی مندرج در جدول فوق مورد تایید است.`
          )}</div>
        </div>
        <div class="sign-box">
          <div class="sign-title">${isEn ? 'IT & Asset Control Approval' : 'تایید واحد فناوری اطلاعات و اموال'}</div>
          <div class="sign-sub">${escapeHtml(
            isEn ? `Verified against ${connectorName}` : `تطبیق داده‌شده با ${connectorName}`
          )}</div>
        </div>
      </div>
    </div>
  `;

  return wrapPrintDocument({
    title: isEn ? `User Asset Custody Sheet — ${userName}` : `فرم تحویل دارایی کاربر — ${userName}`,
    subtitle: isEn
      ? `ManageEngine ServiceDesk Plus (${connectorName})`
      : `سیستم مدیریت دارایی ManageEngine ServiceDesk Plus (${connectorName})`,
    isEn,
    generatedAt,
    bodyHtml,
  });
}

export function buildAssetTypeAllocationHtmlReport(params: {
  assetTypeName: string;
  assets: SdpAssetItem[];
  isEn: boolean;
  connectorName: string;
}): string {
  const { assetTypeName, assets, isEn, connectorName } = params;
  const generatedAt = formatDateTimeLabel(new Date().toISOString(), '', isEn);

  const byUser = new Map<string, { name: string; dept: string; items: SdpAssetItem[] }>();
  for (const a of assets) {
    const key = a.assignedUser.isAssigned ? a.assignedUser.name.toLowerCase() : '__unassigned__';
    const existing = byUser.get(key);
    if (existing) {
      existing.items.push(a);
    } else {
      byUser.set(key, {
        name: a.assignedUser.isAssigned
          ? a.assignedUser.name
          : isEn
          ? 'Unassigned / In Store'
          : 'بدون تحویل‌گیرنده (انبار)',
        dept: a.department || a.assignedUser.department || '',
        items: [a],
      });
    }
  }

  const userRows = Array.from(byUser.values())
    .sort((a, b) => b.items.length - a.items.length)
    .map(
      (grp, idx) => `<tr>
        <td class="mono">${idx + 1}</td>
        <td><strong>${escapeHtml(grp.name)}</strong>${
          grp.dept ? `<div style="font-size:10.5px;color:#64748b">${escapeHtml(grp.dept)}</div>` : ''
        }</td>
        <td class="mono"><strong>${grp.items.length}</strong></td>
        <td>${grp.items
          .map(
            (x) =>
              `<div style="margin-bottom:3px"><span class="mono"><strong>${escapeHtml(
                x.assetTag || x.barcode || x.id
              )}</strong></span> · ${escapeHtml(x.name)}${
                x.serialNumber ? ` <span class="mono" style="color:#64748b">(S/N: ${escapeHtml(x.serialNumber)})</span>` : ''
              }</div>`
          )
          .join('')}</td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'Asset Type' : 'نوع دارایی'}</div><div class="kpi-value" style="font-size:15px">${escapeHtml(assetTypeName)}</div></div>
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'Total Units' : 'تعداد کل اقلام'}</div><div class="kpi-value">${assets.length}</div></div>
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'Holders Count' : 'تعداد دارندگان'}</div><div class="kpi-value">${
    Array.from(byUser.keys()).filter((k) => k !== '__unassigned__').length
  }</div></div>
      <div class="kpi-box"><div class="kpi-label">${isEn ? 'In Use / Store' : 'در استفاده / انبار'}</div><div class="kpi-value">${
    assets.filter((a) => a.state.bucket === 'in_use').length
  } / ${assets.filter((a) => a.state.bucket === 'in_store').length}</div></div>
    </div>
    <div class="card">
      <h2>${isEn ? `Who Holds "${assetTypeName}"` : `فهرست دارندگان دارایی از نوع «${assetTypeName}»`}</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>${isEn ? 'User / Custodian' : 'نام کاربر / تحویل‌گیرنده'}</th>
            <th>${isEn ? 'Qty' : 'تعداد'}</th>
            <th>${isEn ? 'Assigned Units (Code, Name & Serial)' : 'اقلام تخصیص‌یافته (کد، نام و سریال)'}</th>
          </tr>
        </thead>
        <tbody>${userRows}</tbody>
      </table>
    </div>
  `;

  return wrapPrintDocument({
    title: isEn ? `Asset Type Holders — ${assetTypeName}` : `گزارش دارندگان دارایی — ${assetTypeName}`,
    subtitle: isEn
      ? `ManageEngine ServiceDesk Plus (${connectorName})`
      : `سیستم مدیریت دارایی ManageEngine ServiceDesk Plus (${connectorName})`,
    isEn,
    generatedAt,
    bodyHtml,
  });
}

export function buildSingleAssetCustodyHtmlReport(params: {
  detail: SdpAssetDetailPayload;
  isEn: boolean;
  connectorName: string;
}): string {
  const { detail, isEn, connectorName } = params;
  const a = detail.asset;
  const generatedAt = formatDateTimeLabel(new Date().toISOString(), '', isEn);

  const holdersRows =
    detail.previousHolders.length > 0
      ? detail.previousHolders
          .map(
            (h, idx) => `<tr>
              <td class="mono">${idx + 1}</td>
              <td><strong>${escapeHtml(h.holderName)}</strong></td>
              <td class="mono">${escapeHtml(h.fromDisplay || '—')}</td>
              <td class="mono">${escapeHtml(
                h.untilDisplay === 'CURRENT'
                  ? isEn
                    ? 'Current'
                    : 'تاکنون (فعلی)'
                  : h.untilDisplay || '—'
              )}</td>
              <td>${escapeHtml(h.changedBy || '—')}</td>
              <td>${escapeHtml(h.details || '—')}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="6" style="text-align:center;color:#64748b">${escapeHtml(
          isEn
            ? 'No historical custodian transfers recorded in SDP audit history.'
            : 'تغییر مالکیت یا تحویل قبلی در تاریخچه ممیزی SDP ثبت نشده است.'
        )}</td></tr>`;

  const historyRows =
    detail.allHistoryEvents.length > 0
      ? detail.allHistoryEvents
          .slice(0, 60)
          .map(
            (ev) => `<tr>
              <td class="mono">${escapeHtml(
                formatDateTimeLabel(ev.timestamp, ev.displayTime, isEn)
              )}</td>
              <td>${escapeHtml(ev.action)}</td>
              <td>${escapeHtml(ev.fieldName)}</td>
              <td>${escapeHtml(ev.fromValue || '—')}</td>
              <td>${escapeHtml(ev.toValue || '—')}</td>
              <td>${escapeHtml(ev.changedBy)}</td>
            </tr>`
          )
          .join('')
      : '';

  const bodyHtml = `
    <div class="card">
      <h2>${isEn ? 'Asset Identity & Current Custody' : 'مشخصات شناسنامه‌ای و تحویل‌گیرنده فعلی دارایی'}</h2>
      <div class="spec-grid">
        <div class="spec-item"><div class="spec-key">${isEn ? 'Asset Name' : 'نام دارایی'}</div><div class="spec-val">${escapeHtml(a.name)}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Asset Code / Tag' : 'کد / تگ دارایی'}</div><div class="spec-val mono">${escapeHtml(a.assetTag || a.barcode || a.id)}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Serial Number' : 'شماره سریال'}</div><div class="spec-val mono">${escapeHtml(a.serialNumber || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Current Holder' : 'تحویل‌گیرنده فعلی'}</div><div class="spec-val">${escapeHtml(
    a.assignedUser.isAssigned ? a.assignedUser.name : isEn ? 'Unassigned' : 'بدون تحویل‌گیرنده'
  )}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Type / Product' : 'نوع / محصول'}</div><div class="spec-val">${escapeHtml(a.assetType)} ${
    a.productName && a.productName !== a.assetType ? `· ${escapeHtml(a.productName)}` : ''
  }</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'State' : 'وضعیت'}</div><div class="spec-val"><span class="state-chip" style="${stateBadgeStyle(
    a.state.bucket
  )}">${escapeHtml(a.state.name)}</span></div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Manufacturer / Model' : 'سازنده / مدل'}</div><div class="spec-val">${escapeHtml(
    [a.manufacturer, a.model].filter(Boolean).join(' · ') || '—'
  )}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Department / Site' : 'واحد / سایت'}</div><div class="spec-val">${escapeHtml(
    [a.department, a.site, a.location].filter(Boolean).join(' · ') || '—'
  )}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'IP / MAC' : 'IP / MAC'}</div><div class="spec-val mono">${escapeHtml(
    [a.ipAddress, a.macAddress].filter(Boolean).join(' · ') || '—'
  )}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Acquisition / Warranty' : 'خرید / انقضای گارانتی'}</div><div class="spec-val mono">${escapeHtml(
    `${formatDateLabel(a.acquisitionDate, a.acquisitionDisplay, isEn)} / ${formatDateLabel(
      a.warrantyExpiry,
      a.warrantyDisplay,
      isEn
    )}`
  )}</div></div>
      </div>
    </div>
    <div class="card">
      <h2>${isEn ? 'Custody & Ownership Chain (Who Held This Asset)' : 'زنجیره تحویل و مالکیت دارایی (دست چه کسانی بوده است)'}</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>${isEn ? 'Custodian / Holder' : 'تحویل‌گیرنده / کاربر'}</th>
            <th>${isEn ? 'From' : 'از تاریخ'}</th>
            <th>${isEn ? 'Until' : 'تا تاریخ'}</th>
            <th>${isEn ? 'Updated By' : 'ثبت‌کننده'}</th>
            <th>${isEn ? 'Details' : 'توضیحات'}</th>
          </tr>
        </thead>
        <tbody>${holdersRows}</tbody>
      </table>
    </div>
    ${
      historyRows
        ? `<div class="card">
            <h2>${isEn ? 'Full Audit Change Log' : 'گزارش کامل تغییرات ثبت‌شده در SDP'}</h2>
            <table>
              <thead>
                <tr>
                  <th>${isEn ? 'Timestamp' : 'زمان'}</th>
                  <th>${isEn ? 'Action' : 'عملیات'}</th>
                  <th>${isEn ? 'Field' : 'فیلد'}</th>
                  <th>${isEn ? 'Old Value' : 'مقدار قبلی'}</th>
                  <th>${isEn ? 'New Value' : 'مقدار جدید'}</th>
                  <th>${isEn ? 'Changed By' : 'تغییردهنده'}</th>
                </tr>
              </thead>
              <tbody>${historyRows}</tbody>
            </table>
          </div>`
        : ''
    }
  `;

  return wrapPrintDocument({
    title: isEn
      ? `Asset Custody Report — ${a.assetTag || a.name}`
      : `گزارش سوابق و شناسنامه دارایی — ${a.assetTag || a.name}`,
    subtitle: isEn
      ? `ManageEngine ServiceDesk Plus (${connectorName})`
      : `سیستم مدیریت دارایی ManageEngine ServiceDesk Plus (${connectorName})`,
    isEn,
    generatedAt,
    bodyHtml,
  });
}

export function downloadHtmlReport(filename: string, htmlContent: string): void {
  const safeName = filename.endsWith('.html') ? filename : `${filename}.html`;
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function printHtmlViaHiddenFrame(htmlContent: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        // ignore cleanup failure
      }
    }, 2000);
  };

  iframe.onload = () => {
    try {
      const win = iframe.contentWindow;
      if (win) {
        win.focus();
        win.print();
      }
    } catch {
      // ignore iframe print blocked
    } finally {
      cleanup();
    }
  };
  iframe.srcdoc = htmlContent;
}

export function downloadAssetsCsv(
  filename: string,
  assets: SdpAssetItem[],
  isEn: boolean
): void {
  const headers = isEn
    ? [
        'Asset ID',
        'Asset Tag / Code',
        'Barcode',
        'Asset Name',
        'Asset Type',
        'Product',
        'Manufacturer',
        'Model',
        'Serial Number',
        'State',
        'Current Custodian',
        'Custodian Email',
        'Department',
        'Site',
        'Location',
        'IP Address',
        'MAC Address',
        'Acquisition Date',
        'Warranty Expiry',
        'Cost',
      ]
    : [
        'شناسه',
        'کد / تگ دارایی',
        'بارکد',
        'نام دارایی',
        'نوع دارایی',
        'محصول',
        'سازنده',
        'مدل',
        'شماره سریال',
        'وضعیت',
        'تحویل‌گیرنده فعلی',
        'ایمیل تحویل‌گیرنده',
        'دپارتمان',
        'سایت',
        'مکان',
        'آی‌پی',
        'مک آدرس',
        'تاریخ خرید/تخصیص',
        'انقضای گارانتی',
        'ارزش/قیمت',
      ];

  const rows = assets.map((a) => [
    a.id,
    a.assetTag,
    a.barcode,
    a.name,
    a.assetType,
    a.productName,
    a.manufacturer,
    a.model,
    a.serialNumber,
    a.state.name,
    a.assignedUser.isAssigned ? a.assignedUser.name : isEn ? 'Unassigned' : 'بدون تحویل‌گیرنده',
    a.assignedUser.email || '',
    a.department,
    a.site,
    a.location,
    a.ipAddress,
    a.macAddress,
    a.acquisitionDisplay || a.acquisitionDate || '',
    a.warrantyDisplay || a.warrantyExpiry || '',
    a.cost,
  ]);

  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
