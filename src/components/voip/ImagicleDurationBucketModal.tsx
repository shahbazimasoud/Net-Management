import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  PhoneCall,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import type {
  ImagicleDurationBucketDetailPayload,
  ImagicleDurationBucketKey,
  ImagicleDurationBucketUserRow,
} from '../../services/api';
import { formatImagicleDateTimeInTimeZone } from '../../utils/imagicleTimeZone';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';

export interface ImagicleDurationBucketModalProps {
  isOpen: boolean;
  isMaximized: boolean;
  onToggleMaximize: () => void;
  onMinimize: () => void;
  onClose: () => void;
  bucketKey: ImagicleDurationBucketKey;
  onSelectBucket: (bucketKey: ImagicleDurationBucketKey) => void;
  detail: ImagicleDurationBucketDetailPayload | null;
  isLoading: boolean;
  error: string | null;
  isLightMode: boolean;
  isEn: boolean;
  canExport: boolean;
  connectorName?: string;
  rangeLabel?: string;
  activeFiltersSummary?: string;
  onInspectUser: (userKey: string) => void;
}

type SortColumn =
  | 'displayName'
  | 'department'
  | 'totalCalls'
  | 'outboundCalls'
  | 'inboundCalls'
  | 'internalCalls'
  | 'answeredCalls'
  | 'missedCalls'
  | 'totalDurationSec'
  | 'avgDurationSec'
  | 'maxDurationSec'
  | 'lastCallAt';

type CallSortColumn =
  | 'startedAtMs'
  | 'caller'
  | 'callee'
  | 'direction'
  | 'scope'
  | 'durationSec'
  | 'status';

export function getDurationBucketTitle(
  bucketKey: ImagicleDurationBucketKey,
  isEn: boolean
): string {
  switch (bucketKey) {
    case 'lt1m':
      return isEn ? '< 1 min (< 60s)' : 'کمتر از ۱ دقیقه (زیر ۶۰ ثانیه)';
    case '1to5m':
      return isEn ? '1 – 5 min (60s – 4m 59s)' : '۱ تا ۵ دقیقه (۶۰ تا ۲۹۹ ثانیه)';
    case '5to15m':
      return isEn ? '5 – 15 min (5m – 14m 59s)' : '۵ تا ۱۵ دقیقه (۳۰۰ تا ۸۹۹ ثانیه)';
    case 'gt15m':
      return isEn ? '> 15 min (900s+)' : 'بیش از ۱۵ دقیقه (۹۰۰ ثانیه به بالا)';
  }
}

export function getDurationBucketShortLabel(
  bucketKey: ImagicleDurationBucketKey,
  isEn: boolean
): string {
  switch (bucketKey) {
    case 'lt1m':
      return isEn ? '< 1 min' : 'کمتر از ۱ دقیقه';
    case '1to5m':
      return isEn ? '1 – 5 min' : '۱ تا ۵ دقیقه';
    case '5to15m':
      return isEn ? '5 – 15 min' : '۵ تا ۱۵ دقیقه';
    case 'gt15m':
      return isEn ? '> 15 min' : 'بیش از ۱۵ دقیقه';
  }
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
  iso: string | number | null | undefined,
  isEn: boolean,
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null
): string {
  return formatImagicleDateTimeInTimeZone(iso, isEn, timeZone, fallbackOffsetMinutes);
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCsvDownload(filename: string, rows: Array<Array<unknown>>): void {
  const bom = '\uFEFF';
  const body = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([bom + body], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function triggerHtmlDownload(filename: string, html: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function triggerHiddenIframePrint(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        iframe.remove();
      }, 2500);
    }
  }, 350);
}

