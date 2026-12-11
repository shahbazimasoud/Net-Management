import {
  adDurationToMinutes,
  adGeneralizedTimeToIso,
  decodeLogonHoursBuffer,
  dedupeStrings,
  extractCnFromDn,
  extractOuBreadcrumb,
  filetimeToIso,
  getAllAttrs,
  getFirstAttr,
  ldapSearchEntries,
  parseBinaryGuid,
  parseBinarySid,
  parseUserWorkstations,
  validateSafeHostOrIp,
} from './helpdeskUserService';
import { ldapSearchPagedEntries, openAdAuditSession } from './helpdeskAdAuditService';

export type AdReportAttributeCategory =
  | 'identity'
  | 'organization'
  | 'contact'
  | 'security'
  | 'lifecycle'
  | 'location'
  | 'profile'
  | 'extensions'
  | 'custom';

export type AdReportAttributeValueType = 'string' | 'boolean' | 'number' | 'date' | 'list';

export interface AdReportAttributeMeta {
  key: string;
  ldapName?: string;
  labelEn: string;
  labelFa: string;
  category: AdReportAttributeCategory;
  valueType: AdReportAttributeValueType;
  defaultSelected?: boolean;
  isComputed?: boolean;
}

export type AdReportRuleOperator =
  | 'exists'
  | 'missing'
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'is_true'
  | 'is_false'
  | 'gt'
  | 'lt';

export interface AdReportFilterRule {
  id: string;
  attribute: string;
  operator: AdReportRuleOperator;
  value?: string;
}

export interface AdReportQuerySpec {
  departments?: string[];
  ous?: string[];
  excludedOus?: string[];
  accountStatus?: 'all' | 'enabled' | 'disabled' | 'locked';
  filterLogic?: 'AND' | 'OR';
  rules?: AdReportFilterRule[];
}

export interface AdReportScanInput {
  domainController?: string;
  ldapProtocol?: 'auto' | 'ldaps' | 'ldap';
  adminUsername?: string;
  adminPassword?: string;
  extraAttributes?: string[];
  includeAllSchemaAttributes?: boolean;
  excludeComputerAccounts?: boolean;
  excludeSystemAccounts?: boolean;
  querySpec?: AdReportQuerySpec;
}

export interface AdReportUserRecord {
  dn: string;
  samAccountName: string;
  userPrincipalName: string;
  displayName: string;
  cn: string;
  givenName: string;
  sn: string;
  initials: string;
  middleName: string;
  ouPath: string;
  department: string;
  title: string;
  company: string;
  division: string;
  office: string;
  employeeID: string;
  employeeNumber: string;
  employeeType: string;
  managerDn: string;
  managerDisplay: string;
  directReportsCount: number;
  description: string;
  info: string;
  mail: string;
  proxyAddresses: string[];
  telephoneNumber: string;
  ipPhone: string;
  otherTelephone: string[];
  otherIpPhone: string[];
  mobile: string;
  otherMobile: string[];
  homePhone: string;
  pager: string;
  fax: string;
  webPage: string;
  sipAddress: string;
  streetAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  countryCode: string;
  accountEnabled: boolean;
  accountLocked: boolean;
  passwordNeverExpires: boolean;
  mustChangePasswordNextLogon: boolean;
  userCannotChangePassword: boolean;
  passwordNotRequired: boolean;
  passwordExpired: boolean;
  smartcardRequired: boolean;
  dontRequirePreauth: boolean;
  trustedForDelegation: boolean;
  desKeyOnly: boolean;
  adminCount: number;
  isServiceAccount: boolean;
  userAccountControl: number;
  uacFlags: string[];
  pwdLastSet: string | null;
  passwordAgeDays: number | null;
  passwordExpiresAt: string | null;
  lastLogon: string | null;
  daysSinceLastLogon: number | null;
  neverLoggedOn: boolean;
  logonCount: number;
  badPwdCount: number;
  badPasswordTime: string | null;
  lockoutTime: string | null;
  accountExpires: string | null;
  accountNeverExpires: boolean;
  accountIsExpired: boolean;
  whenCreated: string | null;
  whenChanged: string | null;
  profilePath: string;
  scriptPath: string;
  homeDirectory: string;
  homeDrive: string;
  userWorkstations: string;
  logonHoursRestricted: boolean;
  logonHoursSummary: string;
  primaryGroupID: string;
  memberOfCount: number;
  memberOfNames: string[];
  mailNickname: string;
  homeMDB: string;
  hasExchangeMailbox: boolean;
  servicePrincipalNameCount: number;
  objectSid: string;
  objectGuid: string;
  /** Every non-empty string/formatted attribute collected for this AD user (keys lowercased). */
  attributes: Record<string, string>;
}

export interface AdReportDepartmentStat {
  department: string;
  total: number;
  enabled: number;
  disabled: number;
  passwordNeverExpires: number;
  missingPhone: number;
  missingEmail: number;
  missingTitle: number;
}

export interface AdReportScanResult {
  collectedAt: string;
  authSource: 'ram_admin' | 'panel_ad_config';
  connectionInfo: {
    domainName: string;
    domainController: string;
    port: number;
    method: 'ldaps' | 'ldap';
    pdcHost: string;
    defaultNamingContext: string;
    includeAllSchemaAttributes: boolean;
  };
  domainPolicy: {
    maxPwdAgeDays: number | null;
    lockoutThreshold: number | null;
    lockoutDurationMinutes: number | null;
  };
  summary: {
    totalUsersScanned: number;
    matchedUsersCount: number;
    enabledCount: number;
    disabledCount: number;
    lockedCount: number;
    passwordNeverExpiresCount: number;
    missingPhoneCount: number;
    missingExtensionCount: number;
    missingEmailCount: number;
    missingTitleCount: number;
    missingDepartmentCount: number;
    neverLoggedOnCount: number;
    departmentsCount: number;
  };
  departments: string[];
  departmentStats: AdReportDepartmentStat[];
  ous: string[];
  discoveredAttributes: string[];
  extraAttributesRequested: string[];
  attributeCatalog: AdReportAttributeMeta[];
  users: AdReportUserRecord[];
}

