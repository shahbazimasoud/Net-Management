import { HelpdeskRemoteShellType } from '../../services/api';

export type TerminalSuggestionKind =
  | 'Cmdlet'
  | 'Command'
  | 'Parameter'
  | 'Variable'
  | 'Class'
  | 'ProviderContainer'
  | 'ProviderItem'
  | 'History'
  | 'Snippet';

export interface TerminalSuggestionItem {
  id: string;
  completionText: string;
  listItemText: string;
  kind: TerminalSuggestionKind;
  detail?: string;
  source: 'local' | 'remote' | 'history';
}

export interface LocalCompletionLookup {
  replacementIndex: number;
  replacementLength: number;
  items: TerminalSuggestionItem[];
}

interface BuiltinCommandEntry {
  name: string;
  summary: string;
  params?: { flag: string; summary: string }[];
}

const POWERSHELL_CATALOG: BuiltinCommandEntry[] = [
  {
    name: 'Get-Process',
    summary: 'List running processes and CPU / memory metrics',
    params: [
      { flag: '-Name', summary: 'Filter by process name' },
      { flag: '-Id', summary: 'Filter by Process ID (PID)' },
      { flag: '-IncludeUserName', summary: 'Include process owner username' },
      { flag: '-FileVersionInfo', summary: 'Include executable version metadata' },
    ],
  },
  {
    name: 'Stop-Process',
    summary: 'Terminate one or more running processes',
    params: [
      { flag: '-Name', summary: 'Process name to stop' },
      { flag: '-Id', summary: 'Process ID to stop' },
      { flag: '-Force', summary: 'Force termination immediately' },
      { flag: '-Confirm', summary: 'Prompt before stopping' },
    ],
  },
  {
    name: 'Get-Service',
    summary: 'Inspect Windows services status and startup behavior',
    params: [
      { flag: '-Name', summary: 'Filter by service name or wildcard' },
      { flag: '-DisplayName', summary: 'Filter by display name' },
      { flag: '-RequiredServices', summary: 'List prerequisite services' },
      { flag: '-DependentServices', summary: 'List dependent services' },
    ],
  },
  {
    name: 'Restart-Service',
    summary: 'Restart a Windows service cleanly',
    params: [
      { flag: '-Name', summary: 'Service name to restart' },
      { flag: '-Force', summary: 'Restart dependent services as well' },
      { flag: '-PassThru', summary: 'Output updated service object' },
    ],
  },
  {
    name: 'Start-Service',
    summary: 'Start a stopped Windows service',
    params: [
      { flag: '-Name', summary: 'Service name to start' },
      { flag: '-PassThru', summary: 'Return service object' },
    ],
  },
  {
    name: 'Stop-Service',
    summary: 'Stop a running Windows service',
    params: [
      { flag: '-Name', summary: 'Service name to stop' },
      { flag: '-Force', summary: 'Force stop with dependent services' },
    ],
  },
  {
    name: 'Get-CimInstance',
    summary: 'Query WMI / CIM classes (OS, Hardware, BIOS, Disk)',
    params: [
      { flag: '-ClassName', summary: 'CIM class name (e.g. Win32_OperatingSystem)' },
      { flag: '-Namespace', summary: 'CIM namespace (default root\\cimv2)' },
      { flag: '-Filter', summary: 'WQL filter expression' },
      { flag: '-Property', summary: 'Specific properties to fetch' },
    ],
  },
  {
    name: 'Get-WinEvent',
    summary: 'Query Windows Event Logs (Security, System, Application)',
    params: [
      { flag: '-LogName', summary: 'Event log name' },
      { flag: '-FilterHashtable', summary: 'Structured server-side filter' },
      { flag: '-MaxEvents', summary: 'Maximum number of events' },
      { flag: '-Oldest', summary: 'Return events oldest-first' },
    ],
  },
  {
    name: 'Get-EventLog',
    summary: 'Classic Windows Event Log query cmdlet',
    params: [
      { flag: '-LogName', summary: 'System, Application, or Security' },
      { flag: '-Newest', summary: 'Newest N records' },
      { flag: '-EntryType', summary: 'Error, Warning, Information' },
    ],
  },
  {
    name: 'Get-NetIPConfiguration',
    summary: 'Display IPv4/IPv6 addresses, gateways, and DNS servers',
    params: [
      { flag: '-InterfaceAlias', summary: 'Adapter alias (e.g. Ethernet)' },
      { flag: '-Detailed', summary: 'Include DHCP and DNS suffix metadata' },
    ],
  },
  {
    name: 'Get-NetIPAddress',
    summary: 'Enumerate configured IP addresses per interface',
    params: [
      { flag: '-AddressFamily', summary: 'IPv4 or IPv6' },
      { flag: '-InterfaceAlias', summary: 'Network interface alias' },
    ],
  },
  {
    name: 'Get-NetAdapter',
    summary: 'Inspect physical & virtual NIC link speed and status',
    params: [
      { flag: '-Name', summary: 'Adapter name or wildcard' },
      { flag: '-Physical', summary: 'Physical hardware adapters only' },
    ],
  },
  {
    name: 'Get-NetTCPConnection',
    summary: 'Show active TCP sockets and listening ports',
    params: [
      { flag: '-State', summary: 'Listen, Established, TimeWait...' },
      { flag: '-LocalPort', summary: 'Filter by local TCP port' },
      { flag: '-RemoteAddress', summary: 'Filter by remote IP' },
    ],
  },
  {
    name: 'Test-NetConnection',
    summary: 'Test TCP port connectivity, ICMP ping & route trace',
    params: [
      { flag: '-ComputerName', summary: 'Target hostname or IP' },
      { flag: '-Port', summary: 'Target TCP port number' },
      { flag: '-TraceRoute', summary: 'Perform hop-by-hop trace' },
      { flag: '-InformationLevel', summary: 'Detailed or Quiet' },
    ],
  },
  {
    name: 'Resolve-DnsName',
    summary: 'Perform DNS lookup against system or custom DNS server',
    params: [
      { flag: '-Name', summary: 'Domain name or FQDN' },
      { flag: '-Type', summary: 'A, AAAA, CNAME, MX, PTR, SRV, TXT' },
      { flag: '-Server', summary: 'Specific DNS server IP' },
    ],
  },
  {
    name: 'Clear-DnsClientCache',
    summary: 'Flush local Windows DNS resolver cache',
  },
  {
    name: 'Get-DnsClientCache',
    summary: 'Display cached DNS records on endpoint',
    params: [
      { flag: '-Name', summary: 'Filter by hostname' },
    ],
  },
  {
    name: 'Get-ChildItem',
    summary: 'List files, directories, or registry keys',
    params: [
      { flag: '-Path', summary: 'Folder or registry path' },
      { flag: '-LiteralPath', summary: 'Exact path without wildcards' },
      { flag: '-Filter', summary: 'Provider filename filter' },
      { flag: '-Recurse', summary: 'Include subdirectories' },
      { flag: '-Force', summary: 'Include hidden & system items' },
    ],
  },
  {
    name: 'Set-Location',
    summary: 'Change current working directory (persists in terminal)',
    params: [
      { flag: '-Path', summary: 'Target directory path' },
      { flag: '-LiteralPath', summary: 'Exact directory path' },
    ],
  },
  {
    name: 'Get-Location',
    summary: 'Print the current working directory',
  },
  {
    name: 'Get-Content',
    summary: 'Read text file contents or tail live log lines',
    params: [
      { flag: '-Path', summary: 'File path to read' },
      { flag: '-Tail', summary: 'Last N lines of file' },
      { flag: '-Encoding', summary: 'UTF8, Unicode, Default' },
    ],
  },
  {
    name: 'Select-String',
    summary: 'Search text or regex patterns in files/pipeline',
    params: [
      { flag: '-Pattern', summary: 'Regex or string pattern' },
      { flag: '-SimpleMatch', summary: 'Literal text match' },
      { flag: '-CaseSensitive', summary: 'Match exact casing' },
    ],
  },
  {
    name: 'Select-Object',
    summary: 'Select object properties or first/last N items',
    params: [
      { flag: '-Property', summary: 'Properties to project' },
      { flag: '-First', summary: 'First N objects' },
      { flag: '-Last', summary: 'Last N objects' },
      { flag: '-ExpandProperty', summary: 'Unwrap property value' },
    ],
  },
  {
    name: 'Where-Object',
    summary: 'Filter pipeline objects by condition',
    params: [
      { flag: '-FilterScript', summary: 'ScriptBlock predicate { $_ ... }' },
      { flag: '-Property', summary: 'Property to compare' },
    ],
  },
  {
    name: 'Sort-Object',
    summary: 'Sort pipeline objects by one or more properties',
    params: [
      { flag: '-Property', summary: 'Property to sort by' },
      { flag: '-Descending', summary: 'Reverse sort order' },
      { flag: '-Unique', summary: 'Remove duplicates' },
    ],
  },
  {
    name: 'Format-Table',
    summary: 'Format pipeline output as aligned table columns',
    params: [
      { flag: '-AutoSize', summary: 'Fit columns to content width' },
      { flag: '-Wrap', summary: 'Wrap long column text' },
    ],
  },
  {
    name: 'Format-List',
    summary: 'Format object properties as vertical key-value blocks',
    params: [{ flag: '-Property', summary: 'Properties or * for all' }],
  },
  {
    name: 'Get-PSDrive',
    summary: 'List PowerShell drives (FileSystem, Registry, Env)',
    params: [{ flag: '-PSProvider', summary: 'FileSystem, Registry, Environment' }],
  },
  {
    name: 'Get-HotFix',
    summary: 'List installed Windows Update KBs',
    params: [{ flag: '-Id', summary: 'Specific KB identifier (e.g. KB5034441)' }],
  },
  {
    name: 'Get-ScheduledTask',
    summary: 'Inspect registered Windows Scheduled Tasks',
    params: [
      { flag: '-TaskName', summary: 'Task name filter' },
      { flag: '-TaskPath', summary: 'Folder path inside Task Scheduler' },
    ],
  },
  {
    name: 'Get-LocalUser',
    summary: 'List local Windows user accounts',
    params: [{ flag: '-Name', summary: 'Local username' }],
  },
  {
    name: 'Get-LocalGroupMember',
    summary: 'List members of a local group (e.g. Administrators)',
    params: [{ flag: '-Group', summary: 'Local group name' }],
  },
  {
    name: 'Get-MpComputerStatus',
    summary: 'Inspect Microsoft Defender Antivirus protection & signatures',
  },
  {
    name: 'Get-MpPreference',
    summary: 'Inspect Microsoft Defender exclusions and policy settings',
  },
  {
    name: 'Get-ADUser',
    summary: 'Query Active Directory user attributes (requires RSAT AD module)',
    params: [
      { flag: '-Identity', summary: 'SamAccountName, SID, or DN' },
      { flag: '-Filter', summary: 'AD query filter' },
      { flag: '-Properties', summary: 'Extended AD properties' },
    ],
  },
  {
    name: 'Get-ADGroup',
    summary: 'Query Active Directory security/distribution groups',
    params: [
      { flag: '-Identity', summary: 'Group name or DN' },
      { flag: '-Filter', summary: 'Group filter' },
    ],
  },
  {
    name: 'Get-ADComputer',
    summary: 'Query Active Directory computer objects',
    params: [
      { flag: '-Identity', summary: 'Computer hostname or DN' },
      { flag: '-Properties', summary: 'Extended computer properties' },
    ],
  },
  {
    name: 'Test-Path',
    summary: 'Verify whether a file, directory, or registry path exists',
    params: [
      { flag: '-LiteralPath', summary: 'Exact path without wildcards' },
      { flag: '-PathType', summary: 'Container or Leaf' },
    ],
  },
  {
    name: 'Get-ItemProperty',
    summary: 'Read registry values or file properties',
    params: [
      { flag: '-Path', summary: 'Registry or file path' },
      { flag: '-Name', summary: 'Specific property/value name' },
    ],
  },
  {
    name: 'whoami',
    summary: 'Display active execution username, SID, groups & privileges',
    params: [
      { flag: '/all', summary: 'Show user, groups, and privileges' },
      { flag: '/groups', summary: 'Show group memberships' },
      { flag: '/priv', summary: 'Show security privileges' },
      { flag: '/upn', summary: 'Show User Principal Name' },
    ],
  },
  {
    name: 'ipconfig',
    summary: 'Windows IP configuration & DNS cache utility',
    params: [
      { flag: '/all', summary: 'Full adapter configuration' },
      { flag: '/flushdns', summary: 'Purge DNS resolver cache' },
      { flag: '/release', summary: 'Release DHCP lease' },
      { flag: '/renew', summary: 'Renew DHCP lease' },
      { flag: '/displaydns', summary: 'Show DNS cache entries' },
    ],
  },
  {
    name: 'gpupdate',
    summary: 'Refresh local & Active Directory Group Policy settings',
    params: [
      { flag: '/force', summary: 'Reapply all Group Policy settings' },
      { flag: '/target:computer', summary: 'Computer policy only' },
      { flag: '/target:user', summary: 'User policy only' },
    ],
  },
  {
    name: 'gpresult',
    summary: 'Report Resultant Set of Policy (RSoP) applied to system/user',
    params: [
      { flag: '/r', summary: 'Display concise RSoP summary' },
      { flag: '/v', summary: 'Verbose GPO report' },
      { flag: '/scope:computer', summary: 'Computer GPO scope only' },
      { flag: '/scope:user', summary: 'User GPO scope only' },
    ],
  },
  { name: 'klist', summary: 'List & inspect cached Kerberos TGT/TGS tickets' },
  { name: 'quser', summary: 'List active interactive & RDP logon sessions' },
  { name: 'qwinsta', summary: 'Query terminal/RDP session IDs & states' },
  { name: 'cls', summary: 'Clear terminal scrollback view' },
  { name: 'clear', summary: 'Clear terminal scrollback view' },
  { name: 'cd', summary: 'Change working directory' },
  { name: 'dir', summary: 'List directory contents' },
];

