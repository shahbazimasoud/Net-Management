import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Check,
  Clock,
  Copy,
  Download,
  FileCode2,
  GitCompare,
  Info,
  LineChart as LineChartIcon,
  Printer,
  RefreshCw,
  RotateCcw,
  Settings2,
  Tag,
  Timer,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ManageEngineSdpDateRangePreset,
  SdpNamedOption,
  SdpReportTechnicianMetric,
  SdpTicketsReportPayload,
} from '../types';
import {
  downloadSdpTicketsReportCsv,
  downloadSdpTicketsReportHtml,
  formatReportDuration,
  getDatePresetLabel,
  printSdpTicketsReportPdf,
} from '../utils/manageEngineSdpReportExport';

interface ManageEngineSdpReportTabProps {
  report: SdpTicketsReportPayload | null;
  loading: boolean;
  error: string | null;
  isLightMode: boolean;
  isEn: boolean;
  dateRangePreset: ManageEngineSdpDateRangePreset;
  selectedTechnicians: string[];
  technicianOptions: SdpNamedOption[];
  ictHeadcountOverride: number | null;
  onChangeIctHeadcountOverride: (val: number | null) => void;
  surveyQueryReportId?: string;
  onChangeSurveyQueryReportId?: (id: string) => void;
  onToggleTechnician: (techName: string) => void;
  onClearTechnicians: () => void;
  onRefreshReport: (force?: boolean) => void;
  onOpenTicketById: (ticketId: string) => void;
}

interface ChartSeriesPoint {
  key: string;
  label: string;
  shortLabel: string;
  primary: number;
  secondary?: number;
  extraText?: string;
}

interface InteractiveSvgChartProps {
  title: string;
  subtitle?: string;
  points: ChartSeriesPoint[];
  chartMode: 'bar' | 'line';
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor: string;
  secondaryColor?: string;
  isLightMode: boolean;
  isEn: boolean;
}

