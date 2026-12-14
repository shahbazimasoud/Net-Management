import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calculator,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Filter,
  Gauge,
  PhoneIncoming,
  PhoneOutgoing,
  Users,
} from 'lucide-react';
import type { ImagicleOverviewSnapshot } from '../../services/api';
import {
  clampWorkloadConfig,
  computeImagicleWorkloadAnalysis,
  DEFAULT_IMAGICLE_WORKLOAD_CONFIG,
  type ImagicleWorkDaysBasis,
  type ImagicleWorkloadConfig,
} from '../../utils/imagicleWorkloadEngineering';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';

export interface ImagicleWorkloadEngineeringCardProps {
  snapshot: ImagicleOverviewSnapshot;
  baseSnapshot: ImagicleOverviewSnapshot | null;
  selectedDepartment: string;
  onSelectDepartment: (department: string) => void;
  onInspectUser: (userKey: string) => void;
  config: ImagicleWorkloadConfig;
  onChangeConfig: (next: ImagicleWorkloadConfig) => void;
  isLightMode: boolean;
  isEn: boolean;
  formatDuration: (totalSeconds: number, isEn: boolean) => string;
}

export const ImagicleWorkloadEngineeringCard: React.FC<
  ImagicleWorkloadEngineeringCardProps
> = ({
  snapshot,
  baseSnapshot,
  selectedDepartment,
  onSelectDepartment,
  onInspectUser,
  config,
  onChangeConfig,
  isLightMode,
  isEn,
  formatDuration,
}) => {
  const [breakdownTab, setBreakdownTab] = useState<'departments' | 'users'>(
    selectedDepartment ? 'users' : 'departments'
  );
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [isBreakdownExpanded, setIsBreakdownExpanded] = useState(true);

  const analysis = useMemo(
    () => computeImagicleWorkloadAnalysis(snapshot, config),
    [snapshot, config]
  );

  const departmentChoices = useMemo(() => {
    const src = baseSnapshot?.departmentStats || snapshot.departmentStats || [];
    return [...src].sort(
      (a, b) => b.totalDurationSec - a.totalDurationSec || b.totalCalls - a.totalCalls
    );
  }, [baseSnapshot, snapshot.departmentStats]);

  const effectiveTab: 'departments' | 'users' =
    selectedDepartment && breakdownTab === 'departments' && analysis.departmentRows.length <= 1
      ? 'users'
      : breakdownTab;

  const surfaceCard = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/70 border-white/10 text-slate-100';
  const subSurface = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/60 border-white/10 text-slate-200';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const inputCls = `px-2.5 py-1.5 rounded-lg border text-xs outline-none transition ${
    isLightMode
      ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
      : 'bg-slate-950/80 border-slate-700 text-slate-100 focus:border-sky-400'
  }`;

  const fmtNum = (val: number, maxDigits = 1) =>
    Number.isFinite(val)
      ? val.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
          minimumFractionDigits: 0,
          maximumFractionDigits: maxDigits,
        })
      : '0';

  const fmtHours = (val: number) => fmtNum(val, val >= 100 ? 1 : 2);
  const fmtFte = (val: number) => fmtNum(val, 2);

  const updateCfg = (patch: Partial<ImagicleWorkloadConfig>) => {
    onChangeConfig(clampWorkloadConfig({ ...config, ...patch }));
  };

  const shiftShareColor =
    analysis.avgUserShiftSharePct >= 85
      ? 'bg-amber-500'
      : analysis.avgUserShiftSharePct >= 45
      ? 'bg-sky-500'
      : 'bg-emerald-500';

  return (
    <div className={`rounded-2xl border p-4 sm:p-5 ${isCollapsed ? '' : 'space-y-4'} ${surfaceCard}`}>
      {/* Header Section (Obeying Section 23: Title + Summary full-width above controls; Collapsible & collapsed by default) */}
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              aria-expanded={!isCollapsed}
              title={isCollapsed ? (isEn ? 'Expand Workload Engineering' : 'باز کردن بخش مهندسی بار تماس') : (isEn ? 'Collapse Workload Engineering' : 'جمع‌کردن بخش مهندسی بار تماس')}
              className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500 shrink-0 cursor-pointer hover:bg-indigo-500/25 transition"
            >
              <Calculator className="w-5 h-5" />
            </button>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsCollapsed((prev) => !prev)}
                  aria-expanded={!isCollapsed}
                  className="text-sm sm:text-base font-bold text-start cursor-pointer hover:text-indigo-500 transition"
                >
                  {isEn
                    ? 'Call Workload Engineering — Person-Hours, Person-Days & FTE Equivalent'
                    : 'مهندسی بار تماس — محاسبه معادل نفر-ساعت، نفر-روز و نیروی تمام‌وقت (FTE)'}
                </button>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'VoIP Person-Hours & FTE Engineering' : 'محاسبه مهندسی نفر-ساعت و FTE'}
                  infoWhatEn="Converts raw VoIP call talk duration and answered call handling overhead (ACW) into exact Person-Hours, Person-Days, and Full-Time Equivalent (FTE) staffing for the organization or any chosen department."
                  infoWhatFa="مجموع زمان واقعی مکالمات و زمان احتمالی ثبت پس از تماس (ACW) را بر اساس ساعت کار روزانه، روزهای کاری بازه و ضریب اشغال به معادل دقیق «نفر-ساعت»، «نفر-روز» و «تعداد نیروی تمام‌وقت مورد نیاز (FTE)» تبدیل می‌کند."
                  infoWhyEn="Call counts alone do not show real human labor capacity. Engineering FTE metrics help IT and unit managers size support/call teams accurately and measure how much of each employee's shift is occupied by voice calls."
                  infoWhyFa="تعداد تماس به تنهایی نشان‌دهنده حجم کار نیروی انسانی نیست؛ این محاسبه به مدیران نشان می‌دهد تماس‌های سازمان یا یک واحد مشخص معادل کار چند نفر-ساعت و چه درصدی از شیفت پرسنل است."
                  infoExampleEn="Example: 160h pure talk over 20 active workdays (8h/day) = 160 Person-Hours = 20 Person-Days = 1.00 Raw FTE (or 1.25 FTE at 80% sustainable call occupancy)."
                  infoExampleFa="مثال: ۱۶۰ ساعت مکالمه در ۲۰ روز کاری با شیفت ۸ ساعته معادل ۱۶۰ نفر-ساعت = ۲۰ نفر-روز = ۱.۰۰ نیروی تمام‌وقت خالص (یا ۱.۲۵ نیرو با ضریب اشغال ۸۰٪) است."
                />
              </div>
              <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedCls}`}>
                <span>
                  {selectedDepartment
                    ? isEn
                      ? `Scope: "${selectedDepartment}"`
                      : `محدوده: دپارتمان «${selectedDepartment}»`
                    : isEn
                    ? 'Scope: Entire Organization'
                    : 'محدوده: کل سازمان'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold text-sky-500">
                  {fmtHours(analysis.effectivePersonHours)} {isEn ? 'person-hrs' : 'نفر-ساعت'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold text-emerald-500">
                  {fmtNum(analysis.personDays, 2)} {isEn ? 'person-days' : 'نفر-روز'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold text-indigo-500">
                  {fmtFte(analysis.engineeredFte)} FTE ({fmtNum(config.occupancyPct, 0)}%)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {isEn
                    ? `${analysis.effectiveWorkDays}d × ${config.hoursPerWorkDay}h`
                    : `${fmtNum(analysis.effectiveWorkDays, 0)} روز × ${fmtNum(config.hoursPerWorkDay, 2)} ساعت`}
                </span>
                {analysis.acwTotalSec > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-indigo-500 font-medium">
                      {isEn
                        ? `+${config.acwSecondsPerCall}s ACW`
                        : `+${fmtNum(config.acwSecondsPerCall, 0)} ثانیه ACW`}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition shrink-0 whitespace-nowrap ${
              isCollapsed
                ? isLightMode
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                  : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300 hover:bg-indigo-500/25'
                : subSurface
            }`}
          >
            <span>
              {isCollapsed
                ? isEn
                  ? 'Expand Calculator'
                  : 'باز کردن محاسبه‌گر'
                : isEn
                ? 'Collapse'
                : 'جمع‌کردن'}
            </span>
            {isCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Engineering Controls Toolbar (Clean Separated Row Below Header) */}
        {!isCollapsed && (
          <div
            className={`pt-3 border-t flex flex-wrap items-end justify-between gap-3 ${
              isLightMode ? 'border-slate-200/80' : 'border-white/10'
            }`}
          >
            <div className="flex flex-wrap items-end gap-3">
            {/* Department Scope Selector (Synced with Top Filter) */}
            <div className="space-y-1">
              <label className={`flex items-center gap-1 text-[11px] font-semibold ${mutedCls}`}>
                <Building2 className="w-3 h-3 text-sky-500" />
                <span>{isEn ? 'Target Department' : 'واحد مورد محاسبه'}</span>
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label={isEn ? 'Target Department for Person-Hours' : 'واحد مورد محاسبه نفر-ساعت'}
                  value={selectedDepartment}
                  onChange={(e) => {
                    const nextDept = e.target.value;
                    onSelectDepartment(nextDept);
                    setBreakdownTab(nextDept ? 'users' : 'departments');
                  }}
                  className={`${inputCls} min-w-[180px]`}
                >
                  <option value="">
                    {isEn ? 'All Organization (Total)' : 'کل سازمان (همه واحدها)'}
                  </option>
                  {departmentChoices.map((d) => (
                    <option key={d.department} value={d.department}>
                      {d.department} ({d.totalCalls.toLocaleString()})
                    </option>
                  ))}
                </select>
                {selectedDepartment && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDepartment('');
                      setBreakdownTab('departments');
                    }}
                    className="px-2 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-500 hover:bg-sky-500/20 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {isEn ? 'All Depts' : 'کل سازمان'}
                  </button>
                )}
              </div>
            </div>

            {/* Shift Hours / Day */}
            <div className="space-y-1">
              <div className={`flex items-center gap-1 text-[11px] font-semibold ${mutedCls}`}>
                <Clock className="w-3 h-3 text-indigo-500" />
                <span>{isEn ? 'Work Hours / Day' : 'ساعت کار روزانه'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Standard Workday Hours' : 'ساعت کار استاندارد روزانه'}
                  infoWhatEn="Number of working hours that make up 1 Person-Day (shift length)."
                  infoWhatFa="تعداد ساعت کاری یک کارمند در یک روز عادی که مبنای تبدیل نفر-ساعت به نفر-روز و FTE قرار می‌گیرد."
                  infoWhyEn="Different teams or calendars use 8h standard shifts, 7.33h (44h/6-day week), or 9h extended shifts."
                  infoWhyFa="بسته به ساختار اداری، شیفت روزانه می‌تواند ۸ ساعت (استاندارد)، ۷.۳۳ ساعت (۴۴ ساعت در ۶ روز) یا ۸.۸/۹ ساعت باشد."
                  infoExampleEn="8 hours/day -> 40 Person-Hours = 5.0 Person-Days."
                  infoExampleFa="با مبنای ۸ ساعت/روز، ۴۰ نفر-ساعت تماس برابر ۵ نفر-روز کاری است."
                />
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={24}
                  step={0.25}
                  dir="ltr"
                  value={config.hoursPerWorkDay}
                  onChange={(e) =>
                    updateCfg({ hoursPerWorkDay: Number(e.target.value) || 8 })
                  }
                  className={`${inputCls} w-20 font-mono text-center`}
                />
                {([7.33, 8, 9] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateCfg({ hoursPerWorkDay: preset })}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-mono cursor-pointer transition ${
                      Math.abs(config.hoursPerWorkDay - preset) < 0.05
                        ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                        : subSurface
                    }`}
                  >
                    {preset}h
                  </button>
                ))}
              </div>
            </div>

            {/* Working Days Basis */}
            <div className="space-y-1">
              <div className={`flex items-center gap-1 text-[11px] font-semibold ${mutedCls}`}>
                <Calendar className="w-3 h-3 text-emerald-500" />
                <span>{isEn ? 'Working Days Basis' : 'مبنای روزهای کاری بازه'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Working Days in Period' : 'روزهای کاری در بازه زمانی'}
                  infoWhatEn="Determines how many working days the selected time window represents when calculating Full-Time Equivalent (FTE) staff."
                  infoWhatFa="مشخص می‌کند بار تماس در چند روز کاری اتفاق افتاده تا تعداد نیروی تمام‌وقت مورد نیاز (FTE) و میانگین بار روزانه هر فرد دقیق محاسبه شود."
                  infoWhyEn="A 30-day calendar window often only contains 22–26 working days (excluding weekends/holidays). Active Call Days uses actual days with recorded traffic."
                  infoWhyFa="در یک ماه ۳۰ روزه معمولاً ۲۲ تا ۲۶ روز کاری واقعی وجود دارد؛ انتخاب «روزهای دارای تماس» به‌طور خودکار روزهای تعطیل بی‌تماس را حذف می‌کند."
                  infoExampleEn="Select 'Manual Days' and enter 22 for standard monthly business-day FTE planning."
                  infoExampleFa="برای برنامه‌ریزی ماهانه اداری می‌توانید «تعداد روز دلخواه» را انتخاب و عدد ۲۲ یا ۲۶ را وارد کنید."
                />
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label={isEn ? 'Working Days Basis' : 'مبنای روزهای کاری'}
                  value={config.workDaysBasis}
                  onChange={(e) =>
                    updateCfg({ workDaysBasis: e.target.value as ImagicleWorkDaysBasis })
                  }
                  className={inputCls}
                >
                  <option value="active_call_days">
                    {analysis.hasDailyActivityData
                      ? isEn
                        ? `Active Call Days (${analysis.activeCallDays}d)`
                        : `روزهای فعال با تماس (${fmtNum(analysis.activeCallDays, 0)} روز)`
                      : isEn
                      ? `Range Days (${analysis.calendarDays}d)`
                      : `روزهای بازه (${fmtNum(analysis.calendarDays, 0)} روز)`}
                  </option>
                  <option value="calendar_days">
                    {isEn
                      ? `Calendar Days (${analysis.calendarDays}d)`
                      : `کل روزهای تقویمی (${fmtNum(analysis.calendarDays, 0)} روز)`}
                  </option>
                  <option value="custom">
                    {isEn ? 'Manual Work Days' : 'تعداد روز دلخواه'}
                  </option>
                </select>
                {config.workDaysBasis === 'custom' && (
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    step={1}
                    dir="ltr"
                    value={config.customWorkDays}
                    onChange={(e) =>
                      updateCfg({ customWorkDays: Number(e.target.value) || 1 })
                    }
                    className={`${inputCls} w-20 font-mono text-center`}
                  />
                )}
              </div>
            </div>

            {/* ACW / Wrap-up Time per Answered Call */}
            <div className="space-y-1">
              <div className={`flex items-center gap-1 text-[11px] font-semibold ${mutedCls}`}>
                <Gauge className="w-3 h-3 text-amber-500" />
                <span>{isEn ? 'Wrap-Up Overhead (ACW)' : 'زمان عملیات پس از تماس'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'After-Call Work (ACW) per Answered Call' : 'زمان ثبت و پیگیری پس از مکالمه (ACW)'}
                  infoWhatEn="Optional extra seconds added per answered call for ticket logging, CRM updates, or call wrap-up. Set to 0s for 100% pure CDR talk time."
                  infoWhatFa="ثانیه‌های اضافی پس از هر تماس پاسخ‌داده‌شده (مثلاً ثبت تیکت، یادداشت یا پیگیری سیستمی). در حالت ۰ ثانیه دقیقاً فقط زمان خالص مکالمه حساب می‌شود."
                  infoWhyEn="In service-desk and support teams, a 3-minute phone call often requires 30–60 seconds of ticket/CRM logging afterward."
                  infoWhyFa="در تیم‌های پشتیبانی و پاسخگویی، علاوه بر زمان صحبت روی خط، زمانی برای ثبت درخواست در سیستم صرف می‌شود که در مهندسی ظرفیت باید لحاظ شود."
                  infoExampleEn="Choose 0s (Pure Talk) for exact voice time, or 60s for support desk wrap-up modeling."
                  infoExampleFa="برای محاسبه صرفاً روی مکالمه خالص روی ۰ ثانیه بگذارید و برای واحد پشتیبانی ۳۰ یا ۶۰ ثانیه انتخاب کنید."
                />
              </div>
              <select
                aria-label={isEn ? 'After Call Work Seconds' : 'زمان عملیات پس از تماس'}
                value={config.acwSecondsPerCall}
                onChange={(e) =>
                  updateCfg({ acwSecondsPerCall: Number(e.target.value) || 0 })
                }
                className={inputCls}
              >
                <option value={0}>
                  {isEn ? '0s (Pure Talk Only)' : '۰ ثانیه (مکالمه خالص)'}
                </option>
                <option value={30}>{isEn ? '+30s / answered call' : '+۳۰ ثانیه / تماس موفق'}</option>
                <option value={60}>{isEn ? '+60s / answered call' : '+۶۰ ثانیه / تماس موفق'}</option>
                <option value={90}>{isEn ? '+90s / answered call' : '+۹۰ ثانیه / تماس موفق'}</option>
                <option value={120}>{isEn ? '+120s / answered call' : '+۱۲۰ ثانیه / تماس موفق'}</option>
              </select>
            </div>

            {/* Target Occupancy % */}
            <div className="space-y-1">
              <div className={`flex items-center gap-1 text-[11px] font-semibold ${mutedCls}`}>
                <Users className="w-3 h-3 text-violet-500" />
                <span>{isEn ? 'Target Occupancy %' : 'ضریب اشغال مجاز (%)'}</span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Sustainable Voice Occupancy %' : 'ضریب اشغال مجاز پرسنل (Occupancy)'}
                  infoWhatEn="Percentage of a working shift an employee can sustainably spend on phone calls (standard call-center engineering benchmark is 75%–85%)."
                  infoWhatFa="نسبتی از شیفت کاری یک کارمند که به‌صورت پایدار و مهندسی می‌تواند صرف تماس شود (در استاندارد مهندسی مراکز تماس معمولاً ۷۵٪ تا ۸۵٪ است)."
                  infoWhyEn="Assuming 100% continuous talking across an entire 8-hour day leaves zero margin for breaks, peak-hour queuing, or other tasks. We show BOTH 100% raw FTE and Occupancy-adjusted FTE."
                  infoWhyFa="در عمل هیچ فردی ۱۰۰٪ تمام ۸ ساعت کاری را بی‌وقفه پشت تلفن نیست؛ بنابراین هر دو عدد «نیروی خالص ۱۰۰٪» و «نیروی مهندسی بر اساس ضریب اشغال» را هم‌زمان نمایش می‌دهیم."
                  infoExampleEn="80% occupancy divides Raw FTE by 0.80 (e.g. 4.0 raw FTE -> 5.0 practical staff needed)."
                  infoExampleFa="با ضریب ۸۰٪، اگر بار خالص معادل ۴ نفر باشد، ظرفیت عملی مهندسی معادل ۵ نفر تمام‌وقت محاسبه می‌شود."
                />
              </div>
              <select
                aria-label={isEn ? 'Target Occupancy Percentage' : 'ضریب اشغال مجاز'}
                value={config.occupancyPct}
                onChange={(e) =>
                  updateCfg({ occupancyPct: Number(e.target.value) || 80 })
                }
                className={inputCls}
              >
                <option value={100}>100% ({isEn ? 'Raw 1:1' : 'خالص ۱:۱'})</option>
                <option value={85}>85% ({isEn ? 'High Utilization' : 'فشرده ۸۵٪'})</option>
                <option value={80}>80% ({isEn ? 'Standard WFM' : 'استاندارد ۸۰٪'})</option>
                <option value={75}>75% ({isEn ? 'Balanced' : 'متعادل ۷۵٪'})</option>
                <option value={70}>70% ({isEn ? 'Buffer' : 'با حاشیه اطمینان ۷۰٪'})</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeConfig({ ...DEFAULT_IMAGICLE_WORKLOAD_CONFIG })}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${subSurface}`}
            >
              {isEn ? 'Reset Defaults' : 'پیش‌فرض مهندسی'}
            </button>
            <button
              type="button"
              onClick={() => setIsBreakdownExpanded((p) => !p)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${subSurface}`}
            >
              <span>
                {isBreakdownExpanded
                  ? isEn
                    ? 'Hide Breakdown'
                    : 'بستن جداول تفکیکی'
                  : isEn
                  ? 'Show Breakdown'
                  : 'نمایش جداول تفکیکی'}
              </span>
              {isBreakdownExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            </div>
          </div>
        )}
      </div>

      {!isCollapsed && (
        <>
          {/* 4 Core Person-Hours & FTE Output KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* KPI 1: Total Person-Hours */}
        <div className={`rounded-xl border p-4 space-y-1.5 ${subSurface}`}>
          <div className={`text-[11px] font-semibold flex items-center justify-between ${mutedCls}`}>
            <span>{isEn ? 'Total Call Person-Hours' : 'معادل نفر-ساعت کل'}</span>
            <Clock className="w-4 h-4 text-sky-500" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold font-mono tabular-nums text-sky-500">
              {fmtHours(analysis.effectivePersonHours)}
            </span>
            <span className="text-xs font-semibold">
              {isEn ? 'person-hrs' : 'نفر-ساعت'}
            </span>
          </div>
          <div className={`text-[11px] leading-relaxed ${mutedCls}`}>
            <div>
              {isEn ? 'Pure talk:' : 'مکالمه خالص:'}{' '}
              <span className="font-mono tabular-nums font-semibold">
                {fmtHours(analysis.pureTalkHours)}h
              </span>{' '}
              ({formatDuration(analysis.pureTalkSec, isEn)})
            </div>
            {analysis.acwTotalSec > 0 && (
              <div>
                {isEn ? 'ACW overhead:' : 'ثبت پس از تماس:'}{' '}
                <span className="font-mono tabular-nums font-semibold text-indigo-500">
                  +{fmtHours(analysis.acwHours)}h
                </span>
              </div>
            )}
            {analysis.participantTalkHours > analysis.pureTalkHours * 1.02 && (
              <div title={isEn ? 'Both sides summed across internal calls' : 'مجموع زمان اشغال هر دو داخلی در تماس‌های درون‌سازمانی'}>
                {isEn ? 'Participant-hrs (incl. 2-party internal):' : 'ساعت درگیری طرفین (با داخلی):'}{' '}
                <span className="font-mono tabular-nums font-semibold">
                  {fmtHours(analysis.participantTalkHours)}h
                </span>
              </div>
            )}
          </div>
        </div>

        {/* KPI 2: Equivalent Person-Days */}
        <div className={`rounded-xl border p-4 space-y-1.5 ${subSurface}`}>
          <div className={`text-[11px] font-semibold flex items-center justify-between ${mutedCls}`}>
            <span>{isEn ? 'Equivalent Person-Days' : 'معادل نفر-روز کاری'}</span>
            <Calendar className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-500">
              {fmtNum(analysis.personDays, 2)}
            </span>
            <span className="text-xs font-semibold">
              {isEn ? 'person-days' : 'نفر-روز'}
            </span>
          </div>
          <div className={`text-[11px] leading-relaxed ${mutedCls}`}>
            <div>
              {fmtHours(analysis.effectivePersonHours)}{' '}
              {isEn ? 'h' : 'ساعت'} ÷ {fmtNum(config.hoursPerWorkDay, 2)}{' '}
              {isEn ? 'h/shift' : 'ساعت/شیفت'}
            </div>
            <div>
              {isEn ? 'Avg handling / answered call:' : 'میانگین هر تماس موفق:'}{' '}
              <span className="font-mono tabular-nums font-semibold">
                {fmtNum(analysis.avgEffectiveMinutesPerAnsweredCall, 1)}{' '}
                {isEn ? 'min' : 'دقیقه'}
              </span>
            </div>
          </div>
        </div>

        {/* KPI 3: Full-Time Equivalent (FTE Staff Needed) */}
        <div className={`rounded-xl border p-4 space-y-1.5 ${subSurface}`}>
          <div className={`text-[11px] font-semibold flex items-center justify-between ${mutedCls}`}>
            <span>
              {isEn
                ? `Required Staff (FTE @ ${config.occupancyPct}%)`
                : `معادل نیروی تمام‌وقت (FTE با ${fmtNum(config.occupancyPct, 0)}٪ اشغال)`}
            </span>
            <Users className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-bold font-mono tabular-nums text-indigo-500">
              {fmtFte(analysis.engineeredFte)}
            </span>
            <span className="text-xs font-semibold">
              {isEn ? 'FTE staff' : 'نفر تمام‌وقت'}
            </span>
            {config.occupancyPct < 100 && (
              <span className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                ({isEn ? 'Raw 100%:' : 'خالص ۱۰۰٪:'} {fmtFte(analysis.rawFte100)})
              </span>
            )}
          </div>
          <div className={`text-[11px] leading-relaxed ${mutedCls}`}>
            <div>
              {isEn ? '1 FTE capacity in window:' : 'ظرفیت ۱ نفر در بازه:'}{' '}
              <span className="font-mono tabular-nums font-semibold">
                {fmtNum(analysis.capacityHoursPerFte, 1)} {isEn ? 'h' : 'ساعت'}
              </span>{' '}
              ({fmtNum(analysis.effectiveWorkDays, 0)}×{fmtNum(config.hoursPerWorkDay, 2)}h)
            </div>
          </div>
        </div>

        {/* KPI 4: Share per Existing Active User */}
        <div className={`rounded-xl border p-4 space-y-1.5 ${subSurface}`}>
          <div className={`text-[11px] font-semibold flex items-center justify-between ${mutedCls}`}>
            <span>{isEn ? 'Load per Active Extension/User' : 'سهم بار هر کاربر فعال موجود'}</span>
            <Gauge className="w-4 h-4 text-violet-500" />
          </div>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-2xl font-bold font-mono tabular-nums text-violet-500">
              {fmtHours(analysis.avgPersonHoursPerActiveUser)}
            </span>
            <span className="text-xs font-semibold">
              {isEn ? 'h / user' : 'نفر-ساعت / نفر'}
            </span>
            <span className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
              ({fmtNum(analysis.activeUsersCount, 0)} {isEn ? 'users' : 'کاربر'})
            </span>
          </div>
          <div className="space-y-1">
            <div className={`text-[11px] flex items-center justify-between ${mutedCls}`}>
              <span>
                {fmtNum(analysis.avgDailyHoursPerActiveUser, 2)} {isEn ? 'h/day/user' : 'ساعت/روز هر نفر'}
              </span>
              <span className="font-mono tabular-nums font-semibold">
                {fmtNum(analysis.avgUserShiftSharePct, 1)}% {isEn ? 'of shift' : 'شیفت'}
              </span>
            </div>
            <div
              className={`h-1.5 rounded-full overflow-hidden ${
                isLightMode ? 'bg-slate-200' : 'bg-slate-800'
              }`}
            >
              <div
                className={`h-full transition-all ${shiftShareColor}`}
                style={{ width: `${Math.min(100, Math.max(0, analysis.avgUserShiftSharePct))}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Transparent Formula Audit Bar */}
      <div
        className={`px-3.5 py-2.5 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
          isLightMode
            ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
            : 'bg-indigo-950/25 border-indigo-500/25 text-indigo-100'
        }`}
      >
        <div className="flex items-center gap-2 font-medium flex-wrap">
          <Filter className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          <span>{isEn ? 'Engineering Formula:' : 'فرمول محاسبه مهندسی:'}</span>
          <span className="font-mono tabular-nums" dir="ltr">
            {fmtHours(analysis.pureTalkHours)}h talk
            {analysis.acwTotalSec > 0 ? ` + ${fmtHours(analysis.acwHours)}h ACW` : ''} ={' '}
            {fmtHours(analysis.effectivePersonHours)} Person-Hrs ÷ {fmtNum(config.hoursPerWorkDay, 2)}h/d ={' '}
            {fmtNum(analysis.personDays, 2)} Person-Days ÷ {fmtNum(analysis.effectiveWorkDays, 0)}d ={' '}
            {fmtFte(analysis.rawFte100)} Raw FTE
            {config.occupancyPct < 100
              ? ` ÷ ${(config.occupancyPct / 100).toFixed(2)} = ${fmtFte(analysis.engineeredFte)} FTE`
              : ''}
          </span>
        </div>
      </div>

      {/* Exact Call-Category Person-Hours Split (Only when full un-truncated CDR set is loaded) */}
      {isBreakdownExpanded && analysis.hasExactCategoryBreakdown && analysis.categoryBreakdown.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {analysis.categoryBreakdown.map((cat) => {
            const meta =
              cat.key === 'external_inbound'
                ? {
                    label: isEn ? 'External Inbound Workload' : 'سهم تماس‌های ورودی بیرون سازمان',
                    icon: PhoneIncoming,
                    accent: 'text-emerald-500',
                    bar: 'bg-emerald-500',
                  }
                : cat.key === 'external_outbound'
                ? {
                    label: isEn ? 'External Outbound Workload' : 'سهم تماس‌های خروجی بیرون سازمان',
                    icon: PhoneOutgoing,
                    accent: 'text-violet-500',
                    bar: 'bg-violet-500',
                  }
                : {
                    label: isEn ? 'Internal Ext-to-Ext Workload' : 'سهم تماس‌های داخلی سازمان',
                    icon: Users,
                    accent: 'text-sky-500',
                    bar: 'bg-sky-500',
                  };
            const Icon = meta.icon;
            return (
              <div key={cat.key} className={`rounded-xl border p-3.5 space-y-2 ${subSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Icon className={`w-3.5 h-3.5 ${meta.accent} shrink-0`} />
                    <span>{meta.label}</span>
                  </span>
                  <span className={`text-xs font-mono tabular-nums font-bold ${meta.accent}`}>
                    {fmtNum(cat.sharePct, 1)}%
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-mono tabular-nums font-bold">
                    {fmtHours(cat.effectiveHours)} {isEn ? 'person-hrs' : 'نفر-ساعت'}
                  </span>
                  <span className={`font-mono tabular-nums text-[11px] ${mutedCls}`}>
                    {fmtNum(cat.personDays, 2)} {isEn ? 'days' : 'نفر-روز'} · {cat.calls.toLocaleString()}{' '}
                    {isEn ? 'calls' : 'تماس'}
                  </span>
                </div>
                <div
                  className={`h-1.5 rounded-full overflow-hidden ${
                    isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                  }`}
                >
                  <div
                    className={`h-full ${meta.bar}`}
                    style={{ width: `${Math.min(100, Math.max(0, cat.sharePct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Breakdown Tables: Departments vs Active Staff */}
      {isBreakdownExpanded && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className={`inline-flex items-center gap-1 p-1 rounded-xl border ${subSurface}`}>
              <button
                type="button"
                onClick={() => setBreakdownTab('departments')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  effectiveTab === 'departments'
                    ? 'bg-indigo-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? `Department Person-Hours (${analysis.departmentRows.length})`
                    : `نفر-ساعت به تفکیک دپارتمان (${fmtNum(analysis.departmentRows.length, 0)})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab('users')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  effectiveTab === 'users'
                    ? 'bg-indigo-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? `Per-Staff Workload (${analysis.userRows.length})`
                    : `سهم نفر-ساعت هر کاربر (${fmtNum(analysis.userRows.length, 0)})`}
                </span>
              </button>
            </div>

            <span className={`text-[11px] ${mutedCls}`}>
              {effectiveTab === 'departments'
                ? isEn
                  ? 'Click any department row to isolate and inspect its exact Person-Hours & staff load.'
                  : 'با کلیک روی هر دپارتمان، محاسبات نفر-ساعت و کل داشبورد روی همان دپارتمان فیلتر می‌شود.'
                : isEn
                ? 'Click any user row to open full 360° individual call dossier.'
                : 'با کلیک روی هر کاربر، گزارش ۳۶۰ درجه تماس‌های او باز می‌شود.'}
            </span>
          </div>

          {effectiveTab === 'departments' ? (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className={`border-b ${
                      isLightMode
                        ? 'border-slate-200 text-slate-500'
                        : 'border-white/10 text-slate-400'
                    }`}
                  >
                    <th className="py-2 text-start font-semibold">#</th>
                    <th className="py-2 text-start font-semibold">
                      {isEn ? 'Department' : 'واحد سازمانی (دپارتمان)'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Active Staff' : 'پرسنل فعال'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Calls (Ans)' : 'تماس (موفق)'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Person-Hours' : 'نفر-ساعت'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Person-Days' : 'نفر-روز'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Raw FTE' : 'FTE خالص'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn
                        ? `FTE @ ${config.occupancyPct}%`
                        : `FTE با ${fmtNum(config.occupancyPct, 0)}٪`}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Hrs / Staff' : 'ساعت / هر نفر'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Share %' : 'سهم ٪'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/20">
                  {analysis.departmentRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className={`py-8 text-center ${mutedCls}`}>
                        {isEn
                          ? 'No departmental workload records in current filter.'
                          : 'داده واحدی در فیلتر فعلی یافت نشد.'}
                      </td>
                    </tr>
                  ) : (
                    analysis.departmentRows.map((d, idx) => {
                      const isActive = selectedDepartment === d.department;
                      return (
                        <tr
                          key={d.department}
                          onClick={() =>
                            onSelectDepartment(isActive ? '' : d.department)
                          }
                          className={`cursor-pointer transition ${
                            isActive
                              ? isLightMode
                                ? 'bg-indigo-50 font-semibold'
                                : 'bg-indigo-500/15 font-semibold'
                              : isLightMode
                              ? 'hover:bg-sky-50/70'
                              : 'hover:bg-white/5'
                          }`}
                        >
                          <td className="py-2 font-mono tabular-nums">{idx + 1}</td>
                          <td className="py-2 font-semibold">{d.department}</td>
                          <td className="py-2 text-end font-mono tabular-nums">
                            {d.userCount.toLocaleString()}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums">
                            {d.totalCalls.toLocaleString()}{' '}
                            <span className={mutedCls}>({d.answeredCalls.toLocaleString()})</span>
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums font-bold text-sky-500">
                            {fmtHours(d.effectivePersonHours)}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums text-emerald-500 font-semibold">
                            {fmtNum(d.personDays, 2)}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums">
                            {fmtFte(d.rawFte100)}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums font-bold text-indigo-500">
                            {fmtFte(d.engineeredFte)}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums">
                            {fmtHours(d.avgHoursPerStaff)}h
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums">
                            {fmtNum(d.sharePct, 1)}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className={`border-b ${
                      isLightMode
                        ? 'border-slate-200 text-slate-500'
                        : 'border-white/10 text-slate-400'
                    }`}
                  >
                    <th className="py-2 text-start font-semibold">#</th>
                    <th className="py-2 text-start font-semibold">
                      {isEn ? 'User / Extension' : 'کاربر و داخلی'}
                    </th>
                    <th className="py-2 text-start font-semibold">
                      {isEn ? 'Department' : 'واحد'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Calls' : 'کل تماس'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Person-Hours' : 'نفر-ساعت'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Person-Days' : 'نفر-روز'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Daily Avg' : 'میانگین روزانه'}
                    </th>
                    <th className="py-2 text-end font-semibold">
                      {isEn ? 'Shift Load %' : 'درصد اشغال شیفت'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/20">
                  {analysis.userRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className={`py-8 text-center ${mutedCls}`}>
                        {isEn
                          ? 'No active user call records in current scope.'
                          : 'کاربر فعالی با مکالمه در محدوده انتخابی یافت نشد.'}
                      </td>
                    </tr>
                  ) : (
                    analysis.userRows.slice(0, 60).map((u, idx) => (
                      <tr
                        key={u.key}
                        onClick={() => onInspectUser(u.key)}
                        className={`cursor-pointer transition ${
                          isLightMode ? 'hover:bg-sky-50/70' : 'hover:bg-white/5'
                        }`}
                      >
                        <td className="py-2 font-mono tabular-nums">{idx + 1}</td>
                        <td className="py-2">
                          <div className="font-semibold">{u.displayName}</div>
                          <div className={`text-[10.5px] font-mono ${mutedCls}`}>
                            {u.primaryExtension || u.key}
                          </div>
                        </td>
                        <td className="py-2">{u.department}</td>
                        <td className="py-2 text-end font-mono tabular-nums">
                          {u.totalCalls.toLocaleString()}
                        </td>
                        <td className="py-2 text-end font-mono tabular-nums font-bold text-sky-500">
                          {fmtHours(u.effectivePersonHours)}
                        </td>
                        <td className="py-2 text-end font-mono tabular-nums text-emerald-500 font-semibold">
                          {fmtNum(u.personDays, 2)}
                        </td>
                        <td className="py-2 text-end font-mono tabular-nums">
                          {fmtHours(u.dailyAvgHours)}h
                        </td>
                        <td className="py-2 text-end font-mono tabular-nums">
                          <span
                            className={
                              u.shiftSharePct >= 85
                                ? 'text-amber-500 font-bold'
                                : u.shiftSharePct >= 45
                                ? 'text-sky-500 font-semibold'
                                : mutedCls
                            }
                          >
                            {fmtNum(u.shiftSharePct, 1)}%
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
};

export default ImagicleWorkloadEngineeringCard;
