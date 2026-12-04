import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Monitor,
  Laptop,
  Server,
  ShieldAlert,
  ShieldCheck,
  Search,
  RefreshCw,
  Download,
  Printer,
  Eye,
  EyeOff,
  Eraser,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
  Edit3,
  Trash2,
  Clock,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Lock,
  Database,
  Cpu,
  HardDrive,
  User,
} from 'lucide-react';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import {
  AdComputerDeletedItem,
  AdComputerEventLogItem,
  AdComputerItem,
  AdComputerOsFamily,
  AdComputerRole,
  AdComputerUserSource,
} from '../services/api';
import {
  AdReportExportScope,
  buildAdComputersHtmlReport,
} from '../utils/adReportsHtmlExport';
import {
  HelpdeskAdComputersSubTab,
  bindHelpdeskAdComputersRamOwner,
  getHelpdeskAdComputersRamSnapshot,
  patchHelpdeskAdComputersRamSnapshot,
  runAdComputersReportFromRam,
  subscribeHelpdeskAdComputersRam,
  wipeHelpdeskAdComputersRamSession,
} from '../services/helpdeskAdComputersRamSession';
import { loadActiveDirectoryConfig, isTabAllowed } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';

interface HelpDeskAdComputersViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToAdAudit?: () => void;
  onNavigateToAdInvestigator?: () => void;
  onNavigateToAdGpo?: () => void;
}

const PAGE_SIZE = 25;

function userSourceBadge(source: AdComputerUserSource | 'none' | undefined, isEn: boolean): {
  label: string;
  tone: 'emerald' | 'blue' | 'violet' | 'amber' | 'slate';
} {
  switch (source) {
    case 'last_logon_event':
      return { label: isEn ? 'DC Logon' : 'آخرین لاگین DC', tone: 'emerald' };
    case 'managed_by':
      return { label: isEn ? 'Managed By' : 'مسئول (AD)', tone: 'blue' };
    case 'logon_to_restriction':
      return { label: isEn ? 'Log On To' : 'کاربر مجاز', tone: 'violet' };
    case 'description_match':
      return { label: isEn ? 'Description' : 'توضیحات', tone: 'amber' };
    default:
      return { label: isEn ? 'Unknown' : 'نامشخص', tone: 'slate' };
  }
}

function formatDateDisplay(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return d.toISOString().replace('T', ' ').slice(0, 16);
  }
}

function osFamilyBadge(family: AdComputerOsFamily, isEn: boolean): {
  label: string;
  tone: 'blue' | 'cyan' | 'indigo' | 'amber' | 'slate';
} {
  switch (family) {
    case 'windows_11':
      return { label: 'Windows 11', tone: 'blue' };
    case 'windows_10':
      return { label: 'Windows 10', tone: 'cyan' };
    case 'windows_server':
      return { label: 'Windows Server', tone: 'indigo' };
    case 'windows_legacy':
      return { label: isEn ? 'Legacy Windows' : 'ویندوز قدیمی', tone: 'amber' };
    case 'other_os':
      return { label: isEn ? 'Other OS' : 'سایر سیستم‌عامل', tone: 'slate' };
    default:
      return { label: isEn ? 'Unknown OS' : 'نامشخص', tone: 'slate' };
  }
}

function roleLabel(role: AdComputerRole, isEn: boolean): string {
  if (role === 'domain_controller') return 'Domain Controller';
  if (role === 'server') return isEn ? 'Server' : 'سرور';
  return isEn ? 'Workstation' : 'ورک‌استیشن';
}

