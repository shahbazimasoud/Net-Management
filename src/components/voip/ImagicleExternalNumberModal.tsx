import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import type {
  ImagicleCallRecord,
  ImagicleDurationBucketUserRow,
  ImagicleExternalNumberDetailPayload,
  ImagicleExternalNumberStat,
} from '../../services/api';
import { formatImagicleDateTimeInTimeZone } from '../../utils/imagicleTimeZone';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';

export interface ImagicleExternalNumberModalProps {
  isOpen: boolean;
  isMaximized: boolean;
  onToggleMaximize: () => void;
  onMinimize: () => void;
  onClose: () => void;
  externalNumber: string;
  externalNumbersList: ImagicleExternalNumberStat[];
  onSelectExternalNumber: (num: string) => void;
  detail: ImagicleExternalNumberDetailPayload | null;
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

type UserSortColumn =
  | 'displayName'
  | 'department'
  | 'totalCalls'
  | 'outboundCalls'
  | 'inboundCalls'
  | 'missedCalls'
  | 'totalDurationSec'
  | 'avgDurationSec'
  | 'lastCallAt';

type CallSortColumn =
  | 'startedAtMs'
  | 'direction'
  | 'internalUser'
  | 'ownerDepartment'
  | 'durationSec'
  | 'status';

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

function getInternalPartyFromCall(c: ImagicleCallRecord): {
  name: string;
  number: string;
  department: string;
  userKey: string;
} {
  if (c.direction === 'outbound') {
    return {
      name: c.callerName || c.ownerDisplayName || c.callerNumber || '—',
      number: c.callerNumber || '',
      department: c.callerDepartment || c.ownerDepartment || '—',
      userKey: c.ownerUserKey || '',
    };
  }
  return {
    name: c.calleeName || c.ownerDisplayName || c.calleeNumber || '—',
    number: c.calleeNumber || '',
    department: c.calleeDepartment || c.ownerDepartment || '—',
    userKey: c.ownerUserKey || '',
  };
}

export function buildExternalNumberHtmlReport(params: {
  detail: ImagicleExternalNumberDetailPayload;
  users: ImagicleDurationBucketUserRow[];
  calls: ImagicleCallRecord[];
  isEn: boolean;
  connectorName?: string;
  rangeLabel?: string;
  activeFiltersSummary?: string;
}): string {
  const { detail, users, calls, isEn, connectorName, rangeLabel, activeFiltersSummary } = params;
  const tz = detail.serverTimeZone;
  const tzOffset = detail.serverUtcOffsetMinutes;
  const tzLabel = detail.serverTimeZoneLabel;
  const dir = isEn ? 'ltr' : 'rtl';
  const lang = isEn ? 'en' : 'fa';
  const generatedAt = formatDateTime(new Date().toISOString(), isEn, tz, tzOffset);
  const titleLabel = detail.externalLabel
    ? `${detail.externalNumber} (${detail.externalLabel})`
    : detail.externalNumber;

  const userTableRowsHtml = users
    .map(
      (u, idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(u.displayName)}</strong>
          ${u.username ? `<div class="sub">@${escapeHtml(u.username)}</div>` : ''}
        </td>
        <td class="mono">${escapeHtml(u.extensions.length > 0 ? u.extensions.join(', ') : u.primaryExtension || '—')}</td>
        <td>${escapeHtml(u.department)}</td>
        <td class="num"><strong>${u.totalCalls.toLocaleString()}</strong> (${u.sharePct}%)</td>
        <td class="num">${u.outboundCalls.toLocaleString()}</td>
        <td class="num">${u.inboundCalls.toLocaleString()}</td>
        <td class="num">${u.answeredCalls.toLocaleString()} / ${u.missedCalls.toLocaleString()}</td>
        <td class="num">${escapeHtml(formatDuration(u.totalDurationSec, isEn))}</td>
        <td class="num">${escapeHtml(formatDuration(u.avgDurationSec, isEn))}</td>
        <td class="num">${escapeHtml(formatDuration(u.minDurationSec, isEn))} – ${escapeHtml(formatDuration(u.maxDurationSec, isEn))}</td>
        <td>${escapeHtml(formatDateTime(u.lastCallAt, isEn, tz, tzOffset))}</td>
      </tr>
    `
    )
    .join('');

  const callTableRowsHtml = calls
    .slice(0, 500)
    .map((c) => {
      const internal = getInternalPartyFromCall(c);
      return `
      <tr>
        <td>${escapeHtml(formatDateTime(c.startedAtMs || c.startedAt, isEn, tz, tzOffset))}</td>
        <td>${escapeHtml(c.direction === 'outbound' ? (isEn ? 'Outbound (Org → External)' : 'خروجی (سازمان به بیرون)') : isEn ? 'Inbound (External → Org)' : 'ورودی (بیرون به سازمان)')}</td>
        <td><strong>${escapeHtml(internal.name)}</strong> ${internal.number ? `<span class="mono">(${escapeHtml(internal.number)})</span>` : ''}</td>
        <td>${escapeHtml(internal.department)}</td>
        <td class="num">${escapeHtml(formatDuration(c.durationSec, isEn))}</td>
        <td>${escapeHtml(c.status === 'answered' ? (isEn ? 'Answered' : 'پاسخ‌داده‌شده') : isEn ? 'Missed' : 'بی‌پاسخ')}</td>
      </tr>
    `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(isEn ? `External Number Call Report: ${titleLabel}` : `گزارش کامل تماس‌های شماره خارجی: ${titleLabel}`)}</title>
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
    .kpi-val { font-size: 17px; font-weight: 700; color: #0f172a; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 11px; color: #64748b; margin-top: 2px; }
    h2 { font-size: 15px; margin: 24px 0 10px 0; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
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
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${escapeHtml(isEn ? `External Number Call Analysis — ${titleLabel}` : `گزارش جامع تماس‌های شماره بیرون سازمان — ${titleLabel}`)}</h1>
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
        <div class="kpi-label">${escapeHtml(isEn ? 'Total Calls' : 'مجموع تماس‌ها')}</div>
        <div class="kpi-val">${detail.totalMatchingCalls.toLocaleString()}</div>
        <div class="kpi-sub">${detail.pctOfCalls}% ${escapeHtml(isEn ? 'of filtered calls' : 'از کل فیلترشده')}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Org Personnel Involved' : 'افراد مرتبط در سازمان')}</div>
        <div class="kpi-val">${users.length.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Internal callers / recipients' : 'تماس‌گیرنده یا پاسخ‌دهنده')}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Outbound / Inbound' : 'خروجی / ورودی')}</div>
        <div class="kpi-val">${detail.outboundCalls.toLocaleString()} / ${detail.inboundCalls.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Org → Ext / Ext → Org' : 'از سازمان / به سازمان')}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Answered / Missed' : 'پاسخ‌داده‌شده / بی‌پاسخ')}</div>
        <div class="kpi-val">${detail.answeredCalls.toLocaleString()} / ${detail.missedCalls.toLocaleString()}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Max' : 'بیشترین')}: ${escapeHtml(formatDuration(detail.maxDurationSec, isEn))}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(isEn ? 'Total Talk Time' : 'مجموع مدت مکالمه')}</div>
        <div class="kpi-val">${escapeHtml(formatDuration(detail.totalDurationSec, isEn))}</div>
        <div class="kpi-sub">${escapeHtml(isEn ? 'Avg' : 'میانگین')}: ${escapeHtml(formatDuration(detail.avgDurationSec, isEn))}</div>
      </div>
    </div>

    <h2>${escapeHtml(isEn ? `Organization Personnel Who Contacted This Number (${users.length})` : `افراد سازمانی مرتبط با این شماره (${users.length})`)}</h2>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>${escapeHtml(isEn ? 'User' : 'نام کاربر')}</th>
          <th>${escapeHtml(isEn ? 'Extensions' : 'داخلی‌ها')}</th>
          <th>${escapeHtml(isEn ? 'Department' : 'واحد سازمانی')}</th>
          <th>${escapeHtml(isEn ? 'Calls (Share)' : 'کل تماس (سهم)')}</th>
          <th>${escapeHtml(isEn ? 'Outbound' : 'خروجی')}</th>
          <th>${escapeHtml(isEn ? 'Inbound' : 'ورودی')}</th>
          <th>${escapeHtml(isEn ? 'Ans / Miss' : 'پاسخ / بی‌پاسخ')}</th>
          <th>${escapeHtml(isEn ? 'Total Duration' : 'مدت کل')}</th>
          <th>${escapeHtml(isEn ? 'Avg' : 'میانگین')}</th>
          <th>${escapeHtml(isEn ? 'Min – Max' : 'کمینه – بیشینه')}</th>
          <th>${escapeHtml(isEn ? 'Last Call' : 'آخرین تماس')}</th>
        </tr>
      </thead>
      <tbody>
        ${userTableRowsHtml || `<tr><td colspan="12">${escapeHtml(isEn ? 'No personnel records found.' : 'کاربری یافت نشد.')}</td></tr>`}
      </tbody>
    </table>

    <h2>${escapeHtml(isEn ? `Detailed Call History (${Math.min(calls.length, 500)} of ${calls.length})` : `ریز مکالمات این شماره (${Math.min(calls.length, 500)} از ${calls.length})`)}</h2>
    <table>
      <thead>
        <tr>
          <th>${escapeHtml(isEn ? 'Date / Time' : 'تاریخ و زمان')}</th>
          <th>${escapeHtml(isEn ? 'Direction' : 'جهت تماس')}</th>
          <th>${escapeHtml(isEn ? 'Org User / Extension' : 'کاربر سازمانی / داخلی')}</th>
          <th>${escapeHtml(isEn ? 'Department' : 'واحد سازمانی')}</th>
          <th>${escapeHtml(isEn ? 'Duration' : 'مدت مکالمه')}</th>
          <th>${escapeHtml(isEn ? 'Status' : 'وضعیت')}</th>
        </tr>
      </thead>
      <tbody>
        ${callTableRowsHtml || `<tr><td colspan="6">${escapeHtml(isEn ? 'No calls found.' : 'مکالمه‌ای ثبت نشده است.')}</td></tr>`}
      </tbody>
    </table>
  </div>
</body>
</html>`;
}

export const ImagicleExternalNumberModal: React.FC<ImagicleExternalNumberModalProps> = ({
  isOpen,
  isMaximized,
  onToggleMaximize,
  onMinimize,
  onClose,
  externalNumber,
  externalNumbersList,
  onSelectExternalNumber,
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
  const [userSortCol, setUserSortCol] = useState<UserSortColumn>('totalCalls');
  const [userSortAsc, setUserSortAsc] = useState(false);
  const [callSortCol, setCallSortCol] = useState<CallSortColumn>('startedAtMs');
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
      if (userSortCol === 'displayName') {
        diff = a.displayName.localeCompare(b.displayName);
      } else if (userSortCol === 'department') {
        diff = (a.department || '').localeCompare(b.department || '');
      } else if (userSortCol === 'lastCallAt') {
        const at = a.lastCallAt ? Date.parse(a.lastCallAt) || 0 : 0;
        const bt = b.lastCallAt ? Date.parse(b.lastCallAt) || 0 : 0;
        diff = at - bt;
      } else {
        diff = Number(a[userSortCol] || 0) - Number(b[userSortCol] || 0);
      }
      const signed = userSortAsc ? diff : -diff;
      if (signed !== 0) return signed;
      return b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName);
    });
    return list;
  }, [detail?.users, searchTerm, userSortCol, userSortAsc]);

  const filteredCalls = useMemo(() => {
    const base = detail?.calls || [];
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? base.filter((c) => {
          const internal = getInternalPartyFromCall(c);
          return (
            internal.name.toLowerCase().includes(q) ||
            internal.number.toLowerCase().includes(q) ||
            internal.department.toLowerCase().includes(q) ||
            c.callerName.toLowerCase().includes(q) ||
            c.callerNumber.toLowerCase().includes(q) ||
            c.calleeName.toLowerCase().includes(q) ||
            c.calleeNumber.toLowerCase().includes(q) ||
            c.direction.toLowerCase().includes(q) ||
            c.status.toLowerCase().includes(q)
          );
        })
      : [...base];

    list.sort((a, b) => {
      let diff = 0;
      switch (callSortCol) {
        case 'startedAtMs': {
          const at = a.startedAtMs || Date.parse(a.startedAt) || 0;
          const bt = b.startedAtMs || Date.parse(b.startedAt) || 0;
          diff = at - bt;
          break;
        }
        case 'direction':
          diff = (a.direction || '').localeCompare(b.direction || '');
          break;
        case 'internalUser':
          diff = getInternalPartyFromCall(a).name.localeCompare(getInternalPartyFromCall(b).name);
          break;
        case 'ownerDepartment':
          diff = getInternalPartyFromCall(a).department.localeCompare(
            getInternalPartyFromCall(b).department
          );
          break;
        case 'durationSec':
          diff = Number(a.durationSec || 0) - Number(b.durationSec || 0);
          break;
        case 'status':
          diff = (a.status || '').localeCompare(b.status || '');
          break;
      }
      const signed = callSortAsc ? diff : -diff;
      if (signed !== 0) return signed;
      return (b.startedAtMs || 0) - (a.startedAtMs || 0);
    });
    return list;
  }, [detail?.calls, searchTerm, callSortCol, callSortAsc]);

  if (!isOpen || typeof document === 'undefined') return null;

  const toggleUserSort = (col: UserSortColumn) => {
    if (userSortCol === col) {
      setUserSortAsc((p) => !p);
    } else {
      setUserSortCol(col);
      setUserSortAsc(col === 'displayName' || col === 'department');
    }
  };

  const toggleCallSort = (col: CallSortColumn) => {
    if (callSortCol === col) {
      setCallSortAsc((p) => !p);
    } else {
      setCallSortCol(col);
      setCallSortAsc(
        col === 'direction' ||
          col === 'internalUser' ||
          col === 'ownerDepartment' ||
          col === 'status'
      );
    }
  };

  const renderSortIcon = (active: boolean, asc: boolean) => {
    if (!active) return <ArrowUpDown className="w-3 h-3 inline ms-1 opacity-40" />;
    return asc ? (
      <ArrowUp className="w-3 h-3 inline ms-1 text-sky-500" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ms-1 text-sky-500" />
    );
  };

  const safeSlug = externalNumber.replace(/[^a-zA-Z0-9_-]+/g, '_');

  const handleExportCsv = () => {
    if (!detail || !canExport) return;
    const rows: Array<Array<unknown>> = [
      [
        isEn ? 'Imagicle External Number Call Report' : 'گزارش جامع تماس‌های شماره بیرون سازمان',
        detail.externalNumber,
        detail.externalLabel || '',
        connectorName || '',
        rangeLabel || '',
      ],
      [
        isEn ? 'Total Calls' : 'مجموع تماس‌ها',
        detail.totalMatchingCalls,
        isEn ? 'Outbound' : 'خروجی',
        detail.outboundCalls,
        isEn ? 'Inbound' : 'ورودی',
        detail.inboundCalls,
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
        isEn ? 'User' : 'نام کاربر',
        isEn ? 'Username' : 'نام کاربری',
        isEn ? 'Extensions' : 'داخلی‌ها',
        isEn ? 'Department' : 'واحد سازمانی',
        isEn ? 'Calls' : 'کل تماس',
        isEn ? 'Share %' : 'سهم ٪',
        isEn ? 'Outbound' : 'خروجی',
        isEn ? 'Inbound' : 'ورودی',
        isEn ? 'Answered' : 'پاسخ',
        isEn ? 'Missed' : 'بی‌پاسخ',
        isEn ? 'Total Duration' : 'مدت کل',
        isEn ? 'Avg Duration' : 'میانگین',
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
        isEn ? 'Date / Time' : 'تاریخ و زمان',
        isEn ? 'Direction' : 'جهت تماس',
        isEn ? 'Org User' : 'کاربر سازمانی',
        isEn ? 'Extension' : 'داخلی',
        isEn ? 'Department' : 'واحد سازمانی',
        isEn ? 'Duration (sec)' : 'مدت (ثانیه)',
        isEn ? 'Status' : 'وضعیت',
      ],
      ...filteredCalls.slice(0, 1500).map((c) => {
        const internal = getInternalPartyFromCall(c);
        return [
          formatDateTime(
            c.startedAtMs || c.startedAt,
            isEn,
            detail.serverTimeZone,
            detail.serverUtcOffsetMinutes
          ),
          c.direction,
          internal.name,
          internal.number,
          internal.department,
          c.durationSec,
          c.status,
        ];
      }),
    ];
    triggerCsvDownload(`imagicle-external-${safeSlug}.csv`, rows);
  };

  const handleExportHtml = () => {
    if (!detail || !canExport) return;
    const html = buildExternalNumberHtmlReport({
      detail,
      users: filteredUsers,
      calls: filteredCalls,
      isEn,
      connectorName,
      rangeLabel,
      activeFiltersSummary,
    });
    triggerHtmlDownload(`imagicle-external-${safeSlug}.html`, html);
  };

  const handlePrintPdf = () => {
    if (!detail || !canExport) return;
    const html = buildExternalNumberHtmlReport({
      detail,
      users: filteredUsers,
      calls: filteredCalls,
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

  const quickNumbers = externalNumbersList.slice(0, 10);

  return createPortal(
    <div
      data-modal-backdrop="true"
      className={`modal-backdrop-blur fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center ${
        isMaximized ? 'p-0' : 'p-3 sm:p-6'
      } ${isLightMode ? 'bg-slate-900/45' : 'bg-black/70'}`}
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
        {/* Header (Full Width Title Above Controls) */}
        <div
          className={`px-5 py-3.5 border-b flex flex-col gap-3 shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-500 shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-base font-bold">
                    {isEn ? 'External Number Call Details — ' : 'جزئیات کامل تماس‌های شماره خارجی — '}
                    <span className="font-mono text-sky-500" dir="ltr">
                      {externalNumber}
                    </span>
                  </h3>
                  {detail?.externalLabel && detail.externalLabel !== externalNumber && (
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-md border ${subSurface}`}
                    >
                      {detail.externalLabel}
                    </span>
                  )}
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={
                      isEn
                        ? 'External Number Callers & History'
                        : 'گزارش افراد مرتبط و تاریخچه شماره خارجی'
                    }
                    infoWhatEn="Shows every internal organization user who dialed or received calls from this external phone number, including extensions, department, call directions, answered/missed counts, and full call durations."
                    infoWhatFa="تمامی کاربران سازمانی که با این شماره بیرون از سازمان تماس گرفته‌اند یا از آن تماس دریافت کرده‌اند را همراه با شماره داخلی، واحد سازمانی، جهت تماس، وضعیت پاسخ‌گویی و زمان دقیق مکالمات نمایش می‌دهد."
                    infoWhyEn="Allows rapid auditing of external communications, identifying which teams contact key external numbers, and exporting formal reports."
                    infoWhyFa="امکان بررسی دقیق ارتباطات برون‌سازمانی، شناسایی افراد و واحدهای درگیر با شماره‌های پرتکرار و تهیه گزارش رسمی CSV/HTML/PDF را فراهم می‌کند."
                    infoExampleEn="Click any column header to sort, click any internal user to open their 360° profile, or switch to Call History for every individual timestamped call."
                    infoExampleFa="برای مرتب‌سازی روی سرستون‌ها کلیک کنید، برای گزارش ۳۶۰ درجه فرد روی نام او کلیک کنید و برای مشاهده تک‌تک تماس‌ها به تب «ریز مکالمات» بروید."
                  />
                </div>
                <div className={`text-xs truncate mt-0.5 ${mutedCls}`}>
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

            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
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
        </div>

        {/* Sub-Toolbar: Quick Number Switcher + Tabs + Search */}
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0 ${
            isLightMode ? 'bg-slate-100/70 border-slate-200' : 'bg-slate-900/50 border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {quickNumbers.length > 1 && (
              <select
                aria-label={isEn ? 'Switch External Number' : 'تغییر شماره خارجی'}
                value={externalNumber}
                onChange={(e) => onSelectExternalNumber(e.target.value)}
                dir="ltr"
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-mono outline-none ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                    : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-sky-400'
                }`}
              >
                {!quickNumbers.some((item) => item.number === externalNumber) && (
                  <option value={externalNumber}>{externalNumber}</option>
                )}
                {quickNumbers.map((item) => (
                  <option key={item.number} value={item.number}>
                    {item.number} ({item.totalCalls})
                  </option>
                ))}
              </select>
            )}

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
                    ? `Org Personnel (${filteredUsers.length})`
                    : `افراد مرتبط سازمان (${filteredUsers.length})`}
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
                    ? `Call History (${filteredCalls.length})`
                    : `ریز مکالمات (${filteredCalls.length})`}
                </span>
              </button>
            </div>
          </div>

          <div className="relative">
            <Search
              className={`w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 ${mutedCls}`}
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                isEn ? 'Filter name, extension, dept...' : 'جستجوی نام، داخلی، واحد یا وضعیت...'
              }
              className={`ps-8 pe-3 py-1.5 rounded-xl border text-xs outline-none w-56 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
                  : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-400'
              }`}
            />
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
                  ? 'Collecting all callers, recipients, and call records for this external number...'
                  : 'در حال استخراج فهرست افراد و جزئیات مکالمات این شماره خارجی...'}
              </div>
            </div>
          ) : !detail ? null : detail.isSummaryOnly ? (
            <div className={`p-6 rounded-xl border text-center text-xs space-y-1 ${subSurface}`}>
              <div className="font-semibold">
                {isEn
                  ? 'Detailed Call Records (CDR) Unavailable in Summary-Only Mode'
                  : 'جزئیات افراد و مکالمات شماره خارجی در حالت خلاصه (Summary-Only) در دسترس نیست'}
              </div>
              <div className={mutedCls}>
                {isEn
                  ? 'This Imagicle connector returned aggregated totals without per-call CDR rows.'
                  : 'کانکتور فعلی Imagicle در این بازه تنها آمار تجمیعی ارائه داده و رکوردهای جزئی مکالمات دریافت نشده است.'}
              </div>
            </div>
          ) : (
            <>
              {/* 5 Summary KPI Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Total Calls' : 'مجموع تماس‌ها'}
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
                    {isEn ? 'Org Personnel' : 'افراد مرتبط سازمان'}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-sky-500">
                    {detail.uniqueUsersCount.toLocaleString()}
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Users who contacted this #' : 'کاربر در ارتباط با این شماره'}
                  </div>
                </div>

                <div className={`p-3 rounded-xl border ${subSurface}`}>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Outbound / Inbound' : 'خروجی / ورودی'}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    <span className="text-violet-500">
                      {detail.outboundCalls.toLocaleString()}
                    </span>
                    <span className={`mx-1 ${mutedCls}`}>/</span>
                    <span className="text-emerald-500">
                      {detail.inboundCalls.toLocaleString()}
                    </span>
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {isEn ? 'Org → Ext / Ext → Org' : 'تماس گرفته / تماس دریافتی'}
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
                    {isEn ? 'Total Talk Time' : 'مجموع زمان مکالمه'}
                  </div>
                  <div className="text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 truncate">
                    {formatDuration(detail.totalDurationSec, isEn)}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                    {isEn ? 'Avg:' : 'میانگین:'} {formatDuration(detail.avgDurationSec, isEn)}
                  </div>
                </div>
              </div>

              {/* First/Last Contact Meta Strip */}
              {(detail.firstCallAt || detail.lastCallAt) && (
                <div
                  className={`px-3.5 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${subSurface}`}
                >
                  <div>
                    <span className={mutedCls}>{isEn ? 'First Contact: ' : 'اولین تماس: '}</span>
                    <span className="font-mono font-semibold">
                      {formatDateTime(
                        detail.firstCallAt,
                        isEn,
                        detail.serverTimeZone,
                        detail.serverUtcOffsetMinutes
                      )}
                    </span>
                  </div>
                  <div>
                    <span className={mutedCls}>{isEn ? 'Latest Contact: ' : 'آخرین تماس: '}</span>
                    <span className="font-mono font-semibold">
                      {formatDateTime(
                        detail.lastCallAt,
                        isEn,
                        detail.serverTimeZone,
                        detail.serverUtcOffsetMinutes
                      )}
                    </span>
                  </div>
                </div>
              )}

              {/* Active View: Personnel Table or Full Call History */}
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
                              onClick={() => toggleUserSort('displayName')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'User & Extensions' : 'نام کاربر و داخلی‌ها'}
                              {renderSortIcon(userSortCol === 'displayName', userSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleUserSort('department')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Department' : 'واحد سازمانی'}
                              {renderSortIcon(userSortCol === 'department', userSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleUserSort('totalCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Total Calls' : 'کل تماس‌ها'}
                              {renderSortIcon(userSortCol === 'totalCalls', userSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleUserSort('outboundCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Outbound' : 'خروجی'}
                              {renderSortIcon(userSortCol === 'outboundCalls', userSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleUserSort('inboundCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Inbound' : 'ورودی'}
                              {renderSortIcon(userSortCol === 'inboundCalls', userSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleUserSort('missedCalls')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Ans / Miss' : 'پاسخ / بی‌پاسخ'}
                              {renderSortIcon(userSortCol === 'missedCalls', userSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleUserSort('totalDurationSec')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Total Duration' : 'مدت کل'}
                              {renderSortIcon(userSortCol === 'totalDurationSec', userSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleUserSort('avgDurationSec')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Avg (Min–Max)' : 'میانگین (بازه)'}
                              {renderSortIcon(userSortCol === 'avgDurationSec', userSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleUserSort('lastCallAt')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Last Call' : 'آخرین تماس'}
                              {renderSortIcon(userSortCol === 'lastCallAt', userSortAsc)}
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={10} className={`py-10 text-center ${mutedCls}`}>
                              {isEn
                                ? 'No organization personnel found for this external number.'
                                : 'هیچ کاربری در سازمان با این شماره خارجی یافت نشد.'}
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
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums text-violet-500 font-semibold">
                                {u.outboundCalls.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums text-emerald-500 font-semibold">
                                {u.inboundCalls.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                                <span className="text-emerald-500">
                                  {u.answeredCalls.toLocaleString()}
                                </span>
                                <span className={`mx-1 ${mutedCls}`}>/</span>
                                <span
                                  className={
                                    u.missedCalls > 0 ? 'text-rose-500 font-semibold' : mutedCls
                                  }
                                >
                                  {u.missedCalls.toLocaleString()}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap font-semibold">
                                {formatDuration(u.totalDurationSec, isEn)}
                              </td>
                              <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                                <div>{formatDuration(u.avgDurationSec, isEn)}</div>
                                <div className={`text-[10px] ${mutedCls}`}>
                                  {formatDuration(u.minDurationSec, isEn)} –{' '}
                                  {formatDuration(u.maxDurationSec, isEn)}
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
                              {renderSortIcon(callSortCol === 'startedAtMs', callSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('direction')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Direction' : 'جهت تماس'}
                              {renderSortIcon(callSortCol === 'direction', callSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('internalUser')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Org User / Extension' : 'کاربر سازمانی و داخلی'}
                              {renderSortIcon(callSortCol === 'internalUser', callSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('ownerDepartment')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Department' : 'واحد سازمانی'}
                              {renderSortIcon(callSortCol === 'ownerDepartment', callSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('durationSec')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Duration' : 'مدت مکالمه'}
                              {renderSortIcon(callSortCol === 'durationSec', callSortAsc)}
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-end font-semibold">
                            <button
                              type="button"
                              onClick={() => toggleCallSort('status')}
                              className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                            >
                              {isEn ? 'Status' : 'وضعیت'}
                              {renderSortIcon(callSortCol === 'status', callSortAsc)}
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCalls.length === 0 ? (
                          <tr>
                            <td colSpan={6} className={`py-10 text-center ${mutedCls}`}>
                              {isEn ? 'No calls match the filter.' : 'مکالمه‌ای با این فیلتر یافت نشد.'}
                            </td>
                          </tr>
                        ) : (
                          filteredCalls.slice(0, 500).map((c) => {
                            const internal = getInternalPartyFromCall(c);
                            return (
                              <tr
                                key={c.id}
                                className={`border-b last:border-b-0 ${rowBorderCls} ${
                                  isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/50'
                                }`}
                              >
                                <td className={`py-2 px-3 whitespace-nowrap font-mono ${mutedCls}`}>
                                  {formatDateTime(
                                    c.startedAtMs || c.startedAt,
                                    isEn,
                                    detail?.serverTimeZone,
                                    detail?.serverUtcOffsetMinutes
                                  )}
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1.5 font-medium">
                                    {c.direction === 'outbound' ? (
                                      <>
                                        <PhoneOutgoing className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                                        <span>
                                          {isEn ? 'Outbound (Org → Ext)' : 'خروجی (سازمان به بیرون)'}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <PhoneIncoming className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                        <span>
                                          {isEn ? 'Inbound (Ext → Org)' : 'ورودی (بیرون به سازمان)'}
                                        </span>
                                      </>
                                    )}
                                  </span>
                                </td>
                                <td className="py-2 px-3">
                                  {internal.userKey ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectUser(internal.userKey)}
                                      className="font-semibold text-sky-500 hover:underline cursor-pointer"
                                    >
                                      {internal.name}
                                    </button>
                                  ) : (
                                    <span className="font-semibold">{internal.name}</span>
                                  )}
                                  {internal.number && (
                                    <span
                                      className={`text-[11px] font-mono ms-1.5 ${mutedCls}`}
                                      dir="ltr"
                                    >
                                      ({internal.number})
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3">{internal.department}</td>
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
                            );
                          })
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
