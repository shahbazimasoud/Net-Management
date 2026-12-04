import ldap from 'ldapjs';
import { executeHelpdeskPowerShell } from './helpdeskService';
import { runDomainAdminSmbRpcNativeCmd } from './helpdeskSmbRpcTransport';
import {
  adGeneralizedTimeToIso,
  dedupeStrings,
  extractCnFromDn,
  extractOuBreadcrumb,
  getAllAttrs,
  getFirstAttr,
  ldapSearchEntries,
  validateSafeHostOrIp,
} from './helpdeskUserService';
import { ldapSearchPagedEntries, openAdAuditSession } from './helpdeskAdAuditService';

export interface AdGpoConnectionInput {
  domainController?: string;
  ldapProtocol?: 'auto' | 'ldaps' | 'ldap';
  winrmProtocol?: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  adminUsername?: string;
  adminPassword?: string;
  lookbackDays?: number;
  includeSecurityEvents?: boolean;
}

export type AdGpoStatusType = 'enabled' | 'user_disabled' | 'computer_disabled' | 'all_disabled';

export interface AdGpoLinkTargetRef {
  containerDn: string;
  containerName: string;
  containerType: 'domain' | 'ou' | 'site';
  ouBreadcrumb: string;
  linkOrder: number;
  linkEnabled: boolean;
  enforced: boolean;
  blockInheritance: boolean;
}

export interface AdGpoItem {
  guid: string;
  displayName: string;
  dn: string;
  whenCreated: string | null;
  whenChanged: string | null;
  createdDaysAgo: number | null;
  changedDaysAgo: number | null;
  isNew: boolean;
  isModified: boolean;
  modifiedAfterCreation: boolean;
  versionNumber: number;
  userVersion: number;
  computerVersion: number;
  flags: number;
  gpoStatus: AdGpoStatusType;
  gpcFileSysPath: string;
  description: string;
  hasComputerSettings: boolean;
  hasUserSettings: boolean;
  linkedOuCount: number;
  linkedTargets: AdGpoLinkTargetRef[];
  owner: string;
  wmiFilter: string;
}

export interface AdGpoDeletedItem {
  guid: string;
  displayName: string;
  dn: string;
  lastKnownParent: string;
  lastKnownRdn: string;
  whenCreated: string | null;
  whenChanged: string | null;
  deletedAt: string | null;
  deletedBy: string;
  source: 'ad_recycle_bin' | 'security_event_5141' | 'both';
}

export interface AdGpoOuLinkItem {
  id: string;
  containerType: 'domain' | 'ou' | 'site';
  containerName: string;
  containerDn: string;
  ouBreadcrumb: string;
  blockInheritance: boolean;
  gpoGuid: string;
  gpoDisplayName: string;
  gpoStatus: AdGpoStatusType | 'missing_or_deleted';
  linkOrder: number;
  linkEnabled: boolean;
  enforced: boolean;
  gpoWhenChanged: string | null;
  isOrphanedLink: boolean;
}

export interface AdGpoEventLogItem {
  eventId: number;
  action: 'created' | 'modified' | 'deleted' | 'moved_or_restored';
  timestamp: string;
  dcHost: string;
  actor: string;
  objectDn: string;
  gpoGuid: string;
  gpoDisplayName: string;
  attributeName: string;
  attributeValue: string;
  operationType: string;
}

export interface AdGpoReportResult {
  collectedAt: string;
  lookbackDays: number;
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
    psGpoEnriched: boolean;
    eventLogTransport: 'winrm' | 'smb_rpc' | 'skipped' | 'unavailable';
    eventLogDcsQueried: string[];
    eventLogNoteEn: string;
    eventLogNoteFa: string;
  };
  summary: {
    totalGpos: number;
    enabledGpos: number;
    disabledGpos: number;
    partialDisabledGpos: number;
    unlinkedGpos: number;
    newGposCount: number;
    modifiedGposCount: number;
    deletedGposCount: number;
    linkedOuCount: number;
    totalLinksCount: number;
    blockInheritanceOuCount: number;
    enforcedLinksCount: number;
    orphanedLinksCount: number;
    auditEventsCount: number;
  };
  allGpos: AdGpoItem[];
  newGpos: AdGpoItem[];
  modifiedGpos: AdGpoItem[];
  deletedGpos: AdGpoDeletedItem[];
  ouLinks: AdGpoOuLinkItem[];
  gpoAuditEvents: AdGpoEventLogItem[];
}

