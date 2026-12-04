import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  FileCode2,
  ShieldAlert,
  ShieldCheck,
  Search,
  RefreshCw,
  Download,
  Printer,
  Server,
  Eye,
  EyeOff,
  Eraser,
  ChevronLeft,
  ChevronRight,
  FolderTree,
  PlusCircle,
  Edit3,
  Trash2,
  Link2,
  Link2Off,
  Database,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Lock,
  Clock,
  Layers,
} from 'lucide-react';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import {
  AdGpoDeletedItem,
  AdGpoEventLogItem,
  AdGpoItem,
  AdGpoOuLinkItem,
  AdGpoStatusType,
} from '../services/api';
import {
  AdReportExportScope,
  buildAdGpoHtmlReport,
} from '../utils/adReportsHtmlExport';
import {
  HelpdeskAdGpoSubTab,
  bindHelpdeskAdGpoRamOwner,
  getHelpdeskAdGpoRamSnapshot,
  patchHelpdeskAdGpoRamSnapshot,
  runAdGpoReportFromRam,
  subscribeHelpdeskAdGpoRam,
  wipeHelpdeskAdGpoRamSession,
} from '../services/helpdeskAdGpoRamSession';
import { loadActiveDirectoryConfig, isTabAllowed } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';

interface HelpDeskAdGpoViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToAdAudit?: () => void;
  onNavigateToAdInvestigator?: () => void;
  onNavigateToAdComputers?: () => void;
}

const PAGE_SIZE = 25;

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

function gpoStatusLabel(status: AdGpoStatusType | 'missing_or_deleted', isEn: boolean): {
  text: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
} {
  switch (status) {
    case 'enabled':
      return {
        text: isEn ? 'Enabled (Computer + User)' : 'فعال (Computer + User)',
        tone: 'emerald',
      };
    case 'user_disabled':
      return {
        text: isEn ? 'User Settings Disabled' : 'تنظیمات User غیرفعال',
        tone: 'amber',
      };
    case 'computer_disabled':
      return {
        text: isEn ? 'Computer Settings Disabled' : 'تنظیمات Computer غیرفعال',
        tone: 'amber',
      };
    case 'all_disabled':
      return {
        text: isEn ? 'All Settings Disabled' : 'کاملاً غیرفعال',
        tone: 'slate',
      };
    case 'missing_or_deleted':
      return {
        text: isEn ? 'Missing / Deleted GPO' : 'GPO حذف‌شده / ناموجود',
        tone: 'rose',
      };
  }
}

