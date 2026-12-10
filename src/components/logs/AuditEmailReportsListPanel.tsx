import React, { useEffect, useMemo, useState } from 'react';
import {
  Mail,
  Plus,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  X,
  FileText,
  Clock,
  Terminal,
  Server,
  FileSpreadsheet,
  PhoneCall,
  FileCode2,
  Send,
  Eye,
  Sliders,
  Trash2,
  Search,
  List,
  LayoutGrid,
  FolderKanban,
  Ticket,
  Package,
  ShieldCheck,
  Filter,
  ArrowUpDown,
  RotateCcw,
} from 'lucide-react';
import { AuditEmailReportType, AuditReportScheduleConfig } from '../../types';

export interface AuditEmailReportsListPanelProps {
  reportsList: AuditReportScheduleConfig[];
  isReportsLoading: boolean;
  sendingReportId: string | null;
  smtpStatus: {
    configured: boolean;
    from: string;
    host: string;
    port: number;
    secure?: string;
  };
  reportsFeedback: { type: 'success' | 'error' | 'info'; message: string } | null;
  onDismissFeedback: () => void;
  onRefresh: () => void;
  onCreateNew: () => void;
  onToggleReport: (report: AuditReportScheduleConfig) => void;
  onSendNow: (report: AuditReportScheduleConfig) => void;
  onPreviewReport: (report: AuditReportScheduleConfig) => void;
  onEditReport: (report: AuditReportScheduleConfig) => void;
  onDeleteReport: (report: AuditReportScheduleConfig) => void;
  isEn: boolean;
  isLightMode?: boolean;
}

type ReportsViewMode = 'list' | 'cards' | 'grouped';
type ReportStatusFilter = 'all' | 'enabled' | 'paused' | 'failed';
type ReportSortBy = 'updated_desc' | 'title_asc' | 'last_sent_desc' | 'active_first';

const IMAGICLE_RANGE_LABELS: Record<string, { en: string; fa: string }> = {
  today: { en: 'Today', fa: 'امروز' },
  yesterday: { en: 'Yesterday', fa: 'دیروز' },
  '7d': { en: 'Last 7 Days', fa: '۷ روز گذشته' },
  '30d': { en: 'Last 30 Days', fa: '۳۰ روز گذشته' },
  '90d': { en: 'Last 90 Days', fa: '۹۰ روز گذشته' },
  '180d': { en: 'Last 180 Days', fa: '۱۸۰ روز گذشته' },
  custom: { en: 'Custom Range', fa: 'بازه سفارشی' },
};

const TICKETING_RANGE_LABELS: Record<string, { en: string; fa: string }> = {
  today: { en: 'Today', fa: 'امروز' },
  yesterday: { en: 'Yesterday', fa: 'دیروز' },
  '7d': { en: 'Last 7 Days', fa: '۷ روز گذشته' },
  '14d': { en: 'Last 14 Days', fa: '۱۴ روز گذشته' },
  '30d': { en: 'Last 30 Days', fa: '۳۰ روز گذشته' },
  '90d': { en: 'Last 90 Days', fa: '۹۰ روز گذشته' },
  '180d': { en: 'Last 180 Days', fa: '۱۸۰ روز گذشته' },
  '1y': { en: 'Last 1 Year', fa: '۱ سال گذشته' },
  all: { en: 'All Available', fa: 'همه تیکت‌ها' },
  custom: { en: 'Custom Range', fa: 'بازه سفارشی' },
};

function resolveReportType(r: AuditReportScheduleConfig): AuditEmailReportType {
  if (r.reportType === 'voip_imagicle') return 'voip_imagicle';
  if (r.reportType === 'servicedesk_tickets') return 'servicedesk_tickets';
  if (r.reportType === 'servicedesk_assets') return 'servicedesk_assets';
  return 'audit_fleet';
}

