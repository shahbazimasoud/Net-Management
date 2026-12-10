import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  ListFilter,
  Maximize2,
  Minimize2,
  Minus,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { SdpDeptInvolvementTicketCompact } from '../types';
import { useModalDock } from '../context/ModalDockContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';

export interface SdpRelatedTicketsModalDescriptor {
  id: string;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  tickets: SdpDeptInvolvementTicketCompact[];
}

interface ManageEngineSdpRelatedTicketsModalProps {
  descriptor: SdpRelatedTicketsModalDescriptor | null;
  isLightMode: boolean;
  isEn: boolean;
  tagColors: Record<string, string>;
  onClose: () => void;
  onOpenTicketById: (ticketId: string) => void;
}

const UNSPECIFIED_DEPT_TOKEN = '__unspecified_department__';

function escapeCsvCellSafe(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export const ManageEngineSdpRelatedTicketsModal: React.FC<
  ManageEngineSdpRelatedTicketsModalProps
> = ({ descriptor, isLightMode, isEn, tagColors, onClose, onOpenTicketById }) => {
  const { dockModal, undockModal } = useModalDock();
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'resolved' | 'open'>('all');

  const modalDockId = descriptor ? `sdp_related_tickets_${descriptor.id}` : 'sdp_related_tickets';

  // Reset local search/filters when descriptor switches
  useEffect(() => {
    setIsMinimized(false);
    setSearch('');
    setStatusFilter('all');
  }, [descriptor?.id]);

  // Ensure dock tab is cleaned up when closed or unmounted
  useEffect(() => {
    return () => {
      undockModal(modalDockId);
    };
  }, [modalDockId, undockModal]);

  const fmt = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'fa-IR');

  const formatDeptLabel = (dept: string, isUnspecified?: boolean) => {
    if (isUnspecified || dept === UNSPECIFIED_DEPT_TOKEN) {
      return isEn ? 'Unspecified Department' : 'دپارتمان ثبت‌نشده';
    }
    return dept;
  };

  const filteredTickets = useMemo(() => {
    if (!descriptor) return [];
    const q = search.trim().toLowerCase();
    return descriptor.tickets.filter((tk) => {
      if (statusFilter === 'resolved' && !tk.isClosed) return false;
      if (statusFilter === 'open' && tk.isClosed) return false;
      if (!q) return true;
      const haystack = [
        tk.displayId,
        tk.id,
        tk.subject,
        tk.requesterName,
        tk.requesterEmail,
        tk.technicianName,
        formatDeptLabel(tk.department, tk.isUnspecifiedDept),
        tk.category,
        ...tk.tags,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [descriptor, search, statusFilter, isEn]);

  const counts = useMemo(() => {
    const list = descriptor?.tickets || [];
    let resolved = 0;
    let open = 0;
    for (const tk of list) {
      if (tk.isClosed) resolved++;
      else open++;
    }
    return { total: list.length, resolved, open };
  }, [descriptor]);

  if (!descriptor || isMinimized) return null;

  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900 border-slate-700 text-slate-100';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/70 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 focus:border-teal-500 outline-none'
    : 'bg-slate-950 border border-slate-700 text-slate-100 focus:border-teal-500 outline-none';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const handleMinimize = () => {
    setIsMinimized(true);
    dockModal({
      id: modalDockId,
      labelEn: descriptor.titleEn,
      labelFa: descriptor.titleFa,
      badge: String(descriptor.tickets.length),
      category: 'tools',
      keepCurrentTab: true,
      onRestore: () => {
        setIsMinimized(false);
      },
      onClose: () => {
        setIsMinimized(false);
        onClose();
      },
    });
  };

  const handleClose = () => {
    undockModal(modalDockId);
    onClose();
  };

  const handleExportCsv = () => {
    const header = [
      'Ticket ID',
      isEn ? 'Subject' : 'عنوان تیکت',
      isEn ? 'Status' : 'وضعیت',
      isEn ? 'Requester' : 'کاربر درخواست‌کننده',
      isEn ? 'Department' : 'دپارتمان',
      isEn ? 'Technician' : 'کارشناس',
      isEn ? 'Category' : 'دسته‌بندی',
      isEn ? 'Access Follow-Up Tags' : 'تگ‌های پیگیری دسترسی',
    ]
      .map(escapeCsvCellSafe)
      .join(',');

    const rows = filteredTickets.map((tk) =>
      [
        `#${tk.displayId}`,
        tk.subject,
        tk.isClosed ? (isEn ? 'Resolved' : 'حل‌شده') : isEn ? 'Open' : 'باز',
        tk.requesterName,
        formatDeptLabel(tk.department, tk.isUnspecifiedDept),
        tk.isUnassigned ? (isEn ? 'Unassigned' : 'بدون کارشناس') : tk.technicianName,
        tk.category || '-',
        tk.tags.join(' | ') || '-',
      ]
        .map(escapeCsvCellSafe)
        .join(',')
    );

    const blob = new Blob([`\uFEFF${[header, ...rows].join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sdp-related-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return createPortal(
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="fixed top-0 left-0 right-0 bottom-8 z-[9998] flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        className={`border shadow-2xl flex flex-col overflow-hidden transition-all ${surfaceBg} ${
          isMaximized
            ? 'w-full h-full rounded-none'
            : 'w-full max-w-6xl max-h-full rounded-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header with Triad Controls (Minimize, Maximize/Restore, Close) */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/80'
          }`}
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <ListFilter className="w-5 h-5 text-teal-500 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-sm sm:text-base font-bold truncate ${textPrimary}`}>
                  {isEn ? descriptor.titleEn : descriptor.titleFa}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-500 font-mono text-xs font-bold tabular-nums">
                  {fmt(filteredTickets.length)} / {fmt(descriptor.tickets.length)}
                </span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Complete Related Tickets Inspector' : 'نمایشگر کامل تیکت‌های مرتبط'}
                  infoWhatEn="Displays every matching ServiceDesk Plus ticket behind the selected technician, requester, department, or Access Follow-Up tag row."
                  infoWhatFa="تمامی تیکت‌های واقعی مربوط به ردیف انتخاب‌شده (نیرو، کاربر، دپارتمان یا تگ پیگیری دسترسی) را به صورت کامل نمایش می‌دهد."
                  infoWhyEn="Allows auditing exact ticket lists beyond short preview IDs, searching/filtering by status, exporting CSV, and opening any ticket drawer directly."
                  infoWhyFa="امکان بررسی کامل همه تیکت‌ها فراتر از چند کد نمونه، جستجو، فیلتر وضعیت، خروجی اکسل و باز کردن مستقیم جزئیات هر تیکت را فراهم می‌کند."
                  infoExampleEn="Click any #ID or row to open its full ManageEngine ServiceDesk Plus ticket drawer."
                  infoExampleFa="با کلیک روی هر شماره تیکت (#ID)، کشوی کامل جزئیات و مکاتبات همان تیکت باز می‌شود."
                />
              </div>
              <p className={`text-[11px] truncate ${textMuted}`}>
                {isEn ? descriptor.subtitleEn : descriptor.subtitleFa}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleMinimize}
              title={isEn ? 'Minimize to Dock' : 'مینیمایز در نوار پایین'}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsMaximized((prev) => !prev)}
              title={
                isMaximized
                  ? isEn
                    ? 'Exit Fullscreen'
                    : 'خروج از تمام‌صفحه'
                  : isEn
                  ? 'Fullscreen'
                  : 'تمام‌صفحه'
              }
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {isMaximized ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={handleClose}
              title={isEn ? 'Close' : 'بستن'}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600'
                  : 'border-slate-700 text-slate-300 hover:bg-rose-950/60 hover:text-rose-400'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter & Export Toolbar */}
        <div
          className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${subSurfaceBg}`}
        >
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-3 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search #ID, subject, requester, department, or tag...'
                    : 'جستجو با شماره تیکت، عنوان، کاربر، دپارتمان یا تگ...'
                }
                className={`w-full ps-9 pe-3 py-1.5 rounded-lg text-xs ${inputCls}`}
              />
            </div>

            <div
              className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                  statusFilter === 'all' ? 'bg-teal-600 text-white' : textMuted
                }`}
              >
                {isEn ? `All (${counts.total})` : `همه (${fmt(counts.total)})`}
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('resolved')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                  statusFilter === 'resolved' ? 'bg-emerald-600 text-white' : textMuted
                }`}
              >
                {isEn ? `Resolved (${counts.resolved})` : `حل‌شده (${fmt(counts.resolved)})`}
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('open')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                  statusFilter === 'open' ? 'bg-amber-600 text-white' : textMuted
                }`}
              >
                {isEn ? `Open (${counts.open})` : `باز (${fmt(counts.open)})`}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredTickets.length === 0}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
              isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Download className="w-3.5 h-3.5 text-teal-500" />
            <span>{isEn ? 'Export CSV' : 'خروجی CSV'}</span>
          </button>
        </div>

        {/* Full Tickets List Table */}
        <div className="flex-1 overflow-auto">
          {filteredTickets.length === 0 ? (
            <div className={`p-12 text-center text-xs ${textMuted}`}>
              {isEn
                ? 'No matching tickets found.'
                : 'تیکتی مطابق جستجو یا فیلتر وضعیت یافت نشد.'}
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr
                  className={`border-b text-[11px] font-semibold uppercase sticky top-0 z-10 ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-500'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <th className="py-2.5 px-3 text-start font-mono">#ID</th>
                  <th className="py-2.5 px-3 text-start">{isEn ? 'Subject' : 'موضوع تیکت'}</th>
                  <th className="py-2.5 px-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                  <th className="py-2.5 px-3 text-start">{isEn ? 'Requester' : 'درخواست‌کننده'}</th>
                  <th className="py-2.5 px-3 text-start">{isEn ? 'Department' : 'دپارتمان'}</th>
                  <th className="py-2.5 px-3 text-start">{isEn ? 'Technician' : 'نیروی فنی'}</th>
                  <th className="py-2.5 px-3 text-start">
                    {isEn ? 'Access Tags / Category' : 'تگ پیگیری دسترسی / دسته'}
                  </th>
                  <th className="py-2.5 px-3 text-end">{isEn ? 'Open' : 'باز کردن'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                {filteredTickets.map((tk) => (
                  <tr
                    key={`${tk.id}-${tk.displayId}`}
                    onClick={() => onOpenTicketById(tk.id || tk.displayId)}
                    className={`transition cursor-pointer ${
                      isLightMode ? 'hover:bg-teal-50/50' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-teal-500 whitespace-nowrap">
                      #{tk.displayId}
                    </td>
                    <td className="py-2.5 px-3 max-w-[320px]">
                      <div className={`font-semibold truncate ${textPrimary}`} title={tk.subject}>
                        {tk.subject || `#${tk.displayId}`}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {tk.isClosed ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[11px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{isEn ? 'Resolved' : 'حل‌شده'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[11px] font-semibold">
                          <Clock className="w-3 h-3" />
                          <span>{isEn ? 'Open' : 'باز'}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className={`font-medium ${textPrimary}`}>{tk.requesterName}</div>
                      {tk.requesterEmail && (
                        <div className={`text-[10px] ${textMuted}`}>{tk.requesterEmail}</div>
                      )}
                    </td>
                    <td className={`py-2.5 px-3 text-[11px] ${textMuted}`}>
                      {formatDeptLabel(tk.department, tk.isUnspecifiedDept)}
                    </td>
                    <td className={`py-2.5 px-3 text-[11px] ${textPrimary}`}>
                      {tk.isUnassigned ? (
                        <span className={textMuted}>{isEn ? 'Unassigned' : 'بدون کارشناس'}</span>
                      ) : (
                        tk.technicianName
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {tk.tags.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {tk.tags.map((tg) => (
                            <span
                              key={tg}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                                isLightMode
                                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                                  : 'bg-sky-950/50 border-sky-500/30 text-sky-300'
                              }`}
                            >
                              <Tag
                                className="w-2.5 h-2.5 shrink-0"
                                style={{ color: tagColors[tg.toLowerCase()] || '#0ea5e9' }}
                              />
                              <span>{tg}</span>
                            </span>
                          ))}
                        </div>
                      ) : tk.category ? (
                        <span className={`text-[11px] ${textMuted}`}>{tk.category}</span>
                      ) : (
                        <span className={textMuted}>—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-end">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenTicketById(tk.id || tk.displayId);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-500 hover:underline cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{isEn ? 'Details' : 'جزئیات'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