const CMD_CATALOG: BuiltinCommandEntry[] = [
  {
    name: 'ipconfig',
    summary: 'Display or renew Windows TCP/IP & DNS configuration',
    params: [
      { flag: '/all', summary: 'Show full adapter, MAC, DHCP & DNS info' },
      { flag: '/flushdns', summary: 'Flush DNS resolver cache' },
      { flag: '/displaydns', summary: 'Display cached DNS records' },
      { flag: '/renew', summary: 'Renew DHCP IPv4 lease' },
      { flag: '/release', summary: 'Release DHCP IPv4 lease' },
    ],
  },
  {
    name: 'whoami',
    summary: 'Print current user identity, groups, and security privileges',
    params: [
      { flag: '/all', summary: 'Full identity, groups, and privileges' },
      { flag: '/groups', summary: 'Display group memberships' },
      { flag: '/priv', summary: 'Display token privileges' },
      { flag: '/upn', summary: 'Display User Principal Name' },
      { flag: '/fqdn', summary: 'Display Active Directory DN' },
    ],
  },
  {
    name: 'gpupdate',
    summary: 'Refresh Group Policy Objects on workstation',
    params: [
      { flag: '/force', summary: 'Force full policy re-evaluation' },
      { flag: '/target:computer', summary: 'Refresh Computer GPOs only' },
      { flag: '/target:user', summary: 'Refresh User GPOs only' },
    ],
  },
  {
    name: 'gpresult',
    summary: 'Inspect applied Group Policies (RSoP)',
    params: [
      { flag: '/r', summary: 'Concise RSoP summary' },
      { flag: '/v', summary: 'Verbose GPO details' },
      { flag: '/z', summary: 'Super-verbose GPO settings' },
      { flag: '/scope:computer', summary: 'Computer policy scope' },
      { flag: '/scope:user', summary: 'User policy scope' },
    ],
  },
  {
    name: 'net',
    summary: 'Manage network drives, domain users, groups & services',
    params: [
      { flag: 'use', summary: 'Inspect or map SMB network drives' },
      { flag: 'user', summary: 'View or manage local/domain accounts' },
      { flag: 'localgroup', summary: 'Inspect or update local groups' },
      { flag: 'share', summary: 'List SMB shared folders' },
      { flag: 'start', summary: 'Start a Windows service' },
      { flag: 'stop', summary: 'Stop a Windows service' },
      { flag: 'accounts', summary: 'View password & lockout policy' },
      { flag: 'statistics workstation', summary: 'Workstation SMB stats' },
    ],
  },
  {
    name: 'netstat',
    summary: 'Show active TCP/UDP connections and listening ports',
    params: [
      { flag: '-ano', summary: 'All ports, numeric IPs & owning PID' },
      { flag: '-abno', summary: 'Include executable name per port' },
      { flag: '-rn', summary: 'Display routing table numerically' },
    ],
  },
  {
    name: 'netsh',
    summary: 'Windows Network Shell diagnostics & firewall/WLAN tools',
    params: [
      { flag: 'interface ip show config', summary: 'Show interface IPv4 config' },
      { flag: 'wlan show interfaces', summary: 'Show Wi-Fi link metrics' },
      { flag: 'wlan show profiles', summary: 'List saved Wi-Fi SSIDs' },
      { flag: 'advfirewall show allprofiles', summary: 'Show firewall profile state' },
      { flag: 'winsock reset', summary: 'Reset Winsock catalog' },
    ],
  },
  {
    name: 'nslookup',
    summary: 'Query DNS records directly',
    params: [
      { flag: '-type=A', summary: 'Query IPv4 A record' },
      { flag: '-type=PTR', summary: 'Reverse IP lookup' },
      { flag: '-type=SRV', summary: 'Query Active Directory SRV records' },
    ],
  },
  {
    name: 'ping',
    summary: 'Send ICMP echo diagnostics',
    params: [
      { flag: '-n 4', summary: 'Send N echo requests' },
      { flag: '-4', summary: 'Force IPv4 resolution' },
      { flag: '-a', summary: 'Resolve address to hostname' },
    ],
  },
  {
    name: 'tracert',
    summary: 'Trace network path hops to destination',
    params: [
      { flag: '-d', summary: 'Skip reverse DNS lookup on hops' },
      { flag: '-h 15', summary: 'Max hop count' },
    ],
  },
  { name: 'route', summary: 'Inspect or modify Windows IP routing table', params: [{ flag: 'print -4', summary: 'Print IPv4 routing table' }] },
  { name: 'arp', summary: 'Inspect IP-to-MAC ARP cache', params: [{ flag: '-a', summary: 'Display all ARP entries' }] },
  { name: 'systeminfo', summary: 'Detailed OS, hotfix, hardware, memory & domain info' },
  { name: 'hostname', summary: 'Print NetBIOS / host computer name' },
  { name: 'klist', summary: 'Inspect or purge Kerberos tickets', params: [{ flag: 'purge', summary: 'Clear cached Kerberos tickets' }] },
  {
    name: 'tasklist',
    summary: 'List running processes, PIDs, sessions & memory',
    params: [
      { flag: '/v', summary: 'Verbose process & window title info' },
      { flag: '/svc', summary: 'Show services hosted per process' },
      { flag: '/fi "STATUS eq RUNNING"', summary: 'Filter process list' },
    ],
  },
  {
    name: 'taskkill',
    summary: 'Terminate process by PID or image name',
    params: [
      { flag: '/F', summary: 'Force terminate process' },
      { flag: '/IM', summary: 'Process image name (e.g. notepad.exe)' },
      { flag: '/PID', summary: 'Numeric Process ID' },
      { flag: '/T', summary: 'Terminate child process tree' },
    ],
  },
  {
    name: 'sc',
    summary: 'Windows Service Control Manager CLI',
    params: [
      { flag: 'query', summary: 'Query service status' },
      { flag: 'qc', summary: 'Query service configuration & binary path' },
      { flag: 'start', summary: 'Start a service' },
      { flag: 'stop', summary: 'Stop a service' },
    ],
  },
  { name: 'quser', summary: 'Display logged-on user sessions & idle time' },
  { name: 'qwinsta', summary: 'Query interactive & RDP session table' },
  { name: 'dir', summary: 'List files & folders in working directory', params: [{ flag: '/a', summary: 'Include hidden/system entries' }, { flag: '/b', summary: 'Bare filenames only' }, { flag: '/s', summary: 'Recurse subdirectories' }] },
  { name: 'cd', summary: 'Change working directory (persists across runs)' },
  { name: 'type', summary: 'Print contents of a text file' },
  { name: 'findstr', summary: 'Search text patterns in output or files', params: [{ flag: '/i', summary: 'Case-insensitive search' }, { flag: '/r', summary: 'Regex search' }] },
  { name: 'where', summary: 'Locate executable paths in PATH' },
  { name: 'reg', summary: 'Query Windows Registry keys & values', params: [{ flag: 'query', summary: 'Query registry key/value' }] },
  { name: 'icacls', summary: 'Display NTFS permissions on files or directories' },
  { name: 'sfc', summary: 'System File Checker integrity tool', params: [{ flag: '/verifyonly', summary: 'Scan without modifying files' }, { flag: '/scannow', summary: 'Scan and repair protected files' }] },
  { name: 'dism', summary: 'Deployment Image Servicing & Management', params: [{ flag: '/Online /Cleanup-Image /CheckHealth', summary: 'Quick component store check' }, { flag: '/Online /Cleanup-Image /ScanHealth', summary: 'Deep component store scan' }] },
  { name: 'chkdsk', summary: 'Check NTFS filesystem metadata & volume state' },
  { name: 'driverquery', summary: 'List installed Windows device drivers', params: [{ flag: '/v', summary: 'Verbose driver status' }] },
  { name: 'echo', summary: 'Print text or %ENV% variable values' },
  { name: 'set', summary: 'Display current environment variables' },
  { name: 'cls', summary: 'Clear terminal console output' },
  { name: 'ver', summary: 'Display Windows kernel version string' },
];

