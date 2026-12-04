import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Users,
  Lock,
  KeyRound,
  CalendarClock,
  Clock,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  XCircle,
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
  GitBranch,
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
  Layers,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import { AdUserGroupsDrilldownModal } from './helpdesk/AdUserGroupsDrilldownModal';
import { useModalDock } from '../context/ModalDockContext';
import {
  HelpdeskAdAuditSubTab,
  bindHelpdeskAdAuditRamOwner,
  getHelpdeskAdAuditRamSnapshot,
  openAdAuditUserGroupsDrilldown,
  patchHelpdeskAdAuditRamSnapshot,
  runAdAuditScanFromRam,
  subscribeHelpdeskAdAuditRam,
  wipeHelpdeskAdAuditRamSession,
} from '../services/helpdeskAdAuditRamSession';
import { loadActiveDirectoryConfig, isTabAllowed } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';

interface HelpDeskAdAuditViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToEndpointHelpdesk?: () => void;
  onNavigateToUserHelpdesk?: (username?: string) => void;
  onNavigateToAdInvestigator?: (username?: string) => void;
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
      hour12: false,
    });
  } catch {
    return d.toISOString().replace('T', ' ').slice(0, 16);
  }
}

export const HelpDeskAdAuditView: React.FC<HelpDeskAdAuditViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToEndpointHelpdesk,
  onNavigateToUserHelpdesk,
  onNavigateToAdInvestigator,
}) => {
  const ram = useSyncExternalStore(subscribeHelpdeskAdAuditRam, getHelpdeskAdAuditRamSnapshot);
  const { dockModal, undockModal } = useModalDock();
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // Per-tab search, filters & pagination
  const [privSearch, setPrivSearch] = useState('');
  const [privGroupFilter, setPrivGroupFilter] = useState<'all' | 'domain_admins' | 'enterprise_admins' | 'schema_admins' | 'account_operators'>('all');
  const [privMembershipFilter, setPrivMembershipFilter] = useState<'all' | 'direct' | 'nested' | 'disabled'>('all');
  const [privPage, setPrivPage] = useState(1);

  const [failedSearch, setFailedSearch] = useState('');
  const [failedRiskFilter, setFailedRiskFilter] = useState<'all' | 'locked' | 'imminent' | 'elevated'>('all');
  const [failedPage, setFailedPage] = useState(1);

  const [expSearch, setExpSearch] = useState('');
  const [expStatusFilter, setExpStatusFilter] = useState<'all' | 'expired' | 'expiring_soon' | 'scheduled_future' | 'disabled_with_groups'>('all');
  const [expPage, setExpPage] = useState(1);

  const [uacSearch, setUacSearch] = useState('');
  const [uacFlagFilter, setUacFlagFilter] = useState<'all' | 'never_expires' | 'passwd_notreqd' | 'des_only' | 'enabled_human'>('all');
  const [uacPage, setUacPage] = useState(1);

  const [pwdSearch, setPwdSearch] = useState('');
  const [pwdAgeFilter, setPwdAgeFilter] = useState<'all' | 'never_changed' | 'over_365d' | 'over_180d' | 'over_90d' | 'human_only'>('over_180d');
  const [pwdPage, setPwdPage] = useState(1);

  const [restSearch, setRestSearch] = useState('');
  const [restFilter, setRestFilter] = useState<'all' | 'hours' | 'workstations' | 'both'>('all');
  const [restPage, setRestPage] = useState(1);

  const [hygSearch, setHygSearch] = useState('');
  const [hygFilter, setHygFilter] = useState<'all_enabled' | 'all' | 'mail' | 'phone' | 'employeeId' | 'department'>('all_enabled');
  const [hygPage, setHygPage] = useState(1);

  const savedAdCfg = useMemo(() => {
    try {
      return loadActiveDirectoryConfig();
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    bindHelpdeskAdAuditRamOwner(currentUser?.id || currentUser?.username || null);
  }, [currentUser?.id, currentUser?.username]);

  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const isDomAdmin = isUserDomainAdmin(currentUser);
  const canAccessAdAudit =
    isSuper ||
    isDomAdmin ||
    !effectivePolicy ||
    isTabAllowed('helpdesk-ad-audit', effectivePolicy, currentUser);
  const canAccessAdInvestigator =
    isSuper ||
    isDomAdmin ||
    !effectivePolicy ||
    isTabAllowed('helpdesk-ad-investigator', effectivePolicy, currentUser);

  const setSubTab = useCallback((tab: HelpdeskAdAuditSubTab) => {
    patchHelpdeskAdAuditRamSnapshot({ activeSubTab: tab });
  }, []);

  const data = ram.auditData;

  // Filtered datasets
  const filteredPrivMembers = useMemo(() => {
    const list = data?.nestedPrivilegedMembers || [];
    const q = privSearch.trim().toLowerCase();
    return list.filter((m) => {
      if (privGroupFilter !== 'all' && m.privilegedGroupKey !== privGroupFilter) return false;
      if (privMembershipFilter === 'direct' && m.membershipType !== 'direct') return false;
      if (privMembershipFilter === 'nested' && m.membershipType !== 'nested') return false;
      if (privMembershipFilter === 'disabled' && m.accountEnabled !== false) return false;
      if (!q) return true;
      return (
        m.samAccountName.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        m.privilegedGroupCn.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.ouPath.toLowerCase().includes(q) ||
        m.chainPaths.some((p) => p.join(' -> ').toLowerCase().includes(q))
      );
    });
  }, [data?.nestedPrivilegedMembers, privSearch, privGroupFilter, privMembershipFilter]);

  const filteredFailedLogons = useMemo(() => {
    const list = data?.failedLogons || [];
    const q = failedSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (failedRiskFilter !== 'all' && u.riskLevel !== failedRiskFilter) return false;
      if (!q) return true;
      return (
        u.samAccountName.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        u.ouPath.toLowerCase().includes(q) ||
        u.dcBreakdown.some((d) => d.dcHost.toLowerCase().includes(q))
      );
    });
  }, [data?.failedLogons, failedSearch, failedRiskFilter]);

  const filteredExpiring = useMemo(() => {
    const list = data?.expiringAccounts || [];
    const q = expSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (expStatusFilter !== 'all' && u.expiryStatus !== expStatusFilter) return false;
      if (!q) return true;
      return (
        u.samAccountName.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        u.ouPath.toLowerCase().includes(q) ||
        u.directGroupNames.some((g) => g.toLowerCase().includes(q))
      );
    });
  }, [data?.expiringAccounts, expSearch, expStatusFilter]);

  const filteredUacFlags = useMemo(() => {
    const list = data?.dangerousUacFlags || [];
    const q = uacSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (uacFlagFilter === 'never_expires' && !u.passwordNeverExpires) return false;
      if (uacFlagFilter === 'passwd_notreqd' && !u.passwdNotReqd) return false;
      if (uacFlagFilter === 'des_only' && !u.desKeyOnly) return false;
      if (uacFlagFilter === 'enabled_human' && (!u.accountEnabled || u.isServiceAccount)) return false;
      if (!q) return true;
      return (
        u.samAccountName.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        u.ouPath.toLowerCase().includes(q) ||
        u.uacFlags.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [data?.dangerousUacFlags, uacSearch, uacFlagFilter]);

  const filteredPasswordAge = useMemo(() => {
    const list = data?.passwordAge || [];
    const q = pwdSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (pwdAgeFilter === 'never_changed' && u.ageCategory !== 'never_changed') return false;
      if (pwdAgeFilter === 'over_365d' && u.ageCategory !== 'over_365d' && u.ageCategory !== 'never_changed') return false;
      if (
        pwdAgeFilter === 'over_180d' &&
        u.ageCategory !== 'over_180d' &&
        u.ageCategory !== 'over_365d' &&
        u.ageCategory !== 'never_changed'
      ) {
        return false;
      }
      if (pwdAgeFilter === 'over_90d' && u.ageCategory === 'recent') return false;
      if (pwdAgeFilter === 'human_only' && (!u.accountEnabled || u.isServiceAccount)) return false;
      if (!q) return true;
      return (
        u.samAccountName.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        u.ouPath.toLowerCase().includes(q)
      );
    });
  }, [data?.passwordAge, pwdSearch, pwdAgeFilter]);

  const filteredRestrictions = useMemo(() => {
    const list = data?.logonRestrictions || [];
    const q = restSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (restFilter === 'hours' && !u.hasHoursRestriction) return false;
      if (restFilter === 'workstations' && !u.hasWorkstationRestriction) return false;
      if (restFilter === 'both' && (!u.hasHoursRestriction || !u.hasWorkstationRestriction)) return false;
      if (!q) return true;
      return (
        u.samAccountName.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        u.allowedWorkstations.some((w) => w.toLowerCase().includes(q)) ||
        u.logonHoursSummaryEn.toLowerCase().includes(q)
      );
    });
  }, [data?.logonRestrictions, restSearch, restFilter]);

  const filteredHygiene = useMemo(() => {
    const list = data?.profileHygiene || [];
    const q = hygSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (hygFilter === 'all_enabled' && !u.accountEnabled) return false;
      if (hygFilter === 'mail' && !u.missingMail) return false;
      if (hygFilter === 'phone' && !u.missingPhone) return false;
      if (hygFilter === 'employeeId' && !u.missingEmployeeId) return false;
      if (hygFilter === 'department' && !u.missingDepartment) return false;
      if (!q) return true;
      return (
        u.samAccountName.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.ouPath.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [data?.profileHygiene, hygSearch, hygFilter]);

  // Reset pages on filter/search change
  useEffect(() => { setPrivPage(1); }, [privSearch, privGroupFilter, privMembershipFilter]);
  useEffect(() => { setFailedPage(1); }, [failedSearch, failedRiskFilter]);
  useEffect(() => { setExpPage(1); }, [expSearch, expStatusFilter]);
  useEffect(() => { setUacPage(1); }, [uacSearch, uacFlagFilter]);
  useEffect(() => { setPwdPage(1); }, [pwdSearch, pwdAgeFilter]);
  useEffect(() => { setRestPage(1); }, [restSearch, restFilter]);
  useEffect(() => { setHygPage(1); }, [hygSearch, hygFilter]);

  const exportCsv = (filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>) => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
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
    switch (ram.activeSubTab) {
      case 'privileged':
        exportCsv(
          `ad_nested_privileged_groups_${stamp}.csv`,
          ['Privileged Group', 'SAM', 'Display Name', 'Type', 'Membership', 'Depth', 'Chain Paths', 'Enabled', 'PasswordNeverExpires', 'OU'],
          filteredPrivMembers.map((m) => [
            m.privilegedGroupCn,
            m.samAccountName,
            m.displayName,
            m.memberType,
            m.membershipType,
            m.nestingDepth,
            m.chainPaths.map((p) => p.join(' -> ')).join(' | '),
            m.accountEnabled === null ? '' : String(m.accountEnabled),
            m.passwordNeverExpires === null ? '' : String(m.passwordNeverExpires),
            m.ouPath,
          ])
        );
        break;
      case 'failed_logons':
        exportCsv(
          `ad_failed_logons_badpwd_${stamp}.csv`,
          ['SAM', 'Display Name', 'Risk', 'Account Locked', 'Total BadPwd', 'Max DC BadPwd', 'Threshold', 'Latest Attempt', 'Per-DC Breakdown', 'OU'],
          filteredFailedLogons.map((u) => [
            u.samAccountName,
            u.displayName,
            u.riskLevel,
            u.accountLocked,
            u.totalBadPwdCount,
            u.maxDcBadPwdCount,
            u.lockoutThreshold ?? '',
            u.latestBadPasswordTime || '',
            u.dcBreakdown.map((d) => `${d.dcHost}:${d.badPwdCount}`).join('; '),
            u.ouPath,
          ])
        );
        break;
      case 'expiring':
        exportCsv(
          `ad_expiring_contracts_${stamp}.csv`,
          ['SAM', 'Display Name', 'Status', 'Enabled', 'Expires At', 'Days Left', 'Direct Groups Count', 'Privileged Groups', 'Direct Groups', 'OU'],
          filteredExpiring.map((u) => [
            u.samAccountName,
            u.displayName,
            u.expiryStatus,
            u.accountEnabled ? 'Enabled' : 'Disabled',
            u.accountExpires || '',
            u.daysUntilExpiry ?? '',
            u.directGroupsCount,
            u.privilegedGroupNames.join('; '),
            u.directGroupNames.join('; '),
            u.ouPath,
          ])
        );
        break;
      case 'uac_flags':
        exportCsv(
          `ad_dangerous_uac_flags_${stamp}.csv`,
          ['SAM', 'Display Name', 'Severity', 'Enabled', 'Service Account', 'PasswordNeverExpires', 'PASSWD_NOTREQD', 'DES_ONLY', 'Password Last Set', 'OU'],
          filteredUacFlags.map((u) => [
            u.samAccountName,
            u.displayName,
            u.severity,
            u.accountEnabled,
            u.isServiceAccount,
            u.passwordNeverExpires,
            u.passwdNotReqd,
            u.desKeyOnly,
            u.pwdLastSet || '',
            u.ouPath,
          ])
        );
        break;
      case 'password_age':
        exportCsv(
          `ad_password_age_${stamp}.csv`,
          ['SAM', 'Display Name', 'Enabled', 'Service Account', 'Password Last Set', 'Age (Days)', 'Age (Months)', 'PasswordNeverExpires', 'OU'],
          filteredPasswordAge.map((u) => [
            u.samAccountName,
            u.displayName,
            u.accountEnabled,
            u.isServiceAccount,
            u.pwdLastSet || 'Never Set',
            u.passwordAgeDays ?? '',
            u.passwordAgeMonths ?? '',
            u.passwordNeverExpires,
            u.ouPath,
          ])
        );
        break;
      case 'restrictions':
        exportCsv(
          `ad_logon_restrictions_${stamp}.csv`,
          ['SAM', 'Display Name', 'Enabled', 'Hours Restricted', 'Logon Hours Summary', 'Workstations Restricted', 'Allowed Workstations', 'OU'],
          filteredRestrictions.map((u) => [
            u.samAccountName,
            u.displayName,
            u.accountEnabled,
            u.hasHoursRestriction,
            isEn ? u.logonHoursSummaryEn : u.logonHoursSummaryFa,
            u.hasWorkstationRestriction,
            u.allowedWorkstations.join('; '),
            u.ouPath,
          ])
        );
        break;
      case 'hygiene':
        exportCsv(
          `ad_profile_hygiene_${stamp}.csv`,
          ['SAM', 'Display Name', 'Enabled', 'Completeness %', 'Email', 'Phone/Mobile', 'Employee ID', 'Department', 'OU'],
          filteredHygiene.map((u) => [
            u.samAccountName,
            u.displayName,
            u.accountEnabled,
            u.completenessPercent,
            u.mail || 'MISSING',
            u.telephoneNumber || u.mobile || 'MISSING',
            u.employeeId || 'MISSING',
            u.department || 'MISSING',
            u.ouPath,
          ])
        );
        break;
    }
  };

  const handlePrintSummaryHtml = () => {
    if (!data) return;
    const dir = isEn ? 'ltr' : 'rtl';
    const title = isEn
      ? `AD Security & Hygiene Audit Report — ${data.connectionInfo.domainName}`
      : `گزارش ممیزی امنیت و بهداشت اکتیودایرکتوری — ${data.connectionInfo.domainName}`;

    const html = `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 28px; line-height: 1.5; }
  h1 { font-size: 20px; margin-bottom: 4px; color: #0f766e; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 10px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
  .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; background: #f8fafc; }
  .card .lbl { font-size: 11px; color: #475569; }
  .card .val { font-size: 18px; font-weight: 700; margin-top: 2px; }
  h2 { font-size: 15px; margin-top: 22px; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 14px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: start; }
  th { background: #f1f5f9; font-weight: 700; }
  .toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 12px; }
  .btn { border: 1px solid #0f766e; background: #0f766e; color: #fff; padding: 6px 14px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; }
  @media print { body { margin: 12px; } .no-print { display: none !important; } }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <button class="btn" onclick="window.print()">${isEn ? 'Print / Save as PDF' : 'چاپ / ذخیره PDF'}</button>
  </div>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">
    ${isEn ? 'DC:' : 'دامین کنترلر:'} ${escapeHtml(data.connectionInfo.domainController)} (${escapeHtml(data.connectionInfo.method.toUpperCase())}:${data.connectionInfo.port})
    &nbsp;|&nbsp; PDC: ${escapeHtml(data.connectionInfo.pdcHost)}
    &nbsp;|&nbsp; ${isEn ? 'Collected:' : 'زمان گزارش:'} ${escapeHtml(formatDateDisplay(data.collectedAt, isEn))}
    &nbsp;|&nbsp; ${isEn ? 'Users Scanned:' : 'کاربران اسکن‌شده:'} ${data.summary.totalUsersScanned}
  </div>
  <div class="grid">
    <div class="card"><div class="lbl">${isEn ? 'Privileged Members' : 'اعضای گروه‌های حساس'}</div><div class="val">${data.summary.privilegedTotalUniqueMembers}</div></div>
    <div class="card"><div class="lbl">${isEn ? 'Failed Logon Alerts' : 'تلاش‌های ناموفق'}</div><div class="val">${data.summary.failedLogonAccountsCount}</div></div>
    <div class="card"><div class="lbl">${isEn ? 'Expired / Expiring' : 'منقضی / در آستانه انقضا'}</div><div class="val">${data.summary.expiringOrExpiredCount}</div></div>
    <div class="card"><div class="lbl">${isEn ? 'Hygiene Gaps (Enabled)' : 'نقص پروفایل (فعال)'}</div><div class="val">${data.summary.hygieneGapUsersCount}</div></div>
  </div>
  <h2>${isEn ? '1. Nested Privileged Groups' : '۱. اعضای بازگشتی گروه‌های حساس'} (${data.nestedPrivilegedMembers.length})</h2>
  <table><thead><tr><th>Group</th><th>User</th><th>Membership</th><th>Chain</th><th>Enabled</th></tr></thead><tbody>
  ${data.nestedPrivilegedMembers.slice(0, 80).map((m) => `<tr><td>${escapeHtml(m.privilegedGroupCn)}</td><td>${escapeHtml(m.samAccountName)}</td><td>${escapeHtml(m.membershipType)}</td><td>${escapeHtml(m.chainPaths.map((p) => p.join(' -> ')).join(' | '))}</td><td>${m.accountEnabled === false ? 'Disabled' : 'Enabled'}</td></tr>`).join('')}
  </tbody></table>
  <h2>${isEn ? '2. Failed Logons (Multi-DC)' : '۲. پایش تلاش‌های ناموفق (چند-DC)'} (${data.failedLogons.length})</h2>
  <table><thead><tr><th>User</th><th>Risk</th><th>Locked</th><th>Total BadPwd</th><th>Max DC</th><th>DC Breakdown</th></tr></thead><tbody>
  ${data.failedLogons.slice(0, 80).map((u) => `<tr><td>${escapeHtml(u.samAccountName)}</td><td>${escapeHtml(u.riskLevel)}</td><td>${u.accountLocked ? 'Yes' : 'No'}</td><td>${u.totalBadPwdCount}</td><td>${u.maxDcBadPwdCount}</td><td>${escapeHtml(u.dcBreakdown.map((d) => `${d.dcHost}:${d.badPwdCount}`).join(', '))}</td></tr>`).join('')}
  </tbody></table>
  <h2>${isEn ? '3. Expiring / Disabled with Groups' : '۳. انقضای قرارداد و اکانت‌های غیرفعال دارای گروه'} (${data.expiringAccounts.length})</h2>
  <table><thead><tr><th>User</th><th>Status</th><th>Enabled</th><th>Expires</th><th>Groups</th></tr></thead><tbody>
  ${data.expiringAccounts.slice(0, 80).map((u) => `<tr><td>${escapeHtml(u.samAccountName)}</td><td>${escapeHtml(u.expiryStatus)}</td><td>${u.accountEnabled ? 'Enabled' : 'Disabled'}</td><td>${escapeHtml(formatDateDisplay(u.accountExpires, isEn))}</td><td>${u.directGroupsCount} (${escapeHtml(u.privilegedGroupNames.join(', ') || '-')})</td></tr>`).join('')}
  </tbody></table>
  <h2>${isEn ? '4. Dangerous Password Flags (UAC)' : '۴. پرچم‌های خطرناک رمز عبور (UAC)'} (${data.dangerousUacFlags.length})</h2>
  <table><thead><tr><th>User</th><th>Severity</th><th>Enabled</th><th>Service</th><th>Flags</th><th>PwdLastSet</th></tr></thead><tbody>
  ${data.dangerousUacFlags.slice(0, 80).map((u) => `<tr><td>${escapeHtml(u.samAccountName)}</td><td>${escapeHtml(u.severity)}</td><td>${u.accountEnabled ? 'Enabled' : 'Disabled'}</td><td>${u.isServiceAccount ? 'Service/SPN' : 'Human'}</td><td>${escapeHtml(u.uacFlags.join(', '))}</td><td>${escapeHtml(formatDateDisplay(u.pwdLastSet, isEn))}</td></tr>`).join('')}
  </tbody></table>
  <h2>${isEn ? '5. Stale Password Age (pwdLastSet)' : '۵. گزارش عمر رمز عبور کاربران'} (${data.passwordAge.filter((p) => p.ageCategory !== 'recent').length})</h2>
  <table><thead><tr><th>User</th><th>Enabled</th><th>Type</th><th>Age (Days)</th><th>PwdLastSet</th><th>NeverExpires</th></tr></thead><tbody>
  ${data.passwordAge.filter((p) => p.ageCategory !== 'recent').slice(0, 80).map((u) => `<tr><td>${escapeHtml(u.samAccountName)}</td><td>${u.accountEnabled ? 'Enabled' : 'Disabled'}</td><td>${u.isServiceAccount ? 'Service' : 'Human'}</td><td>${u.passwordAgeDays ?? 'Never Set'}</td><td>${escapeHtml(formatDateDisplay(u.pwdLastSet, isEn))}</td><td>${u.passwordNeverExpires ? 'Yes' : 'No'}</td></tr>`).join('')}
  </tbody></table>
  <h2>${isEn ? '6. Logon Hours & Workstation Restrictions' : '۶. کاربران دارای محدودیت ساعات و سیستم'} (${data.logonRestrictions.length})</h2>
  <table><thead><tr><th>User</th><th>Enabled</th><th>Logon Hours</th><th>Allowed Workstations</th></tr></thead><tbody>
  ${data.logonRestrictions.slice(0, 80).map((u) => `<tr><td>${escapeHtml(u.samAccountName)}</td><td>${u.accountEnabled ? 'Enabled' : 'Disabled'}</td><td>${escapeHtml(isEn ? u.logonHoursSummaryEn : u.logonHoursSummaryFa)}</td><td>${escapeHtml(u.allowedWorkstations.join(', ') || 'All')}</td></tr>`).join('')}
  </tbody></table>
  <h2>${isEn ? '7. AD Profile Data Hygiene Gaps' : '۷. ممیزی بهداشت اطلاعات پروفایل'} (${data.profileHygiene.length})</h2>
  <table><thead><tr><th>User</th><th>Completeness</th><th>Email</th><th>Phone</th><th>EmployeeID</th><th>Department</th></tr></thead><tbody>
  ${data.profileHygiene.slice(0, 80).map((u) => `<tr><td>${escapeHtml(u.samAccountName)}</td><td>${u.completenessPercent}%</td><td>${escapeHtml(u.mail || 'MISSING')}</td><td>${escapeHtml(u.telephoneNumber || u.mobile || 'MISSING')}</td><td>${escapeHtml(u.employeeId || 'MISSING')}</td><td>${escapeHtml(u.department || 'MISSING')}</td></tr>`).join('')}
  </tbody></table>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_security_hygiene_report_${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenUserGroups = (u: { distinguishedName: string; samAccountName: string; displayName?: string }) => {
    undockModal('ad-audit-user-groups');
    void openAdAuditUserGroupsDrilldown(u);
  };

  const handleMinimizeDrilldown = () => {
    patchHelpdeskAdAuditRamSnapshot({ drilldownMinimized: true, drilldownOpen: false });
    dockModal({
      id: 'ad-audit-user-groups',
      labelEn: `AD Groups: ${ram.drilldownTargetSam || ram.drilldownTargetLabel}`,
      labelFa: `گروه‌های AD: ${ram.drilldownTargetSam || ram.drilldownTargetLabel}`,
      badge: 'AD',
      category: 'tools',
      onRestore: () => {
        patchHelpdeskAdAuditRamSnapshot({ drilldownMinimized: false, drilldownOpen: true });
      },
      onClose: () => {
        patchHelpdeskAdAuditRamSnapshot({ drilldownMinimized: false, drilldownOpen: false });
      },
    });
  };

  // Styling classes aligned cleanly with HelpDeskView.tsx
  const cardBg = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/90 border-slate-800 shadow-xl';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/75 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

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
      <div className={`flex items-center justify-between gap-2 px-3 py-2 border-t text-xs ${isLightMode ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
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
            className={`p-1 rounded-md border disabled:opacity-40 cursor-pointer ${isLightMode ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'}`}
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
            className={`p-1 rounded-md border disabled:opacity-40 cursor-pointer ${isLightMode ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'}`}
          >
            {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>
    );
  };

  const tabs: Array<{
    id: HelpdeskAdAuditSubTab;
    labelEn: string;
    labelFa: string;
    icon: any;
    count?: number;
    alertCount?: number;
  }> = [
    {
      id: 'privileged',
      labelEn: 'Nested Privileged Groups',
      labelFa: 'گروه‌های حساس تودرتو',
      icon: ShieldAlert,
      count: data?.nestedPrivilegedMembers.length,
    },
    {
      id: 'failed_logons',
      labelEn: 'Failed Logons (Multi-DC)',
      labelFa: 'تلاش‌های ناموفق (badPwd)',
      icon: Lock,
      count: data?.failedLogons.length,
      alertCount: (data?.summary.currentlyLockedCount || 0) + (data?.summary.imminentLockoutCount || 0),
    },
    {
      id: 'expiring',
      labelEn: 'Expiring & Disabled Groups',
      labelFa: 'انقضا و گروه‌های غیرفعال',
      icon: CalendarClock,
      count: data?.expiringAccounts.length,
      alertCount: data?.summary.expiringOrExpiredCount,
    },
    {
      id: 'uac_flags',
      labelEn: 'Dangerous Password Flags',
      labelFa: 'پرچم‌های خطرناک رمز',
      icon: KeyRound,
      count: data?.dangerousUacFlags.length,
    },
    {
      id: 'password_age',
      labelEn: 'Password Age (pwdLastSet)',
      labelFa: 'عمر رمز عبور کاربران',
      icon: Clock,
      count: data?.summary.stalePasswordsCount,
    },
    {
      id: 'restrictions',
      labelEn: 'Logon Restrictions',
      labelFa: 'محدودیت زمان / سیستم',
      icon: Laptop,
      count: data?.logonRestrictions.length,
    },
    {
      id: 'hygiene',
      labelEn: 'AD Data Hygiene',
      labelFa: 'بهداشت اطلاعات پروفایل',
      icon: IdCard,
      count: data?.profileHygiene.length,
    },
  ];

  if (!canAccessAdAudit) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10" dir={isEn ? 'ltr' : 'rtl'}>
        <div className={`rounded-2xl border p-8 text-center max-w-2xl mx-auto space-y-3 ${cardBg}`}>
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className={`text-lg font-bold ${textPrimary}`}>
            {isEn
              ? 'Access Denied — AD Security & Hygiene Audit'
              : 'عدم دسترسی — ممیزی امنیت و بهداشت اکتیو دایرکتوری'}
          </h2>
          <p className={`text-xs leading-relaxed ${textMuted}`}>
            {isEn
              ? 'Your PostgreSQL RBAC access policy does not grant permission to open AD Security & Hygiene Audit (canViewHelpdeskAdAudit).'
              : 'پالیسی دسترسی فعلی شما فاقد مجوز مشاهده صفحه ممیزی امنیت و بهداشت اکتیودایرکتوری (canViewHelpdeskAdAudit) است.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div dir={isEn ? 'ltr' : 'rtl'} className="space-y-4 pb-6">
      {/* Header & Connection / Scan Bar */}
      <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardBg}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                isLightMode
                  ? 'bg-teal-50 border-teal-200 text-teal-700'
                  : 'bg-teal-500/15 border-teal-500/35 text-teal-300'
              }`}
            >
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${textPrimary}`}>
                  {isEn ? 'AD Security & Hygiene Audit' : 'ممیزی امنیت و بهداشت اکتیو دایرکتوری'}
                </h1>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={isEn ? 'Active Directory Domain Security & Hygiene Audit' : 'ممیزی جامع امنیت و بهداشت اکتیودایرکتوری'}
                  infoWhatEn="Performs a live paged LDAP audit across all AD domain users and groups—extracting recursive nested privileged memberships, multi-DC badPwdCount attempts, contract expirations, risky UAC flags, password age, logon restrictions, and profile data gaps."
                  infoWhatFa="با اتصال مستقیم و صفحه‌بندی‌شده به Active Directory، اعضای تودرتوی گروه‌های حساس، تلاش‌های ناموفق چند دامین کنترلر، اکانت‌های منقضی‌شده، پرچم‌های خطرناک رمز عبور، عمر رمز، محدودیت‌های ورود و نواقص اطلاعات پروفایل را استخراج می‌کند."
                  infoWhyEn="Eliminates blind spots in Active Directory hygiene, catches password spraying before accounts lock out, and reveals disabled accounts that still hold sensitive group memberships."
                  infoWhyFa="نقاط کور امنیتی AD را پیش از بروز حادثه آشکار می‌کند، حملات Password Spraying را قبل از قفل اکانت‌ها شناسایی می‌نماید و حساب‌های غیرفعال دارای دسترسی حساس را فاش می‌سازد."
                  infoExampleEn="Panel AD auto-bind + Multi-DC aggregation enabled"
                  infoExampleFa="استفاده خودکار از اتصال AD پنل + تجمیع چند دامین کنترلر"
                />
              </div>
              <p className={`text-xs sm:text-sm mt-0.5 ${textMuted}`}>
                {isEn
                  ? 'Live domain-wide auditing using Panel AD credentials or temporary RAM-only Domain Admin override.'
                  : 'ممیزی زنده کل دامین با اتصال خودکار AD پنل یا احراز هویت موقت ادمین در حافظه RAM.'}
              </p>
            </div>
          </div>

          {/* Quick Cross-Navigation & Export Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToAdInvestigator && canAccessAdInvestigator && (
              <button
                type="button"
                onClick={() => onNavigateToAdInvestigator()}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isLightMode
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                    : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300 hover:bg-indigo-500/25'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isEn ? 'Lockout & Event Investigator' : 'ردیاب قفل و رویدادها'}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
            {onNavigateToUserHelpdesk && (
              <button
                type="button"
                onClick={() => onNavigateToUserHelpdesk()}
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

        {/* AD Connection Context & Scan Controls */}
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

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2 py-1 rounded-lg border border-transparent hover:border-slate-500/30">
                <input
                  type="checkbox"
                  checked={ram.useCustomAdminCreds}
                  onChange={(e) => patchHelpdeskAdAuditRamSnapshot({ useCustomAdminCreds: e.target.checked })}
                  className="rounded border-slate-500 text-teal-500 focus:ring-teal-500"
                />
                <span className={`font-medium ${textPrimary}`}>
                  {isEn ? 'Use RAM Admin Override' : 'احراز هویت ادمین موقت (RAM)'}
                </span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2 py-1 rounded-lg border border-transparent hover:border-slate-500/30">
                <input
                  type="checkbox"
                  checked={ram.multiDcEnabled}
                  onChange={(e) => patchHelpdeskAdAuditRamSnapshot({ multiDcEnabled: e.target.checked })}
                  className="rounded border-slate-500 text-teal-500 focus:ring-teal-500"
                />
                <span className={`font-medium ${textPrimary}`}>
                  {isEn ? 'Multi-DC badPwd Aggregation' : 'تجمیع badPwd در همه DCها'}
                </span>
              </label>

              <button
                type="button"
                onClick={() => patchHelpdeskAdAuditRamSnapshot({ showAdvancedConn: !ram.showAdvancedConn })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{isEn ? 'Thresholds & DC' : 'آستانه‌ها و DC'}</span>
                {ram.showAdvancedConn ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                    <span>{isEn ? 'Export Tab CSV' : 'خروجی CSV تب'}</span>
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
                    <span>{isEn ? 'HTML Summary' : 'گزارش HTML'}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => wipeHelpdeskAdAuditRamSession()}
                disabled={ram.loading}
                title={isEn ? 'Clear RAM session & results' : 'پاک‌سازی حافظه موقت و نتایج'}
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
                onClick={() => void runAdAuditScanFromRam()}
                disabled={ram.loading}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-teal-600/20 disabled:opacity-50 cursor-pointer transition"
              >
                {ram.loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>
                  {ram.loading
                    ? isEn
                      ? 'Auditing Active Directory...'
                      : 'در حال ممیزی اکتیودایرکتوری...'
                    : data
                    ? isEn
                      ? 'Re-Run Full AD Audit'
                      : 'اجرای مجدد ممیزی AD'
                    : isEn
                    ? 'Run Full AD Audit'
                    : 'شروع ممیزی کامل AD'}
                </span>
              </button>
            </div>
          </div>

          {/* Optional RAM Admin Override Inputs */}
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
                  onChange={(e) => patchHelpdeskAdAuditRamSnapshot({ adminUsername: e.target.value })}
                  placeholder="CORP\\Administrator or admin@corp.local"
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                      : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-teal-500'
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
                    onChange={(e) => patchHelpdeskAdAuditRamSnapshot({ adminPassword: e.target.value })}
                    placeholder="••••••••••••"
                    className={`w-full px-3 pe-9 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                        : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-teal-500'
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

          {/* Optional Advanced DC & Threshold Inputs */}
          {ram.showAdvancedConn && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-700/30">
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Target Domain Controller (Optional)' : 'دامین کنترلر هدف (اختیاری)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={ram.domainController}
                  onChange={(e) => patchHelpdeskAdAuditRamSnapshot({ domainController: e.target.value })}
                  placeholder={savedAdCfg?.server || 'dc01.corp.local'}
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                      : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-teal-500'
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
                    patchHelpdeskAdAuditRamSnapshot({
                      ldapProtocol: e.target.value as 'auto' | 'ldaps' | 'ldap',
                    })
                  }
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                >
                  <option value="auto">{isEn ? 'Auto (LDAPS 636 -> LDAP 389)' : 'خودکار (LDAPS 636 -> LDAP 389)'}</option>
                  <option value="ldaps">LDAPS (636)</option>
                  <option value="ldap">LDAP (389)</option>
                </select>
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Expiring Soon Window (Days)' : 'بازه هشدار انقضای اکانت (روز)'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={ram.expiringWithinDays}
                  onChange={(e) =>
                    patchHelpdeskAdAuditRamSnapshot({
                      expiringWithinDays: Math.min(365, Math.max(1, Number(e.target.value) || 30)),
                    })
                  }
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Stale Password Threshold (Months)' : 'آستانه قدمت رمز عبور (ماه)'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={ram.stalePasswordMonths}
                  onChange={(e) =>
                    patchHelpdeskAdAuditRamSnapshot({
                      stalePasswordMonths: Math.min(120, Math.max(1, Number(e.target.value) || 6)),
                    })
                  }
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                />
              </div>
            </div>
          )}
        </div>

        {/* Live Connection / Error Banner */}
        {(ram.error || ram.errorFa) && (
          <div
            className={`rounded-xl border p-3.5 flex items-start gap-3 ${
              isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
            }`}
          >
            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm space-y-1">
              <div className="font-bold">
                {isEn ? 'Active Directory Audit Failed' : 'خطا در اجرای ممیزی Active Directory'}
              </div>
              <div>{isEn ? ram.error : ram.errorFa || ram.error}</div>
            </div>
          </div>
        )}

        {data && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${
                isLightMode
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {isEn ? 'Domain:' : 'دامین:'}{' '}
              <span className="font-mono" dir="ltr">
                {data.connectionInfo.domainName}
              </span>
            </span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${subSurfaceBg} ${textPrimary}`}>
              <Server className="w-3.5 h-3.5 text-sky-500" />
              <span className="font-mono" dir="ltr">
                {data.connectionInfo.domainController}:{data.connectionInfo.port} ({data.connectionInfo.method.toUpperCase()})
              </span>
            </span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${subSurfaceBg} ${textMuted}`}>
              {isEn ? 'Lockout Threshold:' : 'آستانه قفل:'}{' '}
              <strong className={textPrimary}>
                {data.domainPolicy.lockoutThreshold ?? (isEn ? 'Disabled (0)' : 'غیرفعال (۰)')}
              </strong>
            </span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${subSurfaceBg} ${textMuted}`}>
              {isEn ? 'Multi-DC Reachable:' : 'DCهای در دسترس:'}{' '}
              <strong className={textPrimary}>
                {data.connectionInfo.multiDcReachableCount} / {data.connectionInfo.multiDcQueriedCount}
              </strong>
            </span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${subSurfaceBg} ${textMuted}`}>
              {isEn ? 'Scanned:' : 'زمان اسکن:'} {formatDateDisplay(data.collectedAt, isEn)}
            </span>
          </div>
        )}
      </div>

      {/* Empty initial prompt if no scan run yet */}
      {!data && !ram.loading && (
        <div className={`rounded-2xl border p-8 text-center space-y-3 ${cardBg}`}>
          <div
            className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center ${
              isLightMode
                ? 'bg-teal-50 border-teal-200 text-teal-600'
                : 'bg-teal-500/10 border-teal-500/30 text-teal-400'
            }`}
          >
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h2 className={`text-base sm:text-lg font-bold ${textPrimary}`}>
            {isEn ? 'Ready to Audit Active Directory Security & Hygiene' : 'آماده ممیزی امنیت و بهداشت Active Directory'}
          </h2>
          <p className={`text-xs sm:text-sm max-w-2xl mx-auto ${textMuted}`}>
            {isEn
              ? 'Click "Run Full AD Audit" to scan nested privileged groups (Domain/Enterprise/Schema Admins & Account Operators), multi-DC badPwdCount attempts, expiring contracts, UAC flags, password age, logon restrictions, and profile data hygiene.'
              : 'برای استخراج اعضای تودرتوی گروه‌های حساس، پایش تلاش‌های ناموفق ورود در چند دامین کنترلر، قراردادهای در حال انقضا، پرچم‌های خطرناک رمز، عمر رمز عبور، محدودیت‌های ورود و بهداشت اطلاعات پروفایل روی «شروع ممیزی کامل AD» کلیک کنید.'}
          </p>
        </div>
      )}

      {/* KPI Strip + 7 Sub-Tabs + Content */}
      {data && (
        <>
          {/* 6 Interactive KPI Cards (Click to Jump to Tab) */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              {
                tab: 'privileged' as HelpdeskAdAuditSubTab,
                labelEn: 'Nested Privileged',
                labelFa: 'اعضای حساس (تودرتو)',
                val: data.summary.privilegedTotalUniqueMembers,
                subEn: `${data.nestedPrivilegedMembers.filter((m) => m.membershipType === 'nested').length} nested path(s)`,
                subFa: `${data.nestedPrivilegedMembers.filter((m) => m.membershipType === 'nested').length} عضو تودرتو`,
                color: 'text-rose-500',
                icon: ShieldAlert,
              },
              {
                tab: 'failed_logons' as HelpdeskAdAuditSubTab,
                labelEn: 'Failed Logon Watch',
                labelFa: 'پایش تلاش‌های ناموفق',
                val: data.summary.failedLogonAccountsCount,
                subEn: `${data.summary.imminentLockoutCount} near lockout · ${data.summary.currentlyLockedCount} locked`,
                subFa: `${data.summary.imminentLockoutCount} در آستانه قفل · ${data.summary.currentlyLockedCount} قفل`,
                color: data.summary.imminentLockoutCount + data.summary.currentlyLockedCount > 0 ? 'text-amber-500' : 'text-emerald-500',
                icon: Lock,
              },
              {
                tab: 'expiring' as HelpdeskAdAuditSubTab,
                labelEn: 'Expiring / Disabled',
                labelFa: 'منقضی / دارای گروه',
                val: data.summary.expiringOrExpiredCount + data.summary.disabledWithGroupsCount,
                subEn: `${data.summary.disabledWithGroupsCount} disabled w/ groups`,
                subFa: `${data.summary.disabledWithGroupsCount} غیرفعال دارای گروه`,
                color: 'text-orange-500',
                icon: CalendarClock,
              },
              {
                tab: 'uac_flags' as HelpdeskAdAuditSubTab,
                labelEn: 'Risky UAC Flags',
                labelFa: 'پرچم‌های خطرناک رمز',
                val: data.summary.dangerousFlagsCount,
                subEn: `${data.dangerousUacFlags.filter((u) => u.passwdNotReqd || u.desKeyOnly).length} critical flags`,
                subFa: `${data.dangerousUacFlags.filter((u) => u.passwdNotReqd || u.desKeyOnly).length} پرچم بحرانی`,
                color: 'text-red-500',
                icon: KeyRound,
              },
              {
                tab: 'password_age' as HelpdeskAdAuditSubTab,
                labelEn: `Stale Passwords (${ram.stalePasswordMonths}m+)`,
                labelFa: `رمز قدیمی (${ram.stalePasswordMonths} ماه+)`,
                val: data.summary.stalePasswordsCount,
                subEn: `${data.passwordAge.filter((p) => p.accountEnabled && !p.isServiceAccount && (p.passwordAgeDays ?? 9999) >= 180).length} human accounts`,
                subFa: `${data.passwordAge.filter((p) => p.accountEnabled && !p.isServiceAccount && (p.passwordAgeDays ?? 9999) >= 180).length} حساب انسانی`,
                color: 'text-sky-500',
                icon: Clock,
              },
              {
                tab: 'hygiene' as HelpdeskAdAuditSubTab,
                labelEn: 'Profile Data Gaps',
                labelFa: 'نقص اطلاعات پروفایل',
                val: data.summary.hygieneGapUsersCount,
                subEn: `${data.summary.restrictedLogonUsersCount} logon restricted`,
                subFa: `${data.summary.restrictedLogonUsersCount} محدودیت ورود`,
                color: 'text-teal-500',
                icon: IdCard,
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              const isSelected = ram.activeSubTab === kpi.tab;
              return (
                <button
                  key={kpi.tab}
                  type="button"
                  onClick={() => setSubTab(kpi.tab)}
                  className={`rounded-xl border p-3 text-start transition cursor-pointer ${
                    isSelected
                      ? isLightMode
                        ? 'bg-teal-50/70 border-teal-400 ring-2 ring-teal-500/20'
                        : 'bg-teal-500/10 border-teal-500/50 ring-2 ring-teal-500/20'
                      : `${cardBg} hover:border-teal-500/40`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-semibold truncate ${textMuted}`}>
                      {isEn ? kpi.labelEn : kpi.labelFa}
                    </span>
                    <Icon className={`w-4 h-4 shrink-0 ${kpi.color}`} />
                  </div>
                  <div className={`text-2xl font-extrabold tabular-nums mt-1 ${textPrimary}`}>{kpi.val}</div>
                  <div className={`text-[10px] mt-0.5 truncate ${textMuted}`}>
                    {isEn ? kpi.subEn : kpi.subFa}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 7-Tab Navigation Bar (HelpDesk Ergonomic Ordering) */}
          <div className={`rounded-2xl border p-2 flex flex-wrap gap-1.5 ${cardBg}`}>
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = ram.activeSubTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
                    active
                      ? isLightMode
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'bg-teal-500/20 text-teal-300 border border-teal-500/45'
                      : isLightMode
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{isEn ? t.labelEn : t.labelFa}</span>
                  {t.count !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] tabular-nums ${
                        active
                          ? isLightMode
                            ? 'bg-white/20 text-white'
                            : 'bg-teal-500/30 text-teal-200'
                          : isLightMode
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                  {t.alertCount !== undefined && t.alertCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* ================================================================ */}
          {/* TAB 1: NESTED PRIVILEGED GROUPS                                  */}
          {/* ================================================================ */}
          {ram.activeSubTab === 'privileged' && (
            <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              {/* 4 Privileged Group Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {data.privilegedGroupSummaries.map((grp) => (
                  <button
                    key={grp.key}
                    type="button"
                    onClick={() =>
                      setPrivGroupFilter((prev) => (prev === grp.key ? 'all' : grp.key))
                    }
                    className={`rounded-xl border p-3 text-start transition cursor-pointer ${
                      privGroupFilter === grp.key
                        ? isLightMode
                          ? 'bg-rose-50 border-rose-300'
                          : 'bg-rose-500/15 border-rose-500/50'
                        : `${subSurfaceBg} hover:border-teal-500/40`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-bold text-xs ${textPrimary}`} dir="ltr">
                        {grp.cn}
                      </span>
                      <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${isLightMode ? 'bg-slate-200 text-slate-700' : 'bg-slate-800 text-slate-300'}`}>
                        RID -{grp.rid}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className={`text-xl font-extrabold tabular-nums ${textPrimary}`}>
                        {grp.totalUniqueMembers}
                      </span>
                      <span className={`text-[11px] ${textMuted}`}>
                        {isEn
                          ? `(${grp.directCount} direct · ${grp.nestedOnlyCount} nested)`
                          : `(${grp.directCount} مستقیم · ${grp.nestedOnlyCount} تودرتو)`}
                      </span>
                    </div>
                    {(grp.disabledMemberCount > 0 || grp.passwordNeverExpiresCount > 0) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                        {grp.disabledMemberCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 font-semibold">
                            {grp.disabledMemberCount} {isEn ? 'Disabled' : 'غیرفعال'}
                          </span>
                        )}
                        {grp.passwordNeverExpiresCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold">
                            {grp.passwordNeverExpiresCount} {isEn ? 'PwdNeverExpires' : 'رمز بدون انقضا'}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                ))}
              </div>

              {/* Filter + Search */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', en: 'All Members', fa: 'همه اعضا' },
                      { id: 'direct', en: 'Direct Only', fa: 'فقط مستقیم' },
                      { id: 'nested', en: 'Nested (Inherited)', fa: 'فقط تودرتو' },
                      { id: 'disabled', en: 'Disabled Accounts', fa: 'اکانت‌های غیرفعال' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPrivMembershipFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        privMembershipFilter === f.id
                          ? isLightMode
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-teal-500/20 text-teal-300 border-teal-500/45'
                          : `${subSurfaceBg} ${textMuted}`
                      }`}
                    >
                      {isEn ? f.en : f.fa}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={privSearch}
                    onChange={(e) => setPrivSearch(e.target.value)}
                    placeholder={
                      isEn ? 'Search user, group, nested chain...' : 'جستجو کاربر، گروه یا زنجیره تودرتو...'
                    }
                    className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                        : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                    }`}
                  />
                </div>
              </div>

              {/* Table */}
              <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] uppercase ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Target Group' : 'گروه حساس'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Member' : 'عضو'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Account Status' : 'وضعیت حساب'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Membership Path (Recursive)' : 'مسیر عضویت بازگشتی'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Last Logon / Pwd Set' : 'آخرین ورود / تغییر رمز'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {(() => {
                        const { slice } = paginate(filteredPrivMembers, privPage);
                        if (slice.length === 0) {
                          return (
                            <tr>
                              <td colSpan={5} className={`py-8 text-center ${textMuted}`}>
                                {isEn ? 'No matching privileged members found.' : 'عضوی مطابق فیلتر یافت نشد.'}
                              </td>
                            </tr>
                          );
                        }
                        return slice.map((m) => (
                          <tr
                            key={m.id}
                            onClick={() =>
                              m.memberType === 'user' &&
                              handleOpenUserGroups({
                                distinguishedName: m.dn,
                                samAccountName: m.samAccountName,
                                displayName: m.displayName,
                              })
                            }
                            className={`transition ${
                              m.memberType === 'user' ? 'cursor-pointer' : ''
                            } ${isLightMode ? 'hover:bg-slate-100/80' : 'hover:bg-slate-900/70'}`}
                          >
                            <td className="py-2.5 px-3 font-bold text-rose-500" dir="ltr">
                              {m.privilegedGroupCn}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className={`font-bold ${textPrimary}`}>{m.displayName}</div>
                              <div className="font-mono text-[11px] text-teal-500" dir="ltr">
                                {m.samAccountName}
                              </div>
                              {m.department && <div className={`text-[10px] ${textMuted}`}>{m.department}</div>}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                {m.accountEnabled === false ? (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 font-semibold text-[10px]">
                                    {isEn ? 'Disabled' : 'غیرفعال'}
                                  </span>
                                ) : m.accountEnabled === true ? (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-semibold text-[10px]">
                                    {isEn ? 'Enabled' : 'فعال'}
                                  </span>
                                ) : null}
                                {m.passwordNeverExpires && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold text-[10px]">
                                    PwdNeverExpires
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                    m.membershipType === 'nested'
                                      ? 'bg-violet-500/15 text-violet-400 border border-violet-500/35'
                                      : 'bg-sky-500/15 text-sky-400 border border-sky-500/35'
                                  }`}
                                >
                                  <GitBranch className="w-3 h-3" />
                                  {m.membershipType === 'nested'
                                    ? isEn
                                      ? `Nested (Depth ${m.nestingDepth})`
                                      : `تودرتو (عمق ${m.nestingDepth})`
                                    : isEn
                                    ? 'Direct Member'
                                    : 'عضویت مستقیم'}
                                </span>
                                {m.chainPaths.slice(0, 2).map((path, idx) => (
                                  <div key={idx} className={`font-mono text-[10px] ${textMuted}`} dir="ltr">
                                    {m.samAccountName} → {path.join(' → ')}
                                  </div>
                                ))}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-[11px]">
                              <div className={textPrimary}>{formatDateDisplay(m.lastLogon, isEn)}</div>
                              <div className={textMuted}>Pwd: {formatDateDisplay(m.pwdLastSet, isEn)}</div>
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
                {renderPagination(filteredPrivMembers.length, privPage, setPrivPage)}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 2: FAILED LOGONS / MULTI-DC BRUTE-FORCE & SPRAYING MONITOR   */}
          {/* ================================================================ */}
          {ram.activeSubTab === 'failed_logons' && (
            <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              {/* Multi-DC Coverage Strip */}
              <div className="flex flex-wrap items-center gap-2">
                {data.dcStatuses.map((dc) => (
                  <div
                    key={dc.host}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                      dc.reachable
                        ? isLightMode
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : isLightMode
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    }`}
                  >
                    <Server className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono font-semibold" dir="ltr">
                      {dc.host}
                      {dc.role === 'pdc' ? ' (PDC)' : ''}
                    </span>
                    <span className="opacity-80 text-[11px]">
                      {dc.reachable
                        ? `· ${dc.badPwdUsersFound} ${isEn ? 'hits' : 'مورد'}`
                        : `· ${isEn ? 'Unreachable' : 'عدم دسترسی'}`}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', en: 'All', fa: 'همه' },
                      { id: 'locked', en: 'Locked Out', fa: 'قفل‌شده' },
                      { id: 'imminent', en: 'Imminent Lockout', fa: 'در آستانه قفل' },
                      { id: 'elevated', en: 'Elevated Attempts', fa: 'تلاش بالا' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFailedRiskFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        failedRiskFilter === f.id
                          ? isLightMode
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-teal-500/20 text-teal-300 border-teal-500/45'
                          : `${subSurfaceBg} ${textMuted}`
                      }`}
                    >
                      {isEn ? f.en : f.fa}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={failedSearch}
                    onChange={(e) => setFailedSearch(e.target.value)}
                    placeholder={isEn ? 'Search user, department, DC...' : 'جستجو کاربر، واحد یا DC...'}
                    className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                        : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                    }`}
                  />
                </div>
              </div>

              <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] uppercase ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'User' : 'کاربر'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Risk / State' : 'ریسک / وضعیت'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'BadPwd Sum / Max DC' : 'جمع / بیشینه DC'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Per-DC Breakdown' : 'تفکیک دامین کنترلرها'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Latest Attempt' : 'آخرین تلاش'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Action' : 'بررسی'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {(() => {
                        const { slice } = paginate(filteredFailedLogons, failedPage);
                        if (slice.length === 0) {
                          return (
                            <tr>
                              <td colSpan={6} className={`py-8 text-center ${textMuted}`}>
                                {isEn ? 'No failed logon attempts recorded across queried DCs.' : 'تلاش ناموفقی در دامین کنترلرها ثبت نشده است.'}
                              </td>
                            </tr>
                          );
                        }
                        return slice.map((u) => (
                          <tr key={u.dn} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-900/60'}>
                            <td className="py-2.5 px-3">
                              <div className={`font-bold ${textPrimary}`}>{u.displayName}</div>
                              <div className="font-mono text-[11px] text-teal-500" dir="ltr">
                                {u.samAccountName}
                              </div>
                              <div className={`text-[10px] ${textMuted}`}>{u.department || u.ouPath}</div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                  u.riskLevel === 'locked'
                                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                                    : u.riskLevel === 'imminent'
                                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                                    : u.riskLevel === 'elevated'
                                    ? 'bg-orange-500/15 border-orange-500/35 text-orange-400'
                                    : 'bg-slate-500/15 border-slate-500/30 text-slate-400'
                                }`}
                              >
                                {u.riskLevel === 'locked'
                                  ? isEn
                                    ? 'LOCKED OUT'
                                    : 'قفل شده'
                                  : u.riskLevel === 'imminent'
                                  ? isEn
                                    ? 'Imminent Lockout'
                                    : 'در آستانه قفل'
                                  : u.riskLevel === 'elevated'
                                  ? isEn
                                    ? 'Elevated'
                                    : 'تلاش مشکوک'
                                  : isEn
                                  ? 'Low'
                                  : 'کم'}
                              </span>
                              {u.attemptsRemaining !== null && !u.accountLocked && (
                                <div className={`text-[10px] mt-1 ${textMuted}`}>
                                  {isEn
                                    ? `${u.attemptsRemaining} left (thresh ${u.lockoutThreshold})`
                                    : `${u.attemptsRemaining} مانده تا قفل (آستانه ${u.lockoutThreshold})`}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold tabular-nums">
                              <span className="text-rose-500 text-sm">{u.totalBadPwdCount}</span>
                              <span className={`text-[11px] ms-1.5 ${textMuted}`}>
                                (max {u.maxDcBadPwdCount})
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                {u.dcBreakdown.map((d) => (
                                  <span
                                    key={d.dcHost}
                                    dir="ltr"
                                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                                      isLightMode
                                        ? 'bg-white border-slate-200 text-slate-700'
                                        : 'bg-slate-900 border-slate-700 text-slate-300'
                                    }`}
                                  >
                                    {d.dcHost}: <strong>{d.badPwdCount}</strong>
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className={`py-2.5 px-3 text-[11px] ${textPrimary}`}>
                              {formatDateDisplay(u.latestBadPasswordTime, isEn)}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5">
                                {onNavigateToAdInvestigator && canAccessAdInvestigator && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateToAdInvestigator(u.samAccountName)}
                                    className="px-2 py-1 rounded-md bg-indigo-500/15 border border-indigo-500/35 text-indigo-400 hover:bg-indigo-500/25 text-[11px] font-semibold cursor-pointer"
                                  >
                                    {isEn ? 'Trace 4740' : 'ردیابی ۴۷۴۰'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenUserGroups({
                                      distinguishedName: u.dn,
                                      samAccountName: u.samAccountName,
                                      displayName: u.displayName,
                                    })
                                  }
                                  className="px-2 py-1 rounded-md bg-teal-500/15 border border-teal-500/35 text-teal-400 hover:bg-teal-500/25 text-[11px] font-semibold cursor-pointer"
                                >
                                  {isEn ? 'Groups' : 'گروه‌ها'} ({u.directGroupsCount})
                                </button>
                              </div>
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
                {renderPagination(filteredFailedLogons.length, failedPage, setFailedPage)}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 3: EXPIRING / EXPIRED CONTRACTS & DISABLED ACCOUNTS W/ GROUPS */}
          {/* ================================================================ */}
          {ram.activeSubTab === 'expiring' && (
            <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', en: 'All', fa: 'همه' },
                      { id: 'expired', en: 'Expired', fa: 'منقضی‌شده' },
                      { id: 'expiring_soon', en: `Expiring <= ${ram.expiringWithinDays}d`, fa: `انقضا تا ${ram.expiringWithinDays} روز` },
                      { id: 'scheduled_future', en: 'Scheduled Expiry', fa: 'دارای تاریخ پایان آتی' },
                      { id: 'disabled_with_groups', en: 'Disabled w/ Groups', fa: 'غیرفعال دارای گروه' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setExpStatusFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        expStatusFilter === f.id
                          ? isLightMode
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-teal-500/20 text-teal-300 border-teal-500/45'
                          : `${subSurfaceBg} ${textMuted}`
                      }`}
                    >
                      {isEn ? f.en : f.fa}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={expSearch}
                    onChange={(e) => setExpSearch(e.target.value)}
                    placeholder={
                      isEn ? 'Search user, group name, OU...' : 'جستجو کاربر، نام گروه یا OU...'
                    }
                    className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                        : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                    }`}
                  />
                </div>
              </div>

              <div className={`text-xs px-3 py-2 rounded-lg border ${isLightMode ? 'bg-teal-50 border-teal-200 text-teal-800' : 'bg-teal-500/10 border-teal-500/30 text-teal-200'}`}>
                {isEn
                  ? 'Tip: Click any user row below to open their full Direct + Nested AD Group Memberships modal.'
                  : 'نکته: روی هر ردیف کاربر کلیک کنید تا پنجره کامل لیست گروه‌های مستقیم و تودرتوی آن کاربر باز شود.'}
              </div>

              <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] uppercase ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'User / Contract' : 'کاربر / مهمان'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Account Enabled' : 'وضعیت اکانت'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Expiration Date' : 'تاریخ انقضا'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Remaining Groups' : 'گروه‌های عضو'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Last Logon / OU' : 'آخرین ورود / OU'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {(() => {
                        const { slice } = paginate(filteredExpiring, expPage);
                        if (slice.length === 0) {
                          return (
                            <tr>
                              <td colSpan={5} className={`py-8 text-center ${textMuted}`}>
                                {isEn ? 'No expired/expiring or disabled-with-groups users matched.' : 'موردی مطابق فیلتر یافت نشد.'}
                              </td>
                            </tr>
                          );
                        }
                        return slice.map((u) => (
                          <tr
                            key={u.dn}
                            onClick={() =>
                              handleOpenUserGroups({
                                distinguishedName: u.dn,
                                samAccountName: u.samAccountName,
                                displayName: u.displayName,
                              })
                            }
                            className={`cursor-pointer transition ${
                              isLightMode ? 'hover:bg-teal-50/70' : 'hover:bg-teal-500/10'
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className={`font-bold ${textPrimary}`}>{u.displayName}</div>
                              <div className="font-mono text-[11px] text-teal-500" dir="ltr">
                                {u.samAccountName}
                              </div>
                              {u.description && (
                                <div className={`text-[10px] truncate max-w-[230px] ${textMuted}`}>
                                  {u.description}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                  u.accountEnabled
                                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                                    : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                                }`}
                              >
                                {u.accountEnabled ? (
                                  <UserCheck className="w-3 h-3" />
                                ) : (
                                  <UserX className="w-3 h-3" />
                                )}
                                {u.accountEnabled
                                  ? isEn
                                    ? 'Enabled'
                                    : 'فعال'
                                  : isEn
                                  ? 'Disabled'
                                  : 'غیرفعال'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              {u.accountExpires ? (
                                <div>
                                  <div className={`font-semibold ${textPrimary}`}>
                                    {formatDateDisplay(u.accountExpires, isEn)}
                                  </div>
                                  <span
                                    className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      u.expiryStatus === 'expired'
                                        ? 'bg-rose-500/15 text-rose-400'
                                        : u.expiryStatus === 'expiring_soon'
                                        ? 'bg-amber-500/15 text-amber-400'
                                        : 'bg-sky-500/15 text-sky-400'
                                    }`}
                                  >
                                    {u.daysUntilExpiry !== null && u.daysUntilExpiry <= 0
                                      ? isEn
                                        ? `Expired (${Math.abs(u.daysUntilExpiry)}d ago)`
                                        : `منقضی (${Math.abs(u.daysUntilExpiry)} روز پیش)`
                                      : isEn
                                      ? `${u.daysUntilExpiry}d remaining`
                                      : `${u.daysUntilExpiry} روز مانده`}
                                  </span>
                                </div>
                              ) : (
                                <span className={`text-[11px] ${textMuted}`}>
                                  {isEn ? 'Never Expires (Disabled)' : 'بدون تاریخ انقضا (غیرفعال)'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-500/15 border border-teal-500/35 text-teal-400 font-bold text-[11px]">
                                  <Layers className="w-3 h-3" />
                                  {u.directGroupsCount} {isEn ? 'Groups' : 'گروه'}
                                </span>
                                {u.privilegedGroupNames.map((pg) => (
                                  <span
                                    key={pg}
                                    className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-rose-400 font-bold text-[10px]"
                                  >
                                    {pg}
                                  </span>
                                ))}
                              </div>
                              {u.directGroupNames.length > 0 && (
                                <div className={`text-[10px] mt-1 truncate max-w-[260px] ${textMuted}`} dir="ltr">
                                  {u.directGroupNames.slice(0, 3).join(', ')}
                                  {u.directGroupNames.length > 3 ? ` +${u.directGroupNames.length - 3}` : ''}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[11px]">
                              <div className={textPrimary}>{formatDateDisplay(u.lastLogon, isEn)}</div>
                              <div className={`truncate max-w-[200px] ${textMuted}`} dir="ltr">
                                {u.ouPath}
                              </div>
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
                {renderPagination(filteredExpiring.length, expPage, setExpPage)}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 4: DANGEROUS UAC PASSWORD FLAGS                              */}
          {/* ================================================================ */}
          {ram.activeSubTab === 'uac_flags' && (
            <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', en: 'All Risky Flags', fa: 'همه پرچم‌های خطرناک' },
                      { id: 'never_expires', en: 'PasswordNeverExpires', fa: 'بدون انقضای رمز' },
                      { id: 'passwd_notreqd', en: 'PASSWD_NOTREQD', fa: 'بدون نیاز به رمز' },
                      { id: 'des_only', en: 'USE_DES_KEY_ONLY', fa: 'رمزنگاری ضعیف DES' },
                      { id: 'enabled_human', en: 'Enabled Human Accounts', fa: 'حساب‌های انسانی فعال' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUacFlagFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        uacFlagFilter === f.id
                          ? isLightMode
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-teal-500/20 text-teal-300 border-teal-500/45'
                          : `${subSurfaceBg} ${textMuted}`
                      }`}
                    >
                      {isEn ? f.en : f.fa}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={uacSearch}
                    onChange={(e) => setUacSearch(e.target.value)}
                    placeholder={isEn ? 'Search user, flag, OU...' : 'جستجو کاربر، پرچم یا OU...'}
                    className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                        : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                    }`}
                  />
                </div>
              </div>

              <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] uppercase ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Account' : 'اکانت'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Severity & Class' : 'شدت و نوع حساب'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Dangerous Flags' : 'پرچم‌های خطرناک UAC'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Password Last Set' : 'آخرین تغییر رمز'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'OU Path' : 'مسیر OU'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {(() => {
                        const { slice } = paginate(filteredUacFlags, uacPage);
                        if (slice.length === 0) {
                          return (
                            <tr>
                              <td colSpan={5} className={`py-8 text-center ${textMuted}`}>
                                {isEn ? 'No accounts found with selected risky UAC flags.' : 'هیچ اکانتی با پرچم خطرناک انتخابی یافت نشد.'}
                              </td>
                            </tr>
                          );
                        }
                        return slice.map((u) => (
                          <tr
                            key={u.dn}
                            onClick={() =>
                              handleOpenUserGroups({
                                distinguishedName: u.dn,
                                samAccountName: u.samAccountName,
                                displayName: u.displayName,
                              })
                            }
                            className={`cursor-pointer ${isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-900/60'}`}
                          >
                            <td className="py-2.5 px-3">
                              <div className={`font-bold ${textPrimary}`}>{u.displayName}</div>
                              <div className="font-mono text-[11px] text-teal-500" dir="ltr">
                                {u.samAccountName}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    u.severity === 'critical'
                                      ? 'bg-rose-500/15 text-rose-400'
                                      : u.severity === 'high'
                                      ? 'bg-amber-500/15 text-amber-400'
                                      : 'bg-sky-500/15 text-sky-400'
                                  }`}
                                >
                                  {u.severity}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${u.accountEnabled ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/20 text-slate-400'}`}>
                                  {u.accountEnabled ? (isEn ? 'Enabled' : 'فعال') : isEn ? 'Disabled' : 'غیرفعال'}
                                </span>
                                {u.isServiceAccount && (
                                  <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-400 text-[10px] font-semibold">
                                    {isEn ? 'Service/SPN' : 'سرویسی'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1" dir="ltr">
                                {u.passwdNotReqd && (
                                  <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-400 font-mono text-[10px] font-bold">
                                    PASSWD_NOTREQD
                                  </span>
                                )}
                                {u.desKeyOnly && (
                                  <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-400 font-mono text-[10px] font-bold">
                                    USE_DES_KEY_ONLY
                                  </span>
                                )}
                                {u.passwordNeverExpires && (
                                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-400 font-mono text-[10px] font-bold">
                                    PasswordNeverExpires
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className={`py-2.5 px-3 text-[11px] ${textPrimary}`}>
                              {formatDateDisplay(u.pwdLastSet, isEn)}
                            </td>
                            <td className={`py-2.5 px-3 text-[11px] truncate max-w-[220px] ${textMuted}`} dir="ltr">
                              {u.ouPath}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
                {renderPagination(filteredUacFlags.length, uacPage, setUacPage)}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 5: PASSWORD AGE REPORT (pwdLastSet)                          */}
          {/* ================================================================ */}
          {ram.activeSubTab === 'password_age' && (
            <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'over_180d', en: '6+ Months Stale', fa: 'بالای ۶ ماه' },
                      { id: 'over_365d', en: '12+ Months Stale', fa: 'بالای ۱ سال' },
                      { id: 'over_90d', en: '3+ Months Stale', fa: 'بالای ۳ ماه' },
                      { id: 'never_changed', en: 'Never Set (0)', fa: 'هرگز تنظیم نشده' },
                      { id: 'human_only', en: 'Enabled Human Only', fa: 'فقط انسانی فعال' },
                      { id: 'all', en: 'All Accounts', fa: 'همه حساب‌ها' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPwdAgeFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        pwdAgeFilter === f.id
                          ? isLightMode
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-teal-500/20 text-teal-300 border-teal-500/45'
                          : `${subSurfaceBg} ${textMuted}`
                      }`}
                    >
                      {isEn ? f.en : f.fa}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={pwdSearch}
                    onChange={(e) => setPwdSearch(e.target.value)}
                    placeholder={isEn ? 'Search user, department, OU...' : 'جستجو کاربر، واحد یا OU...'}
                    className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                        : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                    }`}
                  />
                </div>
              </div>

              <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] uppercase ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'User' : 'کاربر'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Type / State' : 'نوع / وضعیت'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Password Last Set' : 'آخرین تغییر رمز'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Password Age' : 'عمر رمز عبور'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Last Logon / OU' : 'آخرین ورود / OU'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {(() => {
                        const { slice } = paginate(filteredPasswordAge, pwdPage);
                        if (slice.length === 0) {
                          return (
                            <tr>
                              <td colSpan={5} className={`py-8 text-center ${textMuted}`}>
                                {isEn ? 'No accounts found in selected password age bracket.' : 'کاربری در این بازه عمر رمز یافت نشد.'}
                              </td>
                            </tr>
                          );
                        }
                        return slice.map((u) => (
                          <tr key={u.dn} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-900/60'}>
                            <td className="py-2.5 px-3">
                              <div className={`font-bold ${textPrimary}`}>{u.displayName}</div>
                              <div className="font-mono text-[11px] text-teal-500" dir="ltr">
                                {u.samAccountName}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${u.accountEnabled ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-400'}`}>
                                  {u.accountEnabled ? (isEn ? 'Enabled' : 'فعال') : isEn ? 'Disabled' : 'غیرفعال'}
                                </span>
                                {u.isServiceAccount ? (
                                  <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-400 text-[10px] font-semibold">
                                    {isEn ? 'Service/SPN' : 'سرویسی'}
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px] font-semibold">
                                    {isEn ? 'Human' : 'انسانی'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className={`py-2.5 px-3 text-[11px] ${textPrimary}`}>
                              {u.pwdLastSet ? formatDateDisplay(u.pwdLastSet, isEn) : isEn ? 'Never Set (0)' : 'تنظیم‌نشده'}
                            </td>
                            <td className="py-2.5 px-3">
                              {u.passwordAgeDays !== null ? (
                                <span
                                  className={`font-mono font-bold ${
                                    u.passwordAgeDays >= 365
                                      ? 'text-rose-500'
                                      : u.passwordAgeDays >= 180
                                      ? 'text-amber-500'
                                      : textPrimary
                                  }`}
                                >
                                  {u.passwordAgeDays}d ({u.passwordAgeMonths}m)
                                </span>
                              ) : (
                                <span className="text-rose-400 font-semibold">{isEn ? 'Unset' : 'نامشخص'}</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[11px]">
                              <div className={textPrimary}>{formatDateDisplay(u.lastLogon, isEn)}</div>
                              <div className={`truncate max-w-[200px] ${textMuted}`} dir="ltr">
                                {u.ouPath}
                              </div>
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
                {renderPagination(filteredPasswordAge.length, pwdPage, setPwdPage)}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 6: LOGON RESTRICTIONS (logonHours / userWorkstations)        */}
          {/* ================================================================ */}
          {ram.activeSubTab === 'restrictions' && (
            <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', en: 'All Restricted', fa: 'همه محدودشده‌ها' },
                      { id: 'hours', en: 'Logon Hours Only', fa: 'محدودیت ساعتی' },
                      { id: 'workstations', en: 'Workstations Only', fa: 'محدودیت کامپیوتر' },
                      { id: 'both', en: 'Both Applied', fa: 'هر دو محدودیت' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRestFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        restFilter === f.id
                          ? isLightMode
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-teal-500/20 text-teal-300 border-teal-500/45'
                          : `${subSurfaceBg} ${textMuted}`
                      }`}
                    >
                      {isEn ? f.en : f.fa}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={restSearch}
                    onChange={(e) => setRestSearch(e.target.value)}
                    placeholder={
                      isEn ? 'Search user, workstation, hours...' : 'جستجو کاربر، نام کامپیوتر یا ساعت...'
                    }
                    className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                        : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                    }`}
                  />
                </div>
              </div>

              <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] uppercase ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'User' : 'کاربر'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Allowed Logon Hours (UTC)' : 'ساعات مجاز ورود (UTC)'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Allowed Workstations' : 'سیستم‌های مجاز ورود'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Investigate' : 'بررسی تکی'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {(() => {
                        const { slice } = paginate(filteredRestrictions, restPage);
                        if (slice.length === 0) {
                          return (
                            <tr>
                              <td colSpan={4} className={`py-8 text-center ${textMuted}`}>
                                {isEn ? 'No users with logonHours or userWorkstations restrictions.' : 'کاربری با محدودیت ساعتی یا سیستمی یافت نشد.'}
                              </td>
                            </tr>
                          );
                        }
                        return slice.map((u) => (
                          <tr key={u.dn} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-900/60'}>
                            <td className="py-2.5 px-3">
                              <div className={`font-bold ${textPrimary}`}>{u.displayName}</div>
                              <div className="font-mono text-[11px] text-teal-500" dir="ltr">
                                {u.samAccountName}
                              </div>
                              <div className={`text-[10px] ${textMuted}`}>{u.department || u.ouPath}</div>
                            </td>
                            <td className="py-2.5 px-3 max-w-[300px]">
                              {u.hasHoursRestriction ? (
                                <span className={`text-[11px] font-medium ${textPrimary}`}>
                                  {isEn ? u.logonHoursSummaryEn : u.logonHoursSummaryFa}
                                </span>
                              ) : (
                                <span className={`text-[11px] ${textMuted}`}>
                                  {isEn ? 'Unrestricted (24/7)' : 'آزاد (۲۴ ساعته)'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {u.hasWorkstationRestriction ? (
                                <div className="flex flex-wrap gap-1" dir="ltr">
                                  {u.allowedWorkstations.map((ws) => (
                                    <span
                                      key={ws}
                                      className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-sky-400 font-mono text-[10px] font-semibold"
                                    >
                                      {ws}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className={`text-[11px] ${textMuted}`}>
                                  {isEn ? 'All Workstations' : 'همه کامپیوترها'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {onNavigateToAdInvestigator && canAccessAdInvestigator && (
                                <button
                                  type="button"
                                  onClick={() => onNavigateToAdInvestigator(u.samAccountName)}
                                  className="px-2 py-1 rounded-md bg-indigo-500/15 border border-indigo-500/35 text-indigo-400 hover:bg-indigo-500/25 text-[11px] font-semibold cursor-pointer"
                                >
                                  {isEn ? 'Diagnose' : 'بررسی تکی'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
                {renderPagination(filteredRestrictions.length, restPage, setRestPage)}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 7: AD DATA HYGIENE                                           */}
          {/* ================================================================ */}
          {ram.activeSubTab === 'hygiene' && (
            <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all_enabled', en: 'Enabled w/ Gaps', fa: 'کاربران فعال ناقص' },
                      { id: 'all', en: 'All w/ Gaps', fa: 'همه ناقص‌ها' },
                      { id: 'mail', en: 'Missing Email', fa: 'فاقد ایمیل' },
                      { id: 'phone', en: 'Missing Phone', fa: 'فاقد تلفن/موبایل' },
                      { id: 'employeeId', en: 'Missing Employee ID', fa: 'فاقد کد پرسنلی' },
                      { id: 'department', en: 'Missing Department', fa: 'فاقد دپارتمان' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHygFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        hygFilter === f.id
                          ? isLightMode
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-teal-500/20 text-teal-300 border-teal-500/45'
                          : `${subSurfaceBg} ${textMuted}`
                      }`}
                    >
                      {isEn ? f.en : f.fa}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={hygSearch}
                    onChange={(e) => setHygSearch(e.target.value)}
                    placeholder={isEn ? 'Search user, OU, department...' : 'جستجو کاربر، واحد یا OU...'}
                    className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                        : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                    }`}
                  />
                </div>
              </div>

              <div className={`rounded-xl border overflow-hidden ${subSurfaceBg}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] uppercase ${isLightMode ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'User' : 'کاربر'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Completeness' : 'میزان تکمیل'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Email (mail)' : 'ایمیل'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Phone / Mobile' : 'شماره تماس'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Employee ID' : 'کد پرسنلی'}</th>
                        <th className="py-2.5 px-3 text-start">{isEn ? 'Department' : 'دپارتمان'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40">
                      {(() => {
                        const { slice } = paginate(filteredHygiene, hygPage);
                        if (slice.length === 0) {
                          return (
                            <tr>
                              <td colSpan={6} className={`py-8 text-center ${textMuted}`}>
                                {isEn ? 'No AD profile data hygiene gaps found for this filter.' : 'نقص اطلاعاتی در این فیلتر یافت نشد.'}
                              </td>
                            </tr>
                          );
                        }
                        return slice.map((u) => (
                          <tr key={u.dn} className={isLightMode ? 'hover:bg-slate-100/70' : 'hover:bg-slate-900/60'}>
                            <td className="py-2.5 px-3">
                              <div className={`font-bold ${textPrimary}`}>{u.displayName}</div>
                              <div className="font-mono text-[11px] text-teal-500" dir="ltr">
                                {u.samAccountName}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-1.5 rounded-full bg-slate-700/40 overflow-hidden">
                                  <div
                                    className={`h-full ${
                                      u.completenessPercent >= 75
                                        ? 'bg-emerald-500'
                                        : u.completenessPercent >= 50
                                        ? 'bg-amber-500'
                                        : 'bg-rose-500'
                                    }`}
                                    style={{ width: `${u.completenessPercent}%` }}
                                  />
                                </div>
                                <span className={`font-mono font-bold ${textPrimary}`}>{u.completenessPercent}%</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              {u.missingMail ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 text-[10px] font-bold">
                                  <Mail className="w-3 h-3" /> {isEn ? 'Missing' : 'ندارد'}
                                </span>
                              ) : (
                                <span className={`font-mono text-[11px] ${textPrimary}`} dir="ltr">
                                  {u.mail}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {u.missingPhone ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 text-[10px] font-bold">
                                  <Phone className="w-3 h-3" /> {isEn ? 'Missing' : 'ندارد'}
                                </span>
                              ) : (
                                <span className={`font-mono text-[11px] ${textPrimary}`} dir="ltr">
                                  {u.telephoneNumber || u.mobile}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {u.missingEmployeeId ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-bold">
                                  <IdCard className="w-3 h-3" /> {isEn ? 'Missing' : 'ندارد'}
                                </span>
                              ) : (
                                <span className={`font-mono text-[11px] ${textPrimary}`} dir="ltr">
                                  {u.employeeId}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {u.missingDepartment ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-bold">
                                  <Building2 className="w-3 h-3" /> {isEn ? 'Missing' : 'ندارد'}
                                </span>
                              ) : (
                                <span className={textPrimary}>{u.department}</span>
                              )}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
                {renderPagination(filteredHygiene.length, hygPage, setHygPage)}
              </div>
            </div>
          )}
        </>
      )}

      {/* Clickable User Group Memberships Drilldown Modal */}
      <AdUserGroupsDrilldownModal
        isOpen={ram.drilldownOpen && !ram.drilldownMinimized}
        onClose={() => {
          undockModal('ad-audit-user-groups');
          patchHelpdeskAdAuditRamSnapshot({ drilldownOpen: false, drilldownMinimized: false });
        }}
        onMinimize={handleMinimizeDrilldown}
        isLightMode={isLightMode}
        isEn={isEn}
        loading={ram.drilldownLoading}
        error={ram.drilldownError}
        targetLabel={ram.drilldownTargetLabel}
        targetSam={ram.drilldownTargetSam}
        data={ram.drilldownData}
      />
    </div>
  );
};
