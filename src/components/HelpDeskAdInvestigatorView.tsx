import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  Unlock,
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
  UserCheck,
  UserX,
  Laptop,
  Database,
  Mail,
  Phone,
  IdCard,
  Building2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  Activity,
  Monitor,
  UserPlus,
  UserMinus,
  Briefcase,
} from 'lucide-react';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import {
  HelpdeskAdInvestigatorSubTab,
  bindHelpdeskAdInvestigatorRamOwner,
  getHelpdeskAdInvestigatorRamSnapshot,
  patchHelpdeskAdInvestigatorRamSnapshot,
  runAdInvestigateFromRam,
  searchAdInvestigatorUsersFromRam,
  subscribeHelpdeskAdInvestigatorRam,
  wipeHelpdeskAdInvestigatorRamSession,
} from '../services/helpdeskAdInvestigatorRamSession';
import { loadActiveDirectoryConfig, isTabAllowed } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';

interface HelpDeskAdInvestigatorViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToAdAudit?: () => void;
  onNavigateToUserHelpdesk?: (username?: string) => void;
  onNavigateToGroupHelpdesk?: (groupName?: string) => void;
  onNavigateToEndpointHelpdesk?: () => void;
}

const PAGE_SIZE = 25;

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return d.toISOString().replace('T', ' ').slice(0, 19);
  }
}

const UTC_DAY_LABELS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const UTC_DAY_LABELS_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];