const BASH_CATALOG: BuiltinCommandEntry[] = [
  { name: 'whoami', summary: 'Print active effective username' },
  { name: 'id', summary: 'Print UID, GID, and supplementary groups' },
  { name: 'uname', summary: 'Print system & kernel details', params: [{ flag: '-a', summary: 'All kernel & arch details' }] },
  { name: 'uptime', summary: 'Show system uptime and CPU load averages' },
  { name: 'ip', summary: 'Show routing, devices, and IP addresses', params: [{ flag: '-br a', summary: 'Brief address table' }, { flag: 'route', summary: 'Routing table' }, { flag: 'neigh', summary: 'ARP/NDP neighbor cache' }] },
  { name: 'ss', summary: 'Inspect listening and established sockets', params: [{ flag: '-tulpn', summary: 'TCP/UDP listening ports + PIDs' }] },
  { name: 'systemctl', summary: 'Control & inspect systemd units', params: [{ flag: '--failed --no-pager', summary: 'Show failed services' }, { flag: 'status', summary: 'Show unit status' }, { flag: 'restart', summary: 'Restart systemd unit' }] },
  { name: 'journalctl', summary: 'Query systemd journal logs', params: [{ flag: '-xe -n 50 --no-pager', summary: 'Last 50 critical journal lines' }, { flag: '-u', summary: 'Filter by systemd unit' }] },
  { name: 'ps', summary: 'Snapshot of running Linux processes', params: [{ flag: 'aux --sort=-%cpu | head -n 15', summary: 'Top CPU processes' }] },
  { name: 'df', summary: 'Show mounted filesystem usage', params: [{ flag: '-hT', summary: 'Human-readable sizes + FS types' }] },
  { name: 'free', summary: 'Show RAM and swap utilization', params: [{ flag: '-h', summary: 'Human-readable memory stats' }] },
  { name: 'ls', summary: 'List directory contents', params: [{ flag: '-lah', summary: 'All files with sizes & permissions' }] },
  { name: 'cd', summary: 'Change working directory (persists across runs)' },
  { name: 'pwd', summary: 'Print current working directory' },
  { name: 'cat', summary: 'Read file content' },
  { name: 'tail', summary: 'Read last lines of a log file', params: [{ flag: '-n 50', summary: 'Last 50 lines' }] },
  { name: 'grep', summary: 'Search text pattern in files or stdin', params: [{ flag: '-rnE', summary: 'Recursive extended regex' }] },
  { name: 'clear', summary: 'Clear terminal console view' },
];

