import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  Filter,
  History,
  Info,
  LineChart as LineChartIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  PhoneCall,
  PhoneForwarded,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Printer,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sliders,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  exportImagicleReport,
  fetchImagicleDurationBucketUsers,
  fetchImagicleExternalNumberCalls,
  fetchImagicleHourBucketCalls,
  fetchImagicleSyncStatus,
  ImagicleCallRecord,
  ImagicleCdrTimezoneMode,
  ImagicleDepartmentSummary,
  ImagicleDurationBucket,
  ImagicleDurationBucketDetailPayload,
  ImagicleDurationBucketKey,
  ImagicleEndpointDiagnostic,
  ImagicleExternalNumberDetailPayload,
  ImagicleHourBucketDetailPayload,
  ImagicleHourlyPoint,
  ImagicleOverviewSnapshot,
  ImagicleSyncStatusPayload,
  ImagicleTimeRange,
  ImagicleUserDetailPayload,
  ImagicleUserSummary,
  ImagicleWeeklyPoint,
  triggerImagicleSync,
  updateImagicleSyncSettings,
} from '../services/api';
import {
  bindImagicleCacheOwner,
  ensureImagicleConnectors,
  fetchImagicleOverviewBucket,
  fetchImagicleUserBucket,
  getImagicleSessionSnapshot,
  ImagicleDirectionFilter,
  ImagiclePollInterval,
  ImagicleStatusFilter,
  makeImagicleBucketKey,
  makeImagicleFilteredBucketKey,
  makeImagicleUserBucketKey,
  setImagicleSelection,
  subscribeImagicleCache,
} from '../services/imagicleSessionCache';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';
import { useModalDock } from '../context/ModalDockContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import { ImagicleCustomReportModal } from './voip/ImagicleCustomReportModal';
import { ImagicleWorkloadEngineeringCard } from './voip/ImagicleWorkloadEngineeringCard';
import { SearchableUserDropdown } from './voip/SearchableUserDropdown';
import {
  getDurationBucketShortLabel,
  ImagicleDurationBucketModal,
} from './voip/ImagicleDurationBucketModal';
import {
  formatHourWindowLabel,
  ImagicleHourBucketModal,
} from './voip/ImagicleHourBucketModal';
import { ImagicleExternalNumberModal } from './voip/ImagicleExternalNumberModal';
import {
  computeDurationBucketDetailClient,
  computeExternalNumberDetailClient,
  computeFilteredImagicleSnapshotClient,
  computeHourBucketDetailClient,
  matchesImagicleUserSearch,
} from '../utils/imagicleFilterSnapshot';
import {
  clampWorkloadConfig,
  computeImagicleWorkloadAnalysis,
  DEFAULT_IMAGICLE_WORKLOAD_CONFIG,
  type ImagicleWorkloadConfig,
} from '../utils/imagicleWorkloadEngineering';
import {
  formatImagicleDateKeyInTimeZone,
  formatImagicleDateTimeInTimeZone,
  formatImagicleYmdHmsInTimeZone,
  getZonedDateParts,
} from '../utils/imagicleTimeZone';

const IMAGICLE_WORKLOAD_PREF_KEY = 'netmanagement.imagicle.workload.v1';

interface VoipImagicleViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToApiSettings?: () => void;
}

type LeaderboardTab = 'callees' | 'internal' | 'external' | 'missed';
type DepartmentLeaderboardTab = 'total' | 'inbound' | 'inboundMissed' | 'internal' | 'external' | 'missed' | 'duration';
type UserCallOutcomeFilter =
  | 'all'
  | 'inbound'
  | 'outbound'
  | 'unanswered_by_user'
  | 'unanswered_by_callee'
  | 'answered';
type RecentCallQuickFilter =
  | 'all'
  | 'inbound'
  | 'outbound'
  | 'internal'
  | 'missed_inbound'
  | 'missed_outbound'
  | 'missed_internal'
  | 'answered';
type UserDetailCallsSortKey =
  | 'startedAtMs'
  | 'direction'
  | 'caller'
  | 'callee'
  | 'durationSec'
  | 'status';
type ChartVisualMode = 'bar' | 'line';
type DirectorySortKey =
  | 'displayName'
  | 'primaryExtension'
  | 'department'
  | 'totalCalls'
  | 'inboundCalls'
  | 'missedInboundCalls'
  | 'missedRatePct'
  | 'internalOutboundCalls'
  | 'externalOutboundCalls'
  | 'totalDurationSec';
type UserLeaderboardSortKey =
  | 'displayName'
  | 'department'
  | 'inboundCalls'
  | 'answeredInboundCalls'
  | 'missedInboundCalls'
  | 'internalOutboundCalls'
  | 'externalOutboundCalls'
  | 'totalDurationSec';
type DeptLeaderboardSortKey =
  | 'department'
  | 'userCount'
  | 'totalCalls'
  | 'answeredCalls'
  | 'missedCalls'
  | 'inboundMissedRatePct'
  | 'internalCalls'
  | 'externalOutboundCalls'
  | 'totalDurationSec'
  | 'topUserName';
type DeptTableSortKey =
  | 'department'
  | 'userCount'
  | 'totalCalls'
  | 'internalCalls'
  | 'externalOutboundCalls'
  | 'externalInboundCalls'
  | 'missedRatePct'
  | 'totalDurationSec'
  | 'topUserName';
type RecentCallsSortKey =
  | 'startedAtMs'
  | 'direction'
  | 'caller'
  | 'callee'
  | 'ownerDepartment'
  | 'durationSec'
  | 'status';
type ExternalNumbersSortKey = 'number' | 'totalCalls' | 'outboundCalls' | 'totalDurationSec';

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
  fallbackOffsetMinutes?: number | null,
  includeSeconds = false
): string {
  return formatImagicleDateTimeInTimeZone(iso, isEn, timeZone, fallbackOffsetMinutes, includeSeconds);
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
  setTimeout(() => URL.revokeObjectURL(url), 1500);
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
  setTimeout(() => URL.revokeObjectURL(url), 1500);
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

interface TrendChartProps {
  points: Array<{
    key: string;
    label: string;
    subLabel?: string;
    totalCalls: number;
    answeredCalls: number;
    missedCalls: number;
    internalCalls: number;
    externalCalls: number;
    totalDurationSec: number;
    inboundMissedRatePct?: number;
    outboundMissedRatePct?: number;
    isPeak?: boolean;
    rank?: number;
  }>;
  mode: ChartVisualMode;
  isLightMode: boolean;
  isEn: boolean;
  emptyText: string;
  showMissedRateLines?: boolean;
}

const InteractiveCallTrendChart: React.FC<TrendChartProps> = ({
  points,
  mode,
  isLightMode,
  isEn,
  emptyText,
  showMissedRateLines = false,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points || points.length === 0) {
    return (
      <div
        className={`h-56 flex items-center justify-center rounded-xl border text-xs ${
          isLightMode
            ? 'bg-slate-50 border-slate-200 text-slate-500'
            : 'bg-slate-950/40 border-white/10 text-slate-400'
        }`}
      >
        {emptyText}
      </div>
    );
  }

  const width = 760;
  const height = 244;
  const padL = 46;
  const padR = showMissedRateLines ? 44 : 18;
  const padT = 22;
  const padB = 46;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const maxVal = Math.max(1, ...points.map((p) => p.totalCalls));
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const slotW = chartW / points.length;
  const barW = Math.max(10, Math.min(34, slotW * 0.58));

  const getX = (idx: number) => padL + idx * slotW + slotW / 2;
  const getY = (val: number) => padT + chartH - (Math.max(0, val) / maxVal) * chartH;
  const getPctY = (pct: number) =>
    padT + chartH - (Math.min(100, Math.max(0, pct)) / 100) * chartH;

  const totalPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(p.totalCalls).toFixed(1)}`)
    .join(' ');
  const externalPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(p.externalCalls).toFixed(1)}`)
    .join(' ');
  const missedPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(p.missedCalls).toFixed(1)}`)
    .join(' ');
  const inboundMissedRatePath = showMissedRateLines
    ? points
        .map(
          (p, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getPctY(p.inboundMissedRatePct || 0).toFixed(1)}`
        )
        .join(' ')
    : '';
  const outboundMissedRatePath = showMissedRateLines
    ? points
        .map(
          (p, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getPctY(p.outboundMissedRatePct || 0).toFixed(1)}`
        )
        .join(' ')
    : '';

  const areaPath =
    points.length > 1
      ? `${totalPath} L ${getX(points.length - 1).toFixed(1)} ${(padT + chartH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + chartH).toFixed(1)} Z`
      : '';

  const hovered = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const axisStroke = isLightMode ? '#cbd5e1' : 'rgba(255,255,255,0.12)';
  const labelFill = isLightMode ? '#475569' : '#94a3b8';

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-60 select-none overflow-visible">
          {yTicks.map((ratio) => {
            const val = Math.round(maxVal * ratio);
            const y = padT + chartH - ratio * chartH;
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={axisStroke}
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill={labelFill}
                  className="font-mono tabular-nums"
                >
                  {val}
                </text>
                {showMissedRateLines && (
                  <text
                    x={width - padR + 8}
                    y={y + 3}
                    textAnchor="start"
                    fontSize="9.5"
                    fill="#ec4899"
                    className="font-mono tabular-nums"
                  >
                    {Math.round(ratio * 100)}%
                  </text>
                )}
              </g>
            );
          })}

          {mode === 'bar' ? (
            points.map((p, idx) => {
              const cx = getX(idx);
              const x = cx - barW / 2;
              const totalH = (p.totalCalls / maxVal) * chartH;
              const missedH = (p.missedCalls / maxVal) * chartH;
              const yTotal = padT + chartH - totalH;
              const yMissed = padT + chartH - missedH;
              const isHovered = hoverIdx === idx;
              const totalFill = p.isPeak
                ? '#0284c7'
                : isHovered
                ? '#38bdf8'
                : isLightMode
                ? '#0ea5e9'
                : '#38bdf8';

              return (
                <g
                  key={p.key}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={padL + idx * slotW}
                    y={padT}
                    width={slotW}
                    height={chartH}
                    fill={isHovered ? (isLightMode ? 'rgba(14,165,233,0.06)' : 'rgba(56,189,248,0.08)') : 'transparent'}
                  />
                  <rect
                    x={x}
                    y={yTotal}
                    width={barW}
                    height={Math.max(1, totalH)}
                    rx={4}
                    fill={totalFill}
                    opacity={p.isPeak ? 1 : 0.88}
                  />
                  {missedH > 0 && (
                    <rect
                      x={x}
                      y={yMissed}
                      width={barW}
                      height={Math.max(2, missedH)}
                      rx={2}
                      fill="#f43f5e"
                      opacity={0.92}
                    />
                  )}
                  {(p.isPeak || isHovered || points.length <= 14) && (
                    <text
                      x={cx}
                      y={Math.max(11, yTotal - 5)}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={p.isPeak ? '700' : '600'}
                      fill={p.isPeak ? '#0284c7' : labelFill}
                      className="font-mono tabular-nums"
                    >
                      {p.totalCalls}
                    </text>
                  )}
                  {(points.length <= 16 || idx % Math.ceil(points.length / 12) === 0 || p.isPeak) && (
                    <text
                      x={cx}
                      y={height - 16}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={p.isPeak ? '700' : '500'}
                      fill={p.isPeak ? '#0284c7' : labelFill}
                      className="font-mono"
                    >
                      {p.label}
                    </text>
                  )}
                </g>
              );
            })
          ) : (
            <g>
              {areaPath && (
                <path
                  d={areaPath}
                  fill={isLightMode ? 'rgba(14,165,233,0.12)' : 'rgba(56,189,248,0.14)'}
                />
              )}
              <path
                d={totalPath}
                fill="none"
                stroke="#0ea5e9"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={externalPath}
                fill="none"
                stroke="#8b5cf6"
                strokeWidth={1.8}
                strokeDasharray="4 3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={missedPath}
                fill="none"
                stroke="#f43f5e"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {points.map((p, idx) => {
                const cx = getX(idx);
                const cy = getY(p.totalCalls);
                const isHovered = hoverIdx === idx;
                return (
                  <g
                    key={p.key}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={padL + idx * slotW}
                      y={padT}
                      width={slotW}
                      height={chartH}
                      fill="transparent"
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={p.isPeak || isHovered ? 5 : 3}
                      fill={p.isPeak ? '#f59e0b' : '#0ea5e9'}
                      stroke={isLightMode ? '#ffffff' : '#0f172a'}
                      strokeWidth={1.5}
                    />
                    {(points.length <= 16 || idx % Math.ceil(points.length / 12) === 0 || p.isPeak) && (
                      <text
                        x={cx}
                        y={height - 16}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight={p.isPeak ? '700' : '500'}
                        fill={p.isPeak ? '#0284c7' : labelFill}
                        className="font-mono"
                      >
                        {p.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* Dual-axis Percentage Overlay for Inbound & Outbound Missed Call Rates */}
          {showMissedRateLines && (
            <g className="pointer-events-none">
              {inboundMissedRatePath && (
                <path
                  d={inboundMissedRatePath}
                  fill="none"
                  stroke="#ec4899"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {outboundMissedRatePath && (
                <path
                  d={outboundMissedRatePath}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={2.2}
                  strokeDasharray="5 3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {points.map((p, idx) => {
                const cx = getX(idx);
                const isHovered = hoverIdx === idx;
                return (
                  <g key={`rates-${p.key}`}>
                    <circle
                      cx={cx}
                      cy={getPctY(p.inboundMissedRatePct || 0)}
                      r={isHovered ? 4.8 : 3.2}
                      fill="#ec4899"
                      stroke={isLightMode ? '#ffffff' : '#0f172a'}
                      strokeWidth={1.3}
                    />
                    <circle
                      cx={cx}
                      cy={getPctY(p.outboundMissedRatePct || 0)}
                      r={isHovered ? 4.8 : 3.2}
                      fill="#f59e0b"
                      stroke={isLightMode ? '#ffffff' : '#0f172a'}
                      strokeWidth={1.3}
                    />
                  </g>
                );
              })}
            </g>
          )}
        </svg>

        {hovered && (
          <div
            className={`mt-1 px-3 py-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-3 ${
              isLightMode
                ? 'bg-slate-50 border-slate-200 text-slate-800'
                : 'bg-slate-900/85 border-slate-700 text-slate-100'
            }`}
          >
            <div className="font-semibold">
              {hovered.label}
              {hovered.subLabel ? ` (${hovered.subLabel})` : ''}
              {hovered.isPeak ? ` — ${isEn ? 'Peak Period' : 'بازه اوج تماس'}` : ''}
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span>{isEn ? 'Total' : 'کل'}: <b>{hovered.totalCalls}</b></span>
              <span className="text-emerald-500">{isEn ? 'Answered' : 'پاسخ‌داده‌شده'}: <b>{hovered.answeredCalls}</b></span>
              <span className="text-rose-500">{isEn ? 'Missed' : 'بی‌پاسخ'}: <b>{hovered.missedCalls}</b></span>
              {showMissedRateLines && (
                <>
                  <span className="text-pink-500">
                    {isEn ? 'In Missed Rate' : 'نرخ بی‌پاسخ ورودی'}: <b>{hovered.inboundMissedRatePct ?? 0}%</b>
                  </span>
                  <span className="text-amber-500">
                    {isEn ? 'Out Missed Rate' : 'نرخ بی‌پاسخ خروجی'}: <b>{hovered.outboundMissedRatePct ?? 0}%</b>
                  </span>
                </>
              )}
              <span className="text-sky-500">{isEn ? 'Internal' : 'داخلی'}: <b>{hovered.internalCalls}</b></span>
              <span className="text-violet-500">{isEn ? 'External' : 'بیرونی'}: <b>{hovered.externalCalls}</b></span>
              <span>{isEn ? 'Duration' : 'مدت'}: <b>{formatDuration(hovered.totalDurationSec, isEn)}</b></span>
            </div>
          </div>
        )}
      </div>

      <div className={`flex flex-wrap items-center gap-4 text-[11px] ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" />
          {isEn ? 'Total Calls (Dark Blue = Peak)' : 'کل تماس‌ها (آبی پررنگ = اوج تماس)'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" />
          {isEn ? 'Missed Calls' : 'تماس‌های بی‌پاسخ'}
        </span>
        {mode === 'line' && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-violet-500 inline-block" />
            {isEn ? 'External Calls' : 'تماس‌های بیرون سازمان'}
          </span>
        )}
        {showMissedRateLines && (
          <>
            <span className="inline-flex items-center gap-1.5 font-medium text-pink-500">
              <span className="w-3.5 h-0.5 bg-pink-500 inline-block" />
              {isEn ? 'Inbound Missed Rate (% to user)' : 'نرخ بی‌پاسخ ورودی به کاربر (٪)'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-500">
              <span className="w-3.5 h-0.5 border-t-2 border-dashed border-amber-500 inline-block" />
              {isEn ? 'Outbound Missed Rate (% by user)' : 'نرخ بی‌پاسخ خروجی کاربر (٪)'}
            </span>
          </>
        )}
      </div>
    </div>
  );
};

type HourlyOrDurationTipState =
  | {
      kind: 'hour';
      bucket: ImagicleHourlyPoint;
      isPeak: boolean;
      anchorRect: { top: number; bottom: number; left: number; right: number; width: number };
    }
  | {
      kind: 'duration';
      bucket: ImagicleDurationBucket;
      anchorRect: { top: number; bottom: number; left: number; right: number; width: number };
    };