const InteractiveSvgChart: React.FC<InteractiveSvgChartProps> = ({
  title,
  subtitle,
  points,
  chartMode,
  primaryLabel,
  secondaryLabel,
  primaryColor,
  secondaryColor = '#0284c7',
  isLightMode,
  isEn,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 220;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const hasSecondary = points.some((p) => p.secondary !== undefined);
  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.primary, p.secondary ?? 0))
  );

  const hovered =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < points.length
      ? points[hoverIdx]
      : null;

  const strokeGrid = isLightMode ? '#e2e8f0' : '#1e293b';
  const labelColor = isLightMode ? '#64748b' : '#94a3b8';

  const slotW = points.length > 0 ? plotW / points.length : plotW;
  const labelStep = Math.max(1, Math.ceil(points.length / 10));

  const primaryLinePoints = useMemo(() => {
    if (points.length === 0) return '';
    return points
      .map((pt, idx) => {
        const cx =
          points.length === 1
            ? padL + plotW / 2
            : padL + idx * slotW + slotW / 2;
        const y = padT + plotH - (pt.primary / maxVal) * plotH;
        return `${cx.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [points, plotW, plotH, maxVal, slotW]);

  const secondaryLinePoints = useMemo(() => {
    if (!hasSecondary || points.length === 0) return '';
    return points
      .map((pt, idx) => {
        const cx =
          points.length === 1
            ? padL + plotW / 2
            : padL + idx * slotW + slotW / 2;
        const y = padT + plotH - ((pt.secondary ?? 0) / maxVal) * plotH;
        return `${cx.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [hasSecondary, points, plotW, plotH, maxVal, slotW]);

  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        isLightMode
          ? 'bg-white border-slate-200'
          : 'bg-slate-900/95 border-slate-800'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className={`text-sm font-bold ${textPrimary}`}>{title}</h3>
          {subtitle && <p className={`text-[11px] mt-0.5 ${textMuted}`}>{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: primaryColor }}
            />
            <span className={textPrimary}>{primaryLabel}</span>
          </span>
          {hasSecondary && secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: secondaryColor }}
              />
              <span className={textPrimary}>{secondaryLabel}</span>
            </span>
          )}
        </div>
      </div>

      {/* Live Hover / Focus Readout Strip */}
      <div
        className={`rounded-lg border px-3 py-1.5 text-[11px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 ${
          isLightMode
            ? 'bg-slate-50 border-slate-200 text-slate-700'
            : 'bg-slate-950/70 border-slate-800 text-slate-300'
        }`}
      >
        {hovered ? (
          <>
            <span className="font-semibold">{hovered.label}</span>
            <span className="flex flex-wrap items-center gap-3">
              <span>
                {primaryLabel}:{' '}
                <strong>
                  {hovered.primary.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </strong>
              </span>
              {hasSecondary && secondaryLabel && (
                <span>
                  {secondaryLabel}:{' '}
                  <strong>
                    {(hovered.secondary ?? 0).toLocaleString(
                      isEn ? 'en-US' : 'fa-IR'
                    )}
                  </strong>
                </span>
              )}
              {hovered.extraText && <span className={textMuted}>{hovered.extraText}</span>}
            </span>
          </>
        ) : (
          <span className={textMuted}>
            {isEn
              ? `Hover any ${chartMode === 'bar' ? 'bar' : 'point'} for exact metrics`
              : `برای مشاهده عدد دقیق نشانگر را روی نمودار ببرید`}
          </span>
        )}
      </div>

      {points.length === 0 ? (
        <div className={`py-10 text-center text-xs ${textMuted}`}>
          {isEn ? 'No data points in this date window.' : 'داده‌ای در این بازه زمانی یافت نشد.'}
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[420px] h-52 select-none"
            onMouseLeave={() => setHoverIdx(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padT + plotH * (1 - ratio);
              const val = Math.round(maxVal * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - padR}
                    y2={y}
                    stroke={strokeGrid}
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    fill={labelColor}
                    fontSize={10}
                    fontFamily="ui-monospace, monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {chartMode === 'bar' ? (
              points.map((pt, idx) => {
                const cx = padL + idx * slotW + slotW / 2;
                const barW = hasSecondary
                  ? Math.max(3, Math.min(18, (slotW * 0.68) / 2))
                  : Math.max(4, Math.min(28, slotW * 0.68));
                const h1 = (pt.primary / maxVal) * plotH;
                const y1 = padT + plotH - h1;
                const x1 = hasSecondary ? cx - barW - 1 : cx - barW / 2;

                const h2 = ((pt.secondary ?? 0) / maxVal) * plotH;
                const y2 = padT + plotH - h2;
                const x2 = cx + 1;

                const isHovered = hoverIdx === idx;
                return (
                  <g
                    key={pt.key}
                    onMouseEnter={() => setHoverIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={padL + idx * slotW}
                      y={padT}
                      width={slotW}
                      height={plotH}
                      fill={
                        isHovered
                          ? isLightMode
                            ? 'rgba(20, 184, 166, 0.08)'
                            : 'rgba(20, 184, 166, 0.12)'
                          : 'transparent'
                      }
                    />
                    <rect
                      x={x1}
                      y={y1}
                      width={barW}
                      height={Math.max(pt.primary > 0 ? 2 : 0, h1)}
                      rx={2}
                      fill={primaryColor}
                      opacity={hoverIdx === null || isHovered ? 1 : 0.65}
                    />
                    {hasSecondary && (
                      <rect
                        x={x2}
                        y={y2}
                        width={barW}
                        height={Math.max((pt.secondary ?? 0) > 0 ? 2 : 0, h2)}
                        rx={2}
                        fill={secondaryColor}
                        opacity={hoverIdx === null || isHovered ? 1 : 0.65}
                      />
                    )}
                    {(idx % labelStep === 0 || idx === points.length - 1) && (
                      <text
                        x={cx}
                        y={height - 10}
                        textAnchor="middle"
                        fill={labelColor}
                        fontSize={9.5}
                        fontFamily="ui-monospace, monospace"
                      >
                        {pt.shortLabel}
                      </text>
                    )}
                  </g>
                );
              })
            ) : (
              <>
                {primaryLinePoints && (
                  <polyline
                    fill="none"
                    stroke={primaryColor}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={primaryLinePoints}
                  />
                )}
                {hasSecondary && secondaryLinePoints && (
                  <polyline
                    fill="none"
                    stroke={secondaryColor}
                    strokeWidth={2.2}
                    strokeDasharray="4 3"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={secondaryLinePoints}
                  />
                )}
                {points.map((pt, idx) => {
                  const cx =
                    points.length === 1
                      ? padL + plotW / 2
                      : padL + idx * slotW + slotW / 2;
                  const y1 = padT + plotH - (pt.primary / maxVal) * plotH;
                  const y2 = padT + plotH - ((pt.secondary ?? 0) / maxVal) * plotH;
                  const isHovered = hoverIdx === idx;
                  return (
                    <g
                      key={pt.key}
                      onMouseEnter={() => setHoverIdx(idx)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={padL + idx * slotW}
                        y={padT}
                        width={slotW}
                        height={plotH}
                        fill="transparent"
                      />
                      {isHovered && (
                        <line
                          x1={cx}
                          y1={padT}
                          x2={cx}
                          y2={padT + plotH}
                          stroke={primaryColor}
                          strokeWidth={1}
                          strokeDasharray="3 3"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={y1}
                        r={isHovered ? 5 : 3}
                        fill={primaryColor}
                      />
                      {hasSecondary && (
                        <circle
                          cx={cx}
                          cy={y2}
                          r={isHovered ? 4.5 : 2.5}
                          fill={secondaryColor}
                        />
                      )}
                      {(idx % labelStep === 0 || idx === points.length - 1) && (
                        <text
                          x={cx}
                          y={height - 10}
                          textAnchor="middle"
                          fill={labelColor}
                          fontSize={9.5}
                          fontFamily="ui-monospace, monospace"
                        >
                          {pt.shortLabel}
                        </text>
                      )}
                    </g>
                  );
                })}
              </>
            )}
          </svg>
        </div>
      )}
    </div>
  );
};

export const ManageEngineSdpReportTab: React.FC<ManageEngineSdpReportTabProps> = ({
  report,
  loading,
  error,
  isLightMode,
  isEn,
  dateRangePreset,
  selectedTechnicians,
  technicianOptions,
  ictHeadcountOverride,
  onChangeIctHeadcountOverride,
  surveyQueryReportId = '',
  onChangeSurveyQueryReportId,
  onToggleTechnician,
  onClearTechnicians,
  onRefreshReport,
  onOpenTicketById,
}) => {
  const [chartMode, setChartMode] = useState<'bar' | 'line'>('bar');
  const [techChartMetric, setTechChartMetric] = useState<
    'volume' | 'worklogs' | 'latency'
  >('volume');
  const [showSurveyConfig, setShowSurveyConfig] = useState(false);
  const [surveyReportIdDraft, setSurveyReportIdDraft] = useState(surveyQueryReportId);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    setSurveyReportIdDraft(surveyQueryReportId);
  }, [surveyQueryReportId]);

  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/95 border-slate-800 shadow-lg shadow-slate-950/30';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 focus:border-teal-500 outline-none'
    : 'bg-slate-950 border border-slate-700 text-slate-100 focus:border-teal-500 outline-none';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const fmt = (n: number, decimals = 0) =>
    n.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });

  const nonUnassignedTechs = useMemo(
    () => technicianOptions.filter((t) => t.name && t.id !== '__unassigned__'),
    [technicianOptions]
  );

  const dailyPoints: ChartSeriesPoint[] = useMemo(() => {
    if (!report) return [];
    const scoped = report.selectedTechnicians.length > 0;
    return report.dailySeries.map((d) => ({
      key: d.key,
      label: d.label,
      shortLabel: d.label.slice(5), // MM-DD
      primary: scoped ? d.selectedIncomingCount : d.incomingCount,
      secondary: scoped ? d.selectedResolvedCount : d.resolvedCount,
      extraText:
        scoped && d.incomingCount !== d.selectedIncomingCount
          ? `${isEn ? 'All staff:' : 'کل تیم:'} ${d.incomingCount}`
          : undefined,
    }));
  }, [report, isEn]);

  const hourlyPoints: ChartSeriesPoint[] = useMemo(() => {
    if (!report) return [];
    const scoped = report.selectedTechnicians.length > 0;
    return report.hourlySeries.map((h) => ({
      key: String(h.hour),
      label: `${h.label} – ${String(h.hour).padStart(2, '0')}:59`,
      shortLabel: String(h.hour).padStart(2, '0'),
      primary: scoped ? h.selectedIncomingCount : h.incomingCount,
      extraText: `${isEn ? 'Avg/day:' : 'میانگین روزانه:'} ${fmt(h.avgPerDay, 2)} · ${fmt(h.sharePct, 1)}%`,
    }));
  }, [report, isEn]);

  const monthlyPoints: ChartSeriesPoint[] = useMemo(() => {
    if (!report) return [];
    const scoped = report.selectedTechnicians.length > 0;
    return report.monthlySeries.map((m) => ({
      key: m.monthKey,
      label: m.monthKey,
      shortLabel: m.monthKey,
      primary: m.incomingCount,
      secondary: scoped ? m.selectedResolvedClosedCount : m.resolvedClosedCount,
    }));
  }, [report]);

  const techChartPoints: ChartSeriesPoint[] = useMemo(() => {
    if (!report) return [];
    const list =
      report.selectedTechnicians.length > 0
        ? report.selectedTechnicianMetrics
        : report.technicianMetrics.filter((t) => !t.isUnassigned).slice(0, 14);
    return list.map((t) => {
      if (techChartMetric === 'worklogs') {
        return {
          key: t.technicianId,
          label: t.technicianName,
          shortLabel: t.technicianName.slice(0, 10),
          primary: t.totalWorklogEntries,
          secondary: Math.round(t.worklogCoveragePct),
          extraText: `${formatReportDuration(t.totalWorklogTimeMs, isEn)}`,
        };
      }
      if (techChartMetric === 'latency') {
        const respMins =
          t.avgFirstResponseLatencyMs !== null
            ? Math.round(t.avgFirstResponseLatencyMs / 60_000)
            : 0;
        const statusMins =
          t.avgFirstStatusChangeLatencyMs !== null
            ? Math.round(t.avgFirstStatusChangeLatencyMs / 60_000)
            : 0;
        return {
          key: t.technicianId,
          label: t.technicianName,
          shortLabel: t.technicianName.slice(0, 10),
          primary: respMins,
          secondary: statusMins,
          extraText: `${isEn ? 'Resolution:' : 'میانگین حل:'} ${formatReportDuration(t.avgResolutionMs, isEn)}`,
        };
      }
      return {
        key: t.technicianId,
        label: t.technicianName,
        shortLabel: t.technicianName.slice(0, 10),
        primary: t.totalTickets,
        secondary: t.resolvedCount,
        extraText: `${fmt(t.resolutionRatePct, 1)}% ${isEn ? 'resolved' : 'مرتفع‌شده'}`,
      };
    });
  }, [report, techChartMetric, isEn]);

  const peakHour = useMemo(() => {
    if (!report) return null;
    const scoped = report.selectedTechnicians.length > 0;
    return [...report.hourlySeries].sort((a, b) => {
      const av = scoped ? a.selectedIncomingCount : a.incomingCount;
      const bv = scoped ? b.selectedIncomingCount : b.incomingCount;
      return bv - av;
    })[0];
  }, [report]);

  const worklogCoverageRanking = useMemo(() => {
    if (!report) return [];
    return [...report.technicianMetrics]
      .filter((t) => !t.isUnassigned && (t.totalTickets > 0 || t.totalWorklogEntries > 0))
      .sort(
        (a, b) =>
          b.worklogCoveragePct - a.worklogCoveragePct ||
          b.totalWorklogEntries - a.totalWorklogEntries ||
          b.totalWorklogTimeMs - a.totalWorklogTimeMs
      );
  }, [report]);

  const displayedTechnicians: SdpReportTechnicianMetric[] = useMemo(() => {
    if (!report) return [];
    if (report.selectedTechnicians.length > 0) {
      return report.selectedTechnicianMetrics;
    }
    return report.technicianMetrics;
  }, [report]);

  return (
    <div className="space-y-5">
      {/* Report Scope, ICT Headcount & Export Action Bar */}
      <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceBg}`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <BarChart3 className="w-5 h-5 text-teal-500 shrink-0" />
              <h2 className={`text-base font-bold ${textPrimary}`}>
                {isEn
                  ? 'Ticketing Analytics & Performance Report'
                  : 'گزارش جامع تحلیلی و عملکرد تیکتینگ'}
              </h2>
              {report?.isComparisonMode && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-500">
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? `Comparison Mode (${selectedTechnicians.length} Technicians)`
                      : `حالت مقایسه‌ای فعال (${fmt(selectedTechnicians.length)} کارشناس)`}
                  </span>
                </span>
              )}
            </div>
            <p className={`text-xs ${textMuted}`}>
              {isEn
                ? `Active date filter: ${getDatePresetLabel(dateRangePreset, true)}.${
                    report
                      ? dateRangePreset !== 'all'
                        ? report.truncated
                          ? ` Scanned ${fmt(report.scannedCount)} tickets in window (reached safety cap).`
                          : ` Full date window scanned (${fmt(report.inRangeAllCount)} matching tickets, no recent-ticket cap).`
                        : ` Scanned ${fmt(report.scannedCount)} recent tickets.`
                      : ''
                  } Select 2+ technicians below or in filters to compare side-by-side.`
                : `بازه زمانی فعال: ${getDatePresetLabel(dateRangePreset, false)}.${
                    report
                      ? dateRangePreset !== 'all'
                        ? report.truncated
                          ? ` تعداد ${fmt(report.scannedCount)} تیکت در بازه بررسی شد (سقف ایمنی اسکن).`
                          : ` کل بازه تاریخ بدون محدودیت تعداد تیکت اخیر محاسبه شد (${fmt(report.inRangeAllCount)} تیکت مطابق).`
                        : ` تعداد ${fmt(report.scannedCount)} تیکت اخیر بررسی شد.`
                      : ''
                  } با انتخاب ۲ کارشناس یا بیشتر، حالت مقایسه‌ای خودکار فعال می‌شود.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Chart Mode Toggle (Bar / Line) */}
            <div
              className={`inline-flex rounded-lg border p-0.5 ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setChartMode('bar')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  chartMode === 'bar'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-slate-800 text-slate-100'
                    : textMuted
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Bar Charts' : 'نمودار میله‌ای'}</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode('line')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  chartMode === 'line'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-slate-800 text-slate-100'
                    : textMuted
                }`}
              >
                <LineChartIcon className="w-3.5 h-3.5" />
                <span>{isEn ? 'Line Charts' : 'نمودار خطی'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onRefreshReport(true)}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-500' : ''}`} />
              <span>{isEn ? 'Recalculate' : 'بروزرسانی گزارش'}</span>
            </button>

            {report && (
              <>
                <button
                  type="button"
                  onClick={() => downloadSdpTicketsReportHtml(report, isEn)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>{isEn ? 'HTML Report' : 'دریافت گزارش HTML'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => printSdpTicketsReportPdf(report, isEn)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5 text-teal-500" />
                  <span>{isEn ? 'Print / PDF' : 'چاپ / PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadSdpTicketsReportCsv(report, isEn)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isEn ? 'CSV' : 'خروجی CSV'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Interactive ICT Staff / Multi-Technician Selection & Headcount */}
        <div
          className={`rounded-lg border p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 ${subSurfaceBg}`}
        >
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Users className="w-3.5 h-3.5 text-teal-500 shrink-0" />
              <span className={`font-semibold ${textPrimary}`}>
                {isEn
                  ? 'Select / Compare Technicians (Syncs with Active Filter):'
                  : 'انتخاب و مقایسه کارشناسان ICT (همگام با فیلتر بالا):'}
              </span>
              {selectedTechnicians.length > 0 && (
                <button
                  type="button"
                  onClick={onClearTechnicians}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isEn ? 'Clear selection' : 'نمایش همه'}</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 max-h-24 overflow-y-auto">
              {nonUnassignedTechs.map((t) => {
                const active = selectedTechnicians.includes(t.name);
                return (
                  <button
                    key={t.id || t.name}
                    type="button"
                    onClick={() => onToggleTechnician(t.name)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white border-teal-600'
                        : isLightMode
                        ? 'bg-white border-slate-200 text-slate-700 hover:border-teal-400'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-teal-500/50'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs">
            <label className={textMuted} htmlFor="sdp-ict-headcount">
              {isEn ? 'ICT Staff Count (Per-Capita):' : 'تعداد نفرات ICT برای سرانه:'}
            </label>
            <input
              id="sdp-ict-headcount"
              type="number"
              min={1}
              max={500}
              value={ictHeadcountOverride ?? ''}
              placeholder={String(report?.ictStaffHeadcount ?? 1)}
              onChange={(e) => {
                const raw = e.target.value.trim();
                if (!raw) {
                  onChangeIctHeadcountOverride(null);
                  return;
                }
                const n = Number(raw);
                if (Number.isFinite(n) && n >= 1) {
                  onChangeIctHeadcountOverride(Math.round(n));
                }
              }}
              className={`w-20 px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums ${inputCls}`}
            />
            {ictHeadcountOverride !== null && (
              <button
                type="button"
                onClick={() => onChangeIctHeadcountOverride(null)}
                className={`text-[11px] hover:underline cursor-pointer ${textMuted}`}
              >
                {isEn ? 'Auto' : 'خودکار'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          className={`rounded-xl border p-4 flex items-start justify-between gap-3 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
          <button
            type="button"
            onClick={() => onRefreshReport(true)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            {isEn ? 'Retry' : 'تلاش مجدد'}
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !report && (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className={`h-24 rounded-xl border ${
                  isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
                }`}
              />
            ))}
          </div>
          <div
            className={`h-64 rounded-xl border ${
              isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}
          />
        </div>
      )}

      {/* Main Analytics Content */}
      {report && (
        <>
          {/* Capability / Warnings Notice */}
          {(!report.capabilities.surveyApiSupported || report.warnings.length > 0) && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs space-y-1 ${
                isLightMode
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
              }`}
            >
              {!report.capabilities.surveyApiSupported && (
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    {isEn
                      ? report.capabilities.surveySourceNote
                      : report.capabilities.surveySourceNoteFa}
                  </span>
                </div>
              )}
              {report.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2 opacity-90">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* 8-Card Executive KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. Total All-Technicians Incoming */}
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Total Incoming (All ICT)' : 'کل تیکت‌های ورودی در بازه (همه)'}
              </div>
              <div className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${textPrimary}`}>
                {fmt(report.summary.totalAllIncoming)}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${fmt(report.summary.avgTicketsPerDay, 2)}/day · ${report.rangeDays}d window`
                  : `میانگین ${fmt(report.summary.avgTicketsPerDay, 2)} در روز · بازه ${fmt(report.rangeDays)} روز`}
              </div>
            </div>

            {/* 2. Per-Capita per ICT Technician */}
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Tickets per ICT Staff (Per-Capita)' : 'سرانه تیکت به ازای نفر ICT'}
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-500">
                {fmt(report.summary.perCapitaAllTickets, 2)}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${fmt(report.summary.totalAllIncoming)} ÷ ${fmt(report.ictStaffHeadcount)} staff (${report.ictStaffSource === 'selected' ? 'selected' : 'catalog'})`
                  : `${fmt(report.summary.totalAllIncoming)} ÷ ${fmt(report.ictStaffHeadcount)} نفر (${report.ictStaffSource === 'selected' ? 'بر اساس انتخابی' : 'کل کارشناسان'})`}
              </div>
            </div>

            {/* 3. Selected Technicians Ticket Volume & Resolved */}
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {selectedTechnicians.length > 0
                  ? isEn
                    ? `Selected Technicians (${selectedTechnicians.length})`
                    : `تیکت‌های نفرات انتخاب‌شده (${fmt(selectedTechnicians.length)})`
                  : isEn
                  ? 'Resolved / Closed Tickets'
                  : 'تیکت‌های مرتفع و بسته‌شده'}
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-sky-500">
                {fmt(report.summary.selectedTechTotal)}
                <span className={`text-sm font-normal ms-1.5 ${textMuted}`}>
                  ({fmt(report.summary.selectedTechSharePct, 1)}%)
                </span>
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${fmt(report.summary.totalResolvedClosedSelected)} resolved in range`
                  : `${fmt(report.summary.totalResolvedClosedSelected)} تیکت مرتفع شده`}
              </div>
            </div>

            {/* 4. Monthly Closed Average */}
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Monthly Closed Average' : 'میانگین بستن تیکت در ماه'}
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-500">
                {fmt(
                  selectedTechnicians.length > 0
                    ? report.summary.avgMonthlyClosedSelected
                    : report.summary.avgMonthlyClosedAll,
                  1
                )}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `Team avg: ${fmt(report.summary.avgMonthlyClosedAll, 1)}/mo (${fmt(report.rangeMonths, 1)} mo)`
                  : `میانگین کل تیم: ${fmt(report.summary.avgMonthlyClosedAll, 1)} در ماه (${fmt(report.rangeMonths, 1)} ماه)`}
              </div>
            </div>

            {/* 5. Avg Resolution Time */}
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Avg Time to Resolve' : 'میانگین زمان حل تیکت'}
              </div>
              <div className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${textPrimary}`}>
                {formatReportDuration(
                  selectedTechnicians.length > 0
                    ? report.summary.avgResolutionMsSelected
                    : report.summary.avgResolutionMsAll,
                  isEn
                )}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `All ICT avg: ${formatReportDuration(report.summary.avgResolutionMsAll, true)}`
                  : `میانگین کل تیم: ${formatReportDuration(report.summary.avgResolutionMsAll, false)}`}
              </div>
            </div>

            {/* 6. First Response & First Status Change Latency */}
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn
                  ? 'Arrival -> Response / Status Chg'
                  : 'از رسیدن تیکت تا پاسخ / تغییر وضعیت'}
              </div>
              <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-indigo-400">
                {formatReportDuration(
                  selectedTechnicians.length > 0
                    ? report.summary.avgFirstResponseLatencyMsSelected
                    : report.summary.avgFirstResponseLatencyMsAll,
                  isEn
                )}
                <span className={`mx-1.5 font-normal ${textMuted}`}>/</span>
                {formatReportDuration(
                  selectedTechnicians.length > 0
                    ? report.summary.avgFirstStatusChangeLatencyMsSelected
                    : report.summary.avgFirstStatusChangeLatencyMsAll,
                  isEn
                )}
              </div>
              <div className={`mt-1 text-[11px] ${textMuted}`}>
                {isEn
                  ? '1st Response latency / 1st Status change'
                  : 'میانگین اولین پاسخ / اولین تغییر وضعیت'}
              </div>
            </div>

            {/* 7. Worklog Leader & #1 vs #2 Margin */}
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Worklog Leader (#1 vs #2)' : 'بیشترین ثبت تایم‌لاگ (اختلاف با نفر دوم)'}
              </div>
              <div className="mt-1.5 text-base font-bold truncate text-amber-500">
                {report.worklogLeaderByEntries.leader
                  ? report.worklogLeaderByEntries.leader.technicianName
                  : '—'}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {report.worklogLeaderByEntries.leader
                  ? isEn
                    ? `${fmt(report.worklogLeaderByEntries.leader.totalWorklogEntries)} logs (+${fmt(report.worklogLeaderByEntries.marginEntries)} more than #2)`
                    : `${fmt(report.worklogLeaderByEntries.leader.totalWorklogEntries)} ثبت (+${fmt(report.worklogLeaderByEntries.marginEntries)} مورد بیشتر از نفر دوم)`
                  : isEn
                  ? 'No worklog entries found'
                  : 'تایم‌لاگی ثبت نشده است'}
              </div>
            </div>

            {/* 8. Survey Participation & Reopened Count */}
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-xs font-medium ${textMuted}`}>
                {isEn ? 'Survey Participation / Reopened' : 'مشارکت نظرسنجی / بازگشایی مجدد'}
              </div>
              <div className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${textPrimary}`}>
                {fmt(report.summary.surveyParticipationAllPct, 1)}%
                <span className={`text-sm font-normal mx-1.5 ${textMuted}`}>·</span>
                <span className="text-rose-500">
                  {fmt(
                    selectedTechnicians.length > 0
                      ? report.summary.reopenedCountSelected
                      : report.summary.reopenedCountAll
                  )}{' '}
                  {isEn ? 'reopened' : 'بازگشایی'}
                </span>
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${fmt(report.summary.surveyRespondedAll)} of ${fmt(report.summary.totalAllIncoming)} tickets surveyed`
                  : `${fmt(report.summary.surveyRespondedAll)} نظر از ${fmt(report.summary.totalAllIncoming)} تیکت`}
              </div>
            </div>
          </div>

          {/* Multi-User Comparison Mode Panel (Activates when >= 2 technicians selected) */}
          {report.isComparisonMode && report.selectedTechnicianMetrics.length >= 2 && (
            <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceBg}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <GitCompare className="w-5 h-5 text-indigo-500 shrink-0" />
                  <div>
                    <h3 className={`text-sm font-bold ${textPrimary}`}>
                      {isEn
                        ? `Multi-Technician Comparison Matrix (${report.selectedTechnicianMetrics.length} Selected)`
                        : `مقایسه هم‌زمان کارشناسان انتخاب‌شده (${fmt(report.selectedTechnicianMetrics.length)} نفر)`}
                    </h3>
                    <p className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? 'Side-by-side comparison across ticket volume, resolution speed, lifecycle latencies, worklog coverage, reopen rate, and surveys.'
                        : 'مقایسه کنار هم تعداد تیکت، حل‌شده، میانگین زمان حل، سرعت پاسخ و تغییر وضعیت، پوشش تایم‌لاگ، بازگشایی و نظرسنجی.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase tracking-wide ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2.5 px-3 text-start">{isEn ? 'Metric' : 'شاخص'}</th>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <th key={t.technicianId} className="py-2.5 px-3 text-end">
                          {t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-mono tabular-nums">
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Total Tickets (% Share)' : 'کل تیکت‌ها (سهم %)'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className={`py-2 px-3 text-end font-bold ${textPrimary}`}>
                          {fmt(t.totalTickets)} ({fmt(t.sharePct, 1)}%)
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Resolved / Closed (%)' : 'مرتفع / بسته‌شده (%)'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className="py-2 px-3 text-end text-emerald-500 font-semibold">
                          {fmt(t.resolvedCount)} ({fmt(t.resolutionRatePct, 1)}%)
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Avg Resolution Duration' : 'میانگین زمان حل تیکت'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className={`py-2 px-3 text-end ${textPrimary}`}>
                          {formatReportDuration(t.avgResolutionMs, isEn)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Arrival -> 1st Response' : 'زمان رسیدن تا اولین پاسخ'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className={`py-2 px-3 text-end ${textPrimary}`}>
                          {formatReportDuration(t.avgFirstResponseLatencyMs, isEn)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Arrival -> 1st Status Change' : 'زمان رسیدن تا تغییر وضعیت'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className={`py-2 px-3 text-end ${textPrimary}`}>
                          {formatReportDuration(t.avgFirstStatusChangeLatencyMs, isEn)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Worklog Entries / Time' : 'تعداد و زمان تایم‌لاگ'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className={`py-2 px-3 text-end ${textPrimary}`}>
                          {fmt(t.totalWorklogEntries)} · {formatReportDuration(t.totalWorklogTimeMs, isEn)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Worklog Coverage (%)' : 'پوشش تایم‌لاگ (% تیکت‌ها)'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className="py-2 px-3 text-end text-teal-500 font-semibold">
                          {fmt(t.worklogCoveragePct, 1)}% ({fmt(t.ticketsWithWorklogCount)}/{fmt(t.totalTickets)})
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Reopened Tickets' : 'تیکت‌های بازگشایی‌شده'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className="py-2 px-3 text-end text-rose-500">
                          {fmt(t.reopenedCount)} ({fmt(t.reopenedRatePct, 1)}%)
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className={`py-2 px-3 font-sans font-semibold ${textPrimary}`}>
                        {isEn ? 'Survey Satisfied / Dissatisfied' : 'نظرسنجی راضی / ناراضی'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => (
                        <td key={t.technicianId} className={`py-2 px-3 text-end ${textPrimary}`}>
                          {t.surveyCount > 0
                            ? `${fmt(t.satisfiedPct, 1)}% / ${fmt(t.dissatisfiedPct, 1)}% (${fmt(t.surveyCount)})`
                            : '0 (—)'}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Charts Grid: Daily + Hourly */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <InteractiveSvgChart
              title={
                isEn
                  ? 'Daily Tickets (Incoming vs Resolved)'
                  : 'تیکت‌های روزانه (ورودی در برابر مرتفع‌شده)'
              }
              subtitle={
                isEn
                  ? `Daily average: ${fmt(report.summary.avgTicketsPerDay, 2)} tickets/day`
                  : `میانگین روزانه: ${fmt(report.summary.avgTicketsPerDay, 2)} تیکت در روز`
              }
              points={dailyPoints}
              chartMode={chartMode}
              primaryLabel={isEn ? 'Incoming' : 'ورودی'}
              secondaryLabel={isEn ? 'Resolved / Closed' : 'مرتفع / بسته'}
              primaryColor="#0d9488"
              secondaryColor="#0284c7"
              isLightMode={isLightMode}
              isEn={isEn}
            />

            <InteractiveSvgChart
              title={
                isEn
                  ? 'Hourly Distribution (00:00 – 23:00)'
                  : 'توزیع ساعتی تیکت‌ها در ۲۴ ساعت شبانه‌روز'
              }
              subtitle={
                peakHour
                  ? isEn
                    ? `Peak hour: ${peakHour.label} (${fmt(selectedTechnicians.length > 0 ? peakHour.selectedIncomingCount : peakHour.incomingCount)} tickets)`
                    : `شلوغ‌ترین ساعت: ${peakHour.label} (${fmt(selectedTechnicians.length > 0 ? peakHour.selectedIncomingCount : peakHour.incomingCount)} تیکت)`
                  : undefined
              }
              points={hourlyPoints}
              chartMode={chartMode}
              primaryLabel={isEn ? 'Tickets in Hour' : 'تیکت در ساعت'}
              primaryColor="#6366f1"
              isLightMode={isLightMode}
              isEn={isEn}
            />
          </div>

          {/* Charts Grid: Monthly Trend + Technician Metric Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <InteractiveSvgChart
              title={
                isEn
                  ? 'Monthly Closed & Incoming Trend'
                  : 'روند ماهانه تیکت‌های ورودی و بسته‌شده'
              }
              subtitle={
                isEn
                  ? `Monthly closed average: ${fmt(report.summary.avgMonthlyClosedAll, 1)} tickets/month`
                  : `میانگین بستن تیکت در ماه: ${fmt(report.summary.avgMonthlyClosedAll, 1)} تیکت`
              }
              points={monthlyPoints}
              chartMode={chartMode}
              primaryLabel={isEn ? 'Incoming' : 'ورودی ماهانه'}
              secondaryLabel={isEn ? 'Closed / Resolved' : 'بسته / مرتفع‌شده'}
              primaryColor="#0f766e"
              secondaryColor="#10b981"
              isLightMode={isLightMode}
              isEn={isEn}
            />

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {(['volume', 'worklogs', 'latency'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTechChartMetric(m)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                      techChartMetric === m
                        ? 'bg-teal-600 text-white border-teal-600'
                        : isLightMode
                        ? 'bg-white border-slate-200 text-slate-600'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                    }`}
                  >
                    {m === 'volume'
                      ? isEn
                        ? 'Tickets vs Resolved'
                        : 'تیکت در برابر حل‌شده'
                      : m === 'worklogs'
                      ? isEn
                        ? 'Worklogs vs Coverage %'
                        : 'تایم‌لاگ و درصد پوشش'
                      : isEn
                      ? 'Response & Status Latency (m)'
                      : 'تاخیر پاسخ و تغییر وضعیت (دقیقه)'}
                  </button>
                ))}
              </div>
              <InteractiveSvgChart
                title={
                  isEn
                    ? 'Technician Performance Comparison Chart'
                    : 'نمودار مقایسه عملکرد کارشناسان'
                }
                points={techChartPoints}
                chartMode={chartMode}
                primaryLabel={
                  techChartMetric === 'volume'
                    ? isEn
                      ? 'Total Tickets'
                      : 'کل تیکت‌ها'
                    : techChartMetric === 'worklogs'
                    ? isEn
                      ? 'Worklog Entries'
                      : 'تعداد تایم‌لاگ'
                    : isEn
                    ? '1st Response (min)'
                    : 'اولین پاسخ (دقیقه)'
                }
                secondaryLabel={
                  techChartMetric === 'volume'
                    ? isEn
                      ? 'Resolved'
                      : 'مرتفع‌شده'
                    : techChartMetric === 'worklogs'
                    ? isEn
                      ? 'Coverage %'
                      : 'پوشش %'
                    : isEn
                    ? '1st Status Chg (min)'
                    : 'تغییر وضعیت (دقیقه)'
                }
                primaryColor="#0d9488"
                secondaryColor="#f59e0b"
                isLightMode={isLightMode}
                isEn={isEn}
              />
            </div>
          </div>

          {/* Ticket Tags Frequency & Access Follow-Up Breakdown */}
          <div className={`rounded-xl border p-4 sm:p-5 space-y-3 ${surfaceBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-sky-500 shrink-0" />
                <div>
                  <h3 className={`text-sm font-bold ${textPrimary}`}>
                    {isEn
                      ? 'Ticket Tags & Access Follow-Up Frequency (%)'
                      : 'تحلیل تگ‌های تیکت و درصد فراوانی (پیگیری دسترسی و سایر موضوعات)'}
                  </h3>
                  <p className={`text-[11px] ${textMuted}`}>
                    {isEn
                      ? 'Percentage distribution of tags recorded on tickets within the active scope & date range.'
                      : 'درصد تکرار هر تگ به نسبت کل تیکت‌ها و تیکت‌های دارای تگ در بازه و فیلتر انتخاب‌شده.'}
                  </p>
                </div>
              </div>
              <div className={`text-xs font-mono tabular-nums ${textMuted}`}>
                {fmt(report.summary.taggedTicketsCount)} / {fmt(report.inRangeSelectedCount)}{' '}
                {isEn ? 'tagged' : 'دارای تگ'} ({fmt(report.summary.taggedTicketsPct, 1)}%) ·{' '}
                {fmt(report.summary.distinctTagsCount)} {isEn ? 'tags' : 'تگ یکتا'}
              </div>
            </div>

            {report.tagMetrics.length === 0 ? (
              <div className={`rounded-lg border p-5 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                {isEn
                  ? 'No tags were found on tickets in this date range.'
                  : 'در این بازه زمانی تگی روی تیکت‌ها ثبت نشده است.'}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2 px-2.5 text-start">{isEn ? 'Tag' : 'نام تگ'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Tickets' : 'تعداد'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? '% of All' : 'درصد از کل'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? '% of Tagged' : 'سهم تگ‌دار'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Resolved' : 'مرتفع‌شده'}</th>
                      <th className="py-2 px-2.5 text-start">{isEn ? 'Top Technicians' : 'کارشناسان مرتبط'}</th>
                      <th className="py-2 px-2.5 text-start">{isEn ? 'Ticket #IDs' : 'شماره تیکت‌ها'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {report.tagMetrics.map((tg) => (
                      <tr key={tg.tagName}>
                        <td className="py-2.5 px-2.5">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: tg.color || '#0ea5e9' }}
                            />
                            <span className={`font-semibold ${textPrimary}`}>{tg.tagName}</span>
                          </div>
                        </td>
                        <td className={`py-2.5 px-2.5 text-end font-mono tabular-nums font-bold ${textPrimary}`}>
                          {fmt(tg.ticketCount)}
                        </td>
                        <td className="py-2.5 px-2.5 text-end font-mono tabular-nums">
                          <div className="inline-flex flex-col items-end gap-1 min-w-[78px]">
                            <span className="text-sky-500 font-bold">{fmt(tg.shareOfAllTicketsPct, 1)}%</span>
                            <div className={`h-1.5 w-16 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                              <div
                                className="h-full rounded-full bg-sky-500"
                                style={{ width: `${Math.min(100, Math.max(4, tg.shareOfAllTicketsPct))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className={`py-2.5 px-2.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {fmt(tg.shareOfTaggedTicketsPct, 1)}%
                        </td>
                        <td className="py-2.5 px-2.5 text-end font-mono tabular-nums text-emerald-500 font-semibold">
                          {fmt(tg.resolvedCount)}
                        </td>
                        <td className={`py-2.5 px-2.5 text-[11px] ${textMuted}`}>
                          {tg.topTechnicians.length > 0
                            ? tg.topTechnicians.map((x) => `${x.technicianName} (${fmt(x.count)})`).join(' · ')
                            : '—'}
                        </td>
                        <td className="py-2.5 px-2.5 text-[11px] font-mono">
                          <div className="flex flex-wrap gap-1.5 max-w-[240px]">
                            {tg.ticketIds.slice(0, 12).map((id) => (
                              <button
                                key={`${tg.tagName}-${id}`}
                                type="button"
                                onClick={() => onOpenTicketById(id)}
                                className="text-teal-500 hover:underline cursor-pointer"
                              >
                                #{id}
                              </button>
                            ))}
                            {tg.ticketIds.length > 12 && (
                              <span className={textMuted}>+{fmt(tg.ticketIds.length - 12)}</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Worklog Leaderboard & Coverage Ratio Ranking */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`rounded-xl border p-4 sm:p-5 space-y-3 ${surfaceBg}`}>
              <div className="flex items-start gap-2">
                <Award className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <h3 className={`text-sm font-bold ${textPrimary}`}>
                    {isEn
                      ? 'Worklog Leaders & Coverage Ranking'
                      : 'برترین‌های تایم‌لاگ و درصد ثبت تایم‌لاگ به نسبت تیکت'}
                  </h3>
                  <p className={`text-[11px] ${textMuted}`}>
                    {isEn
                      ? 'Calculated strictly from worklogs logged personally by each technician.'
                      : 'محاسبه دقیقاً بر اساس ورک‌تایم‌هایی که خود کارشناس ثبت کرده است.'}
                  </p>
                </div>
              </div>

              <div className={`rounded-lg border p-3 text-xs space-y-1.5 ${subSurfaceBg}`}>
                <div>
                  <span className={textMuted}>
                    {isEn ? 'Most Worklog Entries: ' : 'بیشترین تعداد تایم‌لاگ: '}
                  </span>
                  {report.worklogLeaderByEntries.leader ? (
                    <strong className={textPrimary}>
                      {report.worklogLeaderByEntries.leader.technicianName} (
                      {fmt(report.worklogLeaderByEntries.leader.totalWorklogEntries)})
                      {report.worklogLeaderByEntries.runnerUp && (
                        <span className="text-teal-500 ms-1.5">
                          {isEn
                            ? `+${fmt(report.worklogLeaderByEntries.marginEntries)} more than #2 (${report.worklogLeaderByEntries.runnerUp.technicianName})`
                            : `${fmt(report.worklogLeaderByEntries.marginEntries)} مورد بیشتر از نفر دوم (${report.worklogLeaderByEntries.runnerUp.technicianName})`}
                        </span>
                      )}
                    </strong>
                  ) : (
                    <span className={textMuted}>—</span>
                  )}
                </div>
                <div>
                  <span className={textMuted}>
                    {isEn ? 'Most Worklog Time: ' : 'بیشترین مجموع زمان تایم‌لاگ: '}
                  </span>
                  {report.worklogLeaderByDuration.leader ? (
                    <strong className={textPrimary}>
                      {report.worklogLeaderByDuration.leader.technicianName} (
                      {formatReportDuration(
                        report.worklogLeaderByDuration.leader.totalWorklogTimeMs,
                        isEn
                      )}
                      )
                      {report.worklogLeaderByDuration.runnerUp && (
                        <span className="text-teal-500 ms-1.5">
                          {isEn
                            ? `+${formatReportDuration(report.worklogLeaderByDuration.marginDurationMs, true)} more`
                            : `+${formatReportDuration(report.worklogLeaderByDuration.marginDurationMs, false)} بیشتر`}
                        </span>
                      )}
                    </strong>
                  ) : (
                    <span className={textMuted}>—</span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2 px-2.5 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Tickets' : 'تیکت'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Self WL' : 'ثبت خودکارشناس'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Coverage %' : 'درصد ثبت'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Entries / Time' : 'تعداد / مدت'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-mono tabular-nums">
                    {worklogCoverageRanking.map((t) => (
                      <tr key={t.technicianId}>
                        <td className={`py-2 px-2.5 font-sans font-medium ${textPrimary}`}>
                          {t.technicianName}
                        </td>
                        <td className={`py-2 px-2.5 text-end ${textMuted}`}>{fmt(t.totalTickets)}</td>
                        <td className={`py-2 px-2.5 text-end ${textPrimary}`}>
                          {fmt(t.ticketsWithWorklogCount)}
                          {typeof t.selfLoggedDistinctTicketsCount === 'number' &&
                            t.selfLoggedDistinctTicketsCount > t.ticketsWithWorklogCount && (
                              <span
                                className={`ms-1 text-[10px] ${textMuted}`}
                                title={
                                  isEn
                                    ? 'Total distinct tickets where technician self-logged worktime (including shared tickets)'
                                    : 'مجموع کل تیکت‌هایی که کارشناس شخصاً زمان ثبت کرده (شامل تیکت‌های همکاران)'
                                }
                              >
                                (+{fmt(t.selfLoggedDistinctTicketsCount - t.ticketsWithWorklogCount)})
                              </span>
                            )}
                        </td>
                        <td className="py-2 px-2.5 text-end text-teal-500 font-bold">
                          {fmt(t.worklogCoveragePct, 1)}%
                        </td>
                        <td className={`py-2 px-2.5 text-end ${textMuted}`}>
                          {fmt(t.totalWorklogEntries)} · {formatReportDuration(t.totalWorklogTimeMs, isEn)}
                        </td>
                      </tr>
                    ))}
                    {worklogCoverageRanking.length === 0 && (
                      <tr>
                        <td colSpan={5} className={`py-6 text-center font-sans ${textMuted}`}>
                          {isEn ? 'No technician worklog records in range.' : 'داده تایم‌لاگ برای کارشناسان یافت نشد.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Customer Satisfaction Survey Breakdown by Technician + Ticket IDs */}
            <div className={`rounded-xl border p-4 sm:p-5 space-y-3 ${surfaceBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div>
                    <h3 className={`text-sm font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Survey Satisfaction Breakdown (Resolved Tickets)'
                        : 'جزئیات نظرسنجی کارشناسان (تیکت‌های مرتفع‌شده، درصد و شماره تیکت‌ها)'}
                    </h3>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                    {fmt(report.summary.surveyParticipationAllPct, 1)}%{' '}
                    {isEn ? 'participation' : 'مشارکت'}
                  </span>
                  {onChangeSurveyQueryReportId && (
                    <button
                      type="button"
                      onClick={() => setShowSurveyConfig((s) => !s)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                        showSurveyConfig || surveyQueryReportId
                          ? 'bg-teal-600/15 border-teal-500/40 text-teal-500'
                          : isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                      }`}
                      title={isEn ? 'Configure SDP Survey Query Report ID' : 'تنظیم Query Report نظرسنجی SDP'}
                    >
                      <Settings2 className="w-3 h-3" />
                      <span>{isEn ? 'Query Report' : 'منبع نظرسنجی'}</span>
                    </button>
                  )}
                </div>
              </div>

              {(showSurveyConfig || !report.capabilities.surveyApiSupported) && onChangeSurveyQueryReportId && (
                <div className={`rounded-lg border p-3 text-xs space-y-2 ${subSurfaceBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`font-semibold ${textPrimary}`}>
                      {isEn
                        ? 'ManageEngine SDP Query Report ID (CSAT / Survey Results)'
                        : 'شناسه Query Report نظرسنجی در ManageEngine SDP'}
                    </span>
                    {report.capabilities.surveyQueryReportIdUsed && (
                      <span className="text-[11px] font-mono text-emerald-500 font-semibold">
                        #{report.capabilities.surveyQueryReportIdUsed}
                      </span>
                    )}
                  </div>
                  {report.capabilities.detectedQueryReports &&
                    report.capabilities.detectedQueryReports.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-[11px] ${textMuted}`}>
                          {isEn ? 'Detected in SDP:' : 'گزارش‌های یافت‌شده در SDP:'}
                        </span>
                        {report.capabilities.detectedQueryReports.map((qr) => (
                          <button
                            key={qr.id}
                            type="button"
                            onClick={() => {
                              setSurveyReportIdDraft(qr.id);
                              onChangeSurveyQueryReportId(qr.id);
                            }}
                            className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                              surveyQueryReportId === qr.id
                                ? 'bg-teal-600 text-white border-teal-600'
                                : isLightMode
                                ? 'bg-white border-slate-200 text-slate-700 hover:border-teal-400'
                                : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-teal-500'
                            }`}
                          >
                            #{qr.id} — {qr.name}
                          </button>
                        ))}
                      </div>
                    )}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={surveyReportIdDraft}
                      onChange={(e) => setSurveyReportIdDraft(e.target.value)}
                      placeholder={isEn ? 'SDP Report ID (e.g. 402)' : 'مثلاً 402 (شناسه Query Report در SDP)'}
                      className={`w-48 px-2.5 py-1.5 rounded-lg text-xs font-mono ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => onChangeSurveyQueryReportId(surveyReportIdDraft.trim())}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      {isEn ? 'Save & Fetch' : 'ذخیره و دریافت'}
                    </button>
                    {surveyQueryReportId && (
                      <button
                        type="button"
                        onClick={() => {
                          setSurveyReportIdDraft('');
                          onChangeSurveyQueryReportId('');
                        }}
                        className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'حذف'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const sql =
                          'SELECT sr.WORKORDERID AS request_id, srr.RATING AS rating, srr.COMMENTS AS comments FROM SurveyPerRequest spr INNER JOIN Survey_Response srr ON spr.SURVEYID = srr.SURVEYID INNER JOIN WorkOrder sr ON spr.WORKORDERID = sr.WORKORDERID';
                        if (navigator.clipboard) {
                          void navigator.clipboard.writeText(sql);
                          setCopiedSql(true);
                          window.setTimeout(() => setCopiedSql(false), 2500);
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {copiedSql ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{isEn ? 'Copy SDP SQL Template' : 'کپی SQL راهنمای SDP'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2 px-2.5 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Resolved' : 'مرتفع'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Rated' : 'دارای نظر'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Satisfied' : 'راضی'}</th>
                      <th className="py-2 px-2.5 text-end font-mono">{isEn ? 'Dissatisfied' : 'ناراضی'}</th>
                      <th className="py-2 px-2.5 text-start">{isEn ? 'Ticket #IDs' : 'شماره تیکت‌ها'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {displayedTechnicians.map((t) => (
                      <tr key={t.technicianId}>
                        <td className={`py-2 px-2.5 font-medium ${textPrimary}`}>
                          {t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName}
                        </td>
                        <td className={`py-2 px-2.5 text-end font-mono tabular-nums ${textPrimary}`}>
                          {fmt(t.resolvedCount)}
                        </td>
                        <td className={`py-2 px-2.5 text-end font-mono tabular-nums ${textMuted}`}>
                          {fmt(t.surveyCount)}
                        </td>
                        <td className="py-2 px-2.5 text-end font-mono tabular-nums text-emerald-500 font-semibold">
                          {t.surveyCount > 0 ? `${fmt(t.satisfiedPct, 1)}% (${fmt(t.satisfiedCount)})` : '0%'}
                        </td>
                        <td className="py-2 px-2.5 text-end font-mono tabular-nums text-rose-500 font-semibold">
                          {t.surveyCount > 0 ? `${fmt(t.dissatisfiedPct, 1)}% (${fmt(t.dissatisfiedCount)})` : '0%'}
                        </td>
                        <td className="py-2 px-2.5 text-[11px] font-mono">
                          {t.satisfiedTicketIds.length === 0 &&
                          t.dissatisfiedTicketIds.length === 0 &&
                          t.neutralTicketIds.length === 0 ? (
                            <span className={textMuted}>—</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {t.satisfiedTicketIds.map((id) => (
                                <button
                                  key={`sat-${id}`}
                                  type="button"
                                  onClick={() => onOpenTicketById(id)}
                                  className="text-emerald-500 hover:underline cursor-pointer"
                                  title={isEn ? 'Satisfied — Click to inspect ticket' : 'راضی — کلیک برای مشاهده تیکت'}
                                >
                                  #{id} (+)
                                </button>
                              ))}
                              {t.neutralTicketIds.map((id) => (
                                <button
                                  key={`neu-${id}`}
                                  type="button"
                                  onClick={() => onOpenTicketById(id)}
                                  className="text-amber-500 hover:underline cursor-pointer"
                                  title={isEn ? 'Neutral — Click to inspect ticket' : 'متوسط — کلیک برای مشاهده تیکت'}
                                >
                                  #{id} (~)
                                </button>
                              ))}
                              {t.dissatisfiedTicketIds.map((id) => (
                                <button
                                  key={`dis-${id}`}
                                  type="button"
                                  onClick={() => onOpenTicketById(id)}
                                  className="text-rose-500 hover:underline cursor-pointer"
                                  title={isEn ? 'Dissatisfied — Click to inspect ticket' : 'ناراضی — کلیک برای مشاهده تیکت'}
                                >
                                  #{id} (-)
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* All Technicians Detailed Metrics Table */}
          <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
            <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <TrendingUp className="w-4 h-4 text-teal-500" />
                <span className={`font-bold ${textPrimary}`}>
                  {isEn
                    ? 'Full Technician Resolution & Latency Breakdown'
                    : 'جدول تفصیلی حل تیکت، تاخیر پاسخ و تغییر وضعیت هر کارشناس'}
                </span>
              </div>
              <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${report.technicianMetrics.length} groups/technicians`
                  : `${fmt(report.technicianMetrics.length)} کارشناس`}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className={`border-b text-[11px] font-semibold uppercase ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-500'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    <th className="py-2.5 px-3 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                    <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Tickets' : 'کل تیکت'}</th>
                    <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Resolved' : 'مرتفع‌شده'}</th>
                    <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Avg Resolve' : 'میانگین حل'}</th>
                    <th className="py-2.5 px-3 text-end font-mono">{isEn ? '1st Response' : 'تا اولین پاسخ'}</th>
                    <th className="py-2.5 px-3 text-end font-mono">{isEn ? '1st Status Chg' : 'تا تغییر وضعیت'}</th>
                    <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Reopened' : 'بازگشایی'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-mono tabular-nums">
                  {displayedTechnicians.map((t) => (
                    <tr key={t.technicianId}>
                      <td className={`py-2.5 px-3 font-sans font-semibold ${textPrimary}`}>
                        {t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName}
                      </td>
                      <td className={`py-2.5 px-3 text-end font-bold ${textPrimary}`}>
                        {fmt(t.totalTickets)} <span className={`font-normal ${textMuted}`}>({fmt(t.sharePct, 1)}%)</span>
                      </td>
                      <td className="py-2.5 px-3 text-end text-emerald-500 font-semibold">
                        {fmt(t.resolvedCount)} ({fmt(t.resolutionRatePct, 1)}%)
                      </td>
                      <td className={`py-2.5 px-3 text-end ${textPrimary}`}>
                        {formatReportDuration(t.avgResolutionMs, isEn)}
                      </td>
                      <td className={`py-2.5 px-3 text-end ${textPrimary}`}>
                        {formatReportDuration(t.avgFirstResponseLatencyMs, isEn)}
                      </td>
                      <td className={`py-2.5 px-3 text-end ${textPrimary}`}>
                        {formatReportDuration(t.avgFirstStatusChangeLatencyMs, isEn)}
                      </td>
                      <td className="py-2.5 px-3 text-end">
                        {t.reopenedCount > 0 ? (
                          <span className="text-rose-500 font-semibold">
                            {fmt(t.reopenedCount)} ({fmt(t.reopenedRatePct, 1)}%)
                          </span>
                        ) : (
                          <span className={textMuted}>0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top Time-Consuming Tickets + Reopened Tickets */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <Timer className="w-4 h-4 text-teal-500" />
                  <span className={`font-bold ${textPrimary}`}>
                    {isEn
                      ? 'Top Time-Consuming Tickets'
                      : 'تیکت‌هایی که بیشترین زمان روی آن‌ها گذاشته شده'}
                  </span>
                </div>
                <span className={`text-[11px] font-mono ${textMuted}`}>
                  {fmt(report.topTimeConsumingTickets.length)}
                </span>
              </div>
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2 px-3 text-start">#ID</th>
                      <th className="py-2 px-3 text-start">{isEn ? 'Subject' : 'موضوع'}</th>
                      <th className="py-2 px-3 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                      <th className="py-2 px-3 text-end font-mono">{isEn ? 'Time Spent' : 'زمان ثبت‌شده'}</th>
                      <th className="py-2 px-3 text-end font-mono">{isEn ? 'Resolve' : 'زمان حل'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {report.topTimeConsumingTickets.map((tk) => (
                      <tr
                        key={tk.id}
                        onClick={() => onOpenTicketById(tk.id)}
                        className={`cursor-pointer transition ${
                          isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2 px-3 font-mono font-bold text-teal-500 whitespace-nowrap">
                          #{tk.displayId}
                        </td>
                        <td className={`py-2 px-3 max-w-[220px] truncate ${textPrimary}`}>
                          {tk.subject}
                        </td>
                        <td className={`py-2 px-3 whitespace-nowrap ${textMuted}`}>
                          {tk.technicianName}
                        </td>
                        <td className={`py-2 px-3 text-end font-mono font-bold whitespace-nowrap ${textPrimary}`}>
                          {formatReportDuration(tk.effectiveTimeSpentMs, isEn)}
                        </td>
                        <td className={`py-2 px-3 text-end font-mono whitespace-nowrap ${textMuted}`}>
                          {formatReportDuration(tk.resolutionDurationMs, isEn)}
                        </td>
                      </tr>
                    ))}
                    {report.topTimeConsumingTickets.length === 0 && (
                      <tr>
                        <td colSpan={5} className={`py-8 text-center ${textMuted}`}>
                          {isEn
                            ? 'No worklog or resolution times recorded in this window.'
                            : 'در این بازه زمانی تیکت دارای زمان ثبت‌شده یافت نشد.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <Clock className="w-4 h-4 text-rose-500" />
                  <span className={`font-bold ${textPrimary}`}>
                    {isEn ? 'Reopened Tickets' : 'تیکت‌هایی که دوباره باز شده‌اند'}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-rose-500 font-bold">
                  {fmt(report.reopenedTickets.length)}
                </span>
              </div>
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2 px-3 text-start">#ID</th>
                      <th className="py-2 px-3 text-start">{isEn ? 'Subject' : 'موضوع'}</th>
                      <th className="py-2 px-3 text-start">{isEn ? 'Technician' : 'کارشناس'}</th>
                      <th className="py-2 px-3 text-start">{isEn ? 'Status' : 'وضعیت'}</th>
                      <th className="py-2 px-3 text-end font-mono">{isEn ? 'Count' : 'دفعات'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {report.reopenedTickets.map((tk) => (
                      <tr
                        key={tk.id}
                        onClick={() => onOpenTicketById(tk.id)}
                        className={`cursor-pointer transition ${
                          isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2 px-3 font-mono font-bold text-rose-500 whitespace-nowrap">
                          #{tk.displayId}
                        </td>
                        <td className={`py-2 px-3 max-w-[220px] truncate ${textPrimary}`}>
                          {tk.subject}
                        </td>
                        <td className={`py-2 px-3 whitespace-nowrap ${textMuted}`}>
                          {tk.technicianName}
                        </td>
                        <td className={`py-2 px-3 whitespace-nowrap ${textPrimary}`}>
                          {tk.statusName}
                        </td>
                        <td className="py-2 px-3 text-end font-mono text-rose-500 font-bold">
                          {fmt(tk.reopenedCount)}
                        </td>
                      </tr>
                    ))}
                    {report.reopenedTickets.length === 0 && (
                      <tr>
                        <td colSpan={5} className={`py-8 text-center ${textMuted}`}>
                          {isEn
                            ? 'No reopened tickets detected in this date window.'
                            : 'در این بازه زمانی تیکت دوباره بازشده‌ای شناسایی نشد.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
