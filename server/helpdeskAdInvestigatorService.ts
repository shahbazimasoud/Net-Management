import { executeHelpdeskPowerShell } from './helpdeskService';
import { runDomainAdminSmbRpcNativeCmd } from './helpdeskSmbRpcTransport';
import {
  ActiveLdapSession,
  adDurationToMinutes,
  decodeLogonHoursBuffer,
  dedupeStrings,
  escapeLdapFilterValue,
  extractCnFromDn,
  extractOuBreadcrumb,
  filetimeToIso,
  getAllAttrs,
  getFirstAttr,
  ldapSearchEntries,
  openAuthenticatedLdapSession,
  parseUserWorkstations,
  splitUsernameParts,
  validateSafeHostOrIp,
} from './helpdeskUserService';
import { openAdAuditSession } from './helpdeskAdAuditService';

export interface AdInvestigatorRequestInput {
  targetUsername?: string;
  domainController?: string;
  ldapProtocol?: 'auto' | 'ldaps' | 'ldap';
  winrmProtocol?: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  adminUsername?: string;
  adminPassword?: string;
  lookbackHours?: number;
}

export interface AdInvestigatorLockoutEvent {
  eventId: number;
  eventType: 'locked_out' | 'unlocked' | 'kerberos_preauth_failed' | 'ntlm_failed';
  timestamp: string;
  dcHost: string;
  targetUser: string;
  callerComputer: string;
  sourceIp: string;
  actor: string;
  logonType: string;
  subStatus: string;
  reasonEn: string;
  reasonFa: string;
}

export interface AdInvestigatorCallerSummary {
  callerComputer: string;
  sourceIp: string;
  lockoutCount: number;
  failedAuthCount: number;
  lastSeen: string;
  affectedUsers: string[];
}

export interface AdInvestigatorGroupChangeEvent {
  eventId: number;
  action: 'added' | 'removed';
  groupScope: 'Global' | 'DomainLocal' | 'Universal';
  groupName: string;
  isPrivilegedGroup: boolean;
  memberName: string;
  memberDn: string;
  memberSid: string;
  actorAdmin: string;
  dcHost: string;
  timestamp: string;
  matchesTargetUser: boolean;
}

export interface AdInvestigatorUserDiagnostic {
  found: boolean;
  dn: string;
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  ouPath: string;
  accountEnabled: boolean;
  accountLocked: boolean;
  lockoutTime: string | null;
  accountExpired: boolean;
  accountExpires: string | null;
  passwordExpired: boolean;
  passwordNeverExpires: boolean;
  mustChangePassword: boolean;
  pwdLastSet: string | null;
  lastLogon: string | null;
  totalBadPwdCount: number;
  maxDcBadPwdCount: number;
  latestBadPasswordTime: string | null;
  lockoutThreshold: number | null;
  dcBadPwdBreakdown: Array<{
    dcHost: string;
    badPwdCount: number;
    badPasswordTime: string | null;
    lockoutTime: string | null;
  }>;
  restrictions: {
    hasHoursRestriction: boolean;
    logonHoursMode: 'unrestricted_24_7' | 'restricted' | 'unknown';
    allowedHoursCount: number | null;
    currentlyAllowedByUtcSchedule: boolean | null;
    logonHoursSummaryEn: string;
    logonHoursSummaryFa: string;
    logonHoursGridUtc: boolean[][]; // 7 days (Sun..Sat) x 24 hours UTC
    hasWorkstationRestriction: boolean;
    allowedWorkstations: string[];
    userWorkstationsRaw: string;
  };
  hygiene: {
    completenessPercent: number;
    mail: string;
    telephoneNumber: string;
    mobile: string;
    employeeId: string;
    department: string;
    title: string;
    company: string;
    managerCn: string;
    missingMail: boolean;
    missingPhone: boolean;
    missingEmployeeId: boolean;
    missingDepartment: boolean;
  };
  rootCauses: Array<{
    code: string;
    severity: 'critical' | 'warning' | 'info' | 'ok';
    titleEn: string;
    titleFa: string;
    detailEn: string;
    detailFa: string;
  }>;
}

export interface AdInvestigatorResult {
  collectedAt: string;
  queryTargetUsername: string;
  lookbackHours: number;
  authSource: 'ram_admin' | 'panel_ad_config';
  connectionInfo: {
    domainName: string;
    domainController: string;
    pdcHost: string;
    ldapMethod: 'ldaps' | 'ldap';
    ldapPort: number;
    eventLogTransport: 'winrm' | 'smb_rpc' | 'unavailable';
    eventLogDcsQueried: string[];
    eventLogNoteEn: string;
    eventLogNoteFa: string;
  };
  userDiagnostic: AdInvestigatorUserDiagnostic | null;
  lockoutEvents: AdInvestigatorLockoutEvent[];
  callerSummaries: AdInvestigatorCallerSummary[];
  groupChangeEvents: AdInvestigatorGroupChangeEvent[];
}

const PRIVILEGED_GROUP_NAMES_LOWER = new Set([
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
  'remote desktop users',
  'protected users',
]);

function decodeXmlEntities(str: string): string {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function normalizeUserSamForCompare(raw: string): string {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('\\')) return s.split('\\').pop()!.trim();
  if (s.includes('@')) return s.split('@')[0].trim();
  return s;
}

function explainSubStatusCode(codeRaw: string): { en: string; fa: string } {
  const c = String(codeRaw || '').trim().toLowerCase();
  switch (c) {
    case '0xc000006a':
    case '0x18':
      return { en: 'Wrong / Bad Password', fa: 'رمز عبور اشتباه' };
    case '0xc0000234':
      return { en: 'Account Already Locked Out', fa: 'اکانت از قبل قفل بوده است' };
    case '0xc0000064':
    case '0x6':
      return { en: 'Unknown Username / Principal Not Found', fa: 'نام کاربری در دایرکتوری یافت نشد' };
    case '0xc0000072':
    case '0x12':
      return { en: 'Account Disabled / Expired / Restricted', fa: 'اکانت غیرفعال، منقضی یا مسدود است' };
    case '0xc000006f':
      return { en: 'Outside Allowed Logon Hours (logonHours)', fa: 'خارج از ساعات مجاز ورود (Logon Hours)' };
    case '0xc0000070':
      return { en: 'Unauthorized Workstation (userWorkstations)', fa: 'ورود از سیستم غیرمجاز (Log On To)' };
    case '0xc0000071':
    case '0x17':
      return { en: 'Password Expired', fa: 'رمز عبور منقضی شده است' };
    case '0xc0000193':
      return { en: 'Account Expired (accountExpires)', fa: 'تاریخ اعتبار اکانت منقضی شده است' };
    case '0xc0000224':
      return { en: 'User Must Change Password at Next Logon', fa: 'کاربر ملزم به تغییر رمز است' };
    default:
      return c ? { en: `Status ${c}`, fa: `کد وضعیت ${c}` } : { en: 'Auth Failure', fa: 'خطای احراز هویت' };
  }
}

