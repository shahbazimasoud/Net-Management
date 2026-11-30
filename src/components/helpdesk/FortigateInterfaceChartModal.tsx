import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, Globe, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  fetchFortigateMonitorInterfaceHistory,
  FortigateInterfaceTrafficHistoryResult,
  FortigateMonitorTrafficHistoryPoint,
  FortigateMonitorWanLink,
  FortigateMonitorWindow,
} from '../../services/api';
import { ModalHeaderControls } from '../common/ModalHeaderControls';
import { FieldInfoTooltip } from '../vpn/FieldInfoTooltip';

export interface FortigateInterfaceChartModalRestorePayload {
  iface: FortigateMonitorWanLink;
  connectorId: string;
  vdom: string;
  windowMode: FortigateMonitorWindow;
  liveSeries: FortigateMonitorTrafficHistoryPoint[];
}

let pendingRestoredInterfaceChart: FortigateInterfaceChartModalRestorePayload | null = null;

export function setPendingInterfaceChartRestore(
  payload: FortigateInterfaceChartModalRestorePayload | null
): void {
  pendingRestoredInterfaceChart = payload;
}

export function consumePendingInterfaceChartRestore(): FortigateInterfaceChartModalRestorePayload | null {
  const next = pendingRestoredInterfaceChart;
  pendingRestoredInterfaceChart = null;
  return next;
}

interface FortigateInterfaceChartModalProps {
  isOpen: boolean;
  iface: FortigateMonitorWanLink | null;
  connectorId: string;
  vdom?: string;
  initialWindow?: FortigateMonitorWindow;
  initialLiveSeries?: FortigateMonitorTrafficHistoryPoint[];
  isLightMode: boolean;
  isEn: boolean;
  onClose: () => void;
  onMinimize: (currentWindow: FortigateMonitorWindow, liveSeries: FortigateMonitorTrafficHistoryPoint[]) => void;
}

function formatBytes(bytes: number | null | undefined): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = n;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

function formatBps(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return '—';
  if (bps < 1000) return `${Math.round(bps)} bps`;
  if (bps < 1_000_000) return `${(bps / 1000).toFixed(1)} Kbps`;
  if (bps < 1_000_000_000) return `${(bps / 1_000_000).toFixed(2)} Mbps`;
  return `${(bps / 1_000_000_000).toFixed(2)} Gbps`;
}

function formatShortTime(iso: string, isEn: boolean, includeDate: boolean): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      ...(includeDate ? { month: 'short', day: 'numeric' } : {}),
      hour: '2-digit',
      minute: '2-digit',
      second: includeDate ? undefined : '2-digit',
    });
  } catch {
    return d.toISOString().slice(11, 19);
  }
}