function normalizeGpoGuid(raw: string): string {
  const m = String(raw || '').match(/\{?[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\}?/);
  if (!m) return String(raw || '').trim().toUpperCase();
  const inner = m[0].replace(/^\{|\}$/g, '').toUpperCase();
  return `{${inner}}`;
}

function decodeGpoFlags(flagsRaw: number): AdGpoStatusType {
  const flags = Number.isFinite(flagsRaw) ? flagsRaw : 0;
  if (flags === 3) return 'all_disabled';
  if (flags === 2) return 'computer_disabled';
  if (flags === 1) return 'user_disabled';
  return 'enabled';
}

function calcDaysAgo(iso: string | null, nowMs: number): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((nowMs - ms) / 86400000));
}

function parseGpLinkEntries(gpLinkRaw: string): Array<{ guid: string; flags: number; linkOrder: number }> {
  const text = String(gpLinkRaw || '').trim();
  if (!text) return [];
  const results: Array<{ guid: string; flags: number; linkOrder: number }> = [];
  const regex = /\[LDAP:\/\/([^;\]]+);(\d+)\]/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(text)) !== null) {
    idx += 1;
    const targetDn = match[1] || '';
    const flags = Number(match[2] || 0) || 0;
    const guid = normalizeGpoGuid(targetDn);
    if (guid) {
      results.push({ guid, flags, linkOrder: idx });
    }
  }
  return results;
}