export const AD_USER_REPORT_ATTRIBUTES: AdReportAttributeMeta[] = [
  // Identity
  { key: 'displayName', ldapName: 'displayName', labelEn: 'Display Name', labelFa: 'نام نمایشی', category: 'identity', valueType: 'string', defaultSelected: true },
  { key: 'samAccountName', ldapName: 'sAMAccountName', labelEn: 'Username (sAMAccountName)', labelFa: 'نام کاربری (sAMAccountName)', category: 'identity', valueType: 'string', defaultSelected: true },
  { key: 'userPrincipalName', ldapName: 'userPrincipalName', labelEn: 'User Principal Name (UPN)', labelFa: 'شناسه ورود (UPN)', category: 'identity', valueType: 'string' },
  { key: 'cn', ldapName: 'cn', labelEn: 'Common Name (CN)', labelFa: 'نام شیء (CN)', category: 'identity', valueType: 'string' },
  { key: 'givenName', ldapName: 'givenName', labelEn: 'First Name', labelFa: 'نام', category: 'identity', valueType: 'string' },
  { key: 'sn', ldapName: 'sn', labelEn: 'Last Name', labelFa: 'نام خانوادگی', category: 'identity', valueType: 'string' },
  { key: 'initials', ldapName: 'initials', labelEn: 'Initials', labelFa: 'حروف اول', category: 'identity', valueType: 'string' },
  { key: 'middleName', ldapName: 'middleName', labelEn: 'Middle Name', labelFa: 'نام میانی', category: 'identity', valueType: 'string' },
  { key: 'ouPath', labelEn: 'OU Container', labelFa: 'مسیر OU', category: 'identity', valueType: 'string', isComputed: true },
  { key: 'distinguishedName', ldapName: 'distinguishedName', labelEn: 'Distinguished Name (DN)', labelFa: 'مسیر کامل (DN)', category: 'identity', valueType: 'string' },
  { key: 'objectSid', ldapName: 'objectSid', labelEn: 'Object SID', labelFa: 'شناسه SID', category: 'identity', valueType: 'string', isComputed: true },
  { key: 'objectGuid', ldapName: 'objectGUID', labelEn: 'Object GUID', labelFa: 'شناسه GUID', category: 'identity', valueType: 'string', isComputed: true },

  // Organization & HR
  { key: 'department', ldapName: 'department', labelEn: 'Department', labelFa: 'دپارتمان', category: 'organization', valueType: 'string', defaultSelected: true },
  { key: 'title', ldapName: 'title', labelEn: 'Job Title / Position', labelFa: 'سمت سازمانی (Position)', category: 'organization', valueType: 'string', defaultSelected: true },
  { key: 'company', ldapName: 'company', labelEn: 'Company', labelFa: 'شرکت', category: 'organization', valueType: 'string' },
  { key: 'division', ldapName: 'division', labelEn: 'Division', labelFa: 'بخش', category: 'organization', valueType: 'string' },
  { key: 'office', ldapName: 'physicalDeliveryOfficeName', labelEn: 'Office', labelFa: 'دفتر / محل کار', category: 'organization', valueType: 'string' },
  { key: 'employeeID', ldapName: 'employeeID', labelEn: 'Employee ID', labelFa: 'کد پرسنلی (EmployeeID)', category: 'organization', valueType: 'string' },
  { key: 'employeeNumber', ldapName: 'employeeNumber', labelEn: 'Employee Number', labelFa: 'شماره پرسنلی', category: 'organization', valueType: 'string' },
  { key: 'employeeType', ldapName: 'employeeType', labelEn: 'Employee Type', labelFa: 'نوع همکاری', category: 'organization', valueType: 'string' },
  { key: 'managerDisplay', ldapName: 'manager', labelEn: 'Manager', labelFa: 'مدیر مستقیم', category: 'organization', valueType: 'string', isComputed: true },
  { key: 'managerDn', ldapName: 'manager', labelEn: 'Manager DN', labelFa: 'مسیر DN مدیر', category: 'organization', valueType: 'string' },
  { key: 'directReportsCount', labelEn: 'Direct Reports Count', labelFa: 'تعداد زیرمجموعه', category: 'organization', valueType: 'number', isComputed: true },
  { key: 'description', ldapName: 'description', labelEn: 'Description', labelFa: 'توضیحات', category: 'organization', valueType: 'string' },
  { key: 'info', ldapName: 'info', labelEn: 'Notes (Telephones Info)', labelFa: 'یادداشت (Notes)', category: 'organization', valueType: 'string' },

  // Contact & VoIP
  { key: 'mail', ldapName: 'mail', labelEn: 'Email Address', labelFa: 'ایمیل سازمانی', category: 'contact', valueType: 'string', defaultSelected: true },
  { key: 'telephoneNumber', ldapName: 'telephoneNumber', labelEn: 'Telephone Number', labelFa: 'شماره تلفن', category: 'contact', valueType: 'string', defaultSelected: true },
  { key: 'ipPhone', ldapName: 'ipPhone', labelEn: 'IP Phone / Extension', labelFa: 'شماره داخلی (ipPhone)', category: 'contact', valueType: 'string', defaultSelected: true },
  { key: 'mobile', ldapName: 'mobile', labelEn: 'Mobile Number', labelFa: 'شماره موبایل', category: 'contact', valueType: 'string', defaultSelected: true },
  { key: 'otherTelephone', ldapName: 'otherTelephone', labelEn: 'Other Telephone(s)', labelFa: 'سایر تلفن‌ها', category: 'contact', valueType: 'list' },
  { key: 'otherIpPhone', ldapName: 'otherIpPhone', labelEn: 'Other IP Phone(s)', labelFa: 'سایر داخلی‌ها', category: 'contact', valueType: 'list' },
  { key: 'otherMobile', ldapName: 'otherMobile', labelEn: 'Other Mobile(s)', labelFa: 'سایر موبایل‌ها', category: 'contact', valueType: 'list' },
  { key: 'homePhone', ldapName: 'homePhone', labelEn: 'Home Phone', labelFa: 'تلفن منزل', category: 'contact', valueType: 'string' },
  { key: 'pager', ldapName: 'pager', labelEn: 'Pager', labelFa: 'پیجر', category: 'contact', valueType: 'string' },
  { key: 'fax', ldapName: 'facsimileTelephoneNumber', labelEn: 'Fax Number', labelFa: 'شماره فکس', category: 'contact', valueType: 'string' },
  { key: 'webPage', ldapName: 'wWWHomePage', labelEn: 'Web Page', labelFa: 'وب‌سایت', category: 'contact', valueType: 'string' },
  { key: 'proxyAddresses', ldapName: 'proxyAddresses', labelEn: 'Proxy Email Aliases', labelFa: 'نام‌های مستعار ایمیل', category: 'contact', valueType: 'list' },
  { key: 'sipAddress', ldapName: 'msRTCSIP-PrimaryUserAddress', labelEn: 'SIP / IM Address', labelFa: 'آدرس SIP / ارتباطی', category: 'contact', valueType: 'string' },

  // Security & UAC Flags
  { key: 'accountEnabled', labelEn: 'Account Enabled', labelFa: 'اکانت فعال', category: 'security', valueType: 'boolean', defaultSelected: true, isComputed: true },
  { key: 'accountLocked', labelEn: 'Account Locked Out', labelFa: 'اکانت قفل شده', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'passwordNeverExpires', labelEn: 'Password Never Expires', labelFa: 'رمز بدون انقضا (Never Expires)', category: 'security', valueType: 'boolean', defaultSelected: true, isComputed: true },
  { key: 'mustChangePasswordNextLogon', labelEn: 'Must Change Pwd Next Logon', labelFa: 'الزام تغییر رمز در ورود بعد', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'userCannotChangePassword', labelEn: 'User Cannot Change Password', labelFa: 'منع تغییر رمز توسط کاربر', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'passwordNotRequired', labelEn: 'Password Not Required', labelFa: 'عدم الزام رمز عبور', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'passwordExpired', labelEn: 'Password Expired', labelFa: 'رمز منقضی شده', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'smartcardRequired', labelEn: 'Smartcard Required', labelFa: 'الزام کارت هوشمند', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'dontRequirePreauth', labelEn: 'Do Not Require Preauth (AS-REP)', labelFa: 'عدم نیاز به Kerberos Preauth', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'trustedForDelegation', labelEn: 'Trusted For Delegation', labelFa: 'اعتماد تفویض اختیار', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'desKeyOnly', labelEn: 'Use DES Encryption Only', labelFa: 'فقط رمزنگاری DES', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'adminCount', ldapName: 'adminCount', labelEn: 'AdminCount (Protected)', labelFa: 'محافظت AdminCount', category: 'security', valueType: 'number' },
  { key: 'isServiceAccount', labelEn: 'Service Account (Heuristic)', labelFa: 'اکانت سرویسی (تشخیص خودکار)', category: 'security', valueType: 'boolean', isComputed: true },
  { key: 'userAccountControl', ldapName: 'userAccountControl', labelEn: 'UAC Bitmask', labelFa: 'مقدار عددی UAC', category: 'security', valueType: 'number' },
  { key: 'uacFlags', labelEn: 'Decoded UAC Flags', labelFa: 'پرچم‌های UAC', category: 'security', valueType: 'list', isComputed: true },

  // Lifecycle & Dates
  { key: 'pwdLastSet', ldapName: 'pwdLastSet', labelEn: 'Password Last Set', labelFa: 'آخرین تغییر رمز', category: 'lifecycle', valueType: 'date' },
  { key: 'passwordAgeDays', labelEn: 'Password Age (Days)', labelFa: 'عمر رمز عبور (روز)', category: 'lifecycle', valueType: 'number', isComputed: true },
  { key: 'passwordExpiresAt', ldapName: 'msDS-UserPasswordExpiryTimeComputed', labelEn: 'Password Expires At', labelFa: 'تاریخ انقضای رمز', category: 'lifecycle', valueType: 'date', isComputed: true },
  { key: 'lastLogon', ldapName: 'lastLogonTimestamp', labelEn: 'Last Logon', labelFa: 'آخرین ورود (Last Logon)', category: 'lifecycle', valueType: 'date', defaultSelected: true, isComputed: true },
  { key: 'daysSinceLastLogon', labelEn: 'Days Since Last Logon', labelFa: 'روزهای گذشته از آخرین ورود', category: 'lifecycle', valueType: 'number', isComputed: true },
  { key: 'neverLoggedOn', labelEn: 'Never Logged On', labelFa: 'هرگز وارد نشده', category: 'lifecycle', valueType: 'boolean', isComputed: true },
  { key: 'logonCount', ldapName: 'logonCount', labelEn: 'Logon Count', labelFa: 'تعداد ورودها', category: 'lifecycle', valueType: 'number' },
  { key: 'badPwdCount', ldapName: 'badPwdCount', labelEn: 'Bad Password Count', labelFa: 'تلاش ناموفق رمز', category: 'lifecycle', valueType: 'number' },
  { key: 'badPasswordTime', ldapName: 'badPasswordTime', labelEn: 'Last Bad Password Time', labelFa: 'زمان آخرین رمز اشتباه', category: 'lifecycle', valueType: 'date' },
  { key: 'lockoutTime', ldapName: 'lockoutTime', labelEn: 'Lockout Time', labelFa: 'زمان قفل شدن', category: 'lifecycle', valueType: 'date' },
  { key: 'accountExpires', ldapName: 'accountExpires', labelEn: 'Account Expires At', labelFa: 'تاریخ انقضای اکانت', category: 'lifecycle', valueType: 'date' },
  { key: 'accountNeverExpires', labelEn: 'Account Never Expires', labelFa: 'اکانت بدون انقضا', category: 'lifecycle', valueType: 'boolean', isComputed: true },
  { key: 'accountIsExpired', labelEn: 'Account Already Expired', labelFa: 'اکانت منقضی شده', category: 'lifecycle', valueType: 'boolean', isComputed: true },
  { key: 'whenCreated', ldapName: 'whenCreated', labelEn: 'When Created', labelFa: 'تاریخ ساخت اکانت', category: 'lifecycle', valueType: 'date' },
  { key: 'whenChanged', ldapName: 'whenChanged', labelEn: 'When Changed', labelFa: 'آخرین ویرایش آبجکت', category: 'lifecycle', valueType: 'date' },

  // Location & Address
  { key: 'streetAddress', ldapName: 'streetAddress', labelEn: 'Street Address', labelFa: 'آدرس خیابان', category: 'location', valueType: 'string' },
  { key: 'city', ldapName: 'l', labelEn: 'City (l)', labelFa: 'شهر', category: 'location', valueType: 'string' },
  { key: 'state', ldapName: 'st', labelEn: 'State / Province (st)', labelFa: 'استان / ایالت', category: 'location', valueType: 'string' },
  { key: 'postalCode', ldapName: 'postalCode', labelEn: 'Postal Code', labelFa: 'کد پستی', category: 'location', valueType: 'string' },
  { key: 'country', ldapName: 'co', labelEn: 'Country (co)', labelFa: 'کشور', category: 'location', valueType: 'string' },
  { key: 'countryCode', ldapName: 'c', labelEn: 'Country Code (c)', labelFa: 'کد کشور', category: 'location', valueType: 'string' },

  // Profile, Groups & Mailbox
  { key: 'profilePath', ldapName: 'profilePath', labelEn: 'Profile Path', labelFa: 'مسیر پروفایل', category: 'profile', valueType: 'string' },
  { key: 'scriptPath', ldapName: 'scriptPath', labelEn: 'Logon Script', labelFa: 'اسکریپت ورود', category: 'profile', valueType: 'string' },
  { key: 'homeDirectory', ldapName: 'homeDirectory', labelEn: 'Home Directory', labelFa: 'پوشه خانگی', category: 'profile', valueType: 'string' },
  { key: 'homeDrive', ldapName: 'homeDrive', labelEn: 'Home Drive', labelFa: 'درایو خانگی', category: 'profile', valueType: 'string' },
  { key: 'userWorkstations', ldapName: 'userWorkstations', labelEn: 'Allowed Workstations (Log On To)', labelFa: 'سیستم‌های مجاز ورود', category: 'profile', valueType: 'string' },
  { key: 'logonHoursRestricted', labelEn: 'Logon Hours Restricted', labelFa: 'محدودیت ساعت ورود', category: 'profile', valueType: 'boolean', isComputed: true },
  { key: 'logonHoursSummary', labelEn: 'Logon Hours Summary', labelFa: 'خلاصه ساعات ورود', category: 'profile', valueType: 'string', isComputed: true },
  { key: 'memberOfCount', labelEn: 'Direct Groups Count', labelFa: 'تعداد گروه‌ها', category: 'profile', valueType: 'number', isComputed: true },
  { key: 'memberOfNames', ldapName: 'memberOf', labelEn: 'Direct Groups (Names)', labelFa: 'نام گروه‌های عضو', category: 'profile', valueType: 'list', isComputed: true },
  { key: 'primaryGroupID', ldapName: 'primaryGroupID', labelEn: 'Primary Group RID', labelFa: 'شناسه گروه اصلی (RID)', category: 'profile', valueType: 'string' },
  { key: 'hasExchangeMailbox', labelEn: 'Has Exchange Mailbox', labelFa: 'دارای میل‌باکس Exchange', category: 'profile', valueType: 'boolean', isComputed: true },
  { key: 'mailNickname', ldapName: 'mailNickname', labelEn: 'Exchange Alias', labelFa: 'نام مستعار Exchange', category: 'profile', valueType: 'string' },
  { key: 'homeMDB', ldapName: 'homeMDB', labelEn: 'Mailbox Database (homeMDB)', labelFa: 'دیتابیس ایمیل (homeMDB)', category: 'profile', valueType: 'string' },
  { key: 'servicePrincipalNameCount', ldapName: 'servicePrincipalName', labelEn: 'SPN Count', labelFa: 'تعداد SPN', category: 'profile', valueType: 'number', isComputed: true },

  // Custom Extension Attributes 1..15
  ...Array.from({ length: 15 }, (_, idx): AdReportAttributeMeta => {
    const n = idx + 1;
    return {
      key: `extensionAttribute${n}`,
      ldapName: `extensionAttribute${n}`,
      labelEn: `Extension Attribute ${n}`,
      labelFa: `ویژگی سفارشی ${n} (extAttr${n})`,
      category: 'extensions',
      valueType: 'string',
    };
  }),
];