export const HelpDeskAdGpoView: React.FC<HelpDeskAdGpoViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToAdAudit,
  onNavigateToAdInvestigator,
  onNavigateToAdComputers,
}) => {
  const ram = useSyncExternalStore(
    subscribeHelpdeskAdGpoRam,
    getHelpdeskAdGpoRamSnapshot,
    getHelpdeskAdGpoRamSnapshot
  );

  useEffect(() => {
    bindHelpdeskAdGpoRamOwner(currentUser?.id || currentUser?.username || null);
  }, [currentUser?.id, currentUser?.username]);

  const savedAdCfg = useMemo(() => loadActiveDirectoryConfig(), []);
  const canAccessAdGpo =
    isUserSuperAdmin(currentUser, effectivePolicy) ||
    isUserDomainAdmin(currentUser) ||
    isTabAllowed('helpdesk-ad-gpo', effectivePolicy, currentUser);

  const canAccessAdAudit =
    isUserSuperAdmin(currentUser, effectivePolicy) ||
    isUserDomainAdmin(currentUser) ||
    isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);

  const canAccessAdInvestigator =
    isUserSuperAdmin(currentUser, effectivePolicy) ||
    isUserDomainAdmin(currentUser) ||
    isTabAllowed('helpdesk-ad-investigator', effectivePolicy, currentUser);

  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [ouLinkFilter, setOuLinkFilter] = useState<'all' | 'enforced' | 'disabled_links' | 'block_inheritance' | 'orphaned'>('all');
  const [onlyUnlinkedAllTab, setOnlyUnlinkedAllTab] = useState(false);
  const [exportScope, setExportScope] = useState<AdReportExportScope>('full');
  const [expandedGuid, setExpandedGuid] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
    setSearchQuery('');
    setStatusFilter('all');
    setOuLinkFilter('all');
    setOnlyUnlinkedAllTab(false);
    setExpandedGuid(null);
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

  const filterGpoList = useCallback(
    (items: AdGpoItem[]) => {
      return items.filter((g) => {
        if (onlyUnlinkedAllTab && ram.activeSubTab === 'all' && g.linkedOuCount > 0) return false;
        if (statusFilter !== 'all' && g.gpoStatus !== statusFilter) return false;
        if (!qLower) return true;
        return (
          g.displayName.toLowerCase().includes(qLower) ||
          g.guid.toLowerCase().includes(qLower) ||
          g.description.toLowerCase().includes(qLower) ||
          g.owner.toLowerCase().includes(qLower) ||
          g.linkedTargets.some((t) => t.ouBreadcrumb.toLowerCase().includes(qLower) || t.containerDn.toLowerCase().includes(qLower))
        );
      });
    },
    [onlyUnlinkedAllTab, qLower, ram.activeSubTab, statusFilter]
  );

  const filteredAllGpos = useMemo(() => filterGpoList(data?.allGpos || []), [data?.allGpos, filterGpoList]);
  const filteredNewGpos = useMemo(() => filterGpoList(data?.newGpos || []), [data?.newGpos, filterGpoList]);
  const filteredModifiedGpos = useMemo(() => filterGpoList(data?.modifiedGpos || []), [data?.modifiedGpos, filterGpoList]);

  const filteredDeletedGpos = useMemo(() => {
    const items = data?.deletedGpos || [];
    if (!qLower) return items;
    return items.filter(
      (d) =>
        d.displayName.toLowerCase().includes(qLower) ||
        d.guid.toLowerCase().includes(qLower) ||
        d.deletedBy.toLowerCase().includes(qLower) ||
        d.lastKnownParent.toLowerCase().includes(qLower)
    );
  }, [data?.deletedGpos, qLower]);

  const filteredOuLinks = useMemo(() => {
    const items = data?.ouLinks || [];
    return items.filter((l) => {
      if (ouLinkFilter === 'enforced' && !l.enforced) return false;
      if (ouLinkFilter === 'disabled_links' && l.linkEnabled) return false;
      if (ouLinkFilter === 'block_inheritance' && !l.blockInheritance) return false;
      if (ouLinkFilter === 'orphaned' && !l.isOrphanedLink) return false;
      if (!qLower) return true;
      return (
        l.gpoDisplayName.toLowerCase().includes(qLower) ||
        l.gpoGuid.toLowerCase().includes(qLower) ||
        l.ouBreadcrumb.toLowerCase().includes(qLower) ||
        l.containerDn.toLowerCase().includes(qLower)
      );
    });
  }, [data?.ouLinks, ouLinkFilter, qLower]);

  const relevantAuditEvents = useMemo(() => {
    const evts = data?.gpoAuditEvents || [];
    const byTab =
      ram.activeSubTab === 'new'
        ? evts.filter((e) => e.action === 'created')
        : ram.activeSubTab === 'modified'
        ? evts.filter((e) => e.action === 'modified' || e.action === 'moved_or_restored')
        : ram.activeSubTab === 'deleted'
        ? evts.filter((e) => e.action === 'deleted')
        : evts;
    if (!qLower) return byTab;
    return byTab.filter(
      (e) =>
        e.gpoDisplayName.toLowerCase().includes(qLower) ||
        e.gpoGuid.toLowerCase().includes(qLower) ||
        e.actor.toLowerCase().includes(qLower) ||
        e.objectDn.toLowerCase().includes(qLower) ||
        e.attributeName.toLowerCase().includes(qLower)
    );
  }, [data?.gpoAuditEvents, qLower, ram.activeSubTab]);

  const activeTotalCount = useMemo(() => {
    switch (ram.activeSubTab) {
      case 'all':
        return filteredAllGpos.length;
      case 'new':
        return filteredNewGpos.length;
      case 'modified':
        return filteredModifiedGpos.length;
      case 'deleted':
        return filteredDeletedGpos.length;
      case 'ou_links':
        return filteredOuLinks.length;
    }
  }, [
    filteredAllGpos.length,
    filteredDeletedGpos.length,
    filteredModifiedGpos.length,
    filteredNewGpos.length,
    filteredOuLinks.length,
    ram.activeSubTab,
  ]);

  const totalPages = Math.max(1, Math.ceil(activeTotalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageEnd = pageStart + PAGE_SIZE;

  const handleExportActiveTabCsv = useCallback(() => {
    if (!data) return;
    const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let headers: string[] = [];
    let rows: string[][] = [];

    if (exportScope === 'full') {
      headers = [
        'Display Name',
        'GUID',
        'Status',
        'Computer Version',
        'User Version',
        'Linked OUs Count',
        'Linked OUs List',
        'Is New',
        'Is Modified',
        'When Created',
        'When Changed',
        'Owner',
        'SYSVOL Path',
      ];
      rows = data.allGpos.map((g) => [
        g.displayName,
        g.guid,
        g.gpoStatus,
        String(g.computerVersion),
        String(g.userVersion),
        String(g.linkedOuCount),
        g.linkedTargets.map((t) => t.ouBreadcrumb).join(' | '),
        g.isNew ? 'Yes' : 'No',
        g.isModified ? 'Yes' : 'No',
        g.whenCreated || '',
        g.whenChanged || '',
        g.owner || '',
        g.gpcFileSysPath || '',
      ]);
    } else if (ram.activeSubTab === 'all' || ram.activeSubTab === 'new' || ram.activeSubTab === 'modified') {
      const list =
        ram.activeSubTab === 'new'
          ? filteredNewGpos
          : ram.activeSubTab === 'modified'
          ? filteredModifiedGpos
          : filteredAllGpos;
      headers = [
        'Display Name',
        'GUID',
        'Status',
        'Computer Version',
        'User Version',
        'Linked OUs',
        'Linked OUs List',
        'When Created',
        'When Changed',
        'Owner',
        'SYSVOL Path',
      ];
      rows = list.map((g) => [
        g.displayName,
        g.guid,
        g.gpoStatus,
        String(g.computerVersion),
        String(g.userVersion),
        String(g.linkedOuCount),
        g.linkedTargets.map((t) => t.ouBreadcrumb).join(' | '),
        g.whenCreated || '',
        g.whenChanged || '',
        g.owner || '',
        g.gpcFileSysPath || '',
      ]);
    } else if (ram.activeSubTab === 'deleted') {
      headers = ['Display Name', 'GUID', 'Deleted At', 'Deleted By', 'Last Known Parent', 'Source'];
      rows = filteredDeletedGpos.map((d) => [
        d.displayName,
        d.guid,
        d.deletedAt || d.whenChanged || '',
        d.deletedBy || '',
        d.lastKnownParent || '',
        d.source,
      ]);
    } else {
      headers = [
        'Container Type',
        'OU / Container',
        'Container DN',
        'Block Inheritance',
        'Link Order',
        'GPO Name',
        'GPO GUID',
        'Link Enabled',
        'Enforced',
        'GPO Status',
        'Orphaned',
      ];
      rows = filteredOuLinks.map((l) => [
        l.containerType,
        l.ouBreadcrumb,
        l.containerDn,
        l.blockInheritance ? 'Yes' : 'No',
        String(l.linkOrder),
        l.gpoDisplayName,
        l.gpoGuid,
        l.linkEnabled ? 'Enabled' : 'Disabled',
        l.enforced ? 'Enforced' : 'No',
        l.gpoStatus,
        l.isOrphanedLink ? 'Yes' : 'No',
      ]);
    }

    const csv = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad-gpo-${exportScope === 'full' ? 'full' : `${ram.activeSubTab}-filtered`}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [
    data,
    exportScope,
    filteredAllGpos,
    filteredDeletedGpos,
    filteredModifiedGpos,
    filteredNewGpos,
    filteredOuLinks,
    ram.activeSubTab,
  ]);

  const handlePrintSummaryHtml = useCallback(() => {
    if (!data) return;
    const filterParts: string[] = [];
    if (exportScope === 'filtered') {
      filterParts.push(isEn ? `Tab: ${ram.activeSubTab}` : `تب: ${ram.activeSubTab}`);
      if (qLower) filterParts.push(isEn ? `Search: "${searchQuery.trim()}"` : `جستجو: «${searchQuery.trim()}»`);
      if (statusFilter !== 'all') filterParts.push(`Status: ${statusFilter}`);
      if (onlyUnlinkedAllTab && ram.activeSubTab === 'all') filterParts.push('Unlinked Only');
      if (ouLinkFilter !== 'all' && ram.activeSubTab === 'ou_links') filterParts.push(`OU Filter: ${ouLinkFilter}`);
    } else {
      filterParts.push(
        isEn
          ? 'Includes all GPOs, New/Modified/Deleted policies, full OU link matrix & audit events'
          : 'شامل تمام GPOها، سیاست‌های جدید/تغییریافته/حذف‌شده، ماتریس کامل لینک‌های OU و رویدادها'
      );
    }

    const html = buildAdGpoHtmlReport({
      data,
      scope: exportScope,
      activeSubTab: ram.activeSubTab,
      filteredItems: {
        all: filteredAllGpos,
        new: filteredNewGpos,
        modified: filteredModifiedGpos,
        deleted: filteredDeletedGpos,
        ouLinks: filteredOuLinks,
        events: relevantAuditEvents,
      },
      filterSummaryText: filterParts.join(' • '),
      isEn,
      isLightMode,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad-gpo-${exportScope === 'full' ? 'full' : `${ram.activeSubTab}-filtered`}-${new Date()
      .toISOString()
      .slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }, [
    data,
    exportScope,
    filteredAllGpos,
    filteredDeletedGpos,
    filteredModifiedGpos,
    filteredNewGpos,
    filteredOuLinks,
    isEn,
    isLightMode,
    onlyUnlinkedAllTab,
    ouLinkFilter,
    qLower,
    ram.activeSubTab,
    relevantAuditEvents,
    searchQuery,
    statusFilter,
  ]);

  const subTabs: Array<{
    id: HelpdeskAdGpoSubTab;
    labelEn: string;
    labelFa: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    {
      id: 'all',
      labelEn: 'All GPOs',
      labelFa: 'فهرست تمام GPOها',
      icon: Layers,
      count: data?.summary.totalGpos,
    },
    {
      id: 'new',
      labelEn: 'New GPOs',
      labelFa: 'GPOهای جدید',
      icon: PlusCircle,
      count: data?.summary.newGposCount,
    },
    {
      id: 'modified',
      labelEn: 'Modified GPOs',
      labelFa: 'GPOهای تغییر داده‌شده',
      icon: Edit3,
      count: data?.summary.modifiedGposCount,
    },
    {
      id: 'deleted',
      labelEn: 'Deleted GPOs',
      labelFa: 'GPOهای حذف‌شده',
      icon: Trash2,
      count: data?.summary.deletedGposCount,
    },
    {
      id: 'ou_links',
      labelEn: 'GPOs Linked to OUs',
      labelFa: 'GPOهای متصل به OUها',
      icon: Link2,
      count: data?.summary.totalLinksCount,
    },
  ];

  if (!canAccessAdGpo) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10" dir={isEn ? 'ltr' : 'rtl'}>
        <div className={`rounded-2xl border p-8 text-center max-w-2xl mx-auto space-y-3 ${cardBg}`}>
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn
              ? 'Access Denied — Group Policy (GPO) Reports'
              : 'عدم دسترسی — گزارش Group Policy (GPO)'}
          </h2>
          <p className={`text-xs leading-relaxed ${textMuted}`}>
            {isEn
              ? 'Your PostgreSQL RBAC access policy does not grant permission to view Group Policy (GPO) Reports (canViewHelpdeskAdGpo).'
              : 'پالیسی دسترسی فعلی شما فاقد مجوز مشاهده صفحه گزارش Group Policy (GPO) (canViewHelpdeskAdGpo) است.'}
          </p>
        </div>
      </div>
    );
  }

  const renderStatusPill = (status: AdGpoStatusType | 'missing_or_deleted') => {
    const info = gpoStatusLabel(status, isEn);
    const cls =
      info.tone === 'emerald'
        ? isLightMode
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : info.tone === 'amber'
        ? isLightMode
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : info.tone === 'rose'
        ? isLightMode
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        : isLightMode
        ? 'bg-slate-100 text-slate-700 border-slate-300'
        : 'bg-slate-800 text-slate-300 border-slate-700';
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${cls}`}>
        {info.text}
      </span>
    );
  };

  const renderGpoTable = (items: AdGpoItem[], mode: 'all' | 'new' | 'modified') => {
    const slice = items.slice(pageStart, pageEnd);
    if (items.length === 0) {
      return (
        <div className={`rounded-xl border p-8 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
          {mode === 'new'
            ? isEn
              ? `No new GPOs were created in the last ${data?.lookbackDays || ram.lookbackDays} day(s).`
              : `در ${data?.lookbackDays || ram.lookbackDays} روز اخیر هیچ GPO جدیدی ایجاد نشده است.`
            : mode === 'modified'
            ? isEn
              ? `No GPOs were modified in the last ${data?.lookbackDays || ram.lookbackDays} day(s).`
              : `در ${data?.lookbackDays || ram.lookbackDays} روز اخیر هیچ GPO تغییر داده نشده است.`
            : isEn
            ? 'No GPOs match your current filter.'
            : 'هیچ GPO مطابق با فیلتر فعلی یافت نشد.'}
        </div>
      );
    }

    return (
      <div className="overflow-x-auto rounded-xl border border-slate-700/30">
        <table className="w-full text-xs">
          <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-950/70 text-slate-300'}>
            <tr>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'GPO Name & GUID' : 'نام GPO و GUID'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Status' : 'وضعیت'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Versions (Comp / User)' : 'نسخه (کامپیوتر / کاربر)'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Linked OUs' : 'OUهای متصل'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Created' : 'زمان ایجاد'}</th>
              <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Last Modified' : 'آخرین تغییر'}</th>
              <th className="px-3 py-2.5 text-center font-bold">{isEn ? 'Details' : 'جزئیات'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/25">
            {slice.map((g) => {
              const isOpen = expandedGuid === g.guid;
              return (
                <React.Fragment key={g.guid}>
                  <tr className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`font-bold ${textPrimary}`}>{g.displayName}</span>
                        {g.isNew && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                            {isEn ? 'NEW' : 'جدید'}
                          </span>
                        )}
                        {g.modifiedAfterCreation && g.isModified && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-bold">
                            {isEn ? 'MODIFIED' : 'تغییریافته'}
                          </span>
                        )}
                      </div>
                      <div dir="ltr" className={`font-mono text-[10px] mt-0.5 ${textMuted}`}>
                        {g.guid}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">{renderStatusPill(g.gpoStatus)}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]" dir="ltr">
                      <span className={textPrimary}>
                        C:{g.computerVersion} / U:{g.userVersion}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {g.linkedOuCount > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 font-semibold">
                          <Link2 className="w-3 h-3" />
                          {g.linkedOuCount}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-400 border border-slate-500/30 font-medium">
                          <Link2Off className="w-3 h-3" />
                          {isEn ? 'Unlinked' : 'بدون لینک'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className={textPrimary}>{formatDateDisplay(g.whenCreated, isEn)}</div>
                      {g.createdDaysAgo !== null && (
                        <div className={`text-[10px] ${textMuted}`}>
                          {isEn ? `${g.createdDaysAgo}d ago` : `${g.createdDaysAgo} روز پیش`}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className={textPrimary}>{formatDateDisplay(g.whenChanged, isEn)}</div>
                      {g.changedDaysAgo !== null && (
                        <div className={`text-[10px] ${textMuted}`}>
                          {isEn ? `${g.changedDaysAgo}d ago` : `${g.changedDaysAgo} روز پیش`}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => setExpandedGuid(isOpen ? null : g.guid)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {isOpen ? (isEn ? 'Hide' : 'بستن') : isEn ? 'Inspect' : 'بررسی'}
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className={isLightMode ? 'bg-slate-50/90' : 'bg-slate-950/70'}>
                      <td colSpan={7} className="px-4 py-3 space-y-2">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <span className={`font-semibold ${textMuted}`}>DN: </span>
                            <span dir="ltr" className={`font-mono break-all ${textPrimary}`}>
                              {g.dn}
                            </span>
                          </div>
                          <div>
                            <span className={`font-semibold ${textMuted}`}>SYSVOL: </span>
                            <span dir="ltr" className={`font-mono break-all ${textPrimary}`}>
                              {g.gpcFileSysPath || '—'}
                            </span>
                          </div>
                          {g.owner && (
                            <div>
                              <span className={`font-semibold ${textMuted}`}>{isEn ? 'Owner: ' : 'مالک: '}</span>
                              <span className={textPrimary}>{g.owner}</span>
                            </div>
                          )}
                          {g.wmiFilter && (
                            <div>
                              <span className={`font-semibold ${textMuted}`}>{isEn ? 'WMI Filter: ' : 'فیلتر WMI: '}</span>
                              <span className={textPrimary}>{g.wmiFilter}</span>
                            </div>
                          )}
                          {g.description && (
                            <div className="md:col-span-2">
                              <span className={`font-semibold ${textMuted}`}>{isEn ? 'Description: ' : 'توضیحات: '}</span>
                              <span className={textPrimary}>{g.description}</span>
                            </div>
                          )}
                        </div>

                        {g.linkedTargets.length > 0 && (
                          <div className="pt-2 border-t border-slate-700/25">
                            <div className={`text-[11px] font-bold mb-1.5 ${textPrimary}`}>
                              {isEn ? 'Linked OUs / Containers:' : 'OUها و کانتینرهای متصل:'}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {g.linkedTargets.map((lnk, idx) => (
                                <span
                                  key={`${lnk.containerDn}-${idx}`}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                                    lnk.linkEnabled
                                      ? isLightMode
                                        ? 'bg-white border-slate-300 text-slate-800'
                                        : 'bg-slate-900 border-slate-700 text-slate-200'
                                      : isLightMode
                                      ? 'bg-slate-100 border-slate-300 text-slate-500 line-through'
                                      : 'bg-slate-900/40 border-slate-800 text-slate-500 line-through'
                                  }`}
                                >
                                  <FolderTree className="w-3 h-3 text-blue-400" />
                                  <span>{lnk.ouBreadcrumb}</span>
                                  <span className="font-mono text-[10px] opacity-75">#{lnk.linkOrder}</span>
                                  {lnk.enforced && (
                                    <span className="px-1 rounded bg-rose-500/20 text-rose-400 text-[9px] font-bold">
                                      Enforced
                                    </span>
                                  )}
                                  {lnk.blockInheritance && (
                                    <span className="px-1 rounded bg-amber-500/20 text-amber-400 text-[9px] font-bold">
                                      Block-Inh
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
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

  const renderAuditEventsStrip = (events: AdGpoEventLogItem[], titleEn: string, titleFa: string) => {
    if (events.length === 0) return null;
    return (
      <div className={`rounded-xl border p-3.5 space-y-2.5 ${subSurfaceBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <h3 className={`text-xs sm:text-sm font-bold ${textPrimary}`}>
              {isEn ? titleEn : titleFa}
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[10px] font-bold">
              {events.length}
            </span>
          </div>
          <span className={`text-[11px] ${textMuted}`}>
            {isEn ? 'DC Security Event Log (5136 / 5137 / 5141)' : 'لاگ Security دامین کنترلر (کدهای 5136 / 5137 / 5141)'}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-700/30">
          <table className="w-full text-[11px]">
            <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-900 text-slate-300'}>
              <tr>
                <th className="px-2.5 py-2 text-start">Event</th>
                <th className="px-2.5 py-2 text-start">{isEn ? 'Timestamp' : 'زمان'}</th>
                <th className="px-2.5 py-2 text-start">{isEn ? 'Actor (Admin)' : 'انجام‌دهنده'}</th>
                <th className="px-2.5 py-2 text-start">{isEn ? 'GPO / Object' : 'GPO / شیء'}</th>
                <th className="px-2.5 py-2 text-start">{isEn ? 'Attribute / Operation' : 'ویژگی / عملیات'}</th>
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
                  <td className="px-2.5 py-2">
                    <div className={`font-semibold ${textPrimary}`}>{ev.gpoDisplayName}</div>
                    <div dir="ltr" className={`font-mono text-[10px] ${textMuted}`}>
                      {ev.gpoGuid || ev.objectDn}
                    </div>
                  </td>
                  <td className="px-2.5 py-2 font-mono" dir="ltr">
                    {ev.attributeName ? `${ev.attributeName}${ev.operationType ? ` (${ev.operationType})` : ''}` : ev.operationType || '—'}
                  </td>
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
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-blue-500/15 border-blue-500/35 text-blue-300'
              }`}
            >
              <FileCode2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${textPrimary}`}>
                  {isEn ? 'Group Policy (GPO) Reports' : 'گزارش Group Policy (GPO)'}
                </h1>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={isEn ? 'Domain Group Policy (GPO) Audit & OU Link Matrix' : 'گزارش جامع وضعیت GPOها و اتصال به OUها'}
                  infoWhatEn="Audits all Active Directory Group Policy Objects (GPOs) via LDAP and optional DC Security Event Logs—listing all GPOs, newly created GPOs, modified GPOs, deleted GPOs (AD Recycle Bin + Event 5141), and every OU/Domain/Site gPLink with Enforcement and Block Inheritance flags."
                  infoWhatFa="تمامی سیاست‌های Group Policy (GPO) دامین را از طریق LDAP و لاگ‌های Security دامین کنترلر استخراج می‌کند: فهرست کامل GPOها، GPOهای جدید، تغییر داده‌شده، حذف‌شده (سطل بازیافت AD و رویداد 5141) و ماتریس کامل اتصال GPOها به OUها با وضعیت Enforced و Block Inheritance."
                  infoWhyEn="Ensures policy changes, deletions, unlinked GPOs, and unexpected inheritance blocks are immediately visible for domain governance and troubleshooting."
                  infoWhyFa="تغییرات، حذف‌ها، GPOهای بدون لینک و مسدودسازی ارث‌بری در OUها را فوراً برای عیب‌یابی و ممیزی امنیتی دامین نمایان می‌کند."
                  infoExampleEn="Lookback 30 days • LDAP + Security Events 5136/5137/5141"
                  infoExampleFa="بازه بررسی ۳۰ روزه • LDAP + رویدادهای Security 5136/5137/5141"
                />
              </div>
              <p className={`text-xs sm:text-sm mt-0.5 ${textMuted}`}>
                {isEn
                  ? 'Inspect domain GPO inventory, new/modified/deleted policy lifecycle, and OU/Domain/Site GPO linkages.'
                  : 'بررسی وضعیت سیاست‌های دامین: فهرست تمام GPOها، GPOهای جدید، تغییر داده‌شده، حذف‌شده و متصل به OUها.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToAdAudit && canAccessAdAudit && (
              <button
                type="button"
                onClick={onNavigateToAdAudit}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isEn ? 'AD Security Audit' : 'ممیزی امنیت AD'}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
            {onNavigateToAdInvestigator && canAccessAdInvestigator && (
              <button
                type="button"
                onClick={onNavigateToAdInvestigator}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isEn ? 'Lockout Investigator' : 'ردیاب قفل AD'}</span>
              </button>
            )}
            {onNavigateToAdComputers && (
              <button
                type="button"
                onClick={onNavigateToAdComputers}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <span>{isEn ? 'Computer Reports' : 'گزارش کامپیوترها'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Connection & Parameters Bar */}
        <div className={`rounded-xl border p-3.5 space-y-3 ${subSurfaceBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium ${
                  savedAdCfg?.server || savedAdCfg?.domain
                    ? isLightMode
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : isLightMode
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {savedAdCfg?.server || savedAdCfg?.domain
                    ? isEn
                      ? `Panel AD: ${savedAdCfg.domain || savedAdCfg.server} (${savedAdCfg.server || 'auto'})`
                      : `AD پنل: ${savedAdCfg.domain || savedAdCfg.server} (${savedAdCfg.server || 'خودکار'})`
                    : isEn
                    ? 'Panel AD not configured — enter RAM DC Admin creds'
                    : 'AD پنل تنظیم نشده — از اعتبار موقت RAM استفاده کنید'}
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5">
                <span className={`font-medium ${textMuted}`}>{isEn ? 'Window:' : 'بازه:'}</span>
                <select
                  value={ram.lookbackDays}
                  onChange={(e) => patchHelpdeskAdGpoRamSnapshot({ lookbackDays: Number(e.target.value) || 30 })}
                  className={`px-2 py-1 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                >
                  <option value={7}>{isEn ? '7 days' : '۷ روز اخیر'}</option>
                  <option value={14}>{isEn ? '14 days' : '۱۴ روز اخیر'}</option>
                  <option value={30}>{isEn ? '30 days' : '۳۰ روز اخیر'}</option>
                  <option value={60}>{isEn ? '60 days' : '۶۰ روز اخیر'}</option>
                  <option value={90}>{isEn ? '90 days' : '۹۰ روز اخیر'}</option>
                  <option value={180}>{isEn ? '180 days' : '۱۸۰ روز اخیر'}</option>
                  <option value={365}>{isEn ? '365 days' : '۳۶۵ روز اخیر'}</option>
                </select>
              </div>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2 py-1 rounded-lg border border-transparent hover:border-slate-500/30">
                <input
                  type="checkbox"
                  checked={ram.includeSecurityEvents}
                  onChange={(e) => patchHelpdeskAdGpoRamSnapshot({ includeSecurityEvents: e.target.checked })}
                  className="rounded border-slate-500 text-blue-500 focus:ring-blue-500"
                />
                <span className={`font-medium ${textPrimary}`}>
                  {isEn ? 'Include DC Events (5136/5137/5141)' : 'رویدادهای DC (5136/5137/5141)'}
                </span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2 py-1 rounded-lg border border-transparent hover:border-slate-500/30">
                <input
                  type="checkbox"
                  checked={ram.useCustomAdminCreds}
                  onChange={(e) => patchHelpdeskAdGpoRamSnapshot({ useCustomAdminCreds: e.target.checked })}
                  className="rounded border-slate-500 text-blue-500 focus:ring-blue-500"
                />
                <span className={`font-medium ${textPrimary}`}>
                  {isEn ? 'Use RAM Admin Override' : 'احراز هویت ادمین موقت (RAM)'}
                </span>
              </label>

              <button
                type="button"
                onClick={() => patchHelpdeskAdGpoRamSnapshot({ showAdvancedConn: !ram.showAdvancedConn })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{isEn ? 'DC & Protocol' : 'تنظیمات DC'}</span>
                {ram.showAdvancedConn ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {data && (
                <>
                  <select
                    value={exportScope}
                    onChange={(e) => setExportScope(e.target.value as AdReportExportScope)}
                    title={isEn ? 'Choose whether exports contain all data or current filtered view' : 'انتخاب محدوده خروجی: کل گزارش یا بر اساس فیلتر فعلی'}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-semibold outline-none cursor-pointer ${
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
                    onClick={handleExportActiveTabCsv}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {exportScope === 'full'
                        ? isEn
                          ? 'Export Full CSV'
                          : 'خروجی CSV کلی'
                        : isEn
                        ? 'Export Filtered CSV'
                        : 'خروجی CSV فیلتر'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintSummaryHtml}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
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
                onClick={() => wipeHelpdeskAdGpoRamSession()}
                disabled={ram.loading}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{isEn ? 'Wipe' : 'پاک‌سازی'}</span>
              </button>

              <button
                type="button"
                onClick={() => void runAdGpoReportFromRam()}
                disabled={ram.loading}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-blue-600/20 disabled:opacity-50 cursor-pointer transition"
              >
                {ram.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span>
                  {ram.loading
                    ? isEn
                      ? 'Scanning GPOs...'
                      : 'در حال دریافت گزارش GPO...'
                    : data
                    ? isEn
                      ? 'Refresh GPO Report'
                      : 'به‌روزرسانی گزارش GPO'
                    : isEn
                    ? 'Run GPO Report'
                    : 'اجرای گزارش GPO'}
                </span>
              </button>
            </div>
          </div>

          {ram.useCustomAdminCreds && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-700/30">
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Domain Admin Username (RAM only)' : 'نام کاربری ادمین دامین (فقط در RAM)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={ram.adminUsername}
                  onChange={(e) => patchHelpdeskAdGpoRamSnapshot({ adminUsername: e.target.value })}
                  placeholder="CORP\\Administrator or admin@corp.local"
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-blue-500'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Domain Admin Password (RAM only)' : 'رمز عبور ادمین دامین (فقط در RAM)'}
                </label>
                <div className="relative">
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={ram.adminPassword}
                    onChange={(e) => patchHelpdeskAdGpoRamSnapshot({ adminPassword: e.target.value })}
                    placeholder="••••••••••••"
                    className={`w-full px-3 pe-9 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                        : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-blue-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((p) => !p)}
                    className="absolute top-1/2 -translate-y-1/2 end-2.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showAdminPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {ram.showAdvancedConn && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-700/30">
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Target Domain Controller (Optional)' : 'دامین کنترلر هدف (اختیاری)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={ram.domainController}
                  onChange={(e) => patchHelpdeskAdGpoRamSnapshot({ domainController: e.target.value })}
                  placeholder={savedAdCfg?.server || 'dc01.corp.local'}
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-blue-500'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'LDAP Protocol' : 'پروتکل LDAP'}
                </label>
                <select
                  value={ram.ldapProtocol}
                  onChange={(e) => patchHelpdeskAdGpoRamSnapshot({ ldapProtocol: e.target.value as any })}
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                >
                  <option value="auto">Auto (LDAPS 636 → LDAP 389)</option>
                  <option value="ldaps">LDAPS (636)</option>
                  <option value="ldap">LDAP (389)</option>
                </select>
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Event Log Transport' : 'پروتکل رویدادهای DC'}
                </label>
                <select
                  value={ram.winrmProtocol}
                  onChange={(e) => patchHelpdeskAdGpoRamSnapshot({ winrmProtocol: e.target.value as any })}
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                >
                  <option value="auto">Auto (WinRM → SMB/RPC)</option>
                  <option value="winrm_https">WinRM HTTPS (5986)</option>
                  <option value="winrm_http">WinRM HTTP (5985)</option>
                  <option value="smb_rpc">SMB/RPC (wevtutil)</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {ram.error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-400 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>{isEn ? ram.error : ram.errorFa || ram.error}</div>
          </div>
        )}

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-400 font-semibold">
                <Server className="w-3.5 h-3.5" />
                {data.connectionInfo.domainName} ({data.connectionInfo.domainController} via{' '}
                {data.connectionInfo.ldapMethod.toUpperCase()}:{data.connectionInfo.ldapPort})
              </span>
              <span className={`px-2.5 py-1 rounded-lg border ${subSurfaceBg} ${textMuted}`}>
                {isEn ? data.connectionInfo.eventLogNoteEn : data.connectionInfo.eventLogNoteFa}
              </span>
            </div>
            <span className={textMuted}>
              {isEn ? 'Collected:' : 'زمان جمع‌آوری:'} {formatDateDisplay(data.collectedAt, isEn)}
            </span>
          </div>
        )}
      </div>

      {/* Empty Initial Prompt */}
      {!data && !ram.loading && (
        <div className={`rounded-2xl border p-10 text-center space-y-3 ${cardBg}`}>
          <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-blue-400 flex items-center justify-center mx-auto">
            <FileCode2 className="w-7 h-7" />
          </div>
          <h2 className={`text-base sm:text-lg font-bold ${textPrimary}`}>
            {isEn ? 'Ready to Inspect Domain Group Policies (GPO)' : 'آماده بررسی وضعیت سیاست‌های دامین (GPO)'}
          </h2>
          <p className={`text-xs sm:text-sm max-w-2xl mx-auto ${textMuted}`}>
            {isEn
              ? 'Click "Run GPO Report" to inventory all GPOs, identify newly created, modified, and deleted GPOs, and inspect every OU/Domain/Site policy link.'
              : 'برای دریافت فهرست کامل GPOها، GPOهای جدید، تغییر داده‌شده، حذف‌شده و GPOهای متصل به OUها روی «اجرای گزارش GPO» کلیک کنید.'}
          </p>
        </div>
      )}

      {/* Results Area */}
      {data && (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <button
              type="button"
              onClick={() => patchHelpdeskAdGpoRamSnapshot({ activeSubTab: 'all' })}
              className={`rounded-2xl border p-3.5 text-start cursor-pointer transition ${cardBg} hover:border-blue-500/50`}
            >
              <div className={`text-[11px] font-semibold ${textMuted}`}>
                {isEn ? 'All GPOs' : 'کل GPOها'}
              </div>
              <div className={`text-2xl font-extrabold mt-1 ${textPrimary}`}>{data.summary.totalGpos}</div>
              <div className="text-[10px] text-emerald-400 mt-0.5">
                {data.summary.enabledGpos} {isEn ? 'enabled' : 'فعال'} • {data.summary.unlinkedGpos}{' '}
                {isEn ? 'unlinked' : 'بدون لینک'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => patchHelpdeskAdGpoRamSnapshot({ activeSubTab: 'new' })}
              className={`rounded-2xl border p-3.5 text-start cursor-pointer transition ${cardBg} hover:border-emerald-500/50`}
            >
              <div className={`text-[11px] font-semibold ${textMuted}`}>
                {isEn ? `New (${data.lookbackDays}d)` : `GPOهای جدید (${data.lookbackDays} روز)`}
              </div>
              <div className="text-2xl font-extrabold mt-1 text-emerald-400">{data.summary.newGposCount}</div>
              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                {isEn ? 'Recently created' : 'اخیراً ایجاد شده'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => patchHelpdeskAdGpoRamSnapshot({ activeSubTab: 'modified' })}
              className={`rounded-2xl border p-3.5 text-start cursor-pointer transition ${cardBg} hover:border-amber-500/50`}
            >
              <div className={`text-[11px] font-semibold ${textMuted}`}>
                {isEn ? `Modified (${data.lookbackDays}d)` : `تغییر داده‌شده (${data.lookbackDays} روز)`}
              </div>
              <div className="text-2xl font-extrabold mt-1 text-amber-400">{data.summary.modifiedGposCount}</div>
              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                {isEn ? 'Updated versions/settings' : 'تغییر نسخه یا تنظیمات'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => patchHelpdeskAdGpoRamSnapshot({ activeSubTab: 'deleted' })}
              className={`rounded-2xl border p-3.5 text-start cursor-pointer transition ${cardBg} hover:border-rose-500/50`}
            >
              <div className={`text-[11px] font-semibold ${textMuted}`}>
                {isEn ? 'Deleted GPOs' : 'GPOهای حذف‌شده'}
              </div>
              <div className="text-2xl font-extrabold mt-1 text-rose-400">{data.summary.deletedGposCount}</div>
              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                {isEn ? 'Recycle Bin & Event 5141' : 'سطل بازیافت و رویداد 5141'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => patchHelpdeskAdGpoRamSnapshot({ activeSubTab: 'ou_links' })}
              className={`rounded-2xl border p-3.5 text-start cursor-pointer transition ${cardBg} hover:border-indigo-500/50`}
            >
              <div className={`text-[11px] font-semibold ${textMuted}`}>
                {isEn ? 'OU / Domain Links' : 'لینک‌های OU / دامین'}
              </div>
              <div className="text-2xl font-extrabold mt-1 text-indigo-400">{data.summary.totalLinksCount}</div>
              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                {data.summary.linkedOuCount} {isEn ? 'containers' : 'کانتینر'} • {data.summary.enforcedLinksCount} Enforced
              </div>
            </button>

            <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-semibold ${textMuted}`}>
                {isEn ? 'Policy Health Alerts' : 'هشدارهای وضعیت'}
              </div>
              <div className={`text-2xl font-extrabold mt-1 ${data.summary.orphanedLinksCount > 0 ? 'text-rose-400' : textPrimary}`}>
                {data.summary.orphanedLinksCount}
              </div>
              <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                {isEn
                  ? `Orphaned links • ${data.summary.blockInheritanceOuCount} Block-Inh OUs`
                  : `لینک یتیم • ${data.summary.blockInheritanceOuCount} OU مسدود ارث‌بری`}
              </div>
            </div>
          </div>

          {/* Sub-Tabs + Filters + Data Table */}
          <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
            {/* Sub-Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-700/30 pb-3">
              {subTabs.map((tab) => {
                const Icon = tab.icon;
                const active = ram.activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => patchHelpdeskAdGpoRamSnapshot({ activeSubTab: tab.id })}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                      active
                        ? isLightMode
                          ? 'bg-blue-50 border-blue-300 text-blue-800 shadow-xs'
                          : 'bg-blue-600/20 border-blue-500/45 text-blue-300'
                        : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{isEn ? tab.labelEn : tab.labelFa}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                          active
                            ? 'bg-blue-500/25 text-blue-300'
                            : isLightMode
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Search & Contextual Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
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
                      ? 'Search GPO name, GUID, OU, owner, or actor...'
                      : 'جستجوی نام GPO، GUID، OU، مالک یا انجام‌دهنده...'
                  }
                  className={`w-full ps-9 pe-3 py-1.5 rounded-xl border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-blue-500'
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(ram.activeSubTab === 'all' || ram.activeSubTab === 'new' || ram.activeSubTab === 'modified') && (
                  <>
                    <select
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value);
                        setPage(1);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl border text-xs outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-slate-100'
                      }`}
                    >
                      <option value="all">{isEn ? 'All GPO Statuses' : 'همه وضعیت‌ها'}</option>
                      <option value="enabled">{isEn ? 'Enabled' : 'فعال'}</option>
                      <option value="user_disabled">{isEn ? 'User Disabled' : 'User غیرفعال'}</option>
                      <option value="computer_disabled">{isEn ? 'Computer Disabled' : 'Computer غیرفعال'}</option>
                      <option value="all_disabled">{isEn ? 'All Disabled' : 'کاملاً غیرفعال'}</option>
                    </select>

                    {ram.activeSubTab === 'all' && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2.5 py-1.5 rounded-xl border border-slate-700/30">
                        <input
                          type="checkbox"
                          checked={onlyUnlinkedAllTab}
                          onChange={(e) => {
                            setOnlyUnlinkedAllTab(e.target.checked);
                            setPage(1);
                          }}
                          className="rounded border-slate-500 text-blue-500"
                        />
                        <span className={textPrimary}>{isEn ? 'Unlinked Only' : 'فقط بدون لینک'}</span>
                      </label>
                    )}
                  </>
                )}

                {ram.activeSubTab === 'ou_links' && (
                  <select
                    value={ouLinkFilter}
                    onChange={(e) => {
                      setOuLinkFilter(e.target.value as any);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900'
                        : 'bg-slate-950 border-slate-700 text-slate-100'
                    }`}
                  >
                    <option value="all">{isEn ? 'All OU Links' : 'همه لینک‌های OU'}</option>
                    <option value="enforced">{isEn ? 'Enforced Only' : 'فقط Enforced'}</option>
                    <option value="disabled_links">{isEn ? 'Disabled Links Only' : 'فقط لینک‌های غیرفعال'}</option>
                    <option value="block_inheritance">{isEn ? 'Block Inheritance OUs' : 'OUهای Block Inheritance'}</option>
                    <option value="orphaned">{isEn ? 'Orphaned / Missing GPO Links' : 'لینک‌های یتیم / حذف‌شده'}</option>
                  </select>
                )}
              </div>
            </div>

            {/* Active Tab Body */}
            {ram.activeSubTab === 'all' && renderGpoTable(filteredAllGpos, 'all')}

            {ram.activeSubTab === 'new' && (
              <div className="space-y-4">
                {renderGpoTable(filteredNewGpos, 'new')}
                {renderAuditEventsStrip(
                  relevantAuditEvents,
                  'Security Event 5137 — GPO Creation Audit Trail',
                  'لاگ رویداد 5137 — سابقه ایجاد GPOها و ادمین سازنده'
                )}
              </div>
            )}

            {ram.activeSubTab === 'modified' && (
              <div className="space-y-4">
                {renderGpoTable(filteredModifiedGpos, 'modified')}
                {renderAuditEventsStrip(
                  relevantAuditEvents,
                  'Security Event 5136 — GPO Modification Audit Trail',
                  'لاگ رویداد 5136 — سابقه تغییرات GPO و ادمین تغییر‌دهنده'
                )}
              </div>
            )}

            {ram.activeSubTab === 'deleted' && (
              <div className="space-y-4">
                <div className={`rounded-xl border px-3.5 py-2.5 text-xs ${subSurfaceBg} ${textMuted}`}>
                  {isEn ? data.connectionInfo.deletedObjectsNoteEn : data.connectionInfo.deletedObjectsNoteFa}
                </div>

                {filteredDeletedGpos.length === 0 ? (
                  <div className={`rounded-xl border p-8 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                    {isEn
                      ? 'No deleted GPOs were found in AD Recycle Bin / Deleted Objects or Security Event 5141.'
                      : 'هیچ GPO حذف‌شده‌ای در AD Recycle Bin / Deleted Objects یا لاگ رویداد 5141 یافت نشد.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-700/30">
                    <table className="w-full text-xs">
                      <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-950/70 text-slate-300'}>
                        <tr>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Deleted GPO' : 'GPO حذف‌شده'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Deleted By' : 'حذف‌کننده'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Deleted At' : 'زمان حذف'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Last Known Parent' : 'مسیر قبلی'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Source' : 'منبع کشف'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/25">
                        {filteredDeletedGpos.slice(pageStart, pageEnd).map((d, idx) => (
                          <tr key={`${d.guid}-${idx}`} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'}>
                            <td className="px-3 py-2.5">
                              <div className="font-bold text-rose-400">{d.displayName}</div>
                              <div dir="ltr" className={`font-mono text-[10px] ${textMuted}`}>
                                {d.guid}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-cyan-400" dir="ltr">
                              {d.deletedBy || '—'}
                            </td>
                            <td className="px-3 py-2.5">{formatDateDisplay(d.deletedAt || d.whenChanged, isEn)}</td>
                            <td dir="ltr" className={`px-3 py-2.5 font-mono text-[11px] ${textMuted}`}>
                              {d.lastKnownParent || '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="px-2 py-0.5 rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-400 text-[10px] font-semibold">
                                {d.source === 'both'
                                  ? 'Recycle Bin + 5141'
                                  : d.source === 'security_event_5141'
                                  ? 'Event 5141'
                                  : 'AD Deleted Objects'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {renderAuditEventsStrip(
                  relevantAuditEvents,
                  'Security Event 5141 — Directory Deletion Audit Trail',
                  'لاگ رویداد 5141 — سابقه حذف GPO از Active Directory'
                )}
              </div>
            )}

            {ram.activeSubTab === 'ou_links' && (
              filteredOuLinks.length === 0 ? (
                <div className={`rounded-xl border p-8 text-center text-xs ${subSurfaceBg} ${textMuted}`}>
                  {isEn ? 'No OU / Domain / Site GPO links match your filter.' : 'هیچ اتصال GPO به OU مطابق با فیلتر یافت نشد.'}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-700/30">
                  <table className="w-full text-xs">
                    <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-950/70 text-slate-300'}>
                      <tr>
                        <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'OU / Container' : 'OU / کانتینر'}</th>
                        <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Link Order' : 'ترتیب'}</th>
                        <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Linked GPO' : 'GPO متصل'}</th>
                        <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Link State' : 'وضعیت لینک'}</th>
                        <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Enforced / Inheritance' : 'اجباری / ارث‌بری'}</th>
                        <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'GPO Status' : 'وضعیت GPO'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/25">
                      {filteredOuLinks.slice(pageStart, pageEnd).map((l: AdGpoOuLinkItem) => (
                        <tr key={l.id} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30 text-[10px] font-mono uppercase">
                                {l.containerType}
                              </span>
                              <span className={`font-bold ${textPrimary}`}>{l.ouBreadcrumb}</span>
                            </div>
                            <div dir="ltr" className={`font-mono text-[10px] mt-0.5 ${textMuted}`}>
                              {l.containerDn}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono font-bold text-center">#{l.linkOrder}</td>
                          <td className="px-3 py-2.5">
                            <div className={`font-bold ${l.isOrphanedLink ? 'text-rose-400' : textPrimary}`}>
                              {l.gpoDisplayName}
                            </div>
                            <div dir="ltr" className={`font-mono text-[10px] ${textMuted}`}>
                              {l.gpoGuid}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {l.linkEnabled ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {isEn ? 'Link Enabled' : 'لینک فعال'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                                <XCircle className="w-3.5 h-3.5" />
                                {isEn ? 'Link Disabled' : 'لینک غیرفعال'}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {l.enforced && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px] font-bold">
                                  Enforced
                                </span>
                              )}
                              {l.blockInheritance && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-bold">
                                  Block Inheritance
                                </span>
                              )}
                              {!l.enforced && !l.blockInheritance && (
                                <span className={`text-[11px] ${textMuted}`}>—</span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">{renderStatusPill(l.gpoStatus)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {/* Pagination Footer */}
            {activeTotalCount > PAGE_SIZE && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-700/25 text-xs">
                <span className={textMuted}>
                  {isEn
                    ? `Showing ${pageStart + 1}-${Math.min(pageEnd, activeTotalCount)} of ${activeTotalCount}`
                    : `نمایش ${pageStart + 1} تا ${Math.min(pageEnd, activeTotalCount)} از ${activeTotalCount}`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-40 ${
                      isLightMode ? 'border-slate-300 hover:bg-slate-100' : 'border-slate-700 hover:bg-slate-800'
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
                    className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-40 ${
                      isLightMode ? 'border-slate-300 hover:bg-slate-100' : 'border-slate-700 hover:bg-slate-800'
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
