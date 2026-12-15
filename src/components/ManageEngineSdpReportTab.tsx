import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileCode2,
  Filter,
  GitCompare,
  Info,
  LineChart as LineChartIcon,
  Loader2,
  Play,
  Printer,
  RotateCcw,
  Search,
  Settings2,
  SlidersHorizontal,
  Table2,
  Tag,
  Timer,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ManageEngineSdpDateRangePreset,
  SdpNamedOption,
  SdpReportDateFacetsPayload,
  SdpReportDraftConfig,
  SdpReportStatusColumn,
  SdpReportTechnicianMetric,
  SdpReportTicketMetric,
  SdpTicketsReportPayload,
} from '../types';
import {
  downloadSdpTicketsReportCsv,
  downloadSdpTicketsReportHtml,
  formatReportDuration,
  getDatePresetLabel,
  printSdpTicketsReportPdf,
  SdpReportExportOptions,
  SdpReportExportSection,
} from '../utils/manageEngineSdpReportExport';
import {
  ManageEngineSdpMultiFilterDropdown,
  SdpMultiFilterOption,
} from './ManageEngineSdpMultiFilterDropdown';
import { FieldInfoTooltip } from './vpn/FieldInfoTooltip';

interface ManageEngineSdpReportTabProps {
  report: SdpTicketsReportPayload | null;
  loading: boolean;
  error: string | null;
  isLightMode: boolean;
  isEn: boolean;
  draftConfig: SdpReportDraftConfig;
  onChangeDraftConfig: (patch: Partial<SdpReportDraftConfig>) => void;
  onRunReport: (force?: boolean, overrides?: { surveyQueryReportId?: string }) => void;
  onResetReportFilters: () => void;
  onSyncFromQueueFilters: () => void;
  hasUnappliedChanges: boolean;
  dateFacets?: SdpReportDateFacetsPayload | null;
  dateFacetsLoading?: boolean;
  dateFacetsError?: string | null;
  isDateRangeFacetsApplied?: boolean;
  isDateRangeDirtySinceFacets?: boolean;
  onApplyDateRange?: (force?: boolean) => void;
  technicianOptions: SdpNamedOption[];
  techniciansLoading?: boolean;
  statusOptions: SdpMultiFilterOption[];
  priorityOptions: SdpMultiFilterOption[];
  groupOptions: SdpMultiFilterOption[];
  requesterOptions: SdpMultiFilterOption[];
  requestersLoading?: boolean;
  surveyQueryReportId?: string;
  onChangeSurveyQueryReportId?: (id: string) => void;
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
  draftConfig,
  onChangeDraftConfig,
  onRunReport,
  onResetReportFilters,
  onSyncFromQueueFilters,
  hasUnappliedChanges,
  dateFacets = null,
  dateFacetsLoading = false,
  dateFacetsError = null,
  isDateRangeFacetsApplied = false,
  isDateRangeDirtySinceFacets = false,
  onApplyDateRange,
  technicianOptions,
  techniciansLoading = false,
  statusOptions,
  priorityOptions,
  groupOptions,
  requesterOptions,
  requestersLoading = false,
  surveyQueryReportId = '',
  onChangeSurveyQueryReportId,
  onOpenTicketById,
}) => {
  const [chartMode, setChartMode] = useState<'bar' | 'line'>('bar');
  const [techChartMetric, setTechChartMetric] = useState<
    'volume' | 'worklogs' | 'latency'
  >('volume');
  const [showSurveyConfig, setShowSurveyConfig] = useState(false);
  const [surveyReportIdDraft, setSurveyReportIdDraft] = useState(surveyQueryReportId);
  const [copiedSql, setCopiedSql] = useState(false);
  const [techQuickSearch, setTechQuickSearch] = useState('');
  const [isFiltersCollapsed, setIsFiltersCollapsed] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [selectedExportSections, setSelectedExportSections] = useState<SdpReportExportSection[]>(
    []
  );
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // Detailed Tickets Breakdown Table state (search, sorting on all 8 columns, pagination)
  type TicketDetailSortKey =
    | 'displayId'
    | 'createdAtMs'
    | 'resolvedAtMs'
    | 'completedAtMs'
    | 'spentTimeMs'
    | 'onHoldTimeMs'
    | 'technicianId'
    | 'statusName';
  const [ticketsTableSearch, setTicketsTableSearch] = useState('');
  const [ticketsSortKey, setTicketsSortKey] = useState<TicketDetailSortKey>('createdAtMs');
  const [ticketsSortDir, setTicketsSortDir] = useState<'asc' | 'desc'>('desc');
  const [ticketsPageSize, setTicketsPageSize] = useState<number>(50);
  const [ticketsPage, setTicketsPage] = useState<number>(1);
  const [showZeroStatusCols, setShowZeroStatusCols] = useState<boolean>(true);

  useEffect(() => {
    setSurveyReportIdDraft(surveyQueryReportId);
  }, [surveyQueryReportId]);

  useEffect(() => {
    setTicketsPage(1);
  }, [report?.generatedAt, ticketsTableSearch, ticketsSortKey, ticketsSortDir, ticketsPageSize]);

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const handleOutsideClick = (ev: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(ev.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExportMenuOpen]);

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

  const reportTechDropdownOptions: SdpMultiFilterOption[] = useMemo(() => {
    const opts: SdpMultiFilterOption[] = [
      {
        value: '__unassigned__',
        label: isEn ? 'Unassigned' : 'بدون کارشناس (Unassigned)',
        count: dateFacets ? dateFacets.unassignedCount : undefined,
        muted: true,
      },
      ...nonUnassignedTechs.map((t) => {
        const unitPart = t.department || t.supportGroups?.[0] || t.email || '';
        const formerTag = t.isFormerOrInactive
          ? isEn
            ? 'Former / Inactive'
            : 'سابق / غیرفعال'
          : '';
        const subLabel = [formerTag, unitPart].filter(Boolean).join(' · ') || undefined;
        return {
          value: t.name,
          label: t.name,
          subLabel,
          count: typeof t.count === 'number' ? t.count : undefined,
        };
      }),
    ];
    return opts;
  }, [nonUnassignedTechs, isEn, dateFacets]);

  const formerTechsCountInDateRange = useMemo(
    () => nonUnassignedTechs.filter((t) => t.isFormerOrInactive).length,
    [nonUnassignedTechs]
  );

  const formatDateTimeCell = (ms: number | null | undefined, fallbackDisplay?: string): string => {
    if (ms && Number.isFinite(ms)) {
      try {
        return new Intl.DateTimeFormat(isEn ? 'en-GB' : 'fa-IR', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(ms));
      } catch {
        return new Date(ms).toISOString().replace('T', ' ').slice(0, 16);
      }
    }
    if (fallbackDisplay && fallbackDisplay.trim()) return fallbackDisplay.trim();
    return '—';
  };

  const toggleTicketsSort = (key: TicketDetailSortKey) => {
    if (ticketsSortKey === key) {
      setTicketsSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setTicketsSortKey(key);
      setTicketsSortDir(
        key === 'technicianId' || key === 'statusName' ? 'asc' : 'desc'
      );
    }
  };

  const filteredAndSortedTicketRows: SdpReportTicketMetric[] = useMemo(() => {
    const base = report?.ticketMetrics || [];
    const q = ticketsTableSearch.trim().toLowerCase();
    const filtered = q
      ? base.filter((tk) => {
          const hay = [
            tk.displayId,
            tk.id,
            tk.subject,
            tk.technicianId,
            tk.technicianName,
            tk.statusName,
            tk.requesterName,
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : base;

    const dir = ticketsSortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (ticketsSortKey) {
        case 'displayId': {
          const na = Number(a.displayId);
          const nb = Number(b.displayId);
          if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return (na - nb) * dir;
          return a.displayId.localeCompare(b.displayId) * dir;
        }
        case 'createdAtMs':
          return ((a.createdAtMs ?? -1) - (b.createdAtMs ?? -1)) * dir;
        case 'resolvedAtMs':
          return ((a.resolvedAtMs ?? -1) - (b.resolvedAtMs ?? -1)) * dir;
        case 'completedAtMs':
          return ((a.completedAtMs ?? -1) - (b.completedAtMs ?? -1)) * dir;
        case 'spentTimeMs':
          return ((a.spentTimeMs ?? 0) - (b.spentTimeMs ?? 0)) * dir;
        case 'onHoldTimeMs':
          return ((a.onHoldTimeMs ?? 0) - (b.onHoldTimeMs ?? 0)) * dir;
        case 'technicianId': {
          const ta = a.isUnassigned ? '' : a.technicianId || a.technicianName || '';
          const tb = b.isUnassigned ? '' : b.technicianId || b.technicianName || '';
          return ta.localeCompare(tb) * dir;
        }
        case 'statusName':
          return (a.statusName || '').localeCompare(b.statusName || '') * dir;
        default:
          return 0;
      }
    });
  }, [report?.ticketMetrics, ticketsTableSearch, ticketsSortKey, ticketsSortDir]);

  const totalTicketPages =
    ticketsPageSize === -1
      ? 1
      : Math.max(1, Math.ceil(filteredAndSortedTicketRows.length / ticketsPageSize));
  const safeTicketsPage = Math.min(ticketsPage, totalTicketPages);
  const pagedTicketRows = useMemo(() => {
    if (ticketsPageSize === -1) return filteredAndSortedTicketRows;
    const start = (safeTicketsPage - 1) * ticketsPageSize;
    return filteredAndSortedTicketRows.slice(start, start + ticketsPageSize);
  }, [filteredAndSortedTicketRows, ticketsPageSize, safeTicketsPage]);

  const filteredQuickTechs = useMemo(() => {
    const q = techQuickSearch.trim().toLowerCase();
    if (!q) return nonUnassignedTechs;
    return nonUnassignedTechs.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.department && t.department.toLowerCase().includes(q)) ||
        (t.email && t.email.toLowerCase().includes(q)) ||
        (t.supportGroups && t.supportGroups.some((g) => g.toLowerCase().includes(q)))
    );
  }, [nonUnassignedTechs, techQuickSearch]);

  const activeDraftFilterCount = useMemo(() => {
    let n = 0;
    if (draftConfig.dateRangePreset !== 'all') n++;
    if (draftConfig.technicians.length > 0) n++;
    if (draftConfig.requesters.length > 0) n++;
    if (draftConfig.statuses.length > 0) n++;
    if (draftConfig.priorities.length > 0) n++;
    if (draftConfig.groups.length > 0) n++;
    if (draftConfig.search.trim()) n++;
    if (draftConfig.hideClosed) n++;
    if (draftConfig.overdueOnly) n++;
    if (draftConfig.unassignedOnly) n++;
    if (draftConfig.unansweredOnly) n++;
    if (draftConfig.ictHeadcountOverride !== null) n++;
    return n;
  }, [draftConfig]);

  const isCustomDatesMissing =
    draftConfig.dateRangePreset === 'custom' &&
    !draftConfig.dateFrom.trim() &&
    !draftConfig.dateTo.trim();

  const toggleDraftTechnician = (techName: string) => {
    const curr = draftConfig.technicians;
    const next = curr.includes(techName)
      ? curr.filter((x) => x !== techName)
      : [...curr, techName];
    onChangeDraftConfig({ technicians: next });
  };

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
      {/* Report Scope, Filters Builder & Execution Action Bar */}
      <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceBg}`}>
        {/* Stacked Header (Title + Badges + Scope Summary ON TOP, Controls BELOW) */}
        <div className="flex flex-col gap-3.5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <BarChart3 className="w-5 h-5 text-teal-500 shrink-0" />
              <h2 className={`text-base font-bold ${textPrimary}`}>
                {isEn
                  ? 'Ticketing Analytics & Performance Report'
                  : 'گزارش جامع تحلیلی و عملکرد تیکتینگ'}
              </h2>
            </div>

            {report && (report.isComparisonMode || (report.selectedRequesters && report.selectedRequesters.length > 0)) && (
              <div className="flex flex-wrap items-center gap-2">
                {report.isComparisonMode && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${
                      isLightMode
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300'
                    }`}
                  >
                    <GitCompare className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? `Comparison Mode (${report.selectedTechnicians.length} Technicians)`
                        : `حالت مقایسه‌ای فعال (${fmt(report.selectedTechnicians.length)} کارشناس)`}
                    </span>
                  </span>
                )}
                {report.selectedRequesters && report.selectedRequesters.length > 0 && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-medium ${
                      isLightMode
                        ? 'bg-sky-50 border-sky-200 text-sky-800'
                        : 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? `${fmt(report.selectedRequesters.length)} Requesters Scoped`
                        : `${fmt(report.selectedRequesters.length)} درخواست‌کننده فیلتر شده`}
                    </span>
                  </span>
                )}
              </div>
            )}

            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {report
                ? isEn
                  ? `Displayed report scope: ${getDatePresetLabel(report.dateRangePreset, true)}.${
                      report.dateRangePreset !== 'all'
                        ? report.truncated
                          ? ` Scanned ${fmt(report.scannedCount)} tickets in window (reached safety cap).`
                          : ` Full date window scanned (${fmt(report.inRangeAllCount)} matching tickets).`
                        : ` Scanned ${fmt(report.scannedCount)} recent tickets.`
                    }`
                  : `گزارش نمایش‌داده‌شده: ${getDatePresetLabel(report.dateRangePreset, false)}.${
                      report.dateRangePreset !== 'all'
                        ? report.truncated
                          ? ` تعداد ${fmt(report.scannedCount)} تیکت در بازه بررسی شد (سقف ایمنی اسکن).`
                          : ` کل بازه تاریخ محاسبه شد (${fmt(report.inRangeAllCount)} تیکت مطابق).`
                        : ` تعداد ${fmt(report.scannedCount)} تیکت اخیر بررسی شد.`
                    }`
                : isEn
                ? 'Choose your time range, technicians, requesters, and ticket filters below, then click "Generate & Show Report" to load analytics.'
                : 'ابتدا بازه زمانی، کارشناسان، کاربران (درخواست‌کنندگان) و فیلترهای دلخواه را در کادر زیر انتخاب کرده و سپس دکمه «شروع و نمایش گزارش» را بزنید.'}
            </p>
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t ${
              isLightMode ? 'border-slate-200/80' : 'border-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {/* Primary Execute Report Button */}
              <button
                type="button"
                onClick={() => onRunReport(true)}
                disabled={loading || isCustomDatesMissing}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  report && hasUnappliedChanges
                    ? 'bg-amber-600 hover:bg-amber-500 text-white ring-2 ring-amber-400/40'
                    : 'bg-teal-600 hover:bg-teal-500 text-white'
                }`}
              >
                {loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>
                  {loading
                    ? isEn
                      ? 'Calculating Report...'
                      : 'در حال پردازش گزارش...'
                    : !report
                    ? isEn
                      ? 'Generate & Show Report'
                      : 'شروع و نمایش گزارش'
                    : hasUnappliedChanges
                    ? isEn
                      ? 'Apply Filters & Show Report'
                      : 'اعمال فیلترها و نمایش گزارش'
                    : isEn
                    ? 'Run Report Again'
                    : 'اجرای مجدد گزارش'}
                </span>
              </button>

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
              {/* Collapse / Expand Parameters Builder */}
              <button
                type="button"
                onClick={() => setIsFiltersCollapsed((prev) => !prev)}
                aria-expanded={!isFiltersCollapsed}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-teal-500" />
                <span>
                  {isFiltersCollapsed
                    ? isEn
                      ? 'Show Filters'
                      : 'نمایش تنظیمات و فیلترها'
                    : isEn
                    ? 'Collapse Filters'
                    : 'جمع کردن فیلترها'}
                </span>
                {isFiltersCollapsed ? (
                  <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 opacity-80" />
                )}
              </button>
            </div>

            {report && (
              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsExportMenuOpen((prev) => !prev)}
                  aria-expanded={isExportMenuOpen}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Export' : 'خروجی'}</span>
                  {selectedExportSections.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-700/80 text-[10px] font-mono tabular-nums">
                      {fmt(selectedExportSections.length)}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isExportMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isExportMenuOpen && (() => {
                  const comparisonCount =
                    report.selectedTechnicianMetrics.length >= 2
                      ? report.selectedTechnicianMetrics.length
                      : displayedTechnicians.length;
                  const timeHoldCount =
                    report.selectedTechnicians.length > 0
                      ? report.selectedTechnicianMetrics.length
                      : report.technicianMetrics.filter((t) => !t.isUnassigned).length;
                  const isAllExport = selectedExportSections.length === 0;
                  const exportOptions: SdpReportExportOptions = isAllExport
                    ? { sections: 'all' }
                    : { sections: selectedExportSections };

                  const sectionChoices: Array<{
                    id: SdpReportExportSection;
                    labelFa: string;
                    labelEn: string;
                    count: number;
                  }> = [
                    {
                      id: 'comparison',
                      labelFa: 'مقایسه هم‌زمان کارشناسان انتخاب‌شده',
                      labelEn: 'Multi-Technician Comparison Matrix',
                      count: comparisonCount,
                    },
                    {
                      id: 'time_hold',
                      labelFa: 'جدول ارجاعات، دقایق صرف‌شده، دقایق Hold و میانگین زمانی کارشناسان',
                      labelEn: 'Technician Referrals, Spent Time & On-Hold Breakdown',
                      count: timeHoldCount,
                    },
                    {
                      id: 'tags',
                      labelFa: 'تحلیل تگ‌های تیکت و درصد فراوانی (پیگیری دسترسی و سایر موضوعات)',
                      labelEn: 'Ticket Tags & Access Follow-Up Frequency (%)',
                      count: report.tagMetrics.length,
                    },
                    {
                      id: 'detailed_metrics',
                      labelFa: 'جدول تفصیلی حل تیکت، تاخیر پاسخ و تغییر وضعیت هر کارشناس',
                      labelEn: 'Full Technician Resolution, Response & Status Latency Table',
                      count: displayedTechnicians.length,
                    },
                    {
                      id: 'reopened',
                      labelFa: 'تیکت‌هایی که دوباره باز شده‌اند',
                      labelEn: 'Reopened Tickets',
                      count: report.reopenedTickets.length,
                    },
                    {
                      id: 'top_time',
                      labelFa: 'تیکت‌هایی که بیشترین زمان روی آن‌ها گذاشته شده',
                      labelEn: 'Top Time-Consuming Tickets',
                      count: report.topTimeConsumingTickets.length,
                    },
                    {
                      id: 'tickets_detail',
                      labelFa: 'جدول جزئیات کامل تیکت‌ها (زمان ایجاد، رفع، تکمیل، صرف‌شده، توقف و کارشناس)',
                      labelEn: 'Detailed Tickets Table (Created, Resolved, Completed, Spent, Hold, Tech ID & Status)',
                      count: report.ticketMetrics.length,
                    },
                  ];

                  const toggleExportSection = (sectionId: SdpReportExportSection) => {
                    setSelectedExportSections((prev) => {
                      if (prev.length === 0) return [sectionId];
                      return prev.includes(sectionId)
                        ? prev.filter((x) => x !== sectionId)
                        : [...prev, sectionId];
                    });
                  };

                  return (
                    <div
                      className={`absolute end-0 mt-2 w-[330px] sm:w-[400px] max-w-[calc(100vw-2rem)] rounded-xl border shadow-2xl z-50 p-3 space-y-2.5 ${
                        isLightMode
                          ? 'bg-white border-slate-200 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    >
                      {/* Scope Selection Header */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[11px] font-bold ${textPrimary}`}>
                            {isEn ? 'Select Export Scope' : 'انتخاب محدوده خروجی'}
                          </span>
                          <span className={`text-[10.5px] ${textMuted}`}>
                            {isAllExport
                              ? isEn
                                ? 'All sections included'
                                : 'کل گزارش انتخاب شده'
                              : isEn
                              ? `${fmt(selectedExportSections.length)} selected`
                              : `${fmt(selectedExportSections.length)} جدول انتخاب شده`}
                          </span>
                        </div>

                        {/* Full Report Option */}
                        <button
                          type="button"
                          onClick={() => setSelectedExportSections([])}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                            isAllExport
                              ? isLightMode
                                ? 'bg-teal-50 border-teal-500 text-teal-900'
                                : 'bg-teal-500/15 border-teal-500/70 text-teal-200'
                              : isLightMode
                              ? 'bg-slate-50 border-slate-200 text-slate-700 hover:border-teal-400'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-teal-500/50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                                isAllExport
                                  ? 'bg-teal-600 border-teal-600 text-white'
                                  : isLightMode
                                  ? 'border-slate-300 bg-white'
                                  : 'border-slate-600 bg-slate-900'
                              }`}
                            >
                              {isAllExport && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span className="truncate">
                              {isEn
                                ? 'Full Report (All KPIs, Charts & Tables)'
                                : 'کل گزارش (همه شاخص‌ها، نمودارها و جداول)'}
                            </span>
                          </span>
                        </button>

                        {/* Individual Tables List */}
                        <div
                          className={`rounded-lg border divide-y max-h-56 overflow-y-auto custom-scrollbar ${
                            isLightMode
                              ? 'bg-slate-50/70 border-slate-200 divide-slate-200/70'
                              : 'bg-slate-950/60 border-slate-800 divide-slate-800/80'
                          }`}
                        >
                          {sectionChoices.map((sec) => {
                            const checked = selectedExportSections.includes(sec.id);
                            return (
                              <button
                                key={sec.id}
                                type="button"
                                onClick={() => toggleExportSection(sec.id)}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-start text-[11.5px] transition cursor-pointer ${
                                  checked
                                    ? isLightMode
                                      ? 'bg-teal-50/90 text-teal-900 font-semibold'
                                      : 'bg-teal-500/15 text-teal-200 font-semibold'
                                    : isLightMode
                                    ? 'text-slate-700 hover:bg-white'
                                    : 'text-slate-300 hover:bg-slate-900/80'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0 ${
                                      checked
                                        ? 'bg-teal-600 border-teal-600 text-white'
                                        : isLightMode
                                        ? 'border-slate-300 bg-white'
                                        : 'border-slate-600 bg-slate-900'
                                    }`}
                                  >
                                    {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                  </span>
                                  <span className="leading-snug">
                                    {isEn ? sec.labelEn : sec.labelFa}
                                  </span>
                                </span>
                                <span
                                  className={`font-mono tabular-nums text-[10.5px] shrink-0 ${textMuted}`}
                                >
                                  ({fmt(sec.count)})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Format Buttons */}
                      <div
                        className={`pt-2 border-t space-y-1.5 ${
                          isLightMode ? 'border-slate-200' : 'border-slate-800'
                        }`}
                      >
                        <div className={`text-[11px] font-bold px-0.5 ${textMuted}`}>
                          {isEn ? 'Choose File / Output Format' : 'انتخاب نوع فایل / خروجی'}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            downloadSdpTicketsReportHtml(report, isEn, exportOptions);
                            setIsExportMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer ${
                            isLightMode ? 'hover:bg-emerald-50' : 'hover:bg-emerald-500/15'
                          }`}
                        >
                          <FileCode2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">
                              {isEn ? 'HTML Report' : 'خروجی HTML'}
                            </div>
                            <div className={`text-[11px] truncate ${textMuted}`}>
                              {isEn
                                ? 'Formatted standalone web report (.html)'
                                : 'فایل گزارش مستقل قابل مشاهده در مرورگر (.html)'}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            downloadSdpTicketsReportCsv(report, isEn, exportOptions);
                            setIsExportMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer ${
                            isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                          }`}
                        >
                          <Download className="w-4 h-4 text-sky-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">
                              {isEn ? 'CSV Spreadsheet' : 'خروجی CSV (اکسل)'}
                            </div>
                            <div className={`text-[11px] truncate ${textMuted}`}>
                              {isEn
                                ? 'UTF-8 Excel-ready data table (.csv)'
                                : 'جدول اکسل با پشتیبانی کامل فارسی (.csv)'}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            printSdpTicketsReportPdf(report, isEn, exportOptions);
                            setIsExportMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer ${
                            isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                          }`}
                        >
                          <Printer className="w-4 h-4 text-teal-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">
                              {isEn ? 'Print / PDF' : 'چاپ / ذخیره PDF'}
                            </div>
                            <div className={`text-[11px] truncate ${textMuted}`}>
                              {isEn
                                ? 'Landscape print layout / Save as PDF'
                                : 'چیدمان افقی چاپ یا ذخیره به‌صورت PDF'}
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>

        {/* Dedicated Collapsible Report Parameter Builder (Time Range + Users + Filters) */}
        <div className={`rounded-xl border p-3.5 sm:p-4 space-y-3.5 ${subSurfaceBg}`}>
          <div
            className={`flex flex-wrap items-center justify-between gap-2 ${
              isFiltersCollapsed ? '' : 'pb-2 border-b border-slate-200/70 dark:border-slate-800'
            }`}
          >
            <button
              type="button"
              onClick={() => setIsFiltersCollapsed((prev) => !prev)}
              aria-expanded={!isFiltersCollapsed}
              className="flex flex-wrap items-center gap-2 text-xs text-start cursor-pointer group"
            >
              {isFiltersCollapsed ? (
                <ChevronDown className="w-4 h-4 text-teal-500 shrink-0" />
              ) : (
                <ChevronUp className="w-4 h-4 text-teal-500 shrink-0" />
              )}
              <SlidersHorizontal className="w-4 h-4 text-teal-500 shrink-0" />
              <span className={`font-bold group-hover:text-teal-500 transition ${textPrimary}`}>
                {isEn
                  ? 'Report Parameters, Time Range & Filters Builder'
                  : 'تنظیم بازه زمانی، انتخاب کاربران و فیلترهای گزارش'}
              </span>
              <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                · {getDatePresetLabel(draftConfig.dateRangePreset, isEn)}
                {draftConfig.technicians.length > 0
                  ? ` · ${
                      isEn
                        ? `${fmt(draftConfig.technicians.length)} tech`
                        : `${fmt(draftConfig.technicians.length)} کارشناس`
                    }`
                  : ''}
                {activeDraftFilterCount > 0
                  ? ` · ${
                      isEn
                        ? `${activeDraftFilterCount} active`
                        : `${fmt(activeDraftFilterCount)} مورد فعال`
                    }`
                  : ''}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <FieldInfoTooltip
                title={isEn ? 'Deferred Report Builder' : 'ساختار انتخاب و اجرای دستی گزارش'}
                whatIsIt={
                  isEn
                    ? 'Configure your exact date range, multiple ICT technicians, requesters, statuses, priorities, and support groups before querying the server.'
                    : 'در این بخش می‌توانید بدون ارسال درخواست اضافه، ابتدا بازه تاریخ، یک یا چند کارشناس/کاربر و تمامی فیلترهای تیکت را تنظیم کنید.'
                }
                whyNeeded={
                  isEn
                    ? 'Prevents unnecessary heavy scans while changing multiple filters; data loads cleanly only when you click Generate & Show Report.'
                    : 'از پردازش‌های سنگین و ناخواسته هنگام انتخاب چند فیلتر جلوگیری می‌کند تا گزارش دقیقاً پس از زدن دکمه اجرا محاسبه و نمایش داده شود.'
                }
                example={
                  isEn
                    ? 'Select "Last 3 Months", pick 2 technicians + High Priority, then click Generate & Show Report.'
                    : 'مثلاً «۳ ماه گذشته» را انتخاب کرده، ۲ کارشناس و وضعیت خاص را بزنید و دکمه «شروع و نمایش گزارش» را کلیک کنید.'
                }
                isEn={isEn}
                isLightMode={isLightMode}
              />
              <button
                type="button"
                onClick={onSyncFromQueueFilters}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Filter className="w-3 h-3 text-teal-500" />
                <span>{isEn ? 'Copy Queue Filters' : 'کپی فیلترهای جدول تیکت‌ها'}</span>
              </button>
              {activeDraftFilterCount > 0 && (
                <button
                  type="button"
                  onClick={onResetReportFilters}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                    isLightMode
                      ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isEn ? 'Reset All' : 'پاک کردن همه'}</span>
                </button>
              )}
            </div>
          </div>

          {!isFiltersCollapsed && (
            <>
              {/* STEP 1: Date Range Selection + Explicit Apply Button to Load Historical Technicians & Filters */}
              <div
                className={`rounded-xl border p-3 sm:p-3.5 space-y-3 ${
                  isLightMode
                    ? 'bg-white border-slate-200/90'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-teal-600 text-white text-[11px] font-bold shrink-0">
                      {isEn ? '1' : '۱'}
                    </span>
                    <span className={`font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Step 1: Select Date Range & Load Available Technicians / Filters'
                        : 'مرحله ۱: تعیین بازه زمانی و بارگذاری کارشناسان و فیلترهای همان بازه'}
                    </span>
                  </div>
                  {isDateRangeFacetsApplied && dateFacets && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                        isLightMode
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isEn
                          ? `${fmt(dateFacets.inRangeCount)} tickets · ${fmt(dateFacets.technicians.length)} technicians${
                              formerTechsCountInDateRange > 0
                                ? ` (${fmt(formerTechsCountInDateRange)} former/inactive)`
                                : ''
                            }`
                          : `${fmt(dateFacets.inRangeCount)} تیکت · ${fmt(dateFacets.technicians.length)} کارشناس${
                              formerTechsCountInDateRange > 0
                                ? ` (شامل ${fmt(formerTechsCountInDateRange)} کارشناس سابق/غیرفعال)`
                                : ''
                            }`}
                      </span>
                    </span>
                  )}
                </div>

                {/* Row 1: Time Range Controls + Apply Date Range Button */}
                <div className="flex flex-wrap items-end gap-3">
                  {/* Date Field Selector */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-[11px] font-medium">
                      <span className={textMuted}>{isEn ? 'Date Basis' : 'مبنای تاریخ'}</span>
                      <FieldInfoTooltip
                        title={isEn ? 'Date Basis' : 'مبنای محاسبه تاریخ'}
                        whatIsIt={
                          isEn
                            ? 'Determines whether the time range filters tickets by Creation Time or Last Response Time.'
                            : 'مشخص می‌کند بازه زمانی روی «تاریخ ایجاد تیکت» اعمال شود یا «تاریخ آخرین پاسخ».'
                        }
                        whyNeeded={
                          isEn
                            ? 'Important for measuring incoming demand (Created) vs recent activity (Last Response).'
                            : 'برای تفکیک آمار تیکت‌های ورودی جدید از تیکت‌های فعال در یک بازه کاربرد دارد.'
                        }
                        example={isEn ? 'Created Time for monthly volume reports.' : 'تاریخ ایجاد برای گزارش حجم ماهانه.'}
                        isEn={isEn}
                        isLightMode={isLightMode}
                      />
                    </div>
                    <select
                      value={draftConfig.dateField}
                      onChange={(e) =>
                        onChangeDraftConfig({
                          dateField: e.target.value === 'lastResponse' ? 'lastResponse' : 'created',
                        })
                      }
                      className={`px-2.5 py-2 rounded-lg text-xs font-medium ${inputCls}`}
                    >
                      <option value="created">{isEn ? 'Created Date' : 'تاریخ ایجاد تیکت'}</option>
                      <option value="lastResponse">{isEn ? 'Last Response Date' : 'تاریخ آخرین پاسخ'}</option>
                    </select>
                  </div>

                  {/* Date Range Preset Selector */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-[11px] font-medium">
                      <span className={textMuted}>{isEn ? 'Time Range' : 'بازه زمانی گزارش'}</span>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                        draftConfig.dateRangePreset !== 'all'
                          ? isLightMode
                            ? 'bg-teal-50/70 border-teal-400'
                            : 'bg-teal-950/30 border-teal-500/45'
                          : isLightMode
                          ? 'bg-white border-slate-300'
                          : 'bg-slate-950 border-slate-700'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                      <select
                        value={draftConfig.dateRangePreset}
                        onChange={(e) =>
                          onChangeDraftConfig({
                            dateRangePreset: e.target.value as ManageEngineSdpDateRangePreset,
                          })
                        }
                        className={`bg-transparent text-xs font-medium outline-none cursor-pointer ${
                          isLightMode ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        <option value="all" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'All Dates (Recent Window)' : 'همه تاریخ‌ها (پنجره اخیر)'}
                        </option>
                        <option value="today" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Today' : 'امروز'}
                        </option>
                        <option value="yesterday" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Yesterday' : 'دیروز'}
                        </option>
                        <option value="7d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 7 Days' : '۷ روز گذشته'}
                        </option>
                        <option value="14d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 14 Days' : '۱۴ روز گذشته'}
                        </option>
                        <option value="30d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 1 Month (30d)' : '۱ ماه گذشته'}
                        </option>
                        <option value="60d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 2 Months (60d)' : '۲ ماه گذشته'}
                        </option>
                        <option value="90d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 3 Months (90d)' : '۳ ماه گذشته'}
                        </option>
                        <option value="180d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 6 Months (180d)' : '۶ ماه گذشته'}
                        </option>
                        <option value="270d" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 9 Months (270d)' : '۹ ماه گذشته'}
                        </option>
                        <option value="1y" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 1 Year' : '۱ سال گذشته'}
                        </option>
                        <option value="2y" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Last 2 Years' : '۲ سال گذشته'}
                        </option>
                        <option value="custom" className={isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                          {isEn ? 'Custom Date Range' : 'بازه تاریخ دلخواه'}
                        </option>
                      </select>
                    </div>
                  </div>

                  {draftConfig.dateRangePreset === 'custom' && (
                    <>
                      <div className="space-y-1">
                        <div className={`text-[11px] font-medium ${textMuted}`}>
                          {isEn ? 'From Date' : 'از تاریخ'}
                        </div>
                        <input
                          type="date"
                          value={draftConfig.dateFrom}
                          onChange={(e) => onChangeDraftConfig({ dateFrom: e.target.value })}
                          className={`px-2.5 py-2 rounded-lg text-xs font-mono ${inputCls}`}
                        />
                      </div>
                      <div className="space-y-1">
                        <div className={`text-[11px] font-medium ${textMuted}`}>
                          {isEn ? 'To Date' : 'تا تاریخ'}
                        </div>
                        <input
                          type="date"
                          value={draftConfig.dateTo}
                          onChange={(e) => onChangeDraftConfig({ dateTo: e.target.value })}
                          className={`px-2.5 py-2 rounded-lg text-xs font-mono ${inputCls}`}
                        />
                      </div>
                    </>
                  )}

                  {/* Scan Limit (shown when all dates) */}
                  {draftConfig.dateRangePreset === 'all' ? (
                    <div className="space-y-1">
                      <div className={`text-[11px] font-medium ${textMuted}`}>
                        {isEn ? 'Scan Scope (All Dates)' : 'تعداد بررسی (بدون بازه تاریخ)'}
                      </div>
                      <select
                        value={draftConfig.maxScanTickets}
                        onChange={(e) =>
                          onChangeDraftConfig({ maxScanTickets: Number(e.target.value) })
                        }
                        className={`px-2.5 py-2 rounded-lg text-xs font-mono tabular-nums ${inputCls}`}
                      >
                        <option value={500}>{isEn ? 'Latest 500' : '۵۰۰ تیکت اخیر'}</option>
                        <option value={1000}>{isEn ? 'Latest 1,000' : '۱٬۰۰۰ تیکت اخیر'}</option>
                        <option value={2000}>{isEn ? 'Latest 2,000' : '۲٬۰۰۰ تیکت اخیر'}</option>
                        <option value={5000}>{isEn ? 'Latest 5,000' : '۵٬۰۰۰ تیکت اخیر'}</option>
                        <option value={10000}>{isEn ? 'Latest 10,000' : '۱۰٬۰۰۰ تیکت اخیر'}</option>
                        <option value={20000}>{isEn ? 'Latest 20,000' : '۲۰٬۰۰۰ تیکت اخیر'}</option>
                        <option value={100000}>{isEn ? 'Latest 100,000' : '۱۰۰٬۰۰۰ تیکت اخیر'}</option>
                        <option value={-1}>{isEn ? 'All Tickets (Full DB)' : 'همه تیکت‌ها (کامل)'}</option>
                      </select>
                    </div>
                  ) : (
                    <div
                      className={`px-3 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 ${
                        isLightMode
                          ? 'bg-teal-50 border-teal-200 text-teal-800'
                          : 'bg-teal-950/35 border-teal-500/35 text-teal-300'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isEn
                          ? 'Full Date Window (All matching tickets)'
                          : 'کل بازه انتخابی (بدون محدودیت تعداد اخیر)'}
                      </span>
                    </div>
                  )}

                  {/* Apply Date Range & Load Technicians/Filters Button */}
                  {onApplyDateRange && (
                    <button
                      type="button"
                      onClick={() => onApplyDateRange(false)}
                      disabled={dateFacetsLoading || isCustomDatesMissing}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                        isDateRangeDirtySinceFacets
                          ? 'bg-amber-600 hover:bg-amber-500 text-white'
                          : isDateRangeFacetsApplied
                          ? isLightMode
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-teal-600 hover:bg-teal-500 text-white'
                      }`}
                    >
                      {dateFacetsLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : isDateRangeFacetsApplied ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Filter className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {dateFacetsLoading
                          ? isEn
                            ? 'Loading Technicians & Filters...'
                            : 'در حال بارگذاری کارشناسان و فیلترهای بازه...'
                          : isDateRangeDirtySinceFacets
                          ? isEn
                            ? 'Apply New Date Range & Reload Filters'
                            : 'اعمال بازه جدید و بروزرسانی کارشناسان و فیلترها'
                          : isDateRangeFacetsApplied
                          ? isEn
                            ? 'Date Range Applied (Reload Filters)'
                            : 'بازه زمانی اعمال شد (بارگذاری مجدد)'
                          : isEn
                          ? 'Apply Date Range & Load Technicians / Filters'
                          : 'اعمال بازه زمانی و بارگذاری کارشناسان و فیلترها'}
                      </span>
                    </button>
                  )}
                </div>

                {isCustomDatesMissing && (
                  <div className="flex items-center gap-2 text-[11px] text-amber-500 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? 'Please select at least From Date or To Date for a custom date range.'
                        : 'برای بازه تاریخ دلخواه، لطفاً حداقل یکی از فیلدهای «از تاریخ» یا «تا تاریخ» را مشخص کنید.'}
                    </span>
                  </div>
                )}

                {dateFacetsError && (
                  <div
                    className={`rounded-lg border px-3 py-2 flex items-center gap-2 text-xs ${
                      isLightMode
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>{dateFacetsError}</span>
                  </div>
                )}
              </div>

              {/* STEP 2: Technicians & Remaining Filters Populated From Applied Date Range */}
              <div
                className={`rounded-xl border p-3 sm:p-3.5 space-y-3 ${
                  isLightMode
                    ? 'bg-white border-slate-200/90'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold shrink-0 ${
                        isDateRangeFacetsApplied
                          ? 'bg-teal-600 text-white'
                          : isLightMode
                          ? 'bg-slate-200 text-slate-600'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {isEn ? '2' : '۲'}
                    </span>
                    <span className={`font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Step 2: Select Technicians & Remaining Report Filters'
                        : 'مرحله ۲: انتخاب کارشناسان و سایر فیلترهای گزارش'}
                    </span>
                  </div>
                  {dateFacets && (
                    <span className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? 'Options below reflect every technician (including former/inactive staff) and attribute found in the applied date range.'
                        : 'لیست کارشناسان (شامل کارشناسان سابق/غیرفعال) و فیلترهای زیر دقیقاً بر اساس تیکت‌های موجود در بازه اعمال‌شده هستند.'}
                    </span>
                  )}
                </div>

                {/* Prompt user to apply Step 1 date range first before choosing historical technicians/filters */}
                {!dateFacets ? (
                  <div
                    className={`rounded-xl border border-dashed px-4 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                      isLightMode
                        ? 'bg-slate-50/90 border-slate-300 text-slate-700'
                        : 'bg-slate-950/50 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 text-xs leading-relaxed">
                      <Calendar className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
                      <div>
                        <div className={`font-bold ${textPrimary}`}>
                          {isEn
                            ? 'Apply a date range in Step 1 first to load historical technicians & filters'
                            : 'ابتدا بازه زمانی مرحله ۱ را اعمال کنید تا کارشناسان و فیلترهای همان تاریخ بارگذاری شوند'}
                        </div>
                        <p className={`text-[11px] mt-0.5 ${textMuted}`}>
                          {isEn
                            ? 'Historical windows may include former or inactive technicians who are no longer in the current active directory. Applying the date range scans tickets in that window and populates all matching technicians, requesters, statuses, priorities, and groups.'
                            : 'ممکن است در بازه تاریخ انتخابی شما، کارشناسانی فعالیت داشته باشند که اکنون دیگر در سیستم فعال نباشند. با زدن دکمه اعمال بازه زمانی، تمام کارشناسان و فیلترهای واقعی موجود در آن بازه به‌صورت دقیق نمایش داده می‌شوند.'}
                        </p>
                      </div>
                    </div>
                    {onApplyDateRange && (
                      <button
                        type="button"
                        onClick={() => onApplyDateRange(false)}
                        disabled={dateFacetsLoading || isCustomDatesMissing}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {dateFacetsLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Filter className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {dateFacetsLoading
                            ? isEn
                              ? 'Loading...'
                              : 'در حال بارگذاری...'
                            : isEn
                            ? 'Apply Selected Date Range Now'
                            : 'اعمال بازه انتخابی و نمایش فیلترها'}
                        </span>
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {isDateRangeDirtySinceFacets && (
                      <div
                        className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                          isLightMode
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>
                            {isEn
                              ? 'You changed the date range in Step 1. Click "Apply New Date Range" to refresh the list of technicians and filters for the new period.'
                              : 'بازه زمانی در مرحله ۱ تغییر کرده است؛ برای بارگذاری کارشناسان و فیلترهای بازه جدید، دکمه اعمال بازه جدید را بزنید.'}
                          </span>
                        </div>
                        {onApplyDateRange && (
                          <button
                            type="button"
                            onClick={() => onApplyDateRange(false)}
                            disabled={dateFacetsLoading || isCustomDatesMissing}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {dateFacetsLoading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Filter className="w-3 h-3" />
                            )}
                            <span>{isEn ? 'Apply New Range' : 'اعمال بازه جدید'}</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Row 2: Search + Multi-Users (Technicians & Requesters) + Ticket Attribute Dropdowns + ICT Staff Count */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative flex-1 min-w-[220px]">
                        <Search
                          className={`w-3.5 h-3.5 text-slate-400 absolute top-2.5 ${
                            isEn ? 'left-3' : 'right-3'
                          }`}
                        />
                        <input
                          type="text"
                          value={draftConfig.search}
                          onChange={(e) => onChangeDraftConfig({ search: e.target.value })}
                          placeholder={
                            isEn
                              ? 'Search ticket #, subject, requester, technician...'
                              : 'جستجوی شماره تیکت، موضوع، درخواست‌کننده یا کارشناس...'
                          }
                          className={`w-full py-2 rounded-lg text-xs ${
                            isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'
                          } ${inputCls}`}
                        />
                      </div>

                      <ManageEngineSdpMultiFilterDropdown
                        label={isEn ? 'Technicians (ICT)' : 'کارشناسان ICT'}
                        selectedValues={draftConfig.technicians}
                        options={reportTechDropdownOptions}
                        onChange={(next) => onChangeDraftConfig({ technicians: next })}
                        isLightMode={isLightMode}
                        isEn={isEn}
                        searchable
                        loading={dateFacetsLoading}
                      />

                      <ManageEngineSdpMultiFilterDropdown
                        label={isEn ? 'Requesters (Users)' : 'درخواست‌کنندگان (کاربران)'}
                        selectedValues={draftConfig.requesters}
                        options={requesterOptions}
                        onChange={(next) => onChangeDraftConfig({ requesters: next })}
                        isLightMode={isLightMode}
                        isEn={isEn}
                        searchable
                        loading={dateFacetsLoading}
                      />

                      <ManageEngineSdpMultiFilterDropdown
                        label={isEn ? 'Status' : 'وضعیت'}
                        selectedValues={draftConfig.statuses}
                        options={statusOptions}
                        onChange={(next) => onChangeDraftConfig({ statuses: next })}
                        isLightMode={isLightMode}
                        isEn={isEn}
                      />

                      <ManageEngineSdpMultiFilterDropdown
                        label={isEn ? 'Priority' : 'اولویت'}
                        selectedValues={draftConfig.priorities}
                        options={priorityOptions}
                        onChange={(next) => onChangeDraftConfig({ priorities: next })}
                        isLightMode={isLightMode}
                        isEn={isEn}
                      />

                      {groupOptions.length > 0 && (
                        <ManageEngineSdpMultiFilterDropdown
                          label={isEn ? 'Support Group' : 'گروه پشتیبانی'}
                          selectedValues={draftConfig.groups}
                          options={groupOptions}
                          onChange={(next) => onChangeDraftConfig({ groups: next })}
                          isLightMode={isLightMode}
                          isEn={isEn}
                          searchable
                        />
                      )}

                      {/* ICT Staff Headcount Per-Capita */}
                      <div className="flex items-center gap-1.5">
                        <label
                          className={`text-[11px] font-medium whitespace-nowrap ${textMuted}`}
                          htmlFor="sdp-ict-headcount"
                        >
                          {isEn ? 'ICT Staff:' : 'نفرات ICT:'}
                        </label>
                        <input
                          id="sdp-ict-headcount"
                          type="number"
                          min={1}
                          max={500}
                          value={draftConfig.ictHeadcountOverride ?? ''}
                          placeholder={String(
                            report?.ictStaffHeadcount ?? Math.max(1, nonUnassignedTechs.length)
                          )}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            if (!raw) {
                              onChangeDraftConfig({ ictHeadcountOverride: null });
                              return;
                            }
                            const n = Number(raw);
                            if (Number.isFinite(n) && n >= 1) {
                              onChangeDraftConfig({ ictHeadcountOverride: Math.round(n) });
                            }
                          }}
                          className={`w-18 px-2 py-1.5 rounded-lg text-xs font-mono tabular-nums ${inputCls}`}
                        />
                        {draftConfig.ictHeadcountOverride !== null && (
                          <button
                            type="button"
                            onClick={() => onChangeDraftConfig({ ictHeadcountOverride: null })}
                            className={`text-[11px] hover:underline cursor-pointer ${textMuted}`}
                          >
                            {isEn ? 'Auto' : 'خودکار'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row 3: Quick Boolean Filters */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeDraftConfig({ hideClosed: !draftConfig.hideClosed })}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                          draftConfig.hideClosed
                            ? 'bg-teal-600 text-white border-teal-600'
                            : isLightMode
                            ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {isEn ? 'Hide Closed / Resolved' : 'مخفی کردن بسته‌شده‌ها'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onChangeDraftConfig({ overdueOnly: !draftConfig.overdueOnly })}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                          draftConfig.overdueOnly
                            ? 'bg-rose-600 text-white border-rose-600'
                            : isLightMode
                            ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {isEn ? 'SLA Overdue Only' : 'فقط دارای تاخیر SLA'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onChangeDraftConfig({ unassignedOnly: !draftConfig.unassignedOnly })
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                          draftConfig.unassignedOnly
                            ? 'bg-amber-600 text-white border-amber-600'
                            : isLightMode
                            ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {isEn ? 'Unassigned Only' : 'فقط بدون کارشناس'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onChangeDraftConfig({ unansweredOnly: !draftConfig.unansweredOnly })
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                          draftConfig.unansweredOnly
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : isLightMode
                            ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {isEn ? 'Awaiting First Reply' : 'در انتظار اولین پاسخ'}
                      </button>
                    </div>

                    {/* Row 4: Clean Symmetrical Multi-Technician Checklist Grid (Date-Range Aware) */}
                    {(nonUnassignedTechs.length > 0 || dateFacetsLoading) && (
                      <div
                        className={`rounded-xl border p-3 sm:p-3.5 space-y-3 ${
                          isLightMode
                            ? 'bg-slate-50/70 border-slate-200/90'
                            : 'bg-slate-950/60 border-slate-800'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs min-w-0">
                            <div className="flex items-center gap-2">
                              <Users className="w-4 h-4 text-teal-500 shrink-0" />
                              <span className={`font-bold ${textPrimary}`}>
                                {isEn
                                  ? 'Technicians Active in Selected Date Range (Select 1 or more)'
                                  : 'کارشناسان حاضر در بازه انتخابی (یک یا چند کارشناس را تیک بزنید)'}
                              </span>
                            </div>
                            <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                              {isEn ? 'Selected:' : 'منتخب:'}{' '}
                              <strong className={textPrimary}>
                                {fmt(
                                  draftConfig.technicians.filter((x) => x !== '__unassigned__')
                                    .length
                                )}
                              </strong>{' '}
                              / {fmt(nonUnassignedTechs.length)}
                            </span>
                            {dateFacetsLoading && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-teal-500">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                <span>
                                  {isEn
                                    ? 'Scanning date-range technicians...'
                                    : 'در حال بارگذاری کارشناسان بازه...'}
                                </span>
                              </span>
                            )}
                            <div className="flex items-center gap-2.5">
                              {nonUnassignedTechs.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const visibleNames = filteredQuickTechs.map((t) => t.name);
                                    const merged = Array.from(
                                      new Set([...draftConfig.technicians, ...visibleNames])
                                    );
                                    onChangeDraftConfig({ technicians: merged });
                                  }}
                                  className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                                >
                                  {techQuickSearch.trim()
                                    ? isEn
                                      ? `Select Filtered (${filteredQuickTechs.length})`
                                      : `انتخاب همه فیلترشده‌ها (${fmt(filteredQuickTechs.length)})`
                                    : isEn
                                    ? 'Select All'
                                    : 'انتخاب همه'}
                                </button>
                              )}
                              {draftConfig.technicians.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onChangeDraftConfig({ technicians: [] })}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{isEn ? 'Clear Selection' : 'حذف تیک‌ها'}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="relative w-full sm:w-64 shrink-0">
                            <Search
                              className={`w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 ${
                                isEn ? 'left-2.5' : 'right-2.5'
                              }`}
                            />
                            <input
                              type="text"
                              value={techQuickSearch}
                              onChange={(e) => setTechQuickSearch(e.target.value)}
                              placeholder={
                                isEn
                                  ? 'Search technician or unit...'
                                  : 'جستجوی نام یا واحد کارشناس...'
                              }
                              className={`w-full py-1.5 rounded-lg text-xs ${
                                isEn ? 'pl-8 pr-7' : 'pr-8 pl-7'
                              } ${inputCls}`}
                            />
                            {techQuickSearch && (
                              <button
                                type="button"
                                onClick={() => setTechQuickSearch('')}
                                aria-label={isEn ? 'Clear search' : 'پاک کردن'}
                                className={`absolute top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-500/15 cursor-pointer ${
                                  isEn ? 'right-2' : 'left-2'
                                } ${textMuted}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {filteredQuickTechs.length === 0 && !dateFacetsLoading ? (
                          <div className={`text-xs py-4 text-center ${textMuted}`}>
                            {isEn
                              ? 'No technician matches your search in this date range.'
                              : 'کارشناسی با این عبارت در بازه زمانی انتخابی یافت نشد.'}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 max-h-60 overflow-y-auto pe-1 custom-scrollbar">
                            {filteredQuickTechs.map((t) => {
                              const active = draftConfig.technicians.includes(t.name);
                              const subUnit = t.department || t.supportGroups?.[0] || '';
                              return (
                                <button
                                  key={t.id || t.name}
                                  type="button"
                                  onClick={() => toggleDraftTechnician(t.name)}
                                  aria-pressed={active}
                                  title={[
                                    t.name,
                                    t.isFormerOrInactive
                                      ? isEn
                                        ? 'Former / Inactive technician'
                                        : 'کارشناس سابق / غیرفعال'
                                      : '',
                                    subUnit,
                                    t.email,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-start transition cursor-pointer min-w-0 ${
                                    active
                                      ? isLightMode
                                        ? 'bg-teal-50/90 text-teal-900 border-teal-500 shadow-2xs'
                                        : 'bg-teal-500/15 text-teal-100 border-teal-500/80'
                                      : isLightMode
                                      ? 'bg-white border-slate-200 text-slate-700 hover:border-teal-400'
                                      : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:bg-slate-900 hover:border-teal-500/50'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition ${
                                      active
                                        ? 'bg-teal-600 border-teal-600 text-white'
                                        : isLightMode
                                        ? 'border-slate-300 bg-white'
                                        : 'border-slate-600 bg-slate-900'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3 stroke-[3]" />}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className="text-xs font-semibold truncate">
                                        {t.name}
                                      </span>
                                      {typeof t.count === 'number' && (
                                        <span
                                          className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0 ${
                                            active
                                              ? isLightMode
                                                ? 'bg-teal-100 text-teal-800'
                                                : 'bg-teal-500/25 text-teal-200'
                                              : isLightMode
                                              ? 'bg-slate-100 text-slate-600'
                                              : 'bg-slate-800 text-slate-400'
                                          }`}
                                        >
                                          {fmt(t.count)}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                      {t.isFormerOrInactive && (
                                        <span
                                          className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded shrink-0 ${
                                            isLightMode
                                              ? 'bg-amber-100 text-amber-800'
                                              : 'bg-amber-500/20 text-amber-300'
                                          }`}
                                        >
                                          {isEn ? 'Former' : 'سابق / غیرفعال'}
                                        </span>
                                      )}
                                      {subUnit && (
                                        <span
                                          className={`text-[10.5px] truncate ${
                                            active
                                              ? isLightMode
                                                ? 'text-teal-700'
                                                : 'text-teal-300/85'
                                              : textMuted
                                          }`}
                                        >
                                          {subUnit}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Notice when filters changed after last executed report */}
      {report && hasUnappliedChanges && !loading && (
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
            isLightMode
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {isEn
                ? 'You updated report filters or time range. Click "Apply Filters & Show Report" to recalculate the charts and tables below.'
                : 'تنظیمات بازه زمانی یا فیلترها تغییر کرده است؛ برای به‌روزرسانی داده‌ها و نمودارهای زیر دکمه «اعمال فیلترها و نمایش گزارش» را بزنید.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onRunReport(true)}
            disabled={loading || isCustomDatesMissing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>{isEn ? 'Apply & Reload' : 'اعمال و نمایش مجدد'}</span>
          </button>
        </div>
      )}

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
            onClick={() => onRunReport(true)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            {isEn ? 'Retry' : 'تلاش مجدد'}
          </button>
        </div>
      )}

      {/* Pre-Run Empty Ready State (Deferred Execution until User Clicks Action Button) */}
      {!report && !loading && !error && (
        <div className={`rounded-xl border p-8 sm:p-10 text-center space-y-4 ${surfaceBg}`}>
          <div
            className={`w-12 h-12 rounded-xl mx-auto flex items-center justify-center border ${
              isLightMode
                ? 'bg-teal-50 border-teal-200 text-teal-600'
                : 'bg-teal-500/10 border-teal-500/30 text-teal-400'
            }`}
          >
            <BarChart3 className="w-6 h-6" />
          </div>
          <div className="max-w-xl mx-auto space-y-1.5">
            <h3 className={`text-base font-bold ${textPrimary}`}>
              {isEn ? 'Report Ready to Generate' : 'گزارش آماده محاسبه و نمایش است'}
            </h3>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Select the time window, technicians, requesters, and ticket filters above. Data will be scanned and analyzed when you click the button below.'
                : 'بازه زمانی، کارشناسان، کاربران و فیلترهای دلخواه خود را در کادر بالا انتخاب کنید؛ با کلیک روی دکمه زیر، پردازش و نمایش آمار، نمودارها و جداول آغاز می‌شود.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
            <span className={`px-2.5 py-1 rounded-md border ${subSurfaceBg} ${textPrimary}`}>
              {isEn ? 'Range: ' : 'بازه: '}
              {getDatePresetLabel(draftConfig.dateRangePreset, isEn)}
            </span>
            <span className={`px-2.5 py-1 rounded-md border ${subSurfaceBg} ${textPrimary}`}>
              {isEn ? 'Technicians: ' : 'کارشناسان: '}
              {draftConfig.technicians.length > 0
                ? fmt(draftConfig.technicians.length)
                : isEn
                ? 'All'
                : 'همه'}
            </span>
            <span className={`px-2.5 py-1 rounded-md border ${subSurfaceBg} ${textPrimary}`}>
              {isEn ? 'Requesters: ' : 'درخواست‌کنندگان: '}
              {draftConfig.requesters.length > 0
                ? fmt(draftConfig.requesters.length)
                : isEn
                ? 'All'
                : 'همه'}
            </span>
          </div>
          <div>
            <button
              type="button"
              onClick={() => onRunReport(true)}
              disabled={loading || isCustomDatesMissing}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isEn ? 'Generate & Show Report' : 'شروع و نمایش گزارش'}</span>
            </button>
          </div>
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
                {report.selectedTechnicians.length > 0
                  ? isEn
                    ? `Selected Technicians (${report.selectedTechnicians.length})`
                    : `تیکت‌های نفرات انتخاب‌شده (${fmt(report.selectedTechnicians.length)})`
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
                  report.selectedTechnicians.length > 0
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
                  report.selectedTechnicians.length > 0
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
                  report.selectedTechnicians.length > 0
                    ? report.summary.avgFirstResponseLatencyMsSelected
                    : report.summary.avgFirstResponseLatencyMsAll,
                  isEn
                )}
                <span className={`mx-1.5 font-normal ${textMuted}`}>/</span>
                {formatReportDuration(
                  report.selectedTechnicians.length > 0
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
                    report.selectedTechnicians.length > 0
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
                        {isEn ? 'Avg Technician Time (min)' : 'میانگین زمان کارشناسان (دقیقه)'}
                      </td>
                      {report.selectedTechnicianMetrics.map((t) => {
                        const refCnt = t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0;
                        const sMs = t.totalSpentMs ?? Math.round((t.totalSpentMinutes ?? 0) * 60_000);
                        const hMs = t.totalHoldMs ?? Math.round((t.totalHoldMinutes ?? 0) * 60_000);
                        const avgTechMin =
                          typeof t.avgTechnicianMinutes === 'number'
                            ? t.avgTechnicianMinutes
                            : refCnt > 0
                            ? Math.round(((sMs + hMs) / 60_000 / refCnt) * 100) / 100
                            : 0;
                        return (
                          <td
                            key={t.technicianId}
                            className="py-2 px-3 text-end font-semibold text-cyan-600 dark:text-cyan-400"
                          >
                            {refCnt > 0 ? fmt(avgTechMin, 2) : '—'}
                          </td>
                        );
                      })}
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

          {/* Selected Technicians Time Spent, On-Hold & Average Breakdown Table */}
          {(() => {
            const breakdownRows =
              report.selectedTechnicians.length > 0
                ? report.selectedTechnicianMetrics
                : report.technicianMetrics.filter((t) => !t.isUnassigned);
            let sumReferrals = 0;
            let sumSpentMs = 0;
            let sumHoldMs = 0;
            let sumTotalMs = 0;
            let sumClosedResCnt = 0;
            let sumTotalResMs = 0;
            const getClosedResStats = (row: SdpReportTechnicianMetric) => {
              const closedCnt =
                typeof row.closedWithResolutionCount === 'number'
                  ? row.closedWithResolutionCount
                  : row.avgResolutionMs !== null
                  ? row.resolvedCount ?? 0
                  : 0;
              const totalResMs =
                typeof row.totalResolutionMs === 'number'
                  ? row.totalResolutionMs
                  : row.avgResolutionMs !== null && closedCnt > 0
                  ? row.avgResolutionMs * closedCnt
                  : 0;
              const avgCloseHr =
                closedCnt > 0
                  ? typeof row.avgCloseHours === 'number'
                    ? row.avgCloseHours
                    : Math.round((totalResMs / 3_600_000 / closedCnt) * 100) / 100
                  : 0;
              return { closedCnt, totalResMs, avgCloseHr };
            };
            for (const row of breakdownRows) {
              const refCnt = row.uniqueActiveTicketsCount ?? row.referralCount ?? row.totalTickets ?? 0;
              const sMs = row.totalSpentMs ?? Math.round((row.totalSpentMinutes ?? 0) * 60_000);
              const hMs = row.totalHoldMs ?? Math.round((row.totalHoldMinutes ?? 0) * 60_000);
              const tMs = row.totalCombinedMs ?? sMs + hMs;
              const { closedCnt, totalResMs } = getClosedResStats(row);
              sumReferrals += refCnt;
              sumSpentMs += sMs;
              sumHoldMs += hMs;
              sumTotalMs += tMs;
              sumClosedResCnt += closedCnt;
              sumTotalResMs += totalResMs;
            }
            const r2 = (v: number) => Math.round(v * 100) / 100;
            const r3 = (v: number) => Math.round(v * 1000) / 1000;
            const totSpentMin = r2(sumSpentMs / 60_000);
            const totHoldMin = r2(sumHoldMs / 60_000);
            const totAllMin = r2(sumTotalMs / 60_000);
            const avgSpentMin = sumReferrals > 0 ? r2(sumSpentMs / sumReferrals / 60_000) : 0;
            const avgHoldMin = sumReferrals > 0 ? r2(sumHoldMs / sumReferrals / 60_000) : 0;
            const avgTotalMin = sumReferrals > 0 ? r2(sumTotalMs / sumReferrals / 60_000) : 0;
            const avgTotalHr = sumReferrals > 0 ? r2(sumTotalMs / sumReferrals / 3_600_000) : 0;
            const avgTotalDay = sumReferrals > 0 ? r3(sumTotalMs / sumReferrals / 86_400_000) : 0;
            const weightedAvgCloseHr =
              sumClosedResCnt > 0 ? r3(sumTotalResMs / sumClosedResCnt / 3_600_000) : 0;

            // Build dynamic columns for all existing statuses and aggregate duration per status across displayed technicians
            const allStatusCols: SdpReportStatusColumn[] = (() => {
              if (Array.isArray(report.statusColumns) && report.statusColumns.length > 0) {
                return report.statusColumns;
              }
              const seen = new Map<string, SdpReportStatusColumn>();
              for (const row of breakdownRows) {
                for (const [stName, durMs] of Object.entries(row.statusDurationsMs || {})) {
                  const prev = seen.get(stName);
                  const ms = Math.max(0, Number(durMs) || 0);
                  if (prev) {
                    prev.totalDurationMs += ms;
                    prev.totalDurationMinutes = r2(prev.totalDurationMs / 60_000);
                  } else {
                    seen.set(stName, {
                      name: stName,
                      bucket: 'other',
                      totalDurationMs: ms,
                      totalDurationMinutes: r2(ms / 60_000),
                      ticketCount: 0,
                    });
                  }
                }
              }
              return Array.from(seen.values()).sort(
                (a, b) => b.totalDurationMs - a.totalDurationMs || a.name.localeCompare(b.name)
              );
            })();

            const sumStatusMsByName: Record<string, number> = {};
            for (const st of allStatusCols) {
              sumStatusMsByName[st.name] = 0;
            }
            for (const row of breakdownRows) {
              for (const st of allStatusCols) {
                const ms =
                  row.statusDurationsMs?.[st.name] ??
                  Math.round((row.statusDurationsMinutes?.[st.name] ?? 0) * 60_000);
                if (ms > 0) {
                  sumStatusMsByName[st.name] = (sumStatusMsByName[st.name] || 0) + ms;
                }
              }
            }
            const nonZeroStatusColCount = allStatusCols.filter(
              (st) => (sumStatusMsByName[st.name] || 0) > 0
            ).length;
            const zeroStatusColCount = allStatusCols.length - nonZeroStatusColCount;
            const visibleStatusCols =
              showZeroStatusCols || nonZeroStatusColCount === 0
                ? allStatusCols
                : allStatusCols.filter((st) => (sumStatusMsByName[st.name] || 0) > 0);

            const statusBucketDotCls = (bucket: SdpReportStatusColumn['bucket']) => {
              switch (bucket) {
                case 'on_hold':
                  return 'bg-amber-500';
                case 'in_progress':
                  return 'bg-violet-500';
                case 'open':
                  return 'bg-sky-500';
                case 'resolved':
                  return 'bg-teal-500';
                case 'closed':
                  return 'bg-emerald-500';
                default:
                  return 'bg-fuchsia-500';
              }
            };
            const statusBucketTextCls = (bucket: SdpReportStatusColumn['bucket']) => {
              switch (bucket) {
                case 'on_hold':
                  return 'text-amber-600 dark:text-amber-400';
                case 'in_progress':
                  return 'text-violet-600 dark:text-violet-400';
                case 'open':
                  return 'text-sky-600 dark:text-sky-400';
                case 'resolved':
                  return 'text-teal-600 dark:text-teal-400';
                case 'closed':
                  return 'text-emerald-600 dark:text-emerald-400';
                default:
                  return 'text-fuchsia-600 dark:text-fuchsia-400';
              }
            };

            return (
              <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
                <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Timer className="w-4 h-4 text-teal-500 shrink-0" />
                    <span className={`font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Technician Referrals, Spent Time, On-Hold & Per-Status Duration Breakdown'
                        : 'جدول ارجاعات، دقایق صرف‌شده، دقایق Hold، میانگین زمانی و مدت زمان هر وضعیت کارشناسان'}
                    </span>
                    <FieldInfoTooltip
                      title={
                        isEn
                          ? 'Technician Time, Hold, Close Average & Status Durations'
                          : 'محاسبه زمان صرف‌شده، Hold، بستن درخواست و زمان ماندگاری در هر وضعیت'
                      }
                      whatIsIt={
                        isEn
                          ? 'Displays per-technician unique-ticket referrals, spent working minutes, on-hold waiting minutes, combined total minutes, per-ticket averages (min/hr/day), Avg Close Time (hr), Weighted Avg Close (hr), "Avg Technician Time (min)" = (Total Spent + Total Hold) ÷ Referrals, plus dynamic columns for every existing SDP status showing the exact cumulative time (minutes & hours) each technician’s tickets spent in that status from chronological ticket history.'
                          : 'تعداد ارجاعات (بر اساس تیکت‌های منحصربه‌فرد)، مجموع و میانگین دقایق صرف‌شده، دقایق Hold، «میانگین زمان بستن درخواست (ساعت)»، «میانگین وزنی بستن درخواست (ساعت)»، «میانگین زمان کارشناسان (دقیقه)» = (مجموع دقایق صرف‌شده + مجموع دقایق Hold) ÷ تعداد ارجاعات، و همچنین ستون‌های پویا به ازای تمام وضعیت‌های موجود در SDP برای نمایش مجموع زمان (دقیقه و ساعت) که تیکت‌های هر کارشناس روی هر وضعیت قرار داشته‌اند را از تاریخچه واقعی تغییرات وضعیت محاسبه و نمایش می‌دهد.'
                      }
                      whyNeeded={
                        isEn
                          ? 'Distinguishes active working time from on-hold waiting time, pinpoints which exact ticket statuses accumulate bottlenecks for each technician, and prevents double-counting tickets.'
                          : 'زمان واقعی کار را از زمان توقف تفکیک می‌کند و به‌دقت مشخص می‌سازد تیکت‌های هر کارشناس بیشترین زمان را در کدام وضعیت‌ها (مانند در انتظار کاربر، تعلیق، در حال بررسی و...) سپری کرده‌اند.'
                      }
                      example={
                        isEn
                          ? 'Example: Tech A’s tickets stayed 120 min in Open, 95 min in In Progress, and 240 min in On Hold => each status column displays its exact cumulative minutes & hours.'
                          : 'مثال: اگر تیکت‌های کارشناس A مجموعاً ۱۲۰ دقیقه در وضعیت Open، ۹۵ دقیقه در In Progress و ۲۴۰ دقیقه در On Hold بوده باشند، هر ستون وضعیت دقیقاً زمان همان وضعیت را به دقیقه و ساعت نمایش می‌دهد.'
                      }
                      isEn={isEn}
                      isLightMode={isLightMode}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {allStatusCols.length > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded border font-medium ${
                          isLightMode
                            ? 'bg-violet-50 border-violet-200 text-violet-700'
                            : 'bg-violet-500/15 border-violet-500/35 text-violet-300'
                        }`}
                      >
                        {fmt(visibleStatusCols.length)}{' '}
                        {isEn
                          ? visibleStatusCols.length === 1
                            ? 'status column'
                            : 'status columns'
                          : 'ستون وضعیت'}
                      </span>
                    )}
                    {zeroStatusColCount > 0 && nonZeroStatusColCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowZeroStatusCols((prev) => !prev)}
                        className={`px-2 py-0.5 rounded border font-medium transition-colors ${
                          isLightMode
                            ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {showZeroStatusCols
                          ? isEn
                            ? `Hide ${fmt(zeroStatusColCount)} zero-time statuses`
                            : `مخفی‌کردن ${fmt(zeroStatusColCount)} وضعیت بدون زمان`
                          : isEn
                          ? `Show all ${fmt(allStatusCols.length)} statuses`
                          : `نمایش همه ${fmt(allStatusCols.length)} وضعیت`}
                      </button>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded border font-medium ${
                        report.selectedTechnicians.length > 0
                          ? isLightMode
                            ? 'bg-teal-50 border-teal-200 text-teal-700'
                            : 'bg-teal-500/15 border-teal-500/35 text-teal-300'
                          : isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      {report.selectedTechnicians.length > 0
                        ? isEn
                          ? `${fmt(breakdownRows.length)} selected`
                          : `${fmt(breakdownRows.length)} کارشناس انتخاب‌شده`
                        : isEn
                        ? `All ${fmt(breakdownRows.length)} technicians (check above to filter)`
                        : `همه کارشناسان (${fmt(breakdownRows.length)} نفر · برای فیلتر از بالا تیک بزنید)`}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 z-10">
                      <tr
                        className={`border-b text-[11px] font-semibold ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-600'
                            : 'bg-slate-950 border-slate-800 text-slate-300'
                        }`}
                      >
                        <th className="py-2.5 px-3 text-start whitespace-nowrap">
                          {isEn ? 'Technician Name' : 'اسم کارشناس'}
                        </th>
                        <th className="py-2.5 px-3 text-start whitespace-nowrap">
                          {isEn ? 'Unit / Department' : 'واحد کارشناس'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Referrals' : 'تعداد ارجاع'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Total Spent (min)' : 'مجموع دقایق صرف شده'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Total Hold (min)' : 'مجموع دقایق hold شده'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Total All (min)' : 'مجموع دقایق کل'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Avg Spent (min)' : 'میانگین دقایق صرف شده'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Avg Hold (min)' : 'میانگین دقایق hold شده'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Avg Total (min)' : 'میانگین دقایق کل'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Avg Total (hr)' : 'میانگین ساعات کل'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Avg Total (day)' : 'میانگین روز های کل'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono text-emerald-600 dark:text-emerald-400">
                          {isEn ? 'Avg Close Time (hr)' : 'میانگین زمان بستن درخواست (ساعت)'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono">
                          {isEn ? 'Weighted Avg Close (hr)' : 'میانگین وزنی بستن درخواست (ساعت)'}
                        </th>
                        <th className="py-2.5 px-3 text-end whitespace-nowrap font-mono text-cyan-600 dark:text-cyan-400">
                          {isEn ? 'Avg Technician Time (min)' : 'میانگین زمان کارشناسان (دقیقه)'}
                        </th>
                        {visibleStatusCols.map((st, stIdx) => (
                          <th
                            key={`th-st-${st.name}`}
                            className={`py-2.5 px-3 text-end whitespace-nowrap font-sans ${
                              stIdx === 0
                                ? isLightMode
                                  ? 'border-s-2 border-slate-300'
                                  : 'border-s-2 border-slate-700'
                                : ''
                            } ${statusBucketTextCls(st.bucket)}`}
                            title={
                              isEn
                                ? `Total time technician's tickets stayed in "${st.name}" (minutes)`
                                : `مجموع زمانی که تیکت‌های کارشناس در وضعیت «${st.name}» قرار داشته‌اند (دقیقه)`
                            }
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusBucketDotCls(
                                  st.bucket
                                )}`}
                              />
                              <span>
                                {isEn ? `${st.name} (min)` : `زمان «${st.name}» (دقیقه)`}
                              </span>
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-mono tabular-nums">
                      {breakdownRows.map((t) => {
                        const refCount =
                          t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0;
                        const spentMin = t.totalSpentMinutes ?? 0;
                        const holdMin = t.totalHoldMinutes ?? 0;
                        const totMin = t.totalMinutes ?? r2(spentMin + holdMin);
                        const aSpentMin = t.avgSpentMinutes ?? 0;
                        const aHoldMin = t.avgHoldMinutes ?? 0;
                        const aTotMin = t.avgTotalMinutes ?? 0;
                        const sMsRow = t.totalSpentMs ?? Math.round(spentMin * 60_000);
                        const hMsRow = t.totalHoldMs ?? Math.round(holdMin * 60_000);
                        const avgTechMin =
                          typeof t.avgTechnicianMinutes === 'number'
                            ? t.avgTechnicianMinutes
                            : refCount > 0
                            ? r2((sMsRow + hMsRow) / 60_000 / refCount)
                            : 0;
                        const aTotHr = t.avgTotalHours ?? 0;
                        const aTotDay = t.avgTotalDays ?? 0;
                        const { closedCnt, totalResMs, avgCloseHr } = getClosedResStats(t);
                        const weightedCloseHr =
                          sumClosedResCnt > 0 ? r3(totalResMs / sumClosedResCnt / 3_600_000) : 0;
                        const unitLabel = t.department && t.department !== '-' ? t.department : '—';
                        return (
                          <tr
                            key={`th-${t.technicianId}-${t.technicianName}`}
                            className={isLightMode ? 'hover:bg-slate-50/90' : 'hover:bg-slate-800/35'}
                          >
                            <td className={`py-2.5 px-3 font-sans font-semibold whitespace-nowrap ${textPrimary}`}>
                              <div>{t.isUnassigned && !isEn ? 'بدون کارشناس' : t.technicianName}</div>
                              {t.email && (
                                <div className={`text-[10px] font-mono font-normal ${textMuted}`}>
                                  {t.email}
                                </div>
                              )}
                            </td>
                            <td className={`py-2.5 px-3 font-sans whitespace-nowrap ${unitLabel === '—' ? textMuted : textPrimary}`}>
                              {unitLabel}
                            </td>
                            <td className={`py-2.5 px-3 text-end font-bold ${textPrimary}`}>
                              {fmt(refCount)}
                            </td>
                            <td className="py-2.5 px-3 text-end font-semibold text-teal-500">
                              {fmt(spentMin, 2)}
                            </td>
                            <td className="py-2.5 px-3 text-end font-semibold text-amber-500">
                              {fmt(holdMin, 2)}
                            </td>
                            <td className={`py-2.5 px-3 text-end font-bold ${textPrimary}`}>
                              {fmt(totMin, 2)}
                            </td>
                            <td className={`py-2.5 px-3 text-end ${textPrimary}`}>
                              {fmt(aSpentMin, 2)}
                            </td>
                            <td className={`py-2.5 px-3 text-end ${textPrimary}`}>
                              {fmt(aHoldMin, 2)}
                            </td>
                            <td className={`py-2.5 px-3 text-end font-semibold ${textPrimary}`}>
                              {fmt(aTotMin, 2)}
                            </td>
                            <td className="py-2.5 px-3 text-end font-semibold text-sky-500">
                              {fmt(aTotHr, 2)}
                            </td>
                            <td className="py-2.5 px-3 text-end font-semibold text-indigo-500">
                              {fmt(aTotDay, 3)}
                            </td>
                            <td className="py-2.5 px-3 text-end whitespace-nowrap">
                              <div className="font-bold text-emerald-600 dark:text-emerald-400">
                                {closedCnt > 0 ? fmt(avgCloseHr, 2) : '—'}
                              </div>
                              {closedCnt > 0 && (
                                <div className={`text-[10px] font-sans font-normal ${textMuted}`}>
                                  {fmt(closedCnt)} {isEn ? 'closed' : 'بسته'}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-end whitespace-nowrap">
                              <div className="font-bold text-emerald-500">
                                {closedCnt > 0 ? fmt(weightedCloseHr, 3) : '—'}
                              </div>
                              {closedCnt > 0 && (
                                <div className={`text-[10px] font-sans font-normal ${textMuted}`}>
                                  {fmt(avgCloseHr, 2)} {isEn ? 'h avg' : 'س'} · {fmt(closedCnt)}{' '}
                                  {isEn ? 'closed' : 'بسته'}
                                </div>
                              )}
                            </td>
                            <td
                              className="py-2.5 px-3 text-end font-bold text-cyan-600 dark:text-cyan-400 whitespace-nowrap"
                              title={
                                refCount > 0
                                  ? `(${fmt(spentMin, 2)} + ${fmt(holdMin, 2)}) ÷ ${fmt(refCount)}`
                                  : undefined
                              }
                            >
                              {refCount > 0 ? fmt(avgTechMin, 2) : '—'}
                            </td>
                            {visibleStatusCols.map((st, stIdx) => {
                              const stMs =
                                t.statusDurationsMs?.[st.name] ??
                                Math.round((t.statusDurationsMinutes?.[st.name] ?? 0) * 60_000);
                              const stMin =
                                typeof t.statusDurationsMinutes?.[st.name] === 'number'
                                  ? t.statusDurationsMinutes[st.name]
                                  : r2(stMs / 60_000);
                              const stHr = r2(stMs / 3_600_000);
                              return (
                                <td
                                  key={`td-st-${t.technicianId}-${st.name}`}
                                  className={`py-2.5 px-3 text-end whitespace-nowrap ${
                                    stIdx === 0
                                      ? isLightMode
                                        ? 'border-s-2 border-slate-200'
                                        : 'border-s-2 border-slate-800'
                                      : ''
                                  }`}
                                  title={
                                    stMs > 0
                                      ? isEn
                                        ? `${st.name}: ${fmt(stMin, 2)} min (${fmt(stHr, 2)} hr)`
                                        : `وضعیت «${st.name}»: ${fmt(stMin, 2)} دقیقه (${fmt(stHr, 2)} ساعت)`
                                      : undefined
                                  }
                                >
                                  {stMs > 0 ? (
                                    <>
                                      <div className={`font-semibold ${statusBucketTextCls(st.bucket)}`}>
                                        {fmt(stMin, 2)}
                                      </div>
                                      <div className={`text-[10px] font-sans font-normal ${textMuted}`}>
                                        {fmt(stHr, 2)} {isEn ? 'hr' : 'س'}
                                      </div>
                                    </>
                                  ) : (
                                    <span className={textMuted}>—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                      {breakdownRows.length === 0 && (
                        <tr>
                          <td
                            colSpan={14 + visibleStatusCols.length}
                            className={`py-8 text-center font-sans ${textMuted}`}
                          >
                            {isEn
                              ? 'No technicians matched the active filter criteria.'
                              : 'کارشناسی برای نمایش در این فیلتر یافت نشد.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                    {breakdownRows.length > 0 && (
                      <tfoot className="sticky bottom-0 z-10">
                        <tr
                          className={`border-t-2 font-mono tabular-nums font-bold ${
                            isLightMode
                              ? 'bg-slate-100 border-slate-300 text-slate-900'
                              : 'bg-slate-950 border-slate-700 text-slate-100'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-sans whitespace-nowrap">
                            {isEn ? 'Total / Weighted Avg' : 'جمع کل / میانگین وزنی'}
                          </td>
                          <td className={`py-2.5 px-3 font-sans text-[11px] whitespace-nowrap ${textMuted}`}>
                            {fmt(breakdownRows.length)} {isEn ? 'staff' : 'نفر'}
                          </td>
                          <td className="py-2.5 px-3 text-end">{fmt(sumReferrals)}</td>
                          <td className="py-2.5 px-3 text-end text-teal-500">{fmt(totSpentMin, 2)}</td>
                          <td className="py-2.5 px-3 text-end text-amber-500">{fmt(totHoldMin, 2)}</td>
                          <td className="py-2.5 px-3 text-end">{fmt(totAllMin, 2)}</td>
                          <td className="py-2.5 px-3 text-end">{fmt(avgSpentMin, 2)}</td>
                          <td className="py-2.5 px-3 text-end">{fmt(avgHoldMin, 2)}</td>
                          <td className="py-2.5 px-3 text-end">{fmt(avgTotalMin, 2)}</td>
                          <td className="py-2.5 px-3 text-end text-sky-500">{fmt(avgTotalHr, 2)}</td>
                          <td className="py-2.5 px-3 text-end text-indigo-500">{fmt(avgTotalDay, 3)}</td>
                          <td className="py-2.5 px-3 text-end whitespace-nowrap">
                            <div className="text-emerald-600 dark:text-emerald-400">
                              {sumClosedResCnt > 0
                                ? fmt(r2(sumTotalResMs / sumClosedResCnt / 3_600_000), 2)
                                : '—'}
                            </div>
                            {sumClosedResCnt > 0 && (
                              <div className={`text-[10px] font-sans font-normal ${textMuted}`}>
                                {fmt(sumClosedResCnt)} {isEn ? 'closed' : 'بسته'}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-end whitespace-nowrap">
                            <div className="text-emerald-500">
                              {sumClosedResCnt > 0 ? fmt(weightedAvgCloseHr, 3) : '—'}
                            </div>
                            {sumClosedResCnt > 0 && (
                              <div className={`text-[10px] font-sans font-normal ${textMuted}`}>
                                {fmt(sumClosedResCnt)} {isEn ? 'closed' : 'بسته'}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-end text-cyan-600 dark:text-cyan-400">
                            {sumReferrals > 0 ? fmt(avgTotalMin, 2) : '—'}
                          </td>
                          {visibleStatusCols.map((st, stIdx) => {
                            const totStMs = sumStatusMsByName[st.name] || 0;
                            const totStMin = r2(totStMs / 60_000);
                            const totStHr = r2(totStMs / 3_600_000);
                            return (
                              <td
                                key={`tf-st-${st.name}`}
                                className={`py-2.5 px-3 text-end whitespace-nowrap ${
                                  stIdx === 0
                                    ? isLightMode
                                      ? 'border-s-2 border-slate-300'
                                      : 'border-s-2 border-slate-700'
                                    : ''
                                }`}
                              >
                                {totStMs > 0 ? (
                                  <>
                                    <div className={statusBucketTextCls(st.bucket)}>
                                      {fmt(totStMin, 2)}
                                    </div>
                                    <div className={`text-[10px] font-sans font-normal ${textMuted}`}>
                                      {fmt(totStHr, 2)} {isEn ? 'hr' : 'س'}
                                    </div>
                                  </>
                                ) : (
                                  <span className={textMuted}>—</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            );
          })()}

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
                    ? `Peak hour: ${peakHour.label} (${fmt(report.selectedTechnicians.length > 0 ? peakHour.selectedIncomingCount : peakHour.incomingCount)} tickets)`
                    : `شلوغ‌ترین ساعت: ${peakHour.label} (${fmt(report.selectedTechnicians.length > 0 ? peakHour.selectedIncomingCount : peakHour.incomingCount)} تیکت)`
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
                              onRunReport(true, { surveyQueryReportId: qr.id });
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
                      onClick={() => {
                        const cleanId = surveyReportIdDraft.trim();
                        onChangeSurveyQueryReportId(cleanId);
                        onRunReport(true, { surveyQueryReportId: cleanId });
                      }}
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
                          onRunReport(true, { surveyQueryReportId: '' });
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
                    <th className="py-2.5 px-3 text-end font-mono text-cyan-600 dark:text-cyan-400 whitespace-nowrap">
                      {isEn ? 'Avg Technician Time (min)' : 'میانگین زمان کارشناسان (دقیقه)'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Reopened' : 'بازگشایی'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-mono tabular-nums">
                  {displayedTechnicians.map((t) => {
                    const refCnt = t.uniqueActiveTicketsCount ?? t.referralCount ?? t.totalTickets ?? 0;
                    const sMsRow = t.totalSpentMs ?? Math.round((t.totalSpentMinutes ?? 0) * 60_000);
                    const hMsRow = t.totalHoldMs ?? Math.round((t.totalHoldMinutes ?? 0) * 60_000);
                    const avgTechMin =
                      typeof t.avgTechnicianMinutes === 'number'
                        ? t.avgTechnicianMinutes
                        : refCnt > 0
                        ? Math.round(((sMsRow + hMsRow) / 60_000 / refCnt) * 100) / 100
                        : 0;
                    return (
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
                        <td className="py-2.5 px-3 text-end font-bold text-cyan-600 dark:text-cyan-400">
                          {refCnt > 0 ? fmt(avgTechMin, 2) : '—'}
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detailed Tickets Breakdown Table (8 Requested Columns) */}
          <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
            <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Table2 className="w-4 h-4 text-teal-500 shrink-0" />
                <span className={`font-bold ${textPrimary}`}>
                  {isEn
                    ? 'Detailed Tickets Table (Timeline, Spent, On-Hold, Technician ID & Status)'
                    : 'جدول جزئیات کامل تیکت‌ها (زمان ایجاد، رفع، تکمیل، صرف‌شده، توقف، شناسه کارشناس و وضعیت)'}
                </span>
                <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                  ({fmt(filteredAndSortedTicketRows.length)} / {fmt(report.ticketMetrics.length)})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search
                    className={`w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 ${
                      isEn ? 'left-2.5' : 'right-2.5'
                    }`}
                  />
                  <input
                    type="text"
                    value={ticketsTableSearch}
                    onChange={(e) => setTicketsTableSearch(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Filter ticket #, tech ID, status...'
                        : 'جستجو در شناسه تیکت، کارشناس، وضعیت...'
                    }
                    className={`w-full py-1.5 rounded-lg text-xs ${
                      isEn ? 'pl-8 pr-7' : 'pr-8 pl-7'
                    } ${inputCls}`}
                  />
                  {ticketsTableSearch && (
                    <button
                      type="button"
                      onClick={() => setTicketsTableSearch('')}
                      aria-label={isEn ? 'Clear search' : 'پاک کردن'}
                      className={`absolute top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-500/15 cursor-pointer ${
                        isEn ? 'right-2' : 'left-2'
                      } ${textMuted}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <select
                  value={ticketsPageSize}
                  onChange={(e) => setTicketsPageSize(Number(e.target.value))}
                  aria-label={isEn ? 'Rows per page' : 'تعداد ردیف در هر صفحه'}
                  className={`px-2 py-1.5 rounded-lg text-xs font-mono tabular-nums ${inputCls}`}
                >
                  <option value={25}>{isEn ? '25 / page' : '۲۵ ردیف'}</option>
                  <option value={50}>{isEn ? '50 / page' : '۵۰ ردیف'}</option>
                  <option value={100}>{isEn ? '100 / page' : '۱۰۰ ردیف'}</option>
                  <option value={-1}>{isEn ? 'Show All' : 'نمایش همه'}</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[540px] overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead className="sticky top-0 z-10">
                  <tr
                    className={`border-b text-[11px] font-semibold ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-600'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {(
                      [
                        {
                          key: 'displayId' as TicketDetailSortKey,
                          label: isEn ? 'Ticket ID' : 'شناسه تیکت',
                          align: 'text-start',
                        },
                        {
                          key: 'createdAtMs' as TicketDetailSortKey,
                          label: isEn ? 'Created Time' : 'زمان ایجاد',
                          align: 'text-start',
                        },
                        {
                          key: 'resolvedAtMs' as TicketDetailSortKey,
                          label: isEn ? 'Resolved Time' : 'زمان رفع',
                          align: 'text-start',
                        },
                        {
                          key: 'completedAtMs' as TicketDetailSortKey,
                          label: isEn ? 'Completed Time (if any)' : 'زمان تکمیل (در صورت وجود)',
                          align: 'text-start',
                        },
                        {
                          key: 'spentTimeMs' as TicketDetailSortKey,
                          label: isEn ? 'Spent Time' : 'زمان صرف‌شده',
                          align: 'text-end',
                        },
                        {
                          key: 'onHoldTimeMs' as TicketDetailSortKey,
                          label: isEn ? 'On-Hold Time' : 'زمان توقف',
                          align: 'text-end',
                        },
                        {
                          key: 'technicianId' as TicketDetailSortKey,
                          label: isEn ? 'Technician ID' : 'شناسه کارشناس',
                          align: 'text-start',
                        },
                        {
                          key: 'statusName' as TicketDetailSortKey,
                          label: isEn ? 'Ticket Status' : 'وضعیت تیکت',
                          align: 'text-start',
                        },
                      ] as const
                    ).map((col) => {
                      const activeSort = ticketsSortKey === col.key;
                      return (
                        <th key={col.key} className={`py-2.5 px-3 whitespace-nowrap ${col.align}`}>
                          <button
                            type="button"
                            onClick={() => toggleTicketsSort(col.key)}
                            className={`inline-flex items-center gap-1 cursor-pointer hover:text-teal-500 transition ${
                              col.align === 'text-end' ? 'flex-row-reverse' : ''
                            } ${activeSort ? 'text-teal-600 dark:text-teal-400 font-bold' : ''}`}
                          >
                            <span>{col.label}</span>
                            {activeSort ? (
                              ticketsSortDir === 'asc' ? (
                                <ArrowUp className="w-3 h-3 shrink-0" />
                              ) : (
                                <ArrowDown className="w-3 h-3 shrink-0" />
                              )
                            ) : (
                              <ArrowUpDown className="w-3 h-3 opacity-40 shrink-0" />
                            )}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                  {pagedTicketRows.map((tk) => {
                    const spentMin = Math.round(((tk.spentTimeMs ?? 0) / 60_000) * 10) / 10;
                    const holdMs = Math.max(0, tk.onHoldTimeMs ?? 0);
                    const holdMin = Math.round((holdMs / 60_000) * 10) / 10;
                    const statusBadgeCls =
                      tk.isClosed || tk.statusBucket === 'closed' || tk.statusBucket === 'resolved'
                        ? isLightMode
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : tk.statusBucket === 'on_hold'
                        ? isLightMode
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : tk.statusBucket === 'in_progress'
                        ? isLightMode
                          ? 'bg-sky-50 text-sky-800 border-sky-200'
                          : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                        : isLightMode
                        ? 'bg-slate-100 text-slate-700 border-slate-200'
                        : 'bg-slate-800 text-slate-300 border-slate-700';

                    return (
                      <tr
                        key={tk.id}
                        onClick={() => onOpenTicketById(tk.id)}
                        className={`cursor-pointer transition ${
                          isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-teal-600 dark:text-teal-400">
                            #{tk.displayId}
                          </div>
                          {tk.subject && (
                            <div
                              title={tk.subject}
                              className={`text-[10.5px] max-w-[200px] truncate mt-0.5 ${textMuted}`}
                            >
                              {tk.subject}
                            </div>
                          )}
                        </td>
                        <td className={`py-2.5 px-3 font-mono tabular-nums whitespace-nowrap ${textPrimary}`}>
                          {formatDateTimeCell(tk.createdAtMs, tk.createdDisplay)}
                        </td>
                        <td className={`py-2.5 px-3 font-mono tabular-nums whitespace-nowrap ${textPrimary}`}>
                          {formatDateTimeCell(tk.resolvedAtMs)}
                        </td>
                        <td className={`py-2.5 px-3 font-mono tabular-nums whitespace-nowrap ${textMuted}`}>
                          {formatDateTimeCell(tk.completedAtMs)}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                          <div className={`font-semibold ${textPrimary}`}>
                            {formatReportDuration(tk.spentTimeMs, isEn)}
                          </div>
                          <div className={`text-[10.5px] ${textMuted}`}>
                            {fmt(spentMin, 1)} {isEn ? 'min' : 'دقیقه'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={
                              holdMs > 0
                                ? 'font-semibold text-amber-600 dark:text-amber-400'
                                : textMuted
                            }
                          >
                            {holdMs > 0 ? formatReportDuration(holdMs, isEn) : '—'}
                          </div>
                          {holdMs > 0 && (
                            <div className={`text-[10.5px] ${textMuted}`}>
                              {fmt(holdMin, 1)} {isEn ? 'min' : 'دقیقه'}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {tk.isUnassigned ? (
                            <span className={`text-[11px] italic ${textMuted}`}>
                              {isEn ? 'Unassigned' : 'بدون کارشناس'}
                            </span>
                          ) : (
                            <div>
                              <div className={`font-mono font-semibold ${textPrimary}`}>
                                {tk.technicianId && tk.technicianId !== '__unassigned__'
                                  ? tk.technicianId
                                  : '—'}
                              </div>
                              <div className={`text-[10.5px] truncate max-w-[160px] ${textMuted}`}>
                                {tk.technicianName}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusBadgeCls}`}
                          >
                            {tk.statusName || '—'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {pagedTicketRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className={`py-8 text-center ${textMuted}`}>
                        {isEn
                          ? 'No tickets match your current filter or search.'
                          : 'تیکتی مطابق فیلتر یا جستجوی فعلی یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {ticketsPageSize !== -1 && filteredAndSortedTicketRows.length > ticketsPageSize && (
              <div
                className={`px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isLightMode
                    ? 'bg-slate-50/70 border-slate-200 text-slate-600'
                    : 'bg-slate-950/50 border-slate-800 text-slate-400'
                }`}
              >
                <span className="font-mono tabular-nums">
                  {isEn
                    ? `Page ${safeTicketsPage} of ${totalTicketPages} (${fmt(filteredAndSortedTicketRows.length)} tickets)`
                    : `صفحه ${fmt(safeTicketsPage)} از ${fmt(totalTicketPages)} (${fmt(filteredAndSortedTicketRows.length)} تیکت)`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeTicketsPage <= 1}
                    onClick={() => setTicketsPage((p) => Math.max(1, p - 1))}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer disabled:opacity-40 ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {isEn ? 'Previous' : 'قبلی'}
                  </button>
                  <button
                    type="button"
                    disabled={safeTicketsPage >= totalTicketPages}
                    onClick={() => setTicketsPage((p) => Math.min(totalTicketPages, p + 1))}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer disabled:opacity-40 ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {isEn ? 'Next' : 'بعدی'}
                  </button>
                </div>
              </div>
            )}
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