const BASE_LDAP_USER_ATTRS: string[] = [
  'distinguishedName',
  'sAMAccountName',
  'userPrincipalName',
  'displayName',
  'cn',
  'name',
  'givenName',
  'sn',
  'initials',
  'middleName',
  'objectSid',
  'objectGUID',
  'objectCategory',
  'department',
  'title',
  'company',
  'division',
  'physicalDeliveryOfficeName',
  'employeeID',
  'employeeNumber',
  'employeeType',
  'manager',
  'directReports',
  'description',
  'info',
  'mail',
  'proxyAddresses',
  'telephoneNumber',
  'ipPhone',
  'otherTelephone',
  'otherIpPhone',
  'mobile',
  'otherMobile',
  'homePhone',
  'otherHomePhone',
  'pager',
  'otherPager',
  'facsimileTelephoneNumber',
  'wWWHomePage',
  'url',
  'msRTCSIP-PrimaryUserAddress',
  'streetAddress',
  'postOfficeBox',
  'l',
  'st',
  'postalCode',
  'co',
  'c',
  'userAccountControl',
  'msDS-User-Account-Control-Computed',
  'msDS-UserPasswordExpiryTimeComputed',
  'adminCount',
  'pwdLastSet',
  'lastLogonTimestamp',
  'lastLogon',
  'logonCount',
  'badPwdCount',
  'badPasswordTime',
  'lockoutTime',
  'accountExpires',
  'whenCreated',
  'whenChanged',
  'profilePath',
  'scriptPath',
  'homeDirectory',
  'homeDrive',
  'userWorkstations',
  'logonHours',
  'memberOf',
  'primaryGroupID',
  'mailNickname',
  'homeMDB',
  'msExchMailboxGuid',
  'servicePrincipalName',
  ...Array.from({ length: 15 }, (_, idx) => `extensionAttribute${idx + 1}`),
];

