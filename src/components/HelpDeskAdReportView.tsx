import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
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
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  BookmarkPlus,
  BookmarkCheck,
  Columns3,
  Filter,
  Building2,
  FolderTree,
  CheckCircle2,
  XCircle,
  Lock,
  KeyRound,
  Phone,
  Mail,
  Briefcase,
  ShieldAlert,
  Loader2,
  Copy,
  Check,
  Sparkles,
  FileJson,
  FileCode2,
  ArrowUpDown,
  SlidersHorizontal,
  UserCheck,
  Layers,
  Ban,
} from 'lucide-react';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import { ModalHeaderControls } from './common/ModalHeaderControls';
import { useModalDock } from '../context/ModalDockContext';
import { isTabAllowed, loadActiveDirectoryConfig } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';
import {
  AdReportAttributeCategory,
  AdReportAttributeMeta,
  AdReportFilterRule,
  AdReportRuleOperator,
  AdReportSavedPreset,
  AdReportUserRecord,
} from '../services/api';
import {
  DEFAULT_AD_REPORT_COLUMNS,
  bindHelpdeskAdReportRamOwner,
  filterAdReportUsersClient,
  getAdReportUserFieldValueClient,
  getHelpdeskAdReportRamSnapshot,
  loadAdReportPresetsIntoRam,
  patchHelpdeskAdReportRamSnapshot,
  runAdReportScanFromRam,
  saveAdReportPresetsFromRam,
  subscribeHelpdeskAdReportRam,
  wipeHelpdeskAdReportRamSession,
} from '../services/helpdeskAdReportRamSession';
import { buildAdCustomUserHtmlReport } from '../utils/adReportsHtmlExport';

interface HelpDeskAdReportViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToUserHelpdesk?: (username?: string) => void;
}

const PAGE_SIZE = 25;

const CATEGORY_ORDER: AdReportAttributeCategory[] = [
  'identity',
  'organization',
  'contact',
  'security',
  'lifecycle',
  'location',
  'profile',
  'extensions',
  'custom',
];

const CATEGORY_LABELS: Record<AdReportAttributeCategory, { en: string; fa: string }> = {
  identity: { en: 'Identity & Names', fa: 'هویت و نام‌گذاری' },
  organization: { en: 'Department & HR', fa: 'دپارتمان و ساختار سازمانی' },
  contact: { en: 'Phone, Ext & Email', fa: 'تلفن، داخلی و ایمیل' },
  security: { en: 'Security & UAC Flags', fa: 'امنیت و پرچم‌های حساب' },
  lifecycle: { en: 'Dates & Activity', fa: 'تاریخ‌ها و فعالیت لاگین' },
  location: { en: 'Address & Location', fa: 'آدرس و موقعیت مکانی' },
  profile: { en: 'Profile, Script & Logon', fa: 'پروفایل، اسکریپت و سیستم' },
  extensions: { en: 'Exchange & Custom Attrs', fa: 'اکسچنج و ویژگی‌های سفارشی' },
  custom: { en: 'Schema / Discovered Attrs', fa: 'ویژگی‌های کشف‌شده از اسکیما' },
};

const OPERATORS_META: Array<{
  value: AdReportRuleOperator;
  en: string;
  fa: string;
  needsValue: boolean;
}> = [
  { value: 'exists', en: 'Has Value (Exists / True)', fa: 'مقدار دارد (Exists / True)', needsValue: false },
  { value: 'missing', en: 'Is Empty / Missing / False', fa: 'خالی است / ندارد (Missing)', needsValue: false },
  { value: 'is_true', en: 'Is True (Enabled / Set)', fa: 'فعال / بله (True)', needsValue: false },
  { value: 'is_false', en: 'Is False (Disabled / Unset)', fa: 'غیرفعال / خیر (False)', needsValue: false },
  { value: 'equals', en: 'Equals (=)', fa: 'برابر است با (=)', needsValue: true },
  { value: 'not_equals', en: 'Not Equals (!=)', fa: 'مخالف است با (!=)', needsValue: true },
  { value: 'contains', en: 'Contains', fa: 'شامل باشد (Contains)', needsValue: true },
  { value: 'not_contains', en: 'Does Not Contain', fa: 'شامل نباشد', needsValue: true },
  { value: 'starts_with', en: 'Starts With', fa: 'شروع شود با', needsValue: true },
  { value: 'gt', en: 'Greater Than (>)', fa: 'بزرگ‌تر از (>)', needsValue: true },
  { value: 'lt', en: 'Less Than (<)', fa: 'کوچک‌تر از (<)', needsValue: true },
];

interface BuiltinTemplate {
  id: string;
  titleEn: string;
  titleFa: string;
  descEn: string;
  descFa: string;
  accountStatus: 'all' | 'enabled' | 'disabled' | 'locked';
  filterLogic: 'AND' | 'OR';
  rules: AdReportFilterRule[];
  columns: string[];
}

