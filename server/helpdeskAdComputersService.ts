import net from 'net';
import ldap from 'ldapjs';
import { executeHelpdeskPowerShell } from './helpdeskService';
import { runDomainAdminSmbRpcNativeCmd } from './helpdeskSmbRpcTransport';
import {
  adGeneralizedTimeToIso,
  dedupeStrings,
  extractCnFromDn,
  extractOuBreadcrumb,
  filetimeToIso,
  getAllAttrs,
  getFirstAttr,
  validateSafeHostOrIp,
} from './helpdeskUserService';
import { ldapSearchPagedEntries, openAdAuditSession } from './helpdeskAdAuditService';

export interface AdComputersConnectionInput {
  domainController?: string;
  ldapProtocol?: 'auto' | 'ldaps' | 'ldap';
  winrmProtocol?: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  adminUsername?: string;
  adminPassword?: string;
  inactiveDays?: number;
  recentDays?: number;
  includeSecurityEvents?: boolean;
}

export type AdComputerOsFamily =
  | 'windows_11'
  | 'windows_10'
  | 'windows_server'
  | 'windows_legacy'
  | 'other_os'
  | 'unknown';

export type AdComputerRole = 'workstation' | 'server' | 'domain_controller';

export type AdComputerUserSource =
  | 'last_logon_event'
  | 'managed_by'
  | 'logon_to_restriction'
  | 'description_match';

export interface AdComputerUserAssociation {
  samAccountName: string;
  displayName: string;
  source: AdComputerUserSource;
  detail: string;
  timestamp?: string | null;
}

export interface AdComputerItem {
  dn: string;
  name: string;
  samAccountName: string;
  dnsHostName: string;
  ouPath: string;
  operatingSystem: string;
  operatingSystemVersion: string;
  operatingSystemServicePack: string;
  osFamily: AdComputerOsFamily;
  osDisplayGroup: string;
  role: AdComputerRole;
  accountEnabled: boolean;
  uacRaw: number;
  whenCreated: string | null;
  whenChanged: string | null;
  lastLogon: string | null;
  pwdLastSet: string | null;
  createdDaysAgo: number | null;
  changedDaysAgo: number | null;
  inactiveDays: number | null;
  neverLoggedOn: boolean;
  isInactive: boolean;
  isRecentlyCreated: boolean;
  isRecentlyModified: boolean;
  modifiedAfterCreation: boolean;
  description: string;
  location: string;
  managedByCn: string;
  spnCount: number;
  primaryUser: string;
  primaryUserSam: string;
  primaryUserDisplayName: string;
  primaryUserSource: AdComputerUserSource | 'none';
  lastLogonUserTimestamp: string | null;
  associatedUsers: AdComputerUserAssociation[];
}

export interface AdComputerDeletedItem {
  name: string;
  samAccountName: string;
  dn: string;
  lastKnownParent: string;
  lastKnownRdn: string;
  operatingSystem: string;
  whenCreated: string | null;
  whenChanged: string | null;
  deletedAt: string | null;
  deletedBy: string;
  source: 'ad_recycle_bin' | 'security_event_4743' | 'both';
}

export interface AdComputerEventLogItem {
  eventId: number;
  action: 'created' | 'modified' | 'deleted';
  timestamp: string;
  dcHost: string;
  actor: string;
  targetComputer: string;
  targetSam: string;
  targetDn: string;
  detail: string;
}

export interface AdComputerOsBreakdownItem {
  family: AdComputerOsFamily;
  label: string;
  count: number;
  enabledCount: number;
  workstationCount: number;
}

export interface AdComputerReportResult {
  collectedAt: string;
  inactiveDaysThreshold: number;
  recentDaysThreshold: number;
  authSource: 'ram_admin' | 'panel_ad_config';
  connectionInfo: {
    domainName: string;
    domainController: string;
    pdcHost: string;
    ldapMethod: 'ldaps' | 'ldap';
    ldapPort: number;
    deletedObjectsSupported: boolean;
    deletedObjectsNoteEn: string;
    deletedObjectsNoteFa: string;
    eventLogTransport: 'winrm' | 'smb_rpc' | 'skipped' | 'unavailable';
    eventLogDcsQueried: string[];
    eventLogNoteEn: string;
    eventLogNoteFa: string;
  };
  summary: {
    totalComputers: number;
    enabledComputers: number;
    disabledComputers: number;
    workstationCount: number;
    serverCount: number;
    domainControllerCount: number;
    windows11Count: number;
    windows10Count: number;
    windowsServerCount: number;
    legacyWindowsCount: number;
    otherOsCount: number;
    inactiveCount: number;
    neverLoggedOnCount: number;
    recentlyCreatedCount: number;
    recentlyModifiedCount: number;
    recentlyDeletedCount: number;
    auditEventsCount: number;
    computersWithIdentifiedUserCount: number;
  };
  osBreakdown: AdComputerOsBreakdownItem[];
  allComputers: AdComputerItem[];
  inactiveComputers: AdComputerItem[];
  recentlyCreatedComputers: AdComputerItem[];
  recentlyModifiedComputers: AdComputerItem[];
  recentlyDeletedComputers: AdComputerDeletedItem[];
  workstationComputers: AdComputerItem[];
  computerAuditEvents: AdComputerEventLogItem[];
}

function calcDaysAgo(iso: string | null, nowMs: number): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((nowMs - ms) / 86400000));
}

function toAdGeneralizedTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}.0Z`;
}

function tcpPortOpen(host: string, port: number, timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const sock = new net.Socket();
    const finish = (open: boolean) => {
      if (settled) return;
      settled = true;
      try {
        sock.destroy();
      } catch {}
      resolve(open);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    try {
      sock.connect(port, host);
    } catch {
      finish(false);
    }
  });
}

function parseWindowsBuildNumber(osVersionRaw: string): number | null {
  const m = String(osVersionRaw || '').match(/\((\d{4,6})\)/) || String(osVersionRaw || '').match(/\.(\d{4,6})$/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function classifyComputerOs(osRaw: string, osVerRaw: string): {
  family: AdComputerOsFamily;
  displayGroup: string;
} {
  const os = String(osRaw || '').trim();
  const osLower = os.toLowerCase();
  const build = parseWindowsBuildNumber(osVerRaw);

  if (!os) {
    return { family: 'unknown', displayGroup: 'Unknown / Unreported' };
  }
  if (osLower.includes('server')) {
    return { family: 'windows_server', displayGroup: os };
  }
  if (osLower.includes('windows 11') || (osLower.includes('windows 10') && build !== null && build >= 22000)) {
    return {
      family: 'windows_11',
      displayGroup: osLower.includes('windows 11') ? os : os.replace(/windows 10/i, 'Windows 11'),
    };
  }
  if (osLower.includes('windows 10')) {
    return { family: 'windows_10', displayGroup: os };
  }
  if (
    osLower.includes('windows 8') ||
    osLower.includes('windows 7') ||
    osLower.includes('windows vista') ||
    osLower.includes('windows xp') ||
    osLower.includes('windows 2000')
  ) {
    return { family: 'windows_legacy', displayGroup: os };
  }
  if (osLower.includes('windows')) {
    return { family: 'windows_legacy', displayGroup: os };
  }
  return { family: 'other_os', displayGroup: os };
}

function decodeXmlEntities(str: string): string {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseComputerSecurityEventsXml(xmlCombined: string, dcHost: string): AdComputerEventLogItem[] {
  if (!xmlCombined || !xmlCombined.trim()) return [];
  const events: AdComputerEventLogItem[] = [];
  const eventRegex = /<Event\b[^>]*>([\s\S]*?)<\/Event>/gi;
  let m: RegExpExecArray | null;

  while ((m = eventRegex.exec(xmlCombined)) !== null) {
    const block = m[1];
    const idMatch = block.match(/<EventID(?:\s+[^>]*)?>(\d+)<\/EventID>/i);
    const eventId = idMatch ? Number(idMatch[1]) : 0;
    if (![4741, 4742, 4743, 5141].includes(eventId)) continue;

    const timeMatch = block.match(/<TimeCreated\s+SystemTime=["']([^"']+)["']/i);
    const timestamp = timeMatch ? timeMatch[1] : new Date().toISOString();

    const dataMap: Record<string, string> = {};
    const dataRegex = /<Data\s+Name=["']([^"']+)["'](?:\s*\/>|>([\s\S]*?)<\/Data>)/gi;
    let dm: RegExpExecArray | null;
    while ((dm = dataRegex.exec(block)) !== null) {
      dataMap[dm[1]] = decodeXmlEntities((dm[2] || '').trim());
    }

    if (eventId === 5141) {
      const objClass = String(dataMap.ObjectClass || '').toLowerCase();
      if (objClass !== 'computer') continue;
    }

    const actorUser = dataMap.SubjectUserName || '';
    const actorDomain = dataMap.SubjectDomainName || '';
    const actor = actorDomain && actorUser ? `${actorDomain}\\${actorUser}` : actorUser || '—';

    const targetSam = dataMap.TargetUserName || dataMap.SamAccountName || '';
    const targetDn = dataMap.ObjectDN || '';
    const targetComputer =
      (targetSam ? targetSam.replace(/\$$/, '') : '') ||
      extractCnFromDn(targetDn) ||
      targetDn ||
      '—';

    const action: AdComputerEventLogItem['action'] =
      eventId === 4741 ? 'created' : eventId === 4743 || eventId === 5141 ? 'deleted' : 'modified';

    const detail =
      eventId === 4742
        ? dedupeStrings([
            dataMap.DnsHostName ? `DNS: ${dataMap.DnsHostName}` : '',
            dataMap.UserAccountControl ? `UAC: ${dataMap.UserAccountControl}` : '',
            dataMap.ServicePrincipalNames ? 'SPN updated' : '',
          ]).join(' • ') || 'Computer account attributes changed'
        : eventId === 4741
        ? 'Computer account created in AD'
        : 'Computer account deleted from AD';

    events.push({
      eventId,
      action,
      timestamp,
      dcHost,
      actor,
      targetComputer,
      targetSam,
      targetDn,
      detail,
    });
  }

  return events;
}

interface ParsedComputerUserLogon {
  computerKey: string;
  samAccountName: string;
  timestamp: string;
  eventId: number;
  dcHost: string;
}

function isIgnoredSystemOrMachineAccount(rawUser: string): boolean {
  const u = String(rawUser || '').trim();
  if (!u || u === '-' || u.endsWith('$')) return true;
  return /^(anonymous logon|system|local service|network service|dwm-\d+|umfd-\d+|krbtgt)$/i.test(u);
}

function parseComputerUserLogonEventsXml(xmlCombined: string, dcHost: string): ParsedComputerUserLogon[] {
  if (!xmlCombined || !xmlCombined.trim()) return [];
  const results: ParsedComputerUserLogon[] = [];
  const eventRegex = /<Event\b[^>]*>([\s\S]*?)<\/Event>/gi;
  let m: RegExpExecArray | null;

  while ((m = eventRegex.exec(xmlCombined)) !== null) {
    const block = m[1];
    const idMatch = block.match(/<EventID(?:\s+[^>]*)?>(\d+)<\/EventID>/i);
    const eventId = idMatch ? Number(idMatch[1]) : 0;
    if (eventId !== 4776 && eventId !== 4624) continue;

    const timeMatch = block.match(/<TimeCreated\s+SystemTime=["']([^"']+)["']/i);
    const timestamp = timeMatch ? timeMatch[1] : new Date().toISOString();

    const dataMap: Record<string, string> = {};
    const dataRegex = /<Data\s+Name=["']([^"']+)["'](?:\s*\/>|>([\s\S]*?)<\/Data>)/gi;
    let dm: RegExpExecArray | null;
    while ((dm = dataRegex.exec(block)) !== null) {
      dataMap[dm[1]] = decodeXmlEntities((dm[2] || '').trim());
    }

    if (eventId === 4776) {
      const status = String(dataMap.Status || '').trim().toLowerCase();
      if (status && status !== '0x0' && status !== '0') continue;
    } else if (eventId === 4624) {
      const logonType = String(dataMap.LogonType || '').trim();
      if (!['2', '3', '10', '11'].includes(logonType)) continue;
    }

    const rawUser = String(dataMap.TargetUserName || '').trim();
    const samAccountName = rawUser.includes('\\') ? rawUser.split('\\').pop()!.trim() : rawUser;
    if (isIgnoredSystemOrMachineAccount(samAccountName)) continue;

    const rawWs =
      eventId === 4776 ? String(dataMap.Workstation || '') : String(dataMap.WorkstationName || '');
    const cleanWs = rawWs.trim().replace(/^\\\\+/, '').split('.')[0].trim();
    if (!cleanWs || cleanWs === '-' || cleanWs.startsWith('::') || /^\d{1,3}(\.\d{1,3}){3}$/.test(cleanWs)) {
      continue;
    }

    results.push({
      computerKey: cleanWs.toLowerCase(),
      samAccountName,
      timestamp,
      eventId,
      dcHost,
    });
  }

  return results;
}

function escapeRegexLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function queryComputerSecurityEvents(params: {
  orderedDcs: string[];
  winrmProtocol: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  adminUsername: string;
  adminPassword: string;
  recentDays: number;
}): Promise<{
  eventLogTransport: 'winrm' | 'smb_rpc' | 'unavailable';
  dcsQueried: string[];
  events: AdComputerEventLogItem[];
  userLogonsByComputer: Map<string, ParsedComputerUserLogon[]>;
  noteEn: string;
  noteFa: string;
}> {
  if (!params.adminUsername || !params.adminPassword || params.orderedDcs.length === 0) {
    return {
      eventLogTransport: 'unavailable',
      dcsQueried: [],
      events: [],
      userLogonsByComputer: new Map(),
      noteEn: 'DC Security Event Log (4741/4742/4743/4776) skipped without admin bind credentials.',
      noteFa: 'استعلام رویدادهای Security کامپیوترها (4741/4742/4743/4776) بدون اطلاعات ادمین انجام نشد.',
    };
  }

  const lookbackMs = Math.max(1, Math.min(180, params.recentDays)) * 24 * 3600000;
  const logonLookbackMs = Math.max(1, Math.min(14, params.recentDays)) * 24 * 3600000;
  const xpathComp = `*[System[(EventID=4741 or EventID=4742 or EventID=4743 or EventID=5141) and TimeCreated[timediff(@SystemTime) <= ${lookbackMs}]]]`;
  const xpathLogon = `*[System[(EventID=4776 or EventID=4624) and TimeCreated[timediff(@SystemTime) <= ${logonLookbackMs}]]]`;
  const xpathB64 = Buffer.from(xpathComp, 'utf8').toString('base64');
  const xpathLogonB64 = Buffer.from(xpathLogon, 'utf8').toString('base64');

  const psScript = `