const SKIP_RAW_BINARY_ATTRS = new Set([
  'thumbnailphoto',
  'jpegphoto',
  'photo',
  'usercertificate',
  'usersmimecertificate',
  'msmqsigncertificates',
  'msmqdigests',
  'msexchsafesendershash',
  'msexchblockedsendershash',
  'msexchsaferecipientshash',
  'msexchumspokenname',
  'logonhours',
  'objectsid',
  'objectguid',
  'ntsecuritydescriptor',
  'replpropertymetadata',
  'dscorepropagationdata',
]);

function sanitizeExtraAttributeNames(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const clean = String(item || '').trim();
    if (!clean || clean.length > 64) continue;
    if (!/^[a-zA-Z0-9-]+$/.test(clean)) continue;
    const low = clean.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(clean);
  }
  return out.slice(0, 40);
}

function decodeUacFlags(uac: number, computed: number): string[] {
  const combined = uac | computed;
  const defs: Array<[number, string]> = [
    [0x0002, 'ACCOUNTDISABLE'],
    [0x0010, 'LOCKOUT'],
    [0x0020, 'PASSWD_NOTREQD'],
    [0x0040, 'PASSWD_CANT_CHANGE'],
    [0x0200, 'NORMAL_ACCOUNT'],
    [0x10000, 'DONT_EXPIRE_PASSWORD'],
    [0x40000, 'SMARTCARD_REQUIRED'],
    [0x80000, 'TRUSTED_FOR_DELEGATION'],
    [0x200000, 'USE_DES_KEY_ONLY'],
    [0x400000, 'DONT_REQ_PREAUTH'],
    [0x800000, 'PASSWORD_EXPIRED'],
  ];
  return defs.filter(([bit]) => (combined & bit) !== 0).map(([, label]) => label);
}