function buildLogonHoursMatrixUtc(buf?: Buffer | null): {
  grid: boolean[][];
  currentlyAllowedUtc: boolean | null;
} {
  const grid: boolean[][] = Array.from({ length: 7 }, () => Array(24).fill(true));
  if (!buf || !Buffer.isBuffer(buf) || buf.length < 21) {
    return { grid, currentlyAllowedUtc: true };
  }
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const bitIndex = d * 24 + h;
      const byteIdx = Math.floor(bitIndex / 8);
      const bitPos = bitIndex % 8;
      grid[d][h] = (buf[byteIdx] & (1 << bitPos)) !== 0;
    }
  }
  const now = new Date();
  const utcDay = now.getUTCDay(); // 0=Sun..6=Sat
  const utcHour = now.getUTCHours();
  return {
    grid,
    currentlyAllowedUtc: Boolean(grid[utcDay]?.[utcHour]),
  };
}

function parseGroupScopeFromEventId(id: number): {
  action: 'added' | 'removed';
  scope: 'Global' | 'DomainLocal' | 'Universal';
} {
  switch (id) {
    case 4728:
      return { action: 'added', scope: 'Global' };
    case 4729:
      return { action: 'removed', scope: 'Global' };
    case 4732:
      return { action: 'added', scope: 'DomainLocal' };
    case 4733:
      return { action: 'removed', scope: 'DomainLocal' };
    case 4756:
      return { action: 'added', scope: 'Universal' };
    case 4757:
      return { action: 'removed', scope: 'Universal' };
    default:
      return { action: 'added', scope: 'Global' };
  }
}

function parseDcSecurityXmlOutput(
  xmlRaw: string,
  fallbackDcHost: string,
  targetSamLower: string
): {
  lockouts: AdInvestigatorLockoutEvent[];
  groupChanges: AdInvestigatorGroupChangeEvent[];
} {
  const lockouts: AdInvestigatorLockoutEvent[] = [];
  const groupChanges: AdInvestigatorGroupChangeEvent[] = [];
  const eventBlocks = String(xmlRaw || '').match(/<Event\b[\s\S]*?<\/Event>/gi) || [];

  for (const block of eventBlocks) {
    const idMatch = block.match(/<EventID(?:\s+[^>]*)?>(\d+)<\/EventID>/i);
    const eventId = idMatch ? Number(idMatch[1]) : 0;
    if (!eventId) continue;

    const timeMatch = block.match(/<TimeCreated\b[^>]*\bSystemTime=['"]([^'"]+)['"]/i);
    const rawTs = timeMatch ? timeMatch[1].trim() : '';
    let isoTs = rawTs;
    if (rawTs) {
      const d = new Date(rawTs);
      if (!Number.isNaN(d.getTime())) isoTs = d.toISOString();
    }

    const compMatch = block.match(/<Computer(?:\s+[^>]*)?>([^<]*)<\/Computer>/i);
    const dcHost = decodeXmlEntities((compMatch ? compMatch[1] : '').trim()) || fallbackDcHost;

    const data: Record<string, string> = {};
    const dataRegex = /<Data\b[^>]*\bName=['"]([^'"]+)['"][^>]*(?:\/>|>([\s\S]*?)<\/Data>)/gi;
    let dMatch: RegExpExecArray | null;
    while ((dMatch = dataRegex.exec(block)) !== null) {
      const k = dMatch[1];
      const v = dMatch[2] !== undefined ? decodeXmlEntities(dMatch[2]).trim() : '';
      if (k) data[k] = v;
    }

    if (eventId === 4740 || eventId === 4767 || eventId === 4771 || eventId === 4625) {
      const tUser = String(data['TargetUserName'] || '').trim();
      const tShort = normalizeUserSamForCompare(tUser);
      if (!tShort || tShort.endsWith('$')) continue;
      if (targetSamLower && tShort !== targetSamLower) continue;

      let caller = '';
      if (eventId === 4740) caller = String(data['TargetDomainName'] || '').trim();
      else if (eventId === 4625) caller = String(data['WorkstationName'] || '').trim();
      if (caller === '-' || caller === '::1') caller = '';
      caller = caller.replace(/^\\\\/, '');

      let ip = String(data['IpAddress'] || '').trim().replace(/^::ffff:/i, '');
      if (ip === '-' || ip === '::1' || ip === '127.0.0.1' || ip === '0.0.0.0') ip = '';

      const subjDom = String(data['SubjectDomainName'] || '').trim();
      const subjUser = String(data['SubjectUserName'] || '').trim();
      const actor = subjUser && subjUser !== '-' ? (subjDom && subjDom !== '-' ? `${subjDom}\\${subjUser}` : subjUser) : '';

      const subStatus = String(data['SubStatus'] || data['Status'] || '').trim();
      const reason =
        eventId === 4740
          ? { en: 'Account Locked Out (4740)', fa: 'قفل شدن حساب کاربری (۴۷۴۰)' }
          : eventId === 4767
          ? { en: 'Account Unlocked (4767)', fa: 'خروج از قفل توسط ادمین (۴۷۶۷)' }
          : explainSubStatusCode(subStatus);

      lockouts.push({
        eventId,
        eventType:
          eventId === 4740
            ? 'locked_out'
            : eventId === 4767
            ? 'unlocked'
            : eventId === 4771
            ? 'kerberos_preauth_failed'
            : 'ntlm_failed',
        timestamp: isoTs,
        dcHost,
        targetUser: tUser,
        callerComputer: caller,
        sourceIp: ip,
        actor,
        logonType: String(data['LogonType'] || '').trim(),
        subStatus,
        reasonEn: reason.en,
        reasonFa: reason.fa,
      });
    } else if ([4728, 4729, 4732, 4733, 4756, 4757].includes(eventId)) {
      const groupName = String(data['TargetUserName'] || '').trim();
      const memberDn = String(data['MemberName'] || '').trim();
      const memberSid = String(data['MemberSid'] || '').trim();
      const memberCn = memberDn && memberDn !== '-' ? extractCnFromDn(memberDn) : memberSid;
      const subjDom = String(data['SubjectDomainName'] || '').trim();
      const subjUser = String(data['SubjectUserName'] || '').trim();
      const actorAdmin = subjUser && subjUser !== '-' ? (subjDom && subjDom !== '-' ? `${subjDom}\\${subjUser}` : subjUser) : '-';
      const { action, scope } = parseGroupScopeFromEventId(eventId);
      const isPrivilegedGroup = PRIVILEGED_GROUP_NAMES_LOWER.has(groupName.toLowerCase());

      const mLower = memberCn.toLowerCase();
      const dnLower = memberDn.toLowerCase();
      const aLower = normalizeUserSamForCompare(actorAdmin);
      const matchesTargetUser = Boolean(
        targetSamLower &&
          (mLower === targetSamLower ||
            dnLower.includes(`cn=${targetSamLower},`) ||
            aLower === targetSamLower)
      );

      groupChanges.push({
        eventId,
        action,
        groupScope: scope,
        groupName,
        isPrivilegedGroup,
        memberName: memberCn,
        memberDn,
        memberSid,
        actorAdmin,
        dcHost,
        timestamp: isoTs,
        matchesTargetUser,
      });
    }
  }

  return { lockouts, groupChanges };
}

