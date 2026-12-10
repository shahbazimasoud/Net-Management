import React, { useEffect, useMemo, useState } from 'react';
import {
  PhoneCall,
  Building2,
  Users,
  Calendar,
  Filter,
  Check,
  Search,
  FileCode2,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Layers,
  Plus,
  X,
} from 'lucide-react';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import type { AuditEmailImagicleConfig, AuditEmailImagicleSections } from '../../types';
import {
  fetchImagicleConnectors,
  fetchImagicleOverview,
  type ImagicleConnectorOption,
  type ImagicleDepartmentSummary,
  type ImagicleTimeRange,
  type ImagicleUserSummary,
} from '../../services/api';

export const DEFAULT_IMAGICLE_EMAIL_CONFIG: AuditEmailImagicleConfig = {
  connectorId: '',
  connectorName: '',
  range: 'yesterday',
  from: '',
  to: '',
  scopeType: 'organization',
  departments: [],
  userKeys: [],
  callScopeFilter: 'all',
  callStatusFilter: 'all',
  minDurationSec: 0,
  includeZeroCallUsers: true,
  departmentSortBy: 'totalCalls',
  leaderboardTopN: 10,
  leaderboardMinInbound: 0,
  maxCallLogRows: 200,
  theme: 'executive_light',
  notes: '',
  attachHtml: true,
  sections: {
    executiveKpis: true,
    weeklyTrendChart: true,
    hourlyPeakChart: true,
    callBreakdownChart: true,
    departmentRanking: true,
    userLeaderboards: true,
    fullUsersDirectory: true,
    topExternalOrContacts: true,
    detailedCallLogs: true,
  },
};

interface AuditImagicleReportSectionProps {
  value: AuditEmailImagicleConfig;
  onChange: (next: AuditEmailImagicleConfig) => void;
  isEn: boolean;
  isLightMode: boolean;
}

const SECTION_ITEMS: {
  key: keyof AuditEmailImagicleSections;
  labelEn: string;
  labelFa: string;
  descEn: string;
  descFa: string;
}[] = [
  {
    key: 'executiveKpis',
    labelEn: 'Executive KPI Cards',
    labelFa: 'کارت‌های شاخص مدیریتی (KPI)',
    descEn: 'Total calls, answer/miss rate, talk time, peak hour',
    descFa: 'کل تماس‌ها، نرخ پاسخ و بی‌پاسخ، مجموع مکالمه و ساعت اوج',
  },
  {
    key: 'callBreakdownChart',
    labelEn: 'Traffic Composition Chart',
    labelFa: 'نمودار تفکیک نوع ترافیک',
    descEn: 'Internal vs external outbound & inbound ratio',
    descFa: 'نسبت تماس‌های داخلی، خروجی و ورودی بیرونی',
  },
  {
    key: 'hourlyPeakChart',
    labelEn: '24-Hour Peak Chart',
    labelFa: 'نمودار ساعتی و ساعت اوج',
    descEn: 'Call volume distribution across 00:00–23:00',
    descFa: 'پراکندگی حجم تماس‌ها در ۲۴ ساعت شبانه‌روز',
  },
  {
    key: 'weeklyTrendChart',
    labelEn: 'Weekly Trend Chart',
    labelFa: 'نمودار روند هفتگی',
    descEn: 'Multi-week call volume & missed comparison',
    descFa: 'مقایسه روند تماس کل و بی‌پاسخ در هفته‌های اخیر',
  },
  {
    key: 'departmentRanking',
    labelEn: 'Department Ranking Table',
    labelFa: 'جدول رتبه‌بندی واحدهای سازمانی',
    descEn: 'Per-department call volume, missed rate & talk time',
    descFa: 'آمار تماس، نرخ بی‌پاسخ و مدت مکالمه هر دپارتمان',
  },
  {
    key: 'userLeaderboards',
    labelEn: 'User Performance Leaderboards',
    labelFa: 'رتبه‌بندی عملکرد کاربران',
    descEn: 'Top active callers, top inbound & highest missed',
    descFa: 'پرتماس‌ترین کاربران، بیشترین ورودی و بیشترین بی‌پاسخ',
  },
  {
    key: 'fullUsersDirectory',
    labelEn: 'Full Users & Extensions Directory',
    labelFa: 'فهرست کامل کاربران و داخلی‌ها',
    descEn: 'Complete roster including zero-call members if enabled',
    descFa: 'فهرست کامل اعضا به همراه داخلی و آمار تفکیکی',
  },
  {
    key: 'topExternalOrContacts',
    labelEn: 'Top External Numbers / Contacts',
    labelFa: 'شماره‌های بیرونی و مخاطبین پرتکرار',
    descEn: 'Most dialed external parties and frequent contacts',
    descFa: 'پرتکرارترین شماره‌های بیرونی و مخاطبین تماس',
  },
  {
    key: 'detailedCallLogs',
    labelEn: 'Detailed Call Records (CDR)',
    labelFa: 'جدول ریز مکالمات (CDR)',
    descEn: 'Filtered individual call log entries with timestamps',
    descFa: 'فهرست تفصیلی تماس‌ها با زمان، مبدا، مقصد و وضعیت',
  },
];

