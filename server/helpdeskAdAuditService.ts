import ldap from 'ldapjs';
import { getActiveDirectoryConfig } from './db';
import {
  ActiveLdapSession,
  adDurationToMinutes,
  decodeLogonHoursBuffer,
  dedupeStrings,
  discoverDcHostsWithPdc,
  dnToDomainName,
  escapeLdapFilterValue,
  extractCnFromDn,
  extractOuBreadcrumb,
  filetimeToIso,
  getAllAttrs,
  getFirstAttr,
  ldapSearchEntries,
  openAuthenticatedLdapSession,
  parseBinarySid,
  parseUserWorkstations,
  splitUsernameParts,
  validateSafeHostOrIp,
} from './helpdeskUserService';

export interface AdAuditConnectionInput {
  domainController?: string;
  ldapProtocol?: 'auto' | 'ldaps' | 'ldap';
  adminUsername?: string;
  adminPassword?: string;
  expiringWithinDays?: number;
  stalePasswordMonths?: number;
  multiDcEnabled?: boolean;
}

export interface AdAuditDcStatus {
  host: string;
  role: 'pdc' | 'dc';
  reachable: boolean;
  portUsed: number | null;
  protocolUsed: 'ldaps' | 'ldap' | null;
  badPwdUsersFound: number;
  error?: string;
}

export interface AdAuditPrivilegedGroupSummary {
  key: 'domain_admins' | 'enterprise_admins' | 'schema_admins' | 'account_operators';
  cn: string;
  dn: string;
  rid: string;
  foundInAd: boolean;
  directCount: number;
  nestedOnlyCount: number;
  totalUniqueMembers: number;
  disabledMemberCount: number;
  passwordNeverExpiresCount: number;
}

export interface AdAuditNestedMemberItem {
  id: string;
  privilegedGroupKey: 'domain_admins' | 'enterprise_admins' | 'schema_admins' | 'account_operators';
  privilegedGroupCn: string;
  memberType: 'user' | 'computer' | 'group' | 'foreign_security_principal' | 'other';
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  dn: string;
  ouPath: string;
  department: string;
  title: string;
  mail: string;
  accountEnabled: boolean | null;
  accountLocked: boolean | null;
  passwordNeverExpires: boolean | null;
  lastLogon: string | null;
  pwdLastSet: string | null;
  membershipType: 'direct' | 'nested';
  nestingDepth: number;
  chainPaths: string[][];
}

export interface AdAuditFailedLogonItem {
  dn: string;
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  department: string;
  title: string;
  mail: string;
  ouPath: string;
  accountEnabled: boolean;
  accountLocked: boolean;
  lockoutTime: string | null;
  totalBadPwdCount: number;
  maxDcBadPwdCount: number;
  latestBadPasswordTime: string | null;
  lockoutThreshold: number | null;
  attemptsRemaining: number | null;
  riskLevel: 'locked' | 'imminent' | 'elevated' | 'low';
  dcBreakdown: Array<{
    dcHost: string;
    badPwdCount: number;
    badPasswordTime: string | null;
  }>;
  directGroupsCount: number;
}

export interface AdAuditExpiringAccountItem {
  dn: string;
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  department: string;
  title: string;
  mail: string;
  ouPath: string;
  description: string;
  accountEnabled: boolean;
  accountLocked: boolean;
  accountExpires: string | null;
  daysUntilExpiry: number | null;
  expiryStatus: 'expired' | 'expiring_soon' | 'scheduled_future' | 'disabled_with_groups';
  lastLogon: string | null;
  whenCreated: string | null;
  directGroupsCount: number;
  privilegedGroupNames: string[];
  directGroupNames: string[];
}

export interface AdAuditDangerousFlagItem {
  dn: string;
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  department: string;
  title: string;
  mail: string;
  ouPath: string;
  accountEnabled: boolean;
  isServiceAccount: boolean;
  spnCount: number;
  passwordNeverExpires: boolean;
  passwdNotReqd: boolean;
  desKeyOnly: boolean;
  uacRaw: number;
  uacFlags: string[];
  severity: 'critical' | 'high' | 'medium';
  pwdLastSet: string | null;
  lastLogon: string | null;
}

export interface AdAuditPasswordAgeItem {
  dn: string;
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  department: string;
  title: string;
  mail: string;
  ouPath: string;
  accountEnabled: boolean;
  passwordNeverExpires: boolean;
  isServiceAccount: boolean;
  spns: string[];
  pwdLastSet: string | null;
  passwordAgeDays: number | null;
  passwordAgeMonths: number | null;
  ageCategory: 'never_changed' | 'over_365d' | 'over_180d' | 'over_90d' | 'recent';
  lastLogon: string | null;
}

export interface AdAuditLogonRestrictionItem {
  dn: string;
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  department: string;
  title: string;
  mail: string;
  ouPath: string;
  accountEnabled: boolean;
  hasHoursRestriction: boolean;
  hasWorkstationRestriction: boolean;
  logonHoursMode: 'unrestricted_24_7' | 'restricted' | 'unknown';
  allowedHoursCount: number | null;
  logonHoursSummaryEn: string;
  logonHoursSummaryFa: string;
  allowedWorkstations: string[];
  userWorkstationsRaw: string;
  lastLogon: string | null;
}

export interface AdAuditProfileHygieneItem {
  dn: string;
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  ouPath: string;
  accountEnabled: boolean;
  mail: string;
  telephoneNumber: string;
  mobile: string;
  employeeId: string;
  department: string;
  title: string;
  missingMail: boolean;
  missingPhone: boolean;
  missingEmployeeId: boolean;
  missingDepartment: boolean;
  missingCount: number;
  completenessPercent: number;
  lastLogon: string | null;
}

export interface AdUserGroupMembershipDetail {
  dn: string;
  cn: string;
  samAccountName: string;
  description: string;
  ouPath: string;
  membershipType: 'primary' | 'direct' | 'nested';
  isPrivileged: boolean;
  privilegedTag: string | null;
  groupScope: 'Global' | 'DomainLocal' | 'Universal' | 'BuiltinLocal' | 'Unknown';
  groupCategory: 'Security' | 'Distribution';
}

export interface AdUserGroupDrilldownResult {
  found: boolean;
  collectedAt: string;
  domainController: string;
  domainName: string;
  user: {
    dn: string;
    samAccountName: string;
    displayName: string;
    userPrincipalName: string;
    department: string;
    title: string;
    mail: string;
    ouPath: string;
    accountEnabled: boolean;
    accountLocked: boolean;
    accountExpires: string | null;
  };
  summary: {
    totalGroups: number;
    directCount: number;
    nestedCount: number;
    primaryCount: number;
    privilegedCount: number;
  };
  groups: AdUserGroupMembershipDetail[];
}

export interface AdSecurityAndHygieneAuditResult {
  collectedAt: string;
  authSource: 'ram_admin' | 'panel_ad_config';
  connectionInfo: {
    domainName: string;
    domainController: string;
    port: number;
    method: 'ldaps' | 'ldap';
    pdcHost: string;
    defaultNamingContext: string;
    multiDcQueriedCount: number;
    multiDcReachableCount: number;
    adSearchLimitNote?: string;
  };
  domainPolicy: {
    lockoutThreshold: number | null;
    lockoutDurationMinutes: number | null;
    lockoutObservationMinutes: number | null;
    maxPwdAgeDays: number | null;
  };
  dcStatuses: AdAuditDcStatus[];
  summary: {
    totalUsersScanned: number;
    enabledUsers: number;
    disabledUsers: number;
    totalGroupsScanned: number;
    privilegedTotalUniqueMembers: number;
    failedLogonAccountsCount: number;
    imminentLockoutCount: number;
    currentlyLockedCount: number;
    expiringOrExpiredCount: number;
    disabledWithGroupsCount: number;
    dangerousFlagsCount: number;
    stalePasswordsCount: number;
    restrictedLogonUsersCount: number;
    hygieneGapUsersCount: number;
  };
  privilegedGroupSummaries: AdAuditPrivilegedGroupSummary[];
  nestedPrivilegedMembers: AdAuditNestedMemberItem[];
  failedLogons: AdAuditFailedLogonItem[];
  expiringAccounts: AdAuditExpiringAccountItem[];
  dangerousUacFlags: AdAuditDangerousFlagItem[];
  passwordAge: AdAuditPasswordAgeItem[];
  logonRestrictions: AdAuditLogonRestrictionItem[];
  profileHygiene: AdAuditProfileHygieneItem[];
}

interface RawLdapEntry {
  attrs: Record<string, string[]>;
  buffers: Record<string, Buffer[]>;
  dn: string;
}

const PRIVILEGED_TARGET_DEFS: Array<{
  key: 'domain_admins' | 'enterprise_admins' | 'schema_admins' | 'account_operators';
  cnCanonical: string;
  rid: string;
  matchCns: string[];
}> = [
  {
    key: 'domain_admins',
    cnCanonical: 'Domain Admins',
    rid: '512',
    matchCns: ['domain admins'],
  },
  {
    key: 'enterprise_admins',
    cnCanonical: 'Enterprise Admins',
    rid: '519',
    matchCns: ['enterprise admins'],
  },
  {
    key: 'schema_admins',
    cnCanonical: 'Schema Admins',
    rid: '518',
    matchCns: ['schema admins'],
  },
  {
    key: 'account_operators',
    cnCanonical: 'Account Operators',
    rid: '548',
    matchCns: ['account operators'],
  },
];

const PRIVILEGED_CN_LOWER_SET = new Set([
  'domain admins',
  'enterprise admins',
  'schema admins',
  'account operators',
  'administrators',
  'backup operators',
  'server operators',
  'print operators',
  'dnsadmins',
  'group policy creator owners',
]);

