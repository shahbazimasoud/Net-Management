import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Clock,
  Columns,
  Crown,
  Flame,
  ListFilter,
  Medal,
  RotateCcw,
  Search,
  ShieldCheck,
  TrendingDown,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  HomeSdpConnectorOption,
  HomeWidgetChartMode,
  HomeWidgetConfig,
  HomeWidgetId,
  ManageEngineSdpDateRangePreset,
  SdpCompetitiveWidgetBaseData,
  SdpFirstResponseSlaWidgetData,
  SdpMostResolvedWidgetData,
  SdpQueueStatusCompetitionWidgetData,
  SdpReopenedTicketsWidgetData,
  SdpResolutionSpeedWidgetData,
  SdpTechnicianArenaWidgetData,
  SdpWidgetOptionItem,
} from '../../types';
import {
  getSdpPresetLabel,
  SDP_COMPETITIVE_TIMEFRAMES,
  SDP_TIMEFRAME_PRESETS,
} from '../../utils/sdpDatePresets';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import {
  HomeBarChart,
  HomeChartDatum,
  HomeColumnChart,
  HomeDonutChart,
  HomeKpiHero,
} from './HomeDashboardCharts';

export const SDP_COMPETITIVE_WIDGET_IDS = new Set<HomeWidgetId>([
  'sdp_queue_status_competition',
  'sdp_resolution_speed',
  'sdp_most_resolved',
  'sdp_reopened_tickets',
  'sdp_first_response_sla',
  'sdp_technician_arena',
]);

export function isSdpCompetitiveWidgetId(widgetId: HomeWidgetId | string): boolean {
  return SDP_COMPETITIVE_WIDGET_IDS.has(widgetId as HomeWidgetId);
}

export interface SdpWidgetColumnDef {
  key: string;
  labelEn: string;
  labelFa: string;
}

export const SDP_WIDGET_COLUMN_DEFS: Record<string, SdpWidgetColumnDef[]> = {
  sdp_queue_status_competition: [
    { key: 'rank', labelEn: 'Rank (#)', labelFa: 'رتبه (#)' },
    { key: 'badge', labelEn: 'Status Indicator', labelFa: 'نشان وضعیت' },
    { key: 'statuses', labelEn: 'Status Breakdown', labelFa: 'تفکیک وضعیت‌ها' },
    { key: 'overdue', labelEn: 'SLA Overdue', labelFa: 'تاخیر SLA' },
    { key: 'total', labelEn: 'Ticket Count', labelFa: 'تعداد تیکت' },
  ],
  sdp_resolution_speed: [
    { key: 'rank', labelEn: 'Rank (#)', labelFa: 'رتبه (#)' },
    { key: 'badge', labelEn: 'Speed Indicator', labelFa: 'نشان سرعت' },
    { key: 'samples', labelEn: 'Sample Count', labelFa: 'تعداد تیکت' },
    { key: 'avg', labelEn: 'Avg Resolve Time', labelFa: 'میانگین حل' },
    { key: 'median', labelEn: 'Median Time', labelFa: 'میانه زمان' },
    { key: 'min', labelEn: 'Fastest Ticket', labelFa: 'حداقل زمان' },
    { key: 'sla', labelEn: 'SLA %', labelFa: 'نرخ SLA' },
  ],
  sdp_most_resolved: [
    { key: 'rank', labelEn: 'Rank (#)', labelFa: 'رتبه (#)' },
    { key: 'badge', labelEn: 'Top Indicator', labelFa: 'نشان برتر' },
    { key: 'resolved', labelEn: 'Resolved Count', labelFa: 'تعداد حل‌شده' },
    { key: 'share', labelEn: 'Share %', labelFa: 'سهم درصد' },
    { key: 'sla', labelEn: 'SLA %', labelFa: 'نرخ SLA' },
    { key: 'avg_time', labelEn: 'Avg Resolve Time', labelFa: 'میانگین زمان حل' },
  ],
  sdp_reopened_tickets: [
    { key: 'rank', labelEn: 'Rank (#)', labelFa: 'رتبه (#)' },
    { key: 'badge', labelEn: 'Quality Indicator', labelFa: 'نشان کیفیت' },
    { key: 'reopened', labelEn: 'Reopened Count', labelFa: 'تعداد بازگشایی' },
    { key: 'rate', labelEn: 'Reopen Rate %', labelFa: 'نرخ بازگشایی' },
    { key: 'handled', labelEn: 'Evaluated Tickets', labelFa: 'تیکت بررسی‌شده' },
    { key: 'ticket_ids', labelEn: 'Ticket IDs', labelFa: 'شماره تیکت‌ها' },
  ],
  sdp_first_response_sla: [
    { key: 'rank', labelEn: 'Rank (#)', labelFa: 'رتبه (#)' },
    { key: 'badge', labelEn: 'SLA Indicator', labelFa: 'نشان SLA' },
    { key: 'sla_pct', labelEn: 'SLA On-Time %', labelFa: 'نرخ انطباق SLA' },
    { key: 'first_response', labelEn: 'Avg 1st Response', labelFa: 'میانگین پاسخ اول' },
    { key: 'total', labelEn: 'Assigned Tickets', labelFa: 'کل تیکت‌ها' },
    { key: 'breached', labelEn: 'Breached Count', labelFa: 'تعداد نقض' },
  ],
  sdp_technician_arena: [
    { key: 'rank', labelEn: 'Rank (#)', labelFa: 'رتبه (#)' },
    { key: 'badge', labelEn: 'Top Badge', labelFa: 'نشان برتر' },
    { key: 'resolved', labelEn: 'Resolved', labelFa: 'حل‌شده' },
    { key: 'avg_time', labelEn: 'Avg Resolve Time', labelFa: 'میانگین زمان' },
    { key: 'sla', labelEn: 'SLA %', labelFa: 'نرخ SLA' },
    { key: 'reopened', labelEn: 'Reopened', labelFa: 'بازگشایی' },
    { key: 'score', labelEn: 'Performance Score', labelFa: 'امتیاز عملکرد' },
  ],
};

export function getEffectiveSdpVisibleColumns(
  widgetId: HomeWidgetId | string,
  configured?: string[]
): Set<string> {
  const defs = SDP_WIDGET_COLUMN_DEFS[widgetId] || [];
  const validKeys = new Set(defs.map((d) => d.key));
  if (Array.isArray(configured) && configured.length > 0) {
    const picked = configured.filter((k) => validKeys.has(k));
    if (picked.length > 0) return new Set(picked);
  }
  return new Set(defs.map((d) => d.key));
}

export function resolveDefaultSdpWidgetTimeframe(
  widgetId: HomeWidgetId | string
): ManageEngineSdpDateRangePreset {
  switch (widgetId) {
    case 'sdp_queue_status_competition':
    case 'sdp_resolution_speed':
      return 'all';
    case 'sdp_reopened_tickets':
      return '30d';
    case 'sdp_most_resolved':
    case 'sdp_first_response_sla':
    case 'sdp_technician_arena':
    default:
      return '7d';
  }
}

export function formatSdpDurationMs(
  ms: number | null | undefined,
  isEn: boolean
): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return '—';
  }
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) {
    return isEn ? `${totalSec}s` : `${totalSec} ثانیه`;
  }
  const totalMin = Math.floor(totalSec / 60);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) {
    return isEn ? `${days}d ${hours}h` : `${days}ر ${hours}س`;
  }
  if (hours > 0) {
    return isEn ? `${hours}h ${mins}m` : `${hours}س ${mins}د`;
  }
  return isEn ? `${mins}m` : `${mins} دقیقه`;
}

function formatNum(val: number, isEn: boolean): string {
  return Number(val || 0).toLocaleString(isEn ? 'en-US' : 'fa-IR');
}

const CHART_PALETTE = [
  '#4F46E5',
  '#0891B2',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#0D9488',
  '#3B82F6',
];

