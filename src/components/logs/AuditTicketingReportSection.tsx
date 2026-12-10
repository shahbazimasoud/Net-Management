import React, { useEffect, useState } from 'react';
import {
  Ticket,
  Calendar,
  Filter,
  Users,
  CheckSquare,
  Square,
  RefreshCw,
  FileCode2,
  FileSpreadsheet,
  AlertCircle,
  Sparkles,
  Search,
  Plus,
  X,
} from 'lucide-react';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import {
  AuditEmailTicketingConfig,
  AuditEmailTicketingSections,
  SdpConnectorSummary,
  SdpNamedOption,
} from '../../types';
import {
  fetchManageEngineSdpConnectors,
  fetchManageEngineSdpOverview,
} from '../../services/api';

export const DEFAULT_TICKETING_EMAIL_CONFIG: AuditEmailTicketingConfig = {
  connectorId: '',
  connectorName: '',
  dateRangePreset: '7d',
  dateField: 'created',
  dateFrom: '',
  dateTo: '',
  technicians: [],
  statuses: [],
  priorities: [],
  groups: [],
  search: '',
  hideClosed: false,
  overdueOnly: false,
  unassignedOnly: false,
  unansweredOnly: false,
  maxTicketRows: 60,
  attachHtml: true,
  attachCsv: false,
  notes: '',
  sections: {
    executiveKpis: true,
    technicianRanking: true,
    statusAndPriorityBreakdown: true,
    tagsSummary: true,
    overdueAndReopened: true,
    topTimeConsuming: true,
    recentTicketsTable: true,
  },
};

interface AuditTicketingReportSectionProps {
  value?: AuditEmailTicketingConfig;
  onChange: (next: AuditEmailTicketingConfig) => void;
  isEn: boolean;
  isLightMode?: boolean;
}

const RANGE_OPTIONS: { id: AuditEmailTicketingConfig['dateRangePreset']; en: string; fa: string }[] = [
  { id: 'today', en: 'Today', fa: 'امروز' },
  { id: 'yesterday', en: 'Yesterday', fa: 'دیروز' },
  { id: '7d', en: 'Last 7 Days', fa: '۷ روز گذشته' },
  { id: '14d', en: 'Last 14 Days', fa: '۱۴ روز گذشته' },
  { id: '30d', en: 'Last 30 Days', fa: '۳۰ روز گذشته' },
  { id: '90d', en: 'Last 90 Days', fa: '۹۰ روز گذشته' },
  { id: '180d', en: 'Last 180 Days', fa: '۱۸۰ روز گذشته' },
  { id: '1y', en: 'Last 1 Year', fa: '۱ سال گذشته' },
  { id: 'all', en: 'All Available', fa: 'همه تیکت‌ها' },
  { id: 'custom', en: 'Custom Dates', fa: 'بازه سفارشی' },
];

const SECTION_ITEMS: {
  key: keyof AuditEmailTicketingSections;
  en: string;
  fa: string;
  descEn: string;
  descFa: string;
}[] = [
  {
    key: 'executiveKpis',
    en: 'Executive KPIs & SLA Summary',
    fa: 'شاخص‌های کلیدی (KPI) و خلاصه SLA',
    descEn: 'Total, resolved, active, overdue, reopened, response/resolution averages & CSAT',
    descFa: 'کل تیکت‌ها، حل‌شده، باز، تاخیر، بازگشایی، میانگین پاسخ/حل و رضایت نظرسنجی',
  },
  {
    key: 'technicianRanking',
    en: 'Technician Performance Ranking',
    fa: 'رتبه‌بندی عملکرد کارشناسان',
    descEn: 'Per-technician ticket share, resolution rate, overdue & worklog hours',
    descFa: 'سهم تیکت، نرخ حل، تاخیر و ساعات کارکرد ثبت‌شده برای هر کارشناس',
  },
  {
    key: 'statusAndPriorityBreakdown',
    en: 'Status & Priority Breakdown',
    fa: 'تفکیک وضعیت‌ها و اولویت‌ها',
    descEn: 'Distribution across ticket lifecycle states and priority levels',
    descFa: 'توزیع تیکت‌ها به تفکیک وضعیت فعلی و سطح اولویت',
  },
  {
    key: 'tagsSummary',
    en: 'Top Ticket Tags',
    fa: 'پرتکرارترین برچسب‌ها (Tags)',
    descEn: 'Most frequent issue tags and share of tagged tickets',
    descFa: 'برچسب‌های پرتکرار و درصد پوشش تیکت‌های برچسب‌دار',
  },
  {
    key: 'overdueAndReopened',
    en: 'Reopened Tickets Alert',
    fa: 'هشدار تیکت‌های بازگشایی‌شده',
    descEn: 'Highlights tickets reopened by requesters for quality follow-up',
    descFa: 'نمایش تیکت‌های بازگشایی‌شده جهت پایش کیفیت پشتیبانی',
  },
  {
    key: 'topTimeConsuming',
    en: 'Most Time-Consuming Tickets',
    fa: 'زمان‌برترین تیکت‌ها',
    descEn: 'Tickets with highest effective worklog or resolution time',
    descFa: 'تیکت‌هایی که بیشترین زمان رسیدگی و کارکرد را مصرف کرده‌اند',
  },
  {
    key: 'recentTicketsTable',
    en: 'Detailed Tickets List',
    fa: 'جدول جزئیات تیکت‌ها',
    descEn: 'Tabular ticket roster with ID, subject, status, technician & requester',
    descFa: 'فهرست جدولی تیکت‌ها شامل شناسه، موضوع، وضعیت، کارشناس و درخواست‌کننده',
  },
];