function extractEntryFields(entry: any): RawLdapEntry {
  const attrs: Record<string, string[]> = {};
  const buffers: Record<string, Buffer[]> = {};
  if (!entry) return { attrs, buffers, dn: '' };

  const recordAttr = (nameRaw: string, valsRaw: any, bufsRaw?: any) => {
    const key = String(nameRaw || '').toLowerCase();
    if (!key) return;
    const arr = Array.isArray(valsRaw) ? valsRaw : valsRaw != null ? [valsRaw] : [];
    const bufArr = Array.isArray(bufsRaw) ? bufsRaw : [];
    const strOut: string[] = [];
    const binOut: Buffer[] = [];
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (Buffer.isBuffer(v)) {
        binOut.push(v);
        strOut.push(v.toString('utf8'));
      } else if (v != null) {
        strOut.push(String(v));
      }
    }
    for (const b of bufArr) {
      if (Buffer.isBuffer(b)) binOut.push(b);
    }
    if (strOut.length > 0) attrs[key] = strOut;
    if (binOut.length > 0) buffers[key] = binOut;
  };

  if (Array.isArray(entry.attributes)) {
    for (const a of entry.attributes) {
      if (!a?.type) continue;
      recordAttr(a.type, a.vals ?? a.values, a.buffers);
    }
  }
  try {
    const pojo =
      typeof entry._pojo === 'function'
        ? entry._pojo()
        : entry.pojo && typeof entry.pojo === 'object'
        ? entry.pojo
        : null;
    if (Array.isArray(pojo?.attributes)) {
      for (const a of pojo.attributes) {
        if (!a?.type) continue;
        if (!attrs[String(a.type).toLowerCase()]) {
          recordAttr(a.type, a.values ?? a.vals, a.buffers);
        }
      }
    }
  } catch {}

  const dn = String(entry.dn || entry.objectName || attrs.distinguishedname?.[0] || '');
  return { attrs, buffers, dn };
}

export async function ldapSearchPagedEntries(
  client: ldap.Client,
  searchBase: string,
  options: ldap.SearchOptions,
  controls?: any,
  maxWaitMs = 25000
): Promise<RawLdapEntry[]> {
  const execOnce = (searchOpts: ldap.SearchOptions): Promise<{ rows: RawLdapEntry[]; error?: any }> => {
    return new Promise((resolve) => {
      const rows: RawLdapEntry[] = [];
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const onClientClose = () => {
        done(rows.length > 0 ? undefined : new Error('LDAP connection closed during paged search'));
      };
      const onClientError = (cErr: any) => {
        done(rows.length > 0 ? undefined : cErr || new Error('LDAP client error during paged search'));
      };

      const cleanup = () => {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        try {
          client.removeListener('close', onClientClose);
          client.removeListener('error', onClientError);
        } catch {}
      };

      const done = (error?: any) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({ rows, error });
      };

      timer = setTimeout(() => {
        done(rows.length > 0 ? undefined : new Error('LDAP paged search timed out'));
      }, Math.max(3000, maxWaitMs));

      try {
        client.on('close', onClientClose);
        client.on('error', onClientError);
      } catch {}

      const handleSearch = (err: any, res: any) => {
        if (err || !res) {
          return done(err || new Error('LDAP paged search stream unavailable'));
        }
        res.on('searchEntry', (entry: any) => {
          rows.push(extractEntryFields(entry));
        });
        res.on('searchReference', () => {});
        res.on('pageError', (pErr: any) => {
          if (rows.length === 0) {
            done(pErr || new Error('LDAP paged search page error'));
          } else {
            done(undefined);
          }
        });
        res.on('error', (sErr: any) => done(sErr));
        res.on('end', () => done(undefined));
      };

      if (controls) {
        client.search(searchBase, searchOpts, controls, handleSearch);
      } else {
        client.search(searchBase, searchOpts, handleSearch);
      }
    });
  };

  const pagedOpts: ldap.SearchOptions = {
    ...options,
    paged: { pageSize: 500, pagePause: false },
  };
  const first = await execOnce(pagedOpts);
  if (!first.error) {
    return first.rows;
  }

  const errMsg = String(first.error?.message || first.error || '');
  const errName = String(first.error?.name || '');
  if (
    first.rows.length === 0 &&
    (errName === 'PagedError' ||
      errName === 'UnavailableCriticalExtensionError' ||
      errName === 'ProtocolError' ||
      /paged|control/i.test(errMsg))
  ) {
    const nonPaged: ldap.SearchOptions = { ...options };
    delete nonPaged.paged;
    const retry = await execOnce(nonPaged);
    if (!retry.error || retry.rows.length > 0) {
      return retry.rows;
    }
    throw retry.error;
  }

  if (first.rows.length > 0) {
    return first.rows;
  }
  throw first.error;
}

function classifyGroupType(rawVal: string): {
  groupScope: 'Global' | 'DomainLocal' | 'Universal' | 'BuiltinLocal' | 'Unknown';
  groupCategory: 'Security' | 'Distribution';
} {
  const n = Number(rawVal);
  if (!Number.isFinite(n)) {
    return { groupScope: 'Unknown', groupCategory: 'Security' };
  }
  const signed = n | 0;
  const isSecurity = (signed & -2147483648) !== 0; // 0x80000000
  let scope: 'Global' | 'DomainLocal' | 'Universal' | 'BuiltinLocal' | 'Unknown' = 'Unknown';
  if ((signed & 0x01) !== 0) scope = 'BuiltinLocal';
  else if ((signed & 0x08) !== 0) scope = 'Universal';
  else if ((signed & 0x04) !== 0) scope = 'DomainLocal';
  else if ((signed & 0x02) !== 0) scope = 'Global';
  return {
    groupScope: scope,
    groupCategory: isSecurity ? 'Security' : 'Distribution',
  };
}

function getSidRid(sid: string): string {
  if (!sid || !sid.includes('-')) return '';
  return sid.split('-').pop() || '';
}

function sanitizeAdInputCredentials(input: AdAuditConnectionInput) {
  const explicitDc = validateSafeHostOrIp(input.domainController, 'Domain Controller');
  const adminUsername = String(input.adminUsername || '').trim();
  const adminPassword = String(input.adminPassword || '');
  if (adminUsername && adminUsername.length > 160) {
    throw new Error('Invalid administrator username length.');
  }
  return {
    explicitDc,
    ldapProtocol: input.ldapProtocol || 'auto',
    adminUsername,
    adminPassword,
    expiringWithinDays: Math.min(365, Math.max(1, Number(input.expiringWithinDays) || 30)),
    stalePasswordMonths: Math.min(120, Math.max(1, Number(input.stalePasswordMonths) || 6)),
    multiDcEnabled: input.multiDcEnabled !== false,
  };
}

export async function openAdAuditSession(input: AdAuditConnectionInput): Promise<{
  session: ActiveLdapSession;
  authSource: 'ram_admin' | 'panel_ad_config';
  adConfig: any;
  dcCandidates: string[];
  pdcHost: string;
  effectiveAdminUser: string;
  effectiveAdminPass: string;
  ldapProtocol: 'auto' | 'ldaps' | 'ldap';
}> {
  const clean = sanitizeAdInputCredentials(input);
  const adConfig = await getActiveDirectoryConfig().catch(() => ({}));

  const hasRamCreds = Boolean(clean.adminUsername && clean.adminPassword);
  const effectiveAdminUser = hasRamCreds ? clean.adminUsername : String(adConfig?.bindUser || '').trim();
  const effectiveAdminPass = hasRamCreds ? clean.adminPassword : String(adConfig?.bindPassword || '');
  const authSource: 'ram_admin' | 'panel_ad_config' = hasRamCreds ? 'ram_admin' : 'panel_ad_config';

  if (!effectiveAdminUser || !effectiveAdminPass) {
    const err: any = new Error(
      'Active Directory bind credentials are not configured in Panel Settings and no RAM Domain Admin credentials were supplied.'
    );
    err.reasonFa =
      'اطلاعات اتصال Active Directory در تنظیمات پنل ذخیره نشده و نام کاربری/رمز عبور ادمین در حافظه موقت نیز وارد نشده است.';
    err.statusCode = 400;
    throw err;
  }

  const adminParts = splitUsernameParts(effectiveAdminUser);
  const domainHints = dedupeStrings([
    adConfig?.domain,
    adminParts.domain,
  ]).filter((d) => d.includes('.'));

  const { candidates: dcCandidates, pdcHost } = await discoverDcHostsWithPdc({
    explicitDc: clean.explicitDc,
    adConfig,
    domainHints,
  });

  if (dcCandidates.length === 0) {
    const err: any = new Error(
      'No Domain Controller host could be resolved from Panel AD settings or DNS SRV records. Specify a Domain Controller IP/FQDN.'
    );
    err.reasonFa =
      'هیچ دامین کنترلری از تنظیمات AD پنل یا رکوردهای DNS SRV یافت نشد. لطفاً آدرس IP یا FQDN دامین کنترلر را وارد کنید.';
    err.statusCode = 400;
    throw err;
  }

  const preferredProto: 'auto' | 'ldaps' | 'ldap' =
    clean.ldapProtocol !== 'auto'
      ? clean.ldapProtocol
      : adConfig?.useSsl === true
      ? 'auto'
      : 'auto';

  const { session, errors } = await openAuthenticatedLdapSession({
    input: {
      targetUsername: effectiveAdminUser,
      adminUsername: effectiveAdminUser,
      adminPassword: effectiveAdminPass,
      domainController: clean.explicitDc || adConfig?.server,
      ldapProtocol: preferredProto,
    },
    adConfig,
    dcCandidates,
    domainHints,
  });

  if (!session) {
    const err: any = new Error(
      `Failed to bind to Active Directory (${errors.slice(0, 3).join(' | ') || 'Unreachable'})`
    );
    err.reasonFa = `برقراری نشست LDAP/LDAPS با اکتیو دایرکتوری ناموفق بود (${errors.slice(0, 2).join(' | ') || 'عدم دسترسی شبکه یا خطای احراز هویت'}).`;
    err.statusCode = 502;
    throw err;
  }

  return {
    session,
    authSource,
    adConfig,
    dcCandidates,
    pdcHost: pdcHost || session.host,
    effectiveAdminUser,
    effectiveAdminPass,
    ldapProtocol: preferredProto,
  };
}

function decodeUacList(uac: number): string[] {
  const map: Array<[number, string]> = [
    [0x0002, 'ACCOUNTDISABLE'],
    [0x0010, 'LOCKOUT'],
    [0x0020, 'PASSWD_NOTREQD'],
    [0x0040, 'PASSWD_CANT_CHANGE'],
    [0x0200, 'NORMAL_ACCOUNT'],
    [0x10000, 'DONT_EXPIRE_PASSWORD'],
    [0x40000, 'SMARTCARD_REQUIRED'],
    [0x200000, 'USE_DES_KEY_ONLY'],
    [0x800000, 'PASSWORD_EXPIRED'],
  ];
  return map.filter(([bit]) => (uac & bit) !== 0).map(([, name]) => name);
}