const POWERSHELL_VARS: { name: string; summary: string }[] = [
  { name: '$env:COMPUTERNAME', summary: 'Local workstation NetBIOS name' },
  { name: '$env:USERNAME', summary: 'Active process username' },
  { name: '$env:USERDOMAIN', summary: 'Active Directory domain name' },
  { name: '$env:USERPROFILE', summary: 'User profile directory path' },
  { name: '$env:LOCALAPPDATA', summary: 'Local application data directory' },
  { name: '$env:APPDATA', summary: 'Roaming application data directory' },
  { name: '$env:TEMP', summary: 'Temporary files folder' },
  { name: '$env:SystemRoot', summary: 'Windows installation directory (C:\\Windows)' },
  { name: '$PSVersionTable', summary: 'PowerShell engine version table' },
];

const CIM_CLASSES: { name: string; summary: string }[] = [
  { name: 'Win32_OperatingSystem', summary: 'OS build, caption, install date, last boot time' },
  { name: 'Win32_ComputerSystem', summary: 'Model, domain/workgroup, total RAM, logged-in user' },
  { name: 'Win32_LogicalDisk', summary: 'Drive letters, volume labels, free/total space' },
  { name: 'Win32_NetworkAdapterConfiguration', summary: 'IP, subnet, gateway, DNS, DHCP details' },
  { name: 'Win32_Service', summary: 'Installed Windows services & state' },
  { name: 'Win32_BIOS', summary: 'BIOS version & hardware serial number' },
  { name: 'Win32_UserProfile', summary: 'Local/roaming Windows profile paths' },
];