$ErrorActionPreference = 'Stop'
$xpath = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${xpathB64}'))
$xpathLogon = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${xpathLogonB64}'))
$xmlList = New-Object System.Collections.ArrayList
$logonXmlList = New-Object System.Collections.ArrayList
try {
  $evts = @(Get-WinEvent -LogName Security -FilterXPath $xpath -MaxEvents 250 -ErrorAction SilentlyContinue)
  foreach ($e in $evts) { [void]$xmlList.Add($e.ToXml()) }
  try {
    $levts = @(Get-WinEvent -LogName Security -FilterXPath $xpathLogon -MaxEvents 250 -ErrorAction SilentlyContinue)
    foreach ($le in $levts) { [void]$logonXmlList.Add($le.ToXml()) }
  } catch {}
  ConvertTo-Json -InputObject ([PSCustomObject]@{ ok = $true; eventsXml = ($xmlList.ToArray() -join "\n"); logonEventsXml = ($logonXmlList.ToArray() -join "\n") }) -Depth 3 -Compress
} catch {
  ConvertTo-Json -InputObject ([PSCustomObject]@{ ok = $false; error = [string]$_.Exception.Message }) -Depth 2 -Compress
}
`;

  const EVENT_BUDGET_MS = 10000;

  const runQuery = async () => {
    const allEvents: AdComputerEventLogItem[] = [];
    const allLogonEvents: ParsedComputerUserLogon[] = [];
    const dcsQueried: string[] = [];
    const errors: string[] = [];
    let usedTransport: 'winrm' | 'smb_rpc' | null = null;
    const deadlineAt = Date.now() + EVENT_BUDGET_MS - 400;

    for (const host of params.orderedDcs.slice(0, 2)) {
      if (Date.now() >= deadlineAt) break;

      const [hasHttps, hasHttp, hasSmb] = await Promise.all([
        params.winrmProtocol === 'auto' || params.winrmProtocol === 'winrm_https'
          ? tcpPortOpen(host, 5986, 800)
          : Promise.resolve(false),
        params.winrmProtocol === 'auto' || params.winrmProtocol === 'winrm_http'
          ? tcpPortOpen(host, 5985, 800)
          : Promise.resolve(false),
        params.winrmProtocol === 'auto' || params.winrmProtocol === 'smb_rpc'
          ? tcpPortOpen(host, 445, 800)
          : Promise.resolve(false),
      ]);

      if (!hasHttps && !hasHttp && !hasSmb) {
        errors.push(`${host}: WinRM/SMB ports unreachable`);
        continue;
      }

      let ok = false;
      let xmlCombined = '';
      let logonXmlCombined = '';

      const winrmAttempts: Array<'winrm_https' | 'winrm_http'> = [];
      if (params.winrmProtocol === 'winrm_https' && hasHttps) winrmAttempts.push('winrm_https');
      else if (params.winrmProtocol === 'winrm_http' && hasHttp) winrmAttempts.push('winrm_http');
      else if (params.winrmProtocol === 'auto') {
        if (hasHttps) winrmAttempts.push('winrm_https');
        if (hasHttp) winrmAttempts.push('winrm_http');
      }

      for (const proto of winrmAttempts) {
        if (ok || Date.now() >= deadlineAt) break;
        const remaining = Math.max(2500, Math.min(7000, deadlineAt - Date.now()));
        try {
          const execRes = await executeHelpdeskPowerShell(
            {
              targetIp: host,
              protocol: proto,
              username: params.adminUsername,
              password: params.adminPassword,
              timeoutMs: remaining,
            },
            psScript
          );
          const trimmed = execRes.stdout.trim();
          const sIdx = trimmed.indexOf('{');
          const eIdx = trimmed.lastIndexOf('}');
          if (sIdx !== -1 && eIdx >= sIdx) {
            const parsed = JSON.parse(trimmed.slice(sIdx, eIdx + 1));
            if (parsed.ok) {
              ok = true;
              xmlCombined = String(parsed.eventsXml || '');
              logonXmlCombined = String(parsed.logonEventsXml || '');
              if (!usedTransport) usedTransport = 'winrm';
            } else {
              errors.push(`${host} (${proto}): ${String(parsed.error || 'Error')}`);
            }
          }
        } catch (wErr: any) {
          errors.push(`${host} (${proto}): ${String(wErr?.message || wErr)}`);
        }
      }

      if (!ok && hasSmb && (params.winrmProtocol === 'auto' || params.winrmProtocol === 'smb_rpc') && Date.now() < deadlineAt) {
        const remaining = Math.max(2500, Math.min(8000, deadlineAt - Date.now()));
        try {
          const smbRes = await runDomainAdminSmbRpcNativeCmd({
            host,
            username: params.adminUsername,
            password: params.adminPassword,
            timeoutMs: remaining,
            buildCmdArgs: ({ startedPath, outPath, errPath, donePath }) =>
              `%COMSPEC% /Q /C (echo 1>"${startedPath}" & "%SystemRoot%\\System32\\wevtutil.exe" qe Security "/q:${xpathComp}" /rd:true /c:200 /f:xml >"${outPath}" 2>"${errPath}" & echo 0>"${donePath}") < NUL`,
          });
          if (smbRes.stdout.trim() || !smbRes.stderr.trim()) {
            ok = true;
            xmlCombined = smbRes.stdout;
            if (!usedTransport) usedTransport = 'smb_rpc';

            if (Date.now() + 2800 < deadlineAt) {
              try {
                const smbLogonRes = await runDomainAdminSmbRpcNativeCmd({
                  host,
                  username: params.adminUsername,
                  password: params.adminPassword,
                  timeoutMs: Math.max(2000, deadlineAt - Date.now()),
                  buildCmdArgs: ({ startedPath, outPath, errPath, donePath }) =>
                    `%COMSPEC% /Q /C (echo 1>"${startedPath}" & "%SystemRoot%\\System32\\wevtutil.exe" qe Security "/q:${xpathLogon}" /rd:true /c:200 /f:xml >"${outPath}" 2>"${errPath}" & echo 0>"${donePath}") < NUL`,
                });
                logonXmlCombined = smbLogonRes.stdout || '';
              } catch {}
            }
          } else {
            errors.push(`${host} (SMB/RPC): ${smbRes.stderr.replace(/\u0000/g, '').trim().slice(0, 180)}`);
          }
        } catch (sErr: any) {
          errors.push(`${host} (SMB/RPC): ${String(sErr?.message || sErr)}`);
        }
      }

      if (ok) {
        dcsQueried.push(host);
        allEvents.push(...parseComputerSecurityEventsXml(xmlCombined, host));
        allLogonEvents.push(...parseComputerUserLogonEventsXml(logonXmlCombined, host));
        break;
      }
    }

    const seen = new Set<string>();
    const deduped = allEvents
      .filter((ev) => {
        const k = `${ev.eventId}|${ev.timestamp}|${ev.targetComputer.toLowerCase()}|${ev.actor.toLowerCase()}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const userLogonsByComputer = new Map<string, ParsedComputerUserLogon[]>();
    const sortedLogons = [...allLogonEvents].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    const seenUserPerComp = new Set<string>();
    for (const lg of sortedLogons) {
      const k = `${lg.computerKey}|${lg.samAccountName.toLowerCase()}`;
      if (seenUserPerComp.has(k)) continue;
      seenUserPerComp.add(k);
      const list = userLogonsByComputer.get(lg.computerKey) || [];
      list.push(lg);
      userLogonsByComputer.set(lg.computerKey, list);
    }

    if (dcsQueried.length === 0) {
      return {
        eventLogTransport: 'unavailable' as const,
        dcsQueried: [],
        events: [],
        userLogonsByComputer,
        noteEn: `DC Security Event Log (4741/4742/4743/4776) unavailable via WinRM/SMB (${errors.slice(0, 2).join(' | ') || 'no access'}). Showing live LDAP computer inventory, user links (managedBy / userWorkstations), OS versions, lastLogon, and Recycle Bin deletions.`,
        noteFa: `لاگ رویدادهای Security کامپیوترها از WinRM/SMB در دسترس نبود (${errors.slice(0, 2).join(' | ') || 'عدم دسترسی'}). گزارش کامل LDAP شامل فهرست سیستم‌ها، کاربران مرتبط از LDAP (managedBy / LogonTo)، نسخه ویندوز و حذف‌شده‌ها ارائه شد.`,
      };
    }

    return {
      eventLogTransport: (usedTransport || 'winrm') as 'winrm' | 'smb_rpc',
      dcsQueried,
      events: deduped,
      userLogonsByComputer,
      noteEn: `Queried DC Security Event Logs (4741/4742/4743 & user logons 4776/4624) on ${dcsQueried.join(', ')} via ${usedTransport === 'smb_rpc' ? 'SMB/RPC' : 'WinRM'} (${params.recentDays}d window).`,
      noteFa: `رویدادهای ایجاد/تغییر/حذف کامپیوتر (4741/4742/4743) و تشخیص آخرین کاربر سیستم (4776/4624) از DCهای ${dcsQueried.join('، ')} با ${usedTransport === 'smb_rpc' ? 'SMB/RPC' : 'WinRM'} دریافت شد.`,
    };
  };

  let budgetTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    const budgetFallback = new Promise<Awaited<ReturnType<typeof runQuery>>>((resolve) => {
      budgetTimer = setTimeout(() => {
        resolve({
          eventLogTransport: 'unavailable',
          dcsQueried: [],
          events: [],
          userLogonsByComputer: new Map(),
          noteEn: 'DC Security Event Log query timed out within 10s budget; showing live LDAP computer & user inventory.',
          noteFa: 'استعلام رویدادهای Security دامین کنترلر بیش از ۱۰ ثانیه طول کشید و متوقف شد؛ گزارش کامل LDAP و تطبیق کاربران از دایرکتوری نمایش داده می‌شود.',
        });
      }, EVENT_BUDGET_MS);
    });
    return await Promise.race([runQuery(), budgetFallback]);
  } finally {
    if (budgetTimer) clearTimeout(budgetTimer);
  }
}

