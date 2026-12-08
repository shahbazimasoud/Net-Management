import {
  SdpAssetDetailPayload,
  SdpAssetItem,
} from '../types';

export interface AssetExportColumnDef {
  key: string;
  labelEn: string;
  labelFa: string;
  mono?: boolean;
  isUdf?: boolean;
}

export const ASSET_EXPORT_COLUMN_DEFS: readonly AssetExportColumnDef[] = [
  { key: 'assetTag', labelEn: 'Asset Code / Tag', labelFa: 'کد / تگ دارایی', mono: true },
  { key: 'barcode', labelEn: 'Barcode', labelFa: 'بارکد', mono: true },
  { key: 'name', labelEn: 'Asset Name', labelFa: 'نام دارایی' },
  { key: 'assetType', labelEn: 'Asset Type', labelFa: 'نوع دارایی' },
  { key: 'category', labelEn: 'Category', labelFa: 'دسته‌بندی' },
  { key: 'productName', labelEn: 'Product', labelFa: 'محصول' },
  { key: 'manufacturer', labelEn: 'Manufacturer / Brand', labelFa: 'سازنده / برند' },
  { key: 'model', labelEn: 'Model', labelFa: 'مدل' },
  { key: 'serialNumber', labelEn: 'Serial Number', labelFa: 'شماره سریال', mono: true },
  { key: 'state', labelEn: 'State', labelFa: 'وضعیت' },
  { key: 'assignedUser', labelEn: 'Current Custodian', labelFa: 'تحویل‌گیرنده فعلی' },
  { key: 'custodianEmail', labelEn: 'Custodian Email', labelFa: 'ایمیل تحویل‌گیرنده', mono: true },
  { key: 'department', labelEn: 'Department', labelFa: 'دپارتمان / واحد' },
  { key: 'site', labelEn: 'Site', labelFa: 'سایت' },
  { key: 'location', labelEn: 'Location', labelFa: 'مکان / اتاق' },
  { key: 'vendor', labelEn: 'Vendor', labelFa: 'تامین‌کننده' },
  { key: 'ipAddress', labelEn: 'IP Address', labelFa: 'آدرس IP', mono: true },
  { key: 'macAddress', labelEn: 'MAC Address', labelFa: 'مک آدرس', mono: true },
  { key: 'acquisitionDate', labelEn: 'Acquisition Date', labelFa: 'تاریخ خرید / تخصیص', mono: true },
  { key: 'warrantyExpiry', labelEn: 'Warranty Expiry', labelFa: 'انقضای گارانتی', mono: true },
  { key: 'cost', labelEn: 'Cost / Value', labelFa: 'ارزش / قیمت', mono: true },
  { key: 'pastHolders', labelEn: 'Previous Holders', labelFa: 'تحویل‌گیرندگان قبلی' },
  { key: 'transferCount', labelEn: 'Transfers', labelFa: 'تعداد جابجایی', mono: true },
  { key: 'updatedAt', labelEn: 'Last Updated', labelFa: 'آخرین بروزرسانی', mono: true },
  { key: 'description', labelEn: 'Description', labelFa: 'توضیحات' },
  { key: 'id', labelEn: 'Asset ID', labelFa: 'شناسه SDP', mono: true },
] as const;

export const ESSENTIAL_ASSET_EXPORT_COLUMNS: string[] = [
  'assetTag',
  'name',
  'assetType',
  'manufacturer',
  'model',
  'serialNumber',
  'assignedUser',
  'department',
  'site',
  'state',
  'ipAddress',
  'warrantyExpiry',
  'pastHolders',
];

export const DEFAULT_ASSET_EXPORT_COLUMNS: string[] = ASSET_EXPORT_COLUMN_DEFS.map((c) => c.key);