function decodeXmlEntities(str: string): string {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseGpoSecurityEventsXml(
  xmlCombined: string,
  dcHost: string,
  gpoNameByGuid: Map<string, string>
): AdGpoEventLogItem[] {
  if (!xmlCombined || !xmlCombined.trim()) return [];
  const events: AdGpoEventLogItem[] = [];
  const eventRegex = /<Event\b[^>]*>([\s\S]*?)<\/Event>/gi;
  let m: RegExpExecArray | null;

  while ((m = eventRegex.exec(xmlCombined)) !== null) {
    const block = m[1];
    const idMatch = block.match(/<EventID(?:\s+[^>]*)?>(\d+)<\/EventID>/i);
    const eventId = idMatch ? Number(idMatch[1]) : 0;
    if (![5136, 5137, 5138, 5139, 5141].includes(eventId)) continue;

    const timeMatch = block.match(/<TimeCreated\s+SystemTime=["']([^"']+)["']/i);
    const timestamp = timeMatch ? timeMatch[1] : new Date().toISOString();

    const dataMap: Record<string, string> = {};
    const dataRegex = /<Data\s+Name=["']([^"']+)["'](?:\s*\/>|>([\s\S]*?)<\/Data>)/gi;
    let dm: RegExpExecArray | null;
    while ((dm = dataRegex.exec(block)) !== null) {
      dataMap[dm[1]] = decodeXmlEntities((dm[2] || '').trim());
    }

    const objectClass = String(dataMap.ObjectClass || '').toLowerCase();
    const objectDn = String(dataMap.ObjectDN || dataMap.ObjectName || '').trim();
    const attrName = String(dataMap.AttributeLDAPDisplayName || '').trim();
    const attrVal = String(dataMap.AttributeValue || '').trim();
    const opType = String(dataMap.OperationType || '').trim();

    // Filter strictly to GPO objects (groupPolicyContainer) or gPLink / gPOptions modifications on OUs/Domain
    const isGpoObject =
      objectClass === 'grouppolicycontainer' ||
      /cn=policies,cn=system/i.test(objectDn) ||
      attrName.toLowerCase() === 'gplink' ||
      attrName.toLowerCase() === 'gpoptions';
    if (!isGpoObject) continue;

    const guidFromDn = normalizeGpoGuid(objectDn);
    const guidFromVal = attrName.toLowerCase() === 'gplink' ? normalizeGpoGuid(attrVal) : '';
    const gpoGuid = /^\{[0-9A-F-]{36}\}$/.test(guidFromDn)
      ? guidFromDn
      : /^\{[0-9A-F-]{36}\}$/.test(guidFromVal)
      ? guidFromVal
      : '';

    const actorUser = dataMap.SubjectUserName || '';
    const actorDomain = dataMap.SubjectDomainName || '';
    const actor = actorDomain && actorUser ? `${actorDomain}\\${actorUser}` : actorUser || '—';

    const action: AdGpoEventLogItem['action'] =
      eventId === 5137
        ? 'created'
        : eventId === 5141
        ? 'deleted'
        : eventId === 5138 || eventId === 5139
        ? 'moved_or_restored'
        : 'modified';

    events.push({
      eventId,
      action,
      timestamp,
      dcHost,
      actor,
      objectDn,
      gpoGuid,
      gpoDisplayName: (gpoGuid && gpoNameByGuid.get(gpoGuid)) || extractCnFromDn(objectDn) || gpoGuid || objectDn,
      attributeName: attrName,
      attributeValue: attrVal,
      operationType: opType,
    });
  }

  return events;
}

async function queryGpoWinrmMetadataAndEvents(params: {
  orderedDcs: string[];
  winrmProtocol: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  adminUsername: string;
  adminPassword: string;
  lookbackDays: number;
  gpoNameByGuid: Map<string, string>;
}): Promise<{
  psGpoEnriched: boolean;
  psMetadataByGuid: Map<string, { owner: string; wmiFilter: string; description: string }>;
  eventLogTransport: 'winrm' | 'smb_rpc' | 'unavailable';
  dcsQueried: string[];
  events: AdGpoEventLogItem[];
  noteEn: string;
  noteFa: string;
}> {
  const psMetadataByGuid = new Map<string, { owner: string; wmiFilter: string; description: string }>();
  const allEvents: AdGpoEventLogItem[] = [];
  const dcsQueried: string[] = [];
  const errors: string[] = [];
  let psGpoEnriched = false;
  let usedTransport: 'winrm' | 'smb_rpc' | null = null;

  if (!params.adminUsername || !params.adminPassword || params.orderedDcs.length === 0) {
    return {
      psGpoEnriched: false,
      psMetadataByGuid,
      eventLogTransport: 'unavailable',
      dcsQueried: [],
      events: [],
      noteEn: 'WinRM/SMB event correlation skipped because AD bind credentials were unavailable.',
      noteFa: 'خواندن رویدادهای امنیت GPO از WinRM/SMB به دلیل نبود اطلاعات احراز هویت ادمین انجام نشد.',
    };
  }

  const lookbackMs = Math.max(1, Math.min(365, params.lookbackDays)) * 24 * 3600000;
  const xpathGpo = `*[System[(EventID=5136 or EventID=5137 or EventID=5138 or EventID=5139 or EventID=5141) and TimeCreated[timediff(@SystemTime) <= ${lookbackMs}]]]`;
  const xpathB64 = Buffer.from(xpathGpo, 'utf8').toString('base64');

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$xpath = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${xpathB64}'))
$gpoMeta = @()
$psEnriched = $false
try {
  if (Get-Command Get-GPO -ErrorAction SilentlyContinue) {
    $gpos = @(Get-GPO -All -ErrorAction Stop)
    $psEnriched = $true
    foreach ($g in $gpos) {
      $gpoMeta += [PSCustomObject]@{
        id = [string]$g.Id
        owner = [string]$g.Owner
        wmi = if ($g.WmiFilter) { [string]$g.WmiFilter.Name } else { '' }
        desc = [string]$g.Description
      }
    }
  }
} catch {}
$xmlList = New-Object System.Collections.ArrayList
$evtOk = $false
$evtErr = ''
try {
  $evts = @(Get-WinEvent -LogName Security -FilterXPath $xpath -MaxEvents 400 -ErrorAction Stop)
  $evtOk = $true
  foreach ($e in $evts) {
    [void]$xmlList.Add($e.ToXml())
  }
} catch {
  $evtErr = [string]$_.Exception.Message
}
$out = [PSCustomObject]@{
  ok = $true
  psEnriched = $psEnriched
  gpoMeta = $gpoMeta
  evtOk = $evtOk
  evtErr = $evtErr
  eventsXml = ($xmlList.ToArray() -join "\n")
}
ConvertTo-Json -InputObject $out -Depth 4 -Compress
`;

  for (const host of params.orderedDcs.slice(0, 2)) {
    let hostEvtOk = false;
    let xmlCombined = '';

    if (params.winrmProtocol !== 'smb_rpc') {
      try {
        const execRes = await executeHelpdeskPowerShell(
          {
            targetIp: host,
            protocol: params.winrmProtocol,
            username: params.adminUsername,
            password: params.adminPassword,
            timeoutMs: 14000,
          },
          psScript
        );
        const trimmed = execRes.stdout.trim();
        const sIdx = trimmed.indexOf('{');
        const eIdx = trimmed.lastIndexOf('}');
        if (sIdx !== -1 && eIdx >= sIdx) {
          const parsed = JSON.parse(trimmed.slice(sIdx, eIdx + 1));
          if (parsed.psEnriched && Array.isArray(parsed.gpoMeta)) {
            psGpoEnriched = true;
            for (const row of parsed.gpoMeta) {
              const g = normalizeGpoGuid(String(row?.id || ''));
              if (g && !psMetadataByGuid.has(g)) {
                psMetadataByGuid.set(g, {
                  owner: String(row?.owner || '').trim(),
                  wmiFilter: String(row?.wmi || '').trim(),
                  description: String(row?.desc || '').trim(),
                });
              }
            }
          }
          if (parsed.evtOk) {
            hostEvtOk = true;
            xmlCombined = String(parsed.eventsXml || '');
            if (!usedTransport) usedTransport = 'winrm';
          } else if (parsed.evtErr) {
            errors.push(`${host} (WinRM Event): ${String(parsed.evtErr)}`);
          }
        }
      } catch (wErr: any) {
        errors.push(`${host} (WinRM): ${String(wErr?.message || wErr)}`);
      }
    }

    if (!hostEvtOk && (params.winrmProtocol === 'auto' || params.winrmProtocol === 'smb_rpc')) {
      try {
        const smbRes = await runDomainAdminSmbRpcNativeCmd({
          host,
          username: params.adminUsername,
          password: params.adminPassword,
          timeoutMs: 16000,
          buildCmdArgs: ({ startedPath, outPath, errPath, donePath }) =>
            `%COMSPEC% /Q /C (echo 1>"${startedPath}" & "%SystemRoot%\\System32\\wevtutil.exe" qe Security "/q:${xpathGpo}" /rd:true /c:250 /f:xml >"${outPath}" 2>"${errPath}" & echo 0>"${donePath}") < NUL`,
        });
        if (smbRes.stdout.trim() || !smbRes.stderr.trim()) {
          hostEvtOk = true;
          xmlCombined = smbRes.stdout;
          if (!usedTransport) usedTransport = 'smb_rpc';
        } else {
          errors.push(`${host} (SMB/RPC): ${smbRes.stderr.replace(/\u0000/g, '').trim().slice(0, 180)}`);
        }
      } catch (sErr: any) {
        errors.push(`${host} (SMB/RPC): ${String(sErr?.message || sErr)}`);
      }
    }

    if (hostEvtOk) {
      dcsQueried.push(host);
      allEvents.push(...parseGpoSecurityEventsXml(xmlCombined, host, params.gpoNameByGuid));
    }
  }

  const seen = new Set<string>();
  const dedupedEvents = allEvents
    .filter((ev) => {
      const k = `${ev.eventId}|${ev.timestamp}|${ev.objectDn.toLowerCase()}|${ev.attributeName.toLowerCase()}|${ev.actor.toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  if (dcsQueried.length === 0) {
    return {
      psGpoEnriched,
      psMetadataByGuid,
      eventLogTransport: 'unavailable',
      dcsQueried: [],
      events: [],
      noteEn: `DC Security Event Log (5136/5137/5141) unavailable via WinRM/SMB (${errors.slice(0, 2).join(' | ') || 'no access'}). Showing LDAP GPO inventory, timestamps, Recycle Bin deletions, and OU links.`,
      noteFa: `لاگ رویدادهای Security (کدهای 5136/5137/5141) روی DC از طریق WinRM/SMB در دسترس نبود (${errors.slice(0, 2).join(' | ') || 'عدم دسترسی'}). گزارش کامل LDAP شامل فهرست GPOها، زمان ساخت/تغییر، سطل بازیافت AD و اتصال OUها ارائه شده است.`,
    };
  }

  return {
    psGpoEnriched,
    psMetadataByGuid,
    eventLogTransport: usedTransport || 'winrm',
    dcsQueried,
    events: dedupedEvents,
    noteEn: `Queried DC Security Event Logs (5136/5137/5141) on ${dcsQueried.join(', ')} via ${usedTransport === 'smb_rpc' ? 'SMB/RPC' : 'WinRM'} (${params.lookbackDays}d window).`,
    noteFa: `رویدادهای تغییر/ایجاد/حذف GPO (کدهای 5136/5137/5141) از DCهای ${dcsQueried.join('، ')} با ${usedTransport === 'smb_rpc' ? 'SMB/RPC' : 'WinRM'} در بازه ${params.lookbackDays} روز اخیر دریافت شد.`,
  };
}

export async function collectAdGpoReport(rawInput: AdGpoConnectionInput): Promise<AdGpoReportResult> {
  const explicitDc = validateSafeHostOrIp(rawInput.domainController, 'Domain Controller');
  const lookbackDays = Math.min(365, Math.max(1, Number(rawInput.lookbackDays) || 30));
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
    const policiesBase = `CN=Policies,CN=System,${baseDn}`;
    const nowMs = Date.now();

    // 1. Fetch all Group Policy Containers (GPOs)
    const gpoRows = await ldapSearchPagedEntries(session.client, policiesBase, {
      scope: 'one',
      filter: '(objectClass=groupPolicyContainer)',
      attributes: [
        'distinguishedName',
        'cn',
        'name',
        'displayName',
        'description',
        'whenCreated',
        'whenChanged',
        'versionNumber',
        'flags',
        'gPCFileSysPath',
        'gPCMachineExtensionNames',
        'gPCUserExtensionNames',
      ],
    });

    // 2. Fetch Domain root + all OUs for gPLink & gPOptions
    const ouAndDomainRows = await ldapSearchPagedEntries(session.client, baseDn, {
      scope: 'sub',
      filter: '(|(objectClass=domainDNS)(objectClass=organizationalUnit))',
      attributes: ['distinguishedName', 'name', 'ou', 'gPLink', 'gPOptions', 'objectClass'],
    });

    // 3. Also query AD Sites (CN=Sites,CN=Configuration,...) for Site-level GPO links if accessible
    let siteRows: typeof ouAndDomainRows = [];
    try {
      const rootDseRows = await ldapSearchEntries(session.client, '', {
        scope: 'base',
        filter: '(objectClass=*)',
        attributes: ['configurationNamingContext'],
      });
      const configNc = getFirstAttr(rootDseRows[0]?.attrs, 'configurationNamingContext');
      if (configNc) {
        siteRows = await ldapSearchPagedEntries(session.client, `CN=Sites,${configNc}`, {
          scope: 'one',
          filter: '(&(objectClass=site)(gPLink=*))',
          attributes: ['distinguishedName', 'name', 'cn', 'gPLink', 'gPOptions', 'objectClass'],
        });
      }
    } catch {
      siteRows = [];
    }

    // 4. Query AD Recycle Bin / Tombstones for Deleted GPOs (LDAP Show Deleted Control 1.2.840.113556.1.4.417)
    let deletedObjectsSupported = false;
    let deletedObjectsNoteEn = 'AD Recycle Bin / Deleted Objects container checked.';
    let deletedObjectsNoteFa = 'مخزن اشیاء حذف‌شده (AD Deleted Objects) بررسی شد.';
    const deletedFromLdap: AdGpoDeletedItem[] = [];

    try {
      const ControlsCtor: any = (ldap as any).Control;
      const showDeletedCtrl =
        typeof ControlsCtor === 'function'
          ? new ControlsCtor({ type: '1.2.840.113556.1.4.417', criticality: false })
          : undefined;
      const delBase = `CN=Deleted Objects,${baseDn}`;
      const delRows = await ldapSearchEntries(
        session.client,
        delBase,
        {
          scope: 'one',
          filter: '(isDeleted=TRUE)',
          attributes: [
            'distinguishedName',
            'cn',
            'name',
            'displayName',
            'objectClass',
            'lastKnownParent',
            'msDS-LastKnownRDN',
            'whenCreated',
            'whenChanged',
          ],
        },
        showDeletedCtrl ? [showDeletedCtrl] : undefined
      );
      deletedObjectsSupported = true;
      for (const row of delRows) {
        const classes = getAllAttrs(row.attrs, 'objectClass').map((c) => c.toLowerCase());
        const lastParent = getFirstAttr(row.attrs, 'lastKnownParent');
        const cnRaw = getFirstAttr(row.attrs, 'cn') || getFirstAttr(row.attrs, 'name');
        const isGpo =
          classes.includes('grouppolicycontainer') ||
          /cn=policies,cn=system/i.test(lastParent);
        if (!isGpo) continue;

        const guid = normalizeGpoGuid(cnRaw || getFirstAttr(row.attrs, 'msDS-LastKnownRDN') || row.dn);
        const displayName =
          getFirstAttr(row.attrs, 'displayName') ||
          getFirstAttr(row.attrs, 'msDS-LastKnownRDN') ||
          guid ||
          cnRaw;
        const whenCreated = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenCreated'));
        const whenChanged = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenChanged'));
        const changedDays = calcDaysAgo(whenChanged, nowMs);
        if (changedDays !== null && changedDays > lookbackDays * 2 && lookbackDays < 365) {
          // Keep deleted items within a generous window or all if within 365d
        }
        deletedFromLdap.push({
          guid: guid || row.dn,
          displayName,
          dn: row.dn,
          lastKnownParent: lastParent || policiesBase,
          lastKnownRdn: getFirstAttr(row.attrs, 'msDS-LastKnownRDN') || cnRaw,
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
      deletedObjectsNoteEn = `AD Deleted Objects query unavailable (${errMsg}). Deleted GPOs will still be captured from Security Event ID 5141 if WinRM/SMB is reachable.`;
      deletedObjectsNoteFa = `استعلام CN=Deleted Objects در LDAP در دسترس نبود (${errMsg}). در صورت دسترسی WinRM/SMB، GPOهای حذف‌شده از Event ID 5141 نیز بررسی می‌شوند.`;
    }

    // Build baseline GPO map
    const gpoMap = new Map<string, AdGpoItem>();
    const gpoNameByGuid = new Map<string, string>();

    for (const row of gpoRows) {
      const dn = row.dn || getFirstAttr(row.attrs, 'distinguishedName');
      const cn = getFirstAttr(row.attrs, 'cn') || getFirstAttr(row.attrs, 'name');
      const guid = normalizeGpoGuid(cn || dn);
      if (!guid) continue;
      const displayName = getFirstAttr(row.attrs, 'displayName') || cn || guid;
      const description = getFirstAttr(row.attrs, 'description');
      const whenCreated = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenCreated'));
      const whenChanged = adGeneralizedTimeToIso(getFirstAttr(row.attrs, 'whenChanged'));
      const createdDaysAgo = calcDaysAgo(whenCreated, nowMs);
      const changedDaysAgo = calcDaysAgo(whenChanged, nowMs);

      const createdMs = whenCreated ? new Date(whenCreated).getTime() : 0;
      const changedMs = whenChanged ? new Date(whenChanged).getTime() : 0;
      const modifiedAfterCreation = Boolean(createdMs && changedMs && changedMs - createdMs >= 60_000);

      const versionNumber = Number(getFirstAttr(row.attrs, 'versionNumber') || 0) || 0;
      const userVersion = (versionNumber >>> 16) & 0xffff;
      const computerVersion = versionNumber & 0xffff;
      const flags = Number(getFirstAttr(row.attrs, 'flags') || 0) || 0;
      const gpoStatus = decodeGpoFlags(flags);
      const gpcFileSysPath = getFirstAttr(row.attrs, 'gPCFileSysPath');
      const hasComputerSettings =
        computerVersion > 0 || Boolean(getFirstAttr(row.attrs, 'gPCMachineExtensionNames'));
      const hasUserSettings =
        userVersion > 0 || Boolean(getFirstAttr(row.attrs, 'gPCUserExtensionNames'));

      const item: AdGpoItem = {
        guid,
        displayName,
        dn,
        whenCreated,
        whenChanged,
        createdDaysAgo,
        changedDaysAgo,
        isNew: createdDaysAgo !== null && createdDaysAgo <= lookbackDays,
        isModified: changedDaysAgo !== null && changedDaysAgo <= lookbackDays,
        modifiedAfterCreation,
        versionNumber,
        userVersion,
        computerVersion,
        flags,
        gpoStatus,
        gpcFileSysPath,
        description,
        hasComputerSettings,
        hasUserSettings,
        linkedOuCount: 0,
        linkedTargets: [],
        owner: '',
        wmiFilter: '',
      };

      gpoMap.set(guid, item);
      gpoNameByGuid.set(guid, displayName);
    }

    // Parse OU / Domain / Site gPLink & gPOptions
    const ouLinks: AdGpoOuLinkItem[] = [];
    const blockInheritanceContainers = new Set<string>();
    const linkedOuSet = new Set<string>();

    const allContainers = [...ouAndDomainRows, ...siteRows];
    for (const cRow of allContainers) {
      const containerDn = cRow.dn || getFirstAttr(cRow.attrs, 'distinguishedName');
      const classes = getAllAttrs(cRow.attrs, 'objectClass').map((c) => c.toLowerCase());
      const containerType: 'domain' | 'ou' | 'site' = classes.includes('domaindns')
        ? 'domain'
        : classes.includes('site')
        ? 'site'
        : 'ou';
      const containerName =
        containerType === 'domain'
          ? session.domainName || extractCnFromDn(containerDn) || containerDn
          : getFirstAttr(cRow.attrs, 'ou') || getFirstAttr(cRow.attrs, 'name') || extractCnFromDn(containerDn);
      const ouBreadcrumb =
        containerType === 'domain'
          ? `${containerName} (Domain Root)`
          : containerType === 'site'
          ? `Site: ${containerName}`
          : extractOuBreadcrumb(containerDn) || containerName;

      const gpOptions = Number(getFirstAttr(cRow.attrs, 'gPOptions') || 0) || 0;
      const blockInheritance = (gpOptions & 1) !== 0;
      if (blockInheritance) {
        blockInheritanceContainers.add(containerDn.toLowerCase());
      }

      const gpLinkRaw = getFirstAttr(cRow.attrs, 'gPLink');
      if (!gpLinkRaw) continue;

      const parsedLinks = parseGpLinkEntries(gpLinkRaw);
      for (const lnk of parsedLinks) {
        const linkEnabled = (lnk.flags & 1) === 0;
        const enforced = (lnk.flags & 2) !== 0;
        const gpo = gpoMap.get(lnk.guid);
        const isOrphanedLink = !gpo;

        linkedOuSet.add(containerDn.toLowerCase());

        if (gpo) {
          gpo.linkedTargets.push({
            containerDn,
            containerName,
            containerType,
            ouBreadcrumb,
            linkOrder: lnk.linkOrder,
            linkEnabled,
            enforced,
            blockInheritance,
          });
          gpo.linkedOuCount = gpo.linkedTargets.length;
        }

        ouLinks.push({
          id: `${containerDn}::${lnk.guid}::${lnk.linkOrder}`,
          containerType,
          containerName,
          containerDn,
          ouBreadcrumb,
          blockInheritance,
          gpoGuid: lnk.guid,
          gpoDisplayName: gpo?.displayName || `Orphaned / Deleted (${lnk.guid})`,
          gpoStatus: gpo ? gpo.gpoStatus : 'missing_or_deleted',
          linkOrder: lnk.linkOrder,
          linkEnabled,
          enforced,
          gpoWhenChanged: gpo?.whenChanged || null,
          isOrphanedLink,
        });
      }
    }

    // 5. Optional WinRM/SMB GPO metadata & Security Event Log correlation (5136/5137/5141)
    let eventLogResult: Awaited<ReturnType<typeof queryGpoWinrmMetadataAndEvents>> = {
      psGpoEnriched: false,
      psMetadataByGuid: new Map(),
      eventLogTransport: 'unavailable',
      dcsQueried: [],
      events: [],
      noteEn: 'Security event log query skipped by option.',
      noteFa: 'خواندن رویدادهای Security بنا به انتخاب کاربر رد شد.',
    };

    if (includeSecurityEvents) {
      const orderedDcs = dedupeStrings([pdcHost, session.host, ...dcCandidates]);
      eventLogResult = await queryGpoWinrmMetadataAndEvents({
        orderedDcs,
        winrmProtocol,
        adminUsername: effectiveAdminUser,
        adminPassword: effectiveAdminPass,
        lookbackDays,
        gpoNameByGuid,
      });

      for (const [guid, meta] of eventLogResult.psMetadataByGuid.entries()) {
        const gpo = gpoMap.get(guid);
        if (gpo) {
          gpo.owner = meta.owner;
          gpo.wmiFilter = meta.wmiFilter;
          if (!gpo.description && meta.description) gpo.description = meta.description;
        }
      }
    }

    // Merge Event 5141 deleted GPOs with LDAP Deleted Objects
    const deletedMap = new Map<string, AdGpoDeletedItem>();
    for (const d of deletedFromLdap) {
      deletedMap.set(d.guid.toUpperCase(), d);
    }
    for (const ev of eventLogResult.events) {
      if (ev.eventId !== 5141) continue;
      const key = (ev.gpoGuid || ev.objectDn).toUpperCase();
      const existing = deletedMap.get(key);
      if (existing) {
        existing.deletedBy = existing.deletedBy || ev.actor;
        existing.deletedAt = existing.deletedAt || ev.timestamp;
        existing.source = 'both';
      } else {
        deletedMap.set(key, {
          guid: ev.gpoGuid || ev.objectDn,
          displayName: ev.gpoDisplayName || ev.gpoGuid || ev.objectDn,
          dn: ev.objectDn,
          lastKnownParent: policiesBase,
          lastKnownRdn: extractCnFromDn(ev.objectDn),
          whenCreated: null,
          whenChanged: ev.timestamp,
          deletedAt: ev.timestamp,
          deletedBy: ev.actor,
          source: 'security_event_5141',
        });
      }
    }

    const allGpos = Array.from(gpoMap.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
    );

    const newGpos = allGpos
      .filter((g) => g.isNew)
      .sort((a, b) => (new Date(b.whenCreated || 0).getTime()) - (new Date(a.whenCreated || 0).getTime()));

    const modifiedGpos = allGpos
      .filter((g) => g.isModified)
      .sort((a, b) => (new Date(b.whenChanged || 0).getTime()) - (new Date(a.whenChanged || 0).getTime()));

    const deletedGpos = Array.from(deletedMap.values()).sort(
      (a, b) => new Date(b.deletedAt || b.whenChanged || 0).getTime() - new Date(a.deletedAt || a.whenChanged || 0).getTime()
    );

    ouLinks.sort((a, b) => {
      if (a.containerType !== b.containerType) {
        const order = { domain: 0, site: 1, ou: 2 };
        return order[a.containerType] - order[b.containerType];
      }
      const c = a.ouBreadcrumb.localeCompare(b.ouBreadcrumb);
      if (c !== 0) return c;
      return a.linkOrder - b.linkOrder;
    });

    const enabledGpos = allGpos.filter((g) => g.gpoStatus === 'enabled').length;
    const disabledGpos = allGpos.filter((g) => g.gpoStatus === 'all_disabled').length;
    const partialDisabledGpos = allGpos.filter(
      (g) => g.gpoStatus === 'user_disabled' || g.gpoStatus === 'computer_disabled'
    ).length;
    const unlinkedGpos = allGpos.filter((g) => g.linkedOuCount === 0).length;

    return {
      collectedAt: new Date().toISOString(),
      lookbackDays,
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
        psGpoEnriched: eventLogResult.psGpoEnriched,
        eventLogTransport: includeSecurityEvents ? eventLogResult.eventLogTransport : 'skipped',
        eventLogDcsQueried: eventLogResult.dcsQueried,
        eventLogNoteEn: eventLogResult.noteEn,
        eventLogNoteFa: eventLogResult.noteFa,
      },
      summary: {
        totalGpos: allGpos.length,
        enabledGpos,
        disabledGpos,
        partialDisabledGpos,
        unlinkedGpos,
        newGposCount: newGpos.length,
        modifiedGposCount: modifiedGpos.length,
        deletedGposCount: deletedGpos.length,
        linkedOuCount: linkedOuSet.size,
        totalLinksCount: ouLinks.length,
        blockInheritanceOuCount: blockInheritanceContainers.size,
        enforcedLinksCount: ouLinks.filter((l) => l.enforced).length,
        orphanedLinksCount: ouLinks.filter((l) => l.isOrphanedLink).length,
        auditEventsCount: eventLogResult.events.length,
      },
      allGpos,
      newGpos,
      modifiedGpos,
      deletedGpos,
      ouLinks,
      gpoAuditEvents: eventLogResult.events,
    };
  } finally {
    try {
      session.close();
    } catch {}
  }
}
