import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  Search,
  RefreshCw,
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
  Briefcase,
  ShieldAlert,
  Loader2,
  Copy,
  Check,
  FileJson,
  FileCode2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  Users,
  Activity,
  Shield,
  X,
  PanelLeft,
  RotateCcw,
} from 'lucide-react';
import { AccessPolicy } from '../types';
import { AuthUser } from '../context/AuthContext';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import { ModalHeaderControls } from './common/ModalHeaderControls';
import {
  ReportExportMenuButton,
  ReportExportMenuOption,
} from './common/ReportExportMenuButton';
import { useModalDock } from '../context/ModalDockContext';
import { isTabAllowed, loadActiveDirectoryConfig } from '../services/settingsStorage';
import { isUserDomainAdmin, isUserSuperAdmin } from '../utils/rbac';
import {
  AdReportAttributeCategory,
  AdReportAttributeMeta,
  AdReportFilterRule,
  AdReportQuerySpec,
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
import { printHtmlViaHiddenFrame } from '../utils/manageEngineAssetsReportExport';

interface HelpDeskAdReportViewProps {
  isLightMode: boolean;
  isEn: boolean;
  effectivePolicy?: AccessPolicy | null;
  currentUser?: AuthUser | null;
  onNavigateToUserHelpdesk?: (username?: string) => void;
}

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
  organization: { en: 'Department & HR', fa: 'واحد و ساختار سازمانی' },
  contact: { en: 'Phone, Ext & Email', fa: 'تلفن، داخلی و ایمیل' },
  security: { en: 'Security & UAC Flags', fa: 'امنیت و پرچم‌های حساب' },
  lifecycle: { en: 'Dates & Activity', fa: 'تاریخ‌ها و فعالیت لاگین' },
  location: { en: 'Address & Location', fa: 'آدرس و موقعیت مکانی' },
  profile: { en: 'Profile, Script & Logon', fa: 'پروفایل، اسکریپت و سیستم' },
  extensions: { en: 'Exchange & Custom Attrs', fa: 'اکسچنج و ویژگی‌های سفارشی' },
  custom: { en: 'Discovered Schema Attrs', fa: 'ویژگی‌های کشف‌شده اسکیما' },
};

const OPERATORS_META: Array<{
  value: AdReportRuleOperator;
  en: string;
  fa: string;
  needsValue: boolean;
}> = [
  { value: 'exists', en: 'Has Value (Exists)', fa: 'مقدار دارد (Exists)', needsValue: false },
  { value: 'missing', en: 'Is Empty / Missing', fa: 'خالی / ناموجود (Missing)', needsValue: false },
  { value: 'is_true', en: 'Is True / Enabled', fa: 'فعال / بله (True)', needsValue: false },
  { value: 'is_false', en: 'Is False / Disabled', fa: 'غیرفعال / خیر (False)', needsValue: false },
  { value: 'equals', en: 'Equals (=)', fa: 'برابر است با (=)', needsValue: true },
  { value: 'not_equals', en: 'Not Equals (!=)', fa: 'مخالف است با (!=)', needsValue: true },
  { value: 'contains', en: 'Contains', fa: 'شامل است (Contains)', needsValue: true },
  { value: 'not_contains', en: 'Does Not Contain', fa: 'شامل نیست', needsValue: true },
  { value: 'starts_with', en: 'Starts With', fa: 'شروع می‌شود با', needsValue: true },
  { value: 'gt', en: 'Greater Than (>)', fa: 'بزرگ‌تر از (>)', needsValue: true },
  { value: 'lt', en: 'Less Than (<)', fa: 'کوچک‌تر از (<)', needsValue: true },
];

type CatalogCategoryId = 'users' | 'passwords' | 'logon' | 'security' | 'hygiene';

interface AdReportCatalogTemplate {
  id: string;
  category: CatalogCategoryId;
  titleEn: string;
  titleFa: string;
  descEn: string;
  descFa: string;
  accountStatus: 'all' | 'enabled' | 'disabled' | 'locked';
  filterLogic: 'AND' | 'OR';
  buildRules: () => AdReportFilterRule[];
  columns: string[];
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

const CATALOG_CATEGORIES: Array<{
  id: CatalogCategoryId;
  labelEn: string;
  labelFa: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'users', labelEn: 'User Reports', labelFa: 'گزارش‌های کاربری', icon: Users },
  { id: 'passwords', labelEn: 'Password Reports', labelFa: 'گزارش‌های رمز عبور', icon: KeyRound },
  { id: 'logon', labelEn: 'Logon & Activity', labelFa: 'ورود و فعالیت', icon: Activity },
  { id: 'security', labelEn: 'Security & Privilege', labelFa: 'امنیت و دسترسی ویژه', icon: Shield },
  { id: 'hygiene', labelEn: 'Directory Hygiene & HR', labelFa: 'دفترچه تلفن و کیفیت داده', icon: Phone },
];

const AD_REPORT_CATALOG: AdReportCatalogTemplate[] = [
  // 1. User Reports
  {
    id: 'tpl-all-users',
    category: 'users',
    titleEn: 'All Domain Users',
    titleFa: 'همه کاربران دامین',
    descEn: 'Complete directory listing of all scanned Active Directory user objects.',
    descFa: 'فهرست کامل تمامی کاربران اسکن‌شده در اکتیو دایرکتوری بدون محدودیت وضعیت.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'mail',
      'telephoneNumber',
      'ipPhone',
      'accountEnabled',
      'lastLogon',
      'ouPath',
    ],
  },
  {
    id: 'tpl-enabled-users',
    category: 'users',
    titleEn: 'Enabled Users',
    titleFa: 'کاربران فعال',
    descEn: 'All currently active and enabled Active Directory user accounts.',
    descFa: 'تمامی حساب‌های کاربری فعال (Enabled) در سطح دامین.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'mail',
      'telephoneNumber',
      'ipPhone',
      'lastLogon',
      'whenCreated',
      'ouPath',
    ],
  },
  {
    id: 'tpl-disabled-users',
    category: 'users',
    titleEn: 'Disabled Users',
    titleFa: 'کاربران غیرفعال',
    descEn: 'Disabled accounts suitable for offboarding verification and cleanup.',
    descFa: 'حساب‌های غیرفعال‌شده جهت بررسی قطع همکاری و پاک‌سازی ساختار AD.',
    accountStatus: 'disabled',
    filterLogic: 'AND',
    buildRules: () => [],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'whenChanged',
      'lastLogon',
      'daysSinceLastLogon',
      'memberOfCount',
      'ouPath',
    ],
  },
  {
    id: 'tpl-recently-created-30d',
    category: 'users',
    titleEn: 'Recently Created (30d)',
    titleFa: 'ایجادشده در ۳۰ روز اخیر',
    descEn: 'New user accounts provisioned within the last 30 days.',
    descFa: 'حساب‌های کاربری جدیدی که طی ۳۰ روز گذشته در دامین ساخته شده‌اند.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-created-30', attribute: 'whenCreated', operator: 'gt', value: isoDaysAgo(30) },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'accountEnabled',
      'whenCreated',
      'lastLogon',
      'managerDisplay',
      'ouPath',
    ],
  },
  {
    id: 'tpl-recently-modified-30d',
    category: 'users',
    titleEn: 'Recently Modified (30d)',
    titleFa: 'ویرایش‌شده در ۳۰ روز اخیر',
    descEn: 'User objects whose attributes were modified within the past 30 days.',
    descFa: 'آبجکت‌های کاربری که ویژگی‌های آن‌ها در ۳۰ روز اخیر تغییر کرده است.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-changed-30', attribute: 'whenChanged', operator: 'gt', value: isoDaysAgo(30) },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'accountEnabled',
      'whenChanged',
      'pwdLastSet',
      'ouPath',
    ],
  },
  {
    id: 'tpl-managers',
    category: 'users',
    titleEn: 'Managers with Direct Reports',
    titleFa: 'مدیران دارای زیرمجموعه',
    descEn: 'Accounts that have one or more direct reports assigned in AD.',
    descFa: 'حساب‌هایی که حداقل یک کارمند زیرمجموعه (Direct Reports) در اکتیو دایرکتوری دارند.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-mgr-cnt', attribute: 'directReportsCount', operator: 'gt', value: '0' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'directReportsCount',
      'mail',
      'telephoneNumber',
      'ipPhone',
    ],
  },
  {
    id: 'tpl-without-manager',
    category: 'users',
    titleEn: 'Users Without Manager',
    titleFa: 'کاربران بدون مدیر مستقیم',
    descEn: 'Enabled accounts missing a configured Manager attribute.',
    descFa: 'کاربران فعالی که فیلد مدیر مستقیم (Manager) برای آن‌ها ثبت نشده است.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-no-mgr', attribute: 'managerDisplay', operator: 'missing', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'office',
      'mail',
      'ouPath',
    ],
  },
  {
    id: 'tpl-service-accounts',
    category: 'users',
    titleEn: 'Service Accounts',
    titleFa: 'حساب‌های سرویسی',
    descEn: 'Detected service accounts (SPN, svc naming, or dedicated service flags).',
    descFa: 'حساب‌های سرویسی شناسایی‌شده برای ممیزی دسترسی و چرخش رمز عبور.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-svc', attribute: 'isServiceAccount', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'accountEnabled',
      'passwordNeverExpires',
      'passwordAgeDays',
      'servicePrincipalNameCount',
      'adminCount',
      'lastLogon',
      'ouPath',
    ],
  },

  // 2. Password Reports
  {
    id: 'tpl-pwd-never-expires',
    category: 'passwords',
    titleEn: 'Password Never Expires',
    titleFa: 'رمزهای بدون انقضا',
    descEn: 'Enabled accounts configured with DONT_EXPIRE_PASSWORD.',
    descFa: 'کاربران فعالی که تیک عدم انقضای رمز عبور (Password Never Expires) برای آن‌ها فعال است.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-pne', attribute: 'passwordNeverExpires', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'passwordNeverExpires',
      'pwdLastSet',
      'passwordAgeDays',
      'isServiceAccount',
      'adminCount',
      'ouPath',
    ],
  },
  {
    id: 'tpl-pwd-expired',
    category: 'passwords',
    titleEn: 'Expired Passwords',
    titleFa: 'رمزهای منقضی‌شده',
    descEn: 'Accounts currently flagged with an expired password.',
    descFa: 'حساب‌هایی که رمز عبور آن‌ها منقضی شده و نیاز به بازنشانی دارند.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-pexp', attribute: 'passwordExpired', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'pwdLastSet',
      'passwordAgeDays',
      'lastLogon',
      'mail',
      'ouPath',
    ],
  },
  {
    id: 'tpl-pwd-must-change',
    category: 'passwords',
    titleEn: 'Must Change at Next Logon',
    titleFa: 'الزام تغییر رمز در ورود بعدی',
    descEn: 'Users forced to change their password upon next domain sign-in.',
    descFa: 'کاربرانی که ملزم به تغییر رمز عبور در اولین لاگین بعدی هستند.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-pmc', attribute: 'mustChangePasswordNextLogon', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'whenCreated',
      'lastLogon',
      'mail',
      'ouPath',
    ],
  },
  {
    id: 'tpl-pwd-older-90d',
    category: 'passwords',
    titleEn: 'Password Older Than 90 Days',
    titleFa: 'رمزهای قدیمی‌تر از ۹۰ روز',
    descEn: 'Active users whose password has not been rotated for over 90 days.',
    descFa: 'کاربران فعالی که بیش از ۹۰ روز از آخرین تغییر رمز عبور آن‌ها گذشته است.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-p90', attribute: 'passwordAgeDays', operator: 'gt', value: '90' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'pwdLastSet',
      'passwordAgeDays',
      'passwordNeverExpires',
      'lastLogon',
      'ouPath',
    ],
  },
  {
    id: 'tpl-pwd-not-required',
    category: 'passwords',
    titleEn: 'Password Not Required',
    titleFa: 'حساب‌های بدون الزام رمز',
    descEn: 'High-risk accounts with PASSWD_NOTREQD flag enabled in UAC.',
    descFa: 'حساب‌های پرریسک با پرچم PASSWD_NOTREQD که امکان ثبت رمز خالی دارند.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-pnr', attribute: 'passwordNotRequired', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'accountEnabled',
      'passwordNotRequired',
      'pwdLastSet',
      'lastLogon',
      'ouPath',
    ],
  },
  {
    id: 'tpl-pwd-cannot-change',
    category: 'passwords',
    titleEn: 'Cannot Change Password',
    titleFa: 'محدودیت تغییر رمز توسط کاربر',
    descEn: 'Accounts marked with User Cannot Change Password.',
    descFa: 'کاربرانی که مجوز تغییر رمز عبور توسط خودشان غیرفعال شده است.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-pcc', attribute: 'userCannotChangePassword', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'accountEnabled',
      'userCannotChangePassword',
      'passwordNeverExpires',
      'pwdLastSet',
      'ouPath',
    ],
  },

  // 3. Logon & Activity Reports
  {
    id: 'tpl-inactive-30d',
    category: 'logon',
    titleEn: 'Inactive Users (> 30 Days)',
    titleFa: 'غیرفعال بیش از ۳۰ روز',
    descEn: 'Enabled accounts with no recorded domain logon for over 30 days.',
    descFa: 'کاربران فعالی که بیش از ۳۰ روز است هیچ لاگینی در دامین ثبت نکرده‌اند.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-in30', attribute: 'daysSinceLastLogon', operator: 'gt', value: '30' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'lastLogon',
      'daysSinceLastLogon',
      'pwdLastSet',
      'ouPath',
    ],
  },
  {
    id: 'tpl-inactive-60d',
    category: 'logon',
    titleEn: 'Inactive Users (> 60 Days)',
    titleFa: 'غیرفعال بیش از ۶۰ روز',
    descEn: 'Enabled accounts inactive for more than 60 consecutive days.',
    descFa: 'کاربران فعالی که بیش از ۶۰ روز بدون فعالیت لاگین بوده‌اند.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-in60', attribute: 'daysSinceLastLogon', operator: 'gt', value: '60' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'lastLogon',
      'daysSinceLastLogon',
      'managerDisplay',
      'ouPath',
    ],
  },
  {
    id: 'tpl-inactive-90d',
    category: 'logon',
    titleEn: 'Stale Accounts (> 90 Days)',
    titleFa: 'حساب‌های راکد (بیش از ۹۰ روز)',
    descEn: 'Stale enabled accounts dormant for over 90 days — prime cleanup targets.',
    descFa: 'حساب‌های فعال و راکد با بیش از ۹۰ روز عدم ورود جهت بررسی و غیرفعال‌سازی.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-in90', attribute: 'daysSinceLastLogon', operator: 'gt', value: '90' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'lastLogon',
      'daysSinceLastLogon',
      'passwordNeverExpires',
      'ouPath',
    ],
  },
  {
    id: 'tpl-never-logged-on',
    category: 'logon',
    titleEn: 'Never Logged On',
    titleFa: 'کاربران بدون هیچ لاگین',
    descEn: 'Enabled accounts that have never authenticated against the domain.',
    descFa: 'حساب‌های فعالی که از زمان ایجاد تاکنون هیچ ورودی به شبکه نداشته‌اند.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-nlo', attribute: 'neverLoggedOn', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'whenCreated',
      'pwdLastSet',
      'mail',
      'ouPath',
    ],
  },
  {
    id: 'tpl-locked-out',
    category: 'logon',
    titleEn: 'Locked-Out Accounts',
    titleFa: 'حساب‌های قفل‌شده',
    descEn: 'Accounts currently locked out due to bad password attempts.',
    descFa: 'کاربرانی که حساب آن‌ها در حال حاضر قفل (Locked Out) است.',
    accountStatus: 'locked',
    filterLogic: 'AND',
    buildRules: () => [],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'accountEnabled',
      'accountLocked',
      'lockoutTime',
      'badPwdCount',
      'lastBadPasswordAttempt',
      'telephoneNumber',
    ],
  },
  {
    id: 'tpl-expired-accounts',
    category: 'logon',
    titleEn: 'Expired Accounts',
    titleFa: 'حساب‌های منقضی‌شده',
    descEn: 'User accounts whose accountExpires date has passed.',
    descFa: 'حساب‌های کاربری که تاریخ انقضای حساب (Account Expires) آن‌ها سررسید شده است.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-aexp', attribute: 'accountIsExpired', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'accountEnabled',
      'accountExpires',
      'lastLogon',
      'ouPath',
    ],
  },

  // 4. Security & Privilege Reports
  {
    id: 'tpl-admincount',
    category: 'security',
    titleEn: 'Privileged Accounts (AdminCount)',
    titleFa: 'حساب‌های ویژه (AdminCount)',
    descEn: 'Protected accounts with adminCount > 0 (Domain Admins / SDProp protected).',
    descFa: 'حساب‌های دارای دسترسی بالا و محافظت‌شده توسط AdminSDHolder (AdminCount > 0).',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [{ id: 'r-adm', attribute: 'adminCount', operator: 'gt', value: '0' }],
    columns: [
      'displayName',
      'samAccountName',
      'accountEnabled',
      'adminCount',
      'passwordNeverExpires',
      'passwordAgeDays',
      'lastLogon',
      'memberOfCount',
      'ouPath',
    ],
  },
  {
    id: 'tpl-kerberos-risks',
    category: 'security',
    titleEn: 'Kerberos & Delegation Risks',
    titleFa: 'ریسک‌های Kerberos و Delegation',
    descEn: 'Accounts with AS-REP Roastable (No PreAuth), Unconstrained Delegation, or DES.',
    descFa: 'حساب‌های آسیب‌پذیر با Pre-Auth غیرفعال، Delegation نامحدود یا کلید ضعیف DES.',
    accountStatus: 'all',
    filterLogic: 'OR',
    buildRules: () => [
      { id: 'r-preauth', attribute: 'dontRequirePreauth', operator: 'is_true', value: '' },
      { id: 'r-deleg', attribute: 'trustedForDelegation', operator: 'is_true', value: '' },
      { id: 'r-des', attribute: 'desKeyOnly', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'accountEnabled',
      'dontRequirePreauth',
      'trustedForDelegation',
      'desKeyOnly',
      'adminCount',
      'ouPath',
    ],
  },
  {
    id: 'tpl-high-bad-pwd',
    category: 'security',
    titleEn: 'High Bad Password Count (> 3)',
    titleFa: 'تلاش ناموفق رمز عبور (> ۳)',
    descEn: 'Users recording more than 3 failed password attempts.',
    descFa: 'کاربرانی که بیش از ۳ تلاش ناموفق ورود رمز برای آن‌ها ثبت شده است.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [{ id: 'r-badpwd', attribute: 'badPwdCount', operator: 'gt', value: '3' }],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'accountLocked',
      'badPwdCount',
      'lastBadPasswordAttempt',
      'lastLogon',
      'ouPath',
    ],
  },
  {
    id: 'tpl-spn-accounts',
    category: 'security',
    titleEn: 'Accounts with SPN (Kerberoastable)',
    titleFa: 'حساب‌های دارای SPN',
    descEn: 'User accounts with registered Service Principal Names.',
    descFa: 'حساب‌های کاربری دارای Service Principal Name (هدف بالقوه Kerberoasting).',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-spn', attribute: 'servicePrincipalNameCount', operator: 'gt', value: '0' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'accountEnabled',
      'servicePrincipalNameCount',
      'passwordNeverExpires',
      'passwordAgeDays',
      'adminCount',
      'ouPath',
    ],
  },
  {
    id: 'tpl-smartcard',
    category: 'security',
    titleEn: 'Smartcard Required Users',
    titleFa: 'کاربران نیازمند Smartcard',
    descEn: 'Accounts enforcing smartcard authentication.',
    descFa: 'حساب‌هایی که ورود با کارت هوشمند (Smartcard) برای آن‌ها اجباری است.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-sc', attribute: 'smartcardRequired', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'accountEnabled',
      'smartcardRequired',
      'lastLogon',
      'ouPath',
    ],
  },

  // 5. Directory Hygiene & HR
  {
    id: 'tpl-phone-directory',
    category: 'hygiene',
    titleEn: 'Staff Phone & Extension Directory',
    titleFa: 'دفترچه تلفن و داخلی پرسنل',
    descEn: 'Clean organization phonebook with landline, IP extension, mobile, and email.',
    descFa: 'دفترچه جامع اطلاعات تماس پرسنل شامل تلفن ثابت، داخلی IP، موبایل، ایمیل و واحد.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [],
    columns: [
      'displayName',
      'department',
      'title',
      'telephoneNumber',
      'ipPhone',
      'mobile',
      'mail',
      'office',
    ],
  },
  {
    id: 'tpl-missing-contact',
    category: 'hygiene',
    titleEn: 'Missing Phone & Extension',
    titleFa: 'فاقد تلفن و داخلی',
    descEn: 'Enabled users missing telephone, IP extension, and mobile numbers.',
    descFa: 'کاربران فعالی که هیچ شماره تلفن ثابت، داخلی IP یا موبایلی برای آن‌ها ثبت نشده است.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-ntel', attribute: 'telephoneNumber', operator: 'missing', value: '' },
      { id: 'r-nip', attribute: 'ipPhone', operator: 'missing', value: '' },
      { id: 'r-nmob', attribute: 'mobile', operator: 'missing', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'mail',
      'office',
      'ouPath',
    ],
  },
  {
    id: 'tpl-missing-email',
    category: 'hygiene',
    titleEn: 'Missing Email Address',
    titleFa: 'فاقد ایمیل سازمانی',
    descEn: 'Enabled accounts without a populated mail attribute.',
    descFa: 'کاربران فعالی که آدرس ایمیل سازمانی (mail) در پروفایل آن‌ها خالی است.',
    accountStatus: 'enabled',
    filterLogic: 'AND',
    buildRules: () => [{ id: 'r-nmail', attribute: 'mail', operator: 'missing', value: '' }],
    columns: [
      'displayName',
      'samAccountName',
      'userPrincipalName',
      'department',
      'title',
      'telephoneNumber',
      'ouPath',
    ],
  },
  {
    id: 'tpl-missing-dept-title',
    category: 'hygiene',
    titleEn: 'Missing Department or Job Title',
    titleFa: 'فاقد واحد سازمانی یا سمت',
    descEn: 'Enabled users with an empty department or title field.',
    descFa: 'کاربران فعالی که واحد سازمانی (Department) یا سمت شغلی (Title) آن‌ها تکمیل نشده است.',
    accountStatus: 'enabled',
    filterLogic: 'OR',
    buildRules: () => [
      { id: 'r-ndept', attribute: 'department', operator: 'missing', value: '' },
      { id: 'r-ntitle', attribute: 'title', operator: 'missing', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'managerDisplay',
      'office',
      'ouPath',
    ],
  },
  {
    id: 'tpl-exchange-mailbox',
    category: 'hygiene',
    titleEn: 'Exchange Mailbox Users',
    titleFa: 'کاربران دارای صندوق Exchange',
    descEn: 'Users with configured Exchange mailbox / proxy address attributes.',
    descFa: 'کاربرانی که دارای صندوق پستی Exchange یا ویژگی‌های میل‌باس در AD هستند.',
    accountStatus: 'all',
    filterLogic: 'AND',
    buildRules: () => [
      { id: 'r-exch', attribute: 'hasExchangeMailbox', operator: 'is_true', value: '' },
    ],
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'mail',
      'mailNickname',
      'accountEnabled',
      'lastLogon',
      'ouPath',
    ],
  },
];