export function resolveAssetModel(asset: SdpAssetItem): string {
  const direct = String(asset.model || '').trim();
  if (direct) return direct;
  const prod = String(asset.productName || '').trim();
  const type = String(asset.assetType || '').trim();
  if (prod && prod.toLowerCase() !== type.toLowerCase()) {
    return prod;
  }
  const udfMatch = (asset.udfPairs || []).find((u) =>
    /\b(model|مدل)\b/i.test(`${u.key} ${u.label}`)
  );
  return udfMatch?.value?.trim() || '';
}

export function resolveAssetManufacturer(asset: SdpAssetItem): string {
  const direct = String(asset.manufacturer || '').trim();
  if (direct) return direct;
  const udfMatch = (asset.udfPairs || []).find((u) =>
    /\b(manufacturer|make|brand|سازنده|برند)\b/i.test(`${u.key} ${u.label}`)
  );
  return udfMatch?.value?.trim() || String(asset.vendor || '').trim() || '';
}

export function extractAssetUdfColumns(assets: SdpAssetItem[]): AssetExportColumnDef[] {
  const seen = new Map<string, AssetExportColumnDef>();
  for (const asset of assets) {
    for (const pair of asset.udfPairs || []) {
      const k = String(pair.key || '').trim();
      if (!k) continue;
      const colKey = `udf:${k}`;
      if (!seen.has(colKey)) {
        seen.set(colKey, {
          key: colKey,
          labelEn: pair.label || k,
          labelFa: pair.label || k,
          isUdf: true,
        });
      }
    }
  }
  return Array.from(seen.values());
}