export const HelpDeskAdInvestigatorView: React.FC<HelpDeskAdInvestigatorViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToAdAudit,
  onNavigateToUserHelpdesk,
  onNavigateToGroupHelpdesk,
  onNavigateToEndpointHelpdesk,
}) => {
  const ram = useSyncExternalStore(
    subscribeHelpdeskAdInvestigatorRam,
    getHelpdeskAdInvestigatorRamSnapshot
  );

  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Per-tab filters & pagination
  const [lockSearch, setLockSearch] = useState('');
  const [lockTypeFilter, setLockTypeFilter] = useState<
    'all' | 'locked_out' | 'unlocked' | 'auth_fail'
  >('all');
  const [lockPage, setLockPage] = useState(1);

  const [grpSearch, setGrpSearch] = useState('');
  const [grpFilter, setGrpFilter] = useState<
    'all' | 'target_only' | 'privileged' | 'added' | 'removed'
  >('all');
  const [grpPage, setGrpPage] = useState(1);

  const savedAdCfg = useMemo(() => {
    try {
      return loadActiveDirectoryConfig();
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    bindHelpdeskAdInvestigatorRamOwner(currentUser?.id || currentUser?.username || null);
  }, [currentUser?.id, currentUser?.username]);

  const setSubTab = useCallback((tab: HelpdeskAdInvestigatorSubTab) => {
    patchHelpdeskAdInvestigatorRamSnapshot({ activeSubTab: tab });
  }, []);

  const data = ram.result;
  const userDiag = data?.userDiagnostic || null;

  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const isDomAdmin = isUserDomainAdmin(currentUser);
  const canAccessAdInvestigator =
    isSuper ||
    isDomAdmin ||
    !effectivePolicy ||
    isTabAllowed('helpdesk-ad-investigator', effectivePolicy, currentUser);

  const canSeeGroupChanges = useMemo(() => {
    if (isSuper || isDomAdmin) return true;
    const policyFlag = effectivePolicy?.canViewHelpdeskAdGroupChanges;
    if (policyFlag === false) return false;
    return ram.canViewGroupChangesFromServer;
  }, [isSuper, isDomAdmin, effectivePolicy, ram.canViewGroupChangesFromServer]);

  // Filtered Lockout Events
  const filteredLockoutEvents = useMemo(() => {
    const list = data?.lockoutEvents || [];
    const q = lockSearch.trim().toLowerCase();
    return list.filter((ev) => {
      if (lockTypeFilter === 'locked_out' && ev.eventId !== 4740) return false;
      if (lockTypeFilter === 'unlocked' && ev.eventId !== 4767) return false;
      if (lockTypeFilter === 'auth_fail' && ev.eventId !== 4771 && ev.eventId !== 4625) return false;
      if (!q) return true;
      return (
        ev.targetUser.toLowerCase().includes(q) ||
        ev.callerComputer.toLowerCase().includes(q) ||
        ev.sourceIp.toLowerCase().includes(q) ||
        ev.dcHost.toLowerCase().includes(q) ||
        ev.actor.toLowerCase().includes(q) ||
        ev.reasonEn.toLowerCase().includes(q) ||
        ev.reasonFa.toLowerCase().includes(q) ||
        String(ev.eventId).includes(q)
      );
    });
  }, [data?.lockoutEvents, lockSearch, lockTypeFilter]);

  // Filtered Group Change Events
  const filteredGroupChanges = useMemo(() => {
    if (!canSeeGroupChanges) return [];
    const list = data?.groupChangeEvents || [];
    const q = grpSearch.trim().toLowerCase();
    return list.filter((g) => {
      if (grpFilter === 'target_only' && !g.matchesTargetUser) return false;
      if (grpFilter === 'privileged' && !g.isPrivilegedGroup) return false;
      if (grpFilter === 'added' && g.action !== 'added') return false;
      if (grpFilter === 'removed' && g.action !== 'removed') return false;
      if (!q) return true;
      return (
        g.groupName.toLowerCase().includes(q) ||
        g.memberName.toLowerCase().includes(q) ||
        g.memberDn.toLowerCase().includes(q) ||
        g.actorAdmin.toLowerCase().includes(q) ||
        g.dcHost.toLowerCase().includes(q) ||
        g.groupScope.toLowerCase().includes(q) ||
        String(g.eventId).includes(q)
      );
    });
  }, [data?.groupChangeEvents, canSeeGroupChanges, grpSearch, grpFilter]);

  useEffect(() => {
    setLockPage(1);
  }, [lockSearch, lockTypeFilter]);

  useEffect(() => {
    setGrpPage(1);
  }, [grpSearch, grpFilter]);

  const paginate = <T,>(items: T[], page: number) => {
    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const slice = items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    return { totalPages, safePage, slice };
  };

  const renderPagination = (totalItems: number, page: number, setPage: (p: number) => void) => {
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (totalItems <= PAGE_SIZE) return null;
    return (
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 border-t text-xs ${
          isLightMode ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'
        }`}
      >
        <span className={textMuted}>
          {isEn
            ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, totalItems)} of ${totalItems}`
            : `نمایش ${(page - 1) * PAGE_SIZE + 1} تا ${Math.min(page * PAGE_SIZE, totalItems)} از ${totalItems}`}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            className={`p-1 rounded-md border disabled:opacity-40 cursor-pointer ${
              isLightMode ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'
            }`}
          >
            {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          <span className={`px-2 font-mono font-semibold ${textPrimary}`}>
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
            className={`p-1 rounded-md border disabled:opacity-40 cursor-pointer ${
              isLightMode ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'
            }`}
          >
            {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>
    );
  };

  const exportCsv = (
    filename: string,
    headers: string[],
    rows: Array<Array<string | number | boolean | null | undefined>>
  ) => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportActiveTabCsv = () => {
    if (!data) return;
    const stamp = new Date().toISOString().slice(0, 10);
    const targetSlug = (data.queryTargetUsername || 'domain').replace(/[^a-zA-Z0-9._-]/g, '_');

    if (ram.activeSubTab === 'lockout_4740') {
      exportCsv(
        `ad_lockout_events_${targetSlug}_${stamp}.csv`,
        [
          'Timestamp',
          'EventID',
          'Type',
          'Target User',
          'Caller Computer / Workstation',
          'Source IP',
          'DC Host',
          'Actor / Subject',
          'SubStatus',
          'Reason',
        ],
        filteredLockoutEvents.map((ev) => [
          ev.timestamp,
          ev.eventId,
          ev.eventType,
          ev.targetUser,
          ev.callerComputer,
          ev.sourceIp,
          ev.dcHost,
          ev.actor,
          ev.subStatus,
          isEn ? ev.reasonEn : ev.reasonFa,
        ])
      );
      return;
    }

    if (ram.activeSubTab === 'group_changes') {
      exportCsv(
        `ad_group_membership_changes_${targetSlug}_${stamp}.csv`,
        [
          'Timestamp',
          'EventID',
          'Action',
          'Scope',
          'Group Name',
          'Privileged Group',
          'Member',
          'Member DN',
          'Admin Actor',
          'DC Host',
        ],
        filteredGroupChanges.map((g) => [
          g.timestamp,
          g.eventId,
          g.action,
          g.groupScope,
          g.groupName,
          g.isPrivilegedGroup,
          g.memberName,
          g.memberDn,
          g.actorAdmin,
          g.dcHost,
        ])
      );
      return;
    }

    if (ram.activeSubTab === 'restrictions_hygiene' && userDiag?.found) {
      exportCsv(
        `ad_user_diagnostic_${targetSlug}_${stamp}.csv`,
        ['Attribute', 'Value'],
        [
          ['sAMAccountName', userDiag.samAccountName],
          ['displayName', userDiag.displayName],
          ['UPN', userDiag.userPrincipalName],
          ['OU', userDiag.ouPath],
          ['Enabled', userDiag.accountEnabled],
          ['Locked Out', userDiag.accountLocked],
          ['Lockout Time', userDiag.lockoutTime || ''],
          ['Account Expired', userDiag.accountExpired],
          ['Account Expires', userDiag.accountExpires || 'Never'],
          ['Password Expired', userDiag.passwordExpired],
          ['Must Change Password', userDiag.mustChangePassword],
          ['Total BadPwdCount (DCs)', userDiag.totalBadPwdCount],
          ['Logon Hours Mode', userDiag.restrictions.logonHoursMode],
          ['Logon Hours Summary', isEn ? userDiag.restrictions.logonHoursSummaryEn : userDiag.restrictions.logonHoursSummaryFa],
          ['Allowed Workstations', userDiag.restrictions.allowedWorkstations.join('; ') || 'All'],
          ['Hygiene Completeness %', userDiag.hygiene.completenessPercent],
          ['Email', userDiag.hygiene.mail || 'MISSING'],
          ['Phone/Mobile', userDiag.hygiene.telephoneNumber || userDiag.hygiene.mobile || 'MISSING'],
          ['Employee ID', userDiag.hygiene.employeeId || 'MISSING'],
          ['Department', userDiag.hygiene.department || 'MISSING'],
        ]
      );
    }
  };

  const handleDownloadHtmlReport = () => {
    if (!data) return;
    const dir = isEn ? 'ltr' : 'rtl';
    const title = isEn
      ? `AD Lockout & Audit Investigation Report — ${data.queryTargetUsername || data.connectionInfo.domainName}`
      : `گزارش ردیابی قفل اکانت و رویدادهای AD — ${data.queryTargetUsername || data.connectionInfo.domainName}`;

    const rootCausesHtml = userDiag
      ? `<h2>${isEn ? '1. Diagnostic Root Causes & Account State' : '۱. دلایل ریشه‌ای و وضعیت اکانت'}</h2>
      <div class="grid">
        <div class="card"><div class="lbl">${isEn ? 'Account' : 'نام کاربری'}</div><div class="val">${escapeHtml(userDiag.samAccountName)}</div></div>
        <div class="card"><div class="lbl">${isEn ? 'Status' : 'وضعیت'}</div><div class="val">${userDiag.accountLocked ? (isEn ? 'LOCKED' : 'قفل‌شده') : userDiag.accountEnabled ? (isEn ? 'Active' : 'فعال') : (isEn ? 'Disabled' : 'غیرفعال')}</div></div>
        <div class="card"><div class="lbl">${isEn ? 'Total BadPwd' : 'تعداد رمز اشتباه'}</div><div class="val">${userDiag.totalBadPwdCount}</div></div>
        <div class="card"><div class="lbl">${isEn ? 'Profile Hygiene' : 'تکمیل پروفایل'}</div><div class="val">${userDiag.hygiene.completenessPercent}%</div></div>
      </div>
      <ul>${userDiag.rootCauses
        .map(
          (rc) =>
            `<li><strong>[${escapeHtml(rc.severity.toUpperCase())}] ${escapeHtml(isEn ? rc.titleEn : rc.titleFa)}:</strong> ${escapeHtml(isEn ? rc.detailEn : rc.detailFa)}</li>`
        )
        .join('')}</ul>`
      : '';

    const html = `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 28px; line-height: 1.5; }
  h1 { font-size: 20px; margin-bottom: 4px; color: #3730a3; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 10px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
  .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; background: #f8fafc; }
  .card .lbl { font-size: 11px; color: #475569; }
  .card .val { font-size: 16px; font-weight: 700; margin-top: 2px; }
  h2 { font-size: 15px; margin-top: 20px; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 14px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: start; }
  th { background: #f1f5f9; font-weight: 700; }
  .toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 12px; }
  .btn { border: 1px solid #3730a3; background: #3730a3; color: #fff; padding: 6px 14px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; }
  @media print { body { margin: 12px; } .no-print { display: none !important; } }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <button class="btn" onclick="window.print()">${isEn ? 'Print / Save as PDF' : 'چاپ / ذخیره PDF'}</button>
  </div>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">
    ${isEn ? 'Domain:' : 'دامین:'} ${escapeHtml(data.connectionInfo.domainName)}
    &nbsp;|&nbsp; PDC: ${escapeHtml(data.connectionInfo.pdcHost)}
    &nbsp;|&nbsp; ${isEn ? 'Transport:' : 'مسیر لاگ:'} ${escapeHtml(data.connectionInfo.eventLogTransport)}
    &nbsp;|&nbsp; ${isEn ? 'Window:' : 'بازه:'} ${data.lookbackHours}h
    &nbsp;|&nbsp; ${isEn ? 'Collected:' : 'زمان:'} ${escapeHtml(formatDateDisplay(data.collectedAt, isEn))}
  </div>
  ${rootCausesHtml}
  ${
    userDiag?.found
      ? `<h2>${isEn ? 'User Restrictions & Profile Hygiene' : 'محدودیت‌های ورود و بهداشت اطلاعات کاربر'}</h2>
      <table><tbody>
        <tr><th>${isEn ? 'Logon Hours (UTC)' : 'ساعات مجاز ورود (UTC)'}</th><td>${escapeHtml(isEn ? userDiag.restrictions.logonHoursSummaryEn : userDiag.restrictions.logonHoursSummaryFa)}</td></tr>
        <tr><th>${isEn ? 'Allowed Workstations' : 'سیستم‌های مجاز'}</th><td>${escapeHtml(userDiag.restrictions.allowedWorkstations.join(', ') || (isEn ? 'All Workstations' : 'همه سیستم‌ها'))}</td></tr>
        <tr><th>${isEn ? 'Email / Phone' : 'ایمیل / تلفن'}</th><td>${escapeHtml(userDiag.hygiene.mail || 'MISSING')} / ${escapeHtml(userDiag.hygiene.telephoneNumber || userDiag.hygiene.mobile || 'MISSING')}</td></tr>
        <tr><th>${isEn ? 'EmployeeID / Department' : 'کد پرسنلی / دپارتمان'}</th><td>${escapeHtml(userDiag.hygiene.employeeId || 'MISSING')} / ${escapeHtml(userDiag.hygiene.department || 'MISSING')}</td></tr>
      </tbody></table>`
      : ''
  }
  <h2>${isEn ? 'Account Lockout & Failed Auth Events (4740 / 4767 / 4771 / 4625)' : 'رویدادهای قفل و احراز هویت ناموفق (۴۷۴۰ / ۴۷۶۷ / ۴۷۷۱ / ۴۶۲۵)'} (${data.lockoutEvents.length})</h2>
  <table><thead><tr><th>Time</th><th>EventID</th><th>User</th><th>Caller Computer</th><th>IP</th><th>DC</th><th>Reason</th></tr></thead><tbody>
  ${data.lockoutEvents
    .slice(0, 80)
    .map(
      (ev) =>
        `<tr><td>${escapeHtml(formatDateDisplay(ev.timestamp, isEn))}</td><td>${ev.eventId}</td><td>${escapeHtml(ev.targetUser)}</td><td>${escapeHtml(ev.callerComputer || '-')}</td><td>${escapeHtml(ev.sourceIp || '-')}</td><td>${escapeHtml(ev.dcHost)}</td><td>${escapeHtml(isEn ? ev.reasonEn : ev.reasonFa)}</td></tr>`
    )
    .join('')}
  </tbody></table>
  ${
    canSeeGroupChanges
      ? `<h2>${isEn ? 'Sensitive Group Membership Change History (4728 / 4729 / 4732)' : 'تاریخچه تغییرات عضویت گروه‌های حساس (۴۷۲۸ / ۴۷۲۹ / ۴۷۳۲)'} (${data.groupChangeEvents.length})</h2>
      <table><thead><tr><th>Time</th><th>EventID</th><th>Action</th><th>Group</th><th>Member</th><th>Admin Actor</th><th>DC</th></tr></thead><tbody>
      ${data.groupChangeEvents
        .slice(0, 80)
        .map(
          (g) =>
            `<tr><td>${escapeHtml(formatDateDisplay(g.timestamp, isEn))}</td><td>${g.eventId}</td><td>${escapeHtml(g.action)}</td><td>${escapeHtml(g.groupName)}</td><td>${escapeHtml(g.memberName)}</td><td>${escapeHtml(g.actorAdmin)}</td><td>${escapeHtml(g.dcHost)}</td></tr>`
        )
        .join('')}
      </tbody></table>`
      : ''
  }
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_lockout_investigation_${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunSearch = async () => {
    setDropdownOpen(true);
    await searchAdInvestigatorUsersFromRam(ram.targetUsername);
  };

  const handlePickUser = (sam: string) => {
    setDropdownOpen(false);
    void runAdInvestigateFromRam(sam);
  };

  // Styling tokens matched to HelpDeskView / HelpDeskAdAuditView
  const cardBg = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/90 border-slate-800 shadow-xl';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/75 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const lockout4740Count = useMemo(
    () => (data?.lockoutEvents || []).filter((e) => e.eventId === 4740).length,
    [data?.lockoutEvents]
  );
  const authFailCount = useMemo(
    () => (data?.lockoutEvents || []).filter((e) => e.eventId === 4771 || e.eventId === 4625).length,
    [data?.lockoutEvents]
  );
  const privilegedGroupChangeCount = useMemo(
    () => (data?.groupChangeEvents || []).filter((g) => g.isPrivilegedGroup).length,
    [data?.groupChangeEvents]
  );

  const tabs: Array<{
    id: HelpdeskAdInvestigatorSubTab;
    labelEn: string;
    labelFa: string;
    icon: any;
    count?: number;
    alertCount?: number;
    hidden?: boolean;
  }> = [
    {
      id: 'lockout_4740',
      labelEn: 'Account Lockout Source (4740)',
      labelFa: 'منشأ قفل شدن اکانت (4740)',
      icon: Lock,
      count: data?.lockoutEvents.length,
      alertCount: lockout4740Count,
    },
    {
      id: 'restrictions_hygiene',
      labelEn: 'Logon Restrictions & Profile Hygiene',
      labelFa: 'محدودیت زمان/سیستم و بهداشت پروفایل',
      icon: Laptop,
      alertCount: userDiag?.found
        ? Number(userDiag.restrictions.currentlyAllowedByUtcSchedule === false) +
          Number(userDiag.restrictions.hasWorkstationRestriction) +
          Number(userDiag.hygiene.completenessPercent < 100)
        : undefined,
    },
    {
      id: 'group_changes',
      labelEn: 'Group Membership Changes (4728/4729/4732)',
      labelFa: 'تاریخچه تغییرات گروه‌های حساس (4728/4729/4732)',
      icon: Users,
      count: canSeeGroupChanges ? data?.groupChangeEvents.length : undefined,
      alertCount: canSeeGroupChanges ? privilegedGroupChangeCount : undefined,
      hidden: !canSeeGroupChanges,
    },
  ];

  const nowUtc = new Date();
  const currentUtcDay = nowUtc.getUTCDay();
  const currentUtcHour = nowUtc.getUTCHours();

  if (!canAccessAdInvestigator) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10" dir={isEn ? 'ltr' : 'rtl'}>
        <div className={`rounded-2xl border p-8 text-center max-w-2xl mx-auto space-y-3 ${cardBg}`}>
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn
              ? 'Access Denied — AD Lockout & Event Investigator'
              : 'عدم دسترسی — ردیاب قفل و رویدادهای کاربر AD'}
          </h2>
          <p className={`text-xs leading-relaxed ${textMuted}`}>
            {isEn
              ? 'Your PostgreSQL RBAC access policy does not grant permission to open AD Lockout & Event Investigator (canViewHelpdeskAdInvestigator).'
              : 'پالیسی دسترسی فعلی شما فاقد مجوز مشاهده صفحه ردیاب منشأ قفل و رویدادهای کاربر AD (canViewHelpdeskAdInvestigator) است.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div dir={isEn ? 'ltr' : 'rtl'} className="space-y-4 pb-6">
      {/* Header & Target User Investigation Bar */}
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
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${textPrimary}`}>
                  {isEn
                    ? 'AD Lockout Source & User Audit Investigator'
                    : 'ردیاب منشأ قفل اکانت و رویدادهای کاربر AD'}
                </h1>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={
                    isEn
                      ? 'PDC Event 4740 & AD Group Change Investigator'
                      : 'ردیاب رویدادهای قفل ۴۷۴۰ و تغییرات عضویت گروه‌ها'
                  }
                  infoWhatEn="Queries the PDC Emulator and Domain Controllers directly for Event ID 4740 (Account Lockout source computer), 4771/4625 failed auth IPs, 4728/4729/4732 sensitive group membership changes, and inspects the target user's logonHours schedule, userWorkstations, and profile hygiene."
                  infoWhatFa="مستقیماً از PDC Emulator و دامین کنترلرها رویدادهای Event ID 4740 (نام دقیق سیستم مسبب قفل)، 4771/4625 (تلاش‌های ناموفق با IP)، 4728/4729/4732 (تاریخچه اضافه‌شدن یا حذف توسط ادمین‌ها) را استخراج کرده و هم‌زمان محدودیت ساعات/سیستم ورود و بهداشت پروفایل کاربر را بررسی می‌کند."
                  infoWhyEn="Lets HelpDesk resolve recurring account lockouts in seconds (cached credentials on a PC, mobile Exchange, mapped drive, or scheduled task) and pinpoint why a user is denied login or who modified sensitive AD groups."
                  infoWhyFa="به کارشناس هلپ‌دسک اجازه می‌دهد در چند ثانیه منشأ دقیق قفل مداوم کاربر (رمز قدیمی کش‌شده روی یک سیستم، موبایل یا تسک) و دلیل مسدود شدن ورود یا ادمین تغییر‌دهنده گروه حساس را پیدا کند."
                  infoExampleEn="Username: j.doe (or leave empty for domain-wide 4740 & 4728 logs)"
                  infoExampleFa="نام کاربری: j.doe (یا خالی بگذارید برای بررسی رویدادهای کل دامین)"
                />
              </div>
              <p className={`text-xs sm:text-sm mt-0.5 ${textMuted}`}>
                {isEn
                  ? 'Trace PDC Event ID 4740 lockout caller computers, single-user logonHours / workstation locks, profile hygiene, and Event 4728/4729/4732 admin changes.'
                  : 'ردیابی نام سیستم قفل‌کننده در Event 4740 روی PDC، بررسی محدودیت ساعت و کامپیوتر کاربر، بهداشت اطلاعات و تاریخچه تغییرات عضویت گروه‌ها.'}
              </p>
            </div>
          </div>

          {/* Cross-Page Navigation */}
          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToAdAudit && (
              <button
                type="button"
                onClick={onNavigateToAdAudit}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-teal-50 border-teal-200 text-teal-700 hover:bg-teal-100'
                    : 'bg-teal-500/15 border-teal-500/35 text-teal-300 hover:bg-teal-500/25'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isEn ? 'AD Security & Hygiene Audit' : 'ممیزی امنیت و بهداشت AD'}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
            {onNavigateToUserHelpdesk && (
              <button
                type="button"
                onClick={() => onNavigateToUserHelpdesk(userDiag?.found ? userDiag.samAccountName : ram.targetUsername || undefined)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{isEn ? 'AD User HelpDesk' : 'پشتیبانی کاربر AD'}</span>
              </button>
            )}
            {onNavigateToGroupHelpdesk && (
              <button
                type="button"
                onClick={() => onNavigateToGroupHelpdesk()}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{isEn ? 'AD Group HelpDesk' : 'پشتیبانی گروه AD'}</span>
              </button>
            )}
            {onNavigateToEndpointHelpdesk && (
              <button
                type="button"
                onClick={onNavigateToEndpointHelpdesk}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <span>{isEn ? 'Endpoint HelpDesk' : 'هلپ‌دسک سیستم‌ها'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Target User Input + Search + Investigate Action Bar */}
        <div className={`rounded-xl border p-3.5 space-y-3 ${subSurfaceBg}`}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            {/* Target Username with Directory Search Dropdown */}
            <div className="lg:col-span-5 relative">
              <label className={`block text-xs font-semibold mb-1 ${textPrimary}`}>
                {isEn
                  ? 'Target Domain Username (optional — empty scans domain-wide 4740 & 4728/4729/4732)'
                  : 'نام کاربری هدف در دامین (اختیاری — در صورت خالی بودن رویدادهای کل دامین خوانده می‌شود)'}
              </label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <Search className={`w-4 h-4 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${textMuted}`} />
                  <input
                    type="text"
                    value={ram.targetUsername}
                    onChange={(e) =>
                      patchHelpdeskAdInvestigatorRamSnapshot({ targetUsername: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setDropdownOpen(false);
                        void runAdInvestigateFromRam();
                      }
                    }}
                    placeholder={
                      isEn ? 'sAMAccountName or user@domain.local...' : 'نام کاربری مثل a.ahmadi یا UPN...'
                    }
                    className={`w-full ${isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'} py-2 rounded-xl border text-xs sm:text-sm outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                        : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-indigo-500'
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleRunSearch()}
                  disabled={ram.userSearchLoading}
                  title={isEn ? 'Search AD users (or list locked users if empty)' : 'جستجو در دایرکتوری (یا لیست کاربران قفل‌شده)'}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {ram.userSearchLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Users className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">{isEn ? 'Find User' : 'جستجو'}</span>
                </button>
              </div>

              {/* Autocomplete Picker Dropdown */}
              {dropdownOpen && (ram.userSearchResults.length > 0 || ram.userSearchError) && (
                <div
                  className={`absolute left-0 right-0 mt-1 rounded-xl border shadow-2xl z-30 max-h-72 overflow-y-auto ${
                    isLightMode
                      ? 'bg-white border-slate-200'
                      : 'bg-slate-900 border-slate-700'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between px-3 py-1.5 border-b text-[11px] font-semibold ${
                      isLightMode ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <span>
                      {ram.userSearchError
                        ? ram.userSearchError
                        : isEn
                        ? `Directory Matches (${ram.userSearchResults.length})`
                        : `نتایج جستجو (${ram.userSearchResults.length})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDropdownOpen(false)}
                      className="text-xs hover:underline cursor-pointer"
                    >
                      {isEn ? 'Close' : 'بستن'}
                    </button>
                  </div>
                  {ram.userSearchResults.map((u) => (
                    <button
                      key={u.samAccountName}
                      type="button"
                      onClick={() => handlePickUser(u.samAccountName)}
                      className={`w-full text-start px-3 py-2 border-b last:border-b-0 flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                        isLightMode
                          ? 'border-slate-100 hover:bg-indigo-50'
                          : 'border-slate-800/80 hover:bg-indigo-500/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`font-mono font-bold ${textPrimary}`}>
                            {u.samAccountName}
                          </span>
                          <span className={textMuted}>— {u.displayName}</span>
                          {u.accountLocked && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold text-[10px]">
                              {isEn ? 'LOCKED' : 'قفل'}
                            </span>
                          )}
                          {!u.accountEnabled && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-500/20 text-slate-400 text-[10px]">
                              {isEn ? 'Disabled' : 'غیرفعال'}
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] truncate ${textMuted}`}>
                          {[u.department, u.mail, u.ouPath].filter(Boolean).join(' · ') || u.userPrincipalName}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-indigo-500 shrink-0">
                        {isEn ? 'Investigate →' : 'بررسی ←'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Lookback Window */}
            <div className="lg:col-span-2">
              <label className={`block text-xs font-semibold mb-1 ${textPrimary}`}>
                {isEn ? 'Event Lookback Window' : 'بازه زمانی رویدادها'}
              </label>
              <select
                value={ram.lookbackHours}
                onChange={(e) =>
                  patchHelpdeskAdInvestigatorRamSnapshot({ lookbackHours: Number(e.target.value) })
                }
                className={`w-full px-3 py-2 rounded-xl border text-xs sm:text-sm outline-none ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-900'
                    : 'bg-slate-900 border-slate-700 text-slate-100'
                }`}
              >
                <option value={24}>{isEn ? 'Last 24 Hours' : '۲۴ ساعت اخیر'}</option>
                <option value={72}>{isEn ? 'Last 3 Days (72h)' : '۳ روز اخیر (۷۲ ساعت)'}</option>
                <option value={168}>{isEn ? 'Last 7 Days (168h)' : '۷ روز اخیر (۱۶۸ ساعت)'}</option>
                <option value={336}>{isEn ? 'Last 14 Days' : '۱۴ روز اخیر'}</option>
                <option value={720}>{isEn ? 'Last 30 Days (Max)' : '۳۰ روز اخیر (حداکثر)'}</option>
              </select>
            </div>

            {/* Action Buttons */}
            <div className="lg:col-span-5 flex flex-wrap items-center justify-end gap-2">
              {data && (
                <>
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
                    <span>{isEn ? 'Export CSV' : 'خروجی CSV'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadHtmlReport}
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
                onClick={() => wipeHelpdeskAdInvestigatorRamSession()}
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
                onClick={() => {
                  setDropdownOpen(false);
                  void runAdInvestigateFromRam();
                }}
                disabled={ram.loading}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-indigo-600/25 disabled:opacity-50 cursor-pointer transition"
              >
                {ram.loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>
                  {ram.loading
                    ? isEn
                      ? 'Investigating PDC & AD...'
                      : 'در حال بررسی PDC و AD...'
                    : isEn
                    ? 'Investigate Lockout & Audit'
                    : 'بررسی و ردیابی'}
                </span>
              </button>
            </div>
          </div>

          {/* Connection Context & RAM Admin Override Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-500/15">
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
                    ? 'Panel AD not configured — enable RAM DC Admin creds'
                    : 'AD پنل تنظیم نشده — اعتبار ادمین موقت (RAM) را فعال کنید'}
                </span>
              </div>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2 py-1 rounded-lg">
                <input
                  type="checkbox"
                  checked={ram.useCustomAdminCreds}
                  onChange={(e) =>
                    patchHelpdeskAdInvestigatorRamSnapshot({ useCustomAdminCreds: e.target.checked })
                  }
                  className="rounded border-slate-500 text-indigo-500 focus:ring-indigo-500"
                />
                <span className={`font-medium ${textPrimary}`}>
                  {isEn ? 'RAM DC Admin Credentials (for PDC Security Logs)' : 'اعتبار ادمین در RAM (برای لاگ Security روی PDC)'}
                </span>
              </label>

              <button
                type="button"
                onClick={() =>
                  patchHelpdeskAdInvestigatorRamSnapshot({ showAdvancedConn: !ram.showAdvancedConn })
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{isEn ? 'DC & Transport' : 'DC و پروتکل'}</span>
                {ram.showAdvancedConn ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Optional Advanced DC / Transport & RAM Creds */}
          {(ram.useCustomAdminCreds || ram.showAdvancedConn) && (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t ${
                isLightMode ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              {ram.useCustomAdminCreds && (
                <>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'DC Admin Username (RAM Only)' : 'نام کاربری ادمین DC (فقط RAM)'}
                    </label>
                    <input
                      type="text"
                      value={ram.adminUsername}
                      onChange={(e) =>
                        patchHelpdeskAdInvestigatorRamSnapshot({ adminUsername: e.target.value })
                      }
                      placeholder="DOMAIN\\administrator"
                      autoComplete="off"
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'DC Admin Password (RAM Only)' : 'رمز ادمین DC (فقط RAM)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        value={ram.adminPassword}
                        onChange={(e) =>
                          patchHelpdeskAdInvestigatorRamSnapshot({ adminPassword: e.target.value })
                        }
                        placeholder="••••••••"
                        autoComplete="new-password"
                        className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                          isEn ? 'pr-8' : 'pl-8'
                        } ${
                          isLightMode
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-slate-900 border-slate-700 text-slate-100'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((v) => !v)}
                        className={`absolute top-1.5 ${isEn ? 'right-2' : 'left-2'} ${textMuted} cursor-pointer`}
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
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'Override DC / PDC Host' : 'آدرس DC / PDC مشخص'}
                    </label>
                    <input
                      type="text"
                      value={ram.domainController}
                      onChange={(e) =>
                        patchHelpdeskAdInvestigatorRamSnapshot({ domainController: e.target.value })
                      }
                      placeholder={isEn ? 'Auto-discover PDC & DCs' : 'شناسایی خودکار PDC و DC'}
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'LDAP Protocol' : 'پروتکل LDAP'}
                    </label>
                    <select
                      value={ram.ldapProtocol}
                      onChange={(e) =>
                        patchHelpdeskAdInvestigatorRamSnapshot({
                          ldapProtocol: e.target.value as 'auto' | 'ldaps' | 'ldap',
                        })
                      }
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    >
                      <option value="auto">{isEn ? 'Auto (LDAPS → LDAP)' : 'خودکار (LDAPS ← LDAP)'}</option>
                      <option value="ldaps">LDAPS (636)</option>
                      <option value="ldap">LDAP (389)</option>
                    </select>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      {isEn ? 'Event Log Transport' : 'روش خواندن Event Log'}
                    </label>
                    <select
                      value={ram.winrmProtocol}
                      onChange={(e) =>
                        patchHelpdeskAdInvestigatorRamSnapshot({
                          winrmProtocol: e.target.value as
                            | 'auto'
                            | 'winrm_https'
                            | 'winrm_http'
                            | 'smb_rpc',
                        })
                      }
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    >
                      <option value="auto">{isEn ? 'Auto (WinRM → SMB/RPC)' : 'خودکار (WinRM ← SMB/RPC)'}</option>
                      <option value="winrm_https">WinRM HTTPS (5986)</option>
                      <option value="winrm_http">WinRM HTTP (5985)</option>
                      <option value="smb_rpc">SMB/RPC (wevtutil)</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Error Banner */}
        {ram.error && (
          <div
            className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs sm:text-sm ${
              isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
            }`}
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
            <div className="min-w-0">
              <div className="font-bold">
                {isEn ? 'AD Investigation Error' : 'خطا در بررسی اکتیودایرکتوری'}
              </div>
              <div className="mt-0.5 break-words">{isEn ? ram.error : ram.errorFa || ram.error}</div>
            </div>
          </div>
        )}
      </div>

      {/* Empty Initial Prompt */}
      {!data && !ram.loading && (
        <div className={`rounded-2xl border p-10 text-center space-y-3 ${cardBg}`}>
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className={`text-base sm:text-lg font-bold ${textPrimary}`}>
            {isEn
              ? 'Ready to Trace Lockouts, User Restrictions & Group Changes'
              : 'آماده ردیابی قفل اکانت، محدودیت‌های کاربر و تغییرات گروه‌ها'}
          </h2>
          <p className={`text-xs sm:text-sm max-w-2xl mx-auto ${textMuted}`}>
            {isEn
              ? 'Enter a domain username (or leave blank to inspect domain-wide Event ID 4740 lockout events and Event IDs 4728/4729/4732 sensitive group changes from your PDC Emulator).'
              : 'نام کاربری مورد نظر را وارد یا از دکمه جستجو انتخاب کنید (یا کادر را خالی بگذارید تا تمام رویدادهای قفل ۴۷۴۰ و تغییرات گروه‌های ۴۷۲۸/۴۷۲۹/۴۷۳۲ از روی PDC نمایش داده شوند).'}
          </p>
        </div>
      )}

      {/* Results Area */}
      {data && (
        <>
          {/* Connection & Event Log Transport Telemetry Banner */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
              data.connectionInfo.eventLogTransport === 'unavailable'
                ? isLightMode
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                : isLightMode
                ? 'bg-slate-50 border-slate-200 text-slate-700'
                : 'bg-slate-900/80 border-slate-800 text-slate-300'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Server className="w-4 h-4 shrink-0 text-indigo-400" />
              <span className="font-semibold">
                {data.connectionInfo.domainName} · DC: {data.connectionInfo.domainController} · PDC:{' '}
                {data.connectionInfo.pdcHost}
              </span>
              <span className="opacity-50">|</span>
              <span>
                {isEn ? data.connectionInfo.eventLogNoteEn : data.connectionInfo.eventLogNoteFa}
              </span>
            </div>
            <span className={textMuted}>
              {isEn ? 'Collected:' : 'زمان:'} {formatDateDisplay(data.collectedAt, isEn)}
            </span>
          </div>

          {/* Root-Cause Diagnostic Banners (when target user inspected) */}
          {userDiag && (
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                      userDiag.accountLocked
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                        : !userDiag.accountEnabled || userDiag.accountExpired || userDiag.passwordExpired
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    }`}
                  >
                    {userDiag.accountLocked ? (
                      <Lock className="w-5 h-5" />
                    ) : userDiag.accountEnabled ? (
                      <UserCheck className="w-5 h-5" />
                    ) : (
                      <UserX className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-bold text-sm sm:text-base ${textPrimary}`}>
                        {userDiag.displayName}
                      </span>
                      <span className={`font-mono text-xs px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400`}>
                        {userDiag.samAccountName}
                      </span>
                      {userDiag.accountLocked && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-400 text-[11px] font-bold">
                          {isEn ? 'LOCKED OUT' : 'اکانت قفل است'}
                        </span>
                      )}
                      {!userDiag.accountEnabled && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-500/25 text-slate-300 text-[11px] font-bold">
                          {isEn ? 'DISABLED' : 'غیرفعال'}
                        </span>
                      )}
                    </div>
                    {userDiag.ouPath && (
                      <div className={`text-[11px] font-mono ${textMuted}`}>{userDiag.ouPath}</div>
                    )}
                  </div>
                </div>
                {userDiag.found && (
                  <div className={`text-xs flex flex-wrap gap-3 ${textMuted}`}>
                    <span>
                      {isEn ? 'BadPwd (All DCs):' : 'رمز اشتباه (کل DCها):'}{' '}
                      <strong className={textPrimary}>{userDiag.totalBadPwdCount}</strong>
                      {userDiag.lockoutThreshold !== null ? ` / ${userDiag.lockoutThreshold}` : ''}
                    </span>
                    <span>
                      {isEn ? 'Last Logon:' : 'آخرین ورود:'}{' '}
                      <strong className={textPrimary}>
                        {formatDateDisplay(userDiag.lastLogon, isEn)}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {userDiag.rootCauses.map((rc) => {
                  const style =
                    rc.severity === 'critical'
                      ? isLightMode
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-rose-500/10 border-rose-500/35 text-rose-100'
                      : rc.severity === 'warning'
                      ? isLightMode
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-amber-500/10 border-amber-500/35 text-amber-100'
                      : rc.severity === 'info'
                      ? isLightMode
                        ? 'bg-sky-50 border-sky-200 text-sky-900'
                        : 'bg-sky-500/10 border-sky-500/35 text-sky-100'
                      : isLightMode
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-100';

                  const Icon =
                    rc.severity === 'critical'
                      ? XCircle
                      : rc.severity === 'warning'
                      ? AlertTriangle
                      : rc.severity === 'info'
                      ? AlertCircle
                      : CheckCircle2;

                  return (
                    <div key={rc.code} className={`rounded-xl border p-3 flex items-start gap-2.5 ${style}`}>
                      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0 text-xs">
                        <div className="font-bold">{isEn ? rc.titleEn : rc.titleFa}</div>
                        <div className="mt-0.5 opacity-90">{isEn ? rc.detailEn : rc.detailFa}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Interactive KPI Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <button
              type="button"
              onClick={() => setSubTab('lockout_4740')}
              className={`text-start rounded-xl border p-3 transition cursor-pointer ${
                ram.activeSubTab === 'lockout_4740'
                  ? 'border-rose-500/60 ring-1 ring-rose-500/30'
                  : ''
              } ${cardBg}`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Lockouts (Event 4740)' : 'قفل اکانت (Event 4740)'}
              </div>
              <div className="text-xl font-bold mt-1 text-rose-500">{lockout4740Count}</div>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('lockout_4740')}
              className={`text-start rounded-xl border p-3 transition cursor-pointer ${cardBg}`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Failed Auth (4771/4625)' : 'ورود ناموفق (4771/4625)'}
              </div>
              <div className="text-xl font-bold mt-1 text-amber-500">{authFailCount}</div>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('lockout_4740')}
              className={`text-start rounded-xl border p-3 transition cursor-pointer ${cardBg}`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Caller Computers / IPs' : 'سیستم‌ها / IPهای مسبب'}
              </div>
              <div className={`text-xl font-bold mt-1 ${textPrimary}`}>
                {data.callerSummaries.length}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('restrictions_hygiene')}
              className={`text-start rounded-xl border p-3 transition cursor-pointer ${
                ram.activeSubTab === 'restrictions_hygiene'
                  ? 'border-indigo-500/60 ring-1 ring-indigo-500/30'
                  : ''
              } ${cardBg}`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Logon Restrictions' : 'محدودیت ورود کاربر'}
              </div>
              <div className={`text-xl font-bold mt-1 ${textPrimary}`}>
                {userDiag?.found
                  ? userDiag.restrictions.hasHoursRestriction ||
                    userDiag.restrictions.hasWorkstationRestriction
                    ? isEn
                      ? 'Restricted'
                      : 'محدود'
                    : isEn
                    ? '24/7 Open'
                    : 'آزاد'
                  : '—'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('restrictions_hygiene')}
              className={`text-start rounded-xl border p-3 transition cursor-pointer ${cardBg}`}
            >
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Profile Hygiene Score' : 'بهداشت اطلاعات کاربر'}
              </div>
              <div
                className={`text-xl font-bold mt-1 ${
                  userDiag?.found
                    ? userDiag.hygiene.completenessPercent === 100
                      ? 'text-emerald-500'
                      : 'text-amber-500'
                    : textPrimary
                }`}
              >
                {userDiag?.found ? `${userDiag.hygiene.completenessPercent}%` : '—'}
              </div>
            </button>

            {canSeeGroupChanges && (
              <button
                type="button"
                onClick={() => setSubTab('group_changes')}
                className={`text-start rounded-xl border p-3 transition cursor-pointer ${
                  ram.activeSubTab === 'group_changes'
                    ? 'border-violet-500/60 ring-1 ring-violet-500/30'
                    : ''
                } ${cardBg}`}
              >
                <div className={`text-[11px] font-medium ${textMuted}`}>
                  {isEn ? 'Group Changes (4728/32)' : 'تغییرات گروه (4728/32)'}
                </div>
                <div className="text-xl font-bold mt-1 text-violet-500">
                  {data.groupChangeEvents.length}
                </div>
              </button>
            )}
          </div>

          {/* Sub-Tabs Navigation Bar */}
          <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
            <div
              className={`flex flex-wrap gap-1 p-2 border-b ${
                isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              {tabs
                .filter((tb) => !tb.hidden)
                .map((tb) => {
                  const Icon = tb.icon;
                  const active = ram.activeSubTab === tb.id;
                  return (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => setSubTab(tb.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                          : isLightMode
                          ? 'text-slate-700 hover:bg-slate-200/70'
                          : 'text-slate-300 hover:bg-slate-800/80'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{isEn ? tb.labelEn : tb.labelFa}</span>
                      {typeof tb.count === 'number' && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                            active
                              ? 'bg-white/20 text-white'
                              : isLightMode
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {tb.count}
                        </span>
                      )}
                      {typeof tb.alertCount === 'number' && tb.alertCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-rose-500 text-white">
                          {tb.alertCount}!
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>

            {/* TAB 1: LOCKOUT SOURCE (EVENT 4740) */}
            {ram.activeSubTab === 'lockout_4740' && (
              <div className="p-4 space-y-4">
                {/* Caller Computers / Source IPs Summary */}
                {data.callerSummaries.length > 0 && (
                  <div className="space-y-2">
                    <div className={`text-xs font-bold flex items-center gap-1.5 ${textPrimary}`}>
                      <Monitor className="w-4 h-4 text-rose-500" />
                      <span>
                        {isEn
                          ? 'Top Lockout Source Computers & Client IPs'
                          : 'سیستم‌ها و آدرس‌های مسبب بیشترین قفل شدن اکانت'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {data.callerSummaries.slice(0, 8).map((c, idx) => (
                        <button
                          key={`${c.callerComputer}-${c.sourceIp}-${idx}`}
                          type="button"
                          onClick={() => setLockSearch(c.callerComputer || c.sourceIp)}
                          className={`text-start rounded-xl border p-3 transition cursor-pointer hover:border-rose-500/50 ${subSurfaceBg}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-mono font-bold text-xs truncate ${textPrimary}`}>
                              {c.callerComputer || c.sourceIp || '—'}
                            </span>
                            {c.lockoutCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[10px] font-bold">
                                4740 ×{c.lockoutCount}
                              </span>
                            )}
                          </div>
                          {c.sourceIp && c.sourceIp !== c.callerComputer && (
                            <div className={`text-[11px] font-mono mt-0.5 ${textMuted}`}>
                              IP: {c.sourceIp}
                            </div>
                          )}
                          <div className={`text-[11px] mt-1 flex items-center justify-between ${textMuted}`}>
                            <span>
                              {isEn ? 'Failed Auth:' : 'ناموفق:'} {c.failedAuthCount}
                            </span>
                            <span className="truncate max-w-[130px]">
                              {c.affectedUsers.join(', ')}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Search & Filter Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', en: 'All Security Events', fa: 'همه رویدادها' },
                        { id: 'locked_out', en: 'Lockouts (4740)', fa: 'قفل اکانت (۴۷۴۰)' },
                        { id: 'unlocked', en: 'Unlocks (4767)', fa: 'باز شدن قفل (۴۷۶۷)' },
                        { id: 'auth_fail', en: 'Pre-Auth / NTLM Fails (4771/4625)', fa: 'خطای احراز هویت (۴۷۷۱/۴۶۲۵)' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setLockTypeFilter(f.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                          lockTypeFilter === f.id
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : isLightMode
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {isEn ? f.en : f.fa}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-72">
                    <Search className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${textMuted}`} />
                    <input
                      type="text"
                      value={lockSearch}
                      onChange={(e) => setLockSearch(e.target.value)}
                      placeholder={
                        isEn ? 'Filter caller PC, IP, user, DC...' : 'جستجو نام سیستم، IP، کاربر، DC...'
                      }
                      className={`w-full ${isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-1.5 rounded-lg border text-xs outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    />
                  </div>
                </div>

                {/* Lockout Timeline Table */}
                <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr
                          className={`border-b text-start ${
                            isLightMode
                              ? 'bg-slate-100 border-slate-200 text-slate-700'
                              : 'bg-slate-900 border-slate-800 text-slate-300'
                          }`}
                        >
                          <th className="p-2.5 font-bold">{isEn ? 'Time' : 'زمان'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Event' : 'رویداد'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Target User' : 'کاربر هدف'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Caller Computer' : 'سیستم مسبب (Caller)'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Source IP' : 'آی‌پی مبدا'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'DC Host' : 'دامین کنترلر'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Detail / Actor' : 'علت / ادمین'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-500/15">
                        {paginate(filteredLockoutEvents, lockPage).slice.map((ev, i) => (
                          <tr
                            key={`${ev.eventId}-${ev.timestamp}-${i}`}
                            className={
                              isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'
                            }
                          >
                            <td className={`p-2.5 font-mono whitespace-nowrap ${textMuted}`}>
                              {formatDateDisplay(ev.timestamp, isEn)}
                            </td>
                            <td className="p-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono font-bold text-[11px] ${
                                  ev.eventId === 4740
                                    ? 'bg-rose-500/20 text-rose-400'
                                    : ev.eventId === 4767
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'bg-amber-500/20 text-amber-400'
                                }`}
                              >
                                {ev.eventId === 4740 ? (
                                  <Lock className="w-3 h-3" />
                                ) : ev.eventId === 4767 ? (
                                  <Unlock className="w-3 h-3" />
                                ) : (
                                  <AlertTriangle className="w-3 h-3" />
                                )}
                                {ev.eventId}
                              </span>
                            </td>
                            <td className={`p-2.5 font-mono font-semibold ${textPrimary}`}>
                              <button
                                type="button"
                                onClick={() => void runAdInvestigateFromRam(ev.targetUser)}
                                className="hover:underline text-indigo-400 cursor-pointer"
                                title={isEn ? 'Inspect this user' : 'بررسی دقیق این کاربر'}
                              >
                                {ev.targetUser}
                              </button>
                            </td>
                            <td className={`p-2.5 font-mono font-bold ${ev.callerComputer ? 'text-rose-400' : textMuted}`}>
                              {ev.callerComputer || '—'}
                            </td>
                            <td className={`p-2.5 font-mono ${textPrimary}`}>
                              {ev.sourceIp || '—'}
                            </td>
                            <td className={`p-2.5 font-mono ${textMuted}`}>{ev.dcHost}</td>
                            <td className={`p-2.5 ${textPrimary}`}>
                              <div>{isEn ? ev.reasonEn : ev.reasonFa}</div>
                              {ev.actor && (
                                <div className={`text-[11px] font-mono ${textMuted}`}>
                                  {isEn ? 'By:' : 'توسط:'} {ev.actor}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                        {filteredLockoutEvents.length === 0 && (
                          <tr>
                            <td colSpan={7} className={`p-8 text-center ${textMuted}`}>
                              {isEn
                                ? 'No matching lockout or failed logon events were returned in this lookback window.'
                                : 'هیچ رویداد قفل یا احراز هویت ناموفق منطبق با فیلتر در این بازه زمانی یافت نشد.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderPagination(filteredLockoutEvents.length, lockPage, setLockPage)}
                </div>
              </div>
            )}

            {/* TAB 2: USER RESTRICTIONS & PROFILE HYGIENE */}
            {ram.activeSubTab === 'restrictions_hygiene' && (
              <div className="p-4 space-y-5">
                {!userDiag || !userDiag.found ? (
                  <div className={`rounded-xl border p-8 text-center space-y-2 ${subSurfaceBg}`}>
                    <Laptop className="w-8 h-8 mx-auto text-indigo-400" />
                    <div className={`font-bold text-sm ${textPrimary}`}>
                      {userDiag && !userDiag.found
                        ? isEn
                          ? `User "${userDiag.samAccountName}" was not found in Active Directory.`
                          : `کاربر «${userDiag.samAccountName}» در اکتیودایرکتوری یافت نشد.`
                        : isEn
                        ? 'Enter or search a Target Domain Username above to inspect their individual logonHours matrix, allowed workstations, and AD profile hygiene.'
                        : 'برای مشاهده جدول ساعات مجاز ورود (logonHours)، سیستم‌های مجاز و وضعیت بهداشت پروفایل یک کاربر، نام کاربری را در کادر بالا وارد یا انتخاب کنید.'}
                    </div>
                    {onNavigateToAdAudit && (
                      <button
                        type="button"
                        onClick={onNavigateToAdAudit}
                        className="mt-2 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          {isEn
                            ? 'Or view Domain-Wide Restrictions & Hygiene List'
                            : 'یا مشاهده لیست کامل محدودیت‌ها و بهداشت کل دامین'}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Row 1: Logon Hours Matrix + Workstations + Multi-DC BadPwd */}
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                      {/* 7x24 UTC Logon Hours Matrix */}
                      <div className={`xl:col-span-2 rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-indigo-400" />
                            <h3 className={`text-sm font-bold ${textPrimary}`}>
                              {isEn
                                ? 'Logon Hours Schedule (UTC Weekly Matrix)'
                                : 'جدول ساعات مجاز ورود (ساعت جهانی UTC)'}
                            </h3>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              !userDiag.restrictions.hasHoursRestriction
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : userDiag.restrictions.currentlyAllowedByUtcSchedule
                                ? 'bg-sky-500/15 text-sky-400'
                                : 'bg-rose-500/20 text-rose-400'
                            }`}
                          >
                            {!userDiag.restrictions.hasHoursRestriction
                              ? isEn
                                ? 'Unrestricted (24/7)'
                                : 'آزاد (۲۴ ساعته / ۷ روز)'
                              : userDiag.restrictions.currentlyAllowedByUtcSchedule
                              ? isEn
                                ? 'Allowed Now (UTC)'
                                : 'در این ساعت مجاز است (UTC)'
                              : isEn
                              ? 'BLOCKED Right Now (UTC)'
                              : 'در همین ساعت مسدود است (UTC)'}
                          </span>
                        </div>

                        <p className={`text-xs ${textMuted}`}>
                          {isEn
                            ? userDiag.restrictions.logonHoursSummaryEn
                            : userDiag.restrictions.logonHoursSummaryFa}
                        </p>

                        <div className="overflow-x-auto">
                          <div className="min-w-[560px]">
                            <div className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-0.5 text-[9px] text-center mb-1">
                              <div />
                              {Array.from({ length: 24 }, (_, h) => (
                                <div
                                  key={h}
                                  className={`font-mono ${
                                    h === currentUtcHour
                                      ? 'font-extrabold text-indigo-400'
                                      : textMuted
                                  }`}
                                >
                                  {String(h).padStart(2, '0')}
                                </div>
                              ))}
                            </div>
                            {userDiag.restrictions.logonHoursGridUtc.map((row, dayIdx) => (
                              <div
                                key={dayIdx}
                                className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-0.5 items-center mb-0.5"
                              >
                                <div
                                  className={`text-[11px] font-medium truncate ${
                                    dayIdx === currentUtcDay ? 'font-bold text-indigo-400' : textMuted
                                  }`}
                                >
                                  {isEn ? UTC_DAY_LABELS_EN[dayIdx] : UTC_DAY_LABELS_FA[dayIdx]}
                                </div>
                                {row.map((allowed, hrIdx) => {
                                  const isNow =
                                    dayIdx === currentUtcDay && hrIdx === currentUtcHour;
                                  return (
                                    <div
                                      key={hrIdx}
                                      title={`${UTC_DAY_LABELS_EN[dayIdx]} ${String(hrIdx).padStart(2, '0')}:00 UTC — ${
                                        allowed ? 'Allowed' : 'Denied'
                                      }`}
                                      className={`h-4 rounded-[3px] ${
                                        allowed
                                          ? 'bg-emerald-500/75'
                                          : 'bg-rose-500/45'
                                      } ${isNow ? 'ring-2 ring-indigo-400' : ''}`}
                                    />
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Workstations + Multi-DC BadPwd Breakdown */}
                      <div className="space-y-4">
                        <div className={`rounded-xl border p-4 space-y-2.5 ${subSurfaceBg}`}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Laptop className="w-4 h-4 text-indigo-400" />
                              <h3 className={`text-sm font-bold ${textPrimary}`}>
                                {isEn ? 'Allowed Workstations' : 'سیستم‌های مجاز (Log On To)'}
                              </h3>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                userDiag.restrictions.hasWorkstationRestriction
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-emerald-500/15 text-emerald-400'
                              }`}
                            >
                              {userDiag.restrictions.hasWorkstationRestriction
                                ? `${userDiag.restrictions.allowedWorkstations.length}`
                                : isEn
                                ? 'All PCs'
                                : 'همه سیستم‌ها'}
                            </span>
                          </div>
                          {userDiag.restrictions.hasWorkstationRestriction ? (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {userDiag.restrictions.allowedWorkstations.map((ws) => (
                                <span
                                  key={ws}
                                  className={`px-2 py-1 rounded-lg border font-mono text-xs font-semibold ${
                                    isLightMode
                                      ? 'bg-white border-amber-300 text-amber-900'
                                      : 'bg-slate-900 border-amber-500/40 text-amber-300'
                                  }`}
                                >
                                  {ws}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className={`text-xs ${textMuted}`}>
                              {isEn
                                ? 'No userWorkstations attribute set — permitted to authenticate from any workstation.'
                                : 'ویژگی userWorkstations محدود نشده است؛ کاربر مجاز به ورود از تمام سیستم‌ها است.'}
                            </p>
                          )}
                        </div>

                        <div className={`rounded-xl border p-4 space-y-2.5 ${subSurfaceBg}`}>
                          <div className="flex items-center gap-2">
                            <Activity className="w-4 h-4 text-indigo-400" />
                            <h3 className={`text-sm font-bold ${textPrimary}`}>
                              {isEn ? 'Per-DC badPwdCount' : 'شمارنده رمز اشتباه به تفکیک DC'}
                            </h3>
                          </div>
                          <div className="space-y-1.5">
                            {userDiag.dcBadPwdBreakdown.map((dc) => (
                              <div
                                key={dc.dcHost}
                                className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs ${
                                  isLightMode
                                    ? 'bg-white border-slate-200'
                                    : 'bg-slate-900 border-slate-800'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className={`font-mono font-semibold truncate ${textPrimary}`}>
                                    {dc.dcHost}
                                  </div>
                                  {dc.badPasswordTime && (
                                    <div className={`text-[10px] ${textMuted}`}>
                                      {formatDateDisplay(dc.badPasswordTime, isEn)}
                                    </div>
                                  )}
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded font-mono font-bold ${
                                    dc.badPwdCount > 0
                                      ? 'bg-amber-500/20 text-amber-400'
                                      : 'bg-slate-500/15 text-slate-400'
                                  }`}
                                >
                                  {dc.badPwdCount}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Single-User AD Data Hygiene Card */}
                    <div className={`rounded-xl border p-4 space-y-3 ${subSurfaceBg}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <IdCard className="w-4 h-4 text-indigo-400" />
                          <h3 className={`text-sm font-bold ${textPrimary}`}>
                            {isEn
                              ? 'Single-User AD Profile Data Hygiene'
                              : 'بهداشت اطلاعات پروفایل کاربر در AD'}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-28 h-2 rounded-full bg-slate-500/20 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                userDiag.hygiene.completenessPercent === 100
                                  ? 'bg-emerald-500'
                                  : userDiag.hygiene.completenessPercent >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${userDiag.hygiene.completenessPercent}%` }}
                            />
                          </div>
                          <span className={`font-mono text-xs font-bold ${textPrimary}`}>
                            {userDiag.hygiene.completenessPercent}%
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {[
                          {
                            labelEn: 'Email (mail / SMTP)',
                            labelFa: 'ایمیل سازمانی',
                            value: userDiag.hygiene.mail,
                            missing: userDiag.hygiene.missingMail,
                            icon: Mail,
                          },
                          {
                            labelEn: 'Phone / Mobile',
                            labelFa: 'تلفن / موبایل',
                            value:
                              [userDiag.hygiene.telephoneNumber, userDiag.hygiene.mobile]
                                .filter(Boolean)
                                .join(' · ') || '',
                            missing: userDiag.hygiene.missingPhone,
                            icon: Phone,
                          },
                          {
                            labelEn: 'Employee ID',
                            labelFa: 'کد پرسنلی (employeeID)',
                            value: userDiag.hygiene.employeeId,
                            missing: userDiag.hygiene.missingEmployeeId,
                            icon: IdCard,
                          },
                          {
                            labelEn: 'Department',
                            labelFa: 'دپارتمان / واحد',
                            value: userDiag.hygiene.department,
                            missing: userDiag.hygiene.missingDepartment,
                            icon: Building2,
                          },
                        ].map((item, idx) => {
                          const Icon = item.icon;
                          return (
                            <div
                              key={idx}
                              className={`rounded-xl border p-3 text-xs ${
                                item.missing
                                  ? isLightMode
                                    ? 'bg-rose-50/70 border-rose-200'
                                    : 'bg-rose-500/10 border-rose-500/30'
                                  : isLightMode
                                  ? 'bg-white border-slate-200'
                                  : 'bg-slate-900 border-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className={`font-semibold flex items-center gap-1.5 ${textMuted}`}>
                                  <Icon className="w-3.5 h-3.5" />
                                  {isEn ? item.labelEn : item.labelFa}
                                </span>
                                {item.missing ? (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[10px] font-bold">
                                    {isEn ? 'MISSING' : 'خالی'}
                                  </span>
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                )}
                              </div>
                              <div className={`mt-1.5 font-mono font-semibold truncate ${textPrimary}`}>
                                {item.value || '—'}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {(userDiag.hygiene.title ||
                        userDiag.hygiene.company ||
                        userDiag.hygiene.managerCn) && (
                        <div className={`flex flex-wrap gap-4 pt-1 text-xs ${textMuted}`}>
                          {userDiag.hygiene.title && (
                            <span className="inline-flex items-center gap-1">
                              <Briefcase className="w-3.5 h-3.5" />
                              {isEn ? 'Title:' : 'عنوان شغلی:'}{' '}
                              <strong className={textPrimary}>{userDiag.hygiene.title}</strong>
                            </span>
                          )}
                          {userDiag.hygiene.company && (
                            <span>
                              {isEn ? 'Company:' : 'شرکت:'}{' '}
                              <strong className={textPrimary}>{userDiag.hygiene.company}</strong>
                            </span>
                          )}
                          {userDiag.hygiene.managerCn && (
                            <span>
                              {isEn ? 'Manager:' : 'مدیر مستقیم:'}{' '}
                              <strong className={textPrimary}>{userDiag.hygiene.managerCn}</strong>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 3: SENSITIVE GROUP MEMBERSHIP CHANGES (4728 / 4729 / 4732) */}
            {ram.activeSubTab === 'group_changes' && canSeeGroupChanges && (
              <div className="p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', en: 'All Group Changes', fa: 'همه تغییرات گروه' },
                        ...(userDiag?.found
                          ? [
                              {
                                id: 'target_only' as const,
                                en: `Target User (${userDiag.samAccountName})`,
                                fa: `فقط ${userDiag.samAccountName}`,
                              },
                            ]
                          : []),
                        { id: 'privileged', en: 'Privileged Groups Only', fa: 'فقط گروه‌های حساس' },
                        { id: 'added', en: 'Added (4728/4732/4756)', fa: 'افزوده‌شده' },
                        { id: 'removed', en: 'Removed (4729/4733/4757)', fa: 'حذف‌شده' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setGrpFilter(f.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                          grpFilter === f.id
                            ? 'bg-violet-600 border-violet-600 text-white'
                            : isLightMode
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {isEn ? f.en : f.fa}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-72">
                    <Search className={`w-3.5 h-3.5 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${textMuted}`} />
                    <input
                      type="text"
                      value={grpSearch}
                      onChange={(e) => setGrpSearch(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Filter group, member, admin actor, DC...'
                          : 'جستجو گروه، عضو، ادمین تغییر‌دهنده، DC...'
                      }
                      className={`w-full ${isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-1.5 rounded-lg border text-xs outline-none ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    />
                  </div>
                </div>

                <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr
                          className={`border-b text-start ${
                            isLightMode
                              ? 'bg-slate-100 border-slate-200 text-slate-700'
                              : 'bg-slate-900 border-slate-800 text-slate-300'
                          }`}
                        >
                          <th className="p-2.5 font-bold">{isEn ? 'Timestamp' : 'زمان'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Event / Scope' : 'رویداد / سطح'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Action' : 'عملیات'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Target Group' : 'نام گروه'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Affected Member' : 'عضو تغییر‌یافته'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'Admin Actor' : 'ادمین اجراکننده'}</th>
                          <th className="p-2.5 font-bold">{isEn ? 'DC Host' : 'دامین کنترلر'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-500/15">
                        {paginate(filteredGroupChanges, grpPage).slice.map((g, i) => (
                          <tr
                            key={`${g.eventId}-${g.timestamp}-${g.groupName}-${i}`}
                            className={
                              isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'
                            }
                          >
                            <td className={`p-2.5 font-mono whitespace-nowrap ${textMuted}`}>
                              {formatDateDisplay(g.timestamp, isEn)}
                            </td>
                            <td className="p-2.5 whitespace-nowrap">
                              <span className="font-mono font-bold text-indigo-400">{g.eventId}</span>
                              <span className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-500/15 ${textMuted}`}>
                                {g.groupScope}
                              </span>
                            </td>
                            <td className="p-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                                  g.action === 'added'
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'bg-rose-500/20 text-rose-400'
                                }`}
                              >
                                {g.action === 'added' ? (
                                  <UserPlus className="w-3 h-3" />
                                ) : (
                                  <UserMinus className="w-3 h-3" />
                                )}
                                {g.action === 'added'
                                  ? isEn
                                    ? 'Added'
                                    : 'اضافه شد'
                                  : isEn
                                  ? 'Removed'
                                  : 'حذف شد'}
                              </span>
                            </td>
                            <td className="p-2.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {onNavigateToGroupHelpdesk ? (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateToGroupHelpdesk(g.groupName)}
                                    title={isEn ? 'Inspect in Group HelpDesk' : 'بررسی در هلپ‌دسک گروه‌ها'}
                                    className="font-semibold text-indigo-400 hover:underline cursor-pointer text-start"
                                  >
                                    {g.groupName}
                                  </button>
                                ) : (
                                  <span className={`font-semibold ${textPrimary}`}>{g.groupName}</span>
                                )}
                                {g.isPrivilegedGroup && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[10px] font-bold">
                                    {isEn ? 'PRIVILEGED' : 'حساس'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-2.5">
                              <div className={`font-mono font-semibold ${textPrimary}`}>
                                {g.memberName || '—'}
                              </div>
                              {g.memberDn && g.memberDn !== '-' && (
                                <div className={`text-[10px] font-mono truncate max-w-[260px] ${textMuted}`}>
                                  {g.memberDn}
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 font-mono font-bold text-amber-400">
                              {g.actorAdmin}
                            </td>
                            <td className={`p-2.5 font-mono ${textMuted}`}>{g.dcHost}</td>
                          </tr>
                        ))}
                        {filteredGroupChanges.length === 0 && (
                          <tr>
                            <td colSpan={7} className={`p-8 text-center ${textMuted}`}>
                              {isEn
                                ? 'No Event ID 4728 / 4729 / 4732 group membership change records found in this window.'
                                : 'هیچ رویداد تغییر عضویت گروه (۴۷۲۸ / ۴۷۲۹ / ۴۷۳۲) در این بازه زمانی یافت نشد.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderPagination(filteredGroupChanges.length, grpPage, setGrpPage)}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
