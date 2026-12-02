import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  RefreshCw,
  Loader2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Search,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Terminal,
  FileWarning,
  Clock,
  ArrowUpRight,
  ArrowUpLeft,
  ServerCrash,
  Activity,
  Download,
  Maximize2,
} from 'lucide-react';
import {
  HelpdeskReliabilityCategory,
  HelpdeskReliabilityGroupedError,
  HelpdeskReliabilityMonitorData,
} from '../../services/api';
import { HelpdeskSubTab } from '../../services/helpdeskRamSession';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { TimeoutAntivirusHint } from './TimeoutAntivirusHint';

interface SystemReliabilityPanelProps {
  isLightMode: boolean;
  isEn: boolean;
  targetIp: string;
  canRunDiagnostics: boolean;
  canControlAntivirus?: boolean;
  data: HelpdeskReliabilityMonitorData | null;
  loading: boolean;
  suiteLoading?: boolean;
  error: string | null;
  days: number;
  onChangeDays: (days: number) => void;
  onRunScan: (overrideDays?: number) => void;
  onOpenErrorModal?: (group: HelpdeskReliabilityGroupedError) => void;
  onJumpToSection: (tab: HelpdeskSubTab, sectionId: string) => void;
  onGoToAntivirus?: () => void;
}

const CATEGORY_META: Record<
  HelpdeskReliabilityCategory,
  { en: string; fa: string; shortEn: string; shortFa: string }
> = {
  app_crash: {
    en: 'Application Crash',
    fa: 'کرش برنامه',
    shortEn: 'App Crash',
    shortFa: 'کرش برنامه',
  },
  app_hang: {
    en: 'Application Hang',
    fa: 'هنگ برنامه',
    shortEn: 'App Hang',
    shortFa: 'هنگ برنامه',
  },
  os_bsod_power: {
    en: 'BSOD / Kernel Power',
    fa: 'BSOD / قطعی برق',
    shortEn: 'BSOD / Power',
    shortFa: 'BSOD / برق',
  },
  hardware_disk: {
    en: 'Disk / Hardware (WHEA)',
    fa: 'دیسک / سخت‌افزار',
    shortEn: 'Disk / HW',
    shortFa: 'دیسک / سخت‌افزار',
  },
  update_install: {
    en: 'Windows Update Failure',
    fa: 'خطای آپدیت',
    shortEn: 'Updates',
    shortFa: 'آپدیت',
  },
  service_failure: {
    en: 'Service / Systemd Failure',
    fa: 'خطای سرویس / سیستم‌دی',
    shortEn: 'Services',
    shortFa: 'سرویس‌ها',
  },
};

function formatCompactTimestamp(ts: string | null | undefined, isEn: boolean): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function getStabilityTone(index: number | null): 'ok' | 'warn' | 'fail' | 'neutral' {
  if (index === null || Number.isNaN(index)) return 'neutral';
  if (index >= 7.0) return 'ok';
  if (index >= 4.0) return 'warn';
  return 'fail';
}

