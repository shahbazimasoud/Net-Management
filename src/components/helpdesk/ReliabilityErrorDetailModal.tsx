import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldAlert,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Terminal,
  FileWarning,
  Copy,
  Check,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowUpLeft,
  Clock,
  Cpu,
  ServerCrash,
  ClipboardCheck,
} from 'lucide-react';
import { ModalHeaderControls } from '../common/ModalHeaderControls';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import {
  HelpdeskReliabilityGroupedError,
  HelpdeskReliabilityMonitorData,
} from '../../services/api';
import { HelpdeskSubTab } from '../../services/helpdeskRamSession';

interface ReliabilityErrorDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize: () => void;
  isLightMode: boolean;
  isEn: boolean;
  errorGroup: HelpdeskReliabilityGroupedError | null;
  allErrorGroups?: HelpdeskReliabilityGroupedError[];
  onSelectErrorGroup?: (group: HelpdeskReliabilityGroupedError) => void;
  reliabilityContext?: HelpdeskReliabilityMonitorData | null;
  onJumpToSection: (tab: HelpdeskSubTab, sectionId: string) => void;
}

const CATEGORY_LABELS: Record<string, { en: string; fa: string }> = {
  app_crash: { en: 'Application Crash', fa: 'کرش برنامه' },
  app_hang: { en: 'Application Hang', fa: 'هنگ برنامه' },
  os_bsod_power: { en: 'BSOD / Kernel Power', fa: 'BSOD / قطعی برق' },
  hardware_disk: { en: 'Disk / Hardware (WHEA)', fa: 'دیسک / سخت‌افزار' },
  update_install: { en: 'Windows Update Failure', fa: 'خطای آپدیت' },
  service_failure: { en: 'Service / Systemd Failure', fa: 'خطای سرویس / سیستم‌دی' },
};