export const AuditEmailReportsListPanel: React.FC<AuditEmailReportsListPanelProps> = ({
  reportsList,
  isReportsLoading,
  sendingReportId,
  smtpStatus,
  reportsFeedback,
  onDismissFeedback,
  onRefresh,
  onCreateNew,
  onToggleReport,
  onSendNow,
  onPreviewReport,
  onEditReport,
  onDeleteReport,
  isEn,
  isLightMode = false,
}) => {
  // Default to list view as requested
  const [viewMode, setViewMode] = useState<ReportsViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | AuditEmailReportType>('all');
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>('all');
  const [freqFilter, setFreqFilter] = useState<'all' | 'hourly' | 'daily' | 'weekly' | 'monthly'>('all');
  const [sortBy, setSortBy] = useState<ReportSortBy>('updated_desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const getTypeMeta = (type: AuditEmailReportType) => {
    switch (type) {
      case 'voip_imagicle':
        return {
          labelEn: 'Imagicle VoIP',
          labelFa: 'تماس‌های ایمجیکل',
          icon: <PhoneCall className="w-4 h-4" />,
          iconBoxClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
          badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
          cardBorder: 'border-sky-500/25 hover:border-sky-400/50',
        };
      case 'servicedesk_tickets':
        return {
          labelEn: 'HelpDesk Ticketing',
          labelFa: 'تیکتینگ هلپ‌دسک',
          icon: <Ticket className="w-4 h-4" />,
          iconBoxClass: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
          badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
          cardBorder: 'border-violet-500/25 hover:border-violet-400/50',
        };
      case 'servicedesk_assets':
        return {
          labelEn: 'ServiceDesk Assets',
          labelFa: 'دارایی‌ها (Assets)',
          icon: <Package className="w-4 h-4" />,
          iconBoxClass: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
          badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-500/35',
          cardBorder: 'border-teal-500/25 hover:border-teal-400/50',
        };
      case 'audit_fleet':
      default:
        return {
          labelEn: 'Audit & Fleet',
          labelFa: 'ممیزی و سرورها',
          icon: <ShieldCheck className="w-4 h-4" />,
          iconBoxClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
          badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
          cardBorder: 'border-white/10 hover:border-indigo-500/40',
        };
    }
  };

  const formatFrequency = (report: AuditReportScheduleConfig): string => {
    if (report.frequency === 'hourly') {
      return isEn ? 'Every Hour' : 'هر یک ساعت';
    }
    if (report.frequency === 'daily') {
      return isEn
        ? `Daily at ${report.timeOfDay || '08:00'}`
        : `روزانه ساعت ${report.timeOfDay || '08:00'}`;
    }
    if (report.frequency === 'weekly') {
      const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const daysFa = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];
      const dayIdx = report.dayOfWeek !== undefined ? Number(report.dayOfWeek) : 1;
      const dayLabel = isEn ? daysEn[dayIdx] : daysFa[dayIdx];
      return isEn
        ? `Weekly (${dayLabel}) at ${report.timeOfDay || '08:00'}`
        : `هفتگی (${dayLabel}) ساعت ${report.timeOfDay || '08:00'}`;
    }
    if (report.frequency === 'monthly') {
      return isEn
        ? `Monthly (Day ${report.dayOfMonth || 1}) at ${report.timeOfDay || '08:00'}`
        : `ماهانه (روز ${report.dayOfMonth || 1}) ساعت ${report.timeOfDay || '08:00'}`;
    }
    return report.frequency || 'daily';
  };

  const getScopeSummaryText = (report: AuditReportScheduleConfig): string => {
    const type = resolveReportType(report);
    if (type === 'voip_imagicle') {
      const cfg = report.imagicleConfig;
      const rMeta = IMAGICLE_RANGE_LABELS[cfg?.range || 'yesterday'] || IMAGICLE_RANGE_LABELS.yesterday;
      const scopeTxt =
        cfg?.scopeType === 'departments' && (cfg.departments || []).length > 0
          ? isEn
            ? `Depts (${cfg.departments!.length})`
            : `واحدها (${cfg.departments!.length})`
          : cfg?.scopeType === 'users' && (cfg.userKeys || []).length > 0
          ? isEn
            ? `Users (${cfg.userKeys!.length})`
            : `کاربران (${cfg.userKeys!.length})`
          : isEn
          ? 'Whole Org'
          : 'کل سازمان';
      return `${isEn ? rMeta.en : rMeta.fa} • ${scopeTxt}${cfg?.connectorName ? ` • ${cfg.connectorName}` : ''}`;
    }
    if (type === 'servicedesk_tickets') {
      const cfg = report.ticketingConfig;
      const rMeta = TICKETING_RANGE_LABELS[cfg?.dateRangePreset || '7d'] || TICKETING_RANGE_LABELS['7d'];
      const parts = [isEn ? rMeta.en : rMeta.fa];
      if (cfg?.technicians?.length) {
        parts.push(isEn ? `${cfg.technicians.length} techs` : `${cfg.technicians.length} کارشناس`);
      }
      if (cfg?.overdueOnly) parts.push(isEn ? 'Overdue' : 'تاخیر SLA');
      if (cfg?.hideClosed) parts.push(isEn ? 'Open Only' : 'فقط باز');
      if (cfg?.connectorName) parts.push(cfg.connectorName);
      return parts.join(' • ');
    }
    if (type === 'servicedesk_assets') {
      const cfg = report.assetsConfig;
      const parts: string[] = [];
      if (cfg?.assetTypes?.length) {
        parts.push(isEn ? `${cfg.assetTypes.length} types` : `${cfg.assetTypes.length} نوع`);
      }
      if (cfg?.departments?.length) {
        parts.push(isEn ? `${cfg.departments.length} depts` : `${cfg.departments.length} واحد`);
      }
      if (cfg?.warrantyFilter && cfg.warrantyFilter !== 'all') {
        parts.push(isEn ? 'Warranty Filter' : 'فیلتر گارانتی');
      }
      if (parts.length === 0) {
        parts.push(isEn ? 'All Assets Inventory' : 'کل موجودی دارایی‌ها');
      }
      if (cfg?.connectorName) parts.push(cfg.connectorName);
      return parts.join(' • ');
    }
    const cats = Array.isArray(report.selectedCategories) ? report.selectedCategories.length : 0;
    const extras: string[] = [
      isEn ? `Window: ${report.timeframeHours || 24}h` : `بازه: ${report.timeframeHours || 24} ساعت`,
      isEn ? `${cats} categories` : `${cats} دسته`,
    ];
    if (report.includeCommands) extras.push('CLI');
    if (report.includeServerCommands) extras.push(isEn ? 'Fleet' : 'سرورها');
    return extras.join(' • ');
  };

  // Counts per report type for filter chips
  const typeCounts = useMemo(() => {
    const counts = {
      all: reportsList.length,
      audit_fleet: 0,
      voip_imagicle: 0,
      servicedesk_tickets: 0,
      servicedesk_assets: 0,
    };
    for (const r of reportsList) {
      counts[resolveReportType(r)]++;
    }
    return counts;
  }, [reportsList]);

  // Filter & Sort
  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reportsList.filter((r) => {
      const rType = resolveReportType(r);
      if (typeFilter !== 'all' && rType !== typeFilter) return false;
      if (statusFilter === 'enabled' && !r.enabled) return false;
      if (statusFilter === 'paused' && r.enabled) return false;
      if (statusFilter === 'failed' && r.lastSendStatus !== 'failed') return false;
      if (freqFilter !== 'all' && r.frequency !== freqFilter) return false;

      if (q) {
        const meta = getTypeMeta(rType);
        const haystack = [
          r.reportTitle || '',
          r.id || '',
          meta.labelEn,
          meta.labelFa,
          ...(Array.isArray(r.recipients) ? r.recipients : []),
          r.imagicleConfig?.connectorName || '',
          ...(r.imagicleConfig?.departments || []),
          ...(r.imagicleConfig?.userKeys || []),
          r.ticketingConfig?.connectorName || '',
          ...(r.ticketingConfig?.technicians || []),
          ...(r.ticketingConfig?.statuses || []),
          r.assetsConfig?.connectorName || '',
          ...(r.assetsConfig?.assetTypes || []),
          ...(r.assetsConfig?.departments || []),
          ...(r.assetsConfig?.assignedUsers || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'title_asc') {
        return String(a.reportTitle || a.id || '').localeCompare(String(b.reportTitle || b.id || ''));
      }
      if (sortBy === 'last_sent_desc') {
        const ta = a.lastSentAt ? new Date(a.lastSentAt).getTime() : 0;
        const tb = b.lastSentAt ? new Date(b.lastSentAt).getTime() : 0;
        return tb - ta;
      }
      if (sortBy === 'active_first') {
        if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
      }
      const ua = a.updated_at ? new Date(a.updated_at).getTime() : 0;
      const ub = b.updated_at ? new Date(b.updated_at).getTime() : 0;
      return ub - ua;
    });
    return sorted;
  }, [reportsList, searchQuery, typeFilter, statusFilter, freqFilter, sortBy]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, typeFilter, statusFilter, freqFilter, sortBy, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredReports.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedReports = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredReports.slice(start, start + pageSize);
  }, [filteredReports, safePage, pageSize]);

  const groupedReports = useMemo(() => {
    const order: AuditEmailReportType[] = [
      'audit_fleet',
      'voip_imagicle',
      'servicedesk_tickets',
      'servicedesk_assets',
    ];
    return order
      .map((t) => ({
        type: t,
        items: paginatedReports.filter((r) => resolveReportType(r) === t),
      }))
      .filter((g) => g.items.length > 0);
  }, [paginatedReports]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    typeFilter !== 'all' ||
    statusFilter !== 'all' ||
    freqFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setStatusFilter('all');
    setFreqFilter('all');
    setSortBy('updated_desc');
  };

  const renderActionButtons = (report: AuditReportScheduleConfig, compact = false) => {
    const isSendingThis = sendingReportId === report.id;
    const btnPad = compact ? 'px-2 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs';
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={() => onSendNow(report)}
          disabled={isSendingThis || !smtpStatus.configured}
          className={`${btnPad} rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 disabled:opacity-40 text-indigo-300 border border-indigo-500/30 font-semibold flex items-center gap-1 transition cursor-pointer`}
          title={isEn ? 'Dispatch immediately via SMTP' : 'ارسال فوری همین لحظه'}
        >
          {isSendingThis ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          {!compact && <span>{isEn ? 'Send Now' : 'ارسال فوری'}</span>}
        </button>

        <button
          type="button"
          onClick={() => onPreviewReport(report)}
          className={`${btnPad} rounded-lg bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 font-semibold flex items-center gap-1 transition cursor-pointer`}
          title={isEn ? 'Preview generated HTML email' : 'مشاهده پیش‌نمایش ایمیل'}
        >
          <Eye className="w-3.5 h-3.5" />
          {!compact && <span>{isEn ? 'Preview' : 'پیش‌نمایش'}</span>}
        </button>

        <button
          type="button"
          onClick={() => onEditReport(report)}
          className={`${btnPad} rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 border border-white/10 font-semibold flex items-center gap-1 transition cursor-pointer`}
          title={isEn ? 'Edit schedule and filters' : 'ویرایش تنظیمات و فیلترها'}
        >
          <Sliders className="w-3.5 h-3.5" />
          {!compact && <span>{isEn ? 'Edit' : 'ویرایش'}</span>}
        </button>

        <button
          type="button"
          onClick={() => onDeleteReport(report)}
          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 border border-rose-500/20 transition cursor-pointer"
          title={isEn ? 'Delete report schedule' : 'حذف این گزارش'}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  const renderCard = (report: AuditReportScheduleConfig) => {
    const rType = resolveReportType(report);
    const meta = getTypeMeta(rType);
    const recipients = Array.isArray(report.recipients) ? report.recipients : [];
    const frequencyText = formatFrequency(report);
    const scopeSummary = getScopeSummaryText(report);

    return (
      <div
        key={report.id || `rep-${report.reportTitle}`}
        className={`p-5 rounded-2xl audit-glass-panel border shadow-xl transition flex flex-col justify-between gap-4 relative overflow-hidden ${meta.cardBorder}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className={`p-2.5 rounded-xl border shrink-0 ${meta.iconBoxClass}`}>{meta.icon}</div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-white text-sm truncate">
                  {report.reportTitle || (isEn ? meta.labelEn : meta.labelFa)}
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                  {isEn ? meta.labelEn : meta.labelFa}
                </span>
              </div>
              <div className="font-mono text-[10px] text-slate-400 mt-0.5 truncate">ID: {report.id}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleReport(report)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              report.enabled
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
            }`}
            title={isEn ? 'Toggle active automated schedule' : 'فعال یا غیرفعال‌سازی ارسال خودکار'}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                report.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
              }`}
            ></span>
            <span>{report.enabled ? (isEn ? 'Active' : 'فعال') : isEn ? 'Paused' : 'متوقف'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-medium flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{frequencyText}</span>
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-white/5 text-slate-300 border border-white/10 font-medium">
            {scopeSummary}
          </span>
          {report.reportLanguage && (
            <span className="px-2 py-0.5 rounded-lg bg-slate-500/15 text-slate-300 border border-slate-500/30 font-mono uppercase">
              {report.reportLanguage}
            </span>
          )}
          {(rType === 'voip_imagicle' && report.imagicleConfig?.attachHtml !== false) ||
          (rType === 'servicedesk_tickets' && report.ticketingConfig?.attachHtml !== false) ||
          (rType === 'servicedesk_assets' && report.assetsConfig?.attachHtml !== false) ? (
            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium flex items-center gap-1">
              <FileCode2 className="w-3 h-3" />
              <span>HTML</span>
            </span>
          ) : null}
          {((rType === 'audit_fleet' && report.attachCsv) ||
            (rType === 'servicedesk_tickets' && report.ticketingConfig?.attachCsv) ||
            (rType === 'servicedesk_assets' && report.assetsConfig?.attachCsv)) && (
            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium flex items-center gap-1">
              <FileSpreadsheet className="w-3 h-3" />
              <span>CSV</span>
            </span>
          )}
        </div>

        <div className="space-y-1 text-xs">
          <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
            <Mail className="w-3 h-3" />
            <span>{isEn ? `Recipients (${recipients.length}):` : `گیرندگان (${recipients.length}):`}</span>
          </span>
          {recipients.length === 0 ? (
            <span className="text-amber-400 text-[11px] italic">
              {isEn ? 'No destination emails configured' : 'آدرس گیرنده‌ای ثبت نشده است'}
            </span>
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap">
              {recipients.slice(0, 4).map((email, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-200 text-[11px] font-mono"
                >
                  {email}
                </span>
              ))}
              {recipients.length > 4 && (
                <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-400 text-[10px]">
                  +{recipients.length - 4}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-2">
          <div className="flex items-center gap-1.5">
            <span>{isEn ? 'Last dispatched:' : 'آخرین ارسال:'}</span>
            {report.lastSentAt ? (
              <span className="font-mono text-slate-300">
                {new Date(report.lastSentAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </span>
            ) : (
              <span className="text-slate-500 italic">{isEn ? 'Never' : 'تاکنون ارسال نشده'}</span>
            )}
          </div>
          {report.lastSentAt &&
            (report.lastSendStatus === 'success' ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>{isEn ? 'Success' : 'موفق'}</span>
              </span>
            ) : (
              <span
                className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 flex items-center gap-1"
                title={report.lastSendError}
              >
                <AlertCircle className="w-3 h-3" />
                <span>{isEn ? 'Failed' : 'خطا'}</span>
              </span>
            ))}
        </div>

        <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap">
          {renderActionButtons(report, false)}
        </div>
      </div>
    );
  };

  const renderTableRow = (report: AuditReportScheduleConfig) => {
    const rType = resolveReportType(report);
    const meta = getTypeMeta(rType);
    const recipients = Array.isArray(report.recipients) ? report.recipients : [];
    const frequencyText = formatFrequency(report);
    const scopeSummary = getScopeSummaryText(report);

    return (
      <tr
        key={report.id || `row-${report.reportTitle}`}
        className={`border-b transition ${
          isLightMode
            ? 'border-slate-200 hover:bg-slate-50/90'
            : 'border-white/5 hover:bg-white/[0.03]'
        }`}
      >
        {/* Title & Type */}
        <td className="px-4 py-3.5 align-middle">
          <div className="flex items-center gap-3 min-w-[220px]">
            <div className={`p-2 rounded-xl border shrink-0 ${meta.iconBoxClass}`}>{meta.icon}</div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`font-bold text-xs sm:text-sm ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                  {report.reportTitle || (isEn ? meta.labelEn : meta.labelFa)}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                  {isEn ? meta.labelEn : meta.labelFa}
                </span>
                {report.reportLanguage && (
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase bg-slate-500/15 text-slate-400 border border-slate-500/25">
                    {report.reportLanguage}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-md">{scopeSummary}</div>
            </div>
          </div>
        </td>

        {/* Schedule */}
        <td className="px-3 py-3.5 align-middle whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-300 border border-indigo-500/25 text-[11px] font-medium">
            <Clock className="w-3 h-3 shrink-0" />
            <span>{frequencyText}</span>
          </span>
        </td>

        {/* Recipients */}
        <td className="px-3 py-3.5 align-middle">
          {recipients.length === 0 ? (
            <span className="text-[11px] text-amber-400 italic">
              {isEn ? 'No recipients' : 'بدون گیرنده'}
            </span>
          ) : (
            <div className="flex items-center gap-1 flex-wrap max-w-[230px]">
              <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-200 text-[11px] font-mono truncate max-w-[165px]">
                {recipients[0]}
              </span>
              {recipients.length > 1 && (
                <span
                  className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-purple-300 text-[10px] font-bold"
                  title={recipients.join(', ')}
                >
                  +{recipients.length - 1}
                </span>
              )}
            </div>
          )}
        </td>

        {/* Schedule Status */}
        <td className="px-3 py-3.5 align-middle whitespace-nowrap">
          <button
            type="button"
            onClick={() => onToggleReport(report)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1.5 transition cursor-pointer ${
              report.enabled
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
            }`}
            title={isEn ? 'Toggle active schedule' : 'تغییر وضعیت زمان‌بندی'}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                report.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
              }`}
            ></span>
            <span>{report.enabled ? (isEn ? 'Active' : 'فعال') : isEn ? 'Paused' : 'متوقف'}</span>
          </button>
        </td>

        {/* Last Execution */}
        <td className="px-3 py-3.5 align-middle whitespace-nowrap">
          {report.lastSentAt ? (
            <div className="space-y-0.5">
              <div className="font-mono text-[11px] text-slate-300">
                {new Date(report.lastSentAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')}
              </div>
              {report.lastSendStatus === 'success' ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{isEn ? 'Success' : 'موفق'}</span>
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-400"
                  title={report.lastSendError}
                >
                  <AlertCircle className="w-3 h-3" />
                  <span>{isEn ? 'Failed' : 'خطا'}</span>
                </span>
              )}
            </div>
          ) : (
            <span className="text-[11px] text-slate-500 italic">{isEn ? 'Never' : 'ارسال نشده'}</span>
          )}
        </td>

        {/* Actions */}
        <td className="px-4 py-3.5 align-middle whitespace-nowrap">
          {renderActionButtons(report, true)}
        </td>
      </tr>
    );
  };

  const startIndex = filteredReports.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, filteredReports.length);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Section Header Banner (Single Clean Create Button - Redundant Imagicle Button Removed) */}
      <div className="p-5 rounded-2xl audit-glass-panel border border-white/10 shadow-xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
            <Mail className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                <span>{isEn ? 'Automated & Custom Email Reports' : 'گزارشات زمان‌بندی‌شده و سفارشی ایمیل'}</span>
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                {reportsList.length} {isEn ? 'Configured' : 'گزارش ثبت‌شده'}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              {isEn
                ? 'Schedule and manage automated email reports for Portal & Server Audit, Imagicle VoIP Calls, HelpDesk Ticketing, and ServiceDesk Assets from one unified workspace.'
                : 'ساخت، مدیریت و زمان‌بندی یکپارچه گزارش‌های ایمیل برای ممیزی شبکه و سرورها، تماس‌های ایمجیکل، تیکتینگ هلپ‌دسک و دارایی‌ها (Assets) در یک محیط واحد.'}
            </p>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {smtpStatus.configured ? (
            <div
              className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono flex items-center gap-2 shadow-sm"
              title={isEn ? `Host: ${smtpStatus.host}:${smtpStatus.port} | From: ${smtpStatus.from}` : `سرور: ${smtpStatus.host}:${smtpStatus.port}`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span className="font-semibold">{isEn ? 'SMTP Gateway: Online' : 'درگاه SMTP: فعال'}</span>
            </div>
          ) : (
            <div
              className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-mono flex items-center gap-2 shadow-sm"
              title={isEn ? 'Please configure SMTP in Settings > Email Gateway' : 'لطفاً تنظیمات SMTP را در بخش تنظیمات درگاه ایمیل کامل نمایید'}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{isEn ? 'SMTP Not Configured' : 'درگاه SMTP تنظیم نشده'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isReportsLoading}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            title={isEn ? 'Reload reports from database' : 'بارگذاری مجدد گزارشات از دیتابیس'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isReportsLoading ? 'animate-spin text-cyan-400' : 'text-slate-300'}`} />
            <span className="hidden sm:inline">{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>

          <button
            type="button"
            onClick={onCreateNew}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-indigo-600/30 active:scale-95 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'New Email Report' : 'ایجاد گزارش جدید'}</span>
          </button>
        </div>
      </div>

      {/* Quick Metrics Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">{isEn ? 'Total Reports' : 'کل گزارشات'}</span>
            <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/20">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-white font-mono">{reportsList.length}</span>
            <span className="text-[11px] text-slate-400 font-medium">{isEn ? 'schedules' : 'قالب'}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              {isEn ? 'Active Schedules' : 'زمان‌بندی‌های فعال'}
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-400 font-mono">
              {reportsList.filter((r) => r.enabled).length}
            </span>
            <span className="text-[11px] text-slate-400 font-medium">{isEn ? 'running' : 'فعال'}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              {isEn ? 'Unique Recipients' : 'مجموع گیرندگان'}
            </span>
            <div className="p-2 rounded-xl bg-purple-500/15 text-purple-400 border border-purple-500/20">
              <Mail className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-purple-400 font-mono">
              {Array.from(new Set(reportsList.flatMap((r) => r.recipients || []))).length}
            </span>
            <span className="text-[11px] text-slate-400 font-medium">{isEn ? 'emails' : 'آدرس'}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              {isEn ? 'Connected Modules' : 'ماژول‌های متصل'}
            </span>
            <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/20">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[10px] font-mono">
            <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
              {isEn ? 'Audit' : 'ممیزی'}: {typeCounts.audit_fleet}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
              VoIP: {typeCounts.voip_imagicle}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300">
              {isEn ? 'Tickets' : 'تیکت'}: {typeCounts.servicedesk_tickets}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300">
              Assets: {typeCounts.servicedesk_assets}
            </span>
          </div>
        </div>
      </div>

      {/* Feedback Alert */}
      {reportsFeedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            reportsFeedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : reportsFeedback.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {reportsFeedback.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            {reportsFeedback.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
            {reportsFeedback.type === 'info' && <AlertCircle className="w-4 h-4 text-indigo-400 shrink-0" />}
            <span>{reportsFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissFeedback}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search, Type Tabs, Filters, Sort & View Mode Toolbar */}
      <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg space-y-3">
        {/* Top Row: Search + View Switcher */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? 'Search reports by title, recipient email, connector, technician, department...'
                  : 'جستجو در گزارش‌ها بر اساس عنوان، ایمیل گیرنده، کانکتور، کارشناس، واحد...'
              }
              className={`w-full ps-9 pe-8 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  : 'bg-slate-950/70 border-white/10 text-white placeholder:text-slate-500'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 -translate-y-1/2 end-2.5 p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Controls: Filters + Sort + Multi-View Switcher */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Status Filter */}
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ReportStatusFilter)}
                className={`py-1.5 px-2.5 rounded-xl border text-xs focus:outline-none cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-800'
                    : 'bg-slate-950/80 border-white/10 text-slate-200'
                }`}
              >
                <option value="all">{isEn ? 'All Statuses' : 'همه وضعیت‌ها'}</option>
                <option value="enabled">{isEn ? 'Active Only' : 'فقط فعال'}</option>
                <option value="paused">{isEn ? 'Paused Only' : 'فقط متوقف'}</option>
                <option value="failed">{isEn ? 'Last Send Failed' : 'خطا در آخرین ارسال'}</option>
              </select>
            </div>

            {/* Frequency Filter */}
            <select
              value={freqFilter}
              onChange={(e) => setFreqFilter(e.target.value as any)}
              className={`py-1.5 px-2.5 rounded-xl border text-xs focus:outline-none cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-800'
                  : 'bg-slate-950/80 border-white/10 text-slate-200'
              }`}
            >
              <option value="all">{isEn ? 'All Schedules' : 'همه دوره‌ها'}</option>
              <option value="hourly">{isEn ? 'Hourly' : 'ساعتی'}</option>
              <option value="daily">{isEn ? 'Daily' : 'روزانه'}</option>
              <option value="weekly">{isEn ? 'Weekly' : 'هفتگی'}</option>
              <option value="monthly">{isEn ? 'Monthly' : 'ماهانه'}</option>
            </select>

            {/* Sort */}
            <div className="flex items-center gap-1">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ReportSortBy)}
                className={`py-1.5 px-2.5 rounded-xl border text-xs focus:outline-none cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-800'
                    : 'bg-slate-950/80 border-white/10 text-slate-200'
                }`}
              >
                <option value="updated_desc">{isEn ? 'Recently Updated' : 'جدیدترین ویرایش'}</option>
                <option value="active_first">{isEn ? 'Active First' : 'فعال‌ها در ابتدا'}</option>
                <option value="last_sent_desc">{isEn ? 'Last Dispatched' : 'آخرین زمان ارسال'}</option>
                <option value="title_asc">{isEn ? 'Title (A-Z)' : 'عنوان (الفبایی)'}</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer transition"
                title={isEn ? 'Clear all filters' : 'پاک کردن فیلترها'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isEn ? 'Reset' : 'بازنشانی'}</span>
              </button>
            )}

            {/* 3-Mode View Switcher: List (Default) | Cards | Grouped */}
            <div
              className={`flex items-center p-1 rounded-xl border ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/80 border-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title={isEn ? 'List / Table View' : 'نمای لیستی (جدولی)'}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isEn ? 'List' : 'لیستی'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title={isEn ? 'Detailed Cards View' : 'نمای کارتی'}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isEn ? 'Cards' : 'کارتی'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'grouped'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title={isEn ? 'Grouped by Report Type' : 'نمای دسته‌بندی‌شده'}
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isEn ? 'Grouped' : 'دسته‌بندی'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Row: Report Type Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-white/10">
          {(
            [
              { id: 'all', labelEn: 'All Types', labelFa: 'همه گزارش‌ها', count: typeCounts.all, icon: <Mail className="w-3.5 h-3.5" /> },
              { id: 'audit_fleet', labelEn: 'Audit & Fleet', labelFa: 'ممیزی و سرورها', count: typeCounts.audit_fleet, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
              { id: 'voip_imagicle', labelEn: 'Imagicle VoIP', labelFa: 'تماس‌های ایمجیکل', count: typeCounts.voip_imagicle, icon: <PhoneCall className="w-3.5 h-3.5" /> },
              { id: 'servicedesk_tickets', labelEn: 'Ticketing', labelFa: 'تیکتینگ هلپ‌دسک', count: typeCounts.servicedesk_tickets, icon: <Ticket className="w-3.5 h-3.5" /> },
              { id: 'servicedesk_assets', labelEn: 'Assets', labelFa: 'دارایی‌ها (Assets)', count: typeCounts.servicedesk_assets, icon: <Package className="w-3.5 h-3.5" /> },
            ] as const
          ).map((chip) => {
            const active = typeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setTypeFilter(chip.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                    : isLightMode
                    ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {chip.icon}
                <span>{isEn ? chip.labelEn : chip.labelFa}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      {isReportsLoading && reportsList.length === 0 ? (
        <div className="p-12 text-center audit-glass-panel rounded-2xl border border-white/10 space-y-3">
          <RefreshCw className="w-8 h-8 mx-auto text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-300 font-medium">
            {isEn ? 'Loading configured email reports from database...' : 'در حال بارگذاری گزارشات از پایگاه داده...'}
          </p>
        </div>
      ) : reportsList.length === 0 ? (
        <div className="p-12 text-center audit-glass-panel rounded-2xl border border-white/10 space-y-4 max-w-2xl mx-auto shadow-xl">
          <div className="w-16 h-16 rounded-3xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 mx-auto">
            <Mail className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-white">
              {isEn ? 'No Email Reports Configured Yet' : 'هیچ گزارش ایمیلی تاکنون تعریف نشده است'}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed max-w-lg mx-auto">
              {isEn
                ? 'Configure your first automated email report for Audit & Server Fleet, Imagicle VoIP, HelpDesk Ticketing, or ServiceDesk Assets.'
                : 'اولین گزارش خودکار ایمیل خود را برای ممیزی، تماس‌های ایمجیکل، تیکتینگ هلپ‌دسک یا دارایی‌ها (Assets) ایجاد نمایید.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Create Your First Email Report' : 'ایجاد اولین گزارش ایمیل'}</span>
          </button>
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="p-10 text-center audit-glass-panel rounded-2xl border border-white/10 space-y-3">
          <Search className="w-8 h-8 mx-auto text-slate-500" />
          <h3 className="text-sm font-bold text-white">
            {isEn ? 'No Matching Email Reports Found' : 'هیچ گزارشی مطابق جستجو یا فیلترها یافت نشد'}
          </h3>
          <p className="text-xs text-slate-400">
            {isEn
              ? 'Try adjusting your search keywords or resetting the active filters.'
              : 'عبارت جستجو را تغییر دهید یا فیلترهای فعال را بازنشانی نمایید.'}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isEn ? 'Reset Filters' : 'بازنشانی فیلترها'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {viewMode === 'list' && (
            <div className="rounded-2xl audit-glass-panel border border-white/10 shadow-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr
                      className={`text-[11px] font-bold uppercase border-b ${
                        isLightMode
                          ? 'bg-slate-100 text-slate-600 border-slate-200'
                          : 'bg-black/30 text-slate-400 border-white/10'
                      }`}
                    >
                      <th className="px-4 py-3 text-start">{isEn ? 'Report & Scope' : 'عنوان و محدوده گزارش'}</th>
                      <th className="px-3 py-3 text-start">{isEn ? 'Schedule' : 'زمان‌بندی'}</th>
                      <th className="px-3 py-3 text-start">{isEn ? 'Recipients' : 'گیرندگان'}</th>
                      <th className="px-3 py-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                      <th className="px-3 py-3 text-start">{isEn ? 'Last Run' : 'آخرین ارسال'}</th>
                      <th className="px-4 py-3 text-start">{isEn ? 'Actions' : 'عملیات'}</th>
                    </tr>
                  </thead>
                  <tbody>{paginatedReports.map((r) => renderTableRow(r))}</tbody>
                </table>
              </div>
            </div>
          )}

          {viewMode === 'cards' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {paginatedReports.map((r) => renderCard(r))}
            </div>
          )}

          {viewMode === 'grouped' && (
            <div className="space-y-4">
              {groupedReports.map((group) => {
                const meta = getTypeMeta(group.type);
                return (
                  <div
                    key={group.type}
                    className="rounded-2xl audit-glass-panel border border-white/10 shadow-xl overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-black/25 border-b border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className={`p-1.5 rounded-lg border ${meta.iconBoxClass}`}>{meta.icon}</div>
                        <span className="font-bold text-sm text-white">
                          {isEn ? meta.labelEn : meta.labelFa}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${meta.badgeClass}`}>
                          {group.items.length}
                        </span>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-start border-collapse">
                        <tbody>{group.items.map((r) => renderTableRow(r))}</tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination Footer */}
          <div
            className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs ${
              isLightMode
                ? 'bg-white border-slate-200 text-slate-600'
                : 'audit-glass-panel border-white/10 text-slate-300'
            }`}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <span>
                {isEn
                  ? `Showing ${startIndex}–${endIndex} of ${filteredReports.length} reports`
                  : `نمایش ${startIndex} تا ${endIndex} از مجموع ${filteredReports.length} گزارش`}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] opacity-75">{isEn ? 'Per page:' : 'تعداد در صفحه:'}</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className={`py-1 px-2 rounded-lg border text-xs focus:outline-none cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-800'
                      : 'bg-slate-900 border-white/10 text-white'
                  }`}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={safePage <= 1}
                className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-white text-xs font-medium disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isEn ? 'First page' : 'صفحه نخست'}
              >
                «
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-white text-xs font-medium disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isEn ? 'Previous page' : 'صفحه قبل'}
              >
                ‹
              </button>
              <span className="px-3 py-1 rounded-lg font-mono font-bold text-xs bg-indigo-600/20 text-indigo-300 border border-indigo-500/30">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-white text-xs font-medium disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isEn ? 'Next page' : 'صفحه بعد'}
              >
                ›
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={safePage >= totalPages}
                className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-white text-xs font-medium disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isEn ? 'Last page' : 'صفحه آخر'}
              >
                »
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
