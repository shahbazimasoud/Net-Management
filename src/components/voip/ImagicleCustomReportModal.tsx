import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Building2,
  Calendar,
  Check,
  Download,
  FileCode2,
  Filter,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Printer,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  exportImagicleReport,
  ImagicleCustomReportConfig,
  ImagicleCustomReportSections,
  ImagicleOverviewSnapshot,
  ImagicleTimeRange,
} from '../../services/api';
import { useModalDock } from '../../context/ModalDockContext';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';

interface ImagicleCustomReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  isEn: boolean;
  isLightMode: boolean;
  connectorId: string;
  initialRange: ImagicleTimeRange;
  initialFrom: string;
  initialTo: string;
  initialDepartment?: string;
  snapshot: ImagicleOverviewSnapshot;
  onDownloadHtml: (filename: string, html: string) => void;
  onPrintHtml: (html: string) => void;
}

const DOCK_ID = 'voip-imagicle-custom-report-builder';

const DEFAULT_SECTIONS: ImagicleCustomReportSections = {
  executiveKpis: true,
  weeklyTrendChart: true,
  hourlyPeakChart: true,
  callBreakdownChart: true,
  departmentRanking: true,
  userLeaderboards: true,
  fullUsersDirectory: true,
  topExternalOrContacts: true,
  detailedCallLogs: true,
};