export async function collectAdComputerReport(
  rawInput: AdComputersConnectionInput
): Promise<AdComputerReportResult> {
  const explicitDc = validateSafeHostOrIp(rawInput.domainController, 'Domain Controller');
  const inactiveDaysThreshold = Math.min(730, Math.max(7, Number(rawInput.inactiveDays) || 90));
  const recentDaysThreshold = Math.min(365, Math.max(1, Number(rawInput.recentDays) || 30));
  const winrmProtocol = rawInput.winrmProtocol || 'auto';
  const includeSecurityEvents = rawInput.includeSecurityEvents !== false;

  const ctx = await openAdAuditSession({
    domainController: explicitDc,
    ldapProtocol: rawInput.ldapProtocol || 'auto',
    adminUsername: rawInput.adminUsername,
    adminPassword: rawInput.adminPassword,
  });

  const { session, authSource, dcCandidates, pdcHost, effectiveAdminUser, effectiveAdminPass, adConfig } = ctx;

  try {
    const baseDn = session.defaultNamingContext || adConfig?.baseDn || '';
    if (!baseDn) {
      throw new Error('Could not resolve Active Directory defaultNamingContext.');
    }

    const nowMs = Date.now();

    // 1. Fetch all AD computer accounts via paged LDAP
    const computerRows = await ldapSearchPagedEntries(session.client, baseDn, {
      scope: 'sub',
      filter: '(objectClass=computer)',
      attributes: [
        'distinguishedName',
        'cn',
        'name',
        'sAMAccountName',
        'dNSHostName',
        'operatingSystem',
        'operatingSystemVersion',
        'operatingSystemServicePack',
        'userAccountControl',
        'primaryGroupID',
        'whenCreated',
        'whenChanged',
        'lastLogonTimestamp',
        'lastLogon',
        'pwdLastSet',
        'description',
        'location',
        'managedBy',
        'servicePrincipalName',
      ],
    });

    // 2. Query AD Deleted Objects / Recycle Bin for deleted computers (paged & time-filtered)
    let deletedObjectsSupported = false;
    let deletedObjectsNoteEn = 'AD Recycle Bin / Deleted Objects container checked.';
    let deletedObjectsNoteFa = 'مخزن اشیاء حذف‌شده (AD Deleted Objects) بررسی شد.';
    const deletedFromLdap: AdComputerDeletedItem[] = [];

    try {
      const ControlsCtor: any = (ldap as any).Control;
      const showDeletedCtrl =
        typeof ControlsCtor === 'function'
          ? new ControlsCtor({ type: '1.2.840.113556.1.4.417', criticality: false })
          : undefined;
      const delBase = `CN=Deleted Objects,${baseDn}`;
      const deletedLookbackDays = Math.max(recentDaysThreshold, 90);
      const cutoffGenTime = toAdGeneralizedTime(nowMs - deletedLookbackDays * 86400000);
      const delRows = await ldapSearchPagedEntries(
        session.client,
        delBase,
        {
          scope: 'one',
          filter: `(&(isDeleted=TRUE)(|(objectClass=computer)(sAMAccountName=*$))(whenChanged>=${cutoffGenTime}))`,
          attributes: [
            'distinguishedName',
            'cn',
            'name',
            'sAMAccountName',
            'operatingSystem',
            'objectClass',
            'lastKnownParent',
            'msDS-LastKnownRDN',
            'whenCreated',
            'whenChanged',
          ],
        },
        showDeletedCtrl ? [showDeletedCtrl] : undefined,
        15000
      );
      deletedObjectsSupported = true;
      for (const row of delRows) {
        const classes = getAllAttrs(row.attrs, 'objectClass').map((c) => c.toLowerCase());
        const sam = getFirstAttr(row.attrs, 'sAMAccountName');
        const isComp = classes.includes('computer') || sam.endsWith('$');
        if (!isComp) continue;

        const rdn = getFirstAttr(row.attrs, 'msDS-LastKnownRDN') || getFirstAttr(row.attrs, 'cn') || sam.replace(/\$$/, '');
        const cleanName = rdn.split('\nDEL:')[0].trim() || sam.replace(/\$$/, '') || row.dn;
        const whenCreated = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenCreated'));
        const whenChanged = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenChanged'));

        deletedFromLdap.push({
          name: cleanName,
          samAccountName: sam || `${cleanName}$`,
          dn: row.dn,
          lastKnownParent: getFirstAttr(row.attrs, 'lastKnownParent'),
          lastKnownRdn: rdn,
          operatingSystem: getFirstAttr(row.attrs, 'operatingSystem'),
          whenCreated,
          whenChanged,
          deletedAt: whenChanged,
          deletedBy: '',
          source: 'ad_recycle_bin',
        });
      }
    } catch (delErr: any) {
      deletedObjectsSupported = false;
      const errMsg = String(delErr?.message || delErr || 'Access denied or disabled');
      deletedObjectsNoteEn = `AD Deleted Objects query unavailable (${errMsg}). Deleted computers will still be captured from Security Event 4743/5141 if WinRM/SMB is reachable.`;
      deletedObjectsNoteFa = `استعلام CN=Deleted Objects در LDAP در دسترس نبود (${errMsg}). در صورت دسترسی WinRM/SMB، کامپیوترهای حذف‌شده از Event ID 4743/5141 استخراج می‌شوند.`;
    }

    // 2b. Fast AD LDAP User lookup for managedBy / userWorkstations / logon correlation (8s cap)
    const userByDnLower = new Map<string, { sam: string; displayName: string; department: string }>();
    const userBySamLower = new Map<string, { sam: string; displayName: string; department: string }>();
    const usersByWorkstationLower = new Map<string, Array<{ sam: string; displayName: string }>>();
    const userDescriptionCandidates: Array<{ sam: string; displayName: string; samRegex?: RegExp; displayRegex?: RegExp }> = [];

    try {
      const userRows = await ldapSearchPagedEntries(
        session.client,
        baseDn,
        {
          scope: 'sub',
          filter: '(&(objectCategory=person)(objectClass=user))',
          attributes: ['distinguishedName', 'sAMAccountName', 'displayName', 'cn', 'userWorkstations', 'department'],
        },
        undefined,
        8000
      );
      for (const uRow of userRows) {
        const sam = getFirstAttr(uRow.attrs, 'sAMAccountName');
        if (!sam || isIgnoredSystemOrMachineAccount(sam)) continue;
        const dn = uRow.dn || getFirstAttr(uRow.attrs, 'distinguishedName');
        const displayName = getFirstAttr(uRow.attrs, 'displayName') || getFirstAttr(uRow.attrs, 'cn') || sam;
        const department = getFirstAttr(uRow.attrs, 'department');
        const info = { sam, displayName, department };
        if (dn) userByDnLower.set(dn.toLowerCase(), info);
        userBySamLower.set(sam.toLowerCase(), info);

        const wsRaw = getFirstAttr(uRow.attrs, 'userWorkstations');
        if (wsRaw) {
          const tokens = wsRaw
            .split(/[,;]+/)
            .map((s) => s.trim().replace(/^\\\\+/, '').split('.')[0].toLowerCase())
            .filter(Boolean);
          for (const tk of tokens) {
            const list = usersByWorkstationLower.get(tk) || [];
            if (!list.some((x) => x.sam.toLowerCase() === sam.toLowerCase())) {
              list.push({ sam, displayName });
            }
            usersByWorkstationLower.set(tk, list);
          }
        }

        const samRegex = sam.length >= 3 ? new RegExp(`(^|[^a-z0-9._-])${escapeRegexLiteral(sam)}([^a-z0-9._-]|$)`, 'i') : undefined;
        const displayRegex =
          displayName.length >= 5 && displayName.toLowerCase() !== sam.toLowerCase()
            ? new RegExp(`(^|[^a-z0-9])${escapeRegexLiteral(displayName)}([^a-z0-9]|$)`, 'i')
            : undefined;
        if (samRegex || displayRegex) {
          userDescriptionCandidates.push({ sam, displayName, samRegex, displayRegex });
        }
      }
    } catch {
      // Non-fatal: computer inventory still succeeds without LDAP user cross-reference
    }

    // Build computer inventory
    const allComputers: AdComputerItem[] = [];
    const managedByDnMap = new Map<string, string>();
    const osGroupMap = new Map<string, AdComputerOsBreakdownItem>();

    for (const row of computerRows) {
      const dn = row.dn || getFirstAttr(row.attrs, 'distinguishedName');
      const name = getFirstAttr(row.attrs, 'cn') || getFirstAttr(row.attrs, 'name') || extractCnFromDn(dn);
      const samAccountName = getFirstAttr(row.attrs, 'sAMAccountName') || `${name}$`;
      const dnsHostName = getFirstAttr(row.attrs, 'dNSHostName');
      const ouPath = extractOuBreadcrumb(dn) || dn;

      const operatingSystem = getFirstAttr(row.attrs, 'operatingSystem');
      const operatingSystemVersion = getFirstAttr(row.attrs, 'operatingSystemVersion');
      const operatingSystemServicePack = getFirstAttr(row.attrs, 'operatingSystemServicePack');
      const { family: osFamily, displayGroup: osDisplayGroup } = classifyComputerOs(
        operatingSystem,
        operatingSystemVersion
      );

      const uacRaw = Number(getFirstAttr(row.attrs, 'userAccountControl') || 0) || 0;
      const primaryGroupId = Number(getFirstAttr(row.attrs, 'primaryGroupID') || 0) || 0;
      const accountEnabled = (uacRaw & 0x0002) === 0;
      const isDc = (uacRaw & 0x2000) !== 0 || primaryGroupId === 516 || /ou=domain controllers/i.test(dn);
      const role: AdComputerRole = isDc
        ? 'domain_controller'
        : osFamily === 'windows_server'
        ? 'server'
        : 'workstation';

      const whenCreated = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenCreated'));
      const whenChanged = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenChanged'));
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

      const pwdLastSet = filetimeToIso(getFirstAttr(row.attrs, 'pwdLastSet')).iso;
      const createdDaysAgo = calcDaysAgo(whenCreated, nowMs);
      const changedDaysAgo = calcDaysAgo(whenChanged, nowMs);
      const lastLogonDaysAgo = calcDaysAgo(lastLogon, nowMs);
      const neverLoggedOn = !lastLogon;
      const inactiveDays = neverLoggedOn ? createdDaysAgo : lastLogonDaysAgo;

      const isInactive =
        !accountEnabled ||
        (inactiveDays !== null && inactiveDays >= inactiveDaysThreshold);

      const isRecentlyCreated = createdDaysAgo !== null && createdDaysAgo <= recentDaysThreshold;
      const isRecentlyModified = changedDaysAgo !== null && changedDaysAgo <= recentDaysThreshold;

      const createdMs = whenCreated ? new Date(whenCreated).getTime() : 0;
      const changedMs = whenChanged ? new Date(whenChanged).getTime() : 0;
      const modifiedAfterCreation = Boolean(createdMs && changedMs && changedMs - createdMs >= 60_000);

      const managedByDn = getFirstAttr(row.attrs, 'managedBy');
      if (managedByDn) managedByDnMap.set(dn, managedByDn);

      const item: AdComputerItem = {
        dn,
        name,
        samAccountName,
        dnsHostName,
        ouPath,
        operatingSystem: operatingSystem || '—',
        operatingSystemVersion: operatingSystemVersion || '',
        operatingSystemServicePack: operatingSystemServicePack || '',
        osFamily,
        osDisplayGroup,
        role,
        accountEnabled,
        uacRaw,
        whenCreated,
        whenChanged,
        lastLogon,
        pwdLastSet,
        createdDaysAgo,
        changedDaysAgo,
        inactiveDays,
        neverLoggedOn,
        isInactive,
        isRecentlyCreated,
        isRecentlyModified,
        modifiedAfterCreation,
        description: getFirstAttr(row.attrs, 'description'),
        location: getFirstAttr(row.attrs, 'location'),
        managedByCn: managedByDn ? extractCnFromDn(managedByDn) : '',
        spnCount: getAllAttrs(row.attrs, 'servicePrincipalName').length,
        primaryUser: '',
        primaryUserSam: '',
        primaryUserDisplayName: '',
        primaryUserSource: 'none',
        lastLogonUserTimestamp: null,
        associatedUsers: [],
      };
      allComputers.push(item);

      const osKey = `${osFamily}::${osDisplayGroup}`;
      const existingGroup = osGroupMap.get(osKey) || {
        family: osFamily,
        label: osDisplayGroup,
        count: 0,
        enabledCount: 0,
        workstationCount: 0,
      };
      existingGroup.count += 1;
      if (accountEnabled) existingGroup.enabledCount += 1;
      if (role === 'workstation') existingGroup.workstationCount += 1;
      osGroupMap.set(osKey, existingGroup);
    }

    // 3. Optional DC Security Event Log (4741/4742/4743 + 4776/4624 user logon correlation)
    let eventLogResult: Awaited<ReturnType<typeof queryComputerSecurityEvents>> = {
      eventLogTransport: 'unavailable',
      dcsQueried: [],
      events: [],
      userLogonsByComputer: new Map(),
      noteEn: 'Security event log query skipped by option.',
      noteFa: 'خواندن رویدادهای Security بنا به انتخاب کاربر رد شد.',
    };

    if (includeSecurityEvents) {
      const orderedDcs = dedupeStrings([pdcHost, session.host, ...dcCandidates]);
      try {
        eventLogResult = await queryComputerSecurityEvents({
          orderedDcs,
          winrmProtocol,
          adminUsername: effectiveAdminUser,
          adminPassword: effectiveAdminPass,
          recentDays: recentDaysThreshold,
        });
      } catch (evtErr: any) {
        eventLogResult = {
          eventLogTransport: 'unavailable',
          dcsQueried: [],
          events: [],
          userLogonsByComputer: new Map(),
          noteEn: `DC Security Event Log unavailable (${String(evtErr?.message || evtErr)}). Showing live LDAP inventory.`,
          noteFa: `لاگ رویدادهای Security دامین کنترلر در دسترس نبود (${String(evtErr?.message || evtErr)}). گزارش کامل LDAP نمایش داده می‌شود.`,
        };
      }
    }

    // 4. Attribute AD users to each computer (Event 4776/4624 -> managedBy -> userWorkstations -> description)
    for (const item of allComputers) {
      const compKeys = dedupeStrings([
        item.name.toLowerCase(),
        item.samAccountName.toLowerCase().replace(/\$$/, ''),
        item.dnsHostName ? item.dnsHostName.split('.')[0].toLowerCase() : '',
      ]).filter(Boolean);

      const associations: AdComputerUserAssociation[] = [];
      const seenAssoc = new Set<string>();
      const pushAssoc = (assoc: AdComputerUserAssociation) => {
        const key = `${assoc.samAccountName.toLowerCase()}|${assoc.source}`;
        if (seenAssoc.has(key)) return;
        seenAssoc.add(key);
        associations.push(assoc);
      };

      // Priority 1: Recent DC logon events (4776 / 4624)
      for (const ck of compKeys) {
        const evLogons = eventLogResult.userLogonsByComputer.get(ck) || [];
        for (const lg of evLogons.slice(0, 5)) {
          const ldapUser = userBySamLower.get(lg.samAccountName.toLowerCase());
          pushAssoc({
            samAccountName: ldapUser?.sam || lg.samAccountName,
            displayName: ldapUser?.displayName || lg.samAccountName,
            source: 'last_logon_event',
            detail: `Event ${lg.eventId} on ${lg.dcHost}`,
            timestamp: lg.timestamp,
          });
        }
      }

      // Priority 2: managedBy DN
      const managedByDn = managedByDnMap.get(item.dn) || '';
      if (managedByDn) {
        const mbUser = userByDnLower.get(managedByDn.toLowerCase());
        if (mbUser) {
          pushAssoc({
            samAccountName: mbUser.sam,
            displayName: mbUser.displayName,
            source: 'managed_by',
            detail: mbUser.department ? `AD managedBy (${mbUser.department})` : 'AD managedBy attribute',
          });
        } else if (item.managedByCn) {
          pushAssoc({
            samAccountName: item.managedByCn,
            displayName: item.managedByCn,
            source: 'managed_by',
            detail: 'AD managedBy CN',
          });
        }
      }

      // Priority 3: userWorkstations ("Log On To" assignment)
      for (const ck of compKeys) {
        const allowedUsers = usersByWorkstationLower.get(ck) || [];
        for (const u of allowedUsers.slice(0, 5)) {
          pushAssoc({
            samAccountName: u.sam,
            displayName: u.displayName,
            source: 'logon_to_restriction',
            detail: 'AD userWorkstations (Log On To)',
          });
        }
      }

      // Priority 4 (fallback only if nothing else matched): description match
      if (associations.length === 0 && item.description.trim().length >= 3 && userDescriptionCandidates.length <= 2000) {
        for (const cand of userDescriptionCandidates) {
          if (
            (cand.samRegex && cand.samRegex.test(item.description)) ||
            (cand.displayRegex && cand.displayRegex.test(item.description))
          ) {
            pushAssoc({
              samAccountName: cand.sam,
              displayName: cand.displayName,
              source: 'description_match',
              detail: 'Matched in Computer Description',
            });
            if (associations.length >= 2) break;
          }
        }
      }

      item.associatedUsers = associations;
      if (associations.length > 0) {
        const top = associations[0];
        item.primaryUserSam = top.samAccountName;
        item.primaryUserDisplayName = top.displayName;
        item.primaryUserSource = top.source;
        item.lastLogonUserTimestamp = top.timestamp || null;
        item.primaryUser =
          top.displayName && top.displayName.toLowerCase() !== top.samAccountName.toLowerCase()
            ? `${top.displayName} (${top.samAccountName})`
            : top.samAccountName;
      }
    }

    allComputers.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    const inactiveComputers = allComputers
      .filter((c) => c.isInactive)
      .sort((a, b) => (b.inactiveDays ?? -1) - (a.inactiveDays ?? -1));

    const recentlyCreatedComputers = allComputers
      .filter((c) => c.isRecentlyCreated)
      .sort((a, b) => new Date(b.whenCreated || 0).getTime() - new Date(a.whenCreated || 0).getTime());

    const recentlyModifiedComputers = allComputers
      .filter((c) => c.isRecentlyModified)
      .sort((a, b) => new Date(b.whenChanged || 0).getTime() - new Date(a.whenChanged || 0).getTime());

    const workstationComputers = allComputers.filter((c) => c.role === 'workstation');

    // Merge Event 4743 / 5141 deletions with AD Deleted Objects
    const deletedMap = new Map<string, AdComputerDeletedItem>();
    for (const d of deletedFromLdap) {
      const key = (d.samAccountName || d.name).toLowerCase().replace(/\$$/, '');
      deletedMap.set(key, d);
    }
    for (const ev of eventLogResult.events) {
      if (ev.action !== 'deleted') continue;
      const key = (ev.targetSam || ev.targetComputer).toLowerCase().replace(/\$$/, '');
      const existing = deletedMap.get(key);
      if (existing) {
        existing.deletedBy = existing.deletedBy || ev.actor;
        existing.deletedAt = existing.deletedAt || ev.timestamp;
        existing.source = 'both';
      } else {
        deletedMap.set(key, {
          name: ev.targetComputer,
          samAccountName: ev.targetSam || `${ev.targetComputer}$`,
          dn: ev.targetDn,
          lastKnownParent: '',
          lastKnownRdn: ev.targetComputer,
          operatingSystem: '',
          whenCreated: null,
          whenChanged: ev.timestamp,
          deletedAt: ev.timestamp,
          deletedBy: ev.actor,
          source: 'security_event_4743',
        });
      }
    }

    const recentlyDeletedComputers = Array.from(deletedMap.values())
      .filter((d) => {
        const days = calcDaysAgo(d.deletedAt || d.whenChanged, nowMs);
        return days === null || days <= Math.max(recentDaysThreshold, 90);
      })
      .sort(
        (a, b) =>
          new Date(b.deletedAt || b.whenChanged || 0).getTime() -
          new Date(a.deletedAt || a.whenChanged || 0).getTime()
      );

    const osBreakdown = Array.from(osGroupMap.values()).sort((a, b) => b.count - a.count);

    return {
      collectedAt: new Date().toISOString(),
      inactiveDaysThreshold,
      recentDaysThreshold,
      authSource,
      connectionInfo: {
        domainName: session.domainName,
        domainController: session.host,
        pdcHost,
        ldapMethod: session.useSsl ? 'ldaps' : 'ldap',
        ldapPort: session.port,
        deletedObjectsSupported,
        deletedObjectsNoteEn,
        deletedObjectsNoteFa,
        eventLogTransport: includeSecurityEvents ? eventLogResult.eventLogTransport : 'skipped',
        eventLogDcsQueried: eventLogResult.dcsQueried,
        eventLogNoteEn: eventLogResult.noteEn,
        eventLogNoteFa: eventLogResult.noteFa,
      },
      summary: {
        totalComputers: allComputers.length,
        enabledComputers: allComputers.filter((c) => c.accountEnabled).length,
        disabledComputers: allComputers.filter((c) => !c.accountEnabled).length,
        workstationCount: workstationComputers.length,
        serverCount: allComputers.filter((c) => c.role === 'server').length,
        domainControllerCount: allComputers.filter((c) => c.role === 'domain_controller').length,
        windows11Count: allComputers.filter((c) => c.osFamily === 'windows_11').length,
        windows10Count: allComputers.filter((c) => c.osFamily === 'windows_10').length,
        windowsServerCount: allComputers.filter((c) => c.osFamily === 'windows_server').length,
        legacyWindowsCount: allComputers.filter((c) => c.osFamily === 'windows_legacy').length,
        otherOsCount: allComputers.filter((c) => c.osFamily === 'other_os' || c.osFamily === 'unknown').length,
        inactiveCount: inactiveComputers.length,
        neverLoggedOnCount: allComputers.filter((c) => c.neverLoggedOn).length,
        recentlyCreatedCount: recentlyCreatedComputers.length,
        recentlyModifiedCount: recentlyModifiedComputers.length,
        recentlyDeletedCount: recentlyDeletedComputers.length,
        auditEventsCount: eventLogResult.events.length,
        computersWithIdentifiedUserCount: allComputers.filter((c) => Boolean(c.primaryUserSam)).length,
      },
      osBreakdown,
      allComputers,
      inactiveComputers,
      recentlyCreatedComputers,
      recentlyModifiedComputers,
      recentlyDeletedComputers,
      workstationComputers,
      computerAuditEvents: eventLogResult.events,
    };
  } finally {
    try {
      session.close();
    } catch {}
  }
}