export const SystemReliabilityPanel: React.FC<SystemReliabilityPanelProps> = ({
  isLightMode,
  isEn,
  targetIp,
  canRunDiagnostics,
  canControlAntivirus = false,
  data,
  loading,
  suiteLoading = false,
  error,
  days,
  onChangeDays,
  onRunScan,
  onOpenErrorModal,
  onJumpToSection,
  onGoToAntivirus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | HelpdeskReliabilityCategory>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'error' | 'warning'>('all');
  const [sortBy, setSortBy] = useState<'count' | 'latest'>('count');
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null);
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const surfaceBg = isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900/90 border-slate-800';
  const subSurfaceBg = isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const dividerClass = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const JumpArrow = isEn ? ArrowUpRight : ArrowUpLeft;

  const isBusy = loading || suiteLoading;

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => {
        setCopiedCmd((prev) => (prev === cmd ? null : prev));
      }, 1800);
    } catch {}
  };

  const filteredErrors = useMemo(() => {
    if (!data?.groupedErrors) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = data.groupedErrors.filter((g) => {
      if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
      if (severityFilter !== 'all' && g.severity !== severityFilter) return false;
      if (!q) return true;
      const haystack = [
        g.normalizedCode,
        g.codeKind,
        g.culpritApp,
        g.faultingModule,
        g.sampleMessage,
        g.advice?.titleEn,
        g.advice?.titleFa,
        ...(g.providers || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'latest') {
        const ta = new Date(a.latestTimestamp || 0).getTime();
        const tb = new Date(b.latestTimestamp || 0).getTime();
        return tb - ta;
      }
      if (b.count !== a.count) return b.count - a.count;
      return new Date(b.latestTimestamp || 0).getTime() - new Date(a.latestTimestamp || 0).getTime();
    });
  }, [data?.groupedErrors, searchQuery, categoryFilter, severityFilter, sortBy]);

  // Precompute daily trend geometry
  const trendChart = useMemo(() => {
    const pts = data?.dailyTrend || [];
    if (!pts.length) {
      return {
        points: [],
        hasRacSeries: false,
        maxEvents: 1,
        width: 720,
        height: 184,
        padLeft: 32,
        padRight: 16,
        padTop: 18,
        padBottom: 28,
      };
    }
    const hasRacSeries = pts.some((p) => typeof p.stabilityIndex === 'number' && p.stabilityIndex !== null);
    const maxEvents = Math.max(1, ...pts.map((p) => Number(p.eventCount) || 0));
    return {
      points: pts,
      hasRacSeries,
      maxEvents,
      width: 720,
      height: 184,
      padLeft: 34,
      padRight: 16,
      padTop: 18,
      padBottom: 28,
    };
  }, [data?.dailyTrend]);

  const activeDayPoint =
    hoveredDayIndex !== null && trendChart.points[hoveredDayIndex]
      ? trendChart.points[hoveredDayIndex]
      : trendChart.points.length > 0
      ? trendChart.points[trendChart.points.length - 1]
      : null;

  const stabilityTone = getStabilityTone(data?.currentStabilityIndex ?? null);
  const stabilityColorClass =
    stabilityTone === 'ok'
      ? 'text-emerald-500'
      : stabilityTone === 'warn'
      ? 'text-amber-500'
      : stabilityTone === 'fail'
      ? 'text-rose-500'
      : textMuted;

  const renderSeverityLabel = (sev: HelpdeskReliabilityGroupedError['severity']) => {
    if (sev === 'critical') return isEn ? 'CRITICAL' : 'بحرانی';
    if (sev === 'error') return isEn ? 'ERROR' : 'خطا';
    if (sev === 'warning') return isEn ? 'WARNING' : 'هشدار';
    return isEn ? 'INFO' : 'اطلاع';
  };

  const renderSeverityClass = (sev: HelpdeskReliabilityGroupedError['severity']) => {
    if (sev === 'critical') {
      return isLightMode
        ? 'border-rose-300 bg-rose-50 text-rose-700'
        : 'border-rose-500/40 bg-rose-500/10 text-rose-400';
    }
    if (sev === 'error') {
      return isLightMode
        ? 'border-amber-300 bg-amber-50 text-amber-800'
        : 'border-amber-500/40 bg-amber-500/10 text-amber-400';
    }
    if (sev === 'warning') {
      return isLightMode
        ? 'border-yellow-300 bg-yellow-50 text-yellow-800'
        : 'border-yellow-500/40 bg-yellow-500/10 text-yellow-400';
    }
    return isLightMode
      ? 'border-sky-300 bg-sky-50 text-sky-700'
      : 'border-sky-500/40 bg-sky-500/10 text-sky-400';
  };

  const handleExportCsv = () => {
    if (!data?.groupedErrors?.length) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Code',
      'Severity',
      'Category',
      'Occurrences',
      'Culprit App',
      'Faulting Module',
      'Providers',
      'Event IDs',
      'First Seen',
      'Latest Seen',
      'Advisor Title',
      'Root Cause Meaning',
      'Recommended Commands',
    ];
    const rows = data.groupedErrors.map((g) => [
      g.normalizedCode,
      g.severity,
      g.category,
      g.count,
      g.culpritApp,
      g.faultingModule,
      g.providers.join(', '),
      g.eventIds.join(', '),
      g.firstSeen,
      g.latestTimestamp,
      isEn ? g.advice?.titleEn : g.advice?.titleFa,
      isEn ? g.advice?.meaningEn : g.advice?.meaningFa,
      (g.advice?.remediationCommands || []).join(' | '),
    ]);
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `helpdesk-reliability-${data.hostname || targetIp || 'endpoint'}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="hd-section-reliability-monitor"
      className={`rounded-2xl border p-5 space-y-5 min-w-0 ${surfaceBg}`}
    >
      {/* Header Toolbar */}
      <div className={`flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b ${dividerClass}`}>
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`p-2.5 rounded-xl border shrink-0 ${
              isLightMode
                ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className={`text-base font-bold ${textPrimary}`}>
                {isEn
                  ? 'System Reliability Monitor & Error Code Advisor'
                  : 'پایش قابلیت اطمینان سیستم و تحلیلگر کد خطاها (Reliability Monitor)'}
              </h3>
              <FieldInfoTooltip
                title={isEn ? 'System Reliability Monitor' : 'پایش قابلیت اطمینان سیستم'}
                whatIsIt={
                  isEn
                    ? 'Inspects real Windows Reliability Stability Metrics & Records (or Application/System/WER/WHEA Event Logs & Minidumps when RAC is inactive, and systemd/journalctl on Linux) and groups extracted exception/stop/HRESULT codes.'
                    : 'شاخص پایداری روزانه و سوابق خطای Reliability ویندوز (و در صورت غیرفعال بودن RAC، لاگ‌های واقعی Application/System/WER/WHEA و فایل‌های Minidump یا systemd/journalctl در لینوکس) را خوانده و کد خطاها را با راهکار تخصصی دسته‌بندی می‌کند.'
                }
                whyNeeded={
                  isEn
                    ? 'Pinpoints recurring crashes, hangs, BSOD stop codes, disk I/O errors, and Windows Update failures by exact code without hunting through thousands of raw events.'
                    : 'بدون نیاز به جستجو میان هزاران لاگ پراکنده، علت کرش نرم‌افزارها، بلو اسکرین، خطای دیسک و شکست آپدیت را با کد خطای دقیق و دکمه پرش به ابزار تعمیر مشخص می‌کند.'
                }
                example={
                  isEn
                    ? '0xC0000005 (Access Violation) · 0x000000EF (CRITICAL_PROCESS_DIED) · Event 1000/1002'
                    : 'کد 0xC0000005 (خطای دسترسی حافظه) · 0x000000EF (BSOD) · رویداد 1000/1002'
                }
                isLightMode={isLightMode}
                isEn={isEn}
              />
            </div>
            <p className={`text-xs mt-0.5 ${textMuted}`}>
              {data
                ? isEn
                  ? `${data.hostname || data.targetIp} · ${data.osName} · Lookback ${data.periodDays}d · ${data.durationMs} ms`
                  : `${data.hostname || data.targetIp} · ${data.osName} · بازه ${data.periodDays} روزه · ${data.durationMs} میلی‌ثانیه`
                : isEn
                ? 'Live crash history, daily stability trend, BSOD dumps, and clickable root-cause error code advisor.'
                : 'تاریخچه کرش‌ها، نمودار روند پایداری روزانه، فایل‌های Minidump و تحلیل علت ریشه‌ای کد خطاهای واقعی.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Lookback Window Toggle */}
          <div
            className={`inline-flex rounded-xl border p-0.5 ${
              isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
            }`}
          >
            {[14, 30].map((d) => {
              const active = days === d;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    onChangeDays(d);
                    if (data && canRunDiagnostics && !isBusy) {
                      onRunScan(d);
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : isLightMode
                      ? 'text-slate-700 hover:text-slate-900'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isEn ? `${d}d` : `${d} روز`}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!canRunDiagnostics || isBusy}
            onClick={() => onRunScan(days)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
              data
                ? isLightMode
                  ? 'bg-white hover:bg-slate-50 border border-slate-300 text-slate-800'
                  : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs'
            }`}
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className={`w-3.5 h-3.5 ${data ? 'text-indigo-500' : ''}`} />
            )}
            <span>
              {loading
                ? isEn
                  ? 'Scanning Reliability...'
                  : 'در حال اسکن پایداری...'
                : data
                ? isEn
                  ? 'Refresh Reliability'
                  : 'بروزرسانی پایداری'
                : isEn
                ? 'Scan System Reliability'
                : 'اسکن پایداری سیستم'}
            </span>
          </button>

          {data && data.groupedErrors.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
              }`}
              title={isEn ? 'Export Reliability Error Codes CSV' : 'خروجی CSV کد خطاهای پایداری'}
            >
              <Download className="w-3.5 h-3.5 text-emerald-500" />
              <span>CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 flex items-start gap-3 text-xs overflow-hidden">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-1 min-w-0 flex-1">
            <div className="font-bold text-rose-500">
              {isEn ? 'Reliability Scan Failed' : 'خطا در اسکن قابلیت اطمینان سیستم'}
            </div>
            <div className={`break-words ${isLightMode ? 'text-rose-800' : 'text-rose-200'}`}>{error}</div>
            <TimeoutAntivirusHint
              errorText={error}
              isEn={isEn}
              isLightMode={isLightMode}
              canViewSecurityAv={canRunDiagnostics}
              canControlAntivirus={canControlAntivirus}
              onGoToAntivirus={onGoToAntivirus}
            />
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className={`rounded-xl border p-8 text-center space-y-2.5 ${subSurfaceBg}`}>
          <Loader2 className="w-7 h-7 mx-auto text-indigo-500 animate-spin" />
          <div className={`text-xs font-bold ${textPrimary}`}>
            {isEn
              ? `Collecting ${days}-day reliability metrics, crash records, and exception codes from ${targetIp}...`
              : `در حال جمع‌آوری متریک‌های پایداری ${days} روزه، رویدادهای کرش و کد خطاها از ${targetIp}...`}
          </div>
          <p className={`text-[11px] ${textMuted}`}>
            {isEn
              ? 'Reading Win32_ReliabilityStabilityMetrics, Win32_ReliabilityRecords, Event Logs, and Crash Minidumps (or Linux systemd/journal).'
              : 'در حال خواندن WMI Reliability، لاگ‌های Event Viewer و فایل‌های Minidump (یا systemd/journal لینوکس)...'}
          </p>
        </div>
      )}

      {/* Empty Ready State */}
      {!data && !loading && (
        <div className={`rounded-xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${subSurfaceBg}`}>
          <div className="flex items-start gap-3 min-w-0">
            <Activity className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className={`text-xs font-bold ${textPrimary}`}>
                {isEn
                  ? 'Reliability Monitor & Exception Code Analysis Ready'
                  : 'پایشگر پایداری و تحلیل کد خطاهای سیستم آماده اجرا است'}
              </div>
              <p className={`text-[11px] leading-relaxed ${textMuted}`}>
                {isEn
                  ? 'Run "Scan System Reliability" independently or include System Reliability inside the 15-check Diagnostics Suite to view daily stability scores, crash dumps, and actionable error explanations.'
                  : 'می‌توانید دکمه «اسکن پایداری سیستم» را به‌صورت مستقل بزنید یا همراه با تست ۱۵گانه دیاگنوستیک اجرا کنید تا نمودار روند پایداری، فایل‌های Minidump و راهکار هر کد خطا نمایش داده شود.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!canRunDiagnostics || isBusy}
            onClick={() => onRunScan(days)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{isEn ? 'Scan Now' : 'اجرای اسکن پایداری'}</span>
          </button>
        </div>
      )}

      {/* Populated State */}
      {data && !loading && (
        <>
          {/* Honest RAC / OS Telemetry Banner (never fake 10/10 when RAC is unavailable) */}
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
              data.racMetricsAvailable
                ? stabilityTone === 'ok'
                  ? isLightMode
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : stabilityTone === 'warn'
                  ? isLightMode
                    ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : isLightMode
                  ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                : isLightMode
                ? 'bg-sky-50/70 border-sky-200 text-sky-900'
                : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {data.racMetricsAvailable ? (
                stabilityTone === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : stabilityTone === 'warn' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                )
              ) : (
                <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 space-y-0.5">
                <div className="font-bold">
                  {data.racMetricsAvailable
                    ? isEn
                      ? 'Windows Reliability Analysis Component (RAC) Active'
                      : 'سرویس تحلیل پایداری ویندوز (RAC) فعال است'
                    : data.osFamily === 'linux'
                    ? isEn
                      ? 'Linux Systemd & Kernel Journal Telemetry Mode'
                      : 'حالت پایش لینوکس (systemd & journalctl)'
                    : isEn
                    ? 'RAC WMI Metrics Unavailable — Showing Direct Event Viewer & Minidump Telemetry'
                    : 'شاخص WMI سرویس RAC در این سیستم در دسترس نیست — نمایش مستقیم لاگ‌های Event Viewer و Minidump'}
                </div>
                <div className="text-[11px] opacity-90 break-words">
                  {isEn ? data.noteEn : data.noteFa}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0 opacity-90">
              {data.racScheduledTaskEnabled !== null && (
                <span>
                  {isEn
                    ? `RAC Task: ${data.racScheduledTaskEnabled ? 'Enabled' : 'Disabled'}`
                    : `تسک RAC: ${data.racScheduledTaskEnabled ? 'فعال' : 'غیرفعال'}`}
                </span>
              )}
              {data.racScheduledTaskEnabled !== null && <span>·</span>}
              <span>{formatCompactTimestamp(data.collectedAt, isEn)}</span>
            </div>
          </div>

          {/* Structured 6-Metric KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {/* KPI 1: Stability Index (strictly N/A if unavailable) */}
            <div className={`rounded-xl border p-3.5 min-w-0 ${subSurfaceBg}`}>
              <div className="flex items-center justify-between gap-1">
                <span className={`text-[11px] font-medium truncate ${textMuted}`}>
                  {isEn ? 'Stability Index' : 'شاخص پایداری'}
                </span>
                <FieldInfoTooltip
                  title={isEn ? 'Stability Index (1.0 – 10.0)' : 'شاخص پایداری سیستم (۱ تا ۱۰)'}
                  whatIsIt={
                    isEn
                      ? 'Official Windows Reliability index from 1.0 (critical) to 10.0 (fully stable), weighted across crashes, OS faults, and update failures.'
                      : 'شاخص رسمی پایداری ویندوز بین ۱ (ناپایدار) تا ۱۰ (کاملاً پایدار) بر اساس وزن کرش برنامه‌ها، خطاهای هسته و آپدیت.'
                  }
                  whyNeeded={
                    isEn
                      ? 'When RAC history is disabled on Windows Server or Linux endpoints, this field displays an explicit N/A status instead of a fabricated score.'
                      : 'در سرورهای ویندوز یا سیستم‌هایی که سرویس RAC خاموش است یا سیستم‌عامل لینوکس دارند، به جای عدد ساختگی وضعیت واقعی عدم دسترسی نمایش داده می‌شود.'
                  }
                  example={isEn ? '8.4 / 10 (Healthy ≥ 7.0)' : '8.4 از 10 (مطلوب: ۷ به بالا)'}
                  isLightMode={isLightMode}
                  isEn={isEn}
                />
              </div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${stabilityColorClass}`}>
                {data.racMetricsAvailable && data.currentStabilityIndex !== null
                  ? `${data.currentStabilityIndex.toFixed(1)} / 10`
                  : data.osFamily === 'linux'
                  ? isEn
                    ? 'Linux Mode'
                    : 'لینوکس'
                  : isEn
                  ? 'N/A (RAC Off)'
                  : 'نامشخص (RAC)'}
              </div>
              <div className={`text-[10px] font-mono tabular-nums mt-0.5 truncate ${textMuted}`}>
                {data.racMetricsAvailable && data.stabilityDelta !== null
                  ? `${data.stabilityDelta >= 0 ? '+' : ''}${data.stabilityDelta.toFixed(1)} ${
                      isEn ? 'vs prev' : 'نسبت به قبل'
                    } · ${isEn ? 'Min' : 'حداقل'} ${
                      data.lowestStabilityIndex !== null ? data.lowestStabilityIndex.toFixed(1) : '—'
                    }`
                  : isEn
                  ? 'Event-derived counts active'
                  : 'بر اساس لاگ واقعی رویدادها'}
              </div>
            </div>

            {/* KPI 2: Total Events & Unique Codes */}
            <div className={`rounded-xl border p-3.5 min-w-0 ${subSurfaceBg}`}>
              <div className={`text-[11px] font-medium truncate ${textMuted}`}>
                {isEn ? 'Events / Unique Codes' : 'کل رویداد / کد مجزا'}
              </div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${textPrimary}`}>
                {data.summaryCounts.totalEvents}
                <span className={`text-xs font-semibold ms-1.5 ${textMuted}`}>
                  ({data.summaryCounts.uniqueErrorCodes} {isEn ? 'codes' : 'کد'})
                </span>
              </div>
              <div className={`text-[10px] font-mono tabular-nums mt-0.5 truncate ${textMuted}`}>
                {isEn
                  ? `${data.summaryCounts.criticalCount} Crit · ${data.summaryCounts.errorCount} Err · ${data.summaryCounts.warningCount} Warn`
                  : `${data.summaryCounts.criticalCount} بحرانی · ${data.summaryCounts.errorCount} خطا · ${data.summaryCounts.warningCount} هشدار`}
              </div>
            </div>

            {/* KPI 3: App Crashes & Hangs */}
            <div className={`rounded-xl border p-3.5 min-w-0 ${subSurfaceBg}`}>
              <div className={`text-[11px] font-medium truncate ${textMuted}`}>
                {isEn ? 'App Crashes & Hangs' : 'کرش و هنگ برنامه'}
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  data.summaryCounts.appCrashes + data.summaryCounts.appHangs > 0
                    ? 'text-amber-500'
                    : 'text-emerald-500'
                }`}
              >
                {data.summaryCounts.appCrashes} / {data.summaryCounts.appHangs}
              </div>
              <div className={`text-[10px] mt-0.5 truncate ${textMuted}`}>
                {isEn ? 'Crash (1000/WER) · Hang (1002)' : 'کرش (1000) · هنگ (1002)'}
              </div>
            </div>

            {/* KPI 4: BSOD / Kernel Power & Disk/HW */}
            <div className={`rounded-xl border p-3.5 min-w-0 ${subSurfaceBg}`}>
              <div className={`text-[11px] font-medium truncate ${textMuted}`}>
                {isEn ? 'BSOD/Power · Disk/HW' : 'BSOD/برق · دیسک/سخت‌افزار'}
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  data.summaryCounts.osBsodPower + data.summaryCounts.hardwareDisk > 0
                    ? 'text-rose-500'
                    : 'text-emerald-500'
                }`}
              >
                {data.summaryCounts.osBsodPower} / {data.summaryCounts.hardwareDisk}
              </div>
              <div className={`text-[10px] mt-0.5 truncate ${textMuted}`}>
                {isEn ? 'BugCheck/KP41 · NTFS/WHEA' : 'بلواسکرین/برق · دیسک/WHEA'}
              </div>
            </div>

            {/* KPI 5: Updates & Service Failures */}
            <div className={`rounded-xl border p-3.5 min-w-0 ${subSurfaceBg}`}>
              <div className={`text-[11px] font-medium truncate ${textMuted}`}>
                {isEn ? 'Update & Service Fails' : 'خطای آپدیت و سرویس'}
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  data.summaryCounts.updateInstall + data.summaryCounts.serviceFailures > 0
                    ? 'text-amber-500'
                    : 'text-emerald-500'
                }`}
              >
                {data.summaryCounts.updateInstall} / {data.summaryCounts.serviceFailures}
              </div>
              <div className={`text-[10px] mt-0.5 truncate ${textMuted}`}>
                {isEn ? 'WU Client · SCM/Systemd' : 'ویندوز آپدیت · سرویس‌ها'}
              </div>
            </div>

            {/* KPI 6: Crash Dumps / Failed Units */}
            <div className={`rounded-xl border p-3.5 min-w-0 ${subSurfaceBg}`}>
              <div className={`text-[11px] font-medium truncate ${textMuted}`}>
                {data.osFamily === 'linux'
                  ? isEn
                    ? 'Failed Systemd Units'
                    : 'سرویس‌های ناموفق Systemd'
                  : isEn
                  ? 'BSOD Minidumps'
                  : 'فایل‌های Minidump'}
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  data.osFamily === 'linux'
                    ? data.failedSystemdUnits.length > 0
                      ? 'text-rose-500'
                      : 'text-emerald-500'
                    : data.crashDumps.minidumpCount > 0 || data.crashDumps.memoryDumpExists
                    ? 'text-rose-500'
                    : 'text-emerald-500'
                }`}
              >
                {data.osFamily === 'linux'
                  ? data.failedSystemdUnits.length
                  : data.crashDumps.minidumpCount}
              </div>
              <div className={`text-[10px] font-mono tabular-nums mt-0.5 truncate ${textMuted}`}>
                {data.osFamily === 'linux'
                  ? isEn
                    ? 'Active failed units'
                    : 'واحدهای دارای خطا'
                  : data.crashDumps.memoryDumpExists
                  ? `MEMORY.DMP (${data.crashDumps.memoryDumpSizeMb ?? '?'} MB)`
                  : data.crashDumps.latestDumpAt
                  ? formatCompactTimestamp(data.crashDumps.latestDumpAt, isEn)
                  : isEn
                  ? 'No dump files'
                  : 'بدون فایل دامپ'}
              </div>
            </div>
          </div>

          {/* Daily Stability & Incident SVG Chart */}
          <div className={`rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold ${textPrimary}`}>
                  {trendChart.hasRacSeries
                    ? isEn
                      ? `Daily Stability Index (1–10) & Incident Volume (${data.periodDays}d)`
                      : `روند روزانه شاخص پایداری (۱ تا ۱۰) و حجم خطاها (${data.periodDays} روز)`
                    : isEn
                    ? `Daily Incident Breakdown Timeline (${data.periodDays}d)`
                    : `روند روزانه خطاها و رویدادهای بحرانی (${data.periodDays} روز)`}
                </span>
              </div>

              {activeDayPoint && (
                <div className={`flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums ${textMuted}`}>
                  <span className={`font-bold ${textPrimary}`}>{activeDayPoint.date}</span>
                  {activeDayPoint.stabilityIndex !== null && (
                    <>
                      <span>·</span>
                      <span className={
                        activeDayPoint.stabilityIndex >= 7
                          ? 'text-emerald-500 font-bold'
                          : activeDayPoint.stabilityIndex >= 4
                          ? 'text-amber-500 font-bold'
                          : 'text-rose-500 font-bold'
                      }>
                        {isEn ? 'Index' : 'شاخص'}: {activeDayPoint.stabilityIndex.toFixed(1)}
                      </span>
                    </>
                  )}
                  <span>·</span>
                  <span>
                    {isEn ? 'Events' : 'رویداد'}: {activeDayPoint.eventCount}
                  </span>
                  {activeDayPoint.criticalCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-rose-500">
                        {isEn ? 'Crit' : 'بحرانی'}: {activeDayPoint.criticalCount}
                      </span>
                    </>
                  )}
                  {activeDayPoint.crashCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-amber-500">
                        {isEn ? 'Crash' : 'کرش'}: {activeDayPoint.crashCount}
                      </span>
                    </>
                  )}
                  {activeDayPoint.hangCount > 0 && (
                    <>
                      <span>·</span>
                      <span>
                        {isEn ? 'Hang' : 'هنگ'}: {activeDayPoint.hangCount}
                      </span>
                    </>
                  )}
                  {activeDayPoint.updateFailCount > 0 && (
                    <>
                      <span>·</span>
                      <span>
                        {isEn ? 'Upd' : 'آپدیت'}: {activeDayPoint.updateFailCount}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {trendChart.points.length === 0 ? (
              <div className={`py-8 text-center text-xs ${textMuted}`}>
                {isEn
                  ? 'No daily trend points returned for this period.'
                  : 'داده‌ای برای رسم نمودار روند روزانه در این بازه دریافت نشد.'}
              </div>
            ) : (
              <div dir="ltr" className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${trendChart.width} ${trendChart.height}`}
                  className="w-full min-w-[540px] h-44 select-none"
                  role="img"
                  aria-label={isEn ? 'System Reliability Daily Trend Chart' : 'نمودار روند روزانه پایداری سیستم'}
                >
                  {(() => {
                    const {
                      points,
                      hasRacSeries,
                      maxEvents,
                      width,
                      height,
                      padLeft,
                      padRight,
                      padTop,
                      padBottom,
                    } = trendChart;
                    const plotW = width - padLeft - padRight;
                    const plotH = height - padTop - padBottom;
                    const stepX = points.length > 0 ? plotW / points.length : plotW;
                    const barW = Math.max(4, Math.min(18, stepX * 0.54));

                    // Y-axis helper for RAC index (0..10)
                    const yIndex = (val: number) => padTop + plotH - (Math.max(0, Math.min(10, val)) / 10) * plotH;
                    // Y-axis grid ticks
                    const gridLines = hasRacSeries
                      ? [0, 4, 7, 10].map((v) => ({ y: yIndex(v), label: String(v) }))
                      : [0, Math.ceil(maxEvents / 2), maxEvents].map((v) => ({
                          y: padTop + plotH - (v / maxEvents) * plotH,
                          label: String(v),
                        }));

                    const lineSegments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
                    let prevCoord: { x: number; y: number } | null = null;
                    const dotCoords: Array<{ x: number; y: number; val: number; idx: number }> = [];

                    points.forEach((pt, idx) => {
                      const cx = padLeft + idx * stepX + stepX / 2;
                      if (typeof pt.stabilityIndex === 'number' && pt.stabilityIndex !== null) {
                        const cy = yIndex(pt.stabilityIndex);
                        dotCoords.push({ x: cx, y: cy, val: pt.stabilityIndex, idx });
                        if (prevCoord) {
                          lineSegments.push({ x1: prevCoord.x, y1: prevCoord.y, x2: cx, y2: cy });
                        }
                        prevCoord = { x: cx, y: cy };
                      } else {
                        prevCoord = null;
                      }
                    });

                    const strokeMuted = isLightMode ? '#cbd5e1' : '#334155';
                    const textAxis = isLightMode ? '#64748b' : '#94a3b8';

                    return (
                      <>
                        {/* Horizontal Gridlines */}
                        {gridLines.map((gl, gIdx) => (
                          <g key={gIdx}>
                            <line
                              x1={padLeft}
                              y1={gl.y}
                              x2={width - padRight}
                              y2={gl.y}
                              stroke={strokeMuted}
                              strokeDasharray={gIdx === 0 ? undefined : '3 3'}
                              strokeWidth={1}
                            />
                            <text
                              x={padLeft - 6}
                              y={gl.y + 3}
                              textAnchor="end"
                              fontSize="10"
                              fill={textAxis}
                              fontFamily="ui-monospace, monospace"
                            >
                              {gl.label}
                            </text>
                          </g>
                        ))}

                        {/* Daily Event Volume Bars */}
                        {points.map((pt, idx) => {
                          const cx = padLeft + idx * stepX + stepX / 2;
                          const bx = cx - barW / 2;
                          const maxBarHeight = hasRacSeries ? plotH * 0.42 : plotH;
                          const totalH =
                            pt.eventCount > 0 ? Math.max(3, (pt.eventCount / maxEvents) * maxBarHeight) : 0;
                          const critPart = pt.criticalCount + pt.crashCount;
                          const barColor =
                            critPart > 0
                              ? '#ef4444'
                              : pt.hangCount + pt.updateFailCount > 0
                              ? '#f59e0b'
                              : '#0ea5e9';
                          const isHovered = hoveredDayIndex === idx;
                          const showTick =
                            idx === 0 ||
                            idx === points.length - 1 ||
                            (points.length <= 15 ? idx % 2 === 0 : idx % 5 === 0);

                          return (
                            <g
                              key={pt.date}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredDayIndex(idx)}
                              onMouseLeave={() => setHoveredDayIndex(null)}
                            >
                              <rect
                                x={padLeft + idx * stepX}
                                y={padTop}
                                width={stepX}
                                height={plotH}
                                fill={
                                  isHovered
                                    ? isLightMode
                                      ? 'rgba(14,165,233,0.08)'
                                      : 'rgba(56,189,248,0.10)'
                                    : 'transparent'
                                }
                              />
                              {totalH > 0 && (
                                <rect
                                  x={bx}
                                  y={padTop + plotH - totalH}
                                  width={barW}
                                  height={totalH}
                                  rx={2}
                                  fill={barColor}
                                  opacity={hasRacSeries ? 0.55 : 0.85}
                                />
                              )}
                              {showTick && (
                                <text
                                  x={cx}
                                  y={height - 8}
                                  textAnchor="middle"
                                  fontSize="9.5"
                                  fill={textAxis}
                                  fontFamily="ui-monospace, monospace"
                                >
                                  {pt.date.slice(5)}
                                </text>
                              )}
                            </g>
                          );
                        })}

                        {/* RAC Stability Line & Points */}
                        {lineSegments.map((seg, sIdx) => (
                          <line
                            key={sIdx}
                            x1={seg.x1}
                            y1={seg.y1}
                            x2={seg.x2}
                            y2={seg.y2}
                            stroke="#6366f1"
                            strokeWidth={2.2}
                            strokeLinecap="round"
                          />
                        ))}
                        {dotCoords.map((dc) => {
                          const fill = dc.val >= 7 ? '#10b981' : dc.val >= 4 ? '#f59e0b' : '#ef4444';
                          const isHovered = hoveredDayIndex === dc.idx;
                          return (
                            <circle
                              key={dc.idx}
                              cx={dc.x}
                              cy={dc.y}
                              r={isHovered ? 5 : 3.2}
                              fill={fill}
                              stroke={isLightMode ? '#ffffff' : '#0f172a'}
                              strokeWidth={1.4}
                              style={{ pointerEvents: 'none' }}
                            />
                          );
                        })}
                      </>
                    );
                  })()}
                </svg>
              </div>
            )}

            <div className={`flex flex-wrap items-center gap-4 text-[11px] ${textMuted}`}>
              {trendChart.hasRacSeries && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-indigo-500 inline-block" />
                  <span>{isEn ? 'Stability Index (1–10)' : 'خط شاخص پایداری (۱ تا ۱۰)'}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                <span>{isEn ? 'Critical / Crash' : 'خطای بحرانی / کرش'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                <span>{isEn ? 'Hang / Update Fail' : 'هنگ / خطای آپدیت'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-500 inline-block" />
                <span>{isEn ? 'Other Warnings / Service Events' : 'سایر هشدارها و سرویس‌ها'}</span>
              </span>
            </div>
          </div>

          {/* Crash Dumps / Failed Systemd Units Strip (only when real items exist) */}
          {(data.crashDumps.minidumpCount > 0 ||
            data.crashDumps.memoryDumpExists ||
            data.failedSystemdUnits.length > 0) && (
            <div
              className={`rounded-xl border p-4 space-y-2.5 ${
                isLightMode ? 'bg-rose-50/60 border-rose-200' : 'bg-rose-950/20 border-rose-500/30'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-500">
                  <ServerCrash className="w-4 h-4 shrink-0" />
                  <span>
                    {data.osFamily === 'linux'
                      ? isEn
                        ? `Failed Systemd Units Detected (${data.failedSystemdUnits.length})`
                        : `سرویس‌های ناموفق Systemd شناسایی‌شده (${data.failedSystemdUnits.length})`
                      : isEn
                      ? `Kernel / BSOD Crash Dump Files Detected (${data.crashDumps.minidumpCount} Minidump${
                          data.crashDumps.memoryDumpExists ? ' + MEMORY.DMP' : ''
                        })`
                      : `فایل‌های دامپ کرش سیستم (Minidump / MEMORY.DMP) شناسایی شد (${data.crashDumps.minidumpCount})`}
                  </span>
                </div>
                {data.osFamily === 'windows' && (
                  <button
                    type="button"
                    onClick={() => onJumpToSection('events', 'hd-section-event-viewer')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    <span>{isEn ? 'Inspect BSOD in Event Viewer' : 'بررسی BSOD در Event Viewer'}</span>
                    <JumpArrow className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {data.osFamily === 'windows' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {data.crashDumps.memoryDumpExists && (
                    <div className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${surfaceBg}`}>
                      <span dir="ltr" className={`font-mono font-semibold truncate ${textPrimary}`}>
                        %SystemRoot%\MEMORY.DMP
                      </span>
                      <span dir="ltr" className={`text-[11px] font-mono tabular-nums shrink-0 ${textMuted}`}>
                        {data.crashDumps.memoryDumpSizeMb ?? '?'} MB ·{' '}
                        {formatCompactTimestamp(data.crashDumps.memoryDumpAt, isEn)}
                      </span>
                    </div>
                  )}
                  {data.crashDumps.files.slice(0, 6).map((f) => (
                    <div
                      key={f.fullPath || f.fileName}
                      className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 min-w-0 ${surfaceBg}`}
                    >
                      <span dir="ltr" className={`font-mono font-semibold truncate ${textPrimary}`} title={f.fullPath}>
                        {f.fileName}
                      </span>
                      <span dir="ltr" className={`text-[11px] font-mono tabular-nums shrink-0 ${textMuted}`}>
                        {f.sizeKb} KB · {formatCompactTimestamp(f.modifiedAt, isEn)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {data.failedSystemdUnits.map((u, uIdx) => (
                    <div
                      key={`${u.unit}-${uIdx}`}
                      className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 min-w-0 ${surfaceBg}`}
                    >
                      <div className="min-w-0">
                        <div dir="ltr" className={`font-mono font-semibold truncate ${textPrimary}`}>
                          {u.unit}
                        </div>
                        {u.description && (
                          <div className={`text-[11px] truncate ${textMuted}`}>{u.description}</div>
                        )}
                      </div>
                      <span dir="ltr" className="text-[11px] font-mono text-rose-500 shrink-0">
                        {[u.active, u.sub].filter(Boolean).join('/')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Error Code Explorer & Advisor List */}
          <div className="space-y-3">
            {/* Search & Filters */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className={`w-4 h-4 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${textMuted}`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search error code (0xC0000005, 0x000000EF), app (outlook.exe), module (ntdll.dll)...'
                      : 'جستجوی کد خطا (مثل 0xC0000005)، برنامه (outlook.exe) یا ماژول...'
                  }
                  className={`w-full rounded-xl border py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                    isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                  } ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500'
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'app_crash', 'app_hang', 'os_bsod_power', 'hardware_disk', 'update_install', 'service_failure'] as const).map(
                  (cat) => {
                    const active = categoryFilter === cat;
                    const count =
                      cat === 'all'
                        ? data.groupedErrors.length
                        : data.groupedErrors.filter((g) => g.category === cat).length;
                    const label =
                      cat === 'all'
                        ? isEn
                          ? 'All'
                          : 'همه'
                        : isEn
                        ? CATEGORY_META[cat].shortEn
                        : CATEGORY_META[cat].shortFa;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : isLightMode
                            ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {label} ({count})
                      </button>
                    );
                  }
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as any)}
                  aria-label={isEn ? 'Severity filter' : 'فیلتر شدت خطا'}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-800'
                      : 'bg-slate-950 border-slate-700 text-slate-200'
                  }`}
                >
                  <option value="all">{isEn ? 'All Severities' : 'همه سطوح'}</option>
                  <option value="critical">{isEn ? 'Critical Only' : 'فقط بحرانی'}</option>
                  <option value="error">{isEn ? 'Errors Only' : 'فقط خطا'}</option>
                  <option value="warning">{isEn ? 'Warnings Only' : 'فقط هشدار'}</option>
                </select>

                <button
                  type="button"
                  onClick={() => setSortBy((s) => (s === 'count' ? 'latest' : 'count'))}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                      : 'bg-slate-950 border-slate-700 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {sortBy === 'count'
                    ? isEn
                      ? 'Sort: Most Frequent'
                      : 'مرتب‌سازی: بیشترین تکرار'
                    : isEn
                    ? 'Sort: Most Recent'
                    : 'مرتب‌سازی: جدیدترین'}
                </button>
              </div>
            </div>

            {/* Grouped Error Rows */}
            {filteredErrors.length === 0 ? (
              <div className={`rounded-xl border p-8 text-center space-y-1.5 ${subSurfaceBg}`}>
                <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-500" />
                <div className={`text-xs font-bold ${textPrimary}`}>
                  {data.groupedErrors.length === 0
                    ? isEn
                      ? `No crash, hang, BSOD, or update failure codes found in the last ${data.periodDays} days.`
                      : `در ${data.periodDays} روز اخیر هیچ کد خطای کرش، هنگ، بلو اسکرین یا شکست آپدیت روی سیستم ثبت نشده است.`
                    : isEn
                    ? 'No extracted error codes match your active filters.'
                    : 'هیچ کد خطایی با فیلترهای فعلی مطابقت ندارد.'}
                </div>
              </div>
            ) : (
              <div className={`rounded-xl border divide-y overflow-hidden ${subSurfaceBg} ${isLightMode ? 'divide-slate-200' : 'divide-slate-800'}`}>
                {filteredErrors.map((grp) => {
                  const isExpanded = expandedGroupKey === grp.groupKey;
                  const adv = grp.advice;
                  const catLabel = isEn
                    ? CATEGORY_META[grp.category]?.en || grp.category
                    : CATEGORY_META[grp.category]?.fa || grp.category;

                  return (
                    <div key={grp.groupKey} className="min-w-0">
                      <div
                        className={`w-full px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition ${
                          isExpanded
                            ? isLightMode
                              ? 'bg-indigo-50/70'
                              : 'bg-indigo-950/30'
                            : isLightMode
                            ? 'hover:bg-slate-100/80'
                            : 'hover:bg-slate-900/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenErrorModal) onOpenErrorModal(grp);
                            else setExpandedGroupKey((prev) => (prev === grp.groupKey ? null : grp.groupKey));
                          }}
                          className="min-w-0 flex-1 text-start space-y-1 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              dir="ltr"
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold tracking-wide ${renderSeverityClass(
                                grp.severity
                              )}`}
                            >
                              {renderSeverityLabel(grp.severity)}
                            </span>
                            <span
                              dir="ltr"
                              className={`px-2 py-0.5 rounded-md border text-xs font-mono font-bold ${
                                isLightMode
                                  ? 'bg-slate-100 border-slate-300 text-slate-900'
                                  : 'bg-slate-900 border-slate-700 text-sky-300'
                              }`}
                            >
                              {grp.normalizedCode}
                            </span>
                            <span className={`text-xs font-bold truncate ${textPrimary}`}>
                              {isEn ? adv?.titleEn : adv?.titleFa}
                            </span>
                          </div>

                          <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${textMuted}`}>
                            <span>{catLabel}</span>
                            <span>·</span>
                            <span dir="ltr" className="font-mono font-semibold">
                              {grp.culpritApp || (isEn ? 'System' : 'سیستم')}
                            </span>
                            {grp.faultingModule && (
                              <>
                                <span>·</span>
                                <span dir="ltr" className="font-mono">
                                  {grp.faultingModule}
                                </span>
                              </>
                            )}
                            {grp.eventIds.length > 0 && (
                              <>
                                <span>·</span>
                                <span dir="ltr" className="font-mono">
                                  Event {grp.eventIds.slice(0, 3).join(', ')}
                                </span>
                              </>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0">
                          <div className={`text-[11px] font-mono tabular-nums text-end ${textMuted}`}>
                            <div className={`font-bold ${textPrimary}`}>
                              {grp.count}x {isEn ? 'occurrences' : 'بار'}
                            </div>
                            <div className="flex items-center gap-1 justify-end">
                              <Clock className="w-3 h-3" />
                              <span>{formatCompactTimestamp(grp.latestTimestamp, isEn)}</span>
                            </div>
                          </div>

                          {onOpenErrorModal && (
                            <button
                              type="button"
                              onClick={() => onOpenErrorModal(grp)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer transition"
                              title={isEn ? 'Open full Error Code Advisor modal' : 'باز کردن پنجره تخصصی تحلیل کد خطا'}
                            >
                              <Maximize2 className="w-3 h-3 shrink-0" />
                              <span>{isEn ? 'Analyze' : 'تحلیل کامل'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedGroupKey((prev) => (prev === grp.groupKey ? null : grp.groupKey))
                            }
                            className={`p-1.5 rounded-lg border cursor-pointer transition ${
                              isLightMode
                                ? 'bg-white border-slate-200 hover:bg-slate-100 text-slate-600'
                                : 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-400'
                            }`}
                            title={isEn ? 'Toggle inline summary' : 'نمایش/بستن خلاصه سریع'}
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-indigo-500" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Inline Expandable Root-Cause & Remediation Advisor Preview */}
                      {isExpanded && (
                        <div
                          className={`px-4 py-4 border-t space-y-4 ${dividerClass} ${
                            isLightMode ? 'bg-white' : 'bg-slate-950/90'
                          }`}
                        >
                          {/* Meaning / Technical Summary */}
                          <div className="space-y-1">
                            <div className={`text-[11px] font-bold uppercase tracking-wide ${textMuted}`}>
                              {isEn ? 'Technical Meaning & Root-Cause Summary' : 'تفسیر فنی و تحلیل علت خطا'}
                            </div>
                            <p className={`text-xs leading-relaxed ${textPrimary}`}>
                              {isEn ? adv.meaningEn : adv.meaningFa}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {/* Likely Causes */}
                            <div className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceBg}`}>
                              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-500">
                                <FileWarning className="w-4 h-4 shrink-0" />
                                <span>{isEn ? 'Most Likely Causes' : 'محتمل‌ترین دلایل بروز خطا'}</span>
                              </div>
                              <ul className={`space-y-1.5 text-xs list-disc ${isEn ? 'pl-4' : 'pr-4'} ${textPrimary}`}>
                                {(isEn ? adv.likelyCausesEn : adv.likelyCausesFa).map((cause, cIdx) => (
                                  <li key={cIdx} className="leading-relaxed">
                                    {cause}
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {/* Step-by-step Troubleshooting Checklist */}
                            <div className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceBg}`}>
                              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{isEn ? 'Step-by-Step Troubleshooting Checklist' : 'چک‌لیست گام‌به‌گام عیب‌یابی'}</span>
                              </div>
                              <ol className={`space-y-1.5 text-xs list-decimal ${isEn ? 'pl-4' : 'pr-4'} ${textPrimary}`}>
                                {(isEn ? adv.troubleshootingChecklistEn : adv.troubleshootingChecklistFa).map(
                                  (step, sIdx) => (
                                    <li key={sIdx} className="leading-relaxed">
                                      {step}
                                    </li>
                                  )
                                )}
                              </ol>
                            </div>
                          </div>

                          {/* Remediation Commands */}
                          {adv.remediationCommands.length > 0 && (
                            <div className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceBg}`}>
                              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-500">
                                <Terminal className="w-4 h-4 shrink-0" />
                                <span>{isEn ? 'Recommended Diagnostic / Repair Commands' : 'دستورات پیشنهادی عیب‌یابی و تعمیر'}</span>
                              </div>
                              <div className="space-y-1.5">
                                {adv.remediationCommands.map((cmd, cmdIdx) => {
                                  const isCopied = copiedCmd === cmd;
                                  return (
                                    <div
                                      key={cmdIdx}
                                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs font-mono ${
                                        isLightMode
                                          ? 'bg-white border-slate-200 text-slate-900'
                                          : 'bg-slate-900 border-slate-800 text-sky-300'
                                      }`}
                                    >
                                      <code dir="ltr" className="truncate select-all">
                                        {cmd}
                                      </code>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyCommand(cmd)}
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-sans font-semibold shrink-0 cursor-pointer ${
                                          isLightMode
                                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                                        }`}
                                      >
                                        {isCopied ? (
                                          <>
                                            <Check className="w-3 h-3 text-emerald-500" />
                                            <span>{isEn ? 'Copied' : 'کپی شد'}</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="w-3 h-3" />
                                            <span>{isEn ? 'Copy' : 'کپی'}</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Recent Raw Occurrences Preview */}
                          {grp.occurrences.length > 0 && (
                            <div className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceBg}`}>
                              <div className={`text-xs font-bold ${textPrimary}`}>
                                {isEn
                                  ? `Latest Recorded Occurrences (${grp.occurrences.length} captured)`
                                  : `آخرین رخدادهای ثبت‌شده روی دستگاه (${grp.occurrences.length} مورد)`}
                              </div>
                              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                {grp.occurrences.slice(0, 5).map((occ) => (
                                  <div
                                    key={occ.id}
                                    className={`rounded-lg border px-3 py-2 text-[11px] space-y-0.5 ${surfaceBg}`}
                                  >
                                    <div className={`flex flex-wrap items-center justify-between gap-2 font-mono ${textMuted}`}>
                                      <span dir="ltr">
                                        {occ.channel} · {occ.provider}
                                        {occ.eventId ? ` (ID ${occ.eventId})` : ''}
                                        {occ.faultOffset ? ` · Offset ${occ.faultOffset}` : ''}
                                      </span>
                                      <span className="tabular-nums">{formatCompactTimestamp(occ.timestamp, isEn)}</span>
                                    </div>
                                    <div dir="ltr" className={`font-mono text-[11px] break-words ${textPrimary}`}>
                                      {occ.message}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Suggested HelpDesk Jump Buttons */}
                          {adv.suggestedActions.length > 0 && (
                            <div className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 ${dividerClass}`}>
                              <span className={`text-[11px] font-semibold ${textMuted}`}>
                                {isEn ? 'Direct HelpDesk Remediation Shortcuts:' : 'میان‌بر مستقیم به ابزارهای رفع مشکل در پنل:'}
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                {adv.suggestedActions.map((act, aIdx) => (
                                  <button
                                    key={`${act.tab}-${act.sectionId}-${aIdx}`}
                                    type="button"
                                    onClick={() => onJumpToSection(act.tab as HelpdeskSubTab, act.sectionId)}
                                    title={isEn ? act.hintEn : act.hintFa}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
                                  >
                                    <span>{isEn ? act.labelEn : act.labelFa}</span>
                                    <JumpArrow className="w-3.5 h-3.5 shrink-0" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};