const HourlyAndDurationHoverTooltip: React.FC<{
  tip: HourlyOrDurationTipState | null;
  cardRef: React.RefObject<HTMLDivElement | null>;
  totalCallsInScope: number;
  isLightMode: boolean;
  isEn: boolean;
}> = ({ tip, cardRef, totalCallsInScope, isLightMode, isEn }) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; maxWidth: number } | null>(null);

  useLayoutEffect(() => {
    if (!tip || typeof window === 'undefined') {
      setCoords(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const footerClearance = 44;
    const cardRect = cardRef.current?.getBoundingClientRect();

    const boundLeft = cardRect ? Math.max(margin, cardRect.left + 6) : margin;
    const boundRight = cardRect ? Math.min(vw - margin, cardRect.right - 6) : vw - margin;
    const maxAllowedW = Math.min(272, Math.max(200, boundRight - boundLeft));

    const boxRect = boxRef.current?.getBoundingClientRect();
    const tipW = boxRect?.width ? Math.min(maxAllowedW, boxRect.width) : maxAllowedW;
    const tipH = boxRect?.height || 136;

    const anchorCenterX = tip.anchorRect.left + tip.anchorRect.width / 2;
    let left = anchorCenterX - tipW / 2;
    left = Math.max(boundLeft, Math.min(left, boundRight - tipW));
    left = Math.max(margin, Math.min(left, vw - tipW - margin));

    const spaceAbove = tip.anchorRect.top - margin;
    const spaceBelow = vh - footerClearance - tip.anchorRect.bottom;
    let top: number;
    if (spaceAbove >= tipH + 8 || spaceAbove >= spaceBelow) {
      top = Math.max(margin, tip.anchorRect.top - tipH - 8);
    } else {
      top = Math.min(vh - footerClearance - tipH, tip.anchorRect.bottom + 8);
      top = Math.max(margin, top);
    }

    setCoords({ top, left, maxWidth: maxAllowedW });
  }, [tip, cardRef]);

  if (!tip || typeof document === 'undefined') return null;

  const boxStyle: React.CSSProperties = coords
    ? { position: 'fixed', top: coords.top, left: coords.left, width: coords.maxWidth, zIndex: 1000005 }
    : { position: 'fixed', top: -9999, left: -9999, width: 264, zIndex: 1000005 };

  const surfaceCls = isLightMode
    ? 'bg-white border-slate-300 text-slate-900 shadow-xl'
    : 'bg-slate-900 border-slate-700 text-slate-100 shadow-2xl';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';

  if (tip.kind === 'hour') {
    const h = tip.bucket;
    const endHr = `${String((h.hour + 1) % 24).padStart(2, '0')}:00`;
    const sharePct =
      totalCallsInScope > 0 ? Math.round((h.totalCalls / totalCallsInScope) * 1000) / 10 : 0;
    const answerPct =
      h.totalCalls > 0 ? Math.round((h.answeredCalls / h.totalCalls) * 1000) / 10 : 0;
    const missedPct =
      h.totalCalls > 0 ? Math.round((h.missedCalls / h.totalCalls) * 1000) / 10 : 0;

    return createPortal(
      <div
        ref={boxRef}
        dir={isEn ? 'ltr' : 'rtl'}
        style={boxStyle}
        className={`pointer-events-none rounded-xl border p-3 text-xs space-y-2 ${surfaceCls}`}
      >
        <div className="flex items-center justify-between gap-2 border-b pb-1.5 border-slate-500/20">
          <div className="font-bold font-mono tabular-nums" dir="ltr">
            {h.label} – {endHr}
          </div>
          {tip.isPeak ? (
            <span className="text-[11px] font-bold text-amber-500">
              {isEn ? 'Peak Hour' : 'ساعت اوج'}
            </span>
          ) : (
            <span className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
              {sharePct}% {isEn ? 'share' : 'سهم'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          <div className="flex items-center justify-between">
            <span className={mutedCls}>{isEn ? 'Total:' : 'کل تماس‌ها:'}</span>
            <strong className="font-mono tabular-nums">{h.totalCalls.toLocaleString()}</strong>
          </div>
          <div className="flex items-center justify-between">
            <span className={mutedCls}>{isEn ? 'Share:' : 'سهم روز:'}</span>
            <strong className="font-mono tabular-nums">{sharePct}%</strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-emerald-500">{isEn ? 'Answered:' : 'پاسخ:'}</span>
            <strong className="font-mono tabular-nums text-emerald-500">
              {h.answeredCalls.toLocaleString()} ({answerPct}%)
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-rose-500">{isEn ? 'Missed:' : 'بی‌پاسخ:'}</span>
            <strong className="font-mono tabular-nums text-rose-500">
              {h.missedCalls.toLocaleString()} ({missedPct}%)
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sky-500">{isEn ? 'Internal:' : 'داخلی:'}</span>
            <strong className="font-mono tabular-nums text-sky-500">
              {h.internalCalls.toLocaleString()}
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-violet-500">{isEn ? 'External:' : 'بیرونی:'}</span>
            <strong className="font-mono tabular-nums text-violet-500">
              {h.externalCalls.toLocaleString()}
            </strong>
          </div>
        </div>

        {h.totalCalls > 0 && (
          <div
            className={`h-1.5 rounded-full overflow-hidden flex ${
              isLightMode ? 'bg-slate-200' : 'bg-slate-800'
            }`}
          >
            <div className="bg-emerald-500 h-full" style={{ width: `${answerPct}%` }} />
            <div className="bg-rose-500 h-full" style={{ width: `${missedPct}%` }} />
          </div>
        )}
        <div className="text-[11px] font-semibold text-sky-500 pt-0.5">
          {isEn
            ? 'Click to view call log report & export for this hour'
            : 'برای مشاهده لیست گزارش تماس‌های این ساعت و خروجی کلیک کنید'}
        </div>
      </div>,
      document.body
    );
  }

  const d = tip.bucket;
  const label = getDurationBucketShortLabel(d.bucketKey, isEn);
  const rangeDesc =
    d.bucketKey === 'lt1m'
      ? isEn
        ? '0 – 59 seconds'
        : '۰ تا ۵۹ ثانیه'
      : d.bucketKey === '1to5m'
      ? isEn
        ? '1 – 5 minutes (60s – 299s)'
        : '۱ تا ۵ دقیقه (۶۰ تا ۲۹۹ ثانیه)'
      : d.bucketKey === '5to15m'
      ? isEn
        ? '5 – 15 minutes (300s – 899s)'
        : '۵ تا ۱۵ دقیقه (۳۰۰ تا ۸۹۹ ثانیه)'
      : isEn
      ? '15+ minutes (900s or longer)'
      : '۱۵ دقیقه به بالا (۹۰۰ ثانیه و بیشتر)';

  return createPortal(
    <div
      ref={boxRef}
      dir={isEn ? 'ltr' : 'rtl'}
      style={boxStyle}
      className={`pointer-events-none rounded-xl border p-3 text-xs space-y-1.5 ${surfaceCls}`}
    >
      <div className="flex items-center justify-between gap-2 border-b pb-1.5 border-slate-500/20">
        <span className="font-bold text-indigo-500">{label}</span>
        <span className="font-mono tabular-nums font-bold">{d.pct}%</span>
      </div>
      <div className={`text-[11px] ${mutedCls}`}>{rangeDesc}</div>
      <div className="flex items-center justify-between text-[11px]">
        <span className={mutedCls}>{isEn ? 'Matching Calls:' : 'تعداد مکالمات:'}</span>
        <strong className="font-mono tabular-nums">
          {d.count.toLocaleString()} {isEn ? 'calls' : 'تماس'}
        </strong>
      </div>
      <div className="text-[11px] font-semibold text-sky-500 pt-0.5">
        {isEn
          ? 'Click to view associated personnel & export report'
          : 'برای مشاهده لیست نفرات و گزارش خروجی کلیک کنید'}
      </div>
    </div>,
    document.body
  );
};

export const VoipImagicleView: React.FC<VoipImagicleViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToApiSettings,
}) => {
  const { dockModal, undockModal, isDocked, restoreModal } = useModalDock();

  const [cacheState, setCacheState] = useState(() => getImagicleSessionSnapshot());
  useEffect(() => subscribeImagicleCache(() => setCacheState(getImagicleSessionSnapshot())), []);

  useEffect(() => {
    const ownerKey = String(currentUser?.id || currentUser?.username || '').trim();
    if (ownerKey) {
      bindImagicleCacheOwner(ownerKey);
    }
  }, [currentUser]);

  const canExport = useMemo(() => {
    if (typeof cacheState.canExportReports === 'boolean') return cacheState.canExportReports;
    if (isUserSuperAdmin(currentUser, effectivePolicy) || isUserDomainAdmin(currentUser)) return true;
    return Boolean(effectivePolicy?.canExportVoipImagicleReports);
  }, [cacheState.canExportReports, currentUser, effectivePolicy]);

  // Local interactive UI states (preserved across tab switches when sticky-mounted)
  const [leaderboardTab, setLeaderboardTab] = useState<LeaderboardTab>('callees');
  const [deptLeaderboardTab, setDeptLeaderboardTab] = useState<DepartmentLeaderboardTab>('total');
  const [weeklyChartMode, setWeeklyChartMode] = useState<ChartVisualMode>('bar');
  const [dailyChartMode, setDailyChartMode] = useState<ChartVisualMode>('line');
  const [minMissedDenominator, setMinMissedDenominator] = useState<number>(2);
  const [minDeptMissedDenominator, setMinDeptMissedDenominator] = useState<number>(2);
  const [departmentTableSearch, setDepartmentTableSearch] = useState('');
  const [usersTableSearch, setUsersTableSearch] = useState('');
  const [recentCallsSearch, setRecentCallsSearch] = useState('');
  const [recentCallsQuickFilter, setRecentCallsQuickFilter] = useState<RecentCallQuickFilter>('all');
  const [directorySortKey, setDirectorySortKey] = useState<DirectorySortKey>('totalCalls');
  const [directorySortAsc, setDirectorySortAsc] = useState(false);
  const [userLeaderboardSort, setUserLeaderboardSort] = useState<{
    key: UserLeaderboardSortKey;
    asc: boolean;
  } | null>(null);
  const [deptLeaderboardSort, setDeptLeaderboardSort] = useState<{
    key: DeptLeaderboardSortKey;
    asc: boolean;
  } | null>(null);
  const [deptTableSort, setDeptTableSort] = useState<{
    key: DeptTableSortKey;
    asc: boolean;
  }>({ key: 'totalCalls', asc: false });
  const [recentCallsSort, setRecentCallsSort] = useState<{
    key: RecentCallsSortKey;
    asc: boolean;
  }>({ key: 'startedAtMs', asc: false });
  const [externalNumbersSort, setExternalNumbersSort] = useState<{
    key: ExternalNumbersSortKey;
    asc: boolean;
  }>({ key: 'totalCalls', asc: false });
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [showEndpointOverrideBar, setShowEndpointOverrideBar] = useState(false);
  const [endpointDraft, setEndpointDraft] = useState(cacheState.endpointOverride || '');
  const [exportingType, setExportingType] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [showCustomReportModal, setShowCustomReportModal] = useState(false);
  const [isOrgExportMenuOpen, setIsOrgExportMenuOpen] = useState(false);
  const [isUserExportMenuOpen, setIsUserExportMenuOpen] = useState(false);
  const orgExportMenuRef = useRef<HTMLDivElement | null>(null);
  const userExportMenuRef = useRef<HTMLDivElement | null>(null);
  const [workloadConfig, setWorkloadConfig] = useState<ImagicleWorkloadConfig>(() => {
    try {
      const saved = window.localStorage.getItem(IMAGICLE_WORKLOAD_PREF_KEY);
      if (saved) {
        return clampWorkloadConfig(JSON.parse(saved));
      }
    } catch {
      // ignore storage access issues
    }
    return { ...DEFAULT_IMAGICLE_WORKLOAD_CONFIG };
  });

  const handleUpdateWorkloadConfig = useCallback((next: ImagicleWorkloadConfig) => {
    const clean = clampWorkloadConfig(next);
    setWorkloadConfig(clean);
    try {
      window.localStorage.setItem(IMAGICLE_WORKLOAD_PREF_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage access issues
    }
  }, []);

  // Top filters stored in sticky session cache so they survive sidebar navigation
  const selectedDepartment = cacheState.selectedDepartment;
  const searchQuery = cacheState.searchQuery;
  const directionFilter = cacheState.directionFilter;
  const statusFilter = cacheState.statusFilter;

  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(searchQuery);
  useEffect(() => {
    const clean = searchQuery.trim();
    if (!clean) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => setDebouncedSearchQuery(clean), 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // PostgreSQL Historical Storage & Direct Backend SOAP Sync state
  const [syncStatus, setSyncStatus] = useState<ImagicleSyncStatusPayload | null>(null);
  const [syncActionBusy, setSyncActionBusy] = useState<null | 'incremental' | 'full'>(null);
  const [syncFeedback, setSyncFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showSyncSettingsBar, setShowSyncSettingsBar] = useState(false);
  const [savingSyncSettings, setSavingSyncSettings] = useState(false);
  const [syncSettingsDraft, setSyncSettingsDraft] = useState<{
    autoSyncEnabled: boolean;
    syncIntervalMinutes: number;
    initialBackfillDays: number;
    cdrTimezoneMode: ImagicleCdrTimezoneMode;
  }>({
    autoSyncEnabled: true,
    syncIntervalMinutes: 15,
    initialBackfillDays: 90,
    cdrTimezoneMode: 'auto',
  });

  // User 360 Inspector Modal controls (following AGENTS.md Universal Modal Standard)
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isUserModalMaximized, setIsUserModalMaximized] = useState(false);
  const [userDetailChartMode, setUserDetailChartMode] = useState<ChartVisualMode>('bar');
  const [userCallFilter, setUserCallFilter] = useState('');
  const [userCallOutcomeFilter, setUserCallOutcomeFilter] = useState<UserCallOutcomeFilter>('all');
  const [userDetailCallsSort, setUserDetailCallsSort] = useState<{
    key: UserDetailCallsSortKey;
    asc: boolean;
  }>({ key: 'startedAtMs', asc: false });

  const toggleUserDetailCallsSort = useCallback((key: UserDetailCallsSortKey) => {
    setUserDetailCallsSort((prev) =>
      prev.key === key
        ? { key, asc: !prev.asc }
        : {
            key,
            asc: key === 'direction' || key === 'caller' || key === 'callee' || key === 'status',
          }
    );
  }, []);

  useEffect(() => {
    setUserCallOutcomeFilter('all');
    setUserCallFilter('');
    setUserDetailCallsSort({ key: 'startedAtMs', asc: false });
  }, [cacheState.selectedUserKey]);

  // 24h Hourly + Duration Distribution tooltip & click drill-down modal state
  const hourlyDurationCardRef = useRef<HTMLDivElement | null>(null);
  const [hoveredChartTip, setHoveredChartTip] = useState<HourlyOrDurationTipState | null>(null);
  const [selectedDurationBucket, setSelectedDurationBucket] =
    useState<ImagicleDurationBucketKey | null>(null);
  const [isDurationModalOpen, setIsDurationModalOpen] = useState(false);
  const [isDurationModalMaximized, setIsDurationModalMaximized] = useState(false);
  const [durationModalDetail, setDurationModalDetail] =
    useState<ImagicleDurationBucketDetailPayload | null>(null);
  const [isDurationModalLoading, setIsDurationModalLoading] = useState(false);
  const [durationModalError, setDurationModalError] = useState<string | null>(null);
  const [selectedHourBucket, setSelectedHourBucket] = useState<number | null>(null);
  const [isHourModalOpen, setIsHourModalOpen] = useState(false);
  const [isHourModalMaximized, setIsHourModalMaximized] = useState(false);
  const [hourModalDetail, setHourModalDetail] =
    useState<ImagicleHourBucketDetailPayload | null>(null);
  const [isHourModalLoading, setIsHourModalLoading] = useState(false);
  const [hourModalError, setHourModalError] = useState<string | null>(null);
  const [selectedExternalNumber, setSelectedExternalNumber] = useState<string | null>(null);
  const [isExternalModalOpen, setIsExternalModalOpen] = useState(false);
  const [isExternalModalMaximized, setIsExternalModalMaximized] = useState(false);
  const [externalModalDetail, setExternalModalDetail] =
    useState<ImagicleExternalNumberDetailPayload | null>(null);
  const [isExternalModalLoading, setIsExternalModalLoading] = useState(false);
  const [externalModalError, setExternalModalError] = useState<string | null>(null);

  useEffect(() => {
    if (!hoveredChartTip) return;
    const clearTip = () => setHoveredChartTip(null);
    window.addEventListener('scroll', clearTip, true);
    return () => window.removeEventListener('scroll', clearTip, true);
  }, [hoveredChartTip]);

  useEffect(() => {
    if (!isOrgExportMenuOpen && !isUserExportMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (isOrgExportMenuOpen && orgExportMenuRef.current && !orgExportMenuRef.current.contains(target)) {
        setIsOrgExportMenuOpen(false);
      }
      if (isUserExportMenuOpen && userExportMenuRef.current && !userExportMenuRef.current.contains(target)) {
        setIsUserExportMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOrgExportMenuOpen(false);
        setIsUserExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOrgExportMenuOpen, isUserExportMenuOpen]);

  // Load connectors once
  useEffect(() => {
    void ensureImagicleConnectors(false);
  }, []);

  const activeBucketKey = useMemo(
    () =>
      makeImagicleBucketKey(
        cacheState.selectedConnectorId,
        cacheState.timeRange,
        cacheState.customFrom,
        cacheState.customTo,
        cacheState.endpointOverride
      ),
    [
      cacheState.selectedConnectorId,
      cacheState.timeRange,
      cacheState.customFrom,
      cacheState.customTo,
      cacheState.endpointOverride,
    ]
  );

  const activeBucket = activeBucketKey ? cacheState.buckets[activeBucketKey] : undefined;
  const baseSnapshot: ImagicleOverviewSnapshot | null = activeBucket?.snapshot || null;

  const qLower = searchQuery.trim().toLowerCase();
  const hasTopFilters = Boolean(
    selectedDepartment || qLower || directionFilter !== 'all' || statusFilter !== 'all'
  );
  // Client can filter 100% accurately without a server round-trip when all CDRs in the window fit inside recentCalls
  const canFilterFullyOnClient = Boolean(
    baseSnapshot &&
      !baseSnapshot.isSummaryOnly &&
      baseSnapshot.recentCalls.length >= baseSnapshot.totalRawCallsFetched
  );

  const filteredBucketKey = useMemo(
    () =>
      hasTopFilters && baseSnapshot && !canFilterFullyOnClient
        ? makeImagicleFilteredBucketKey(
            activeBucketKey,
            selectedDepartment,
            directionFilter,
            statusFilter,
            debouncedSearchQuery
          )
        : '',
    [
      hasTopFilters,
      baseSnapshot,
      canFilterFullyOnClient,
      activeBucketKey,
      selectedDepartment,
      directionFilter,
      statusFilter,
      debouncedSearchQuery,
    ]
  );

  const filteredBucket = filteredBucketKey
    ? cacheState.filteredBuckets[filteredBucketKey]
    : undefined;
  const isFilteredFetching = filteredBucketKey
    ? cacheState.inFlightKeys.includes(filteredBucketKey)
    : false;

  // Query exact server-filtered snapshot across ALL records when dataset exceeds client recentCalls cap (e.g. >1500 calls) or summary-only
  useEffect(() => {
    if (!cacheState.selectedConnectorId || !baseSnapshot || !filteredBucketKey) return;
    if (filteredBucket?.snapshot || filteredBucket?.lastFetchedAtMs) return;
    void fetchImagicleOverviewBucket({
      connectorId: cacheState.selectedConnectorId,
      range: cacheState.timeRange,
      from: cacheState.customFrom,
      to: cacheState.customTo,
      endpointOverride: cacheState.endpointOverride,
      department: selectedDepartment,
      direction: directionFilter,
      status: statusFilter,
      q: debouncedSearchQuery,
    });
  }, [
    cacheState.selectedConnectorId,
    cacheState.timeRange,
    cacheState.customFrom,
    cacheState.customTo,
    cacheState.endpointOverride,
    baseSnapshot,
    filteredBucketKey,
    filteredBucket?.snapshot,
    filteredBucket?.lastFetchedAtMs,
    selectedDepartment,
    directionFilter,
    statusFilter,
    debouncedSearchQuery,
  ]);

  const clientFilteredSnapshot = useMemo(() => {
    if (!baseSnapshot || !hasTopFilters) return null;
    return computeFilteredImagicleSnapshotClient(baseSnapshot, {
      department: selectedDepartment,
      direction: directionFilter,
      status: statusFilter,
      q: searchQuery,
    });
  }, [baseSnapshot, hasTopFilters, selectedDepartment, directionFilter, statusFilter, searchQuery]);

  const snapshot: ImagicleOverviewSnapshot | null = useMemo(() => {
    if (!baseSnapshot) return null;
    if (!hasTopFilters) return baseSnapshot;
    if (canFilterFullyOnClient) return clientFilteredSnapshot || baseSnapshot;
    return filteredBucket?.snapshot || clientFilteredSnapshot || baseSnapshot;
  }, [baseSnapshot, hasTopFilters, canFilterFullyOnClient, clientFilteredSnapshot, filteredBucket?.snapshot]);

  const isFetching =
    (activeBucketKey ? cacheState.inFlightKeys.includes(activeBucketKey) : false) ||
    isFilteredFetching;
  const isInitialLoading =
    cacheState.connectorsLoading ||
    (activeBucketKey ? cacheState.initialLoadKeys.includes(activeBucketKey) && !baseSnapshot : false);

  // Initial fetch only if this bucket has not been fetched yet (keeps cached data across tab switches!)
  useEffect(() => {
    if (!cacheState.selectedConnectorId) return;
    if (activeBucket?.snapshot || activeBucket?.lastFetchedAtMs) return;
    void fetchImagicleOverviewBucket({
      connectorId: cacheState.selectedConnectorId,
      range: cacheState.timeRange,
      from: cacheState.customFrom,
      to: cacheState.customTo,
      endpointOverride: cacheState.endpointOverride,
      isInitial: true,
    });
  }, [
    cacheState.selectedConnectorId,
    cacheState.timeRange,
    cacheState.customFrom,
    cacheState.customTo,
    cacheState.endpointOverride,
    activeBucket?.snapshot,
    activeBucket?.lastFetchedAtMs,
  ]);

  // Optional auto-refresh timer when configured
  useEffect(() => {
    if (!cacheState.selectedConnectorId || !cacheState.pollIntervalMs) return;
    const timer = window.setInterval(() => {
      void fetchImagicleOverviewBucket({
        connectorId: cacheState.selectedConnectorId,
        range: cacheState.timeRange,
        from: cacheState.customFrom,
        to: cacheState.customTo,
        endpointOverride: cacheState.endpointOverride,
        forceRefresh: true,
      });
    }, cacheState.pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [
    cacheState.selectedConnectorId,
    cacheState.timeRange,
    cacheState.customFrom,
    cacheState.customTo,
    cacheState.endpointOverride,
    cacheState.pollIntervalMs,
  ]);

  // Ensure docked entry is cleared whenever the inspector modal is open
  useEffect(() => {
    if (isUserModalOpen) {
      undockModal('voip-imagicle-user-inspector');
    }
  }, [isUserModalOpen, undockModal]);

  // Keep user detail synced when selectedUserKey changes
  const activeUserBucketKey = useMemo(
    () => makeImagicleUserBucketKey(activeBucketKey, cacheState.selectedUserKey),
    [activeBucketKey, cacheState.selectedUserKey]
  );
  const activeUserBucket = activeUserBucketKey
    ? cacheState.userBuckets[activeUserBucketKey]
    : undefined;
  const userDetail: ImagicleUserDetailPayload | null = activeUserBucket?.detail || null;
  const isUserLoading = activeUserBucketKey
    ? cacheState.inFlightUserKeys.includes(activeUserBucketKey)
    : false;
  const panelTz = (snapshot || baseSnapshot)?.serverTimeZone || userDetail?.serverTimeZone;
  const panelTzOffset =
    (snapshot || baseSnapshot)?.serverUtcOffsetMinutes ?? userDetail?.serverUtcOffsetMinutes;
  const panelTzLabel =
    (snapshot || baseSnapshot)?.serverTimeZoneLabel || userDetail?.serverTimeZoneLabel;

  const openUserInspector = useCallback(
    (userKey: string) => {
      const cleanKey = String(userKey || '').trim();
      if (!cleanKey || !cacheState.selectedConnectorId) return;
      setImagicleSelection({ selectedUserKey: cleanKey });
      setUserCallFilter('');
      setIsUserModalOpen(true);
      undockModal('voip-imagicle-user-inspector');
      void fetchImagicleUserBucket({
        connectorId: cacheState.selectedConnectorId,
        userKey: cleanKey,
        range: cacheState.timeRange,
        from: cacheState.customFrom,
        to: cacheState.customTo,
        endpointOverride: cacheState.endpointOverride,
      });
    },
    [
      cacheState.selectedConnectorId,
      cacheState.timeRange,
      cacheState.customFrom,
      cacheState.customTo,
      cacheState.endpointOverride,
      undockModal,
    ]
  );

  const handleMinimizeUserModal = () => {
    const label = userDetail?.user.displayName || cacheState.selectedUserKey || 'User';
    setIsUserModalOpen(false);
    dockModal({
      id: 'voip-imagicle-user-inspector',
      labelEn: `VoIP User: ${label}`,
      labelFa: `گزارش کاربر VoIP: ${label}`,
      category: 'tools',
      ownerTab: 'voip-imagicle',
      onRestore: () => setIsUserModalOpen(true),
      onClose: () => setIsUserModalOpen(false),
    });
  };

  const handleCloseUserModal = () => {
    setIsUserModalOpen(false);
    undockModal('voip-imagicle-user-inspector');
  };

  // Clear duration drill-down docked tab when open
  useEffect(() => {
    if (isDurationModalOpen) {
      undockModal('voip-imagicle-duration-drilldown');
    }
  }, [isDurationModalOpen, undockModal]);

  const loadDurationBucketDetail = useCallback(
    async (bucketKey: ImagicleDurationBucketKey) => {
      if (!snapshot) return;
      setDurationModalError(null);
      const canComputeOnClient =
        !snapshot.isSummaryOnly && snapshot.recentCalls.length >= snapshot.summary.totalCalls;
      if (canComputeOnClient) {
        const computed = computeDurationBucketDetailClient(snapshot, bucketKey, {
          department: selectedDepartment,
          direction: directionFilter,
          status: statusFilter,
          q: searchQuery,
        });
        setDurationModalDetail(computed);
        setIsDurationModalLoading(false);
        return;
      }

      if (!cacheState.selectedConnectorId) return;
      setIsDurationModalLoading(true);
      try {
        const res = await fetchImagicleDurationBucketUsers({
          connectorId: cacheState.selectedConnectorId,
          bucketKey,
          range: cacheState.timeRange,
          from: cacheState.customFrom,
          to: cacheState.customTo,
          endpointOverride: cacheState.endpointOverride,
          department: selectedDepartment,
          direction: directionFilter,
          status: statusFilter,
          q: debouncedSearchQuery,
        });
        setDurationModalDetail(res.detail);
      } catch (err: any) {
        setDurationModalError(
          isEn
            ? String(err?.message || 'Failed to load duration bucket personnel list.')
            : String(err?.errorFa || err?.message || 'خطا در دریافت فهرست نفرات این بازه.')
        );
      } finally {
        setIsDurationModalLoading(false);
      }
    },
    [
      snapshot,
      selectedDepartment,
      directionFilter,
      statusFilter,
      searchQuery,
      debouncedSearchQuery,
      cacheState.selectedConnectorId,
      cacheState.timeRange,
      cacheState.customFrom,
      cacheState.customTo,
      cacheState.endpointOverride,
      isEn,
    ]
  );

  const openDurationBucketModal = useCallback(
    (bucketKey: ImagicleDurationBucketKey) => {
      setHoveredChartTip(null);
      setSelectedDurationBucket(bucketKey);
      setIsDurationModalOpen(true);
      undockModal('voip-imagicle-duration-drilldown');
      void loadDurationBucketDetail(bucketKey);
    },
    [loadDurationBucketDetail, undockModal]
  );

  const handleMinimizeDurationModal = () => {
    const bucketLabel = selectedDurationBucket
      ? getDurationBucketShortLabel(selectedDurationBucket, isEn)
      : '';
    setIsDurationModalOpen(false);
    dockModal({
      id: 'voip-imagicle-duration-drilldown',
      labelEn: `Duration Users: ${bucketLabel}`,
      labelFa: `نفرات بازه مکالمه: ${bucketLabel}`,
      category: 'tools',
      ownerTab: 'voip-imagicle',
      onRestore: () => setIsDurationModalOpen(true),
      onClose: () => setIsDurationModalOpen(false),
    });
  };

  const handleCloseDurationModal = () => {
    setIsDurationModalOpen(false);
    undockModal('voip-imagicle-duration-drilldown');
  };

  // Clear hour drill-down docked tab when open
  useEffect(() => {
    if (isHourModalOpen) {
      undockModal('voip-imagicle-hour-drilldown');
    }
  }, [isHourModalOpen, undockModal]);

  const loadHourBucketDetail = useCallback(
    async (hour: number) => {
      if (!snapshot) return;
      setHourModalError(null);
      const canComputeOnClient =
        !snapshot.isSummaryOnly && snapshot.recentCalls.length >= snapshot.summary.totalCalls;
      if (canComputeOnClient) {
        const computed = computeHourBucketDetailClient(snapshot, hour, {
          department: selectedDepartment,
          direction: directionFilter,
          status: statusFilter,
          q: searchQuery,
        });
        setHourModalDetail(computed);
        setIsHourModalLoading(false);
        return;
      }

      if (!cacheState.selectedConnectorId) return;
      setIsHourModalLoading(true);
      try {
        const res = await fetchImagicleHourBucketCalls({
          connectorId: cacheState.selectedConnectorId,
          hour,
          range: cacheState.timeRange,
          from: cacheState.customFrom,
          to: cacheState.customTo,
          endpointOverride: cacheState.endpointOverride,
          department: selectedDepartment,
          direction: directionFilter,
          status: statusFilter,
          q: debouncedSearchQuery,
        });
        setHourModalDetail(res.detail);
      } catch (err: any) {
        setHourModalError(
          isEn
            ? String(err?.message || 'Failed to load hourly call log report.')
            : String(err?.errorFa || err?.message || 'خطا در دریافت گزارش تماس‌های این بازه ساعتی.')
        );
      } finally {
        setIsHourModalLoading(false);
      }
    },
    [
      snapshot,
      selectedDepartment,
      directionFilter,
      statusFilter,
      searchQuery,
      debouncedSearchQuery,
      cacheState.selectedConnectorId,
      cacheState.timeRange,
      cacheState.customFrom,
      cacheState.customTo,
      cacheState.endpointOverride,
      isEn,
    ]
  );

  const openHourBucketModal = useCallback(
    (hour: number) => {
      const hr = Math.max(0, Math.min(23, Math.floor(Number(hour || 0))));
      setHoveredChartTip(null);
      setSelectedHourBucket(hr);
      setIsHourModalOpen(true);
      undockModal('voip-imagicle-hour-drilldown');
      void loadHourBucketDetail(hr);
    },
    [loadHourBucketDetail, undockModal]
  );

  const handleMinimizeHourModal = () => {
    const hourLabel =
      selectedHourBucket !== null ? formatHourWindowLabel(selectedHourBucket) : '';
    setIsHourModalOpen(false);
    dockModal({
      id: 'voip-imagicle-hour-drilldown',
      labelEn: `Hourly Calls: ${hourLabel}`,
      labelFa: `گزارش تماس ساعت: ${hourLabel}`,
      category: 'tools',
      ownerTab: 'voip-imagicle',
      onRestore: () => setIsHourModalOpen(true),
      onClose: () => setIsHourModalOpen(false),
    });
  };

  const handleCloseHourModal = () => {
    setIsHourModalOpen(false);
    undockModal('voip-imagicle-hour-drilldown');
  };

  useEffect(() => {
    if (isExternalModalOpen) {
      undockModal('voip-imagicle-external-drilldown');
    }
  }, [isExternalModalOpen, undockModal]);

  const loadExternalNumberDetail = useCallback(
    async (externalNumber: string) => {
      if (!snapshot) return;
      setExternalModalError(null);
      const canComputeOnClient =
        !snapshot.isSummaryOnly && snapshot.recentCalls.length >= snapshot.summary.totalCalls;
      if (canComputeOnClient) {
        const computed = computeExternalNumberDetailClient(snapshot, externalNumber, {
          department: selectedDepartment,
          direction: directionFilter,
          status: statusFilter,
          q: searchQuery,
        });
        setExternalModalDetail(computed);
        setIsExternalModalLoading(false);
        return;
      }

      if (!cacheState.selectedConnectorId) return;
      setIsExternalModalLoading(true);
      try {
        const res = await fetchImagicleExternalNumberCalls({
          connectorId: cacheState.selectedConnectorId,
          externalNumber,
          range: cacheState.timeRange,
          from: cacheState.customFrom,
          to: cacheState.customTo,
          endpointOverride: cacheState.endpointOverride,
          department: selectedDepartment,
          direction: directionFilter,
          status: statusFilter,
          q: debouncedSearchQuery,
        });
        setExternalModalDetail(res.detail);
      } catch (err: any) {
        setExternalModalError(
          isEn
            ? String(err?.message || 'Failed to load external number call details.')
            : String(err?.errorFa || err?.message || 'خطا در دریافت جزئیات تماس‌های این شماره خارجی.')
        );
      } finally {
        setIsExternalModalLoading(false);
      }
    },
    [
      snapshot,
      selectedDepartment,
      directionFilter,
      statusFilter,
      searchQuery,
      debouncedSearchQuery,
      cacheState.selectedConnectorId,
      cacheState.timeRange,
      cacheState.customFrom,
      cacheState.customTo,
      cacheState.endpointOverride,
      isEn,
    ]
  );

  const openExternalNumberModal = useCallback(
    (externalNumber: string) => {
      const clean = String(externalNumber || '').trim();
      if (!clean) return;
      setSelectedExternalNumber(clean);
      setIsExternalModalOpen(true);
      undockModal('voip-imagicle-external-drilldown');
      void loadExternalNumberDetail(clean);
    },
    [loadExternalNumberDetail, undockModal]
  );

  const handleMinimizeExternalModal = () => {
    const label = selectedExternalNumber || '';
    setIsExternalModalOpen(false);
    dockModal({
      id: 'voip-imagicle-external-drilldown',
      labelEn: `External Number: ${label}`,
      labelFa: `تماس‌های شماره خارجی: ${label}`,
      category: 'tools',
      ownerTab: 'voip-imagicle',
      onRestore: () => setIsExternalModalOpen(true),
      onClose: () => setIsExternalModalOpen(false),
    });
  };

  const handleCloseExternalModal = () => {
    setIsExternalModalOpen(false);
    undockModal('voip-imagicle-external-drilldown');
  };

  // Sync PostgreSQL storage status from active snapshot or status endpoint
  useEffect(() => {
    if (snapshot?.syncStatus) {
      setSyncStatus(snapshot.syncStatus);
      setSyncSettingsDraft({
        autoSyncEnabled: snapshot.syncStatus.autoSyncEnabled,
        syncIntervalMinutes: snapshot.syncStatus.syncIntervalMinutes || 15,
        initialBackfillDays: snapshot.syncStatus.initialBackfillDays || 90,
        cdrTimezoneMode: snapshot.syncStatus.cdrTimezoneMode || 'auto',
      });
    }
  }, [snapshot?.syncStatus]);

  useEffect(() => {
    if (!cacheState.selectedConnectorId) {
      setSyncStatus(null);
      return;
    }
    let cancelled = false;
    void fetchImagicleSyncStatus(cacheState.selectedConnectorId)
      .then((res) => {
        if (cancelled || !res.syncStatus) return;
        setSyncStatus(res.syncStatus);
        setSyncSettingsDraft({
          autoSyncEnabled: res.syncStatus.autoSyncEnabled,
          syncIntervalMinutes: res.syncStatus.syncIntervalMinutes || 15,
          initialBackfillDays: res.syncStatus.initialBackfillDays || 90,
          cdrTimezoneMode: res.syncStatus.cdrTimezoneMode || 'auto',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cacheState.selectedConnectorId]);

  const handleTriggerBackendSync = async (mode: 'incremental' | 'full') => {
    if (!cacheState.selectedConnectorId || syncActionBusy) return;
    setSyncActionBusy(mode);
    setSyncFeedback(null);
    try {
      const res = await triggerImagicleSync({
        connectorId: cacheState.selectedConnectorId,
        mode,
        range: cacheState.timeRange,
        from: cacheState.timeRange === 'custom' ? cacheState.customFrom : undefined,
        to: cacheState.timeRange === 'custom' ? cacheState.customTo : undefined,
        endpointOverride: cacheState.endpointOverride || undefined,
      });
      if (res.syncStatus) {
        setSyncStatus(res.syncStatus);
      }
      const syncedCount = res.result?.insertedOrUpdatedCount ?? 0;
      const totalCount = res.result?.totalStoredCalls ?? res.syncStatus?.totalStoredCalls ?? 0;
      setSyncFeedback({
        ok: true,
        text: isEn
          ? `${mode === 'full' ? 'Full historical sync' : 'Incremental sync'} completed via Direct Backend SOAP (${syncedCount} records updated · ${totalCount.toLocaleString()} stored in database).`
          : `${mode === 'full' ? 'همگام‌سازی کامل تاریخی' : 'همگام‌سازی افزایشی جدید'} از طریق SOAP مستقیم بک‌اند انجام شد (${syncedCount.toLocaleString('fa-IR')} رکورد بروزرسانی · مجموع ${totalCount.toLocaleString('fa-IR')} رکورد در دیتابیس).`,
      });
      // Re-read fresh snapshot straight from PostgreSQL without re-querying Imagicle SOAP
      await fetchImagicleOverviewBucket({
        connectorId: cacheState.selectedConnectorId,
        range: cacheState.timeRange,
        from: cacheState.customFrom,
        to: cacheState.customTo,
        endpointOverride: cacheState.endpointOverride,
        forceRefresh: false,
      });
      if (cacheState.selectedUserKey && isUserModalOpen) {
        await fetchImagicleUserBucket({
          connectorId: cacheState.selectedConnectorId,
          userKey: cacheState.selectedUserKey,
          range: cacheState.timeRange,
          from: cacheState.customFrom,
          to: cacheState.customTo,
          endpointOverride: cacheState.endpointOverride,
          forceRefresh: true,
        });
      }
    } catch (err: any) {
      const msg = isEn
        ? String(err?.message || 'Imagicle backend SOAP sync failed.')
        : String(err?.errorFa || err?.message || 'همگام‌سازی مستقیم SOAP با سرور ایمجیکل ناموفق بود.');
      setSyncFeedback({ ok: false, text: msg });
    } finally {
      setSyncActionBusy(null);
    }
  };

  const handleSaveSyncSettings = async () => {
    if (!cacheState.selectedConnectorId || savingSyncSettings) return;
    setSavingSyncSettings(true);
    setSyncFeedback(null);
    const prevTzMode = syncStatus?.cdrTimezoneMode || 'auto';
    const tzModeChanged = syncSettingsDraft.cdrTimezoneMode !== prevTzMode;
    try {
      const res = await updateImagicleSyncSettings({
        connectorId: cacheState.selectedConnectorId,
        autoSyncEnabled: syncSettingsDraft.autoSyncEnabled,
        syncIntervalMinutes: syncSettingsDraft.syncIntervalMinutes,
        initialBackfillDays: syncSettingsDraft.initialBackfillDays,
        cdrTimezoneMode: syncSettingsDraft.cdrTimezoneMode,
      });
      if (res.syncStatus) {
        setSyncStatus(res.syncStatus);
      }
      setShowSyncSettingsBar(false);
      if (tzModeChanged) {
        setSyncFeedback({
          ok: true,
          text: isEn
            ? 'Source CDR timezone mode updated. Re-synchronizing historical records with the new timezone setting...'
            : 'حالت منطقه زمانی مبدا تغییر یافت. در حال همگام‌سازی کامل مجدد تماس‌ها برای اعمال ساعت دقیق...',
        });
        await handleTriggerBackendSync('full');
      } else {
        setSyncFeedback({
          ok: true,
          text: isEn
            ? 'Imagicle PostgreSQL background sync schedule saved.'
            : 'تنظیمات همگام‌سازی خودکار دیتابیس ایمجیکل با موفقیت ذخیره شد.',
        });
      }
    } catch (err: any) {
      setSyncFeedback({
        ok: false,
        text: isEn
          ? String(err?.message || 'Failed to save sync settings.')
          : String(err?.errorFa || err?.message || 'خطا در ذخیره تنظیمات همگام‌سازی.'),
      });
    } finally {
      setSavingSyncSettings(false);
    }
  };

  const handleRefresh = () => {
    if (!cacheState.selectedConnectorId) {
      void ensureImagicleConnectors(true);
      return;
    }
    void fetchImagicleOverviewBucket({
      connectorId: cacheState.selectedConnectorId,
      range: cacheState.timeRange,
      from: cacheState.customFrom,
      to: cacheState.customTo,
      endpointOverride: cacheState.endpointOverride,
      forceRefresh: true,
      syncMode: 'incremental',
    }).then(() => {
      if (hasTopFilters && !canFilterFullyOnClient) {
        void fetchImagicleOverviewBucket({
          connectorId: cacheState.selectedConnectorId,
          range: cacheState.timeRange,
          from: cacheState.customFrom,
          to: cacheState.customTo,
          endpointOverride: cacheState.endpointOverride,
          department: selectedDepartment,
          direction: directionFilter,
          status: statusFilter,
          q: debouncedSearchQuery,
        });
      }
    });
    if (cacheState.selectedUserKey && isUserModalOpen) {
      void fetchImagicleUserBucket({
        connectorId: cacheState.selectedConnectorId,
        userKey: cacheState.selectedUserKey,
        range: cacheState.timeRange,
        from: cacheState.customFrom,
        to: cacheState.customTo,
        endpointOverride: cacheState.endpointOverride,
        forceRefresh: true,
      });
    }
  };

  // Filtered datasets (snapshot already incorporates selectedDepartment, directionFilter, statusFilter, qLower)
  const deptSearchLower = departmentTableSearch.trim().toLowerCase();
  const usersSearchLower = usersTableSearch.trim().toLowerCase();
  const callsSearchLower = recentCallsSearch.trim().toLowerCase();

  const filteredDepartments = useMemo(() => {
    if (!snapshot) return [];
    const matchesDeptTerm = (d: ImagicleDepartmentSummary, term: string) =>
      d.department.toLowerCase().includes(term) ||
      (d.topUserName || '').toLowerCase().includes(term);

    const list = snapshot.departmentStats.filter((d) => {
      if (deptSearchLower && !matchesDeptTerm(d, deptSearchLower)) return false;
      return true;
    });
    const { key, asc } = deptTableSort;
    return [...list].sort((a, b) => {
      let diff = 0;
      if (key === 'department') {
        diff = (a.department || '').localeCompare(b.department || '', undefined, { sensitivity: 'base' });
      } else if (key === 'topUserName') {
        diff = (a.topUserName || '').localeCompare(b.topUserName || '', undefined, { sensitivity: 'base' });
      } else {
        diff = Number((a as any)[key] || 0) - Number((b as any)[key] || 0);
      }
      if (diff !== 0) return asc ? diff : -diff;
      return b.totalCalls - a.totalCalls || a.department.localeCompare(b.department);
    });
  }, [snapshot, deptSearchLower, deptTableSort]);

  const filteredUsers = useMemo(() => {
    if (!snapshot) return [];
    const list = snapshot.users.filter((u) => {
      if (usersSearchLower && !matchesImagicleUserSearch(u, usersSearchLower)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      let diff = 0;
      if (directorySortKey === 'displayName') {
        diff = (a.displayName || '').localeCompare(b.displayName || '', undefined, { numeric: true, sensitivity: 'base' });
      } else if (directorySortKey === 'primaryExtension') {
        diff = (a.primaryExtension || '').localeCompare(b.primaryExtension || '', undefined, { numeric: true, sensitivity: 'base' });
      } else if (directorySortKey === 'department') {
        diff = (a.department || '').localeCompare(b.department || '', undefined, { sensitivity: 'base' });
      } else {
        const av = Number((a as any)[directorySortKey] || 0);
        const bv = Number((b as any)[directorySortKey] || 0);
        diff = av - bv;
      }
      if (diff !== 0) return directorySortAsc ? diff : -diff;
      return b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName);
    });
  }, [snapshot, usersSearchLower, directorySortKey, directorySortAsc]);

  const recentCallQuickFilterCounts = useMemo(() => {
    if (!snapshot) {
      return {
        all: 0,
        inbound: 0,
        outbound: 0,
        internal: 0,
        missedInbound: 0,
        missedOutbound: 0,
        missedInternal: 0,
        answered: 0,
      };
    }
    let inbound = 0;
    let outbound = 0;
    let internal = 0;
    let missedInbound = 0;
    let missedOutbound = 0;
    let missedInternal = 0;
    let answered = 0;
    for (const c of snapshot.recentCalls) {
      if (c.direction === 'inbound') inbound += 1;
      else if (c.direction === 'outbound') outbound += 1;
      else if (c.direction === 'internal') internal += 1;
      if (c.status === 'answered') {
        answered += 1;
      } else {
        if (c.direction === 'inbound') missedInbound += 1;
        else if (c.direction === 'outbound') missedOutbound += 1;
        else if (c.direction === 'internal') missedInternal += 1;
      }
    }
    return {
      all: snapshot.recentCalls.length,
      inbound,
      outbound,
      internal,
      missedInbound,
      missedOutbound,
      missedInternal,
      answered,
    };
  }, [snapshot]);

  const filteredCalls = useMemo(() => {
    if (!snapshot) return [];
    const matchesCallTerm = (c: ImagicleCallRecord, term: string) => {
      const dirLabel =
        c.direction === 'internal'
          ? 'internal داخلی سازمان'
          : c.direction === 'outbound'
          ? 'outbound external out خروجی بیرون سازمان'
          : c.scope === 'external'
          ? 'inbound external in ورودی بیرون سازمان'
          : 'inbound ورودی';
      const statusLabel = c.status === 'answered' ? 'answered پاسخ داده شده' : 'missed unanswered بی پاسخ بی‌پاسخ';
      return (
        c.callerNumber.toLowerCase().includes(term) ||
        c.callerName.toLowerCase().includes(term) ||
        c.calleeNumber.toLowerCase().includes(term) ||
        c.calleeName.toLowerCase().includes(term) ||
        c.ownerDisplayName.toLowerCase().includes(term) ||
        c.ownerDepartment.toLowerCase().includes(term) ||
        c.callerDepartment.toLowerCase().includes(term) ||
        c.calleeDepartment.toLowerCase().includes(term) ||
        c.trunk.toLowerCase().includes(term) ||
        dirLabel.includes(term) ||
        statusLabel.includes(term)
      );
    };

    const matchesQuickFilter = (c: ImagicleCallRecord) => {
      if (recentCallsQuickFilter === 'all') return true;
      if (recentCallsQuickFilter === 'inbound') return c.direction === 'inbound';
      if (recentCallsQuickFilter === 'outbound') return c.direction === 'outbound';
      if (recentCallsQuickFilter === 'internal') return c.direction === 'internal';
      if (recentCallsQuickFilter === 'missed_inbound') {
        return c.direction === 'inbound' && c.status !== 'answered';
      }
      if (recentCallsQuickFilter === 'missed_outbound') {
        return c.direction === 'outbound' && c.status !== 'answered';
      }
      if (recentCallsQuickFilter === 'missed_internal') {
        return c.direction === 'internal' && c.status !== 'answered';
      }
      if (recentCallsQuickFilter === 'answered') return c.status === 'answered';
      return true;
    };

    const list = snapshot.recentCalls.filter((c) => {
      if (!matchesQuickFilter(c)) return false;
      if (callsSearchLower && !matchesCallTerm(c, callsSearchLower)) return false;
      return true;
    });
    const { key, asc } = recentCallsSort;
    return list.sort((a, b) => {
      let diff = 0;
      if (key === 'startedAtMs') {
        diff = (a.startedAtMs || 0) - (b.startedAtMs || 0);
      } else if (key === 'durationSec') {
        diff = (a.durationSec || 0) - (b.durationSec || 0);
      } else if (key === 'direction') {
        diff = `${a.direction}:${a.scope}`.localeCompare(`${b.direction}:${b.scope}`);
      } else if (key === 'caller') {
        diff = (a.callerName || a.callerNumber || '').localeCompare(
          b.callerName || b.callerNumber || '',
          undefined,
          { numeric: true, sensitivity: 'base' }
        );
      } else if (key === 'callee') {
        diff = (a.calleeName || a.calleeNumber || '').localeCompare(
          b.calleeName || b.calleeNumber || '',
          undefined,
          { numeric: true, sensitivity: 'base' }
        );
      } else if (key === 'ownerDepartment') {
        diff = (a.ownerDepartment || '').localeCompare(b.ownerDepartment || '', undefined, { sensitivity: 'base' });
      } else if (key === 'status') {
        diff = (a.status || '').localeCompare(b.status || '');
      }
      if (diff !== 0) return asc ? diff : -diff;
      return (b.startedAtMs || 0) - (a.startedAtMs || 0);
    });
  }, [snapshot, callsSearchLower, recentCallsQuickFilter, recentCallsSort]);

  const sortedTopExternalNumbers = useMemo(() => {
    if (!snapshot) return [];
    const { key, asc } = externalNumbersSort;
    return [...snapshot.topExternalNumbers].sort((a, b) => {
      let diff = 0;
      if (key === 'number') {
        diff = (a.number || '').localeCompare(b.number || '', undefined, { numeric: true, sensitivity: 'base' });
      } else {
        diff = Number((a as any)[key] || 0) - Number((b as any)[key] || 0);
      }
      if (diff !== 0) return asc ? diff : -diff;
      return b.totalCalls - a.totalCalls || b.totalDurationSec - a.totalDurationSec;
    });
  }, [snapshot, externalNumbersSort]);

  const activeLeaderboardRows = useMemo(() => {
    if (!snapshot) return [];
    const maxRows = selectedDepartment || hasTopFilters ? 100 : 15;
    let base: ImagicleUserSummary[];
    if (leaderboardTab === 'callees') {
      base = [...snapshot.users]
        .filter((u) => u.inboundCalls > 0)
        .sort((a, b) => b.inboundCalls - a.inboundCalls || b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName));
    } else if (leaderboardTab === 'internal') {
      base = [...snapshot.users]
        .filter((u) => u.internalOutboundCalls > 0)
        .sort((a, b) => b.internalOutboundCalls - a.internalOutboundCalls || b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName));
    } else if (leaderboardTab === 'external') {
      base = [...snapshot.users]
        .filter((u) => u.externalOutboundCalls > 0)
        .sort((a, b) => b.externalOutboundCalls - a.externalOutboundCalls || b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName));
    } else {
      base = [...snapshot.users]
        .filter((u) => u.inboundCalls >= minMissedDenominator && u.missedInboundCalls > 0)
        .sort(
          (a, b) =>
            b.missedRatePct - a.missedRatePct ||
            b.missedInboundCalls - a.missedInboundCalls ||
            b.totalCalls - a.totalCalls
        );
    }
    if (userLeaderboardSort) {
      const { key, asc } = userLeaderboardSort;
      base.sort((a, b) => {
        let diff = 0;
        if (key === 'displayName') {
          diff = (a.displayName || '').localeCompare(b.displayName || '', undefined, { numeric: true, sensitivity: 'base' });
        } else if (key === 'department') {
          diff = (a.department || '').localeCompare(b.department || '', undefined, { sensitivity: 'base' });
        } else if (key === 'missedInboundCalls') {
          diff =
            leaderboardTab === 'missed'
              ? a.missedRatePct - b.missedRatePct || a.missedInboundCalls - b.missedInboundCalls
              : a.missedInboundCalls - b.missedInboundCalls || a.missedRatePct - b.missedRatePct;
        } else {
          diff = Number((a as any)[key] || 0) - Number((b as any)[key] || 0);
        }
        if (diff !== 0) return asc ? diff : -diff;
        return b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName);
      });
    }
    return base.slice(0, maxRows);
  }, [snapshot, leaderboardTab, selectedDepartment, hasTopFilters, minMissedDenominator, userLeaderboardSort]);

  // Enrich every department with exact inbound missed-call rate (calls made TO the department)
  const enrichedDepartmentStats = useMemo(() => {
    if (!snapshot) return [];
    const userDeptAgg = new Map<string, { inboundCalls: number; missedInboundCalls: number }>();
    for (const u of snapshot.users || []) {
      const deptKey = (u.department || '').trim() || 'Unassigned';
      const prev = userDeptAgg.get(deptKey) || { inboundCalls: 0, missedInboundCalls: 0 };
      prev.inboundCalls += u.inboundCalls || 0;
      prev.missedInboundCalls += u.missedInboundCalls || 0;
      userDeptAgg.set(deptKey, prev);
    }

    return snapshot.departmentStats.map((d) => {
      const hasServerInbound =
        typeof d.inboundCalls === 'number' && typeof d.missedInboundCalls === 'number';
      const fallback = userDeptAgg.get(d.department) || {
        inboundCalls: d.externalInboundCalls || 0,
        missedInboundCalls: d.missedCalls || 0,
      };
      const inboundCalls = hasServerInbound ? d.inboundCalls! : fallback.inboundCalls;
      const missedInboundCalls = hasServerInbound
        ? d.missedInboundCalls!
        : fallback.missedInboundCalls;
      const inboundMissedRatePct =
        typeof d.inboundMissedRatePct === 'number' && hasServerInbound
          ? d.inboundMissedRatePct
          : inboundCalls > 0
            ? Math.round((missedInboundCalls / inboundCalls) * 1000) / 10
            : 0;
      return {
        ...d,
        inboundCalls,
        missedInboundCalls,
        inboundMissedRatePct,
      };
    });
  }, [snapshot]);

  const topInboundMissedDepartment = useMemo(() => {
    const qualified = enrichedDepartmentStats.filter(
      (d) => d.inboundCalls >= minDeptMissedDenominator && d.missedInboundCalls > 0
    );
    const pool =
      qualified.length > 0
        ? qualified
        : enrichedDepartmentStats.filter((d) => d.inboundCalls > 0 && d.missedInboundCalls > 0);
    if (pool.length === 0) return null;
    return [...pool].sort(
      (a, b) =>
        b.inboundMissedRatePct - a.inboundMissedRatePct ||
        b.missedInboundCalls - a.missedInboundCalls ||
        b.inboundCalls - a.inboundCalls
    )[0];
  }, [enrichedDepartmentStats, minDeptMissedDenominator]);

  const activeDepartmentLeaderboardRows = useMemo(() => {
    if (!snapshot) return [];
    let base = [...enrichedDepartmentStats];
    if (deptLeaderboardTab === 'inboundMissed') {
      base = base
        .filter((d) => d.inboundCalls >= minDeptMissedDenominator && d.missedInboundCalls > 0)
        .sort(
          (a, b) =>
            b.inboundMissedRatePct - a.inboundMissedRatePct ||
            b.missedInboundCalls - a.missedInboundCalls ||
            b.inboundCalls - a.inboundCalls
        );
    } else if (deptLeaderboardTab === 'missed') {
      base = base
        .filter((d) => d.totalCalls >= minDeptMissedDenominator && d.missedCalls > 0)
        .sort(
          (a, b) =>
            b.missedRatePct - a.missedRatePct ||
            b.missedCalls - a.missedCalls ||
            b.totalCalls - a.totalCalls
        );
    } else if (deptLeaderboardTab === 'inbound') {
      base.sort(
        (a, b) =>
          b.externalInboundCalls - a.externalInboundCalls ||
          b.totalCalls - a.totalCalls ||
          a.department.localeCompare(b.department)
      );
    } else if (deptLeaderboardTab === 'internal') {
      base.sort(
        (a, b) =>
          b.internalCalls - a.internalCalls ||
          b.totalCalls - a.totalCalls ||
          a.department.localeCompare(b.department)
      );
    } else if (deptLeaderboardTab === 'external') {
      base.sort(
        (a, b) =>
          b.externalOutboundCalls - a.externalOutboundCalls ||
          b.totalCalls - a.totalCalls ||
          a.department.localeCompare(b.department)
      );
    } else if (deptLeaderboardTab === 'duration') {
      base.sort(
        (a, b) =>
          b.totalDurationSec - a.totalDurationSec ||
          b.totalCalls - a.totalCalls ||
          a.department.localeCompare(b.department)
      );
    } else {
      base.sort(
        (a, b) =>
          b.totalCalls - a.totalCalls ||
          b.answeredCalls - a.answeredCalls ||
          a.department.localeCompare(b.department)
      );
    }
    if (deptLeaderboardSort) {
      const { key, asc } = deptLeaderboardSort;
      base.sort((a, b) => {
        let diff = 0;
        if (key === 'department') {
          diff = (a.department || '').localeCompare(b.department || '', undefined, { sensitivity: 'base' });
        } else if (key === 'topUserName') {
          diff = (a.topUserName || '').localeCompare(b.topUserName || '', undefined, { sensitivity: 'base' });
        } else if (key === 'inboundMissedRatePct') {
          diff =
            a.inboundMissedRatePct - b.inboundMissedRatePct ||
            a.missedInboundCalls - b.missedInboundCalls;
        } else if (key === 'missedCalls') {
          diff =
            deptLeaderboardTab === 'missed'
              ? a.missedRatePct - b.missedRatePct || a.missedCalls - b.missedCalls
              : a.missedCalls - b.missedCalls || a.missedRatePct - b.missedRatePct;
        } else {
          diff = Number((a as any)[key] || 0) - Number((b as any)[key] || 0);
        }
        if (diff !== 0) return asc ? diff : -diff;
        return b.totalCalls - a.totalCalls || a.department.localeCompare(b.department);
      });
    }
    return base.slice(0, 20);
  }, [snapshot, enrichedDepartmentStats, deptLeaderboardTab, minDeptMissedDenominator, deptLeaderboardSort]);

  const rankedWeeks = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.weeklyTrend]
      .sort((a, b) => a.rank - b.rank || b.totalCalls - a.totalCalls)
      .slice(0, 12);
  }, [snapshot]);

  const weeklyChartPoints = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.weeklyTrend.map((w) => ({
      key: w.weekKey,
      label: w.weekKey,
      subLabel: `${w.startDate} .. ${w.endDate}`,
      totalCalls: w.totalCalls,
      answeredCalls: w.answeredCalls,
      missedCalls: w.missedCalls,
      internalCalls: w.internalCalls,
      externalCalls: w.externalCalls,
      totalDurationSec: w.totalDurationSec,
      isPeak: w.isPeakWeek,
      rank: w.rank,
    }));
  }, [snapshot]);

  const dailyChartPoints = useMemo(() => {
    if (!snapshot) return [];
    const maxDaily = Math.max(0, ...snapshot.dailyTrend.map((d) => d.totalCalls));
    return snapshot.dailyTrend.map((d) => ({
      key: d.date,
      label: d.date.slice(5),
      subLabel: d.date,
      totalCalls: d.totalCalls,
      answeredCalls: d.answeredCalls,
      missedCalls: d.missedCalls,
      internalCalls: d.internalCalls,
      externalCalls: d.externalCalls,
      totalDurationSec: d.totalDurationSec,
      isPeak: maxDaily > 0 && d.totalCalls === maxDaily,
    }));
  }, [snapshot]);

  // Compute 24h distribution & Peak Call Hour strictly in the panel server's timezone
  // respecting all active filters (falling back to server aggregate when totalCalls > recentCalls cap).
  const effectiveHourlyView = useMemo(() => {
    if (!snapshot) {
      return {
        buckets: [] as ImagicleOverviewSnapshot['hourlyDistribution'],
        peakHour: null as { hour: number; label: string; rangeLabel: string; totalCalls: number } | null,
      };
    }

    const fmtHourRange = (h: number) => {
      const start = `${String(h).padStart(2, '0')}:00`;
      const end = `${String((h + 1) % 24).padStart(2, '0')}:00`;
      return `${start} – ${end}`;
    };

    const sourceCalls = snapshot.recentCalls;
    const useLocalBuckets =
      !snapshot.isSummaryOnly &&
      sourceCalls.length > 0 &&
      (sourceCalls.length >= snapshot.summary.totalCalls || !snapshot.summary.peakHour);

    if (useLocalBuckets) {
      const buckets = Array.from({ length: 24 }, (_, hour) => ({
        hour,
        label: `${String(hour).padStart(2, '0')}:00`,
        totalCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        internalCalls: 0,
        externalCalls: 0,
      }));
      for (const c of sourceCalls) {
        const ms = c.startedAtMs || Date.parse(c.startedAt);
        const zp = getZonedDateParts(ms, snapshot.serverTimeZone, snapshot.serverUtcOffsetMinutes);
        const hr = zp?.hour ?? new Date(ms).getHours();
        if (!Number.isFinite(hr) || hr < 0 || hr > 23) continue;
        const b = buckets[hr];
        b.totalCalls += 1;
        if (c.status === 'answered') b.answeredCalls += 1;
        else b.missedCalls += 1;
        if (c.scope === 'internal') b.internalCalls += 1;
        else b.externalCalls += 1;
      }
      const best = [...buckets].sort((a, b) => b.totalCalls - a.totalCalls)[0];
      if (best && best.totalCalls > 0) {
        return {
          buckets,
          peakHour: {
            hour: best.hour,
            label: best.label,
            rangeLabel: fmtHourRange(best.hour),
            totalCalls: best.totalCalls,
          },
        };
      }
    }

    const srvBuckets = snapshot.hourlyDistribution || [];
    const srvBest =
      snapshot.summary.peakHour && snapshot.summary.peakHour.totalCalls > 0
        ? snapshot.summary.peakHour
        : [...srvBuckets].sort((a, b) => b.totalCalls - a.totalCalls)[0] || null;
    return {
      buckets: srvBuckets,
      peakHour:
        srvBest && srvBest.totalCalls > 0
          ? {
              hour: srvBest.hour,
              label: srvBest.label,
              rangeLabel: fmtHourRange(srvBest.hour),
              totalCalls: srvBest.totalCalls,
            }
          : null,
    };
  }, [snapshot]);

  const userDetailIdsSet = useMemo(() => {
    if (!userDetail) return new Set<string>();
    return new Set(
      [
        userDetail.user.key,
        userDetail.user.username,
        userDetail.user.primaryExtension,
        ...(userDetail.user.extensions || []),
        userDetail.user.displayName,
      ]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase())
    );
  }, [userDetail]);

  const classifyUserDetailCall = useCallback(
    (c: ImagicleCallRecord) => {
      const isFromUser =
        userDetailIdsSet.has((c.callerNumber || '').trim().toLowerCase()) ||
        userDetailIdsSet.has((c.callerName || '').trim().toLowerCase());
      const isToUser =
        userDetailIdsSet.has((c.calleeNumber || '').trim().toLowerCase()) ||
        userDetailIdsSet.has((c.calleeName || '').trim().toLowerCase());
      const isIncomingToUser =
        (isToUser && !isFromUser) || (!isFromUser && c.direction === 'inbound');
      const isOutgoingFromUser =
        (isFromUser && !isToUser) || (!isToUser && c.direction === 'outbound');
      return { isIncomingToUser, isOutgoingFromUser, isFromUser, isToUser };
    },
    [userDetailIdsSet]
  );

  const userCallOutcomeCounts = useMemo(() => {
    if (!userDetail) {
      return {
        all: 0,
        inbound: 0,
        outbound: 0,
        unansweredByUser: 0,
        unansweredByCallee: 0,
        answered: 0,
      };
    }
    let inbound = 0;
    let outbound = 0;
    let unansweredByUser = 0;
    let unansweredByCallee = 0;
    let answered = 0;
    for (const c of userDetail.calls) {
      const { isIncomingToUser, isOutgoingFromUser } = classifyUserDetailCall(c);
      if (isIncomingToUser) inbound += 1;
      if (isOutgoingFromUser || !isIncomingToUser) outbound += 1;
      if (c.status === 'answered') {
        answered += 1;
      } else {
        if (isIncomingToUser) unansweredByUser += 1;
        if (isOutgoingFromUser || !isIncomingToUser) unansweredByCallee += 1;
      }
    }
    return {
      all: userDetail.calls.length,
      inbound,
      outbound,
      unansweredByUser,
      unansweredByCallee,
      answered,
    };
  }, [userDetail, classifyUserDetailCall]);

  const userMissedRateMetrics = useMemo(() => {
    if (!userDetail) {
      return {
        inboundTotal: 0,
        inboundAnswered: 0,
        inboundAnswerRatePct: 0,
        inboundMissed: 0,
        inboundMissedRatePct: 0,
        outboundTotal: 0,
        internalOutbound: 0,
        externalOutbound: 0,
        internalOutboundSharePct: 0,
        externalOutboundSharePct: 0,
        outboundMissed: 0,
        outboundMissedRatePct: 0,
      };
    }
    const inboundAnswered = userDetail.user.answeredInboundCalls || 0;
    const inboundMissed = userDetail.user.missedInboundCalls || 0;
    const inboundTotal = Math.max(userDetail.user.inboundCalls || 0, inboundAnswered + inboundMissed);
    const inboundAnswerRatePct =
      inboundTotal > 0 ? Math.round((inboundAnswered / inboundTotal) * 1000) / 10 : 0;
    const inboundMissedRatePct =
      inboundTotal > 0 ? Math.round((inboundMissed / inboundTotal) * 1000) / 10 : 0;

    const internalOutbound = userDetail.user.internalOutboundCalls || 0;
    const externalOutbound = userDetail.user.externalOutboundCalls || 0;
    let outboundTotal = Math.max(userDetail.user.outboundCalls || 0, internalOutbound + externalOutbound);
    let outboundMissed =
      typeof userDetail.user.missedOutboundCalls === 'number'
        ? userDetail.user.missedOutboundCalls
        : -1;
    if (outboundMissed < 0) {
      let calcOutTotal = 0;
      let calcOutMissed = 0;
      for (const c of userDetail.calls) {
        const { isIncomingToUser, isOutgoingFromUser } = classifyUserDetailCall(c);
        if (isOutgoingFromUser || !isIncomingToUser) {
          calcOutTotal += 1;
          if (c.status !== 'answered') calcOutMissed += 1;
        }
      }
      if (outboundTotal === 0) outboundTotal = calcOutTotal;
      outboundMissed = calcOutMissed;
    }
    const outboundMissedRatePct =
      typeof userDetail.user.outboundMissedRatePct === 'number'
        ? userDetail.user.outboundMissedRatePct
        : outboundTotal > 0
          ? Math.round((outboundMissed / outboundTotal) * 1000) / 10
          : 0;
    const internalOutboundSharePct =
      outboundTotal > 0 ? Math.round((internalOutbound / outboundTotal) * 1000) / 10 : 0;
    const externalOutboundSharePct =
      outboundTotal > 0 ? Math.round((externalOutbound / outboundTotal) * 1000) / 10 : 0;

    return {
      inboundTotal,
      inboundAnswered,
      inboundAnswerRatePct,
      inboundMissed,
      inboundMissedRatePct,
      outboundTotal,
      internalOutbound,
      externalOutbound,
      internalOutboundSharePct,
      externalOutboundSharePct,
      outboundMissed,
      outboundMissedRatePct,
    };
  }, [userDetail, classifyUserDetailCall]);

  const userWeeklyChartPoints = useMemo(() => {
    if (!userDetail) return [];
    // Compute fallback weekly inbound/outbound missed rates from userDetail.calls when server payload lacks them
    const hasServerWeeklyRates = userDetail.weeklyTrend.some(
      (w) =>
        typeof w.inboundMissedRatePct === 'number' || typeof w.outboundMissedRatePct === 'number'
    );
    const fallbackByWeek = new Map<
      string,
      { inTotal: number; inMissed: number; outTotal: number; outMissed: number }
    >();
    if (!hasServerWeeklyRates && userDetail.calls.length > 0) {
      for (const w of userDetail.weeklyTrend) {
        fallbackByWeek.set(w.weekKey, { inTotal: 0, inMissed: 0, outTotal: 0, outMissed: 0 });
      }
      for (const c of userDetail.calls) {
        const callDate = (c.startedAt || '').slice(0, 10);
        const matchWeek = userDetail.weeklyTrend.find(
          (w) => callDate >= w.startDate && callDate <= w.endDate
        );
        if (!matchWeek) continue;
        const acc = fallbackByWeek.get(matchWeek.weekKey);
        if (!acc) continue;
        const { isIncomingToUser, isOutgoingFromUser } = classifyUserDetailCall(c);
        if (isIncomingToUser) {
          acc.inTotal += 1;
          if (c.status !== 'answered') acc.inMissed += 1;
        }
        if (isOutgoingFromUser || !isIncomingToUser) {
          acc.outTotal += 1;
          if (c.status !== 'answered') acc.outMissed += 1;
        }
      }
    }

    return userDetail.weeklyTrend.map((w) => {
      const fb = fallbackByWeek.get(w.weekKey);
      const inboundMissedRatePct =
        typeof w.inboundMissedRatePct === 'number'
          ? w.inboundMissedRatePct
          : fb && fb.inTotal > 0
            ? Math.round((fb.inMissed / fb.inTotal) * 1000) / 10
            : 0;
      const outboundMissedRatePct =
        typeof w.outboundMissedRatePct === 'number'
          ? w.outboundMissedRatePct
          : fb && fb.outTotal > 0
            ? Math.round((fb.outMissed / fb.outTotal) * 1000) / 10
            : 0;
      return {
        key: w.weekKey,
        label: w.weekKey,
        subLabel: `${w.startDate} .. ${w.endDate}`,
        totalCalls: w.totalCalls,
        answeredCalls: w.answeredCalls,
        missedCalls: w.missedCalls,
        internalCalls: w.internalCalls,
        externalCalls: w.externalCalls,
        totalDurationSec: w.totalDurationSec,
        inboundMissedRatePct,
        outboundMissedRatePct,
        isPeak: w.isPeakWeek,
        rank: w.rank,
      };
    });
  }, [userDetail, classifyUserDetailCall]);

  const filteredUserDetailCalls = useMemo(() => {
    if (!userDetail) return [];
    const uq = userCallFilter.trim().toLowerCase();
    const filtered = userDetail.calls.filter((c) => {
      if (userCallOutcomeFilter !== 'all') {
        const { isIncomingToUser, isOutgoingFromUser } = classifyUserDetailCall(c);
        if (userCallOutcomeFilter === 'inbound') {
          if (!isIncomingToUser) return false;
        } else if (userCallOutcomeFilter === 'outbound') {
          if (!(isOutgoingFromUser || !isIncomingToUser)) return false;
        } else if (userCallOutcomeFilter === 'unanswered_by_user') {
          if (!(isIncomingToUser && c.status !== 'answered')) return false;
        } else if (userCallOutcomeFilter === 'unanswered_by_callee') {
          if (!((isOutgoingFromUser || !isIncomingToUser) && c.status !== 'answered')) {
            return false;
          }
        } else if (userCallOutcomeFilter === 'answered') {
          if (c.status !== 'answered') return false;
        }
      }
      if (!uq) return true;
      return (
        c.callerNumber.toLowerCase().includes(uq) ||
        c.callerName.toLowerCase().includes(uq) ||
        c.calleeNumber.toLowerCase().includes(uq) ||
        c.calleeName.toLowerCase().includes(uq) ||
        c.direction.toLowerCase().includes(uq) ||
        c.status.toLowerCase().includes(uq)
      );
    });
    const { key, asc } = userDetailCallsSort;
    return filtered.sort((a, b) => {
      let diff = 0;
      if (key === 'startedAtMs') {
        diff = (a.startedAtMs || 0) - (b.startedAtMs || 0);
      } else if (key === 'durationSec') {
        diff = (a.durationSec || 0) - (b.durationSec || 0);
      } else if (key === 'direction') {
        const aDir = `${classifyUserDetailCall(a).isIncomingToUser ? '0_in' : '1_out'}:${a.direction}:${a.scope}`;
        const bDir = `${classifyUserDetailCall(b).isIncomingToUser ? '0_in' : '1_out'}:${b.direction}:${b.scope}`;
        diff = aDir.localeCompare(bDir);
      } else if (key === 'caller') {
        diff = (a.callerName || a.callerNumber || '').localeCompare(
          b.callerName || b.callerNumber || '',
          undefined,
          { numeric: true, sensitivity: 'base' }
        );
      } else if (key === 'callee') {
        diff = (a.calleeName || a.calleeNumber || '').localeCompare(
          b.calleeName || b.calleeNumber || '',
          undefined,
          { numeric: true, sensitivity: 'base' }
        );
      } else if (key === 'status') {
        diff = (a.status || '').localeCompare(b.status || '');
      }
      if (diff !== 0) return asc ? diff : -diff;
      return (b.startedAtMs || 0) - (a.startedAtMs || 0);
    });
  }, [userDetail, userCallFilter, userCallOutcomeFilter, userDetailCallsSort, classifyUserDetailCall]);

  // Exports
  const handleOrgCsvExport = () => {
    if (!snapshot || !canExport) return;
    const rows: Array<Array<unknown>> = [
      [
        isEn ? 'Section' : 'بخش',
        isEn ? 'Name / Key' : 'نام / کلید',
        isEn ? 'Extension / Code' : 'داخلی / کد',
        isEn ? 'Department' : 'واحد',
        isEn ? 'Total Calls' : 'کل تماس‌ها',
        isEn ? 'Inbound Answered' : 'ورودی پاسخ‌داده‌شده',
        isEn ? 'Inbound Missed' : 'ورودی بی‌پاسخ',
        isEn ? 'Missed Ratio %' : 'نرخ بی‌پاسخ ٪',
        isEn ? 'Internal Outbound' : 'خروجی داخلی',
        isEn ? 'External Outbound' : 'خروجی بیرون سازمان',
        isEn ? 'Total Talk Duration' : 'مجموع زمان مکالمه',
      ],
      ...filteredUsers.map((u) => [
        isEn ? 'User' : 'کاربر',
        u.displayName,
        u.primaryExtension,
        u.department,
        u.totalCalls,
        u.answeredInboundCalls,
        u.missedInboundCalls,
        u.missedRatePct,
        u.internalOutboundCalls,
        u.externalOutboundCalls,
        formatDuration(u.totalDurationSec, isEn),
      ]),
      [],
      [
        isEn ? 'Department Summary' : 'خلاصه واحدها',
        isEn ? 'Department' : 'واحد',
        isEn ? 'Users' : 'تعداد کاربران',
        isEn ? 'Total Calls' : 'کل تماس‌ها',
        isEn ? 'Internal' : 'داخلی',
        isEn ? 'External Out' : 'خروجی بیرون',
        isEn ? 'External In' : 'ورودی بیرون',
        isEn ? 'Missed %' : 'نرخ بی‌پاسخ ٪',
        isEn ? 'Total Duration' : 'مدت کل',
      ],
      ...snapshot.departmentStats.map((d) => [
        'Department',
        d.department,
        d.userCount,
        d.totalCalls,
        d.internalCalls,
        d.externalOutboundCalls,
        d.externalInboundCalls,
        d.missedRatePct,
        formatDuration(d.totalDurationSec, isEn),
      ]),
      [],
      [
        isEn ? 'Weekly Trend' : 'روند هفتگی',
        isEn ? 'Week' : 'هفته',
        isEn ? 'Date Window' : 'بازه هفته',
        isEn ? 'Rank' : 'رتبه اوج',
        isEn ? 'Total Calls' : 'کل تماس‌ها',
        isEn ? 'Answered' : 'پاسخ‌داده‌شده',
        isEn ? 'Missed' : 'بی‌پاسخ',
        isEn ? 'Internal' : 'داخلی',
        isEn ? 'External' : 'بیرون سازمان',
      ],
      ...snapshot.weeklyTrend.map((w) => [
        'Week',
        w.weekKey,
        `${w.startDate} .. ${w.endDate}`,
        w.rank,
        w.totalCalls,
        w.answeredCalls,
        w.missedCalls,
        w.internalCalls,
        w.externalCalls,
      ]),
      ...(() => {
        const wl = computeImagicleWorkloadAnalysis(snapshot, workloadConfig);
        return [
          [],
          [
            isEn ? 'Workload Engineering Summary' : 'خلاصه مهندسی بار تماس (نفر-ساعت / FTE)',
            isEn ? 'Scope' : 'محدوده',
            isEn ? 'Work Days' : 'روز کاری',
            isEn ? 'Shift Hours/Day' : 'ساعت کار/روز',
            isEn ? 'ACW (sec/call)' : 'عملیات پس از تماس (ثانیه)',
            isEn ? 'Occupancy %' : 'ضریب اشغال ٪',
            isEn ? 'Total Person-Hours' : 'کل نفر-ساعت',
            isEn ? 'Equivalent Person-Days' : 'معادل نفر-روز',
            isEn ? 'Raw FTE (100%)' : 'FTE خالص (۱۰۰٪)',
            isEn ? `Engineered FTE (${wl.config.occupancyPct}%)` : `FTE مهندسی (${wl.config.occupancyPct}٪)`,
            isEn ? 'Hours / Active User' : 'ساعت / کاربر فعال',
          ],
          [
            'Workload Summary',
            selectedDepartment || (isEn ? 'All Organization' : 'کل سازمان'),
            wl.effectiveWorkDays,
            wl.config.hoursPerWorkDay,
            wl.config.acwSecondsPerCall,
            wl.config.occupancyPct,
            Number(wl.effectivePersonHours.toFixed(2)),
            Number(wl.personDays.toFixed(2)),
            Number(wl.rawFte100.toFixed(2)),
            Number(wl.engineeredFte.toFixed(2)),
            Number(wl.avgPersonHoursPerActiveUser.toFixed(2)),
          ],
          ...wl.departmentRows.map((d) => [
            'Department Workload',
            d.department,
            wl.effectiveWorkDays,
            wl.config.hoursPerWorkDay,
            wl.config.acwSecondsPerCall,
            wl.config.occupancyPct,
            Number(d.effectivePersonHours.toFixed(2)),
            Number(d.personDays.toFixed(2)),
            Number(d.rawFte100.toFixed(2)),
            Number(d.engineeredFte.toFixed(2)),
            Number(d.avgHoursPerStaff.toFixed(2)),
          ]),
        ];
      })(),
    ];
    triggerCsvDownload(`imagicle-voip-analytics-${snapshot.range}.csv`, rows);
  };

  const orgUserHighlights = useMemo(() => {
    const list = snapshot?.users || [];
    const getInTot = (u: ImagicleUserSummary) =>
      Math.max(u.inboundCalls || 0, (u.answeredInboundCalls || 0) + (u.missedInboundCalls || 0));
    const getOutTot = (u: ImagicleUserSummary) =>
      Math.max(u.outboundCalls || 0, (u.internalOutboundCalls || 0) + (u.externalOutboundCalls || 0));
    const getMissPct = (u: ImagicleUserSummary) => {
      const inTot = getInTot(u);
      return inTot > 0 ? Math.round(((u.missedInboundCalls || 0) / inTot) * 1000) / 10 : 0;
    };
    const getAnsPct = (u: ImagicleUserSummary) => {
      const inTot = getInTot(u);
      return inTot > 0 ? Math.round(((u.answeredInboundCalls || 0) / inTot) * 1000) / 10 : 0;
    };
    const with3In = list.filter((u) => getInTot(u) >= 3);
    const with1In = list.filter((u) => getInTot(u) >= 1);
    const pool = with3In.length >= 2 ? with3In : with1In;
    const minInboundThreshold = with3In.length >= 2 ? 3 : 1;

    const worstUnanswered =
      [...pool]
        .filter((u) => (u.missedInboundCalls || 0) > 0)
        .sort(
          (a, b) =>
            getMissPct(b) - getMissPct(a) ||
            (b.missedInboundCalls || 0) - (a.missedInboundCalls || 0) ||
            getInTot(b) - getInTot(a)
        )[0] ||
      [...pool].sort((a, b) => getMissPct(b) - getMissPct(a))[0] ||
      null;

    const bestResponder =
      [...pool]
        .filter((u) => (u.answeredInboundCalls || 0) > 0)
        .sort(
          (a, b) =>
            getAnsPct(b) - getAnsPct(a) ||
            (b.answeredInboundCalls || 0) - (a.answeredInboundCalls || 0) ||
            (b.totalDurationSec || 0) - (a.totalDurationSec || 0)
        )[0] ||
      pool[0] ||
      null;

    const mostTalkTime =
      [...list]
        .filter((u) => (u.totalDurationSec || 0) > 0)
        .sort((a, b) => (b.totalDurationSec || 0) - (a.totalDurationSec || 0) || (b.totalCalls || 0) - (a.totalCalls || 0))[0] ||
      null;

    const mostOutboundCalls =
      [...list]
        .filter((u) => getOutTot(u) > 0)
        .sort((a, b) => getOutTot(b) - getOutTot(a) || (b.totalCalls || 0) - (a.totalCalls || 0))[0] ||
      null;

    return {
      worstUnanswered,
      bestResponder,
      mostTalkTime,
      mostOutboundCalls,
      minInboundThreshold,
    };
  }, [snapshot]);

  const handleUserCsvExport = () => {
    if (!userDetail || !canExport) return;
    const u = userDetail.user;
    const m = userMissedRateMetrics;
    const hl = orgUserHighlights;
    const outAnswered = Math.max(0, m.outboundTotal - m.outboundMissed);
    const worstIn = hl.worstUnanswered
      ? Math.max(hl.worstUnanswered.inboundCalls || 0, (hl.worstUnanswered.answeredInboundCalls || 0) + (hl.worstUnanswered.missedInboundCalls || 0))
      : 0;
    const worstPct = worstIn > 0 && hl.worstUnanswered ? Math.round(((hl.worstUnanswered.missedInboundCalls || 0) / worstIn) * 1000) / 10 : 0;
    const bestIn = hl.bestResponder
      ? Math.max(hl.bestResponder.inboundCalls || 0, (hl.bestResponder.answeredInboundCalls || 0) + (hl.bestResponder.missedInboundCalls || 0))
      : 0;
    const bestPct = bestIn > 0 && hl.bestResponder ? Math.round(((hl.bestResponder.answeredInboundCalls || 0) / bestIn) * 1000) / 10 : 0;
    const mostOutTotal = hl.mostOutboundCalls
      ? Math.max(hl.mostOutboundCalls.outboundCalls || 0, (hl.mostOutboundCalls.internalOutboundCalls || 0) + (hl.mostOutboundCalls.externalOutboundCalls || 0))
      : 0;

    const rows: Array<Array<unknown>> = [
      [isEn ? 'Imagicle User Call Analytics' : 'گزارش جامع تماس کاربر Imagicle', u.displayName, u.primaryExtension, u.department],
      [
        isEn ? 'Total Calls' : 'کل تماس‌ها', u.totalCalls,
        isEn ? 'Inbound / Answered Inbound' : 'ورودی / ورودی پاسخ‌داده‌شده', `${m.inboundTotal} / ${m.inboundAnswered} (${m.inboundAnswerRatePct}%)`,
        isEn ? 'Inbound / Missed Inbound' : 'ورودی / ورودی بی‌پاسخ', `${m.inboundTotal} / ${m.inboundMissed} (${m.inboundMissedRatePct}%)`,
      ],
      [
        isEn ? 'Outbound / Internal Outbound' : 'خروجی / خروجی داخلی', `${m.outboundTotal} / ${m.internalOutbound} (${m.internalOutboundSharePct}%)`,
        isEn ? 'Outbound / External Outbound' : 'خروجی / خروجی بیرون', `${m.outboundTotal} / ${m.externalOutbound} (${m.externalOutboundSharePct}%)`,
        isEn ? 'Total Duration' : 'مجموع زمان مکالمه', formatDuration(u.totalDurationSec, isEn),
      ],
      [
        isEn ? 'Inbound Missed Rate % (To User)' : 'نرخ بی‌پاسخ ورودی (به کاربر ٪)', `${m.inboundMissedRatePct}%`,
        isEn ? 'Outbound Missed Rate % (By User)' : 'نرخ بی‌پاسخ خروجی (توسط کاربر ٪)', `${m.outboundMissedRatePct}%`,
        isEn ? 'Outbound Answered / Missed' : 'خروجی پاسخ / بی‌پاسخ', `${outAnswered} / ${m.outboundMissed}`,
      ],
      [],
      [isEn ? 'Organization Highlights' : 'برترین و بدترین عملکرد کاربران در سازمان', isEn ? 'User' : 'کاربر', isEn ? 'Extension' : 'داخلی', isEn ? 'Department' : 'واحد', isEn ? 'Metric' : 'شاخص'],
      [
        isEn ? 'Worst Unanswered Rate' : 'بدترین عدم پاسخ‌گویی',
        hl.worstUnanswered?.displayName || '—',
        hl.worstUnanswered?.primaryExtension || '—',
        hl.worstUnanswered?.department || '—',
        hl.worstUnanswered ? `${worstIn} / ${hl.worstUnanswered.missedInboundCalls} (${worstPct}%)` : '—',
      ],
      [
        isEn ? 'Best Responder' : 'بهترین پاسخ‌گویی',
        hl.bestResponder?.displayName || '—',
        hl.bestResponder?.primaryExtension || '—',
        hl.bestResponder?.department || '—',
        hl.bestResponder ? `${bestIn} / ${hl.bestResponder.answeredInboundCalls} (${bestPct}%)` : '—',
      ],
      [
        isEn ? 'Most Talk Time' : 'بیشترین زمان مکالمه',
        hl.mostTalkTime?.displayName || '—',
        hl.mostTalkTime?.primaryExtension || '—',
        hl.mostTalkTime?.department || '—',
        hl.mostTalkTime ? formatDuration(hl.mostTalkTime.totalDurationSec, isEn) : '—',
      ],
      [
        isEn ? 'Most Outbound Calls Placed' : 'بیشترین تماس گرفته‌شده',
        hl.mostOutboundCalls?.displayName || '—',
        hl.mostOutboundCalls?.primaryExtension || '—',
        hl.mostOutboundCalls?.department || '—',
        hl.mostOutboundCalls ? `${mostOutTotal} (${hl.mostOutboundCalls.internalOutboundCalls}/${hl.mostOutboundCalls.externalOutboundCalls})` : '—',
      ],
      [],
      [
        isEn ? 'Date/Time' : 'تاریخ و زمان',
        isEn ? 'Direction' : 'جهت',
        isEn ? 'Scope' : 'نوع',
        isEn ? 'Caller' : 'تماس‌گیرنده',
        isEn ? 'Callee' : 'مخاطب',
        isEn ? 'Duration (sec)' : 'مدت (ثانیه)',
        isEn ? 'Status' : 'وضعیت',
      ],
      ...filteredUserDetailCalls.map((c) => [
        formatImagicleYmdHmsInTimeZone(
          c.startedAtMs || c.startedAt,
          userDetail.serverTimeZone ?? panelTz,
          userDetail.serverUtcOffsetMinutes ?? panelTzOffset
        ),
        c.direction,
        c.scope,
        `${c.callerName ? `${c.callerName} ` : ''}(${c.callerNumber})`,
        `${c.calleeName ? `${c.calleeName} ` : ''}(${c.calleeNumber})`,
        c.durationSec,
        c.status,
      ]),
    ];
    triggerCsvDownload(`imagicle-user-${u.primaryExtension || u.key}.csv`, rows);
  };

  const handleServerExport = async (format: 'html' | 'pdf', focusUserKey?: string) => {
    if (!snapshot || !canExport) return;
    const exportTag = `${format}-${focusUserKey ? 'user' : 'org'}`;
    setExportingType(exportTag);
    setExportError(null);
    try {
      const res = await exportImagicleReport({
        connectorId: cacheState.selectedConnectorId,
        range: cacheState.timeRange,
        from: cacheState.customFrom,
        to: cacheState.customTo,
        format,
        language: isEn ? 'en' : 'fa',
        focusUserKey,
        snapshot,
        userDetail: focusUserKey ? userDetail : null,
      });
      if (format === 'html') {
        triggerHtmlDownload(res.filename, res.html);
      } else {
        triggerHiddenIframePrint(res.html);
      }
    } catch (err: any) {
      setExportError(
        err?.errorFa || err?.message || (isEn ? 'Failed to export report.' : 'خطا در تولید خروجی گزارش.')
      );
    } finally {
      setExportingType(null);
    }
  };

  const surfaceCard = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/70 border-white/10 text-slate-100';
  const subSurface = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/60 border-white/10 text-slate-200';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const inputCls = `px-3 py-2 rounded-xl border text-xs outline-none transition ${
    isLightMode
      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
      : 'bg-slate-950/80 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-400'
  }`;

  const toggleSort = (key: DirectorySortKey) => {
    if (directorySortKey === key) {
      setDirectorySortAsc((p) => !p);
    } else {
      setDirectorySortKey(key);
      setDirectorySortAsc(key === 'displayName' || key === 'primaryExtension' || key === 'department');
    }
  };

  const toggleUserLeaderboardSort = (key: UserLeaderboardSortKey) => {
    setUserLeaderboardSort((prev) =>
      prev && prev.key === key
        ? { key, asc: !prev.asc }
        : { key, asc: key === 'displayName' || key === 'department' }
    );
  };

  const toggleDeptLeaderboardSort = (key: DeptLeaderboardSortKey) => {
    setDeptLeaderboardSort((prev) =>
      prev && prev.key === key
        ? { key, asc: !prev.asc }
        : { key, asc: key === 'department' || key === 'topUserName' }
    );
  };

  const toggleDeptTableSort = (key: DeptTableSortKey) => {
    setDeptTableSort((prev) =>
      prev.key === key
        ? { key, asc: !prev.asc }
        : { key, asc: key === 'department' || key === 'topUserName' }
    );
  };

  const toggleRecentCallsSort = (key: RecentCallsSortKey) => {
    setRecentCallsSort((prev) =>
      prev.key === key
        ? { key, asc: !prev.asc }
        : { key, asc: key !== 'startedAtMs' && key !== 'durationSec' }
    );
  };

  const toggleExternalNumbersSort = (key: ExternalNumbersSortKey) => {
    setExternalNumbersSort((prev) =>
      prev.key === key ? { key, asc: !prev.asc } : { key, asc: key === 'number' }
    );
  };

  const renderSortChevron = (isActive: boolean, isAsc: boolean) => {
    if (!isActive) {
      return <ArrowUpDown className="w-3 h-3 inline ms-1 opacity-40 shrink-0" />;
    }
    return isAsc ? (
      <ArrowUp className="w-3 h-3 inline ms-1 text-sky-500 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ms-1 text-sky-500 shrink-0" />
    );
  };

  const isMinimizedUserInspector = isDocked('voip-imagicle-user-inspector');
  const isMinimizedDurationModal = isDocked('voip-imagicle-duration-drilldown');
  const isMinimizedHourModal = isDocked('voip-imagicle-hour-drilldown');
  const isMinimizedExternalModal = isDocked('voip-imagicle-external-drilldown');

  const activeFiltersSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (selectedDepartment) {
      parts.push(`${isEn ? 'Dept' : 'واحد'}: ${selectedDepartment}`);
    }
    if (directionFilter !== 'all') {
      parts.push(`${isEn ? 'Direction' : 'جهت'}: ${directionFilter}`);
    }
    if (statusFilter !== 'all') {
      parts.push(`${isEn ? 'Status' : 'وضعیت'}: ${statusFilter}`);
    }
    if (searchQuery.trim()) {
      parts.push(`${isEn ? 'Search' : 'جستجو'}: "${searchQuery.trim()}"`);
    }
    return parts.join(' · ');
  }, [selectedDepartment, directionFilter, statusFilter, searchQuery, isEn]);

  return (
    <div
      className="p-4 sm:p-6 space-y-5 max-w-[1680px] mx-auto"
      dir={isEn ? 'ltr' : 'rtl'}
    >
      {/* Top Workspace Bar */}
      <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${surfaceCard}`}>
        <div className="flex flex-col gap-3.5">
          {/* Header Block (Full Width Above Controls) */}
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-500 shrink-0">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                  {isEn
                    ? 'VOIP — Imagicle Call Analytics & User Insights'
                    : 'VOIP — تحلیل جامع تماس‌های Imagicle و عملکرد کاربران'}
                </h1>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Imagicle Call Analytics Engine' : 'موتور تحلیل تماس‌های Imagicle'}
                  infoWhatEn="Connects directly to your Imagicle UCX Suite server (including rel. 2025.6.2, earlier REST WebAPIs, or legacy Billy Blue SOAP) to analyze real organization CDR and directory data."
                  infoWhatFa="به‌صورت مستقیم به سرور Imagicle (از جمله rel. 2025.6.2 و سایر نسخه‌های REST و SOAP) متصل می‌شود و داده‌های واقعی CDR و دایرکتوری کاربران را تحلیل می‌کند."
                  infoWhyEn="Surfaces organization call totals, peak weeks, top internal/external callers, highest unanswered ratios, department breakdowns, and per-user 360° reports with sticky tab caching."
                  infoWhyFa="تعداد و زمان کل تماس‌ها، پرمخاطب‌ترین و پرتماس‌ترین کاربران داخلی/خروجی، نرخ بی‌پاسخ، تحلیل واحدها، اوج هفتگی و بررسی تک‌کاربر را بدون نیاز به فچ تکراری در جابه‌جایی تب‌ها نمایش می‌دهد."
                  infoExampleEn="Configure Imagicle under Settings -> API Integrations (Provider: Imagicle UCX Suite)"
                  infoExampleFa="ابتدا در بخش تنظیمات -> تب API یک کانکتور با نوع Imagicle تعریف نمایید"
                />
              </div>
              <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedCls}`}>
                <span>
                  {snapshot
                    ? `${snapshot.connectorName} · ${snapshot.apiSourceLabel}`
                    : isEn
                    ? 'Multi-Version UCX WebAPI / CallAnalytics / Billy Blue Connector'
                    : 'سازگار با تمام نسخه‌های Imagicle (UCX 2025.6.2، CallAnalytics REST و SOAP)'}
                </span>
                {panelTzLabel ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isEn ? 'Server TZ:' : 'تایم‌زون سرور:'}{' '}
                      <span className="font-mono" dir="ltr">
                        {panelTzLabel}
                      </span>
                    </span>
                  </>
                ) : null}
                {activeBucket?.lastFetchedAtMs ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {isEn ? 'Cached:' : 'به‌روزرسانی:'}{' '}
                      {formatDateTime(
                        new Date(activeBucket.lastFetchedAtMs).toISOString(),
                        isEn,
                        panelTz,
                        panelTzOffset
                      )}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          {/* Primary Controls Bar (Clean Row Below Header) */}
          <div
            className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2.5 ${
              isLightMode ? 'border-slate-200/80' : 'border-white/10'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {cacheState.connectors.length > 0 && (
                <select
                  aria-label={isEn ? 'Imagicle Server Connector' : 'انتخاب سرور ایمجیکل'}
                  value={cacheState.selectedConnectorId}
                  onChange={(e) => setImagicleSelection({ selectedConnectorId: e.target.value })}
                  className={inputCls}
                >
                  {cacheState.connectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.baseUrl})
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label={isEn ? 'Time Window' : 'بازه زمانی گزارش'}
                value={cacheState.timeRange}
                onChange={(e) => setImagicleSelection({ timeRange: e.target.value as ImagicleTimeRange })}
                className={inputCls}
              >
                <option value="today">{isEn ? 'Today' : 'امروز'}</option>
                <option value="yesterday">{isEn ? 'Yesterday' : 'دیروز'}</option>
                <option value="7d">{isEn ? 'Last 7 Days' : '۷ روز گذشته'}</option>
                <option value="30d">{isEn ? 'Last 30 Days' : '۳۰ روز گذشته'}</option>
                <option value="90d">{isEn ? 'Last 90 Days' : '۹۰ روز گذشته'}</option>
                <option value="180d">{isEn ? 'Last 180 Days' : '۱۸۰ روز گذشته'}</option>
                <option value="custom">{isEn ? 'Custom Range' : 'بازه دلخواه'}</option>
              </select>

              {cacheState.timeRange === 'custom' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={cacheState.customFrom}
                    onChange={(e) => setImagicleSelection({ customFrom: e.target.value })}
                    dir="ltr"
                    className={`${inputCls} font-mono`}
                  />
                  <span className={mutedCls}>–</span>
                  <input
                    type="date"
                    value={cacheState.customTo}
                    onChange={(e) => setImagicleSelection({ customTo: e.target.value })}
                    dir="ltr"
                    className={`${inputCls} font-mono`}
                  />
                </div>
              )}

              <select
                aria-label={isEn ? 'Auto Refresh' : 'به‌روزرسانی خودکار'}
                value={cacheState.pollIntervalMs}
                onChange={(e) =>
                  setImagicleSelection({
                    pollIntervalMs: Number(e.target.value) as ImagiclePollInterval,
                  })
                }
                className={inputCls}
              >
                <option value={0}>{isEn ? 'Auto-Sync: Manual (Sticky)' : 'همگام‌سازی: دستی (حفظ کش)'}</option>
                <option value={60000}>{isEn ? 'Every 1 min' : 'هر ۱ دقیقه'}</option>
                <option value={300000}>{isEn ? 'Every 5 min' : 'هر ۵ دقیقه'}</option>
                <option value={900000}>{isEn ? 'Every 15 min' : 'هر ۱۵ دقیقه'}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isFetching}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowEndpointOverrideBar((p) => !p)}
                title={isEn ? 'Custom CDR Endpoint Path' : 'تنظیم مسیر سفارشی CDR'}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${subSurface}`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{isEn ? 'API Path' : 'مسیر API'}</span>
              </button>

              {canExport && snapshot && (
                <div className="relative" ref={orgExportMenuRef}>
                  <button
                    type="button"
                    onClick={() => setIsOrgExportMenuOpen((prev) => !prev)}
                    aria-expanded={isOrgExportMenuOpen}
                    disabled={Boolean(exportingType && exportingType.endsWith('-org'))}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {exportingType && exportingType.endsWith('-org') ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{isEn ? 'Export' : 'خروجی'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        isOrgExportMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOrgExportMenuOpen && (
                    <div
                      className={`absolute end-0 mt-2 w-[300px] sm:w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border shadow-2xl z-50 p-2 space-y-1 ${
                        isLightMode
                          ? 'bg-white border-slate-200 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    >
                      <div
                        className={`px-2.5 py-1.5 border-b text-[11px] font-bold flex items-center justify-between gap-2 ${
                          isLightMode ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-300'
                        }`}
                      >
                        <span>{isEn ? 'Select Export Format' : 'انتخاب نوع خروجی گزارش'}</span>
                        {activeFiltersSummaryText && (
                          <span className="text-[10px] font-normal text-sky-500 truncate max-w-[140px]">
                            {isEn ? 'Filtered' : 'فیلتر فعال'}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setIsOrgExportMenuOpen(false);
                          setShowCustomReportModal(true);
                        }}
                        disabled={Boolean(exportingType)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer disabled:opacity-50 ${
                          isLightMode ? 'hover:bg-sky-50' : 'hover:bg-sky-500/15'
                        }`}
                      >
                        <FileCode2 className="w-4 h-4 text-sky-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">
                            {isEn ? 'Custom Engineering HTML Builder' : 'گزارش‌ساز مهندسی HTML'}
                          </div>
                          <div className={`text-[11px] truncate ${mutedCls}`}>
                            {isEn
                              ? 'Choose scope, departments, users, dates & sections'
                              : 'انتخاب واحد، کاربر، بازه تاریخ، فیلتر و بخش‌های دلخواه'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsOrgExportMenuOpen(false);
                          void handleServerExport('html');
                        }}
                        disabled={Boolean(exportingType)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer disabled:opacity-50 ${
                          isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                        }`}
                      >
                        <Download className="w-4 h-4 text-emerald-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">
                            {isEn ? 'Standard HTML Report' : 'خروجی HTML استاندارد'}
                          </div>
                          <div className={`text-[11px] truncate ${mutedCls}`}>
                            {isEn
                              ? 'Standalone formatted HTML report of current view'
                              : 'گزارش سریع و مستقل HTML از نمای فعلی'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsOrgExportMenuOpen(false);
                          handleOrgCsvExport();
                        }}
                        disabled={Boolean(exportingType)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer disabled:opacity-50 ${
                          isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                        }`}
                      >
                        <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">
                            {isEn ? 'CSV Spreadsheet' : 'خروجی CSV (اکسل)'}
                          </div>
                          <div className={`text-[11px] truncate ${mutedCls}`}>
                            {isEn
                              ? 'KPIs, weekly trends & users table (.csv)'
                              : 'شاخص‌ها، روند هفتگی و جدول کاربران (.csv)'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsOrgExportMenuOpen(false);
                          void handleServerExport('pdf');
                        }}
                        disabled={Boolean(exportingType)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer disabled:opacity-50 ${
                          isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                        }`}
                      >
                        <Printer className="w-4 h-4 text-indigo-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">
                            {isEn ? 'Print / PDF' : 'چاپ / ذخیره PDF'}
                          </div>
                          <div className={`text-[11px] truncate ${mutedCls}`}>
                            {isEn
                              ? 'Printable layout / Save directly as PDF'
                              : 'چیدمان آماده چاپ یا ذخیره مستقیم به‌صورت PDF'}
                          </div>
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Direct Backend SOAP & PostgreSQL Historical Storage Bar */}
        {cacheState.selectedConnectorId && (
          <div className={`p-3 rounded-xl border flex flex-col gap-2.5 text-xs ${subSurface}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${
                  isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Direct Backend SOAP' : 'SOAP مستقیم بک‌اند'}</span>
              </span>

              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                title={isEn ? 'Direct Backend SOAP & PostgreSQL History' : 'SOAP مستقیم بک‌اند و تاریخچه PostgreSQL'}
                infoWhatEn="Connects directly from the panel backend server to Imagicle SOAP/WebAPI without any Python or FastAPI intermediary service, and persists historical records in PostgreSQL."
                infoWhatFa="بدون نیاز به هیچ سرویس واسط Python یا FastAPI، مستقیماً از سمت بک‌اند پنل به SOAP ایمجیکل متصل شده و تاریخچه تماس‌ها را در دیتابیس PostgreSQL ذخیره می‌کند."
                infoWhyEn="Protects Imagicle credentials strictly on the server (never exposed to browser JS), eliminates CORS blocks, and makes historical date-range queries fast by fetching only new records incrementally."
                infoWhyFa="اطلاعات کاربری ایمجیکل هرگز به مرورگر ارسال نمی‌شود، خطای CORS پیش نمی‌آید و در دفعات بعدی فقط اطلاعات جدید به‌صورت افزایشی دریافت می‌گردند."
                infoExampleEn="Configure your exact SOAP URL (e.g. https://172.17.17.10/fwbib/WsPublicServices.asmx?op=WsGetGroupQueryByCondition) in Settings -> API."
                infoExampleFa="آدرس سرویس و متد SOAP را دقیقاً در تنظیمات -> API وارد کنید تا بک‌اند مستقیماً از همان متد بخواند."
              />

              {syncStatus?.configuredSoapMethod && (
                <span
                  dir="ltr"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-mono text-[11px] ${
                    isLightMode
                      ? 'bg-sky-50 border-sky-200 text-sky-800'
                      : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                  }`}
                >
                  {syncStatus.configuredSoapMethod}
                </span>
              )}

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium ${
                  isLightMode
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-900/80 border-slate-700 text-slate-200'
                }`}
              >
                <Database className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span>
                  {syncStatus?.lastIsSummaryOnly && (syncStatus?.totalStoredCalls || 0) === 0
                    ? isEn
                      ? `${(syncStatus?.totalStoredSummarySnapshots || 0).toLocaleString()} summary snapshots (${syncStatus?.storageBackend === 'postgresql' ? 'PostgreSQL' : 'Local DB'})`
                      : `${(syncStatus?.totalStoredSummarySnapshots || 0).toLocaleString('fa-IR')} اسنپ‌شات خلاصه (${syncStatus?.storageBackend === 'postgresql' ? 'PostgreSQL' : 'دیتابیس'})`
                    : isEn
                    ? `${(syncStatus?.totalStoredCalls || 0).toLocaleString()} historical calls (${syncStatus?.storageBackend === 'postgresql' ? 'PostgreSQL' : 'Local DB'})`
                    : `${(syncStatus?.totalStoredCalls || 0).toLocaleString('fa-IR')} تماس تاریخی (${syncStatus?.storageBackend === 'postgresql' ? 'PostgreSQL' : 'دیتابیس'})`}
                </span>
              </span>

              {snapshot?.servedFromDb && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium ${
                    isLightMode
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                      : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                  }`}
                >
                  <History className="w-3 h-3 shrink-0" />
                  <span>{isEn ? 'Served from DB' : 'خوانده‌شده از دیتابیس'}</span>
                </span>
              )}

              {syncStatus?.earliestCallAt && syncStatus?.watermarkCallAt && (
                <span className={`font-mono text-[11px] ${mutedCls}`} dir="ltr">
                  {formatImagicleDateKeyInTimeZone(syncStatus.earliestCallAt, panelTz, panelTzOffset) ||
                    syncStatus.earliestCallAt.slice(0, 10)}{' '}
                  →{' '}
                  {formatImagicleDateKeyInTimeZone(syncStatus.watermarkCallAt, panelTz, panelTzOffset) ||
                    syncStatus.watermarkCallAt.slice(0, 10)}
                </span>
              )}

              {syncStatus?.lastSyncCompletedAt && (
                <span className={`text-[11px] ${mutedCls}`}>
                  {isEn ? 'Last sync:' : 'آخرین همگام‌سازی:'}{' '}
                  <span className="font-mono">
                    {formatDateTime(syncStatus.lastSyncCompletedAt, isEn, panelTz, panelTzOffset)}
                  </span>
                  {syncStatus.lastSyncMode ? (
                    <>
                      {' '}
                      (
                      {syncStatus.lastSyncMode === 'full'
                        ? isEn
                          ? 'Full'
                          : 'کامل'
                        : isEn
                        ? 'Incremental'
                        : 'افزایشی'}
                      {syncStatus.lastSyncedNewCount > 0
                        ? isEn
                          ? ` · +${syncStatus.lastSyncedNewCount.toLocaleString()}`
                          : ` · +${syncStatus.lastSyncedNewCount.toLocaleString('fa-IR')}`
                        : ''}
                      )
                    </>
                  ) : null}
                </span>
              )}
            </div>

            <div
              className={`pt-2 border-t flex flex-wrap items-center gap-2 shrink-0 ${
                isLightMode ? 'border-slate-200/80' : 'border-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => void handleTriggerBackendSync('incremental')}
                disabled={Boolean(syncActionBusy) || isFetching}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {syncActionBusy === 'incremental' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{isEn ? 'Sync New' : 'دریافت جدید (افزایشی)'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleTriggerBackendSync('full')}
                disabled={Boolean(syncActionBusy) || isFetching}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {syncActionBusy === 'full' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Database className="w-3.5 h-3.5 text-sky-500" />
                )}
                <span>{isEn ? 'Full Sync' : 'همگام‌سازی کامل'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSyncSettingsBar((p) => !p)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  showSyncSettingsBar
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Sync Schedule' : 'زمان‌بندی DB'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Sync Feedback Banner */}
        {syncFeedback && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              syncFeedback.ok
                ? isLightMode
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                : isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-rose-950/30 border-rose-500/30 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {syncFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              )}
              <span>{syncFeedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncFeedback(null)}
              className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
              aria-label={isEn ? 'Dismiss message' : 'بستن پیام'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Collapsible PostgreSQL Auto-Sync & Backfill Settings Bar */}
        {showSyncSettingsBar && cacheState.selectedConnectorId && (
          <div className={`p-3.5 rounded-xl border flex flex-wrap items-center gap-4 text-xs ${subSurface}`}>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={syncSettingsDraft.autoSyncEnabled}
                onChange={(e) =>
                  setSyncSettingsDraft((prev) => ({ ...prev, autoSyncEnabled: e.target.checked }))
                }
                className="rounded border-slate-400 text-sky-600 focus:ring-sky-500"
              />
              <span>{isEn ? 'Background Incremental Auto-Sync' : 'همگام‌سازی افزایشی خودکار پس‌زمینه'}</span>
            </label>

            <div className="flex items-center gap-2">
              <span className={mutedCls}>{isEn ? 'Interval:' : 'بازه زمانی:'}</span>
              <select
                value={syncSettingsDraft.syncIntervalMinutes}
                onChange={(e) =>
                  setSyncSettingsDraft((prev) => ({
                    ...prev,
                    syncIntervalMinutes: Number(e.target.value),
                  }))
                }
                disabled={!syncSettingsDraft.autoSyncEnabled}
                className={inputCls}
              >
                <option value={5}>{isEn ? 'Every 5 minutes' : 'هر ۵ دقیقه'}</option>
                <option value={15}>{isEn ? 'Every 15 minutes' : 'هر ۱۵ دقیقه'}</option>
                <option value={30}>{isEn ? 'Every 30 minutes' : 'هر ۳۰ دقیقه'}</option>
                <option value={60}>{isEn ? 'Every 1 hour' : 'هر ۱ ساعت'}</option>
                <option value={120}>{isEn ? 'Every 2 hours' : 'هر ۲ ساعت'}</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className={mutedCls}>{isEn ? 'Initial Historical Backfill:' : 'بازه تاریخچه اولیه:'}</span>
              <select
                value={syncSettingsDraft.initialBackfillDays}
                onChange={(e) =>
                  setSyncSettingsDraft((prev) => ({
                    ...prev,
                    initialBackfillDays: Number(e.target.value),
                  }))
                }
                className={inputCls}
              >
                <option value={30}>{isEn ? '30 days' : '۳۰ روز'}</option>
                <option value={90}>{isEn ? '90 days' : '۹۰ روز'}</option>
                <option value={180}>{isEn ? '180 days' : '۱۸۰ روز'}</option>
                <option value={365}>{isEn ? '365 days (1 year)' : '۳۶۵ روز (۱ سال)'}</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className={mutedCls}>{isEn ? 'CDR Source TZ:' : 'تایم‌زون مبدا CDR:'}</span>
              <select
                value={syncSettingsDraft.cdrTimezoneMode}
                onChange={(e) =>
                  setSyncSettingsDraft((prev) => ({
                    ...prev,
                    cdrTimezoneMode: e.target.value as ImagicleCdrTimezoneMode,
                  }))
                }
                className={inputCls}
              >
                <option value="auto">
                  {isEn ? 'Auto-Detect (UTC_DT / Server TZ)' : 'تشخیص خودکار (UTC_DT / محلی)'}
                </option>
                <option value="utc">
                  {isEn ? 'Imagicle Sends UTC -> Convert to Panel TZ' : 'مبدا UTC است ← تبدیل به تهران (۳:۳۰+)'}
                </option>
                <option value="panel">
                  {isEn ? 'Imagicle Wall-Clock Is Panel TZ (Ignore Offset)' : 'مبدا مستقیماً تهران است (نادیده‌گرفتن آفست IIS)'}
                </option>
              </select>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                title={isEn ? 'Imagicle CDR Source Timezone Mode' : 'نحوه تفسیر منطقه زمانی مبدا در رکوردهای Imagicle'}
                infoWhatEn="Controls how call start timestamps returned by your Imagicle server are converted into the panel server's local timezone (e.g. Asia/Tehran UTC+03:30)."
                infoWhatFa="مشخص می‌کند زمان تماس‌های دریافتی از سرور ایمجیکل چگونه به منطقه زمانی پنل (مثلاً Asia/Tehran / GMT+3:30) تبدیل شوند."
                infoWhyEn="Some Imagicle SQL/CUCM deployments omit UTC_DT and return StartTime/DATE+TIME in UTC without a 'Z' suffix (shifting calls -3:30h), or run IIS in UTC/Rome (+00:00/+01:00) while storing Tehran wall-clock digits (shifting calls +2:30h/+3:30h)."
                infoWhyFa="در برخی سرورهای Imagicle ستون UTC_DT برگردانده نمی‌شود و فیلد StartTime یا DATE+TIME بدون پسوند Z بر اساس UTC ثبت شده (جابه‌جایی ۳:۳۰- ساعت)، یا ویندوز IIS ایمجیکل روی UTC/اروپا تنظیم شده در حالی که ساعت مکالمه به وقت تهران است (جابه‌جایی ۳:۳۰+ یا ۲:۳۰+ ساعت)."
                infoExampleEn="Use 'Auto-Detect' first; pick 'Imagicle Sends UTC' if calls are 3.5h early, or 'Imagicle Wall-Clock Is Panel TZ' if calls are shifted +2.5h/+3.5h forward."
                infoExampleFa="ابتدا روی «تشخیص خودکار» بگذارید؛ اگر ساعت تماس‌ها ۳:۳۰ عقب‌تر بود گزینه «مبدا UTC است» و اگر ۳:۳۰ یا ۲:۳۰ جلوتر بود گزینه «مبدا مستقیماً تهران است» را انتخاب و ذخیره کنید تا بازخوانی کامل انجام شود."
              />
            </div>

            <div className="flex items-center gap-2 ms-auto">
              <button
                type="button"
                onClick={() => void handleSaveSyncSettings()}
                disabled={savingSyncSettings}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingSyncSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isEn ? 'Save Schedule' : 'ذخیره تنظیمات'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSyncSettingsBar(false)}
                className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  isLightMode ? 'border-slate-300 text-slate-700' : 'border-slate-700 text-slate-300'
                }`}
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
            </div>
          </div>
        )}

        {/* Optional Custom CDR Endpoint Bar */}
        {showEndpointOverrideBar && (
          <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs ${subSurface}`}>
            <span className="font-semibold shrink-0">
              {isEn ? 'Custom Imagicle CDR Endpoint:' : 'مسیر سفارشی اندپوینت CDR ایمجیکل:'}
            </span>
            <input
              type="text"
              value={endpointDraft}
              onChange={(e) => setEndpointDraft(e.target.value)}
              placeholder="/fw/Apps/CallAnalytics/WebAPI/Calls"
              dir="ltr"
              className={`${inputCls} font-mono flex-1`}
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const clean = endpointDraft.trim();
                  setImagicleSelection({ endpointOverride: clean });
                  if (cacheState.selectedConnectorId) {
                    void fetchImagicleOverviewBucket({
                      connectorId: cacheState.selectedConnectorId,
                      range: cacheState.timeRange,
                      from: cacheState.customFrom,
                      to: cacheState.customTo,
                      endpointOverride: clean,
                      forceRefresh: true,
                    });
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
              >
                {isEn ? 'Apply & Fetch' : 'اعمال و دریافت'}
              </button>
              {cacheState.endpointOverride && (
                <button
                  type="button"
                  onClick={() => {
                    setEndpointDraft('');
                    setImagicleSelection({ endpointOverride: '' });
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border cursor-pointer ${subSurface}`}
                >
                  {isEn ? 'Reset Auto-Probe' : 'بازگشت به تشخیص خودکار'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quick Global Search & Filter Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-4 relative">
            <Search className={`w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 ${mutedCls}`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setImagicleSelection({ searchQuery: e.target.value })}
              placeholder={
                isEn
                  ? 'Search user, extension, phone number, department...'
                  : 'جستجوی نام کاربر، داخلی، شماره خارجی یا واحد سازمانی...'
              }
              className={`${inputCls} w-full ps-9`}
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label={isEn ? 'Department Filter' : 'فیلتر واحد سازمانی'}
              value={selectedDepartment}
              onChange={(e) => setImagicleSelection({ selectedDepartment: e.target.value })}
              className={`${inputCls} w-full`}
            >
              <option value="">{isEn ? 'All Departments' : 'همه واحدها'}</option>
              {(baseSnapshot?.departmentStats || snapshot?.departmentStats || []).map((d) => (
                <option key={d.department} value={d.department}>
                  {d.department} ({d.totalCalls})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label={isEn ? 'Direction Filter' : 'فیلتر جهت تماس'}
              value={directionFilter}
              onChange={(e) =>
                setImagicleSelection({
                  directionFilter: e.target.value as ImagicleDirectionFilter,
                })
              }
              className={`${inputCls} w-full`}
            >
              <option value="all">{isEn ? 'All Directions' : 'همه مسیرها'}</option>
              <option value="internal">{isEn ? 'Internal (Ext ↔ Ext)' : 'داخلی سازمان'}</option>
              <option value="outbound">{isEn ? 'Outbound External' : 'خروجی بیرون سازمان'}</option>
              <option value="inbound">{isEn ? 'Inbound Calls' : 'تماس‌های ورودی'}</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label={isEn ? 'Call Status Filter' : 'فیلتر وضعیت پاسخ'}
              value={statusFilter}
              onChange={(e) =>
                setImagicleSelection({
                  statusFilter: e.target.value as ImagicleStatusFilter,
                })
              }
              className={`${inputCls} w-full`}
            >
              <option value="all">{isEn ? 'All Call Statuses' : 'همه وضعیت‌ها'}</option>
              <option value="answered">{isEn ? 'Answered Only' : 'فقط پاسخ‌داده‌شده'}</option>
              <option value="missed">{isEn ? 'Missed / Unanswered' : 'فقط بی‌پاسخ'}</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <SearchableUserDropdown
              ariaLabel={isEn ? 'Inspect Single User' : 'انتخاب و بررسی تک‌کاربر'}
              users={snapshot?.users || baseSnapshot?.users || []}
              selectedKey=""
              onSelect={(userKey) => openUserInspector(userKey)}
              isLightMode={isLightMode}
              isEn={isEn}
              placeholder={
                isEn
                  ? `Inspect User (${(snapshot?.users || baseSnapshot?.users || []).length})...`
                  : `انتخاب و بررسی تک‌کاربر (${(snapshot?.users || baseSnapshot?.users || []).length})...`
              }
              className="w-full"
            />
          </div>
        </div>

        {(selectedDepartment || searchQuery || directionFilter !== 'all' || statusFilter !== 'all') && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
            <div className={`flex flex-wrap items-center gap-2 ${mutedCls}`}>
              <Filter className="w-3.5 h-3.5 text-sky-500" />
              <span>
                {isEn
                  ? 'Active filters applied across all KPIs, trends, charts, leaderboards, users & call log'
                  : 'فیلتر فعال روی تمام شاخص‌ها، نمودارهای روزانه/هفتگی/ساعتی، رتبه‌بندی‌ها، واحدها و ریز مکالمات اعمال شده است'}
              </span>
              {selectedDepartment && (
                <span className="font-semibold text-sky-500">· {selectedDepartment}</span>
              )}
              {isFilteredFetching && (
                <span className="inline-flex items-center gap-1 text-sky-500 font-medium">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{isEn ? 'Recalculating full dataset...' : 'در حال محاسبه روی کل رکوردها...'}</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setImagicleSelection({
                  selectedDepartment: '',
                  searchQuery: '',
                  directionFilter: 'all',
                  statusFilter: 'all',
                });
              }}
              className="text-sky-500 hover:underline font-semibold cursor-pointer"
            >
              {isEn ? 'Clear All Filters' : 'پاک‌کردن فیلترها'}
            </button>
          </div>
        )}
      </div>

      {/* Export / Error Feedback */}
      {(exportError || cacheState.connectorsErrorEn || activeBucket?.errorEn) && (
        <div
          className={`rounded-2xl border p-4 flex items-start justify-between gap-3 text-xs ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-rose-950/35 border-rose-500/35 text-rose-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">
                {isEn ? 'Imagicle Connection / Request Issue' : 'خطا در ارتباط یا دریافت داده از Imagicle'}
              </div>
              <div>
                {exportError ||
                  (isEn
                    ? cacheState.connectorsErrorEn || activeBucket?.errorEn
                    : cacheState.connectorsErrorFa || activeBucket?.errorFa)}
              </div>
            </div>
          </div>
          {exportError && (
            <button
              type="button"
              onClick={() => setExportError(null)}
              className="p-1 rounded hover:bg-black/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* No Imagicle Connector Empty State */}
      {cacheState.connectorsLoaded && cacheState.connectors.length === 0 && !cacheState.connectorsLoading && (
        <div className={`rounded-2xl border p-8 sm:p-10 text-center space-y-4 ${surfaceCard}`}>
          <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-500">
            <PhoneCall className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-xl mx-auto">
            <h2 className="text-base sm:text-lg font-bold">
              {isEn ? 'No Imagicle VoIP API Connector Configured' : 'هنوز هیچ API سروری برای Imagicle ثبت نشده است'}
            </h2>
            <p className={`text-xs leading-relaxed ${mutedCls}`}>
              {isEn
                ? 'Register your Imagicle server (rel. 2025.6.2 or any version) under Settings -> API Integrations with Provider "Imagicle UCX Suite / Call Analytics", test connectivity, and return here to explore live call analytics.'
                : 'ابتدا از مسیر تنظیمات -> تب API Integrations کانکتور سرور Imagicle خود (نسخه rel. 2025.6.2 یا هر نسخه دیگر) را با نوع سرویس Imagicle تعریف و تست کنید؛ سپس تمام آمار تماس‌ها و گزارش‌های کاربران در این صفحه نمایش داده خواهد شد.'}
            </p>
          </div>
          {onNavigateToApiSettings && (
            <button
              type="button"
              onClick={onNavigateToApiSettings}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{isEn ? 'Open API Integrations Settings' : 'ورود به تنظیمات API'}</span>
            </button>
          )}
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {isInitialLoading && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className={`h-28 rounded-2xl border p-4 animate-pulse ${surfaceCard}`} />
            ))}
          </div>
          <div className={`h-72 rounded-2xl border animate-pulse ${surfaceCard}`} />
        </div>
      )}

      {/* Endpoint Discovery Warning (e.g., server reachable but CDR API path non-standard or empty result) */}
      {snapshot && (snapshot.noEndpointMatched || (snapshot.summary.totalCalls === 0 && snapshot.diagnostics.length > 0)) && (
        <div
          className={`rounded-2xl border p-4 space-y-3 text-xs ${
            isLightMode
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-amber-950/30 border-amber-500/35 text-amber-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                {snapshot.noEndpointMatched
                  ? isEn
                    ? 'Connected to server, but no standard Imagicle REST/SOAP endpoint returned usable records. Review probe results below or configure a custom endpoint path.'
                    : 'ارتباط با سرور برقرار است اما هیچ‌یک از مسیرهای استاندارد REST یا SOAP ایمجیکل رکورد معتبری برنگرداندند. جدول نتیجه تست مسیرها را در زیر بررسی کنید.'
                  : isEn
                  ? 'Imagicle endpoint responded, but returned 0 matching records for the selected range. Review probe details below.'
                  : 'اندپوینت Imagicle پاسخ داد اما برای بازه انتخاب‌شده ۰ رکورد یافت شد. جزئیات تست اندپوینت‌ها را در زیر بررسی کنید.'}
              </span>
            </div>
          </div>

          {snapshot.diagnostics.length > 0 && (
            <div
              className={`p-3 rounded-xl border overflow-x-auto max-h-64 overflow-y-auto ${
                isLightMode ? 'bg-white/90 border-amber-200' : 'bg-slate-950/60 border-amber-500/20'
              }`}
            >
              <table className="w-full text-[11px] font-mono">
                <thead>
                  <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-600' : 'border-white/10 text-slate-300'}`}>
                    <th className="py-1.5 text-start">{isEn ? 'Category' : 'دسته'}</th>
                    <th className="py-1.5 text-start">{isEn ? 'Endpoint' : 'مسیر اندپوینت'}</th>
                    <th className="py-1.5 text-end">{isEn ? 'HTTP' : 'کد HTTP'}</th>
                    <th className="py-1.5 text-end">{isEn ? 'Records' : 'رکورد'}</th>
                    <th className="py-1.5 text-end">{isEn ? 'Latency' : 'تاخیر'}</th>
                    <th className="py-1.5 text-start ps-3">{isEn ? 'Result / Error' : 'نتیجه / خطا'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/20">
                  {snapshot.diagnostics.map((d: ImagicleEndpointDiagnostic, idx: number) => (
                    <tr key={`inline-diag-${d.endpoint}-${idx}`}>
                      <td className="py-1.5">{d.category}</td>
                      <td className="py-1.5" dir="ltr">{d.endpoint}</td>
                      <td className={`py-1.5 text-end ${d.ok ? 'text-emerald-500 font-bold' : 'text-rose-500'}`}>
                        {d.httpCode ?? 'ERR'}
                      </td>
                      <td className="py-1.5 text-end tabular-nums">{d.recordCount}</td>
                      <td className="py-1.5 text-end tabular-nums">{d.latencyMs}ms</td>
                      <td className="py-1.5 ps-3">{d.ok ? 'OK' : d.error || (isEn ? 'Failed' : 'ناموفق')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Aggregated Summary-Only Operation Notice */}
      {snapshot && snapshot.isSummaryOnly && snapshot.recentCalls.length === 0 && snapshot.summary.totalCalls > 0 && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-2.5 text-xs ${
            isLightMode
              ? 'bg-sky-50 border-sky-200 text-sky-950'
              : 'bg-sky-950/30 border-sky-500/35 text-sky-100'
          }`}
        >
          <Activity className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">
              {isEn
                ? 'Aggregated Group / User Summary Loaded (No Per-Call Timestamps)'
                : 'داده‌های تجمیعی گروه/کاربر از سرویس SOAP دریافت شد (بدون ریز زمانی مکالمات)'}
            </div>
            <p className="opacity-90 leading-relaxed">
              {isEn
                ? 'The configured Imagicle SOAP operation returned aggregated summary counters (e.g., WsGetGroupQueryByCondition / WsGetUserQueryByCondition). Organization totals, department breakdown, and rankings are populated from live data; hourly/weekly call-time charts and individual CDR rows require a per-call endpoint such as WsGetCallListByCondition or CallAnalytics REST.'
                : 'عملیات SOAP پیکربندی‌شده آمار تجمیعی گروه‌ها یا کاربران (مانند WsGetGroupQueryByCondition یا WsGetUserQueryByCondition) را برگردانده است. شاخص‌های کل سازمان، تفکیک دپارتمان‌ها و رتبه‌بندی از داده‌های واقعی پر شده‌اند؛ برای نمودارهای ساعتی/هفتگی و ریز مکالمات، اندپوینت مبتنی بر تماس مانند WsGetCallListByCondition یا CallAnalytics REST مورد نیاز است.'}
            </p>
          </div>
        </div>
      )}

      {/* Main Analytics Content */}
      {snapshot && (
        <>
          {/* 6 Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className={`rounded-2xl border p-4 space-y-1.5 ${surfaceCard}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${mutedCls}`}>
                <span>{isEn ? 'Total Organization Calls' : 'کل تماس‌های سازمان'}</span>
                <PhoneCall className="w-4 h-4 text-sky-500" />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums">
                {snapshot.summary.totalCalls.toLocaleString()}
              </div>
              <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                {snapshot.summary.uniqueUsersCount} {isEn ? 'users' : 'کاربر'} · {snapshot.summary.uniqueDepartmentsCount} {isEn ? 'depts' : 'واحد'}
              </div>
            </div>

            <div className={`rounded-2xl border p-4 space-y-1.5 ${surfaceCard}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${mutedCls}`}>
                <span>{isEn ? 'Answered vs. Missed' : 'پاسخ‌داده‌شده / بی‌پاسخ'}</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-emerald-500">
                  {snapshot.summary.answerRatePct}%
                </span>
                <span className="text-xs font-mono tabular-nums text-rose-500 font-semibold">
                  ({snapshot.summary.missedCalls.toLocaleString()} {isEn ? 'missed' : 'بی‌پاسخ'})
                </span>
              </div>
              <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                {snapshot.summary.answeredCalls.toLocaleString()} {isEn ? 'answered' : 'موفق'} · {snapshot.summary.missedRatePct}% {isEn ? 'unanswered' : 'عدم پاسخ'}
              </div>
            </div>

            <div className={`rounded-2xl border p-4 space-y-1.5 ${surfaceCard}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${mutedCls}`}>
                <span>{isEn ? 'Total Talk Time' : 'مجموع زمان مکالمه'}</span>
                <Clock className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="text-xl font-bold font-mono tabular-nums truncate">
                {formatDuration(snapshot.summary.totalDurationSec, isEn)}
              </div>
              <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                {isEn ? 'Avg' : 'میانگین'}: {formatDuration(snapshot.summary.avgDurationSec, isEn)} · {isEn ? 'Max' : 'طولانی‌ترین'}: {formatDuration(snapshot.summary.maxDurationSec, isEn)}
              </div>
            </div>

            <div className={`rounded-2xl border p-4 space-y-1.5 ${surfaceCard}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${mutedCls}`}>
                <span>{isEn ? 'Internal vs. External' : 'تماس داخلی / بیرون سازمان'}</span>
                <PhoneForwarded className="w-4 h-4 text-violet-500" />
              </div>
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-xl font-bold text-sky-500">
                  {snapshot.summary.internalCalls.toLocaleString()}
                </span>
                <span className={mutedCls}>/</span>
                <span className="text-xl font-bold text-violet-500">
                  {snapshot.summary.externalCalls.toLocaleString()}
                </span>
              </div>
              <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                {isEn ? 'Out' : 'خروجی'}: {snapshot.summary.externalOutboundCalls.toLocaleString()} · {isEn ? 'In' : 'ورودی'}: {snapshot.summary.externalInboundCalls.toLocaleString()}
              </div>
            </div>

            <div className={`rounded-2xl border p-4 space-y-1.5 ${surfaceCard}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${mutedCls}`}>
                <span>{isEn ? 'Busiest Peak Week' : 'شلوغ‌ترین هفته (اوج تماس)'}</span>
                <Calendar className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-500">
                {snapshot.summary.peakWeek ? snapshot.summary.peakWeek.weekKey : '—'}
              </div>
              <div className={`text-[11px] font-mono tabular-nums truncate ${mutedCls}`}>
                {snapshot.summary.peakWeek
                  ? `${snapshot.summary.peakWeek.totalCalls.toLocaleString()} ${isEn ? 'calls' : 'تماس'} · ${snapshot.summary.peakWeek.startDate}`
                  : isEn
                  ? 'No weekly buckets'
                  : 'بدون داده هفتگی'}
              </div>
            </div>

            <div className={`rounded-2xl border p-4 space-y-1.5 ${surfaceCard}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${mutedCls}`}>
                <span>{isEn ? 'Peak Call Hour' : 'ساعت اوج تماس‌ها'}</span>
                <TrendingUp className="w-4 h-4 text-cyan-500" />
              </div>
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-cyan-500" dir="ltr">
                {effectiveHourlyView.peakHour ? effectiveHourlyView.peakHour.rangeLabel : '—'}
              </div>
              <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                {effectiveHourlyView.peakHour
                  ? `${effectiveHourlyView.peakHour.totalCalls.toLocaleString()} ${isEn ? 'calls in hour' : 'تماس در این ساعت'}`
                  : snapshot.summary.totalCost > 0
                  ? `${isEn ? 'Cost:' : 'هزینه:'} ${snapshot.summary.totalCost.toFixed(2)}`
                  : isEn
                  ? '24h hourly window'
                  : 'الگوی ۲۴ ساعته'}
              </div>
            </div>
          </div>

          {/* Call Workload Engineering (Person-Hours, Person-Days & FTE Equivalent) */}
          <ImagicleWorkloadEngineeringCard
            snapshot={snapshot}
            baseSnapshot={baseSnapshot}
            selectedDepartment={selectedDepartment}
            onSelectDepartment={(dept) => setImagicleSelection({ selectedDepartment: dept })}
            onInspectUser={openUserInspector}
            config={workloadConfig}
            onChangeConfig={handleUpdateWorkloadConfig}
            isLightMode={isLightMode}
            isEn={isEn}
            formatDuration={formatDuration}
          />

          {/* Weekly Volume Chart + Busiest Weeks Ranking */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className={`xl:col-span-8 rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold">
                    {isEn ? 'Weekly Call Volume & Peak Detection' : 'نمودار هفتگی تماس‌ها و شناسایی هفته‌های اوج'}
                  </h2>
                  <p className={`text-xs ${mutedCls}`}>
                    {isEn
                      ? 'ISO weekly call volume highlighting highest-traffic weeks and missed call share.'
                      : 'توزیع تماس‌ها به تفکیک هفته همراه با برجسته‌سازی هفته‌های پرترافیک و سهم تماس‌های بی‌پاسخ.'}
                  </p>
                </div>
                <div className={`flex items-center gap-1 p-1 rounded-xl border ${subSurface}`}>
                  <button
                    type="button"
                    onClick={() => setWeeklyChartMode('bar')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${
                      weeklyChartMode === 'bar'
                        ? 'bg-sky-600 text-white'
                        : isLightMode
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Bar' : 'میله‌ای'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeeklyChartMode('line')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${
                      weeklyChartMode === 'line'
                        ? 'bg-sky-600 text-white'
                        : isLightMode
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <LineChartIcon className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Line' : 'خطی'}</span>
                  </button>
                </div>
              </div>

              <InteractiveCallTrendChart
                points={weeklyChartPoints}
                mode={weeklyChartMode}
                isLightMode={isLightMode}
                isEn={isEn}
                emptyText={isEn ? 'No weekly call records available in this date window.' : 'در این بازه زمانی داده هفتگی یافت نشد.'}
              />
            </div>

            {/* Busiest Weeks Ranking Table */}
            <div className={`xl:col-span-4 rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
              <div>
                <h2 className="text-sm sm:text-base font-bold">
                  {isEn ? 'Highest Volume Weeks (Ranked)' : 'رتبه‌بندی پرکارترین هفته‌ها'}
                </h2>
                <p className={`text-xs ${mutedCls}`}>
                  {isEn ? 'Weeks sorted from highest total calls' : 'مرتب‌سازی‌شده از بیشترین تعداد تماس'}
                </p>
              </div>
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                      <th className="py-2 text-start font-semibold">#</th>
                      <th className="py-2 text-start font-semibold">{isEn ? 'Week' : 'هفته'}</th>
                      <th className="py-2 text-end font-semibold">{isEn ? 'Calls' : 'تماس'}</th>
                      <th className="py-2 text-end font-semibold">{isEn ? 'Missed' : 'بی‌پاسخ'}</th>
                      <th className="py-2 text-end font-semibold">{isEn ? 'Duration' : 'مدت'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/20">
                    {rankedWeeks.length === 0 ? (
                      <tr>
                        <td colSpan={5} className={`py-6 text-center ${mutedCls}`}>
                          {isEn ? 'No weekly data' : 'داده هفتگی موجود نیست'}
                        </td>
                      </tr>
                    ) : (
                      rankedWeeks.map((w: ImagicleWeeklyPoint) => (
                        <tr
                          key={w.weekKey}
                          className={
                            w.isPeakWeek
                              ? isLightMode
                                ? 'bg-sky-50/90 font-semibold'
                                : 'bg-sky-500/10 font-semibold'
                              : ''
                          }
                        >
                          <td className="py-2 font-mono tabular-nums">{w.rank}</td>
                          <td className="py-2">
                            <div className="font-mono text-xs">{w.weekKey}</div>
                            <div className={`text-[10px] font-mono ${mutedCls}`}>
                              {w.startDate} .. {w.endDate}
                            </div>
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums font-bold text-sky-500">
                            {w.totalCalls.toLocaleString()}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums text-rose-500">
                            {w.missedCalls.toLocaleString()}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums">
                            {formatDuration(w.totalDurationSec, isEn)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Daily Trend + 24h Distribution & Duration Buckets */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className={`xl:col-span-7 rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold">
                    {isEn ? 'Daily Call Traffic Trend' : 'روند روزانه تماس‌ها'}
                  </h2>
                  <p className={`text-xs ${mutedCls}`}>
                    {isEn ? 'Switch cleanly between Line and Bar view.' : 'قابل نمایش به‌صورت نمودار خطی و میله‌ای'}
                  </p>
                </div>
                <div className={`flex items-center gap-1 p-1 rounded-xl border ${subSurface}`}>
                  <button
                    type="button"
                    onClick={() => setDailyChartMode('line')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      dailyChartMode === 'line' ? 'bg-sky-600 text-white' : ''
                    }`}
                  >
                    <LineChartIcon className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Line' : 'خطی'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDailyChartMode('bar')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      dailyChartMode === 'bar' ? 'bg-sky-600 text-white' : ''
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Bar' : 'میله‌ای'}</span>
                  </button>
                </div>
              </div>
              <InteractiveCallTrendChart
                points={dailyChartPoints}
                mode={dailyChartMode}
                isLightMode={isLightMode}
                isEn={isEn}
                emptyText={isEn ? 'No daily records in selected period.' : 'داده روزانه ثبت نشده است.'}
              />
            </div>

            {/* 24h Hourly + Duration Distribution */}
            <div
              ref={hourlyDurationCardRef}
              className={`xl:col-span-5 rounded-2xl border p-5 space-y-4 ${surfaceCard}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold">
                    {isEn ? '24h Hourly Load & Call Length Distribution' : 'الگوی ساعتی ۲۴ ساعته و بازه‌های زمان مکالمه'}
                  </h2>
                  {panelTzLabel && (
                    <span
                      dir="ltr"
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-md border ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-slate-950/70 border-slate-700 text-slate-300'
                      }`}
                    >
                      {panelTzLabel}
                    </span>
                  )}
                </div>
                <p className={`text-xs ${mutedCls}`}>
                  {isEn
                    ? 'Hover bars for summary · Click any 24h bar for call log report or any duration card for personnel & export'
                    : 'برای جزئیات هاور کنید · روی میله‌های ساعتی برای لیست تماس‌ها یا روی بازه‌های مدت مکالمه برای نفرات و خروجی کلیک کنید'}
                </p>
              </div>

              {/* 24h compact bars (always LTR chronological 00:00 -> 23:00 regardless of RTL UI) */}
              <div className="space-y-1.5">
                <div dir="ltr" className="h-28 flex items-end gap-1 pt-2">
                  {(() => {
                    const maxH = Math.max(1, ...effectiveHourlyView.buckets.map((h) => h.totalCalls));
                    return effectiveHourlyView.buckets.map((h) => {
                      const pct = Math.max(4, Math.round((h.totalCalls / maxH) * 100));
                      const isPeak = effectiveHourlyView.peakHour?.hour === h.hour && h.totalCalls > 0;
                      const isBarHovered =
                        hoveredChartTip?.kind === 'hour' && hoveredChartTip.bucket.hour === h.hour;
                      const showTip = (el: HTMLElement) => {
                        const rect = el.getBoundingClientRect();
                        setHoveredChartTip({
                          kind: 'hour',
                          bucket: h,
                          isPeak,
                          anchorRect: {
                            top: rect.top,
                            bottom: rect.bottom,
                            left: rect.left,
                            right: rect.right,
                            width: rect.width,
                          },
                        });
                      };
                      return (
                        <div
                          key={h.hour}
                          role="button"
                          tabIndex={0}
                          aria-label={`${h.label}: ${h.totalCalls} ${isEn ? 'calls' : 'تماس'} (${h.missedCalls} ${isEn ? 'missed' : 'بی‌پاسخ'}) — ${isEn ? 'click to view hourly call report' : 'کلیک برای مشاهده گزارش تماس‌های این ساعت'}`}
                          onClick={() => openHourBucketModal(h.hour)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openHourBucketModal(h.hour);
                            }
                          }}
                          onMouseEnter={(e) => showTip(e.currentTarget)}
                          onMouseMove={(e) => showTip(e.currentTarget)}
                          onMouseLeave={() => setHoveredChartTip(null)}
                          onFocus={(e) => showTip(e.currentTarget)}
                          onBlur={() => setHoveredChartTip(null)}
                          className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer outline-none"
                        >
                          <div
                            style={{ height: `${h.totalCalls > 0 ? pct : 3}%` }}
                            className={`w-full rounded-t transition-all ${
                              isBarHovered
                                ? 'ring-2 ring-sky-400/70 brightness-110 ' +
                                  (isPeak ? 'bg-amber-500' : 'bg-sky-400')
                                : isPeak
                                ? 'bg-amber-500'
                                : h.totalCalls > 0
                                ? 'bg-sky-500/80 group-hover:bg-sky-400'
                                : isLightMode
                                ? 'bg-slate-200 group-hover:bg-slate-300'
                                : 'bg-slate-800 group-hover:bg-slate-700'
                            }`}
                          />
                        </div>
                      );
                    });
                  })()}
                </div>
                <div dir="ltr" className={`flex justify-between text-[10px] font-mono tabular-nums ${mutedCls}`}>
                  <span>00:00</span>
                  <span>06:00</span>
                  <span>12:00</span>
                  <span>18:00</span>
                  <span>23:00</span>
                </div>
              </div>

              {/* Duration buckets (Interactive: hover tooltip + click for full personnel list & export) */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <div className={`text-xs font-semibold ${mutedCls}`}>
                    {isEn ? 'Talk Duration Distribution' : 'توزیع مدت مکالمات'}
                  </div>
                  <div className="text-[11px] text-sky-500 font-medium">
                    {isEn ? 'Click a range for users' : 'کلیک برای لیست نفرات'}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {snapshot.durationBuckets.map((b) => {
                    const label = getDurationBucketShortLabel(b.bucketKey, isEn);
                    const isHoveredDur =
                      hoveredChartTip?.kind === 'duration' &&
                      hoveredChartTip.bucket.bucketKey === b.bucketKey;
                    const showDurationTip = (el: HTMLElement) => {
                      const rect = el.getBoundingClientRect();
                      setHoveredChartTip({
                        kind: 'duration',
                        bucket: b,
                        anchorRect: {
                          top: rect.top,
                          bottom: rect.bottom,
                          left: rect.left,
                          right: rect.right,
                          width: rect.width,
                        },
                      });
                    };
                    return (
                      <button
                        key={b.bucketKey}
                        type="button"
                        onClick={() => openDurationBucketModal(b.bucketKey)}
                        onMouseEnter={(e) => showDurationTip(e.currentTarget)}
                        onMouseMove={(e) => showDurationTip(e.currentTarget)}
                        onMouseLeave={() => setHoveredChartTip(null)}
                        onFocus={(e) => showDurationTip(e.currentTarget)}
                        onBlur={() => setHoveredChartTip(null)}
                        className={`p-2.5 rounded-xl border text-start transition cursor-pointer group ${subSurface} ${
                          isHoveredDur
                            ? 'border-indigo-500/70 ring-1 ring-indigo-500/30'
                            : 'hover:border-indigo-500/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs gap-1">
                          <span className="font-medium truncate group-hover:text-indigo-500 transition-colors">
                            {label}
                          </span>
                          <span className="font-mono tabular-nums font-bold shrink-0">{b.pct}%</span>
                        </div>
                        <div className={`mt-1.5 h-1.5 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                          <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, b.pct)}%` }} />
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                          <span className={`font-mono tabular-nums ${mutedCls}`}>
                            {b.count.toLocaleString()} {isEn ? 'calls' : 'تماس'}
                          </span>
                          <span className="text-sky-500 font-semibold opacity-80 group-hover:opacity-100 inline-flex items-center gap-0.5">
                            <Users className="w-3 h-3" />
                            <span>{isEn ? 'Users' : 'نفرات'}</span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Executive Leaderboards (Most Called, Top Internal Callers, Top External Callers, Highest Missed Ratio) */}
          <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCard}`}>
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold">
                  {isEn
                    ? 'User Performance Leaderboards (Click Any User for 360° Report)'
                    : 'رتبه‌بندی عملکرد کاربران (برای مشاهده گزارش کامل و خروجی روی کاربر کلیک کنید)'}
                </h2>
                <p className={`text-xs ${mutedCls}`}>
                  {isEn
                    ? 'Compare who receives the most calls, places the most internal or external calls, and has the highest unanswered ratio.'
                    : 'مقایسه پرمخاطب‌ترین افراد، بیشترین تماس داخلی و برون‌سازمانی و بیشترین درصد بی‌پاسخ نسبت به تماس‌های ورودی.'}
                </p>
              </div>

              <div
                className={`pt-2.5 border-t flex flex-wrap items-center gap-2 ${
                  isLightMode ? 'border-slate-200/80' : 'border-white/10'
                }`}
              >
                <div className={`flex flex-wrap items-center gap-1 p-1 rounded-xl border ${subSurface}`}>
                  {(
                    [
                      {
                        id: 'callees',
                        icon: PhoneIncoming,
                        en: 'Most Called (Inbound)',
                        fa: 'بیشترین تماس دریافتی',
                      },
                      {
                        id: 'internal',
                        icon: Users,
                        en: 'Top Internal Callers',
                        fa: 'بیشترین تماس داخلی',
                      },
                      {
                        id: 'external',
                        icon: PhoneOutgoing,
                        en: 'Top External Callers',
                        fa: 'بیشترین تماس بیرون سازمان',
                      },
                      {
                        id: 'missed',
                        icon: PhoneMissed,
                        en: 'Highest Missed Ratio',
                        fa: 'بیشترین نرخ بی‌پاسخ',
                      },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = leaderboardTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setLeaderboardTab(t.id);
                          setUserLeaderboardSort(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                          active
                            ? t.id === 'missed'
                              ? 'bg-rose-600 text-white'
                              : 'bg-sky-600 text-white'
                            : isLightMode
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{isEn ? t.en : t.fa}</span>
                      </button>
                    );
                  })}
                </div>

                {leaderboardTab === 'missed' && (
                  <select
                    aria-label={isEn ? 'Minimum incoming calls' : 'حداقل تماس ورودی'}
                    value={minMissedDenominator}
                    onChange={(e) => setMinMissedDenominator(Number(e.target.value) || 1)}
                    className={inputCls}
                  >
                    <option value={1}>{isEn ? 'Min Inbound ≥ 1' : 'حداقل ورودی ≥ ۱'}</option>
                    <option value={2}>{isEn ? 'Min Inbound ≥ 2' : 'حداقل ورودی ≥ ۲'}</option>
                    <option value={5}>{isEn ? 'Min Inbound ≥ 5' : 'حداقل ورودی ≥ ۵'}</option>
                    <option value={10}>{isEn ? 'Min Inbound ≥ 10' : 'حداقل ورودی ≥ ۱۰'}</option>
                  </select>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                    <th className="py-2.5 text-start font-semibold">#</th>
                    <th className="py-2.5 text-start font-semibold">
                      <button type="button" onClick={() => toggleUserLeaderboardSort('displayName')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'User / Extension' : 'کاربر و داخلی'}
                        {renderSortChevron(userLeaderboardSort?.key === 'displayName', Boolean(userLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-start font-semibold">
                      <button type="button" onClick={() => toggleUserLeaderboardSort('department')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Department' : 'واحد'}
                        {renderSortChevron(userLeaderboardSort?.key === 'department', Boolean(userLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleUserLeaderboardSort('inboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Inbound Total' : 'کل ورودی'}
                        {renderSortChevron(userLeaderboardSort?.key === 'inboundCalls', Boolean(userLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleUserLeaderboardSort('answeredInboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Answered' : 'پاسخ‌داده‌شده'}
                        {renderSortChevron(userLeaderboardSort?.key === 'answeredInboundCalls', Boolean(userLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleUserLeaderboardSort('missedInboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Missed (Ratio)' : 'بی‌پاسخ (نرخ)'}
                        {renderSortChevron(userLeaderboardSort?.key === 'missedInboundCalls', Boolean(userLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleUserLeaderboardSort('internalOutboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Internal Placed' : 'تماس داخلی گرفته'}
                        {renderSortChevron(userLeaderboardSort?.key === 'internalOutboundCalls', Boolean(userLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleUserLeaderboardSort('externalOutboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'External Placed' : 'تماس بیرون گرفته'}
                        {renderSortChevron(userLeaderboardSort?.key === 'externalOutboundCalls', Boolean(userLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleUserLeaderboardSort('totalDurationSec')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Talk Duration' : 'زمان مکالمه'}
                        {renderSortChevron(userLeaderboardSort?.key === 'totalDurationSec', Boolean(userLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">{isEn ? 'Inspect' : 'بررسی'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/20">
                  {activeLeaderboardRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className={`py-8 text-center ${mutedCls}`}>
                        {isEn ? 'No matching users in this leaderboard view.' : 'کاربری با این شرایط در این رتبه‌بندی یافت نشد.'}
                      </td>
                    </tr>
                  ) : (
                    activeLeaderboardRows.map((u, idx) => (
                      <tr
                        key={u.key}
                        onClick={() => openUserInspector(u.key)}
                        className={`cursor-pointer transition ${
                          isLightMode ? 'hover:bg-sky-50/70' : 'hover:bg-white/5'
                        }`}
                      >
                        <td className="py-2.5 font-mono tabular-nums font-semibold">{idx + 1}</td>
                        <td className="py-2.5">
                          <div className="font-semibold">{u.displayName}</div>
                          <div className={`text-[11px] font-mono ${mutedCls}`}>
                            {u.primaryExtension || u.username || u.key}
                          </div>
                        </td>
                        <td className="py-2.5">{u.department}</td>
                        <td className="py-2.5 text-end font-mono tabular-nums font-bold text-sky-500">
                          {u.inboundCalls.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-end font-mono tabular-nums text-emerald-500">
                          {u.answeredInboundCalls.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-end font-mono tabular-nums">
                          <span className={u.missedInboundCalls > 0 ? 'text-rose-500 font-semibold' : mutedCls}>
                            {u.missedInboundCalls.toLocaleString()} ({u.missedRatePct}%)
                          </span>
                        </td>
                        <td className="py-2.5 text-end font-mono tabular-nums text-indigo-500 font-semibold">
                          {u.internalOutboundCalls.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-end font-mono tabular-nums text-violet-500 font-semibold">
                          {u.externalOutboundCalls.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-end font-mono tabular-nums">
                          {formatDuration(u.totalDurationSec, isEn)}
                        </td>
                        <td className="py-2.5 text-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openUserInspector(u.key);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-500 text-[11px] font-semibold cursor-pointer"
                          >
                            {isEn ? 'Inspect 360°' : 'جزئیات کامل'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Department Performance Leaderboards */}
          <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCard}`}>
            <div className="flex flex-col gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-500 shrink-0" />
                  <h2 className="text-sm sm:text-base font-bold">
                    {isEn
                      ? 'Department Performance Leaderboards (Click Any Unit to Filter)'
                      : 'رتبه‌بندی عملکرد واحدهای سازمانی (برای فیلتر داشبورد روی واحد کلیک کنید)'}
                  </h2>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Department Performance Leaderboards' : 'رتبه‌بندی عملکرد واحدهای سازمانی'}
                    infoWhatEn="Ranks organizational departments side-by-side by total call volume, external inbound/outbound load, internal collaboration, missed-call ratio, and talk duration."
                    infoWhatFa="واحدهای سازمانی (Department) را بر اساس حجم کل تماس، تماس ورودی و خروجی بیرون سازمان، تماس‌های داخلی، نرخ بی‌پاسخ و مدت مکالمه رتبه‌بندی و مقایسه می‌کند."
                    infoWhyEn="Helps IT and management quickly identify overloaded teams, high missed-call departments, and top-performing units across the selected time window."
                    infoWhyFa="به مدیران کمک می‌کند واحدهای پرکار، بخش‌هایی با بیشترین تماس بی‌پاسخ و واحدهای دارای بیشترین حجم مکالمه را در بازه زمانی انتخابی به سرعت شناسایی کنند."
                    infoExampleEn="Switch to 'Highest Missed Ratio' with Min Calls ≥ 5 to pinpoint units needing call-queue or staffing attention."
                    infoExampleFa="با انتخاب تب «بیشترین نرخ بی‌پاسخ» و حداقل تماس ۵، واحدهایی که نیاز به بررسی صف تماس دارند بلافاصله مشخص می‌شوند."
                  />
                </div>
                <p className={`text-xs ${mutedCls}`}>
                  {isEn
                    ? 'Compare departmental call workload, answer efficiency, internal/external mix, and unanswered ratios.'
                    : 'مقایسه عملکرد واحدها بر اساس حجم کل تماس، نرخ پاسخ‌گویی، تماس‌های داخلی و برون‌سازمانی و درصد بی‌پاسخ.'}
                </p>
              </div>

              <div
                className={`pt-2.5 border-t flex flex-wrap items-center gap-2 ${
                  isLightMode ? 'border-slate-200/80' : 'border-white/10'
                }`}
              >
                <div className={`flex flex-wrap items-center gap-1 p-1 rounded-xl border ${subSurface}`}>
                  {(
                    [
                      {
                        id: 'total',
                        icon: BarChart3,
                        en: 'Most Active',
                        fa: 'پرتماس‌ترین واحدها',
                      },
                      {
                        id: 'inbound',
                        icon: PhoneIncoming,
                        en: 'Top Ext Inbound',
                        fa: 'بیشترین ورودی بیرون',
                      },
                      {
                        id: 'internal',
                        icon: Users,
                        en: 'Top Internal',
                        fa: 'بیشترین تماس داخلی',
                      },
                      {
                        id: 'external',
                        icon: PhoneOutgoing,
                        en: 'Top Ext Outbound',
                        fa: 'بیشترین خروجی بیرون',
                      },
                      {
                        id: 'inboundMissed',
                        icon: PhoneMissed,
                        en: 'Highest Inbound Missed',
                        fa: 'بیشترین نرخ بی‌پاسخ ورودی',
                      },
                      {
                        id: 'missed',
                        icon: PhoneMissed,
                        en: 'Highest Total Missed',
                        fa: 'بیشترین نرخ بی‌پاسخ کل',
                      },
                      {
                        id: 'duration',
                        icon: Clock,
                        en: 'Longest Talk Time',
                        fa: 'بیشترین مدت مکالمه',
                      },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = deptLeaderboardTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setDeptLeaderboardTab(t.id);
                          setDeptLeaderboardSort(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                          active
                            ? t.id === 'inboundMissed'
                              ? 'bg-pink-600 text-white'
                              : t.id === 'missed'
                                ? 'bg-rose-600 text-white'
                                : 'bg-sky-600 text-white'
                            : isLightMode
                              ? 'text-slate-600 hover:text-slate-900'
                              : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{isEn ? t.en : t.fa}</span>
                      </button>
                    );
                  })}
                </div>

                {(deptLeaderboardTab === 'missed' || deptLeaderboardTab === 'inboundMissed') && (
                  <select
                    aria-label={isEn ? 'Minimum department calls' : 'حداقل تماس واحد'}
                    value={minDeptMissedDenominator}
                    onChange={(e) => setMinDeptMissedDenominator(Number(e.target.value) || 1)}
                    className={inputCls}
                  >
                    <option value={1}>
                      {deptLeaderboardTab === 'inboundMissed'
                        ? isEn
                          ? 'Min Inbound ≥ 1'
                          : 'حداقل ورودی ≥ ۱'
                        : isEn
                          ? 'Min Calls ≥ 1'
                          : 'حداقل تماس ≥ ۱'}
                    </option>
                    <option value={2}>
                      {deptLeaderboardTab === 'inboundMissed'
                        ? isEn
                          ? 'Min Inbound ≥ 2'
                          : 'حداقل ورودی ≥ ۲'
                        : isEn
                          ? 'Min Calls ≥ 2'
                          : 'حداقل تماس ≥ ۲'}
                    </option>
                    <option value={5}>
                      {deptLeaderboardTab === 'inboundMissed'
                        ? isEn
                          ? 'Min Inbound ≥ 5'
                          : 'حداقل ورودی ≥ ۵'
                        : isEn
                          ? 'Min Calls ≥ 5'
                          : 'حداقل تماس ≥ ۵'}
                    </option>
                    <option value={10}>
                      {deptLeaderboardTab === 'inboundMissed'
                        ? isEn
                          ? 'Min Inbound ≥ 10'
                          : 'حداقل ورودی ≥ ۱۰'
                        : isEn
                          ? 'Min Calls ≥ 10'
                          : 'حداقل تماس ≥ ۱۰'}
                    </option>
                    <option value={20}>
                      {deptLeaderboardTab === 'inboundMissed'
                        ? isEn
                          ? 'Min Inbound ≥ 20'
                          : 'حداقل ورودی ≥ ۲۰'
                        : isEn
                          ? 'Min Calls ≥ 20'
                          : 'حداقل تماس ≥ ۲۰'}
                    </option>
                  </select>
                )}
              </div>

              {topInboundMissedDepartment && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs ${
                    isLightMode
                      ? 'bg-pink-50/70 border-pink-200 text-pink-950'
                      : 'bg-pink-500/10 border-pink-500/30 text-pink-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <PhoneMissed className="w-4 h-4 text-pink-500 shrink-0" />
                    <span className="font-semibold">
                      {isEn
                        ? 'Highest Inbound Missed-Call Rate (Calls Made to Unit):'
                        : 'بیشترین نرخ بی‌پاسخ در تماس‌های گرفته‌شده با واحدها:'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setImagicleSelection({
                          selectedDepartment:
                            selectedDepartment === topInboundMissedDepartment.department
                              ? ''
                              : topInboundMissedDepartment.department,
                        })
                      }
                      className="font-bold underline decoration-pink-500/60 hover:text-pink-600 dark:hover:text-pink-300 cursor-pointer"
                    >
                      {topInboundMissedDepartment.department}
                    </button>
                    <span className="font-mono tabular-nums font-bold text-pink-600 dark:text-pink-400">
                      {topInboundMissedDepartment.inboundMissedRatePct}%
                    </span>
                    <span className={`font-mono tabular-nums text-[11px] ${mutedCls}`}>
                      ({topInboundMissedDepartment.missedInboundCalls.toLocaleString()} /{' '}
                      {topInboundMissedDepartment.inboundCalls.toLocaleString()}{' '}
                      {isEn ? 'inbound calls' : 'تماس ورودی به واحد'})
                    </span>
                  </div>
                  {deptLeaderboardTab !== 'inboundMissed' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeptLeaderboardTab('inboundMissed');
                        setDeptLeaderboardSort(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        isLightMode
                          ? 'bg-pink-600 text-white hover:bg-pink-700'
                          : 'bg-pink-600 text-white hover:bg-pink-500'
                      }`}
                    >
                      {isEn ? 'View Ranking' : 'مشاهده رتبه‌بندی'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                    <th className="py-2.5 text-start font-semibold">#</th>
                    <th className="py-2.5 text-start font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('department')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Department' : 'واحد سازمانی'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'department', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('userCount')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Members' : 'اعضا'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'userCount', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('totalCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Total Calls' : 'کل تماس'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'totalCalls', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('answeredCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Answered (Rate)' : 'پاسخ‌داده‌شده (نرخ)'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'answeredCalls', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('inboundMissedRatePct')} className="cursor-pointer hover:text-pink-500 whitespace-nowrap">
                        {isEn ? 'Inbound Missed (Rate)' : 'بی‌پاسخ ورودی (نرخ)'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'inboundMissedRatePct', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('missedCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Total Missed (Ratio)' : 'کل بی‌پاسخ (نرخ)'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'missedCalls', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('internalCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Internal' : 'داخلی'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'internalCalls', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('externalOutboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Ext Out / In' : 'خروجی / ورودی بیرون'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'externalOutboundCalls', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('totalDurationSec')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Talk Duration' : 'زمان مکالمه'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'totalDurationSec', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-start font-semibold ps-3">
                      <button type="button" onClick={() => toggleDeptLeaderboardSort('topUserName')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Top User' : 'فعال‌ترین کاربر'}
                        {renderSortChevron(deptLeaderboardSort?.key === 'topUserName', Boolean(deptLeaderboardSort?.asc))}
                      </button>
                    </th>
                    <th className="py-2.5 text-end font-semibold">{isEn ? 'Filter' : 'فیلتر'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/20">
                  {activeDepartmentLeaderboardRows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className={`py-8 text-center ${mutedCls}`}>
                        {isEn
                          ? 'No matching departments in this performance ranking.'
                          : 'واحد سازمانی با این شرایط در این رتبه‌بندی یافت نشد.'}
                      </td>
                    </tr>
                  ) : (
                    activeDepartmentLeaderboardRows.map((d, idx) => {
                      const isSelected = selectedDepartment === d.department;
                      const isTopInboundMissed =
                        topInboundMissedDepartment?.department === d.department;
                      const answerRatePct =
                        d.totalCalls > 0 ? Math.round((d.answeredCalls / d.totalCalls) * 1000) / 10 : 0;
                      const metricVal = (item: typeof d) =>
                        deptLeaderboardTab === 'inboundMissed'
                          ? item.inboundMissedRatePct
                          : deptLeaderboardTab === 'missed'
                            ? item.missedRatePct
                            : deptLeaderboardTab === 'inbound'
                              ? item.externalInboundCalls
                              : deptLeaderboardTab === 'internal'
                                ? item.internalCalls
                                : deptLeaderboardTab === 'external'
                                  ? item.externalOutboundCalls
                                  : deptLeaderboardTab === 'duration'
                                    ? item.totalDurationSec
                                    : item.totalCalls;
                      const maxMetric = Math.max(
                        1,
                        ...activeDepartmentLeaderboardRows.map((row) => metricVal(row))
                      );
                      const barPct = Math.min(100, Math.round((metricVal(d) / maxMetric) * 100));
                      const rankCls =
                        idx === 0
                          ? isLightMode
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : idx === 1
                            ? isLightMode
                              ? 'bg-slate-200 text-slate-700 border-slate-300'
                              : 'bg-slate-500/25 text-slate-200 border-slate-400/40'
                            : idx === 2
                              ? isLightMode
                                ? 'bg-orange-100 text-orange-800 border-orange-300'
                                : 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                              : isLightMode
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-white/5 text-slate-400 border-white/10';
                      return (
                        <tr
                          key={d.department}
                          onClick={() =>
                            setImagicleSelection({
                              selectedDepartment: isSelected ? '' : d.department,
                            })
                          }
                          className={`cursor-pointer transition ${
                            isSelected
                              ? isLightMode
                                ? 'bg-sky-100/80'
                                : 'bg-sky-500/15'
                              : isLightMode
                                ? 'hover:bg-sky-50/70'
                                : 'hover:bg-white/5'
                          }`}
                        >
                          <td className="py-2.5">
                            <span
                              className={`inline-flex items-center justify-center min-w-[26px] px-1.5 py-0.5 rounded-md border font-mono tabular-nums text-[11px] font-bold ${rankCls}`}
                            >
                              {idx + 1}
                            </span>
                          </td>
                          <td className="py-2.5 min-w-[160px]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold">{d.department}</span>
                              {isTopInboundMissed && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                    isLightMode
                                      ? 'bg-pink-50 border-pink-200 text-pink-700'
                                      : 'bg-pink-500/15 border-pink-500/35 text-pink-300'
                                  }`}
                                >
                                  {isEn ? 'Peak In-Missed' : 'بیشترین بی‌پاسخ ورودی'}
                                </span>
                              )}
                            </div>
                            <div className={`mt-1 h-1.5 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                              <div
                                className={`h-full ${
                                  deptLeaderboardTab === 'inboundMissed'
                                    ? 'bg-pink-500'
                                    : deptLeaderboardTab === 'missed'
                                      ? 'bg-rose-500'
                                      : 'bg-sky-500'
                                }`}
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums">{d.userCount.toLocaleString()}</td>
                          <td className="py-2.5 text-end font-mono tabular-nums font-bold">
                            {d.totalCalls.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums text-emerald-500 font-medium">
                            {d.answeredCalls.toLocaleString()} ({answerRatePct}%)
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums whitespace-nowrap">
                            <span
                              className={
                                d.missedInboundCalls > 0
                                  ? 'text-pink-600 dark:text-pink-400 font-bold'
                                  : mutedCls
                              }
                            >
                              {d.inboundMissedRatePct}%
                            </span>
                            <div className={`text-[10px] ${mutedCls}`}>
                              {d.missedInboundCalls.toLocaleString()} / {d.inboundCalls.toLocaleString()}
                            </div>
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums">
                            <span className={d.missedCalls > 0 ? 'text-rose-500 font-semibold' : mutedCls}>
                              {d.missedCalls.toLocaleString()} ({d.missedRatePct}%)
                            </span>
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums text-sky-500 font-semibold">
                            {d.internalCalls.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums whitespace-nowrap">
                            <span className="text-violet-500 font-semibold">
                              {d.externalOutboundCalls.toLocaleString()}
                            </span>
                            <span className={mutedCls}> / </span>
                            <span className="text-emerald-500 font-semibold">
                              {d.externalInboundCalls.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2.5 text-end font-mono tabular-nums whitespace-nowrap">
                            <div>{formatDuration(d.totalDurationSec, isEn)}</div>
                            {d.avgDurationSec > 0 && (
                              <div className={`text-[10px] ${mutedCls}`}>
                                {isEn ? 'avg' : 'میانگین'} {formatDuration(d.avgDurationSec, isEn)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 ps-3">
                            {d.topUserKey ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openUserInspector(d.topUserKey);
                                }}
                                className="text-sky-500 hover:underline font-medium cursor-pointer"
                              >
                                {d.topUserName}
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2.5 text-end">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setImagicleSelection({
                                  selectedDepartment: isSelected ? '' : d.department,
                                });
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-500'
                                  : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-500'
                              }`}
                            >
                              {isSelected
                                ? isEn
                                  ? 'Clear Filter'
                                  : 'حذف فیلتر'
                                : isEn
                                ? 'Filter Unit'
                                : 'فیلتر واحد'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Department / Organizational Unit Breakdown + Top External Numbers */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className={`xl:col-span-8 rounded-2xl border p-5 space-y-4 ${surfaceCard}`}>
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-500" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold">
                      {isEn
                        ? `Department / Organizational Unit Analytics (${filteredDepartments.length})`
                        : `گزارش تماس‌ها بر اساس واحد سازمانی (Department) (${filteredDepartments.length})`}
                    </h2>
                    <p className={`text-xs ${mutedCls}`}>
                      {isEn ? 'Click a department row to filter all dashboard tables.' : 'با کلیک روی هر واحد، جداول داشبورد روی همان واحد فیلتر می‌شوند.'}
                    </p>
                  </div>
                </div>
                <div
                  className={`pt-2.5 border-t flex flex-wrap items-center gap-2 ${
                    isLightMode ? 'border-slate-200/80' : 'border-white/10'
                  }`}
                >
                  <div className="relative w-full sm:w-64">
                    <Search className={`w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedCls}`} />
                    <input
                      type="text"
                      value={departmentTableSearch}
                      onChange={(e) => setDepartmentTableSearch(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Search department or top user...'
                          : 'جستجوی نام واحد سازمانی یا کاربر...'
                      }
                      className={`${inputCls} w-full ps-8 pe-7 text-xs py-1.5`}
                    />
                    {departmentTableSearch && (
                      <button
                        type="button"
                        onClick={() => setDepartmentTableSearch('')}
                        aria-label={isEn ? 'Clear department search' : 'پاک کردن جستجوی واحد سازمانی'}
                        className={`absolute end-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-500/20 cursor-pointer ${mutedCls}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {selectedDepartment && (
                    <button
                      type="button"
                      onClick={() => setImagicleSelection({ selectedDepartment: '' })}
                      className="text-xs font-semibold text-sky-500 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {isEn ? 'Show All Departments' : 'نمایش همه واحدها'}
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                      <th className="py-2 text-start font-semibold">
                        <button type="button" onClick={() => toggleDeptTableSort('department')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Department' : 'واحد سازمانی'}
                          {renderSortChevron(deptTableSort.key === 'department', deptTableSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleDeptTableSort('userCount')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Users' : 'کاربران'}
                          {renderSortChevron(deptTableSort.key === 'userCount', deptTableSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleDeptTableSort('totalCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Total' : 'کل تماس'}
                          {renderSortChevron(deptTableSort.key === 'totalCalls', deptTableSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleDeptTableSort('internalCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Internal' : 'داخلی'}
                          {renderSortChevron(deptTableSort.key === 'internalCalls', deptTableSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleDeptTableSort('externalOutboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Ext Out' : 'خروجی بیرون'}
                          {renderSortChevron(deptTableSort.key === 'externalOutboundCalls', deptTableSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleDeptTableSort('externalInboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Ext In' : 'ورودی بیرون'}
                          {renderSortChevron(deptTableSort.key === 'externalInboundCalls', deptTableSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleDeptTableSort('missedRatePct')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Missed %' : 'بی‌پاسخ ٪'}
                          {renderSortChevron(deptTableSort.key === 'missedRatePct', deptTableSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleDeptTableSort('totalDurationSec')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Duration' : 'زمان مکالمه'}
                          {renderSortChevron(deptTableSort.key === 'totalDurationSec', deptTableSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-start font-semibold ps-3">
                        <button type="button" onClick={() => toggleDeptTableSort('topUserName')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Top User' : 'فعال‌ترین کاربر'}
                          {renderSortChevron(deptTableSort.key === 'topUserName', deptTableSort.asc)}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/20">
                    {filteredDepartments.length === 0 ? (
                      <tr>
                        <td colSpan={9} className={`py-8 text-center ${mutedCls}`}>
                          {departmentTableSearch || qLower
                            ? isEn
                              ? 'No departments match the current search.'
                              : 'واحد سازمانی مطابق با جستجوی شما یافت نشد.'
                            : isEn
                            ? 'No department records available'
                            : 'اطلاعات واحد سازمانی یافت نشد'}
                        </td>
                      </tr>
                    ) : (
                      filteredDepartments.map((d: ImagicleDepartmentSummary) => {
                        const isSelected = selectedDepartment === d.department;
                        const maxDept = Math.max(
                          1,
                          ...snapshot.departmentStats.map((item) => item.totalCalls || 0)
                        );
                        const barPct = Math.round((d.totalCalls / maxDept) * 100);
                        return (
                          <tr
                            key={d.department}
                            onClick={() =>
                              setImagicleSelection({
                                selectedDepartment: isSelected ? '' : d.department,
                              })
                            }
                            className={`cursor-pointer transition ${
                              isSelected
                                ? isLightMode
                                  ? 'bg-sky-100/80'
                                  : 'bg-sky-500/15'
                                : isLightMode
                                ? 'hover:bg-slate-50'
                                : 'hover:bg-white/5'
                            }`}
                          >
                            <td className="py-2.5 min-w-[160px]">
                              <div className="font-semibold">{d.department}</div>
                              <div className={`mt-1 h-1.5 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                                <div className="h-full bg-sky-500" style={{ width: `${barPct}%` }} />
                              </div>
                            </td>
                            <td className="py-2.5 text-end font-mono tabular-nums">{d.userCount}</td>
                            <td className="py-2.5 text-end font-mono tabular-nums font-bold">{d.totalCalls.toLocaleString()}</td>
                            <td className="py-2.5 text-end font-mono tabular-nums text-sky-500">{d.internalCalls.toLocaleString()}</td>
                            <td className="py-2.5 text-end font-mono tabular-nums text-violet-500">{d.externalOutboundCalls.toLocaleString()}</td>
                            <td className="py-2.5 text-end font-mono tabular-nums text-emerald-500">{d.externalInboundCalls.toLocaleString()}</td>
                            <td className="py-2.5 text-end font-mono tabular-nums text-rose-500">{d.missedRatePct}%</td>
                            <td className="py-2.5 text-end font-mono tabular-nums">{formatDuration(d.totalDurationSec, isEn)}</td>
                            <td className="py-2.5 ps-3">
                              {d.topUserKey ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openUserInspector(d.topUserKey);
                                  }}
                                  className="text-sky-500 hover:underline font-medium cursor-pointer"
                                >
                                  {d.topUserName}
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Top External Numbers */}
            <div className={`xl:col-span-4 rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
              <div>
                <h2 className="text-sm sm:text-base font-bold">
                  {isEn ? 'Most Contacted External Numbers' : 'پرتکرارترین شماره‌های بیرون سازمان'}
                </h2>
                <p className={`text-xs ${mutedCls}`}>
                  {isEn
                    ? 'Click any external number to see who called, talk durations, and full call log'
                    : 'برای مشاهده نفرات تماس‌گیرنده، زمان مکالمه و جزئیات کامل روی هر شماره کلیک کنید'}
                </p>
              </div>
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                      <th className="py-2 text-start font-semibold">
                        <button type="button" onClick={() => toggleExternalNumbersSort('number')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'External Number' : 'شماره خارجی'}
                          {renderSortChevron(externalNumbersSort.key === 'number', externalNumbersSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleExternalNumbersSort('totalCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Total' : 'کل'}
                          {renderSortChevron(externalNumbersSort.key === 'totalCalls', externalNumbersSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleExternalNumbersSort('outboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Out/In' : 'خروجی/ورودی'}
                          {renderSortChevron(externalNumbersSort.key === 'outboundCalls', externalNumbersSort.asc)}
                        </button>
                      </th>
                      <th className="py-2 text-end font-semibold">
                        <button type="button" onClick={() => toggleExternalNumbersSort('totalDurationSec')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                          {isEn ? 'Duration' : 'مدت'}
                          {renderSortChevron(externalNumbersSort.key === 'totalDurationSec', externalNumbersSort.asc)}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/20">
                    {sortedTopExternalNumbers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className={`py-8 text-center ${mutedCls}`}>
                          {isEn ? 'No external numbers recorded' : 'تماس برون‌سازمانی ثبت نشده است'}
                        </td>
                      </tr>
                    ) : (
                      sortedTopExternalNumbers.slice(0, 15).map((ext) => (
                        <tr
                          key={ext.number}
                          onClick={() => openExternalNumberModal(ext.number)}
                          title={
                            isEn
                              ? 'Click to view personnel and complete call details for this external number'
                              : 'برای مشاهده کاربران و جزئیات کامل تماس‌های این شماره کلیک کنید'
                          }
                          className={`cursor-pointer transition ${
                            isLightMode ? 'hover:bg-sky-50/80' : 'hover:bg-white/5'
                          }`}
                        >
                          <td className="py-2">
                            <div className="inline-flex items-center gap-1.5 font-mono font-semibold text-sky-500 hover:underline" dir="ltr">
                              <span>{ext.number}</span>
                              <ExternalLink className="w-3 h-3 opacity-70 shrink-0" />
                            </div>
                            {ext.label && ext.label !== ext.number && (
                              <div className={`text-[10px] truncate max-w-[160px] ${mutedCls}`}>{ext.label}</div>
                            )}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums font-bold">{ext.totalCalls}</td>
                          <td className="py-2 text-end font-mono tabular-nums">
                            <span className="text-violet-500">{ext.outboundCalls}</span>
                            <span className={mutedCls}> / </span>
                            <span className="text-emerald-500">{ext.inboundCalls}</span>
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums">
                            {formatDuration(ext.totalDurationSec, isEn)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Searchable All Users Directory */}
          <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold">
                  {isEn
                    ? `Organization Extensions & Users (${filteredUsers.length})`
                    : `فهرست کامل کاربران و داخلی‌ها (${filteredUsers.length})`}
                </h2>
                <p className={`text-xs ${mutedCls}`}>
                  {isEn
                    ? 'Sort by any column and click any user row to view complete personal call status & export.'
                    : 'با کلیک روی سرستون‌ها مرتب‌سازی کنید و برای مشاهده وضعیت کامل و خروجی یک کاربر روی ردیف او کلیک نمایید.'}
                </p>
              </div>
              <div
                className={`pt-2.5 border-t flex flex-wrap items-center gap-2 ${
                  isLightMode ? 'border-slate-200/80' : 'border-white/10'
                }`}
              >
                <div className="relative w-full sm:w-80">
                <Search className={`w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedCls}`} />
                <input
                  type="text"
                  value={usersTableSearch}
                  onChange={(e) => setUsersTableSearch(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search user, extension, department...'
                      : 'جستجوی نام کاربر، داخلی یا واحد...'
                  }
                  className={`${inputCls} w-full ps-8 pe-7 text-xs py-1.5`}
                />
                {usersTableSearch && (
                  <button
                    type="button"
                    onClick={() => setUsersTableSearch('')}
                    aria-label={isEn ? 'Clear users search' : 'پاک کردن جستجوی کاربران'}
                    className={`absolute end-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-500/20 cursor-pointer ${mutedCls}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                    <th className="py-2 text-start font-semibold">
                      <button type="button" onClick={() => toggleSort('displayName')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'User' : 'کاربر'}
                        {renderSortChevron(directorySortKey === 'displayName', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-start font-semibold">
                      <button type="button" onClick={() => toggleSort('primaryExtension')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Ext' : 'داخلی'}
                        {renderSortChevron(directorySortKey === 'primaryExtension', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-start font-semibold">
                      <button type="button" onClick={() => toggleSort('department')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Department' : 'واحد'}
                        {renderSortChevron(directorySortKey === 'department', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleSort('totalCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Total' : 'کل تماس'}
                        {renderSortChevron(directorySortKey === 'totalCalls', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleSort('inboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Inbound' : 'ورودی'}
                        {renderSortChevron(directorySortKey === 'inboundCalls', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleSort('missedInboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Missed' : 'بی‌پاسخ'}
                        {renderSortChevron(directorySortKey === 'missedInboundCalls', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleSort('missedRatePct')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Missed %' : 'نرخ بی‌پاسخ'}
                        {renderSortChevron(directorySortKey === 'missedRatePct', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleSort('internalOutboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Int Out' : 'خروجی داخلی'}
                        {renderSortChevron(directorySortKey === 'internalOutboundCalls', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleSort('externalOutboundCalls')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Ext Out' : 'خروجی بیرون'}
                        {renderSortChevron(directorySortKey === 'externalOutboundCalls', directorySortAsc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleSort('totalDurationSec')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Talk Time' : 'زمان مکالمه'}
                        {renderSortChevron(directorySortKey === 'totalDurationSec', directorySortAsc)}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/20">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={10} className={`py-8 text-center ${mutedCls}`}>
                        {usersTableSearch || qLower
                          ? isEn
                            ? 'No users or extensions match the current search.'
                            : 'کاربر یا داخلی مطابق با جستجوی شما یافت نشد.'
                          : isEn
                          ? 'No organization users recorded.'
                          : 'کاربری در فهرست ثبت نشده است.'}
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.slice(0, 120).map((u) => (
                      <tr
                        key={u.key}
                        onClick={() => openUserInspector(u.key)}
                        className={`cursor-pointer transition ${
                          isLightMode ? 'hover:bg-sky-50/70' : 'hover:bg-white/5'
                        }`}
                      >
                        <td className="py-2 font-semibold">{u.displayName}</td>
                        <td className="py-2 font-mono">{u.primaryExtension || '—'}</td>
                        <td className="py-2">{u.department}</td>
                        <td className="py-2 text-end font-mono tabular-nums font-bold">{u.totalCalls}</td>
                        <td className="py-2 text-end font-mono tabular-nums text-sky-500">{u.inboundCalls}</td>
                        <td className="py-2 text-end font-mono tabular-nums text-rose-500">{u.missedInboundCalls}</td>
                        <td className="py-2 text-end font-mono tabular-nums">{u.missedRatePct}%</td>
                        <td className="py-2 text-end font-mono tabular-nums text-indigo-500">{u.internalOutboundCalls}</td>
                        <td className="py-2 text-end font-mono tabular-nums text-violet-500">{u.externalOutboundCalls}</td>
                        <td className="py-2 text-end font-mono tabular-nums">{formatDuration(u.totalDurationSec, isEn)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Searchable Recent Call Detail Records (CDR) */}
          <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold">
                  {isEn
                    ? `Detailed Call Records (Showing ${Math.min(filteredCalls.length, 200)} of ${filteredCalls.length})`
                    : `ریز مکالمات اخیر (نمایش ${Math.min(filteredCalls.length, 200)} از ${filteredCalls.length})`}
                </h2>
                <p className={`text-xs ${mutedCls}`}>
                  {isEn ? 'Live CDR log fetched from Imagicle Call Analytics' : 'لاگ مکالمات استخراج‌شده از Imagicle'}
                </p>
              </div>
              <div
                className={`pt-2.5 border-t flex flex-wrap items-center gap-2 ${
                  isLightMode ? 'border-slate-200/80' : 'border-white/10'
                }`}
              >
                <div className="relative w-full sm:w-80">
                  <Search className={`w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedCls}`} />
                  <input
                    type="text"
                    value={recentCallsSearch}
                    onChange={(e) => setRecentCallsSearch(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Search caller, callee, number, dept...'
                        : 'جستجوی شماره، تماس‌گیرنده، مقصد، واحد...'
                    }
                    className={`${inputCls} w-full ps-8 pe-7 text-xs py-1.5`}
                  />
                  {recentCallsSearch && (
                    <button
                      type="button"
                      onClick={() => setRecentCallsSearch('')}
                      aria-label={isEn ? 'Clear call records search' : 'پاک کردن جستجوی ریز مکالمات'}
                      className={`absolute end-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-500/20 cursor-pointer ${mutedCls}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowDiagnostics((p) => !p)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${subSurface}`}
                >
                  <Activity className="w-3.5 h-3.5 text-sky-500" />
                  <span>
                    {showDiagnostics
                      ? isEn
                        ? 'Hide API Probe Diagnostics'
                        : 'بستن جزئیات تست اندپوینت‌ها'
                      : isEn
                      ? `API Probe Diagnostics (${snapshot.diagnostics.length})`
                      : `جزئیات تست اندپوینت‌ها (${snapshot.diagnostics.length})`}
                  </span>
                </button>
              </div>

              {/* Direction & Missed-Call Quick Filter Bar (mirrors User Call History filters) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: 'all' as const,
                      label: isEn ? 'All Calls' : 'همه تماس‌ها',
                      count: recentCallQuickFilterCounts.all,
                      activeCls: 'bg-sky-600 text-white border-sky-600',
                    },
                    {
                      id: 'inbound' as const,
                      label: isEn ? 'Inbound Calls' : 'تماس‌های ورودی',
                      count: recentCallQuickFilterCounts.inbound,
                      activeCls: 'bg-cyan-600 text-white border-cyan-600',
                    },
                    {
                      id: 'outbound' as const,
                      label: isEn ? 'Outbound Calls' : 'تماس‌های خروجی',
                      count: recentCallQuickFilterCounts.outbound,
                      activeCls: 'bg-indigo-600 text-white border-indigo-600',
                    },
                    {
                      id: 'internal' as const,
                      label: isEn ? 'Internal Calls' : 'تماس‌های داخلی',
                      count: recentCallQuickFilterCounts.internal,
                      activeCls: 'bg-violet-600 text-white border-violet-600',
                    },
                    {
                      id: 'missed_inbound' as const,
                      label: isEn ? 'Missed Inbound' : 'ورودی بی‌پاسخ',
                      count: recentCallQuickFilterCounts.missedInbound,
                      activeCls: 'bg-pink-600 text-white border-pink-600',
                    },
                    {
                      id: 'missed_outbound' as const,
                      label: isEn ? 'Missed Outbound (Unanswered by Callee)' : 'خروجی بی‌پاسخ (بی‌پاسخِ مخاطب)',
                      count: recentCallQuickFilterCounts.missedOutbound,
                      activeCls: 'bg-amber-600 text-white border-amber-600',
                    },
                    {
                      id: 'missed_internal' as const,
                      label: isEn ? 'Missed Internal' : 'داخلی بی‌پاسخ',
                      count: recentCallQuickFilterCounts.missedInternal,
                      activeCls: 'bg-rose-600 text-white border-rose-600',
                    },
                    {
                      id: 'answered' as const,
                      label: isEn ? 'Answered' : 'پاسخ‌داده‌شده',
                      count: recentCallQuickFilterCounts.answered,
                      activeCls: 'bg-emerald-600 text-white border-emerald-600',
                    },
                  ] as const
                ).map((opt) => {
                  const active = recentCallsQuickFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRecentCallsQuickFilter(opt.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                        active
                          ? opt.activeCls
                          : isLightMode
                            ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`font-mono tabular-nums text-[10px] ${
                          active ? 'opacity-90' : mutedCls
                        }`}
                      >
                        ({opt.count.toLocaleString()})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {showDiagnostics && (
              <div className={`p-3.5 rounded-xl border overflow-x-auto ${subSurface}`}>
                <table className="w-full text-[11px] font-mono">
                  <thead>
                    <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                      <th className="py-1.5 text-start">{isEn ? 'Category' : 'دسته'}</th>
                      <th className="py-1.5 text-start">{isEn ? 'Endpoint' : 'مسیر اندپوینت'}</th>
                      <th className="py-1.5 text-end">{isEn ? 'HTTP' : 'کد HTTP'}</th>
                      <th className="py-1.5 text-end">{isEn ? 'Records' : 'رکورد'}</th>
                      <th className="py-1.5 text-end">{isEn ? 'Latency' : 'تاخیر'}</th>
                      <th className="py-1.5 text-start ps-3">{isEn ? 'Result / Error' : 'نتیجه / خطا'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/20">
                    {snapshot.diagnostics.map((d: ImagicleEndpointDiagnostic, idx: number) => (
                      <tr key={`${d.endpoint}-${idx}`}>
                        <td className="py-1.5">{d.category}</td>
                        <td className="py-1.5" dir="ltr">{d.endpoint}</td>
                        <td className={`py-1.5 text-end ${d.ok ? 'text-emerald-500 font-bold' : 'text-rose-500'}`}>
                          {d.httpCode ?? 'ERR'}
                        </td>
                        <td className="py-1.5 text-end tabular-nums">{d.recordCount}</td>
                        <td className="py-1.5 text-end tabular-nums">{d.latencyMs}ms</td>
                        <td className="py-1.5 ps-3">{d.ok ? 'OK' : d.error || (isEn ? 'Failed' : 'ناموفق')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                    <th className="py-2 text-start font-semibold">
                      <button type="button" onClick={() => toggleRecentCallsSort('startedAtMs')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Date / Time' : 'زمان تماس'}
                        {renderSortChevron(recentCallsSort.key === 'startedAtMs', recentCallsSort.asc)}
                      </button>
                    </th>
                    <th className="py-2 text-start font-semibold">
                      <button type="button" onClick={() => toggleRecentCallsSort('direction')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Direction' : 'مسیر'}
                        {renderSortChevron(recentCallsSort.key === 'direction', recentCallsSort.asc)}
                      </button>
                    </th>
                    <th className="py-2 text-start font-semibold">
                      <button type="button" onClick={() => toggleRecentCallsSort('caller')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Caller' : 'تماس‌گیرنده'}
                        {renderSortChevron(recentCallsSort.key === 'caller', recentCallsSort.asc)}
                      </button>
                    </th>
                    <th className="py-2 text-start font-semibold">
                      <button type="button" onClick={() => toggleRecentCallsSort('callee')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Callee / Destination' : 'مخاطب / مقصد'}
                        {renderSortChevron(recentCallsSort.key === 'callee', recentCallsSort.asc)}
                      </button>
                    </th>
                    <th className="py-2 text-start font-semibold">
                      <button type="button" onClick={() => toggleRecentCallsSort('ownerDepartment')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Department' : 'واحد'}
                        {renderSortChevron(recentCallsSort.key === 'ownerDepartment', recentCallsSort.asc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleRecentCallsSort('durationSec')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Duration' : 'مدت'}
                        {renderSortChevron(recentCallsSort.key === 'durationSec', recentCallsSort.asc)}
                      </button>
                    </th>
                    <th className="py-2 text-end font-semibold">
                      <button type="button" onClick={() => toggleRecentCallsSort('status')} className="cursor-pointer hover:text-sky-500 whitespace-nowrap">
                        {isEn ? 'Status' : 'وضعیت'}
                        {renderSortChevron(recentCallsSort.key === 'status', recentCallsSort.asc)}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/20">
                  {filteredCalls.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={`py-8 text-center ${mutedCls}`}>
                        {isEn ? 'No call records match the current filters.' : 'رکورد تماسی با فیلتر فعلی یافت نشد.'}
                      </td>
                    </tr>
                  ) : (
                    filteredCalls.slice(0, 200).map((c: ImagicleCallRecord) => (
                      <tr key={c.id} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-white/5'}>
                        <td className="py-2 font-mono tabular-nums whitespace-nowrap">
                          {formatDateTime(c.startedAtMs || c.startedAt, isEn, panelTz, panelTzOffset)}
                        </td>
                        <td className="py-2 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            {c.direction === 'outbound' ? (
                              <ArrowUp className="w-4 h-4 text-blue-500 shrink-0" />
                            ) : c.direction === 'inbound' ? (
                              <ArrowDown className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <PhoneCall className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            )}
                            <span>
                              {c.direction === 'internal'
                                ? isEn
                                  ? 'Internal'
                                  : 'داخلی سازمان'
                                : c.direction === 'outbound'
                                ? isEn
                                  ? 'External Out'
                                  : 'خروجی بیرون'
                                : c.scope === 'external'
                                ? isEn
                                  ? 'External In'
                                  : 'ورودی بیرون'
                                : isEn
                                ? 'Inbound'
                                : 'ورودی'}
                            </span>
                            {c.status === 'missed' && (
                              <span
                                className="inline-flex items-center text-rose-500"
                                title={isEn ? 'Missed call' : 'تماس بی‌پاسخ'}
                              >
                                <PhoneIncoming className="w-3.5 h-3.5 shrink-0" />
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-2">
                          <div className="font-medium">{c.callerName || c.callerNumber}</div>
                          {c.callerName && (
                            <div className={`text-[10px] font-mono ${mutedCls}`} dir="ltr">{c.callerNumber}</div>
                          )}
                        </td>
                        <td className="py-2">
                          <div className="font-medium">{c.calleeName || c.calleeNumber}</div>
                          {c.calleeName && (
                            <div className={`text-[10px] font-mono ${mutedCls}`} dir="ltr">{c.calleeNumber}</div>
                          )}
                        </td>
                        <td className="py-2">{c.ownerDepartment}</td>
                        <td className="py-2 text-end font-mono tabular-nums whitespace-nowrap">
                          {formatDuration(c.durationSec, isEn)}
                        </td>
                        <td className="py-2 text-end whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-end gap-1 font-semibold ${
                              c.status === 'answered' ? 'text-emerald-500' : 'text-rose-500'
                            }`}
                          >
                            {c.status === 'missed' && (
                              <PhoneIncoming className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            )}
                            <span>
                              {c.status === 'answered'
                                ? isEn
                                  ? 'Answered'
                                  : 'پاسخ‌داده‌شده'
                                : isEn
                                ? 'Missed'
                                : 'بی‌پاسخ'}
                            </span>
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Minimized User Inspector Reminder */}
      {isMinimizedUserInspector && !isUserModalOpen && (
        <div
          className={`rounded-xl border px-4 py-2.5 flex items-center justify-between text-xs ${subSurface}`}
        >
          <span>
            {isEn
              ? 'Single-User 360° Inspector is minimized in the bottom dock.'
              : 'پنجره گزارش کامل تک‌کاربر در نوار پایین مینیمایز شده است.'}
          </span>
          <button
            type="button"
            onClick={() => {
              restoreModal('voip-imagicle-user-inspector');
            }}
            className="text-sky-500 font-semibold hover:underline cursor-pointer"
          >
            {isEn ? 'Restore Inspector' : 'بازکردن مجدد'}
          </button>
        </div>
      )}

      {/* Minimized Duration Bucket Personnel Drill-Down Reminder */}
      {isMinimizedDurationModal && !isDurationModalOpen && (
        <div
          className={`rounded-xl border px-4 py-2.5 flex items-center justify-between text-xs ${subSurface}`}
        >
          <span>
            {isEn
              ? 'Talk Duration Personnel Breakdown modal is minimized in the bottom dock.'
              : 'پنجره فهرست نفرات و گزارش بازه مدت مکالمه در نوار پایین مینیمایز شده است.'}
          </span>
          <button
            type="button"
            onClick={() => {
              restoreModal('voip-imagicle-duration-drilldown');
            }}
            className="text-indigo-500 font-semibold hover:underline cursor-pointer"
          >
            {isEn ? 'Restore Breakdown' : 'بازکردن مجدد'}
          </button>
        </div>
      )}

      {/* Minimized Hourly Call Report Drill-Down Reminder */}
      {isMinimizedHourModal && !isHourModalOpen && (
        <div
          className={`rounded-xl border px-4 py-2.5 flex items-center justify-between text-xs ${subSurface}`}
        >
          <span>
            {isEn
              ? 'Hourly Call Report modal is minimized in the bottom dock.'
              : 'پنجره گزارش تماس‌های بازه ساعتی در نوار پایین مینیمایز شده است.'}
          </span>
          <button
            type="button"
            onClick={() => {
              restoreModal('voip-imagicle-hour-drilldown');
            }}
            className="text-sky-500 font-semibold hover:underline cursor-pointer"
          >
            {isEn ? 'Restore Hourly Report' : 'بازکردن مجدد'}
          </button>
        </div>
      )}

      {/* Minimized External Number Call Details Reminder */}
      {isMinimizedExternalModal && !isExternalModalOpen && (
        <div
          className={`rounded-xl border px-4 py-2.5 flex items-center justify-between text-xs ${subSurface}`}
        >
          <span>
            {isEn
              ? 'External Number Call Details modal is minimized in the bottom dock.'
              : 'پنجره جزئیات تماس‌های شماره خارجی در نوار پایین مینیمایز شده است.'}
          </span>
          <button
            type="button"
            onClick={() => {
              restoreModal('voip-imagicle-external-drilldown');
            }}
            className="text-sky-500 font-semibold hover:underline cursor-pointer"
          >
            {isEn ? 'Restore External Report' : 'بازکردن مجدد'}
          </button>
        </div>
      )}

      {/* Portal-clamped hover tooltip for 24h hourly load bars & talk duration buckets */}
      <HourlyAndDurationHoverTooltip
        tip={hoveredChartTip}
        cardRef={hourlyDurationCardRef}
        totalCallsInScope={snapshot?.summary.totalCalls || 0}
        isLightMode={isLightMode}
        isEn={isEn}
      />

      {/* External Number Call Details & Personnel Drill-Down Modal */}
      {selectedExternalNumber && (
        <ImagicleExternalNumberModal
          isOpen={isExternalModalOpen}
          isMaximized={isExternalModalMaximized}
          onToggleMaximize={() => setIsExternalModalMaximized((p) => !p)}
          onMinimize={handleMinimizeExternalModal}
          onClose={handleCloseExternalModal}
          externalNumber={selectedExternalNumber}
          externalNumbersList={snapshot?.topExternalNumbers || []}
          onSelectExternalNumber={(nextNum) => openExternalNumberModal(nextNum)}
          detail={externalModalDetail}
          isLoading={isExternalModalLoading}
          error={externalModalError}
          isLightMode={isLightMode}
          isEn={isEn}
          canExport={canExport}
          connectorName={snapshot?.connectorName}
          rangeLabel={cacheState.timeRange}
          activeFiltersSummary={activeFiltersSummaryText}
          onInspectUser={(userKey) => {
            handleMinimizeExternalModal();
            openUserInspector(userKey);
          }}
        />
      )}

      {/* 24h Hour Window Call Log Report & Export Modal */}
      {selectedHourBucket !== null && (
        <ImagicleHourBucketModal
          isOpen={isHourModalOpen}
          isMaximized={isHourModalMaximized}
          onToggleMaximize={() => setIsHourModalMaximized((p) => !p)}
          onMinimize={handleMinimizeHourModal}
          onClose={handleCloseHourModal}
          hour={selectedHourBucket}
          hourlyBuckets={effectiveHourlyView.buckets}
          onSelectHour={(nextHour) => openHourBucketModal(nextHour)}
          detail={hourModalDetail}
          isLoading={isHourModalLoading}
          error={hourModalError}
          isLightMode={isLightMode}
          isEn={isEn}
          canExport={canExport}
          connectorName={snapshot?.connectorName}
          rangeLabel={cacheState.timeRange}
          activeFiltersSummary={activeFiltersSummaryText}
          onInspectUser={(userKey) => {
            handleMinimizeHourModal();
            openUserInspector(userKey);
          }}
        />
      )}

      {/* Duration Bucket Personnel Drill-Down & Export Modal */}
      {selectedDurationBucket && (
        <ImagicleDurationBucketModal
          isOpen={isDurationModalOpen}
          isMaximized={isDurationModalMaximized}
          onToggleMaximize={() => setIsDurationModalMaximized((p) => !p)}
          onMinimize={handleMinimizeDurationModal}
          onClose={handleCloseDurationModal}
          bucketKey={selectedDurationBucket}
          onSelectBucket={(nextKey) => openDurationBucketModal(nextKey)}
          detail={durationModalDetail}
          isLoading={isDurationModalLoading}
          error={durationModalError}
          isLightMode={isLightMode}
          isEn={isEn}
          canExport={canExport}
          connectorName={snapshot?.connectorName}
          rangeLabel={cacheState.timeRange}
          activeFiltersSummary={activeFiltersSummaryText}
          onInspectUser={(userKey) => {
            handleMinimizeDurationModal();
            openUserInspector(userKey);
          }}
        />
      )}

      {/* Single-User 360° Inspector Modal (Universal Footer-Safe Portal: bottom-8, Min/Max/Close, Light/Dark contrast) */}
      {isUserModalOpen &&
        createPortal(
          <div
            className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center ${
              isUserModalMaximized ? 'p-0' : 'p-3 sm:p-6'
            } ${isLightMode ? 'bg-slate-900/45' : 'bg-black/70'} backdrop-blur-xs`}
            dir={isEn ? 'ltr' : 'rtl'}
            onClick={handleCloseUserModal}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full flex flex-col overflow-hidden border shadow-2xl ${
                isUserModalMaximized
                  ? 'h-full max-w-none rounded-none'
                  : 'max-w-6xl max-h-full rounded-2xl'
              } ${
                isLightMode
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-slate-950 border-slate-800 text-slate-100'
              }`}
            >
              {/* Modal Header */}
              <div
                className={`px-5 py-3.5 border-b flex flex-col gap-3 shrink-0 ${
                  isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-500 shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold truncate">
                          {userDetail
                            ? userDetail.user.displayName
                            : cacheState.selectedUserKey}
                        </h3>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'Single-User Call Inspector' : 'بازرس جامع تماس‌های کاربر'}
                          infoWhatEn="Shows full VoIP analytics for a single employee/extension: inbound answered vs. missed ratio, internal vs. external calls, weekly volume, top contacts, and exportable CDR history."
                          infoWhatFa="آمار کامل مکالمات یک کاربر شامل تماس‌های ورودی پاسخ‌داده‌شده و بی‌پاسخ، تماس‌های داخلی و خروجی، نمودار هفتگی، مخاطبین پرتکرار و ریز مکالمات را نمایش می‌دهد."
                          infoWhyEn="Helps HR, VoIP admins, and department managers evaluate individual communication workload and download standalone employee call reports."
                          infoWhyFa="به مدیران واحدها و تیم VoIP امکان می‌دهد وضعیت پاسخگویی و حجم تماس هر کارمند را جداگانه بررسی و خروجی CSV/HTML/PDF تهیه کنند."
                          infoExampleEn="Click the Export menu inside this inspector for CSV, HTML, or Print / PDF user dossier options."
                          infoExampleFa="از منوی خروجی برای تهیه گزارش اختصاصی CSV، HTML یا چاپ/PDF همین کاربر استفاده کنید."
                        />
                      </div>
                      <div className={`text-xs font-mono truncate ${mutedCls}`}>
                        {userDetail
                          ? `${isEn ? 'Ext:' : 'داخلی:'} ${userDetail.user.primaryExtension || '—'} · ${userDetail.user.department}`
                          : isEn
                          ? 'Loading user dossier...'
                          : 'در حال بارگذاری اطلاعات کاربر...'}
                      </div>
                    </div>
                  </div>

                  {/* Universal Modal Min/Max/Close Controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserExportMenuOpen(false);
                        handleMinimizeUserModal();
                      }}
                      title={isEn ? 'Minimize to Dock' : 'مینیمایز در نوار پایین'}
                      className={`p-1.5 rounded-lg border cursor-pointer transition ${
                        isLightMode
                          ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsUserModalMaximized((p) => !p)}
                      title={isUserModalMaximized ? (isEn ? 'Restore Size' : 'بازگردانی اندازه') : (isEn ? 'Maximize' : 'تمام‌صفحه')}
                      className={`p-1.5 rounded-lg border cursor-pointer transition ${
                        isLightMode
                          ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {isUserModalMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserExportMenuOpen(false);
                        handleCloseUserModal();
                      }}
                      title={isEn ? 'Close' : 'بستن'}
                      className={`p-1.5 rounded-lg border cursor-pointer transition ${
                        isLightMode
                          ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-400 hover:bg-rose-500/25'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* User Switcher + Unified Export Menu Bar Below Title */}
                <div
                  className={`pt-2.5 border-t flex items-center justify-between gap-2 flex-wrap ${
                    isLightMode ? 'border-slate-200/80' : 'border-slate-800'
                  }`}
                >
                  {snapshot && snapshot.users.length > 0 ? (
                    <SearchableUserDropdown
                      ariaLabel={isEn ? 'Switch User' : 'تغییر کاربر'}
                      users={snapshot.users}
                      selectedKey={cacheState.selectedUserKey}
                      onSelect={(userKey) => openUserInspector(userKey)}
                      isLightMode={isLightMode}
                      isEn={isEn}
                      className="min-w-[210px] max-w-[300px]"
                    />
                  ) : (
                    <span />
                  )}

                  {canExport && userDetail && (
                    <div className="relative" ref={userExportMenuRef}>
                      <button
                        type="button"
                        onClick={() => setIsUserExportMenuOpen((prev) => !prev)}
                        aria-expanded={isUserExportMenuOpen}
                        disabled={Boolean(exportingType && exportingType.endsWith('-user'))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {exportingType && exportingType.endsWith('-user') ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{isEn ? 'Export' : 'خروجی'}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${
                            isUserExportMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isUserExportMenuOpen && (
                        <div
                          className={`absolute end-0 mt-2 w-60 rounded-xl border shadow-2xl z-50 p-1.5 space-y-1 ${
                            isLightMode
                              ? 'bg-white border-slate-200 text-slate-900'
                              : 'bg-slate-900 border-slate-700 text-slate-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setIsUserExportMenuOpen(false);
                              handleUserCsvExport();
                            }}
                            disabled={Boolean(exportingType)}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                              isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                            }`}
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>{isEn ? 'CSV Spreadsheet' : 'خروجی CSV'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setIsUserExportMenuOpen(false);
                              void handleServerExport('html', userDetail.user.key);
                            }}
                            disabled={Boolean(exportingType)}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                              isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                            }`}
                          >
                            <Download className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span>{isEn ? 'HTML Report' : 'خروجی HTML'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setIsUserExportMenuOpen(false);
                              void handleServerExport('pdf', userDetail.user.key);
                            }}
                            disabled={Boolean(exportingType)}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                              isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                            }`}
                          >
                            <Printer className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span>{isEn ? 'Print / PDF' : 'چاپ / PDF'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Scroll Body */}
              <div className="p-5 overflow-y-auto space-y-5 flex-1">
                {isUserLoading && !userDetail && (
                  <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs">
                    <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
                    <span className={mutedCls}>
                      {isEn ? 'Loading complete call analytics for user...' : 'در حال دریافت وضعیت کامل تماس‌های کاربر...'}
                    </span>
                  </div>
                )}

                {activeUserBucket?.errorEn && !userDetail && (
                  <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs">
                    {isEn ? activeUserBucket.errorEn : activeUserBucket.errorFa}
                  </div>
                )}

                {userDetail && (
                  <>
                    {/* User 8 KPI Strip (Total / Subset Ratios + Inbound & Outbound Missed-Call Rates) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className={`rounded-xl border p-3.5 ${surfaceCard}`}>
                        <div className={`text-[11px] ${mutedCls}`}>{isEn ? 'Total Calls' : 'کل تماس‌ها'}</div>
                        <div className="text-xl font-bold font-mono tabular-nums mt-1">
                          {userDetail.user.totalCalls.toLocaleString()}
                        </div>
                        <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                          {isEn
                            ? `In: ${userMissedRateMetrics.inboundTotal.toLocaleString()} · Out: ${userMissedRateMetrics.outboundTotal.toLocaleString()}`
                            : `ورودی: ${userMissedRateMetrics.inboundTotal.toLocaleString()} · خروجی: ${userMissedRateMetrics.outboundTotal.toLocaleString()}`}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3.5 ${surfaceCard}`}>
                        <div className={`text-[11px] ${mutedCls}`}>
                          {isEn ? 'Inbound / Answered Inbound' : 'ورودی / ورودی پاسخ‌داده‌شده'}
                        </div>
                        <div className="text-xl font-bold font-mono tabular-nums mt-1 flex items-baseline gap-1.5">
                          <span className={isLightMode ? 'text-slate-500' : 'text-slate-400'}>
                            {userMissedRateMetrics.inboundTotal.toLocaleString()}
                          </span>
                          <span className="text-sm font-normal opacity-40">/</span>
                          <span className="text-emerald-500">
                            {userMissedRateMetrics.inboundAnswered.toLocaleString()}
                          </span>
                        </div>
                        <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                          {isEn
                            ? `${userMissedRateMetrics.inboundAnswerRatePct}% answered of inbound`
                            : `${userMissedRateMetrics.inboundAnswerRatePct}% پاسخ از کل ورودی`}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3.5 ${surfaceCard}`}>
                        <div className={`text-[11px] ${mutedCls}`}>
                          {isEn ? 'Inbound / Missed Inbound' : 'ورودی / ورودی بی‌پاسخ'}
                        </div>
                        <div className="text-xl font-bold font-mono tabular-nums mt-1 flex items-baseline gap-1.5">
                          <span className={isLightMode ? 'text-slate-500' : 'text-slate-400'}>
                            {userMissedRateMetrics.inboundTotal.toLocaleString()}
                          </span>
                          <span className="text-sm font-normal opacity-40">/</span>
                          <span className="text-rose-500">
                            {userMissedRateMetrics.inboundMissed.toLocaleString()}
                          </span>
                        </div>
                        <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                          {isEn
                            ? `${userMissedRateMetrics.inboundMissedRatePct}% missed of inbound`
                            : `${userMissedRateMetrics.inboundMissedRatePct}% بی‌پاسخ از کل ورودی`}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3.5 ${surfaceCard}`}>
                        <div className={`text-[11px] ${mutedCls}`}>
                          {isEn ? 'Outbound / Internal Outbound' : 'خروجی / خروجی داخلی'}
                        </div>
                        <div className="text-xl font-bold font-mono tabular-nums mt-1 flex items-baseline gap-1.5">
                          <span className={isLightMode ? 'text-slate-500' : 'text-slate-400'}>
                            {userMissedRateMetrics.outboundTotal.toLocaleString()}
                          </span>
                          <span className="text-sm font-normal opacity-40">/</span>
                          <span className="text-indigo-500">
                            {userMissedRateMetrics.internalOutbound.toLocaleString()}
                          </span>
                        </div>
                        <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                          {isEn
                            ? `${userMissedRateMetrics.internalOutboundSharePct}% of total outbound`
                            : `${userMissedRateMetrics.internalOutboundSharePct}% از کل خروجی`}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3.5 ${surfaceCard}`}>
                        <div className={`text-[11px] ${mutedCls}`}>
                          {isEn ? 'Outbound / External Outbound' : 'خروجی / خروجی بیرون'}
                        </div>
                        <div className="text-xl font-bold font-mono tabular-nums mt-1 flex items-baseline gap-1.5">
                          <span className={isLightMode ? 'text-slate-500' : 'text-slate-400'}>
                            {userMissedRateMetrics.outboundTotal.toLocaleString()}
                          </span>
                          <span className="text-sm font-normal opacity-40">/</span>
                          <span className="text-violet-500">
                            {userMissedRateMetrics.externalOutbound.toLocaleString()}
                          </span>
                        </div>
                        <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                          {isEn
                            ? `${userMissedRateMetrics.externalOutboundSharePct}% of total outbound`
                            : `${userMissedRateMetrics.externalOutboundSharePct}% از کل خروجی`}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3.5 ${surfaceCard}`}>
                        <div className={`text-[11px] ${mutedCls}`}>{isEn ? 'Total Talk Time' : 'زمان کل مکالمه'}</div>
                        <div className="text-base font-bold font-mono tabular-nums mt-1">
                          {formatDuration(userDetail.user.totalDurationSec, isEn)}
                        </div>
                        <div className={`text-[10px] font-mono ${mutedCls}`}>
                          {isEn ? 'Avg:' : 'میانگین:'} {formatDuration(userDetail.user.avgDurationSec, isEn)}
                        </div>
                      </div>
                      <div
                        className={`rounded-xl border p-3.5 ${
                          isLightMode
                            ? 'bg-pink-50/70 border-pink-200 text-slate-900'
                            : 'bg-pink-500/10 border-pink-500/30 text-slate-100'
                        }`}
                      >
                        <div className="text-[11px] font-semibold text-pink-600 dark:text-pink-300">
                          {isEn ? 'Inbound Missed Rate (To User)' : 'نرخ بی‌پاسخ ورودی (به کاربر)'}
                        </div>
                        <div className="text-xl font-bold font-mono tabular-nums text-pink-600 dark:text-pink-400 mt-1">
                          {userMissedRateMetrics.inboundMissedRatePct}%
                        </div>
                        <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                          {isEn
                            ? `${userMissedRateMetrics.inboundTotal.toLocaleString()} inbound / ${userMissedRateMetrics.inboundMissed.toLocaleString()} missed`
                            : `${userMissedRateMetrics.inboundTotal.toLocaleString()} ورودی / ${userMissedRateMetrics.inboundMissed.toLocaleString()} بی‌پاسخ`}
                        </div>
                      </div>
                      <div
                        className={`rounded-xl border p-3.5 ${
                          isLightMode
                            ? 'bg-amber-50/70 border-amber-200 text-slate-900'
                            : 'bg-amber-500/10 border-amber-500/30 text-slate-100'
                        }`}
                      >
                        <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          {isEn ? 'Outbound Missed Rate (By User)' : 'نرخ بی‌پاسخ خروجی (توسط کاربر)'}
                        </div>
                        <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                          {userMissedRateMetrics.outboundMissedRatePct}%
                        </div>
                        <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                          {isEn
                            ? `${userMissedRateMetrics.outboundTotal.toLocaleString()} outbound / ${userMissedRateMetrics.outboundMissed.toLocaleString()} missed`
                            : `${userMissedRateMetrics.outboundTotal.toLocaleString()} خروجی / ${userMissedRateMetrics.outboundMissed.toLocaleString()} بی‌پاسخ`}
                        </div>
                      </div>
                    </div>

                    {/* User Weekly Chart + Top Contacts */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className={`lg:col-span-7 rounded-xl border p-4 space-y-3 ${surfaceCard}`}>
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h4 className="text-sm font-bold">
                            {isEn ? 'User Weekly Activity' : 'روند هفتگی مکالمات کاربر'}
                          </h4>
                          <div className={`flex items-center gap-1 p-1 rounded-lg border ${subSurface}`}>
                            <button
                              type="button"
                              onClick={() => setUserDetailChartMode('bar')}
                              className={`px-2 py-0.5 rounded text-xs cursor-pointer ${
                                userDetailChartMode === 'bar' ? 'bg-sky-600 text-white' : ''
                              }`}
                            >
                              {isEn ? 'Bar' : 'میله‌ای'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setUserDetailChartMode('line')}
                              className={`px-2 py-0.5 rounded text-xs cursor-pointer ${
                                userDetailChartMode === 'line' ? 'bg-sky-600 text-white' : ''
                              }`}
                            >
                              {isEn ? 'Line' : 'خطی'}
                            </button>
                          </div>
                        </div>
                        <InteractiveCallTrendChart
                          points={userWeeklyChartPoints}
                          mode={userDetailChartMode}
                          isLightMode={isLightMode}
                          isEn={isEn}
                          showMissedRateLines
                          emptyText={isEn ? 'No weekly call points for this user.' : 'داده هفتگی برای این کاربر ثبت نشده است.'}
                        />
                      </div>

                      <div className={`lg:col-span-5 rounded-xl border p-4 space-y-2.5 ${surfaceCard}`}>
                        <h4 className="text-sm font-bold">
                          {isEn ? 'Top Frequent Contacts' : 'پرتکرارترین مخاطبین این کاربر'}
                        </h4>
                        <div className="overflow-x-auto max-h-64 overflow-y-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                                <th className="py-1.5 text-start">{isEn ? 'Party' : 'مخاطب'}</th>
                                <th className="py-1.5 text-end">{isEn ? 'Calls' : 'تعداد'}</th>
                                <th className="py-1.5 text-end">{isEn ? 'Out/In' : 'خروجی/ورودی'}</th>
                                <th className="py-1.5 text-end">{isEn ? 'Duration' : 'مدت'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/20">
                              {userDetail.topContacts.map((c) => (
                                <tr key={c.partyNumber}>
                                  <td className="py-1.5">
                                    <div className="font-medium">{c.partyName || c.partyNumber}</div>
                                    <div className={`text-[10px] font-mono ${mutedCls}`} dir="ltr">
                                      {c.partyNumber} · {c.scope === 'external' ? (isEn ? 'External' : 'بیرونی') : (isEn ? 'Internal' : 'داخلی')}
                                    </div>
                                  </td>
                                  <td className="py-1.5 text-end font-mono tabular-nums font-bold">{c.totalCalls}</td>
                                  <td className="py-1.5 text-end font-mono tabular-nums">
                                    {c.outboundCalls} / {c.inboundCalls}
                                  </td>
                                  <td className="py-1.5 text-end font-mono tabular-nums">
                                    {formatDuration(c.totalDurationSec, isEn)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>

                    {/* Organization Performance Highlights Benchmark Strip */}
                    {snapshot && snapshot.users.length > 0 && (
                      <div className={`rounded-xl border p-4 space-y-3 ${surfaceCard}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold">
                            {isEn
                              ? 'Organization Benchmarks (Click any user to inspect)'
                              : 'برترین و بدترین عملکرد کاربران در سازمان (برای مشاهده گزارش کلیک کنید)'}
                          </h4>
                          <span className={`text-[11px] ${mutedCls}`}>
                            {isEn
                              ? `Min ${orgUserHighlights.minInboundThreshold} inbound calls for answer/missed ranking`
                              : `حداقل ${orgUserHighlights.minInboundThreshold} تماس ورودی برای رتبه‌بندی پاسخ‌گویی`}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          {(
                            [
                              {
                                id: 'worst',
                                title: isEn ? 'Worst Unanswered Rate' : 'بدترین عدم پاسخ‌گویی',
                                user: orgUserHighlights.worstUnanswered,
                                cardCls: isLightMode
                                  ? 'bg-rose-50/80 border-rose-200 hover:border-rose-400'
                                  : 'bg-rose-500/10 border-rose-500/30 hover:border-rose-400',
                                titleCls: 'text-rose-600 dark:text-rose-300',
                                metric: orgUserHighlights.worstUnanswered
                                  ? (() => {
                                      const u0 = orgUserHighlights.worstUnanswered;
                                      const inT = Math.max(u0.inboundCalls || 0, (u0.answeredInboundCalls || 0) + (u0.missedInboundCalls || 0));
                                      const pct = inT > 0 ? Math.round(((u0.missedInboundCalls || 0) / inT) * 1000) / 10 : 0;
                                      return {
                                        primary: `${pct}% ${isEn ? 'Missed' : 'بی‌پاسخ'}`,
                                        sub: isEn
                                          ? `In: ${inT.toLocaleString()} / Miss: ${(u0.missedInboundCalls || 0).toLocaleString()}`
                                          : `ورودی: ${inT.toLocaleString()} / بی‌پاسخ: ${(u0.missedInboundCalls || 0).toLocaleString()}`,
                                      };
                                    })()
                                  : { primary: '—', sub: '' },
                              },
                              {
                                id: 'best',
                                title: isEn ? 'Best Responder' : 'بهترین پاسخ‌گویی',
                                user: orgUserHighlights.bestResponder,
                                cardCls: isLightMode
                                  ? 'bg-emerald-50/80 border-emerald-200 hover:border-emerald-400'
                                  : 'bg-emerald-500/10 border-emerald-500/30 hover:border-emerald-400',
                                titleCls: 'text-emerald-700 dark:text-emerald-300',
                                metric: orgUserHighlights.bestResponder
                                  ? (() => {
                                      const u0 = orgUserHighlights.bestResponder;
                                      const inT = Math.max(u0.inboundCalls || 0, (u0.answeredInboundCalls || 0) + (u0.missedInboundCalls || 0));
                                      const pct = inT > 0 ? Math.round(((u0.answeredInboundCalls || 0) / inT) * 1000) / 10 : 0;
                                      return {
                                        primary: `${pct}% ${isEn ? 'Answered' : 'پاسخ‌گویی'}`,
                                        sub: isEn
                                          ? `In: ${inT.toLocaleString()} / Ans: ${(u0.answeredInboundCalls || 0).toLocaleString()}`
                                          : `ورودی: ${inT.toLocaleString()} / پاسخ: ${(u0.answeredInboundCalls || 0).toLocaleString()}`,
                                      };
                                    })()
                                  : { primary: '—', sub: '' },
                              },
                              {
                                id: 'talk',
                                title: isEn ? 'Most Talk Time' : 'بیشترین زمان مکالمه',
                                user: orgUserHighlights.mostTalkTime,
                                cardCls: isLightMode
                                  ? 'bg-violet-50/80 border-violet-200 hover:border-violet-400'
                                  : 'bg-violet-500/10 border-violet-500/30 hover:border-violet-400',
                                titleCls: 'text-violet-700 dark:text-violet-300',
                                metric: orgUserHighlights.mostTalkTime
                                  ? {
                                      primary: formatDuration(orgUserHighlights.mostTalkTime.totalDurationSec, isEn),
                                      sub: isEn
                                        ? `${orgUserHighlights.mostTalkTime.totalCalls.toLocaleString()} calls`
                                        : `${orgUserHighlights.mostTalkTime.totalCalls.toLocaleString()} تماس`,
                                    }
                                  : { primary: '—', sub: '' },
                              },
                              {
                                id: 'outbound',
                                title: isEn ? 'Most Calls Placed' : 'بیشترین تماس گرفته‌شده',
                                user: orgUserHighlights.mostOutboundCalls,
                                cardCls: isLightMode
                                  ? 'bg-indigo-50/80 border-indigo-200 hover:border-indigo-400'
                                  : 'bg-indigo-500/10 border-indigo-500/30 hover:border-indigo-400',
                                titleCls: 'text-indigo-700 dark:text-indigo-300',
                                metric: orgUserHighlights.mostOutboundCalls
                                  ? (() => {
                                      const u0 = orgUserHighlights.mostOutboundCalls;
                                      const outT = Math.max(u0.outboundCalls || 0, (u0.internalOutboundCalls || 0) + (u0.externalOutboundCalls || 0));
                                      return {
                                        primary: `${outT.toLocaleString()} ${isEn ? 'Outbound' : 'تماس خروجی'}`,
                                        sub: isEn
                                          ? `Int: ${u0.internalOutboundCalls.toLocaleString()} · Ext: ${u0.externalOutboundCalls.toLocaleString()}`
                                          : `داخلی: ${u0.internalOutboundCalls.toLocaleString()} · بیرون: ${u0.externalOutboundCalls.toLocaleString()}`,
                                      };
                                    })()
                                  : { primary: '—', sub: '' },
                              },
                            ] as const
                          ).map((item) => {
                            const isCurrent =
                              Boolean(item.user && item.user.key === userDetail.user.key);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={!item.user}
                                onClick={() => item.user && openUserInspector(item.user.key)}
                                className={`text-start rounded-xl border p-3 transition ${item.cardCls} ${
                                  item.user ? 'cursor-pointer' : 'opacity-60 cursor-default'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className={`text-[10.5px] font-bold ${item.titleCls}`}>
                                    {item.title}
                                  </span>
                                  {isCurrent && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-600 text-white">
                                      {isEn ? 'Current' : 'همین کاربر'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs font-bold mt-1 truncate">
                                  {item.user?.displayName || '—'}
                                </div>
                                {item.user && (
                                  <div className={`text-[10px] font-mono truncate ${mutedCls}`}>
                                    {item.user.primaryExtension || '—'} · {item.user.department || '—'}
                                  </div>
                                )}
                                <div className="text-xs font-bold font-mono tabular-nums mt-1.5">
                                  {item.metric.primary}
                                </div>
                                {item.metric.sub && (
                                  <div className={`text-[10px] font-mono tabular-nums ${mutedCls}`}>
                                    {item.metric.sub}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* User Complete Call Log */}
                    <div className={`rounded-xl border p-4 space-y-3 ${surfaceCard}`}>
                      <div className="flex flex-col gap-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold">
                            {isEn
                              ? `User Call History (${filteredUserDetailCalls.length})`
                              : `تاریخچه تماس‌های کاربر (${filteredUserDetailCalls.length})`}
                          </h4>
                          <input
                            type="text"
                            value={userCallFilter}
                            onChange={(e) => setUserCallFilter(e.target.value)}
                            placeholder={isEn ? 'Filter calls by number/name...' : 'فیلتر شماره یا نام مخاطب...'}
                            className={inputCls}
                          />
                        </div>

                        {/* Direction & Missed-Call Outcome Filter Bar */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              {
                                id: 'all' as const,
                                label: isEn ? 'All Calls' : 'همه تماس‌ها',
                                count: userCallOutcomeCounts.all,
                                activeCls: 'bg-sky-600 text-white border-sky-600',
                              },
                              {
                                id: 'inbound' as const,
                                label: isEn ? 'Inbound Calls' : 'تماس‌های ورودی',
                                count: userCallOutcomeCounts.inbound,
                                activeCls: 'bg-cyan-600 text-white border-cyan-600',
                              },
                              {
                                id: 'outbound' as const,
                                label: isEn ? 'Outbound Calls (Placed by User)' : 'تماس‌های خروجی (گرفته‌شده توسط کاربر)',
                                count: userCallOutcomeCounts.outbound,
                                activeCls: 'bg-indigo-600 text-white border-indigo-600',
                              },
                              {
                                id: 'unanswered_by_user' as const,
                                label: isEn
                                  ? 'Unanswered by User (Missed Inbound)'
                                  : 'بی‌پاسخِ کاربر (ورودی بی‌پاسخ)',
                                count: userCallOutcomeCounts.unansweredByUser,
                                activeCls: 'bg-pink-600 text-white border-pink-600',
                              },
                              {
                                id: 'unanswered_by_callee' as const,
                                label: isEn
                                  ? 'Unanswered by Callee (Missed Outbound)'
                                  : 'بی‌پاسخِ مخاطب (خروجی بی‌پاسخ)',
                                count: userCallOutcomeCounts.unansweredByCallee,
                                activeCls: 'bg-amber-600 text-white border-amber-600',
                              },
                              {
                                id: 'answered' as const,
                                label: isEn ? 'Answered' : 'پاسخ‌داده‌شده',
                                count: userCallOutcomeCounts.answered,
                                activeCls: 'bg-emerald-600 text-white border-emerald-600',
                              },
                            ] as const
                          ).map((opt) => {
                            const active = userCallOutcomeFilter === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setUserCallOutcomeFilter(opt.id)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                                  active
                                    ? opt.activeCls
                                    : isLightMode
                                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                <span>{opt.label}</span>
                                <span
                                  className={`font-mono tabular-nums text-[10px] ${
                                    active ? 'opacity-90' : mutedCls
                                  }`}
                                >
                                  ({opt.count.toLocaleString()})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="overflow-x-auto max-h-72 overflow-y-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                              <th className="py-1.5 text-start font-semibold">
                                <button
                                  type="button"
                                  onClick={() => toggleUserDetailCallsSort('startedAtMs')}
                                  className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                                >
                                  {isEn ? 'Date/Time' : 'تاریخ و زمان'}
                                  {renderSortChevron(userDetailCallsSort.key === 'startedAtMs', userDetailCallsSort.asc)}
                                </button>
                              </th>
                              <th className="py-1.5 text-start font-semibold">
                                <button
                                  type="button"
                                  onClick={() => toggleUserDetailCallsSort('direction')}
                                  className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                                >
                                  {isEn ? 'Direction' : 'جهت'}
                                  {renderSortChevron(userDetailCallsSort.key === 'direction', userDetailCallsSort.asc)}
                                </button>
                              </th>
                              <th className="py-1.5 text-start font-semibold">
                                <button
                                  type="button"
                                  onClick={() => toggleUserDetailCallsSort('caller')}
                                  className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                                >
                                  {isEn ? 'Caller' : 'تماس‌گیرنده'}
                                  {renderSortChevron(userDetailCallsSort.key === 'caller', userDetailCallsSort.asc)}
                                </button>
                              </th>
                              <th className="py-1.5 text-start font-semibold">
                                <button
                                  type="button"
                                  onClick={() => toggleUserDetailCallsSort('callee')}
                                  className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                                >
                                  {isEn ? 'Callee' : 'مخاطب'}
                                  {renderSortChevron(userDetailCallsSort.key === 'callee', userDetailCallsSort.asc)}
                                </button>
                              </th>
                              <th className="py-1.5 text-end font-semibold">
                                <button
                                  type="button"
                                  onClick={() => toggleUserDetailCallsSort('durationSec')}
                                  className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                                >
                                  {isEn ? 'Duration' : 'مدت'}
                                  {renderSortChevron(userDetailCallsSort.key === 'durationSec', userDetailCallsSort.asc)}
                                </button>
                              </th>
                              <th className="py-1.5 text-end font-semibold">
                                <button
                                  type="button"
                                  onClick={() => toggleUserDetailCallsSort('status')}
                                  className="cursor-pointer hover:text-sky-500 whitespace-nowrap"
                                >
                                  {isEn ? 'Status' : 'وضعیت'}
                                  {renderSortChevron(userDetailCallsSort.key === 'status', userDetailCallsSort.asc)}
                                </button>
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/20">
                            {filteredUserDetailCalls.slice(0, 250).map((c) => {
                              const userIds = new Set(
                                [
                                  userDetail.user.key,
                                  userDetail.user.username,
                                  userDetail.user.primaryExtension,
                                  ...(userDetail.user.extensions || []),
                                  userDetail.user.displayName,
                                ]
                                  .filter(Boolean)
                                  .map((v) => String(v).trim().toLowerCase())
                              );
                              const isFromUser =
                                userIds.has((c.callerNumber || '').trim().toLowerCase()) ||
                                userIds.has((c.callerName || '').trim().toLowerCase());
                              const isToUser =
                                userIds.has((c.calleeNumber || '').trim().toLowerCase()) ||
                                userIds.has((c.calleeName || '').trim().toLowerCase());
                              const isIncomingToUser =
                                (isToUser && !isFromUser) || (!isFromUser && c.direction === 'inbound');

                              const dirLabel = isIncomingToUser
                                ? c.scope === 'internal'
                                  ? isEn
                                    ? 'Inbound (Internal)'
                                    : 'ورودی (داخلی)'
                                  : isEn
                                  ? 'Inbound (External)'
                                  : 'ورودی (بیرون)'
                                : c.scope === 'internal'
                                ? isEn
                                  ? 'Outbound (Internal)'
                                  : 'خروجی (داخلی)'
                                : isEn
                                ? 'Outbound (External)'
                                : 'خروجی (بیرون)';

                              return (
                                <tr key={c.id}>
                                  <td className="py-1.5 font-mono tabular-nums whitespace-nowrap">
                                    {formatDateTime(
                                      c.startedAtMs || c.startedAt,
                                      isEn,
                                      userDetail.serverTimeZone ?? panelTz,
                                      userDetail.serverUtcOffsetMinutes ?? panelTzOffset,
                                      true
                                    )}
                                  </td>
                                  <td className="py-1.5 whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1.5 font-medium">
                                      {isIncomingToUser ? (
                                        <ArrowDown
                                          className="w-4 h-4 text-emerald-500 shrink-0"
                                          aria-label={isEn ? 'Incoming call' : 'تماس ورودی به کاربر'}
                                        />
                                      ) : (
                                        <ArrowUp
                                          className="w-4 h-4 text-blue-500 shrink-0"
                                          aria-label={isEn ? 'Outgoing call' : 'تماس خروجی از کاربر'}
                                        />
                                      )}
                                      <span>{dirLabel}</span>
                                      {c.status === 'missed' && (
                                        <span
                                          className="inline-flex items-center text-rose-500"
                                          title={isEn ? 'Missed call' : 'تماس بی‌پاسخ'}
                                        >
                                          <PhoneIncoming className="w-3.5 h-3.5 shrink-0" />
                                        </span>
                                      )}
                                    </span>
                                  </td>
                                  <td className="py-1.5">{c.callerName ? `${c.callerName} (${c.callerNumber})` : c.callerNumber}</td>
                                  <td className="py-1.5">{c.calleeName ? `${c.calleeName} (${c.calleeNumber})` : c.calleeNumber}</td>
                                  <td className="py-1.5 text-end font-mono tabular-nums">{formatDuration(c.durationSec, isEn)}</td>
                                  <td className="py-1.5 text-end whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center justify-end gap-1 font-semibold ${
                                        c.status === 'answered' ? 'text-emerald-500' : 'text-rose-500'
                                      }`}
                                    >
                                      {c.status === 'missed' && (
                                        <PhoneIncoming className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                      )}
                                      <span>
                                        {c.status === 'answered'
                                          ? isEn
                                            ? 'Answered'
                                            : 'پاسخ‌داده‌شده'
                                          : isEn
                                          ? 'Missed'
                                          : 'بی‌پاسخ'}
                                      </span>
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {showCustomReportModal && (baseSnapshot || snapshot) && (
        <ImagicleCustomReportModal
          isOpen={showCustomReportModal}
          onClose={() => setShowCustomReportModal(false)}
          isEn={isEn}
          isLightMode={isLightMode}
          connectorId={cacheState.selectedConnectorId}
          initialRange={cacheState.timeRange}
          initialFrom={cacheState.customFrom}
          initialTo={cacheState.customTo}
          initialDepartment={selectedDepartment}
          snapshot={(baseSnapshot || snapshot)!}
          onDownloadHtml={(filename, html) => triggerHtmlDownload(filename, html)}
          onPrintHtml={(html) => triggerHiddenIframePrint(html)}
        />
      )}
    </div>
  );
};

export default VoipImagicleView;