function RankIndicator({
  rank,
  podium,
  isLightMode,
}: {
  rank: number;
  podium?: boolean;
  isLightMode: boolean;
}) {
  if (podium && rank === 1) {
    return (
      <span
        className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-amber-500/15 text-amber-500 border border-amber-500/35 shrink-0"
        title="#1"
      >
        <Crown className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (podium && rank === 2) {
    return (
      <span
        className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-400/15 text-slate-400 border border-slate-400/35 shrink-0"
        title="#2"
      >
        <Medal className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (podium && rank === 3) {
    return (
      <span
        className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-orange-500/15 text-orange-500 border border-orange-500/35 shrink-0"
        title="#3"
      >
        <Award className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center justify-center w-6 h-6 rounded-md border font-mono tabular-nums text-[11px] font-bold shrink-0 ${
        isLightMode
          ? 'bg-slate-100 border-slate-200 text-slate-600'
          : 'bg-slate-800/80 border-slate-700 text-slate-400'
      }`}
    >
      {rank}
    </span>
  );
}

function CompetitiveCallout({
  kind,
  isEn,
}: {
  kind:
    | 'leader_1'
    | 'leader_2'
    | 'leader_3'
    | 'champion'
    | 'podium_2'
    | 'podium_3'
    | 'fastest'
    | 'clean'
    | 'slowest'
    | 'offender'
    | 'breach_risk'
    | 'low_output'
    | 'top_heavy'
    | 'attention'
    | 'normal';
  isEn: boolean;
}) {
  if (kind === 'normal') return null;

  switch (kind) {
    case 'champion':
    case 'leader_1':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-500 whitespace-nowrap shrink-0">
          <Trophy className="w-3 h-3" />
          <span>{isEn ? 'Top #1' : 'برتر اول'}</span>
        </span>
      );
    case 'podium_2':
    case 'leader_2':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 whitespace-nowrap shrink-0">
          <Medal className="w-3 h-3" />
          <span>{isEn ? '#2 Performer' : 'رتبه دوم'}</span>
        </span>
      );
    case 'podium_3':
    case 'leader_3':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-400 whitespace-nowrap shrink-0">
          <Award className="w-3 h-3" />
          <span>{isEn ? '#3 Performer' : 'رتبه سوم'}</span>
        </span>
      );
    case 'fastest':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-500 whitespace-nowrap shrink-0">
          <Zap className="w-3 h-3" />
          <span>{isEn ? 'Fastest' : 'سریع‌ترین'}</span>
        </span>
      );
    case 'clean':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500 whitespace-nowrap shrink-0">
          <ShieldCheck className="w-3 h-3" />
          <span>{isEn ? 'Clean' : 'سالم'}</span>
        </span>
      );
    case 'slowest':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3 h-3" />
          <span>{isEn ? 'Slowest' : 'کندترین'}</span>
        </span>
      );
    case 'offender':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3 h-3" />
          <span>{isEn ? 'Highest Reopens' : 'بیشترین بازگشایی'}</span>
        </span>
      );
    case 'breach_risk':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3 h-3" />
          <span>{isEn ? 'SLA Risk' : 'ریسک SLA'}</span>
        </span>
      );
    case 'low_output':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-500 whitespace-nowrap shrink-0">
          <TrendingDown className="w-3 h-3" />
          <span>{isEn ? 'Lowest' : 'کمترین'}</span>
        </span>
      );
    case 'top_heavy':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-500 whitespace-nowrap shrink-0">
          <Flame className="w-3 h-3" />
          <span>{isEn ? 'Heaviest Queue' : 'پربارترین صف'}</span>
        </span>
      );
    case 'attention':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-500 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3 h-3" />
          <span>{isEn ? 'Needs Focus' : 'نیازمند پیگیری'}</span>
        </span>
      );
    default:
      return null;
  }
}

interface SdpCompetitiveWidgetBodyProps {
  widget: HomeWidgetConfig;
  data: any;
  isLightMode: boolean;
  isEn: boolean;
  canJumpSdp: boolean;
  onDrillDown?: () => void;
}

export const SdpCompetitiveWidgetBody: React.FC<SdpCompetitiveWidgetBodyProps> = ({
  widget,
  data,
  isLightMode,
  isEn,
  canJumpSdp,
  onDrillDown,
}) => {
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const rowHover = isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/45';
  const dividerClass = isLightMode ? 'divide-slate-100' : 'divide-slate-800/75';
  const trackBg = isLightMode ? 'bg-slate-200/80' : 'bg-slate-800';
  const jumpProps = canJumpSdp && onDrillDown ? { onClick: onDrillDown } : {};
  const visibleCols = useMemo(
    () => getEffectiveSdpVisibleColumns(widget.widgetId, widget.sdpVisibleColumns),
    [widget.widgetId, widget.sdpVisibleColumns]
  );
  const hasCol = (colKey: string) => visibleCols.has(colKey);

  const renderMetaFooter = (base: SdpCompetitiveWidgetBaseData, extraLabel?: string) => (
    <div
      className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono tabular-nums ${
        isLightMode ? 'border-slate-200/80 text-slate-500' : 'border-slate-800 text-slate-400'
      }`}
    >
      <span className="truncate">
        {getSdpPresetLabel(base.timeframe, isEn)}
        {base.selectedTechnicians.length > 0
          ? isEn
            ? ` · ${base.selectedTechnicians.length} selected`
            : ` · ${formatNum(base.selectedTechnicians.length, false)} کارشناس منتخب`
          : isEn
          ? ' · All Technicians'
          : ' · همه کارشناسان'}
        {extraLabel ? ` · ${extraLabel}` : ''}
      </span>
      <span className="shrink-0">
        {isEn
          ? `${formatNum(base.scannedCount, true)} scanned${base.truncated ? '+' : ''}`
          : `${formatNum(base.scannedCount, false)}${base.truncated ? '+' : ''} تیکت بررسی‌شده`}
      </span>
    </div>
  );

  // =========================================================================
  // 1. STAFF QUEUE & SELECTED STATUSES MONITOR
  // =========================================================================
  if (widget.widgetId === 'sdp_queue_status_competition') {
    const d = data as SdpQueueStatusCompetitionWidgetData;
    const rows = d.technicians || [];
    const maxTotal = Math.max(1, ...rows.map((r) => r.total));

    const statusLabel =
      d.selectedStatuses.length > 0
        ? d.selectedStatuses.slice(0, 3).join('، ') +
          (d.selectedStatuses.length > 3 ? ` (+${d.selectedStatuses.length - 3})` : '')
        : isEn
        ? 'All Open / Active'
        : 'تمامی وضعیت‌های باز';

    if (widget.chartMode === 'bar') {
      const barItems: HomeChartDatum[] = rows.map((r, i) => {
        const subEn: string[] = [];
        const subFa: string[] = [];
        if (hasCol('overdue')) {
          subEn.push(`${r.overdueCount} overdue`);
          subFa.push(`${formatNum(r.overdueCount, false)} تاخیر SLA`);
        }
        if (hasCol('statuses') && r.statusBreakdown.length > 0) {
          subEn.push(r.statusBreakdown.slice(0, 2).map((s) => `${s.name}:${s.count}`).join(' '));
          subFa.push(
            r.statusBreakdown.slice(0, 2).map((s) => `${s.name}:${formatNum(s.count, false)}`).join(' ')
          );
        }
        return {
          key: r.key,
          labelEn: r.technicianName,
          labelFa: r.technicianName,
          value: r.total,
          color:
            r.badge === 'top_heavy'
              ? '#D97706'
              : r.overdueCount > 0
              ? '#E11D48'
              : r.badge === 'clean'
              ? '#10B981'
              : CHART_PALETTE[i % CHART_PALETTE.length],
          subLabelEn: subEn.join(' · ') || undefined,
          subLabelFa: subFa.join(' · ') || undefined,
        };
      });
      return (
        <div className="space-y-3">
          <div className={`text-[11px] flex flex-wrap items-center justify-between gap-2 ${textMuted}`}>
            <span className="truncate font-medium">{statusLabel}</span>
            <span className="font-mono tabular-nums font-bold text-indigo-500">
              {formatNum(d.totalMatchingTickets, isEn)} {isEn ? 'tickets' : 'تیکت'}
            </span>
          </div>
          <HomeBarChart
            items={barItems}
            isLightMode={isLightMode}
            isEn={isEn}
            emptyLabelEn="No tickets matched selected statuses & technicians"
            emptyLabelFa="تیکتی مطابق وضعیت‌ها و کارشناسان انتخابی یافت نشد"
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d)}
        </div>
      );
    }

    if (widget.chartMode === 'donut') {
      const donutItems: HomeChartDatum[] = rows
        .filter((r) => r.total > 0)
        .slice(0, 8)
        .map((r, i) => ({
          key: r.key,
          labelEn: r.technicianName,
          labelFa: r.technicianName,
          value: r.total,
          color:
            r.badge === 'top_heavy'
              ? '#D97706'
              : r.overdueCount > 0
              ? '#E11D48'
              : CHART_PALETTE[i % CHART_PALETTE.length],
        }));
      return (
        <div className="space-y-3">
          <HomeDonutChart
            items={donutItems}
            centerValue={d.totalMatchingTickets}
            centerLabelEn="Queue"
            centerLabelFa="صف تیکت"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d, statusLabel)}
        </div>
      );
    }

    if (widget.chartMode === 'table') {
      return (
        <div className="space-y-3">
          <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${textMuted}`}>
            <span className="truncate">
              {isEn ? 'Statuses:' : 'وضعیت‌ها:'} <strong className={textPrimary}>{statusLabel}</strong>
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <span>
                {isEn ? 'Queue:' : 'کل صف:'}{' '}
                <strong className={textPrimary}>{formatNum(d.totalMatchingTickets, isEn)}</strong>
              </span>
              {hasCol('overdue') && (
                <span className={d.overdueCount > 0 ? 'text-rose-500 font-semibold' : textMuted}>
                  {isEn ? 'Overdue:' : 'تاخیر SLA:'} <strong>{formatNum(d.overdueCount, isEn)}</strong>
                </span>
              )}
            </div>
          </div>

          {rows.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn
                ? 'No technician queue records matched these filters.'
                : 'رکوردی مطابق وضعیت‌ها و کارشناسان انتخابی یافت نشد.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    {hasCol('rank') && <th className="py-1.5 px-1.5 text-start w-8">#</th>}
                    <th className="py-1.5 px-1.5 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                    {hasCol('statuses') && (
                      <th className="py-1.5 px-1.5 text-start">{isEn ? 'Statuses' : 'تفکیک وضعیت'}</th>
                    )}
                    {hasCol('overdue') && (
                      <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Overdue' : 'تاخیر SLA'}</th>
                    )}
                    {hasCol('total') && (
                      <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Tickets' : 'تیکت'}</th>
                    )}
                  </tr>
                </thead>
                <tbody className={`divide-y ${dividerClass}`}>
                  {rows.map((r) => (
                    <tr
                      key={r.key}
                      {...jumpProps}
                      className={`${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}
                    >
                      {hasCol('rank') && (
                        <td className="py-1.5 px-1.5">
                          <RankIndicator rank={r.rank} isLightMode={isLightMode} />
                        </td>
                      )}
                      <td className="py-1.5 px-1.5 max-w-[160px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`font-semibold truncate ${textPrimary}`}>{r.technicianName}</span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                      </td>
                      {hasCol('statuses') && (
                        <td className={`py-1.5 px-1.5 text-[10px] ${textMuted}`}>
                          {r.statusBreakdown.length > 0
                            ? r.statusBreakdown
                                .slice(0, 4)
                                .map((sb) => `${sb.name}: ${formatNum(sb.count, isEn)}`)
                                .join(' · ')
                            : '—'}
                        </td>
                      )}
                      {hasCol('overdue') && (
                        <td
                          className={`py-1.5 px-1.5 text-end font-mono tabular-nums font-semibold ${
                            r.overdueCount > 0 ? 'text-rose-500' : textMuted
                          }`}
                        >
                          {formatNum(r.overdueCount, isEn)}
                        </td>
                      )}
                      {hasCol('total') && (
                        <td
                          className={`py-1.5 px-1.5 text-end font-mono tabular-nums font-bold ${
                            r.total === 0 ? 'text-emerald-500' : textPrimary
                          }`}
                        >
                          {formatNum(r.total, isEn)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {renderMetaFooter(d)}
        </div>
      );
    }

    return (
      <div className="space-y-2.5">
        <HomeKpiHero
          stats={[
            {
              key: 'matched',
              labelEn: 'Matching Queue',
              labelFa: 'تیکت‌های صف',
              value: d.totalMatchingTickets,
              color: '#4F46E5',
              onClick: canJumpSdp ? onDrillDown : undefined,
            },
            {
              key: 'overdue',
              labelEn: 'SLA Overdue',
              labelFa: 'تاخیر SLA',
              value: d.overdueCount,
              color: d.overdueCount > 0 ? '#DC2626' : '#16A34A',
              onClick: canJumpSdp ? onDrillDown : undefined,
            },
            {
              key: 'techs',
              labelEn: 'Technicians',
              labelFa: 'کارشناسان',
              value: rows.length,
            },
          ]}
          isLightMode={isLightMode}
          isEn={isEn}
        />

        {rows.length === 0 ? (
          <div className={`py-6 text-center text-xs ${textMuted}`}>
            {isEn
              ? 'No technician queue records matched these filters.'
              : 'رکوردی مطابق وضعیت‌ها و کارشناسان انتخابی یافت نشد.'}
          </div>
        ) : (
          <div className={`divide-y ${dividerClass}`}>
            {rows.slice(0, 8).map((r) => {
              const barPct = r.total > 0 ? Math.max(4, Math.round((r.total / maxTotal) * 100)) : 0;
              const barColor =
                r.badge === 'top_heavy'
                  ? '#D97706'
                  : r.overdueCount > 0
                  ? '#E11D48'
                  : r.total === 0
                  ? '#10B981'
                  : '#4F46E5';
              return (
                <div
                  key={r.key}
                  {...jumpProps}
                  className={`py-2 px-1.5 rounded-md transition ${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      {hasCol('rank') && <RankIndicator rank={r.rank} isLightMode={isLightMode} />}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`text-xs font-semibold truncate ${textPrimary}`}>
                            {r.technicianName}
                          </span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                        {hasCol('statuses') && r.statusBreakdown.length > 0 && (
                          <div className={`text-[10px] truncate ${textMuted}`}>
                            {r.statusBreakdown
                              .slice(0, 4)
                              .map((sb) => `${sb.name}: ${formatNum(sb.count, isEn)}`)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums text-xs">
                      {hasCol('overdue') && r.overdueCount > 0 && (
                        <span className="text-[11px] text-rose-500 font-semibold">
                          !{formatNum(r.overdueCount, isEn)} SLA
                        </span>
                      )}
                      {hasCol('total') && (
                        <span className={`text-sm font-bold ${r.total === 0 ? 'text-emerald-500' : textPrimary}`}>
                          {formatNum(r.total, isEn)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className={`mt-1.5 h-1.5 w-full rounded-sm overflow-hidden ${trackBg}`}>
                    <div
                      className="h-full rounded-sm transition-all"
                      style={{ width: `${barPct}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {renderMetaFooter(d)}
      </div>
    );
  }

  // =========================================================================
  // 2. RESOLUTION TIMING (SUBMIT -> RESOLVED OVER LAST N TICKETS)
  // =========================================================================
  if (widget.widgetId === 'sdp_resolution_speed') {
    const d = data as SdpResolutionSpeedWidgetData;
    const rows = d.technicians || [];
    const maxAvg = Math.max(1, ...rows.map((r) => r.avgResolutionMs ?? 0));
    const scopeText =
      d.recentScope === 'overall'
        ? isEn
          ? `Last ${d.recentTicketCount} overall`
          : `${formatNum(d.recentTicketCount, false)} تیکت آخر تیم`
        : isEn
        ? `Last ${d.recentTicketCount} / tech`
        : `${formatNum(d.recentTicketCount, false)} تیکت آخر هر کارشناس`;

    if (widget.chartMode === 'bar') {
      const barItems: HomeChartDatum[] = rows
        .filter((r) => r.avgResolutionMs !== null)
        .map((r) => {
          const subEn: string[] = [];
          const subFa: string[] = [];
          if (hasCol('samples')) {
            subEn.push(`${r.resolvedSampleCount} tickets`);
            subFa.push(`${formatNum(r.resolvedSampleCount, false)} تیکت`);
          }
          if (hasCol('median')) {
            subEn.push(`Median ${formatSdpDurationMs(r.medianResolutionMs, true)}`);
            subFa.push(`میانه ${formatSdpDurationMs(r.medianResolutionMs, false)}`);
          }
          if (hasCol('sla')) {
            subEn.push(`SLA ${r.slaOnTimePct ?? '—'}%`);
            subFa.push(`SLA ${r.slaOnTimePct ?? '—'}%`);
          }
          return {
            key: r.key,
            labelEn: r.technicianName,
            labelFa: r.technicianName,
            value: Math.max(1, Math.round((r.avgResolutionMs || 0) / 60_000)),
            displayValue: formatSdpDurationMs(r.avgResolutionMs, isEn),
            color:
              r.badge === 'fastest' ? '#16A34A' : r.badge === 'slowest' ? '#E11D48' : '#0891B2',
            subLabelEn: subEn.join(' · ') || undefined,
            subLabelFa: subFa.join(' · ') || undefined,
          };
        });
      return (
        <div className="space-y-3">
          <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${textMuted}`}>
            <span>{scopeText}</span>
            <span>
              {isEn ? 'Team Avg:' : 'میانگین تیم:'}{' '}
              <strong className={textPrimary}>{formatSdpDurationMs(d.overallAvgMs, isEn)}</strong>
            </span>
          </div>
          <HomeBarChart
            items={barItems}
            isLightMode={isLightMode}
            isEn={isEn}
            emptyLabelEn="No resolved tickets with timing available"
            emptyLabelFa="تیکت حل‌شده‌ای با زمان ثبت و حل یافت نشد"
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d, scopeText)}
        </div>
      );
    }

    if (widget.chartMode === 'donut') {
      const donutItems: HomeChartDatum[] = rows
        .filter((r) => r.avgResolutionMs !== null)
        .slice(0, 8)
        .map((r, i) => ({
          key: r.key,
          labelEn: r.technicianName,
          labelFa: r.technicianName,
          value: Math.max(1, Math.round((r.avgResolutionMs || 0) / 60_000)),
          displayValue: formatSdpDurationMs(r.avgResolutionMs, isEn),
          color:
            r.badge === 'fastest'
              ? '#16A34A'
              : r.badge === 'slowest'
              ? '#E11D48'
              : CHART_PALETTE[i % CHART_PALETTE.length],
        }));
      return (
        <div className="space-y-3">
          <HomeDonutChart
            items={donutItems}
            centerValue={formatSdpDurationMs(d.overallAvgMs, isEn)}
            centerLabelEn="Avg Resolve"
            centerLabelFa="میانگین حل"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d, scopeText)}
        </div>
      );
    }

    const fastestRow = rows.find((r) => r.badge === 'fastest');
    const slowestRow = rows.find((r) => r.badge === 'slowest');

    if (widget.chartMode === 'table') {
      return (
        <div className="space-y-3">
          <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${textMuted}`}>
            <span>{scopeText}</span>
            <div className="flex items-center gap-3">
              <span>
                {isEn ? 'Avg:' : 'میانگین:'}{' '}
                <strong className={textPrimary}>{formatSdpDurationMs(d.overallAvgMs, isEn)}</strong>
              </span>
              <span>
                {isEn ? 'Median:' : 'میانه:'}{' '}
                <strong className={textPrimary}>{formatSdpDurationMs(d.overallMedianMs, isEn)}</strong>
              </span>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn ? 'No resolved tickets matched these filters.' : 'تیکت حل‌شده‌ای برای کارشناسان انتخابی یافت نشد.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    {hasCol('rank') && <th className="py-1.5 px-1.5 text-start w-8">#</th>}
                    <th className="py-1.5 px-1.5 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                    {hasCol('samples') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Count' : 'تعداد'}</th>}
                    {hasCol('avg') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Avg' : 'میانگین'}</th>}
                    {hasCol('median') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Median' : 'میانه'}</th>}
                    {hasCol('min') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Min' : 'حداقل'}</th>}
                    {hasCol('sla') && <th className="py-1.5 px-1.5 text-end font-mono">SLA</th>}
                  </tr>
                </thead>
                <tbody className={`divide-y ${dividerClass}`}>
                  {rows.map((r) => (
                    <tr key={r.key} {...jumpProps} className={`${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}>
                      {hasCol('rank') && (
                        <td className="py-1.5 px-1.5">
                          <RankIndicator rank={r.rank} podium isLightMode={isLightMode} />
                        </td>
                      )}
                      <td className="py-1.5 px-1.5 max-w-[160px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`font-semibold truncate ${textPrimary}`}>{r.technicianName}</span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                      </td>
                      {hasCol('samples') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {formatNum(r.resolvedSampleCount, isEn)}
                        </td>
                      )}
                      {hasCol('avg') && (
                        <td
                          className="py-1.5 px-1.5 text-end font-mono tabular-nums font-bold"
                          style={{
                            color: r.badge === 'fastest' ? '#16A34A' : r.badge === 'slowest' ? '#E11D48' : '#0891B2',
                          }}
                        >
                          {formatSdpDurationMs(r.avgResolutionMs, isEn)}
                        </td>
                      )}
                      {hasCol('median') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {formatSdpDurationMs(r.medianResolutionMs, isEn)}
                        </td>
                      )}
                      {hasCol('min') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {formatSdpDurationMs(r.fastestResolutionMs, isEn)}
                        </td>
                      )}
                      {hasCol('sla') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textPrimary}`}>
                          {r.slaOnTimePct ?? '—'}%
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {renderMetaFooter(d, scopeText)}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <HomeKpiHero
          stats={[
            {
              key: 'avg',
              labelEn: 'Team Avg',
              labelFa: 'میانگین حل',
              value: formatSdpDurationMs(d.overallAvgMs, isEn),
              color: '#0891B2',
              subLabelEn: `${d.evaluatedTicketsCount} evaluated`,
              subLabelFa: `${formatNum(d.evaluatedTicketsCount, false)} تیکت ارزیابی‌شده`,
            },
            {
              key: 'fastest',
              labelEn: 'Fastest Tech',
              labelFa: 'سریع‌ترین کارشناس',
              value: fastestRow ? formatSdpDurationMs(fastestRow.avgResolutionMs, isEn) : '—',
              color: '#16A34A',
              subLabelEn: fastestRow?.technicianName,
              subLabelFa: fastestRow?.technicianName,
            },
            {
              key: 'slowest',
              labelEn: 'Slowest Tech',
              labelFa: 'کندترین کارشناس',
              value: slowestRow ? formatSdpDurationMs(slowestRow.avgResolutionMs, isEn) : '—',
              color: slowestRow ? '#E11D48' : '#64748B',
              subLabelEn: slowestRow?.technicianName,
              subLabelFa: slowestRow?.technicianName,
            },
          ]}
          isLightMode={isLightMode}
          isEn={isEn}
        />

        {rows.length === 0 ? (
          <div className={`py-6 text-center text-xs ${textMuted}`}>
            {isEn
              ? 'No resolved tickets matched these filters.'
              : 'تیکت حل‌شده‌ای برای کارشناسان انتخابی یافت نشد.'}
          </div>
        ) : (
          <div className={`divide-y ${dividerClass}`}>
            {rows.slice(0, 8).map((r) => {
              const barPct =
                r.avgResolutionMs !== null
                  ? Math.max(5, Math.round((r.avgResolutionMs / maxAvg) * 100))
                  : 0;
              const barColor =
                r.badge === 'fastest'
                  ? '#16A34A'
                  : r.badge === 'slowest'
                  ? '#E11D48'
                  : '#0891B2';
              const metaPartsEn: string[] = [];
              const metaPartsFa: string[] = [];
              if (hasCol('samples')) {
                metaPartsEn.push(`${r.resolvedSampleCount} tickets`);
                metaPartsFa.push(`${formatNum(r.resolvedSampleCount, false)} تیکت`);
              }
              if (hasCol('min')) {
                metaPartsEn.push(`Min ${formatSdpDurationMs(r.fastestResolutionMs, true)}`);
                metaPartsFa.push(`حداقل ${formatSdpDurationMs(r.fastestResolutionMs, false)}`);
              }
              if (hasCol('sla')) {
                metaPartsEn.push(`SLA ${r.slaOnTimePct ?? '—'}%`);
                metaPartsFa.push(`SLA ${r.slaOnTimePct ?? '—'}%`);
              }
              return (
                <div
                  key={r.key}
                  {...jumpProps}
                  className={`py-2 px-1.5 rounded-md transition ${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      {hasCol('rank') && <RankIndicator rank={r.rank} podium isLightMode={isLightMode} />}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`text-xs font-semibold truncate ${textPrimary}`}>
                            {r.technicianName}
                          </span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                        {(metaPartsEn.length > 0 || metaPartsFa.length > 0) && (
                          <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
                            {isEn ? metaPartsEn.join(' · ') : metaPartsFa.join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>

                    {(hasCol('avg') || hasCol('median')) && (
                      <div className="text-end shrink-0 font-mono tabular-nums">
                        {hasCol('avg') && (
                          <div
                            className="text-xs sm:text-sm font-bold"
                            style={{ color: r.avgResolutionMs !== null ? barColor : undefined }}
                          >
                            {formatSdpDurationMs(r.avgResolutionMs, isEn)}
                          </div>
                        )}
                        {hasCol('median') && (
                          <div className={`text-[10px] ${textMuted}`}>
                            {isEn ? 'Med:' : 'میانه:'} {formatSdpDurationMs(r.medianResolutionMs, isEn)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {r.avgResolutionMs !== null && (
                    <div className={`mt-1.5 h-1.5 w-full rounded-sm overflow-hidden ${trackBg}`}>
                      <div
                        className="h-full rounded-sm transition-all"
                        style={{ width: `${barPct}%`, backgroundColor: barColor }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {renderMetaFooter(d, scopeText)}
      </div>
    );
  }

  // =========================================================================
  // 3. MOST RESOLVED TICKETS BY TECHNICIAN
  // =========================================================================
  if (widget.widgetId === 'sdp_most_resolved') {
    const d = data as SdpMostResolvedWidgetData;
    const rows = d.technicians || [];
    const maxRes = Math.max(1, ...rows.map((r) => r.resolvedCount));

    if (widget.chartMode === 'bar') {
      const barItems: HomeChartDatum[] = rows.map((r, i) => {
        const subEn: string[] = [];
        const subFa: string[] = [];
        if (hasCol('share')) {
          subEn.push(`${r.sharePct}% share`);
          subFa.push(`سهم ${r.sharePct}%`);
        }
        if (hasCol('sla')) {
          subEn.push(`SLA ${r.slaOnTimePct}%`);
          subFa.push(`SLA ${r.slaOnTimePct}%`);
        }
        if (hasCol('avg_time')) {
          subEn.push(`Avg ${formatSdpDurationMs(r.avgResolutionMs, true)}`);
          subFa.push(`میانگین ${formatSdpDurationMs(r.avgResolutionMs, false)}`);
        }
        return {
          key: r.key,
          labelEn: r.technicianName,
          labelFa: r.technicianName,
          value: r.resolvedCount,
          color:
            r.badge === 'leader_1'
              ? '#F59E0B'
              : r.badge === 'leader_2'
              ? '#94A3B8'
              : r.badge === 'leader_3'
              ? '#F97316'
              : r.badge === 'low_output'
              ? '#E11D48'
              : CHART_PALETTE[i % CHART_PALETTE.length],
          subLabelEn: subEn.join(' · ') || undefined,
          subLabelFa: subFa.join(' · ') || undefined,
        };
      });
      return (
        <div className="space-y-3">
          <HomeBarChart
            items={barItems}
            isLightMode={isLightMode}
            isEn={isEn}
            emptyLabelEn="No resolved tickets in selected timeframe"
            emptyLabelFa="تیکت حل‌شده‌ای در بازه انتخابی یافت نشد"
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d)}
        </div>
      );
    }

    if (widget.chartMode === 'donut') {
      const donutItems: HomeChartDatum[] = rows
        .filter((r) => r.resolvedCount > 0)
        .slice(0, 8)
        .map((r, i) => ({
          key: r.key,
          labelEn: r.technicianName,
          labelFa: r.technicianName,
          value: r.resolvedCount,
          color:
            r.badge === 'leader_1'
              ? '#F59E0B'
              : CHART_PALETTE[i % CHART_PALETTE.length],
        }));
      return (
        <div className="space-y-3">
          <HomeDonutChart
            items={donutItems}
            centerValue={d.totalResolvedInWindow}
            centerLabelEn="Resolved"
            centerLabelFa="حل‌شده"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d)}
        </div>
      );
    }

    if (widget.chartMode === 'table') {
      return (
        <div className="space-y-3">
          <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${textMuted}`}>
            <span>
              {isEn ? 'Resolved:' : 'کل حل‌شده:'}{' '}
              <strong className="text-emerald-500">{formatNum(d.totalResolvedInWindow, isEn)}</strong>
            </span>
            <span>
              {isEn ? 'Team Avg:' : 'میانگین هر کارشناس:'}{' '}
              <strong className={textPrimary}>{d.avgResolvedPerTech}</strong>
            </span>
          </div>

          {rows.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn ? 'No resolved tickets in selected timeframe.' : 'تیکت حل‌شده‌ای در این بازه ثبت نشده است.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    {hasCol('rank') && <th className="py-1.5 px-1.5 text-start w-8">#</th>}
                    <th className="py-1.5 px-1.5 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                    {hasCol('resolved') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Resolved' : 'حل‌شده'}</th>}
                    {hasCol('share') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Share' : 'سهم'}</th>}
                    {hasCol('sla') && <th className="py-1.5 px-1.5 text-end font-mono">SLA</th>}
                    {hasCol('avg_time') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Avg Time' : 'میانگین'}</th>}
                  </tr>
                </thead>
                <tbody className={`divide-y ${dividerClass}`}>
                  {rows.map((r) => (
                    <tr key={r.key} {...jumpProps} className={`${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}>
                      {hasCol('rank') && (
                        <td className="py-1.5 px-1.5">
                          <RankIndicator rank={r.rank} podium isLightMode={isLightMode} />
                        </td>
                      )}
                      <td className="py-1.5 px-1.5 max-w-[160px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`font-semibold truncate ${textPrimary}`}>{r.technicianName}</span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                      </td>
                      {hasCol('resolved') && (
                        <td className="py-1.5 px-1.5 text-end font-mono tabular-nums font-bold text-emerald-500">
                          {formatNum(r.resolvedCount, isEn)}
                        </td>
                      )}
                      {hasCol('share') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {r.sharePct}%
                        </td>
                      )}
                      {hasCol('sla') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textPrimary}`}>
                          {r.slaOnTimePct}%
                        </td>
                      )}
                      {hasCol('avg_time') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {formatSdpDurationMs(r.avgResolutionMs, isEn)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {renderMetaFooter(d)}
        </div>
      );
    }

    const leader = rows[0];
    return (
      <div className="space-y-3">
        <HomeKpiHero
          stats={[
            {
              key: 'total',
              labelEn: 'Resolved Total',
              labelFa: 'کل حل‌شده',
              value: d.totalResolvedInWindow,
              color: '#10B981',
              onClick: canJumpSdp ? onDrillDown : undefined,
            },
            {
              key: 'leader',
              labelEn: '#1 Top Performer',
              labelFa: 'برتر اول',
              value: leader ? leader.resolvedCount : 0,
              color: '#F59E0B',
              subLabelEn: leader?.technicianName,
              subLabelFa: leader?.technicianName,
            },
            {
              key: 'avg',
              labelEn: 'Avg / Tech',
              labelFa: 'میانگین هر نفر',
              value: d.avgResolvedPerTech,
            },
          ]}
          isLightMode={isLightMode}
          isEn={isEn}
        />

        {rows.length === 0 ? (
          <div className={`py-6 text-center text-xs ${textMuted}`}>
            {isEn
              ? 'No resolved tickets in selected timeframe.'
              : 'تیکت حل‌شده‌ای در این بازه ثبت نشده است.'}
          </div>
        ) : (
          <div className={`divide-y ${dividerClass}`}>
            {rows.slice(0, 8).map((r) => {
              const barPct =
                r.resolvedCount > 0 ? Math.max(4, Math.round((r.resolvedCount / maxRes) * 100)) : 0;
              const barColor =
                r.badge === 'leader_1'
                  ? '#F59E0B'
                  : r.badge === 'leader_2'
                  ? '#94A3B8'
                  : r.badge === 'leader_3'
                  ? '#F97316'
                  : r.badge === 'low_output'
                  ? '#E11D48'
                  : '#10B981';
              const subEn: string[] = [];
              const subFa: string[] = [];
              if (hasCol('sla')) {
                subEn.push(`SLA ${r.slaOnTimePct}%`);
                subFa.push(`SLA ${r.slaOnTimePct}%`);
              }
              if (hasCol('share')) {
                subEn.push(`Share ${r.sharePct}%`);
                subFa.push(`سهم ${r.sharePct}%`);
              }
              if (hasCol('avg_time') && r.avgResolutionMs !== null) {
                subEn.push(`Avg ${formatSdpDurationMs(r.avgResolutionMs, true)}`);
                subFa.push(`میانگین ${formatSdpDurationMs(r.avgResolutionMs, false)}`);
              }
              return (
                <div
                  key={r.key}
                  {...jumpProps}
                  className={`py-2 px-1.5 rounded-md transition ${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      {hasCol('rank') && <RankIndicator rank={r.rank} podium isLightMode={isLightMode} />}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`text-xs font-semibold truncate ${textPrimary}`}>
                            {r.technicianName}
                          </span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                        {subEn.length > 0 && (
                          <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
                            {isEn ? subEn.join(' · ') : subFa.join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>

                    {hasCol('resolved') && (
                      <span className="text-sm font-bold font-mono tabular-nums shrink-0" style={{ color: barColor }}>
                        {formatNum(r.resolvedCount, isEn)}
                      </span>
                    )}
                  </div>
                  <div className={`mt-1.5 h-1.5 w-full rounded-sm overflow-hidden ${trackBg}`}>
                    <div
                      className="h-full rounded-sm transition-all"
                      style={{ width: `${barPct}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {renderMetaFooter(d)}
      </div>
    );
  }

  // =========================================================================
  // 4. REOPENED TICKETS & QUALITY WATCH
  // =========================================================================
  if (widget.widgetId === 'sdp_reopened_tickets') {
    const d = data as SdpReopenedTicketsWidgetData;
    const rows = d.technicians || [];
    const maxReopened = Math.max(1, ...rows.map((r) => r.reopenedTicketsCount));

    if (widget.chartMode === 'bar') {
      const barItems: HomeChartDatum[] = rows.map((r) => {
        const subEn: string[] = [];
        const subFa: string[] = [];
        if (hasCol('rate')) {
          subEn.push(`${r.reopenRatePct}%`);
          subFa.push(`${r.reopenRatePct}%`);
        }
        if (hasCol('handled')) {
          subEn.push(`${r.reopenedTicketsCount}/${r.totalHandled}`);
          subFa.push(`${formatNum(r.reopenedTicketsCount, false)} از ${formatNum(r.totalHandled, false)}`);
        }
        return {
          key: r.key,
          labelEn: r.technicianName,
          labelFa: r.technicianName,
          value: r.reopenedTicketsCount,
          color:
            r.badge === 'offender'
              ? '#DC2626'
              : r.reopenedTicketsCount > 0
              ? '#D97706'
              : '#10B981',
          subLabelEn: subEn.join(' · ') || undefined,
          subLabelFa: subFa.join(' · ') || undefined,
        };
      });
      return (
        <div className="space-y-3">
          <HomeBarChart
            items={barItems}
            isLightMode={isLightMode}
            isEn={isEn}
            emptyLabelEn="No reopened or handled tickets found in this window"
            emptyLabelFa="تیکت بازگشایی‌شده یا بررسی‌شده‌ای در این بازه یافت نشد"
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d)}
        </div>
      );
    }

    if (widget.chartMode === 'donut') {
      const donutItems: HomeChartDatum[] = [
        {
          key: 'reopened',
          labelEn: 'Reopened',
          labelFa: 'بازگشایی مجدد',
          value: d.totalReopenedInWindow,
          color: '#DC2626',
        },
        {
          key: 'clean',
          labelEn: 'Clean (No Reopen)',
          labelFa: 'بدون بازگشایی',
          value: Math.max(0, d.totalEvaluatedTickets - d.totalReopenedInWindow),
          color: '#16A34A',
        },
      ];
      return (
        <div className="space-y-3">
          <HomeDonutChart
            items={donutItems}
            centerValue={`${d.overallReopenRatePct}%`}
            centerLabelEn="Reopen Rate"
            centerLabelFa="نرخ بازگشایی"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d)}
        </div>
      );
    }

    if (widget.chartMode === 'table') {
      return (
        <div className="space-y-3">
          <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${textMuted}`}>
            <span>
              {isEn ? 'Reopened Tickets:' : 'تیکت‌های بازگشایی‌شده:'}{' '}
              <strong className={d.totalReopenedInWindow > 0 ? 'text-rose-500' : 'text-emerald-500'}>
                {formatNum(d.totalReopenedInWindow, isEn)}
              </strong>{' '}
              ({d.overallReopenRatePct}%)
            </span>
            <span className="text-emerald-500">
              {isEn ? 'Clean Techs:' : 'بدون بازگشایی:'} <strong>{d.cleanChampionKeys.length}</strong>
            </span>
          </div>

          {rows.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn ? 'No tickets evaluated in selected timeframe.' : 'تیکتی در این بازه زمانی یافت نشد.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    {hasCol('rank') && <th className="py-1.5 px-1.5 text-start w-8">#</th>}
                    <th className="py-1.5 px-1.5 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                    {hasCol('reopened') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Reopened' : 'بازگشایی'}</th>}
                    {hasCol('rate') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Rate' : 'نرخ'}</th>}
                    {hasCol('handled') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Evaluated' : 'بررسی‌شده'}</th>}
                    {hasCol('ticket_ids') && <th className="py-1.5 px-1.5 text-start">{isEn ? 'Ticket IDs' : 'شماره تیکت'}</th>}
                  </tr>
                </thead>
                <tbody className={`divide-y ${dividerClass}`}>
                  {rows.map((r) => (
                    <tr key={r.key} {...jumpProps} className={`${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}>
                      {hasCol('rank') && (
                        <td className="py-1.5 px-1.5">
                          <RankIndicator rank={r.rank} isLightMode={isLightMode} />
                        </td>
                      )}
                      <td className="py-1.5 px-1.5 max-w-[160px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`font-semibold truncate ${textPrimary}`}>{r.technicianName}</span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                      </td>
                      {hasCol('reopened') && (
                        <td
                          className={`py-1.5 px-1.5 text-end font-mono tabular-nums font-bold ${
                            r.reopenedTicketsCount > 0 ? 'text-rose-500' : 'text-emerald-500'
                          }`}
                        >
                          {formatNum(r.reopenedTicketsCount, isEn)}
                        </td>
                      )}
                      {hasCol('rate') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {r.reopenRatePct}%
                        </td>
                      )}
                      {hasCol('handled') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textPrimary}`}>
                          {formatNum(r.totalHandled, isEn)}
                        </td>
                      )}
                      {hasCol('ticket_ids') && (
                        <td className={`py-1.5 px-1.5 font-mono text-[10px] ${textMuted}`}>
                          {r.reopenedTicketIds.length > 0 ? `#${r.reopenedTicketIds.slice(0, 4).join(', #')}` : '—'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {renderMetaFooter(d)}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <HomeKpiHero
          stats={[
            {
              key: 'reopened',
              labelEn: 'Reopened',
              labelFa: 'بازگشایی مجدد',
              value: d.totalReopenedInWindow,
              color: d.totalReopenedInWindow > 0 ? '#DC2626' : '#16A34A',
              onClick: canJumpSdp ? onDrillDown : undefined,
            },
            {
              key: 'rate',
              labelEn: 'Reopen Rate',
              labelFa: 'نرخ بازگشایی',
              value: `${d.overallReopenRatePct}%`,
              color: d.overallReopenRatePct > 5 ? '#DC2626' : '#0891B2',
            },
            {
              key: 'clean',
              labelEn: 'Zero-Reopen',
              labelFa: 'کارشناس سالم',
              value: d.cleanChampionKeys.length,
              color: '#16A34A',
            },
          ]}
          isLightMode={isLightMode}
          isEn={isEn}
        />

        {rows.length === 0 ? (
          <div className={`py-6 text-center text-xs ${textMuted}`}>
            {isEn
              ? 'No tickets evaluated in selected timeframe.'
              : 'تیکتی در این بازه زمانی یافت نشد.'}
          </div>
        ) : (
          <div className={`divide-y ${dividerClass}`}>
            {rows.slice(0, 8).map((r) => {
              const barPct =
                r.reopenedTicketsCount > 0
                  ? Math.max(5, Math.round((r.reopenedTicketsCount / maxReopened) * 100))
                  : 0;
              const barColor =
                r.badge === 'offender'
                  ? '#DC2626'
                  : r.reopenedTicketsCount > 0
                  ? '#D97706'
                  : '#16A34A';
              const subEn: string[] = [];
              const subFa: string[] = [];
              if (hasCol('handled')) {
                subEn.push(`${r.totalHandled} handled`);
                subFa.push(`${formatNum(r.totalHandled, false)} تیکت`);
              }
              if (hasCol('rate')) {
                subEn.push(`${r.reopenRatePct}% rate`);
                subFa.push(`نرخ ${r.reopenRatePct}%`);
              }
              if (hasCol('ticket_ids') && r.reopenedTicketIds.length > 0) {
                subEn.push(`#${r.reopenedTicketIds.slice(0, 3).join(', #')}`);
                subFa.push(`#${r.reopenedTicketIds.slice(0, 3).join('، #')}`);
              }
              return (
                <div
                  key={r.key}
                  {...jumpProps}
                  className={`py-2 px-1.5 rounded-md transition ${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      {hasCol('rank') && <RankIndicator rank={r.rank} isLightMode={isLightMode} />}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`text-xs font-semibold truncate ${textPrimary}`}>
                            {r.technicianName}
                          </span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                        {subEn.length > 0 && (
                          <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
                            {isEn ? subEn.join(' · ') : subFa.join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>

                    {(hasCol('reopened') || hasCol('rate')) && (
                      <div className="text-end shrink-0 font-mono tabular-nums">
                        {hasCol('reopened') && (
                          <span className="text-sm font-bold" style={{ color: barColor }}>
                            {formatNum(r.reopenedTicketsCount, isEn)}
                          </span>
                        )}
                        {hasCol('rate') && (
                          <span className={`text-[10px] ms-1 ${textMuted}`}>({r.reopenRatePct}%)</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className={`mt-1.5 h-1.5 w-full rounded-sm overflow-hidden ${trackBg}`}>
                    <div
                      className="h-full rounded-sm transition-all"
                      style={{
                        width: `${r.reopenedTicketsCount === 0 ? 100 : barPct}%`,
                        backgroundColor: r.reopenedTicketsCount === 0 ? '#16A34A' : barColor,
                        opacity: r.reopenedTicketsCount === 0 ? 0.35 : 0.95,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {renderMetaFooter(d)}
      </div>
    );
  }

  // =========================================================================
  // 5. FIRST RESPONSE SPEED & SLA DISCIPLINE
  // =========================================================================
  if (widget.widgetId === 'sdp_first_response_sla') {
    const d = data as SdpFirstResponseSlaWidgetData;
    const rows = d.technicians || [];

    if (widget.chartMode === 'bar') {
      const barItems: HomeChartDatum[] = rows.map((r) => {
        const subEn: string[] = [];
        const subFa: string[] = [];
        if (hasCol('first_response')) {
          subEn.push(`1st Resp ${formatSdpDurationMs(r.avgFirstResponseMs, true)}`);
          subFa.push(`پاسخ اول ${formatSdpDurationMs(r.avgFirstResponseMs, false)}`);
        }
        if (hasCol('breached')) {
          subEn.push(`${r.firstResponseOverdueCount} breached`);
          subFa.push(`${formatNum(r.firstResponseOverdueCount, false)} تاخیر`);
        }
        return {
          key: r.key,
          labelEn: r.technicianName,
          labelFa: r.technicianName,
          value: r.slaOnTimePct,
          displayValue: `${r.slaOnTimePct}%`,
          color:
            r.badge === 'fastest'
              ? '#10B981'
              : r.badge === 'breach_risk' || r.slaOnTimePct < 80
              ? '#E11D48'
              : '#4F46E5',
          subLabelEn: subEn.join(' · ') || undefined,
          subLabelFa: subFa.join(' · ') || undefined,
        };
      });
      return (
        <div className="space-y-3">
          <HomeBarChart
            items={barItems}
            isLightMode={isLightMode}
            isEn={isEn}
            emptyLabelEn="No assigned tickets in selected timeframe"
            emptyLabelFa="تیکتی در بازه انتخابی یافت نشد"
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d)}
        </div>
      );
    }

    if (widget.chartMode === 'donut') {
      const compliant = Math.max(
        0,
        rows.reduce((s, r) => s + (r.totalAssigned - r.firstResponseOverdueCount), 0)
      );
      return (
        <div className="space-y-3">
          <HomeDonutChart
            items={[
              { key: 'ok', labelEn: 'On-Time SLA', labelFa: 'پاسخ به‌موقع', value: compliant, color: '#16A34A' },
              {
                key: 'breach',
                labelEn: 'SLA Breached',
                labelFa: 'نقض SLA',
                value: d.totalBreachedTickets,
                color: '#DC2626',
              },
            ]}
            centerValue={`${d.overallSlaCompliancePct}%`}
            centerLabelEn="SLA Health"
            centerLabelFa="سلامت SLA"
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={canJumpSdp ? onDrillDown : undefined}
          />
          {renderMetaFooter(d)}
        </div>
      );
    }

    if (widget.chartMode === 'table') {
      return (
        <div className="space-y-3">
          <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${textMuted}`}>
            <span>
              {isEn ? 'SLA Compliance:' : 'نرخ انطباق SLA:'}{' '}
              <strong className="text-emerald-500">{d.overallSlaCompliancePct}%</strong>
            </span>
            <span>
              {isEn ? 'Avg 1st Resp:' : 'میانگین پاسخ اول:'}{' '}
              <strong className={textPrimary}>{formatSdpDurationMs(d.overallAvgResponseMs, isEn)}</strong>
            </span>
          </div>

          {rows.length === 0 ? (
            <div className={`py-6 text-center text-xs ${textMuted}`}>
              {isEn ? 'No technician response data found.' : 'داده‌ای برای پاسخ کارشناسان یافت نشد.'}
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-[11px]">
                <thead>
                  <tr
                    className={`border-b font-semibold uppercase tracking-wide ${
                      isLightMode ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    {hasCol('rank') && <th className="py-1.5 px-1.5 text-start w-8">#</th>}
                    <th className="py-1.5 px-1.5 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                    {hasCol('first_response') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? '1st Resp' : 'پاسخ اول'}</th>}
                    {hasCol('total') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Tickets' : 'تیکت'}</th>}
                    {hasCol('breached') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Breach' : 'نقض'}</th>}
                    {hasCol('sla_pct') && <th className="py-1.5 px-1.5 text-end font-mono">SLA %</th>}
                  </tr>
                </thead>
                <tbody className={`divide-y ${dividerClass}`}>
                  {rows.map((r) => (
                    <tr key={r.key} {...jumpProps} className={`${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}>
                      {hasCol('rank') && (
                        <td className="py-1.5 px-1.5">
                          <RankIndicator rank={r.rank} podium isLightMode={isLightMode} />
                        </td>
                      )}
                      <td className="py-1.5 px-1.5 max-w-[160px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`font-semibold truncate ${textPrimary}`}>{r.technicianName}</span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                      </td>
                      {hasCol('first_response') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {formatSdpDurationMs(r.avgFirstResponseMs, isEn)}
                        </td>
                      )}
                      {hasCol('total') && (
                        <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textPrimary}`}>
                          {formatNum(r.totalAssigned, isEn)}
                        </td>
                      )}
                      {hasCol('breached') && (
                        <td
                          className={`py-1.5 px-1.5 text-end font-mono tabular-nums font-semibold ${
                            r.firstResponseOverdueCount > 0 ? 'text-rose-500' : textMuted
                          }`}
                        >
                          {formatNum(r.firstResponseOverdueCount, isEn)}
                        </td>
                      )}
                      {hasCol('sla_pct') && (
                        <td
                          className="py-1.5 px-1.5 text-end font-mono tabular-nums font-bold"
                          style={{
                            color:
                              r.badge === 'fastest'
                                ? '#10B981'
                                : r.badge === 'breach_risk' || r.slaOnTimePct < 80
                                ? '#E11D48'
                                : '#4F46E5',
                          }}
                        >
                          {r.slaOnTimePct}%
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {renderMetaFooter(d)}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <HomeKpiHero
          gauge={{
            value: d.overallSlaCompliancePct,
            displayValue: `${d.overallSlaCompliancePct}%`,
            labelEn: 'SLA On-Time',
            labelFa: 'انطباق SLA',
            color:
              d.overallSlaCompliancePct >= 90
                ? '#16A34A'
                : d.overallSlaCompliancePct >= 75
                ? '#D97706'
                : '#DC2626',
          }}
          stats={[
            {
              key: 'resp',
              labelEn: 'Avg 1st Resp',
              labelFa: 'میانگین پاسخ اول',
              value: formatSdpDurationMs(d.overallAvgResponseMs, isEn),
              color: '#0891B2',
            },
            {
              key: 'breach',
              labelEn: 'Breached',
              labelFa: 'تاخیر پاسخ',
              value: d.totalBreachedTickets,
              color: d.totalBreachedTickets > 0 ? '#DC2626' : '#16A34A',
            },
          ]}
          isLightMode={isLightMode}
          isEn={isEn}
        />

        {rows.length === 0 ? (
          <div className={`py-6 text-center text-xs ${textMuted}`}>
            {isEn ? 'No technician response data found.' : 'داده‌ای برای پاسخ کارشناسان یافت نشد.'}
          </div>
        ) : (
          <div className={`divide-y ${dividerClass}`}>
            {rows.slice(0, 8).map((r) => {
              const barColor =
                r.badge === 'fastest'
                  ? '#10B981'
                  : r.badge === 'breach_risk' || r.slaOnTimePct < 80
                  ? '#E11D48'
                  : '#4F46E5';
              const subEn: string[] = [];
              const subFa: string[] = [];
              if (hasCol('first_response')) {
                subEn.push(`1st Resp ${formatSdpDurationMs(r.avgFirstResponseMs, true)}`);
                subFa.push(`پاسخ اول ${formatSdpDurationMs(r.avgFirstResponseMs, false)}`);
              }
              if (hasCol('total')) {
                subEn.push(`${r.totalAssigned} tickets`);
                subFa.push(`${formatNum(r.totalAssigned, false)} تیکت`);
              }
              if (hasCol('breached')) {
                subEn.push(`${r.firstResponseOverdueCount} breach`);
                subFa.push(`${formatNum(r.firstResponseOverdueCount, false)} نقض`);
              }
              return (
                <div
                  key={r.key}
                  {...jumpProps}
                  className={`py-2 px-1.5 rounded-md transition ${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      {hasCol('rank') && <RankIndicator rank={r.rank} podium isLightMode={isLightMode} />}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`text-xs font-semibold truncate ${textPrimary}`}>
                            {r.technicianName}
                          </span>
                          {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                        </div>
                        {subEn.length > 0 && (
                          <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
                            {isEn ? subEn.join(' · ') : subFa.join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>

                    {hasCol('sla_pct') && (
                      <span className="text-xs sm:text-sm font-bold font-mono tabular-nums shrink-0" style={{ color: barColor }}>
                        {r.slaOnTimePct}%
                      </span>
                    )}
                  </div>
                  <div className={`mt-1.5 h-1.5 w-full rounded-sm overflow-hidden ${trackBg}`}>
                    <div
                      className="h-full rounded-sm transition-all"
                      style={{ width: `${Math.max(4, r.slaOnTimePct)}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {renderMetaFooter(d)}
      </div>
    );
  }

  // =========================================================================
  // 6. TOP SERVICEDESK PERFORMERS INDEX
  // =========================================================================
  const d = data as SdpTechnicianArenaWidgetData;
  const rows = d.technicians || [];

  if (widget.chartMode === 'bar') {
    const barItems: HomeChartDatum[] = rows.map((r) => {
      const subEn: string[] = [];
      const subFa: string[] = [];
      if (hasCol('resolved')) {
        subEn.push(`${r.resolvedCount} res`);
        subFa.push(`${formatNum(r.resolvedCount, false)} حل`);
      }
      if (hasCol('avg_time')) {
        subEn.push(`Avg ${formatSdpDurationMs(r.avgResolutionMs, true)}`);
        subFa.push(`میانگین ${formatSdpDurationMs(r.avgResolutionMs, false)}`);
      }
      if (hasCol('sla')) {
        subEn.push(`SLA ${r.slaOnTimePct}%`);
        subFa.push(`SLA ${r.slaOnTimePct}%`);
      }
      if (hasCol('reopened')) {
        subEn.push(`${r.reopenedCount} reopen`);
        subFa.push(`${formatNum(r.reopenedCount, false)} بازگشایی`);
      }
      return {
        key: r.key,
        labelEn: r.technicianName,
        labelFa: r.technicianName,
        value: r.score,
        displayValue: `${r.score} pts`,
        color:
          r.badge === 'champion'
            ? '#F59E0B'
            : r.badge === 'podium_2'
            ? '#94A3B8'
            : r.badge === 'podium_3'
            ? '#F97316'
            : r.badge === 'attention'
            ? '#E11D48'
            : '#4F46E5',
        subLabelEn: subEn.join(' · ') || undefined,
        subLabelFa: subFa.join(' · ') || undefined,
      };
    });
    return (
      <div className="space-y-3">
        <HomeBarChart
          items={barItems}
          isLightMode={isLightMode}
          isEn={isEn}
          emptyLabelEn="No technician activity in selected timeframe"
          emptyLabelFa="فعالیتی در بازه انتخابی ثبت نشده است"
          onItemClick={canJumpSdp ? onDrillDown : undefined}
        />
        {renderMetaFooter(d)}
      </div>
    );
  }

  if (widget.chartMode === 'donut') {
    const donutItems: HomeChartDatum[] = rows
      .filter((r) => r.score > 0)
      .slice(0, 8)
      .map((r, i) => ({
        key: r.key,
        labelEn: r.technicianName,
        labelFa: r.technicianName,
        value: r.score,
        displayValue: `${r.score}`,
        color:
          r.badge === 'champion'
            ? '#F59E0B'
            : CHART_PALETTE[i % CHART_PALETTE.length],
      }));
    return (
      <div className="space-y-3">
        <HomeDonutChart
          items={donutItems}
          centerValue={rows[0] ? `${rows[0].score}` : '0'}
          centerLabelEn={rows[0] ? rows[0].technicianName : 'Top Performer'}
          centerLabelFa={rows[0] ? rows[0].technicianName : 'برترین امتیاز'}
          isLightMode={isLightMode}
          isEn={isEn}
          onItemClick={canJumpSdp ? onDrillDown : undefined}
        />
        {renderMetaFooter(d)}
      </div>
    );
  }

  if (widget.chartMode === 'table') {
    return (
      <div className="space-y-3">
        <HomeColumnChart
          items={rows.slice(0, 8).map((r) => ({
            key: r.key,
            labelEn: r.technicianName,
            labelFa: r.technicianName,
            value: r.score,
            displayValue: `${r.score}`,
            color:
              r.badge === 'champion'
                ? '#F59E0B'
                : r.badge === 'podium_2'
                ? '#94A3B8'
                : r.badge === 'podium_3'
                ? '#F97316'
                : r.badge === 'attention'
                ? '#E11D48'
                : '#4F46E5',
          }))}
          isLightMode={isLightMode}
          isEn={isEn}
          emptyLabelEn="No performance scores available"
          emptyLabelFa="امتیازی برای نمایش موجود نیست"
          onItemClick={canJumpSdp ? onDrillDown : undefined}
        />

        {rows.length > 0 && (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-[11px]">
              <thead>
                <tr
                  className={`border-b font-semibold uppercase tracking-wide ${
                    isLightMode ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
                  }`}
                >
                  {hasCol('rank') && <th className="py-1.5 px-1.5 text-start w-8">#</th>}
                  <th className="py-1.5 px-1.5 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                  {hasCol('resolved') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Resolved' : 'حل'}</th>}
                  {hasCol('avg_time') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Avg Time' : 'میانگین'}</th>}
                  {hasCol('sla') && <th className="py-1.5 px-1.5 text-end font-mono">SLA</th>}
                  {hasCol('reopened') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Reopen' : 'بازگشایی'}</th>}
                  {hasCol('score') && <th className="py-1.5 px-1.5 text-end font-mono">{isEn ? 'Score' : 'امتیاز'}</th>}
                </tr>
              </thead>
              <tbody className={`divide-y ${dividerClass}`}>
                {rows.map((r) => (
                  <tr
                    key={r.key}
                    {...jumpProps}
                    className={`${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}
                  >
                    {hasCol('rank') && (
                      <td className="py-1.5 px-1.5">
                        <RankIndicator rank={r.rank} podium isLightMode={isLightMode} />
                      </td>
                    )}
                    <td className="py-1.5 px-1.5 max-w-[160px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`font-semibold truncate ${textPrimary}`}>{r.technicianName}</span>
                        {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                      </div>
                    </td>
                    {hasCol('resolved') && (
                      <td className="py-1.5 px-1.5 text-end font-mono tabular-nums text-emerald-500 font-semibold">
                        {formatNum(r.resolvedCount, isEn)}
                      </td>
                    )}
                    {hasCol('avg_time') && (
                      <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textMuted}`}>
                        {formatSdpDurationMs(r.avgResolutionMs, isEn)}
                      </td>
                    )}
                    {hasCol('sla') && (
                      <td className={`py-1.5 px-1.5 text-end font-mono tabular-nums ${textPrimary}`}>
                        {r.slaOnTimePct}%
                      </td>
                    )}
                    {hasCol('reopened') && (
                      <td
                        className={`py-1.5 px-1.5 text-end font-mono tabular-nums font-semibold ${
                          r.reopenedCount > 0 ? 'text-rose-500' : 'text-emerald-500'
                        }`}
                      >
                        {formatNum(r.reopenedCount, isEn)}
                      </td>
                    )}
                    {hasCol('score') && (
                      <td className="py-1.5 px-1.5 text-end font-mono tabular-nums font-bold text-amber-500">
                        {r.score}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {renderMetaFooter(d)}
      </div>
    );
  }

  // 'number' (default TV Performance Summary mode)
  const champion = rows[0];
  return (
    <div className="space-y-3">
      <HomeKpiHero
        gauge={{
          value: champion ? champion.score : 0,
          max: 100,
          displayValue: champion ? `${champion.score}` : '0',
          labelEn: champion ? `#1 ${champion.technicianName}` : 'No Leader',
          labelFa: champion ? `برتر اول: ${champion.technicianName}` : 'بدون داده',
          color: '#F59E0B',
        }}
        stats={[
          {
            key: 'resolved',
            labelEn: 'Resolved',
            labelFa: 'کل حل‌شده',
            value: d.totalResolved,
            color: '#10B981',
            onClick: canJumpSdp ? onDrillDown : undefined,
          },
          {
            key: 'reopened',
            labelEn: 'Reopened',
            labelFa: 'بازگشایی',
            value: d.totalReopened,
            color: d.totalReopened > 0 ? '#DC2626' : '#16A34A',
          },
          {
            key: 'technicians',
            labelEn: 'Technicians',
            labelFa: 'کارشناسان',
            value: rows.length,
          },
        ]}
        isLightMode={isLightMode}
        isEn={isEn}
      />

      {rows.length === 0 ? (
        <div className={`py-6 text-center text-xs ${textMuted}`}>
          {isEn ? 'No technician scores available yet.' : 'امتیازی برای کارشناسان یافت نشد.'}
        </div>
      ) : (
        <div className={`divide-y ${dividerClass}`}>
          {rows.slice(0, 10).map((r) => {
            const barColor =
              r.badge === 'champion'
                ? '#F59E0B'
                : r.badge === 'podium_2'
                ? '#94A3B8'
                : r.badge === 'podium_3'
                ? '#F97316'
                : r.badge === 'attention'
                ? '#E11D48'
                : '#4F46E5';
            const subEn: string[] = [];
            const subFa: string[] = [];
            if (hasCol('resolved')) {
              subEn.push(`${r.resolvedCount} res`);
              subFa.push(`${formatNum(r.resolvedCount, false)} حل`);
            }
            if (hasCol('avg_time')) {
              subEn.push(`Avg ${formatSdpDurationMs(r.avgResolutionMs, true)}`);
              subFa.push(`میانگین ${formatSdpDurationMs(r.avgResolutionMs, false)}`);
            }
            if (hasCol('sla')) {
              subEn.push(`SLA ${r.slaOnTimePct}%`);
              subFa.push(`SLA ${r.slaOnTimePct}%`);
            }
            if (hasCol('reopened')) {
              subEn.push(`${r.reopenedCount} reopen`);
              subFa.push(`${formatNum(r.reopenedCount, false)} بازگشایی`);
            }
            return (
              <div
                key={r.key}
                {...jumpProps}
                className={`py-2 px-1.5 rounded-md transition ${canJumpSdp ? `cursor-pointer ${rowHover}` : ''}`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {hasCol('rank') && <RankIndicator rank={r.rank} podium isLightMode={isLightMode} />}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`text-xs font-semibold truncate ${textPrimary}`}>
                          {r.technicianName}
                        </span>
                        {hasCol('badge') && <CompetitiveCallout kind={r.badge} isEn={isEn} />}
                      </div>
                      {subEn.length > 0 && (
                        <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
                          {isEn ? subEn.join(' · ') : subFa.join(' · ')}
                        </div>
                      )}
                    </div>
                  </div>

                  {hasCol('score') && (
                    <span className="text-sm font-bold font-mono tabular-nums shrink-0" style={{ color: barColor }}>
                      {r.score}
                    </span>
                  )}
                </div>
                <div className={`mt-1.5 h-1.5 w-full rounded-sm overflow-hidden ${trackBg}`}>
                  <div
                    className="h-full rounded-sm transition-all"
                    style={{ width: `${Math.max(4, Math.min(100, r.score))}%`, backgroundColor: barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
      {renderMetaFooter(d)}
    </div>
  );
};

// =============================================================================
// PER-WIDGET CONFIGURATION DRAWER (Statuses, Technicians, Timeframes, Last N)
// =============================================================================

interface SdpCompetitiveConfigDrawerProps {
  widget: HomeWidgetConfig;
  data: SdpCompetitiveWidgetBaseData | undefined;
  sdpConnectors: HomeSdpConnectorOption[];
  isLightMode: boolean;
  isEn: boolean;
  onUpdate: (patch: Partial<HomeWidgetConfig>, refetchTelemetry?: boolean) => void;
}

export const SdpCompetitiveConfigDrawer: React.FC<SdpCompetitiveConfigDrawerProps> = ({
  widget,
  data,
  sdpConnectors,
  isLightMode,
  isEn,
  onUpdate,
}) => {
  const [techQuery, setTechQuery] = useState('');
  const [recentDraft, setRecentDraft] = useState(String(widget.sdpRecentTicketCount ?? 20));
  const [titleDraft, setTitleDraft] = useState(widget.titleOverride || '');

  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/75 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-white border-slate-300 text-slate-800'
    : 'bg-slate-900 border-slate-700 text-slate-200';

  const supportsAllTimeframe =
    widget.widgetId === 'sdp_queue_status_competition' ||
    widget.widgetId === 'sdp_resolution_speed';
  const timeframeOptions = supportsAllTimeframe ? SDP_TIMEFRAME_PRESETS : SDP_COMPETITIVE_TIMEFRAMES;
  const activeTimeframe =
    widget.sdpTimeframe || resolveDefaultSdpWidgetTimeframe(widget.widgetId);

  const selectedTechSet = useMemo(
    () => new Set((widget.sdpTechnicians || []).map((t) => t.trim().toLowerCase())),
    [widget.sdpTechnicians]
  );

  const mergedTechOptions = useMemo(() => {
    const byKey = new Map<string, SdpWidgetOptionItem>();
    for (const item of data?.availableTechnicians || []) {
      const k = item.name.trim().toLowerCase();
      if (!byKey.has(k)) byKey.set(k, item);
    }
    for (const saved of widget.sdpTechnicians || []) {
      const k = saved.trim().toLowerCase();
      if (k && !byKey.has(k)) {
        byKey.set(k, { name: saved, count: 0 });
      }
    }
    const q = techQuery.trim().toLowerCase();
    return Array.from(byKey.values()).filter((t) =>
      !q ? true : t.name.toLowerCase().includes(q) || (t.email || '').toLowerCase().includes(q)
    );
  }, [data?.availableTechnicians, widget.sdpTechnicians, techQuery]);

  const selectedStatusSet = useMemo(
    () => new Set((widget.sdpStatuses || []).map((s) => s.trim().toLowerCase())),
    [widget.sdpStatuses]
  );

  const mergedStatusOptions = useMemo(() => {
    const byKey = new Map<string, SdpWidgetOptionItem>();
    for (const st of data?.availableStatuses || []) {
      const k = st.name.trim().toLowerCase();
      if (!byKey.has(k)) byKey.set(k, st);
    }
    for (const saved of widget.sdpStatuses || []) {
      const k = saved.trim().toLowerCase();
      if (k && !byKey.has(k)) {
        byKey.set(k, { name: saved, count: 0 });
      }
    }
    return Array.from(byKey.values());
  }, [data?.availableStatuses, widget.sdpStatuses]);

  const toggleTech = (name: string) => {
    const clean = name.trim();
    const cur = widget.sdpTechnicians || [];
    const exists = cur.some((t) => t.trim().toLowerCase() === clean.toLowerCase());
    const next = exists
      ? cur.filter((t) => t.trim().toLowerCase() !== clean.toLowerCase())
      : [...cur, clean];
    onUpdate({ sdpTechnicians: next }, true);
  };

  const toggleStatus = (name: string) => {
    const clean = name.trim();
    const cur = widget.sdpStatuses || [];
    const exists = cur.some((s) => s.trim().toLowerCase() === clean.toLowerCase());
    const next = exists
      ? cur.filter((s) => s.trim().toLowerCase() !== clean.toLowerCase())
      : [...cur, clean];
    onUpdate({ sdpStatuses: next }, true);
  };

  return (
    <div className={`rounded-lg border p-3 space-y-3 text-xs min-w-0 ${subSurfaceBg}`}>
      {sdpConnectors.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className={textMuted}>
            {isEn ? 'ServiceDesk Connector:' : 'کانکتور سرویس‌دسک:'}
          </span>
          <select
            value={widget.connectorId || sdpConnectors[0]?.id || ''}
            onChange={(e) => onUpdate({ connectorId: e.target.value }, true)}
            className={`min-w-0 max-w-full px-2 py-1 rounded border text-xs outline-none ${inputCls}`}
          >
            {sdpConnectors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Timeframe Preset Selector */}
      <div className="space-y-1.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <span className={`font-medium ${textMuted}`}>
              {isEn ? 'Time Window:' : 'بازه زمانی:'}
            </span>
            <FieldInfoTooltip
              isLightMode={isLightMode}
              isEn={isEn}
              fieldName={isEn ? 'Widget Time Window' : 'بازه زمانی ویجت'}
              infoWhatEn="Sets how far back ServiceDesk Plus tickets are evaluated up to this exact moment."
              infoWhatFa="مشخص می‌کند تیکت‌ها از چه بازه زمانی تا همین لحظه محاسبه و پایش شوند."
              infoWhyEn="Helps compare daily operational snapshots (Today/Yesterday) against weekly or yearly trends."
              infoWhyFa="امکان بررسی عملکرد روزانه (امروز/دیروز) در کنار ارزیابی دوره‌ای (۷ تا ۳۶۵ روزه) را فراهم می‌کند."
              infoExampleEn="Today, Last 7 Days, or Last 30 Days"
              infoExampleFa="امروز، ۷ روز گذشته یا ۳۰ روز گذشته"
            />
          </div>
          <span className={`text-[10px] font-mono ${textPrimary}`}>
            {getSdpPresetLabel(activeTimeframe, isEn)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {timeframeOptions.map((opt) => {
            const active = activeTimeframe === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ sdpTimeframe: opt.id }, true)}
                className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {isEn ? opt.shortEn : opt.shortFa}
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-Select Statuses for Queue Status Widget */}
      {widget.widgetId === 'sdp_queue_status_competition' && (
        <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <ListFilter className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span className={`font-medium ${textMuted}`}>
                {isEn ? 'Target Statuses:' : 'وضعیت‌های تیکت:'}
              </span>
              <FieldInfoTooltip
                isLightMode={isLightMode}
                isEn={isEn}
                fieldName={isEn ? 'Target Ticket Statuses' : 'انتخاب چند وضعیت تیکت'}
                infoWhatEn="Select one or more ServiceDesk Plus ticket statuses to count inside each technician's queue."
                infoWhatFa="یک یا چند وضعیت دلخواه از تیکت‌ها را انتخاب کنید تا در کارتابل هر کارشناس شمرده شوند."
                infoWhyEn="Lets you monitor specific queues like Open + In Progress or Pending Approval without closed backlog noise."
                infoWhyFa="به شما اجازه می‌دهد دقیقاً تیکت‌های باز، در حال پیگیری یا منتظر تایید را بدون تیکت‌های بسته رصد کنید."
                infoExampleEn="Open + In Progress + On Hold"
                infoExampleFa="باز + در حال انجام + معلق"
              />
            </div>
            <div className="flex items-center gap-2 text-[10px]">
              {mergedStatusOptions.some((s) => s.isClosed === false) && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdate(
                      {
                        sdpStatuses: mergedStatusOptions
                          .filter((s) => !s.isClosed)
                          .map((s) => s.name),
                      },
                      true
                    )
                  }
                  className="text-indigo-500 hover:underline cursor-pointer"
                >
                  {isEn ? 'Active Only' : 'فقط فعال‌ها'}
                </button>
              )}
              {(widget.sdpStatuses || []).length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdate({ sdpStatuses: [] }, true)}
                  className="text-slate-500 hover:underline cursor-pointer"
                >
                  {isEn ? 'Clear (Default Open)' : 'پیش‌فرض (باز)'}
                </button>
              )}
            </div>
          </div>

          {mergedStatusOptions.length === 0 ? (
            <div className={`text-[11px] py-1 ${textMuted}`}>
              {isEn ? 'Refresh widget once to load SDP statuses.' : 'برای دریافت لیست وضعیت‌ها یک بار ویجت را بروزرسانی کنید.'}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar pt-0.5">
              {mergedStatusOptions.map((st) => {
                const checked = selectedStatusSet.has(st.name.trim().toLowerCase());
                return (
                  <button
                    key={st.name}
                    type="button"
                    onClick={() => toggleStatus(st.name)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] cursor-pointer transition ${
                      checked
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 shrink-0" />}
                    <span>{st.name}</span>
                    {st.count > 0 && (
                      <span className="font-mono text-[10px] opacity-75">({st.count})</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Last N Tickets + Scope for Resolution Speed Widget */}
      {widget.widgetId === 'sdp_resolution_speed' && (
        <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className={`font-medium ${textMuted}`}>
                {isEn ? 'Last N Resolved Tickets:' : 'تعداد N تیکت حل‌شده آخر:'}
              </span>
              <FieldInfoTooltip
                isLightMode={isLightMode}
                isEn={isEn}
                fieldName={isEn ? 'Last N Resolved Tickets' : 'تعداد N تیکت حل‌شده آخر'}
                infoWhatEn="Limits the average and median submit-to-resolve timing calculation to the most recent N resolved tickets."
                infoWhatFa="میانگین زمان حل تیکت (از ثبت تا مرتفع شدن) را دقیقاً بر اساس N تیکت حل‌شده آخر محاسبه می‌کند."
                infoWhyEn="Reflects current speed improvements instead of being skewed by months-old backlog tickets."
                infoWhyFa="سرعت واقعی و فعلی کارشناسان را نشان می‌دهد بدون اینکه تیکت‌های قدیمی‌تر میانگین را خراب کنند."
                infoExampleEn="20 per technician or 50 overall pool"
                infoExampleFa="۲۰ تیکت آخر هر کارشناس یا ۵۰ تیکت آخر کل تیم"
              />
            </div>

            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={500}
                value={recentDraft}
                onChange={(e) => setRecentDraft(e.target.value)}
                onBlur={() => {
                  const n = Math.min(500, Math.max(1, Math.round(Number(recentDraft) || 20)));
                  setRecentDraft(String(n));
                  if (n !== (widget.sdpRecentTicketCount ?? 20)) {
                    onUpdate({ sdpRecentTicketCount: n }, true);
                  }
                }}
                className={`w-16 px-2 py-0.5 rounded border text-xs font-mono text-center outline-none ${inputCls}`}
              />
              <button
                type="button"
                onClick={() => {
                  const n = Math.min(500, Math.max(1, Math.round(Number(recentDraft) || 20)));
                  setRecentDraft(String(n));
                  onUpdate({ sdpRecentTicketCount: n }, true);
                }}
                className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                {isEn ? 'Apply' : 'اعمال'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {[5, 10, 20, 30, 50, 100].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setRecentDraft(String(n));
                    onUpdate({ sdpRecentTicketCount: n }, true);
                  }}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono cursor-pointer ${
                    (widget.sdpRecentTicketCount ?? 20) === n
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : isLightMode
                      ? 'bg-white border-slate-300 text-slate-700'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'per_tech', en: 'Per Tech', fa: 'هر کارشناس' },
                  { id: 'overall', en: 'Team Pool', fa: 'کل تیکت‌ها' },
                ] as const
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onUpdate({ sdpRecentScope: sc.id }, true)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                    (widget.sdpRecentScope || 'per_tech') === sc.id
                      ? 'bg-cyan-600 border-cyan-600 text-white'
                      : isLightMode
                      ? 'bg-white border-slate-300 text-slate-700'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  {isEn ? sc.en : sc.fa}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Configurable Visible Columns Selector */}
      {(SDP_WIDGET_COLUMN_DEFS[widget.widgetId] || []).length > 0 && (() => {
        const colDefs = SDP_WIDGET_COLUMN_DEFS[widget.widgetId] || [];
        const activeColSet = getEffectiveSdpVisibleColumns(widget.widgetId, widget.sdpVisibleColumns);
        const isAllSelected = colDefs.every((c) => activeColSet.has(c.key));
        const toggleColumn = (colKey: string) => {
          const curKeys = colDefs.map((c) => c.key).filter((k) => activeColSet.has(k));
          const exists = activeColSet.has(colKey);
          if (exists && curKeys.length <= 1) return; // keep at least 1 visible column
          const next = exists ? curKeys.filter((k) => k !== colKey) : [...curKeys, colKey];
          onUpdate(
            { sdpVisibleColumns: next.length === colDefs.length ? [] : next },
            false
          );
        };
        return (
          <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Columns className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                <span className={`font-medium ${textMuted}`}>
                  {isEn ? 'Visible Columns:' : 'ستون‌های قابل نمایش:'}
                </span>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  fieldName={isEn ? 'Visible Widget Columns' : 'ستون‌های قابل نمایش ویجت'}
                  infoWhatEn="Choose which metric columns and badges appear inside rows, tables, and exported reports of this widget."
                  infoWhatFa="مشخص می‌کند کدام ستون‌ها و معیارهای آماری در ردیف‌ها، جدول و خروجی این ویجت نمایش داده شوند."
                  infoWhyEn="Lets you simplify wallboard TV displays or expose deeper metrics like Median, SLA %, or Reopen Rate."
                  infoWhyFa="برای خلوت‌سازی نمایش مانیتور یا تمرکز روی ستون‌های خاص مثل میانه، SLA یا نرخ بازگشایی بسیار کاربردی است."
                  infoExampleEn="Show only Resolved + SLA % + Avg Time"
                  infoExampleFa="نمایش صرفاً حل‌شده + درصد SLA + میانگین زمان"
                />
              </div>
              {!isAllSelected && (
                <button
                  type="button"
                  onClick={() => onUpdate({ sdpVisibleColumns: [] }, false)}
                  className="text-[10px] text-indigo-500 hover:underline cursor-pointer"
                >
                  {isEn ? 'Show All Columns' : 'نمایش همه ستون‌ها'}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {colDefs.map((col) => {
                const checked = activeColSet.has(col.key);
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => toggleColumn(col.key)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] cursor-pointer transition ${
                      checked
                        ? 'bg-cyan-600 border-cyan-600 text-white'
                        : isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 shrink-0" />}
                    <span>{isEn ? col.labelEn : col.labelFa}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Multi-Select Technicians Filter */}
      <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className={`font-medium ${textMuted}`}>
              {isEn ? 'Selected Technicians:' : 'کارشناسان داخل ویجت:'}
            </span>
            <FieldInfoTooltip
              isLightMode={isLightMode}
              isEn={isEn}
              fieldName={isEn ? 'Selected Technicians Filter' : 'انتخاب کارشناسان ویجت'}
              infoWhatEn="Choose specific ServiceDesk Plus technicians to include in this monitor widget, or leave cleared to show all."
              infoWhatFa="کارشناسان مشخصی را برای نمایش در ویجت انتخاب کنید یا خالی بگذارید تا کل تیم نمایش داده شود."
              infoWhyEn="Useful when displaying a dedicated team or shift performance monitor on a wallboard."
              infoWhyFa="برای نمایش وضعیت عملکرد اعضای یک شیفت یا واحد خاص روی مانیتور بسیار کاربردی است."
              infoExampleEn="Select 5 HelpDesk agents and leave management accounts excluded."
              infoExampleFa="انتخاب ۵ کارشناس پشتیبانی به صورت همزمان."
            />
          </div>
          <div className="flex items-center gap-2 text-[10px]">
            {mergedTechOptions.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onUpdate(
                    {
                      sdpTechnicians: Array.from(
                        new Set([
                          ...(widget.sdpTechnicians || []),
                          ...mergedTechOptions.map((t) => t.name),
                        ])
                      ),
                    },
                    true
                  )
                }
                className="text-indigo-500 hover:underline cursor-pointer"
              >
                {isEn ? 'Select Shown' : 'انتخاب لیست'}
              </button>
            )}
            {(widget.sdpTechnicians || []).length > 0 && (
              <button
                type="button"
                onClick={() => onUpdate({ sdpTechnicians: [] }, true)}
                className="inline-flex items-center gap-0.5 text-slate-500 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>{isEn ? 'All Team' : 'همه کارشناسان'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <Search
            className={`w-3.5 h-3.5 absolute top-2 ${isEn ? 'left-2.5' : 'right-2.5'} text-slate-400`}
          />
          <input
            type="text"
            value={techQuery}
            onChange={(e) => setTechQuery(e.target.value)}
            placeholder={isEn ? 'Search technician name...' : 'جستجوی نام کارشناس...'}
            className={`w-full ${isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'} py-1 rounded border text-[11px] outline-none ${inputCls}`}
          />
        </div>

        {mergedTechOptions.length === 0 ? (
          <div className={`text-[11px] py-1 ${textMuted}`}>
            {isEn
              ? 'No technicians loaded yet. Refresh widget once.'
              : 'هنوز لیست کارشناسان دریافت نشده است. یک بار ویجت را بروزرسانی کنید.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-36 overflow-y-auto custom-scrollbar pt-0.5">
            {mergedTechOptions.map((tech) => {
              const checked = selectedTechSet.has(tech.name.trim().toLowerCase());
              return (
                <button
                  key={tech.name}
                  type="button"
                  onClick={() => toggleTech(tech.name)}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded border text-[11px] text-start cursor-pointer transition min-w-0 ${
                    checked
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-white/20 border-white/40 text-white'
                          : isLightMode
                          ? 'border-slate-300'
                          : 'border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span className="truncate">{tech.name}</span>
                  </span>
                  {tech.count > 0 && (
                    <span className="font-mono text-[10px] opacity-75 shrink-0">{tech.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Custom Title Override */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 min-w-0">
        <span className={textMuted}>{isEn ? 'Custom Title:' : 'عنوان دلخواه ویجت:'}</span>
        <input
          type="text"
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={() => {
            const clean = titleDraft.trim();
            if (clean !== (widget.titleOverride || '')) {
              onUpdate({ titleOverride: clean || undefined }, false);
            }
          }}
          placeholder={isEn ? 'Optional monitor title...' : 'اختیاری (مثلاً وضعیت شیفت صبح)...'}
          className={`min-w-0 max-w-[220px] flex-1 px-2 py-1 rounded border text-xs outline-none ${inputCls}`}
        />
      </div>
    </div>
  );
};