export const AuditImagicleReportSection: React.FC<AuditImagicleReportSectionProps> = ({
  value,
  onChange,
  isEn,
  isLightMode,
}) => {
  const cfg = useMemo<AuditEmailImagicleConfig>(
    () => ({
      ...DEFAULT_IMAGICLE_EMAIL_CONFIG,
      ...value,
      sections: {
        ...DEFAULT_IMAGICLE_EMAIL_CONFIG.sections,
        ...(value?.sections || {}),
      },
    }),
    [value]
  );

  const [connectors, setConnectors] = useState<ImagicleConnectorOption[]>([]);
  const [isLoadingConnectors, setIsLoadingConnectors] = useState(false);
  const [connectorsError, setConnectorsError] = useState<string | null>(null);

  const [departments, setDepartments] = useState<ImagicleDepartmentSummary[]>([]);
  const [users, setUsers] = useState<ImagicleUserSummary[]>([]);
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(false);
  const [directoryWarning, setDirectoryWarning] = useState<string | null>(null);

  const [deptSearch, setDeptSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [manualDeptInput, setManualDeptInput] = useState('');
  const [manualUserInput, setManualUserInput] = useState('');

  // Load Imagicle connectors
  useEffect(() => {
    let cancelled = false;
    setIsLoadingConnectors(true);
    setConnectorsError(null);
    fetchImagicleConnectors()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.connectors) ? res.connectors : [];
        setConnectors(list);
        if (!cfg.connectorId && list.length > 0) {
          const primary = list.find((c) => c.lastTestStatus === 'ok') || list[0];
          onChange({
            ...cfg,
            connectorId: primary.id,
            connectorName: primary.name,
          });
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setConnectorsError(
          err?.message ||
            (isEn
              ? 'Could not load Imagicle connectors.'
              : 'دریافت فهرست اتصال‌دهنده‌های Imagicle با خطا مواجه شد.')
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingConnectors(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load departments and users directory when connector changes and scope needs picker
  const loadDirectory = async (connectorId: string) => {
    if (!connectorId) return;
    setIsLoadingDirectory(true);
    setDirectoryWarning(null);
    try {
      const res = await fetchImagicleOverview({
        connectorId,
        range: '30d',
      });
      const snap = res?.data;
      setDepartments(Array.isArray(snap?.departmentStats) ? snap.departmentStats : []);
      setUsers(Array.isArray(snap?.users) ? snap.users : []);
    } catch (err: any) {
      setDepartments([]);
      setUsers([]);
      setDirectoryWarning(
        isEn
          ? 'Live Imagicle directory could not be loaded right now. You can still type department names or user extensions manually below.'
          : 'فهرست زنده دپارتمان‌ها و کاربران در حال حاضر از Imagicle دریافت نشد. می‌توانید نام واحد یا شماره داخلی را به صورت دستی وارد کنید.'
      );
    } finally {
      setIsLoadingDirectory(false);
    }
  };

  useEffect(() => {
    if (cfg.connectorId && (cfg.scopeType === 'departments' || cfg.scopeType === 'users')) {
      if (departments.length === 0 && users.length === 0 && !isLoadingDirectory) {
        loadDirectory(cfg.connectorId);
      }
    }
  }, [cfg.connectorId, cfg.scopeType]);

  const updateCfg = (patch: Partial<AuditEmailImagicleConfig>) => {
    onChange({ ...cfg, ...patch });
  };

  const toggleSection = (key: keyof AuditEmailImagicleSections) => {
    updateCfg({
      sections: {
        ...cfg.sections,
        [key]: !cfg.sections[key],
      },
    });
  };

  const applyPreset = (preset: 'executive' | 'full' | 'departments' | 'cdr') => {
    if (preset === 'executive') {
      updateCfg({
        sections: {
          executiveKpis: true,
          callBreakdownChart: true,
          hourlyPeakChart: true,
          weeklyTrendChart: false,
          departmentRanking: true,
          userLeaderboards: true,
          fullUsersDirectory: false,
          topExternalOrContacts: false,
          detailedCallLogs: false,
        },
      });
    } else if (preset === 'full') {
      updateCfg({
        sections: {
          executiveKpis: true,
          callBreakdownChart: true,
          hourlyPeakChart: true,
          weeklyTrendChart: true,
          departmentRanking: true,
          userLeaderboards: true,
          fullUsersDirectory: true,
          topExternalOrContacts: true,
          detailedCallLogs: true,
        },
      });
    } else if (preset === 'departments') {
      updateCfg({
        sections: {
          executiveKpis: true,
          callBreakdownChart: true,
          hourlyPeakChart: true,
          weeklyTrendChart: true,
          departmentRanking: true,
          userLeaderboards: true,
          fullUsersDirectory: true,
          topExternalOrContacts: false,
          detailedCallLogs: false,
        },
      });
    } else if (preset === 'cdr') {
      updateCfg({
        sections: {
          executiveKpis: true,
          callBreakdownChart: false,
          hourlyPeakChart: false,
          weeklyTrendChart: false,
          departmentRanking: false,
          userLeaderboards: false,
          fullUsersDirectory: false,
          topExternalOrContacts: true,
          detailedCallLogs: true,
        },
      });
    }
  };

  const toggleDepartment = (deptName: string) => {
    const current = cfg.departments || [];
    const exists = current.includes(deptName);
    updateCfg({
      departments: exists ? current.filter((d) => d !== deptName) : [...current, deptName],
    });
  };

  const addManualDepartment = () => {
    const trimmed = manualDeptInput.trim();
    if (!trimmed) return;
    const current = cfg.departments || [];
    if (!current.includes(trimmed)) {
      updateCfg({ departments: [...current, trimmed] });
    }
    setManualDeptInput('');
  };

  const toggleUserKey = (userKey: string) => {
    const current = cfg.userKeys || [];
    const exists = current.includes(userKey);
    updateCfg({
      userKeys: exists ? current.filter((k) => k !== userKey) : [...current, userKey],
    });
  };

  const addManualUser = () => {
    const trimmed = manualUserInput.trim();
    if (!trimmed) return;
    const current = cfg.userKeys || [];
    if (!current.includes(trimmed)) {
      updateCfg({ userKeys: [...current, trimmed] });
    }
    setManualUserInput('');
  };

  const filteredDepartments = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter((d) => (d.department || '').toLowerCase().includes(q));
  }, [departments, deptSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.primaryExtension || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const inputClass = `w-full px-3 py-2 rounded-lg text-sm border focus:outline-none focus:ring-2 focus:ring-sky-500 ${
    isLightMode
      ? 'bg-slate-50 border-slate-300 text-slate-800'
      : 'bg-slate-950 border-slate-800 text-slate-100'
  }`;

  const cardClass = `p-4 rounded-xl border ${
    isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'
  }`;

  return (
    <div className="space-y-5">
      {/* 1. Connector & Time Window */}
      <div className={cardClass}>
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800/30">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">
                {isEn
                  ? '1. Imagicle Source Server & Reporting Time Window'
                  : '۱. سرور متصل Imagicle و بازه زمانی گزارش تماس‌ها'}
              </h3>
              <p className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn
                  ? 'Select the live Imagicle connector and the call period evaluated on every scheduled run'
                  : 'اتصال‌دهنده Imagicle و بازه زمانی تماس‌هایی که در هر اجرای زمان‌بندی‌شده محاسبه می‌شود را مشخص کنید'}
              </p>
            </div>
          </div>

          <FieldInfoTooltip
            title={isEn ? 'Imagicle Call Window' : 'بازه زمانی گزارش تماس‌ها'}
            whatIsIt={
              isEn
                ? 'Determines which call date window (Today, Yesterday, Last 7/30 Days, or Custom) is queried from Imagicle on each automated run.'
                : 'مشخص می‌کند در هر زمان اجرای خودکار، آمار تماس‌های چه بازه‌ای (امروز، دیروز، ۷ روزه، ۳۰ روزه یا سفارشی) از ایمجیکل استخراج شود.'
            }
            whyNeeded={
              isEn
                ? 'Choosing "Yesterday" for a daily morning email ensures a complete 24-hour picture of the previous workday.'
                : 'انتخاب گزینه «دیروز» برای ارسال روزانه صبحگاهی باعث می‌شود آمار کامل و دقیق کل روز کاری قبل ارسال شود.'
            }
            example={
              isEn
                ? 'Daily at 08:00 AM → Window: Yesterday'
                : 'ارسال روزانه ساعت ۰۸:۰۰ صبح ← بازه: دیروز'
            }
            isEn={isEn}
            isLightMode={isLightMode}
          />
        </div>

        {connectorsError && (
          <div className="mb-4 p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{connectorsError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Connector Selector */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              {isEn ? 'Imagicle VoIP Connector' : 'سرور / اتصال‌دهنده Imagicle'}
            </label>
            <div className="flex items-center gap-2">
              <select
                value={cfg.connectorId || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const found = connectors.find((c) => c.id === nextId);
                  setDepartments([]);
                  setUsers([]);
                  updateCfg({
                    connectorId: nextId,
                    connectorName: found?.name || '',
                  });
                }}
                disabled={isLoadingConnectors}
                className={inputClass}
              >
                <option value="">
                  {isEn
                    ? 'Auto (Primary Active Imagicle Connector)'
                    : 'خودکار (اتصال‌دهنده فعال اصلی Imagicle)'}
                </option>
                {connectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{' '}
                    {c.lastTestStatus === 'error'
                      ? isEn
                        ? '(Connection Issue)'
                        : '(خطای اتصال)'
                      : ''}
                  </option>
                ))}
              </select>
              {cfg.connectorId && (
                <button
                  type="button"
                  onClick={() => loadDirectory(cfg.connectorId!)}
                  disabled={isLoadingDirectory}
                  title={isEn ? 'Refresh departments & users list' : 'بروزرسانی فهرست واحدها و کاربران'}
                  className={`p-2 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                    isLightMode
                      ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingDirectory ? 'animate-spin text-sky-400' : ''}`} />
                </button>
              )}
            </div>
          </div>

          {/* Time Range */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              {isEn ? 'Call Analytics Time Window' : 'بازه زمانی آمار تماس‌ها'}
            </label>
            <select
              value={cfg.range}
              onChange={(e) => updateCfg({ range: e.target.value as ImagicleTimeRange })}
              className={inputClass}
            >
              <option value="today">{isEn ? 'Today (So far)' : 'امروز (تا لحظه ارسال)'}</option>
              <option value="yesterday">{isEn ? 'Yesterday (Recommended for Daily)' : 'دیروز (پیشنهادی برای ارسال روزانه)'}</option>
              <option value="7d">{isEn ? 'Last 7 Days (Recommended for Weekly)' : '۷ روز گذشته (پیشنهادی برای ارسال هفتگی)'}</option>
              <option value="30d">{isEn ? 'Last 30 Days (Recommended for Monthly)' : '۳۰ روز گذشته (پیشنهادی برای ارسال ماهانه)'}</option>
              <option value="90d">{isEn ? 'Last 90 Days (Quarterly)' : '۹۰ روز گذشته (فصلی)'}</option>
              <option value="180d">{isEn ? 'Last 180 Days (6 Months)' : '۱۸۰ روز گذشته (شش‌ماهه)'}</option>
              <option value="custom">{isEn ? 'Custom Fixed Date Range' : 'بازه تاریخ ثابت سفارشی'}</option>
            </select>
          </div>
        </div>

        {/* Custom From / To Dates */}
        {cfg.range === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-4 border-t border-slate-800/30">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {isEn ? 'From Date (YYYY-MM-DD)' : 'از تاریخ (میلادی)'}
              </label>
              <input
                type="date"
                value={cfg.from || ''}
                onChange={(e) => updateCfg({ from: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {isEn ? 'To Date (YYYY-MM-DD)' : 'تا تاریخ (میلادی)'}
              </label>
              <input
                type="date"
                value={cfg.to || ''}
                onChange={(e) => updateCfg({ to: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        )}
      </div>

      {/* 2. Target Scope (Org / Departments / Users) */}
      <div className={cardClass}>
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800/30">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-cyan-400" />
            <h3 className="font-bold text-sm">
              {isEn ? '2. Report Target Scope (Organization, Units or Users)' : '۲. دامنه هدف گزارش (کل سازمان، واحدها یا کاربران)'}
            </h3>
          </div>
          <FieldInfoTooltip
            title={isEn ? 'Target Reporting Scope' : 'دامنه هدف گزارش'}
            whatIsIt={
              isEn
                ? 'Choose whether the email covers the entire organization, specific departments, or selected individual extensions.'
                : 'تعیین می‌کند ایمیل شامل آمار کل سازمان باشد یا فقط روی واحدهای سازمانی خاص یا کاربران و داخلی‌های منتخب تمرکز کند.'
            }
            whyNeeded={
              isEn
                ? 'Allows scheduling separate automated reports for each department manager (e.g., Sales, Support, NOC).'
                : 'امکان ارسال گزارش‌های مجزا و اختصاصی برای مدیر هر واحد (مثلاً فروش، پشتیبانی یا فنی) را فراهم می‌سازد.'
            }
            example={isEn ? 'Scope: Departments → Support, Sales' : 'محدوده: واحدهای منتخب ← فروش، پشتیبانی'}
            isEn={isEn}
            isLightMode={isLightMode}
          />
        </div>

        {/* 3 Scope Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          {[
            {
              id: 'organization' as const,
              icon: Layers,
              titleEn: 'Whole Organization',
              titleFa: 'کل سازمان',
              descEn: 'All departments & extensions',
              descFa: 'تمامی واحدها و داخلی‌ها',
            },
            {
              id: 'departments' as const,
              icon: Building2,
              titleEn: 'Specific Departments',
              titleFa: 'واحدهای منتخب',
              descEn: `${cfg.departments?.length || 0} selected`,
              descFa: `${cfg.departments?.length || 0} واحد انتخاب‌شده`,
            },
            {
              id: 'users' as const,
              icon: Users,
              titleEn: 'Specific Users / Extensions',
              titleFa: 'کاربران / داخلی‌های منتخب',
              descEn: `${cfg.userKeys?.length || 0} selected`,
              descFa: `${cfg.userKeys?.length || 0} کاربر انتخاب‌شده`,
            },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = cfg.scopeType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateCfg({ scopeType: opt.id })}
                className={`p-3 rounded-xl border text-start transition-all cursor-pointer flex items-center gap-3 ${
                  active
                    ? isLightMode
                      ? 'bg-sky-50 border-sky-400 text-sky-900 shadow-sm'
                      : 'bg-sky-950/30 border-sky-500/50 text-white shadow-sm'
                    : isLightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? 'bg-sky-600 text-white' : isLightMode ? 'bg-slate-200 text-slate-500' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-xs truncate">{isEn ? opt.titleEn : opt.titleFa}</div>
                  <div className="text-[11px] opacity-75 truncate">{isEn ? opt.descEn : opt.descFa}</div>
                </div>
              </button>
            );
          })}
        </div>

        {directoryWarning && (cfg.scopeType === 'departments' || cfg.scopeType === 'users') && (
          <div className="mb-3 p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{directoryWarning}</span>
          </div>
        )}

        {/* Departments Picker */}
        {cfg.scopeType === 'departments' && (
          <div
            className={`p-3 rounded-xl border space-y-3 ${
              isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={deptSearch}
                  onChange={(e) => setDeptSearch(e.target.value)}
                  placeholder={isEn ? 'Search departments...' : 'جستجوی نام واحد سازمانی...'}
                  className={`w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                    isLightMode ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateCfg({ departments: departments.map((d) => d.department).filter(Boolean) })}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {isEn ? 'Select All' : 'انتخاب همه'}
                </button>
                <span className="text-slate-600">|</span>
                <button
                  type="button"
                  onClick={() => updateCfg({ departments: [] })}
                  className="text-xs font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  {isEn ? 'Clear' : 'پاک کردن'}
                </button>
              </div>
            </div>

            {isLoadingDirectory ? (
              <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                <span>{isEn ? 'Loading departments from Imagicle...' : 'در حال دریافت فهرست واحدها از Imagicle...'}</span>
              </div>
            ) : filteredDepartments.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                {filteredDepartments.map((d) => {
                  const selected = (cfg.departments || []).includes(d.department);
                  return (
                    <button
                      key={d.department}
                      type="button"
                      onClick={() => toggleDepartment(d.department)}
                      className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 cursor-pointer transition-all text-start ${
                        selected
                          ? isLightMode
                            ? 'bg-sky-50 border-sky-400 text-sky-900'
                            : 'bg-sky-950/40 border-sky-500/50 text-white'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="truncate font-semibold">{d.department}</span>
                      <span className="text-[10px] font-mono opacity-70 shrink-0">
                        {d.userCount} {isEn ? 'u' : 'نفر'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* Manual add department */}
            <div className="flex items-center gap-2 pt-2 border-t border-slate-800/30">
              <input
                type="text"
                value={manualDeptInput}
                onChange={(e) => setManualDeptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addManualDepartment();
                  }
                }}
                placeholder={isEn ? 'Add department name manually...' : 'افزودن دستی نام واحد...'}
                className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs border focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                  isLightMode ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-900 border-slate-700 text-slate-100'
                }`}
              />
              <button
                type="button"
                onClick={addManualDepartment}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Add' : 'افزودن'}</span>
              </button>
            </div>

            {(cfg.departments || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(cfg.departments || []).map((dept) => (
                  <span
                    key={dept}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30"
                  >
                    <span>{dept}</span>
                    <button type="button" onClick={() => toggleDepartment(dept)} className="hover:text-rose-400 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Users Picker */}
        {cfg.scopeType === 'users' && (
          <div
            className={`p-3 rounded-xl border space-y-3 ${
              isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder={isEn ? 'Search users by name, extension or department...' : 'جستجوی کاربر بر اساس نام، شماره داخلی یا واحد...'}
                  className={`w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                    isLightMode ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => updateCfg({ userKeys: [] })}
                className="text-xs font-semibold text-rose-400 hover:text-rose-300 cursor-pointer self-end sm:self-auto"
              >
                {isEn ? 'Clear Selected' : 'پاک کردن انتخاب‌ها'}
              </button>
            </div>

            {isLoadingDirectory ? (
              <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                <span>{isEn ? 'Loading users from Imagicle...' : 'در حال دریافت فهرست کاربران از Imagicle...'}</span>
              </div>
            ) : filteredUsers.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                {filteredUsers.slice(0, 120).map((u) => {
                  const selected = (cfg.userKeys || []).includes(u.key);
                  return (
                    <button
                      key={u.key}
                      type="button"
                      onClick={() => toggleUserKey(u.key)}
                      className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 cursor-pointer transition-all text-start ${
                        selected
                          ? isLightMode
                            ? 'bg-sky-50 border-sky-400 text-sky-900'
                            : 'bg-sky-950/40 border-sky-500/50 text-white'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{u.displayName || u.username || u.primaryExtension}</div>
                        <div className="text-[10px] opacity-70 truncate">
                          {u.primaryExtension ? `Ext ${u.primaryExtension}` : ''}{' '}
                          {u.department ? `• ${u.department}` : ''}
                        </div>
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* Manual add user/extension */}
            <div className="flex items-center gap-2 pt-2 border-t border-slate-800/30">
              <input
                type="text"
                value={manualUserInput}
                onChange={(e) => setManualUserInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addManualUser();
                  }
                }}
                placeholder={isEn ? 'Add extension or user key manually (e.g. 2010)...' : 'افزودن دستی داخلی یا نام کاربری (مثلاً 2010)...'}
                className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs border focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                  isLightMode ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-900 border-slate-700 text-slate-100'
                }`}
              />
              <button
                type="button"
                onClick={addManualUser}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Add' : 'افزودن'}</span>
              </button>
            </div>

            {(cfg.userKeys || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(cfg.userKeys || []).map((uk) => {
                  const found = users.find((u) => u.key === uk);
                  return (
                    <span
                      key={uk}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30"
                    >
                      <span>{found ? `${found.displayName} (${found.primaryExtension || uk})` : uk}</span>
                      <button type="button" onClick={() => toggleUserKey(uk)} className="hover:text-rose-400 cursor-pointer">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Traffic Filters & Ranking Parameters */}
      <div className={cardClass}>
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800/30">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-amber-400" />
            <h3 className="font-bold text-sm">
              {isEn ? '3. Call Filters & Ranking Thresholds' : '۳. فیلترهای تماس و آستانه‌های رتبه‌بندی'}
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'Call Traffic Direction' : 'جهت و نوع تماس'}
            </label>
            <select
              value={cfg.callScopeFilter || 'all'}
              onChange={(e) => updateCfg({ callScopeFilter: e.target.value as any })}
              className={inputClass}
            >
              <option value="all">{isEn ? 'All Calls' : 'همه تماس‌ها'}</option>
              <option value="internal">{isEn ? 'Internal Only' : 'فقط داخلی سازمان'}</option>
              <option value="external">{isEn ? 'All External' : 'همه تماس‌های بیرونی'}</option>
              <option value="external_outbound">{isEn ? 'External Outbound' : 'خروجی به بیرون'}</option>
              <option value="external_inbound">{isEn ? 'External Inbound' : 'ورودی از بیرون'}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'Call Answer Status' : 'وضعیت پاسخگویی'}
            </label>
            <select
              value={cfg.callStatusFilter || 'all'}
              onChange={(e) => updateCfg({ callStatusFilter: e.target.value as any })}
              className={inputClass}
            >
              <option value="all">{isEn ? 'Answered & Missed' : 'همه (پاسخ و بی‌پاسخ)'}</option>
              <option value="answered">{isEn ? 'Answered Only' : 'فقط پاسخ‌داده‌شده'}</option>
              <option value="missed">{isEn ? 'Missed Only' : 'فقط بی‌پاسخ'}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'Department Sort Order' : 'مرتب‌سازی دپارتمان‌ها'}
            </label>
            <select
              value={cfg.departmentSortBy || 'totalCalls'}
              onChange={(e) => updateCfg({ departmentSortBy: e.target.value as any })}
              className={inputClass}
            >
              <option value="totalCalls">{isEn ? 'Total Calls' : 'کل تماس‌ها'}</option>
              <option value="missedRatePct">{isEn ? 'Highest Missed Rate %' : 'بیشترین نرخ بی‌پاسخ'}</option>
              <option value="totalDurationSec">{isEn ? 'Total Talk Time' : 'مجموع مدت مکالمه'}</option>
              <option value="externalOutboundCalls">{isEn ? 'External Outbound' : 'تماس خروجی بیرونی'}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'Min Duration (sec)' : 'حداقل مدت مکالمه (ثانیه)'}
            </label>
            <input
              type="number"
              min={0}
              max={86400}
              value={cfg.minDurationSec ?? 0}
              onChange={(e) => updateCfg({ minDurationSec: Math.max(0, Number(e.target.value) || 0) })}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'Leaderboard Top N' : 'تعداد نفرات برتر (Top N)'}
            </label>
            <input
              type="number"
              min={5}
              max={50}
              value={cfg.leaderboardTopN ?? 10}
              onChange={(e) => updateCfg({ leaderboardTopN: Math.min(50, Math.max(5, Number(e.target.value) || 10)) })}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'Min Inbound (Miss Rank)' : 'حداقل ورودی (رتبه بی‌پاسخ)'}
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={cfg.leaderboardMinInbound ?? 0}
              onChange={(e) => updateCfg({ leaderboardMinInbound: Math.max(0, Number(e.target.value) || 0) })}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'Max CDR Rows in HTML' : 'سقف ردیف‌های ریز مکالمات'}
            </label>
            <input
              type="number"
              min={25}
              max={1000}
              value={cfg.maxCallLogRows ?? 200}
              onChange={(e) => updateCfg({ maxCallLogRows: Math.min(1000, Math.max(25, Number(e.target.value) || 200)) })}
              className={inputClass}
            />
          </div>

          <div className="flex items-end">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer select-none pb-2.5">
              <input
                type="checkbox"
                checked={cfg.includeZeroCallUsers !== false}
                onChange={(e) => updateCfg({ includeZeroCallUsers: e.target.checked })}
                className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
              />
              <span>{isEn ? 'Include Zero-Call Users' : 'شامل کاربران بدون تماس'}</span>
            </label>
          </div>
        </div>
      </div>

      {/* 4. Report Sections & HTML Attachment Options */}
      <div className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-800/30">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <h3 className="font-bold text-sm">
              {isEn ? '4. Included Engineering Sections & HTML Attachment' : '۴. بخش‌های گزارش مهندسی و پیوست فایل HTML'}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'executive' as const, en: 'Executive', fa: 'خلاصه مدیریتی' },
              { id: 'full' as const, en: 'Full Engineering', fa: 'کامل مهندسی' },
              { id: 'departments' as const, en: 'Departments', fa: 'محور دپارتمان' },
              { id: 'cdr' as const, en: 'CDR Audit', fa: 'ریز مکالمات' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-sky-50 hover:border-sky-400'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-sky-950/40 hover:border-sky-500/50'
                }`}
              >
                {isEn ? p.en : p.fa}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-4">
          {SECTION_ITEMS.map((item) => {
            const active = Boolean(cfg.sections[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleSection(item.key)}
                className={`p-3 rounded-xl border text-start cursor-pointer transition-all flex items-start gap-2.5 ${
                  active
                    ? isLightMode
                      ? 'bg-sky-50 border-sky-300 text-slate-900'
                      : 'bg-sky-950/25 border-sky-500/40 text-slate-100'
                    : isLightMode
                    ? 'bg-slate-50 border-slate-200 opacity-65 hover:opacity-100'
                    : 'bg-slate-950/40 border-slate-800 opacity-65 hover:opacity-100'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                    active ? 'bg-sky-600 border-sky-600 text-white' : 'border-slate-500'
                  }`}
                >
                  {active && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-xs">{isEn ? item.labelEn : item.labelFa}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                    {isEn ? item.descEn : item.descFa}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* HTML Attachment & Theme & Notes */}
        <div className="pt-4 border-t border-slate-800/30 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex items-center justify-between p-3 rounded-xl border border-slate-800/40 bg-sky-500/5">
            <div className="flex items-center gap-2.5">
              <FileCode2 className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <div className="text-xs font-bold">
                  {isEn ? 'Attach Full HTML Report' : 'پیوست فایل کامل HTML'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isEn ? 'Standalone charts & print/PDF file' : 'شامل نمودارهای SVG و آماده چاپ/PDF'}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={cfg.attachHtml !== false}
              onChange={(e) => updateCfg({ attachHtml: e.target.checked })}
              className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'HTML Attachment Visual Theme' : 'تم ظاهری فایل HTML پیوست'}
            </label>
            <select
              value={cfg.theme || 'executive_light'}
              onChange={(e) => updateCfg({ theme: e.target.value as 'executive_light' | 'dark_noc' })}
              className={inputClass}
            >
              <option value="executive_light">
                {isEn ? 'Executive Print Light (Recommended)' : 'روشن مدیریتی و آماده چاپ (پیشنهادی)'}
              </option>
              <option value="dark_noc">
                {isEn ? 'Dark NOC Operations' : 'تیره مرکز عملیات (Dark NOC)'}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {isEn ? 'Management Notes (Optional)' : 'یادداشت مدیریتی داخل گزارش (اختیاری)'}
            </label>
            <input
              type="text"
              value={cfg.notes || ''}
              onChange={(e) => updateCfg({ notes: e.target.value })}
              placeholder={isEn ? 'e.g. Daily SLA review for Sales unit' : 'مثال: گزارش روزانه SLA برای مدیر واحد فروش'}
              className={inputClass}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
