import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import type {
  ImagicleHourBucketDetailPayload,
  ImagicleHourlyPoint,
} from '../../services/api';
import { formatImagicleDateTimeInTimeZone } from '../../utils/imagicleTimeZone';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { ReportExportMenuButton } from '../common/ReportExportMenuButton';

export interface ImagicleHourBucketModalProps {
  isOpen: boolean;
  isMaximized: boolean;
  onToggleMaximize: () => void;
  onMinimize: () => void;
  onClose: () => void;
  hour: number;
  hourlyBuckets: ImagicleHourlyPoint[];
  onSelectHour: (hour: number) => void;
  detail: ImagicleHourBucketDetailPayload | null;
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

type CallSortColumn =
  | 'date'
  | 'caller'
  | 'callee'
  | 'department'
  | 'direction'
  | 'duration'
  | 'status';

type UserSortColumn =
  | 'displayName'
  | 'department'
  | 'totalCalls'
  | 'outboundCalls'
  | 'inboundCalls'
  | 'missedCalls'
  | 'totalDurationSec'
  | 'avgDurationSec';

function getCallTimestampMs(iso: string | number | null | undefined, ms: number | null | undefined): number {
  if (typeof ms === 'number' && Number.isFinite(ms)) return ms;
  if (typeof iso === 'number' && Number.isFinite(iso)) return iso;
  if (typeof iso === 'string') {
    const parsed = Date.parse(iso);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export function formatHourWindowLabel(hour: number): string {
  const hr = Math.max(0, Math.min(23, Math.floor(Number(hour || 0))));
  const start = `${String(hr).padStart(2, '0')}:00`;
  const end = `${String((hr + 1) % 24).padStart(2, '0')}:00`;
  return `${start} – ${end}`;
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
  return formatImagicleDateTimeInTimeZone(iso, isEn, timeZone, fallbackOffsetMinutes, true);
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

function triggerJsonDownload(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' });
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

export function buildHourBucketHtmlReport(params: {
  detail: ImagicleHourBucketDetailPayload;
  isEn: boolean;
  connectorName?: string;
  rangeLabel?: string;
  activeFiltersSummary?: string;
}): string {
  const { detail, isEn, connectorName, rangeLabel, activeFiltersSummary } = params;
  const tz = detail.serverTimeZone;
  const tzOffset = detail.serverUtcOffsetMinutes;
  const tzLabel = detail.serverTimeZoneLabel;
  const hourTitle = detail.hourLabel || formatHourWindowLabel(detail.hour);
  const dir = isEn ? 'ltr' : 'rtl';
  const lang = isEn ? 'en' : 'fa';
  const generatedAt = formatDateTime(new Date().toISOString(), isEn, tz, tzOffset);
  const topUsers = detail.users.slice(0, 12);
  const maxUserCalls = Math.max(1, ...topUsers.map((u) => u.totalCalls));

  const barRowsHtml = topUsers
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

  const callRowsHtml = detail.calls
    .slice(0, 1500)
    .map(
      (c, idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td>${escapeHtml(formatDateTime(c.startedAtMs || c.startedAt, isEn, tz, tzOffset))}</td>
        <td><strong>${escapeHtml(c.callerName || c.callerNumber)}</strong> <span class="mono">(${escapeHtml(c.callerNumber)})</span></td>
        <td><strong>${escapeHtml(c.calleeName || c.calleeNumber)}</strong> <span class="mono">(${escapeHtml(c.calleeNumber)})</span></td>
        <td>${escapeHtml(c.ownerDepartment || c.callerDepartment || c.calleeDepartment || '—')}</td>
        <td>${escapeHtml(c.direction)}</td>
        <td>${escapeHtml(c.scope)}</td>
        <td class="num">${escapeHtml(formatDuration(c.durationSec, isEn))}</td>
        <td>${escapeHtml(c.status)}</td>
      </tr>
    `
    )
    .join('');

  const userRowsHtml = detail.users
    .map(
      (u, idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td><strong>${escapeHtml(u.displayName)}</strong></td>
        <td class="mono">${escapeHtml(u.primaryExtension || '—')}</td>
        <td>${escapeHtml(u.department)}</td>
        <td class="num"><strong>${u.totalCalls.toLocaleString()}</strong></td>
        <td class="num">${u.outboundCalls.toLocaleString()}</td>
        <td class="num">${u.inboundCalls.toLocaleString()}</td>
        <td class="num">${u.answeredCalls.toLocaleString()}</td>
        <td class="num">${u.missedCalls.toLocaleString()}</td>
        <td class="num">${escapeHtml(formatDuration(u.totalDurationSec, isEn))}</td>
      </tr>
    `
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(isEn ? `Hourly Call Report (${hourTitle})` : `گزارش تماس‌های بازه ساعتی (${hourTitle})`)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Tahoma, "Segoe UI", Arial, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; line-height: 1.5; }
    .container { max-width: 1240px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px; }
    .header { border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px; }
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
    .bar-fill { height: 100%; background: #0ea5e9; border-radius: 999px; }
    .bar-val { font-family: monospace; font-size: 11px; text-align: end; color: #334155; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-top: 8px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 8px; text-align: start; vertical-align: middle; }
    th { background: #f1f5f9; font-weight: 700; color: #1e293b; white-space: nowrap; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { font-family: monospace; font-variant-numeric: tabular-nums; text-align: end; white-space: nowrap; }
    .mono { font-family: monospace; direction: ltr; unicode-bidi: embed; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .container { border: none; padding: 10px; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${escapeHtml(isEn ? `Imagicle Hourly Call Log Report — ${hourTitle}` : `گزارش تماس‌های بازه ساعتی Imagicle — ${hourTitle}`)}</h1>
      <div class="meta">
        ${connectorName ? `${escapeHtml(isEn ? 'Server' : 'سرور')}: <strong>${escapeHtml(connectorName)}</strong> · ` : ''}
        ${rangeLabel ? `${escapeHtml(isEn ? 'Window' : 'بازه')}: <strong>${escapeHtml(rangeLabel)}</strong> · ` : ''}
        ${tzLabel ? `${escapeHtml(isEn ? 'Server TZ' : 'تایم‌زون سرور')}: <strong dir="ltr">${escapeHtml(tzLabel)}</strong> · ` : ''}
        ${escapeHtml(isEn ? 'Generated' : 'زمان تهیه گزارش')}: <strong>${escapeHtml(generatedAt)}</strong>
        ${activeFiltersSummary ? `<br/>${escapeHtml(isEn ? 'Active Filters' : 'فیلترهای فعال')}: ${escapeHtml(activeFiltersSummary)}` : ''}
      </div>
    </div>

    <div class="kpis">
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Calls in Hour' : 'تماس‌های این ساعت')}</div>
        <div class="kpi-val">${detail.totalMatchingCalls.toLocaleString()}</div>
        <div class="kpi-sub">${detail.pctOfCalls}% ${escapeHtml(isEn ? 'of filtered calls' : 'از کل فیلترشده')}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Active Personnel' : 'نفرات فعال')}</div>
        <div class="kpi-val">${detail.uniqueUsersCount.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(hourTitle)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Answered vs Missed' : 'پاسخ‌داده‌شده / بی‌پاسخ')}</div>
        <div class="kpi-val">${detail.answeredCalls.toLocaleString()} / ${detail.missedCalls.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Max' : 'بیشترین')}: ${escapeHtml(formatDuration(detail.maxDurationSec, isEn))}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Internal / External' : 'داخلی / بیرون سازمان')}</div>
        <div class="kpi-val">${detail.internalCalls.toLocaleString()} / ${detail.externalCalls.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Total Calls' : 'توزیع مسیر')}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Total Talk Time' : 'مجموع مدت مکالمه')}</div>
        <div class="kpi-val">${escapeHtml(formatDuration(detail.totalDurationSec, isEn))}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Avg' : 'میانگین')}: ${escapeHtml(formatDuration(detail.avgDurationSec, isEn))}</div>
      </div>
    </div>

    <h2>${escapeHtml(isEn ? `Call Records (${detail.calls.length} of ${detail.totalMatchingCalls})` : `فهرست گزارش تماس‌های این بازه (${detail.calls.length} از ${detail.totalMatchingCalls})`)}</h2>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>${escapeHtml(isEn ? 'Date / Time' : 'تاریخ و زمان')}</th>
          <th>${escapeHtml(isEn ? 'Caller' : 'تماس‌گیرنده')}</th>
          <th>${escapeHtml(isEn ? 'Callee' : 'مخاطب')}</th>
          <th>${escapeHtml(isEn ? 'Department' : 'واحد سازمانی')}</th>
          <th>${escapeHtml(isEn ? 'Direction' : 'جهت')}</th>
          <th>${escapeHtml(isEn ? 'Scope' : 'نوع')}</th>
          <th>${escapeHtml(isEn ? 'Duration' : 'مدت')}</th>
          <th>${escapeHtml(isEn ? 'Status' : 'وضعیت')}</th>
        </tr>
      </thead>
      <tbody>
        ${callRowsHtml || `<tr><td colspan="9">${escapeHtml(isEn ? 'No calls recorded in this hour window.' : 'تماسی در این بازه ساعتی ثبت نشده است.')}</td></tr>`}
      </tbody>
    </table>

    ${
      topUsers.length > 0
        ? `<h2>${escapeHtml(isEn ? 'Top Personnel Active in This Hour' : 'کاربران پرتماس در این بازه ساعتی')}</h2>
           <div class="bars">${barRowsHtml}</div>
           <table>
             <thead>
               <tr>
                 <th>#</th>
                 <th>${escapeHtml(isEn ? 'User' : 'کاربر')}</th>
                 <th>${escapeHtml(isEn ? 'Extension' : 'داخلی')}</th>
                 <th>${escapeHtml(isEn ? 'Department' : 'واحد')}</th>
                 <th>${escapeHtml(isEn ? 'Total' : 'کل')}</th>
                 <th>${escapeHtml(isEn ? 'Outbound' : 'خروجی')}</th>
                 <th>${escapeHtml(isEn ? 'Inbound' : 'ورودی')}</th>
                 <th>${escapeHtml(isEn ? 'Answered' : 'پاسخ')}</th>
                 <th>${escapeHtml(isEn ? 'Missed' : 'بی‌پاسخ')}</th>
                 <th>${escapeHtml(isEn ? 'Talk Time' : 'مجموع زمان')}</th>
               </tr>
             </thead>
             <tbody>${userRowsHtml}</tbody>
           </table>`
        : ''
    }
  </div>
</body>
</html>`;
}

export const ImagicleHourBucketModal: React.FC<ImagicleHourBucketModalProps> = ({
  isOpen,
  isMaximized,
  onToggleMaximize,
  onMinimize,
  onClose,
  hour,
  hourlyBuckets,
  onSelectHour,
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
  const [activeTab, setActiveTab] = useState<'calls' | 'users'>('calls');
  const [searchTerm, setSearchTerm] = useState('');
  const [exportScope, setExportScope] = useState<'filtered' | 'all'>('filtered');
  const [callSortColumn, setCallSortColumn] = useState<CallSortColumn>('date');
  const [callSortAsc, setCallSortAsc] = useState(false);
  const [sortColumn, setSortColumn] = useState<UserSortColumn>('totalCalls');
  const [sortAsc, setSortAsc] = useState(false);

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
            c.callerDepartment.toLowerCase().includes(q) ||
            c.calleeDepartment.toLowerCase().includes(q) ||
            c.direction.toLowerCase().includes(q) ||
            c.status.toLowerCase().includes(q)
        )
      : [...base];

    list.sort((a, b) => {
      let cmp = 0;
      switch (callSortColumn) {
        case 'date':
          cmp = getCallTimestampMs(a.startedAt, a.startedAtMs) - getCallTimestampMs(b.startedAt, b.startedAtMs);
          break;
        case 'caller':
          cmp = String(a.callerName || a.callerNumber || '').localeCompare(
            String(b.callerName || b.callerNumber || '')
          );
          if (cmp === 0) cmp = String(a.callerNumber || '').localeCompare(String(b.callerNumber || ''));
          break;
        case 'callee':
          cmp = String(a.calleeName || a.calleeNumber || '').localeCompare(
            String(b.calleeName || b.calleeNumber || '')
          );
          if (cmp === 0) cmp = String(a.calleeNumber || '').localeCompare(String(b.calleeNumber || ''));
          break;
        case 'department':
          cmp = String(a.ownerDepartment || a.callerDepartment || a.calleeDepartment || '').localeCompare(
            String(b.ownerDepartment || b.callerDepartment || b.calleeDepartment || '')
          );
          break;
        case 'direction':
          cmp = `${a.direction || ''}_${a.scope || ''}`.localeCompare(`${b.direction || ''}_${b.scope || ''}`);
          break;
        case 'duration':
          cmp = (Number(a.durationSec) || 0) - (Number(b.durationSec) || 0);
          break;
        case 'status':
          cmp = String(a.status || '').localeCompare(String(b.status || ''));
          break;
      }
      if (cmp !== 0) return callSortAsc ? cmp : -cmp;
      return getCallTimestampMs(b.startedAt, b.startedAtMs) - getCallTimestampMs(a.startedAt, a.startedAtMs);
    });
    return list;
  }, [detail?.calls, searchTerm, callSortColumn, callSortAsc]);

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
        diff = String(a.displayName || '').localeCompare(String(b.displayName || ''));
      } else if (sortColumn === 'department') {
        diff = String(a.department || '').localeCompare(String(b.department || ''));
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

  if (!isOpen || typeof document === 'undefined') return null;

  const hourTitle = formatHourWindowLabel(hour);

  const toggleCallSort = (col: CallSortColumn) => {
    if (callSortColumn === col) {
      setCallSortAsc((p) => !p);
    } else {
      setCallSortColumn(col);
      setCallSortAsc(col === 'caller' || col === 'callee' || col === 'department' || col === 'direction' || col === 'status');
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

  const toggleSort = (col: UserSortColumn) => {
    if (sortColumn === col) {
      setSortAsc((p) => !p);
    } else {
      setSortColumn(col);
      setSortAsc(col === 'displayName' || col === 'department');
    }
  };

  const renderSortIcon = (col: UserSortColumn) => {
    if (sortColumn !== col) {
      return <ArrowUpDown className="w-3 h-3 inline ms-1 opacity-40" />;
    }
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 inline ms-1 text-sky-500" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ms-1 text-sky-500" />
    );
  };

  const targetCalls = exportScope === 'all' ? detail?.calls || [] : filteredCalls;
  const targetUsers = exportScope === 'all' ? detail?.users || [] : filteredUsers;
  const activeExportCount = activeTab === 'users' ? targetUsers.length : targetCalls.length;
  const allActiveTabCount = activeTab === 'users' ? detail?.users?.length || 0 : detail?.calls?.length || 0;
  const filteredActiveTabCount = activeTab === 'users' ? filteredUsers.length : filteredCalls.length;
  const fileBase = `imagicle-hour-${String(hour).padStart(2, '0')}h${exportScope === 'all' ? '-all' : ''}`;

  const handleExportCsv = () => {
    if (!detail || !canExport) return;
    if (activeTab === 'users') {
      const rows: Array<Array<unknown>> = [
        [
          isEn ? 'Imagicle Hourly Personnel Report' : 'گزارش نفرات بازه ساعتی Imagicle',
          hourTitle,
          connectorName || '',
          rangeLabel || '',
        ],
        [
          isEn ? 'Total Calls' : 'کل تماس‌ها',
          detail.totalMatchingCalls,
          isEn ? 'Active Personnel' : 'نفرات فعال',
          targetUsers.length,
          isEn ? 'Total Duration' : 'مدت کل',
          formatDuration(detail.totalDurationSec, isEn),
        ],
        [],
        [
          '#',
          isEn ? 'User' : 'نام کاربر',
          isEn ? 'Username' : 'نام کاربری',
          isEn ? 'Extension' : 'داخلی',
          isEn ? 'Department' : 'واحد سازمانی',
          isEn ? 'Hour Calls' : 'تماس‌های این ساعت',
          isEn ? 'Outbound' : 'خروجی',
          isEn ? 'Inbound' : 'ورودی',
          isEn ? 'Answered' : 'پاسخ‌داده‌شده',
          isEn ? 'Missed' : 'بی‌پاسخ',
          isEn ? 'Total Duration (sec)' : 'مجموع مدت (ثانیه)',
          isEn ? 'Avg Duration (sec)' : 'میانگین مدت (ثانیه)',
        ],
        ...targetUsers.map((u, idx) => [
          idx + 1,
          u.displayName,
          u.username || '',
          u.primaryExtension || '',
          u.department || '',
          u.totalCalls,
          u.outboundCalls,
          u.inboundCalls,
          u.answeredCalls,
          u.missedCalls,
          u.totalDurationSec,
          u.avgDurationSec,
        ]),
      ];
      triggerCsvDownload(`${fileBase}-personnel.csv`, rows);
      return;
    }

    const rows: Array<Array<unknown>> = [
      [
        isEn ? 'Imagicle Hourly Call Report' : 'گزارش تماس‌های بازه ساعتی Imagicle',
        hourTitle,
        connectorName || '',
        rangeLabel || '',
      ],
      [
        isEn ? 'Total Calls' : 'کل تماس‌ها',
        detail.totalMatchingCalls,
        isEn ? 'Answered' : 'پاسخ‌داده‌شده',
        detail.answeredCalls,
        isEn ? 'Missed' : 'بی‌پاسخ',
        detail.missedCalls,
        isEn ? 'Total Duration' : 'مدت کل',
        formatDuration(detail.totalDurationSec, isEn),
      ],
      [],
      [
        '#',
        isEn ? 'Date / Time' : 'تاریخ و زمان',
        isEn ? 'Caller Name' : 'نام تماس‌گیرنده',
        isEn ? 'Caller Number' : 'شماره تماس‌گیرنده',
        isEn ? 'Callee Name' : 'نام مخاطب',
        isEn ? 'Callee Number' : 'شماره مخاطب',
        isEn ? 'Department' : 'واحد سازمانی',
        isEn ? 'Direction' : 'جهت',
        isEn ? 'Scope' : 'نوع',
        isEn ? 'Duration (sec)' : 'مدت (ثانیه)',
        isEn ? 'Status' : 'وضعیت',
      ],
      ...targetCalls.map((c, idx) => [
        idx + 1,
        formatDateTime(c.startedAtMs || c.startedAt, isEn, detail.serverTimeZone, detail.serverUtcOffsetMinutes),
        c.callerName || c.callerNumber,
        c.callerNumber,
        c.calleeName || c.calleeNumber,
        c.calleeNumber,
        c.ownerDepartment || c.callerDepartment || c.calleeDepartment || '',
        c.direction,
        c.scope,
        c.durationSec,
        c.status,
      ]),
    ];
    triggerCsvDownload(`${fileBase}.csv`, rows);
  };

  const handleExportHtml = () => {
    if (!detail || !canExport) return;
    const html = buildHourBucketHtmlReport({
      detail: { ...detail, calls: targetCalls, users: targetUsers },
      isEn,
      connectorName,
      rangeLabel,
      activeFiltersSummary,
    });
    triggerHtmlDownload(`${fileBase}.html`, html);
  };

  const handlePrintPdf = () => {
    if (!detail || !canExport) return;
    const html = buildHourBucketHtmlReport({
      detail: { ...detail, calls: targetCalls, users: targetUsers },
      isEn,
      connectorName,
      rangeLabel,
      activeFiltersSummary,
    });
    triggerHiddenIframePrint(html);
  };

  const handleExportJson = () => {
    if (!detail || !canExport) return;
    triggerJsonDownload(`${fileBase}.json`, {
      exportedAt: new Date().toISOString(),
      scope: exportScope,
      connectorName: connectorName || null,
      rangeLabel: rangeLabel || null,
      activeFiltersSummary: activeFiltersSummary || null,
      hour,
      hourLabel: detail.hourLabel || hourTitle,
      serverTimeZone: detail.serverTimeZone || null,
      serverTimeZoneLabel: detail.serverTimeZoneLabel || null,
      kpis: {
        totalMatchingCalls: detail.totalMatchingCalls,
        pctOfCalls: detail.pctOfCalls,
        answeredCalls: detail.answeredCalls,
        missedCalls: detail.missedCalls,
        internalCalls: detail.internalCalls,
        externalCalls: detail.externalCalls,
        uniqueUsersCount: detail.uniqueUsersCount,
        totalDurationSec: detail.totalDurationSec,
        avgDurationSec: detail.avgDurationSec,
        maxDurationSec: detail.maxDurationSec,
      },
      calls: targetCalls,
      users: targetUsers,
    });
  };

  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const subSurface = isLightMode
    ? 'bg-white border-slate-200 text-slate-800'
    : 'bg-slate-900 border-slate-800 text-slate-200';
  const tableHeaderCls = isLightMode
    ? 'bg-slate-100 text-slate-700 border-slate-200'
    : 'bg-slate-900/95 text-slate-300 border-slate-800';
  const rowBorderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/80';

  const prevHour = (hour + 23) % 24;
  const nextHour = (hour + 1) % 24;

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
          className={`relative z-20 px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-500 shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold truncate">
                  {isEn ? `Hourly Call Report — ${hourTitle}` : `گزارش تماس‌های بازه ساعتی — ${hourTitle}`}
                </h3>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={
                    isEn ? 'Hourly Window Call Log & Personnel Report' : 'گزارش تماس‌ها و نفرات بازه ساعتی'
                  }
                  infoWhatEn="Displays every recorded call and active participant within the selected 1-hour slot (e.g. 08:00 – 09:00), respecting all active top filters."
                  infoWhatFa="تمامی تماس‌های ثبت‌شده و کاربران فعال در بازه یک‌ساعته انتخاب‌شده (مثلاً ۰۸:۰۰ تا ۰۹:۰۰) را بر اساس فیلترهای فعال بالای صفحه نمایش می‌دهد."
                  infoWhyEn="Helps supervisors inspect exact call traffic during busy peak hours or quiet off-hours and export standalone HTML/CSV/PDF/JSON reports."
                  infoWhyFa="به مدیران کمک می‌کند جزئیات تماس‌های ساعت اوج ترافیک یا ساعات خلوت را دقیقاً بررسی کرده و گزارش خروجی بگیرند."
                  infoExampleEn="Click any column header to sort, step through hours with the arrows, or open the Export menu to choose scope and format."
                  infoExampleFa="برای مرتب‌سازی روی هر سرستون کلیک کنید، با پیکان‌ها بین ساعات جابه‌جا شوید یا از منوی «خروجی» محدوده و فرمت گزارش را انتخاب کنید."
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
              <ReportExportMenuButton
                label={isEn ? 'Export' : 'خروجی'}
                menuTitle={isEn ? 'Select Export Format' : 'انتخاب نوع خروجی گزارش'}
                statusBadge={`${activeExportCount.toLocaleString()} ${
                  activeTab === 'users'
                    ? isEn
                      ? 'users'
                      : 'نفر'
                    : isEn
                    ? 'calls'
                    : 'تماس'
                }`}
                isLightMode={isLightMode}
                isRtl={!isEn}
                size="sm"
                align="end"
                disabled={activeExportCount === 0}
                scopeLabel={isEn ? 'Export Scope' : 'محدوده خروجی'}
                scopeOptions={[
                  {
                    id: 'filtered',
                    label: isEn ? 'Filtered' : 'فیلترشده',
                    count: filteredActiveTabCount,
                  },
                  {
                    id: 'all',
                    label: isEn ? 'All in Hour' : 'کل بازه',
                    count: allActiveTabCount,
                  },
                ]}
                activeScopeId={exportScope}
                onScopeChange={(id) => setExportScope(id === 'all' ? 'all' : 'filtered')}
                options={[
                  {
                    id: 'html',
                    label: isEn ? 'Interactive HTML Report' : 'گزارش تعاملی HTML',
                    description: isEn
                      ? 'Standalone formatted report with KPIs, call log & personnel chart'
                      : 'فایل گزارش مستقل شامل خلاصه آماری، لیست تماس‌ها و نمودار کاربران',
                    icon: <FileCode2 className="w-4 h-4" />,
                    tone: 'sky',
                    badge: 'HTML',
                    onSelect: handleExportHtml,
                  },
                  {
                    id: 'csv',
                    label: isEn ? 'Excel / CSV Spreadsheet' : 'فایل اکسل / CSV',
                    description:
                      activeTab === 'users'
                        ? isEn
                          ? 'UTF-8 spreadsheet of active personnel in this hour'
                          : 'فایل استاندارد اکسل (UTF-8) برای لیست نفرات فعال این بازه'
                        : isEn
                        ? 'UTF-8 spreadsheet of call records in this hour'
                        : 'فایل استاندارد اکسل (UTF-8) برای لیست تماس‌های این بازه',
                    icon: <FileSpreadsheet className="w-4 h-4" />,
                    tone: 'emerald',
                    badge: 'CSV',
                    onSelect: handleExportCsv,
                  },
                  {
                    id: 'pdf',
                    label: isEn ? 'Print / Save as PDF' : 'چاپ / ذخیره PDF',
                    description: isEn
                      ? 'Clean print layout via hidden print frame'
                      : 'صفحه‌بندی تمیز و استاندارد آماده چاپ یا ذخیره PDF',
                    icon: <Printer className="w-4 h-4" />,
                    tone: 'violet',
                    badge: 'PDF',
                    onSelect: handlePrintPdf,
                  },
                  {
                    id: 'json',
                    label: isEn ? 'Structured JSON Data' : 'داده کامل JSON',
                    description: isEn
                      ? 'Machine-readable KPIs, calls & personnel payload'
                      : 'خروجی ساختاریافته JSON شامل آمار، تماس‌ها و نفرات بازه',
                    icon: <FileJson className="w-4 h-4" />,
                    tone: 'amber',
                    badge: 'JSON',
                    onSelect: handleExportJson,
                  },
                ]}
                footerNote={
                  isEn
                    ? `Current sort order is preserved (${hourTitle}).`
                    : `ترتیب مرتب‌سازی فعلی جدول در خروجی حفظ می‌شود (${hourTitle}).`
                }
              />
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
                title={
                  isEn
                    ? isMaximized
                      ? 'Exit Fullscreen'
                      : 'Maximize'
                    : isMaximized
                    ? 'خروج از تمام‌صفحه'
                    : 'تمام‌صفحه'
                }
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

        {/* Sub-Toolbar: Hour Switcher + Sub-tabs + Search */}
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0 ${
            isLightMode ? 'bg-slate-100/70 border-slate-200' : 'bg-slate-900/50 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectHour(prevHour)}
              title={isEn ? `Previous hour (${formatHourWindowLabel(prevHour)})` : `ساعت قبل (${formatHourWindowLabel(prevHour)})`}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${subSurface}`}
            >
              {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            <select
              aria-label={isEn ? 'Select Hour Window' : 'انتخاب بازه ساعتی'}
              value={hour}
              onChange={(e) => onSelectHour(Number(e.target.value))}
              dir="ltr"
              className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold outline-none cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                  : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-sky-400'
              }`}
            >
              {Array.from({ length: 24 }, (_, hr) => {
                const count = hourlyBuckets.find((b) => b.hour === hr)?.totalCalls ?? 0;
                return (
                  <option key={hr} value={hr}>
                    {formatHourWindowLabel(hr)} ({count})
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => onSelectHour(nextHour)}
              title={isEn ? `Next hour (${formatHourWindowLabel(nextHour)})` : `ساعت بعد (${formatHourWindowLabel(nextHour)})`}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${subSurface}`}
            >
              {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className={`flex items-center gap-1 p-1 rounded-xl border ${subSurface}`}>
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
                    ? `Call Log (${filteredCalls.length})`
                    : `لیست گزارش تماس‌ها (${filteredCalls.length})`}
                </span>
              </button>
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
            </div>

            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 ${mutedCls}`} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  isEn ? 'Filter caller, callee, ext, dept...' : 'فیلتر تماس‌گیرنده، مخاطب، داخلی یا واحد...'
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
              <Loader2 className="w-7 h-7 animate-spin text-sky-500" />
              <div className={`text-xs ${mutedCls}`}>
                {isEn
                  ? 'Loading full call report for selected hour window...'
                  : 'در حال بارگذاری لیست گزارش تماس‌های این بازه ساعتی...'}
              </div>
            </div>
          ) : !detail ? null : detail.isSummaryOnly ? (
            <div className={`p-6 rounded-xl border text-center text-xs space-y-1 ${subSurface}`}>
              <div className="font-semibold">
                {isEn
                  ? 'Detailed Call Logs (CDR) Unavailable in Summary-Only Mode'
                  : 'لیست جزئی تماس‌های ساعتی در حالت آمار خلاصه (Summary-Only) در دسترس نیست'}
              </div>
              <div className={mutedCls}>
                {isEn
                  ? 'This Imagicle connector returns aggregated summaries only without per-call records.'
                  : 'کانکتور فعلی تنها آمار تجمیعی ارائه می‌دهد و رکوردهای جزئی مکالمات دریافت نشده است.'}
              </div>
            </div>
          ) : (
            <>
              {/* 5 Summary KPI Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Calls in Hour' : 'تماس‌های این بازه'}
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
                    {detail.totalMatchingCalls > 0
                      ? `${Math.round((detail.missedCalls / detail.totalMatchingCalls) * 1000) / 10}% ${isEn ? 'missed' : 'نرخ بی‌پاسخ'}`
                      : '0%'}
                  </div>
                </div>

                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Internal / External' : 'داخلی / بیرون سازمان'}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    <span className="text-sky-500">{detail.internalCalls.toLocaleString()}</span>
                    <span className={`mx-1 ${mutedCls}`}>/</span>
                    <span className="text-violet-500">
                      {detail.externalCalls.toLocaleString()}
                    </span>
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`} dir="ltr">
                    {hourTitle}
                  </div>
                </div>

                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Total Talk Time' : 'مجموع مدت مکالمه'}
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
                    {isEn ? 'Active Personnel' : 'نفرات فعال'}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-indigo-500">
                    {detail.uniqueUsersCount.toLocaleString()}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                    {isEn ? 'Max:' : 'طولانی‌ترین:'} {formatDuration(detail.maxDurationSec, isEn)}
                  </div>
                </div>
              </div>

              {detail.totalMatchingCalls > detail.calls.length && (
                <div className={`text-[11px] px-1 ${mutedCls}`}>
                  {isEn
                    ? `Showing the newest ${detail.calls.length.toLocaleString()} of ${detail.totalMatchingCalls.toLocaleString()} matching calls.`
                    : `نمایش ${detail.calls.length.toLocaleString()} تماس اخیر از مجموع ${detail.totalMatchingCalls.toLocaleString()} تماس ثبت‌شده در این ساعت.`}
                </div>
              )}

              {/* Active View: Calls Log (default) or Personnel */}
              {activeTab === 'calls' ? (
                <div className={`rounded-xl border overflow-hidden ${subSurface}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className={`border-b ${tableHeaderCls}`}>
                        <tr>
                          <th className="py-2.5 px-3 text-start font-semibold">#</th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('date')}
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'Date / Time' : 'تاریخ و زمان'}</span>
                              {renderCallSortIcon('date')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('caller')}
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'Caller' : 'تماس‌گیرنده'}</span>
                              {renderCallSortIcon('caller')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('callee')}
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'Callee' : 'مخاطب'}</span>
                              {renderCallSortIcon('callee')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('department')}
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'Department' : 'واحد سازمانی'}</span>
                              {renderCallSortIcon('department')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('direction')}
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'Direction & Scope' : 'جهت و نوع'}</span>
                              {renderCallSortIcon('direction')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('duration')}
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'Duration' : 'مدت مکالمه'}</span>
                              {renderCallSortIcon('duration')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('status')}
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'Status' : 'وضعیت'}</span>
                              {renderCallSortIcon('status')}
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCalls.length === 0 ? (
                          <tr>
                            <td colSpan={8} className={`py-10 text-center ${mutedCls}`}>
                              {isEn
                                ? 'No calls recorded in this hour window.'
                                : 'هیچ تماسی در این بازه ساعتی ثبت نشده است.'}
                            </td>
                          </tr>
                        ) : (
                          filteredCalls.map((c, idx) => (
                            <tr
                              key={c.id}
                              className={`border-b last:border-b-0 ${rowBorderCls} ${
                                isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/50'
                              }`}
                            >
                              <td className={`py-2 px-3 font-mono tabular-nums ${mutedCls}`}>
                                {idx + 1}
                              </td>
                              <td className={`py-2 px-3 whitespace-nowrap ${mutedCls}`}>
                                {formatDateTime(
                                  c.startedAtMs || c.startedAt,
                                  isEn,
                                  detail?.serverTimeZone,
                                  detail?.serverUtcOffsetMinutes
                                )}
                              </td>
                              <td className="py-2 px-3">
                                <div className="font-semibold">
                                  {c.callerName || c.callerNumber}
                                </div>
                                <div className={`text-[11px] font-mono ${mutedCls}`} dir="ltr">
                                  {c.callerNumber}
                                </div>
                              </td>
                              <td className="py-2 px-3">
                                <div className="font-semibold">
                                  {c.calleeName || c.calleeNumber}
                                </div>
                                <div className={`text-[11px] font-mono ${mutedCls}`} dir="ltr">
                                  {c.calleeNumber}
                                </div>
                              </td>
                              <td className="py-2 px-3">
                                {c.ownerDepartment || c.callerDepartment || c.calleeDepartment || '—'}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5">
                                  {c.direction === 'inbound' ? (
                                    <PhoneIncoming className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                  ) : (
                                    <PhoneOutgoing className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                                  )}
                                  <span>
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
                                    {' · '}
                                    {c.scope === 'internal'
                                      ? isEn
                                        ? 'Internal'
                                        : 'داخلی سازمان'
                                      : isEn
                                      ? 'External'
                                      : 'بیرون سازمان'}
                                  </span>
                                </span>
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
              ) : (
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
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'User & Extension' : 'نام کاربر و داخلی'}</span>
                              {renderSortIcon('displayName')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('department')}
                              className="inline-flex items-center cursor-pointer hover:text-sky-500 transition whitespace-nowrap"
                            >
                              <span>{isEn ? 'Department' : 'واحد سازمانی'}</span>
                              {renderSortIcon('department')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('totalCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Hour Calls' : 'تماس‌های این ساعت'}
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
                              {isEn ? 'Talk Time' : 'مجموع زمان'}
                              {renderSortIcon('totalDurationSec')}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleSort('avgDurationSec')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Avg Duration' : 'میانگین مدت'}
                              {renderSortIcon('avgDurationSec')}
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={9} className={`py-10 text-center ${mutedCls}`}>
                              {isEn
                                ? 'No personnel found in this hour window.'
                                : 'کاربری در این بازه ساعتی یافت نشد.'}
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
                                  {u.primaryExtension || '—'}
                                  {u.username ? ` · @${u.username}` : ''}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">{u.department}</td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums font-bold">
                                {u.totalCalls.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                                {u.outboundCalls.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                                {u.inboundCalls.toLocaleString()}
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
                                {formatDuration(u.avgDurationSec, isEn)}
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
