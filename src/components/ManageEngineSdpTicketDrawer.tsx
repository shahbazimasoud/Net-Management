import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Send,
  ShieldCheck,
  StickyNote,
  Tag,
  Timer,
  UserCheck,
  X,
} from 'lucide-react';
import {
  fetchManageEngineSdpTicketDetail,
  replyManageEngineSdpTicket,
  updateManageEngineSdpTicket,
} from '../services/api';
import {
  SdpOverviewPayload,
  SdpTicketDetailPayload,
  SdpTicketItem,
} from '../types';
import {
  buildSdpTicketWebUrl,
  formatSdpDateTime,
  formatSdpHistoryOperation,
  getApprovalVisualMeta,
  getStatusBadgeClasses,
} from '../utils/manageEngineSdpShared';
import { formatReportDuration } from '../utils/manageEngineSdpReportExport';

export interface ManageEngineSdpTicketDrawerProps {
  ticket: SdpTicketItem | null;
  activeConnectorId: string;
  connectorBaseUrl?: string;
  overview: SdpOverviewPayload | null;
  effectiveCanManage: boolean;
  isLightMode: boolean;
  isEn: boolean;
  onClose: () => void;
  onTicketUpdated?: (updatedTicket: SdpTicketItem) => void;
  onRefreshOverview?: () => void | Promise<void>;
  onNavigateToHelpdeskUsers?: () => void;
  onInvestigateAdUser?: (username: string) => void;
}