function formatDateTime(ts: string | null | undefined, isEn: boolean): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export const ReliabilityErrorDetailModal: React.FC<ReliabilityErrorDetailModalProps> = ({
  isOpen,
  onClose,
  onMinimize,
  isLightMode,
  isEn,
  errorGroup,
  allErrorGroups = [],
  onSelectErrorGroup,
  reliabilityContext,
  onJumpToSection,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [occurrenceSearch, setOccurrenceSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [checkedStepsMap, setCheckedStepsMap] = useState<Record<string, Record<number, boolean>>>({});

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    setOccurrenceSearch('');
  }, [errorGroup?.groupKey]);

  const currentIdx = useMemo(() => {
    if (!errorGroup || !allErrorGroups.length) return -1;
    return allErrorGroups.findIndex((g) => g.groupKey === errorGroup.groupKey);
  }, [errorGroup, allErrorGroups]);

  const filteredOccurrences = useMemo(() => {
    if (!errorGroup?.occurrences) return [];
    const q = occurrenceSearch.trim().toLowerCase();
    if (!q) return errorGroup.occurrences;
    return errorGroup.occurrences.filter((occ) => {
      const hay = [
        occ.channel,
        occ.sourceType,
        occ.provider,
        occ.applicationName,
        occ.faultingModule,
        occ.faultOffset,
        occ.message,
        occ.eventId !== null ? String(occ.eventId) : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [errorGroup, occurrenceSearch]);

  if (!isOpen || !errorGroup) return null;

  const adv = errorGroup.advice;
  const surfaceBg = isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800';
  const subSurfaceBg = isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/75 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const dividerClass = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const JumpArrow = isEn ? ArrowUpRight : ArrowUpLeft;

  const catInfo = CATEGORY_LABELS[errorGroup.category] || {
    en: errorGroup.category,
    fa: errorGroup.category,
  };

  const sevConfig =
    errorGroup.severity === 'critical'
      ? {
          icon: AlertCircle,
          label: isEn ? 'CRITICAL' : 'بحرانی',
          badgeClass: isLightMode
            ? 'border-rose-300 bg-rose-50 text-rose-700'
            : 'border-rose-500/40 bg-rose-500/15 text-rose-400',
        }
      : errorGroup.severity === 'error'
      ? {
          icon: AlertTriangle,
          label: isEn ? 'ERROR' : 'خطا',
          badgeClass: isLightMode
            ? 'border-amber-300 bg-amber-50 text-amber-800'
            : 'border-amber-500/40 bg-amber-500/15 text-amber-400',
        }
      : errorGroup.severity === 'warning'
      ? {
          icon: AlertTriangle,
          label: isEn ? 'WARNING' : 'هشدار',
          badgeClass: isLightMode
            ? 'border-yellow-300 bg-yellow-50 text-yellow-800'
            : 'border-yellow-500/40 bg-yellow-500/15 text-yellow-400',
        }
      : {
          icon: Info,
          label: isEn ? 'INFO' : 'اطلاع',
          badgeClass: isLightMode
            ? 'border-sky-300 bg-sky-50 text-sky-700'
            : 'border-sky-500/40 bg-sky-500/15 text-sky-400',
        };
  const SevIcon = sevConfig.icon;

  const causes = isEn ? adv.likelyCausesEn : adv.likelyCausesFa;
  const checklist = isEn ? adv.troubleshootingChecklistEn : adv.troubleshootingChecklistFa;
  const groupChecks = checkedStepsMap[errorGroup.groupKey] || {};
  const completedStepsCount = checklist.filter((_, idx) => Boolean(groupChecks[idx])).length;

  const toggleChecklistStep = (idx: number) => {
    setCheckedStepsMap((prev) => {
      const existing = prev[errorGroup.groupKey] || {};
      return {
        ...prev,
        [errorGroup.groupKey]: {
          ...existing,
          [idx]: !existing[idx],
        },
      };
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {}
  };

  const buildTicketBriefText = (): string => {
    const host = reliabilityContext?.hostname || reliabilityContext?.targetIp || 'Endpoint';
    const lines: string[] = [
      `[${isEn ? 'System Reliability Diagnostic Brief' : 'گزارش تحلیل کد خطای پایداری سیستم'}]`,
      `${isEn ? 'Host' : 'سیستم'}: ${host} (${reliabilityContext?.osName || errorGroup.occurrences[0]?.sourceType || ''})`,
      `${isEn ? 'Error Code' : 'کد خطا'}: ${errorGroup.normalizedCode} (${sevConfig.label} · ${isEn ? catInfo.en : catInfo.fa})`,
      `${isEn ? 'Title' : 'عنوان'}: ${isEn ? adv.titleEn : adv.titleFa}`,
      `${isEn ? 'Occurrences' : 'تعداد رخداد'}: ${errorGroup.count} (${formatDateTime(errorGroup.firstSeen, isEn)} -> ${formatDateTime(errorGroup.latestTimestamp, isEn)})`,
      `${isEn ? 'Culprit App / Module' : 'برنامه / ماژول مسبب'}: ${errorGroup.culpritApp || '—'}${errorGroup.faultingModule ? ` / ${errorGroup.faultingModule}` : ''}`,
      '',
      `${isEn ? 'Meaning' : 'تفسیر فنی'}:`,
      isEn ? adv.meaningEn : adv.meaningFa,
      '',
      `${isEn ? 'Likely Causes' : 'دلایل احتمالی'}:`,
      ...causes.map((c, i) => `${i + 1}. ${c}`),
      '',
      `${isEn ? 'Troubleshooting Checklist' : 'چک‌لیست عیب‌یابی'}:`,
      ...checklist.map((c, i) => `${groupChecks[i] ? '[x]' : '[ ]'} ${c}`),
    ];
    if (adv.remediationCommands.length > 0) {
      lines.push('', `${isEn ? 'Commands' : 'دستورات'}:`, ...adv.remediationCommands);
    }
    if (errorGroup.sampleMessage) {
      lines.push('', `${isEn ? 'Sample Raw Event' : 'نمونه لاگ خام'}:`, errorGroup.sampleMessage);
    }
    return lines.join('\n');
  };

  const handleJumpAction = (tab: HelpdeskSubTab, sectionId: string) => {
    // Dock to bottom ToolsDock so the technician retains full error context while fixing on the target tab
    onMinimize();
    onJumpToSection(tab, sectionId);
  };

  const canGoPrev = currentIdx > 0 && Boolean(onSelectErrorGroup);
  const canGoNext = currentIdx >= 0 && currentIdx < allErrorGroups.length - 1 && Boolean(onSelectErrorGroup);

  const modalContent = (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex flex-col items-center justify-center transition-all duration-200 ${
        isMaximized ? 'p-0' : 'p-3 sm:p-6 bg-black/75 backdrop-blur-sm'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex flex-col overflow-hidden transition-all duration-200 ${
          isMaximized
            ? 'w-full h-full max-w-none max-h-full rounded-none border-none'
            : 'w-full max-w-5xl max-h-[90vh] rounded-2xl border shadow-2xl'
        } ${
          isLightMode
            ? 'bg-slate-50 border-slate-200 text-slate-900'
            : 'bg-slate-950 border-slate-800 text-slate-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2 rounded-xl border shrink-0 ${
                errorGroup.severity === 'critical'
                  ? isLightMode
                    ? 'bg-rose-50 border-rose-200 text-rose-600'
                    : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                  : isLightMode
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                  : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
              }`}
            >
              <ShieldAlert className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  dir="ltr"
                  className={`px-2 py-0.5 rounded-md border text-xs font-mono font-bold ${
                    isLightMode
                      ? 'bg-slate-100 border-slate-300 text-slate-900'
                      : 'bg-slate-950 border-slate-700 text-sky-300'
                  }`}
                >
                  {errorGroup.normalizedCode}
                </span>
                <h3 className={`text-sm font-bold truncate ${textPrimary}`}>
                  {isEn ? adv.titleEn : adv.titleFa}
                </h3>
                <FieldInfoTooltip
                  title={isEn ? 'Error Code Root-Cause Advisor' : 'پنجره تخصصی تحلیل ریشه‌ای کد خطا'}
                  whatIsIt={
                    isEn
                      ? 'Displays full root-cause intelligence, likely technical causes, an interactive troubleshooting checklist, remediation commands, and every captured raw event occurrence for this error code.'
                      : 'تحلیل جامع علت بروز کد خطا، دلایل محتمل، چک‌لیست تعاملی مرحله‌به‌مرحله، دستورات ترمیم و تاریخچه کامل رخدادهای واقعی ثبت‌شده روی سیستم کاربر را نمایش می‌دهد.'
                  }
                  whyNeeded={
                    isEn
                      ? 'Lets technicians verify real crash offsets/modules, track troubleshooting steps without losing context, copy ticket notes, and minimize back to ToolsDock while applying fixes.'
                      : 'کمک می‌کند تکنسین ماژول/آدرس خطا را دقیق بررسی کند، مراحل عیب‌یابی را تیک بزند، گزارش آماده برای تیکت کپی کند و هنگام اجرای تعمیر در تب‌های دیگر این پنجره را به نوار داک پایین مینیمایز نماید.'
                  }
                  example={
                    isEn
                      ? 'Click a HelpDesk Remediation Shortcut to dock this advisor and jump straight to Event Viewer / Programs / Repair.'
                      : 'با زدن هر دکمه میان‌بر، این پنجره در داک پایین ذخیره شده و مستقیماً به بخش تعمیر (مثل Event Viewer یا Repair) هدایت می‌شوید.'
                  }
                  isLightMode={isLightMode}
                  isEn={isEn}
                />
              </div>

              <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] mt-0.5 ${textMuted}`}>
                <span>{isEn ? catInfo.en : catInfo.fa}</span>
                <span>·</span>
                <span dir="ltr" className="font-mono font-semibold">
                  {errorGroup.culpritApp || (isEn ? 'System' : 'سیستم')}
                </span>
                {errorGroup.faultingModule && (
                  <>
                    <span>·</span>
                    <span dir="ltr" className="font-mono">
                      {errorGroup.faultingModule}
                    </span>
                  </>
                )}
                {reliabilityContext && (
                  <>
                    <span>·</span>
                    <span dir="ltr" className="font-mono">
                      {reliabilityContext.hostname || reliabilityContext.targetIp}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <ModalHeaderControls
            onClose={onClose}
            onMinimize={onMinimize}
            onMaximizeToggle={() => setIsMaximized((v) => !v)}
            isMaximized={isMaximized}
            isLightMode={isLightMode}
            isEn={isEn}
          />
        </div>

        {/* Sub-Toolbar: Prev/Next Navigation & Ticket Brief Copy */}
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 ${
            isLightMode ? 'bg-slate-100/80 border-slate-200' : 'bg-slate-900/60 border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${sevConfig.badgeClass}`}
            >
              <SevIcon className="w-3.5 h-3.5" />
              <span>{sevConfig.label}</span>
            </span>
            <span className={`font-mono tabular-nums text-[11px] ${textMuted}`}>
              {isEn ? `${errorGroup.count} occurrences` : `${errorGroup.count} بار رخداد`}
              {' · '}
              {isEn ? 'Rule' : 'الگو'}: {adv.matchedRuleId}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy('ticket-brief', buildTicketBriefText())}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {copiedId === 'ticket-brief' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{isEn ? 'Brief Copied' : 'خلاصه کپی شد'}</span>
                </>
              ) : (
                <>
                  <ClipboardCheck className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{isEn ? 'Copy Ticket Brief' : 'کپی گزارش خطا'}</span>
                </>
              )}
            </button>

            {allErrorGroups.length > 1 && onSelectErrorGroup && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={!canGoPrev}
                  onClick={() => canGoPrev && onSelectErrorGroup(allErrorGroups[currentIdx - 1])}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold disabled:opacity-40 cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                  title={isEn ? 'Previous Error Code' : 'کد خطای قبلی'}
                >
                  {isEn ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  <span>{isEn ? 'Prev' : 'قبلی'}</span>
                </button>
                <span className={`px-1.5 font-mono tabular-nums text-[11px] ${textMuted}`}>
                  {currentIdx + 1}/{allErrorGroups.length}
                </span>
                <button
                  type="button"
                  disabled={!canGoNext}
                  onClick={() => canGoNext && onSelectErrorGroup(allErrorGroups[currentIdx + 1])}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold disabled:opacity-40 cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                  title={isEn ? 'Next Error Code' : 'کد خطای بعدی'}
                >
                  <span>{isEn ? 'Next' : 'بعدی'}</span>
                  {isEn ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Metadata Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className={`rounded-xl border p-3 min-w-0 ${surfaceBg}`}>
              <div className={`text-[10px] font-medium ${textMuted}`}>
                {isEn ? 'Culprit Application / Service' : 'برنامه یا سرویس مسبب'}
              </div>
              <div dir="ltr" className={`text-xs font-mono font-bold truncate mt-1 ${textPrimary}`} title={errorGroup.culpritApp}>
                {errorGroup.culpritApp || '—'}
              </div>
            </div>

            <div className={`rounded-xl border p-3 min-w-0 ${surfaceBg}`}>
              <div className={`text-[10px] font-medium ${textMuted}`}>
                {isEn ? 'Faulting Module / Component' : 'ماژول یا فایل معیوب'}
              </div>
              <div dir="ltr" className={`text-xs font-mono font-bold truncate mt-1 ${textPrimary}`} title={errorGroup.faultingModule}>
                {errorGroup.faultingModule || '—'}
              </div>
            </div>

            <div className={`rounded-xl border p-3 min-w-0 ${surfaceBg}`}>
              <div className={`text-[10px] font-medium ${textMuted}`}>
                {isEn ? 'First Seen → Latest Seen' : 'اولین تا آخرین رخداد'}
              </div>
              <div className={`text-[11px] font-mono tabular-nums truncate mt-1 ${textPrimary}`}>
                {formatDateTime(errorGroup.latestTimestamp, isEn)}
              </div>
              <div className={`text-[10px] font-mono tabular-nums truncate ${textMuted}`}>
                {isEn ? 'First' : 'اولین'}: {formatDateTime(errorGroup.firstSeen, isEn)}
              </div>
            </div>

            <div className={`rounded-xl border p-3 min-w-0 ${surfaceBg}`}>
              <div className={`text-[10px] font-medium ${textMuted}`}>
                {isEn ? 'Providers & Event IDs' : 'منبع لاگ و شناسه‌های رویداد'}
              </div>
              <div dir="ltr" className={`text-xs font-mono font-semibold truncate mt-1 ${textPrimary}`}>
                {errorGroup.providers.join(', ') || '—'}
              </div>
              <div dir="ltr" className={`text-[10px] font-mono truncate ${textMuted}`}>
                {errorGroup.eventIds.length > 0 ? `Event IDs: ${errorGroup.eventIds.join(', ')}` : `Kind: ${errorGroup.codeKind}`}
              </div>
            </div>
          </div>

          {/* Root-Cause Meaning */}
          <div className={`rounded-xl border p-4 space-y-1.5 ${surfaceBg}`}>
            <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-500">
              <Cpu className="w-4 h-4 shrink-0" />
              <span>{isEn ? 'Technical Root-Cause Analysis' : 'تحلیل فنی و علت ریشه‌ای خطا'}</span>
            </div>
            <p className={`text-xs leading-relaxed ${textPrimary}`}>
              {isEn ? adv.meaningEn : adv.meaningFa}
            </p>
          </div>

          {/* Two-Column Causes & Interactive Troubleshooting Checklist */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`rounded-xl border p-4 space-y-2.5 ${surfaceBg}`}>
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-500">
                <FileWarning className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Most Likely Causes' : 'محتمل‌ترین دلایل بروز خطا'}</span>
              </div>
              <ul className={`space-y-2 text-xs list-disc ${isEn ? 'pl-4' : 'pr-4'} ${textPrimary}`}>
                {causes.map((cause, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {cause}
                  </li>
                ))}
              </ul>
            </div>

            <div className={`rounded-xl border p-4 space-y-2.5 ${surfaceBg}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{isEn ? 'Interactive Troubleshooting Checklist' : 'چک‌لیست تعاملی عیب‌یابی'}</span>
                </div>
                <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                  {completedStepsCount}/{checklist.length} {isEn ? 'verified' : 'تکمیل'}
                </span>
              </div>
              <div className="space-y-1.5">
                {checklist.map((step, idx) => {
                  const done = Boolean(groupChecks[idx]);
                  return (
                    <label
                      key={idx}
                      className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition ${
                        done
                          ? isLightMode
                            ? 'bg-emerald-50/70 border-emerald-200 text-slate-600 line-through'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-slate-400 line-through'
                          : isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                          : 'bg-slate-950 border-slate-800 text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleChecklistStep(idx)}
                        className="mt-0.5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                      />
                      <span className="leading-relaxed">{step}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recommended Diagnostic & Repair Commands */}
          {adv.remediationCommands.length > 0 && (
            <div className={`rounded-xl border p-4 space-y-2.5 ${surfaceBg}`}>
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-500">
                <Terminal className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Recommended Diagnostic & Repair Commands' : 'دستورات پیشنهادی عیب‌یابی و تعمیر'}</span>
              </div>
              <div className="space-y-2">
                {adv.remediationCommands.map((cmd, cmdIdx) => {
                  const copyKey = `cmd-${cmdIdx}`;
                  const isCopied = copiedId === copyKey;
                  return (
                    <div
                      key={cmdIdx}
                      className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs font-mono ${subSurfaceBg}`}
                    >
                      <code dir="ltr" className={`break-all select-all ${isLightMode ? 'text-slate-900' : 'text-sky-300'}`}>
                        {cmd}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(copyKey, cmd)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-sans font-semibold shrink-0 cursor-pointer ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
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

          {/* Direct HelpDesk Jump Shortcuts */}
          {adv.suggestedActions.length > 0 && (
            <div className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${surfaceBg}`}>
              <div className="space-y-0.5">
                <div className={`text-xs font-bold ${textPrimary}`}>
                  {isEn ? 'Direct HelpDesk Remediation Shortcuts' : 'میان‌برهای مستقیم تعمیر در پنل HelpDesk'}
                </div>
                <div className={`text-[11px] ${textMuted}`}>
                  {isEn
                    ? 'Clicking a shortcut minimizes this advisor to ToolsDock and opens the target module.'
                    : 'با کلیک روی هر گزینه، این پنجره به داک پایین مینیمایز شده و مستقیم به ابزار مربوطه منتقل می‌شوید.'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {adv.suggestedActions.map((act, aIdx) => (
                  <button
                    key={`${act.tab}-${act.sectionId}-${aIdx}`}
                    type="button"
                    onClick={() => handleJumpAction(act.tab as HelpdeskSubTab, act.sectionId)}
                    title={isEn ? act.hintEn : act.hintFa}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    <span>{isEn ? act.labelEn : act.labelFa}</span>
                    <JumpArrow className="w-3.5 h-3.5 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Crash Dumps Context Notice when BSOD/Kernel category is inspected */}
          {errorGroup.category === 'os_bsod_power' &&
            reliabilityContext &&
            (reliabilityContext.crashDumps.minidumpCount > 0 || reliabilityContext.crashDumps.memoryDumpExists) && (
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  isLightMode ? 'bg-rose-50/70 border-rose-200' : 'bg-rose-950/20 border-rose-500/30'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-rose-500">
                  <ServerCrash className="w-4 h-4 shrink-0" />
                  <span>
                    {isEn
                      ? `Related Endpoint Crash Dumps (${reliabilityContext.crashDumps.minidumpCount} Minidump)`
                      : `فایل‌های Crash Dump موجود روی دستگاه (${reliabilityContext.crashDumps.minidumpCount} Minidump)`}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {reliabilityContext.crashDumps.memoryDumpExists && (
                    <div className={`rounded-lg border px-3 py-1.5 flex items-center justify-between gap-2 ${surfaceBg}`}>
                      <span dir="ltr" className={`font-mono font-semibold truncate ${textPrimary}`}>
                        %SystemRoot%\MEMORY.DMP
                      </span>
                      <span dir="ltr" className={`text-[11px] font-mono tabular-nums shrink-0 ${textMuted}`}>
                        {reliabilityContext.crashDumps.memoryDumpSizeMb ?? '?'} MB
                      </span>
                    </div>
                  )}
                  {reliabilityContext.crashDumps.files.slice(0, 4).map((f) => (
                    <div
                      key={f.fullPath || f.fileName}
                      className={`rounded-lg border px-3 py-1.5 flex items-center justify-between gap-2 ${surfaceBg}`}
                    >
                      <span dir="ltr" className={`font-mono font-semibold truncate ${textPrimary}`}>
                        {f.fileName}
                      </span>
                      <span dir="ltr" className={`text-[11px] font-mono tabular-nums shrink-0 ${textMuted}`}>
                        {f.sizeKb} KB
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Full Raw Event Occurrences & Fault Offset Inspector */}
          <div className={`rounded-xl border p-4 space-y-3 ${surfaceBg}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-sky-500 shrink-0" />
                <span className={`text-xs font-bold ${textPrimary}`}>
                  {isEn
                    ? `Captured Raw Event Occurrences (${filteredOccurrences.length} of ${errorGroup.occurrences.length})`
                    : `رخدادهای خام ثبت‌شده از دستگاه (${filteredOccurrences.length} از ${errorGroup.occurrences.length})`}
                </span>
                <FieldInfoTooltip
                  title={isEn ? 'Raw Device Event Log Inspector' : 'بازرس رخدادهای خام و آدرس خطا'}
                  whatIsIt={
                    isEn
                      ? 'Lists every captured Windows RAC/Event Viewer or Linux journal entry grouped under this error code, including exact fault offset, module version, and Event Record ID.'
                      : 'تمام رویدادهای واقعی ثبت‌شده در سیستم عامل زیر این کد خطا را همراه با Fault Offset، نسخه ماژول معیوب و Record ID نشان می‌دهد.'
                  }
                  whyNeeded={
                    isEn
                      ? 'Confirms whether crashes happen at a single module version/offset or across multiple apps, and gives exact timestamps to correlate with user activity.'
                      : 'نشان می‌دهد آیا کرش‌ها دقیقاً در یک نسخه یا آدرس حافظه مشخص رخ داده‌اند یا هم‌زمان با تغییر نرم‌افزار/درایور شروع شده‌اند.'
                  }
                  example={isEn ? 'Channel: Application · Event 1000 · Offset 0x0004a120' : 'کانال Application · رویداد 1000 · Offset 0x0004a120'}
                  isLightMode={isLightMode}
                  isEn={isEn}
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className={`w-3.5 h-3.5 absolute top-2 ${isEn ? 'left-2.5' : 'right-2.5'} ${textMuted}`} />
                  <input
                    type="text"
                    value={occurrenceSearch}
                    onChange={(e) => setOccurrenceSearch(e.target.value)}
                    placeholder={isEn ? 'Filter occurrences...' : 'فیلتر رخدادها...'}
                    className={`rounded-lg border py-1.5 text-[11px] w-48 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                      isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'
                    } ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500'
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('all-occ-json', JSON.stringify(filteredOccurrences, null, 2))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {copiedId === 'all-occ-json' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span>{isEn ? 'Copied JSON' : 'JSON کپی شد'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>{isEn ? 'Copy JSON' : 'کپی JSON'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {filteredOccurrences.length === 0 ? (
              <div className={`rounded-lg border p-6 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                {isEn
                  ? 'No captured occurrences match this filter.'
                  : 'هیچ رخدادی با عبارت فیلتر مطابقت ندارد.'}
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {filteredOccurrences.map((occ) => {
                  const occCopyKey = `occ-${occ.id}`;
                  return (
                    <div
                      key={occ.id}
                      className={`rounded-lg border p-3 text-[11px] space-y-1.5 ${subSurfaceBg}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono ${textMuted}`}>
                          <span dir="ltr" className={`font-semibold ${textPrimary}`}>
                            {occ.channel || occ.sourceType}
                          </span>
                          <span>·</span>
                          <span dir="ltr">{occ.provider || '—'}</span>
                          {occ.eventId !== null && (
                            <>
                              <span>·</span>
                              <span dir="ltr">Event {occ.eventId}</span>
                            </>
                          )}
                          {occ.recordId !== null && (
                            <>
                              <span>·</span>
                              <span dir="ltr">Rec #{occ.recordId}</span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`font-mono tabular-nums ${textMuted}`}>
                            {formatDateTime(occ.timestamp, isEn)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(occCopyKey, occ.message)}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-sans cursor-pointer ${
                              isLightMode
                                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {copiedId === occCopyKey ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>

                      {(occ.applicationName || occ.faultingModule || occ.faultOffset || occ.moduleVersion) && (
                        <div dir="ltr" className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] ${textMuted}`}>
                          {occ.applicationName && (
                            <span>
                              App: {occ.applicationName}
                              {occ.applicationVersion ? ` (${occ.applicationVersion})` : ''}
                            </span>
                          )}
                          {occ.faultingModule && (
                            <span>
                              Module: {occ.faultingModule}
                              {occ.moduleVersion ? ` (${occ.moduleVersion})` : ''}
                            </span>
                          )}
                          {occ.faultOffset && <span>Offset: {occ.faultOffset}</span>}
                        </div>
                      )}

                      <div
                        dir="ltr"
                        className={`font-mono text-[11px] whitespace-pre-wrap break-words leading-relaxed ${textPrimary}`}
                      >
                        {occ.message}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className={`text-[11px] ${textMuted}`}>
            {isEn
              ? `Showing real endpoint telemetry · Category: ${catInfo.en}`
              : `نمایش داده‌های واقعی دستگاه · دسته‌بندی: ${catInfo.fa}`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onMinimize}
              className={`px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
            >
              {isEn ? 'Minimize to Dock' : 'مینیمایز به داک'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
            >
              {isEn ? 'Close' : 'بستن'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