function isBuiltInOrExchangeSystemSam(sam: string): boolean {
  const low = sam.trim().toLowerCase();
  return (
    low === 'krbtgt' ||
    low === 'guest' ||
    low === 'defaultaccount' ||
    low.startsWith('healthmailbox') ||
    low.startsWith('systemmailbox') ||
    low.startsWith('discoverysearchmailbox') ||
    low.startsWith('federatedemail') ||
    low.startsWith('migration.') ||
    /^sm_[0-9a-f]{8,}/i.test(low)
  );
}

export function getAdReportUserFieldValue(user: AdReportUserRecord, attrKey: string): unknown {
  const raw = String(attrKey || '').trim();
  if (!raw) return '';
  if (raw in user && raw !== 'attributes') {
    return (user as any)[raw];
  }
  const low = raw.toLowerCase();
  for (const [k, v] of Object.entries(user)) {
    if (k !== 'attributes' && k.toLowerCase() === low) {
      return v;
    }
  }
  if (user.attributes && user.attributes[low] !== undefined) {
    return user.attributes[low];
  }
  return '';
}

function isValueEmptyForReport(val: unknown): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === 'string') return val.trim() === '';
  if (Array.isArray(val)) return val.length === 0;
  return false;
}

function stringifyForMatch(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) return val.join(', ');
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return String(val);
}

export function evaluateAdReportRule(user: AdReportUserRecord, rule: AdReportFilterRule): boolean {
  const val = getAdReportUserFieldValue(user, rule.attribute);
  const strVal = stringifyForMatch(val).trim();
  const strLow = strVal.toLowerCase();
  const target = String(rule.value ?? '').trim();
  const targetLow = target.toLowerCase();

  switch (rule.operator) {
    case 'exists':
      if (typeof val === 'boolean') return val === true;
      return !isValueEmptyForReport(val);
    case 'missing':
      if (typeof val === 'boolean') return val === false;
      return isValueEmptyForReport(val);
    case 'is_true':
      return val === true || strLow === 'true' || strLow === '1' || strLow === 'yes';
    case 'is_false':
      return val === false || strLow === 'false' || strLow === '0' || strLow === 'no' || strLow === '';
    case 'equals':
      return strLow === targetLow;
    case 'not_equals':
      return strLow !== targetLow;
    case 'contains':
      return targetLow === '' ? true : strLow.includes(targetLow);
    case 'not_contains':
      return targetLow === '' ? true : !strLow.includes(targetLow);
    case 'starts_with':
      return targetLow === '' ? true : strLow.startsWith(targetLow);
    case 'gt': {
      const a = Number(val);
      const b = Number(target);
      if (Number.isFinite(a) && Number.isFinite(b) && !isValueEmptyForReport(val) && target !== '') {
        return a > b;
      }
      return strLow > targetLow;
    }
    case 'lt': {
      const a = Number(val);
      const b = Number(target);
      if (Number.isFinite(a) && Number.isFinite(b) && !isValueEmptyForReport(val) && target !== '') {
        return a < b;
      }
      return strLow < targetLow;
    }
    default:
      return true;
  }
}

export function filterAdReportUsers(
  users: AdReportUserRecord[],
  spec?: AdReportQuerySpec
): AdReportUserRecord[] {
  if (!spec) return users;
  const deptSet =
    Array.isArray(spec.departments) && spec.departments.length > 0
      ? new Set(spec.departments.map((d) => String(d || '').trim().toLowerCase()))
      : null;
  const ouSet =
    Array.isArray(spec.ous) && spec.ous.length > 0
      ? new Set(spec.ous.map((o) => String(o || '').trim().toLowerCase()))
      : null;
  const excludedOuSet =
    Array.isArray(spec.excludedOus) && spec.excludedOus.length > 0
      ? new Set(spec.excludedOus.map((o) => String(o || '').trim().toLowerCase()))
      : null;
  const rules = Array.isArray(spec.rules)
    ? spec.rules.filter((r) => Boolean(r && r.attribute && r.operator))
    : [];
  const logic = spec.filterLogic === 'OR' ? 'OR' : 'AND';

  return users.filter((u) => {
    if (deptSet) {
      const uDept = (u.department || '').trim().toLowerCase();
      const normalized = uDept || '__empty__';
      if (!deptSet.has(normalized)) return false;
    }
    if (ouSet) {
      const uOu = (u.ouPath || '').trim().toLowerCase();
      if (!ouSet.has(uOu)) return false;
    }
    if (excludedOuSet) {
      const uOu = (u.ouPath || '').trim().toLowerCase();
      if (excludedOuSet.has(uOu)) return false;
    }
    if (spec.accountStatus === 'enabled' && !u.accountEnabled) return false;
    if (spec.accountStatus === 'disabled' && u.accountEnabled) return false;
    if (spec.accountStatus === 'locked' && !u.accountLocked) return false;

    if (rules.length === 0) return true;
    if (logic === 'OR') {
      return rules.some((r) => evaluateAdReportRule(u, r));
    }
    return rules.every((r) => evaluateAdReportRule(u, r));
  });
}