async function queryDcSecurityEventsViaWinRmOrSmb(params: {
  dcHosts: string[];
  pdcHost: string;
  adminUsername: string;
  adminPassword: string;
  winrmProtocol: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  targetSamLower: string;
  lookbackHours: number;
}): Promise<{
  transportUsed: 'winrm' | 'smb_rpc' | 'unavailable';
  dcsQueried: string[];
  lockoutEvents: AdInvestigatorLockoutEvent[];
  groupChangeEvents: AdInvestigatorGroupChangeEvent[];
  noteEn: string;
  noteFa: string;
}> {
  const orderedDcs = dedupeStrings([params.pdcHost, ...params.dcHosts]).slice(0, 3);
  if (orderedDcs.length === 0) {
    return {
      transportUsed: 'unavailable',
      dcsQueried: [],
      lockoutEvents: [],
      groupChangeEvents: [],
      noteEn: 'No Domain Controller available for Security Event Log queries.',
      noteFa: 'هیچ دامین کنترلری برای خواندن رویدادهای Security Event Log یافت نشد.',
    };
  }

  const lookbackMs = Math.max(1, Math.min(720, params.lookbackHours)) * 3600000;
  // Query Security events via XPath directly (high speed on large DC logs)
  const xpathLockoutAndGroup = `*[System[(EventID=4740 or EventID=4767 or EventID=4728 or EventID=4729 or EventID=4732 or EventID=4733 or EventID=4756 or EventID=4757 or EventID=4771 or EventID=4625) and TimeCreated[timediff(@SystemTime) <= ${lookbackMs}]]]`;

  const xpathB64 = Buffer.from(xpathLockoutAndGroup, 'utf8').toString('base64');
  const samB64 = Buffer.from(params.targetSamLower || '', 'utf8').toString('base64');

  // PowerShell 5.1 safe collector returning raw Event XML array JSON
  const psScript = `
$ErrorActionPreference = 'Stop'
$xpath = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${xpathB64}'))
$targetSam = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${samB64}')).Trim().ToLower()
$xmlList = New-Object System.Collections.ArrayList
try {
  $evts = @(Get-WinEvent -LogName Security -FilterXPath $xpath -MaxEvents 450 -ErrorAction Stop)
  foreach ($e in $evts) {
    $id = [int]$e.Id
    if ($targetSam -and ($id -eq 4771 -or $id -eq 4625)) {
      $hit = $false
      foreach ($pr in $e.Properties) {
        $pv = ([string]$pr.Value).Trim().ToLower()
        if (-not $pv) { continue }
        $ps = if ($pv.Contains('\\')) { $pv.Split('\\')[-1] } elseif ($pv.Contains('@')) { $pv.Split('@')[0] } else { $pv }
        if ($ps -eq $targetSam) { $hit = $true; break }
      }
      if (-not $hit) { continue }
    }
    [void]$xmlList.Add($e.ToXml())
    if ($xmlList.Count -ge 250) { break }
  }
  $resObj = [PSCustomObject]@{
    ok = $true
    eventsXml = ($xmlList.ToArray() -join "\n")
  }
  ConvertTo-Json -InputObject $resObj -Depth 3 -Compress
} catch {
  $errObj = [PSCustomObject]@{ ok = $false; error = [string]$_.Exception.Message }
  ConvertTo-Json -InputObject $errObj -Depth 2 -Compress
}
`;

  const allLockouts: AdInvestigatorLockoutEvent[] = [];
  const allGroupChanges: AdInvestigatorGroupChangeEvent[] = [];
  const queriedOk: string[] = [];
  const errors: string[] = [];
  let usedTransport: 'winrm' | 'smb_rpc' | null = null;

  for (const host of orderedDcs) {
    let xmlCombined = '';
    let hostSuccess = false;

    // 1. Try WinRM first unless explicitly forced to smb_rpc
    if (params.winrmProtocol !== 'smb_rpc') {
      try {
        const execRes = await executeHelpdeskPowerShell(
          {
            targetIp: host,
            protocol: params.winrmProtocol,
            username: params.adminUsername,
            password: params.adminPassword,
            timeoutMs: 18000,
          },
          psScript
        );
        const trimmed = execRes.stdout.trim();
        const sIdx = trimmed.indexOf('{');
        const eIdx = trimmed.lastIndexOf('}');
        if (sIdx !== -1 && eIdx >= sIdx) {
          const parsed = JSON.parse(trimmed.slice(sIdx, eIdx + 1));
          if (parsed.ok) {
            xmlCombined = String(parsed.eventsXml || '');
            hostSuccess = true;
            if (!usedTransport) usedTransport = 'winrm';
          } else {
            errors.push(`${host} (WinRM): ${String(parsed.error || 'Denied')}`);
          }
        }
      } catch (wErr: any) {
        errors.push(`${host} (WinRM): ${String(wErr?.message || wErr)}`);
      }
    }

    // 2. Automatic Fallback to SMB/RPC wevtutil if WinRM unavailable or smb_rpc requested
    if (!hostSuccess && (params.winrmProtocol === 'auto' || params.winrmProtocol === 'smb_rpc')) {
      try {
        const smbRes = await runDomainAdminSmbRpcNativeCmd({
          host,
          username: params.adminUsername,
          password: params.adminPassword,
          timeoutMs: 22000,
          buildCmdArgs: ({ startedPath, outPath, errPath, donePath }) =>
            `%COMSPEC% /Q /C (echo 1>"${startedPath}" & "%SystemRoot%\\System32\\wevtutil.exe" qe Security "/q:${xpathLockoutAndGroup}" /rd:true /c:200 /f:xml >"${outPath}" 2>"${errPath}" & echo 0>"${donePath}") < NUL`,
        });
        if (smbRes.stdout.trim() || !smbRes.stderr.trim()) {
          xmlCombined = smbRes.stdout;
          hostSuccess = true;
          if (!usedTransport) usedTransport = 'smb_rpc';
        } else {
          errors.push(`${host} (SMB/RPC): ${smbRes.stderr.replace(/\u0000/g, '').trim().slice(0, 220)}`);
        }
      } catch (sErr: any) {
        errors.push(`${host} (SMB/RPC): ${String(sErr?.message || sErr)}`);
      }
    }

    if (hostSuccess) {
      queriedOk.push(host);
      const parsed = parseDcSecurityXmlOutput(xmlCombined, host, params.targetSamLower);
      allLockouts.push(...parsed.lockouts);
      allGroupChanges.push(...parsed.groupChanges);
    }
  }

  // Deduplicate events across multi-DC queries and sort newest first
  const seenLock = new Set<string>();
  const dedupLockouts = allLockouts
    .filter((ev) => {
      const k = `${ev.eventId}|${ev.timestamp}|${ev.targetUser.toLowerCase()}|${ev.callerComputer.toLowerCase()}|${ev.dcHost.toLowerCase()}`;
      if (seenLock.has(k)) return false;
      seenLock.add(k);
      return true;
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const seenGrp = new Set<string>();
  const dedupGroups = allGroupChanges
    .filter((g) => {
      const k = `${g.eventId}|${g.timestamp}|${g.groupName.toLowerCase()}|${g.memberDn.toLowerCase()}|${g.actorAdmin.toLowerCase()}`;
      if (seenGrp.has(k)) return false;
      seenGrp.add(k);
      return true;
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  if (queriedOk.length === 0) {
    return {
      transportUsed: 'unavailable',
      dcsQueried: [],
      lockoutEvents: [],
      groupChangeEvents: [],
      noteEn: `Could not read DC Security Event Logs via WinRM or SMB/RPC (${errors.slice(0, 2).join(' | ')}). Ensure Domain Admin credentials are entered in RAM or WinRM/SMB access to PDC Emulator is open.`,
      noteFa: `خواندن لاگ Security از دامین کنترلر از طریق WinRM و SMB/RPC انجام نشد (${errors.slice(0, 2).join(' | ')}). برای خواندن Event 4740 و 4728/4729/4732 اطلاعات ادمین دارای مجوز در RAM و دسترسی شبکه به PDC لازم است.`,
    };
  }

  return {
    transportUsed: usedTransport || 'winrm',
    dcsQueried: queriedOk,
    lockoutEvents: dedupLockouts,
    groupChangeEvents: dedupGroups,
    noteEn: `Queried DC Security Event Logs on ${queriedOk.join(', ')} via ${usedTransport === 'smb_rpc' ? 'SMB/RPC' : 'WinRM'} (${params.lookbackHours}h window).`,
    noteFa: `رویدادهای Security دامین کنترلرهای ${queriedOk.join('، ')} از طریق ${usedTransport === 'smb_rpc' ? 'SMB/RPC' : 'WinRM'} در بازه ${params.lookbackHours} ساعت اخیر استخراج شد.`,
  };
}

export async function investigateAdUserAndSecurityEvents(
  rawInput: AdInvestigatorRequestInput
): Promise<AdInvestigatorResult> {
  const cleanTarget = String(rawInput.targetUsername || '').trim();
  if (cleanTarget && (cleanTarget.length > 128 || !/^[a-zA-Z0-9._@\\-]+$/.test(cleanTarget))) {
    throw new Error('Invalid target username format.');
  }
  const explicitDc = validateSafeHostOrIp(rawInput.domainController, 'Domain Controller');
  const lookbackHours = Math.min(720, Math.max(1, Number(rawInput.lookbackHours) || 168));
  const winrmProtocol = rawInput.winrmProtocol || 'auto';

  const ctx = await openAdAuditSession({
    domainController: explicitDc,
    ldapProtocol: rawInput.ldapProtocol || 'auto',
    adminUsername: rawInput.adminUsername,
    adminPassword: rawInput.adminPassword,
  });

  const { session, authSource, dcCandidates, pdcHost, effectiveAdminUser, effectiveAdminPass, adConfig } = ctx;
  const targetParts = splitUsernameParts(cleanTarget);
  const targetSamLower = targetParts.sam.toLowerCase();

  let userDiagnostic: AdInvestigatorUserDiagnostic | null = null;

  try {
    const baseDn = session.defaultNamingContext || adConfig?.baseDn || '';

    // 1. Target User LDAP Inspection (if targetUsername supplied)
    if (cleanTarget && baseDn) {
      let lockoutThreshold: number | null = null;
      let lockoutDurationMinutes: number | null = null;
      let maxPwdAgeDays: number | null = null;
      try {
        const polRows = await ldapSearchEntries(session.client, baseDn, {
          scope: 'base',
          filter: '(objectClass=domainDNS)',
          attributes: ['lockoutThreshold', 'lockoutDuration', 'maxPwdAge'],
        });
        if (polRows[0]) {
          const t = getFirstAttr(polRows[0].attrs, 'lockoutThreshold');
          if (t !== '' && Number.isFinite(Number(t))) lockoutThreshold = Number(t);
          lockoutDurationMinutes = adDurationToMinutes(getFirstAttr(polRows[0].attrs, 'lockoutDuration'));
          const mp = adDurationToMinutes(getFirstAttr(polRows[0].attrs, 'maxPwdAge'));
          if (mp && mp > 0) maxPwdAgeDays = Math.round(mp / 1440);
        }
      } catch {}

      const escapedSam = escapeLdapFilterValue(targetParts.sam);
      const escapedFull = escapeLdapFilterValue(cleanTarget);
      const userFilter = `(&(objectCategory=person)(objectClass=user)(|(sAMAccountName=${escapedSam})(userPrincipalName=${escapedFull})))`;
      const uRows = await ldapSearchEntries(session.client, baseDn, {
        scope: 'sub',
        filter: userFilter,
        attributes: [
          'distinguishedName',
          'sAMAccountName',
          'displayName',
          'userPrincipalName',
          'userAccountControl',
          'msDS-User-Account-Control-Computed',
          'lockoutTime',
          'accountExpires',
          'pwdLastSet',
          'lastLogon',
          'lastLogonTimestamp',
          'badPwdCount',
          'badPasswordTime',
          'logonHours',
          'userWorkstations',
          'mail',
          'proxyAddresses',
          'telephoneNumber',
          'ipPhone',
          'otherTelephone',
          'mobile',
          'otherMobile',
          'employeeID',
          'employeeNumber',
          'department',
          'title',
          'company',
          'manager',
        ],
      });

      if (uRows.length === 0) {
        userDiagnostic = {
          found: false,
          dn: '',
          samAccountName: targetParts.sam,
          displayName: targetParts.sam,
          userPrincipalName: '',
          ouPath: '',
          accountEnabled: false,
          accountLocked: false,
          lockoutTime: null,
          accountExpired: false,
          accountExpires: null,
          passwordExpired: false,
          passwordNeverExpires: false,
          mustChangePassword: false,
          pwdLastSet: null,
          lastLogon: null,
          totalBadPwdCount: 0,
          maxDcBadPwdCount: 0,
          latestBadPasswordTime: null,
          lockoutThreshold,
          dcBadPwdBreakdown: [],
          restrictions: {
            hasHoursRestriction: false,
            logonHoursMode: 'unrestricted_24_7',
            allowedHoursCount: 168,
            currentlyAllowedByUtcSchedule: true,
            logonHoursSummaryEn: 'N/A',
            logonHoursSummaryFa: 'نامشخص',
            logonHoursGridUtc: Array.from({ length: 7 }, () => Array(24).fill(true)),
            hasWorkstationRestriction: false,
            allowedWorkstations: [],
            userWorkstationsRaw: '',
          },
          hygiene: {
            completenessPercent: 0,
            mail: '',
            telephoneNumber: '',
            mobile: '',
            employeeId: '',
            department: '',
            title: '',
            company: '',
            managerCn: '',
            missingMail: true,
            missingPhone: true,
            missingEmployeeId: true,
            missingDepartment: true,
          },
          rootCauses: [
            {
              code: 'user_not_found',
              severity: 'critical',
              titleEn: `AD Account "${targetParts.sam}" Not Found`,
              titleFa: `اکانت «${targetParts.sam}» در اکتیو دایرکتوری یافت نشد`,
              detailEn: 'Verify spelling of sAMAccountName or UPN.',
              detailFa: 'املای نام کاربری یا UPN را بررسی کنید.',
            },
          ],
        };
      } else {
        const u = uRows[0];
        const dn = u.dn || getFirstAttr(u.attrs, 'distinguishedName');
        const sam = getFirstAttr(u.attrs, 'sAMAccountName');
        const uac = Number(getFirstAttr(u.attrs, 'userAccountControl') || 0);
        const uacComp = Number(getFirstAttr(u.attrs, 'msDS-User-Account-Control-Computed') || 0);
        const accountEnabled = (uac & 0x0002) === 0;
        const lockoutFt = filetimeToIso(getFirstAttr(u.attrs, 'lockoutTime'));
        const nowMs = Date.now();
        const lockDurMs = lockoutDurationMinutes && lockoutDurationMinutes > 0 ? lockoutDurationMinutes * 60000 : null;
        let accountLocked = (uacComp & 0x0010) !== 0 || (uac & 0x0010) !== 0;
        if (!accountLocked && lockoutFt.iso) {
          const lockMs = new Date(lockoutFt.iso).getTime();
          if (lockDurMs === null || nowMs - lockMs < lockDurMs) accountLocked = true;
        }

        const accExpFt = filetimeToIso(getFirstAttr(u.attrs, 'accountExpires'));
        const accountExpired = Boolean(
          !accExpFt.isNever && !accExpFt.isZero && accExpFt.iso && new Date(accExpFt.iso).getTime() <= nowMs
        );
        const passwordNeverExpires = (uac & 0x10000) !== 0;
        const pwdLastFt = filetimeToIso(getFirstAttr(u.attrs, 'pwdLastSet'));
        const mustChangePassword = pwdLastFt.isZero;
        let passwordExpired = !passwordNeverExpires && ((uac & 0x800000) !== 0 || (uacComp & 0x800000) !== 0);
        if (!passwordExpired && !passwordNeverExpires && pwdLastFt.iso && maxPwdAgeDays && maxPwdAgeDays > 0) {
          const expTime = new Date(pwdLastFt.iso).getTime() + maxPwdAgeDays * 86400000;
          if (expTime <= nowMs) passwordExpired = true;
        }

        const lastLogonFt = filetimeToIso(getFirstAttr(u.attrs, 'lastLogon') || getFirstAttr(u.attrs, 'lastLogonTimestamp'));
        const badPwdCountPrimary = Math.max(0, Number(getFirstAttr(u.attrs, 'badPwdCount') || 0) || 0);
        const badPwdTimePrimary = filetimeToIso(getFirstAttr(u.attrs, 'badPasswordTime')).iso;

        // Multi-DC badPwdCount for this target user
        const dcBreakdown: AdInvestigatorUserDiagnostic['dcBadPwdBreakdown'] = [
          {
            dcHost: session.host,
            badPwdCount: badPwdCountPrimary,
            badPasswordTime: badPwdTimePrimary,
            lockoutTime: lockoutFt.iso,
          },
        ];

        const otherDcs = dedupeStrings([pdcHost, ...dcCandidates])
          .filter((h) => h.toLowerCase() !== session.host.toLowerCase())
          .slice(0, 4);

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
                  ldapProtocol: rawInput.ldapProtocol || 'auto',
                },
                adConfig,
                dcCandidates: [dcHost],
                domainHints: [session.domainName],
              });
              dcSess = res.session;
              if (!dcSess) return;
              const rows = await ldapSearchEntries(dcSess.client, baseDn, {
                scope: 'sub',
                filter: `(&(objectCategory=person)(objectClass=user)(sAMAccountName=${escapeLdapFilterValue(sam)}))`,
                attributes: ['badPwdCount', 'badPasswordTime', 'lockoutTime'],
              });
              if (rows[0]) {
                dcBreakdown.push({
                  dcHost,
                  badPwdCount: Math.max(0, Number(getFirstAttr(rows[0].attrs, 'badPwdCount') || 0) || 0),
                  badPasswordTime: filetimeToIso(getFirstAttr(rows[0].attrs, 'badPasswordTime')).iso,
                  lockoutTime: filetimeToIso(getFirstAttr(rows[0].attrs, 'lockoutTime')).iso,
                });
              }
            } catch {
            } finally {
              try {
                dcSess?.close();
              } catch {}
            }
          })
        );

        const totalBadPwdCount = dcBreakdown.reduce((acc, d) => acc + d.badPwdCount, 0);
        const maxDcBadPwdCount = dcBreakdown.reduce((mx, d) => Math.max(mx, d.badPwdCount), 0);
        const latestBadPasswordTime =
          dcBreakdown
            .map((d) => d.badPasswordTime)
            .filter((t): t is string => Boolean(t))
            .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

        // Restrictions
        const lhBuf = u.buffers['logonhours']?.[0] || null;
        const lhDecoded = decodeLogonHoursBuffer(lhBuf);
        const lhMatrix = buildLogonHoursMatrixUtc(lhBuf);
        const wsParsed = parseUserWorkstations(getFirstAttr(u.attrs, 'userWorkstations'));

        // Profile Hygiene
        let mail = getFirstAttr(u.attrs, 'mail');
        if (!mail) {
          const proxies = getAllAttrs(u.attrs, 'proxyAddresses');
          const primarySmtp = proxies.find((p) => p.startsWith('SMTP:')) || proxies.find((p) => /^smtp:/i.test(p));
          if (primarySmtp) mail = primarySmtp.replace(/^smtp:/i, '').trim();
        }
        const telephoneNumber = dedupeStrings([
          getFirstAttr(u.attrs, 'telephoneNumber'),
          getFirstAttr(u.attrs, 'ipPhone'),
          ...getAllAttrs(u.attrs, 'otherTelephone'),
        ]).join(', ');
        const mobile = dedupeStrings([
          getFirstAttr(u.attrs, 'mobile'),
          ...getAllAttrs(u.attrs, 'otherMobile'),
        ]).join(', ');
        const employeeId = getFirstAttr(u.attrs, 'employeeID') || getFirstAttr(u.attrs, 'employeeNumber');
        const department = getFirstAttr(u.attrs, 'department');
        const title = getFirstAttr(u.attrs, 'title');
        const company = getFirstAttr(u.attrs, 'company');
        const managerDn = getFirstAttr(u.attrs, 'manager');
        const managerCn = managerDn ? extractCnFromDn(managerDn) : '';

        const missingMail = !mail;
        const missingPhone = !telephoneNumber && !mobile;
        const missingEmployeeId = !employeeId;
        const missingDepartment = !department;
        const missingCount =
          Number(missingMail) + Number(missingPhone) + Number(missingEmployeeId) + Number(missingDepartment);

        const rootCauses: AdInvestigatorUserDiagnostic['rootCauses'] = [];
        if (accountLocked) {
          rootCauses.push({
            code: 'locked',
            severity: 'critical',
            titleEn: 'AD Account is Currently Locked Out',
            titleFa: 'اکانت هم‌اکنون قفل (Locked Out) است',
            detailEn: `Check Event ID 4740 table below for the exact caller computer or cached credential service locking ${sam}.`,
            detailFa: `جدول Event ID 4740 زیر را برای مشاهده دقیق نام کامپیوتر یا سرویس مسبب قفل شدن ${sam} بررسی کنید.`,
          });
        }
        if (!accountEnabled) {
          rootCauses.push({
            code: 'disabled',
            severity: 'critical',
            titleEn: 'AD Account is Disabled',
            titleFa: 'حساب کاربری غیرفعال (Disabled) است',
            detailEn: 'User authentication is rejected across all workstations, VPN, and mail services.',
            detailFa: 'ورود کاربر روی تمامی سیستم‌ها، VPN و ایمیل مسدود است.',
          });
        }
        if (accountExpired) {
          rootCauses.push({
            code: 'account_expired',
            severity: 'critical',
            titleEn: 'Account Contract Date Expired',
            titleFa: 'تاریخ پایان اعتبار اکانت منقضی شده است',
            detailEn: `accountExpires passed on ${accExpFt.iso}.`,
            detailFa: `تاریخ انقضای اکانت (${accExpFt.iso}) به پایان رسیده است.`,
          });
        }
        if (passwordExpired) {
          rootCauses.push({
            code: 'password_expired',
            severity: 'critical',
            titleEn: 'Password Expired',
            titleFa: 'رمز عبور کاربر منقضی شده است',
            detailEn: 'Non-interactive sign-ins (VPN, Outlook, Wi-Fi) fail until password is rotated.',
            detailFa: 'ورود در سرویس‌های غیرتعاملی (VPN، ایمیل، وای‌فای) تا زمان تغییر رمز خطا خواهد داد.',
          });
        } else if (mustChangePassword) {
          rootCauses.push({
            code: 'must_change_pwd',
            severity: 'warning',
            titleEn: 'Must Change Password at Next Logon',
            titleFa: 'الزام تغییر رمز در ورود بعدی',
            detailEn: 'pwdLastSet = 0 blocks VPN/RADIUS/Web authentication until changed interactively on Windows.',
            detailFa: 'مقدار pwdLastSet = 0 مانع ورود در VPN یا وب می‌شود تا زمانی که روی ویندوز تغییر داده شود.',
          });
        }
        if (lhDecoded.mode === 'restricted') {
          rootCauses.push({
            code: lhMatrix.currentlyAllowedUtc ? 'logon_hours_restricted' : 'logon_hours_blocked_now',
            severity: lhMatrix.currentlyAllowedUtc ? 'info' : 'critical',
            titleEn: lhMatrix.currentlyAllowedUtc
              ? 'Account Has Logon Hours Schedule Restriction'
              : 'Blocked Right Now by Logon Hours Schedule',
            titleFa: lhMatrix.currentlyAllowedUtc
              ? 'اکانت دارای محدودیت ساعات مجاز ورود (logonHours) است'
              : 'ورود در همین ساعت توسط جدول Logon Hours مسدود است',
            detailEn: lhDecoded.summaryEn,
            detailFa: lhDecoded.summaryFa,
          });
        }
        if (wsParsed.workstationRestrictionMode === 'restricted') {
          rootCauses.push({
            code: 'workstations_restricted',
            severity: 'warning',
            titleEn: `Restricted to Specific Workstations (${wsParsed.allowedWorkstations.length})`,
            titleFa: `محدود به ورود روی ${wsParsed.allowedWorkstations.length} کامپیوتر خاص`,
            detailEn: `Allowed NetBIOS hostnames: ${wsParsed.allowedWorkstations.join(', ')}. Logons from any other PC or RDS host will fail with 0xC0000070.`,
            detailFa: `سیستم‌های مجاز: ${wsParsed.allowedWorkstations.join('، ')}. ورود از هر کامپیوتر دیگر خطای Logon Restriction می‌دهد.`,
          });
        }
        if (!accountLocked && totalBadPwdCount > 0) {
          rootCauses.push({
            code: 'bad_pwd_recorded',
            severity: 'warning',
            titleEn: `${totalBadPwdCount} Bad Password Attempt(s) Detected Across DCs`,
            titleFa: `تعداد ${totalBadPwdCount} تلاش رمز اشتباه روی DCها ثبت شده است`,
            detailEn: 'Stale credentials cached in Credential Manager, mobile mail app, or mapped drive may trigger lockout soon.',
            detailFa: 'اطلاعات ورود قدیمی در Credential Manager، گوشی موبایل یا درایو شبکه ممکن است به زودی باعث قفل شدن شود.',
          });
        }
        if (rootCauses.length === 0) {
          rootCauses.push({
            code: 'healthy',
            severity: 'ok',
            titleEn: 'No Active Directory Account Blockers Detected',
            titleFa: 'هیچ مانع یا قفل مسدودکننده‌ای در AD یافت نشد',
            detailEn: 'Account is enabled, unlocked, unrestricted, and password is valid.',
            detailFa: 'اکانت فعال، باز، بدون محدودیت ساعت/سیستم و دارای رمز عبور معتبر است.',
          });
        }

        userDiagnostic = {
          found: true,
          dn,
          samAccountName: sam,
          displayName: getFirstAttr(u.attrs, 'displayName') || sam,
          userPrincipalName: getFirstAttr(u.attrs, 'userPrincipalName'),
          ouPath: extractOuBreadcrumb(dn),
          accountEnabled,
          accountLocked,
          lockoutTime: lockoutFt.iso,
          accountExpired,
          accountExpires: accExpFt.isNever || accExpFt.isZero ? null : accExpFt.iso,
          passwordExpired,
          passwordNeverExpires,
          mustChangePassword,
          pwdLastSet: pwdLastFt.iso,
          lastLogon: lastLogonFt.iso,
          totalBadPwdCount,
          maxDcBadPwdCount,
          latestBadPasswordTime,
          lockoutThreshold,
          dcBadPwdBreakdown: dcBreakdown.sort((a, b) => b.badPwdCount - a.badPwdCount),
          restrictions: {
            hasHoursRestriction: lhDecoded.mode === 'restricted',
            logonHoursMode: lhDecoded.mode,
            allowedHoursCount: lhDecoded.allowedHoursCount,
            currentlyAllowedByUtcSchedule: lhMatrix.currentlyAllowedUtc,
            logonHoursSummaryEn: lhDecoded.summaryEn,
            logonHoursSummaryFa: lhDecoded.summaryFa,
            logonHoursGridUtc: lhMatrix.grid,
            hasWorkstationRestriction: wsParsed.workstationRestrictionMode === 'restricted',
            allowedWorkstations: wsParsed.allowedWorkstations,
            userWorkstationsRaw: wsParsed.userWorkstationsRaw,
          },
          hygiene: {
            completenessPercent: Math.round(((4 - missingCount) / 4) * 100),
            mail,
            telephoneNumber,
            mobile,
            employeeId,
            department,
            title,
            company,
            managerCn,
            missingMail,
            missingPhone,
            missingEmployeeId,
            missingDepartment,
          },
          rootCauses,
        };
      }
    }

    // 2. Query PDC Emulator + DCs for Event 4740 (Lockouts) & 4728/4729/4732 (Sensitive Group Changes)
    const targetCompareSam = userDiagnostic?.found ? userDiagnostic.samAccountName.toLowerCase() : targetSamLower;
    const evtRes = await queryDcSecurityEventsViaWinRmOrSmb({
      dcHosts: dcCandidates,
      pdcHost,
      adminUsername: effectiveAdminUser,
      adminPassword: effectiveAdminPass,
      winrmProtocol,
      targetSamLower: targetCompareSam,
      lookbackHours,
    });

    // Build Top Caller Computers / Services causing lockouts
    const callerMap = new Map<
      string,
      {
        callerComputer: string;
        sourceIp: string;
        lockoutCount: number;
        failedAuthCount: number;
        lastSeen: string;
        users: Set<string>;
      }
    >();

    for (const ev of evtRes.lockoutEvents) {
      if (!ev.callerComputer && !ev.sourceIp) continue;
      if (ev.eventType === 'unlocked') continue;
      const key = `${ev.callerComputer.toLowerCase()}|${ev.sourceIp.toLowerCase()}`;
      const existing = callerMap.get(key) || {
        callerComputer: ev.callerComputer || ev.sourceIp,
        sourceIp: ev.sourceIp,
        lockoutCount: 0,
        failedAuthCount: 0,
        lastSeen: ev.timestamp,
        users: new Set<string>(),
      };
      if (ev.eventId === 4740) existing.lockoutCount++;
      else existing.failedAuthCount++;
      if (new Date(ev.timestamp).getTime() > new Date(existing.lastSeen).getTime()) {
        existing.lastSeen = ev.timestamp;
      }
      if (ev.targetUser) existing.users.add(ev.targetUser);
      callerMap.set(key, existing);
    }

    const callerSummaries: AdInvestigatorCallerSummary[] = Array.from(callerMap.values())
      .map((c) => ({
        callerComputer: c.callerComputer,
        sourceIp: c.sourceIp,
        lockoutCount: c.lockoutCount,
        failedAuthCount: c.failedAuthCount,
        lastSeen: c.lastSeen,
        affectedUsers: Array.from(c.users),
      }))
      .sort((a, b) => b.lockoutCount - a.lockoutCount || b.failedAuthCount - a.failedAuthCount);

    return {
      collectedAt: new Date().toISOString(),
      queryTargetUsername: cleanTarget,
      lookbackHours,
      authSource,
      connectionInfo: {
        domainName: session.domainName,
        domainController: session.host,
        pdcHost,
        ldapMethod: session.useSsl ? 'ldaps' : 'ldap',
        ldapPort: session.port,
        eventLogTransport: evtRes.transportUsed,
        eventLogDcsQueried: evtRes.dcsQueried,
        eventLogNoteEn: evtRes.noteEn,
        eventLogNoteFa: evtRes.noteFa,
      },
      userDiagnostic,
      lockoutEvents: evtRes.lockoutEvents,
      callerSummaries,
      groupChangeEvents: evtRes.groupChangeEvents,
    };
  } finally {
    session.close();
  }
}