export async function collectAdSecurityAndHygieneAudit(
  rawInput: AdAuditConnectionInput
): Promise<AdSecurityAndHygieneAuditResult> {
  const clean = sanitizeAdInputCredentials(rawInput);
  const ctx = await openAdAuditSession(rawInput);
  const { session, authSource, dcCandidates, pdcHost, effectiveAdminUser, effectiveAdminPass, adConfig } = ctx;

  try {
    const baseDn = session.defaultNamingContext || adConfig?.baseDn || '';
    if (!baseDn) {
      throw new Error('Could not resolve Active Directory Default Naming Context (Base DN).');
    }

    // 1. Query Domain Root Password & Lockout Policy
    let lockoutThreshold: number | null = null;
    let lockoutDurationMinutes: number | null = null;
    let lockoutObservationMinutes: number | null = null;
    let maxPwdAgeDays: number | null = null;
    try {
      const domainRootRows = await ldapSearchEntries(session.client, baseDn, {
        scope: 'base',
        filter: '(objectClass=domainDNS)',
        attributes: ['lockoutThreshold', 'lockoutDuration', 'lockOutObservationWindow', 'maxPwdAge'],
      });
      if (domainRootRows[0]) {
        const a = domainRootRows[0].attrs;
        const rawThresh = getFirstAttr(a, 'lockoutThreshold');
        if (rawThresh !== '' && Number.isFinite(Number(rawThresh))) {
          lockoutThreshold = Number(rawThresh);
        }
        lockoutDurationMinutes = adDurationToMinutes(getFirstAttr(a, 'lockoutDuration'));
        lockoutObservationMinutes = adDurationToMinutes(getFirstAttr(a, 'lockOutObservationWindow'));
        const maxPwdMin = adDurationToMinutes(getFirstAttr(a, 'maxPwdAge'));
        if (maxPwdMin && maxPwdMin > 0) {
          maxPwdAgeDays = Math.round(maxPwdMin / 1440);
        }
      }
    } catch {}

    // 2. Paged scan of all Groups (needed for exact recursive nesting paths AND Primary Group RIDs)
    const groupRows = await ldapSearchPagedEntries(session.client, baseDn, {
      scope: 'sub',
      filter: '(objectCategory=group)',
      attributes: [
        'distinguishedName',
        'cn',
        'sAMAccountName',
        'description',
        'groupType',
        'member',
        'objectSid',
        'primaryGroupToken',
      ],
    });

    interface GroupNode {
      dn: string;
      dnLower: string;
      cn: string;
      sam: string;
      description: string;
      sid: string;
      rid: string;
      primaryGroupToken: string;
      groupScope: 'Global' | 'DomainLocal' | 'Universal' | 'BuiltinLocal' | 'Unknown';
      groupCategory: 'Security' | 'Distribution';
      membersDn: string[];
    }

    const groupByDnLower = new Map<string, GroupNode>();
    const groupByRid = new Map<string, GroupNode>();
    const groupByCnLower = new Map<string, GroupNode>();

    for (const row of groupRows) {
      const dn = row.dn || getFirstAttr(row.attrs, 'distinguishedName');
      if (!dn) continue;
      const cn = getFirstAttr(row.attrs, 'cn') || extractCnFromDn(dn);
      const sam = getFirstAttr(row.attrs, 'sAMAccountName') || cn;
      const sid = parseBinarySid(row.buffers['objectsid']?.[0]);
      const rid = getSidRid(sid);
      const pgToken = getFirstAttr(row.attrs, 'primaryGroupToken') || rid;
      const { groupScope, groupCategory } = classifyGroupType(getFirstAttr(row.attrs, 'groupType'));
      const node: GroupNode = {
        dn,
        dnLower: dn.toLowerCase(),
        cn,
        sam,
        description: getFirstAttr(row.attrs, 'description'),
        sid,
        rid,
        primaryGroupToken: pgToken,
        groupScope,
        groupCategory,
        membersDn: getAllAttrs(row.attrs, 'member'),
      };
      groupByDnLower.set(node.dnLower, node);
      if (rid) groupByRid.set(rid, node);
      if (cn) groupByCnLower.set(cn.toLowerCase(), node);
    }

    // 3. Paged scan of all Users
    const userSearchScope = baseDn;
    const userRows = await ldapSearchPagedEntries(session.client, userSearchScope, {
      scope: 'sub',
      filter: '(&(objectCategory=person)(objectClass=user))',
      attributes: [
        'distinguishedName',
        'sAMAccountName',
        'userPrincipalName',
        'displayName',
        'cn',
        'mail',
        'proxyAddresses',
        'telephoneNumber',
        'otherTelephone',
        'ipPhone',
        'mobile',
        'otherMobile',
        'employeeID',
        'employeeNumber',
        'department',
        'title',
        'company',
        'description',
        'userAccountControl',
        'msDS-User-Account-Control-Computed',
        'pwdLastSet',
        'accountExpires',
        'badPwdCount',
        'badPasswordTime',
        'lockoutTime',
        'lastLogonTimestamp',
        'lastLogon',
        'userWorkstations',
        'logonHours',
        'servicePrincipalName',
        'memberOf',
        'primaryGroupID',
        'whenCreated',
      ],
    });

    interface ParsedUserRecord {
      dn: string;
      dnLower: string;
      samAccountName: string;
      displayName: string;
      userPrincipalName: string;
      ouPath: string;
      department: string;
      title: string;
      description: string;
      mail: string;
      telephoneNumber: string;
      mobile: string;
      employeeId: string;
      uacRaw: number;
      uacComputed: number;
      uacFlags: string[];
      accountEnabled: boolean;
      accountLocked: boolean;
      lockoutTime: string | null;
      passwordNeverExpires: boolean;
      passwdNotReqd: boolean;
      desKeyOnly: boolean;
      pwdLastSetIso: string | null;
      pwdLastSetZero: boolean;
      accountExpiresIso: string | null;
      accountExpiresNever: boolean;
      badPwdCount: number;
      badPasswordTimeIso: string | null;
      lastLogonIso: string | null;
      whenCreatedIso: string | null;
      spns: string[];
      isServiceAccount: boolean;
      userWorkstationsRaw: string;
      allowedWorkstations: string[];
      logonHoursInfo: ReturnType<typeof decodeLogonHoursBuffer>;
      memberOfDns: string[];
      primaryGroupId: string;
      directGroupNames: string[];
      privilegedGroupNames: string[];
    }

    const usersByDnLower = new Map<string, ParsedUserRecord>();
    const parsedUsers: ParsedUserRecord[] = [];
    const nowMs = Date.now();
    const lockDurMs = lockoutDurationMinutes && lockoutDurationMinutes > 0 ? lockoutDurationMinutes * 60000 : null;

    for (const row of userRows) {
      const dn = row.dn || getFirstAttr(row.attrs, 'distinguishedName');
      const sam = getFirstAttr(row.attrs, 'sAMAccountName');
      if (!dn || !sam) continue;

      const uacRaw = Number(getFirstAttr(row.attrs, 'userAccountControl') || 0);
      const uacCompRaw = Number(getFirstAttr(row.attrs, 'msDS-User-Account-Control-Computed') || 0);
      const accountEnabled = (uacRaw & 0x0002) === 0;
      const lockoutFt = filetimeToIso(getFirstAttr(row.attrs, 'lockoutTime'));
      let accountLocked = (uacCompRaw & 0x0010) !== 0 || (uacRaw & 0x0010) !== 0;
      if (!accountLocked && lockoutFt.iso) {
        const lockMs = new Date(lockoutFt.iso).getTime();
        if (lockDurMs === null || nowMs - lockMs < lockDurMs) {
          accountLocked = true;
        }
      }

      const pwdLastFt = filetimeToIso(getFirstAttr(row.attrs, 'pwdLastSet'));
      const accExpFt = filetimeToIso(getFirstAttr(row.attrs, 'accountExpires'));
      const badPwdFt = filetimeToIso(getFirstAttr(row.attrs, 'badPasswordTime'));
      const lastLogonFt = filetimeToIso(
        getFirstAttr(row.attrs, 'lastLogon') || getFirstAttr(row.attrs, 'lastLogonTimestamp')
      );
      const createdFt = getFirstAttr(row.attrs, 'whenCreated');
      const whenCreatedIso =
        createdFt && /^\d{14}/.test(createdFt)
          ? new Date(
              `${createdFt.slice(0, 4)}-${createdFt.slice(4, 6)}-${createdFt.slice(6, 8)}T${createdFt.slice(
                8,
                10
              )}:${createdFt.slice(10, 12)}:${createdFt.slice(12, 14)}Z`
            ).toISOString()
          : null;

      // Primary mail or SMTP proxy address fallback
      let mail = getFirstAttr(row.attrs, 'mail');
      if (!mail) {
        const proxies = getAllAttrs(row.attrs, 'proxyAddresses');
        const primarySmtp = proxies.find((p) => p.startsWith('SMTP:')) || proxies.find((p) => /^smtp:/i.test(p));
        if (primarySmtp) mail = primarySmtp.replace(/^smtp:/i, '').trim();
      }

      const telephoneNumber = dedupeStrings([
        getFirstAttr(row.attrs, 'telephoneNumber'),
        getFirstAttr(row.attrs, 'ipPhone'),
        ...getAllAttrs(row.attrs, 'otherTelephone'),
      ]).join(', ');

      const mobile = dedupeStrings([
        getFirstAttr(row.attrs, 'mobile'),
        ...getAllAttrs(row.attrs, 'otherMobile'),
      ]).join(', ');

      const employeeId = getFirstAttr(row.attrs, 'employeeID') || getFirstAttr(row.attrs, 'employeeNumber');
      const spns = getAllAttrs(row.attrs, 'servicePrincipalName');
      const ouPath = extractOuBreadcrumb(dn);
      const isServiceAccount =
        spns.length > 0 ||
        /^(svc[_-]|service[_-]|msa_|gmsa_)/i.test(sam) ||
        /\bservice\s*accounts?\b/i.test(ouPath);

      const wsParsed = parseUserWorkstations(getFirstAttr(row.attrs, 'userWorkstations'));
      const logonHoursBuf = row.buffers['logonhours']?.[0] || null;
      const logonHoursInfo = decodeLogonHoursBuffer(logonHoursBuf);

      const memberOfDns = getAllAttrs(row.attrs, 'memberOf');
      const primaryGroupId = getFirstAttr(row.attrs, 'primaryGroupID') || '513';
      const primaryGroupNode = groupByRid.get(primaryGroupId);
      const directGroupNames = dedupeStrings([
        ...memberOfDns.map((gdn) => groupByDnLower.get(gdn.toLowerCase())?.cn || extractCnFromDn(gdn)),
        ...(primaryGroupNode && primaryGroupId !== '513' ? [primaryGroupNode.cn] : []),
      ]);
      const privilegedGroupNames = directGroupNames.filter((cn) =>
        PRIVILEGED_CN_LOWER_SET.has(cn.trim().toLowerCase())
      );

      const rec: ParsedUserRecord = {
        dn,
        dnLower: dn.toLowerCase(),
        samAccountName: sam,
        displayName: getFirstAttr(row.attrs, 'displayName') || getFirstAttr(row.attrs, 'cn') || sam,
        userPrincipalName: getFirstAttr(row.attrs, 'userPrincipalName'),
        ouPath,
        department: getFirstAttr(row.attrs, 'department'),
        title: getFirstAttr(row.attrs, 'title'),
        description: getFirstAttr(row.attrs, 'description'),
        mail,
        telephoneNumber,
        mobile,
        employeeId,
        uacRaw,
        uacComputed: uacCompRaw,
        uacFlags: decodeUacList(uacRaw),
        accountEnabled,
        accountLocked,
        lockoutTime: lockoutFt.iso,
        passwordNeverExpires: (uacRaw & 0x10000) !== 0,
        passwdNotReqd: (uacRaw & 0x0020) !== 0,
        desKeyOnly: (uacRaw & 0x200000) !== 0,
        pwdLastSetIso: pwdLastFt.iso,
        pwdLastSetZero: pwdLastFt.isZero,
        accountExpiresIso: accExpFt.iso,
        accountExpiresNever: accExpFt.isNever || accExpFt.isZero,
        badPwdCount: Math.max(0, Number(getFirstAttr(row.attrs, 'badPwdCount') || 0) || 0),
        badPasswordTimeIso: badPwdFt.iso,
        lastLogonIso: lastLogonFt.iso,
        whenCreatedIso,
        spns,
        isServiceAccount,
        userWorkstationsRaw: wsParsed.userWorkstationsRaw,
        allowedWorkstations: wsParsed.allowedWorkstations,
        logonHoursInfo,
        memberOfDns,
        primaryGroupId,
        directGroupNames,
        privilegedGroupNames,
      };

      usersByDnLower.set(rec.dnLower, rec);
      parsedUsers.push(rec);
    }

    // Also include users whose primaryGroupID equals a privileged RID (rare edge case such as primaryGroupID=512)
    const usersByPrimaryRid = new Map<string, ParsedUserRecord[]>();
    for (const u of parsedUsers) {
      if (u.primaryGroupId) {
        const list = usersByPrimaryRid.get(u.primaryGroupId) || [];
        list.push(u);
        usersByPrimaryRid.set(u.primaryGroupId, list);
      }
    }

    // 4. Build Recursive Nested Privileged Groups (Domain Admins, Enterprise Admins, Schema Admins, Account Operators)
    const privilegedGroupSummaries: AdAuditPrivilegedGroupSummary[] = [];
    const nestedPrivilegedMembers: AdAuditNestedMemberItem[] = [];
    const uniquePrivilegedMemberDns = new Set<string>();

    for (const def of PRIVILEGED_TARGET_DEFS) {
      const targetGroup =
        groupByRid.get(def.rid) ||
        def.matchCns.map((c) => groupByCnLower.get(c)).find(Boolean) ||
        null;

      if (!targetGroup) {
        privilegedGroupSummaries.push({
          key: def.key,
          cn: def.cnCanonical,
          dn: '',
          rid: def.rid,
          foundInAd: false,
          directCount: 0,
          nestedOnlyCount: 0,
          totalUniqueMembers: 0,
          disabledMemberCount: 0,
          passwordNeverExpiresCount: 0,
        });
        continue;
      }

      // BFS/DFS collecting all paths from member -> ... -> privilegedGroup
      interface MemberAccum {
        dn: string;
        hasDirect: boolean;
        minDepth: number;
        paths: string[][];
      }
      const memberAccumMap = new Map<string, MemberAccum>();

      const addMemberPath = (memberDn: string, depth: number, chainNames: string[]) => {
        const key = memberDn.toLowerCase();
        const existing = memberAccumMap.get(key);
        if (!existing) {
          memberAccumMap.set(key, {
            dn: memberDn,
            hasDirect: depth === 0,
            minDepth: depth,
            paths: [chainNames],
          });
        } else {
          if (depth === 0) existing.hasDirect = true;
          if (depth < existing.minDepth) existing.minDepth = depth;
          if (existing.paths.length < 6) {
            const sig = chainNames.join(' -> ').toLowerCase();
            if (!existing.paths.some((p) => p.join(' -> ').toLowerCase() === sig)) {
              existing.paths.push(chainNames);
            }
          }
        }
      };

      const walkGroup = (
        groupNode: GroupNode,
        depth: number,
        groupChainForward: string[], // e.g. [Domain Admins, NestedGrp]
        visitedGroupDns: Set<string>
      ) => {
        const directUsersViaPrimaryRid = usersByPrimaryRid.get(groupNode.rid) || [];
        const allMemberDns = dedupeStrings([
          ...groupNode.membersDn,
          ...directUsersViaPrimaryRid.map((u) => u.dn),
        ]);

        for (const mDn of allMemberDns) {
          const mLower = mDn.toLowerCase();
          const subGroup = groupByDnLower.get(mLower);
          if (subGroup) {
            if (visitedGroupDns.has(mLower)) continue;
            const nextVisited = new Set(visitedGroupDns);
            nextVisited.add(mLower);
            walkGroup(subGroup, depth + 1, [...groupChainForward, subGroup.cn], nextVisited);
          } else {
            const chainReversed = [...groupChainForward].reverse(); // e.g. [NestedGrp, Domain Admins]
            addMemberPath(mDn, depth, chainReversed);
          }
        }
      };

      walkGroup(targetGroup, 0, [targetGroup.cn], new Set([targetGroup.dnLower]));

      let directCount = 0;
      let nestedOnlyCount = 0;
      let disabledCount = 0;
      let neverExpCount = 0;

      for (const [mLower, acc] of memberAccumMap.entries()) {
        uniquePrivilegedMemberDns.add(mLower);
        const userRec = usersByDnLower.get(mLower);
        const isFsp = /CN=ForeignSecurityPrincipals/i.test(acc.dn);
        const memberType: AdAuditNestedMemberItem['memberType'] = userRec
          ? userRec.samAccountName.endsWith('$')
            ? 'computer'
            : 'user'
          : isFsp
          ? 'foreign_security_principal'
          : 'other';

        const isDirect = acc.hasDirect;
        if (isDirect) directCount++;
        else nestedOnlyCount++;

        if (userRec && !userRec.accountEnabled) disabledCount++;
        if (userRec && userRec.passwordNeverExpires) neverExpCount++;

        nestedPrivilegedMembers.push({
          id: `${def.key}:${mLower}`,
          privilegedGroupKey: def.key,
          privilegedGroupCn: targetGroup.cn,
          memberType,
          samAccountName: userRec?.samAccountName || extractCnFromDn(acc.dn),
          displayName: userRec?.displayName || extractCnFromDn(acc.dn),
          userPrincipalName: userRec?.userPrincipalName || '',
          dn: acc.dn,
          ouPath: userRec?.ouPath || extractOuBreadcrumb(acc.dn),
          department: userRec?.department || '',
          title: userRec?.title || '',
          mail: userRec?.mail || '',
          accountEnabled: userRec ? userRec.accountEnabled : null,
          accountLocked: userRec ? userRec.accountLocked : null,
          passwordNeverExpires: userRec ? userRec.passwordNeverExpires : null,
          lastLogon: userRec?.lastLogonIso || null,
          pwdLastSet: userRec?.pwdLastSetIso || null,
          membershipType: isDirect ? 'direct' : 'nested',
          nestingDepth: acc.minDepth,
          chainPaths: acc.paths,
        });
      }

      privilegedGroupSummaries.push({
        key: def.key,
        cn: targetGroup.cn,
        dn: targetGroup.dn,
        rid: def.rid,
        foundInAd: true,
        directCount,
        nestedOnlyCount,
        totalUniqueMembers: memberAccumMap.size,
        disabledMemberCount: disabledCount,
        passwordNeverExpiresCount: neverExpCount,
      });
    }

    // 5. Multi-DC non-replicated badPwdCount & badPasswordTime aggregation
    const dcHostList = dedupeStrings([pdcHost, session.host, ...dcCandidates]).slice(0, 6);
    const dcStatuses: AdAuditDcStatus[] = [];
    const dcBadPwdMap = new Map<
      string, // user dnLower
      Array<{ dcHost: string; badPwdCount: number; badPasswordTime: string | null }>
    >();

    // Seed with primary connected session host first
    let primaryDcHits = 0;
    for (const u of parsedUsers) {
      if (u.badPwdCount > 0 || u.badPasswordTimeIso || u.accountLocked) {
        if (u.badPwdCount > 0 || u.badPasswordTimeIso) primaryDcHits++;
        dcBadPwdMap.set(u.dnLower, [
          {
            dcHost: session.host,
            badPwdCount: u.badPwdCount,
            badPasswordTime: u.badPasswordTimeIso,
          },
        ]);
      }
    }
    dcStatuses.push({
      host: session.host,
      role: session.host.toLowerCase() === pdcHost.toLowerCase() ? 'pdc' : 'dc',
      reachable: true,
      portUsed: session.port,
      protocolUsed: session.useSsl ? 'ldaps' : 'ldap',
      badPwdUsersFound: primaryDcHits,
    });

    if (clean.multiDcEnabled) {
      const otherDcs = dcHostList.filter((h) => h.toLowerCase() !== session.host.toLowerCase());
      await Promise.all(
        otherDcs.map(async (dcHost) => {
          let dcSess: ActiveLdapSession | null = null;
          try {
            const res = await openAuthenticatedLdapSession({
              input: {
                targetUsername: effectiveAdminUser,
                adminUsername: effectiveAdminUser,
                adminPassword: effectiveAdminPass,
                domainController: dcHost,
                ldapProtocol: clean.ldapProtocol,
              },
              adConfig,
              dcCandidates: [dcHost],
              domainHints: [session.domainName],
            });
            dcSess = res.session;
            if (!dcSess) {
              dcStatuses.push({
                host: dcHost,
                role: dcHost.toLowerCase() === pdcHost.toLowerCase() ? 'pdc' : 'dc',
                reachable: false,
                portUsed: null,
                protocolUsed: null,
                badPwdUsersFound: 0,
                error: res.errors[0] || 'Unreachable',
              });
              return;
            }
            const badRows = await ldapSearchPagedEntries(dcSess.client, baseDn, {
              scope: 'sub',
              filter: '(&(objectCategory=person)(objectClass=user)(|(badPwdCount>=1)(badPasswordTime>=1)))',
              attributes: ['distinguishedName', 'badPwdCount', 'badPasswordTime'],
            });
            for (const row of badRows) {
              const dn = (row.dn || getFirstAttr(row.attrs, 'distinguishedName')).toLowerCase();
              if (!dn) continue;
              const cnt = Math.max(0, Number(getFirstAttr(row.attrs, 'badPwdCount') || 0) || 0);
              const ts = filetimeToIso(getFirstAttr(row.attrs, 'badPasswordTime')).iso;
              if (cnt === 0 && !ts) continue;
              const arr = dcBadPwdMap.get(dn) || [];
              if (!arr.some((x) => x.dcHost.toLowerCase() === dcHost.toLowerCase())) {
                arr.push({ dcHost, badPwdCount: cnt, badPasswordTime: ts });
                dcBadPwdMap.set(dn, arr);
              }
            }
            dcStatuses.push({
              host: dcHost,
              role: dcHost.toLowerCase() === pdcHost.toLowerCase() ? 'pdc' : 'dc',
              reachable: true,
              portUsed: dcSess.port,
              protocolUsed: dcSess.useSsl ? 'ldaps' : 'ldap',
              badPwdUsersFound: badRows.length,
            });
          } catch (dcErr: any) {
            dcStatuses.push({
              host: dcHost,
              role: dcHost.toLowerCase() === pdcHost.toLowerCase() ? 'pdc' : 'dc',
              reachable: false,
              portUsed: null,
              protocolUsed: null,
              badPwdUsersFound: 0,
              error: String(dcErr?.message || dcErr),
            });
          } finally {
            try {
              dcSess?.close();
            } catch {}
          }
        })
      );
    }

    // 6. Build Tab Datasets
    // Tab 2: Failed Logons / Pre-Lockout Monitoring
    const failedLogons: AdAuditFailedLogonItem[] = [];
    for (const u of parsedUsers) {
      const dcEntries = (dcBadPwdMap.get(u.dnLower) || []).filter(
        (d) => d.badPwdCount > 0 || d.badPasswordTime
      );
      if (dcEntries.length === 0 && !u.accountLocked) continue;

      const totalBadPwdCount = dcEntries.reduce((acc, d) => acc + d.badPwdCount, 0);
      const maxDcBadPwdCount = dcEntries.reduce((mx, d) => Math.max(mx, d.badPwdCount), 0);
      const latestBadPasswordTime =
        dcEntries
          .map((d) => d.badPasswordTime)
          .filter((t): t is string => Boolean(t))
          .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

      const attemptsRemaining =
        lockoutThreshold && lockoutThreshold > 0
          ? Math.max(0, lockoutThreshold - maxDcBadPwdCount)
          : null;

      let riskLevel: AdAuditFailedLogonItem['riskLevel'] = 'low';
      if (u.accountLocked) {
        riskLevel = 'locked';
      } else if (
        lockoutThreshold &&
        lockoutThreshold > 0 &&
        (maxDcBadPwdCount >= Math.max(1, lockoutThreshold - 2) ||
          maxDcBadPwdCount / lockoutThreshold >= 0.6)
      ) {
        riskLevel = 'imminent';
      } else if (totalBadPwdCount >= 3 || maxDcBadPwdCount >= 2) {
        riskLevel = 'elevated';
      }

      failedLogons.push({
        dn: u.dn,
        samAccountName: u.samAccountName,
        displayName: u.displayName,
        userPrincipalName: u.userPrincipalName,
        department: u.department,
        title: u.title,
        mail: u.mail,
        ouPath: u.ouPath,
        accountEnabled: u.accountEnabled,
        accountLocked: u.accountLocked,
        lockoutTime: u.lockoutTime,
        totalBadPwdCount,
        maxDcBadPwdCount,
        latestBadPasswordTime,
        lockoutThreshold,
        attemptsRemaining,
        riskLevel,
        dcBreakdown: dcEntries.sort((a, b) => b.badPwdCount - a.badPwdCount),
        directGroupsCount: u.directGroupNames.length,
      });
    }
    failedLogons.sort((a, b) => {
      const rank = { locked: 4, imminent: 3, elevated: 2, low: 1 };
      if (rank[b.riskLevel] !== rank[a.riskLevel]) return rank[b.riskLevel] - rank[a.riskLevel];
      if (b.totalBadPwdCount !== a.totalBadPwdCount) return b.totalBadPwdCount - a.totalBadPwdCount;
      return (
        new Date(b.latestBadPasswordTime || 0).getTime() -
        new Date(a.latestBadPasswordTime || 0).getTime()
      );
    });

    // Tab 3: Expired / Expiring Contracts & Disabled Accounts With Remaining Group Memberships
    const expiringAccounts: AdAuditExpiringAccountItem[] = [];
    for (const u of parsedUsers) {
      const hasFiniteExpiry = !u.accountExpiresNever && Boolean(u.accountExpiresIso);
      const isDisabledWithGroups = !u.accountEnabled && u.directGroupNames.length > 0;
      if (!hasFiniteExpiry && !isDisabledWithGroups) continue;

      let daysUntilExpiry: number | null = null;
      let expiryStatus: AdAuditExpiringAccountItem['expiryStatus'] = 'disabled_with_groups';
      if (hasFiniteExpiry && u.accountExpiresIso) {
        const expMs = new Date(u.accountExpiresIso).getTime();
        daysUntilExpiry = Math.ceil((expMs - nowMs) / 86400000);
        if (expMs <= nowMs) {
          expiryStatus = 'expired';
        } else if (daysUntilExpiry <= clean.expiringWithinDays) {
          expiryStatus = 'expiring_soon';
        } else {
          expiryStatus = 'scheduled_future';
        }
      }

      expiringAccounts.push({
        dn: u.dn,
        samAccountName: u.samAccountName,
        displayName: u.displayName,
        userPrincipalName: u.userPrincipalName,
        department: u.department,
        title: u.title,
        mail: u.mail,
        ouPath: u.ouPath,
        description: u.description,
        accountEnabled: u.accountEnabled,
        accountLocked: u.accountLocked,
        accountExpires: u.accountExpiresIso,
        daysUntilExpiry,
        expiryStatus,
        lastLogon: u.lastLogonIso,
        whenCreated: u.whenCreatedIso,
        directGroupsCount: u.directGroupNames.length,
        privilegedGroupNames: u.privilegedGroupNames,
        directGroupNames: u.directGroupNames,
      });
    }
    expiringAccounts.sort((a, b) => {
      const order = { expired: 1, expiring_soon: 2, scheduled_future: 3, disabled_with_groups: 4 };
      if (order[a.expiryStatus] !== order[b.expiryStatus]) {
        return order[a.expiryStatus] - order[b.expiryStatus];
      }
      if (a.daysUntilExpiry !== null && b.daysUntilExpiry !== null) {
        return a.daysUntilExpiry - b.daysUntilExpiry;
      }
      return b.directGroupsCount - a.directGroupsCount;
    });

    // Tab 4: Dangerous userAccountControl Password Flags
    const dangerousUacFlags: AdAuditDangerousFlagItem[] = [];
    for (const u of parsedUsers) {
      if (!u.passwordNeverExpires && !u.passwdNotReqd && !u.desKeyOnly) continue;
      const severity: AdAuditDangerousFlagItem['severity'] =
        u.passwdNotReqd || u.desKeyOnly
          ? 'critical'
          : u.accountEnabled && !u.isServiceAccount
          ? 'high'
          : 'medium';

      dangerousUacFlags.push({
        dn: u.dn,
        samAccountName: u.samAccountName,
        displayName: u.displayName,
        userPrincipalName: u.userPrincipalName,
        department: u.department,
        title: u.title,
        mail: u.mail,
        ouPath: u.ouPath,
        accountEnabled: u.accountEnabled,
        isServiceAccount: u.isServiceAccount,
        spnCount: u.spns.length,
        passwordNeverExpires: u.passwordNeverExpires,
        passwdNotReqd: u.passwdNotReqd,
        desKeyOnly: u.desKeyOnly,
        uacRaw: u.uacRaw,
        uacFlags: u.uacFlags,
        severity,
        pwdLastSet: u.pwdLastSetIso,
        lastLogon: u.lastLogonIso,
      });
    }
    dangerousUacFlags.sort((a, b) => {
      const rank = { critical: 3, high: 2, medium: 1 };
      if (rank[b.severity] !== rank[a.severity]) return rank[b.severity] - rank[a.severity];
      if (b.accountEnabled !== a.accountEnabled) return Number(b.accountEnabled) - Number(a.accountEnabled);
      return a.samAccountName.localeCompare(b.samAccountName);
    });

    // Tab 5: Password Age Report (pwdLastSet)
    const passwordAge: AdAuditPasswordAgeItem[] = [];
    const staleThresholdDays = clean.stalePasswordMonths * 30;
    let stalePasswordsCount = 0;

    for (const u of parsedUsers) {
      let ageDays: number | null = null;
      let ageMonths: number | null = null;
      let ageCategory: AdAuditPasswordAgeItem['ageCategory'] = 'recent';

      if (u.pwdLastSetZero || !u.pwdLastSetIso) {
        ageCategory = 'never_changed';
      } else {
        ageDays = Math.max(0, Math.floor((nowMs - new Date(u.pwdLastSetIso).getTime()) / 86400000));
        ageMonths = Number((ageDays / 30.4375).toFixed(1));
        if (ageDays >= 365) ageCategory = 'over_365d';
        else if (ageDays >= 180) ageCategory = 'over_180d';
        else if (ageDays >= 90) ageCategory = 'over_90d';
        else ageCategory = 'recent';
      }

      if (u.accountEnabled && ((ageDays !== null && ageDays >= staleThresholdDays) || ageCategory === 'never_changed')) {
        stalePasswordsCount++;
      }

      passwordAge.push({
        dn: u.dn,
        samAccountName: u.samAccountName,
        displayName: u.displayName,
        userPrincipalName: u.userPrincipalName,
        department: u.department,
        title: u.title,
        mail: u.mail,
        ouPath: u.ouPath,
        accountEnabled: u.accountEnabled,
        passwordNeverExpires: u.passwordNeverExpires,
        isServiceAccount: u.isServiceAccount,
        spns: u.spns,
        pwdLastSet: u.pwdLastSetIso,
        passwordAgeDays: ageDays,
        passwordAgeMonths: ageMonths,
        ageCategory,
        lastLogon: u.lastLogonIso,
      });
    }
    passwordAge.sort((a, b) => {
      if (b.accountEnabled !== a.accountEnabled) return Number(b.accountEnabled) - Number(a.accountEnabled);
      return (b.passwordAgeDays ?? 999999) - (a.passwordAgeDays ?? 999999);
    });

    // Tab 6: Logon Restrictions (logonHours / userWorkstations)
    const logonRestrictions: AdAuditLogonRestrictionItem[] = [];
    for (const u of parsedUsers) {
      const hasHours = u.logonHoursInfo.mode === 'restricted';
      const hasWs = u.allowedWorkstations.length > 0;
      if (!hasHours && !hasWs) continue;
      logonRestrictions.push({
        dn: u.dn,
        samAccountName: u.samAccountName,
        displayName: u.displayName,
        userPrincipalName: u.userPrincipalName,
        department: u.department,
        title: u.title,
        mail: u.mail,
        ouPath: u.ouPath,
        accountEnabled: u.accountEnabled,
        hasHoursRestriction: hasHours,
        hasWorkstationRestriction: hasWs,
        logonHoursMode: u.logonHoursInfo.mode,
        allowedHoursCount: u.logonHoursInfo.allowedHoursCount,
        logonHoursSummaryEn: u.logonHoursInfo.summaryEn,
        logonHoursSummaryFa: u.logonHoursInfo.summaryFa,
        allowedWorkstations: u.allowedWorkstations,
        userWorkstationsRaw: u.userWorkstationsRaw,
        lastLogon: u.lastLogonIso,
      });
    }
    logonRestrictions.sort((a, b) => {
      const aBoth = Number(a.hasHoursRestriction) + Number(a.hasWorkstationRestriction);
      const bBoth = Number(b.hasHoursRestriction) + Number(b.hasWorkstationRestriction);
      if (bBoth !== aBoth) return bBoth - aBoth;
      return a.samAccountName.localeCompare(b.samAccountName);
    });

    // Tab 7: AD Profile Data Hygiene
    const profileHygiene: AdAuditProfileHygieneItem[] = [];
    for (const u of parsedUsers) {
      const missingMail = !u.mail;
      const missingPhone = !u.telephoneNumber && !u.mobile;
      const missingEmployeeId = !u.employeeId;
      const missingDepartment = !u.department;
      const missingCount =
        Number(missingMail) + Number(missingPhone) + Number(missingEmployeeId) + Number(missingDepartment);
      if (missingCount === 0) continue;

      profileHygiene.push({
        dn: u.dn,
        samAccountName: u.samAccountName,
        displayName: u.displayName,
        userPrincipalName: u.userPrincipalName,
        ouPath: u.ouPath,
        accountEnabled: u.accountEnabled,
        mail: u.mail,
        telephoneNumber: u.telephoneNumber,
        mobile: u.mobile,
        employeeId: u.employeeId,
        department: u.department,
        title: u.title,
        missingMail,
        missingPhone,
        missingEmployeeId,
        missingDepartment,
        missingCount,
        completenessPercent: Math.round(((4 - missingCount) / 4) * 100),
        lastLogon: u.lastLogonIso,
      });
    }
    profileHygiene.sort((a, b) => {
      if (b.accountEnabled !== a.accountEnabled) return Number(b.accountEnabled) - Number(a.accountEnabled);
      if (b.missingCount !== a.missingCount) return b.missingCount - a.missingCount;
      return a.samAccountName.localeCompare(b.samAccountName);
    });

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
        multiDcQueriedCount: dcStatuses.length,
        multiDcReachableCount: dcStatuses.filter((d) => d.reachable).length,
      },
      domainPolicy: {
        lockoutThreshold,
        lockoutDurationMinutes,
        lockoutObservationMinutes,
        maxPwdAgeDays,
      },
      dcStatuses,
      summary: {
        totalUsersScanned: parsedUsers.length,
        enabledUsers: parsedUsers.filter((u) => u.accountEnabled).length,
        disabledUsers: parsedUsers.filter((u) => !u.accountEnabled).length,
        totalGroupsScanned: groupRows.length,
        privilegedTotalUniqueMembers: uniquePrivilegedMemberDns.size,
        failedLogonAccountsCount: failedLogons.length,
        imminentLockoutCount: failedLogons.filter((f) => f.riskLevel === 'imminent').length,
        currentlyLockedCount: failedLogons.filter((f) => f.accountLocked).length,
        expiringOrExpiredCount: expiringAccounts.filter(
          (e) => e.expiryStatus === 'expired' || e.expiryStatus === 'expiring_soon'
        ).length,
        disabledWithGroupsCount: expiringAccounts.filter((e) => !e.accountEnabled && e.directGroupsCount > 0)
          .length,
        dangerousFlagsCount: dangerousUacFlags.length,
        stalePasswordsCount,
        restrictedLogonUsersCount: logonRestrictions.length,
        hygieneGapUsersCount: profileHygiene.filter((p) => p.accountEnabled).length,
      },
      privilegedGroupSummaries,
      nestedPrivilegedMembers,
      failedLogons,
      expiringAccounts,
      dangerousUacFlags,
      passwordAge,
      logonRestrictions,
      profileHygiene,
    };
  } finally {
    session.close();
  }
}