export function buildDurationBucketHtmlReport(params: {
  detail: ImagicleDurationBucketDetailPayload;
  users: ImagicleDurationBucketUserRow[];
  isEn: boolean;
  connectorName?: string;
  rangeLabel?: string;
  activeFiltersSummary?: string;
}): string {
  const { detail, users, isEn, connectorName, rangeLabel, activeFiltersSummary } = params;
  const tz = detail.serverTimeZone;
  const tzOffset = detail.serverUtcOffsetMinutes;
  const tzLabel = detail.serverTimeZoneLabel;
  const bucketTitle = getDurationBucketTitle(detail.bucketKey, isEn);
  const dir = isEn ? 'ltr' : 'rtl';
  const lang = isEn ? 'en' : 'fa';
  const generatedAt = formatDateTime(new Date().toISOString(), isEn, tz, tzOffset);
  const maxUserCalls = Math.max(1, ...users.slice(0, 12).map((u) => u.totalCalls));

  const barRowsHtml = users
    .slice(0, 12)
    .map((u, idx) => {
      const pct = Math.max(4, Math.round((u.totalCalls / maxUserCalls) * 100));
      return `
        <div class="bar-row">
          <div class="bar-label">
            <span class="bar-rank">${idx + 1}.</span>
            <strong>${escapeHtml(u.displayName)}</strong>
            <span class="bar-meta">${escapeHtml(u.primaryExtension || '—')} · ${escapeHtml(u.department)}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${pct}%"></div>
          </div>
          <div class="bar-val">${u.totalCalls.toLocaleString()} (${escapeHtml(formatDuration(u.totalDurationSec, isEn))})</div>
        </div>
      `;
    })
    .join('');

  const userTableRowsHtml = users
    .map(
      (u, idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(u.displayName)}</strong>
          ${u.username ? `<div class="sub">${escapeHtml(u.username)}</div>` : ''}
        </td>
        <td class="mono">${escapeHtml(u.extensions.length > 0 ? u.extensions.join(', ') : u.primaryExtension || '—')}</td>
        <td>${escapeHtml(u.department)}</td>
        <td class="num"><strong>${u.totalCalls.toLocaleString()}</strong></td>
        <td class="num">${u.sharePct}%</td>
        <td class="num">${u.outboundCalls.toLocaleString()}</td>
        <td class="num">${u.inboundCalls.toLocaleString()}</td>
        <td class="num">${u.internalCalls.toLocaleString()}</td>
        <td class="num">${u.externalCalls.toLocaleString()}</td>
        <td class="num">${u.answeredCalls.toLocaleString()}</td>
        <td class="num">${u.missedCalls.toLocaleString()}</td>
        <td class="num">${escapeHtml(formatDuration(u.totalDurationSec, isEn))}</td>
        <td class="num">${escapeHtml(formatDuration(u.avgDurationSec, isEn))}</td>
        <td class="num">${escapeHtml(formatDuration(u.minDurationSec, isEn))} – ${escapeHtml(formatDuration(u.maxDurationSec, isEn))}</td>
        <td>${escapeHtml(formatDateTime(u.lastCallAt, isEn, tz, tzOffset))}</td>
      </tr>
    `
    )
    .join('');

  const callTableRowsHtml = detail.calls
    .slice(0, 500)
    .map(
      (c) => `
      <tr>
        <td>${escapeHtml(formatDateTime(c.startedAtMs || c.startedAt, isEn, tz, tzOffset))}</td>
        <td><strong>${escapeHtml(c.callerName || c.callerNumber)}</strong> <span class="mono">(${escapeHtml(c.callerNumber)})</span></td>
        <td><strong>${escapeHtml(c.calleeName || c.calleeNumber)}</strong> <span class="mono">(${escapeHtml(c.calleeNumber)})</span></td>
        <td>${escapeHtml(c.direction)}</td>
        <td>${escapeHtml(c.scope)}</td>
        <td class="num">${escapeHtml(formatDuration(c.durationSec, isEn))}</td>
        <td>${escapeHtml(c.status)}</td>
      </tr>
    `
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(isEn ? `Imagicle Duration Breakdown: ${bucketTitle}` : `گزارش تفکیکی مدت مکالمه Imagicle: ${bucketTitle}`)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Tahoma, "Segoe UI", Arial, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; line-height: 1.5; }
    .container { max-width: 1240px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px; }
    .header { border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
    h1 { margin: 0 0 6px 0; font-size: 20px; color: #0f172a; }
    .meta { font-size: 12px; color: #475569; }
    .kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; background: #f8fafc; }
    .kpi-label { font-size: 11px; color: #64748b; margin-bottom: 4px; }
    .kpi-val { font-size: 18px; font-weight: 700; color: #0f172a; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 11px; color: #64748b; margin-top: 2px; }
    h2 { font-size: 15px; margin: 24px 0 10px 0; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
    .bars { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
    .bar-row { display: grid; grid-template-columns: minmax(210px, 280px) 1fr minmax(140px, 190px); align-items: center; gap: 12px; font-size: 12px; }
    .bar-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar-rank { color: #64748b; margin-inline-end: 4px; }
    .bar-meta { color: #64748b; font-size: 11px; margin-inline-start: 6px; }
    .bar-track { height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden; direction: ltr; }
    .bar-fill { height: 100%; background: #4f46e5; border-radius: 999px; }
    .bar-val { font-family: monospace; font-size: 11px; text-align: end; color: #334155; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-top: 8px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 8px; text-align: start; vertical-align: middle; }
    th { background: #f1f5f9; font-weight: 700; color: #1e293b; white-space: nowrap; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { font-family: monospace; font-variant-numeric: tabular-nums; text-align: end; white-space: nowrap; }
    .mono { font-family: monospace; direction: ltr; unicode-bidi: embed; }
    .sub { font-size: 10.5px; color: #64748b; font-family: monospace; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .container { border: none; padding: 10px; }
      .kpis { grid-template-columns: repeat(5, 1fr); }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>${escapeHtml(isEn ? `Imagicle Duration Breakdown — ${bucketTitle}` : `گزارش نفرات و تماس‌ها بر اساس بازه مدت مکالمه — ${bucketTitle}`)}</h1>
        <div class="meta">
          ${connectorName ? `${escapeHtml(isEn ? 'Server' : 'سرور')}: <strong>${escapeHtml(connectorName)}</strong> · ` : ''}
          ${rangeLabel ? `${escapeHtml(isEn ? 'Window' : 'بازه')}: <strong>${escapeHtml(rangeLabel)}</strong> · ` : ''}
          ${tzLabel ? `${escapeHtml(isEn ? 'Server TZ' : 'تایم‌زون سرور')}: <strong dir="ltr">${escapeHtml(tzLabel)}</strong> · ` : ''}
          ${escapeHtml(isEn ? 'Generated' : 'زمان تهیه گزارش')}: <strong>${escapeHtml(generatedAt)}</strong>
          ${activeFiltersSummary ? `<br/>${escapeHtml(isEn ? 'Active Filters' : 'فیلترهای فعال')}: ${escapeHtml(activeFiltersSummary)}` : ''}
        </div>
      </div>
    </div>

    <div class="kpis">
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Matching Calls' : 'تماس‌های این بازه')}</div>
        <div class="kpi-val">${detail.totalMatchingCalls.toLocaleString()}</div>
        <div class="kpi-sub">${detail.pctOfCalls}% ${escapeHtml(isEn ? 'of filtered calls' : 'از کل تماس‌های فیلترشده')}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Associated Personnel' : 'نفرات مرتبط')}</div>
        <div class="kpi-val">${users.length.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Internal directory users' : 'کاربران داخلی سازمان')}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Total Talk Time' : 'مجموع مدت مکالمه')}</div>
        <div class="kpi-val">${escapeHtml(formatDuration(detail.totalDurationSec, isEn))}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Avg' : 'میانگین')}: ${escapeHtml(formatDuration(detail.avgDurationSec, isEn))}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Answered vs Missed' : 'پاسخ‌داده‌شده / بی‌پاسخ')}</div>
        <div class="kpi-val">${detail.answeredCalls.toLocaleString()} / ${detail.missedCalls.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Max' : 'بیشترین')}: ${escapeHtml(formatDuration(detail.maxDurationSec, isEn))}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Internal vs External' : 'داخلی / بیرون سازمان')}</div>
        <div class="kpi-val">${detail.internalCalls.toLocaleString()} / ${detail.externalCalls.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(bucketTitle)}</div>
      </div>
    </div>

    ${
      users.length > 0
        ? `<h2>${escapeHtml(isEn ? 'Top Personnel in This Duration Range' : 'نفرات برتر بر اساس حجم تماس در این بازه زمانی')}</h2>
           <div class="bars">${barRowsHtml}</div>`
        : ''
    }

    <h2>${escapeHtml(isEn ? `Associated Personnel List (${users.length})` : `فهرست کامل نفرات مرتبط (${users.length})`)}</h2>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>${escapeHtml(isEn ? 'User' : 'نام کاربر')}</th>
          <th>${escapeHtml(isEn ? 'Extensions' : 'داخلی‌ها')}</th>
          <th>${escapeHtml(isEn ? 'Department' : 'واحد سازمانی')}</th>
          <th>${escapeHtml(isEn ? 'Calls' : 'کل تماس‌ها')}</th>
          <th>${escapeHtml(isEn ? 'Share' : 'سهم ٪')}</th>
          <th>${escapeHtml(isEn ? 'Outbound' : 'خروجی')}</th>
          <th>${escapeHtml(isEn ? 'Inbound' : 'ورودی')}</th>
          <th>${escapeHtml(isEn ? 'Internal' : 'داخلی')}</th>
          <th>${escapeHtml(isEn ? 'External' : 'بیرونی')}</th>
          <th>${escapeHtml(isEn ? 'Answered' : 'پاسخ')}</th>
          <th>${escapeHtml(isEn ? 'Missed' : 'بی‌پاسخ')}</th>
          <th>${escapeHtml(isEn ? 'Total Duration' : 'مدت کل')}</th>
          <th>${escapeHtml(isEn ? 'Avg Duration' : 'میانگین')}</th>
          <th>${escapeHtml(isEn ? 'Min – Max' : 'کمینه – بیشینه')}</th>
          <th>${escapeHtml(isEn ? 'Last Call' : 'آخرین تماس')}</th>
        </tr>
      </thead>
      <tbody>
        ${userTableRowsHtml || `<tr><td colspan="16">${escapeHtml(isEn ? 'No associated personnel found.' : 'کاربری یافت نشد.')}</td></tr>`}
      </tbody>
    </table>

    <h2>${escapeHtml(isEn ? `Call Records Sample (${Math.min(detail.calls.length, 500)} of ${detail.totalMatchingCalls})` : `فهرست مکالمات این بازه (${Math.min(detail.calls.length, 500)} از ${detail.totalMatchingCalls})`)}</h2>
    <table>
      <thead>
        <tr>
          <th>${escapeHtml(isEn ? 'Date / Time' : 'تاریخ و زمان')}</th>
          <th>${escapeHtml(isEn ? 'Caller' : 'تماس‌گیرنده')}</th>
          <th>${escapeHtml(isEn ? 'Callee' : 'مخاطب')}</th>
          <th>${escapeHtml(isEn ? 'Direction' : 'جهت')}</th>
          <th>${escapeHtml(isEn ? 'Scope' : 'نوع')}</th>
          <th>${escapeHtml(isEn ? 'Duration' : 'مدت')}</th>
          <th>${escapeHtml(isEn ? 'Status' : 'وضعیت')}</th>
        </tr>
      </thead>
      <tbody>
        ${callTableRowsHtml || `<tr><td colspan="7">${escapeHtml(isEn ? 'No calls recorded.' : 'مکالمه‌ای ثبت نشده است.')}</td></tr>`}
      </tbody>
    </table>
  </div>
</body>
</html>`;
}

export const ImagicleDurationBucketModal: React.FC<ImagicleDurationBucketModalProps> = ({
  isOpen,
  isMaximized,
  onToggleMaximize,
  onMinimize,
  onClose,
  bucketKey,
  onSelectBucket,
  detail,
  isLoading,
  error,
  isLightMode,
  isEn,
  canExport,
  connectorName,
  rangeLabel,
  activeFiltersSummary,
  onInspectUser,
}) => {
  const [activeTab, setActiveTab] = useState<'users' | 'calls'>('users');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortColumn, setSortColumn] = useState<SortColumn>('totalCalls');
  const [sortAsc, setSortAsc] = useState(false);
  const [callSortColumn, setCallSortColumn] = useState<CallSortColumn>('startedAtMs');
  const [callSortAsc, setCallSortAsc] = useState(false);

  const filteredUsers = useMemo(() => {
    const base = detail?.users || [];
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? base.filter(
          (u) =>
            u.displayName.toLowerCase().includes(q) ||
            u.username.toLowerCase().includes(q) ||
            u.primaryExtension.toLowerCase().includes(q) ||
            u.department.toLowerCase().includes(q) ||
            u.extensions.some((ex) => ex.toLowerCase().includes(q))
        )
      : [...base];
    list.sort((a, b) => {
      let diff = 0;
      if (sortColumn === 'displayName') {
        diff = a.displayName.localeCompare(b.displayName, undefined, { numeric: true, sensitivity: 'base' });
      } else if (sortColumn === 'department') {
        diff = (a.department || '').localeCompare(b.department || '', undefined, { sensitivity: 'base' });
      } else if (sortColumn === 'lastCallAt') {
        const at = a.lastCallAt ? Date.parse(a.lastCallAt) || 0 : 0;
        const bt = b.lastCallAt ? Date.parse(b.lastCallAt) || 0 : 0;
        diff = at - bt;
      } else {
        const av = Number(a[sortColumn] || 0);
        const bv = Number(b[sortColumn] || 0);
        diff = av - bv;
      }
      if (diff !== 0) return sortAsc ? diff : -diff;
      return b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName);
    });
    return list;
  }, [detail?.users, searchTerm, sortColumn, sortAsc]);

  const filteredCalls = useMemo(() => {
    const base = detail?.calls || [];
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? base.filter(
          (c) =>
            c.callerName.toLowerCase().includes(q) ||
            c.callerNumber.toLowerCase().includes(q) ||
            c.calleeName.toLowerCase().includes(q) ||
            c.calleeNumber.toLowerCase().includes(q) ||
            c.ownerDepartment.toLowerCase().includes(q) ||
            c.direction.toLowerCase().includes(q) ||
            c.status.toLowerCase().includes(q)
        )
      : [...base];
    list.sort((a, b) => {
      let diff = 0;
      if (callSortColumn === 'startedAtMs') {
        diff = (a.startedAtMs || 0) - (b.startedAtMs || 0);
      } else if (callSortColumn === 'durationSec') {
        diff = (a.durationSec || 0) - (b.durationSec || 0);
      } else if (callSortColumn === 'caller') {
        diff = (a.callerName || a.callerNumber || '').localeCompare(
          b.callerName || b.callerNumber || '',
          undefined,
          { numeric: true, sensitivity: 'base' }
        );
      } else if (callSortColumn === 'callee') {
        diff = (a.calleeName || a.calleeNumber || '').localeCompare(
          b.calleeName || b.calleeNumber || '',
          undefined,
          { numeric: true, sensitivity: 'base' }
        );
      } else if (callSortColumn === 'direction') {
        diff = (a.direction || '').localeCompare(b.direction || '');
      } else if (callSortColumn === 'scope') {
        diff = (a.scope || '').localeCompare(b.scope || '');
      } else if (callSortColumn === 'status') {
        diff = (a.status || '').localeCompare(b.status || '');
      }
      if (diff !== 0) return callSortAsc ? diff : -diff;
      return (b.startedAtMs || 0) - (a.startedAtMs || 0);
    });
    return list;
  }, [detail?.calls, searchTerm, callSortColumn, callSortAsc]);

  if (!isOpen || typeof document === 'undefined') return null;

  const toggleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setSortAsc((p) => !p);
    } else {
      setSortColumn(col);
      setSortAsc(col === 'displayName' || col === 'department');
    }
  };

  const renderSortIcon = (col: SortColumn) => {
    if (sortColumn !== col) {
      return <ArrowUpDown className="w-3 h-3 inline ms-1 opacity-40" />;
    }
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 inline ms-1 text-sky-500" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ms-1 text-sky-500" />
    );
  };

  const toggleCallSort = (col: CallSortColumn) => {
    if (callSortColumn === col) {
      setCallSortAsc((p) => !p);
    } else {
      setCallSortColumn(col);
      setCallSortAsc(col !== 'startedAtMs' && col !== 'durationSec');
    }
  };

  const renderCallSortIcon = (col: CallSortColumn) => {
    if (callSortColumn !== col) {
      return <ArrowUpDown className="w-3 h-3 inline ms-1 opacity-40" />;
    }
    return callSortAsc ? (
      <ArrowUp className="w-3 h-3 inline ms-1 text-sky-500" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ms-1 text-sky-500" />
    );
  };

  const handleExportCsv = () => {
    if (!detail || !canExport) return;
    const title = getDurationBucketTitle(detail.bucketKey, isEn);
    const rows: Array<Array<unknown>> = [
      [
        isEn ? 'Imagicle Duration Bucket Report' : 'گزارش تفکیکی بازه مدت مکالمه Imagicle',
        title,
        connectorName || '',
        rangeLabel || '',
      ],
      [
        isEn ? 'Matching Calls' : 'تماس‌های این بازه',
        detail.totalMatchingCalls,
        isEn ? 'Share %' : 'درصد از کل ٪',
        detail.pctOfCalls,
        isEn ? 'Associated Personnel' : 'نفرات مرتبط',
        filteredUsers.length,
        isEn ? 'Total Duration' : 'مجموع زمان مکالمه',
        formatDuration(detail.totalDurationSec, isEn),
      ],
      [],
      [
        '#',
        isEn ? 'Display Name' : 'نام کامل',
        isEn ? 'Username' : 'نام کاربری',
        isEn ? 'Extensions' : 'داخلی‌ها',
        isEn ? 'Department' : 'واحد سازمانی',
        isEn ? 'Bucket Calls' : 'تماس‌های این بازه',
        isEn ? 'Share %' : 'سهم ٪',
        isEn ? 'Outbound' : 'خروجی',
        isEn ? 'Inbound' : 'ورودی',
        isEn ? 'Internal' : 'داخلی',
        isEn ? 'External' : 'بیرونی',
        isEn ? 'Answered' : 'پاسخ‌داده‌شده',
        isEn ? 'Missed' : 'بی‌پاسخ',
        isEn ? 'Total Duration' : 'مدت کل',
        isEn ? 'Average Duration' : 'میانگین مدت',
        isEn ? 'Min Duration' : 'کمینه',
        isEn ? 'Max Duration' : 'بیشینه',
        isEn ? 'Last Call' : 'آخرین تماس',
      ],
      ...filteredUsers.map((u, idx) => [
        idx + 1,
        u.displayName,
        u.username,
        u.extensions.length > 0 ? u.extensions.join(' | ') : u.primaryExtension,
        u.department,
        u.totalCalls,
        u.sharePct,
        u.outboundCalls,
        u.inboundCalls,
        u.internalCalls,
        u.externalCalls,
        u.answeredCalls,
        u.missedCalls,
        formatDuration(u.totalDurationSec, isEn),
        formatDuration(u.avgDurationSec, isEn),
        formatDuration(u.minDurationSec, isEn),
        formatDuration(u.maxDurationSec, isEn),
        formatDateTime(u.lastCallAt, isEn, detail.serverTimeZone, detail.serverUtcOffsetMinutes),
      ]),
      [],
      [
        isEn ? 'Call Date/Time' : 'تاریخ و زمان تماس',
        isEn ? 'Caller' : 'تماس‌گیرنده',
        isEn ? 'Callee' : 'مخاطب',
        isEn ? 'Direction' : 'جهت',
        isEn ? 'Scope' : 'نوع',
        isEn ? 'Duration (sec)' : 'مدت (ثانیه)',
        isEn ? 'Status' : 'وضعیت',
      ],
      ...filteredCalls.slice(0, 1500).map((c) => [
        formatDateTime(c.startedAtMs || c.startedAt, isEn, detail.serverTimeZone, detail.serverUtcOffsetMinutes),
        `${c.callerName ? `${c.callerName} ` : ''}(${c.callerNumber})`,
        `${c.calleeName ? `${c.calleeName} ` : ''}(${c.calleeNumber})`,
        c.direction,
        c.scope,
        c.durationSec,
        c.status,
      ]),
    ];
    triggerCsvDownload(`imagicle-duration-${detail.bucketKey}.csv`, rows);
  };

  const handleExportHtml = () => {
    if (!detail || !canExport) return;
    const html = buildDurationBucketHtmlReport({
      detail,
      users: filteredUsers,
      isEn,
      connectorName,
      rangeLabel,
      activeFiltersSummary,
    });
    triggerHtmlDownload(`imagicle-duration-${detail.bucketKey}.html`, html);
  };

  const handlePrintPdf = () => {
    if (!detail || !canExport) return;
    const html = buildDurationBucketHtmlReport({
      detail,
      users: filteredUsers,
      isEn,
      connectorName,
      rangeLabel,
      activeFiltersSummary,
    });
    triggerHiddenIframePrint(html);
  };

  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const subSurface = isLightMode
    ? 'bg-white border-slate-200 text-slate-800'
    : 'bg-slate-900 border-slate-800 text-slate-200';
  const tableHeaderCls = isLightMode
    ? 'bg-slate-100 text-slate-700 border-slate-200'
    : 'bg-slate-900/95 text-slate-300 border-slate-800';
  const rowBorderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/80';

  const allBucketKeys: ImagicleDurationBucketKey[] = ['lt1m', '1to5m', '5to15m', 'gt15m'];

  return createPortal(
    <div
      className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center ${
        isMaximized ? 'p-0' : 'p-3 sm:p-6'
      } ${isLightMode ? 'bg-slate-900/45' : 'bg-black/70'} backdrop-blur-xs`}
      dir={isEn ? 'ltr' : 'rtl'}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full flex flex-col overflow-hidden border shadow-2xl ${
          isMaximized ? 'h-full max-w-none rounded-none' : 'max-w-6xl max-h-full rounded-2xl'
        } ${
          isLightMode
            ? 'bg-slate-50 border-slate-300 text-slate-900'
            : 'bg-slate-950 border-slate-800 text-slate-100'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500 shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold truncate">
                  {isEn
                    ? `Talk Duration Breakdown — ${getDurationBucketTitle(bucketKey, true)}`
                    : `نفرات و جزئیات تماس‌ها — ${getDurationBucketTitle(bucketKey, false)}`}
                </h3>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={
                    isEn
                      ? 'Duration Bucket Personnel & Export'
                      : 'فهرست نفرات و گزارش بازه مدت مکالمه'
                  }
                  infoWhatEn="Lists every internal organization user who participated in calls within the selected duration range, with full outbound/inbound, answered/missed, and min/avg/max talk-time stats."
                  infoWhatFa="فهرست تمامی کاربران سازمانی را که در این بازه زمانی مکالمه داشته‌اند همراه با آمار کامل تماس‌های خروجی، ورودی، پاسخ‌داده‌شده، بی‌پاسخ، میانگین و بیشترین مدت مکالمه نمایش می‌دهد."
                  infoWhyEn="Lets managers identify who conducts unusually short unanswered probes or long support/consultation sessions and export standalone reports."
                  infoWhyFa="به مدیران کمک می‌کند افرادی را که تماس‌های بسیار کوتاه یا مکالمات طولانی‌مدت دارند دقیقاً شناسایی کرده و گزارش رسمی استخراج کنند."
                  infoExampleEn="Click any user row to open their full 360° profile, or click CSV / HTML / PDF to export this bucket report."
                  infoExampleFa="برای بررسی پرونده ۳۶۰ درجه هر فرد روی نام او کلیک کنید یا از دکمه‌های CSV / HTML / PDF خروجی بگیرید."
                />
              </div>
              <div className={`text-xs truncate ${mutedCls}`}>
                {connectorName ? `${connectorName} · ` : ''}
                {rangeLabel || ''}
                {detail?.serverTimeZoneLabel ? (
                  <>
                    {' · '}
                    <span dir="ltr">{detail.serverTimeZoneLabel}</span>
                  </>
                ) : null}
                {activeFiltersSummary ? ` · ${activeFiltersSummary}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {canExport && detail && !detail.isSummaryOnly && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${subSurface}`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportHtml}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${subSurface}`}
                >
                  <Download className="w-3.5 h-3.5 text-sky-500" />
                  <span>HTML</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${subSurface}`}
                >
                  <Printer className="w-3.5 h-3.5 text-indigo-500" />
                  <span>PDF</span>
                </button>
              </>
            )}

            <div className="flex items-center gap-1 ps-1">
              <button
                type="button"
                onClick={onMinimize}
                title={isEn ? 'Minimize to Dock' : 'مینیمایز به نوار پایین'}
                className={`p-1.5 rounded-lg border transition cursor-pointer ${subSurface}`}
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleMaximize}
                title={isEn ? (isMaximized ? 'Exit Fullscreen' : 'Maximize') : isMaximized ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
                className={`p-1.5 rounded-lg border transition cursor-pointer ${subSurface}`}
              >
                {isMaximized ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                title={isEn ? 'Close' : 'بستن'}
                className={`p-1.5 rounded-lg border transition cursor-pointer hover:text-rose-500 ${subSurface}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Sub-Toolbar: Bucket Switcher + Sub-tabs + Search */}
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0 ${
            isLightMode ? 'bg-slate-100/70 border-slate-200' : 'bg-slate-900/50 border-slate-800'
          }`}
        >
          <div className={`flex flex-wrap items-center gap-1 p-1 rounded-xl border ${subSurface}`}>
            {allBucketKeys.map((k) => {
              const active = k === bucketKey;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => onSelectBucket(k)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-indigo-500 text-white shadow-xs'
                      : isLightMode
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {getDurationBucketShortLabel(k, isEn)}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className={`flex items-center gap-1 p-1 rounded-xl border ${subSurface}`}>
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'users'
                    ? 'bg-sky-500 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:bg-slate-100'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? `Personnel (${filteredUsers.length})`
                    : `نفرات مرتبط (${filteredUsers.length})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('calls')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'calls'
                    ? 'bg-sky-500 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:bg-slate-100'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? `Calls (${filteredCalls.length})`
                    : `ریز مکالمات (${filteredCalls.length})`}
                </span>
              </button>
            </div>

            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 ${mutedCls}`} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  isEn ? 'Filter user, ext, dept, number...' : 'فیلتر نام، داخلی، واحد یا شماره...'
                }
                className={`ps-8 pe-3 py-1.5 rounded-xl border text-xs outline-none w-56 ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
                    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-400'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div
              className={`p-4 rounded-xl border text-xs ${
                isLightMode
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
              <div className={`text-xs ${mutedCls}`}>
                {isEn
                  ? 'Computing personnel breakdown across full call dataset...'
                  : 'در حال محاسبه لیست نفرات و آمار این بازه روی کل رکوردهای تماس...'}
              </div>
            </div>
          ) : !detail ? null : detail.isSummaryOnly ? (
            <div
              className={`p-6 rounded-xl border text-center text-xs space-y-1 ${subSurface}`}
            >
              <div className="font-semibold">
                {isEn
                  ? 'Detailed Call Records (CDR) Unavailable in Summary-Only Mode'
                  : 'تفکیک نفرات بر اساس بازه مدت مکالمه در حالت خلاصه (Summary-Only) در دسترس نیست'}
              </div>
              <div className={mutedCls}>
                {isEn
                  ? 'This Imagicle connector currently returns aggregated totals only without per-call duration records.'
                  : 'کانکتور فعلی Imagicle در این بازه تنها آمار تجمیعی ارائه می‌دهد و رکوردهای جزئی مکالمات (CDR) دریافت نشده است.'}
              </div>
            </div>
          ) : (
            <>
              {/* 5 Summary KPI Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Calls in Bucket' : 'تماس‌های این بازه'}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    {detail.totalMatchingCalls.toLocaleString()}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                    {detail.pctOfCalls}% {isEn ? 'of filtered calls' : 'از کل فیلترشده'}
                  </div>
                </div>

                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Associated Personnel' : 'نفرات مرتبط'}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-sky-500">
                    {detail.uniqueUsersCount.toLocaleString()}
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Active users in range' : 'کاربران فعال در این بازه'}
                  </div>
                </div>

                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Total Talk Time' : 'مجموع زمان مکالمه'}
                  </div>
                  <div className="text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 truncate">
                    {formatDuration(detail.totalDurationSec, isEn)}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                    {isEn ? 'Avg:' : 'میانگین:'} {formatDuration(detail.avgDurationSec, isEn)}
                  </div>
                </div>

                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Answered / Missed' : 'پاسخ‌داده‌شده / بی‌پاسخ'}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    <span className="text-emerald-500">
                      {detail.answeredCalls.toLocaleString()}
                    </span>
                    <span className={`mx-1 ${mutedCls}`}>/</span>
                    <span className="text-rose-500">{detail.missedCalls.toLocaleString()}</span>
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                    {isEn ? 'Max:' : 'بیشترین:'} {formatDuration(detail.maxDurationSec, isEn)}
                  </div>
                </div>

                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Internal / External' : 'داخلی / بیرون سازمان'}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    <span className="text-indigo-500">
                      {detail.internalCalls.toLocaleString()}
                    </span>
                    <span className={`mx-1 ${mutedCls}`}>/</span>
                    <span className="text-amber-500">{detail.externalCalls.toLocaleString()}</span>
                  </div>
                  <div className={`text-[11px] truncate ${mutedCls}`}>
                    {getDurationBucketShortLabel(detail.bucketKey, isEn)}
                  </div>
                </div>
              </div>

              {/* Active View: Personnel Table or Calls Table */}
              {activeTab === 'users' ? (
                <div className={`rounded-xl border overflow-hidden ${subSurface}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className={`border-b ${tableHeaderCls}`}>
                        <tr>
                          <th className="py-2.5 px-3 text-start font-semibold">#</th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('displayName')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'User & Extensions' : 'نام کاربر و داخلی‌ها'}
                              {renderSortIcon('displayName')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('department')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Department' : 'واحد سازمانی'}
                              {renderSortIcon('department')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('totalCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Bucket Calls' : 'تماس‌های این بازه'}
                              {renderSortIcon('totalCalls')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('outboundCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Out' : 'خروجی'}
                              {renderSortIcon('outboundCalls')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('inboundCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'In' : 'ورودی'}
                              {renderSortIcon('inboundCalls')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('internalCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Int / Ext' : 'داخلی / بیرون'}
                              {renderSortIcon('internalCalls')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('missedCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Ans / Miss' : 'پاسخ / بی‌پاسخ'}
                              {renderSortIcon('missedCalls')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('totalDurationSec')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Total Duration' : 'مجموع زمان'}
                              {renderSortIcon('totalDurationSec')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('avgDurationSec')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Avg (Min–Max)' : 'میانگین (بازه)'}
                              {renderSortIcon('avgDurationSec')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('lastCallAt')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Last Call' : 'آخرین تماس'}
                              {renderSortIcon('lastCallAt')}
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={11} className={`py-10 text-center ${mutedCls}`}>
                              {isEn
                                ? 'No personnel found in this duration bucket with current filters.'
                                : 'هیچ کاربری در این بازه مدت مکالمه و فیلتر فعلی یافت نشد.'}
                            </td>
                          </tr>
                        ) : (
                          filteredUsers.map((u, idx) => (
                            <tr
                              key={u.key}
                              onClick={() => onInspectUser(u.key)}
                              className={`border-b last:border-b-0 transition cursor-pointer ${rowBorderCls} ${
                                isLightMode ? 'hover:bg-sky-50/70' : 'hover:bg-slate-800/60'
                              }`}
                            >
                              <td className={`py-2.5 px-3 font-mono tabular-nums ${mutedCls}`}>
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-sky-500 hover:underline">
                                    {u.displayName}
                                  </span>
                                  <ExternalLink className="w-3 h-3 text-sky-500/70 shrink-0" />
                                </div>
                                <div className={`text-[11px] font-mono ${mutedCls}`} dir="ltr">
                                  {u.extensions.length > 0
                                    ? u.extensions.join(', ')
                                    : u.primaryExtension || '—'}
                                  {u.username ? ` · @${u.username}` : ''}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">{u.department}</td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                                <div className="font-bold">{u.totalCalls.toLocaleString()}</div>
                                <div className={`text-[10px] ${mutedCls}`}>{u.sharePct}%</div>
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                                {u.outboundCalls.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                                {u.inboundCalls.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                                <span className="text-indigo-500">
                                  {u.internalCalls.toLocaleString()}
                                </span>
                                <span className={`mx-1 ${mutedCls}`}>/</span>
                                <span className="text-amber-500">
                                  {u.externalCalls.toLocaleString()}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                                <span className="text-emerald-500">
                                  {u.answeredCalls.toLocaleString()}
                                </span>
                                <span className={`mx-1 ${mutedCls}`}>/</span>
                                <span className={u.missedCalls > 0 ? 'text-rose-500 font-semibold' : mutedCls}>
                                  {u.missedCalls.toLocaleString()}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap font-semibold">
                                {formatDuration(u.totalDurationSec, isEn)}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                                <div>{formatDuration(u.avgDurationSec, isEn)}</div>
                                <div className={`text-[10px] ${mutedCls}`}>
                                  {formatDuration(u.minDurationSec, isEn)} – {formatDuration(u.maxDurationSec, isEn)}
                                </div>
                              </td>
                              <td className={`py-2.5 px-3 text-end whitespace-nowrap ${mutedCls}`}>
                                {formatDateTime(
                                  u.lastCallAt,
                                  isEn,
                                  detail?.serverTimeZone,
                                  detail?.serverUtcOffsetMinutes
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className={`rounded-xl border overflow-hidden ${subSurface}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className={`border-b ${tableHeaderCls}`}>
                        <tr>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('startedAtMs')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Date / Time' : 'تاریخ و زمان'}
                              {renderCallSortIcon('startedAtMs')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('caller')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Caller' : 'تماس‌گیرنده'}
                              {renderCallSortIcon('caller')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('callee')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Callee' : 'مخاطب'}
                              {renderCallSortIcon('callee')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('direction')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Direction' : 'جهت'}
                              {renderCallSortIcon('direction')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('scope')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Scope' : 'نوع'}
                              {renderCallSortIcon('scope')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('durationSec')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Duration' : 'مدت مکالمه'}
                              {renderCallSortIcon('durationSec')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('status')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Status' : 'وضعیت'}
                              {renderCallSortIcon('status')}
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCalls.length === 0 ? (
                          <tr>
                            <td colSpan={7} className={`py-10 text-center ${mutedCls}`}>
                              {isEn ? 'No calls match the filter.' : 'مکالمه‌ای با این فیلتر یافت نشد.'}
                            </td>
                          </tr>
                        ) : (
                          filteredCalls.slice(0, 500).map((c) => (
                            <tr
                              key={c.id}
                              className={`border-b last:border-b-0 ${rowBorderCls} ${
                                isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/50'
                              }`}
                            >
                              <td className={`py-2 px-3 whitespace-nowrap ${mutedCls}`}>
                                {formatDateTime(
                                  c.startedAtMs || c.startedAt,
                                  isEn,
                                  detail?.serverTimeZone,
                                  detail?.serverUtcOffsetMinutes
                                )}
                              </td>
                              <td className="py-2 px-3">
                                <span className="font-semibold">{c.callerName || c.callerNumber}</span>
                                <span className={`text-[11px] font-mono ms-1.5 ${mutedCls}`} dir="ltr">
                                  ({c.callerNumber})
                                </span>
                              </td>
                              <td className="py-2 px-3">
                                <span className="font-semibold">{c.calleeName || c.calleeNumber}</span>
                                <span className={`text-[11px] font-mono ms-1.5 ${mutedCls}`} dir="ltr">
                                  ({c.calleeNumber})
                                </span>
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {c.direction === 'outbound'
                                  ? isEn
                                    ? 'Outbound'
                                    : 'خروجی'
                                  : c.direction === 'inbound'
                                  ? isEn
                                    ? 'Inbound'
                                    : 'ورودی'
                                  : isEn
                                  ? 'Internal'
                                  : 'داخلی'}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {c.scope === 'internal'
                                  ? isEn
                                    ? 'Internal'
                                    : 'داخلی سازمان'
                                  : isEn
                                  ? 'External'
                                  : 'بیرون سازمان'}
                              </td>
                              <td className="py-2 px-3 text-end font-mono tabular-nums font-semibold whitespace-nowrap">
                                {formatDuration(c.durationSec, isEn)}
                              </td>
                              <td
                                className={`py-2 px-3 text-end font-semibold whitespace-nowrap ${
                                  c.status === 'answered' ? 'text-emerald-500' : 'text-rose-500'
                                }`}
                              >
                                {c.status === 'answered'
                                  ? isEn
                                    ? 'Answered'
                                    : 'پاسخ‌داده‌شده'
                                  : isEn
                                  ? 'Missed'
                                  : 'بی‌پاسخ'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