const CMD_ENV_VARS: { name: string; summary: string }[] = [
  { name: '%COMPUTERNAME%', summary: 'Workstation computer name' },
  { name: '%USERNAME%', summary: 'Current execution username' },
  { name: '%USERDOMAIN%', summary: 'Workstation / Active Directory domain' },
  { name: '%USERPROFILE%', summary: 'Active profile directory' },
  { name: '%TEMP%', summary: 'Temporary directory' },
  { name: '%SystemRoot%', summary: 'Windows system directory' },
];

function getCatalog(shell: HelpdeskRemoteShellType): BuiltinCommandEntry[] {
  if (shell === 'cmd') return CMD_CATALOG;
  if (shell === 'bash') return BASH_CATALOG;
  return POWERSHELL_CATALOG;
}

/**
 * Extracts active word/token at cursor position using shell-aware delimiter rules.
 */
export function extractActiveToken(line: string, cursorPos: number): {
  token: string;
  start: number;
  end: number;
  commandHead: string;
  isFirstToken: boolean;
} {
  const safeCursor = Math.max(0, Math.min(line.length, cursorPos));
  const before = line.slice(0, safeCursor);

  // Split around shell command separators (|, ;, &&, ||) so pipelines get fresh command completion
  let segmentStart = 0;
  let inQ: '"' | "'" | null = null;
  for (let i = 0; i < before.length; i++) {
    const ch = before[i];
    if (ch === '"' || ch === "'") {
      if (inQ === null) inQ = ch;
      else if (inQ === ch) inQ = null;
    } else if (inQ === null) {
      if (ch === '|' || ch === ';' || ch === '\n') {
        segmentStart = i + 1;
      } else if (ch === '&' && before[i + 1] === '&') {
        segmentStart = i + 2;
        i++;
      }
    }
  }

  const segBefore = before.slice(segmentStart);
  let tokRelStart = 0;
  inQ = null;
  for (let i = 0; i < segBefore.length; i++) {
    const ch = segBefore[i];
    if (ch === '"' || ch === "'") {
      if (inQ === null) tokRelStart = i;
      inQ = inQ === ch ? null : ch;
    } else if (inQ === null && /\s/.test(ch)) {
      tokRelStart = i + 1;
    }
  }

  const start = segmentStart + tokRelStart;
  const token = before.slice(start);
  const precedingInSeg = segBefore.slice(0, tokRelStart).trim();
  const isFirstToken = precedingInSeg.length === 0;
  const commandHead = precedingInSeg ? precedingInSeg.split(/\s+/)[0] : '';

  return { token, start, end: safeCursor, commandHead, isFirstToken };
}