export async function fetchAdUserGroupMemberships(
  rawInput: AdAuditConnectionInput & {
    distinguishedName?: string;
    samAccountName?: string;
  }
): Promise<AdUserGroupDrilldownResult> {
  const targetDnInput = String(rawInput.distinguishedName || '').trim();
  const targetSamInput = String(rawInput.samAccountName || '').trim();
  if (!targetDnInput && !targetSamInput) {
    throw new Error('Either distinguishedName or samAccountName is required to load user group memberships.');
  }

  const ctx = await openAdAuditSession(rawInput);
  const { session, adConfig } = ctx;

  try {
    const baseDn = session.defaultNamingContext || adConfig?.baseDn || '';
    if (!baseDn) {
      throw new Error('Could not resolve Active Directory Base DN.');
    }

    const userFilter = targetDnInput
      ? `(&(objectCategory=person)(objectClass=user)(distinguishedName=${escapeLdapFilterValue(targetDnInput)}))`
      : `(&(objectCategory=person)(objectClass=user)(sAMAccountName=${escapeLdapFilterValue(targetSamInput)}))`;

    let userRows = await ldapSearchEntries(session.client, baseDn, {
      scope: 'sub',
      filter: userFilter,
      attributes: [
        'distinguishedName',
        'sAMAccountName',
        'displayName',
        'userPrincipalName',
        'department',
        'title',
        'mail',
        'userAccountControl',
        'msDS-User-Account-Control-Computed',
        'accountExpires',
        'memberOf',
        'primaryGroupID',
      ],
    });

    // Retry by sAMAccountName if DN moved/renamed slightly
    if (userRows.length === 0 && targetSamInput) {
      userRows = await ldapSearchEntries(session.client, baseDn, {
        scope: 'sub',
        filter: `(&(objectCategory=person)(objectClass=user)(sAMAccountName=${escapeLdapFilterValue(targetSamInput)}))`,
        attributes: [
          'distinguishedName',
          'sAMAccountName',
          'displayName',
          'userPrincipalName',
          'department',
          'title',
          'mail',
          'userAccountControl',
          'msDS-User-Account-Control-Computed',
          'accountExpires',
          'memberOf',
          'primaryGroupID',
        ],
      });
    }

    if (userRows.length === 0) {
      throw new Error(`Active Directory user "${targetSamInput || targetDnInput}" was not found.`);
    }

    const row = userRows[0];
    const userDn = row.dn || getFirstAttr(row.attrs, 'distinguishedName');
    const sam = getFirstAttr(row.attrs, 'sAMAccountName');
    const uac = Number(getFirstAttr(row.attrs, 'userAccountControl') || 0);
    const uacComp = Number(getFirstAttr(row.attrs, 'msDS-User-Account-Control-Computed') || 0);
    const accExp = filetimeToIso(getFirstAttr(row.attrs, 'accountExpires'));
    const directMemberOfSet = new Set(getAllAttrs(row.attrs, 'memberOf').map((d) => d.toLowerCase()));
    const primaryGroupId = getFirstAttr(row.attrs, 'primaryGroupID') || '513';

    // Query ALL transitive + direct security & distribution groups via AD LDAP_MATCHING_RULE_IN_CHAIN
    const transitiveGroups = await ldapSearchPagedEntries(session.client, baseDn, {
      scope: 'sub',
      filter: `(&(objectCategory=group)(member:1.2.840.113556.1.4.1941:=${escapeLdapFilterValue(userDn)}))`,
      attributes: ['distinguishedName', 'cn', 'sAMAccountName', 'description', 'groupType', 'objectSid'],
    });

    // Also resolve Primary Group (which is NEVER stored in AD `member` attribute)
    const primaryGroups = await ldapSearchEntries(session.client, baseDn, {
      scope: 'sub',
      filter: `(&(objectCategory=group)(primaryGroupToken=${escapeLdapFilterValue(primaryGroupId)}))`,
      attributes: ['distinguishedName', 'cn', 'sAMAccountName', 'description', 'groupType', 'objectSid'],
    }).catch(() => []);

    const groups: AdUserGroupMembershipDetail[] = [];
    const seenDnLower = new Set<string>();

    const pushGroupEntry = (gRow: RawLdapEntry, forcePrimary: boolean) => {
      const gDn = gRow.dn || getFirstAttr(gRow.attrs, 'distinguishedName');
      if (!gDn) return;
      const gDnLower = gDn.toLowerCase();
      if (seenDnLower.has(gDnLower)) return;
      seenDnLower.add(gDnLower);

      const cn = getFirstAttr(gRow.attrs, 'cn') || extractCnFromDn(gDn);
      const gSam = getFirstAttr(gRow.attrs, 'sAMAccountName') || cn;
      const desc = getFirstAttr(gRow.attrs, 'description');
      const { groupScope, groupCategory } = classifyGroupType(getFirstAttr(gRow.attrs, 'groupType'));
      const cnLower = cn.trim().toLowerCase();
      const isPriv = PRIVILEGED_CN_LOWER_SET.has(cnLower);
      const membershipType: AdUserGroupMembershipDetail['membershipType'] = forcePrimary
        ? 'primary'
        : directMemberOfSet.has(gDnLower)
        ? 'direct'
        : 'nested';

      groups.push({
        dn: gDn,
        cn,
        samAccountName: gSam,
        description: desc,
        ouPath: extractOuBreadcrumb(gDn),
        membershipType,
        isPrivileged: isPriv,
        privilegedTag: isPriv ? cn : null,
        groupScope,
        groupCategory,
      });
    };

    for (const pg of primaryGroups) pushGroupEntry(pg, true);
    for (const tg of transitiveGroups) pushGroupEntry(tg, false);

    // Fallback for any direct memberOf DN that wasn't returned by matching rule (cross-domain/Built-in edge cases)
    for (const directDn of getAllAttrs(row.attrs, 'memberOf')) {
      if (seenDnLower.has(directDn.toLowerCase())) continue;
      seenDnLower.add(directDn.toLowerCase());
      const cn = extractCnFromDn(directDn);
      const isPriv = PRIVILEGED_CN_LOWER_SET.has(cn.trim().toLowerCase());
      groups.push({
        dn: directDn,
        cn,
        samAccountName: cn,
        description: '',
        ouPath: extractOuBreadcrumb(directDn),
        membershipType: 'direct',
        isPrivileged: isPriv,
        privilegedTag: isPriv ? cn : null,
        groupScope: 'Unknown',
        groupCategory: 'Security',
      });
    }

    groups.sort((a, b) => {
      if (b.isPrivileged !== a.isPrivileged) return Number(b.isPrivileged) - Number(a.isPrivileged);
      const mOrder = { primary: 1, direct: 2, nested: 3 };
      if (mOrder[a.membershipType] !== mOrder[b.membershipType]) {
        return mOrder[a.membershipType] - mOrder[b.membershipType];
      }
      return a.cn.localeCompare(b.cn);
    });

    return {
      found: true,
      collectedAt: new Date().toISOString(),
      domainController: session.host,
      domainName: session.domainName,
      user: {
        dn: userDn,
        samAccountName: sam,
        displayName: getFirstAttr(row.attrs, 'displayName') || sam,
        userPrincipalName: getFirstAttr(row.attrs, 'userPrincipalName'),
        department: getFirstAttr(row.attrs, 'department'),
        title: getFirstAttr(row.attrs, 'title'),
        mail: getFirstAttr(row.attrs, 'mail'),
        ouPath: extractOuBreadcrumb(userDn),
        accountEnabled: (uac & 0x0002) === 0,
        accountLocked: (uacComp & 0x0010) !== 0 || (uac & 0x0010) !== 0,
        accountExpires: accExp.iso,
      },
      summary: {
        totalGroups: groups.length,
        directCount: groups.filter((g) => g.membershipType === 'direct').length,
        nestedCount: groups.filter((g) => g.membershipType === 'nested').length,
        primaryCount: groups.filter((g) => g.membershipType === 'primary').length,
        privilegedCount: groups.filter((g) => g.isPrivileged).length,
      },
      groups,
    };
  } finally {
    session.close();
  }
}