export const ManageEngineSdpTicketDrawer: React.FC<ManageEngineSdpTicketDrawerProps> = ({
  ticket,
  activeConnectorId,
  connectorBaseUrl,
  overview,
  effectiveCanManage,
  isLightMode,
  isEn,
  onClose,
  onTicketUpdated,
  onRefreshOverview,
  onNavigateToHelpdeskUsers,
  onInvestigateAdUser,
}) => {
  const [selectedTicketSummary, setSelectedTicketSummary] = useState<SdpTicketItem | null>(ticket);
  const [ticketDetail, setTicketDetail] = useState<SdpTicketDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'details' | 'approvals' | 'history'>('details');
  const [isDrawerMaximized, setIsDrawerMaximized] = useState(false);

  // Triage edit fields
  const [editStatusName, setEditStatusName] = useState('');
  const [editTechId, setEditTechId] = useState('');
  const [editPriorityName, setEditPriorityName] = useState('');
  const [updatingTicket, setUpdatingTicket] = useState(false);

  // Reply / Note Composer
  const [replyMode, setReplyMode] = useState<'reply' | 'note'>('reply');
  const [replyContent, setReplyContent] = useState('');
  const [showNoteToRequester, setShowNoteToRequester] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [drawerFeedback, setDrawerFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const reqSeqRef = useRef(0);
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;
  const onTicketUpdatedRef = useRef(onTicketUpdated);
  onTicketUpdatedRef.current = onTicketUpdated;

  useEffect(() => {
    setSelectedTicketSummary(ticket);
    if (!ticket) {
      setTicketDetail(null);
      setDetailError(null);
      setDrawerFeedback(null);
      return;
    }

    setTicketDetail(null);
    setDetailError(null);
    setDrawerFeedback(null);
    setDrawerTab('details');
    setReplyContent('');
    setEditStatusName(ticket.status.name);
    setEditTechId(ticket.technician.isUnassigned ? '__unassigned__' : ticket.technician.id);
    setEditPriorityName(ticket.priority.name === '-' ? '' : ticket.priority.name);

    if (!activeConnectorId) return;
    const seq = ++reqSeqRef.current;
    setDetailLoading(true);
    fetchManageEngineSdpTicketDetail(ticket.id, activeConnectorId)
      .then((res) => {
        if (seq !== reqSeqRef.current) return;
        setTicketDetail(res.detail);
        setSelectedTicketSummary(res.detail.ticket);
        onTicketUpdatedRef.current?.(res.detail.ticket);
        setEditStatusName(res.detail.ticket.status.name);
        setEditTechId(
          res.detail.ticket.technician.isUnassigned
            ? '__unassigned__'
            : res.detail.ticket.technician.id
        );
        setEditPriorityName(
          res.detail.ticket.priority.name === '-' ? '' : res.detail.ticket.priority.name
        );
      })
      .catch((err: any) => {
        if (seq !== reqSeqRef.current) return;
        setDetailError(
          isEnRef.current
            ? err?.message || 'Failed to load full ticket conversations & notes.'
            : err?.errorFa || err?.message || 'خطا در دریافت جزئیات و مکاتبات تیکت.'
        );
      })
      .finally(() => {
        if (seq === reqSeqRef.current) {
          setDetailLoading(false);
        }
      });
  }, [ticket, activeConnectorId]);

  if (!selectedTicketSummary || typeof document === 'undefined') {
    return null;
  }

  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 focus:border-teal-500 outline-none'
    : 'bg-slate-950 border border-slate-700 text-slate-100 focus:border-teal-500 outline-none';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const activeApprovalState =
    ticketDetail?.approvalSummary?.state ?? selectedTicketSummary.approvalStatus?.state;
  const activeApprovalLabel =
    ticketDetail?.approvalSummary?.statusName ?? selectedTicketSummary.approvalStatus?.label;
  const approvalMeta = getApprovalVisualMeta(
    activeApprovalState,
    activeApprovalLabel,
    isLightMode,
    isEn
  );
  const activeTicket = ticketDetail?.ticket ?? selectedTicketSummary;
  const ticketWebUrl = buildSdpTicketWebUrl(
    connectorBaseUrl || overview?.connector?.baseUrl,
    activeTicket.id,
    activeTicket.displayId
  );

  const handleSaveTicketChanges = async () => {
    if (!selectedTicketSummary || !activeConnectorId || !effectiveCanManage) return;
    setUpdatingTicket(true);
    setDrawerFeedback(null);
    try {
      const selectedTechOpt = overview?.facets.technicians.find(
        (t) => t.id === editTechId || t.name === editTechId
      );
      const isUnassign = !editTechId || editTechId === '__unassigned__';
      const res = await updateManageEngineSdpTicket(selectedTicketSummary.id, {
        connectorId: activeConnectorId,
        statusName: editStatusName || undefined,
        unassign: isUnassign,
        technicianId: !isUnassign && selectedTechOpt?.id ? selectedTechOpt.id : undefined,
        technicianName: !isUnassign ? selectedTechOpt?.name || editTechId : undefined,
        priorityName: editPriorityName || undefined,
      });

      setSelectedTicketSummary(res.ticket);
      setTicketDetail((prev) => (prev ? { ...prev, ticket: res.ticket } : prev));
      onTicketUpdated?.(res.ticket);
      setDrawerFeedback({
        ok: true,
        text: isEn
          ? 'Ticket updated in ServiceDesk Plus.'
          : 'تغییرات تیکت در ServiceDesk Plus ذخیره شد.',
      });
      if (onRefreshOverview) {
        await onRefreshOverview();
      }
    } catch (err: any) {
      setDrawerFeedback({
        ok: false,
        text: isEn
          ? err?.message || 'Failed to update ticket.'
          : err?.errorFa || err?.message || 'خطا در بروزرسانی تیکت.',
      });
    } finally {
      setUpdatingTicket(false);
    }
  };

  const handlePostReplyOrNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketSummary || !activeConnectorId || !effectiveCanManage) return;
    const text = replyContent.trim();
    if (!text) return;
    setSendingReply(true);
    setDrawerFeedback(null);
    try {
      const targetEmail =
        ticketDetail?.ticket.requester.email || selectedTicketSummary.requester.email;
      await replyManageEngineSdpTicket(selectedTicketSummary.id, {
        connectorId: activeConnectorId,
        mode: replyMode,
        content: text,
        toEmails: replyMode === 'reply' && targetEmail ? [targetEmail] : undefined,
        showToRequester: replyMode === 'note' ? showNoteToRequester : undefined,
      });
      setReplyContent('');
      setDrawerFeedback({
        ok: true,
        text:
          replyMode === 'note'
            ? isEn
              ? 'Note added to ticket.'
              : 'یادداشت با موفقیت روی تیکت ثبت شد.'
            : isEn
            ? 'Reply sent to requester.'
            : 'پاسخ با موفقیت برای درخواست‌کننده ارسال شد.',
      });
      const refreshedDetail = await fetchManageEngineSdpTicketDetail(
        selectedTicketSummary.id,
        activeConnectorId
      );
      setTicketDetail(refreshedDetail.detail);
      setSelectedTicketSummary(refreshedDetail.detail.ticket);
      onTicketUpdated?.(refreshedDetail.detail.ticket);
      if (onRefreshOverview) {
        void onRefreshOverview();
      }
    } catch (err: any) {
      setDrawerFeedback({
        ok: false,
        text: isEn
          ? err?.message || 'Failed to send response.'
          : err?.errorFa || err?.message || 'خطا در ارسال پاسخ یا یادداشت.',
      });
    } finally {
      setSendingReply(false);
    }
  };

  return createPortal(
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="fixed top-0 left-0 right-0 bottom-8 z-[9999] flex justify-end bg-slate-950/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          isDrawerMaximized ? 'max-w-full' : 'max-w-2xl'
        } h-full border-s shadow-2xl flex flex-col overflow-hidden transition-all duration-150 ${
          isLightMode
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-900 border-slate-800 text-slate-100'
        }`}
      >
        {/* Solid Sticky Drawer Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-start justify-between gap-3 shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              {ticketWebUrl ? (
                <a
                  href={ticketWebUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={
                    isEn
                      ? `Open ticket #${activeTicket.displayId} in ManageEngine ServiceDesk Plus (new tab)`
                      : `باز کردن تیکت #${activeTicket.displayId} در ManageEngine ServiceDesk Plus (تب جدید)`
                  }
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border font-mono text-xs font-bold transition hover:underline ${
                    isLightMode
                      ? 'text-teal-700 bg-teal-50/80 border-teal-200 hover:bg-teal-100 hover:border-teal-300'
                      : 'text-teal-400 bg-teal-500/10 border-teal-500/30 hover:bg-teal-500/20 hover:border-teal-400/50'
                  }`}
                >
                  <span>#{activeTicket.displayId}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ) : (
                <span className="font-mono text-xs font-bold text-teal-500">
                  #{activeTicket.displayId}
                </span>
              )}
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${getStatusBadgeClasses(
                  activeTicket.status.bucket,
                  isLightMode
                )}`}
              >
                {activeTicket.status.name}
              </span>
              {activeTicket.isOverdue && !activeTicket.status.isClosed && (
                <span className="text-[11px] font-semibold text-rose-500">
                  {isEn ? 'SLA Overdue' : 'تاخیر SLA'}
                </span>
              )}
              <button
                type="button"
                onClick={() => setDrawerTab('approvals')}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer transition hover:opacity-90 ${approvalMeta.pillCls}`}
                title={isEn ? 'View Approvals tab' : 'مشاهده تب تاییدیه‌ها'}
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  {approvalMeta.shouldBlink && (
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${approvalMeta.pingColor}`}
                    />
                  )}
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${approvalMeta.dotColor}`} />
                </span>
                <span>{approvalMeta.label}</span>
              </button>
            </div>
            <h3 className={`text-base font-bold leading-snug ${textPrimary}`}>
              {activeTicket.subject}
            </h3>
            <div className={`text-xs flex flex-wrap items-center gap-x-2 ${textMuted}`}>
              <span>
                {isEn ? 'Requester:' : 'درخواست‌کننده:'}{' '}
                <strong className={textPrimary}>{activeTicket.requester.name}</strong>
                {activeTicket.requester.email ? ` (${activeTicket.requester.email})` : ''}
              </span>
              {activeTicket.group.name !== '-' && <span>· {activeTicket.group.name}</span>}
            </div>
            {activeTicket.tags && activeTicket.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Tag className="w-3 h-3 text-sky-500 shrink-0" />
                {activeTicket.tags.map((tg) => (
                  <span
                    key={tg.id || tg.name}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                      isLightMode
                        ? 'bg-sky-50 border-sky-200 text-sky-800'
                        : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                    }`}
                  >
                    {tg.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsDrawerMaximized((prev) => !prev)}
              title={
                isDrawerMaximized
                  ? isEn
                    ? 'Restore Drawer Size'
                    : 'حالت عادی'
                  : isEn
                  ? 'Expand Full Width'
                  : 'بزرگ‌نمایی تمام‌عرض'
              }
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'border-slate-200 text-slate-500 hover:bg-slate-100'
                  : 'border-slate-700 text-slate-400 hover:bg-slate-800'
              }`}
            >
              {isDrawerMaximized ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              title={isEn ? 'Close' : 'بستن'}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'border-slate-200 text-slate-500 hover:bg-slate-100'
                  : 'border-slate-700 text-slate-400 hover:bg-slate-800'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer Sub-Navigation Tabs */}
        <div
          className={`px-5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0 ${
            isLightMode ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-950/70 border-slate-800'
          }`}
        >
          <button
            type="button"
            onClick={() => setDrawerTab('details')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
              drawerTab === 'details'
                ? 'border-teal-500 text-teal-500'
                : isLightMode
                ? 'border-transparent text-slate-500 hover:text-slate-800'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{isEn ? 'Details & Conversations' : 'جزئیات و مکاتبات'}</span>
            {ticketDetail && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                  isLightMode ? 'bg-slate-200/80 text-slate-700' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {ticketDetail.conversations.length + ticketDetail.notes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab('approvals')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
              drawerTab === 'approvals'
                ? 'border-teal-500 text-teal-500'
                : isLightMode
                ? 'border-transparent text-slate-500 hover:text-slate-800'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isEn ? 'Approvals' : 'تاییدیه‌ها'}</span>
            <span className="relative flex h-2 w-2 shrink-0">
              {approvalMeta.shouldBlink && (
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${approvalMeta.pingColor}`}
                />
              )}
              <span className={`relative inline-flex rounded-full h-2 w-2 ${approvalMeta.dotColor}`} />
            </span>
            {ticketDetail && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                  isLightMode ? 'bg-slate-200/80 text-slate-700' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {ticketDetail.approvals.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab('history')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
              drawerTab === 'history'
                ? 'border-teal-500 text-teal-500'
                : isLightMode
                ? 'border-transparent text-slate-500 hover:text-slate-800'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{isEn ? 'History' : 'تاریخچه تغییرات'}</span>
            {ticketDetail && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                  isLightMode ? 'bg-slate-200/80 text-slate-700' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {ticketDetail.history.length}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Tab Body */}
        <div className="p-5 space-y-5 flex-1 overflow-y-auto custom-scrollbar">
          {drawerTab === 'details' && (
            <>
              {/* Key Timestamps, Approval Status Card & Cross-Navigation */}
              <div className={`grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border p-3.5 ${subSurfaceBg}`}>
                <div>
                  <div className={`text-[11px] ${textMuted}`}>{isEn ? 'Created' : 'تاریخ ایجاد'}</div>
                  <div className={`text-xs font-mono tabular-nums font-semibold mt-0.5 ${textPrimary}`}>
                    {formatSdpDateTime(activeTicket.createdAt, activeTicket.createdDisplay, isEn)}
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${textMuted}`}>
                    {isEn ? 'Last Response' : 'آخرین پاسخ'}
                  </div>
                  <div className={`text-xs font-mono tabular-nums font-semibold mt-0.5 ${textPrimary}`}>
                    {activeTicket.lastResponseAt || activeTicket.lastResponseDisplay ? (
                      formatSdpDateTime(
                        activeTicket.lastResponseAt,
                        activeTicket.lastResponseDisplay,
                        isEn
                      )
                    ) : activeTicket.hasConversation || activeTicket.hasNotes ? (
                      <span className="text-teal-500 font-sans">
                        {isEn ? 'Has conversation' : 'دارای مکاتبه'}
                      </span>
                    ) : (
                      <span className="text-amber-500 font-sans">
                        {isEn ? 'No response yet' : 'بدون پاسخ'}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${textMuted}`}>
                    {isEn ? 'Approval Status' : 'وضعیت تایید'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('approvals')}
                    className={`mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer transition hover:opacity-90 ${approvalMeta.pillCls}`}
                  >
                    <span className="relative flex h-2 w-2 shrink-0">
                      {approvalMeta.shouldBlink && (
                        <span
                          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${approvalMeta.pingColor}`}
                        />
                      )}
                      <span className={`relative inline-flex rounded-full h-2 w-2 ${approvalMeta.dotColor}`} />
                    </span>
                    <span className="truncate max-w-[140px]">{approvalMeta.label}</span>
                  </button>
                </div>
                <div className="flex items-center justify-end gap-2">
                  {onInvestigateAdUser && activeTicket.requester.name !== '-' && (
                    <button
                      type="button"
                      onClick={() => {
                        const candidate =
                          activeTicket.requester.email?.split('@')[0] || activeTicket.requester.name;
                        onClose();
                        onInvestigateAdUser(candidate);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-700 hover:border-teal-500'
                          : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-teal-500'
                      }`}
                    >
                      <ExternalLink className="w-3 h-3 text-teal-500" />
                      <span>{isEn ? 'Check Requester AD' : 'بررسی کاربر در AD'}</span>
                    </button>
                  )}
                  {onNavigateToHelpdeskUsers && !onInvestigateAdUser && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateToHelpdeskUsers();
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-700 hover:border-teal-500'
                          : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-teal-500'
                      }`}
                    >
                      <ExternalLink className="w-3 h-3 text-teal-500" />
                      <span>{isEn ? 'AD Support' : 'پشتیبانی کاربران AD'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Feedback Banner */}
              {drawerFeedback && (
                <div
                  className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                    drawerFeedback.ok
                      ? isLightMode
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : isLightMode
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  }`}
                >
                  {drawerFeedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                  <span>{drawerFeedback.text}</span>
                </div>
              )}

              {/* Quick Triage Assignment / Status / Priority Bar */}
              {effectiveCanManage && overview && (
                <div className={`rounded-xl border p-3.5 space-y-3 ${subSurfaceBg}`}>
                  <div className={`text-xs font-semibold ${textPrimary}`}>
                    {isEn ? 'Quick Ticket Update' : 'بروزرسانی سریع وضعیت و کارشناس'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className={`block text-[11px] mb-1 ${textMuted}`}>
                        {isEn ? 'Status' : 'وضعیت'}
                      </label>
                      <select
                        value={editStatusName}
                        onChange={(e) => setEditStatusName(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                      >
                        {overview.facets.statuses.map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={`block text-[11px] mb-1 ${textMuted}`}>
                        {isEn ? 'Technician' : 'کارشناس'}
                      </label>
                      <select
                        value={editTechId}
                        onChange={(e) => setEditTechId(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                      >
                        <option value="__unassigned__">
                          {isEn ? 'Unassigned' : 'بدون کارشناس'}
                        </option>
                        {overview.facets.technicians.map((t) => (
                          <option key={t.id || t.name} value={t.id || t.name}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={`block text-[11px] mb-1 ${textMuted}`}>
                        {isEn ? 'Priority' : 'اولویت'}
                      </label>
                      <select
                        value={editPriorityName}
                        onChange={(e) => setEditPriorityName(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                      >
                        <option value="">{isEn ? 'Keep current' : 'بدون تغییر'}</option>
                        {overview.facets.priorities.map((p) => (
                          <option key={p.name} value={p.name}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveTicketChanges()}
                      disabled={updatingTicket}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {updatingTicket ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>{isEn ? 'Apply Changes' : 'اعمال تغییرات در SDP'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Full Ticket Description & Conversations */}
              {detailLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                  <span>
                    {isEn
                      ? 'Loading description, conversations, approvals & history...'
                      : 'در حال دریافت متن، مکاتبات، تاییدیه‌ها و تاریخچه تیکت...'}
                  </span>
                </div>
              ) : detailError ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-400">
                  {detailError}
                </div>
              ) : (
                ticketDetail && (
                  <>
                    {/* Initial Description */}
                    <div className="space-y-1.5">
                      <div className={`text-xs font-semibold ${textPrimary}`}>
                        {isEn ? 'Description' : 'شرح درخواست'}
                      </div>
                      <div
                        className={`rounded-xl border p-3.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${subSurfaceBg}`}
                      >
                        {ticketDetail.description ||
                          (isEn ? 'No description provided.' : 'توضیحاتی ثبت نشده است.')}
                      </div>
                    </div>

                    {/* Resolution */}
                    {ticketDetail.resolution && ticketDetail.resolution.content && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-emerald-500 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Resolution' : 'راه‌حل ثبت‌شده'}</span>
                          {ticketDetail.resolution.submittedBy && (
                            <span className={`font-normal ${textMuted}`}>
                              · {ticketDetail.resolution.submittedBy}
                            </span>
                          )}
                        </div>
                        <div
                          className={`rounded-xl border p-3.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                            isLightMode
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100'
                          }`}
                        >
                          {ticketDetail.resolution.content}
                        </div>
                      </div>
                    )}

                    {/* Worklogs */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                          <Timer className="w-3.5 h-3.5 text-teal-500" />
                          <span>
                            {isEn
                              ? `Worklogs by Technician (${ticketDetail.worklogs.length})`
                              : `ورک‌تایم ثبت‌شده توسط کارشناسان (${ticketDetail.worklogs.length})`}
                          </span>
                        </div>
                        {ticketDetail.totalWorklogTimeMs > 0 && (
                          <span className="text-xs font-mono font-bold text-teal-500">
                            {isEn ? 'Total:' : 'مجموع:'}{' '}
                            {formatReportDuration(ticketDetail.totalWorklogTimeMs, isEn)}
                          </span>
                        )}
                      </div>

                      {ticketDetail.worklogError && (
                        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-500 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{ticketDetail.worklogError}</span>
                        </div>
                      )}

                      {ticketDetail.worklogs.length === 0 ? (
                        <div className={`rounded-xl border p-3.5 text-xs ${subSurfaceBg} ${textMuted}`}>
                          {isEn
                            ? 'No worklog entries recorded for this ticket yet.'
                            : 'هنوز هیچ کارکرد (Worklog) برای این تیکت ثبت نشده است.'}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {ticketDetail.worklogSummaryByTech.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {ticketDetail.worklogSummaryByTech.map((wsum) => (
                                <div
                                  key={`wsum-${wsum.technicianId}-${wsum.technicianName}`}
                                  className={`rounded-lg border px-3 py-1.5 text-xs flex items-center gap-2 ${
                                    isLightMode
                                      ? 'bg-teal-50/70 border-teal-200 text-teal-950'
                                      : 'bg-teal-500/10 border-teal-500/30 text-teal-100'
                                  }`}
                                >
                                  <UserCheck className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                                  <span className="font-semibold">{wsum.technicianName}</span>
                                  <span className="font-mono font-bold text-teal-500">
                                    {formatReportDuration(wsum.totalDurationMs, isEn)}
                                  </span>
                                  <span className={`text-[11px] ${textMuted}`}>
                                    ({wsum.entriesCount} {isEn ? 'logs' : 'ثبت'})
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="space-y-1.5">
                            {ticketDetail.worklogs.map((wl) => (
                              <div
                                key={`wl-${wl.id}`}
                                className={`rounded-xl border p-3 text-xs space-y-1 ${subSurfaceBg}`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <div className="flex items-center gap-2">
                                    <span className={`font-semibold ${textPrimary}`}>
                                      {wl.technicianName}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-500 font-mono font-bold">
                                      {formatReportDuration(wl.durationMs, isEn)}
                                    </span>
                                  </div>
                                  <span className={`font-mono tabular-nums ${textMuted}`}>
                                    {formatSdpDateTime(
                                      wl.startAt || wl.recordedAt,
                                      wl.startDisplay || wl.recordedDisplay,
                                      isEn
                                    )}
                                  </span>
                                </div>
                                {wl.description && (
                                  <div className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${textPrimary}`}>
                                    {wl.description}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Conversations & Internal Notes Timeline */}
                    <div className="space-y-3">
                      <div className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                        <MessageSquare className="w-3.5 h-3.5 text-teal-500" />
                        <span>
                          {isEn
                            ? `Conversations (${ticketDetail.conversations.length}) & Notes (${ticketDetail.notes.length})`
                            : `مکاتبات (${ticketDetail.conversations.length}) و یادداشت‌ها (${ticketDetail.notes.length})`}
                        </span>
                      </div>

                      {ticketDetail.conversations.length === 0 && ticketDetail.notes.length === 0 ? (
                        <div className={`rounded-xl border p-4 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                          {isEn
                            ? 'No replies or internal notes recorded yet.'
                            : 'هنوز هیچ پاسخ یا یادداشتی برای این تیکت ثبت نشده است.'}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {ticketDetail.conversations.map((c) => (
                            <div
                              key={`conv-${c.id}`}
                              className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceBg}`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                      c.isTechnician
                                        ? isLightMode
                                          ? 'bg-teal-100 text-teal-800'
                                          : 'bg-teal-500/20 text-teal-300'
                                        : isLightMode
                                        ? 'bg-slate-200 text-slate-700'
                                        : 'bg-slate-800 text-slate-300'
                                    }`}
                                  >
                                    {c.type === 'notification'
                                      ? isEn
                                        ? 'Notification'
                                        : 'اعلان'
                                      : c.isTechnician
                                      ? isEn
                                        ? 'Technician'
                                        : 'کارشناس'
                                      : isEn
                                      ? 'Reply'
                                      : 'پاسخ'}
                                  </span>
                                  <span className={`font-semibold ${textPrimary}`}>
                                    {c.senderName}
                                    {c.senderEmail ? ` (${c.senderEmail})` : ''}
                                  </span>
                                </div>
                                <span className={`font-mono tabular-nums ${textMuted}`}>
                                  {formatSdpDateTime(c.createdAt, c.createdDisplay, isEn)}
                                </span>
                              </div>

                              {c.toEmails.length > 0 && (
                                <div className={`text-[11px] truncate ${textMuted}`}>
                                  {isEn ? 'To:' : 'به:'} {c.toEmails.join(', ')}
                                </div>
                              )}

                              {c.subject && (
                                <div className={`text-xs font-semibold ${textPrimary}`}>
                                  {c.subject}
                                </div>
                              )}

                              <div className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                                {c.content ? (
                                  c.content
                                ) : (
                                  <span className={`italic ${textMuted}`}>
                                    {isEn
                                      ? '(No plain-text message body returned by ServiceDesk Plus)'
                                      : '(متن پیام در خروجی ServiceDesk Plus ثبت نشده است)'}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}

                          {ticketDetail.notes.map((n) => (
                            <div
                              key={`note-${n.id}`}
                              className={`rounded-xl border p-3.5 space-y-1.5 ${
                                isLightMode
                                  ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                                  : 'bg-amber-500/10 border-amber-500/25 text-amber-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold flex items-center gap-1.5">
                                  <StickyNote className="w-3.5 h-3.5 text-amber-500" />
                                  <span>{n.addedBy}</span>
                                  <span className="opacity-70">
                                    ·{' '}
                                    {n.showToRequester
                                      ? isEn
                                        ? 'Public Note'
                                        : 'یادداشت عمومی'
                                      : isEn
                                      ? 'Internal Note'
                                      : 'یادداشت داخلی'}
                                  </span>
                                </span>
                                <span className="font-mono tabular-nums opacity-75">
                                  {formatSdpDateTime(n.createdAt, n.createdDisplay, isEn)}
                                </span>
                              </div>
                              <div className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                                {n.content ? (
                                  n.content
                                ) : (
                                  <span className={`italic ${textMuted}`}>
                                    {isEn
                                      ? '(No note body returned by ServiceDesk Plus)'
                                      : '(متن یادداشت در خروجی ServiceDesk Plus خالی است)'}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )
              )}

              {/* Reply / Internal Note Composer */}
              {effectiveCanManage && (
                <form
                  onSubmit={handlePostReplyOrNote}
                  className={`rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5">
                      <button
                        type="button"
                        onClick={() => setReplyMode('reply')}
                        className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                          replyMode === 'reply' ? 'bg-teal-600 text-white' : textMuted
                        }`}
                      >
                        {isEn ? 'Reply to Requester' : 'ارسال پاسخ به کاربر'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyMode('note')}
                        className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                          replyMode === 'note' ? 'bg-amber-600 text-white' : textMuted
                        }`}
                      >
                        {isEn ? 'Add Note' : 'ثبت یادداشت'}
                      </button>
                    </div>

                    {replyMode === 'note' && (
                      <label className={`inline-flex items-center gap-1.5 text-[11px] cursor-pointer ${textMuted}`}>
                        <input
                          type="checkbox"
                          checked={showNoteToRequester}
                          onChange={(e) => setShowNoteToRequester(e.target.checked)}
                          className="accent-amber-500"
                        />
                        <span>{isEn ? 'Visible to requester' : 'قابل مشاهده برای درخواست‌کننده'}</span>
                      </label>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={replyContent}
                    onChange={(e) => setReplyContent(e.target.value)}
                    placeholder={
                      replyMode === 'note'
                        ? isEn
                          ? 'Write an internal technician note...'
                          : 'متن یادداشت فنی را بنویسید...'
                        : isEn
                        ? 'Write your reply to the requester...'
                        : 'پاسخ خود به درخواست‌کننده تیکت را بنویسید...'
                    }
                    className={`w-full px-3 py-2 rounded-lg text-xs resize-y ${inputCls}`}
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sendingReply || !replyContent.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {sendingReply ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {replyMode === 'note'
                          ? isEn
                            ? 'Save Note'
                            : 'ثبت یادداشت'
                          : isEn
                          ? 'Send Reply'
                          : 'ارسال پاسخ'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          {/* TAB 2: APPROVALS */}
          {drawerTab === 'approvals' && (
            <div className="space-y-4">
              {detailLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                  <span>
                    {isEn ? 'Loading approval workflow from SDP...' : 'در حال دریافت وضعیت تاییدیه‌ها از SDP...'}
                  </span>
                </div>
              ) : detailError ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-400">
                  {detailError}
                </div>
              ) : (
                ticketDetail && (
                  <>
                    <div className={`rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="relative flex h-3 w-3 shrink-0">
                            {approvalMeta.shouldBlink && (
                              <span
                                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${approvalMeta.pingColor}`}
                              />
                            )}
                            <span
                              className={`relative inline-flex rounded-full h-3 w-3 ${approvalMeta.dotColor}`}
                            />
                          </span>
                          <div>
                            <div className={`text-[11px] ${textMuted}`}>
                              {isEn ? 'Overall Approval Status' : 'وضعیت کلی تاییدیه'}
                            </div>
                            <div className={`text-sm font-bold ${textPrimary}`}>{approvalMeta.label}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-semibold">
                            {isEn ? 'Approved:' : 'تایید:'} {ticketDetail.approvalSummary.approvedCount}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 font-semibold">
                            {isEn ? 'Pending:' : 'در انتظار:'} {ticketDetail.approvalSummary.pendingCount}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 font-semibold">
                            {isEn ? 'Rejected:' : 'رد شده:'} {ticketDetail.approvalSummary.rejectedCount}
                          </span>
                        </div>
                      </div>
                    </div>

                    {ticketDetail.approvalsError && (
                      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-500 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{ticketDetail.approvalsError}</span>
                      </div>
                    )}

                    {ticketDetail.approvals.length === 0 ? (
                      <div className={`rounded-xl border p-8 text-center space-y-2 ${subSurfaceBg}`}>
                        <ShieldCheck className="w-8 h-8 mx-auto text-slate-400 opacity-70" />
                        <div className={`text-xs font-semibold ${textPrimary}`}>
                          {isEn
                            ? 'No approval stages attached to this ticket'
                            : 'هیچ مرحله تاییدیه‌ای برای این تیکت ثبت نشده است'}
                        </div>
                        <div className={`text-[11px] ${textMuted}`}>
                          {isEn
                            ? `Reported status by ServiceDesk Plus: ${approvalMeta.label}`
                            : `وضعیت اعلام‌شده توسط ServiceDesk Plus: ${approvalMeta.label}`}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {ticketDetail.approvals.map((ap) => {
                          const rowMeta = getApprovalVisualMeta(
                            ap.state,
                            ap.statusName,
                            isLightMode,
                            isEn
                          );
                          return (
                            <div key={`ap-${ap.id}`} className={`rounded-xl border p-4 space-y-2.5 ${subSurfaceBg}`}>
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className={`text-xs font-bold ${textPrimary}`}>
                                      {ap.approverName}
                                    </span>
                                    {ap.stageName && (
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                          isLightMode
                                            ? 'bg-slate-200/80 text-slate-700'
                                            : 'bg-slate-800 text-slate-300'
                                        }`}
                                      >
                                        {ap.stageName}
                                      </span>
                                    )}
                                  </div>
                                  {ap.approverEmail && (
                                    <div className={`text-[11px] font-mono ${textMuted}`}>{ap.approverEmail}</div>
                                  )}
                                </div>

                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${rowMeta.pillCls}`}
                                >
                                  <span className="relative flex h-2 w-2 shrink-0">
                                    {rowMeta.shouldBlink && (
                                      <span
                                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${rowMeta.pingColor}`}
                                      />
                                    )}
                                    <span className={`relative inline-flex rounded-full h-2 w-2 ${rowMeta.dotColor}`} />
                                  </span>
                                  <span>{rowMeta.label}</span>
                                </span>
                              </div>

                              <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] ${textMuted}`}>
                                <div>
                                  <span>{isEn ? 'Sent On:' : 'زمان ارسال:'} </span>
                                  <span className={`font-mono ${textPrimary}`}>
                                    {formatSdpDateTime(ap.sentOn, ap.sentOnDisplay, isEn)}
                                  </span>
                                  {ap.sentBy && <span> ({ap.sentBy})</span>}
                                </div>
                                <div>
                                  <span>{isEn ? 'Actioned On:' : 'زمان اقدام:'} </span>
                                  <span className={`font-mono ${textPrimary}`}>
                                    {ap.actedOn || ap.actedOnDisplay
                                      ? formatSdpDateTime(ap.actedOn, ap.actedOnDisplay, isEn)
                                      : '—'}
                                  </span>
                                </div>
                              </div>

                              {ap.comments && (
                                <div
                                  className={`rounded-lg border px-3 py-2 text-xs whitespace-pre-wrap break-words ${
                                    isLightMode
                                      ? 'bg-white border-slate-200 text-slate-800'
                                      : 'bg-slate-900 border-slate-800 text-slate-200'
                                  }`}
                                >
                                  {ap.comments}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )
              )}
            </div>
          )}

          {/* TAB 3: HISTORY */}
          {drawerTab === 'history' && (
            <div className="space-y-4">
              {detailLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                  <span>
                    {isEn ? 'Loading ticket history from SDP...' : 'در حال دریافت تاریخچه تیکت از SDP...'}
                  </span>
                </div>
              ) : detailError ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-400">
                  {detailError}
                </div>
              ) : (
                ticketDetail && (
                  <>
                    {ticketDetail.historyError && (
                      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-500 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{ticketDetail.historyError}</span>
                      </div>
                    )}

                    {ticketDetail.history.length === 0 ? (
                      <div className={`rounded-xl border p-8 text-center space-y-2 ${subSurfaceBg}`}>
                        <History className="w-8 h-8 mx-auto text-slate-400 opacity-70" />
                        <div className={`text-xs font-semibold ${textPrimary}`}>
                          {isEn
                            ? 'No history log entries returned by ServiceDesk Plus'
                            : 'هیچ رکورد تاریخچه‌ای توسط ServiceDesk Plus بازگردانده نشد'}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {ticketDetail.history.map((h) => (
                          <div key={`hist-${h.id}`} className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceBg}`}>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold tracking-wide text-[10px] ${
                                    isLightMode
                                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                      : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                                  }`}
                                  title={h.operation}
                                >
                                  {formatSdpHistoryOperation(h.operation, isEn)}
                                </span>
                                <span className={`font-semibold ${textPrimary}`}>
                                  {h.performedBy}
                                  {h.performedByEmail ? ` (${h.performedByEmail})` : ''}
                                </span>
                              </div>
                              <div className={`font-mono tabular-nums flex items-center gap-1.5 ${textMuted}`}>
                                <Clock className="w-3 h-3 opacity-70" />
                                <span>{formatSdpDateTime(h.createdAt, h.createdDisplay, isEn)}</span>
                              </div>
                            </div>

                            {h.description && (
                              <div className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                                {h.description}
                              </div>
                            )}

                            {h.changes.length > 0 && (
                              <div className="space-y-1 pt-1">
                                {h.changes.map((chg, cIdx) => (
                                  <div
                                    key={`chg-${h.id}-${cIdx}`}
                                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] flex flex-wrap items-center gap-1.5 ${
                                      isLightMode
                                        ? 'bg-white border-slate-200'
                                        : 'bg-slate-900 border-slate-800'
                                    }`}
                                  >
                                    <span className={`font-semibold ${textPrimary}`}>{chg.field}:</span>
                                    {chg.oldValue ? (
                                      <>
                                        <span className="line-through text-rose-500/80 break-all">
                                          {chg.oldValue}
                                        </span>
                                        {isEn ? (
                                          <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                                        ) : (
                                          <ArrowLeft className="w-3 h-3 text-slate-400 shrink-0" />
                                        )}
                                        <span className="font-semibold text-emerald-500 break-all">
                                          {chg.newValue || (isEn ? '(Cleared)' : '(پاک شد)')}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="font-semibold text-teal-500 break-all">
                                        {chg.newValue}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {!h.description && h.changes.length === 0 && (
                              <div className={`text-[11px] italic ${textMuted}`}>
                                {h.operation.toUpperCase() === 'STARTTIMER'
                                  ? isEn
                                    ? 'SLA response/resolution timer started.'
                                    : 'تایمر زمان‌سنج SLA برای این تیکت آغاز شد.'
                                  : h.operation.toUpperCase() === 'STOPTIMER'
                                  ? isEn
                                    ? 'SLA timer paused/stopped.'
                                    : 'تایمر زمان‌سنج SLA متوقف شد.'
                                  : h.operation.toUpperCase() === 'WORKFLOW_APPLIED_BUSINESS_RULE'
                                  ? isEn
                                    ? 'Automated ServiceDesk Plus business rule triggered on this ticket.'
                                    : 'قانون خودکار (Business Rule) توسط ServiceDesk Plus روی این تیکت اعمال شد.'
                                  : isEn
                                  ? 'Event recorded in ServiceDesk Plus audit log.'
                                  : 'رویداد در گزارش تاریخچه ServiceDesk Plus ثبت شد.'}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