/**
 * Instant synchronous local IntelliSense for Windows PowerShell / CMD / Linux Bash.
 */
export function getLocalCompletions(
  shell: HelpdeskRemoteShellType,
  line: string,
  cursorPos: number,
  recentCommands: string[] = []
): LocalCompletionLookup {
  const { token, start, end, commandHead, isFirstToken } = extractActiveToken(line, cursorPos);
  const repIndex = start;
  const repLen = end - start;
  const lowerTok = token.toLowerCase();
  const catalog = getCatalog(shell);
  const items: TerminalSuggestionItem[] = [];
  const seen = new Set<string>();

  const pushItem = (item: TerminalSuggestionItem) => {
    const key = item.completionText.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // 1. Variable completion ($env:... or %...%)
  if (shell === 'powershell' && token.startsWith('$')) {
    for (const v of POWERSHELL_VARS) {
      if (v.name.toLowerCase().startsWith(lowerTok)) {
        pushItem({
          id: `var:${v.name}`,
          completionText: v.name,
          listItemText: v.name,
          kind: 'Variable',
          detail: v.summary,
          source: 'local',
        });
      }
    }
  } else if (shell === 'cmd' && token.startsWith('%')) {
    for (const v of CMD_ENV_VARS) {
      if (v.name.toLowerCase().startsWith(lowerTok)) {
        pushItem({
          id: `var:${v.name}`,
          completionText: v.name,
          listItemText: v.name,
          kind: 'Variable',
          detail: v.summary,
          source: 'local',
        });
      }
    }
  }

  // 2. CIM Class completion after Get-CimInstance / Get-WmiObject
  if (
    shell === 'powershell' &&
    !isFirstToken &&
    /^(get-ciminstance|gwmi|get-wmiobject|win32_)/i.test(commandHead + ' ' + token) &&
    (lowerTok === '' || 'win32_'.startsWith(lowerTok) || lowerTok.startsWith('win32_'))
  ) {
    for (const c of CIM_CLASSES) {
      if (!lowerTok || c.name.toLowerCase().startsWith(lowerTok)) {
        pushItem({
          id: `cls:${c.name}`,
          completionText: c.name,
          listItemText: c.name,
          kind: 'Class',
          detail: c.summary,
          source: 'local',
        });
      }
    }
  }

  // 3. Context-aware Parameter/Subcommand completion for active command
  if (!isFirstToken) {
    const matchedCmd = catalog.find(
      (c) => c.name.toLowerCase() === commandHead.toLowerCase()
    );
    if (matchedCmd?.params) {
      for (const p of matchedCmd.params) {
        if (!lowerTok || p.flag.toLowerCase().startsWith(lowerTok)) {
          pushItem({
            id: `param:${matchedCmd.name}:${p.flag}`,
            completionText: p.flag,
            listItemText: p.flag,
            kind: 'Parameter',
            detail: p.summary,
            source: 'local',
          });
        }
      }
    }
  }

  // 4. Primary command / cmdlet completion (when typing command head, or right after pipe)
  if (isFirstToken) {
    for (const entry of catalog) {
      const nLower = entry.name.toLowerCase();
      if (!lowerTok || nLower.startsWith(lowerTok)) {
        pushItem({
          id: `cmd:${entry.name}`,
          completionText: entry.name,
          listItemText: entry.name,
          kind: shell === 'powershell' && entry.name.includes('-') ? 'Cmdlet' : 'Command',
          detail: entry.summary,
          source: 'local',
        });
      }
    }
    // Partial contains match for PowerShell Verb-Noun (e.g. typing "NetIP" matches "Get-NetIPConfiguration")
    if (lowerTok.length >= 2 && items.length < 12) {
      for (const entry of catalog) {
        const nLower = entry.name.toLowerCase();
        if (!nLower.startsWith(lowerTok) && nLower.includes(lowerTok)) {
          pushItem({
            id: `cmd-sub:${entry.name}`,
            completionText: entry.name,
            listItemText: entry.name,
            kind: shell === 'powershell' && entry.name.includes('-') ? 'Cmdlet' : 'Command',
            detail: entry.summary,
            source: 'local',
          });
        }
      }
    }
  }

  // 5. Prefix-matching session command history (full-line suggestions when cursor is at end)
  const trimmedFull = line.trim().toLowerCase();
  if (trimmedFull.length >= 2 && cursorPos === line.length) {
    for (const prevCmd of recentCommands) {
      const clean = prevCmd.trim();
      if (clean && clean.toLowerCase().startsWith(trimmedFull) && clean.toLowerCase() !== trimmedFull) {
        if (!seen.has(`hist:${clean.toLowerCase()}`)) {
          seen.add(`hist:${clean.toLowerCase()}`);
          items.push({
            id: `hist:${clean}`,
            completionText: clean,
            listItemText: clean,
            kind: 'History',
            detail: 'From current terminal session history',
            source: 'history',
          });
        }
      }
    }
  }

  return {
    replacementIndex: repIndex,
    replacementLength: repLen,
    items: items.slice(0, 24),
  };
}

/**
 * Applies a chosen completion item cleanly at [repIndex, repIndex + repLength] and returns updated line + new cursor.
 */
export function applyCompletionToLine(
  line: string,
  cursorPos: number,
  item: TerminalSuggestionItem,
  replacementIndex: number,
  replacementLength: number
): { nextLine: string; nextCursor: number } {
  if (item.source === 'history') {
    return {
      nextLine: item.completionText,
      nextCursor: item.completionText.length,
    };
  }
  const safeStart = Math.max(0, Math.min(line.length, replacementIndex));
  const safeEnd = Math.max(safeStart, Math.min(line.length, replacementIndex + replacementLength));
  const before = line.slice(0, safeStart);
  const after = line.slice(Math.max(safeEnd, cursorPos));
  const inserted = item.completionText;
  const isDirectory = inserted.endsWith('\\') || inserted.endsWith('/');
  const needsTrailingSpace = !isDirectory && after.length === 0;
  const tail = needsTrailingSpace ? ' ' : '';
  const nextLine = before + inserted + tail + after;
  const nextCursor = before.length + inserted.length + tail.length;
  return { nextLine, nextCursor };
}

/**
 * Longest common prefix among candidate strings (case-preserving from first candidate).
 */
export function findLongestCommonPrefix(candidates: string[]): string {
  if (!candidates.length) return '';
  let prefix = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const cur = candidates[i];
    let j = 0;
    while (j < prefix.length && j < cur.length && prefix[j].toLowerCase() === cur[j].toLowerCase()) {
      j++;
    }
    prefix = prefix.slice(0, j);
    if (!prefix) break;
  }
  return prefix;
}