export interface HomeAdWidgetsSnapshot {
  lockedUsers: {
    domainName: string;
    domainController: string;
    totalUsersScanned: number;
    enabledUsers: number;
    lockedCount: number;
    enabledLockedCount: number;
    imminentRiskCount: number;
    lockoutThreshold: number | null;
    lockoutDurationMinutes: number | null;
    byDepartment: Array<{ department: string; lockedCount: number }>;
    users: Array<{
      samAccountName: string;
      displayName: string;
      department: string;
      ouPath: string;
      accountEnabled: boolean;
      lockoutTime: string | null;
      badPwdCount: number;
    }>;
  };
  passwordExpiring: {
    domainName: string;
    domainController: string;
    totalEnabledUsers: number;
    maxPwdAgeDays: number | null;
    within3DaysCount: number;
    within7DaysCount: number;
    within30DaysCount: number;
    bucket0To3Count: number;
    bucket4To7Count: number;
    bucket8To30Count: number;
    users: Array<{
      samAccountName: string;
      displayName: string;
      department: string;
      mail: string;
      daysRemaining: number;
      expiresAt: string;
      bucket: '3d' | '7d' | '30d';
    }>;
  };
  passwordExpired: {
    domainName: string;
    domainController: string;
    totalEnabledUsers: number;
    maxPwdAgeDays: number | null;
    totalExpired: number;
    mustChangeAtNextLogonCount: number;
    agedOutCount: number;
    humanCount: number;
    serviceCount: number;
    byDepartment: Array<{ department: string; expiredCount: number }>;
    users: Array<{
      samAccountName: string;
      displayName: string;
      department: string;
      ouPath: string;
      pwdLastSet: string | null;
      expiredAt: string | null;
      expiredDaysAgo: number | null;
      reasonType: 'aged_out' | 'must_change_next_logon';
      isServiceAccount: boolean;
    }>;
  };
}