export const ImagicleCustomReportModal: React.FC<ImagicleCustomReportModalProps> = ({
  isOpen,
  onClose,
  isEn,
  isLightMode,
  connectorId,
  initialRange,
  initialFrom,
  initialTo,
  initialDepartment,
  snapshot,
  onDownloadHtml,
  onPrintHtml,
}) => {
  const { dockModal, undockModal, isDocked } = useModalDock();
  const isMinimized = isDocked(DOCK_ID);

  const [isMaximized, setIsMaximized] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [theme, setTheme] = useState<'executive_light' | 'dark_noc'>('executive_light');

  const [range, setRange] = useState<ImagicleTimeRange>(initialRange);
  const [customFrom, setCustomFrom] = useState(initialFrom);
  const [customTo, setCustomTo] = useState(initialTo);

  const [scopeType, setScopeType] = useState<'organization' | 'departments' | 'users'>(
    initialDepartment && initialDepartment !== '__all__' ? 'departments' : 'organization'
  );
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>(
    initialDepartment && initialDepartment !== '__all__' ? [initialDepartment] : []
  );
  const [selectedUserKeys, setSelectedUserKeys] = useState<string[]>([]);
  const [deptSearch, setDeptSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');

  const [callScopeFilter, setCallScopeFilter] =
    useState<NonNullable<ImagicleCustomReportConfig['callScopeFilter']>>('all');
  const [callStatusFilter, setCallStatusFilter] =
    useState<NonNullable<ImagicleCustomReportConfig['callStatusFilter']>>('all');
  const [minDurationSec, setMinDurationSec] = useState<number>(0);
  const [includeZeroCallUsers, setIncludeZeroCallUsers] = useState<boolean>(true);
  const [departmentSortBy, setDepartmentSortBy] =
    useState<NonNullable<ImagicleCustomReportConfig['departmentSortBy']>>('totalCalls');
  const [leaderboardTopN, setLeaderboardTopN] = useState<number>(15);
  const [leaderboardMinInbound, setLeaderboardMinInbound] = useState<number>(1);
  const [maxCallLogRows, setMaxCallLogRows] = useState<number>(200);

  const [sections, setSections] = useState<ImagicleCustomReportSections>({ ...DEFAULT_SECTIONS });
  const [generatingFormat, setGeneratingFormat] = useState<'html' | 'pdf' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen && isMinimized) {
      undockModal(DOCK_ID);
    }
  }, [isOpen, isMinimized, undockModal]);

  const allDepartments = useMemo(() => {
    const names = new Set<string>();
    for (const d of snapshot.departmentStats || []) {
      if (d.department) names.add(d.department);
    }
    for (const u of snapshot.users || []) {
      if (u.department) names.add(u.department);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [snapshot]);

  const filteredDepartments = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    if (!q) return allDepartments;
    return allDepartments.filter((d) => d.toLowerCase().includes(q));
  }, [allDepartments, deptSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = snapshot.users || [];
    if (!q) return list.slice(0, 80);
    return list
      .filter(
        (u) =>
          u.displayName.toLowerCase().includes(q) ||
          u.primaryExtension.toLowerCase().includes(q) ||
          (u.department || '').toLowerCase().includes(q) ||
          (u.extensions || []).some((e) => e.toLowerCase().includes(q))
      )
      .slice(0, 80);
  }, [snapshot.users, userSearch]);

  const activeSectionsCount = useMemo(
    () => Object.values(sections).filter(Boolean).length,
    [sections]
  );

  const toggleDepartment = (dept: string) => {
    setSelectedDepartments((prev) =>
      prev.includes(dept) ? prev.filter((d) => d !== dept) : [...prev, dept]
    );
  };

  const toggleUserKey = (key: string) => {
    setSelectedUserKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleSection = (key: keyof ImagicleCustomReportSections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (preset: 'executive' | 'department_audit' | 'missed_sla' | 'full_technical') => {
    if (preset === 'executive') {
      setTheme('executive_light');
      setCallScopeFilter('all');
      setCallStatusFilter('all');
      setMinDurationSec(0);
      setSections({
        executiveKpis: true,
        weeklyTrendChart: true,
        hourlyPeakChart: true,
        callBreakdownChart: true,
        departmentRanking: true,
        userLeaderboards: true,
        fullUsersDirectory: false,
        topExternalOrContacts: false,
        detailedCallLogs: false,
      });
    } else if (preset === 'department_audit') {
      setScopeType('departments');
      setIncludeZeroCallUsers(true);
      setDepartmentSortBy('totalCalls');
      setSections({
        executiveKpis: true,
        weeklyTrendChart: false,
        hourlyPeakChart: true,
        callBreakdownChart: true,
        departmentRanking: true,
        userLeaderboards: true,
        fullUsersDirectory: true,
        topExternalOrContacts: false,
        detailedCallLogs: true,
      });
    } else if (preset === 'missed_sla') {
      setCallStatusFilter('missed');
      setCallScopeFilter('all');
      setDepartmentSortBy('missedRatePct');
      setSections({
        executiveKpis: true,
        weeklyTrendChart: true,
        hourlyPeakChart: true,
        callBreakdownChart: false,
        departmentRanking: true,
        userLeaderboards: true,
        fullUsersDirectory: false,
        topExternalOrContacts: false,
        detailedCallLogs: true,
      });
    } else {
      setCallScopeFilter('all');
      setCallStatusFilter('all');
      setMinDurationSec(0);
      setMaxCallLogRows(500);
      setSections({ ...DEFAULT_SECTIONS });
    }
  };

  const handleMinimize = () => {
    dockModal({
      id: DOCK_ID,
      labelEn: 'Imagicle Custom Report',
      labelFa: 'گزارش مهندسی ایمجیکل',
      category: 'tools',
      keepCurrentTab: true,
      onRestore: () => undockModal(DOCK_ID),
      onClose: () => {
        undockModal(DOCK_ID);
        onClose();
      },
    });
  };

  const handleGenerate = async (format: 'html' | 'pdf') => {
    if (activeSectionsCount === 0) {
      setErrorMsg(
        isEn
          ? 'Select at least one report section to include.'
          : 'حداقل یک بخش را برای درج در گزارش انتخاب کنید.'
      );
      return;
    }
    if (scopeType === 'departments' && selectedDepartments.length === 0) {
      setErrorMsg(
        isEn
          ? 'Please select at least one department or switch scope to Entire Organization.'
          : 'لطفاً حداقل یک واحد سازمانی انتخاب کنید یا محدوده را روی کل سازمان بگذارید.'
      );
      return;
    }
    if (scopeType === 'users' && selectedUserKeys.length === 0) {
      setErrorMsg(
        isEn
          ? 'Please select at least one user/extension or change the report scope.'
          : 'لطفاً حداقل یک کاربر یا داخلی انتخاب کنید یا محدوده گزارش را تغییر دهید.'
      );
      return;
    }

    setErrorMsg(null);
    setGeneratingFormat(format);
    try {
      const customConfig: ImagicleCustomReportConfig = {
        reportTitle: reportTitle.trim() || undefined,
        notes: notes.trim() || undefined,
        theme,
        scopeType,
        departments: scopeType === 'departments' ? selectedDepartments : undefined,
        userKeys: scopeType === 'users' ? selectedUserKeys : undefined,
        range,
        from: range === 'custom' ? customFrom : undefined,
        to: range === 'custom' ? customTo : undefined,
        callScopeFilter,
        callStatusFilter,
        minDurationSec,
        includeZeroCallUsers,
        departmentSortBy,
        leaderboardTopN,
        leaderboardMinInbound,
        maxCallLogRows,
        sections,
      };

      const res = await exportImagicleReport({
        connectorId,
        range,
        from: range === 'custom' ? customFrom : undefined,
        to: range === 'custom' ? customTo : undefined,
        format,
        language: isEn ? 'en' : 'fa',
        snapshot: range === snapshot.range && range !== 'custom' ? snapshot : null,
        customConfig,
      });

      if (format === 'html') {
        onDownloadHtml(res.filename, res.html);
      } else {
        onPrintHtml(res.html);
      }
    } catch (err: any) {
      setErrorMsg(
        (isEn ? err?.error || err?.message : err?.errorFa || err?.message) ||
          (isEn ? 'Failed to build custom report.' : 'خطا در ساخت گزارش سفارشی.')
      );
    } finally {
      setGeneratingFormat(null);
    }
  };

  if (!isOpen || isMinimized) return null;

  const panelBg = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-950 border-slate-800 text-slate-100';
  const cardBg = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-900'
    : 'bg-slate-900/80 border-slate-800 text-slate-100';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const inputCls = `w-full px-3 py-2 rounded-xl border text-xs outline-none transition ${
    isLightMode
      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
      : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-400'
  }`;

  const sectionItems: Array<{
    key: keyof ImagicleCustomReportSections;
    labelEn: string;
    labelFa: string;
    descEn: string;
    descFa: string;
  }> = [
    {
      key: 'executiveKpis',
      labelEn: 'Executive KPI Cards',
      labelFa: 'کارت‌های شاخص کلیدی (KPI)',
      descEn: 'Total calls, answer/missed rates, talk time, peak hour & max duration',
      descFa: 'کل تماس‌ها، نرخ پاسخ‌گویی و بی‌پاسخ، زمان مکالمه، ساعت اوج و طولانی‌ترین تماس',
    },
    {
      key: 'callBreakdownChart',
      labelEn: 'Traffic Composition Chart',
      labelFa: 'نمودار تفکیک نوع ترافیک',
      descEn: 'Internal vs External Outbound/Inbound & Answered vs Missed ratios',
      descFa: 'نسبت تماس داخلی، خروجی/ورودی بیرون سازمان و پاسخ/بی‌پاسخ',
    },
    {
      key: 'hourlyPeakChart',
      labelEn: '24-Hour Distribution & Peak Chart',
      labelFa: 'نمودار توزیع ۲۴ ساعته و ساعت اوج',
      descEn: 'Vector SVG hourly bar chart highlighting busiest hour & missed volume',
      descFa: 'نمودار ستونی ساعتی با مشخص کردن ساعت اوج و حجم بی‌پاسخ‌ها',
    },
    {
      key: 'weeklyTrendChart',
      labelEn: 'Weekly Call Volume Trend',
      labelFa: 'نمودار روند هفتگی تماس‌ها',
      descEn: 'Multi-week bar chart identifying peak call weeks',
      descFa: 'نمودار مقایسه‌ای هفتگی برای شناسایی هفته‌های پرترافیک',
    },
    {
      key: 'departmentRanking',
      labelEn: 'Department Performance Ranking',
      labelFa: 'رتبه‌بندی عملکرد واحدهای سازمانی',
      descEn: 'Ranked table of units by calls, missed %, duration & top member',
      descFa: 'جدول رتبه‌بندی واحدها بر اساس تعداد تماس، نرخ بی‌پاسخ، زمان مکالمه و نفر برتر',
    },
    {
      key: 'userLeaderboards',
      labelEn: 'User Performance Leaderboards',
      labelFa: 'جدول‌های رتبه‌بندی عملکرد کاربران',
      descEn: 'Top inbound, internal, external callers & highest missed ratio',
      descFa: 'برترین کاربران در ورودی، خروجی داخلی، خروجی بیرون سازمان و نرخ بی‌پاسخ',
    },
    {
      key: 'fullUsersDirectory',
      labelEn: 'Complete Users & Extensions Directory',
      labelFa: 'فهرست کامل کاربران و داخلی‌ها',
      descEn: 'All scoped users with extension, department & full stats',
      descFa: 'فهرست کامل اعضای محدوده شامل داخلی، واحد و آمار کامل (حتی بدون تماس‌ها)',
    },
    {
      key: 'topExternalOrContacts',
      labelEn: 'Top External Numbers / User Contacts',
      labelFa: 'شماره‌های پرتکرار بیرون / مخاطبین کاربر',
      descEn: 'Most frequent external numbers or top contacts for selected users',
      descFa: 'پرتکرارترین شماره‌های برون‌سازمانی یا مخاطبین اصلی کاربران انتخابی',
    },
    {
      key: 'detailedCallLogs',
      labelEn: 'Detailed Call Records (CDR Table)',
      labelFa: 'جدول ریز مکالمات (CDR)',
      descEn: 'Timestamped call log filtered by scope, direction, status & min duration',
      descFa: 'جدول کامل ریز مکالمات فیلترشده همراه با نوع تماس، وضعیت و مدت مکالمه',
    },
  ];

  const modalContent = (
    <div
      className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center ${
        isMaximized ? 'p-0' : 'p-3 sm:p-5'
      } ${isLightMode ? 'bg-slate-900/45' : 'bg-black/70'} backdrop-blur-sm`}
      dir={isEn ? 'ltr' : 'rtl'}
    >
      <div
        className={`flex flex-col border shadow-2xl overflow-hidden ${panelBg} ${
          isMaximized ? 'w-full h-full rounded-none' : 'w-full max-w-6xl max-h-full rounded-2xl'
        }`}
      >
        {/* Header with mandatory 3 controls (Minimize, Fullscreen, Close) */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800 bg-slate-900/90'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-500 shrink-0">
              <FileCode2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                {isEn
                  ? 'Imagicle Engineering HTML Report Builder'
                  : 'گزارش‌ساز مهندسی و سفارشی HTML ایمجیکل'}
              </h2>
              <p className={`text-[11px] truncate ${mutedCls}`}>
                {isEn
                  ? 'Choose exact time range, departments or users, traffic filters, charts, and report sections.'
                  : 'بازه زمانی، واحدها یا کاربران، فیلتر نوع تماس، نمودارها و بخش‌های دقیق گزارش را انتخاب کنید.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleMinimize}
              title={isEn ? 'Minimize to dock' : 'کوچک کردن در نوار پایین'}
              className={`p-2 rounded-lg transition cursor-pointer ${
                isLightMode
                  ? 'text-slate-600 hover:bg-slate-200'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsMaximized((p) => !p)}
              title={
                isMaximized
                  ? isEn
                    ? 'Exit Fullscreen'
                    : 'خروج از تمام‌صفحه'
                  : isEn
                  ? 'Fullscreen'
                  : 'تمام‌صفحه'
              }
              className={`p-2 rounded-lg transition cursor-pointer ${
                isLightMode
                  ? 'text-slate-600 hover:bg-slate-200'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title={isEn ? 'Close' : 'بستن'}
              className={`p-2 rounded-lg transition cursor-pointer ${
                isLightMode
                  ? 'text-slate-600 hover:bg-rose-100 hover:text-rose-600'
                  : 'text-slate-300 hover:bg-rose-500/20 hover:text-rose-400'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Quick Presets */}
          <div className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${cardBg}`}>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Sparkles className="w-4 h-4 text-sky-500 shrink-0" />
              <span>{isEn ? 'Engineering Presets:' : 'الگوهای آماده گزارش:'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'executive' as const, en: 'Executive Summary', fa: 'خلاصه مدیریتی' },
                { id: 'department_audit' as const, en: 'Department Audit', fa: 'ممیزی واحد سازمانی' },
                { id: 'missed_sla' as const, en: 'Missed / SLA Focus', fa: 'تمرکز بر بی‌پاسخ‌ها' },
                { id: 'full_technical' as const, en: 'Full Technical CDR', fa: 'گزارش فنی کامل' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 hover:border-sky-500 text-slate-700'
                      : 'bg-slate-950 border-slate-700 hover:border-sky-400 text-slate-200'
                  }`}
                >
                  {isEn ? p.en : p.fa}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Column: Scope, Time, Filters, Metadata */}
            <div className="lg:col-span-7 space-y-4">
              {/* 1. Target Scope */}
              <div className={`p-4 rounded-xl border space-y-3 ${cardBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Building2 className="w-4 h-4 text-sky-500" />
                    <span>{isEn ? '1. Target Scope (Org / Departments / Users)' : '۱. محدوده گزارش (کل سازمان، واحدها یا افراد)'}</span>
                    <FieldInfoTooltip
                      isEn={isEn}
                      isLightMode={isLightMode}
                      title={isEn ? 'Report Target Scope' : 'محدوده هدف گزارش'}
                      infoWhatEn="Determines whether the HTML report covers the entire organization, specific department(s), or selected user(s)/extensions."
                      infoWhatFa="مشخص می‌کند گزارش خروجی کل سازمان را پوشش دهد یا صرفاً واحدهای سازمانی و افراد منتخب را تحلیل کند."
                      infoWhyEn="Allows producing clean management briefings per department or individual 360° call reviews without extraneous data."
                      infoWhyFa="امکان تهیه گزارش اختصاصی برای مدیر هر واحد یا بررسی دقیق عملکرد یک یا چند کارشناس بدون داده‌های اضافی را فراهم می‌کند."
                      infoExampleEn="Select Departments -> Sales & Support, or Users -> Ext 1042"
                      infoExampleFa="انتخاب واحدها ← پشتیبانی و فروش، یا انتخاب کاربر ← داخلی ۱۰۴۲"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'organization' as const, en: 'Whole Organization', fa: 'کل سازمان', icon: Layers },
                    { id: 'departments' as const, en: 'Specific Departments', fa: 'واحدهای خاص', icon: Building2 },
                    { id: 'users' as const, en: 'Specific Users', fa: 'افراد / داخلی‌ها', icon: Users },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = scopeType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setScopeType(opt.id)}
                        className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-sky-500/15 border-sky-500 text-sky-500'
                            : isLightMode
                            ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{isEn ? opt.en : opt.fa}</span>
                      </button>
                    );
                  })}
                </div>

                {scopeType === 'departments' && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${mutedCls}`} />
                        <input
                          type="text"
                          value={deptSearch}
                          onChange={(e) => setDeptSearch(e.target.value)}
                          placeholder={isEn ? 'Search departments...' : 'جستجوی نام واحد...'}
                          className={`${inputCls} ${isEn ? 'pl-8' : 'pr-8'}`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedDepartments([...allDepartments])}
                        className="px-2.5 py-2 rounded-lg text-[11px] font-semibold bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 cursor-pointer whitespace-nowrap"
                      >
                        {isEn ? 'All' : 'همه'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDepartments([])}
                        className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                          isLightMode ? 'border-slate-300 text-slate-600' : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        {isEn ? 'Clear' : 'پاک‌کردن'}
                      </button>
                    </div>
                    <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pe-1">
                      {filteredDepartments.map((dept) => {
                        const checked = selectedDepartments.includes(dept);
                        return (
                          <button
                            key={dept}
                            type="button"
                            onClick={() => toggleDepartment(dept)}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs text-start transition cursor-pointer ${
                              checked
                                ? 'bg-sky-500/15 border-sky-500/60 text-sky-500 font-semibold'
                                : isLightMode
                                ? 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                                : 'bg-slate-950 border-slate-800 hover:bg-slate-800/70 text-slate-300'
                            }`}
                          >
                            <span className="truncate">{dept}</span>
                            {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {scopeType === 'users' && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${mutedCls}`} />
                        <input
                          type="text"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder={isEn ? 'Search user name, extension, or department...' : 'جستجوی نام کاربر، داخلی یا واحد...'}
                          className={`${inputCls} ${isEn ? 'pl-8' : 'pr-8'}`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedUserKeys([])}
                        className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                          isLightMode ? 'border-slate-300 text-slate-600' : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        {isEn ? `Clear (${selectedUserKeys.length})` : `پاک‌کردن (${selectedUserKeys.length})`}
                      </button>
                    </div>
                    <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pe-1">
                      {filteredUsers.map((u) => {
                        const checked = selectedUserKeys.includes(u.key);
                        return (
                          <button
                            key={u.key}
                            type="button"
                            onClick={() => toggleUserKey(u.key)}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs text-start transition cursor-pointer ${
                              checked
                                ? 'bg-sky-500/15 border-sky-500/60 text-sky-500 font-semibold'
                                : isLightMode
                                ? 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                                : 'bg-slate-950 border-slate-800 hover:bg-slate-800/70 text-slate-300'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate">{u.displayName}</div>
                              <div className={`text-[10px] truncate ${mutedCls}`}>
                                <span className="font-mono">{u.primaryExtension || '—'}</span>
                                {u.department ? ` · ${u.department}` : ''}
                              </div>
                            </div>
                            {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Date & Time Window */}
              <div className={`p-4 rounded-xl border space-y-3 ${cardBg}`}>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Calendar className="w-4 h-4 text-sky-500" />
                  <span>{isEn ? '2. Date & Time Window' : '۲. بازه زمانی گزارش'}</span>
                  <FieldInfoTooltip
                    isEn={isEn}
                    isLightMode={isLightMode}
                    title={isEn ? 'Authoritative Date Window' : 'بازه زمانی گزارش'}
                    infoWhatEn="Select a preset window or custom calendar dates independently of what is currently open on screen."
                    infoWhatFa="می‌توانید بازه دلخواه گزارش را مستقل از بازه فعلی صفحه انتخاب کنید تا داده‌های واقعی همان بازه از سرور واکشی شود."
                    infoWhyEn="Lets you export Yesterday, Last 7 Days, Last 30 Days, or exact start/end dates on demand."
                    infoWhyFa="نیازی به تغییر فیلتر اصلی صفحه نیست و می‌توانید مستقیماً گزارش دیروز، ماه گذشته یا یک بازه دقیق تاریخی بگیرید."
                    infoExampleEn="Custom Range: 2026-11-01 to 2026-11-30"
                    infoExampleFa="بازه دلخواه: از ابتدای ماه تا امروز"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'Window Preset' : 'بازه زمانی'}
                    </label>
                    <select
                      value={range}
                      onChange={(e) => setRange(e.target.value as ImagicleTimeRange)}
                      className={inputCls}
                    >
                      <option value="today">{isEn ? 'Today' : 'امروز'}</option>
                      <option value="yesterday">{isEn ? 'Yesterday' : 'دیروز'}</option>
                      <option value="7d">{isEn ? 'Last 7 Days' : '۷ روز گذشته'}</option>
                      <option value="30d">{isEn ? 'Last 30 Days' : '۳۰ روز گذشته'}</option>
                      <option value="90d">{isEn ? 'Last 90 Days' : '۹۰ روز گذشته'}</option>
                      <option value="180d">{isEn ? 'Last 180 Days' : '۱۸۰ روز گذشته'}</option>
                      <option value="custom">{isEn ? 'Custom Date Range' : 'بازه تاریخ دلخواه'}</option>
                    </select>
                  </div>
                  {range === 'custom' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                          {isEn ? 'From Date' : 'از تاریخ'}
                        </label>
                        <input
                          type="date"
                          value={customFrom}
                          onChange={(e) => setCustomFrom(e.target.value)}
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                          {isEn ? 'To Date' : 'تا تاریخ'}
                        </label>
                        <input
                          type="date"
                          value={customTo}
                          onChange={(e) => setCustomTo(e.target.value)}
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Call Traffic Filters & Engineering Thresholds */}
              <div className={`p-4 rounded-xl border space-y-3 ${cardBg}`}>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Filter className="w-4 h-4 text-sky-500" />
                  <span>{isEn ? '3. Traffic Filters & Thresholds' : '۳. فیلتر نوع تماس و آستانه‌های مهندسی'}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'Call Direction / Scope' : 'جهت / نوع تماس'}
                    </label>
                    <select
                      value={callScopeFilter}
                      onChange={(e) => setCallScopeFilter(e.target.value as any)}
                      className={inputCls}
                    >
                      <option value="all">{isEn ? 'All Calls' : 'همه تماس‌ها'}</option>
                      <option value="internal">{isEn ? 'Internal Only' : 'فقط داخلی سازمان'}</option>
                      <option value="external">{isEn ? 'All External' : 'همه برون‌سازمانی'}</option>
                      <option value="external_outbound">{isEn ? 'External Outbound' : 'خروجی بیرون سازمان'}</option>
                      <option value="external_inbound">{isEn ? 'External Inbound' : 'ورودی از بیرون'}</option>
                    </select>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'Call Status' : 'وضعیت پاسخ‌گویی'}
                    </label>
                    <select
                      value={callStatusFilter}
                      onChange={(e) => setCallStatusFilter(e.target.value as any)}
                      className={inputCls}
                    >
                      <option value="all">{isEn ? 'All (Answered + Missed)' : 'همه (پاسخ و بی‌پاسخ)'}</option>
                      <option value="answered">{isEn ? 'Answered Only' : 'فقط پاسخ‌داده‌شده'}</option>
                      <option value="missed">{isEn ? 'Missed Only' : 'فقط بی‌پاسخ'}</option>
                    </select>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'Min Duration (sec)' : 'حداقل مدت مکالمه (ثانیه)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={36000}
                      value={minDurationSec}
                      onChange={(e) => setMinDurationSec(Math.max(0, Number(e.target.value) || 0))}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'Department Ranking Sort' : 'مرتب‌سازی واحدها'}
                    </label>
                    <select
                      value={departmentSortBy}
                      onChange={(e) => setDepartmentSortBy(e.target.value as any)}
                      className={inputCls}
                    >
                      <option value="totalCalls">{isEn ? 'Total Calls' : 'تعداد کل تماس'}</option>
                      <option value="missedRatePct">{isEn ? 'Missed Rate %' : 'نرخ بی‌پاسخ ٪'}</option>
                      <option value="totalDurationSec">{isEn ? 'Total Talk Time' : 'مجموع زمان مکالمه'}</option>
                      <option value="externalOutboundCalls">{isEn ? 'External Outbound' : 'خروجی بیرون سازمان'}</option>
                    </select>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'Leaderboard Top N' : 'تعداد نفرات برتر جدول'}
                    </label>
                    <select
                      value={leaderboardTopN}
                      onChange={(e) => setLeaderboardTopN(Number(e.target.value))}
                      className={inputCls}
                    >
                      {[5, 10, 15, 25, 50].map((n) => (
                        <option key={n} value={n}>
                          {isEn ? `Top ${n}` : `${n} نفر برتر`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'Max Call Log Rows' : 'سقف سطر ریز مکالمات'}
                    </label>
                    <select
                      value={maxCallLogRows}
                      onChange={(e) => setMaxCallLogRows(Number(e.target.value))}
                      className={inputCls}
                    >
                      {[50, 100, 200, 500, 1000].map((n) => (
                        <option key={n} value={n}>
                          {isEn ? `${n} rows` : `${n} رکورد`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeZeroCallUsers}
                      onChange={(e) => setIncludeZeroCallUsers(e.target.checked)}
                      className="rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
                    />
                    <span>
                      {isEn
                        ? 'Include department members with 0 calls in Directory'
                        : 'نمایش اعضای بدون تماس در فهرست کاربران'}
                    </span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] ${mutedCls}`}>
                      {isEn ? 'Min Inbound (Missed Table):' : 'حداقل ورودی (جدول بی‌پاسخ):'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={leaderboardMinInbound}
                      onChange={(e) => setLeaderboardMinInbound(Math.max(1, Number(e.target.value) || 1))}
                      className={`w-16 px-2 py-1 rounded-lg border text-xs font-mono ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-slate-100'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* 4. Report Title, Notes & Styling */}
              <div className={`p-4 rounded-xl border space-y-3 ${cardBg}`}>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <SlidersHorizontal className="w-4 h-4 text-sky-500" />
                  <span>{isEn ? '4. Report Title, Notes & HTML Theme' : '۴. عنوان، توضیحات و قالب ظاهری گزارش'}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'Custom Report Title (Optional)' : 'عنوان سفارشی گزارش (اختیاری)'}
                    </label>
                    <input
                      type="text"
                      value={reportTitle}
                      onChange={(e) => setReportTitle(e.target.value)}
                      placeholder={
                        isEn
                          ? 'e.g., Monthly Sales & Support VoIP SLA Report'
                          : 'مثلاً: گزارش ماهانه عملکرد تماس واحد پشتیبانی و فروش'
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                      {isEn ? 'HTML Template Theme' : 'تم فایل HTML'}
                    </label>
                    <select
                      value={theme}
                      onChange={(e) => setTheme(e.target.value as any)}
                      className={inputCls}
                    >
                      <option value="executive_light">{isEn ? 'Executive Light (Print-Ready)' : 'روشن اداری (مناسب چاپ)'}</option>
                      <option value="dark_noc">{isEn ? 'NOC Dark (Presentation)' : 'تیره NOC (مناسب ارائه)'}</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>
                    {isEn ? 'Engineering Notes / Summary Remarks (Optional)' : 'یادداشت یا توضیح مهندسی بالای گزارش (اختیاری)'}
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Optional context, incident notes, or management commentary printed at top of the report...'
                        : 'توضیحات تکمیلی، نکات فنی یا جمع‌بندی مدیریتی که در ابتدای گزارش درج می‌شود...'
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Report Sections Selector */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className={`p-4 rounded-xl border space-y-3 flex-1 ${cardBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <BarChart3 className="w-4 h-4 text-sky-500" />
                    <span>
                      {isEn
                        ? `5. Report Sections (${activeSectionsCount}/${sectionItems.length})`
                        : `۵. بخش‌های قابل درج در گزارش (${activeSectionsCount} از ${sectionItems.length})`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSections({ ...DEFAULT_SECTIONS })}
                      className="px-2 py-1 rounded bg-sky-500/15 text-sky-500 font-semibold hover:bg-sky-500/25 cursor-pointer"
                    >
                      {isEn ? 'All' : 'همه'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSections({
                          executiveKpis: true,
                          weeklyTrendChart: false,
                          hourlyPeakChart: false,
                          callBreakdownChart: false,
                          departmentRanking: false,
                          userLeaderboards: false,
                          fullUsersDirectory: false,
                          topExternalOrContacts: false,
                          detailedCallLogs: false,
                        })
                      }
                      className={`px-2 py-1 rounded border font-semibold cursor-pointer ${
                        isLightMode ? 'border-slate-300 text-slate-600' : 'border-slate-700 text-slate-300'
                      }`}
                    >
                      {isEn ? 'Minimal' : 'حداقل'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {sectionItems.map((item) => {
                    const checked = sections[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition cursor-pointer ${
                          checked
                            ? isLightMode
                              ? 'bg-sky-50/70 border-sky-300'
                              : 'bg-sky-500/10 border-sky-500/40'
                            : isLightMode
                            ? 'bg-white border-slate-200 hover:bg-slate-100/70'
                            : 'bg-slate-950/70 border-slate-800 hover:bg-slate-800/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSection(item.key)}
                          className="mt-0.5 rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">
                            {isEn ? item.labelEn : item.labelFa}
                          </div>
                          <div className={`text-[11px] leading-snug ${mutedCls}`}>
                            {isEn ? item.descEn : item.descFa}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-500 text-xs font-medium">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800 bg-slate-900/90'
          }`}
        >
          <div className={`text-xs flex flex-wrap items-center gap-2 ${mutedCls}`}>
            <span>
              {isEn ? 'Scope:' : 'محدوده:'}{' '}
              <strong className={isLightMode ? 'text-slate-900' : 'text-slate-100'}>
                {scopeType === 'organization'
                  ? isEn
                    ? 'Entire Organization'
                    : 'کل سازمان'
                  : scopeType === 'departments'
                  ? isEn
                    ? `${selectedDepartments.length} Department(s)`
                    : `${selectedDepartments.length} واحد`
                  : isEn
                  ? `${selectedUserKeys.length} User(s)`
                  : `${selectedUserKeys.length} کاربر`}
              </strong>
            </span>
            <span>·</span>
            <span>
              {isEn ? `${activeSectionsCount} sections selected` : `${activeSectionsCount} بخش انتخاب‌شده`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {isEn ? 'Cancel' : 'انصراف'}
            </button>
            <button
              type="button"
              onClick={() => void handleGenerate('pdf')}
              disabled={Boolean(generatingFormat)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                  : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/25'
              }`}
            >
              {generatingFormat === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              <span>{isEn ? 'Print / PDF' : 'چاپ / PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleGenerate('html')}
              disabled={Boolean(generatingFormat)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {generatingFormat === 'html' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{isEn ? 'Download Custom HTML' : 'دانلود گزارش HTML مهندسی'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default ImagicleCustomReportModal;
