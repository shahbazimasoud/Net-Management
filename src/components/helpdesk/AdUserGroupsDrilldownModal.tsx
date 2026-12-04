import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  ShieldAlert,
  ShieldCheck,
  Search,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  FolderTree,
  Layers,
} from 'lucide-react';
import { ModalHeaderControls } from '../common/ModalHeaderControls';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { AdUserGroupDrilldownResult } from '../../services/api';

interface AdUserGroupsDrilldownModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize: () => void;
  isLightMode: boolean;
  isEn: boolean;
  loading: boolean;
  error: string | null;
  targetLabel: string;
  targetSam: string;
  data: AdUserGroupDrilldownResult | null;
}

export const AdUserGroupsDrilldownModal: React.FC<AdUserGroupsDrilldownModalProps> = ({
  isOpen,
  onClose,
  onMinimize,
  isLightMode,
  isEn,
  loading,
  error,
  targetLabel,
  targetSam,
  data,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'privileged' | 'direct' | 'nested' | 'primary'>('all');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    setSearch('');
    setFilterType('all');
  }, [targetSam]);

  const filteredGroups = useMemo(() => {
    const groups = data?.groups || [];
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (filterType === 'privileged' && !g.isPrivileged) return false;
      if (filterType === 'direct' && g.membershipType !== 'direct') return false;
      if (filterType === 'nested' && g.membershipType !== 'nested') return false;
      if (filterType === 'primary' && g.membershipType !== 'primary') return false;
      if (!q) return true;
      return (
        g.cn.toLowerCase().includes(q) ||
        g.samAccountName.toLowerCase().includes(q) ||
        g.dn.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.ouPath.toLowerCase().includes(q)
      );
    });
  }, [data?.groups, search, filterType]);

  const handleExportCsv = () => {
    if (!data) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'User SAM',
      'User Display Name',
      'Account Enabled',
      'Group Name (CN)',
      'Membership Type',
      'Privileged',
      'Scope',
      'Category',
      'OU Path',
      'Description',
      'Distinguished Name',
    ];
    const rows = filteredGroups.map((g) =>
      [
        data.user.samAccountName,
        data.user.displayName,
        data.user.accountEnabled ? 'Enabled' : 'Disabled',
        g.cn,
        g.membershipType,
        g.isPrivileged ? 'Yes' : 'No',
        g.groupScope,
        g.groupCategory,
        g.ouPath,
        g.description,
        g.dn,
      ]
        .map(esc)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_user_groups_${data.user.samAccountName || 'user'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  const surfaceBg = isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800';
  const subSurfaceBg = isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/75 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  return createPortal(
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex flex-col overflow-hidden border shadow-2xl transition-all duration-200 ${surfaceBg} ${
          isMaximized
            ? 'w-full h-full rounded-lg'
            : 'w-full max-w-5xl max-h-full rounded-2xl'
        }`}
      >
        {/* Header with mandatory 3 controls (Fullscreen / Minimize / Close) */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0 ${
            isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isLightMode
                  ? 'bg-teal-50 border-teal-200 text-teal-700'
                  : 'bg-teal-500/15 border-teal-500/35 text-teal-300'
              }`}
            >
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`text-sm sm:text-base font-bold truncate ${textPrimary}`}>
                  {isEn ? 'AD Group Memberships:' : 'عضویت گروه‌های اکتیو دایرکتوری:'}{' '}
                  <span className="font-mono text-teal-500" dir="ltr">
                    {data?.user.samAccountName || targetSam || targetLabel}
                  </span>
                </h3>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={isEn ? 'Direct & Transitive Group Drill-Down' : 'بررسی گروه‌های مستقیم و تودرتوی کاربر'}
                  infoWhatEn="Lists every Active Directory Security and Distribution group this user belongs to—both direct memberOf entries, primary group, and inherited nested groups."
                  infoWhatFa="تمام گروه‌های امنیتی و توزیع که کاربر عضو مستقیم، عضو اصلی (Primary) یا عضو تودرتوی (Nested) آن‌هاست را نمایش می‌دهد."
                  infoWhyEn="Disabled or expired employee/contractor accounts often keep orphaned access tokens or VPN/Share entitlements through nested security groups."
                  infoWhyFa="حساب‌های منقضی یا غیرفعال‌شده غالباً هنوز عضو گروه‌های دسترسی فایل سرور، VPN یا گروه‌های حساس هستند که باید پاک‌سازی شوند."
                  infoExampleEn="Disable user j.doe -> inspect groups -> remove VPN-Users & Finance-RW"
                  infoExampleFa="غیرفعال‌سازی اکانت مهمان -> بررسی عضویت گروه‌ها -> حذف از گروه VPN و مالی"
                />
              </div>
              <p className={`text-xs truncate ${textMuted}`}>
                {data?.user.displayName || targetLabel}
                {data?.user.department ? ` · ${data.user.department}` : ''}
                {data?.user.ouPath ? ` · OU: ${data.user.ouPath}` : ''}
              </p>
            </div>
          </div>

          <ModalHeaderControls
            onMaximizeToggle={() => setIsMaximized((prev) => !prev)}
            isMaximized={isMaximized}
            onMinimize={onMinimize}
            onClose={onClose}
            isLightMode={isLightMode}
            isEn={isEn}
          />
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-teal-500" />
              <p className={`text-sm font-medium ${textMuted}`}>
                {isEn
                  ? 'Resolving direct, primary, and nested AD group memberships...'
                  : 'در حال استخراج عضویت گروه‌های مستقیم، اصلی و تودرتو از Active Directory...'}
              </p>
            </div>
          ) : error ? (
            <div
              className={`rounded-xl border p-4 flex items-start gap-3 ${
                isLightMode
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
              }`}
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
              <div className="text-xs sm:text-sm space-y-1">
                <div className="font-bold">
                  {isEn ? 'Failed to Load User Group Memberships' : 'خطا در دریافت لیست گروه‌های کاربر'}
                </div>
                <div dir="ltr" className="font-mono break-all">
                  {error}
                </div>
              </div>
            </div>
          ) : data ? (
            <>
              {/* Account Status & Group Summary KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Account State' : 'وضعیت حساب'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    {data.user.accountEnabled ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    )}
                    <span
                      className={`text-sm font-bold ${
                        data.user.accountEnabled ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {data.user.accountEnabled
                        ? isEn
                          ? 'Enabled'
                          : 'فعال'
                        : isEn
                        ? 'Disabled'
                        : 'غیرفعال'}
                    </span>
                  </div>
                </div>

                <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Total Groups' : 'کل گروه‌ها'}
                  </div>
                  <div className={`mt-1 text-lg font-bold tabular-nums ${textPrimary}`}>
                    {data.summary.totalGroups}
                  </div>
                </div>

                <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Direct Member' : 'عضویت مستقیم'}
                  </div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-sky-500">
                    {data.summary.directCount}
                  </div>
                </div>

                <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Nested Inherited' : 'ارث‌بری تودرتو'}
                  </div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-violet-500">
                    {data.summary.nestedCount}
                  </div>
                </div>

                <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Privileged Groups' : 'گروه‌های حساس'}
                  </div>
                  <div
                    className={`mt-1 text-lg font-bold tabular-nums ${
                      data.summary.privilegedCount > 0 ? 'text-rose-500' : 'text-emerald-500'
                    }`}
                  >
                    {data.summary.privilegedCount}
                  </div>
                </div>
              </div>

              {/* Filter & Search Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', labelEn: 'All', labelFa: 'همه', count: data.groups.length },
                      {
                        id: 'privileged',
                        labelEn: 'Privileged',
                        labelFa: 'حساس',
                        count: data.summary.privilegedCount,
                      },
                      {
                        id: 'direct',
                        labelEn: 'Direct',
                        labelFa: 'مستقیم',
                        count: data.summary.directCount,
                      },
                      {
                        id: 'nested',
                        labelEn: 'Nested',
                        labelFa: 'تودرتو',
                        count: data.summary.nestedCount,
                      },
                      {
                        id: 'primary',
                        labelEn: 'Primary',
                        labelFa: 'اصلی',
                        count: data.summary.primaryCount,
                      },
                    ] as const
                  ).map((btn) => {
                    const active = filterType === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setFilterType(btn.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                          active
                            ? isLightMode
                              ? 'bg-teal-600 text-white border-teal-600'
                              : 'bg-teal-500/20 text-teal-300 border-teal-500/50'
                            : isLightMode
                            ? 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        <span>{isEn ? btn.labelEn : btn.labelFa}</span>
                        <span className="font-mono text-[11px] opacity-80 tabular-nums">
                          ({btn.count})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        isEn ? 'Search group name, OU, DN...' : 'جستجو نام گروه، OU یا توضیحات...'
                      }
                      className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                          : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={filteredGroups.length === 0}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              {/* Groups Table */}
              <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr
                        className={`border-b text-[11px] uppercase tracking-wider ${
                          isLightMode
                            ? 'bg-slate-100 border-slate-200 text-slate-600'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Group Name (CN)' : 'نام گروه (CN)'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Membership' : 'نوع عضویت'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Privilege' : 'سطح حساسیت'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Scope / Type' : 'دامنه / نوع'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'OU Path & Description' : 'مسیر OU و توضیحات'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {filteredGroups.length === 0 ? (
                        <tr>
                          <td colSpan={5} className={`py-8 text-center ${textMuted}`}>
                            {isEn
                              ? 'No matching groups found for this user.'
                              : 'هیچ گروه منطبق با فیلتر برای این کاربر یافت نشد.'}
                          </td>
                        </tr>
                      ) : (
                        filteredGroups.map((g) => (
                          <tr
                            key={g.dn}
                            className={`transition ${
                              isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-900/60'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-medium">
                              <div className="flex items-center gap-2">
                                {g.isPrivileged ? (
                                  <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
                                ) : (
                                  <ShieldCheck className="w-4 h-4 text-teal-500 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <div className={`font-bold ${textPrimary}`} dir="ltr">
                                    {g.cn}
                                  </div>
                                  <div className={`text-[10px] font-mono truncate max-w-[260px] ${textMuted}`} dir="ltr">
                                    {g.dn}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                  g.membershipType === 'primary'
                                    ? isLightMode
                                      ? 'bg-slate-100 border-slate-300 text-slate-700'
                                      : 'bg-slate-800 border-slate-700 text-slate-300'
                                    : g.membershipType === 'direct'
                                    ? isLightMode
                                      ? 'bg-sky-50 border-sky-200 text-sky-700'
                                      : 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                                    : isLightMode
                                    ? 'bg-violet-50 border-violet-200 text-violet-700'
                                    : 'bg-violet-500/15 border-violet-500/35 text-violet-300'
                                }`}
                              >
                                <Layers className="w-3 h-3 shrink-0" />
                                {g.membershipType === 'primary'
                                  ? isEn
                                    ? 'Primary'
                                    : 'اصلی'
                                  : g.membershipType === 'direct'
                                  ? isEn
                                    ? 'Direct'
                                    : 'مستقیم'
                                  : isEn
                                  ? 'Nested'
                                  : 'تودرتو'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              {g.isPrivileged ? (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                    isLightMode
                                      ? 'bg-rose-50 border-rose-300 text-rose-700'
                                      : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                  }`}
                                >
                                  {isEn ? 'Privileged' : 'حساس / مدیریتی'}
                                </span>
                              ) : (
                                <span className={`text-[11px] ${textMuted}`}>
                                  {isEn ? 'Standard' : 'عادی'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className={`font-mono text-[11px] ${textPrimary}`}>{g.groupScope}</div>
                              <div className={`text-[10px] ${textMuted}`}>{g.groupCategory}</div>
                            </td>
                            <td className="py-2.5 px-3 max-w-[280px]">
                              <div className="flex items-center gap-1 text-[11px] truncate" dir="ltr">
                                <FolderTree className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className={textPrimary}>{g.ouPath}</span>
                              </div>
                              {g.description && (
                                <div className={`text-[11px] truncate mt-0.5 ${textMuted}`}>
                                  {g.description}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
};