const COLUMN_PACKS: Array<{
  id: string;
  labelEn: string;
  labelFa: string;
  columns: string[];
}> = [
  {
    id: 'core',
    labelEn: 'Core Directory',
    labelFa: 'اطلاعات پایه',
    columns: [...DEFAULT_AD_REPORT_COLUMNS],
  },
  {
    id: 'phones',
    labelEn: 'Phones & Contact',
    labelFa: 'تلفن و تماس',
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'title',
      'telephoneNumber',
      'ipPhone',
      'mobile',
      'mail',
      'office',
    ],
  },
  {
    id: 'security',
    labelEn: 'Password & Security',
    labelFa: 'امنیت و رمز عبور',
    columns: [
      'displayName',
      'samAccountName',
      'accountEnabled',
      'accountLocked',
      'passwordNeverExpires',
      'passwordExpired',
      'pwdLastSet',
      'passwordAgeDays',
      'badPwdCount',
      'adminCount',
      'isServiceAccount',
    ],
  },
  {
    id: 'lifecycle',
    labelEn: 'Logon & Lifecycle',
    labelFa: 'ورود و چرخه عمر',
    columns: [
      'displayName',
      'samAccountName',
      'department',
      'accountEnabled',
      'lastLogon',
      'daysSinceLastLogon',
      'neverLoggedOn',
      'whenCreated',
      'whenChanged',
      'accountExpires',
    ],
  },
  {
    id: 'org',
    labelEn: 'Organization & HR',
    labelFa: 'سازمان و منابع انسانی',
    columns: [
      'displayName',
      'samAccountName',
      'employeeID',
      'department',
      'title',
      'company',
      'office',
      'managerDisplay',
      'directReportsCount',
      'ouPath',
    ],
  },
];