export const AuditTicketingReportSection: React.FC<AuditTicketingReportSectionProps> = ({
  value,
  onChange,
  isEn,
  isLightMode = false,
}) => {
  const cfg: AuditEmailTicketingConfig = {
    ...DEFAULT_TICKETING_EMAIL_CONFIG,
    ...(value || {}),
    sections: {
      ...DEFAULT_TICKETING_EMAIL_CONFIG.sections,
      ...(value?.sections || {}),
    },
  };

  const [connectors, setConnectors] = useState<SdpConnectorSummary[]>([]);
  const [isLoadingConnectors, setIsLoadingConnectors] = useState(false);
  const [connectorsError, setConnectorsError] = useState<string | null>(null);

  const [facets, setFacets] = useState<{
    technicians: SdpNamedOption[];
    statuses: SdpNamedOption[];
    priorities: SdpNamedOption[];
    groups: SdpNamedOption[];
  }>({ technicians: [], statuses: [], priorities: [], groups: [] });
  const [isLoadingFacets, setIsLoadingFacets] = useState(false);
  const [facetsWarning, setFacetsWarning] = useState<string | null>(null);

  const [manualTech, setManualTech] = useState('');
  const [manualStatus, setManualStatus] = useState('');

  useEffect(() => {
    let cancelled = false;
    setIsLoadingConnectors(true);
    setConnectorsError(null);
    fetchManageEngineSdpConnectors()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.connectors) ? res.connectors : [];
        setConnectors(list);
        if (!cfg.connectorId && list.length > 0) {
          const primary = list.find((c) => c.lastTestStatus === 'ok') || list[0];
          onChange({
            ...cfg,
            connectorId: primary.id,
            connectorName: primary.name,
          });
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setConnectorsError(
          err?.message ||
            (isEn
              ? 'Could not load ManageEngine ServiceDesk Plus connectors.'
              : 'دریافت فهرست اتصال‌دهنده‌های ServiceDesk Plus با خطا مواجه شد.')
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingConnectors(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadFacets = async (connectorId: string) => {
    if (!connectorId) return;
    setIsLoadingFacets(true);
    setFacetsWarning(null);
    try {
      const res = await fetchManageEngineSdpOverview({
        connectorId,
        maxTickets: 200,
      });
      const f = res?.overview?.facets;
      setFacets({
        technicians: Array.isArray(f?.technicians) ? f.technicians : [],
        statuses: Array.isArray(f?.statuses) ? f.statuses : [],
        priorities: Array.isArray(f?.priorities) ? f.priorities : [],
        groups: Array.isArray(f?.groups) ? f.groups : [],
      });
    } catch {
      setFacetsWarning(
        isEn
          ? 'Live ServiceDesk facets could not be loaded right now. You can still enter filters manually or leave filters empty for all tickets.'
          : 'فهرست زنده کارشناسان و وضعیت‌ها هم‌اکنون دریافت نشد. می‌توانید فیلترها را دستی وارد کنید یا خالی بگذارید تا کل تیکت‌ها گزارش شوند.'
      );
    } finally {
      setIsLoadingFacets(false);
    }
  };

  useEffect(() => {
    if (cfg.connectorId) {
      loadFacets(cfg.connectorId);
    }
  }, [cfg.connectorId]);

  const toggleMultiItem = (
    field: 'technicians' | 'statuses' | 'priorities' | 'groups',
    itemValue: string
  ) => {
    const list = Array.isArray(cfg[field]) ? cfg[field]! : [];
    const exists = list.includes(itemValue);
    onChange({
      ...cfg,
      [field]: exists ? list.filter((x) => x !== itemValue) : [...list, itemValue],
    });
  };

  const applyPreset = (preset: 'executive' | 'sla_watch' | 'full_audit') => {
    if (preset === 'executive') {
      onChange({
        ...cfg,
        hideClosed: false,
        overdueOnly: false,
        attachHtml: true,
        attachCsv: false,
        sections: {
          executiveKpis: true,
          technicianRanking: true,
          statusAndPriorityBreakdown: true,
          tagsSummary: true,
          overdueAndReopened: false,
          topTimeConsuming: false,
          recentTicketsTable: false,
        },
      });
    } else if (preset === 'sla_watch') {
      onChange({
        ...cfg,
        hideClosed: true,
        overdueOnly: false,
        attachHtml: true,
        sections: {
          executiveKpis: true,
          technicianRanking: true,
          statusAndPriorityBreakdown: true,
          tagsSummary: false,
          overdueAndReopened: true,
          topTimeConsuming: true,
          recentTicketsTable: true,
        },
      });
    } else {
      onChange({
        ...cfg,
        hideClosed: false,
        overdueOnly: false,
        unassignedOnly: false,
        unansweredOnly: false,
        attachHtml: true,
        attachCsv: true,
        sections: {
          executiveKpis: true,
          technicianRanking: true,
          statusAndPriorityBreakdown: true,
          tagsSummary: true,
          overdueAndReopened: true,
          topTimeConsuming: true,
          recentTicketsTable: true,
        },
      });
    }
  };

  const cardClass = `p-4 rounded-xl border space-y-3.5 ${
    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900/50 border-slate-800'
  }`;

  const inputClass = `w-full px-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-violet-500/40 ${
    isLightMode
      ? 'bg-slate-50 border-slate-300 text-slate-900'
      : 'bg-slate-950 border-slate-700 text-slate-100'
  }`;

  return (
    <div className="space-y-4">
      {/* 1. Connector & Time Window */}
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Ticket className="w-4 h-4 text-violet-400" />
            <h3 className="font-bold text-sm">
              {isEn ? 'ServiceDesk Plus Connector & Date Window' : 'کانکتور ServiceDesk Plus و بازه زمانی'}
            </h3>
            <FieldInfoTooltip
              title={isEn ? 'Ticketing Source & Date Window' : 'منبع تیکتینگ و بازه زمانی'}
              whatIsIt={
                isEn
                  ? 'Selects the live ManageEngine ServiceDesk Plus server and rolling time window for each scheduled email.'
                  : 'سرور زنده ManageEngine ServiceDesk Plus و بازه زمانی محاسبه تیکت‌ها در هر ارسال زمان‌بندی‌شده را تعیین می‌کند.'
              }
              whyNeeded={
                isEn
                  ? 'Ensures every scheduled digest pulls authentic, up-to-date tickets and SLA performance directly from your helpdesk.'
                  : 'تضمین می‌کند هر گزارش ایمیلی داده‌های واقعی، زنده و به‌روز تیکت‌ها و SLA را مستقیماً از هلپ‌دسک استخراج کند.'
              }
              example={
                isEn
                  ? 'Weekly report -> Last 7 Days (Created Date)'
                  : 'گزارش هفتگی ← ۷ روز گذشته (بر اساس تاریخ ثبت)'
              }
              isEn={isEn}
              isLightMode={isLightMode}
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <button
              type="button"
              onClick={() => applyPreset('executive')}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-violet-500/15 hover:bg-violet-500/25 text-violet-400 border border-violet-500/30 cursor-pointer"
            >
              {isEn ? 'Executive' : 'خلاصه مدیریتی'}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('sla_watch')}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 cursor-pointer"
            >
              {isEn ? 'Open & SLA Watch' : 'پایش تیکت‌های باز و SLA'}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('full_audit')}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 cursor-pointer"
            >
              {isEn ? 'Full + CSV' : 'کامل + CSV'}
            </button>
          </div>
        </div>

        {connectorsError && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{connectorsError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">
              {isEn ? 'ServiceDesk Plus Connector' : 'اتصال‌دهنده ServiceDesk Plus'}
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={cfg.connectorId || ''}
                onChange={(e) => {
                  const found = connectors.find((c) => c.id === e.target.value);
                  onChange({
                    ...cfg,
                    connectorId: e.target.value,
                    connectorName: found?.name || '',
                  });
                }}
                disabled={isLoadingConnectors}
                className={inputClass}
              >
                <option value="">
                  {isEn ? 'Auto (Primary Healthy SDP)' : 'خودکار (اتصال اصلی سالم)'}
                </option>
                {connectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.lastTestStatus === 'error' ? (isEn ? '(Error)' : '(خطا)') : ''}
                  </option>
                ))}
              </select>
              {cfg.connectorId && (
                <button
                  type="button"
                  onClick={() => loadFacets(cfg.connectorId!)}
                  disabled={isLoadingFacets}
                  className={`p-2 rounded-lg border cursor-pointer shrink-0 ${
                    isLightMode
                      ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                  title={isEn ? 'Refresh technicians & statuses' : 'بروزرسانی فهرست کارشناسان و وضعیت‌ها'}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFacets ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-violet-400" />
              <span>{isEn ? 'Reporting Date Range' : 'بازه زمانی گزارش'}</span>
            </label>
            <select
              value={cfg.dateRangePreset}
              onChange={(e) =>
                onChange({
                  ...cfg,
                  dateRangePreset: e.target.value as AuditEmailTicketingConfig['dateRangePreset'],
                })
              }
              className={inputClass}
            >
              {RANGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {isEn ? opt.en : opt.fa}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              {isEn ? 'Filter Date Field' : 'مبنای تاریخ فیلتر'}
            </label>
            <select
              value={cfg.dateField}
              onChange={(e) =>
                onChange({
                  ...cfg,
                  dateField: e.target.value === 'lastResponse' ? 'lastResponse' : 'created',
                })
              }
              className={inputClass}
            >
              <option value="created">{isEn ? 'Ticket Created Date' : 'تاریخ ثبت تیکت'}</option>
              <option value="lastResponse">{isEn ? 'Last Response / Activity' : 'تاریخ آخرین پاسخ / فعالیت'}</option>
            </select>
          </div>
        </div>

        {cfg.dateRangePreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-medium mb-1">{isEn ? 'From Date' : 'از تاریخ'}</label>
              <input
                type="date"
                value={cfg.dateFrom || ''}
                onChange={(e) => onChange({ ...cfg, dateFrom: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{isEn ? 'To Date' : 'تا تاریخ'}</label>
              <input
                type="date"
                value={cfg.dateTo || ''}
                onChange={(e) => onChange({ ...cfg, dateTo: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        )}
      </div>

      {/* 2. Ticket Filters & Scope */}
      <div className={cardClass}>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-cyan-400" />
          <h3 className="font-bold text-sm">
            {isEn ? 'Ticket Scope & Filtering' : 'فیلترها و محدوده تیکت‌ها'}
          </h3>
          <FieldInfoTooltip
            title={isEn ? 'Ticket Filtering Scope' : 'فیلترهای محدوده تیکت‌ها'}
            whatIsIt={
              isEn
                ? 'Restricts the emailed report to specific technicians, statuses, priorities, groups, or SLA conditions.'
                : 'گزارش ایمیلی را به کارشناسان، وضعیت‌ها، اولویت‌ها، گروه‌ها یا شرایط خاص SLA محدود می‌کند.'
            }
            whyNeeded={
              isEn
                ? 'Allows sending focused reports per support team or escalating only overdue and unassigned tickets.'
                : 'امکان ارسال گزارش اختصاصی برای هر تیم پشتیبانی یا هشدار سریع برای تیکت‌های دارای تاخیر و بدون کارشناس را فراهم می‌کند.'
            }
            example={
              isEn
                ? 'Enable "Overdue Only" + "Hide Closed" for daily SLA escalation.'
                : 'فعال کردن «فقط دارای تاخیر SLA» و «مخفی کردن بسته‌شده‌ها» برای گزارش روزانه پیگیری.'
            }
            isEn={isEn}
            isLightMode={isLightMode}
          />
        </div>

        {facetsWarning && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px]">
            {facetsWarning}
          </div>
        )}

        {/* Quick Boolean Toggles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              { key: 'hideClosed', en: 'Open/Active Only', fa: 'فقط تیکت‌های باز' },
              { key: 'overdueOnly', en: 'Overdue Only', fa: 'فقط دارای تاخیر SLA' },
              { key: 'unassignedOnly', en: 'Unassigned Only', fa: 'فقط بدون کارشناس' },
              { key: 'unansweredOnly', en: 'Unanswered Only', fa: 'فقط بی‌پاسخ' },
            ] as const
          ).map((flag) => {
            const active = Boolean(cfg[flag.key]);
            return (
              <button
                key={flag.key}
                type="button"
                onClick={() => onChange({ ...cfg, [flag.key]: !active })}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-violet-500/20 border-violet-500/50 text-violet-300'
                    : isLightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {active ? (
                  <CheckSquare className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                ) : (
                  <Square className="w-3.5 h-3.5 opacity-50 shrink-0" />
                )}
                <span className="truncate">{isEn ? flag.en : flag.fa}</span>
              </button>
            );
          })}
        </div>

        {/* Keyword search + Max rows */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium mb-1">
              {isEn ? 'Keyword Filter (Optional)' : 'فیلتر کلیدواژه در موضوع / متن (اختیاری)'}
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={cfg.search || ''}
                onChange={(e) => onChange({ ...cfg, search: e.target.value })}
                placeholder={isEn ? 'e.g. VPN, Printer, Exchange...' : 'مثلاً: شبکه، ایمیل، چاپگر...'}
                className={`${inputClass} ps-8`}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              {isEn ? 'Max Tickets in Attachment' : 'حداکثر ردیف تیکت در پیوست'}
            </label>
            <input
              type="number"
              min={10}
              max={300}
              value={cfg.maxTicketRows ?? 60}
              onChange={(e) =>
                onChange({
                  ...cfg,
                  maxTicketRows: Math.min(300, Math.max(10, Number(e.target.value) || 60)),
                })
              }
              className={inputClass}
            />
          </div>
        </div>

        {/* Technicians Selector */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-violet-400" />
              <span>
                {isEn
                  ? `Filter by Technicians (${(cfg.technicians || []).length || 'All'})`
                  : `فیلتر بر اساس کارشناسان (${(cfg.technicians || []).length || 'همه'})`}
              </span>
            </label>
            {(cfg.technicians || []).length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ ...cfg, technicians: [] })}
                className="text-[11px] text-rose-400 hover:underline cursor-pointer"
              >
                {isEn ? 'Clear' : 'پاک کردن'}
              </button>
            )}
          </div>

          {facets.technicians.length > 0 ? (
            <div className="flex items-center gap-1.5 flex-wrap max-h-28 overflow-y-auto p-2 rounded-lg border border-slate-800/60 bg-black/15">
              {facets.technicians.map((t) => {
                const selected = (cfg.technicians || []).includes(t.name);
                return (
                  <button
                    key={t.id || t.name}
                    type="button"
                    onClick={() => toggleMultiItem('technicians', t.name)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                      selected
                        ? 'bg-violet-600 text-white border-violet-400'
                        : isLightMode
                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={manualTech}
                onChange={(e) => setManualTech(e.target.value)}
                placeholder={isEn ? 'Type technician name & add...' : 'نام کارشناس را تایپ و اضافه کنید...'}
                className={inputClass}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && manualTech.trim()) {
                    e.preventDefault();
                    toggleMultiItem('technicians', manualTech.trim());
                    setManualTech('');
                  }
                }}
              />
              <button
                type="button"
                onClick={() => {
                  if (manualTech.trim()) {
                    toggleMultiItem('technicians', manualTech.trim());
                    setManualTech('');
                  }
                }}
                className="px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {(cfg.technicians || []).length > 0 && facets.technicians.length === 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {(cfg.technicians || []).map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 text-[11px] border border-violet-500/35"
                >
                  <span>{name}</span>
                  <button
                    type="button"
                    onClick={() => toggleMultiItem('technicians', name)}
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Statuses & Priorities Pickers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold block">
              {isEn
                ? `Statuses (${(cfg.statuses || []).length || 'All'})`
                : `وضعیت‌ها (${(cfg.statuses || []).length || 'همه'})`}
            </label>
            {facets.statuses.length > 0 ? (
              <div className="flex items-center gap-1.5 flex-wrap max-h-24 overflow-y-auto p-2 rounded-lg border border-slate-800/60 bg-black/15">
                {facets.statuses.map((s) => {
                  const sel = (cfg.statuses || []).includes(s.name);
                  return (
                    <button
                      key={s.id || s.name}
                      type="button"
                      onClick={() => toggleMultiItem('statuses', s.name)}
                      className={`px-2 py-0.5 rounded-md text-[11px] border cursor-pointer ${
                        sel
                          ? 'bg-cyan-600 text-white border-cyan-400'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={manualStatus}
                  onChange={(e) => setManualStatus(e.target.value)}
                  placeholder={isEn ? 'e.g. Open, In Progress...' : 'مثلاً: Open، در حال بررسی...'}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (manualStatus.trim()) {
                      toggleMultiItem('statuses', manualStatus.trim());
                      setManualStatus('');
                    }
                  }}
                  className="px-2.5 py-2 rounded-lg bg-cyan-600 text-white text-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold block">
              {isEn
                ? `Priorities (${(cfg.priorities || []).length || 'All'})`
                : `اولویت‌ها (${(cfg.priorities || []).length || 'همه'})`}
            </label>
            {facets.priorities.length > 0 ? (
              <div className="flex items-center gap-1.5 flex-wrap max-h-24 overflow-y-auto p-2 rounded-lg border border-slate-800/60 bg-black/15">
                {facets.priorities.map((p) => {
                  const sel = (cfg.priorities || []).includes(p.name);
                  return (
                    <button
                      key={p.id || p.name}
                      type="button"
                      onClick={() => toggleMultiItem('priorities', p.name)}
                      className={`px-2 py-0.5 rounded-md text-[11px] border cursor-pointer ${
                        sel
                          ? 'bg-amber-600 text-white border-amber-400'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400 py-2">
                {isEn
                  ? 'All priority levels will be included automatically.'
                  : 'تمامی سطوح اولویت به صورت خودکار در گزارش لحاظ می‌شوند.'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Report Sections & Attachments */}
      <div className={cardClass}>
        <h3 className="font-bold text-sm">
          {isEn ? 'Included Report Sections & Attachments' : 'بخش‌های گزارش و فایل‌های پیوست'}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {SECTION_ITEMS.map((item) => {
            const active = Boolean(cfg.sections[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  onChange({
                    ...cfg,
                    sections: { ...cfg.sections, [item.key]: !active },
                  })
                }
                className={`p-3 rounded-xl border text-start flex items-start gap-2.5 transition cursor-pointer ${
                  active
                    ? isLightMode
                      ? 'bg-violet-50 border-violet-300 text-violet-950'
                      : 'bg-violet-950/30 border-violet-500/45 text-white'
                    : isLightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-slate-950/40 border-slate-800 text-slate-400'
                }`}
              >
                {active ? (
                  <CheckSquare className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold">{isEn ? item.en : item.fa}</div>
                  <div className="text-[11px] opacity-75 mt-0.5">{isEn ? item.descEn : item.descFa}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Attachments & Management Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/50">
          <button
            type="button"
            onClick={() => onChange({ ...cfg, attachHtml: !(cfg.attachHtml !== false) })}
            className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold cursor-pointer ${
              cfg.attachHtml !== false
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950/40 border-slate-800 text-slate-400'
            }`}
          >
            <FileCode2 className="w-4 h-4 shrink-0" />
            <span>
              {isEn ? 'Attach Standalone HTML Report' : 'پیوست فایل گزارش کامل HTML'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...cfg, attachCsv: !cfg.attachCsv })}
            className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold cursor-pointer ${
              cfg.attachCsv
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950/40 border-slate-800 text-slate-400'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>
              {isEn ? 'Attach Excel-Compatible CSV' : 'پیوست فایل اکسل / CSV تیکت‌ها'}
            </span>
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {isEn ? 'Executive Note in Email Header (Optional)' : 'یادداشت مدیریتی در ابتدای ایمیل (اختیاری)'}
          </label>
          <textarea
            rows={2}
            value={cfg.notes || ''}
            onChange={(e) => onChange({ ...cfg, notes: e.target.value })}
            placeholder={
              isEn
                ? 'Optional context note for management recipients...'
                : 'یادداشت توضیحی اختیاری جهت نمایش در بالای گزارش ایمیل...'
            }
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
};