export const FortigateInterfaceChartModal: React.FC<FortigateInterfaceChartModalProps> = ({
  isOpen,
  iface,
  connectorId,
  vdom = '',
  initialWindow = 'live',
  initialLiveSeries = [],
  isLightMode,
  isEn,
  onClose,
  onMinimize,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [windowMode, setWindowMode] = useState<FortigateMonitorWindow>(initialWindow);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [historyResult, setHistoryResult] = useState<FortigateInterfaceTrafficHistoryResult | null>(null);
  const [liveSeries, setLiveSeries] = useState<FortigateMonitorTrafficHistoryPoint[]>(initialLiveSeries);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen || !iface) return;
    setWindowMode(initialWindow);
    setLiveSeries(
      initialLiveSeries.length > 0
        ? initialLiveSeries.slice(-45)
        : iface.txBps !== null || iface.rxBps !== null
        ? [{ timestamp: new Date().toISOString(), txBps: iface.txBps, rxBps: iface.rxBps }]
        : []
    );
    setHoverIdx(null);
    setErrorMsg(null);
  }, [isOpen, iface?.name, initialWindow]);

  const fetchData = useCallback(
    async (silent = false) => {
      if (!isOpen || !iface || !connectorId) return;
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchFortigateMonitorInterfaceHistory({
          connectorId,
          interfaceName: iface.name,
          vdom: vdom || undefined,
          window: windowMode,
        });
        setHistoryResult(res.data);
        if (windowMode === 'live' && res.data.interfaceInfo) {
          const info = res.data.interfaceInfo;
          setLiveSeries((prev) => {
            const nextPt: FortigateMonitorTrafficHistoryPoint = {
              timestamp: res.data.collectedAt,
              txBps: info.txBps,
              rxBps: info.rxBps,
            };
            return [...prev, nextPt].slice(-60);
          });
        }
      } catch (err: any) {
        setErrorMsg(
          isEn
            ? err?.message || 'Failed to retrieve interface telemetry from FortiGate.'
            : err?.errorFa || err?.message || 'خطا در دریافت تلمتری اینترفیس از فورتی‌گیت.'
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isOpen, iface, connectorId, vdom, windowMode, isEn]
  );

  useEffect(() => {
    if (!isOpen || !iface) return;
    void fetchData(false);
  }, [isOpen, iface?.name, windowMode, fetchData]);

  // Live auto-poll (every 4s in Live mode, faster 1.6s if waiting for 2nd counter-delta sample)
  useEffect(() => {
    if (!isOpen || !iface || windowMode !== 'live') return;
    const validCount = liveSeries.filter((p) => p.txBps !== null || p.rxBps !== null).length;
    const delay = validCount < 2 ? 1600 : 5000;
    const timer = window.setTimeout(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchData(true);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isOpen, iface, windowMode, liveSeries, fetchData]);

  const activeInfo = historyResult?.interfaceInfo || iface;

  const series: FortigateMonitorTrafficHistoryPoint[] = useMemo(() => {
    if (windowMode === 'live') return liveSeries;
    return historyResult?.trafficHistory || [];
  }, [windowMode, liveSeries, historyResult]);

  const validPoints = useMemo(
    () => series.filter((p) => p.txBps !== null || p.rxBps !== null),
    [series]
  );

  const stats = useMemo(() => {
    let peakRx = 0;
    let peakTx = 0;
    let sumRx = 0;
    let sumTx = 0;
    let countRx = 0;
    let countTx = 0;
    for (const pt of validPoints) {
      if (pt.rxBps !== null && Number.isFinite(pt.rxBps)) {
        peakRx = Math.max(peakRx, pt.rxBps);
        sumRx += pt.rxBps;
        countRx += 1;
      }
      if (pt.txBps !== null && Number.isFinite(pt.txBps)) {
        peakTx = Math.max(peakTx, pt.txBps);
        sumTx += pt.txBps;
        countTx += 1;
      }
    }
    const lastPt = validPoints.length > 0 ? validPoints[validPoints.length - 1] : null;
    return {
      currentRx: activeInfo?.rxBps ?? lastPt?.rxBps ?? null,
      currentTx: activeInfo?.txBps ?? lastPt?.txBps ?? null,
      peakRx: countRx > 0 ? peakRx : null,
      peakTx: countTx > 0 ? peakTx : null,
      avgRx: countRx > 0 ? sumRx / countRx : null,
      avgTx: countTx > 0 ? sumTx / countTx : null,
    };
  }, [validPoints, activeInfo]);

  if (!isOpen || !iface || typeof document === 'undefined') return null;

  const modalBg = isLightMode
    ? 'bg-white border border-slate-200 text-slate-900 shadow-2xl'
    : 'bg-slate-950 border border-slate-800 text-slate-100 shadow-2xl';
  const subCard = isLightMode
    ? 'bg-slate-50 border border-slate-200'
    : 'bg-slate-900/80 border border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const chartW = 760;
  const chartH = 260;
  const padL = 62;
  const padR = 18;
  const padT = 20;
  const padB = 34;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const maxBpsVal = Math.max(
    100_000,
    ...series.map((p) => Math.max(p.txBps || 0, p.rxBps || 0))
  );

  const buildPolyline = (getter: (p: FortigateMonitorTrafficHistoryPoint) => number | null): string => {
    if (series.length < 2) return '';
    const pts: string[] = [];
    series.forEach((p, idx) => {
      const val = getter(p);
      if (val === null) return;
      const x = padL + (idx / Math.max(1, series.length - 1)) * innerW;
      const y = padT + innerH - Math.min(1, Math.max(0, val / maxBpsVal)) * innerH;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    });
    return pts.join(' ');
  };

  const rxPolyline = buildPolyline((p) => p.rxBps);
  const txPolyline = buildPolyline((p) => p.txBps);

  const windowOptions: Array<{ id: FortigateMonitorWindow; labelEn: string; labelFa: string }> = [
    { id: 'live', labelEn: 'Live', labelFa: 'زنده' },
    { id: '1h', labelEn: '1H (FortiOS)', labelFa: '۱ ساعت' },
    { id: '24h', labelEn: '24H (FortiOS)', labelFa: '۲۴ ساعت' },
    { id: '7d', labelEn: '7D (FortiOS)', labelFa: '۷ روز' },
  ];

  return createPortal(
    <div
      className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center ${
        isMaximized ? 'p-0' : 'p-3 sm:p-5'
      } ${isLightMode ? 'bg-slate-900/45' : 'bg-black/70'} backdrop-blur-xs`}
      onClick={onClose}
      dir={isEn ? 'ltr' : 'rtl'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col overflow-hidden transition-all ${modalBg} ${
          isMaximized ? 'w-full h-full rounded-none' : 'w-full max-w-4xl max-h-full rounded-2xl'
        }`}
      >
        {/* Header with mandatory Close, Minimize, and Maximize controls */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800 bg-slate-900/90'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-teal-500/15 text-teal-500 shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`text-sm sm:text-base font-bold font-mono truncate ${textPrimary}`} dir="ltr">
                  {activeInfo?.name || iface.name}
                  {activeInfo?.alias ? ` · ${activeInfo.alias}` : ''}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                    activeInfo?.linkUp
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-rose-500/15 text-rose-500'
                  }`}
                >
                  {activeInfo?.linkUp ? 'UP' : 'DOWN'}
                </span>
              </div>
              <p className={`text-xs truncate ${textMuted}`} dir="ltr">
                {activeInfo?.ip || activeInfo?.role.toUpperCase()}
                {activeInfo?.speedMbps ? ` · ${activeInfo.speedMbps} Mbps` : ''}
                {vdom ? ` · VDOM: ${vdom}` : ''}
              </p>
            </div>
          </div>

          <ModalHeaderControls
            onClose={onClose}
            onMinimize={() => onMinimize(windowMode, liveSeries)}
            onMaximizeToggle={() => setIsMaximized((v) => !v)}
            isMaximized={isMaximized}
            isLightMode={isLightMode}
            isEn={isEn}
          />
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Controls Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-xs font-semibold flex items-center ${textMuted}`}>
                <span>{isEn ? 'Time Window:' : 'بازه زمانی نمودار:'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'FortiOS Interface Traffic Window' : 'بازه زمانی نمودار اینترفیس فورتی‌گیت'}
                  infoWhatEn="Selects between live polling counter-delta sampling and FortiOS native traffic-history windows (1H / 24H / 7D)."
                  infoWhatFa="بین نمونه‌برداری زنده از شمارنده اینترفیس و بازه‌های تاریخی بومی فورتی‌اواس (۱ ساعت، ۲۴ ساعت و ۷ روز) انتخاب می‌کند."
                  infoWhyEn="Allows real-time second-by-second troubleshooting or reviewing historical interface congestion directly from FortiGate without synthetic data."
                  infoWhyFa="امکان عیب‌یابی لحظه‌ای گلوگاه پهنای باند یا بررسی تاریخچه مصرف واقعی لینک بدون داده ساختگی را فراهم می‌کند."
                  infoExampleEn="Use Live during active downloads; switch to 24H or 7D to inspect daily peak traffic."
                  infoExampleFa="در زمان دانلود سنگین از حالت «زنده» و برای بررسی اوج مصرف روزانه از «۲۴ ساعت» یا «۷ روز» استفاده کنید."
                />
              </span>

              <div
                className={`inline-flex items-center rounded-lg p-0.5 border ${
                  isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
                }`}
              >
                {windowOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWindowMode(opt.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                      windowMode === opt.id
                        ? 'bg-teal-600 text-white shadow-xs'
                        : isLightMode
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {isEn ? opt.labelEn : opt.labelFa}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchData(false)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-xl p-3 border border-rose-500/40 bg-rose-500/10 text-xs text-rose-400">
              {errorMsg}
            </div>
          )}

          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className={`rounded-xl p-3 ${subCard}`}>
              <div className={`text-[11px] flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Current RX / TX' : 'سرعت لحظه‌ای RX / TX'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Live Interface Rate' : 'نرخ لحظه‌ای لینک'}
                  infoWhatEn="Authentic RX (download) and TX (upload) bitrate measured on this specific interface."
                  infoWhatFa="نرخ واقعی دریافت (RX) و ارسال (TX) محاسبه‌شده روی همین اینترفیس فورتی‌گیت."
                  infoWhyEn="Verifies current link saturation vs interface link speed."
                  infoWhyFa="میزان اشغال واقعی لینک نسبت به ظرفیت اسمی را نشان می‌دهد."
                  infoExampleEn="↓ 42.5 Mbps / ↑ 8.2 Mbps on wan1"
                  infoExampleFa="↓ 42.5 Mbps / ↑ 8.2 Mbps روی wan1"
                />
              </div>
              <div className="mt-1.5 text-xs sm:text-sm font-bold font-mono tabular-nums space-y-0.5" dir="ltr">
                <div className="text-emerald-400">↓ {formatBps(stats.currentRx)}</div>
                <div className="text-sky-400">↑ {formatBps(stats.currentTx)}</div>
              </div>
            </div>

            <div className={`rounded-xl p-3 ${subCard}`}>
              <div className={`text-[11px] ${textMuted}`}>
                {isEn ? 'Peak Rate (Window)' : 'بیشترین نرخ در بازه'}
              </div>
              <div className="mt-1.5 text-xs sm:text-sm font-bold font-mono tabular-nums space-y-0.5" dir="ltr">
                <div className="text-emerald-400">↓ {formatBps(stats.peakRx)}</div>
                <div className="text-sky-400">↑ {formatBps(stats.peakTx)}</div>
              </div>
            </div>

            <div className={`rounded-xl p-3 ${subCard}`}>
              <div className={`text-[11px] ${textMuted}`}>
                {isEn ? 'Average Rate' : 'میانگین نرخ در بازه'}
              </div>
              <div className="mt-1.5 text-xs sm:text-sm font-bold font-mono tabular-nums space-y-0.5" dir="ltr">
                <div className="text-emerald-400">↓ {formatBps(stats.avgRx)}</div>
                <div className="text-sky-400">↑ {formatBps(stats.avgTx)}</div>
              </div>
            </div>

            <div className={`rounded-xl p-3 ${subCard}`}>
              <div className={`text-[11px] ${textMuted}`}>
                {isEn ? 'Total Volume & Errors' : 'حجم کل و خطاهای فیزیکی'}
              </div>
              <div className="mt-1.5 text-xs font-mono tabular-nums space-y-0.5" dir="ltr">
                <div className={textPrimary}>
                  ↓ {formatBytes(activeInfo?.rxBytes)} · ↑ {formatBytes(activeInfo?.txBytes)}
                </div>
                <div className={(activeInfo?.rxErrors || 0) + (activeInfo?.txErrors || 0) > 0 ? 'text-rose-400' : textMuted}>
                  Err RX/TX: {activeInfo?.rxErrors ?? 0} / {activeInfo?.txErrors ?? 0}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive SVG Chart */}
          <div className={`rounded-xl p-4 ${subCard}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-500" />
                <span className={`text-xs font-bold ${textPrimary}`}>
                  {isEn
                    ? `Throughput Chart (${windowMode.toUpperCase()})`
                    : `نمودار ترافیک اینترفیس (${windowMode.toUpperCase()})`}
                </span>
                <span className={`text-[11px] font-mono ${textMuted}`}>
                  ({validPoints.length} {isEn ? 'samples' : 'نمونه'})
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400 inline-block" />
                  <span>{isEn ? 'Download (RX)' : 'دریافت (RX)'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-sky-400">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 inline-block" />
                  <span>{isEn ? 'Upload (TX)' : 'ارسال (TX)'}</span>
                </span>
              </div>
            </div>

            {validPoints.length === 0 ? (
              <div className={`h-[240px] rounded-lg px-4 text-center flex flex-col items-center justify-center gap-1.5 text-xs ${textMuted}`}>
                {loading ? (
                  <span>
                    {isEn
                      ? 'Querying FortiOS interface telemetry...'
                      : 'در حال دریافت آمار مستقیم اینترفیس از فورتی‌گیت...'}
                  </span>
                ) : windowMode === 'live' ? (
                  <span>
                    {isEn
                      ? 'Waiting for consecutive FortiOS byte-counter samples to compute live Mbps rate...'
                      : 'در انتظار دریافت نمونه دوم شمارنده واقعی فورتی‌گیت برای رسم نمودار زنده...'}
                  </span>
                ) : (
                  <>
                    <span>
                      {isEn
                        ? `FortiGate returned 0 traffic-history points for ${activeInfo?.name || iface.name} (${windowMode.toUpperCase()}). Ensure "set monitor-bandwidth enable" is enabled on this interface in FortiOS or switch to Live mode.`
                        : `فورتی‌گیت برای اینترفیس ${activeInfo?.name || iface.name} در بازه ${windowMode.toUpperCase()} نقطه‌ای برنگرداند (دستور «set monitor-bandwidth enable» را روی اینترفیس در فورتی‌گیت بررسی کنید یا از حالت زنده استفاده کنید).`}
                    </span>
                    {historyResult?.diagnostics?.find((d) => d.module === 'traffic_history' && d.error)?.error && (
                      <span className="font-mono text-[11px] opacity-80" dir="ltr">
                        {historyResult.diagnostics.find((d) => d.module === 'traffic_history')?.error}
                      </span>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="relative" dir="ltr">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-[250px] select-none overflow-visible"
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padT + innerH * (1 - ratio);
                    const tickVal = maxBpsVal * ratio;
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={chartW - padR}
                          y2={y}
                          stroke={isLightMode ? '#e2e8f0' : '#1e293b'}
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className={`text-[10px] font-mono ${isLightMode ? 'fill-slate-500' : 'fill-slate-400'}`}
                        >
                          {formatBps(tickVal).replace(' Mbps', 'M').replace(' Kbps', 'K')}
                        </text>
                      </g>
                    );
                  })}

                  {rxPolyline && (
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={rxPolyline}
                    />
                  )}
                  {txPolyline && (
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={txPolyline}
                    />
                  )}

                  {series.length === 1 && (
                    <>
                      {series[0].rxBps !== null && (
                        <circle
                          cx={padL + innerW / 2}
                          cy={padT + innerH - Math.min(1, Math.max(0, (series[0].rxBps || 0) / maxBpsVal)) * innerH}
                          r="4"
                          fill="#10b981"
                        />
                      )}
                      {series[0].txBps !== null && (
                        <circle
                          cx={padL + innerW / 2}
                          cy={padT + innerH - Math.min(1, Math.max(0, (series[0].txBps || 0) / maxBpsVal)) * innerH}
                          r="4"
                          fill="#38bdf8"
                        />
                      )}
                    </>
                  )}

                  {series.map((pt, idx) => {
                    const x =
                      series.length === 1
                        ? padL + innerW / 2
                        : padL + (idx / Math.max(1, series.length - 1)) * innerW;
                    const sliceW = Math.max(8, innerW / Math.max(1, series.length));
                    return (
                      <g key={pt.timestamp + idx} onMouseEnter={() => setHoverIdx(idx)}>
                        <rect x={x - sliceW / 2} y={padT} width={sliceW} height={innerH} fill="transparent" />
                        {hoverIdx === idx && (
                          <line
                            x1={x}
                            y1={padT}
                            x2={x}
                            y2={padT + innerH}
                            stroke={isLightMode ? '#64748b' : '#94a3b8'}
                            strokeDasharray="2 2"
                          />
                        )}
                      </g>
                    );
                  })}

                  {[0, Math.floor(series.length / 2), series.length - 1]
                    .filter((i, pos, arr) => series[i] && arr.indexOf(i) === pos)
                    .map((idx) => {
                      const x =
                        series.length === 1
                          ? padL + innerW / 2
                          : padL + (idx / Math.max(1, series.length - 1)) * innerW;
                      return (
                        <text
                          key={idx}
                          x={x}
                          y={chartH - 6}
                          textAnchor={
                            series.length === 1
                              ? 'middle'
                              : idx === 0
                              ? 'start'
                              : idx === series.length - 1
                              ? 'end'
                              : 'middle'
                          }
                          className={`text-[10px] font-mono ${isLightMode ? 'fill-slate-500' : 'fill-slate-400'}`}
                        >
                          {formatShortTime(
                            series[idx].timestamp,
                            true,
                            windowMode === '24h' || windowMode === '7d'
                          )}
                        </text>
                      );
                    })}
                </svg>

                {hoverIdx !== null && series[hoverIdx] && (
                  <div
                    className={`mt-2 px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums flex flex-wrap items-center justify-between gap-3 ${
                      isLightMode ? 'bg-white border border-slate-200' : 'bg-slate-950 border border-slate-800'
                    }`}
                  >
                    <span className={textMuted}>
                      {formatShortTime(series[hoverIdx].timestamp, isEn, true)}
                    </span>
                    <span className="text-emerald-400">RX: {formatBps(series[hoverIdx].rxBps)}</span>
                    <span className="text-sky-400">TX: {formatBps(series[hoverIdx].txBps)}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Packet counters & SD-WAN SLA details */}
          {activeInfo && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className={`rounded-xl p-3 ${subCard}`}>
                <div className={`font-semibold mb-1.5 flex items-center justify-between ${textPrimary}`}>
                  <span>{isEn ? 'Packet & Byte Counters' : 'شمارنده‌های بسته و بایت'}</span>
                </div>
                <div className={`font-mono tabular-nums space-y-1 ${textMuted}`} dir="ltr">
                  <div>
                    RX Packets: <span className={textPrimary}>{activeInfo.rxPackets.toLocaleString()}</span> · TX Packets:{' '}
                    <span className={textPrimary}>{activeInfo.txPackets.toLocaleString()}</span>
                  </div>
                  <div>
                    RX Total: <span className="text-emerald-400">{formatBytes(activeInfo.rxBytes)}</span> · TX Total:{' '}
                    <span className="text-sky-400">{formatBytes(activeInfo.txBytes)}</span>
                  </div>
                </div>
              </div>

              <div className={`rounded-xl p-3 ${subCard}`}>
                <div className={`font-semibold mb-1.5 flex items-center gap-1.5 ${textPrimary}`}>
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
                  <span>{isEn ? 'SD-WAN Performance SLA' : 'وضعیت کیفیت لینک (SD-WAN SLA)'}</span>
                </div>
                {activeInfo.sdwanHealth ? (
                  <div className={`font-mono tabular-nums space-y-1 ${textMuted}`} dir="ltr">
                    <div>
                      SLA: <span className={textPrimary}>{activeInfo.sdwanHealth.slaName}</span> · State:{' '}
                      <span
                        className={
                          activeInfo.sdwanHealth.state === 'alive' ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'
                        }
                      >
                        {activeInfo.sdwanHealth.state.toUpperCase()}
                      </span>
                    </div>
                    <div>
                      Latency:{' '}
                      {activeInfo.sdwanHealth.latencyMs !== null
                        ? `${activeInfo.sdwanHealth.latencyMs.toFixed(1)} ms`
                        : '—'}{' '}
                      · Jitter:{' '}
                      {activeInfo.sdwanHealth.jitterMs !== null
                        ? `${activeInfo.sdwanHealth.jitterMs.toFixed(1)} ms`
                        : '—'}{' '}
                      · Loss:{' '}
                      {activeInfo.sdwanHealth.packetLossPct !== null
                        ? `${activeInfo.sdwanHealth.packetLossPct}%`
                        : '0%'}
                    </div>
                  </div>
                ) : (
                  <div className={textMuted}>
                    {isEn ? 'No SD-WAN SLA health-check attached to this interface.' : 'پایش SD-WAN SLA برای این اینترفیس تعریف نشده است.'}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