export function resolveExportColumns(
  assets: SdpAssetItem[],
  selectedColumns?: string[]
): AssetExportColumnDef[] {
  const udfCols = extractAssetUdfColumns(assets);
  const allDefs = [...ASSET_EXPORT_COLUMN_DEFS, ...udfCols];
  if (!selectedColumns || selectedColumns.length === 0) {
    return allDefs;
  }
  const selectedSet = new Set(selectedColumns);
  const matched = allDefs.filter((c) => selectedSet.has(c.key));
  return matched.length > 0 ? matched : allDefs;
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

function getAssetColumnRawValue(asset: SdpAssetItem, key: string, isEn: boolean): string {
  if (key.startsWith('udf:')) {
    const udfKey = key.slice(4);
    const hit = (asset.udfPairs || []).find((p) => p.key === udfKey);
    return hit?.value || '';
  }
  switch (key) {
    case 'id':
      return asset.id || '';
    case 'assetTag':
      return asset.assetTag || asset.barcode || asset.id || '';
    case 'barcode':
      return asset.barcode || '';
    case 'name':
      return asset.name || '';
    case 'assetType':
      return asset.assetType || '';
    case 'category':
      return asset.category || '';
    case 'productName':
      return asset.productName || '';
    case 'manufacturer':
      return resolveAssetManufacturer(asset);
    case 'model':
      return resolveAssetModel(asset);
    case 'serialNumber':
      return asset.serialNumber || '';
    case 'state':
      return asset.state?.name || '';
    case 'assignedUser':
      return asset.assignedUser?.isAssigned
        ? asset.assignedUser.name
        : isEn
        ? 'Unassigned'
        : 'بدون تحویل‌گیرنده';
    case 'custodianEmail':
      return asset.assignedUser?.email || '';
    case 'department':
      return asset.department || asset.assignedUser?.department || '';
    case 'site':
      return asset.site || '';
    case 'location':
      return asset.location || '';
    case 'vendor':
      return asset.vendor || '';
    case 'ipAddress':
      return asset.ipAddress || '';
    case 'macAddress':
      return asset.macAddress || '';
    case 'acquisitionDate': {
      const val = formatDateLabel(asset.acquisitionDate, asset.acquisitionDisplay, isEn);
      return val === '—' ? '' : val;
    }
    case 'warrantyExpiry': {
      const val = formatDateLabel(asset.warrantyExpiry, asset.warrantyDisplay, isEn);
      return val === '—' ? '' : val;
    }
    case 'cost':
      return asset.cost || '';
    case 'pastHolders':
      return (asset.pastHolders || []).join(', ');
    case 'transferCount':
      return String(asset.transferCount ?? 0);
    case 'updatedAt': {
      const val = formatDateTimeLabel(asset.updatedAt, asset.updatedDisplay, isEn);
      return val === '—' ? '' : val;
    }
    case 'description':
      return asset.description || '';
    default:
      return '';
  }
}

function renderAssetColumnCellHtml(
  asset: SdpAssetItem,
  col: AssetExportColumnDef,
  isEn: boolean
): string {
  const val = getAssetColumnRawValue(asset, col.key, isEn);
  if (col.key === 'assetTag') {
    return `<td class="mono"><strong>${escapeHtml(val || '—')}</strong></td>`;
  }
  if (col.key === 'name') {
    return `<td><strong>${escapeHtml(val || '—')}</strong></td>`;
  }
  if (col.key === 'model') {
    return `<td><strong>${escapeHtml(val || '—')}</strong></td>`;
  }
  if (col.key === 'state') {
    return `<td><span class="state-chip" style="${stateBadgeStyle(asset.state.bucket)}">${escapeHtml(
      val || '—'
    )}</span></td>`;
  }
  if (col.key === 'assignedUser') {
    return asset.assignedUser?.isAssigned
      ? `<td><strong>${escapeHtml(val)}</strong></td>`
      : `<td><span style="color:#94a3b8">${escapeHtml(val)}</span></td>`;
  }
  if (col.key === 'description') {
    return `<td style="max-width:240px;white-space:normal">${escapeHtml(val || '—')}</td>`;
  }
  if (col.mono) {
    return `<td class="mono">${escapeHtml(val || '—')}</td>`;
  }
  return `<td>${escapeHtml(val || '—')}</td>`;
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
  @page { size: A4 landscape; margin: 8mm; }
  * { box-sizing: border-box; }
  body {
    font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif;
    margin: 0;
    padding: 20px;
    color: #0f172a;
    background: #f8fafc;
    font-size: 11.5px;
    line-height: 1.45;
  }
  .container { max-width: 1720px; margin: 0 auto; }
  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 12px;
    padding: 16px 20px;
    margin-bottom: 16px;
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
    margin-bottom: 14px;
  }
  .kpi-box {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 11px 14px;
  }
  .kpi-label { font-size: 11px; color: #64748b; font-weight: 600; }
  .kpi-value { font-size: 19px; font-weight: 700; color: #0f172a; margin-top: 2px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 14px 16px;
    margin-bottom: 14px;
    page-break-inside: auto;
  }
  .card h2 {
    margin: 0 0 10px 0;
    font-size: 13.5px;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 7px;
  }
  .filter-bar {
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 9px 12px;
    margin-bottom: 12px;
    font-size: 11px;
    color: #334155;
  }
  .table-wrap {
    width: 100%;
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5px;
    background: #ffffff;
  }
  th, td {
    border: 1px solid #e2e8f0;
    padding: 5px 7px;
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
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; }
  .state-chip {
    display: inline-block;
    padding: 1.5px 6px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 600;
    white-space: nowrap;
  }
  .spec-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 9px;
  }
  .spec-item {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 8px 10px;
    background: #f8fafc;
  }
  .spec-key { font-size: 10.5px; color: #64748b; margin-bottom: 2px; }
  .spec-val { font-size: 11.5px; font-weight: 600; color: #0f172a; word-break: break-word; }
  .sign-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    margin-top: 18px;
  }
  .sign-box {
    border: 1px dashed #94a3b8;
    border-radius: 10px;
    padding: 12px 15px;
    min-height: 86px;
    background: #fafafa;
  }
  .sign-title { font-weight: 700; font-size: 11.5px; color: #334155; margin-bottom: 5px; }
  .sign-sub { font-size: 10.5px; color: #64748b; }
  @media print {
    body { background: #ffffff; padding: 0; font-size: 9.5px; }
    .btn-print { display: none !important; }
    .toolbar { border-color: #cbd5e1; margin-bottom: 10px; padding: 10px 14px; }
    .card { box-shadow: none; padding: 10px 12px; }
    table { font-size: 8.8px; }
    th, td { padding: 3.5px 4.5px; }
    .mono { font-size: 8.5px; }
    tr { page-break-inside: avoid; }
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
  selectedColumns?: string[];
}): string {
  const { assets, isEn, connectorName, filterSummary, reportTitle, selectedColumns } = params;
  const generatedAt = formatDateTimeLabel(new Date().toISOString(), '', isEn);
  const columns = resolveExportColumns(assets, selectedColumns);

  const inUse = assets.filter((a) => a.state.bucket === 'in_use').length;
  const inStore = assets.filter((a) => a.state.bucket === 'in_store').length;
  const repairDisposed = assets.filter(
    (a) => a.state.bucket === 'repair' || a.state.bucket === 'disposed'
  ).length;
  const uniqueUsers = new Set(
    assets.filter((a) => a.assignedUser.isAssigned).map((a) => a.assignedUser.name.toLowerCase())
  ).size;
  const uniqueTypes = new Set(assets.map((a) => a.assetType.toLowerCase())).size;

  const headerCellsHtml = columns
    .map((c) => `<th>${escapeHtml(isEn ? c.labelEn : c.labelFa)}</th>`)
    .join('');

  const rowsHtml = assets
    .map(
      (a, i) => `<tr>
        <td class="mono">${i + 1}</td>
        ${columns.map((c) => renderAssetColumnCellHtml(a, c, isEn)).join('')}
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
      &nbsp;|&nbsp;
      <strong>${isEn ? 'Columns:' : 'ستون‌های خروجی:'}</strong> ${columns.length}
    </div>
    <div class="card">
      <h2>${isEn ? 'Asset Inventory Register' : 'فهرست جامع ثبت دارایی‌ها'}</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              ${headerCellsHtml}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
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
  selectedColumns?: string[];
}): string {
  const { userName, userEmail, department, assets, isEn, connectorName, selectedColumns } = params;
  const generatedAt = formatDateTimeLabel(new Date().toISOString(), '', isEn);

  const columns = resolveExportColumns(assets, selectedColumns).filter(
    (c) => c.key !== 'assignedUser' && c.key !== 'custodianEmail'
  );

  const typeCounts = new Map<string, number>();
  for (const a of assets) {
    typeCounts.set(a.assetType, (typeCounts.get(a.assetType) || 0) + 1);
  }
  const summaryLine = Array.from(typeCounts.entries())
    .map(([t, c]) => `${t}: ${c}`)
    .join(' · ');

  const headerCellsHtml = columns
    .map((c) => `<th>${escapeHtml(isEn ? c.labelEn : c.labelFa)}</th>`)
    .join('');

  const rowsHtml = assets
    .map(
      (a, idx) => `<tr>
        <td class="mono">${idx + 1}</td>
        ${columns.map((c) => renderAssetColumnCellHtml(a, c, isEn)).join('')}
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
      <h2>${isEn ? 'Assigned Assets Custody Sheet' : 'لیست کامل اقلام و دارایی‌های تحویل‌شده'}</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              ${headerCellsHtml}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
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
  selectedColumns?: string[];
}): string {
  const { assetTypeName, assets, isEn, connectorName, selectedColumns } = params;
  const generatedAt = formatDateTimeLabel(new Date().toISOString(), '', isEn);
  const columns = resolveExportColumns(assets, selectedColumns);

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
          grp.dept ? `<div style="font-size:10px;color:#64748b">${escapeHtml(grp.dept)}</div>` : ''
        }</td>
        <td class="mono"><strong>${grp.items.length}</strong></td>
        <td>${grp.items
          .map((x) => {
            const mfgModel = [resolveAssetManufacturer(x), resolveAssetModel(x)]
              .filter(Boolean)
              .join(' ');
            return `<div style="margin-bottom:3px"><span class="mono"><strong>${escapeHtml(
              x.assetTag || x.barcode || x.id
            )}</strong></span> · ${escapeHtml(x.name)}${
              mfgModel ? ` · <strong>${escapeHtml(mfgModel)}</strong>` : ''
            }${
              x.serialNumber
                ? ` <span class="mono" style="color:#64748b">(S/N: ${escapeHtml(x.serialNumber)})</span>`
                : ''
            }</div>`;
          })
          .join('')}</td>
      </tr>`
    )
    .join('');

  const detailHeadersHtml = columns
    .map((c) => `<th>${escapeHtml(isEn ? c.labelEn : c.labelFa)}</th>`)
    .join('');

  const detailRowsHtml = assets
    .map(
      (a, idx) => `<tr>
        <td class="mono">${idx + 1}</td>
        ${columns.map((c) => renderAssetColumnCellHtml(a, c, isEn)).join('')}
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
      <h2>${isEn ? `Custodians Summary for "${assetTypeName}"` : `خلاصه دارندگان دارایی از نوع «${assetTypeName}»`}</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>${isEn ? 'User / Custodian' : 'نام کاربر / تحویل‌گیرنده'}</th>
              <th>${isEn ? 'Qty' : 'تعداد'}</th>
              <th>${isEn ? 'Assigned Units (Code, Name, Model & Serial)' : 'اقلام تخصیص‌یافته (کد، نام، مدل و سریال)'}</th>
            </tr>
          </thead>
          <tbody>${userRows}</tbody>
        </table>
      </div>
    </div>
    <div class="card">
      <h2>${isEn ? `Complete Detailed Specification Table (${assets.length})` : `جدول کامل مشخصات و ستون‌های اقلام (${assets.length})`}</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              ${detailHeadersHtml}
            </tr>
          </thead>
          <tbody>${detailRowsHtml}</tbody>
        </table>
      </div>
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
  const resolvedModel = resolveAssetModel(a);
  const resolvedManufacturer = resolveAssetManufacturer(a);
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

  const extraAttrsHtml =
    detail.rawFields && detail.rawFields.length > 0
      ? `<div class="card">
          <h2>${isEn ? 'Technical & Custom Asset Attributes' : 'مشخصات فنی و فیلدهای تکمیلی'}</h2>
          <div class="spec-grid">
            ${detail.rawFields
              .map(
                (rf) => `<div class="spec-item"><div class="spec-key">${escapeHtml(
                  rf.label
                )}</div><div class="spec-val">${escapeHtml(rf.value || '—')}</div></div>`
              )
              .join('')}
          </div>
        </div>`
      : '';

  const bodyHtml = `
    <div class="card">
      <h2>${isEn ? 'Asset Identity & Current Custody' : 'مشخصات شناسنامه‌ای و تحویل‌گیرنده فعلی دارایی'}</h2>
      <div class="spec-grid">
        <div class="spec-item"><div class="spec-key">${isEn ? 'Asset ID' : 'شناسه SDP'}</div><div class="spec-val mono">${escapeHtml(a.id || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Asset Name' : 'نام دارایی'}</div><div class="spec-val">${escapeHtml(a.name)}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Asset Code / Tag' : 'کد / تگ دارایی'}</div><div class="spec-val mono">${escapeHtml(a.assetTag || a.barcode || a.id)}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Barcode' : 'بارکد'}</div><div class="spec-val mono">${escapeHtml(a.barcode || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Serial Number' : 'شماره سریال'}</div><div class="spec-val mono">${escapeHtml(a.serialNumber || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'State' : 'وضعیت'}</div><div class="spec-val"><span class="state-chip" style="${stateBadgeStyle(
    a.state.bucket
  )}">${escapeHtml(a.state.name)}</span></div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Asset Type' : 'نوع دارایی'}</div><div class="spec-val">${escapeHtml(a.assetType || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Category' : 'دسته‌بندی'}</div><div class="spec-val">${escapeHtml(a.category || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Product' : 'محصول'}</div><div class="spec-val">${escapeHtml(a.productName || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Manufacturer' : 'سازنده / برند'}</div><div class="spec-val">${escapeHtml(resolvedManufacturer || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Model' : 'مدل'}</div><div class="spec-val">${escapeHtml(resolvedModel || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Current Holder' : 'تحویل‌گیرنده فعلی'}</div><div class="spec-val">${escapeHtml(
    a.assignedUser.isAssigned ? a.assignedUser.name : isEn ? 'Unassigned' : 'بدون تحویل‌گیرنده'
  )}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Custodian Email' : 'ایمیل تحویل‌گیرنده'}</div><div class="spec-val mono">${escapeHtml(a.assignedUser.email || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Department' : 'دپارتمان / واحد'}</div><div class="spec-val">${escapeHtml(a.department || a.assignedUser.department || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Site / Location' : 'سایت / مکان'}</div><div class="spec-val">${escapeHtml(
    [a.site, a.location].filter(Boolean).join(' · ') || '—'
  )}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Vendor' : 'تامین‌کننده'}</div><div class="spec-val">${escapeHtml(a.vendor || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'IP Address' : 'آدرس IP'}</div><div class="spec-val mono">${escapeHtml(a.ipAddress || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'MAC Address' : 'مک آدرس'}</div><div class="spec-val mono">${escapeHtml(a.macAddress || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Acquisition Date' : 'تاریخ خرید / تخصیص'}</div><div class="spec-val mono">${escapeHtml(
    formatDateLabel(a.acquisitionDate, a.acquisitionDisplay, isEn)
  )}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Warranty Expiry' : 'انقضای گارانتی'}</div><div class="spec-val mono">${escapeHtml(
    formatDateLabel(a.warrantyExpiry, a.warrantyDisplay, isEn)
  )}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Cost / Value' : 'ارزش / قیمت'}</div><div class="spec-val mono">${escapeHtml(a.cost || '—')}</div></div>
        <div class="spec-item"><div class="spec-key">${isEn ? 'Last Updated' : 'آخرین بروزرسانی'}</div><div class="spec-val mono">${escapeHtml(
    formatDateTimeLabel(a.updatedAt, a.updatedDisplay, isEn)
  )}</div></div>
        ${
          a.description
            ? `<div class="spec-item" style="grid-column:1 / -1"><div class="spec-key">${
                isEn ? 'Description' : 'توضیحات'
              }</div><div class="spec-val">${escapeHtml(a.description)}</div></div>`
            : ''
        }
      </div>
    </div>
    ${extraAttrsHtml}
    <div class="card">
      <h2>${isEn ? 'Custody & Ownership Chain (Who Held This Asset)' : 'زنجیره تحویل و مالکیت دارایی (دست چه کسانی بوده است)'}</h2>
      <div class="table-wrap">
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
    </div>
    ${
      historyRows
        ? `<div class="card">
            <h2>${isEn ? 'Full Audit Change Log' : 'گزارش کامل تغییرات ثبت‌شده در SDP'}</h2>
            <div class="table-wrap">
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
            </div>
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
  isEn: boolean,
  selectedColumns?: string[]
): void {
  const columns = resolveExportColumns(assets, selectedColumns);
  const headers = columns.map((c) => (isEn ? c.labelEn : c.labelFa));

  const rows = assets.map((a) =>
    columns.map((c) => getAssetColumnRawValue(a, c.key, isEn))
  );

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