const HOME_AD_SNAPSHOT_TTL_MS = 20_000;
const HOME_AD_SNAPSHOT_TIMEOUT_MS = 20_000;
let homeAdSnapshotCache: { data: HomeAdWidgetsSnapshot; cachedAt: number } | null = null;
let homeAdSnapshotInFlight: Promise<HomeAdWidgetsSnapshot> | null = null;

export async function collectHomeAdWidgetsSnapshot(): Promise<HomeAdWidgetsSnapshot> {
  if (homeAdSnapshotCache && Date.now() - homeAdSnapshotCache.cachedAt < HOME_AD_SNAPSHOT_TTL_MS) {
    return homeAdSnapshotCache.data;
  }
  if (homeAdSnapshotInFlight) {
    return homeAdSnapshotInFlight;
  }

  const runPromise = (async (): Promise<HomeAdWidgetsSnapshot> => {
    const adCfg = await getActiveDirectoryConfig().catch(() => null);
    if (
      !adCfg ||
      adCfg.enabled === false ||
      !String(adCfg.bindUser || '').trim() ||
      !String(adCfg.bindPassword || '') ||
      (!String(adCfg.server || '').trim() && !String(adCfg.domain || '').trim())
    ) {
      const err: any = new Error(
        'Active Directory integration is not enabled or bind credentials are not configured in Panel Settings.'
      );
      err.reasonFa =
        'اتصال اکتیودایرکتوری در تنظیمات پنل فعال نشده یا اطلاعات حساب Bind در تنظیمات ذخیره نشده است.';
      err.statusCode = 400;
      err.code = 'AD_UNCONFIGURED';
      throw err;
    }

    const ctx = await openAdAuditSession({});
    const { session, adConfig } = ctx;

    try {
      const baseDn = session.defaultNamingContext || adConfig?.baseDn || '';
      if (!baseDn) {
        throw new Error('Could not resolve Active Directory Default Naming Context (Base DN).');
      }

      let lockoutThreshold: number | null = null;
      let lockoutDurationMinutes: number | null = null;
      let maxPwdAgeMinutes: number | null = null;
      let maxPwdAgeDays: number | null = null;

      try {
        const domainRootRows = await ldapSearchEntries(session.client, baseDn, {
          scope: 'base',
          filter: '(objectClass=domainDNS)',
          attributes: ['lockoutThreshold', 'lockoutDuration', 'maxPwdAge'],
        });
        if (domainRootRows[0]) {
          const a = domainRootRows[0].attrs;
          const rawThresh = getFirstAttr(a, 'lockoutThreshold');
          if (rawThresh !== '' && Number.isFinite(Number(rawThresh))) {
            lockoutThreshold = Number(rawThresh);
          }
          lockoutDurationMinutes = adDurationToMinutes(getFirstAttr(a, 'lockoutDuration'));
          const maxMin = adDurationToMinutes(getFirstAttr(a, 'maxPwdAge'));
          if (maxMin && maxMin > 0) {
            maxPwdAgeMinutes = maxMin;
            maxPwdAgeDays = Math.round(maxMin / 1440);
          }
        }
      } catch {}

      const userRows = await ldapSearchPagedEntries(session.client, baseDn, {
        scope: 'sub',
        filter: '(&(objectCategory=person)(objectClass=user))',
        attributes: [
          'distinguishedName',
          'sAMAccountName',
          'displayName',
          'cn',
          'department',
          'mail',
          'userAccountControl',
          'msDS-User-Account-Control-Computed',
          'msDS-UserPasswordExpiryTimeComputed',
          'pwdLastSet',
          'lockoutTime',
          'badPwdCount',
          'servicePrincipalName',
        ],
      });

      const nowMs = Date.now();
      const lockDurMs =
        lockoutDurationMinutes && lockoutDurationMinutes > 0 ? lockoutDurationMinutes * 60000 : null;

      let totalUsersScanned = 0;
      let enabledUsers = 0;
      let lockedCount = 0;
      let enabledLockedCount = 0;
      let imminentRiskCount = 0;
      const lockedDeptMap = new Map<string, number>();
      const lockedUserList: HomeAdWidgetsSnapshot['lockedUsers']['users'] = [];

      let within3DaysCount = 0;
      let within7DaysCount = 0;
      let within30DaysCount = 0;
      let bucket0To3Count = 0;
      let bucket4To7Count = 0;
      let bucket8To30Count = 0;
      const expiringList: HomeAdWidgetsSnapshot['passwordExpiring']['users'] = [];

      let mustChangeAtNextLogonCount = 0;
      let agedOutCount = 0;
      let expiredHumanCount = 0;
      let expiredServiceCount = 0;
      const expiredDeptMap = new Map<string, number>();
      const expiredList: HomeAdWidgetsSnapshot['passwordExpired']['users'] = [];

      for (const row of userRows) {
        const dn = row.dn || getFirstAttr(row.attrs, 'distinguishedName');
        const sam = getFirstAttr(row.attrs, 'sAMAccountName');
        if (!dn || !sam || sam.endsWith('$')) continue;

        totalUsersScanned++;
        const uacRaw = Number(getFirstAttr(row.attrs, 'userAccountControl') || 0);
        const uacCompRaw = Number(getFirstAttr(row.attrs, 'msDS-User-Account-Control-Computed') || 0);
        const accountEnabled = (uacRaw & 0x0002) === 0;
        if (accountEnabled) enabledUsers++;

        const displayName = getFirstAttr(row.attrs, 'displayName') || getFirstAttr(row.attrs, 'cn') || sam;
        const department = getFirstAttr(row.attrs, 'department') || '';
        const mail = getFirstAttr(row.attrs, 'mail') || '';
        const ouPath = extractOuBreadcrumb(dn);
        const badPwdCount = Math.max(0, Number(getFirstAttr(row.attrs, 'badPwdCount') || 0) || 0);

        // 1. Lockout Status Evaluation
        const lockoutFt = filetimeToIso(getFirstAttr(row.attrs, 'lockoutTime'));
        let accountLocked = (uacCompRaw & 0x0010) !== 0 || (uacRaw & 0x0010) !== 0;
        if (!accountLocked && lockoutFt.iso) {
          const lockMs = new Date(lockoutFt.iso).getTime();
          if (lockDurMs === null || nowMs - lockMs < lockDurMs) {
            accountLocked = true;
          }
        }

        if (accountLocked) {
          lockedCount++;
          if (accountEnabled) enabledLockedCount++;
          const deptKey = department || 'Unassigned';
          lockedDeptMap.set(deptKey, (lockedDeptMap.get(deptKey) || 0) + 1);
          lockedUserList.push({
            samAccountName: sam,
            displayName,
            department,
            ouPath,
            accountEnabled,
            lockoutTime: lockoutFt.iso,
            badPwdCount,
          });
        } else if (
          accountEnabled &&
          lockoutThreshold &&
          lockoutThreshold > 0 &&
          badPwdCount >= Math.max(1, lockoutThreshold - 2)
        ) {
          imminentRiskCount++;
        }

        // 2. Password Expiry & Expired Evaluation (enabled accounts without DONT_EXPIRE_PASSWORD)
        const passwordNeverExpires = (uacRaw & 0x10000) !== 0;
        if (!accountEnabled || passwordNeverExpires) continue;

        const pwdLastFt = filetimeToIso(getFirstAttr(row.attrs, 'pwdLastSet'));
        const expiryCompFt = filetimeToIso(getFirstAttr(row.attrs, 'msDS-UserPasswordExpiryTimeComputed'));

        let computedExpiryIso: string | null = null;
        if (!expiryCompFt.isZero && !expiryCompFt.isNever && expiryCompFt.iso) {
          computedExpiryIso = expiryCompFt.iso;
        } else if (!pwdLastFt.isZero && pwdLastFt.iso && maxPwdAgeMinutes && maxPwdAgeMinutes > 0) {
          computedExpiryIso = new Date(
            new Date(pwdLastFt.iso).getTime() + maxPwdAgeMinutes * 60000
          ).toISOString();
        }

        const spns = getAllAttrs(row.attrs, 'servicePrincipalName');
        const isServiceAccount =
          spns.length > 0 ||
          /^(svc[_-]|service[_-]|msa_|gmsa_)/i.test(sam) ||
          /\bservice\s*accounts?\b/i.test(ouPath);

        const uacPasswordExpiredFlag = (uacCompRaw & 0x800000) !== 0 || (uacRaw & 0x800000) !== 0;
        const computedExpMs = computedExpiryIso ? new Date(computedExpiryIso).getTime() : null;
        const isTimeExpired = computedExpMs !== null && Number.isFinite(computedExpMs) && computedExpMs <= nowMs;

        if (uacPasswordExpiredFlag || pwdLastFt.isZero || isTimeExpired) {
          const reasonType: 'aged_out' | 'must_change_next_logon' = pwdLastFt.isZero
            ? 'must_change_next_logon'
            : 'aged_out';
          if (reasonType === 'must_change_next_logon') mustChangeAtNextLogonCount++;
          else agedOutCount++;

          if (isServiceAccount) expiredServiceCount++;
          else expiredHumanCount++;

          const deptKey = department || 'Unassigned';
          expiredDeptMap.set(deptKey, (expiredDeptMap.get(deptKey) || 0) + 1);

          let expiredDaysAgo: number | null = null;
          if (computedExpMs !== null && Number.isFinite(computedExpMs) && computedExpMs <= nowMs) {
            expiredDaysAgo = Math.max(0, Math.floor((nowMs - computedExpMs) / 86400000));
          }

          expiredList.push({
            samAccountName: sam,
            displayName,
            department,
            ouPath,
            pwdLastSet: pwdLastFt.iso,
            expiredAt: computedExpiryIso,
            expiredDaysAgo,
            reasonType,
            isServiceAccount,
          });
          continue;
        }

        if (computedExpMs !== null && Number.isFinite(computedExpMs) && computedExpMs > nowMs && computedExpiryIso) {
          const daysRemaining = Math.max(1, Math.ceil((computedExpMs - nowMs) / 86400000));
          if (daysRemaining <= 30) {
            within30DaysCount++;
            if (daysRemaining <= 7) within7DaysCount++;
            if (daysRemaining <= 3) within3DaysCount++;

            let bucket: '3d' | '7d' | '30d' = '30d';
            if (daysRemaining <= 3) {
              bucket = '3d';
              bucket0To3Count++;
            } else if (daysRemaining <= 7) {
              bucket = '7d';
              bucket4To7Count++;
            } else {
              bucket = '30d';
              bucket8To30Count++;
            }

            expiringList.push({
              samAccountName: sam,
              displayName,
              department,
              mail,
              daysRemaining,
              expiresAt: computedExpiryIso,
              bucket,
            });
          }
        }
      }

      lockedUserList.sort((a, b) => {
        const ta = a.lockoutTime ? new Date(a.lockoutTime).getTime() : 0;
        const tb = b.lockoutTime ? new Date(b.lockoutTime).getTime() : 0;
        if (tb !== ta) return tb - ta;
        return b.badPwdCount - a.badPwdCount;
      });

      expiringList.sort((a, b) => a.daysRemaining - b.daysRemaining || a.samAccountName.localeCompare(b.samAccountName));

      expiredList.sort((a, b) => {
        if ((b.expiredDaysAgo ?? -1) !== (a.expiredDaysAgo ?? -1)) {
          return (b.expiredDaysAgo ?? -1) - (a.expiredDaysAgo ?? -1);
        }
        return a.samAccountName.localeCompare(b.samAccountName);
      });

      const lockedByDept = Array.from(lockedDeptMap.entries())
        .map(([department, count]) => ({ department, lockedCount: count }))
        .sort((a, b) => b.lockedCount - a.lockedCount)
        .slice(0, 12);

      const expiredByDept = Array.from(expiredDeptMap.entries())
        .map(([department, count]) => ({ department, expiredCount: count }))
        .sort((a, b) => b.expiredCount - a.expiredCount)
        .slice(0, 12);

      const snapshot: HomeAdWidgetsSnapshot = {
        lockedUsers: {
          domainName: session.domainName,
          domainController: session.host,
          totalUsersScanned,
          enabledUsers,
          lockedCount,
          enabledLockedCount,
          imminentRiskCount,
          lockoutThreshold,
          lockoutDurationMinutes,
          byDepartment: lockedByDept,
          users: lockedUserList.slice(0, 150),
        },
        passwordExpiring: {
          domainName: session.domainName,
          domainController: session.host,
          totalEnabledUsers: enabledUsers,
          maxPwdAgeDays,
          within3DaysCount,
          within7DaysCount,
          within30DaysCount,
          bucket0To3Count,
          bucket4To7Count,
          bucket8To30Count,
          users: expiringList.slice(0, 200),
        },
        passwordExpired: {
          domainName: session.domainName,
          domainController: session.host,
          totalEnabledUsers: enabledUsers,
          maxPwdAgeDays,
          totalExpired: expiredList.length,
          mustChangeAtNextLogonCount,
          agedOutCount,
          humanCount: expiredHumanCount,
          serviceCount: expiredServiceCount,
          byDepartment: expiredByDept,
          users: expiredList.slice(0, 200),
        },
      };

      homeAdSnapshotCache = { data: snapshot, cachedAt: Date.now() };
      return snapshot;
    } finally {
      session.close();
    }
  })();

  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timedPromise = Promise.race([
    runPromise,
    new Promise<HomeAdWidgetsSnapshot>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        const err: any = new Error('Active Directory query timed out after 20 seconds.');
        err.reasonFa = 'زمان پاسخ‌گویی دامین کنترلر Active Directory به پایان رسید (بیش از ۲۰ ثانیه).';
        err.statusCode = 504;
        reject(err);
      }, HOME_AD_SNAPSHOT_TIMEOUT_MS);
    }),
  ]).finally(() => {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    if (homeAdSnapshotInFlight === timedPromise) {
      homeAdSnapshotInFlight = null;
    }
  });

  homeAdSnapshotInFlight = timedPromise;
  return timedPromise;
}