export interface AdInvestigatorUserSearchItem {
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  department: string;
  mail: string;
  accountEnabled: boolean;
  accountLocked: boolean;
  ouPath: string;
}

export async function searchAdInvestigatorUsers(
  rawInput: {
    query: string;
    domainController?: string;
    ldapProtocol?: 'auto' | 'ldaps' | 'ldap';
    adminUsername?: string;
    adminPassword?: string;
    limit?: number;
  }
): Promise<{
  domainController: string;
  domainName: string;
  authSource: 'ram_admin' | 'panel_ad_config';
  items: AdInvestigatorUserSearchItem[];
}> {
  const cleanQuery = String(rawInput.query || '').trim();
  const explicitDc = validateSafeHostOrIp(rawInput.domainController, 'Domain Controller');
  const limit = Math.min(30, Math.max(5, Number(rawInput.limit) || 15));

  const ctx = await openAdAuditSession({
    domainController: explicitDc,
    ldapProtocol: rawInput.ldapProtocol || 'auto',
    adminUsername: rawInput.adminUsername,
    adminPassword: rawInput.adminPassword,
  });

  try {
    const baseDn = ctx.session.defaultNamingContext || ctx.adConfig?.baseDn || '';
    if (!baseDn) {
      throw new Error('Active Directory Base DN could not be determined.');
    }

    const escaped = escapeLdapFilterValue(cleanQuery);
    const filter = cleanQuery
      ? `(&(objectCategory=person)(objectClass=user)(|(sAMAccountName=*${escaped}*)(displayName=*${escaped}*)(userPrincipalName=*${escaped}*)(mail=*${escaped}*)))`
      : `(&(objectCategory=person)(objectClass=user)(|(lockoutTime>=1)(badPwdCount>=1)))`;

    const rows = await ldapSearchEntries(ctx.session.client, baseDn, {
      scope: 'sub',
      filter,
      sizeLimit: limit,
      attributes: [
        'distinguishedName',
        'sAMAccountName',
        'displayName',
        'userPrincipalName',
        'department',
        'mail',
        'userAccountControl',
        'msDS-User-Account-Control-Computed',
        'lockoutTime',
      ],
    });

    const items: AdInvestigatorUserSearchItem[] = rows
      .map((r) => {
        const sam = getFirstAttr(r.attrs, 'sAMAccountName');
        if (!sam || sam.endsWith('$')) return null;
        const uac = Number(getFirstAttr(r.attrs, 'userAccountControl') || 0);
        const uacComp = Number(getFirstAttr(r.attrs, 'msDS-User-Account-Control-Computed') || 0);
        const lockoutRaw = Number(getFirstAttr(r.attrs, 'lockoutTime') || 0);
        const dn = r.dn || getFirstAttr(r.attrs, 'distinguishedName');
        return {
          samAccountName: sam,
          displayName: getFirstAttr(r.attrs, 'displayName') || sam,
          userPrincipalName: getFirstAttr(r.attrs, 'userPrincipalName'),
          department: getFirstAttr(r.attrs, 'department'),
          mail: getFirstAttr(r.attrs, 'mail'),
          accountEnabled: (uac & 0x0002) === 0,
          accountLocked: (uacComp & 0x0010) !== 0 || (uac & 0x0010) !== 0 || lockoutRaw > 0,
          ouPath: extractOuBreadcrumb(dn),
        };
      })
      .filter((x): x is AdInvestigatorUserSearchItem => Boolean(x))
      .sort((a, b) => Number(b.accountLocked) - Number(a.accountLocked) || a.samAccountName.localeCompare(b.samAccountName))
      .slice(0, limit);

    return {
      domainController: ctx.session.host,
      domainName: ctx.session.domainName,
      authSource: ctx.authSource,
      items,
    };
  } finally {
    ctx.session.close();
  }
}

