import { getActiveDirectoryConfig, getAllRemoteServers } from './db';
import { executeHelpdeskPowerShell } from './helpdeskService';
import {
  dedupeStrings,
  extractCnFromDn,
  getAllAttrs,
  getFirstAttr,
  isPublicSuffixDomain,
  ldapSearchEntries,
  validateSafeHostOrIp,
} from './helpdeskUserService';
import { ldapSearchPagedEntries, openAdAuditSession } from './helpdeskAdAuditService';

export interface ExchangeMailboxOver5GbItem {
  samAccountName: string;
  displayName: string;
  primarySmtpAddress: string;
  department: string;
  databaseName: string;
  serverName: string;
  usedBytes: number;
  usedGb: number;
  itemCount: number | null;
  lastLogonTime: string | null;
}

export interface ExchangeMailboxOver5GbWidgetData {
  domainName: string;
  domainController: string;
  exchangeHostUsed: string;
  thresholdGb: number;
  totalMailboxesScanned: number;
  over5GbCount: number;
  users: ExchangeMailboxOver5GbItem[];
}

const FIVE_GB_BYTES = 5 * 1024 * 1024 * 1024; // 5,368,709,120 bytes
const CACHE_TTL_MS = 90_000;

interface CacheEntry {
  expiresAt: number;
  data: ExchangeMailboxOver5GbWidgetData;
}

const exchangeOver5GbCache = new Map<string, CacheEntry>();
const exchangeOver5GbInFlight = new Map<string, Promise<ExchangeMailboxOver5GbWidgetData>>();

function extractDomainSuffix(val: string | undefined | null): string {
  const clean = String(val || '').trim();
  if (!clean.includes('@')) return '';
  const dom = clean.split('@').pop()?.trim().replace(/^\.+|\.+$/g, '').toLowerCase() || '';
  return dom.includes('.') ? dom : '';
}