const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    id: 'all_directory',
    titleEn: 'Full Staff Contact Directory',
    titleFa: 'دفترچه کامل سازمان (نام، دپارتمان، تلفن، داخلی، ایمیل)',
    descEn: 'Shows all users with core HR, contact, and extension fields.',
    descFa: 'نمایش کل کاربران همراه با سمت، دپارتمان، شماره تلفن، داخلی و ایمیل.',
    accountStatus: 'all',
    filterLogic: 'AND',
    rules: [],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'mail',
      'telephoneNumber',
      'ipPhone',
      'mobile',
      'office',
      'accountEnabled',
    ],
  },
  {
    id: 'password_never_expires',
    titleEn: 'Password Never Expires Audit',
    titleFa: 'کاربران دارای رمز بدون انقضا (Never Expires)',
    descEn: 'Finds accounts with DONT_EXPIRE_PASSWORD enabled and inspects password age.',
    descFa: 'یافتن کاربرانی که پرچم Password Never Expires برای آن‌ها فعال است به همراه عمر رمز عبور.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    rules: [{ id: 'tpl-pne-1', attribute: 'passwordNeverExpires', operator: 'is_true', value: '' }],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'passwordNeverExpires',
      'pwdLastSet',
      'passwordAgeDays',
      'lastLogon',
      'adminCount',
    ],
  },
  {
    id: 'missing_phone_or_ext',
    titleEn: 'Missing Phone & Internal Ext',
    titleFa: 'کاربران فاقد شماره تلفن و داخلی (Phone / ipPhone)',
    descEn: 'Active accounts where both Telephone and IP Phone (extension) are empty.',
    descFa: 'حساب‌های فعالی که هم فیلد تلفن (telephoneNumber) و هم داخلی (ipPhone) در آن‌ها خالی است.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    rules: [
      { id: 'tpl-ph-1', attribute: 'telephoneNumber', operator: 'missing', value: '' },
      { id: 'tpl-ph-2', attribute: 'ipPhone', operator: 'missing', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'mail',
      'telephoneNumber',
      'ipPhone',
      'mobile',
      'managerDisplay',
    ],
  },
  {
    id: 'missing_hr_or_email',
    titleEn: 'Missing Email, Title or Department',
    titleFa: 'نقص اطلاعات پروفایل (بدون ایمیل، سمت یا دپارتمان)',
    descEn: 'Finds enabled users missing Mail, Job Title, or Department.',
    descFa: 'یافتن کاربران فعالی که حداقل یکی از فیلدهای ایمیل، سمت سازمانی یا دپارتمان در آن‌ها ثبت نشده است.',
    accountStatus: 'enabled',
    filterLogic: 'OR',
    rules: [
      { id: 'tpl-hr-1', attribute: 'mail', operator: 'missing', value: '' },
      { id: 'tpl-hr-2', attribute: 'title', operator: 'missing', value: '' },
      { id: 'tpl-hr-3', attribute: 'department', operator: 'missing', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'mail',
      'employeeID',
      'managerDisplay',
      'ouPath',
    ],
  },
  {
    id: 'inactive_or_locked',
    titleEn: 'Inactive (>60d), Never Logged On & Locked',
    titleFa: 'حساب‌های غیرفعال طولانی (>۶۰ روز)، بدون لاگین یا قفل‌شده',
    descEn: 'Audits stale, locked, or never-used accounts for hygiene cleanup.',
    descFa: 'گزارش کاربران بدون لاگین، غیرفعال بالای ۶۰ روز یا قفل‌شده جهت پاک‌سازی امنیتی.',
    accountStatus: 'all',
    filterLogic: 'OR',
    rules: [
      { id: 'tpl-in-1', attribute: 'neverLoggedOn', operator: 'is_true', value: '' },
      { id: 'tpl-in-2', attribute: 'daysSinceLastLogon', operator: 'gt', value: '60' },
      { id: 'tpl-in-3', attribute: 'accountLocked', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'accountEnabled',
      'accountLocked',
      'neverLoggedOn',
      'lastLogon',
      'daysSinceLastLogon',
      'whenCreated',
    ],
  },
  {
    id: 'high_privilege_flags',
    titleEn: 'Privileged & Risky Security Flags',
    titleFa: 'شاخص‌های امنیتی حساس (AdminCount / PreAuth / Delegation)',
    descEn: 'Users with AdminCount>0, Pre-Auth disabled, Delegation, or Password Not Required.',
    descFa: 'کاربران دارای AdminCount یا پرچم‌های پرخطر امنیتی مانند عدم نیاز به Pre-Auth یا Delegation.',
    accountStatus: 'all',
    filterLogic: 'OR',
    rules: [
      { id: 'tpl-sec-1', attribute: 'adminCount', operator: 'gt', value: '0' },
      { id: 'tpl-sec-2', attribute: 'dontRequirePreauth', operator: 'is_true', value: '' },
      { id: 'tpl-sec-3', attribute: 'trustedForDelegation', operator: 'is_true', value: '' },
      { id: 'tpl-sec-4', attribute: 'passwordNotRequired', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'accountEnabled',
      'adminCount',
      'passwordNeverExpires',
      'dontRequirePreauth',
      'trustedForDelegation',
      'passwordNotRequired',
      'memberOfCount',
    ],
  },
];

function formatDateDisplay(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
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

function escapeCsvFormulaCell(raw: unknown): string {
  let str = Array.isArray(raw) ? raw.join(' | ') : String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function renderCellDisplay(
  val: unknown,
  meta: AdReportAttributeMeta | undefined,
  isEn: boolean,
  isLightMode: boolean
): React.ReactNode {
  if (val === undefined || val === null || val === '') {
    return <span className={isLightMode ? 'text-slate-300' : 'text-slate-600'}>—</span>;
  }
  if (typeof val === 'boolean') {
    const isPositiveGood =
      meta?.key === 'accountEnabled' || meta?.key === 'hasExchangeMailbox';
    const isRiskTrue =
      meta?.key === 'passwordNeverExpires' ||
      meta?.key === 'accountLocked' ||
      meta?.key === 'passwordNotRequired' ||
      meta?.key === 'dontRequirePreauth' ||
      meta?.key === 'trustedForDelegation' ||
      meta?.key === 'desKeyOnly' ||
      meta?.key === 'passwordExpired' ||
      meta?.key === 'accountIsExpired';

    let badgeCls = '';
    if (isPositiveGood) {
      badgeCls = val
        ? isLightMode
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : isLightMode
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    } else if (isRiskTrue) {
      badgeCls = val
        ? isLightMode
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : isLightMode
          ? 'bg-slate-100 text-slate-600 border-slate-200'
          : 'bg-slate-800 text-slate-400 border-slate-700';
    } else {
      badgeCls = val
        ? isLightMode
          ? 'bg-cyan-50 text-cyan-700 border-cyan-200'
          : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
        : isLightMode
          ? 'bg-slate-100 text-slate-500 border-slate-200'
          : 'bg-slate-800 text-slate-400 border-slate-700';
    }
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badgeCls}`}
      >
        {val ? (isEn ? 'Yes' : 'بله') : isEn ? 'No' : 'خیر'}
      </span>
    );
  }
  if (meta?.valueType === 'date') {
    return (
      <span className="font-mono text-xs tabular-nums" dir="ltr">
        {formatDateDisplay(String(val), isEn)}
      </span>
    );
  }
  if (Array.isArray(val)) {
    if (val.length === 0) {
      return <span className={isLightMode ? 'text-slate-300' : 'text-slate-600'}>—</span>;
    }
    return (
      <span className="text-xs break-words line-clamp-2" title={val.join(', ')}>
        {val.slice(0, 4).join(', ')}
        {val.length > 4 ? ` (+${val.length - 4})` : ''}
      </span>
    );
  }
  if (typeof val === 'number') {
    return (
      <span className="font-mono text-xs tabular-nums" dir="ltr">
        {val.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
      </span>
    );
  }
  const str = String(val);
  const isMonoKey =
    meta &&
    [
      'samAccountName',
      'userPrincipalName',
      'mail',
      'telephoneNumber',
      'ipPhone',
      'mobile',
      'homePhone',
      'pager',
      'fax',
      'employeeID',
      'employeeNumber',
      'objectSid',
      'objectGuid',
      'primaryGroupID',
    ].includes(meta.key);
  if (isMonoKey) {
    return (
      <span className="font-mono text-xs break-all" dir="ltr">
        {str}
      </span>
    );
  }
  return (
    <span className="text-xs break-words line-clamp-2" title={str}>
      {str}
    </span>
  );
}

export const HelpDeskAdReportView: React.FC<HelpDeskAdReportViewProps> = ({
  isLightMode,
  isEn,
  effectivePolicy,
  currentUser,
  onNavigateToUserHelpdesk,
}) => {
  const ram = useSyncExternalStore(
    subscribeHelpdeskAdReportRam,
    getHelpdeskAdReportRamSnapshot,
    getHelpdeskAdReportRamSnapshot
  );
  const { dockModal, undockModal } = useModalDock();

  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'users' | 'departments'>('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<string>('displayName');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [exportScope, setExportScope] = useState<'filtered' | 'full'>('filtered');

  const [showColumnPicker, setShowColumnPicker] = useState(false);
  const [columnSearch, setColumnSearch] = useState('');
  const [showDeptPicker, setShowDeptPicker] = useState(false);
  const [deptFilterSearch, setDeptFilterSearch] = useState('');
  const [showExcludeOuPicker, setShowExcludeOuPicker] = useState(false);
  const [excludeOuSearch, setExcludeOuSearch] = useState('');
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [presetFeedback, setPresetFeedback] = useState<string | null>(null);

  // Selected User Inspector Modal State (with mandatory Minimize / Maximize / Close)
  const [inspectedUser, setInspectedUser] = useState<AdReportUserRecord | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [isInspectorMaximized, setIsInspectorMaximized] = useState(false);
  const [inspectorAttrSearch, setInspectorAttrSearch] = useState('');
  const [inspectorShowEmpty, setInspectorShowEmpty] = useState(false);
  const [copiedAttrKey, setCopiedAttrKey] = useState<string | null>(null);

  const hasAccess = useMemo(() => {
    if (!currentUser) return false;
    if (isUserSuperAdmin(currentUser, effectivePolicy) || isUserDomainAdmin(currentUser)) {
      return true;
    }
    return isTabAllowed('helpdesk-ad-report', effectivePolicy, currentUser);
  }, [currentUser, effectivePolicy]);

  useEffect(() => {
    bindHelpdeskAdReportRamOwner(currentUser?.id || currentUser?.username || null);
  }, [currentUser?.id, currentUser?.username]);

  useEffect(() => {
    if (!hasAccess || ram.presetsLoaded) return;
    void loadAdReportPresetsIntoRam();
  }, [hasAccess, ram.presetsLoaded]);

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isExportMenuOpen]);

  const panelAdConfig = useMemo(() => {
    try {
      return loadActiveDirectoryConfig();
    } catch {
      return null;
    }
  }, []);

  // Build unified attribute catalog (built-in catalog + dynamic discovered schema attributes)
  const catalogList = useMemo<AdReportAttributeMeta[]>(() => {
    const base = ram.reportData?.attributeCatalog || [];
    const seen = new Set(base.map((a) => a.key.toLowerCase()));
    const extras: AdReportAttributeMeta[] = [];
    for (const rawKey of ram.reportData?.discoveredAttributes || []) {
      const low = rawKey.toLowerCase();
      if (!seen.has(low)) {
        seen.add(low);
        extras.push({
          key: rawKey,
          ldapName: rawKey,
          labelEn: rawKey,
          labelFa: rawKey,
          category: 'custom',
          valueType: 'string',
        });
      }
    }
    return [...base, ...extras];
  }, [ram.reportData?.attributeCatalog, ram.reportData?.discoveredAttributes]);

  const catalogMap = useMemo<Record<string, AdReportAttributeMeta>>(() => {
    const map: Record<string, AdReportAttributeMeta> = {};
    for (const item of catalogList) {
      map[item.key] = item;
      map[item.key.toLowerCase()] = item;
    }
    return map;
  }, [catalogList]);

  // Real-time filtered + searched + sorted rows
  const filteredUsers = useMemo(() => {
    if (!ram.reportData) return [];
    const list = filterAdReportUsersClient(
      ram.reportData.users,
      {
        departments: ram.selectedDepartments,
        ous: ram.selectedOus,
        excludedOus: ram.excludedOus,
        accountStatus: ram.accountStatus,
        filterLogic: ram.filterLogic,
        rules: ram.rules,
      },
      searchQuery
    );
    const sorted = [...list].sort((a, b) => {
      const va = getAdReportUserFieldValueClient(a, sortKey);
      const vb = getAdReportUserFieldValueClient(b, sortKey);
      let cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else if (typeof va === 'boolean' && typeof vb === 'boolean') {
        cmp = Number(va) - Number(vb);
      } else {
        cmp = String(va ?? '').localeCompare(String(vb ?? ''), undefined, {
          numeric: true,
          sensitivity: 'base',
        });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [
    ram.reportData,
    ram.selectedDepartments,
    ram.selectedOus,
    ram.excludedOus,
    ram.accountStatus,
    ram.filterLogic,
    ram.rules,
    searchQuery,
    sortKey,
    sortDir,
  ]);

  // OU user counts across scanned users for selectable OU exclusion checklist
  const ouUserCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of ram.reportData?.users || []) {
      const ou = (u.ouPath || '').trim() || '-';
      counts.set(ou, (counts.get(ou) || 0) + 1);
    }
    return counts;
  }, [ram.reportData?.users]);

  const selectableOus = useMemo(() => {
    const list = [...(ram.reportData?.ous || [])];
    if (ouUserCounts.has('-') && !list.includes('-')) {
      list.push('-');
    }
    return list;
  }, [ram.reportData?.ous, ouUserCounts]);

  useEffect(() => {
    setPage(1);
  }, [
    searchQuery,
    ram.selectedDepartments,
    ram.selectedOus,
    ram.excludedOus,
    ram.accountStatus,
    ram.filterLogic,
    ram.rules,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredUsers.slice(start, start + PAGE_SIZE);
  }, [filteredUsers, safePage]);

  // Dynamic metrics computed over the currently matched records
  const liveKpis = useMemo(() => {
    const totalScanned = ram.reportData?.summary.totalUsersScanned ?? 0;
    const matched = filteredUsers.length;
    const enabled = filteredUsers.filter((u) => u.accountEnabled).length;
    const pne = filteredUsers.filter((u) => u.passwordNeverExpires).length;
    const missingPhone = filteredUsers.filter((u) => !u.telephoneNumber && !u.ipPhone).length;
    const missingMail = filteredUsers.filter((u) => !u.mail).length;
    const depts = new Set(
      filteredUsers.map((u) => u.department.trim()).filter(Boolean)
    ).size;
    return { totalScanned, matched, enabled, pne, missingPhone, missingMail, depts };
  }, [ram.reportData?.summary.totalUsersScanned, filteredUsers]);

  // Department summary computed over current filtered/searched set (or full scanned if preferred)
  const deptBreakdownRows = useMemo(() => {
    const source = exportScope === 'full' ? ram.reportData?.users || [] : filteredUsers;
    const map = new Map<
      string,
      {
        department: string;
        rawKey: string;
        total: number;
        enabled: number;
        disabled: number;
        pne: number;
        missingPhone: number;
        missingMail: number;
        missingTitle: number;
      }
    >();
    for (const u of source) {
      const trimmed = u.department.trim();
      const rawKey = trimmed || '__empty__';
      const label = trimmed || (isEn ? '(No Department)' : '(بدون دپارتمان)');
      const cur = map.get(rawKey) || {
        department: label,
        rawKey,
        total: 0,
        enabled: 0,
        disabled: 0,
        pne: 0,
        missingPhone: 0,
        missingMail: 0,
        missingTitle: 0,
      };
      cur.total += 1;
      if (u.accountEnabled) cur.enabled += 1;
      else cur.disabled += 1;
      if (u.passwordNeverExpires) cur.pne += 1;
      if (!u.telephoneNumber && !u.ipPhone) cur.missingPhone += 1;
      if (!u.mail) cur.missingMail += 1;
      if (!u.title) cur.missingTitle += 1;
      map.set(rawKey, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [ram.reportData?.users, filteredUsers, exportScope, isEn]);

  const handleSort = (colKey: string) => {
    if (sortKey === colKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(colKey);
      setSortDir('asc');
    }
  };

  const handleToggleDepartment = (deptValue: string) => {
    const exists = ram.selectedDepartments.includes(deptValue);
    const next = exists
      ? ram.selectedDepartments.filter((d) => d !== deptValue)
      : [...ram.selectedDepartments, deptValue];
    patchHelpdeskAdReportRamSnapshot({ selectedDepartments: next, activePresetId: null });
  };

  const handleToggleExcludeOu = (ouValue: string) => {
    const exists = ram.excludedOus.includes(ouValue);
    const next = exists
      ? ram.excludedOus.filter((o) => o !== ouValue)
      : [...ram.excludedOus, ouValue];
    patchHelpdeskAdReportRamSnapshot({ excludedOus: next, activePresetId: null });
  };

  const handleAddRule = () => {
    const nextRule: AdReportFilterRule = {
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      attribute: 'passwordNeverExpires',
      operator: 'is_true',
      value: '',
    };
    patchHelpdeskAdReportRamSnapshot({
      rules: [...ram.rules, nextRule],
      activePresetId: null,
    });
  };

  const handleUpdateRule = (ruleId: string, patch: Partial<AdReportFilterRule>) => {
    const next = ram.rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r));
    patchHelpdeskAdReportRamSnapshot({ rules: next, activePresetId: null });
  };

  const handleRemoveRule = (ruleId: string) => {
    patchHelpdeskAdReportRamSnapshot({
      rules: ram.rules.filter((r) => r.id !== ruleId),
      activePresetId: null,
    });
  };

  const handleApplyTemplate = (tpl: BuiltinTemplate) => {
    patchHelpdeskAdReportRamSnapshot({
      accountStatus: tpl.accountStatus,
      filterLogic: tpl.filterLogic,
      rules: tpl.rules.map((r, i) => ({ ...r, id: `${tpl.id}-${i}-${Date.now()}` })),
      selectedColumns: tpl.columns,
      activePresetId: tpl.id,
    });
  };

  const handleApplySavedPreset = (preset: AdReportSavedPreset) => {
    patchHelpdeskAdReportRamSnapshot({
      selectedDepartments: preset.departments || [],
      selectedOus: preset.ous || [],
      excludedOus: preset.excludedOus || [],
      accountStatus: preset.accountStatus || 'all',
      filterLogic: preset.filterLogic || 'AND',
      rules: (preset.rules || []).map((r, idx) => ({
        ...r,
        id: r.id || `preset-rule-${idx}-${Date.now()}`,
      })),
      selectedColumns:
        Array.isArray(preset.columns) && preset.columns.length > 0
          ? preset.columns
          : [...DEFAULT_AD_REPORT_COLUMNS],
      extraAttributesText: (preset.extraAttributes || []).join(', '),
      activePresetId: preset.id,
    });
  };

  const handleSavePreset = async () => {
    const trimmed = presetNameInput.trim();
    if (!trimmed) return;
    const newPreset: AdReportSavedPreset = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      departments: ram.selectedDepartments,
      ous: ram.selectedOus,
      excludedOus: ram.excludedOus,
      accountStatus: ram.accountStatus,
      filterLogic: ram.filterLogic,
      rules: ram.rules,
      columns: ram.selectedColumns,
      extraAttributes: ram.extraAttributesText
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
    };
    const nextList = [newPreset, ...ram.savedPresets].slice(0, 40);
    const ok = await saveAdReportPresetsFromRam(nextList);
    if (ok) {
      setPresetNameInput('');
      patchHelpdeskAdReportRamSnapshot({ activePresetId: newPreset.id });
      setPresetFeedback(
        isEn
          ? 'Saved report template to your profile.'
          : 'الگوی گزارش با موفقیت در پروفایل شما ذخیره شد.'
      );
      setTimeout(() => setPresetFeedback(null), 3500);
    } else {
      setPresetFeedback(
        isEn ? 'Failed to save report preset.' : 'خطا در ذخیره‌سازی الگوی گزارش.'
      );
      setTimeout(() => setPresetFeedback(null), 3500);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    const nextList = ram.savedPresets.filter((p) => p.id !== presetId);
    await saveAdReportPresetsFromRam(nextList);
    if (ram.activePresetId === presetId) {
      patchHelpdeskAdReportRamSnapshot({ activePresetId: null });
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    patchHelpdeskAdReportRamSnapshot({
      selectedDepartments: [],
      selectedOus: [],
      excludedOus: [],
      accountStatus: 'all',
      filterLogic: 'AND',
      rules: [],
      selectedColumns: [...DEFAULT_AD_REPORT_COLUMNS],
      activePresetId: null,
    });
  };

  const handleToggleColumn = (colKey: string) => {
    const exists = ram.selectedColumns.includes(colKey);
    if (exists && ram.selectedColumns.length <= 1) return;
    const next = exists
      ? ram.selectedColumns.filter((c) => c !== colKey)
      : [...ram.selectedColumns, colKey];
    patchHelpdeskAdReportRamSnapshot({ selectedColumns: next });
  };

  const handleApplyColumnPack = (pack: 'default' | 'contact' | 'security' | 'hr' | 'all_non_empty') => {
    if (pack === 'default') {
      patchHelpdeskAdReportRamSnapshot({ selectedColumns: [...DEFAULT_AD_REPORT_COLUMNS] });
    } else if (pack === 'contact') {
      patchHelpdeskAdReportRamSnapshot({
        selectedColumns: [
          'displayName',
          'samAccountName',
          'department',
          'title',
          'mail',
          'telephoneNumber',
          'ipPhone',
          'mobile',
          'office',
          'managerDisplay',
        ],
      });
    } else if (pack === 'security') {
      patchHelpdeskAdReportRamSnapshot({
        selectedColumns: [
          'displayName',
          'samAccountName',
          'department',
          'accountEnabled',
          'accountLocked',
          'passwordNeverExpires',
          'mustChangePasswordNextLogon',
          'passwordExpired',
          'pwdLastSet',
          'passwordAgeDays',
          'adminCount',
          'dontRequirePreauth',
          'trustedForDelegation',
          'badPwdCount',
          'lastLogon',
        ],
      });
    } else if (pack === 'hr') {
      patchHelpdeskAdReportRamSnapshot({
        selectedColumns: [
          'displayName',
          'samAccountName',
          'employeeID',
          'employeeNumber',
          'employeeType',
          'company',
          'division',
          'department',
          'title',
          'office',
          'managerDisplay',
          'directReportsCount',
          'whenCreated',
          'ouPath',
        ],
      });
    } else if (pack === 'all_non_empty') {
      const sample = filteredUsers.slice(0, 100);
      const nonEmptyKeys = catalogList
        .filter((meta) =>
          sample.some((u) => {
            const v = getAdReportUserFieldValueClient(u, meta.key);
            if (typeof v === 'boolean') return v === true;
            if (Array.isArray(v)) return v.length > 0;
            return v !== undefined && v !== null && String(v).trim() !== '';
          })
        )
        .map((m) => m.key)
        .slice(0, 28);
      if (nonEmptyKeys.length > 0) {
        patchHelpdeskAdReportRamSnapshot({ selectedColumns: nonEmptyKeys });
      }
    }
  };

  // Build descriptive filter summary text for exports
  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (ram.selectedDepartments.length > 0) {
      parts.push(
        `${isEn ? 'Depts' : 'دپارتمان‌ها'}: ${ram.selectedDepartments
          .map((d) => (d === '__empty__' ? (isEn ? '(Empty)' : '(خالی)') : d))
          .join(', ')}`
      );
    }
    if (ram.selectedOus.length > 0) {
      parts.push(`${isEn ? 'OUs' : 'OU'}: ${ram.selectedOus.length}`);
    }
    if (ram.excludedOus.length > 0) {
      parts.push(
        `${isEn ? 'Excluded OUs' : 'OUهای حذف‌شده'}: ${ram.excludedOus.join(', ')}`
      );
    }
    if (ram.accountStatus !== 'all') {
      parts.push(`${isEn ? 'Status' : 'وضعیت'}: ${ram.accountStatus}`);
    }
    if (ram.rules.length > 0) {
      const ruleTexts = ram.rules.map((r) => {
        const meta = catalogMap[r.attribute];
        const lbl = meta ? (isEn ? meta.labelEn : meta.labelFa) : r.attribute;
        return `${lbl} [${r.operator}${r.value ? `: ${r.value}` : ''}]`;
      });
      parts.push(
        `${isEn ? 'Rules' : 'شرط‌ها'} (${ram.filterLogic}): ${ruleTexts.join(
          ram.filterLogic === 'OR' ? ' OR ' : ' AND '
        )}`
      );
    }
    if (searchQuery.trim()) {
      parts.push(`${isEn ? 'Search' : 'جستجو'}: "${searchQuery.trim()}"`);
    }
    return parts.length > 0
      ? parts.join(' | ')
      : isEn
        ? 'No custom filter rules (All users)'
        : 'بدون شرط محدودکننده (تمام کاربران دامین)';
  }, [
    ram.selectedDepartments,
    ram.selectedOus,
    ram.excludedOus,
    ram.accountStatus,
    ram.rules,
    ram.filterLogic,
    searchQuery,
    catalogMap,
    isEn,
  ]);

  const exportTargetUsers = useMemo(() => {
    if (!ram.reportData) return [];
    return exportScope === 'full' ? ram.reportData.users : filteredUsers;
  }, [ram.reportData, exportScope, filteredUsers]);

  const handleExportHtml = () => {
    if (!ram.reportData) return;
    const presetObj = ram.savedPresets.find((p) => p.id === ram.activePresetId);
    const tplObj = BUILTIN_TEMPLATES.find((t) => t.id === ram.activePresetId);
    const reportTitle = presetObj
      ? presetObj.name
      : tplObj
        ? isEn
          ? tplObj.titleEn
          : tplObj.titleFa
        : isEn
          ? 'Active Directory Custom Report'
          : 'گزارش سفارشی اکتیو دایرکتوری';

    const html = buildAdCustomUserHtmlReport({
      data: ram.reportData,
      users: exportTargetUsers,
      columns: ram.selectedColumns,
      catalogMap,
      reportTitle,
      scope: exportScope,
      filterSummaryText,
      isEn,
      isLightMode,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_custom_report_${exportScope}_${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (!ram.reportData) return;
    const cols = ram.selectedColumns.length > 0 ? ram.selectedColumns : DEFAULT_AD_REPORT_COLUMNS;
    const headers = cols.map((colKey) => {
      const meta = catalogMap[colKey];
      return escapeCsvFormulaCell(meta ? (isEn ? meta.labelEn : `${meta.labelFa} (${colKey})`) : colKey);
    });
    const rows = exportTargetUsers.map((u) =>
      cols
        .map((colKey) => {
          const val = getAdReportUserFieldValueClient(u, colKey);
          return escapeCsvFormulaCell(val);
        })
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_custom_report_${exportScope}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    if (!ram.reportData) return;
    const cols = ram.selectedColumns.length > 0 ? ram.selectedColumns : DEFAULT_AD_REPORT_COLUMNS;
    const payload = {
      exportedAt: new Date().toISOString(),
      scope: exportScope,
      domain: ram.reportData.connectionInfo.domainName,
      domainController: ram.reportData.connectionInfo.domainController,
      filterSummary: filterSummaryText,
      selectedColumns: cols,
      totalRecords: exportTargetUsers.length,
      users: exportTargetUsers,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_custom_report_${exportScope}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openUserInspector = useCallback(
    (u: AdReportUserRecord) => {
      setInspectedUser(u);
      setIsInspectorOpen(true);
      setInspectorAttrSearch('');
      undockModal('ad-report-user-inspector');
    },
    [undockModal]
  );

  const minimizeUserInspector = useCallback(() => {
    if (!inspectedUser) return;
    setIsInspectorOpen(false);
    dockModal({
      id: 'ad-report-user-inspector',
      labelEn: `AD Attrs: ${inspectedUser.samAccountName}`,
      labelFa: `ویژگی‌های کاربر: ${inspectedUser.samAccountName}`,
      badge: 'AD Report',
      category: 'tools',
      ownerTab: 'helpdesk-ad-report',
      keepCurrentTab: false,
      onRestore: () => {
        setIsInspectorOpen(true);
      },
      onClose: () => {
        setIsInspectorOpen(false);
        setInspectedUser(null);
      },
    });
  }, [inspectedUser, dockModal]);

  const closeUserInspector = useCallback(() => {
    setIsInspectorOpen(false);
    setInspectedUser(null);
    undockModal('ad-report-user-inspector');
  }, [undockModal]);

  useEffect(() => {
    if (!isInspectorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeUserInspector();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isInspectorOpen, closeUserInspector]);

  const handleCopyValue = (key: string, val: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
      setCopiedAttrKey(key);
      setTimeout(() => setCopiedAttrKey((cur) => (cur === key ? null : cur)), 1800);
    }
  };

  // Surface styling tokens
  const pageBg = isLightMode ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-slate-100';
  const cardBg = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/90 border-slate-800 shadow-lg shadow-black/20';
  const subCardBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/75 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20';
  const textMuted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  if (!hasAccess) {
    return (
      <div
        dir={isEn ? 'ltr' : 'rtl'}
        className={`flex-1 flex items-center justify-center p-6 ${pageBg}`}
      >
        <div className={`max-w-md w-full rounded-2xl border p-6 text-center space-y-3 ${cardBg}`}>
          <ShieldAlert className="w-12 h-12 mx-auto text-rose-500" />
          <h2 className="text-lg font-bold">
            {isEn ? 'Access Denied' : 'عدم دسترسی به گزارش‌ساز اکتیو دایرکتوری'}
          </h2>
          <p className={`text-sm ${textMuted}`}>
            {isEn
              ? 'Your RBAC access policy does not permit viewing Active Directory Report.'
              : 'بر اساس سطح دسترسی (RBAC)، مجوز مشاهده بخش گزارش‌ساز اکتیو دایرکتوری برای حساب شما فعال نیست.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className={`flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4 ${pageBg}`}
    >
      {/* Page Header */}
      <div className={`rounded-2xl border p-4 sm:p-5 ${cardBg}`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                isLightMode
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
              }`}
            >
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                  {isEn ? 'Active Directory Report' : 'گزارش‌ساز سفارشی اکتیو دایرکتوری (Active Directory Report)'}
                </h1>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={isEn ? 'Custom Active Directory User & Attribute Reporter' : 'موتور گزارش‌ساز سفارشی کاربران اکتیو دایرکتوری'}
                  infoWhatEn="Queries live Active Directory user accounts over LDAPS/LDAP and lets you filter any combination of departments, OUs, flags, and 75+ standard or custom schema attributes."
                  infoWhatFa="مستقیماً از طریق LDAPS/LDAP به دامین کنترلر متصل شده و اجازه می‌دهد بر اساس دپارتمان، OU و هر ترکیب از بیش از ۷۵ ویژگی کاربر (یا اتریبیوت‌های سفارشی اسکیما) گزارش دقیق بسازید."
                  infoWhyEn="Quickly answer cross-cutting questions like which users in a department have Password Never Expires, missing IP extensions, missing emails, or custom HR attributes—then export rich HTML, CSV, or JSON."
                  infoWhyFa="برای پاسخ سریع به نیازهای مدیریتی و ممیزی مثل یافتن کاربران فاقد داخلی یا ایمیل در یک دپارتمان، اکانت‌های Password Never Expires و خروجی گرفتن با فرمت HTML، اکسل CSV و JSON ضروری است."
                  infoExampleEn="Filter: Department = Sales AND telephoneNumber is Empty -> Export Searchable HTML"
                  infoExampleFa="مثال: دپارتمان فروش و فیلد تلفن یا داخلی خالی باشد -> خروجی HTML قابل جستجو"
                />
              </div>
              <p className={`text-xs sm:text-sm ${textMuted}`}>
                {isEn
                  ? 'Build custom queries across departments & all AD user attributes (Password Never Expires, extensions, phones, emails, titles, UAC flags & custom schema fields) with HTML / CSV / JSON exports.'
                  : 'ساخت گزارش‌های سفارشی بر اساس دپارتمان و تمام ویژگی‌های کاربران اکتیو دایرکتوری (رمز بدون انقضا، شماره داخلی، تلفن، ایمیل، سمت، پرچم‌های امنیتی و فیلدهای دلخواه) با خروجی HTML، CSV و JSON.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void runAdReportScanFromRam()}
              disabled={ram.loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm disabled:opacity-60 transition cursor-pointer"
            >
              {ram.loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>
                {ram.loading
                  ? isEn
                    ? 'Querying AD...'
                    : 'در حال استخراج از AD...'
                  : ram.reportData
                    ? isEn
                      ? 'Refresh Live AD Data'
                      : 'به‌روزرسانی زنده از اکتیو دایرکتوری'
                    : isEn
                      ? 'Run Active Directory Scan'
                      : 'دریافت زنده اطلاعات اکتیو دایرکتوری'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                patchHelpdeskAdReportRamSnapshot({ showAdvancedConn: !ram.showAdvancedConn })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              <Server className="w-4 h-4 text-emerald-500" />
              <span>{isEn ? 'AD Source & Schema' : 'تنظیمات اتصال و اسکیما'}</span>
              {ram.showAdvancedConn ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {ram.reportData && (
              <button
                type="button"
                onClick={wipeHelpdeskAdReportRamSession}
                title={isEn ? 'Clear volatile scan results from RAM' : 'پاک‌سازی داده‌های اسکن از حافظه موقت'}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  isLightMode
                    ? 'bg-white hover:bg-rose-50 border-slate-200 text-slate-600 hover:text-rose-700'
                    : 'bg-slate-900 hover:bg-rose-950/40 border-slate-700 text-slate-300 hover:text-rose-300'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{isEn ? 'Clear RAM' : 'پاک کردن حافظه'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible AD Connection & Schema Options */}
        {ram.showAdvancedConn && (
          <div className={`mt-4 pt-4 border-t grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className={`text-xs font-medium ${textMuted}`}>
                  {isEn ? 'Domain Controller Override' : 'آدرس DC دلخواه (اختیاری)'}
                </label>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={isEn ? 'Domain Controller Target' : 'آدرس دامین کنترلر هدف'}
                  infoWhatEn="Optional hostname or IP to query instead of the default Domain Controller in Panel AD Settings."
                  infoWhatFa="آدرس IP یا نام میزبان دامین کنترلر جایگزین در صورتی که بخواهید به DC خاصی متصل شوید."
                  infoWhyEn="Useful when querying a regional DC or validating replication across multiple sites."
                  infoWhyFa="برای گزارش‌گیری مستقیم از یک DC خاص یا تست اطلاعات در شعب مختلف کاربرد دارد."
                  infoExampleEn="192.168.10.10 or dc01.corp.local"
                  infoExampleFa="192.168.10.10 یا dc01.corp.local"
                />
              </div>
              <input
                type="text"
                dir="ltr"
                value={ram.domainController}
                onChange={(e) => patchHelpdeskAdReportRamSnapshot({ domainController: e.target.value })}
                placeholder={
                  panelAdConfig?.server || (isEn ? 'Default from AD Settings' : 'پیش‌فرض تنظیمات AD پنل')
                }
                className={`w-full px-3 py-2 rounded-lg border text-xs font-mono ${inputCls}`}
              />
            </div>

            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className={`text-xs font-medium ${textMuted}`}>
                  {isEn ? 'LDAP Protocol & Scope' : 'پروتکل LDAP و فیلتر حساب‌ها'}
                </label>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={ram.ldapProtocol}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({
                      ldapProtocol: e.target.value as 'auto' | 'ldaps' | 'ldap',
                    })
                  }
                  className={`px-2.5 py-2 rounded-lg border text-xs ${inputCls}`}
                >
                  <option value="auto">{isEn ? 'Auto (LDAPS -> LDAP)' : 'خودکار (LDAPS سپس LDAP)'}</option>
                  <option value="ldaps">LDAPS (636)</option>
                  <option value="ldap">LDAP (389)</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ram.excludeSystemAccounts}
                    onChange={(e) =>
                      patchHelpdeskAdReportRamSnapshot({ excludeSystemAccounts: e.target.checked })
                    }
                    className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>{isEn ? 'Hide Service/System' : 'حذف سیستمی'}</span>
                </label>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className={`text-xs font-medium ${textMuted}`}>
                  {isEn ? 'Extra LDAP Attributes (Optional)' : 'اتریبیوت‌های LDAP اضافه (با کاما)'}
                </label>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={isEn ? 'Custom LDAP Schema Attributes' : 'استخراج اتریبیوت‌های دلخواه اسکیما'}
                  infoWhatEn="Specify any exact LDAP attribute names (or enable Full Schema Scan) to include custom or 3rd-party schema fields on every user."
                  infoWhatFa="نام دقیق هر اتریبیوت دلخواه LDAP (مثلاً extensionAttribute1 یا فیلدهای HR/Exchange) را وارد کنید یا اسکن کامل اسکیما را بزنید."
                  infoWhyEn="Organizations store custom metadata like national codes, cost centers, or ERP IDs in AD schema attributes."
                  infoWhyFa="بسیاری از سازمان‌ها اطلاعاتی مانند کد پرسنلی، کد ملی یا مرکز هزینه را در فیلدهای extensionAttribute ذخیره می‌کنند."
                  infoExampleEn="extensionAttribute1, extensionAttribute2, msRTCSIP-PrimaryUserAddress"
                  infoExampleFa="extensionAttribute1, extensionAttribute2, carLicense"
                />
              </div>
              <input
                type="text"
                dir="ltr"
                value={ram.extraAttributesText}
                onChange={(e) => patchHelpdeskAdReportRamSnapshot({ extraAttributesText: e.target.value })}
                placeholder="extensionAttribute1, extensionAttribute2..."
                className={`w-full px-3 py-2 rounded-lg border text-xs font-mono ${inputCls}`}
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={ram.includeAllSchemaAttributes}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({ includeAllSchemaAttributes: e.target.checked })
                  }
                  className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  {isEn
                    ? 'Extract ALL non-empty LDAP schema attributes (*)'
                    : 'استخراج تمام ویژگی‌های غیرخالی کاربر از اسکیما (*)'}
                </span>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={ram.useCustomAdminCreds}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({ useCustomAdminCreds: e.target.checked })
                  }
                  className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  {isEn ? 'Use temporary RAM Admin credentials' : 'احراز هویت موقت ادمین دامین (فقط در RAM)'}
                </span>
              </label>
              {ram.useCustomAdminCreds && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    type="text"
                    dir="ltr"
                    value={ram.adminUsername}
                    onChange={(e) => patchHelpdeskAdReportRamSnapshot({ adminUsername: e.target.value })}
                    placeholder={isEn ? 'DOMAIN\\Admin' : 'DOMAIN\\Admin'}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono ${inputCls}`}
                  />
                  <div className="relative">
                    <input
                      type={showAdminPassword ? 'text' : 'password'}
                      dir="ltr"
                      value={ram.adminPassword}
                      onChange={(e) => patchHelpdeskAdReportRamSnapshot({ adminPassword: e.target.value })}
                      placeholder={isEn ? 'Password (RAM only)' : 'رمز عبور'}
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((p) => !p)}
                      className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showAdminPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Active connection banner if data exists */}
        {ram.reportData && (
          <div
            className={`mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
              isLightMode ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 border border-emerald-500/25 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {ram.reportData.connectionInfo.domainName}
              </span>
              <span className="font-mono" dir="ltr">
                DC: {ram.reportData.connectionInfo.domainController} ({ram.reportData.connectionInfo.method.toUpperCase()}:{ram.reportData.connectionInfo.port})
              </span>
              <span>•</span>
              <span>
                {isEn ? 'Attributes Catalog:' : 'تعداد ویژگی‌های قابل گزارش:'}{' '}
                <strong className="tabular-nums">{catalogList.length}</strong>
              </span>
            </div>
            <div>
              {isEn ? 'Collected:' : 'آخرین دریافت:'} {formatDateDisplay(ram.reportData.collectedAt, isEn)}
            </div>
          </div>
        )}
      </div>

      {/* Error Display */}
      {ram.error && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/35 border-rose-500/40 text-rose-200'
          }`}
        >
          <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-sm">
            <div className="font-bold">
              {isEn ? 'Active Directory Query Failed' : 'خطا در استخراج گزارش از اکتیو دایرکتوری'}
            </div>
            <div>{isEn ? ram.error : ram.errorFa || ram.error}</div>
          </div>
        </div>
      )}

      {/* Quick Built-in Templates + Saved Custom Presets */}
      <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
            <h2 className="text-sm font-bold">
              {isEn ? 'Quick Audit Templates & Saved Custom Reports' : 'الگوهای آماده ممیزی و گزارش‌های ذخیره‌شده'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
              placeholder={isEn ? 'New report preset name...' : 'نام گزارش سفارشی جدید برای ذخیره...'}
              className={`px-3 py-1.5 rounded-lg border text-xs w-48 sm:w-56 ${inputCls}`}
            />
            <button
              type="button"
              onClick={() => void handleSavePreset()}
              disabled={!presetNameInput.trim() || ram.savingPreset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-50 transition cursor-pointer"
            >
              {ram.savingPreset ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BookmarkPlus className="w-3.5 h-3.5" />
              )}
              <span>{isEn ? 'Save Report' : 'ذخیره الگو'}</span>
            </button>
          </div>
        </div>

        {presetFeedback && (
          <div className="text-xs font-medium text-emerald-500">{presetFeedback}</div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
          {BUILTIN_TEMPLATES.map((tpl) => {
            const active = ram.activePresetId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleApplyTemplate(tpl)}
                className={`text-start rounded-xl border p-3 transition cursor-pointer ${
                  active
                    ? isLightMode
                      ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400'
                      : 'bg-emerald-500/15 border-emerald-500/60 ring-1 ring-emerald-500/40'
                    : isLightMode
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                      : 'bg-slate-950/60 hover:bg-slate-800/80 border-slate-800'
                }`}
              >
                <div className="text-xs font-bold truncate">
                  {isEn ? tpl.titleEn : tpl.titleFa}
                </div>
                <div className={`text-[11px] mt-0.5 line-clamp-2 ${textMuted}`}>
                  {isEn ? tpl.descEn : tpl.descFa}
                </div>
              </button>
            );
          })}
        </div>

        {ram.savedPresets.length > 0 && (
          <div className={`pt-2 border-t ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
            <div className={`text-[11px] font-semibold mb-2 ${textMuted}`}>
              {isEn ? 'Saved Custom Presets (PostgreSQL)' : 'گزارش‌های ذخیره‌شده شما (دیتابیس سرور)'}
            </div>
            <div className="flex flex-wrap gap-2">
              {ram.savedPresets.map((preset) => {
                const active = ram.activePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                      active
                        ? isLightMode
                          ? 'bg-cyan-50 border-cyan-400 text-cyan-800 font-semibold'
                          : 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200 font-semibold'
                        : isLightMode
                          ? 'bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleApplySavedPreset(preset)}
                      className="inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookmarkCheck className="w-3.5 h-3.5 text-cyan-500" />
                      <span>{preset.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeletePreset(preset.id)}
                      title={isEn ? 'Delete saved preset' : 'حذف الگوی ذخیره‌شده'}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Custom Query & Attribute Rule Builder */}
      <div className={`rounded-2xl border p-4 space-y-4 ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-cyan-500" />
            <h2 className="text-sm font-bold">
              {isEn ? 'Custom Department & Attribute Rule Builder' : 'طراح شروط سفارشی (دپارتمان + فیلدها و ویژگی‌های کاربر)'}
            </h2>
            <FieldInfoTooltip
              isLightMode={isLightMode}
              isEn={isEn}
              title={isEn ? 'Multi-Condition Attribute Query Engine' : 'موتور ترکیب شرط‌های دپارتمان و ویژگی‌های کاربر'}
              infoWhatEn="Filter users by one or more Departments, Organizational Units (OU), Account State, and unlimited Attribute Rules combined with AND (Match All) or OR (Match Any)."
              infoWhatFa="کاربران را همزمان بر اساس یک یا چند دپارتمان، مسیر OU، وضعیت اکانت و تعداد دلخواه شرط روی هر فیلد (دارد / ندارد / برابر / شامل / بزرگتر) فیلتر می‌کند."
              infoWhyEn="Lets administrators audit attribute completeness or security posture per department without writing PowerShell or LDAP filter syntax."
              infoWhyFa="بدون نیاز به نوشتن کد PowerShell یا کوئری LDAP می‌توانید در چند ثانیه خروجی دقیق از کمبودها یا وضعیت امنیتی هر دپارتمان بگیرید."
              infoExampleEn="Department = Finance, IT | Rule 1: ipPhone Missing | Rule 2: passwordNeverExpires Is True"
              infoExampleFa="مثال: دپارتمان مالی و IT | شرط ۱: شماره داخلی خالی باشد | شرط ۲: رمز بدون انقضا فعال باشد"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDeptPicker((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                ram.selectedDepartments.length > 0
                  ? isLightMode
                    ? 'bg-cyan-50 border-cyan-300 text-cyan-800'
                    : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                  : isLightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>
                {isEn ? 'Departments' : 'دپارتمان‌ها'}
                {ram.selectedDepartments.length > 0 ? ` (${ram.selectedDepartments.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowExcludeOuPicker((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                ram.excludedOus.length > 0
                  ? isLightMode
                    ? 'bg-rose-50 border-rose-300 text-rose-800'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                  : isLightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              <span>
                {isEn ? 'Exclude OUs' : 'حذف OUها'}
                {ram.excludedOus.length > 0 ? ` (${ram.excludedOus.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowColumnPicker((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                showColumnPicker
                  ? isLightMode
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : isLightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>
                {isEn ? 'Report Columns' : 'ستون‌های خروجی'} ({ram.selectedColumns.length})
              </span>
            </button>

            <button
              type="button"
              onClick={handleResetFilters}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              <span>{isEn ? 'Reset Filters' : 'بازنشانی فیلترها'}</span>
            </button>
          </div>
        </div>

        {/* Account State + OU + Logic Mode Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
              {isEn ? 'Account State' : 'وضعیت حساب کاربری'}
            </label>
            <select
              value={ram.accountStatus}
              onChange={(e) =>
                patchHelpdeskAdReportRamSnapshot({
                  accountStatus: e.target.value as 'all' | 'enabled' | 'disabled' | 'locked',
                  activePresetId: null,
                })
              }
              className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`}
            >
              <option value="all">{isEn ? 'All Accounts (Enabled + Disabled)' : 'همه حساب‌ها (فعال و غیرفعال)'}</option>
              <option value="enabled">{isEn ? 'Enabled Accounts Only' : 'فقط حساب‌های فعال'}</option>
              <option value="disabled">{isEn ? 'Disabled Accounts Only' : 'فقط حساب‌های غیرفعال'}</option>
              <option value="locked">{isEn ? 'Locked-Out Accounts Only' : 'فقط حساب‌های قفل‌شده (Locked)'}</option>
            </select>
          </div>

          <div>
            <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
              {isEn ? 'Organizational Unit (OU)' : 'مسیر واحد سازمانی (OU)'}
            </label>
            <select
              value={ram.selectedOus[0] || ''}
              onChange={(e) =>
                patchHelpdeskAdReportRamSnapshot({
                  selectedOus: e.target.value ? [e.target.value] : [],
                  activePresetId: null,
                })
              }
              className={`w-full px-3 py-2 rounded-lg border text-xs ${inputCls}`}
            >
              <option value="">{isEn ? 'All Organizational Units' : 'همه مسیرهای OU'}</option>
              {(ram.reportData?.ous || []).map((ou) => (
                <option key={ou} value={ou}>
                  {ou}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={`block text-[11px] font-medium mb-1 ${textMuted}`}>
              {isEn ? 'Multi-Rule Combination Logic' : 'منطق ترکیب شروط فیلدها'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => patchHelpdeskAdReportRamSnapshot({ filterLogic: 'AND' })}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                  ram.filterLogic === 'AND'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                      : 'bg-slate-950 border-slate-700 text-slate-300'
                }`}
              >
                {isEn ? 'AND (Match All)' : 'AND (همه شروط برقرار)'}
              </button>
              <button
                type="button"
                onClick={() => patchHelpdeskAdReportRamSnapshot({ filterLogic: 'OR' })}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                  ram.filterLogic === 'OR'
                    ? 'bg-cyan-600 border-cyan-600 text-white'
                    : isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                      : 'bg-slate-950 border-slate-700 text-slate-300'
                }`}
              >
                {isEn ? 'OR (Match Any)' : 'OR (حداقل یک شرط)'}
              </button>
            </div>
          </div>
        </div>

        {/* Multi-Select Department Panel */}
        {showDeptPicker && (
          <div className={`rounded-xl border p-3 space-y-2 ${subCardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-cyan-500" />
                <span className="text-xs font-bold">
                  {isEn ? 'Select Departments to Filter' : 'انتخاب یک یا چند دپارتمان'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={deptFilterSearch}
                  onChange={(e) => setDeptFilterSearch(e.target.value)}
                  placeholder={isEn ? 'Filter departments...' : 'جستجوی دپارتمان...'}
                  className={`px-2.5 py-1 rounded-lg border text-xs ${inputCls}`}
                />
                {ram.selectedDepartments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => patchHelpdeskAdReportRamSnapshot({ selectedDepartments: [] })}
                    className="text-xs text-rose-500 hover:underline cursor-pointer"
                  >
                    {isEn ? 'Clear All' : 'حذف همه'}
                  </button>
                )}
              </div>
            </div>
            {!ram.reportData ? (
              <div className={`text-xs ${textMuted}`}>
                {isEn
                  ? 'Run an Active Directory scan first to load real department names.'
                  : 'ابتدا اسکن زنده اکتیو دایرکتوری را اجرا کنید تا لیست واقعی دپارتمان‌ها بارگذاری شود.'}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pt-1">
                <button
                  type="button"
                  onClick={() => handleToggleDepartment('__empty__')}
                  className={`px-2.5 py-1 rounded-lg border text-xs transition cursor-pointer ${
                    ram.selectedDepartments.includes('__empty__')
                      ? 'bg-amber-600 border-amber-600 text-white font-semibold'
                      : isLightMode
                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? '(No Department)' : '(بدون دپارتمان)'}
                </button>
                {ram.reportData.departments
                  .filter((d) =>
                    !deptFilterSearch.trim()
                      ? true
                      : d.toLowerCase().includes(deptFilterSearch.trim().toLowerCase())
                  )
                  .map((dept) => {
                    const selected = ram.selectedDepartments.includes(dept);
                    return (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => handleToggleDepartment(dept)}
                        className={`px-2.5 py-1 rounded-lg border text-xs transition cursor-pointer ${
                          selected
                            ? 'bg-cyan-600 border-cyan-600 text-white font-semibold'
                            : isLightMode
                              ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {dept}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* Multi-Select Exclude OUs Panel */}
        {showExcludeOuPicker && (
          <div className={`rounded-xl border p-3 space-y-2.5 ${subCardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-rose-500" />
                <span className="text-xs font-bold">
                  {isEn
                    ? 'Select Organizational Units (OUs) to Exclude'
                    : 'انتخاب واحدهای سازمانی (OU) جهت حذف و عدم نمایش در گزارش'}
                </span>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={isEn ? 'Exclude Specific OUs' : 'حذف OUهای انتخابی از گزارش'}
                  infoWhatEn="Check one or more Active Directory OUs whose users should be omitted from both the live results table and all exported reports."
                  infoWhatFa="با تیک زدن یک یا چند OU، تمام کاربران مستقر در آن مسیرها از جدول و خروجی‌های گزارش حذف می‌شوند."
                  infoWhyEn="Useful for ignoring Service Accounts, Disabled Users, Test Labs, or Contractors OUs when auditing regular staff."
                  infoWhyFa="برای نادیده‌گرفتن OUهای حساب‌های سیستمی، کاربران غیرفعال قدیمی، تست یا مهمان هنگام تهیه گزارش پرسنل بسیار ضروری است."
                  infoExampleEn="Exclude: Service Accounts, Disabled Users -> Report only active personnel OUs"
                  infoExampleFa="مثال: حذف OUهای Disabled Users و Service Accounts از گزارش پرسنل"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={excludeOuSearch}
                  onChange={(e) => setExcludeOuSearch(e.target.value)}
                  placeholder={isEn ? 'Search OUs...' : 'جستجوی OU...'}
                  className={`px-2.5 py-1 rounded-lg border text-xs ${inputCls}`}
                />
                {ram.excludedOus.length > 0 && (
                  <button
                    type="button"
                    onClick={() => patchHelpdeskAdReportRamSnapshot({ excludedOus: [] })}
                    className="text-xs text-rose-500 hover:underline cursor-pointer"
                  >
                    {isEn ? 'Clear All' : 'حذف همه'}
                  </button>
                )}
              </div>
            </div>

            {!ram.reportData ? (
              <div className={`text-xs ${textMuted}`}>
                {isEn
                  ? 'Run an Active Directory scan first to load Organizational Units (OUs).'
                  : 'ابتدا اسکن زنده اکتیو دایرکتوری را اجرا کنید تا لیست مسیرهای OU بارگذاری شود.'}
              </div>
            ) : selectableOus.length === 0 ? (
              <div className={`text-xs ${textMuted}`}>
                {isEn ? 'No Organizational Units found.' : 'هیچ مسیر OU در اسکن یافت نشد.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pt-1">
                {selectableOus
                  .filter((ou) =>
                    !excludeOuSearch.trim()
                      ? true
                      : ou.toLowerCase().includes(excludeOuSearch.trim().toLowerCase())
                  )
                  .map((ou) => {
                    const isExcluded = ram.excludedOus.includes(ou);
                    const count = ouUserCounts.get(ou) || 0;
                    const displayOu =
                      ou === '-' ? (isEn ? 'Users Container (No OU)' : 'کانتینر Users (بدون OU)') : ou;
                    return (
                      <label
                        key={ou}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                          isExcluded
                            ? isLightMode
                              ? 'bg-rose-50 border-rose-300 text-rose-900 font-medium'
                              : 'bg-rose-500/15 border-rose-500/45 text-rose-200 font-medium'
                            : isLightMode
                              ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={isExcluded}
                            onChange={() => handleToggleExcludeOu(ou)}
                            className="rounded border-slate-400 text-rose-600 focus:ring-rose-500 shrink-0"
                          />
                          <span className="truncate" dir="ltr" title={displayOu}>
                            {displayOu}
                          </span>
                        </span>
                        <span className={`font-mono text-[11px] tabular-nums shrink-0 ${textMuted}`}>
                          {count}
                        </span>
                      </label>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* Dynamic Attribute Filter Rules List */}
        <div className={`rounded-xl border p-3 space-y-2.5 ${subCardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold">
              {isEn ? 'Attribute Conditions (Has / Missing / Value)' : 'شرط‌های فیلدها و ویژگی‌های کاربر'} ({ram.rules.length})
            </span>
            <button
              type="button"
              onClick={handleAddRule}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? 'Add Attribute Condition' : 'افزودن شرط جدید'}</span>
            </button>
          </div>

          {ram.rules.length === 0 ? (
            <div className={`text-xs py-2 ${textMuted}`}>
              {isEn
                ? 'No attribute conditions configured. Click "Add Attribute Condition" to check if users have or lack any AD field (e.g. Password Never Expires, Phone, Extension, Mail, Title, or custom fields).'
                : 'هنوز شرطی تعریف نشده است. روی «افزودن شرط جدید» بزنید تا بررسی کنید چه کاربرانی ویژگی‌های خاصی مثل رمز بدون انقضا، شماره تلفن، داخلی، ایمیل یا فیلدهای دلخواه را دارند یا ندارند.'}
            </div>
          ) : (
            <div className="space-y-2">
              {ram.rules.map((rule, idx) => {
                const opMeta = OPERATORS_META.find((o) => o.value === rule.operator);
                const selectedAttrExists = catalogList.some((c) => c.key === rule.attribute);
                return (
                  <div
                    key={rule.id}
                    className={`flex flex-col md:flex-row items-stretch md:items-center gap-2 p-2 rounded-lg border ${
                      isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <span className={`text-[11px] font-mono px-2 py-1 rounded text-center shrink-0 ${isLightMode ? 'bg-slate-100 text-slate-600' : 'bg-slate-800 text-slate-400'}`}>
                      {idx === 0 ? (isEn ? 'WHERE' : 'شرط ۱') : ram.filterLogic}
                    </span>

                    <select
                      value={rule.attribute}
                      onChange={(e) => handleUpdateRule(rule.id, { attribute: e.target.value })}
                      className={`flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}
                    >
                      {!selectedAttrExists && rule.attribute && (
                        <option value={rule.attribute}>{rule.attribute}</option>
                      )}
                      {CATEGORY_ORDER.map((cat) => {
                        const items = catalogList.filter((c) => c.category === cat);
                        if (items.length === 0) return null;
                        return (
                          <optgroup
                            key={cat}
                            label={isEn ? CATEGORY_LABELS[cat].en : CATEGORY_LABELS[cat].fa}
                          >
                            {items.map((attr) => (
                              <option key={attr.key} value={attr.key}>
                                {isEn
                                  ? `${attr.labelEn} (${attr.ldapName || attr.key})`
                                  : `${attr.labelFa} — ${attr.ldapName || attr.key}`}
                              </option>
                            ))}
                          </optgroup>
                        );
                      })}
                    </select>

                    <select
                      value={rule.operator}
                      onChange={(e) =>
                        handleUpdateRule(rule.id, {
                          operator: e.target.value as AdReportRuleOperator,
                        })
                      }
                      className={`md:w-56 px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}
                    >
                      {OPERATORS_META.map((op) => (
                        <option key={op.value} value={op.value}>
                          {isEn ? op.en : op.fa}
                        </option>
                      ))}
                    </select>

                    {opMeta?.needsValue ? (
                      <input
                        type="text"
                        value={rule.value || ''}
                        onChange={(e) => handleUpdateRule(rule.id, { value: e.target.value })}
                        placeholder={isEn ? 'Comparison value...' : 'مقدار مقایسه...'}
                        className={`md:w-52 px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}
                      />
                    ) : (
                      <div
                        className={`md:w-52 px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-400'
                            : 'bg-slate-950/50 border-slate-800 text-slate-500'
                        }`}
                      >
                        {isEn ? 'No comparison value needed' : 'نیاز به وارد کردن مقدار ندارد'}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemoveRule(rule.id)}
                      title={isEn ? 'Remove condition' : 'حذف این شرط'}
                      className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Dynamic Report Column Manager */}
        {showColumnPicker && (
          <div className={`rounded-xl border p-3 space-y-3 ${subCardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Columns3 className="w-4 h-4 text-emerald-500" />
                <span className="text-xs font-bold">
                  {isEn
                    ? 'Select Columns for Table & HTML/CSV Exports'
                    : 'انتخاب ستون‌های جدول و فایل‌های خروجی (HTML / CSV)'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleApplyColumnPack('default')}
                  className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${isLightMode ? 'bg-white border-slate-200 hover:bg-slate-100' : 'bg-slate-900 border-slate-700 hover:bg-slate-800'}`}
                >
                  {isEn ? 'Default Pack' : 'پیش‌فرض'}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyColumnPack('contact')}
                  className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${isLightMode ? 'bg-white border-slate-200 hover:bg-slate-100' : 'bg-slate-900 border-slate-700 hover:bg-slate-800'}`}
                >
                  {isEn ? 'Phone & Email Pack' : 'تلفن، داخلی و ایمیل'}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyColumnPack('security')}
                  className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${isLightMode ? 'bg-white border-slate-200 hover:bg-slate-100' : 'bg-slate-900 border-slate-700 hover:bg-slate-800'}`}
                >
                  {isEn ? 'Security & Password Pack' : 'امنیت و رمز عبور'}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyColumnPack('hr')}
                  className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${isLightMode ? 'bg-white border-slate-200 hover:bg-slate-100' : 'bg-slate-900 border-slate-700 hover:bg-slate-800'}`}
                >
                  {isEn ? 'HR & Org Pack' : 'سازمانی و پرسنلی'}
                </button>
                {ram.reportData && (
                  <button
                    type="button"
                    onClick={() => handleApplyColumnPack('all_non_empty')}
                    className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${isLightMode ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'}`}
                  >
                    {isEn ? 'Auto All Non-Empty' : 'انتخاب خودکار تمام فیلدهای پر'}
                  </button>
                )}
              </div>
            </div>

            <input
              type="search"
              value={columnSearch}
              onChange={(e) => setColumnSearch(e.target.value)}
              placeholder={isEn ? 'Search all AD user attributes (telephoneNumber, ipPhone, extensionAttribute, lastLogon...)' : 'جستجو در بین تمام ویژگی‌ها (تلفن، داخلی، ایمیل، extensionAttribute...)'}
              className={`w-full px-3 py-1.5 rounded-lg border text-xs ${inputCls}`}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 max-h-72 overflow-y-auto pr-1">
              {CATEGORY_ORDER.map((cat) => {
                const q = columnSearch.trim().toLowerCase();
                const attrs = catalogList.filter(
                  (a) =>
                    a.category === cat &&
                    (!q ||
                      a.key.toLowerCase().includes(q) ||
                      (a.ldapName || '').toLowerCase().includes(q) ||
                      a.labelEn.toLowerCase().includes(q) ||
                      a.labelFa.toLowerCase().includes(q))
                );
                if (attrs.length === 0) return null;
                return (
                  <div
                    key={cat}
                    className={`rounded-lg border p-2.5 space-y-1.5 ${
                      isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-emerald-500">
                      {isEn ? CATEGORY_LABELS[cat].en : CATEGORY_LABELS[cat].fa}
                    </div>
                    <div className="space-y-1">
                      {attrs.map((attr) => {
                        const checked = ram.selectedColumns.includes(attr.key);
                        return (
                          <label
                            key={attr.key}
                            className="flex items-start gap-2 text-xs cursor-pointer hover:opacity-90"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleColumn(attr.key)}
                              className="mt-0.5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="leading-tight">
                              <span className="font-medium">
                                {isEn ? attr.labelEn : attr.labelFa}
                              </span>
                              <span
                                dir="ltr"
                                className={`block text-[10px] font-mono ${textMuted}`}
                              >
                                {attr.ldapName || attr.key}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Empty State Before First Scan */}
      {!ram.reportData ? (
        <div className={`rounded-2xl border p-10 text-center space-y-3 ${cardBg}`}>
          <FolderTree className="w-12 h-12 mx-auto text-emerald-500 opacity-85" />
          <h3 className="text-base font-bold">
            {isEn
              ? 'Ready to Query Live Active Directory Users & Attributes'
              : 'آماده استخراج گزارش زنده کاربران و ویژگی‌های اکتیو دایرکتوری'}
          </h3>
          <p className={`text-xs sm:text-sm max-w-2xl mx-auto ${textMuted}`}>
            {isEn
              ? 'Click "Run Active Directory Scan" above to fetch authentic, live directory records over LDAPS/LDAP, inspect every user attribute, apply department & multi-field rules, and export styled HTML/CSV/JSON reports.'
              : 'برای دریافت اطلاعات واقعی کاربران، دپارتمان‌ها، داخلی‌ها، شماره‌های تلفن، ایمیل‌ها، سمت‌ها و پرچم‌های رمز عبور از Active Directory دکمه «دریافت زنده اطلاعات اکتیو دایرکتوری» را بزنید.'}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => void runAdReportScanFromRam()}
              disabled={ram.loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
            >
              {ram.loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>
                {ram.loading
                  ? isEn
                    ? 'Connecting to Active Directory...'
                    : 'در حال اتصال و دریافت کاربران...'
                  : isEn
                    ? 'Run Active Directory Scan'
                    : 'شروع اسکن زنده اکتیو دایرکتوری'}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Live KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Matched Users' : 'کاربران مطابق فیلتر'}</span>
                <UserCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums">{liveKpis.matched}</div>
              <div className={`text-[11px] mt-0.5 ${textMuted}`}>
                {isEn ? `of ${liveKpis.totalScanned} scanned` : `از کل ${liveKpis.totalScanned} کاربر`}
              </div>
            </div>

            <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Enabled / Disabled' : 'فعال / غیرفعال'}</span>
                <CheckCircle2 className="w-4 h-4 text-cyan-500" />
              </div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums">{liveKpis.enabled}</div>
              <div className={`text-[11px] mt-0.5 ${textMuted}`}>
                {liveKpis.matched - liveKpis.enabled} {isEn ? 'disabled' : 'غیرفعال'}
              </div>
            </div>

            <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Departments' : 'دپارتمان‌ها'}</span>
                <Building2 className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums">{liveKpis.depts}</div>
              <div className={`text-[11px] mt-0.5 ${textMuted}`}>
                {isEn ? 'Active departments in view' : 'دپارتمان در نتیجه'}
              </div>
            </div>

            <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Password Never Expires' : 'رمز بدون انقضا'}</span>
                <KeyRound className="w-4 h-4 text-amber-500" />
              </div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums text-amber-500">{liveKpis.pne}</div>
              <div className={`text-[11px] mt-0.5 ${textMuted}`}>
                {isEn ? 'DONT_EXPIRE_PASSWORD' : 'پرچم عدم انقضای رمز'}
              </div>
            </div>

            <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Missing Phone & Ext' : 'فاقد تلفن و داخلی'}</span>
                <Phone className="w-4 h-4 text-violet-500" />
              </div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums">{liveKpis.missingPhone}</div>
              <div className={`text-[11px] mt-0.5 ${textMuted}`}>
                {isEn ? 'No telephoneNumber / ipPhone' : 'بدون تلفن و داخلی IP'}
              </div>
            </div>

            <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
              <div className={`text-[11px] font-medium flex items-center justify-between ${textMuted}`}>
                <span>{isEn ? 'Missing Email' : 'فاقد ایمیل'}</span>
                <Mail className="w-4 h-4 text-rose-500" />
              </div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums text-rose-500">{liveKpis.missingMail}</div>
              <div className={`text-[11px] mt-0.5 ${textMuted}`}>
                {isEn ? 'Empty mail attribute' : 'فیلد mail خالی'}
              </div>
            </div>
          </div>

          {/* Search + Tabs + Export Toolbar */}
          <div className={`rounded-2xl border p-3.5 space-y-3 ${cardBg}`}>
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('users')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    activeSubTab === 'users'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Users Report Grid' : 'جدول کاربران و ویژگی‌ها'}</span>
                  <span className="font-mono tabular-nums opacity-85">({filteredUsers.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('departments')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    activeSubTab === 'departments'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Department Breakdown' : 'خلاصه تفکیک دپارتمان‌ها'}</span>
                  <span className="font-mono tabular-nums opacity-85">({deptBreakdownRows.length})</span>
                </button>
              </div>

              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsExportMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>{isEn ? 'Export' : 'خروجی'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isExportMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isExportMenuOpen && (
                  <div
                    className={`absolute end-0 mt-2 w-72 rounded-xl border shadow-2xl z-40 p-2 space-y-1.5 ${
                      isLightMode
                        ? 'bg-white border-slate-200 text-slate-900'
                        : 'bg-slate-900 border-slate-700 text-slate-100'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg border space-y-1.5 ${
                        isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className={`text-[11px] font-semibold ${textMuted}`}>
                        {isEn ? 'Export Scope' : 'محدوده خروجی'}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => setExportScope('filtered')}
                          className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer tabular-nums ${
                            exportScope === 'filtered'
                              ? 'bg-emerald-600 text-white'
                              : isLightMode
                                ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {isEn ? `Filtered (${filteredUsers.length})` : `فیلترشده (${filteredUsers.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportScope('full')}
                          className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer tabular-nums ${
                            exportScope === 'full'
                              ? 'bg-cyan-600 text-white'
                              : isLightMode
                                ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {isEn
                            ? `All (${ram.reportData.users.length})`
                            : `کلی (${ram.reportData.users.length})`}
                        </button>
                      </div>
                    </div>

                    <div className={`text-[11px] font-semibold px-2 pt-1 ${textMuted}`}>
                      {isEn ? 'Select Export Format' : 'انتخاب نوع خروجی'}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        handleExportHtml();
                        setIsExportMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer ${
                        isLightMode ? 'hover:bg-emerald-50' : 'hover:bg-emerald-500/15'
                      }`}
                    >
                      <FileCode2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">
                          {isEn ? 'HTML Report' : 'خروجی HTML'}
                        </div>
                        <div className={`text-[11px] truncate ${textMuted}`}>
                          {isEn ? 'Interactive searchable web report (.html)' : 'فایل گزارش تعاملی قابل جستجو (.html)'}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleExportCsv();
                        setIsExportMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer ${
                        isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                      }`}
                    >
                      <Download className="w-4 h-4 text-cyan-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">
                          {isEn ? 'CSV Spreadsheet' : 'خروجی CSV (اکسل)'}
                        </div>
                        <div className={`text-[11px] truncate ${textMuted}`}>
                          {isEn ? 'UTF-8 Excel-compatible table (.csv)' : 'جدول اکسل با پشتیبانی حروف فارسی (.csv)'}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleExportJson();
                        setIsExportMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer ${
                        isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                      }`}
                    >
                      <FileJson className="w-4 h-4 text-indigo-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">
                          {isEn ? 'JSON Data' : 'خروجی JSON'}
                        </div>
                        <div className={`text-[11px] truncate ${textMuted}`}>
                          {isEn ? 'Full structured data & attributes (.json)' : 'داده کامل ساختاریافته و اتریبیوت‌ها (.json)'}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        setTimeout(() => window.print(), 60);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition cursor-pointer ${
                        isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                      }`}
                    >
                      <Printer className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">
                          {isEn ? 'Print / PDF' : 'چاپ / ذخیره PDF'}
                        </div>
                        <div className={`text-[11px] truncate ${textMuted}`}>
                          {isEn ? 'Print report view or save as PDF' : 'چاپ گزارش یا ذخیره خروجی PDF'}
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {activeSubTab === 'users' && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search any extracted attribute: name, username, department, phone, extension, email, title, OU...'
                      : 'جستجو در تمام ویژگی‌های استخراج‌شده: نام، نام کاربری، دپارتمان، شماره تلفن، داخلی، ایمیل، سمت، OU...'
                  }
                  className={`w-full ps-9 pe-3 py-2 rounded-xl border text-xs sm:text-sm ${inputCls}`}
                />
              </div>
            )}
          </div>

          {/* Main Tab Content */}
          {activeSubTab === 'users' ? (
            <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead
                    className={
                      isLightMode
                        ? 'bg-slate-100 text-slate-700 border-b border-slate-200'
                        : 'bg-slate-950 text-slate-300 border-b border-slate-800'
                    }
                  >
                    <tr>
                      <th className="px-3 py-2.5 text-start font-semibold w-10">#</th>
                      {ram.selectedColumns.map((colKey) => {
                        const meta = catalogMap[colKey];
                        return (
                          <th key={colKey} className="px-3 py-2.5 text-start font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleSort(colKey)}
                              className="inline-flex items-center gap-1 hover:text-emerald-500 transition cursor-pointer"
                            >
                              <span>{meta ? (isEn ? meta.labelEn : meta.labelFa) : colKey}</span>
                              <ArrowUpDown className="w-3 h-3 opacity-60" />
                            </button>
                          </th>
                        );
                      })}
                      <th className="px-3 py-2.5 text-end font-semibold whitespace-nowrap">
                        {isEn ? 'All Attrs' : 'تمام فیلدها'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isLightMode ? 'divide-slate-200' : 'divide-slate-800/80'}`}>
                    {pageRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={ram.selectedColumns.length + 2}
                          className={`px-4 py-10 text-center text-sm ${textMuted}`}
                        >
                          {isEn
                            ? 'No users matched your active department or attribute conditions.'
                            : 'هیچ کاربری مطابق با دپارتمان یا شروط انتخابی یافت نشد.'}
                        </td>
                      </tr>
                    ) : (
                      pageRows.map((u, i) => (
                        <tr
                          key={u.dn || u.samAccountName}
                          onClick={() => openUserInspector(u)}
                          className={`transition cursor-pointer ${
                            isLightMode ? 'hover:bg-emerald-50/50' : 'hover:bg-slate-800/50'
                          }`}
                        >
                          <td className={`px-3 py-2.5 font-mono tabular-nums ${textMuted}`}>
                            {(safePage - 1) * PAGE_SIZE + i + 1}
                          </td>
                          {ram.selectedColumns.map((colKey) => {
                            const meta = catalogMap[colKey];
                            const val = getAdReportUserFieldValueClient(u, colKey);
                            return (
                              <td key={colKey} className="px-3 py-2.5 max-w-[240px]">
                                {renderCellDisplay(val, meta, isEn, isLightMode)}
                              </td>
                            );
                          })}
                          <td className="px-3 py-2.5 text-end whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium ${
                                isLightMode
                                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                                  : 'bg-slate-800 border-slate-700 text-slate-300'
                              }`}
                            >
                              <Layers className="w-3 h-3 text-emerald-500" />
                              <span className="tabular-nums">
                                {Object.keys(u.attributes || {}).length}
                              </span>
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div
                className={`px-4 py-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isLightMode ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className={textMuted}>
                  {isEn
                    ? `Showing ${filteredUsers.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                        safePage * PAGE_SIZE,
                        filteredUsers.length
                      )} of ${filteredUsers.length} matched users · Click any row to inspect all extracted AD attributes`
                    : `نمایش ${filteredUsers.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1} تا ${Math.min(
                        safePage * PAGE_SIZE,
                        filteredUsers.length
                      )} از ${filteredUsers.length} کاربر · برای مشاهده تمام ویژگی‌های استخراج‌شده روی هر ردیف کلیک کنید`}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${
                      isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700'
                    }`}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 font-mono tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${
                      isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700'
                    }`}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Department Summary Breakdown Tab */
            <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead
                    className={
                      isLightMode
                        ? 'bg-slate-100 text-slate-700 border-b border-slate-200'
                        : 'bg-slate-950 text-slate-300 border-b border-slate-800'
                    }
                  >
                    <tr>
                      <th className="px-4 py-2.5 text-start font-semibold">{isEn ? 'Department' : 'دپارتمان'}</th>
                      <th className="px-4 py-2.5 text-start font-semibold">{isEn ? 'Total Users' : 'کل کاربران'}</th>
                      <th className="px-4 py-2.5 text-start font-semibold">{isEn ? 'Enabled' : 'فعال'}</th>
                      <th className="px-4 py-2.5 text-start font-semibold">{isEn ? 'Disabled' : 'غیرفعال'}</th>
                      <th className="px-4 py-2.5 text-start font-semibold">{isEn ? 'Never Expires' : 'رمز بدون انقضا'}</th>
                      <th className="px-4 py-2.5 text-start font-semibold">{isEn ? 'Missing Phone/Ext' : 'فاقد تلفن/داخلی'}</th>
                      <th className="px-4 py-2.5 text-start font-semibold">{isEn ? 'Missing Email' : 'فاقد ایمیل'}</th>
                      <th className="px-4 py-2.5 text-start font-semibold">{isEn ? 'Missing Title' : 'فاقد سمت'}</th>
                      <th className="px-4 py-2.5 text-end font-semibold">{isEn ? 'Action' : 'عملیات'}</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isLightMode ? 'divide-slate-200' : 'divide-slate-800/80'}`}>
                    {deptBreakdownRows.map((row) => (
                      <tr
                        key={row.rawKey}
                        className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'}
                      >
                        <td className="px-4 py-2.5 font-semibold">{row.department}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums">{row.total}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-emerald-500 font-semibold">
                          {row.enabled}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-rose-500">
                          {row.disabled}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-amber-500 font-semibold">
                          {row.pne}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums">{row.missingPhone}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums">{row.missingMail}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums">{row.missingTitle}</td>
                        <td className="px-4 py-2.5 text-end">
                          <button
                            type="button"
                            onClick={() => {
                              patchHelpdeskAdReportRamSnapshot({
                                selectedDepartments: [row.rawKey],
                              });
                              setActiveSubTab('users');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-medium cursor-pointer"
                          >
                            {isEn ? 'Inspect Dept Users' : 'مشاهده کاربران دپارتمان'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Full AD User Attributes Inspector Modal (Portal, Footer Clearance bottom-8, 3 Header Buttons) */}
      {isInspectorOpen &&
        inspectedUser &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={isEn ? 'ltr' : 'rtl'}
            className="fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fadeIn"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeUserInspector();
            }}
          >
            <div
              className={`flex flex-col overflow-hidden border shadow-2xl transition-all duration-200 ${
                isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
              } ${
                isInspectorMaximized
                  ? 'w-full h-full rounded-lg'
                  : 'w-full max-w-5xl max-h-full rounded-2xl'
              }`}
            >
              {/* Modal Header with Mandatory 3 Controls */}
              <div
                className={`flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      isLightMode
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    }`}
                  >
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-bold truncate">
                        {isEn ? 'All Extracted AD Attributes:' : 'تمام ویژگی‌های استخراج‌شده کاربر:'}{' '}
                        <span className="font-mono text-emerald-500" dir="ltr">
                          {inspectedUser.samAccountName}
                        </span>
                      </h3>
                      <FieldInfoTooltip
                        isLightMode={isLightMode}
                        isEn={isEn}
                        title={isEn ? 'Complete User Schema & Computed Inspector' : 'بازرس کامل تمام فیلدها و ویژگی‌های کاربر'}
                        infoWhatEn="Displays every extracted standard, computed security, Contact/Phone/Extension, Exchange, and raw LDAP schema attribute for the selected account."
                        infoWhatFa="تمامی فیلدهای استاندارد، شاخص‌های امنیتی محاسبه‌شده، شماره تلفن‌ها، داخلی‌ها، ایمیل، اطلاعات اکسچنج و ویژگی‌های خام اسکیما را برای این کاربر نمایش می‌دهد."
                        infoWhyEn="Useful when verifying non-standard attributes or copying exact LDAP values without switching to ADUC."
                        infoWhyFa="برای بررسی کامل فیلدهای غیرمعمول، کپی سریع مقادیر یا عیب‌یابی ویژگی‌های کاربر بدون نیاز به باز کردن کنسول ADUC بسیار کاربردی است."
                        infoExampleEn="Search 'extension' or 'phone' -> inspect ipPhone, telephoneNumber, extensionAttribute1"
                        infoExampleFa="جستجوی کلمه phone یا extension -> مشاهده دقیق ipPhone و extensionAttribute1"
                      />
                    </div>
                    <p className={`text-xs truncate ${textMuted}`}>
                      {inspectedUser.displayName}
                      {inspectedUser.department ? ` · ${inspectedUser.department}` : ''}
                      {inspectedUser.title ? ` · ${inspectedUser.title}` : ''}
                    </p>
                  </div>
                </div>

                <ModalHeaderControls
                  onMaximizeToggle={() => setIsInspectorMaximized((p) => !p)}
                  isMaximized={isInspectorMaximized}
                  onMinimize={minimizeUserInspector}
                  onClose={closeUserInspector}
                  isLightMode={isLightMode}
                  isEn={isEn}
                />
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className={`rounded-xl border p-3 ${subCardBg}`}>
                    <div className={`text-[11px] ${textMuted}`}>{isEn ? 'Account Status' : 'وضعیت حساب'}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-sm font-bold">
                      {inspectedUser.accountEnabled ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span className="text-emerald-500">{isEn ? 'Enabled' : 'فعال'}</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-rose-500" />
                          <span className="text-rose-500">{isEn ? 'Disabled' : 'غیرفعال'}</span>
                        </>
                      )}
                      {inspectedUser.accountLocked && (
                        <Lock className="w-3.5 h-3.5 text-amber-500 ms-1" />
                      )}
                    </div>
                  </div>
                  <div className={`rounded-xl border p-3 ${subCardBg}`}>
                    <div className={`text-[11px] ${textMuted}`}>{isEn ? 'Password Never Expires' : 'رمز بدون انقضا'}</div>
                    <div className={`mt-1 text-sm font-bold ${inspectedUser.passwordNeverExpires ? 'text-amber-500' : 'text-emerald-500'}`}>
                      {inspectedUser.passwordNeverExpires
                        ? isEn
                          ? 'YES (Never Expires)'
                          : 'بله (بدون انقضا)'
                        : isEn
                          ? 'No (Policy Applied)'
                          : 'خیر (طبق پالیسی)'}
                    </div>
                  </div>
                  <div className={`rounded-xl border p-3 ${subCardBg}`}>
                    <div className={`text-[11px] ${textMuted}`}>{isEn ? 'Phone / IP Extension' : 'تلفن / داخلی IP'}</div>
                    <div className="mt-1 text-xs font-mono" dir="ltr">
                      {inspectedUser.telephoneNumber || '—'} / {inspectedUser.ipPhone || '—'}
                    </div>
                  </div>
                  <div className={`rounded-xl border p-3 ${subCardBg}`}>
                    <div className={`text-[11px] ${textMuted}`}>{isEn ? 'Discovered Raw Attrs' : 'فیلدهای خام استخراج‌شده'}</div>
                    <div className="mt-1 text-sm font-bold tabular-nums">
                      {Object.keys(inspectedUser.attributes || {}).length}
                    </div>
                  </div>
                </div>

                {/* Controls inside inspector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                    <input
                      type="search"
                      value={inspectorAttrSearch}
                      onChange={(e) => setInspectorAttrSearch(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Search any user attribute name or value...'
                          : 'جستجوی نام یا مقدار هر فیلد کاربر...'
                      }
                      className={`w-full ps-9 pe-3 py-2 rounded-xl border text-xs ${inputCls}`}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectorShowEmpty}
                        onChange={(e) => setInspectorShowEmpty(e.target.checked)}
                        className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>{isEn ? 'Show empty fields' : 'نمایش فیلدهای خالی'}</span>
                    </label>
                    {onNavigateToUserHelpdesk && (
                      <button
                        type="button"
                        onClick={() => {
                          closeUserInspector();
                          onNavigateToUserHelpdesk(inspectedUser.samAccountName);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium cursor-pointer"
                      >
                        {isEn ? 'Open in User Support' : 'باز کردن در پشتیبانی کاربر'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Structured Catalog Fields */}
                <div className={`rounded-xl border overflow-hidden ${subCardBg}`}>
                  <div
                    className={`px-3.5 py-2 border-b text-xs font-bold ${
                      isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
                    }`}
                  >
                    {isEn ? 'Structured AD Profile & Security Fields' : 'فیلدهای ساختاریافته پروفایل، تماس و امنیت'}
                  </div>
                  <div className="divide-y divide-slate-800/40 max-h-80 overflow-y-auto">
                    {catalogList
                      .filter((meta) => {
                        const rawVal = getAdReportUserFieldValueClient(inspectedUser, meta.key);
                        const empty =
                          rawVal === undefined ||
                          rawVal === null ||
                          rawVal === '' ||
                          (Array.isArray(rawVal) && rawVal.length === 0);
                        if (!inspectorShowEmpty && empty) return false;
                        const q = inspectorAttrSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          meta.key.toLowerCase().includes(q) ||
                          (meta.ldapName || '').toLowerCase().includes(q) ||
                          meta.labelEn.toLowerCase().includes(q) ||
                          meta.labelFa.toLowerCase().includes(q) ||
                          String(rawVal ?? '').toLowerCase().includes(q)
                        );
                      })
                      .map((meta) => {
                        const rawVal = getAdReportUserFieldValueClient(inspectedUser, meta.key);
                        const textVal = Array.isArray(rawVal)
                          ? rawVal.join(', ')
                          : String(rawVal ?? '');
                        return (
                          <div
                            key={meta.key}
                            className={`px-3.5 py-2 flex items-center justify-between gap-3 text-xs ${
                              isLightMode ? 'hover:bg-slate-100/70 border-b border-slate-200' : 'hover:bg-slate-900/70 border-b border-slate-800/60'
                            }`}
                          >
                            <div className="min-w-0 w-1/3">
                              <div className="font-semibold truncate">
                                {isEn ? meta.labelEn : meta.labelFa}
                              </div>
                              <div className={`text-[10px] font-mono ${textMuted}`} dir="ltr">
                                {meta.ldapName || meta.key}
                              </div>
                            </div>
                            <div className="flex-1 min-w-0 break-all">
                              {renderCellDisplay(rawVal, meta, isEn, isLightMode)}
                            </div>
                            {textVal && (
                              <button
                                type="button"
                                onClick={() => handleCopyValue(meta.key, textVal)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-500 cursor-pointer shrink-0"
                                title={isEn ? 'Copy value' : 'کپی مقدار'}
                              >
                                {copiedAttrKey === meta.key ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* All Raw Extracted LDAP Attributes */}
                <div className={`rounded-xl border overflow-hidden ${subCardBg}`}>
                  <div
                    className={`px-3.5 py-2 border-b text-xs font-bold flex items-center justify-between ${
                      isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
                    }`}
                  >
                    <span>
                      {isEn
                        ? 'All Raw LDAP Dictionary Attributes Extracted from DC'
                        : 'تمامی اتریبیوت‌های خام دریافتی از Active Directory'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {Object.keys(inspectedUser.attributes || {}).length}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-800/40 max-h-72 overflow-y-auto">
                    {Object.entries(inspectedUser.attributes || {})
                      .filter(([k, v]) => {
                        const q = inspectorAttrSearch.trim().toLowerCase();
                        if (!q) return true;
                        return k.toLowerCase().includes(q) || v.toLowerCase().includes(q);
                      })
                      .sort((a, b) => a[0].localeCompare(b[0]))
                      .map(([k, v]) => (
                        <div
                          key={k}
                          className={`px-3.5 py-1.5 flex items-center justify-between gap-3 text-xs ${
                            isLightMode ? 'border-b border-slate-200' : 'border-b border-slate-800/60'
                          }`}
                        >
                          <span className="font-mono font-medium text-cyan-500 w-1/3 shrink-0 truncate" dir="ltr">
                            {k}
                          </span>
                          <span className="font-mono text-[11px] flex-1 break-all" dir="ltr">
                            {v}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyValue(`raw-${k}`, v)}
                            className="p-1 rounded text-slate-400 hover:text-emerald-500 cursor-pointer shrink-0"
                            title={isEn ? 'Copy value' : 'کپی'}
                          >
                            {copiedAttrKey === `raw-${k}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default HelpDeskAdReportView;