function escapeCsvFormulaCell(raw: unknown): string {
  let str = '';
  if (raw === undefined || raw === null) str = '';
  else if (typeof raw === 'boolean') str = raw ? 'Yes' : 'No';
  else if (Array.isArray(raw)) str = raw.join('; ');
  else str = String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function formatIsoShort(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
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

  // Workspace UI state
  const [activeView, setActiveView] = useState<'users' | 'departments' | 'ous'>('users');
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'filters' | 'columns' | 'connection'>('none');
  const [filterDrawerTab, setFilterDrawerTab] = useState<'scope' | 'ous' | 'rules'>('scope');
  const [mobileCatalogOpen, setMobileCatalogOpen] = useState(false);

  // Catalog state
  const [catalogSearch, setCatalogSearch] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

  // Table search, sort & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<string>('displayName');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // Breakdown table sorting
  const [deptSortKey, setDeptSortKey] = useState<'department' | 'total' | 'enabled' | 'disabled' | 'locked' | 'pwdNeverExpires' | 'neverLoggedOn' | 'inactive90'>('total');
  const [deptSortDir, setDeptSortDir] = useState<'asc' | 'desc'>('desc');
  const [ouSortKey, setOuSortKey] = useState<'ouPath' | 'total' | 'enabled' | 'disabled' | 'locked' | 'pwdNeverExpires'>('total');
  const [ouSortDir, setOuSortDir] = useState<'asc' | 'desc'>('desc');

  // Filter / Column drawer local search
  const [deptSearch, setDeptSearch] = useState('');
  const [ouSearch, setOuSearch] = useState('');
  const [colSearch, setColSearch] = useState('');

  // Export & Save preset state
  const [exportScope, setExportScope] = useState<'filtered' | 'full'>('filtered');
  const [showSaveBar, setShowSaveBar] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [presetFeedback, setPresetFeedback] = useState<string | null>(null);
  const [confirmDeletePresetId, setConfirmDeletePresetId] = useState<string | null>(null);
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // User Inspector Modal state
  const [inspectedUser, setInspectedUser] = useState<AdReportUserRecord | null>(null);
  const [isInspectorMaximized, setIsInspectorMaximized] = useState(false);
  const [isInspectorMinimized, setIsInspectorMinimized] = useState(false);
  const [inspectorSearch, setInspectorSearch] = useState('');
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

  const panelAdConfig = useMemo(() => {
    try {
      return loadActiveDirectoryConfig();
    } catch {
      return null;
    }
  }, []);

  // Unified Attribute Catalog
  const catalogList = useMemo<AdReportAttributeMeta[]>(() => {
    const base = ram.reportData?.attributeCatalog || [];
    const seen = new Set<string>(base.map((a) => a.key.toLowerCase()));
    const merged: AdReportAttributeMeta[] = [...base];

    for (const rawKey of ram.reportData?.discoveredAttributeKeys || []) {
      if (!seen.has(rawKey.toLowerCase())) {
        seen.add(rawKey.toLowerCase());
        merged.push({
          key: rawKey,
          ldapName: rawKey,
          labelEn: rawKey,
          labelFa: rawKey,
          category: 'custom',
          valueType: 'string',
        });
      }
    }
    return merged;
  }, [ram.reportData]);

  const catalogMap = useMemo<Record<string, AdReportAttributeMeta>>(() => {
    const map: Record<string, AdReportAttributeMeta> = {};
    for (const item of catalogList) {
      map[item.key] = item;
    }
    return map;
  }, [catalogList]);

  // Pre-compute live match counts for every built-in ADManager Plus report
  const templateMatchCounts = useMemo<Record<string, number>>(() => {
    const users = ram.reportData?.users;
    if (!users || users.length === 0) return {};
    const counts: Record<string, number> = {};
    for (const tpl of AD_REPORT_CATALOG) {
      const spec: AdReportQuerySpec = {
        departments: [],
        ous: [],
        excludedOus: [],
        accountStatus: tpl.accountStatus,
        filterLogic: tpl.filterLogic,
        rules: tpl.buildRules(),
      };
      counts[tpl.id] = filterAdReportUsersClient(users, spec, '').length;
    }
    return counts;
  }, [ram.reportData?.users]);

  // Active filtered users
  const filteredUsers = useMemo<AdReportUserRecord[]>(() => {
    if (!ram.reportData) return [];
    const spec: AdReportQuerySpec = {
      departments: ram.selectedDepartments,
      ous: ram.selectedOus,
      excludedOus: ram.excludedOus,
      accountStatus: ram.accountStatus,
      filterLogic: ram.filterLogic,
      rules: ram.rules,
    };
    return filterAdReportUsersClient(ram.reportData.users, spec, searchQuery);
  }, [
    ram.reportData,
    ram.selectedDepartments,
    ram.selectedOus,
    ram.excludedOus,
    ram.accountStatus,
    ram.filterLogic,
    ram.rules,
    searchQuery,
  ]);

  // Sorted users
  const sortedUsers = useMemo<AdReportUserRecord[]>(() => {
    const list = [...filteredUsers];
    const dir = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      const va = getAdReportUserFieldValueClient(a, sortKey);
      const vb = getAdReportUserFieldValueClient(b, sortKey);
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * dir;
      }
      if (typeof va === 'boolean' && typeof vb === 'boolean') {
        return (Number(va) - Number(vb)) * dir;
      }
      const sa = Array.isArray(va) ? va.join(', ') : String(va ?? '');
      const sb = Array.isArray(vb) ? vb.join(', ') : String(vb ?? '');
      return sa.localeCompare(sb, isEn ? 'en' : 'fa', { numeric: true, sensitivity: 'base' }) * dir;
    });
    return list;
  }, [filteredUsers, sortKey, sortDir, isEn]);

  // Reset page when filter or pageSize changes
  useEffect(() => {
    setPage(1);
  }, [
    searchQuery,
    ram.selectedDepartments,
    ram.selectedOus,
    ram.excludedOus,
    ram.accountStatus,
    ram.rules,
    ram.filterLogic,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(sortedUsers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedUsers.slice(start, start + pageSize);
  }, [sortedUsers, safePage, pageSize]);

  // KPI metrics for currently filtered users
  const kpiStats = useMemo(() => {
    const totalAll = ram.reportData?.users.length ?? 0;
    const matched = filteredUsers.length;
    let enabled = 0;
    let disabled = 0;
    let locked = 0;
    let pwdNeverExpires = 0;
    let neverLoggedOn = 0;
    const depts = new Set<string>();
    const ous = new Set<string>();

    for (const u of filteredUsers) {
      if (u.accountEnabled) enabled += 1;
      else disabled += 1;
      if (u.accountLocked) locked += 1;
      if (u.passwordNeverExpires) pwdNeverExpires += 1;
      if (u.neverLoggedOn) neverLoggedOn += 1;
      if (u.department && u.department.trim()) depts.add(u.department.trim());
      if (u.ouPath && u.ouPath.trim()) ous.add(u.ouPath.trim());
    }

    const matchPct = totalAll > 0 ? Math.round((matched / totalAll) * 100) : 0;
    return {
      totalAll,
      matched,
      matchPct,
      enabled,
      disabled,
      locked,
      pwdNeverExpires,
      neverLoggedOn,
      deptCount: depts.size,
      ouCount: ous.size,
    };
  }, [ram.reportData?.users.length, filteredUsers]);

  // Department Breakdown computed dynamically from filteredUsers
  const departmentRows = useMemo(() => {
    const map = new Map<
      string,
      {
        department: string;
        filterKey: string;
        total: number;
        enabled: number;
        disabled: number;
        locked: number;
        pwdNeverExpires: number;
        neverLoggedOn: number;
        inactive90: number;
      }
    >();
    for (const u of filteredUsers) {
      const rawDept = (u.department || '').trim();
      const key = rawDept || '__empty__';
      const label = rawDept || (isEn ? '(No Department)' : '(بدون واحد سازمانی)');
      let entry = map.get(key);
      if (!entry) {
        entry = {
          department: label,
          filterKey: key,
          total: 0,
          enabled: 0,
          disabled: 0,
          locked: 0,
          pwdNeverExpires: 0,
          neverLoggedOn: 0,
          inactive90: 0,
        };
        map.set(key, entry);
      }
      entry.total += 1;
      if (u.accountEnabled) entry.enabled += 1;
      else entry.disabled += 1;
      if (u.accountLocked) entry.locked += 1;
      if (u.passwordNeverExpires) entry.pwdNeverExpires += 1;
      if (u.neverLoggedOn) entry.neverLoggedOn += 1;
      if (typeof u.daysSinceLastLogon === 'number' && u.daysSinceLastLogon > 90) {
        entry.inactive90 += 1;
      }
    }
    const arr = Array.from(map.values());
    const dir = deptSortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      if (deptSortKey === 'department') {
        return a.department.localeCompare(b.department, isEn ? 'en' : 'fa') * dir;
      }
      return ((a[deptSortKey] as number) - (b[deptSortKey] as number)) * dir;
    });
    return arr;
  }, [filteredUsers, isEn, deptSortKey, deptSortDir]);

  // OU Breakdown computed dynamically from filteredUsers
  const ouRows = useMemo(() => {
    const map = new Map<
      string,
      {
        ouPath: string;
        total: number;
        enabled: number;
        disabled: number;
        locked: number;
        pwdNeverExpires: number;
      }
    >();
    for (const u of filteredUsers) {
      const ou = (u.ouPath || '').trim() || '(Root)';
      let entry = map.get(ou);
      if (!entry) {
        entry = { ouPath: ou, total: 0, enabled: 0, disabled: 0, locked: 0, pwdNeverExpires: 0 };
        map.set(ou, entry);
      }
      entry.total += 1;
      if (u.accountEnabled) entry.enabled += 1;
      else entry.disabled += 1;
      if (u.accountLocked) entry.locked += 1;
      if (u.passwordNeverExpires) entry.pwdNeverExpires += 1;
    }
    const arr = Array.from(map.values());
    const dir = ouSortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      if (ouSortKey === 'ouPath') {
        return a.ouPath.localeCompare(b.ouPath) * dir;
      }
      return ((a[ouSortKey] as number) - (b[ouSortKey] as number)) * dir;
    });
    return arr;
  }, [filteredUsers, ouSortKey, ouSortDir]);

  // Available facets from full scan for Filter Drawer
  const allFacetDepts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of ram.reportData?.users || []) {
      const key = (u.department || '').trim() || '__empty__';
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([key, count]) => ({
        key,
        label: key === '__empty__' ? (isEn ? '(No Department)' : '(بدون واحد)') : key,
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [ram.reportData?.users, isEn]);

  const allFacetOus = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of ram.reportData?.users || []) {
      const ou = (u.ouPath || '').trim();
      if (!ou) continue;
      counts.set(ou, (counts.get(ou) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([ouPath, count]) => ({ ouPath, count }))
      .sort((a, b) => b.count - a.count);
  }, [ram.reportData?.users]);

  // Active report title & description
  const activeReportMeta = useMemo(() => {
    const presetObj = ram.savedPresets.find((p) => p.id === ram.activePresetId);
    if (presetObj) {
      return {
        title: presetObj.name,
        description: isEn
          ? 'Saved custom Active Directory report template.'
          : 'گزارش سفارشی ذخیره‌شده در پروفایل شما.',
        isSaved: true,
      };
    }
    const tplObj = AD_REPORT_CATALOG.find((t) => t.id === ram.activePresetId);
    if (tplObj) {
      return {
        title: isEn ? tplObj.titleEn : tplObj.titleFa,
        description: isEn ? tplObj.descEn : tplObj.descFa,
        isSaved: false,
      };
    }
    return {
      title: isEn ? 'Custom Active Directory Report' : 'گزارش سفارشی اکتیو دایرکتوری',
      description: isEn
        ? 'Select a built-in AD report from the catalog or customize filters, OUs, rules, and columns.'
        : 'یکی از گزارش‌های آماده را از فهرست انتخاب کنید یا فیلترها، OUها، قوانین و ستون‌ها را سفارشی نمایید.',
      isSaved: false,
    };
  }, [ram.activePresetId, ram.savedPresets, isEn]);

  const activeFilterCount =
    ram.selectedDepartments.length +
    ram.selectedOus.length +
    ram.excludedOus.length +
    ram.rules.length +
    (ram.accountStatus !== 'all' ? 1 : 0);

  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (ram.accountStatus !== 'all') {
      parts.push(`${isEn ? 'Status' : 'وضعیت'}: ${ram.accountStatus}`);
    }
    if (ram.selectedDepartments.length > 0) {
      parts.push(
        `${isEn ? 'Departments' : 'واحدها'}: ${ram.selectedDepartments
          .map((d) => (d === '__empty__' ? (isEn ? 'No Dept' : 'بدون واحد') : d))
          .join(', ')}`
      );
    }
    if (ram.selectedOus.length > 0) {
      parts.push(`${isEn ? 'Included OUs' : 'OUهای انتخابی'}: ${ram.selectedOus.length}`);
    }
    if (ram.excludedOus.length > 0) {
      parts.push(`${isEn ? 'Excluded OUs' : 'OUهای مستثنی'}: ${ram.excludedOus.length}`);
    }
    if (ram.rules.length > 0) {
      const ruleTexts = ram.rules.map((r) => {
        const meta = catalogMap[r.attribute];
        const attrLabel = meta ? (isEn ? meta.labelEn : meta.labelFa) : r.attribute;
        return `${attrLabel} ${r.operator}${r.value ? ` "${r.value}"` : ''}`;
      });
      parts.push(
        `${isEn ? 'Rules' : 'قوانین'} (${ram.filterLogic}): ${ruleTexts.join(
          ` ${ram.filterLogic} `
        )}`
      );
    }
    if (searchQuery.trim()) {
      parts.push(`${isEn ? 'Search' : 'جستجو'}: "${searchQuery.trim()}"`);
    }
    return parts.length > 0
      ? parts.join(' | ')
      : isEn
        ? 'No active filters (Full Domain Scope)'
        : 'بدون فیلتر اضافی (کل کاربران دامین)';
  }, [
    ram.accountStatus,
    ram.selectedDepartments,
    ram.selectedOus,
    ram.excludedOus,
    ram.rules,
    ram.filterLogic,
    searchQuery,
    catalogMap,
    isEn,
  ]);

  // Apply built-in ADManager Plus report
  const applyCatalogTemplate = useCallback((tpl: AdReportCatalogTemplate) => {
    setSearchQuery('');
    setActiveView('users');
    setMobileCatalogOpen(false);
    patchHelpdeskAdReportRamSnapshot({
      selectedDepartments: [],
      selectedOus: [],
      excludedOus: [],
      accountStatus: tpl.accountStatus,
      filterLogic: tpl.filterLogic,
      rules: tpl.buildRules(),
      selectedColumns: [...tpl.columns],
      activePresetId: tpl.id,
    });
  }, []);

  // Apply saved PostgreSQL preset
  const applySavedPreset = useCallback((preset: AdReportSavedPreset) => {
    setSearchQuery('');
    setActiveView('users');
    setMobileCatalogOpen(false);
    patchHelpdeskAdReportRamSnapshot({
      selectedDepartments: Array.isArray(preset.departments) ? preset.departments : [],
      selectedOus: Array.isArray(preset.ous) ? preset.ous : [],
      excludedOus: Array.isArray(preset.excludedOus) ? preset.excludedOus : [],
      accountStatus: preset.accountStatus || 'all',
      filterLogic: preset.filterLogic === 'OR' ? 'OR' : 'AND',
      rules: Array.isArray(preset.rules) ? preset.rules : [],
      selectedColumns:
        Array.isArray(preset.columns) && preset.columns.length > 0
          ? preset.columns
          : [...DEFAULT_AD_REPORT_COLUMNS],
      extraAttributesText: (preset.extraAttributes || []).join(', '),
      activePresetId: preset.id,
    });
  }, []);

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
      setShowSaveBar(false);
      patchHelpdeskAdReportRamSnapshot({ activePresetId: newPreset.id });
      setPresetFeedback(
        isEn ? 'Report saved to your profile.' : 'گزارش با موفقیت در پروفایل شما ذخیره شد.'
      );
      setTimeout(() => setPresetFeedback(null), 3500);
    } else {
      setPresetFeedback(isEn ? 'Failed to save report.' : 'خطا در ذخیره‌سازی گزارش.');
      setTimeout(() => setPresetFeedback(null), 3500);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    const nextList = ram.savedPresets.filter((p) => p.id !== presetId);
    await saveAdReportPresetsFromRam(nextList);
    setConfirmDeletePresetId(null);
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

  // Toggle helpers
  const toggleDepartment = (deptKey: string) => {
    const exists = ram.selectedDepartments.includes(deptKey);
    const next = exists
      ? ram.selectedDepartments.filter((d) => d !== deptKey)
      : [...ram.selectedDepartments, deptKey];
    patchHelpdeskAdReportRamSnapshot({ selectedDepartments: next, activePresetId: null });
  };

  const toggleIncludeOu = (ouPath: string) => {
    const exists = ram.selectedOus.includes(ouPath);
    const nextOus = exists
      ? ram.selectedOus.filter((o) => o !== ouPath)
      : [...ram.selectedOus, ouPath];
    const nextExcl = ram.excludedOus.filter((o) => o !== ouPath);
    patchHelpdeskAdReportRamSnapshot({
      selectedOus: nextOus,
      excludedOus: nextExcl,
      activePresetId: null,
    });
  };

  const toggleExcludeOu = (ouPath: string) => {
    const exists = ram.excludedOus.includes(ouPath);
    const nextExcl = exists
      ? ram.excludedOus.filter((o) => o !== ouPath)
      : [...ram.excludedOus, ouPath];
    const nextOus = ram.selectedOus.filter((o) => o !== ouPath);
    patchHelpdeskAdReportRamSnapshot({
      selectedOus: nextOus,
      excludedOus: nextExcl,
      activePresetId: null,
    });
  };

  const addFilterRule = () => {
    const nextRule: AdReportFilterRule = {
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      attribute: 'department',
      operator: 'contains',
      value: '',
    };
    patchHelpdeskAdReportRamSnapshot({
      rules: [...ram.rules, nextRule],
      activePresetId: null,
    });
  };

  const updateFilterRule = (ruleId: string, patch: Partial<AdReportFilterRule>) => {
    const next = ram.rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r));
    patchHelpdeskAdReportRamSnapshot({ rules: next, activePresetId: null });
  };

  const removeFilterRule = (ruleId: string) => {
    patchHelpdeskAdReportRamSnapshot({
      rules: ram.rules.filter((r) => r.id !== ruleId),
      activePresetId: null,
    });
  };

  const toggleColumn = (colKey: string) => {
    const exists = ram.selectedColumns.includes(colKey);
    if (exists && ram.selectedColumns.length <= 1) return;
    const next = exists
      ? ram.selectedColumns.filter((c) => c !== colKey)
      : [...ram.selectedColumns, colKey];
    patchHelpdeskAdReportRamSnapshot({ selectedColumns: next });
  };

  // Export handlers (shared by ReportExportMenuButton)
  const exportTargetUsers = useMemo(() => {
    if (!ram.reportData) return [];
    return exportScope === 'full' ? ram.reportData.users : sortedUsers;
  }, [ram.reportData, exportScope, sortedUsers]);

  const buildCurrentHtmlDocument = useCallback(() => {
    if (!ram.reportData) return '';
    return buildAdCustomUserHtmlReport({
      data: ram.reportData,
      users: exportTargetUsers,
      columns: ram.selectedColumns.length > 0 ? ram.selectedColumns : DEFAULT_AD_REPORT_COLUMNS,
      catalogMap,
      reportTitle: activeReportMeta.title,
      scope: exportScope,
      filterSummaryText,
      isEn,
      isLightMode,
    });
  }, [
    ram.reportData,
    exportTargetUsers,
    ram.selectedColumns,
    catalogMap,
    activeReportMeta.title,
    exportScope,
    filterSummaryText,
    isEn,
    isLightMode,
  ]);

  const handleExportHtml = useCallback(() => {
    const html = buildCurrentHtmlDocument();
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_report_${exportScope}_${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }, [buildCurrentHtmlDocument, exportScope]);

  const handlePrintPdf = useCallback(() => {
    const html = buildCurrentHtmlDocument();
    if (!html) return;
    printHtmlViaHiddenFrame(html);
  }, [buildCurrentHtmlDocument]);

  const handleExportCsv = useCallback(() => {
    if (!ram.reportData) return;
    const cols = ram.selectedColumns.length > 0 ? ram.selectedColumns : DEFAULT_AD_REPORT_COLUMNS;
    const headers = cols.map((colKey) => {
      const meta = catalogMap[colKey];
      return escapeCsvFormulaCell(
        meta ? (isEn ? meta.labelEn : `${meta.labelFa} (${colKey})`) : colKey
      );
    });
    const rows = exportTargetUsers.map((u) =>
      cols
        .map((colKey) => escapeCsvFormulaCell(getAdReportUserFieldValueClient(u, colKey)))
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_report_${exportScope}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [ram.reportData, ram.selectedColumns, catalogMap, isEn, exportTargetUsers, exportScope]);

  const handleExportJson = useCallback(() => {
    if (!ram.reportData) return;
    const cols = ram.selectedColumns.length > 0 ? ram.selectedColumns : DEFAULT_AD_REPORT_COLUMNS;
    const payload = {
      exportedAt: new Date().toISOString(),
      reportTitle: activeReportMeta.title,
      domain: ram.reportData.domainName,
      domainController: ram.reportData.domainController,
      scope: exportScope,
      filterSummary: filterSummaryText,
      totalRecords: exportTargetUsers.length,
      selectedColumns: cols,
      users: exportTargetUsers,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_report_${exportScope}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [
    ram.reportData,
    ram.selectedColumns,
    activeReportMeta.title,
    exportScope,
    filterSummaryText,
    exportTargetUsers,
  ]);

  const exportMenuOptions = useMemo<ReportExportMenuOption[]>(
    () => [
      {
        id: 'html',
        label: isEn ? 'Interactive HTML Report' : 'گزارش تعاملی HTML',
        description: isEn
          ? 'Standalone dark/light report with KPIs, summary & filterable table'
          : 'فایل مستقل با شاخص‌های کلیدی، تفکیک واحدها و جدول قابل جستجو',
        icon: <FileCode2 className="w-4 h-4" />,
        tone: 'sky',
        badge: 'HTML',
        disabled: !ram.reportData || exportTargetUsers.length === 0,
        onSelect: handleExportHtml,
      },
      {
        id: 'csv',
        label: isEn ? 'Excel / CSV Spreadsheet' : 'فایل اکسل / CSV',
        description: isEn
          ? 'UTF-8 spreadsheet with currently selected columns & order'
          : 'خروجی استاندارد اکسل (UTF-8) دقیقاً مطابق ستون‌های انتخابی',
        icon: <FileSpreadsheet className="w-4 h-4" />,
        tone: 'emerald',
        badge: 'CSV',
        disabled: !ram.reportData || exportTargetUsers.length === 0,
        onSelect: handleExportCsv,
      },
      {
        id: 'pdf',
        label: isEn ? 'Print / Save as PDF' : 'چاپ / ذخیره PDF',
        description: isEn
          ? 'Clean formatted print layout via hidden print frame'
          : 'صفحه‌بندی تمیز و استاندارد آماده چاپ یا ذخیره PDF',
        icon: <Printer className="w-4 h-4" />,
        tone: 'violet',
        badge: 'PDF',
        disabled: !ram.reportData || exportTargetUsers.length === 0,
        onSelect: handlePrintPdf,
      },
      {
        id: 'json',
        label: isEn ? 'Full Attributes JSON' : 'داده کامل JSON',
        description: isEn
          ? 'Complete LDAP user objects & raw schema attributes for automation'
          : 'خروجی ساختاریافته JSON شامل تمام ویژگی‌های خام LDAP',
        icon: <FileJson className="w-4 h-4" />,
        tone: 'amber',
        badge: 'JSON',
        disabled: !ram.reportData || exportTargetUsers.length === 0,
        onSelect: handleExportJson,
      },
    ],
    [
      isEn,
      ram.reportData,
      exportTargetUsers.length,
      handleExportHtml,
      handleExportCsv,
      handlePrintPdf,
      handleExportJson,
    ]
  );

  // User Inspector Modal helpers
  const inspectorModalId = inspectedUser
    ? `ad-report-user-inspector-${inspectedUser.samAccountName}`
    : '';

  const openUserInspector = (u: AdReportUserRecord) => {
    setInspectedUser(u);
    setIsInspectorMinimized(false);
    setInspectorSearch('');
  };

  const closeUserInspector = useCallback(() => {
    if (inspectorModalId) undockModal(inspectorModalId);
    setInspectedUser(null);
    setIsInspectorMinimized(false);
    setIsInspectorMaximized(false);
  }, [inspectorModalId, undockModal]);

  const minimizeUserInspector = useCallback(() => {
    if (!inspectedUser) return;
    setIsInspectorMinimized(true);
    dockModal({
      id: `ad-report-user-inspector-${inspectedUser.samAccountName}`,
      title: `${isEn ? 'AD User' : 'کاربر AD'}: ${inspectedUser.samAccountName}`,
      subtitle: inspectedUser.displayName,
      accent: 'emerald',
      onRestore: () => {
        setIsInspectorMinimized(false);
        undockModal(`ad-report-user-inspector-${inspectedUser.samAccountName}`);
      },
      onClose: () => {
        setInspectedUser(null);
        setIsInspectorMinimized(false);
        setIsInspectorMaximized(false);
        undockModal(`ad-report-user-inspector-${inspectedUser.samAccountName}`);
      },
    });
  }, [inspectedUser, dockModal, undockModal, isEn]);

  useEffect(() => {
    return () => {
      if (inspectorModalId) undockModal(inspectorModalId);
    };
  }, [inspectorModalId, undockModal]);

  const handleCopyAttr = (key: string, text: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedAttrKey(key);
      setTimeout(() => setCopiedAttrKey(null), 1600);
    });
  };

  const toggleSort = (colKey: string) => {
    if (sortKey === colKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(colKey);
      setSortDir('asc');
    }
  };

  const toggleDeptSort = (key: typeof deptSortKey) => {
    if (deptSortKey === key) setDeptSortDir((p) => (p === 'asc' ? 'desc' : 'asc'));
    else {
      setDeptSortKey(key);
      setDeptSortDir(key === 'department' ? 'asc' : 'desc');
    }
  };

  const toggleOuSort = (key: typeof ouSortKey) => {
    if (ouSortKey === key) setOuSortDir((p) => (p === 'asc' ? 'desc' : 'asc'));
    else {
      setOuSortKey(key);
      setOuSortDir(key === 'ouPath' ? 'asc' : 'desc');
    }
  };

  // Surface styling tokens (crisp, single-elevation enterprise aesthetic)
  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/80 border-slate-800 text-slate-100';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/60 border-slate-800 text-slate-200';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const borderHairline = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const inputClass = isLightMode
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500'
    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400';
  const neutralBtnClass = isLightMode
    ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200';

  const visibleCols =
    ram.selectedColumns.length > 0 ? ram.selectedColumns : DEFAULT_AD_REPORT_COLUMNS;

  // Render formatted table cell value
  const renderCellValue = (user: AdReportUserRecord, colKey: string) => {
    const val = getAdReportUserFieldValueClient(user, colKey);
    if (val === undefined || val === null || val === '') {
      return <span className={textMuted}>—</span>;
    }

    if (typeof val === 'boolean') {
      if (colKey === 'accountEnabled') {
        return val ? (
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
              isLightMode ? 'text-emerald-700' : 'text-emerald-400'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {isEn ? 'Enabled' : 'فعال'}
          </span>
        ) : (
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
              isLightMode ? 'text-rose-700' : 'text-rose-400'
            }`}
          >
            <XCircle className="w-3.5 h-3.5 shrink-0" />
            {isEn ? 'Disabled' : 'غیرفعال'}
          </span>
        );
      }

      const isRiskFlag =
        colKey === 'accountLocked' ||
        colKey === 'passwordNeverExpires' ||
        colKey === 'passwordExpired' ||
        colKey === 'passwordNotRequired' ||
        colKey === 'dontRequirePreauth' ||
        colKey === 'trustedForDelegation' ||
        colKey === 'desKeyOnly' ||
        colKey === 'accountIsExpired';

      if (val) {
        return (
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold ${
              isRiskFlag
                ? isLightMode
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                : isLightMode
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            {isEn ? 'Yes' : 'بله'}
          </span>
        );
      }
      return <span className={`text-[11px] ${textMuted}`}>{isEn ? 'No' : 'خیر'}</span>;
    }

    const meta = catalogMap[colKey];
    if (meta?.valueType === 'date' && typeof val === 'string') {
      return (
        <span className="font-mono tabular-nums text-[11px] whitespace-nowrap" dir="ltr">
          {formatIsoShort(val, isEn)}
        </span>
      );
    }

    if (typeof val === 'number') {
      return (
        <span className="font-mono tabular-nums text-xs font-semibold" dir="ltr">
          {val.toLocaleString()}
        </span>
      );
    }

    if (Array.isArray(val)) {
      return (
        <span className="text-xs truncate block max-w-[240px]" title={val.join(', ')}>
          {val.join(', ')}
        </span>
      );
    }

    const strVal = String(val);
    const isMonoCol =
      colKey === 'samAccountName' ||
      colKey === 'userPrincipalName' ||
      colKey === 'mail' ||
      colKey === 'telephoneNumber' ||
      colKey === 'ipPhone' ||
      colKey === 'mobile' ||
      colKey === 'employeeID' ||
      colKey === 'ouPath';

    return (
      <span
        dir={isMonoCol ? 'ltr' : undefined}
        className={`block truncate max-w-[240px] ${
          isMonoCol ? 'font-mono text-[11.5px]' : 'text-xs'
        } ${colKey === 'displayName' ? 'font-semibold' : ''}`}
        title={strVal}
      >
        {strVal}
      </span>
    );
  };

  // Filtered catalog entries by search
  const catalogQuery = catalogSearch.trim().toLowerCase();
  const filteredCatalogByCategory = useMemo(() => {
    const map: Record<CatalogCategoryId, AdReportCatalogTemplate[]> = {
      users: [],
      passwords: [],
      logon: [],
      security: [],
      hygiene: [],
    };
    for (const tpl of AD_REPORT_CATALOG) {
      if (catalogQuery) {
        const hay = `${tpl.titleEn} ${tpl.titleFa} ${tpl.descEn} ${tpl.descFa}`.toLowerCase();
        if (!hay.includes(catalogQuery)) continue;
      }
      map[tpl.category].push(tpl);
    }
    return map;
  }, [catalogQuery]);

  const filteredSavedPresets = useMemo(() => {
    if (!catalogQuery) return ram.savedPresets;
    return ram.savedPresets.filter((p) => p.name.toLowerCase().includes(catalogQuery));
  }, [ram.savedPresets, catalogQuery]);

  // Access denied view
  if (!hasAccess) {
    return (
      <div className={`rounded-2xl border p-8 text-center ${surfaceBg}`}>
        <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" />
        <h2 className="text-base font-bold">
          {isEn ? 'Access Restricted' : 'عدم دسترسی به گزارش‌ساز اکتیو دایرکتوری'}
        </h2>
        <p className={`text-xs mt-1.5 ${textMuted}`}>
          {isEn
            ? 'Your current Access Policy does not permit Active Directory Reporting.'
            : 'پالیسی دسترسی فعلی شما مجوز مشاهده گزارش‌ساز سفارشی اکتیو دایرکتوری را ندارد.'}
        </p>
      </div>
    );
  }

  // Inspector attributes list
  const inspectorRows = useMemo(() => {
    if (!inspectedUser) return [];
    const seen = new Set<string>();
    const list: Array<{ key: string; label: string; category: string; value: string; empty: boolean }> =
      [];

    for (const meta of catalogList) {
      seen.add(meta.key.toLowerCase());
      const raw = getAdReportUserFieldValueClient(inspectedUser, meta.key);
      const empty =
        raw === undefined ||
        raw === null ||
        raw === '' ||
        (Array.isArray(raw) && raw.length === 0);
      const formatted = empty
        ? ''
        : typeof raw === 'boolean'
          ? raw
            ? isEn
              ? 'Yes (true)'
              : 'بله (true)'
            : isEn
              ? 'No (false)'
              : 'خیر (false)'
          : Array.isArray(raw)
            ? raw.join(', ')
            : meta.valueType === 'date'
              ? formatIsoShort(String(raw), isEn)
              : String(raw);
      list.push({
        key: meta.key,
        label: isEn ? meta.labelEn : meta.labelFa,
        category: CATEGORY_LABELS[meta.category]?.[isEn ? 'en' : 'fa'] || meta.category,
        value: formatted,
        empty,
      });
    }

    for (const [k, v] of Object.entries(inspectedUser.attributes || {})) {
      if (seen.has(k.toLowerCase())) continue;
      const empty = !v || !String(v).trim();
      list.push({
        key: k,
        label: k,
        category: isEn ? 'Raw LDAP Schema' : 'ویژگی خام LDAP',
        value: String(v || ''),
        empty,
      });
    }

    const q = inspectorSearch.trim().toLowerCase();
    return list.filter((row) => {
      if (!inspectorShowEmpty && row.empty) return false;
      if (!q) return true;
      return (
        row.key.toLowerCase().includes(q) ||
        row.label.toLowerCase().includes(q) ||
        row.value.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q)
      );
    });
  }, [inspectedUser, catalogList, inspectorSearch, inspectorShowEmpty, isEn]);

  return (
    <div className="space-y-4 pb-6" dir={isEn ? 'ltr' : 'rtl'}>
      {/* ====================================================================
          TOP WORKSPACE HEADER (Rule #23: Full-width title + metadata on top,
          dedicated action toolbar underneath a hairline divider)
      ==================================================================== */}
      <div className={`rounded-2xl border p-4 sm:p-5 ${surfaceBg}`}>
        {/* Row 1: Full-width Header & Inline Metadata */}
        <div className="flex flex-col gap-2">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                isLightMode
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
              }`}
            >
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-tight">
                  {isEn
                    ? 'Active Directory Report Center'
                    : 'مرکز گزارش‌گیری اکتیو دایرکتوری'}
                </h1>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  title={
                    isEn
                      ? 'Enterprise Active Directory Report Builder'
                      : 'مرکز گزارش‌گیری سازمانی اکتیو دایرکتوری'
                  }
                  infoWhatEn="Provides 30+ ADManager-style built-in User, Password, Logon, Security, and Directory Hygiene reports plus custom AND/OR rule filtering and full LDAP schema column selection."
                  infoWhatFa="بیش از ۳۰ گزارش آماده و تخصصی در دسته‌های کاربری، رمز عبور، فعالیت لاگین، امنیت و کیفیت اطلاعات به همراه فیلترساز پیشرفته، تفکیک OU/واحد و خروجی چندفرمته ارائه می‌دهد."
                  infoWhyEn="Eliminates manual PowerShell scripts and lets admins audit stale accounts, password risks, locked users, and directory completeness from a single console."
                  infoWhyFa="نیاز به اسکریپت‌های دستی PowerShell را برطرف کرده و ممیزی حساب‌های راکد، ریسک‌های امنیتی، رمزهای بدون انقضا و دفترچه تلفن پرسنل را در چند ثانیه انجام می‌دهد."
                  infoExampleEn="Run Live AD Scan -> select 'Password Never Expires' -> Export HTML or Excel CSV."
                  infoExampleFa="اجرای اسکن زنده AD -> انتخاب گزارش «رمزهای بدون انقضا» -> دریافت خروجی HTML، اکسل یا PDF."
                />
              </div>
              <p className={`text-xs mt-0.5 leading-relaxed ${textMuted}`}>
                {isEn
                  ? 'Live LDAP reporting console for user audits, password compliance, logon activity, Kerberos risks, and custom schema exports.'
                  : 'کنسول تخصصی گزارش‌گیری زنده از Active Directory شامل گزارش‌های آماده کاربری، رمز عبور، فعالیت ورود، ممیزی امنیتی و خروجی‌های استاندارد.'}
              </p>
            </div>
          </div>

          {/* Unboxed Inline Metadata Strip (Zero-Pill Discipline) */}
          <div
            className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] ps-13 ${textMuted}`}
          >
            {ram.reportData ? (
              <>
                <span>
                  {isEn ? 'Domain' : 'دامین'}:{' '}
                  <strong
                    className={`font-mono ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}
                    dir="ltr"
                  >
                    {ram.reportData.domainName || '—'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  DC:{' '}
                  <strong
                    className={`font-mono ${isLightMode ? 'text-slate-800' : 'text-slate-200'}`}
                    dir="ltr"
                  >
                    {ram.reportData.domainController || 'Auto'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono uppercase" dir="ltr">
                  {ram.reportData.protocolUsed || ram.ldapProtocol}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {isEn ? 'Scanned' : 'اسکن‌شده'}:{' '}
                  <strong className={isLightMode ? 'text-slate-800' : 'text-slate-200'}>
                    {ram.reportData.users.length.toLocaleString()}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums" dir="ltr">
                  {formatIsoShort(ram.reportData.generatedAt, isEn)}
                </span>
              </>
            ) : (
              <span>
                {isEn
                  ? `Target DC: ${ram.domainController || panelAdConfig?.serverUrl || 'Default Panel AD Config'} · Click Run Live AD Scan to load directory objects into RAM.`
                  : `دامین کنترلر هدف: ${ram.domainController || panelAdConfig?.serverUrl || 'تنظیمات پیش‌فرض پنل'} · برای بارگذاری کاربران در حافظه روی «اجرای اسکن زنده AD» کلیک کنید.`}
              </span>
            )}
          </div>
        </div>

        {/* Row 2: Dedicated Action Toolbar Underneath Divider */}
        <div className={`mt-3.5 pt-3 border-t ${borderHairline} flex flex-wrap items-center gap-2`}>
          <button
            type="button"
            disabled={ram.loading}
            onClick={() => void runAdReportScanFromRam()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition-colors disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0"
          >
            {ram.loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {ram.loading
                ? isEn
                  ? 'Scanning AD...'
                  : 'در حال اسکن AD...'
                : ram.reportData
                  ? isEn
                    ? 'Refresh AD Scan'
                    : 'بروزرسانی اسکن AD'
                  : isEn
                    ? 'Run Live AD Scan'
                    : 'اجرای اسکن زنده AD'}
            </span>
          </button>

          {/* Unified Imagicle-Style Export Menu Button */}
          <ReportExportMenuButton
            label={isEn ? 'Export' : 'خروجی'}
            menuTitle={isEn ? 'Select Export Format' : 'انتخاب نوع خروجی گزارش'}
            statusBadge={
              ram.reportData
                ? `${exportTargetUsers.length.toLocaleString()} ${isEn ? 'rows' : 'ردیف'}`
                : undefined
            }
            isLightMode={isLightMode}
            isRtl={!isEn}
            disabled={!ram.reportData || ram.reportData.users.length === 0}
            scopeLabel={isEn ? 'Export Scope' : 'محدوده خروجی'}
            scopeOptions={
              ram.reportData
                ? [
                    {
                      id: 'filtered',
                      label: isEn ? 'Filtered' : 'فیلترشده',
                      count: sortedUsers.length,
                    },
                    {
                      id: 'full',
                      label: isEn ? 'All Users' : 'همه کاربران',
                      count: ram.reportData.users.length,
                    },
                  ]
                : undefined
            }
            activeScopeId={exportScope}
            onScopeChange={(id) => setExportScope(id === 'full' ? 'full' : 'filtered')}
            options={exportMenuOptions}
            footerNote={
              isEn
                ? `Exports include ${visibleCols.length} selected columns in current sort order.`
                : `خروجی شامل ${visibleCols.length} ستون انتخابی و مطابق مرتب‌سازی فعلی است.`
            }
            align="start"
          />

          <button
            type="button"
            onClick={() =>
              setActiveDrawer((prev) => (prev === 'connection' ? 'none' : 'connection'))
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              activeDrawer === 'connection'
                ? isLightMode
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                  : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                : neutralBtnClass
            }`}
          >
            <Server className="w-3.5 h-3.5 shrink-0" />
            <span>{isEn ? 'Connection & Schema' : 'اتصال و اسکیما'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSaveBar((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              showSaveBar
                ? isLightMode
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : neutralBtnClass
            }`}
          >
            <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
            <span>{isEn ? 'Save Report' : 'ذخیره گزارش'}</span>
          </button>

          {(activeFilterCount > 0 || searchQuery.trim()) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${neutralBtnClass}`}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'Reset Filters' : 'بازنشانی فیلترها'}</span>
            </button>
          )}

          {ram.reportData && (
            <button
              type="button"
              onClick={() => wipeHelpdeskAdReportRamSession()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                isLightMode
                  ? 'bg-white hover:bg-rose-50 border-slate-300 hover:border-rose-300 text-slate-700 hover:text-rose-700'
                  : 'bg-slate-900 hover:bg-rose-950/40 border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300'
              }`}
            >
              <Eraser className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'Clear RAM' : 'پاک‌سازی حافظه'}</span>
            </button>
          )}

          {/* Mobile/Tablet Catalog Toggle */}
          <button
            type="button"
            onClick={() => setMobileCatalogOpen((p) => !p)}
            className={`lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ms-auto ${neutralBtnClass}`}
          >
            <PanelLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{isEn ? 'Report Catalog' : 'فهرست گزارش‌ها'}</span>
          </button>
        </div>

        {/* Inline Save Report Bar (On-demand) */}
        {showSaveBar && (
          <div
            className={`mt-3 p-3 rounded-xl border flex flex-wrap items-center gap-2 ${subSurfaceBg}`}
          >
            <BookmarkCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <input
              type="text"
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSavePreset();
              }}
              placeholder={
                isEn
                  ? 'Enter report name (e.g. Finance Inactive Users)...'
                  : 'نام گزارش سفارشی را وارد کنید (مثلاً کاربران راکد مالی)...'
              }
              className={`flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
            />
            <button
              type="button"
              disabled={ram.savingPreset || !presetNameInput.trim()}
              onClick={() => void handleSavePreset()}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {ram.savingPreset
                ? isEn
                  ? 'Saving...'
                  : 'در حال ذخیره...'
                : isEn
                  ? 'Save to Profile'
                  : 'ذخیره در پروفایل'}
            </button>
            <button
              type="button"
              onClick={() => setShowSaveBar(false)}
              className={`p-1.5 rounded-lg border ${neutralBtnClass}`}
              aria-label={isEn ? 'Close' : 'بستن'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {presetFeedback && (
          <div
            className={`mt-3 px-3 py-2 rounded-xl border text-xs font-semibold ${
              isLightMode
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            {presetFeedback}
          </div>
        )}

        {/* Collapsible Connection & Schema Configuration Drawer */}
        {activeDrawer === 'connection' && (
          <div className={`mt-3 p-4 rounded-xl border space-y-3 ${subSurfaceBg}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Server className="w-4 h-4 text-indigo-500" />
                <span>
                  {isEn
                    ? 'LDAP Connection & Schema Extraction Settings'
                    : 'تنظیمات اتصال LDAP و استخراج ویژگی‌های اسکیما'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className={`p-1 rounded-lg border ${neutralBtnClass}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Domain Controller (Optional Override)' : 'دامین کنترلر (اختیاری)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={ram.domainController}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({ domainController: e.target.value })
                  }
                  placeholder={panelAdConfig?.serverUrl || 'dc01.corp.local'}
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputClass}`}
                />
              </div>

              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'LDAP Protocol' : 'پروتکل LDAP'}
                </label>
                <select
                  value={ram.ldapProtocol}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({
                      ldapProtocol: e.target.value as 'auto' | 'ldaps' | 'ldap',
                    })
                  }
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
                >
                  <option value="auto">
                    {isEn ? 'Auto (LDAPS -> LDAP fallback)' : 'خودکار (ابتدا LDAPS سپس LDAP)'}
                  </option>
                  <option value="ldaps">LDAPS (636 / TLS)</option>
                  <option value="ldap">LDAP (389)</option>
                </select>
              </div>

              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                  {isEn ? 'Extra Custom LDAP Attributes' : 'ویژگی‌های سفارشی اضافی LDAP'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={ram.extraAttributesText}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({ extraAttributesText: e.target.value })
                  }
                  placeholder="extensionAttribute1, employeeNumber"
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputClass}`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ram.excludeComputerAccounts}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({ excludeComputerAccounts: e.target.checked })
                  }
                  className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span>{isEn ? 'Exclude computer accounts ($)' : 'حذف حساب‌های کامپیوتر ($)'}</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ram.excludeSystemAccounts}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({ excludeSystemAccounts: e.target.checked })
                  }
                  className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span>{isEn ? 'Exclude built-in system accounts' : 'حذف حساب‌های سیستمی'}</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ram.includeAllSchemaAttributes}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({
                      includeAllSchemaAttributes: e.target.checked,
                    })
                  }
                  className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  {isEn ? 'Extract all raw schema attributes (*)' : 'استخراج کامل اسکیما (*)'}
                </span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ram.useCustomAdminCreds}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({ useCustomAdminCreds: e.target.checked })
                  }
                  className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span>{isEn ? 'Use custom bind credentials' : 'استفاده از احراز هویت سفارشی'}</span>
              </label>
            </div>

            {ram.useCustomAdminCreds && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <input
                  type="text"
                  dir="ltr"
                  value={ram.adminUsername}
                  onChange={(e) =>
                    patchHelpdeskAdReportRamSnapshot({ adminUsername: e.target.value })
                  }
                  placeholder={isEn ? 'DOMAIN\\admin or admin@domain' : 'نام کاربری (DOMAIN\\admin)'}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputClass}`}
                />
                <div className="relative">
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={ram.adminPassword}
                    onChange={(e) =>
                      patchHelpdeskAdReportRamSnapshot({ adminPassword: e.target.value })
                    }
                    placeholder={isEn ? 'Password (RAM only)' : 'رمز عبور (فقط در RAM)'}
                    className={`w-full px-3 py-1.5 pe-9 rounded-lg border text-xs font-mono outline-none ${inputClass}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((p) => !p)}
                    className={`absolute inset-y-0 end-2 flex items-center ${textMuted}`}
                  >
                    {showAdminPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Error Alert */}
        {(ram.error || ram.errorFa) && (
          <div
            className={`mt-3 p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <div className="min-w-0 flex-1">
              <div className="font-bold">{isEn ? 'AD Scan Error' : 'خطا در اسکن اکتیو دایرکتوری'}</div>
              <div className="mt-0.5 break-words">{isEn ? ram.error : ram.errorFa || ram.error}</div>
            </div>
          </div>
        )}
      </div>

      {/* ====================================================================
          2-PANE ADMANAGER PLUS WORKSPACE
          Left/Start: Categorized Report Catalog Tree (284px sticky)
          Right/End: KPI Strip + Compact Toolbar + On-Demand Drawers + Data Grid
      ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-[284px_minmax(0,1fr)] gap-4 items-start">
        {/* LEFT/START PANE: ADManager Plus Report Catalog */}
        <aside
          className={`${
            mobileCatalogOpen ? 'block' : 'hidden lg:block'
          } rounded-2xl border lg:sticky lg:top-4 overflow-hidden ${surfaceBg}`}
        >
          {/* Catalog Header & Search */}
          <div className={`p-3 border-b ${borderHairline}`}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold">
                {isEn ? 'AD Report Catalog' : 'فهرست گزارش‌های AD'}
              </span>
              <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                {AD_REPORT_CATALOG.length + ram.savedPresets.length}
              </span>
            </div>
            <div className="relative">
              <Search
                className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 ${textMuted}`}
              />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder={isEn ? 'Filter reports...' : 'جستجو در گزارش‌ها...'}
                className={`w-full ps-8 pe-7 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
              />
              {catalogSearch && (
                <button
                  type="button"
                  onClick={() => setCatalogSearch('')}
                  className={`absolute top-1/2 -translate-y-1/2 end-2 ${textMuted}`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Categorized Report Tree */}
          <div className="max-h-[calc(100vh-220px)] overflow-y-auto p-2 space-y-1.5">
            {CATALOG_CATEGORIES.map((cat) => {
              const items = filteredCatalogByCategory[cat.id];
              if (items.length === 0) return null;
              const CatIcon = cat.icon;
              const isCollapsed = Boolean(collapsedCategories[cat.id]) && !catalogQuery;

              return (
                <div key={cat.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedCategories((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                    }
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer ${
                      isLightMode
                        ? 'text-slate-600 hover:bg-slate-100'
                        : 'text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0 truncate">
                      <CatIcon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{isEn ? cat.labelEn : cat.labelFa}</span>
                    </span>
                    {isCollapsed ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    ) : (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    )}
                  </button>

                  {!isCollapsed && (
                    <div className="mt-0.5 space-y-0.5 ps-1">
                      {items.map((tpl) => {
                        const active = ram.activePresetId === tpl.id;
                        const count = templateMatchCounts[tpl.id];
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => applyCatalogTemplate(tpl)}
                            title={isEn ? tpl.descEn : tpl.descFa}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-start text-xs transition-colors cursor-pointer ${
                              active
                                ? isLightMode
                                  ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                                  : 'bg-indigo-600 text-white font-semibold'
                                : isLightMode
                                  ? 'text-slate-700 hover:bg-slate-100'
                                  : 'text-slate-300 hover:bg-slate-800/70'
                            }`}
                          >
                            <span className="truncate">{isEn ? tpl.titleEn : tpl.titleFa}</span>
                            {typeof count === 'number' && (
                              <span
                                className={`font-mono tabular-nums text-[10px] shrink-0 ${
                                  active
                                    ? 'text-indigo-100'
                                    : count > 0
                                      ? isLightMode
                                        ? 'text-slate-500'
                                        : 'text-slate-400'
                                      : 'opacity-40'
                                }`}
                              >
                                {count.toLocaleString()}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Saved Reports Section */}
            <div className={`pt-2 mt-2 border-t ${borderHairline}`}>
              <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                <span className="flex items-center gap-1.5">
                  <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'My Saved Reports' : 'گزارش‌های ذخیره‌شده من'}</span>
                </span>
                <span className="font-mono tabular-nums text-[10px]">{ram.savedPresets.length}</span>
              </div>

              {filteredSavedPresets.length === 0 ? (
                <p className={`px-2.5 py-2 text-[11px] ${textMuted}`}>
                  {isEn
                    ? 'No saved custom reports yet. Use Save Report above.'
                    : 'هنوز گزارش سفارشی ذخیره نشده است.'}
                </p>
              ) : (
                <div className="space-y-0.5 mt-0.5 ps-1">
                  {filteredSavedPresets.map((preset) => {
                    const active = ram.activePresetId === preset.id;
                    const confirming = confirmDeletePresetId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition-colors ${
                          active
                            ? 'bg-emerald-600 text-white font-semibold'
                            : isLightMode
                              ? 'text-slate-700 hover:bg-slate-100'
                              : 'text-slate-300 hover:bg-slate-800/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => applySavedPreset(preset)}
                          className="flex-1 min-w-0 text-start truncate py-0.5 cursor-pointer"
                        >
                          {preset.name}
                        </button>
                        {confirming ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleDeletePreset(preset.id)}
                              title={isEn ? 'Confirm delete' : 'تأیید حذف'}
                              className="p-1 rounded bg-rose-600 text-white hover:bg-rose-500 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePresetId(null)}
                              title={isEn ? 'Cancel' : 'انصراف'}
                              className="p-1 rounded bg-slate-600 text-white hover:bg-slate-500 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePresetId(preset.id)}
                            title={isEn ? 'Delete report' : 'حذف گزارش'}
                            className={`p-1 rounded opacity-60 hover:opacity-100 cursor-pointer ${
                              active ? 'text-white' : 'hover:text-rose-500'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT/END PANE: Main Report Workspace */}
        <section className="min-w-0 space-y-3">
          {/* Active Report Summary + 5-Column Hairline KPI Strip */}
          <div className={`rounded-2xl border overflow-hidden ${surfaceBg}`}>
            <div className={`px-4 py-3 border-b ${borderHairline} flex flex-col gap-1`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold truncate">
                  {activeReportMeta.title}
                </h2>
                {ram.reportData && (
                  <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                    {kpiStats.matched.toLocaleString()} / {kpiStats.totalAll.toLocaleString()} (
                    {kpiStats.matchPct}%)
                  </span>
                )}
              </div>
              <p className={`text-xs ${textMuted}`}>{activeReportMeta.description}</p>
            </div>

            {ram.reportData && (
              <div
                className={`grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x ${
                  isEn ? '' : 'sm:divide-x-reverse'
                } ${isLightMode ? 'divide-slate-200' : 'divide-slate-800'}`}
              >
                <div className="px-4 py-3">
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Matched Users' : 'کاربران مطابق گزارش'}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-lg font-bold font-mono tabular-nums">
                      {kpiStats.matched.toLocaleString()}
                    </span>
                    <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                      ({kpiStats.matchPct}%)
                    </span>
                  </div>
                </div>

                <div className="px-4 py-3">
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Enabled / Disabled' : 'فعال / غیرفعال'}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span
                      className={`text-lg font-bold ${
                        isLightMode ? 'text-emerald-700' : 'text-emerald-400'
                      }`}
                    >
                      {kpiStats.enabled.toLocaleString()}
                    </span>
                    <span className={`text-xs ${textMuted}`}>/</span>
                    <span
                      className={`text-sm font-bold ${
                        isLightMode ? 'text-rose-700' : 'text-rose-400'
                      }`}
                    >
                      {kpiStats.disabled.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="px-4 py-3">
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Pwd Never Expires' : 'رمز بدون انقضا'}
                  </div>
                  <div
                    className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                      kpiStats.pwdNeverExpires > 0
                        ? isLightMode
                          ? 'text-amber-700'
                          : 'text-amber-400'
                        : ''
                    }`}
                  >
                    {kpiStats.pwdNeverExpires.toLocaleString()}
                  </div>
                </div>

                <div className="px-4 py-3">
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Locked / Never Logon' : 'قفل / بدون ورود'}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span
                      className={`text-lg font-bold ${
                        kpiStats.locked > 0
                          ? isLightMode
                            ? 'text-rose-700'
                            : 'text-rose-400'
                          : ''
                      }`}
                    >
                      {kpiStats.locked.toLocaleString()}
                    </span>
                    <span className={`text-xs ${textMuted}`}>/</span>
                    <span className="text-sm font-semibold">
                      {kpiStats.neverLoggedOn.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="px-4 py-3 col-span-2 sm:col-span-1">
                  <div className={`text-[11px] font-medium ${textMuted}`}>
                    {isEn ? 'Depts / OUs' : 'واحدها / OU'}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span className="text-lg font-bold">{kpiStats.deptCount.toLocaleString()}</span>
                    <span className={`text-xs ${textMuted}`}>/</span>
                    <span className="text-sm font-semibold">
                      {kpiStats.ouCount.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Empty State Before First Live Scan */}
          {!ram.reportData ? (
            <div className={`rounded-2xl border p-8 sm:p-12 text-center ${surfaceBg}`}>
              <div
                className={`w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center border ${
                  isLightMode
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                    : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                }`}
              >
                <FileSpreadsheet className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold">
                {isEn
                  ? 'Ready to Scan Active Directory'
                  : 'آماده برای اجرای اسکن زنده اکتیو دایرکتوری'}
              </h3>
              <p className={`text-xs mt-1.5 max-w-lg mx-auto leading-relaxed ${textMuted}`}>
                {isEn
                  ? 'Run a live LDAP scan to populate all 30+ ADManager-style user, password, logon, and security reports instantly in RAM with zero database overhead.'
                  : 'با یک کلیک اسکن زنده LDAP را اجرا کنید تا بیش از ۳۰ گزارش تخصصی کاربران، رمز عبور، فعالیت ورود، امنیت و دفترچه تلفن به‌صورت آنی و دقیق آماده شوند.'}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  disabled={ram.loading}
                  onClick={() => void runAdReportScanFromRam()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-55"
                >
                  {ram.loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>
                    {ram.loading
                      ? isEn
                        ? 'Scanning Directory...'
                        : 'در حال اسکن اکتیو دایرکتوری...'
                      : isEn
                        ? 'Run Live AD Scan'
                        : 'اجرای اسکن زنده AD'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('connection')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${neutralBtnClass}`}
                >
                  <Server className="w-4 h-4" />
                  <span>{isEn ? 'Configure DC / Credentials' : 'تنظیم دامین کنترلر'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Compact Workspace Toolbar + On-Demand Drawers */}
              <div className={`rounded-2xl border p-3 space-y-3 ${surfaceBg}`}>
                <div className="flex flex-wrap items-center gap-2">
                  {/* View Switcher Segmented Control */}
                  <div
                    className={`inline-flex items-center p-1 rounded-xl border ${
                      isLightMode
                        ? 'bg-slate-100 border-slate-200'
                        : 'bg-slate-950 border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveView('users')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        activeView === 'users'
                          ? isLightMode
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'bg-slate-800 text-white'
                          : isLightMode
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Users' : 'کاربران'}</span>
                      <span className="font-mono tabular-nums text-[10px] opacity-75">
                        ({sortedUsers.length.toLocaleString()})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveView('departments')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        activeView === 'departments'
                          ? isLightMode
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'bg-slate-800 text-white'
                          : isLightMode
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Departments' : 'واحدها'}</span>
                      <span className="font-mono tabular-nums text-[10px] opacity-75">
                        ({departmentRows.length})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveView('ous')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        activeView === 'ous'
                          ? isLightMode
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'bg-slate-800 text-white'
                          : isLightMode
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <FolderTree className="w-3.5 h-3.5" />
                      <span>{isEn ? 'OUs' : 'ساختار OU'}</span>
                      <span className="font-mono tabular-nums text-[10px] opacity-75">
                        ({ouRows.length})
                      </span>
                    </button>
                  </div>

                  {/* Instant Search Box */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search
                      className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 ${textMuted}`}
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Search name, username, email, phone, extension, OU...'
                          : 'جستجو در نام، یوزرنیم، ایمیل، تلفن، داخلی، واحد، OU...'
                      }
                      className={`w-full ps-8 pe-8 py-1.5 rounded-xl border text-xs outline-none ${inputClass}`}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className={`absolute top-1/2 -translate-y-1/2 end-2.5 ${textMuted}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* On-demand Filters & Rules Drawer Button */}
                  <button
                    type="button"
                    onClick={() =>
                      setActiveDrawer((prev) => (prev === 'filters' ? 'none' : 'filters'))
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      activeDrawer === 'filters' || activeFilterCount > 0
                        ? isLightMode
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                          : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                        : neutralBtnClass
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Filters & Rules' : 'فیلترها و قوانین'}</span>
                    {activeFilterCount > 0 && (
                      <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  {/* On-demand Columns Drawer Button */}
                  <button
                    type="button"
                    onClick={() =>
                      setActiveDrawer((prev) => (prev === 'columns' ? 'none' : 'columns'))
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      activeDrawer === 'columns'
                        ? isLightMode
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                          : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                        : neutralBtnClass
                    }`}
                  >
                    <Columns3 className="w-3.5 h-3.5" />
                    <span>
                      {isEn ? 'Columns' : 'ستون‌ها'} ({visibleCols.length})
                    </span>
                  </button>
                </div>

                {/* Active Filter Chips Strip */}
                {activeFilterCount > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {ram.accountStatus !== 'all' && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium ${
                          isLightMode
                            ? 'bg-slate-100 border-slate-200 text-slate-800'
                            : 'bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        <span>
                          {isEn ? 'Status' : 'وضعیت'}: {ram.accountStatus}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patchHelpdeskAdReportRamSnapshot({
                              accountStatus: 'all',
                              activePresetId: null,
                            })
                          }
                          className="hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}

                    {ram.selectedDepartments.map((d) => (
                      <span
                        key={`dept-${d}`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium ${
                          isLightMode
                            ? 'bg-sky-50 border-sky-200 text-sky-800'
                            : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                        }`}
                      >
                        <span>
                          {isEn ? 'Dept' : 'واحد'}:{' '}
                          {d === '__empty__' ? (isEn ? 'No Dept' : 'بدون واحد') : d}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleDepartment(d)}
                          className="hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}

                    {ram.selectedOus.map((ou) => (
                      <span
                        key={`ou-in-${ou}`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium ${
                          isLightMode
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        }`}
                      >
                        <span className="font-mono max-w-[180px] truncate" dir="ltr" title={ou}>
                          + {ou}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleIncludeOu(ou)}
                          className="hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}

                    {ram.excludedOus.map((ou) => (
                      <span
                        key={`ou-ex-${ou}`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium ${
                          isLightMode
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                        }`}
                      >
                        <span className="font-mono max-w-[180px] truncate" dir="ltr" title={ou}>
                          - {ou}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleExcludeOu(ou)}
                          className="hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}

                    {ram.rules.map((rule) => {
                      const meta = catalogMap[rule.attribute];
                      const label = meta ? (isEn ? meta.labelEn : meta.labelFa) : rule.attribute;
                      return (
                        <span
                          key={rule.id}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium ${
                            isLightMode
                              ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                              : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                          }`}
                        >
                          <span>
                            {label} {rule.operator}
                            {rule.value ? ` "${rule.value}"` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFilterRule(rule.id)}
                            className="hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* SLIDE-DOWN DRAWER 1: Filters & Rules */}
                {activeDrawer === 'filters' && (
                  <div className={`p-3.5 rounded-xl border space-y-3 ${subSurfaceBg}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(
                          [
                            {
                              id: 'scope',
                              en: `Status & Departments (${ram.selectedDepartments.length})`,
                              fa: `وضعیت و واحدها (${ram.selectedDepartments.length})`,
                            },
                            {
                              id: 'ous',
                              en: `Include / Exclude OUs (${ram.selectedOus.length + ram.excludedOus.length})`,
                              fa: `انتخاب / حذف OU (${ram.selectedOus.length + ram.excludedOus.length})`,
                            },
                            {
                              id: 'rules',
                              en: `Attribute Rules (${ram.rules.length})`,
                              fa: `قوانین ویژگی‌ها (${ram.rules.length})`,
                            },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setFilterDrawerTab(tab.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              filterDrawerTab === tab.id
                                ? 'bg-indigo-600 text-white'
                                : isLightMode
                                  ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {isEn ? tab.en : tab.fa}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveDrawer('none')}
                        className={`p-1.5 rounded-lg border ${neutralBtnClass}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Tab: Status & Departments */}
                    {filterDrawerTab === 'scope' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-xs font-semibold ${textMuted}`}>
                            {isEn ? 'Account Status:' : 'وضعیت حساب:'}
                          </span>
                          {(
                            [
                              { id: 'all', en: 'All', fa: 'همه' },
                              { id: 'enabled', en: 'Enabled', fa: 'فعال' },
                              { id: 'disabled', en: 'Disabled', fa: 'غیرفعال' },
                              { id: 'locked', en: 'Locked Out', fa: 'قفل‌شده' },
                            ] as const
                          ).map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() =>
                                patchHelpdeskAdReportRamSnapshot({
                                  accountStatus: st.id,
                                  activePresetId: null,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                ram.accountStatus === st.id
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : neutralBtnClass
                              }`}
                            >
                              {isEn ? st.en : st.fa}
                            </button>
                          ))}
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={deptSearch}
                              onChange={(e) => setDeptSearch(e.target.value)}
                              placeholder={
                                isEn ? 'Search departments...' : 'جستجو در واحدهای سازمانی...'
                              }
                              className={`w-full max-w-xs px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
                            />
                            {ram.selectedDepartments.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  patchHelpdeskAdReportRamSnapshot({
                                    selectedDepartments: [],
                                    activePresetId: null,
                                  })
                                }
                                className="text-xs text-rose-500 hover:underline cursor-pointer"
                              >
                                {isEn ? 'Clear Departments' : 'پاک کردن انتخاب‌ها'}
                              </button>
                            )}
                          </div>
                          <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                            {allFacetDepts
                              .filter(
                                (d) =>
                                  !deptSearch.trim() ||
                                  d.label.toLowerCase().includes(deptSearch.trim().toLowerCase())
                              )
                              .map((dept) => {
                                const checked = ram.selectedDepartments.includes(dept.key);
                                return (
                                  <label
                                    key={dept.key}
                                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                      checked
                                        ? isLightMode
                                          ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                                          : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200'
                                        : isLightMode
                                          ? 'bg-white border-slate-200 hover:bg-slate-50'
                                          : 'bg-slate-900 border-slate-800 hover:bg-slate-800/70'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleDepartment(dept.key)}
                                        className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                                      />
                                      <span className="truncate">{dept.label}</span>
                                    </span>
                                    <span className={`font-mono tabular-nums text-[10px] ${textMuted}`}>
                                      {dept.count}
                                    </span>
                                  </label>
                                );
                              })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tab: Include / Exclude OUs */}
                    {filterDrawerTab === 'ous' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <input
                            type="text"
                            dir="ltr"
                            value={ouSearch}
                            onChange={(e) => setOuSearch(e.target.value)}
                            placeholder={isEn ? 'Filter OU path...' : 'جستجو در مسیر OU...'}
                            className={`w-full max-w-sm px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputClass}`}
                          />
                          {(ram.selectedOus.length > 0 || ram.excludedOus.length > 0) && (
                            <button
                              type="button"
                              onClick={() =>
                                patchHelpdeskAdReportRamSnapshot({
                                  selectedOus: [],
                                  excludedOus: [],
                                  activePresetId: null,
                                })
                              }
                              className="text-xs text-rose-500 hover:underline cursor-pointer"
                            >
                              {isEn ? 'Clear OU Filters' : 'پاک کردن فیلتر OU'}
                            </button>
                          )}
                        </div>
                        <div className="max-h-52 overflow-y-auto space-y-1">
                          {allFacetOus
                            .filter(
                              (o) =>
                                !ouSearch.trim() ||
                                o.ouPath.toLowerCase().includes(ouSearch.trim().toLowerCase())
                            )
                            .map((ou) => {
                              const isInc = ram.selectedOus.includes(ou.ouPath);
                              const isExc = ram.excludedOus.includes(ou.ouPath);
                              return (
                                <div
                                  key={ou.ouPath}
                                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                                    isLightMode
                                      ? 'bg-white border-slate-200'
                                      : 'bg-slate-900 border-slate-800'
                                  }`}
                                >
                                  <span
                                    className="font-mono text-[11px] truncate flex-1 min-w-0"
                                    dir="ltr"
                                    title={ou.ouPath}
                                  >
                                    {ou.ouPath}
                                  </span>
                                  <span className={`font-mono tabular-nums text-[10px] ${textMuted}`}>
                                    ({ou.count})
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => toggleIncludeOu(ou.ouPath)}
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                        isInc
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : neutralBtnClass
                                      }`}
                                    >
                                      {isEn ? 'Include' : 'شامل'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleExcludeOu(ou.ouPath)}
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                        isExc
                                          ? 'bg-rose-600 border-rose-600 text-white'
                                          : neutralBtnClass
                                      }`}
                                    >
                                      {isEn ? 'Exclude' : 'حذف'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {/* Tab: Attribute Rules (AND / OR) */}
                    {filterDrawerTab === 'rules' && (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-semibold ${textMuted}`}>
                              {isEn ? 'Match Logic:' : 'منطق ترکیب:'}
                            </span>
                            <div className="inline-flex rounded-lg border overflow-hidden border-slate-300 dark:border-slate-700">
                              {(['AND', 'OR'] as const).map((logic) => (
                                <button
                                  key={logic}
                                  type="button"
                                  onClick={() =>
                                    patchHelpdeskAdReportRamSnapshot({
                                      filterLogic: logic,
                                      activePresetId: null,
                                    })
                                  }
                                  className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                    ram.filterLogic === logic
                                      ? 'bg-indigo-600 text-white'
                                      : isLightMode
                                        ? 'bg-white text-slate-700'
                                        : 'bg-slate-900 text-slate-300'
                                  }`}
                                >
                                  {logic}
                                </button>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={addFilterRule}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Add Rule' : 'افزودن شرط'}</span>
                          </button>
                        </div>

                        {ram.rules.length === 0 ? (
                          <p className={`text-xs py-2 ${textMuted}`}>
                            {isEn
                              ? 'No attribute rules added. Click Add Rule to filter by any LDAP attribute (e.g. passwordAgeDays > 90).'
                              : 'هنوز شرطی تعریف نشده است. روی «افزودن شرط» کلیک کنید تا بر اساس هر فیلد AD فیلتر بسازید.'}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {ram.rules.map((rule) => {
                              const opMeta = OPERATORS_META.find((o) => o.value === rule.operator);
                              return (
                                <div
                                  key={rule.id}
                                  className="grid grid-cols-1 sm:grid-cols-[1fr_190px_1fr_auto] gap-2 items-center"
                                >
                                  <select
                                    value={rule.attribute}
                                    onChange={(e) =>
                                      updateFilterRule(rule.id, { attribute: e.target.value })
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
                                  >
                                    {catalogList.map((attr) => (
                                      <option key={attr.key} value={attr.key}>
                                        {isEn
                                          ? `${attr.labelEn} (${attr.key})`
                                          : `${attr.labelFa} (${attr.key})`}
                                      </option>
                                    ))}
                                  </select>

                                  <select
                                    value={rule.operator}
                                    onChange={(e) =>
                                      updateFilterRule(rule.id, {
                                        operator: e.target.value as AdReportRuleOperator,
                                      })
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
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
                                      onChange={(e) =>
                                        updateFilterRule(rule.id, { value: e.target.value })
                                      }
                                      placeholder={isEn ? 'Value...' : 'مقدار...'}
                                      className={`px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
                                    />
                                  ) : (
                                    <div className={`text-[11px] px-2 ${textMuted}`}>
                                      {isEn ? '(No value needed)' : '(بدون نیاز به مقدار)'}
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => removeFilterRule(rule.id)}
                                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer justify-self-end"
                                    aria-label={isEn ? 'Remove rule' : 'حذف شرط'}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* SLIDE-DOWN DRAWER 2: Column Picker */}
                {activeDrawer === 'columns' && (
                  <div className={`p-3.5 rounded-xl border space-y-3 ${subSurfaceBg}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-xs font-semibold me-1 ${textMuted}`}>
                          {isEn ? 'Quick Packs:' : 'بسته‌های آماده:'}
                        </span>
                        {COLUMN_PACKS.map((pack) => (
                          <button
                            key={pack.id}
                            type="button"
                            onClick={() =>
                              patchHelpdeskAdReportRamSnapshot({
                                selectedColumns: [...pack.columns],
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${neutralBtnClass}`}
                          >
                            {isEn ? pack.labelEn : pack.labelFa}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveDrawer('none')}
                        className={`p-1.5 rounded-lg border ${neutralBtnClass}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={colSearch}
                      onChange={(e) => setColSearch(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Search attributes to add/remove columns...'
                          : 'جستجو در فیلدها برای افزودن یا حذف ستون...'
                      }
                      className={`w-full max-w-sm px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
                    />

                    <div className="max-h-56 overflow-y-auto space-y-3 pe-1">
                      {CATEGORY_ORDER.map((catKey) => {
                        const attrs = catalogList.filter((a) => {
                          if (a.category !== catKey) return false;
                          if (!colSearch.trim()) return true;
                          const q = colSearch.trim().toLowerCase();
                          return (
                            a.key.toLowerCase().includes(q) ||
                            a.labelEn.toLowerCase().includes(q) ||
                            a.labelFa.toLowerCase().includes(q)
                          );
                        });
                        if (attrs.length === 0) return null;
                        return (
                          <div key={catKey}>
                            <div className={`text-[11px] font-bold mb-1.5 ${textMuted}`}>
                              {isEn ? CATEGORY_LABELS[catKey].en : CATEGORY_LABELS[catKey].fa}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                              {attrs.map((attr) => {
                                const checked = visibleCols.includes(attr.key);
                                return (
                                  <label
                                    key={attr.key}
                                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                      checked
                                        ? isLightMode
                                          ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                                          : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200'
                                        : isLightMode
                                          ? 'bg-white border-slate-200 hover:bg-slate-50'
                                          : 'bg-slate-900 border-slate-800 hover:bg-slate-800/70'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleColumn(attr.key)}
                                      className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span className="truncate flex-1">
                                      {isEn ? attr.labelEn : attr.labelFa}
                                    </span>
                                    <span
                                      className={`font-mono text-[10px] truncate max-w-[90px] ${textMuted}`}
                                      dir="ltr"
                                    >
                                      {attr.key}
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

              {/* ============================================================
                  MAIN DATA VIEW 1: HIGH-DENSITY SORTABLE USERS TABLE
              ============================================================ */}
              {activeView === 'users' && (
                <div className={`rounded-2xl border overflow-hidden ${surfaceBg}`}>
                  <div className="overflow-x-auto max-h-[620px]">
                    <table className="w-full text-xs border-collapse">
                      <thead
                        className={`sticky top-0 z-10 border-b ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-700'
                            : 'bg-slate-950 border-slate-800 text-slate-300'
                        }`}
                      >
                        <tr>
                          <th className="px-3 py-2.5 text-start font-bold w-10">#</th>
                          {visibleCols.map((colKey) => {
                            const meta = catalogMap[colKey];
                            const colLabel = meta
                              ? isEn
                                ? meta.labelEn
                                : meta.labelFa
                              : colKey;
                            const isSorted = sortKey === colKey;
                            return (
                              <th
                                key={colKey}
                                onClick={() => toggleSort(colKey)}
                                className="px-3 py-2.5 text-start font-bold whitespace-nowrap cursor-pointer select-none hover:text-indigo-500 transition-colors"
                              >
                                <span className="inline-flex items-center gap-1">
                                  <span>{colLabel}</span>
                                  {isSorted ? (
                                    sortDir === 'asc' ? (
                                      <ArrowUp className="w-3 h-3 text-indigo-500" />
                                    ) : (
                                      <ArrowDown className="w-3 h-3 text-indigo-500" />
                                    )
                                  ) : (
                                    <ArrowUpDown className="w-3 h-3 opacity-35" />
                                  )}
                                </span>
                              </th>
                            );
                          })}
                          <th className="px-3 py-2.5 text-center font-bold w-12">
                            {isEn ? 'Inspect' : 'جزئیات'}
                          </th>
                        </tr>
                      </thead>
                      <tbody
                        className={`divide-y ${
                          isLightMode ? 'divide-slate-100' : 'divide-slate-800/80'
                        }`}
                      >
                        {paginatedUsers.length === 0 ? (
                          <tr>
                            <td
                              colSpan={visibleCols.length + 2}
                              className={`px-6 py-12 text-center ${textMuted}`}
                            >
                              {isEn
                                ? 'No Active Directory users match the selected report and filters.'
                                : 'هیچ کاربری با معیارهای این گزارش و فیلترهای فعلی مطابقت ندارد.'}
                            </td>
                          </tr>
                        ) : (
                          paginatedUsers.map((user, idx) => {
                            const rowNum = (safePage - 1) * pageSize + idx + 1;
                            return (
                              <tr
                                key={user.distinguishedName || user.samAccountName || rowNum}
                                onClick={() => openUserInspector(user)}
                                className={`cursor-pointer transition-colors ${
                                  isLightMode
                                    ? 'hover:bg-indigo-50/60'
                                    : 'hover:bg-slate-800/60'
                                }`}
                              >
                                <td className={`px-3 py-2 font-mono tabular-nums text-[11px] ${textMuted}`}>
                                  {rowNum}
                                </td>
                                {visibleCols.map((colKey) => (
                                  <td key={colKey} className="px-3 py-2 whitespace-nowrap">
                                    {renderCellValue(user, colKey)}
                                  </td>
                                ))}
                                <td className="px-3 py-2 text-center">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openUserInspector(user);
                                    }}
                                    title={isEn ? 'Inspect all LDAP attributes' : 'مشاهده کامل ویژگی‌ها'}
                                    className={`p-1 rounded-lg transition-colors cursor-pointer ${
                                      isLightMode
                                        ? 'text-slate-500 hover:bg-indigo-100 hover:text-indigo-700'
                                        : 'text-slate-400 hover:bg-indigo-500/20 hover:text-indigo-300'
                                    }`}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Footer */}
                  <div
                    className={`px-4 py-2.5 border-t ${borderHairline} flex flex-wrap items-center justify-between gap-2 text-xs`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`font-mono tabular-nums ${textMuted}`}>
                        {sortedUsers.length === 0
                          ? '0'
                          : `${((safePage - 1) * pageSize + 1).toLocaleString()}–${Math.min(
                              safePage * pageSize,
                              sortedUsers.length
                            ).toLocaleString()}`}{' '}
                        / {sortedUsers.length.toLocaleString()}
                      </span>
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        className={`px-2 py-1 rounded-lg border text-xs outline-none ${inputClass}`}
                      >
                        {[25, 50, 100, 250].map((sz) => (
                          <option key={sz} value={sz}>
                            {sz} / {isEn ? 'page' : 'صفحه'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${neutralBtnClass}`}
                      >
                        {isEn ? (
                          <ChevronLeft className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="px-2 font-mono tabular-nums font-semibold">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className={`p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer ${neutralBtnClass}`}
                      >
                        {isEn ? (
                          <ChevronRight className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronLeft className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  MAIN DATA VIEW 2: DEPARTMENT BREAKDOWN TABLE
              ============================================================ */}
              {activeView === 'departments' && (
                <div className={`rounded-2xl border overflow-hidden ${surfaceBg}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead
                        className={`border-b ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-700'
                            : 'bg-slate-950 border-slate-800 text-slate-300'
                        }`}
                      >
                        <tr>
                          {(
                            [
                              { key: 'department', en: 'Department', fa: 'واحد سازمانی' },
                              { key: 'total', en: 'Total', fa: 'کل' },
                              { key: 'enabled', en: 'Enabled', fa: 'فعال' },
                              { key: 'disabled', en: 'Disabled', fa: 'غیرفعال' },
                              { key: 'locked', en: 'Locked', fa: 'قفل' },
                              { key: 'pwdNeverExpires', en: 'Pwd Never Exp.', fa: 'رمز بدون انقضا' },
                              { key: 'neverLoggedOn', en: 'Never Logged On', fa: 'بدون ورود' },
                              { key: 'inactive90', en: 'Inactive > 90d', fa: 'راکد > ۹۰ روز' },
                            ] as const
                          ).map((col) => (
                            <th
                              key={col.key}
                              onClick={() => toggleDeptSort(col.key)}
                              className="px-3 py-2.5 text-start font-bold whitespace-nowrap cursor-pointer select-none hover:text-indigo-500"
                            >
                              <span className="inline-flex items-center gap-1">
                                <span>{isEn ? col.en : col.fa}</span>
                                {deptSortKey === col.key ? (
                                  deptSortDir === 'asc' ? (
                                    <ArrowUp className="w-3 h-3 text-indigo-500" />
                                  ) : (
                                    <ArrowDown className="w-3 h-3 text-indigo-500" />
                                  )
                                ) : (
                                  <ArrowUpDown className="w-3 h-3 opacity-35" />
                                )}
                              </span>
                            </th>
                          ))}
                          <th className="px-3 py-2.5 text-end font-bold">
                            {isEn ? 'Drill-Down' : 'مشاهده'}
                          </th>
                        </tr>
                      </thead>
                      <tbody
                        className={`divide-y ${
                          isLightMode ? 'divide-slate-100' : 'divide-slate-800/80'
                        }`}
                      >
                        {departmentRows.map((row) => (
                          <tr
                            key={row.filterKey}
                            className={
                              isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/50'
                            }
                          >
                            <td className="px-3 py-2.5 font-semibold">{row.department}</td>
                            <td className="px-3 py-2.5 font-mono tabular-nums font-bold">
                              {row.total.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                              {row.enabled.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-rose-600 dark:text-rose-400">
                              {row.disabled.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums">
                              {row.locked.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-amber-600 dark:text-amber-400">
                              {row.pwdNeverExpires.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums">
                              {row.neverLoggedOn.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums">
                              {row.inactive90.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 text-end">
                              <button
                                type="button"
                                onClick={() => {
                                  patchHelpdeskAdReportRamSnapshot({
                                    selectedDepartments: [row.filterKey],
                                    activePresetId: null,
                                  });
                                  setActiveView('users');
                                }}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${neutralBtnClass}`}
                              >
                                {isEn ? 'View Users' : 'مشاهده کاربران'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ============================================================
                  MAIN DATA VIEW 3: OU BREAKDOWN TABLE
              ============================================================ */}
              {activeView === 'ous' && (
                <div className={`rounded-2xl border overflow-hidden ${surfaceBg}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead
                        className={`border-b ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-200 text-slate-700'
                            : 'bg-slate-950 border-slate-800 text-slate-300'
                        }`}
                      >
                        <tr>
                          {(
                            [
                              { key: 'ouPath', en: 'Organizational Unit (OU)', fa: 'مسیر واحد سازمانی (OU)' },
                              { key: 'total', en: 'Total', fa: 'کل' },
                              { key: 'enabled', en: 'Enabled', fa: 'فعال' },
                              { key: 'disabled', en: 'Disabled', fa: 'غیرفعال' },
                              { key: 'locked', en: 'Locked', fa: 'قفل' },
                              { key: 'pwdNeverExpires', en: 'Pwd Never Exp.', fa: 'رمز بدون انقضا' },
                            ] as const
                          ).map((col) => (
                            <th
                              key={col.key}
                              onClick={() => toggleOuSort(col.key)}
                              className="px-3 py-2.5 text-start font-bold whitespace-nowrap cursor-pointer select-none hover:text-indigo-500"
                            >
                              <span className="inline-flex items-center gap-1">
                                <span>{isEn ? col.en : col.fa}</span>
                                {ouSortKey === col.key ? (
                                  ouSortDir === 'asc' ? (
                                    <ArrowUp className="w-3 h-3 text-indigo-500" />
                                  ) : (
                                    <ArrowDown className="w-3 h-3 text-indigo-500" />
                                  )
                                ) : (
                                  <ArrowUpDown className="w-3 h-3 opacity-35" />
                                )}
                              </span>
                            </th>
                          ))}
                          <th className="px-3 py-2.5 text-end font-bold">
                            {isEn ? 'Filter OU' : 'فیلتر OU'}
                          </th>
                        </tr>
                      </thead>
                      <tbody
                        className={`divide-y ${
                          isLightMode ? 'divide-slate-100' : 'divide-slate-800/80'
                        }`}
                      >
                        {ouRows.map((row) => (
                          <tr
                            key={row.ouPath}
                            className={
                              isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/50'
                            }
                          >
                            <td className="px-3 py-2.5 font-mono text-[11.5px]" dir="ltr">
                              {row.ouPath}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums font-bold">
                              {row.total.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                              {row.enabled.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-rose-600 dark:text-rose-400">
                              {row.disabled.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums">
                              {row.locked.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-amber-600 dark:text-amber-400">
                              {row.pwdNeverExpires.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 text-end">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    toggleIncludeOu(row.ouPath);
                                    setActiveView('users');
                                  }}
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${neutralBtnClass}`}
                                >
                                  {isEn ? 'Focus' : 'فوکوس'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleExcludeOu(row.ouPath)}
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                    isLightMode
                                      ? 'bg-white hover:bg-rose-50 border-slate-300 text-rose-700'
                                      : 'bg-slate-900 hover:bg-rose-950/40 border-slate-700 text-rose-300'
                                  }`}
                                >
                                  {isEn ? 'Exclude' : 'حذف'}
                                </button>
                              </div>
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
        </section>
      </div>

      {/* ====================================================================
          FULL AD USER ATTRIBUTES INSPECTOR MODAL (Portal + ModalHeaderControls
          + bottom-8 clearance + ModalDock integration)
      ==================================================================== */}
      {inspectedUser &&
        !isInspectorMinimized &&
        createPortal(
          <div
            data-modal-backdrop="true"
            onClick={closeUserInspector}
            className="modal-backdrop-blur fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 pb-10 bg-slate-950/70"
            dir={isEn ? 'ltr' : 'rtl'}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`flex flex-col overflow-hidden border shadow-2xl transition-all ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              } ${
                isInspectorMaximized
                  ? 'w-full h-full rounded-xl'
                  : 'w-full max-w-5xl max-h-[calc(100vh-5rem)] rounded-2xl'
              }`}
            >
              {/* Modal Header */}
              <div
                className={`flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      isLightMode
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300'
                    }`}
                  >
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold truncate">
                      {isEn ? 'AD User Attributes:' : 'ویژگی‌های کامل کاربر AD:'}{' '}
                      <span className="font-mono text-indigo-500" dir="ltr">
                        {inspectedUser.samAccountName}
                      </span>
                    </h3>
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
                  <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                    <div className={`text-[11px] ${textMuted}`}>
                      {isEn ? 'Account Status' : 'وضعیت حساب'}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-sm font-bold">
                      {inspectedUser.accountEnabled ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {isEn ? 'Enabled' : 'فعال'}
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-rose-500" />
                          <span className="text-rose-600 dark:text-rose-400">
                            {isEn ? 'Disabled' : 'غیرفعال'}
                          </span>
                        </>
                      )}
                      {inspectedUser.accountLocked && (
                        <Lock className="w-3.5 h-3.5 text-amber-500 ms-1" />
                      )}
                    </div>
                  </div>

                  <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                    <div className={`text-[11px] ${textMuted}`}>
                      {isEn ? 'Password Never Expires' : 'رمز بدون انقضا'}
                    </div>
                    <div
                      className={`mt-1 text-sm font-bold ${
                        inspectedUser.passwordNeverExpires
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {inspectedUser.passwordNeverExpires
                        ? isEn
                          ? 'Yes (Never Expires)'
                          : 'بله (بدون انقضا)'
                        : isEn
                          ? 'No (Policy Applied)'
                          : 'خیر (طبق پالیسی)'}
                    </div>
                  </div>

                  <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                    <div className={`text-[11px] ${textMuted}`}>
                      {isEn ? 'Phone / IP Ext' : 'تلفن / داخلی IP'}
                    </div>
                    <div className="mt-1 text-xs font-mono" dir="ltr">
                      {inspectedUser.telephoneNumber || '—'} / {inspectedUser.ipPhone || '—'}
                    </div>
                  </div>

                  <div className={`rounded-xl border p-3 ${subSurfaceBg}`}>
                    <div className={`text-[11px] ${textMuted}`}>
                      {isEn ? 'Raw LDAP Attributes' : 'تعداد ویژگی‌های خام'}
                    </div>
                    <div className="mt-1 text-sm font-bold font-mono tabular-nums">
                      {Object.keys(inspectedUser.attributes || {}).length}
                    </div>
                  </div>
                </div>

                {/* Search + Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search
                      className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 ${textMuted}`}
                    />
                    <input
                      type="text"
                      value={inspectorSearch}
                      onChange={(e) => setInspectorSearch(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Search attribute name or value...'
                          : 'جستجو در نام یا مقدار ویژگی...'
                      }
                      className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${inputClass}`}
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectorShowEmpty}
                        onChange={(e) => setInspectorShowEmpty(e.target.checked)}
                        className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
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
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        {isEn ? 'Open in User Support' : 'باز کردن در پشتیبانی کاربر'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Attributes Table */}
                <div className={`rounded-xl border overflow-hidden ${borderHairline}`}>
                  <table className="w-full text-xs border-collapse">
                    <thead
                      className={`border-b ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      <tr>
                        <th className="px-3 py-2 text-start font-bold">
                          {isEn ? 'Attribute' : 'ویژگی'}
                        </th>
                        <th className="px-3 py-2 text-start font-bold">
                          {isEn ? 'LDAP Key' : 'کلید LDAP'}
                        </th>
                        <th className="px-3 py-2 text-start font-bold">
                          {isEn ? 'Value' : 'مقدار'}
                        </th>
                        <th className="px-3 py-2 text-center font-bold w-12">
                          {isEn ? 'Copy' : 'کپی'}
                        </th>
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y ${
                        isLightMode ? 'divide-slate-100' : 'divide-slate-800/80'
                      }`}
                    >
                      {inspectorRows.map((row) => (
                        <tr key={row.key}>
                          <td className="px-3 py-2 font-medium">
                            <div>{row.label}</div>
                            <div className={`text-[10px] ${textMuted}`}>{row.category}</div>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px]" dir="ltr">
                            {row.key}
                          </td>
                          <td
                            className="px-3 py-2 font-mono text-[11px] break-all max-w-[420px]"
                            dir="ltr"
                          >
                            {row.empty ? <span className={textMuted}>—</span> : row.value}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {!row.empty && (
                              <button
                                type="button"
                                onClick={() => handleCopyAttr(row.key, row.value)}
                                className={`p-1 rounded hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer ${textMuted}`}
                              >
                                {copiedAttrKey === row.key ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