function buildExchangeOver5GbPsScript(params: {
  adminUsername: string;
  adminPassword: string;
  exchangeHosts: string[];
}): string {
  const safeHosts = params.exchangeHosts
    .filter(Boolean)
    .map((h) => `'${h.replace(/'/g, "''")}'`)
    .join(', ');
  const adminPwdB64 = Buffer.from(params.adminPassword, 'utf16le').toString('base64');
  const safeAdminUser = params.adminUsername.replace(/'/g, "''");

  return `
$ErrorActionPreference = 'Stop'
$candidateHosts = @(${safeHosts})
$adminUser = '${safeAdminUser}'
$pwdBytes = [Convert]::FromBase64String('${adminPwdB64}')
$pwdPlain = [System.Text.Encoding]::Unicode.GetString($pwdBytes)
$secPwd = ConvertTo-SecureString $pwdPlain -AsPlainText -Force
$cred = New-Object System.Management.Automation.PSCredential($adminUser, $secPwd)
$thresholdBytes = [int64]${FIVE_GB_BYTES}

function Convert-ExchSizeToBytes {
  param($val)
  if ($null -eq $val) { return $null }
  $s = [string]$val
  if ($s -match 'Unlimited') { return -1 }
  if ($s -match '\\(([0-9,]+)\\s*bytes\\)') {
    return [int64]($matches[1] -replace ',', '')
  }
  try {
    if ($val.Value -and $val.Value.ToBytes) { return [int64]$val.Value.ToBytes() }
  } catch {}
  try {
    if ($val.ToBytes) { return [int64]$val.ToBytes() }
  } catch {}
  if ($s -match '^([0-9.,]+)\\s*(KB|MB|GB|TB|B)$') {
    $num = [double]($matches[1] -replace ',', '')
    switch ($matches[2].ToUpper()) {
      'B'  { return [int64]$num }
      'KB' { return [int64]($num * 1024) }
      'MB' { return [int64]($num * 1048576) }
      'GB' { return [int64]($num * 1073741824) }
      'TB' { return [int64]($num * 1099511627776) }
    }
  }
  return $null
}

$sessionCreated = $null
$usedHost = ''
$localSnapLoaded = $false

foreach ($snap in @('Microsoft.Exchange.Management.PowerShell.SnapIn', 'Microsoft.Exchange.Management.PowerShell.E2010', 'Microsoft.Exchange.Management.PowerShell.Admin')) {
  try {
    if (Get-PSSnapin -Name $snap -Registered -ErrorAction SilentlyContinue) {
      if (-not (Get-PSSnapin -Name $snap -ErrorAction SilentlyContinue)) {
        Add-PSSnapin $snap -ErrorAction Stop | Out-Null
      }
      $localSnapLoaded = $true
      $usedHost = $env:COMPUTERNAME
      break
    }
  } catch {}
}

$connErrors = @()
if (-not $localSnapLoaded) {
  foreach ($h in $candidateHosts) {
    if ([string]::IsNullOrWhiteSpace($h)) { continue }
    foreach ($scheme in @('http', 'https')) {
      $uri = "$($scheme)://$h/PowerShell/"
      try {
        $sopt = New-PSSessionOption -SkipCACheck -SkipCNCheck -SkipRevocationCheck -OperationTimeout 30000 -OpenTimeout 12000
        $sessionCreated = New-PSSession -ConfigurationName Microsoft.Exchange -ConnectionUri $uri -Credential $cred -Authentication Negotiate -SessionOption $sopt -ErrorAction Stop
        Import-PSSession $sessionCreated -DisableNameChecking -AllowClobber -CommandName Get-Mailbox,Get-MailboxStatistics,Get-MailboxDatabase -ErrorAction Stop | Out-Null
        $usedHost = $h
        break
      } catch {
        $connErrors += "$uri => $($_.Exception.Message)"
        if ($sessionCreated) {
          try { Remove-PSSession $sessionCreated -ErrorAction SilentlyContinue } catch {}
          $sessionCreated = $null
        }
      }
    }
    if ($sessionCreated) { break }
  }
}

if (-not $localSnapLoaded -and -not $sessionCreated) {
  [PSCustomObject]@{
    ok = $false
    error = ($connErrors -join ' | ')
  } | ConvertTo-Json -Compress
  return
}

try {
  $mbxList = @()
  try {
    $mbxList = @(Get-Mailbox -ResultSize Unlimited -RecipientTypeDetails UserMailbox,SharedMailbox,RoomMailbox,EquipmentMailbox -ErrorAction Stop)
  } catch {
    $mbxList = @(Get-Mailbox -ResultSize Unlimited -ErrorAction Stop)
  }

  $mbxByGuid = @{}
  $mbxByLegacyDn = @{}
  $mbxByDisplay = @{}
  foreach ($m in $mbxList) {
    if ($null -eq $m) { continue }
    $g = [string]$m.ExchangeGuid
    if (-not [string]::IsNullOrWhiteSpace($g)) {
      $mbxByGuid[$g.ToLowerInvariant()] = $m
    }
    $ldn = [string]$m.LegacyExchangeDN
    if (-not [string]::IsNullOrWhiteSpace($ldn)) {
      $mbxByLegacyDn[$ldn.ToLowerInvariant()] = $m
    }
    $dnDisp = [string]$m.DisplayName
    if (-not [string]::IsNullOrWhiteSpace($dnDisp) -and -not $mbxByDisplay.ContainsKey($dnDisp.ToLowerInvariant())) {
      $mbxByDisplay[$dnDisp.ToLowerInvariant()] = $m
    }
  }

  $statsList = @()
  try {
    $dbs = @(Get-MailboxDatabase -ErrorAction Stop)
    foreach ($db in $dbs) {
      if ($null -ne $db -and $db.Identity) {
        $statsList += @(Get-MailboxStatistics -Database $db.Identity -ErrorAction SilentlyContinue)
      }
    }
  } catch {
    $statsList = @($mbxList | ForEach-Object { Get-MailboxStatistics -Identity $_.Identity -ErrorAction SilentlyContinue })
  }

  $scannedCount = 0
  $overList = New-Object System.Collections.ArrayList
  $seenKeys = @{}

  foreach ($st in $statsList) {
    if ($null -eq $st) { continue }
    if ($null -ne $st.DisconnectDate -or -not [string]::IsNullOrWhiteSpace([string]$st.DisconnectReason)) { continue }

    $rawDisp = [string]$st.DisplayName
    if ($rawDisp -match '^(HealthMailbox|SystemMailbox|DiscoverySearchMailbox|Migration\\.|FederatedEmail|ExchangeOnline-)') { continue }

    $guidKey = ([string]$st.MailboxGuid).ToLowerInvariant()
    $matchedMbx = $null
    if ($guidKey -and $mbxByGuid.ContainsKey($guidKey)) {
      $matchedMbx = $mbxByGuid[$guidKey]
    } elseif ($st.LegacyDN -and $mbxByLegacyDn.ContainsKey(([string]$st.LegacyDN).ToLowerInvariant())) {
      $matchedMbx = $mbxByLegacyDn[([string]$st.LegacyDN).ToLowerInvariant()]
    } elseif ($rawDisp -and $mbxByDisplay.ContainsKey($rawDisp.ToLowerInvariant())) {
      $matchedMbx = $mbxByDisplay[$rawDisp.ToLowerInvariant()]
    }

    if ($null -eq $matchedMbx -and $mbxByGuid.Count -gt 0) {
      # Skip non-mailbox system statistics not backed by an Exchange user/shared mailbox
      continue
    }

    $dedupeKey = if ($guidKey) { $guidKey } else { $rawDisp.ToLowerInvariant() }
    if ($seenKeys.ContainsKey($dedupeKey)) { continue }
    $seenKeys[$dedupeKey] = $true

    $scannedCount++
    $usedBytes = Convert-ExchSizeToBytes $st.TotalItemSize
    if ($null -eq $usedBytes -or $usedBytes -le $thresholdBytes) { continue }

    $sam = if ($matchedMbx -and $matchedMbx.SamAccountName) { [string]$matchedMbx.SamAccountName } elseif ($matchedMbx -and $matchedMbx.Alias) { [string]$matchedMbx.Alias } else { $rawDisp }
    $smtp = if ($matchedMbx -and $matchedMbx.PrimarySmtpAddress) { [string]$matchedMbx.PrimarySmtpAddress } else { '' }
    $disp = if ($matchedMbx -and $matchedMbx.DisplayName) { [string]$matchedMbx.DisplayName } else { $rawDisp }
    $dbName = if ($st.DatabaseName) { [string]$st.DatabaseName } elseif ($matchedMbx -and $matchedMbx.Database) { [string]$matchedMbx.Database } else { '' }
    $srvName = if ($st.ServerName) { [string]$st.ServerName } elseif ($matchedMbx -and $matchedMbx.ServerName) { [string]$matchedMbx.ServerName } else { [string]$usedHost }
    $lastLogonIso = $null
    if ($st.LastLogonTime) {
      try { $lastLogonIso = ([datetime]$st.LastLogonTime).ToUniversalTime().ToString('o') } catch {}
    }

    [void]$overList.Add([PSCustomObject]@{
      samAccountName = $sam
      displayName = $disp
      primarySmtpAddress = $smtp
      databaseName = $dbName
      serverName = $srvName
      usedBytes = [int64]$usedBytes
      itemCount = if ($null -ne $st.ItemCount) { [int64]$st.ItemCount } else { $null }
      lastLogonTime = $lastLogonIso
    })
  }

  $sortedOver = @($overList | Sort-Object -Property usedBytes -Descending)
  $finalScanned = [Math]::Max($scannedCount, $mbxByGuid.Count)

  [PSCustomObject]@{
    ok = $true
    usedHost = [string]$usedHost
    totalMailboxesScanned = [int]$finalScanned
    over5GbCount = [int]$sortedOver.Count
    users = @($sortedOver | Select-Object -First 100)
  } | ConvertTo-Json -Depth 4 -Compress
} catch {
  [PSCustomObject]@{
    ok = $false
    usedHost = [string]$usedHost
    error = [string]$_.Exception.Message
  } | ConvertTo-Json -Compress
} finally {
  if ($sessionCreated) {
    try { Remove-PSSession $sessionCreated -ErrorAction SilentlyContinue } catch {}
  }
}
`;
}

async function collectHomeExchangeOver5GbInternal(
  explicitExchangeHost?: string
): Promise<ExchangeMailboxOver5GbWidgetData> {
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
  const { session, adConfig, dcCandidates, pdcHost, effectiveAdminUser, effectiveAdminPass } = ctx;

  interface AdMailboxUserMeta {
    samAccountName: string;
    displayName: string;
    department: string;
    mail: string;
  }

  const adBySam = new Map<string, AdMailboxUserMeta>();
  const adByMail = new Map<string, AdMailboxUserMeta>();
  const discoveredExchFqdns: string[] = [];
  const discoveredExchShortNames: string[] = [];
  const emailDomainsSet = new Set<string>();

  try {
    const baseDn = session.defaultNamingContext || adConfig?.baseDn || '';

    // 1. Discover Exchange Servers from AD Configuration Naming Context
    if (session.configurationNamingContext) {
      try {
        const exchRows = await ldapSearchEntries(session.client, session.configurationNamingContext, {
          scope: 'sub',
          filter: '(objectClass=msExchExchangeServer)',
          attributes: ['cn', 'name', 'networkAddress'],
        });
        for (const r of exchRows) {
          const cn = getFirstAttr(r.attrs, 'cn') || getFirstAttr(r.attrs, 'name');
          const netAddrs = getAllAttrs(r.attrs, 'networkAddress');
          for (const rawNa of netAddrs) {
            if (/^ncacn_ip_tcp:/i.test(rawNa)) {
              const hostVal = rawNa.replace(/^ncacn_ip_tcp:/i, '').trim();
              if (hostVal) discoveredExchFqdns.push(hostVal);
            }
          }
          if (cn) discoveredExchShortNames.push(cn);
        }
      } catch {
        // Configuration NC access may be restricted; fall back cleanly to mailbox DBs & domain hints
      }
    }

    // 2. Load mailbox-enabled AD accounts for department/display enrichment and DB discovery
    if (baseDn) {
      try {
        const userRows = await ldapSearchPagedEntries(session.client, baseDn, {
          scope: 'sub',
          filter: '(&(objectCategory=person)(objectClass=user)(|(homeMDB=*)(msExchMailboxGuid=*)))',
          attributes: [
            'sAMAccountName',
            'displayName',
            'cn',
            'department',
            'mail',
            'proxyAddresses',
            'msExchHomeServerName',
            'homeMDB',
          ],
        });

        const sampledMdbDns = new Set<string>();
        for (const row of userRows) {
          const sam = getFirstAttr(row.attrs, 'sAMAccountName');
          if (!sam || sam.endsWith('$')) continue;
          const displayName = getFirstAttr(row.attrs, 'displayName') || getFirstAttr(row.attrs, 'cn') || sam;
          const department = getFirstAttr(row.attrs, 'department') || '';
          const mail = getFirstAttr(row.attrs, 'mail') || '';

          const meta: AdMailboxUserMeta = {
            samAccountName: sam,
            displayName,
            department,
            mail,
          };
          adBySam.set(sam.toLowerCase(), meta);
          if (mail) {
            adByMail.set(mail.toLowerCase(), meta);
            const dom = extractDomainSuffix(mail);
            if (dom) emailDomainsSet.add(dom);
          }

          for (const pa of getAllAttrs(row.attrs, 'proxyAddresses')) {
            const idx = pa.indexOf(':');
            if (idx <= 0) continue;
            const proto = pa.slice(0, idx);
            const addr = pa.slice(idx + 1).trim();
            if (/^smtp$/i.test(proto) && addr) {
              if (!adByMail.has(addr.toLowerCase())) {
                adByMail.set(addr.toLowerCase(), meta);
              }
              const dom = extractDomainSuffix(addr);
              if (dom) emailDomainsSet.add(dom);
            }
          }

          const legacySrv = getFirstAttr(row.attrs, 'msExchHomeServerName');
          const m = legacySrv.match(/\/cn=([^/]+)$/i);
          if (m?.[1]) discoveredExchShortNames.push(m[1]);

          const homeMdbDn = getFirstAttr(row.attrs, 'homeMDB');
          if (homeMdbDn && sampledMdbDns.size < 4) {
            sampledMdbDns.add(homeMdbDn);
          }
        }

        // Resolve msExchOwningServer FQDN from sampled mailbox databases
        for (const mdbDn of sampledMdbDns) {
          try {
            const dbRows = await ldapSearchEntries(session.client, mdbDn, {
              scope: 'base',
              filter: '(objectClass=*)',
              attributes: ['msExchOwningServer'],
            });
            const srvDn = dbRows[0] ? getFirstAttr(dbRows[0].attrs, 'msExchOwningServer') : '';
            if (srvDn) {
              const srvRows = await ldapSearchEntries(session.client, srvDn, {
                scope: 'base',
                filter: '(objectClass=*)',
                attributes: ['dNSHostName', 'cn'],
              });
              if (srvRows[0]) {
                const dnsHost = getFirstAttr(srvRows[0].attrs, 'dNSHostName');
                const cnHost = getFirstAttr(srvRows[0].attrs, 'cn');
                if (dnsHost) discoveredExchFqdns.push(dnsHost);
                if (cnHost) discoveredExchShortNames.push(cnHost);
              }
            }
          } catch {}
        }
      } catch {
        // Non-fatal: Exchange PowerShell still queries authoritative mailbox list
      }
    }
  } finally {
    session.close();
  }

  // 3. Collect Windows servers from panel inventory that look like Exchange hosts or WinRM runners
  const remoteServers = await getAllRemoteServers().catch(() => []);
  const exchangeInventoryHosts: string[] = [];
  const otherWinHosts: string[] = [];
  for (const srv of remoteServers) {
    const osRaw = String((srv as any)?.server_type || (srv as any)?.osType || '').toLowerCase();
    if (!osRaw.includes('win')) continue;
    const hostVal = String((srv as any)?.ip || (srv as any)?.hostname || '').trim();
    if (!hostVal) continue;
    const labelBlob = `${(srv as any)?.name || ''} ${(srv as any)?.description || ''}`.toLowerCase();
    if (/exchange|mail|exch|owa|smtp/.test(labelBlob)) {
      exchangeInventoryHosts.push(hostVal);
    } else {
      otherWinHosts.push(hostVal);
    }
  }

  const allDomains = Array.from(emailDomainsSet);
  const publicDomains = allDomains.filter((d) => isPublicSuffixDomain(d));
  const otherEmailDomains = allDomains.filter((d) => !isPublicSuffixDomain(d));
  const adDomainHosts = dedupeStrings([session.domainName, adConfig?.domain])
    .filter((d) => d.includes('.'))
    .flatMap((d) => [`mail.${d}`, `exchange.${d}`]);

  const mailSubdomainCandidates = [
    ...publicDomains.flatMap((d) => [`mail.${d}`, `exchange.${d}`]),
    ...otherEmailDomains.flatMap((d) => [`mail.${d}`, `exchange.${d}`]),
    ...adDomainHosts,
  ];

  const exchangeUriCandidates = dedupeStrings([
    explicitExchangeHost,
    ...discoveredExchFqdns,
    ...exchangeInventoryHosts,
    ...discoveredExchShortNames,
    ...mailSubdomainCandidates,
    pdcHost,
    session.host,
  ]);

  const psRunnerHosts = dedupeStrings([
    explicitExchangeHost,
    ...exchangeInventoryHosts,
    ...discoveredExchFqdns,
    pdcHost,
    session.host,
    ...dcCandidates,
    ...otherWinHosts.slice(0, 2),
  ]);

  if (psRunnerHosts.length === 0) {
    const err: any = new Error(
      'No Exchange Server or Windows Domain Controller host was found to execute Exchange mailbox queries.'
    );
    err.reasonFa =
      'هیچ سرور Exchange یا دامین کنترلر ویندوزی برای اجرای کوئری حجم میل‌باکس‌ها یافت نشد. آدرس سرور Exchange را در تنظیمات ویجت وارد کنید.';
    err.statusCode = 400;
    throw err;
  }

  const psScript = buildExchangeOver5GbPsScript({
    adminUsername: effectiveAdminUser,
    adminPassword: effectiveAdminPass,
    exchangeHosts: exchangeUriCandidates,
  });

  let lastError = '';
  for (const runnerHost of psRunnerHosts.slice(0, 6)) {
    try {
      const execRes = await executeHelpdeskPowerShell(
        {
          targetIp: runnerHost,
          protocol: 'auto',
          username: effectiveAdminUser,
          password: effectiveAdminPass,
          timeoutMs: 45000,
        },
        psScript
      );

      const trimmed = execRes.stdout.trim();
      const sIdx = trimmed.indexOf('{');
      const eIdx = trimmed.lastIndexOf('}');
      if (sIdx === -1 || eIdx < sIdx) {
        lastError = `${runnerHost}: Non-JSON response from Exchange PowerShell`;
        continue;
      }

      const parsed: any = JSON.parse(trimmed.slice(sIdx, eIdx + 1));
      if (!parsed.ok) {
        lastError = `${runnerHost}: ${parsed.error || 'Exchange PowerShell session failed'}`;
        continue;
      }

      const rawUsers = Array.isArray(parsed.users)
        ? parsed.users
        : parsed.users && typeof parsed.users === 'object'
        ? [parsed.users]
        : [];

      const enrichedUsers: ExchangeMailboxOver5GbItem[] = rawUsers
        .map((u: any) => {
          const samRaw = String(u?.samAccountName || '').trim();
          const smtpRaw = String(u?.primarySmtpAddress || '').trim();
          const adMeta =
            (samRaw && adBySam.get(samRaw.toLowerCase())) ||
            (smtpRaw && adByMail.get(smtpRaw.toLowerCase())) ||
            undefined;

          const usedBytes = Math.max(0, Number(u?.usedBytes) || 0);
          const usedGb = Math.round((usedBytes / (1024 * 1024 * 1024)) * 100) / 100;
          const samFinal = adMeta?.samAccountName || samRaw || smtpRaw.split('@')[0] || 'unknown';
          const displayFinal = String(u?.displayName || '').trim() || adMeta?.displayName || samFinal;
          const smtpFinal = smtpRaw || adMeta?.mail || '';

          return {
            samAccountName: samFinal,
            displayName: displayFinal,
            primarySmtpAddress: smtpFinal,
            department: adMeta?.department || '',
            databaseName: u?.databaseName ? extractCnFromDn(String(u.databaseName)) || String(u.databaseName) : '',
            serverName: String(u?.serverName || parsed.usedHost || runnerHost),
            usedBytes,
            usedGb,
            itemCount:
              typeof u?.itemCount === 'number' && Number.isFinite(u.itemCount)
                ? u.itemCount
                : null,
            lastLogonTime: u?.lastLogonTime ? String(u.lastLogonTime) : null,
          };
        })
        .filter((u: ExchangeMailboxOver5GbItem) => u.usedBytes > FIVE_GB_BYTES)
        .sort((a: ExchangeMailboxOver5GbItem, b: ExchangeMailboxOver5GbItem) => b.usedBytes - a.usedBytes);

      const over5GbCount = Math.max(
        enrichedUsers.length,
        Number(parsed.over5GbCount) || 0
      );
      const totalMailboxesScanned = Math.max(
        over5GbCount,
        Number(parsed.totalMailboxesScanned) || 0
      );

      return {
        domainName: session.domainName,
        domainController: session.host,
        exchangeHostUsed: String(parsed.usedHost || runnerHost),
        thresholdGb: 5,
        totalMailboxesScanned,
        over5GbCount,
        users: enrichedUsers.slice(0, 100),
      };
    } catch (err: any) {
      lastError = `${runnerHost}: ${err?.message || String(err)}`;
    }
  }

  const finalErr: any = new Error(
    `Failed to query Exchange mailboxes over 5 GB (${lastError || 'Exchange PowerShell unreachable'}).`
  );
  finalErr.reasonFa = `خطا در دریافت آمار میل‌باکس‌های بالای ۵ گیگابایت از سرور Exchange (${lastError || 'عدم دسترسی WinRM/PowerShell به Exchange'}).`;
  finalErr.statusCode = 502;
  throw finalErr;
}

export async function collectHomeExchangeOver5GbWidget(params?: {
  exchangeServer?: string;
}): Promise<ExchangeMailboxOver5GbWidgetData> {
  const rawExch = String(params?.exchangeServer || '').trim();
  const safeExch = rawExch ? validateSafeHostOrIp(rawExch, 'Exchange Server') : undefined;
  const cacheKey = safeExch ? safeExch.toLowerCase() : '__auto__';

  const now = Date.now();
  const cached = exchangeOver5GbCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const existingInFlight = exchangeOver5GbInFlight.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const workPromise = collectHomeExchangeOver5GbInternal(safeExch)
    .then((data) => {
      exchangeOver5GbCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        data,
      });
      return data;
    })
    .finally(() => {
      exchangeOver5GbInFlight.delete(cacheKey);
    });

  exchangeOver5GbInFlight.set(cacheKey, workPromise);
  return workPromise;
}