export async function collectAdCustomUserReport(
  rawInput: AdReportScanInput
): Promise<AdReportScanResult> {
  const explicitDc = validateSafeHostOrIp(rawInput.domainController, 'Domain Controller');
  const includeAllSchemaAttributes = rawInput.includeAllSchemaAttributes === true;
  const excludeComputerAccounts = rawInput.excludeComputerAccounts !== false;
  const excludeSystemAccounts = rawInput.excludeSystemAccounts === true;
  const extraAttrs = sanitizeExtraAttributeNames(rawInput.extraAttributes);

  const ctx = await openAdAuditSession({
    domainController: explicitDc,
    ldapProtocol: rawInput.ldapProtocol || 'auto',
    adminUsername: rawInput.adminUsername,
    adminPassword: rawInput.adminPassword,
  });

  const { session, authSource, pdcHost, adConfig } = ctx;

  try {
    const baseDn = session.defaultNamingContext || adConfig?.baseDn || '';
    if (!baseDn) {
      throw new Error('Could not resolve Active Directory Default Naming Context (Base DN).');
    }

    // 1. Domain password & lockout policy
    let maxPwdAgeDays: number | null = null;
    let lockoutThreshold: number | null = null;
    let lockoutDurationMinutes: number | null = null;
    try {
      const domainRows = await ldapSearchEntries(session.client, baseDn, {
        scope: 'base',
        filter: '(objectClass=domainDNS)',
        attributes: ['maxPwdAge', 'lockoutThreshold', 'lockoutDuration'],
      });
      if (domainRows[0]) {
        const a = domainRows[0].attrs;
        const maxPwdMin = adDurationToMinutes(getFirstAttr(a, 'maxPwdAge'));
        if (maxPwdMin && maxPwdMin > 0) maxPwdAgeDays = Math.round(maxPwdMin / 1440);
        const rawThresh = getFirstAttr(a, 'lockoutThreshold');
        if (rawThresh !== '' && Number.isFinite(Number(rawThresh))) {
          lockoutThreshold = Number(rawThresh);
        }
        lockoutDurationMinutes = adDurationToMinutes(getFirstAttr(a, 'lockoutDuration'));
      }
    } catch {}

    // 2. Paged scan of AD Users
    const requestAttrs = includeAllSchemaAttributes
      ? ['*', 'msDS-User-Account-Control-Computed', 'msDS-UserPasswordExpiryTimeComputed', ...extraAttrs]
      : dedupeStrings([...BASE_LDAP_USER_ATTRS, ...extraAttrs]);

    const userRows = await ldapSearchPagedEntries(
      session.client,
      baseDn,
      {
        scope: 'sub',
        filter: '(&(objectCategory=person)(objectClass=user))',
        attributes: requestAttrs,
      },
      undefined,
      45000
    );

    const nowMs = Date.now();
    const lockDurMs =
      lockoutDurationMinutes && lockoutDurationMinutes > 0
        ? lockoutDurationMinutes * 60000
        : null;

    const usersByDnLower = new Map<string, { displayName: string; sam: string }>();
    const directReportsCounter = new Map<string, number>();

    // First pass for manager display lookup & directReports count
    for (const row of userRows) {
      const dn = row.dn || getFirstAttr(row.attrs, 'distinguishedName');
      const sam = getFirstAttr(row.attrs, 'sAMAccountName');
      if (!dn || !sam) continue;
      if (excludeComputerAccounts && sam.endsWith('$')) continue;
      const displayName = getFirstAttr(row.attrs, 'displayName') || getFirstAttr(row.attrs, 'cn') || sam;
      usersByDnLower.set(dn.toLowerCase(), { displayName, sam });
      const mgrDn = getFirstAttr(row.attrs, 'manager');
      if (mgrDn) {
        const key = mgrDn.toLowerCase();
        directReportsCounter.set(key, (directReportsCounter.get(key) || 0) + 1);
      }
    }

    const discoveredAttrSet = new Set<string>();
    const deptSet = new Set<string>();
    const ouSet = new Set<string>();
    const users: AdReportUserRecord[] = [];

    for (const row of userRows) {
      const dn = row.dn || getFirstAttr(row.attrs, 'distinguishedName');
      const sam = getFirstAttr(row.attrs, 'sAMAccountName');
      if (!dn || !sam) continue;
      if (excludeComputerAccounts && sam.endsWith('$')) continue;
      if (excludeSystemAccounts && isBuiltInOrExchangeSystemSam(sam)) continue;

      const uacRaw = Number(getFirstAttr(row.attrs, 'userAccountControl') || 0) || 0;
      const uacCompRaw = Number(getFirstAttr(row.attrs, 'msDS-User-Account-Control-Computed') || 0) || 0;
      const accountEnabled = (uacRaw & 0x0002) === 0;

      const lockoutFt = filetimeToIso(getFirstAttr(row.attrs, 'lockoutTime'));
      let accountLocked = (uacCompRaw & 0x0010) !== 0 || (uacRaw & 0x0010) !== 0;
      if (!accountLocked && lockoutFt.iso) {
        const lockMs = new Date(lockoutFt.iso).getTime();
        if (lockDurMs === null || nowMs - lockMs < lockDurMs) {
          accountLocked = true;
        }
      }

      const passwordNeverExpires = (uacRaw & 0x10000) !== 0;
      const pwdLastFt = filetimeToIso(getFirstAttr(row.attrs, 'pwdLastSet'));
      const mustChangePasswordNextLogon = pwdLastFt.isZero && !passwordNeverExpires && accountEnabled;
      const userCannotChangePassword = (uacRaw & 0x0040) !== 0;
      const passwordNotRequired = (uacRaw & 0x0020) !== 0;
      const smartcardRequired = (uacRaw & 0x40000) !== 0;
      const dontRequirePreauth = (uacRaw & 0x400000) !== 0;
      const trustedForDelegation = (uacRaw & 0x80000) !== 0;
      const desKeyOnly = (uacRaw & 0x200000) !== 0;

      const pwdExpFt = filetimeToIso(getFirstAttr(row.attrs, 'msDS-UserPasswordExpiryTimeComputed'));
      let passwordExpiresAt = pwdExpFt.iso;
      if (!passwordExpiresAt && !passwordNeverExpires && pwdLastFt.iso && maxPwdAgeDays) {
        passwordExpiresAt = new Date(new Date(pwdLastFt.iso).getTime() + maxPwdAgeDays * 86400000).toISOString();
      }
      const passwordExpired =
        (uacCompRaw & 0x800000) !== 0 ||
        (uacRaw & 0x800000) !== 0 ||
        (!passwordNeverExpires && Boolean(passwordExpiresAt) && new Date(passwordExpiresAt!).getTime() <= nowMs);

      const passwordAgeDays = pwdLastFt.iso
        ? Math.max(0, Math.floor((nowMs - new Date(pwdLastFt.iso).getTime()) / 86400000))
        : null;

      const lastLogonTsIso = filetimeToIso(getFirstAttr(row.attrs, 'lastLogonTimestamp')).iso;
      const lastLogonDirectIso = filetimeToIso(getFirstAttr(row.attrs, 'lastLogon')).iso;
      let lastLogon: string | null = null;
      if (lastLogonTsIso && lastLogonDirectIso) {
        lastLogon =
          new Date(lastLogonTsIso).getTime() >= new Date(lastLogonDirectIso).getTime()
            ? lastLogonTsIso
            : lastLogonDirectIso;
      } else {
        lastLogon = lastLogonTsIso || lastLogonDirectIso || null;
      }
      const neverLoggedOn = !lastLogon;
      const daysSinceLastLogon = lastLogon
        ? Math.max(0, Math.floor((nowMs - new Date(lastLogon).getTime()) / 86400000))
        : null;

      const accExpFt = filetimeToIso(getFirstAttr(row.attrs, 'accountExpires'));
      const accountNeverExpires = accExpFt.isNever || accExpFt.isZero || !accExpFt.iso;
      const accountIsExpired = Boolean(accExpFt.iso && new Date(accExpFt.iso).getTime() <= nowMs);

      const badPwdFt = filetimeToIso(getFirstAttr(row.attrs, 'badPasswordTime'));
      const whenCreated = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenCreated'));
      const whenChanged = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenChanged'));

      const ouPath = extractOuBreadcrumb(dn);
      if (ouPath && ouPath !== '-') ouSet.add(ouPath);

      const department = getFirstAttr(row.attrs, 'department');
      if (department) deptSet.add(department);

      const managerDn = getFirstAttr(row.attrs, 'manager');
      const managerDisplay = managerDn
        ? usersByDnLower.get(managerDn.toLowerCase())?.displayName || extractCnFromDn(managerDn)
        : '';

      const proxyAddresses = getAllAttrs(row.attrs, 'proxyAddresses');
      let mail = getFirstAttr(row.attrs, 'mail');
      if (!mail && proxyAddresses.length > 0) {
        const primarySmtp =
          proxyAddresses.find((p) => p.startsWith('SMTP:')) ||
          proxyAddresses.find((p) => /^smtp:/i.test(p));
        if (primarySmtp) mail = primarySmtp.replace(/^smtp:/i, '').trim();
      }

      const memberOfDns = getAllAttrs(row.attrs, 'memberOf');
      const memberOfNames = memberOfDns.map((g) => extractCnFromDn(g));
      const spns = getAllAttrs(row.attrs, 'servicePrincipalName');
      const isServiceAccount =
        spns.length > 0 ||
        /^(svc[_-]|service[_-]|msa_|gmsa_)/i.test(sam) ||
        /\bservice\s*accounts?\b/i.test(ouPath);

      const wsInfo = parseUserWorkstations(getFirstAttr(row.attrs, 'userWorkstations'));
      const logonHoursInfo = decodeLogonHoursBuffer(row.buffers['logonhours']?.[0] || null);

      const homeMDB = getFirstAttr(row.attrs, 'homeMDB');
      const mailNickname = getFirstAttr(row.attrs, 'mailNickname');
      const hasExchangeMailbox = Boolean(homeMDB || mailNickname || row.buffers['msexchmailboxguid']?.[0]);

      const objectSid = parseBinarySid(row.buffers['objectsid']?.[0]);
      const objectGuid = parseBinaryGuid(row.buffers['objectguid']?.[0]);

      // Build complete map of all non-empty attributes discovered on this user
      const attrMap: Record<string, string> = {};
      for (const [attrKeyLower, vals] of Object.entries(row.attrs)) {
        if (SKIP_RAW_BINARY_ATTRS.has(attrKeyLower)) continue;
        if (!Array.isArray(vals) || vals.length === 0) continue;
        const cleanJoined = vals
          .map((v) => String(v ?? '').replace(/\u0000/g, '').trim())
          .filter(Boolean)
          .slice(0, 25)
          .join(' | ');
        if (!cleanJoined) continue;
        // Skip accidental raw binary UTF8 garbage
        if (/[\x00-\x08\x0E-\x1F\uFFFD]/.test(cleanJoined) && cleanJoined.length > 40) continue;
        attrMap[attrKeyLower] = cleanJoined.slice(0, 600);
        discoveredAttrSet.add(attrKeyLower);
      }
      if (objectSid) attrMap['objectsid'] = objectSid;
      if (objectGuid) attrMap['objectguid'] = objectGuid;
      for (const reqExtra of extraAttrs) {
        discoveredAttrSet.add(reqExtra.toLowerCase());
      }

      const record: AdReportUserRecord = {
        dn,
        samAccountName: sam,
        userPrincipalName: getFirstAttr(row.attrs, 'userPrincipalName'),
        displayName: getFirstAttr(row.attrs, 'displayName') || getFirstAttr(row.attrs, 'cn') || sam,
        cn: getFirstAttr(row.attrs, 'cn') || extractCnFromDn(dn),
        givenName: getFirstAttr(row.attrs, 'givenName'),
        sn: getFirstAttr(row.attrs, 'sn'),
        initials: getFirstAttr(row.attrs, 'initials'),
        middleName: getFirstAttr(row.attrs, 'middleName'),
        ouPath,
        department,
        title: getFirstAttr(row.attrs, 'title'),
        company: getFirstAttr(row.attrs, 'company'),
        division: getFirstAttr(row.attrs, 'division'),
        office: getFirstAttr(row.attrs, 'physicalDeliveryOfficeName'),
        employeeID: getFirstAttr(row.attrs, 'employeeID'),
        employeeNumber: getFirstAttr(row.attrs, 'employeeNumber'),
        employeeType: getFirstAttr(row.attrs, 'employeeType'),
        managerDn,
        managerDisplay,
        directReportsCount:
          directReportsCounter.get(dn.toLowerCase()) || getAllAttrs(row.attrs, 'directReports').length,
        description: getFirstAttr(row.attrs, 'description'),
        info: getFirstAttr(row.attrs, 'info'),
        mail,
        proxyAddresses,
        telephoneNumber: getFirstAttr(row.attrs, 'telephoneNumber'),
        ipPhone: getFirstAttr(row.attrs, 'ipPhone'),
        otherTelephone: getAllAttrs(row.attrs, 'otherTelephone'),
        otherIpPhone: getAllAttrs(row.attrs, 'otherIpPhone'),
        mobile: getFirstAttr(row.attrs, 'mobile'),
        otherMobile: getAllAttrs(row.attrs, 'otherMobile'),
        homePhone: getFirstAttr(row.attrs, 'homePhone'),
        pager: getFirstAttr(row.attrs, 'pager'),
        fax: getFirstAttr(row.attrs, 'facsimileTelephoneNumber'),
        webPage: getFirstAttr(row.attrs, 'wWWHomePage') || getFirstAttr(row.attrs, 'url'),
        sipAddress: getFirstAttr(row.attrs, 'msRTCSIP-PrimaryUserAddress'),
        streetAddress: getFirstAttr(row.attrs, 'streetAddress'),
        city: getFirstAttr(row.attrs, 'l'),
        state: getFirstAttr(row.attrs, 'st'),
        postalCode: getFirstAttr(row.attrs, 'postalCode'),
        country: getFirstAttr(row.attrs, 'co'),
        countryCode: getFirstAttr(row.attrs, 'c'),
        accountEnabled,
        accountLocked,
        passwordNeverExpires,
        mustChangePasswordNextLogon,
        userCannotChangePassword,
        passwordNotRequired,
        passwordExpired,
        smartcardRequired,
        dontRequirePreauth,
        trustedForDelegation,
        desKeyOnly,
        adminCount: Math.max(0, Number(getFirstAttr(row.attrs, 'adminCount') || 0) || 0),
        isServiceAccount,
        userAccountControl: uacRaw,
        uacFlags: decodeUacFlags(uacRaw, uacCompRaw),
        pwdLastSet: pwdLastFt.iso,
        passwordAgeDays,
        passwordExpiresAt,
        lastLogon,
        daysSinceLastLogon,
        neverLoggedOn,
        logonCount: Math.max(0, Number(getFirstAttr(row.attrs, 'logonCount') || 0) || 0),
        badPwdCount: Math.max(0, Number(getFirstAttr(row.attrs, 'badPwdCount') || 0) || 0),
        badPasswordTime: badPwdFt.iso,
        lockoutTime: lockoutFt.iso,
        accountExpires: accExpFt.iso,
        accountNeverExpires,
        accountIsExpired,
        whenCreated,
        whenChanged,
        profilePath: getFirstAttr(row.attrs, 'profilePath'),
        scriptPath: getFirstAttr(row.attrs, 'scriptPath'),
        homeDirectory: getFirstAttr(row.attrs, 'homeDirectory'),
        homeDrive: getFirstAttr(row.attrs, 'homeDrive'),
        userWorkstations: wsInfo.userWorkstationsRaw,
        logonHoursRestricted: logonHoursInfo.mode === 'restricted',
        logonHoursSummary: logonHoursInfo.summaryEn,
        primaryGroupID: getFirstAttr(row.attrs, 'primaryGroupID') || '513',
        memberOfCount: memberOfDns.length,
        memberOfNames,
        mailNickname,
        homeMDB,
        hasExchangeMailbox,
        servicePrincipalNameCount: spns.length,
        objectSid,
        objectGuid,
        attributes: attrMap,
      };

      users.push(record);
    }

    users.sort((a, b) =>
      (a.displayName || a.samAccountName).localeCompare(b.displayName || b.samAccountName, undefined, {
        sensitivity: 'base',
      })
    );

    const matchedUsers = filterAdReportUsers(users, rawInput.querySpec);

    // Build Department stats across scanned users
    const deptStatMap = new Map<string, AdReportDepartmentStat>();
    for (const u of users) {
      const deptKey = u.department.trim() || '__empty__';
      const cur = deptStatMap.get(deptKey) || {
        department: u.department.trim() || '',
        total: 0,
        enabled: 0,
        disabled: 0,
        passwordNeverExpires: 0,
        missingPhone: 0,
        missingEmail: 0,
        missingTitle: 0,
      };
      cur.total += 1;
      if (u.accountEnabled) cur.enabled += 1;
      else cur.disabled += 1;
      if (u.passwordNeverExpires) cur.passwordNeverExpires += 1;
      if (!u.telephoneNumber && !u.ipPhone && !u.mobile) cur.missingPhone += 1;
      if (!u.mail) cur.missingEmail += 1;
      if (!u.title) cur.missingTitle += 1;
      deptStatMap.set(deptKey, cur);
    }

    const departmentStats = Array.from(deptStatMap.values()).sort((a, b) => b.total - a.total);
    const departments = Array.from(deptSet).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' })
    );
    const ous = Array.from(ouSet).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    const discoveredAttributes = Array.from(discoveredAttrSet).sort((a, b) => a.localeCompare(b));

    // Merge catalog with discovered custom schema attributes
    const knownLower = new Set<string>();
    for (const meta of AD_USER_REPORT_ATTRIBUTES) {
      knownLower.add(meta.key.toLowerCase());
      if (meta.ldapName) knownLower.add(meta.ldapName.toLowerCase());
    }
    const dynamicCatalog: AdReportAttributeMeta[] = [...AD_USER_REPORT_ATTRIBUTES];
    for (const attrLower of discoveredAttributes) {
      if (knownLower.has(attrLower)) continue;
      dynamicCatalog.push({
        key: attrLower,
        ldapName: attrLower,
        labelEn: attrLower,
        labelFa: attrLower,
        category: 'custom',
        valueType: 'string',
      });
    }

    return {
      collectedAt: new Date().toISOString(),
      authSource,
      connectionInfo: {
        domainName: session.domainName,
        domainController: session.host,
        port: session.port,
        method: session.useSsl ? 'ldaps' : 'ldap',
        pdcHost,
        defaultNamingContext: baseDn,
        includeAllSchemaAttributes,
      },
      domainPolicy: {
        maxPwdAgeDays,
        lockoutThreshold,
        lockoutDurationMinutes,
      },
      summary: {
        totalUsersScanned: users.length,
        matchedUsersCount: matchedUsers.length,
        enabledCount: users.filter((u) => u.accountEnabled).length,
        disabledCount: users.filter((u) => !u.accountEnabled).length,
        lockedCount: users.filter((u) => u.accountLocked).length,
        passwordNeverExpiresCount: users.filter((u) => u.passwordNeverExpires).length,
        missingPhoneCount: users.filter((u) => !u.telephoneNumber && !u.ipPhone && !u.mobile).length,
        missingExtensionCount: users.filter((u) => !u.ipPhone && !u.telephoneNumber).length,
        missingEmailCount: users.filter((u) => !u.mail).length,
        missingTitleCount: users.filter((u) => !u.title).length,
        missingDepartmentCount: users.filter((u) => !u.department).length,
        neverLoggedOnCount: users.filter((u) => u.neverLoggedOn).length,
        departmentsCount: departments.length,
      },
      departments,
      departmentStats,
      ous,
      discoveredAttributes,
      extraAttributesRequested: extraAttrs,
      attributeCatalog: dynamicCatalog,
      users,
    };
  } finally {
    try {
      session.close();
    } catch {}
  }
}