export const HelpDeskAdComputersView: React.FC<HelpDeskAdComputersViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToAdAudit,
  onNavigateToAdInvestigator,
  onNavigateToAdGpo,
}) => {
  const ram = useSyncExternalStore(
    subscribeHelpdeskAdComputersRam,
    getHelpdeskAdComputersRamSnapshot,
    getHelpdeskAdComputersRamSnapshot
  );

  useEffect(() => {
    bindHelpdeskAdComputersRamOwner(currentUser?.id || currentUser?.username || null);
  }, [currentUser?.id, currentUser?.username]);

  const savedAdCfg = useMemo(() => loadActiveDirectoryConfig(), []);
  const canAccess =
    isUserSuperAdmin(currentUser, effectivePolicy) ||
    isUserDomainAdmin(currentUser) ||
    isTabAllowed('helpdesk-ad-computers', effectivePolicy, currentUser);

  const canAccessAdAudit =
    isUserSuperAdmin(currentUser, effectivePolicy) ||
    isUserDomainAdmin(currentUser) ||
    isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);

  const canAccessAdInvestigator =
    isUserSuperAdmin(currentUser, effectivePolicy) ||
    isUserDomainAdmin(currentUser) ||
    isTabAllowed('helpdesk-ad-investigator', effectivePolicy, currentUser);

  const canAccessAdGpo =
    isUserSuperAdmin(currentUser, effectivePolicy) ||
    isUserDomainAdmin(currentUser) ||
    isTabAllowed('helpdesk-ad-gpo', effectivePolicy, currentUser);

  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [osFilter, setOsFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [userFilter, setUserFilter] = useState<'all' | 'identified' | 'unknown'>('all');
  const [exportScope, setExportScope] = useState<AdReportExportScope>('full');
  const [expandedDn, setExpandedDn] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
    setSearchQuery('');
    setOsFilter('all');
    setStatusFilter('all');
    setUserFilter('all');
    setExpandedDn(null);
  }, [ram.activeSubTab]);

  const cardBg = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/80 border-slate-700/70 shadow-xl';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const data = ram.reportData;
  const qLower = searchQuery.trim().toLowerCase();

  const filterComputers = useCallback(
    (items: AdComputerItem[]) => {
      return items.filter((c) => {
        if (osFilter !== 'all' && c.osFamily !== osFilter) return false;
        if (statusFilter === 'enabled' && !c.accountEnabled) return false;
        if (statusFilter === 'disabled' && c.accountEnabled) return false;
        if (userFilter === 'identified' && !c.primaryUserSam) return false;
        if (userFilter === 'unknown' && Boolean(c.primaryUserSam)) return false;
        if (!qLower) return true;
        return (
          c.name.toLowerCase().includes(qLower) ||
          c.samAccountName.toLowerCase().includes(qLower) ||
          c.dnsHostName.toLowerCase().includes(qLower) ||
          c.operatingSystem.toLowerCase().includes(qLower) ||
          c.operatingSystemVersion.toLowerCase().includes(qLower) ||
          c.ouPath.toLowerCase().includes(qLower) ||
          c.description.toLowerCase().includes(qLower) ||
          c.location.toLowerCase().includes(qLower) ||
          (c.primaryUser || '').toLowerCase().includes(qLower) ||
          (c.primaryUserSam || '').toLowerCase().includes(qLower) ||
          (c.primaryUserDisplayName || '').toLowerCase().includes(qLower) ||
          (c.associatedUsers || []).some(
            (u) =>
              u.samAccountName.toLowerCase().includes(qLower) ||
              u.displayName.toLowerCase().includes(qLower)
          )
        );
      });
    },
    [osFilter, qLower, statusFilter, userFilter]
  );

  const filteredAll = useMemo(() => filterComputers(data?.allComputers || []), [data?.allComputers, filterComputers]);
  const filteredInactive = useMemo(() => filterComputers(data?.inactiveComputers || []), [data?.inactiveComputers, filterComputers]);
  const filteredCreated = useMemo(() => filterComputers(data?.recentlyCreatedComputers || []), [data?.recentlyCreatedComputers, filterComputers]);
  const filteredModified = useMemo(() => filterComputers(data?.recentlyModifiedComputers || []), [data?.recentlyModifiedComputers, filterComputers]);
  const filteredWorkstations = useMemo(() => filterComputers(data?.workstationComputers || []), [data?.workstationComputers, filterComputers]);

  const filteredDeleted = useMemo(() => {
    const items = data?.recentlyDeletedComputers || [];
    if (!qLower) return items;
    return items.filter(
      (d) =>
        d.name.toLowerCase().includes(qLower) ||
        d.samAccountName.toLowerCase().includes(qLower) ||
        d.operatingSystem.toLowerCase().includes(qLower) ||
        d.deletedBy.toLowerCase().includes(qLower) ||
        d.lastKnownParent.toLowerCase().includes(qLower)
    );
  }, [data?.recentlyDeletedComputers, qLower]);

  const relevantEvents = useMemo(() => {
    const evts = data?.computerAuditEvents || [];
    const byTab =
      ram.activeSubTab === 'created'
        ? evts.filter((e) => e.action === 'created')
        : ram.activeSubTab === 'modified'
        ? evts.filter((e) => e.action === 'modified')
        : ram.activeSubTab === 'deleted'
        ? evts.filter((e) => e.action === 'deleted')
        : evts;
    if (!qLower) return byTab;
    return byTab.filter(
      (e) =>
        e.targetComputer.toLowerCase().includes(qLower) ||
        e.targetSam.toLowerCase().includes(qLower) ||
        e.actor.toLowerCase().includes(qLower) ||
        e.detail.toLowerCase().includes(qLower)
    );
  }, [data?.computerAuditEvents, qLower, ram.activeSubTab]);

  const activeListCount = useMemo(() => {
    switch (ram.activeSubTab) {
      case 'all':
        return filteredAll.length;
      case 'inactive':
        return filteredInactive.length;
      case 'created':
        return filteredCreated.length;
      case 'modified':
        return filteredModified.length;
      case 'deleted':
        return filteredDeleted.length;
      case 'workstations':
        return filteredWorkstations.length;
    }
  }, [
    filteredAll.length,
    filteredCreated.length,
    filteredDeleted.length,
    filteredInactive.length,
    filteredModified.length,
    filteredWorkstations.length,
    ram.activeSubTab,
  ]);

  const totalPages = Math.max(1, Math.ceil(activeListCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageEnd = pageStart + PAGE_SIZE;

  const handleExportCsv = () => {
    if (!data) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: string[] = [];

    if (exportScope === 'filtered' && ram.activeSubTab === 'deleted') {
      rows.push(['Name', 'sAMAccountName', 'OS', 'Last Known Parent', 'Deleted At', 'Deleted By', 'Source', 'DN'].map(esc).join(','));
      filteredDeleted.forEach((d) => {
        rows.push(
          [
            d.name,
            d.samAccountName,
            d.operatingSystem || '—',
            d.lastKnownParent || '—',
            d.deletedAt || '',
            d.deletedBy || '—',
            d.source,
            d.dn,
          ]
            .map(esc)
            .join(',')
        );
      });
    } else {
      const targetList =
        exportScope === 'full'
          ? data.allComputers
          : ram.activeSubTab === 'inactive'
          ? filteredInactive
          : ram.activeSubTab === 'created'
          ? filteredCreated
          : ram.activeSubTab === 'modified'
          ? filteredModified
          : ram.activeSubTab === 'workstations'
          ? filteredWorkstations
          : filteredAll;
      rows.push(
        [
          'Computer Name',
          'DNS Hostname',
          'Primary User',
          'User sAMAccountName',
          'User Attribution Source',
          'Role',
          'Enabled',
          'Operating System',
          'OS Family',
          'OS Version',
          'OU Path',
          'Last Logon',
          'Inactive Days',
          'When Created',
          'When Changed',
          'Password Last Set',
        ]
          .map(esc)
          .join(',')
      );
      targetList.forEach((c) => {
        rows.push(
          [
            c.name,
            c.dnsHostName || '—',
            c.primaryUser || '—',
            c.primaryUserSam || '',
            c.primaryUserSource || 'none',
            c.role,
            c.accountEnabled ? 'Enabled' : 'Disabled',
            c.operatingSystem,
            c.osFamily,
            c.operatingSystemVersion || '',
            c.ouPath,
            c.lastLogon || (c.neverLoggedOn ? 'Never Logged On' : ''),
            c.inactiveDays ?? '',
            c.whenCreated || '',
            c.whenChanged || '',
            c.pwdLastSet || '',
          ]
            .map(esc)
            .join(',')
        );
      });
    }

    const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AD_Computers_${exportScope === 'full' ? 'full' : `${ram.activeSubTab}_filtered`}_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintSummary = () => {
    if (!data) return;
    const filterParts: string[] = [];
    if (exportScope === 'filtered') {
      filterParts.push(isEn ? `Tab: ${ram.activeSubTab}` : `تب: ${ram.activeSubTab}`);
      if (qLower) filterParts.push(isEn ? `Search: "${searchQuery.trim()}"` : `جستجو: «${searchQuery.trim()}»`);
      if (osFilter !== 'all') filterParts.push(`OS: ${osFilter}`);
      if (statusFilter !== 'all') filterParts.push(`Status: ${statusFilter}`);
      if (userFilter !== 'all') filterParts.push(`User: ${userFilter}`);
    } else {
      filterParts.push(
        isEn
          ? 'Includes all domain computers, OS stats, lifecycle tabs, deleted systems & audit events'
          : 'شامل تمام سیستم‌های عضو دامین، آمار سیستم‌عامل، تب‌های وضعیت، حذف‌شده‌ها و رویدادها'
      );
    }

    const html = buildAdComputersHtmlReport({
      data,
      scope: exportScope,
      activeSubTab: ram.activeSubTab,
      filteredItems: {
        all: filteredAll,
        inactive: filteredInactive,
        created: filteredCreated,
        modified: filteredModified,
        deleted: filteredDeleted,
        workstations: filteredWorkstations,
        events: relevantEvents,
      },
      filterSummaryText: filterParts.join(' • '),
      isEn,
      isLightMode,
    });

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AD_Computer_Report_${exportScope === 'full' ? 'full' : `${ram.activeSubTab}_filtered`}_${new Date()
      .toISOString()
      .slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!canAccess) {
    return (
      <div dir={isEn ? 'ltr' : 'rtl'} className="p-6">
        <div className={`max-w-xl mx-auto rounded-2xl border p-6 text-center space-y-3 ${cardBg}`}>
          <div className="w-12 h-12 mx-auto rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn ? 'Access Denied — Computer Reports' : 'عدم دسترسی — گزارش کامپیوترها (Computer Reports)'}
          </h2>
          <p className={`text-xs leading-relaxed ${textMuted}`}>
            {isEn
              ? 'Your PostgreSQL RBAC access policy does not grant permission to view Active Directory Computer Reports (canViewHelpdeskAdComputers).'
              : 'پالیسی دسترسی فعلی شما فاقد مجوز مشاهده صفحه گزارش کامپیوترهای دامین (canViewHelpdeskAdComputers) است.'}
          </p>
        </div>
      </div>
    );
  }

  const renderOsBadge = (family: AdComputerOsFamily) => {
    const info = osFamilyBadge(family, isEn);
    const cls =
      info.tone === 'blue'
        ? isLightMode
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
        : info.tone === 'cyan'
        ? isLightMode
          ? 'bg-cyan-50 text-cyan-700 border-cyan-200'
          : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
        : info.tone === 'indigo'
        ? isLightMode
          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
          : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
        : info.tone === 'amber'
        ? isLightMode
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : isLightMode
        ? 'bg-slate-100 text-slate-700 border-slate-300'
        : 'bg-slate-800 text-slate-300 border-slate-700';
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${cls}`}>
        {info.label}
      </span>
    );
  };

  const renderComputerTable = (
    items: AdComputerItem[],
    mode: 'all' | 'inactive' | 'created' | 'modified' | 'workstations'
  ) => {
    const slice = items.slice(pageStart, pageEnd);
    if (items.length === 0) {
      return (
        <div className={`rounded-xl border p-8 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
          {mode === 'inactive'
            ? isEn
              ? `No computers inactive for >= ${data?.inactiveDaysThreshold || ram.inactiveDays} day(s) matching current filters.`
              : `هیچ کامپیوتری با عدم فعالیت بیش از ${data?.inactiveDaysThreshold || ram.inactiveDays} روز مطابق فیلتر یافت نشد.`
            : mode === 'created'
            ? isEn
              ? `No computers created in the last ${data?.recentDaysThreshold || ram.recentDays} day(s).`
              : `در ${data?.recentDaysThreshold || ram.recentDays} روز اخیر هیچ کامپیوتری به دامین اضافه نشده است.`
            : mode === 'modified'
            ? isEn
              ? `No computers modified in the last ${data?.recentDaysThreshold || ram.recentDays} day(s).`
              : `در ${data?.recentDaysThreshold || ram.recentDays} روز اخیر هیچ کامپیوتری تغییر داده نشده است.`
            : isEn
            ? 'No computers match your current filter.'
            : 'هیچ کامپیوتری مطابق با فیلتر فعلی یافت نشد.'}
        </div>
      );
    }

    return (
      <div className="overflow-x-auto rounded-xl border border-slate-700/30">
        <table className="w-full text-xs">
          <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-950/70 text-slate-300'}>
            <tr>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Computer & DNS' : 'نام کامپیوتر و DNS'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Computer User' : 'کاربر سیستم'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Operating System' : 'سیستم‌عامل'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Role / Status' : 'نقش / وضعیت'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'OU Container' : 'مسیر OU'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Last Logon / Inactivity' : 'آخرین اتصال / عدم فعالیت'}</th>
              <th className="px-3 py-2.5 text-start font-bold">
                {mode === 'modified' ? (isEn ? 'Modified' : 'زمان تغییر') : isEn ? 'Created / Modified' : 'ایجاد / تغییر'}
              </th>
              <th className="px-3 py-2.5 text-center font-bold">{isEn ? 'Details' : 'جزئیات'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/25">
            {slice.map((c) => {
              const isOpen = expandedDn === c.dn;
              const srcBadge = userSourceBadge(c.primaryUserSource, isEn);
              const srcToneCls =
                srcBadge.tone === 'emerald'
                  ? isLightMode
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : srcBadge.tone === 'blue'
                  ? isLightMode
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                  : srcBadge.tone === 'violet'
                  ? isLightMode
                    ? 'bg-violet-50 text-violet-700 border-violet-200'
                    : 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                  : srcBadge.tone === 'amber'
                  ? isLightMode
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : isLightMode
                  ? 'bg-slate-100 text-slate-600 border-slate-300'
                  : 'bg-slate-800 text-slate-400 border-slate-700';
              return (
                <React.Fragment key={c.dn}>
                  <tr className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`font-bold ${textPrimary}`}>{c.name}</span>
                        {c.isRecentlyCreated && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                            {isEn ? 'NEW' : 'جدید'}
                          </span>
                        )}
                        {c.isInactive && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-bold">
                            {isEn ? 'INACTIVE' : 'غیرفعال'}
                          </span>
                        )}
                      </div>
                      <div dir="ltr" className={`font-mono text-[10px] mt-0.5 ${textMuted}`}>
                        {c.dnsHostName || c.samAccountName}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {c.primaryUserSam ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className={`font-semibold ${textPrimary}`}>
                              {c.primaryUserDisplayName || c.primaryUserSam}
                            </span>
                          </div>
                          <div dir="ltr" className={`font-mono text-[10px] ${textMuted}`}>
                            @{c.primaryUserSam}
                          </div>
                          <div className="flex items-center gap-1 flex-wrap pt-0.5">
                            <span className={`inline-flex items-center px-1.5 py-0.2 rounded-full border text-[9px] font-semibold ${srcToneCls}`}>
                              {srcBadge.label}
                            </span>
                            {(c.associatedUsers?.length || 0) > 1 && (
                              <span className={`px-1.5 py-0.2 rounded-full border text-[9px] font-mono ${isLightMode ? 'bg-slate-100 text-slate-700 border-slate-300' : 'bg-slate-800 text-slate-300 border-slate-700'}`}>
                                +{c.associatedUsers.length - 1}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className={`text-[11px] ${textMuted}`}>
                          {isEn ? 'Not identified' : 'نامشخص'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {renderOsBadge(c.osFamily)}
                      </div>
                      <div className={`text-[11px] mt-0.5 ${textPrimary}`}>{c.operatingSystem}</div>
                      {c.operatingSystemVersion && (
                        <div dir="ltr" className={`font-mono text-[10px] ${textMuted}`}>
                          {c.operatingSystemVersion}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                            c.accountEnabled
                              ? isLightMode
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : isLightMode
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {c.accountEnabled ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          {c.accountEnabled ? (isEn ? 'Enabled' : 'فعال') : isEn ? 'Disabled' : 'غیرفعال (Disabled)'}
                        </span>
                        <span className={`text-[10px] font-mono ${textMuted}`}>{roleLabel(c.role, isEn)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 max-w-[230px]">
                      <div className={`text-[11px] truncate ${textPrimary}`} title={c.ouPath}>
                        {c.ouPath}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className={textPrimary}>
                        {c.neverLoggedOn
                          ? isEn
                            ? 'Never logged on'
                            : 'هرگز متصل نشده'
                          : formatDateDisplay(c.lastLogon, isEn)}
                      </div>
                      {c.inactiveDays !== null && (
                        <div
                          className={`text-[10px] font-semibold ${
                            c.inactiveDays >= (data?.inactiveDaysThreshold || ram.inactiveDays)
                              ? 'text-amber-400'
                              : textMuted
                          }`}
                        >
                          {isEn ? `${c.inactiveDays}d ago` : `${c.inactiveDays} روز پیش`}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className={textPrimary}>
                        {mode === 'modified'
                          ? formatDateDisplay(c.whenChanged, isEn)
                          : formatDateDisplay(c.whenCreated, isEn)}
                      </div>
                      <div className={`text-[10px] ${textMuted}`}>
                        {mode === 'modified'
                          ? c.changedDaysAgo !== null
                            ? isEn
                              ? `${c.changedDaysAgo}d ago`
                              : `${c.changedDaysAgo} روز پیش`
                            : '—'
                          : isEn
                          ? `Mod: ${formatDateDisplay(c.whenChanged, isEn)}`
                          : `تغییر: ${formatDateDisplay(c.whenChanged, isEn)}`}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => setExpandedDn(isOpen ? null : c.dn)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {isOpen ? (isEn ? 'Hide' : 'بستن') : isEn ? 'Inspect' : 'جزئیات'}
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className={isLightMode ? 'bg-slate-50/90' : 'bg-slate-950/70'}>
                      <td colSpan={8} className="px-4 py-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px]">
                          <div className="md:col-span-2">
                            <span className={`font-semibold ${textMuted}`}>Distinguished Name: </span>
                            <span dir="ltr" className={`font-mono break-all ${textPrimary}`}>
                              {c.dn}
                            </span>
                          </div>
                          <div>
                            <span className={`font-semibold ${textMuted}`}>sAMAccountName: </span>
                            <span dir="ltr" className={`font-mono ${textPrimary}`}>
                              {c.samAccountName}
                            </span>
                          </div>
                          <div>
                            <span className={`font-semibold ${textMuted}`}>{isEn ? 'Password Last Set: ' : 'آخرین تغییر پسورد ماشین: '}</span>
                            <span className={textPrimary}>{formatDateDisplay(c.pwdLastSet, isEn)}</span>
                          </div>
                          <div>
                            <span className={`font-semibold ${textMuted}`}>{isEn ? 'Created: ' : 'ایجاد: '}</span>
                            <span className={textPrimary}>{formatDateDisplay(c.whenCreated, isEn)}</span>
                          </div>
                          <div>
                            <span className={`font-semibold ${textMuted}`}>{isEn ? 'Last Changed: ' : 'آخرین تغییر: '}</span>
                            <span className={textPrimary}>{formatDateDisplay(c.whenChanged, isEn)}</span>
                          </div>
                          {c.operatingSystemServicePack && (
                            <div>
                              <span className={`font-semibold ${textMuted}`}>Service Pack: </span>
                              <span className={textPrimary}>{c.operatingSystemServicePack}</span>
                            </div>
                          )}
                          {c.location && (
                            <div>
                              <span className={`font-semibold ${textMuted}`}>{isEn ? 'Location: ' : 'موقعیت: '}</span>
                              <span className={textPrimary}>{c.location}</span>
                            </div>
                          )}
                          {c.managedByCn && (
                            <div>
                              <span className={`font-semibold ${textMuted}`}>{isEn ? 'Managed By: ' : 'مسئول: '}</span>
                              <span className={textPrimary}>{c.managedByCn}</span>
                            </div>
                          )}
                          <div>
                            <span className={`font-semibold ${textMuted}`}>SPN Count: </span>
                            <span className={`font-mono ${textPrimary}`}>{c.spnCount}</span>
                          </div>
                          {c.description && (
                            <div className="md:col-span-3">
                              <span className={`font-semibold ${textMuted}`}>{isEn ? 'Description: ' : 'توضیحات: '}</span>
                              <span className={textPrimary}>{c.description}</span>
                            </div>
                          )}
                          {(c.associatedUsers?.length || 0) > 0 && (
                            <div className="md:col-span-3 pt-1.5 border-t border-slate-700/20">
                              <div className={`font-semibold mb-1.5 ${textMuted}`}>
                                {isEn ? 'Attributed Computer Users:' : 'کاربران مرتبط با این سیستم:'}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {c.associatedUsers.map((u, uIdx) => (
                                  <span
                                    key={`${u.samAccountName}-${u.source}-${uIdx}`}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                                      isLightMode
                                        ? 'bg-white border-slate-300 text-slate-800'
                                        : 'bg-slate-900 border-slate-700 text-slate-200'
                                    }`}
                                  >
                                    <User className="w-3 h-3 text-emerald-400" />
                                    <span className="font-semibold">{u.displayName}</span>
                                    <span dir="ltr" className="font-mono text-[10px] opacity-75">
                                      (@{u.samAccountName})
                                    </span>
                                    <span className="text-[10px] opacity-70">• {u.detail}</span>
                                    {u.timestamp && (
                                      <span className="text-[10px] text-emerald-400">
                                        ({formatDateDisplay(u.timestamp, isEn)})
                                      </span>
                                    )}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderEventsStrip = (events: AdComputerEventLogItem[], titleEn: string, titleFa: string) => {
    if (events.length === 0) return null;
    return (
      <div className={`rounded-xl border p-3.5 space-y-2.5 ${subSurfaceBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <h3 className={`text-xs sm:text-sm font-bold ${textPrimary}`}>{isEn ? titleEn : titleFa}</h3>
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[10px] font-bold">
              {events.length}
            </span>
          </div>
          <span className={`text-[11px] ${textMuted}`}>
            {isEn ? 'DC Security Event Log (4741 / 4742 / 4743)' : 'لاگ Security دامین کنترلر (4741 / 4742 / 4743)'}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-700/30">
          <table className="w-full text-[11px]">
            <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-900 text-slate-300'}>
              <tr>
                <th className="px-2.5 py-2 text-start">Event</th>
                <th className="px-2.5 py-2 text-start">{isEn ? 'Timestamp' : 'زمان'}</th>
                <th className="px-2.5 py-2 text-start">{isEn ? 'Actor (Admin)' : 'انجام‌دهنده'}</th>
                <th className="px-2.5 py-2 text-start">{isEn ? 'Computer' : 'کامپیوتر'}</th>
                <th className="px-2.5 py-2 text-start">{isEn ? 'Detail' : 'جزئیات'}</th>
                <th className="px-2.5 py-2 text-start">DC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/25">
              {events.slice(0, 50).map((ev, idx) => (
                <tr key={`${ev.eventId}-${ev.timestamp}-${idx}`} className={isLightMode ? 'hover:bg-white' : 'hover:bg-slate-900/50'}>
                  <td className="px-2.5 py-2 font-mono font-bold">
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] ${
                        ev.action === 'created'
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : ev.action === 'deleted'
                          ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                          : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      }`}
                    >
                      {ev.eventId}
                    </span>
                  </td>
                  <td className="px-2.5 py-2">{formatDateDisplay(ev.timestamp, isEn)}</td>
                  <td className="px-2.5 py-2 font-semibold text-cyan-400" dir="ltr">
                    {ev.actor}
                  </td>
                  <td className="px-2.5 py-2 font-semibold" dir="ltr">
                    <span className={textPrimary}>{ev.targetComputer}</span>
                  </td>
                  <td className="px-2.5 py-2">{ev.detail}</td>
                  <td className="px-2.5 py-2 font-mono" dir="ltr">
                    {ev.dcHost}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div dir={isEn ? 'ltr' : 'rtl'} className="space-y-4 pb-6">
      {/* Header & Connection Bar */}
      <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardBg}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                isLightMode
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300'
              }`}
            >
              <Monitor className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${textPrimary}`}>
                  {isEn ? 'Computer Reports (Active Directory)' : 'گزارش کامپیوترها (Computer Reports)'}
                </h1>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  title={isEn ? 'AD Computer Lifecycle & OS Report' : 'گزارش جامع کامپیوترهای عضو دامین'}
                  whatIsIt={
                    isEn
                      ? 'Audits all domain-joined computers via LDAP & AD Recycle Bin plus DC Security Event Logs (4741 created, 4742 modified, 4743 deleted).'
                      : 'تمام کامپیوترهای عضو دامین را از LDAP، مخزن اشیاء حذف‌شده (Recycle Bin) و رویدادهای Security (4741/4742/4743) استخراج می‌کند.'
                  }
                  whyNeeded={
                    isEn
                      ? 'Instantly answers how many PCs are domain-joined, Windows 10 vs Windows 11 breakdown, long-inactive PCs, newly added PCs, and deleted systems.'
                      : 'بلافاصله مشخص می‌کند چند سیستم عضو دامین هستند، چند سیستم Windows 10 و Windows 11 دارید، کدام سیستم‌ها مدت زیادی متصل نشده‌اند و چه سیستم‌هایی اضافه یا حذف شده‌اند.'
                  }
                  example={
                    isEn
                      ? 'Run with Inactive Threshold = 90d and Recent Window = 30d.'
                      : 'آستانه عدم اتصال را ۹۰ روز و بازه تغییرات را ۳۰ روز قرار دهید و گزارش را اجرا کنید.'
                  }
                />
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                  Win10 / Win11 • 4741 / 4742 / 4743
                </span>
              </div>
              <p className={`text-xs mt-1 ${textMuted}`}>
                {isEn
                  ? 'Domain-joined computer inventory, Windows 10 vs Windows 11 counts, long-inactive endpoints, recently created/modified/deleted PCs, and workstation audit.'
                  : 'بررسی تعداد سیستم‌های عضو دامین، تفکیک Windows 10 و Windows 11، سیستم‌های غیرفعال، کامپیوترهای جدید، تغییر داده‌شده، حذف‌شده و ورک‌استیشن‌ها.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canAccessAdAudit && onNavigateToAdAudit && (
              <button
                type="button"
                onClick={onNavigateToAdAudit}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isEn ? 'AD Security Audit' : 'ممیزی امنیت AD'}</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </button>
            )}
            {canAccessAdInvestigator && onNavigateToAdInvestigator && (
              <button
                type="button"
                onClick={onNavigateToAdInvestigator}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>{isEn ? 'Lockout Investigator' : 'ردیاب قفل و رویدادها'}</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </button>
            )}
            {canAccessAdGpo && onNavigateToAdGpo && (
              <button
                type="button"
                onClick={onNavigateToAdGpo}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Server className="w-3.5 h-3.5 text-blue-400" />
                <span>{isEn ? 'GPO Reports' : 'گزارش GPO'}</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </button>
            )}
          </div>
        </div>

        {/* AD Connection & Threshold Controls */}
        <div className={`rounded-xl border p-3.5 space-y-3 ${subSurfaceBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                  savedAdCfg.enabled && savedAdCfg.server
                    ? isLightMode
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : isLightMode
                    ? 'bg-amber-50 border-amber-200 text-amber-700'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {savedAdCfg.enabled && savedAdCfg.server
                    ? `${isEn ? 'Panel AD:' : 'تنظیمات AD پنل:'} ${savedAdCfg.domain || savedAdCfg.server}`
                    : isEn
                    ? 'Panel AD not configured — use custom DC & Admin below'
                    : 'AD پنل تنظیم نشده — اطلاعات DC و ادمین را وارد کنید'}
                </span>
              </div>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ram.useCustomAdminCreds}
                  onChange={(e) =>
                    patchHelpdeskAdComputersRamSnapshot({ useCustomAdminCreds: e.target.checked })
                  }
                  className="rounded border-slate-600 accent-indigo-500"
                />
                <span className={textPrimary}>
                  {isEn ? 'Custom RAM Domain Admin' : 'نام کاربری و رمز ادمین موقت (فقط در RAM)'}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs">
                <span className={textMuted}>{isEn ? 'Inactive >=' : 'غیرفعال بیش از:'}</span>
                <select
                  value={ram.inactiveDays}
                  onChange={(e) =>
                    patchHelpdeskAdComputersRamSnapshot({ inactiveDays: Number(e.target.value) || 90 })
                  }
                  className={`px-2 py-1 rounded-lg border text-xs ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                >
                  <option value={30}>{isEn ? '30 days' : '۳۰ روز'}</option>
                  <option value={60}>{isEn ? '60 days' : '۶۰ روز'}</option>
                  <option value={90}>{isEn ? '90 days' : '۹۰ روز'}</option>
                  <option value={120}>{isEn ? '120 days' : '۱۲۰ روز'}</option>
                  <option value={180}>{isEn ? '180 days' : '۱۸۰ روز'}</option>
                  <option value={365}>{isEn ? '365 days' : '۳۶۵ روز'}</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className={textMuted}>{isEn ? 'Recent:' : 'بازه تغییرات:'}</span>
                <select
                  value={ram.recentDays}
                  onChange={(e) =>
                    patchHelpdeskAdComputersRamSnapshot({ recentDays: Number(e.target.value) || 30 })
                  }
                  className={`px-2 py-1 rounded-lg border text-xs ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                >
                  <option value={7}>{isEn ? '7 days' : '۷ روز'}</option>
                  <option value={14}>{isEn ? '14 days' : '۱۴ روز'}</option>
                  <option value={30}>{isEn ? '30 days' : '۳۰ روز'}</option>
                  <option value={60}>{isEn ? '60 days' : '۶۰ روز'}</option>
                  <option value={90}>{isEn ? '90 days' : '۹۰ روز'}</option>
                </select>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ram.includeSecurityEvents}
                  onChange={(e) =>
                    patchHelpdeskAdComputersRamSnapshot({ includeSecurityEvents: e.target.checked })
                  }
                  className="rounded border-slate-600 accent-indigo-500"
                />
                <span className={textMuted}>
                  {isEn ? 'DC Events (4741/4742/4743)' : 'رویدادهای DC (4741/4742/4743)'}
                </span>
              </label>

              <button
                type="button"
                onClick={() =>
                  patchHelpdeskAdComputersRamSnapshot({ showAdvancedConn: !ram.showAdvancedConn })
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{isEn ? 'Advanced' : 'پیشرفته'}</span>
                {ram.showAdvancedConn ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {data && (
                <>
                  <select
                    value={exportScope}
                    onChange={(e) => setExportScope(e.target.value as AdReportExportScope)}
                    title={isEn ? 'Choose whether exports contain all data or current filtered view' : 'انتخاب محدوده خروجی: کل گزارش یا بر اساس فیلتر فعلی'}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium outline-none cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700'
                        : 'bg-slate-900 border-slate-700 text-slate-200'
                    }`}
                  >
                    <option value="full">{isEn ? 'Scope: Full Report' : 'خروجی: گزارش کلی (همه)'}</option>
                    <option value="filtered">{isEn ? 'Scope: Active Filters' : 'خروجی: بر اساس فیلتر فعلی'}</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{exportScope === 'full' ? (isEn ? 'CSV (Full)' : 'CSV کلی') : isEn ? 'CSV (Filtered)' : 'CSV فیلتر'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintSummary}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isEn ? 'HTML Report' : 'گزارش HTML'}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={wipeHelpdeskAdComputersRamSession}
                title={isEn ? 'Clear results and RAM credentials' : 'پاک‌سازی نتایج و اطلاعات RAM'}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-rose-500/15 hover:text-rose-300'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{isEn ? 'Wipe' : 'پاک‌سازی'}</span>
              </button>

              <button
                type="button"
                disabled={ram.loading}
                onClick={() => void runAdComputersReportFromRam()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold shadow-lg shadow-indigo-600/25 cursor-pointer"
              >
                {ram.loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>
                  {ram.loading
                    ? isEn
                      ? 'Scanning AD...'
                      : 'در حال استعلام از AD...'
                    : isEn
                    ? 'Run Computer Report'
                    : 'تهیه گزارش کامپیوترها'}
                </span>
              </button>
            </div>
          </div>

          {(ram.useCustomAdminCreds || ram.showAdvancedConn) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-700/30">
              {ram.useCustomAdminCreds && (
                <>
                  <div>
                    <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                      {isEn ? 'Domain Admin Username' : 'نام کاربری ادمین دامین'}
                    </label>
                    <input
                      type="text"
                      value={ram.adminUsername}
                      onChange={(e) =>
                        patchHelpdeskAdComputersRamSnapshot({ adminUsername: e.target.value })
                      }
                      placeholder="CORP\\Administrator or admin@corp.local"
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                      {isEn ? 'Domain Admin Password (RAM Only)' : 'رمز عبور ادمین (فقط RAM)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        value={ram.adminPassword}
                        onChange={(e) =>
                          patchHelpdeskAdComputersRamSnapshot({ adminPassword: e.target.value })
                        }
                        placeholder="••••••••"
                        className={`w-full px-3 py-1.5 rounded-lg border text-xs pe-8 ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-slate-700 text-slate-100'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((v) => !v)}
                        className="absolute inset-y-0 end-2 flex items-center text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        {showAdminPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {ram.showAdvancedConn && (
                <>
                  <div>
                    <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                      {isEn ? 'Domain Controller Override' : 'آدرس DC دلخواه (اختیاری)'}
                    </label>
                    <input
                      type="text"
                      value={ram.domainController}
                      onChange={(e) =>
                        patchHelpdeskAdComputersRamSnapshot({ domainController: e.target.value })
                      }
                      placeholder="dc01.corp.local or 192.168.1.10"
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                        LDAP
                      </label>
                      <select
                        value={ram.ldapProtocol}
                        onChange={(e) =>
                          patchHelpdeskAdComputersRamSnapshot({
                            ldapProtocol: e.target.value as 'auto' | 'ldaps' | 'ldap',
                          })
                        }
                        className={`w-full px-2 py-1.5 rounded-lg border text-xs ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-slate-700 text-slate-100'
                        }`}
                      >
                        <option value="auto">Auto</option>
                        <option value="ldaps">LDAPS (636)</option>
                        <option value="ldap">LDAP (389)</option>
                      </select>
                    </div>
                    <div>
                      <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
                        Event Log Transport
                      </label>
                      <select
                        value={ram.winrmProtocol}
                        onChange={(e) =>
                          patchHelpdeskAdComputersRamSnapshot({
                            winrmProtocol: e.target.value as
                              | 'auto'
                              | 'winrm_https'
                              | 'winrm_http'
                              | 'smb_rpc',
                          })
                        }
                        className={`w-full px-2 py-1.5 rounded-lg border text-xs ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-slate-700 text-slate-100'
                        }`}
                      >
                        <option value="auto">Auto (WinRM / SMB)</option>
                        <option value="winrm_https">WinRM HTTPS (5986)</option>
                        <option value="winrm_http">WinRM HTTP (5985)</option>
                        <option value="smb_rpc">SMB/RPC (445)</option>
                      </select>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {ram.error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-start gap-2.5 text-xs text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <div>{isEn ? ram.error : ram.errorFa || ram.error}</div>
          </div>
        )}
      </div>

      {/* Empty State */}
      {!data && !ram.loading && (
        <div className={`rounded-2xl border p-8 text-center space-y-3 ${cardBg}`}>
          <Monitor className="w-10 h-10 mx-auto text-indigo-400 opacity-80" />
          <h2 className={`text-base font-bold ${textPrimary}`}>
            {isEn ? 'Ready to Collect Active Directory Computer Reports' : 'آماده تهیه گزارش کامپیوترهای اکتیو دایرکتوری'}
          </h2>
          <p className={`text-xs max-w-2xl mx-auto leading-relaxed ${textMuted}`}>
            {isEn
              ? 'Click "Run Computer Report" to inventory all domain-joined computers, count Windows 10 vs Windows 11 endpoints, identify long-inactive machines, and inspect recently created, modified, and deleted systems.'
              : 'روی دکمه «تهیه گزارش کامپیوترها» کلیک کنید تا آمار سیستم‌های عضو دامین، تعداد Windows 10 و Windows 11، سیستم‌های غیرفعال و کامپیوترهای اضافه‌شده، تغییریافته یا حذف‌شده نمایش داده شود.'}
          </p>
        </div>
      )}

      {/* Report Content */}
      {data && (
        <>
          {/* Connection & Notes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className={`rounded-xl border p-3 text-xs flex items-start gap-2.5 ${cardBg}`}>
              <Server className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className={`font-semibold ${textPrimary}`}>
                  {isEn ? 'Domain Controller:' : 'دامین کنترلر متصل:'}{' '}
                  <span dir="ltr" className="font-mono text-indigo-400">
                    {data.connectionInfo.domainController}
                  </span>{' '}
                  ({data.connectionInfo.ldapMethod.toUpperCase()}:{data.connectionInfo.ldapPort})
                </div>
                <div className={textMuted}>
                  {isEn ? data.connectionInfo.deletedObjectsNoteEn : data.connectionInfo.deletedObjectsNoteFa}
                </div>
              </div>
            </div>
            <div className={`rounded-xl border p-3 text-xs flex items-start gap-2.5 ${cardBg}`}>
              <Clock className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className={`font-semibold ${textPrimary}`}>
                  {isEn ? 'Computer Lifecycle Security Events:' : 'منبع رویدادهای ایجاد/تغییر/حذف کامپیوتر:'}{' '}
                  <span className="font-mono text-cyan-400">{data.connectionInfo.eventLogTransport}</span>
                </div>
                <div className={textMuted}>
                  {isEn ? data.connectionInfo.eventLogNoteEn : data.connectionInfo.eventLogNoteFa}
                </div>
              </div>
            </div>
          </div>

          {/* Primary KPI Cards (answering domain count, Win10 vs Win11, inactive, created, modified, deleted, workstations) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            {[
              {
                key: 'all' as HelpdeskAdComputersSubTab,
                title: isEn ? 'Domain Computers' : 'کل سیستم‌های دامین',
                value: data.summary.totalComputers,
                sub: isEn
                  ? `${data.summary.enabledComputers} enabled / ${data.summary.disabledComputers} disabled`
                  : `${data.summary.enabledComputers} فعال / ${data.summary.disabledComputers} غیرفعال`,
                icon: Monitor,
                color: 'text-indigo-400',
              },
              {
                key: 'all' as HelpdeskAdComputersSubTab,
                title: 'Windows 11',
                value: data.summary.windows11Count,
                sub: data.summary.totalComputers
                  ? `${Math.round((data.summary.windows11Count / data.summary.totalComputers) * 100)}%`
                  : '0%',
                icon: Laptop,
                color: 'text-blue-400',
                osQuick: 'windows_11',
              },
              {
                key: 'all' as HelpdeskAdComputersSubTab,
                title: 'Windows 10',
                value: data.summary.windows10Count,
                sub: data.summary.totalComputers
                  ? `${Math.round((data.summary.windows10Count / data.summary.totalComputers) * 100)}%`
                  : '0%',
                icon: Cpu,
                color: 'text-cyan-400',
                osQuick: 'windows_10',
              },
              {
                key: 'workstations' as HelpdeskAdComputersSubTab,
                title: isEn ? 'Workstations' : 'ورک‌استیشن‌ها',
                value: data.summary.workstationCount,
                sub: isEn
                  ? `${data.summary.computersWithIdentifiedUserCount ?? data.allComputers.filter((c) => c.primaryUserSam).length} users matched • ${data.summary.serverCount} srv`
                  : `${data.summary.computersWithIdentifiedUserCount ?? data.allComputers.filter((c) => c.primaryUserSam).length} با کاربر مشخص • ${data.summary.serverCount} سرور`,
                icon: HardDrive,
                color: 'text-sky-400',
              },
              {
                key: 'inactive' as HelpdeskAdComputersSubTab,
                title: isEn ? `Inactive >=${data.inactiveDaysThreshold}d` : `غیرفعال ≥${data.inactiveDaysThreshold} روز`,
                value: data.summary.inactiveCount,
                sub: isEn
                  ? `${data.summary.neverLoggedOnCount} never logged on`
                  : `${data.summary.neverLoggedOnCount} بدون لاگین`,
                icon: AlertTriangle,
                color: 'text-amber-400',
              },
              {
                key: 'created' as HelpdeskAdComputersSubTab,
                title: isEn ? `Created (${data.recentDaysThreshold}d)` : `جدید (${data.recentDaysThreshold} روز)`,
                value: data.summary.recentlyCreatedCount,
                sub: isEn ? 'Recently added' : 'اخیراً اضافه‌شده',
                icon: PlusCircle,
                color: 'text-emerald-400',
              },
              {
                key: 'modified' as HelpdeskAdComputersSubTab,
                title: isEn ? `Modified (${data.recentDaysThreshold}d)` : `تغییریافته (${data.recentDaysThreshold} روز)`,
                value: data.summary.recentlyModifiedCount,
                sub: isEn ? 'Recently changed' : 'تغییر داده‌شده',
                icon: Edit3,
                color: 'text-orange-400',
              },
              {
                key: 'deleted' as HelpdeskAdComputersSubTab,
                title: isEn ? 'Deleted Computers' : 'حذف‌شده',
                value: data.summary.recentlyDeletedCount,
                sub: isEn ? 'AD Recycle Bin / 4743' : 'Recycle Bin / 4743',
                icon: Trash2,
                color: 'text-rose-400',
              },
            ].map((kpi, idx) => (
              <button
                key={`${kpi.title}-${idx}`}
                type="button"
                onClick={() => {
                  patchHelpdeskAdComputersRamSnapshot({ activeSubTab: kpi.key });
                  if (kpi.osQuick) {
                    setTimeout(() => setOsFilter(kpi.osQuick!), 0);
                  }
                }}
                className={`rounded-xl border p-3 text-start transition hover:border-indigo-500/50 cursor-pointer ${cardBg}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-medium ${textMuted}`}>{kpi.title}</span>
                  <kpi.icon className={`w-4 h-4 ${kpi.color}`} />
                </div>
                <div className={`text-xl font-bold mt-1 ${textPrimary}`}>{kpi.value}</div>
                <div className={`text-[10px] mt-0.5 truncate ${textMuted}`}>{kpi.sub}</div>
              </button>
            ))}
          </div>

          {/* OS Version Breakdown Panel */}
          {data.osBreakdown.length > 0 && (
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-blue-400" />
                  <h2 className={`text-sm font-bold ${textPrimary}`}>
                    {isEn
                      ? 'Operating System Breakdown (Windows 10 / Windows 11 / Servers)'
                      : 'تفکیک سیستم‌عامل‌ها (Windows 10 / Windows 11 / Windows Server)'}
                  </h2>
                </div>
                <span className={`text-[11px] ${textMuted}`}>
                  {isEn
                    ? `Win 11: ${data.summary.windows11Count} • Win 10: ${data.summary.windows10Count} • Server: ${data.summary.windowsServerCount} • Legacy/Other: ${
                        data.summary.legacyWindowsCount + data.summary.otherOsCount
                      }`
                    : `Windows 11: ${data.summary.windows11Count} • Windows 10: ${data.summary.windows10Count} • سرور: ${data.summary.windowsServerCount} • سایر: ${
                        data.summary.legacyWindowsCount + data.summary.otherOsCount
                      }`}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {data.osBreakdown.slice(0, 9).map((osItem) => {
                  const pct =
                    data.summary.totalComputers > 0
                      ? Math.max(2, Math.round((osItem.count / data.summary.totalComputers) * 100))
                      : 0;
                  const barColor =
                    osItem.family === 'windows_11'
                      ? 'bg-blue-500'
                      : osItem.family === 'windows_10'
                      ? 'bg-cyan-500'
                      : osItem.family === 'windows_server'
                      ? 'bg-indigo-500'
                      : osItem.family === 'windows_legacy'
                      ? 'bg-amber-500'
                      : 'bg-slate-500';
                  return (
                    <button
                      key={`${osItem.family}-${osItem.label}`}
                      type="button"
                      onClick={() => {
                        patchHelpdeskAdComputersRamSnapshot({ activeSubTab: 'all' });
                        setTimeout(() => setOsFilter(osItem.family), 0);
                      }}
                      className={`rounded-xl border p-2.5 text-start transition hover:border-indigo-500/50 cursor-pointer ${subSurfaceBg}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`font-semibold truncate ${textPrimary}`} title={osItem.label}>
                          {osItem.label}
                        </span>
                        <span className="font-mono font-bold text-indigo-400 shrink-0">
                          {osItem.count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-700/30 mt-2 overflow-hidden">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub-Tabs & Main Report Table */}
          <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-700/30 pb-3">
              {(
                [
                  {
                    id: 'all',
                    label: isEn ? 'All Computers' : 'همه کامپیوترها (All)',
                    count: data.summary.totalComputers,
                    icon: Monitor,
                  },
                  {
                    id: 'inactive',
                    label: isEn ? 'Inactive Computers' : 'کامپیوترهای غیرفعال (Inactive)',
                    count: data.summary.inactiveCount,
                    icon: AlertTriangle,
                  },
                  {
                    id: 'created',
                    label: isEn ? 'Recently Created' : 'اخیراً اضافه‌شده (Created)',
                    count: data.summary.recentlyCreatedCount,
                    icon: PlusCircle,
                  },
                  {
                    id: 'modified',
                    label: isEn ? 'Recently Modified' : 'تغییر داده‌شده (Modified)',
                    count: data.summary.recentlyModifiedCount,
                    icon: Edit3,
                  },
                  {
                    id: 'deleted',
                    label: isEn ? 'Recently Deleted' : 'حذف‌شده (Deleted)',
                    count: data.summary.recentlyDeletedCount,
                    icon: Trash2,
                  },
                  {
                    id: 'workstations',
                    label: isEn ? 'Workstation Computers' : 'ورک‌استیشن‌ها (Workstations)',
                    count: data.summary.workstationCount,
                    icon: Laptop,
                  },
                ] as const
              ).map((tab) => {
                const active = ram.activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => patchHelpdeskAdComputersRamSnapshot({ activeSubTab: tab.id })}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/20'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <tab.icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-700/40 text-slate-300'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[230px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={
                    isEn
                      ? 'Search computer name, user, DNS, OS, OU path...'
                      : 'جستجو بر اساس نام کامپیوتر، کاربر، DNS، سیستم‌عامل یا OU...'
                  }
                  className={`w-full ps-9 pe-3 py-1.5 rounded-xl border text-xs ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-950/70 border-slate-700 text-slate-100'
                  }`}
                />
              </div>

              {ram.activeSubTab !== 'deleted' && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={osFilter}
                    onChange={(e) => {
                      setOsFilter(e.target.value);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-slate-700 text-slate-100'
                    }`}
                  >
                    <option value="all">{isEn ? 'All OS Versions' : 'همه سیستم‌عامل‌ها'}</option>
                    <option value="windows_11">Windows 11</option>
                    <option value="windows_10">Windows 10</option>
                    <option value="windows_server">Windows Server</option>
                    <option value="windows_legacy">{isEn ? 'Legacy Windows' : 'ویندوز قدیمی'}</option>
                    <option value="other_os">{isEn ? 'Other OS' : 'سایر سیستم‌عامل‌ها'}</option>
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as 'all' | 'enabled' | 'disabled');
                      setPage(1);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-slate-700 text-slate-100'
                    }`}
                  >
                    <option value="all">{isEn ? 'All States' : 'همه وضعیت‌ها'}</option>
                    <option value="enabled">{isEn ? 'Enabled Only' : 'فقط فعال (Enabled)'}</option>
                    <option value="disabled">{isEn ? 'Disabled Only' : 'فقط غیرفعال (Disabled)'}</option>
                  </select>

                  <select
                    value={userFilter}
                    onChange={(e) => {
                      setUserFilter(e.target.value as 'all' | 'identified' | 'unknown');
                      setPage(1);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-slate-700 text-slate-100'
                    }`}
                  >
                    <option value="all">{isEn ? 'All Users' : 'همه کاربران'}</option>
                    <option value="identified">{isEn ? 'With Identified User' : 'دارای کاربر مشخص'}</option>
                    <option value="unknown">{isEn ? 'Unknown User Only' : 'بدون کاربر مشخص'}</option>
                  </select>
                </div>
              )}
            </div>

            {/* Active Sub-Tab Body */}
            {ram.activeSubTab === 'all' && renderComputerTable(filteredAll, 'all')}
            {ram.activeSubTab === 'inactive' && renderComputerTable(filteredInactive, 'inactive')}
            {ram.activeSubTab === 'workstations' &&
              renderComputerTable(filteredWorkstations, 'workstations')}

            {ram.activeSubTab === 'created' && (
              <div className="space-y-4">
                {renderComputerTable(filteredCreated, 'created')}
                {renderEventsStrip(
                  relevantEvents,
                  'Event 4741 Audit Trail (Computer Created)',
                  'سابقه رویداد 4741 (ایجاد حساب کامپیوتر)'
                )}
              </div>
            )}

            {ram.activeSubTab === 'modified' && (
              <div className="space-y-4">
                {renderComputerTable(filteredModified, 'modified')}
                {renderEventsStrip(
                  relevantEvents,
                  'Event 4742 Audit Trail (Computer Modified)',
                  'سابقه رویداد 4742 (تغییر حساب کامپیوتر)'
                )}
              </div>
            )}

            {ram.activeSubTab === 'deleted' && (
              <div className="space-y-4">
                {filteredDeleted.length === 0 ? (
                  <div className={`rounded-xl border p-8 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                    {isEn
                      ? 'No deleted computers found in AD Recycle Bin / Deleted Objects or Security Event 4743.'
                      : 'هیچ کامپیوتر حذف‌شده‌ای در AD Deleted Objects یا رویداد 4743 یافت نشد.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-700/30">
                    <table className="w-full text-xs">
                      <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-950/70 text-slate-300'}>
                        <tr>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Computer Name' : 'نام کامپیوتر'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">OS</th>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Last Known Parent' : 'آخرین OU قبل از حذف'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Deleted At' : 'زمان حذف'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Deleted By' : 'حذف‌کننده'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Detection Source' : 'منبع تشخیص'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/25">
                        {filteredDeleted.slice(pageStart, pageEnd).map((d: AdComputerDeletedItem, idx) => (
                          <tr
                            key={`${d.samAccountName}-${d.dn}-${idx}`}
                            className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'}
                          >
                            <td className="px-3 py-2.5">
                              <div className={`font-bold ${textPrimary}`}>{d.name}</div>
                              <div dir="ltr" className={`font-mono text-[10px] ${textMuted}`}>
                                {d.samAccountName}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">{d.operatingSystem || '—'}</td>
                            <td className="px-3 py-2.5 font-mono text-[11px]" dir="ltr">
                              {d.lastKnownParent || d.dn || '—'}
                            </td>
                            <td className="px-3 py-2.5">{formatDateDisplay(d.deletedAt, isEn)}</td>
                            <td className="px-3 py-2.5 font-semibold text-rose-400" dir="ltr">
                              {d.deletedBy || '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-semibold">
                                {d.source === 'both'
                                  ? 'Recycle Bin + Event 4743'
                                  : d.source === 'security_event_4743'
                                  ? 'Security Event 4743'
                                  : 'AD Deleted Objects'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {renderEventsStrip(
                  relevantEvents,
                  'Event 4743 / 5141 Audit Trail (Computer Deleted)',
                  'سابقه رویداد 4743 / 5141 (حذف کامپیوتر از دامین)'
                )}
              </div>
            )}

            {/* Pagination Footer */}
            {activeListCount > PAGE_SIZE && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-700/25 text-xs">
                <span className={textMuted}>
                  {isEn
                    ? `Showing ${pageStart + 1}-${Math.min(pageEnd, activeListCount)} of ${activeListCount}`
                    : `نمایش ${pageStart + 1} تا ${Math.min(pageEnd, activeListCount)} از ${activeListCount}`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700'
                        : 'bg-slate-900 border-slate-700 text-slate-200'
                    }`}
                  >
                    {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <span className={`px-2 font-mono ${textPrimary}`}>
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700'
                        : 'bg-slate-900 border-slate-700 text-slate-200'
                    }`}
                  >
                    {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
