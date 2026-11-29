import React, { useMemo, useState } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, ExternalLink, Globe, History, Network, RefreshCw } from 'lucide-react';
import { HelpdeskFortigateInspectionResult } from '../../services/api';
import {
  FortigateBandwidthSample,
  FortigatePollIntervalMs,
} from '../../services/helpdeskFortigateRamSession';

const IPV4_REGEX = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function formatBytesHuman(bytes: number | null | undefined): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = n;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(2)} ${units[idx]}`;
}

export function formatBitrateHuman(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return '—';
  const n = Math.max(0, Number(bps));
  if (n < 1000) return `${n.toFixed(0)} bps`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)} Kbps`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(2)} Mbps`;
  return `${(n / 1_000_000_000).toFixed(2)} Gbps`;
}

interface FortigateTrafficChartsProps {
  data: HelpdeskFortigateInspectionResult;
  samples: FortigateBandwidthSample[];
  isLightMode: boolean;
  isEn: boolean;
  autoPollMs: FortigatePollIntervalMs;
  onMeasureNow: () => void;
  onSetAutoPoll: (ms: FortigatePollIntervalMs) => void;
  onOpenIpInEndpointHelpdesk?: (ip: string) => void;
  busy?: boolean;
}

export const FortigateTrafficCharts: React.FC<FortigateTrafficChartsProps> = ({
  data,
  samples,
  isLightMode,
  isEn,
  autoPollMs,
  onMeasureNow,
  onSetAutoPoll,
  onOpenIpInEndpointHelpdesk,
  busy = false,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [appsViewMode, setAppsViewMode] = useState<'live' | 'retained'>('live');
  const [destsViewMode, setDestsViewMode] = useState<'live' | 'retained'>('live');

  const surfaceCls = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/90 border-slate-800 shadow-lg';
  const innerCls = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/70 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const ratePoints = useMemo(
    () => samples.filter((s) => s.txBps !== null && s.rxBps !== null),
    [samples]
  );

  const latestSample = samples.length > 0 ? samples[samples.length - 1] : null;
  const latestRate = ratePoints.length > 0 ? ratePoints[ratePoints.length - 1] : null;

  const peakTxBps = useMemo(
    () => ratePoints.reduce((m, s) => Math.max(m, s.txBps || 0), 0),
    [ratePoints]
  );
  const peakRxBps = useMemo(
    () => ratePoints.reduce((m, s) => Math.max(m, s.rxBps || 0), 0),
    [ratePoints]
  );

  // SVG chart dimensions
  const chartW = 760;
  const chartH = 230;
  const padL = 62;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const maxY = useMemo(() => {
    const peak = Math.max(1000, peakTxBps, peakRxBps);
    return peak * 1.18;
  }, [peakTxBps, peakRxBps]);

  const txPoints = useMemo(() => {
    if (ratePoints.length === 0) return [] as Array<{ x: number; y: number; s: FortigateBandwidthSample }>;
    return ratePoints.map((s, idx) => {
      const x =
        ratePoints.length === 1
          ? padL + plotW / 2
          : padL + (idx / Math.max(1, ratePoints.length - 1)) * plotW;
      const y = padT + plotH - (Math.max(0, s.txBps || 0) / maxY) * plotH;
      return { x, y, s };
    });
  }, [ratePoints, maxY, plotW, plotH]);

  const rxPoints = useMemo(() => {
    if (ratePoints.length === 0) return [] as Array<{ x: number; y: number; s: FortigateBandwidthSample }>;
    return ratePoints.map((s, idx) => {
      const x =
        ratePoints.length === 1
          ? padL + plotW / 2
          : padL + (idx / Math.max(1, ratePoints.length - 1)) * plotW;
      const y = padT + plotH - (Math.max(0, s.rxBps || 0) / maxY) * plotH;
      return { x, y, s };
    });
  }, [ratePoints, maxY, plotW, plotH]);

  const buildPolyline = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const buildAreaPath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length < 2) return '';
    const base = padT + plotH;
    const linePart = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    return `${linePart} L ${pts[pts.length - 1].x.toFixed(1)} ${base} L ${pts[0].x.toFixed(1)} ${base} Z`;
  };

  const hoveredSample =
    hoverIdx !== null && ratePoints[hoverIdx] ? ratePoints[hoverIdx] : latestRate;

  const totalTx = Math.max(0, data.trafficSummary.totalTxBytes);
  const totalRx = Math.max(0, data.trafficSummary.totalRxBytes);
  const totalVol = Math.max(1, totalTx + totalRx);
  const txShare = Math.round((totalTx / totalVol) * 100);
  const rxShare = 100 - txShare;

  const liveApps = data.trafficSummary.topApplications || [];
  const retainedApps = data.trafficSummary.historicalTopApplications || [];
  const activeApps = appsViewMode === 'live' ? liveApps : retainedApps;
  const maxAppBytes = Math.max(1, ...activeApps.map((a) => a.totalBytes));

  const liveDests = data.trafficSummary.topDestinations || [];
  const retainedDests = data.trafficSummary.historicalTopDestinations || [];
  const activeDests = destsViewMode === 'live' ? liveDests : retainedDests;
  const maxDestBytes = Math.max(1, ...activeDests.map((d) => d.totalBytes));

  return (
    <div className="space-y-5">
      {/* Live Send / Receive Speed Chart Card */}
      <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceCls}`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Activity className="w-4 h-4 text-teal-500 shrink-0" />
              <h3 className={`text-sm font-bold ${textPrimary}`}>
                {isEn
                  ? 'Live Send (TX) & Receive (RX) Throughput Chart'
                  : 'نمودار لحظه‌ای سرعت ارسال (Send / TX) و دریافت (Receive / RX)'}
              </h3>
              {autoPollMs > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/15 text-teal-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
                  {isEn
                    ? `Auto ${autoPollMs / 1000}s Active`
                    : `بروزرسانی خودکار هر ${autoPollMs / 1000} ثانیه`}
                </span>
              )}
            </div>
            <p className={`text-xs mt-0.5 ${textMuted}`}>
              {isEn
                ? 'Calculated strictly from live FortiGate firewall session counter deltas between real polls (Default: 5s).'
                : 'محاسبه‌شده منحصراً از اختلاف شمارنده‌های واقعی سشن‌ها در فورتی‌گیت بین نمونه‌برداری‌های متوالی (پیش‌فرض: هر ۵ ثانیه).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center rounded-lg border p-0.5 text-[11px] font-medium ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              {([0, 2000, 5000, 10000] as const).map((ms) => {
                const active = autoPollMs === ms;
                const label =
                  ms === 0
                    ? isEn
                      ? 'Manual'
                      : 'دستی'
                    : ms === 2000
                    ? isEn
                      ? 'Auto 2s'
                      : 'هر ۲ ثانیه'
                    : ms === 5000
                    ? isEn
                      ? 'Auto 5s'
                      : 'هر ۵ ثانیه'
                    : isEn
                    ? 'Auto 10s'
                    : 'هر ۱۰ ثانیه';
                return (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => onSetAutoPoll(ms)}
                    className={`px-2.5 py-1 rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white font-semibold'
                        : isLightMode
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onMeasureNow}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
                  : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-100'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-teal-500 ${busy ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Sample Speed Now' : 'ثبت نمونه سرعت الان'}</span>
            </button>
          </div>
        </div>

        {/* Live Speed Readout Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`rounded-lg border p-3 ${innerCls}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={textMuted}>
                {isEn ? 'Current Send Speed (TX)' : 'سرعت ارسال فعلی (Send)'}
              </span>
              <ArrowUpRight className="w-4 h-4 text-sky-500" />
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-sky-500" dir={ratePoints.length > 0 ? 'ltr' : undefined}>
              {ratePoints.length > 0 && hoveredSample
                ? formatBitrateHuman(hoveredSample.txBps)
                : busy || autoPollMs > 0
                ? isEn
                  ? 'Measuring...'
                  : 'در حال محاسبه...'
                : '—'}
            </div>
            <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
              {isEn ? 'Peak:' : 'بیشینه:'} {ratePoints.length > 0 ? formatBitrateHuman(peakTxBps) : '—'}
            </div>
          </div>

          <div className={`rounded-lg border p-3 ${innerCls}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={textMuted}>
                {isEn ? 'Current Receive Speed (RX)' : 'سرعت دریافت فعلی (Receive)'}
              </span>
              <ArrowDownLeft className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-500" dir={ratePoints.length > 0 ? 'ltr' : undefined}>
              {ratePoints.length > 0 && hoveredSample
                ? formatBitrateHuman(hoveredSample.rxBps)
                : busy || autoPollMs > 0
                ? isEn
                  ? 'Measuring...'
                  : 'در حال محاسبه...'
                : '—'}
            </div>
            <div className={`text-[10px] font-mono tabular-nums ${textMuted}`}>
              {isEn ? 'Peak:' : 'بیشینه:'} {ratePoints.length > 0 ? formatBitrateHuman(peakRxBps) : '—'}
            </div>
          </div>

          <div className={`rounded-lg border p-3 ${innerCls}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={textMuted}>
                {isEn ? 'Cumulative Session Send' : 'حجم کل ارسال (TX)'}
              </span>
              <span className="text-[10px] font-mono font-semibold text-sky-500">{txShare}%</span>
            </div>
            <div className={`mt-1 text-lg font-bold font-mono tabular-nums ${textPrimary}`} dir="ltr">
              {formatBytesHuman(data.trafficSummary.totalTxBytes)}
            </div>
            <div className={`text-[10px] ${textMuted}`}>
              {isEn ? `${data.trafficSummary.activeSessionCount} active sessions` : `${data.trafficSummary.activeSessionCount} نشست فعال`}
            </div>
          </div>

          <div className={`rounded-lg border p-3 ${innerCls}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={textMuted}>
                {isEn ? 'Cumulative Session Receive' : 'حجم کل دریافت (RX)'}
              </span>
              <span className="text-[10px] font-mono font-semibold text-emerald-500">{rxShare}%</span>
            </div>
            <div className={`mt-1 text-lg font-bold font-mono tabular-nums ${textPrimary}`} dir="ltr">
              {formatBytesHuman(data.trafficSummary.totalRxBytes)}
            </div>
            <div className={`text-[10px] ${textMuted}`}>
              {isEn ? 'Total:' : 'مجموع:'}{' '}
              <span className="font-mono" dir="ltr">
                {formatBytesHuman(data.trafficSummary.totalBytes)}
              </span>
            </div>
          </div>
        </div>

        {/* SVG Chart Body or Awaiting 2nd Real Sample */}
        {ratePoints.length < 1 ? (
          <div className={`rounded-lg border border-dashed p-6 text-center space-y-2 ${innerCls}`}>
            <Activity className={`w-6 h-6 mx-auto ${busy || autoPollMs > 0 ? 'text-teal-500 animate-pulse' : textMuted}`} />
            <div className={`text-xs font-semibold ${textPrimary}`}>
              {busy || autoPollMs > 0
                ? isEn
                  ? 'Baseline counters captured — measuring live TX/RX speed from 2nd FortiGate poll...'
                  : 'شمارنده پایه ثبت شد — در حال دریافت نمونه دوم برای محاسبه سرعت واقعی Send / Receive...'
                : isEn
                ? 'Baseline sample recorded — click "Sample Speed Now" to compute real-time TX/RX speed'
                : 'نمونه پایه ثبت شد — برای محاسبه سرعت لحظه‌ای (Send / Receive) روی «ثبت نمونه سرعت الان» کلیک کنید'}
            </div>
            <p className={`text-[11px] max-w-xl mx-auto ${textMuted}`}>
              {isEn
                ? `Default Auto 5s keeps updating speed points (paused automatically when tab is hidden). Baseline (${latestSample?.label || '-'}): TX ${formatBytesHuman(latestSample?.totalTxBytes)} · RX ${formatBytesHuman(latestSample?.totalRxBytes)}.`
                : `حالت پیش‌فرض «هر ۵ ثانیه» به‌صورت خودکار نمودار سرعت را بروز نگه می‌دارد (با مخفی‌شدن تب مرورگر متوقف می‌شود). نمونه پایه (${latestSample?.label || '-'}): ارسال ${formatBytesHuman(latestSample?.totalTxBytes)} · دریافت ${formatBytesHuman(latestSample?.totalRxBytes)}.`}
            </p>
          </div>
        ) : (
          <div className={`rounded-lg border p-3 ${innerCls}`} dir="ltr">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
              <div className="flex items-center gap-4 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-sky-500">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
                  {isEn ? 'Send (TX)' : 'ارسال (TX)'}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-500">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                  {isEn ? 'Receive (RX)' : 'دریافت (RX)'}
                </span>
              </div>
              {hoveredSample && (
                <div className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                  @{hoveredSample.label} · TX:{' '}
                  <strong className="text-sky-500">{formatBitrateHuman(hoveredSample.txBps)}</strong> ·
                  RX:{' '}
                  <strong className="text-emerald-500">
                    {formatBitrateHuman(hoveredSample.rxBps)}
                  </strong>{' '}
                  · {hoveredSample.activeSessionCount} sessions
                  {hoveredSample.rateSource === 'vpn_tunnel' ? ' · VPN counters' : ''}
                </div>
              )}
            </div>

            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-56 select-none overflow-visible"
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="fgtTxGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="fgtRxGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Y Labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padT + plotH * (1 - frac);
                const val = maxY * frac;
                return (
                  <g key={frac}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke={isLightMode ? '#e2e8f0' : '#1e293b'}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="10"
                      className="font-mono"
                      fill={isLightMode ? '#64748b' : '#94a3b8'}
                    >
                      {formatBitrateHuman(val)}
                    </text>
                  </g>
                );
              })}

              {/* Single-point lollipop stems so the very first speed delta is clearly plotted */}
              {ratePoints.length === 1 && txPoints[0] && rxPoints[0] && (
                <g>
                  <line
                    x1={txPoints[0].x - 10}
                    y1={padT + plotH}
                    x2={txPoints[0].x - 10}
                    y2={txPoints[0].y}
                    stroke="#0ea5e9"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeOpacity="0.65"
                  />
                  <line
                    x1={rxPoints[0].x + 10}
                    y1={padT + plotH}
                    x2={rxPoints[0].x + 10}
                    y2={rxPoints[0].y}
                    stroke="#10b981"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeOpacity="0.65"
                  />
                </g>
              )}

              {/* Area Fills */}
              {rxPoints.length >= 2 && (
                <path d={buildAreaPath(rxPoints)} fill="url(#fgtRxGrad)" />
              )}
              {txPoints.length >= 2 && (
                <path d={buildAreaPath(txPoints)} fill="url(#fgtTxGrad)" />
              )}

              {/* Lines */}
              {rxPoints.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={buildPolyline(rxPoints)}
                />
              )}
              {txPoints.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={buildPolyline(txPoints)}
                />
              )}

              {/* Data Points + Interactive Columns */}
              {ratePoints.map((s, idx) => {
                const txP = txPoints[idx];
                const rxP = rxPoints[idx];
                const isSingle = ratePoints.length === 1;
                const txCx = isSingle ? txP.x - 10 : txP.x;
                const rxCx = isSingle ? rxP.x + 10 : rxP.x;
                const isHov = hoverIdx === idx;
                const stepW = ratePoints.length > 1 ? plotW / (ratePoints.length - 1) : plotW;
                return (
                  <g
                    key={s.timestampMs}
                    onMouseEnter={() => setHoverIdx(idx)}
                    className="cursor-crosshair"
                  >
                    <rect
                      x={txP.x - stepW / 2}
                      y={padT}
                      width={Math.max(12, stepW)}
                      height={plotH}
                      fill="transparent"
                    />
                    {isHov && (
                      <line
                        x1={txP.x}
                        y1={padT}
                        x2={txP.x}
                        y2={padT + plotH}
                        stroke={isLightMode ? '#94a3b8' : '#475569'}
                        strokeDasharray="2 2"
                      />
                    )}
                    <circle
                      cx={rxCx}
                      cy={rxP.y}
                      r={isHov || isSingle ? 5 : 3.2}
                      fill="#10b981"
                      stroke={isLightMode ? '#ffffff' : '#0f172a'}
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={txCx}
                      cy={txP.y}
                      r={isHov || isSingle ? 5 : 3.2}
                      fill="#0ea5e9"
                      stroke={isLightMode ? '#ffffff' : '#0f172a'}
                      strokeWidth="1.5"
                    />
                    {(idx === 0 ||
                      idx === ratePoints.length - 1 ||
                      idx % Math.max(1, Math.ceil(ratePoints.length / 6)) === 0) && (
                      <text
                        x={txP.x}
                        y={padT + plotH + 18}
                        textAnchor="middle"
                        fontSize="10"
                        className="font-mono"
                        fill={isLightMode ? '#64748b' : '#94a3b8'}
                      >
                        {s.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Breakdown Row: Top Applications & Top Destinations (With Live vs Retained History Tabs) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Applications Bandwidth Bar Chart */}
        <div className={`rounded-xl border p-4 space-y-3 ${surfaceCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-4 h-4 text-sky-500 shrink-0" />
              <h4 className={`text-xs font-bold truncate ${textPrimary}`}>
                {isEn
                  ? 'Top Applications / Services by Bandwidth'
                  : 'پرمصرف‌ترین سرویس‌ها و اپلیکیشن‌ها (پهنای‌باند)'}
              </h4>
            </div>

            <div
              className={`inline-flex items-center rounded-lg border p-0.5 text-[10px] font-semibold shrink-0 ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setAppsViewMode('live')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition cursor-pointer ${
                  appsViewMode === 'live'
                    ? 'bg-sky-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Activity className="w-3 h-3" />
                <span>{isEn ? `Live (${liveApps.length})` : `لایو (${liveApps.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setAppsViewMode('retained')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition cursor-pointer ${
                  appsViewMode === 'retained'
                    ? 'bg-indigo-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <History className="w-3 h-3" />
                <span>
                  {isEn ? `Retained History (${retainedApps.length})` : `تاریخچه (${retainedApps.length})`}
                </span>
              </button>
            </div>
          </div>

          {activeApps.length === 0 ? (
            <div className={`rounded-lg border p-4 text-center text-xs ${innerCls} ${textMuted}`}>
              {appsViewMode === 'live'
                ? isEn
                  ? 'No active session applications right now. Switch to "Retained History" to see closed/past apps.'
                  : 'در این لحظه سشن فعالی باز نیست. برای مشاهده سرویس‌های قبلی روی تب «تاریخچه» کلیک کنید.'
                : isEn
                ? 'No retained application records yet for this query.'
                : 'هنوز رکوردی در تاریخچه سرویس‌های این کاربر ثبت نشده است.'}
            </div>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pe-1">
              {activeApps.slice(0, 14).map((app) => {
                const txPct = Math.max(2, Math.round((app.txBytes / maxAppBytes) * 100));
                const rxPct = Math.max(2, Math.round((app.rxBytes / maxAppBytes) * 100));
                const sumPct = Math.min(100, Math.round((app.totalBytes / maxAppBytes) * 100));
                const hosts = Array.isArray(app.topHosts) ? app.topHosts : [];
                return (
                  <div key={`${appsViewMode}-${app.name}`} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`font-mono font-semibold truncate ${textPrimary}`} dir="ltr">
                          {app.name}
                        </span>
                        {appsViewMode === 'retained' && app.lastSeen && app.lastSeen !== '-' && (
                          <span className={`text-[10px] font-mono shrink-0 ${textMuted}`} dir="ltr">
                            {app.lastSeen}
                          </span>
                        )}
                      </div>
                      <span className={`text-[11px] font-mono tabular-nums shrink-0 ${textMuted}`} dir="ltr">
                        {formatBytesHuman(app.totalBytes)} ({app.sessionCount})
                      </span>
                    </div>
                    <div
                      className={`w-full h-2.5 rounded-full overflow-hidden flex ${
                        isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                      }`}
                    >
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${Math.min(sumPct, rxPct)}%` }}
                        title={`RX: ${formatBytesHuman(app.rxBytes)}`}
                      />
                      <div
                        className="h-full bg-sky-500"
                        style={{ width: `${Math.min(Math.max(0, sumPct - rxPct), txPct)}%` }}
                        title={`TX: ${formatBytesHuman(app.txBytes)}`}
                      />
                    </div>
                    {hosts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5" dir="ltr">
                        {hosts.map((h, hIdx) => {
                          const canClickIp = Boolean(
                            onOpenIpInEndpointHelpdesk && h.ip && h.ip !== '0.0.0.0' && IPV4_REGEX.test(h.ip.trim())
                          );
                          return (
                            <span
                              key={`${h.ip}-${h.port ?? hIdx}`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono max-w-full ${
                                isLightMode
                                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                                  : 'bg-slate-950 border-slate-800 text-slate-300'
                              }`}
                            >
                              {h.address && (
                                <span className="font-semibold text-sky-500 truncate max-w-[190px]">
                                  {h.address}
                                </span>
                              )}
                              {canClickIp ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenIpInEndpointHelpdesk?.(h.ip)}
                                  title={
                                    isEn
                                      ? `Open ${h.ip} in On-Demand Target Workstation Session (with operator credentials)`
                                      : `باز کردن ${h.ip} در صفحه On-Demand Target Workstation Session با نام کاربری و رمز اپراتور`
                                  }
                                  className={`inline-flex items-center gap-0.5 underline decoration-dotted underline-offset-2 hover:text-sky-400 cursor-pointer ${
                                    h.address ? textMuted : `${textPrimary} font-semibold`
                                  }`}
                                >
                                  <span>
                                    {h.address
                                      ? `(${h.ip}${h.port ? `:${h.port}` : ''})`
                                      : `${h.ip}${h.port ? `:${h.port}` : ''}`}
                                  </span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-70 shrink-0" />
                                </button>
                              ) : (
                                <span className={h.address ? textMuted : `${textPrimary} font-semibold`}>
                                  {h.address ? `(${h.ip}${h.port ? `:${h.port}` : ''})` : `${h.ip}${h.port ? `:${h.port}` : ''}`}
                                </span>
                              )}
                              <span className={textMuted}>· {formatBytesHuman(h.bytes)}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Destinations Bandwidth Bar Chart */}
        <div className={`rounded-xl border p-4 space-y-3 ${surfaceCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Network className="w-4 h-4 text-teal-500 shrink-0" />
              <h4 className={`text-xs font-bold truncate ${textPrimary}`}>
                {isEn
                  ? 'Top Destinations Accessed (Address & IP)'
                  : 'پرمصرف‌ترین مقصدهای ترافیک (آدرس و IP)'}
              </h4>
            </div>

            <div
              className={`inline-flex items-center rounded-lg border p-0.5 text-[10px] font-semibold shrink-0 ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setDestsViewMode('live')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition cursor-pointer ${
                  destsViewMode === 'live'
                    ? 'bg-teal-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Activity className="w-3 h-3" />
                <span>{isEn ? `Live (${liveDests.length})` : `لایو (${liveDests.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setDestsViewMode('retained')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition cursor-pointer ${
                  destsViewMode === 'retained'
                    ? 'bg-indigo-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <History className="w-3 h-3" />
                <span>
                  {isEn ? `Retained History (${retainedDests.length})` : `تاریخچه (${retainedDests.length})`}
                </span>
              </button>
            </div>
          </div>

          {activeDests.length === 0 ? (
            <div className={`rounded-lg border p-4 text-center text-xs ${innerCls} ${textMuted}`}>
              {destsViewMode === 'live'
                ? isEn
                  ? 'No active destination flows right now. Switch to "Retained History" to inspect past destinations.'
                  : 'مقصد فعالی در سشن‌های باز هم‌اکنون وجود ندارد. برای بررسی مقصدهای قبلی روی تب «تاریخچه» کلیک کنید.'
                : isEn
                ? 'No retained destination records yet for this query.'
                : 'هنوز رکوردی در تاریخچه مقصدهای این کاربر ثبت نشده است.'}
            </div>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pe-1">
              {activeDests.slice(0, 16).map((dest) => {
                const widthPct = Math.max(4, Math.round((dest.totalBytes / maxDestBytes) * 100));
                const primaryAddress = dest.dstHostname || '';
                const cmdbObjLabel = dest.dstAddressLabel && dest.dstAddressLabel !== primaryAddress ? dest.dstAddressLabel : '';
                const portSuffix =
                  Array.isArray(dest.samplePorts) && dest.samplePorts.length > 0
                    ? `:${dest.samplePorts.slice(0, 3).join(',')}`
                    : '';
                return (
                  <div key={`${destsViewMode}-${dest.dstIp}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase shrink-0 ${
                            dest.isInternal
                              ? isLightMode
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-amber-500/20 text-amber-300'
                              : isLightMode
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {dest.isInternal ? (isEn ? 'LAN/INT' : 'داخلی') : isEn ? 'WAN' : 'اینترنت'}
                        </span>
                        <div className="min-w-0 truncate font-mono" dir="ltr">
                          {primaryAddress || cmdbObjLabel ? (
                            <>
                              <span className={`font-semibold ${textPrimary}`}>
                                {primaryAddress || cmdbObjLabel}
                              </span>
                              {primaryAddress && cmdbObjLabel && (
                                <span className="ml-1 px-1 py-0.2 rounded bg-indigo-500/10 text-indigo-400 text-[10px]">
                                  {cmdbObjLabel}
                                </span>
                              )}
                              {onOpenIpInEndpointHelpdesk && dest.dstIp && IPV4_REGEX.test(dest.dstIp.trim()) ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenIpInEndpointHelpdesk(dest.dstIp)}
                                  title={
                                    isEn
                                      ? `Open ${dest.dstIp} in On-Demand Target Workstation Session`
                                      : `باز کردن ${dest.dstIp} در صفحه On-Demand Target Workstation Session`
                                  }
                                  className={`ml-1.5 inline-flex items-center gap-0.5 text-[11px] underline decoration-dotted underline-offset-2 hover:text-sky-400 cursor-pointer ${textMuted}`}
                                >
                                  <span>
                                    ({dest.dstIp}
                                    {portSuffix})
                                  </span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-70 shrink-0" />
                                </button>
                              ) : (
                                <span className={`ml-1.5 text-[11px] ${textMuted}`}>
                                  ({dest.dstIp}
                                  {portSuffix})
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              {onOpenIpInEndpointHelpdesk && dest.dstIp && IPV4_REGEX.test(dest.dstIp.trim()) ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenIpInEndpointHelpdesk(dest.dstIp)}
                                  title={
                                    isEn
                                      ? `Open ${dest.dstIp} in On-Demand Target Workstation Session`
                                      : `باز کردن ${dest.dstIp} در صفحه On-Demand Target Workstation Session`
                                  }
                                  className={`inline-flex items-center gap-1 font-semibold underline decoration-dotted underline-offset-2 hover:text-sky-400 cursor-pointer ${textPrimary}`}
                                >
                                  <span>
                                    {dest.dstIp}
                                    {portSuffix}
                                  </span>
                                  <ExternalLink className="w-3 h-3 opacity-70 shrink-0" />
                                </button>
                              ) : (
                                <span className={`font-semibold ${textPrimary}`}>
                                  {dest.dstIp}
                                  {portSuffix}
                                </span>
                              )}
                              <span className={`ml-1.5 text-[10px] ${textMuted}`}>
                                · {dest.service}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0" dir="ltr">
                        {destsViewMode === 'retained' && dest.lastSeen && dest.lastSeen !== '-' && (
                          <span className={`text-[10px] font-mono ${textMuted}`}>{dest.lastSeen}</span>
                        )}
                        <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                          {formatBytesHuman(dest.totalBytes)} ({dest.sessionCount})
                        </span>
                      </div>
                    </div>
                    <div
                      className={`w-full h-2.5 rounded-full overflow-hidden ${
                        isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full ${
                          dest.isInternal ? 'bg-amber-500' : 'bg-teal-500'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
