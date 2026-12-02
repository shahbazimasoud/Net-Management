import {
  fetchHelpdeskEndpointHealth,
  fetchHelpdeskEndpointShares,
  fetchHelpdeskNetworkSnapshot,
  fetchHelpdeskPrinterStatus,
  fetchHelpdeskEventLogs,
  fetchHelpdeskEndpointLogons,
  fetchHelpdeskSystemInfo,
  fetchHelpdeskUpdateStatus,
  scanHelpdeskTemp,
  fetchHelpdeskGpoStatus,
  fetchHelpdeskDiskHealth,
  fetchHelpdeskBatteryReport,
  fetchHelpdeskPrograms,
  fetchHelpdeskHardwareInventory,
  fetchHelpdeskServicesAndStartup,
  fetchHelpdeskMsconfigAndEnv,
  fetchHelpdeskRegionAndFonts,
  fetchHelpdeskSecurityAndAv,
  fetchHelpdeskCertificates,
  HelpdeskCertificatesListResult,
  inspectHelpdeskDomainUser,
  fetchHelpdeskUserProfiles,
  HelpdeskUserProfilesResult,
  fetchHelpdeskVirtualMemory,
  HelpdeskVirtualMemoryResult,
  HelpdeskSwitchPortResult,
  HelpdeskBrowserHistoryResult,
  HelpdeskBrowserManageInspectResult,
  HelpdeskCredentialsInspectResult,
  HelpdeskCredentialActionResult,
  HelpdeskConnectionPayload,
  HelpdeskDiagnosticCheckId,
  ALL_HELPDESK_DIAGNOSTIC_CHECKS,
  HelpdeskReliabilityMonitorData,
  HelpdeskRemoteShellType,
  HelpdeskRemoteExecutionContext,
  HelpdeskRemoteCommandResult,
} from './api';

export type HelpdeskSubTab =
  | 'health'
  | 'disks_shares'
  | 'user_profiles'
  | 'diagnostics'
  | 'hardware'
  | 'network'
  | 'switch_port'
  | 'printers'
  | 'events'
  | 'logins'
  | 'updates'
  | 'programs'
  | 'services_startup'
  | 'region_fonts'
  | 'security_av'
  | 'certificates'
  | 'credentials'
  | 'browser_manage'
  | 'browser_history'
  | 'maintenance'
  | 'command_shell'
  | 'hardware_domain'
  | 'history';

export interface HelpdeskRemoteCommandHistoryItem {
  id: string;
  result: HelpdeskRemoteCommandResult;
}

export interface HelpdeskRateLimitState {
  windowMinutes: number;
  maxWriteActions: number;
  maxDistinctHosts: number;
  usedWriteActions: number;
  remainingWriteActions: number;
  distinctHostsUsed: number;
  isFrozen: boolean;
  freezeUntilIso: string | null;
}

export interface HelpdeskJeaTemplatesState {
  jeaConfigName: string;
  roleCapabilityScript: string;
  registerSessionScript: string;
}

export interface HelpdeskPrefetchProgress {
  active: boolean;
  step: number;
  total: number;
  currentTab: HelpdeskSubTab | null;
  labelEn: string;
  labelFa: string;
}

export interface HelpdeskRamState {
  ownerUserId: string | null;
  targetIp: string;
  protocol: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc' | 'ssh';
  customPort: string;
  username: string;
  password: string;
  jeaConfigName: string;
  showAdvancedConn: boolean;
  activeSubTab: HelpdeskSubTab;
  prefetchProgress: HelpdeskPrefetchProgress | null;
  rateLimit: HelpdeskRateLimitState | null;
  jeaTemplates: HelpdeskJeaTemplatesState | null;

  // Tab 1: Health, Processes & Shares
  healthData: any | null;
  loadingHealth: boolean;
  healthError: string | null;
  healthBlockedByException: boolean;
  processSearch: string;
  processSort: 'cpu' | 'memory' | 'name' | 'pid';
  processSortDir: 'desc' | 'asc';
  processPage: number;
  donutMetric: 'cpu' | 'memory';
  selectedProcessPid: number | null;
  processActionNotice: { ok: boolean; text: string } | null;

  sharesData: any | null;
  loadingShares: boolean;
  sharesError: string | null;
  shareActionResult: any | null;

  virtualMemoryData: HelpdeskVirtualMemoryResult | null;
  loadingVirtualMemory: boolean;
  virtualMemoryError: string | null;
  virtualMemoryActionResult: any | null;
  virtualMemoryActionError: string | null;

  // Tab 2B: User Profiles Inventory & Management
  userProfilesData: HelpdeskUserProfilesResult | null;
  loadingUserProfiles: boolean;
  userProfilesError: string | null;
  userProfilesActionResult: any | null;
  userProfilesActionError: string | null;

  // Tab 1B: Full Hardware Inventory
  hardwareData: any | null;
  loadingHardware: boolean;
  hardwareError: string | null;

  // Tab 2: Network & VPN
  networkData: any | null;
  loadingNetwork: boolean;
  networkError: string | null;
  probeResult: any | null;
  probeError: string | null;
  netActionResult: any | null;

  // Tab 2C: Switch Port & Physical Network Path Locator (on-demand only)
  switchPortData: HelpdeskSwitchPortResult | null;
  loadingSwitchPort: boolean;
  switchPortError: string | null;

  // Tab 3: Printers & Spooler
  printerData: any | null;
  loadingPrinters: boolean;
  printerError: string | null;
  spoolerActionResult: any | null;

  // Tab 4: Event Viewer
  eventData: any | null;
  loadingEvents: boolean;
  eventError: string | null;

  // Tab 5: User Logins, Sessions & Power
  logonsData: any | null;
  loadingLogons: boolean;
  logonsError: string | null;
  powerResult: any | null;
  powerError: string | null;
  sessionActionResult: any | null;
  sessionActionError: string | null;

  // Tab 6: Updates, WSUS & System Info
  sysInfoData: any | null;
  loadingSysInfo: boolean;
  sysInfoError: string | null;
  updateStatusData: any | null;
  loadingUpdateStatus: boolean;
  updateStatusError: string | null;
  updateActionResult: any | null;
  updateActionError: string | null;

  // Tab 6B: Add / Remove Programs + Winget / MSI / EXE Remote Push
  programsData: any | null;
  loadingPrograms: boolean;
  programsError: string | null;
  programActionResult: any | null;
  programActionError: string | null;
  wingetUpgradesData: any | null;
  loadingWingetUpgrades: boolean;
  wingetUpgradesError: string | null;
  wingetSearchData: any | null;
  loadingWingetSearch: boolean;
  wingetSearchError: string | null;
  programDeployResult: any | null;
  programDeployError: string | null;

  // Tab 6C: Services, Startup, MSConfig & Environment Variables
  servicesStartupData: any | null;
  loadingServicesStartup: boolean;
  servicesStartupError: string | null;
  serviceStartupActionResult: any | null;
  serviceStartupActionError: string | null;
  msconfigEnvData: any | null;
  loadingMsconfigEnv: boolean;
  msconfigEnvError: string | null;

  // Tab 6D: Region, Time, Languages & Fonts
  regionFontsData: any | null;
  loadingRegionFonts: boolean;
  regionFontsError: string | null;
  regionFontsActionResult: any | null;
  regionFontsActionError: string | null;

  // Tab 6E: Firewall & Antivirus Protection
  securityAvData: any | null;
  loadingSecurityAv: boolean;
  securityAvError: string | null;
  securityAvActionResult: any | null;
  securityAvActionError: string | null;
  securityAvDisabledInSession: string[];

  // Tab 6E-Certs: Windows Certificates & PKI Store
  certificatesData: HelpdeskCertificatesListResult | null;
  loadingCertificates: boolean;
  certificatesError: string | null;
  certActionResult: any | null;
  certActionError: string | null;

  // Tab 6F: Web Browser History (On-demand, RBAC Super Admin default only)
  browserHistoryData: HelpdeskBrowserHistoryResult | null;
  loadingBrowserHistory: boolean;
  browserHistoryError: string | null;
  browserHistoryHoursBack: number;

  // Tab 6G: Remote Browser Management (Installed browsers, Proxy, Homepage, Bookmarks backup, Cookies & Cache — NO history)
  browserManageData: HelpdeskBrowserManageInspectResult | null;
  loadingBrowserManage: boolean;
  browserManageError: string | null;
  browserManageActionResult: any | null;
  browserManageActionError: string | null;

  // Tab 6H: Windows Credential Manager (Zero-Password Metadata + Targeted Cleanup)
  credentialsData: HelpdeskCredentialsInspectResult | null;
  loadingCredentials: boolean;
  credentialsError: string | null;
  credentialsActionResult: HelpdeskCredentialActionResult | null;
  credentialsActionError: string | null;

  // Tab 1B / Disk, Drives, Shared Folders, Temp & Recycle Bin
  tempScanData: any | null;
  loadingTempScan: boolean;
  tempError: string | null;
  tempCleanResult: any | null;
  recycleBinCleanResult: any | null;
  recycleBinError: string | null;
  gpoData: any | null;
  loadingGpo: boolean;
  gpoError: string | null;
  gpupdateResult: any | null;
  diskHealthData: any | null;
  loadingDiskHealth: boolean;
  diskHealthError: string | null;
  repairResult: any | null;
  repairError: string | null;

  // Tab 8: Battery & Domain Account
  batteryData: any | null;
  loadingBattery: boolean;
  batteryError: string | null;
  domainQueryUser: string;
  domainUserData: any | null;
  loadingDomainUser: boolean;
  domainUserError: string | null;

  // Diagnostics Tab (Configurable 15-Check Troubleshooter & System Reliability Monitor)
  diagnosticsData: any | null;
  loadingDiagnostics: boolean;
  diagnosticsError: string | null;
  diagnosticsSelectedChecks: HelpdeskDiagnosticCheckId[];
  reliabilityData: HelpdeskReliabilityMonitorData | null;
  loadingReliability: boolean;
  reliabilityError: string | null;
  reliabilityDays: number;

  // Command Prompt & PowerShell Remote Execution Tab (On-demand only)
  commandShellSelectedShell: HelpdeskRemoteShellType;
  commandShellSelectedContext: HelpdeskRemoteExecutionContext;
  commandShellWorkingDir: string;
  commandShellTimeoutSec: number;
  commandShellHistory: HelpdeskRemoteCommandHistoryItem[];
  runningCommandShell: boolean;
  commandShellError: string | null;
}

function createInitialHelpdeskRamState(ownerUserId: string | null = null): HelpdeskRamState {
  return {
    ownerUserId,
    targetIp: '',
    protocol: 'auto',
    customPort: '',
    username: '',
    password: '',
    jeaConfigName: '',
    showAdvancedConn: false,
    activeSubTab: 'health',
    prefetchProgress: null,
    rateLimit: null,
    jeaTemplates: null,

    healthData: null,
    loadingHealth: false,
    healthError: null,
    healthBlockedByException: false,
    processSearch: '',
    processSort: 'cpu',
    processSortDir: 'desc',
    processPage: 1,
    donutMetric: 'cpu',
    selectedProcessPid: null,
    processActionNotice: null,

    sharesData: null,
    loadingShares: false,
    sharesError: null,
    shareActionResult: null,

    virtualMemoryData: null,
    loadingVirtualMemory: false,
    virtualMemoryError: null,
    virtualMemoryActionResult: null,
    virtualMemoryActionError: null,

    userProfilesData: null,
    loadingUserProfiles: false,
    userProfilesError: null,
    userProfilesActionResult: null,
    userProfilesActionError: null,

    hardwareData: null,
    loadingHardware: false,
    hardwareError: null,

    networkData: null,
    loadingNetwork: false,
    networkError: null,
    probeResult: null,
    probeError: null,
    netActionResult: null,

    switchPortData: null,
    loadingSwitchPort: false,
    switchPortError: null,

    printerData: null,
    loadingPrinters: false,
    printerError: null,
    spoolerActionResult: null,

    eventData: null,
    loadingEvents: false,
    eventError: null,

    logonsData: null,
    loadingLogons: false,
    logonsError: null,
    powerResult: null,
    powerError: null,
    sessionActionResult: null,
    sessionActionError: null,

    sysInfoData: null,
    loadingSysInfo: false,
    sysInfoError: null,
    updateStatusData: null,
    loadingUpdateStatus: false,
    updateStatusError: null,
    updateActionResult: null,
    updateActionError: null,

    programsData: null,
    loadingPrograms: false,
    programsError: null,
    programActionResult: null,
    programActionError: null,
    wingetUpgradesData: null,
    loadingWingetUpgrades: false,
    wingetUpgradesError: null,
    wingetSearchData: null,
    loadingWingetSearch: false,
    wingetSearchError: null,
    programDeployResult: null,
    programDeployError: null,

    servicesStartupData: null,
    loadingServicesStartup: false,
    servicesStartupError: null,
    serviceStartupActionResult: null,
    serviceStartupActionError: null,
    msconfigEnvData: null,
    loadingMsconfigEnv: false,
    msconfigEnvError: null,

    regionFontsData: null,
    loadingRegionFonts: false,
    regionFontsError: null,
    regionFontsActionResult: null,
    regionFontsActionError: null,

    securityAvData: null,
    loadingSecurityAv: false,
    securityAvError: null,
    securityAvActionResult: null,
    securityAvActionError: null,
    securityAvDisabledInSession: [],

    certificatesData: null,
    loadingCertificates: false,
    certificatesError: null,
    certActionResult: null,
    certActionError: null,

    browserHistoryData: null,
    loadingBrowserHistory: false,
    browserHistoryError: null,
    browserHistoryHoursBack: 168,

    browserManageData: null,
    loadingBrowserManage: false,
    browserManageError: null,
    browserManageActionResult: null,
    browserManageActionError: null,

    credentialsData: null,
    loadingCredentials: false,
    credentialsError: null,
    credentialsActionResult: null,
    credentialsActionError: null,

    tempScanData: null,
    loadingTempScan: false,
    tempError: null,
    tempCleanResult: null,
    recycleBinCleanResult: null,
    recycleBinError: null,
    gpoData: null,
    loadingGpo: false,
    gpoError: null,
    gpupdateResult: null,
    diskHealthData: null,
    loadingDiskHealth: false,
    diskHealthError: null,
    repairResult: null,
    repairError: null,

    batteryData: null,
    loadingBattery: false,
    batteryError: null,
    domainQueryUser: '',
    domainUserData: null,
    loadingDomainUser: false,
    domainUserError: null,

    diagnosticsData: null,
    loadingDiagnostics: false,
    diagnosticsError: null,
    diagnosticsSelectedChecks: [...ALL_HELPDESK_DIAGNOSTIC_CHECKS],
    reliabilityData: null,
    loadingReliability: false,
    reliabilityError: null,
    reliabilityDays: 30,

    commandShellSelectedShell: 'powershell',
    commandShellSelectedContext: 'domain_admin',
    commandShellWorkingDir: '',
    commandShellTimeoutSec: 30,
    commandShellHistory: [],
    runningCommandShell: false,
    commandShellError: null,
  };
}

// Volatile JS RAM state only — NEVER persisted to localStorage, sessionStorage, cookies, or DB.
let ramState: HelpdeskRamState = createInitialHelpdeskRamState(null);
let activeRunId = 0;
const listeners = new Set<() => void>();

function emitChange(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {}
  });
}

export function getHelpdeskRamSnapshot(): HelpdeskRamState {
  return ramState;
}

export function subscribeHelpdeskRam(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function patchHelpdeskRamSnapshot(
  patch: Partial<HelpdeskRamState> | ((prev: HelpdeskRamState) => Partial<HelpdeskRamState>)
): void {
  const partial = typeof patch === 'function' ? patch(ramState) : patch;
  if (!partial || typeof partial !== 'object') return;
  let hasChanges = false;
  for (const key of Object.keys(partial) as (keyof HelpdeskRamState)[]) {
    if (!Object.is(ramState[key], partial[key])) {
      hasChanges = true;
      break;
    }
  }
  if (!hasChanges) return;
  ramState = { ...ramState, ...partial };
  emitChange();
}

export function bindHelpdeskRamOwner(userId: string | null | undefined): void {
  const nextOwner = userId ? String(userId) : null;
  if (!nextOwner) return;
  if (ramState.ownerUserId && ramState.ownerUserId !== nextOwner) {
    activeRunId += 1;
    ramState = createInitialHelpdeskRamState(nextOwner);
    emitChange();
    return;
  }
  if (ramState.ownerUserId !== nextOwner) {
    ramState = { ...ramState, ownerUserId: nextOwner };
    emitChange();
  }
}

export function stopHelpdeskPrefetch(): void {
  activeRunId += 1;
  if (ramState.prefetchProgress) {
    ramState = {
      ...ramState,
      prefetchProgress: null,
      loadingHealth: false,
      loadingShares: false,
      loadingTempScan: false,
      loadingVirtualMemory: false,
      loadingUserProfiles: false,
      loadingHardware: false,
      loadingNetwork: false,
      loadingSwitchPort: false,
      loadingPrinters: false,
      loadingEvents: false,
      loadingLogons: false,
      loadingSysInfo: false,
      loadingUpdateStatus: false,
      loadingPrograms: false,
      loadingServicesStartup: false,
      loadingMsconfigEnv: false,
      loadingRegionFonts: false,
      loadingSecurityAv: false,
      loadingCertificates: false,
      loadingBrowserHistory: false,
      loadingBrowserManage: false,
      loadingGpo: false,
      loadingDomainUser: false,
      loadingDiskHealth: false,
      loadingBattery: false,
      loadingReliability: false,
      runningCommandShell: false,
    };
    emitChange();
  }
}

export function wipeHelpdeskRamSession(): void {
  activeRunId += 1;
  const keepOwner = ramState.ownerUserId;
  const keepRateLimit = ramState.rateLimit;
  const keepJeaTemplates = ramState.jeaTemplates;
  ramState = {
    ...createInitialHelpdeskRamState(keepOwner),
    rateLimit: keepRateLimit,
    jeaTemplates: keepJeaTemplates,
  };
  emitChange();
}

export function wipeHelpdeskRamOnLogout(): void {
  activeRunId += 1;
  ramState = createInitialHelpdeskRamState(null);
  emitChange();
}

function notifyAuditUpdated(): void {
  try {
    window.dispatchEvent(new CustomEvent('nettopology_audit_log_updated'));
  } catch {}
}

export async function runHelpdeskSequentialConnect(options: {
  payload: HelpdeskConnectionPayload;
  isEn: boolean;
  canViewEventViewer: boolean;
  allowedSubTabs?: Partial<Record<HelpdeskSubTab, boolean>>;
  eventChannel: 'All' | 'System' | 'Application';
  eventHoursBack: number;
  eventSeverityMode: 'all' | 'critical_error';
  logonsHoursBack: number;
  onNetworkLoaded?: (data: any) => void;
}): Promise<boolean> {
  const {
    payload,
    isEn,
    canViewEventViewer,
    allowedSubTabs,
    eventChannel,
    eventHoursBack,
    eventSeverityMode,
    logonsHoursBack,
    onNetworkLoaded,
  } = options;
  const runId = ++activeRunId;
  const isCancelled = () => activeRunId !== runId;

  // Clear previous host snapshots before sequentially loading from Tab 1
  patchHelpdeskRamSnapshot({
    healthData: null,
    healthError: null,
    loadingHealth: false,
    processPage: 1,
    selectedProcessPid: null,
    processActionNotice: null,
    sharesData: null,
    sharesError: null,
    loadingShares: false,
    shareActionResult: null,
    virtualMemoryData: null,
    loadingVirtualMemory: false,
    virtualMemoryError: null,
    virtualMemoryActionResult: null,
    virtualMemoryActionError: null,
    userProfilesData: null,
    loadingUserProfiles: false,
    userProfilesError: null,
    userProfilesActionResult: null,
    userProfilesActionError: null,
    hardwareData: null,
    loadingHardware: false,
    hardwareError: null,
    networkData: null,
    networkError: null,
    loadingNetwork: false,
    probeResult: null,
    probeError: null,
    netActionResult: null,
    switchPortData: null,
    loadingSwitchPort: false,
    switchPortError: null,
    printerData: null,
    printerError: null,
    loadingPrinters: false,
    spoolerActionResult: null,
    eventData: null,
    eventError: null,
    loadingEvents: false,
    logonsData: null,
    logonsError: null,
    loadingLogons: false,
    powerResult: null,
    powerError: null,
    sessionActionResult: null,
    sessionActionError: null,
    sysInfoData: null,
    sysInfoError: null,
    loadingSysInfo: false,
    updateStatusData: null,
    updateStatusError: null,
    loadingUpdateStatus: false,
    updateActionResult: null,
    updateActionError: null,
    programsData: null,
    loadingPrograms: false,
    programsError: null,
    programActionResult: null,
    programActionError: null,
    servicesStartupData: null,
    loadingServicesStartup: false,
    servicesStartupError: null,
    serviceStartupActionResult: null,
    serviceStartupActionError: null,
    msconfigEnvData: null,
    loadingMsconfigEnv: false,
    msconfigEnvError: null,
    regionFontsData: null,
    loadingRegionFonts: false,
    regionFontsError: null,
    regionFontsActionResult: null,
    regionFontsActionError: null,
    certificatesData: null,
    loadingCertificates: false,
    certificatesError: null,
    certActionResult: null,
    certActionError: null,
    browserHistoryData: null,
    loadingBrowserHistory: false,
    browserHistoryError: null,
    browserManageData: null,
    loadingBrowserManage: false,
    browserManageError: null,
    browserManageActionResult: null,
    browserManageActionError: null,
    credentialsData: null,
    loadingCredentials: false,
    credentialsError: null,
    credentialsActionResult: null,
    credentialsActionError: null,
    tempScanData: null,
    tempError: null,
    loadingTempScan: false,
    tempCleanResult: null,
    recycleBinCleanResult: null,
    recycleBinError: null,
    gpoData: null,
    gpoError: null,
    loadingGpo: false,
    gpupdateResult: null,
    diskHealthData: null,
    diskHealthError: null,
    loadingDiskHealth: false,
    repairResult: null,
    repairError: null,
    batteryData: null,
    batteryError: null,
    loadingBattery: false,
    domainUserData: null,
    domainUserError: null,
    diagnosticsData: null,
    loadingDiagnostics: false,
    diagnosticsError: null,
    reliabilityData: null,
    commandShellHistory: [],
    runningCommandShell: false,
    commandShellError: null,
    loadingReliability: false,
    reliabilityError: null,
  });

  const steps: Array<{
    id: HelpdeskSubTab;
    labelEn: string;
    labelFa: string;
    concurrent?: boolean;
    run: () => Promise<boolean>;
  }> = [
    {
      id: 'health',
      labelEn: 'Health & Safe Process Control',
      labelFa: 'سلامت سیستم و کنترل پروسس‌ها',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingHealth: true, healthError: null, healthBlockedByException: false });
        try {
          const res = await fetchHelpdeskEndpointHealth(payload);
          if (isCancelled()) return false;
          patchHelpdeskRamSnapshot({
            healthData: res.data,
            loadingHealth: false,
            healthBlockedByException: false,
            ...(res.rateLimit ? { rateLimit: res.rateLimit } : {}),
          });
        } catch (err: any) {
          if (!isCancelled()) {
            const msg = isEn ? (err?.message || 'Failed to inspect endpoint.') : (err?.errorFa || err?.message || 'خطا در اتصال و دریافت وضعیت سیستم.');
            patchHelpdeskRamSnapshot({
              healthData: null,
              loadingHealth: false,
              healthError: msg,
              healthBlockedByException: Boolean(err?.blockedByException),
            });
          }
          return false;
        }
        return true;
      },
    },
    {
      id: 'logins',
      labelEn: 'User Logins, Sessions & Power',
      labelFa: 'ورود کاربران، نشست و پاور',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingLogons: true, logonsError: null });
        try {
          const res = await fetchHelpdeskEndpointLogons({
            ...payload,
            hoursBack: logonsHoursBack,
            maxEvents: 2000,
          });
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              logonsData: res.data,
              loadingLogons: false,
              ...(res.rateLimit ? { rateLimit: res.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              logonsData: null,
              loadingLogons: false,
              logonsError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect workstation user logins & active sessions.'
                  : 'خطا در دریافت گزارش ورود کاربران و نشست‌های فعال سیستم.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'disks_shares',
      labelEn: 'Disk, Drives, Shared Folders & Recycle Bin',
      labelFa: 'دیسک، درایوها، پوشه‌های اشتراکی و سطل زباله',
      run: async () => {
        if (isCancelled()) return false;
        patchHelpdeskRamSnapshot({ loadingShares: true, sharesError: null });
        try {
          const sharesRes = await fetchHelpdeskEndpointShares(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              sharesData: sharesRes.data,
              loadingShares: false,
              ...(sharesRes.rateLimit ? { rateLimit: sharesRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              sharesData: null,
              loadingShares: false,
              sharesError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect mapped network shares.'
                  : 'خطا در دریافت لیست پوشه‌های اشتراکی مپ‌شده کاربر.'),
            });
          }
        }
        if (isCancelled()) return true;
        patchHelpdeskRamSnapshot({ loadingTempScan: true, tempError: null });
        try {
          const tempRes = await scanHelpdeskTemp(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              tempScanData: tempRes.data,
              loadingTempScan: false,
              ...(tempRes.rateLimit ? { rateLimit: tempRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              tempScanData: null,
              loadingTempScan: false,
              tempError:
                err?.message ||
                (isEn
                  ? 'Failed to scan endpoint Temp & Recycle Bin.'
                  : 'خطا در اسکن پوشه‌های Temp و سطل زباله سیستم کاربر.'),
            });
          }
        }
        if (isCancelled()) return true;
        patchHelpdeskRamSnapshot({ loadingVirtualMemory: true, virtualMemoryError: null });
        try {
          const vmRes = await fetchHelpdeskVirtualMemory(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              virtualMemoryData: vmRes.data,
              loadingVirtualMemory: false,
              ...(vmRes.rateLimit ? { rateLimit: vmRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              virtualMemoryData: null,
              loadingVirtualMemory: false,
              virtualMemoryError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect virtual memory (Pagefile / Swap).'
                  : 'خطا در دریافت وضعیت حافظه مجازی (Pagefile / Swap).'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'user_profiles',
      labelEn: 'User Profiles & Disk Footprint',
      labelFa: 'پروفایل‌های کاربران و حجم دیسک',
      concurrent: true,
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingUserProfiles: true, userProfilesError: null });
        try {
          const profRes = await fetchHelpdeskUserProfiles(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              userProfilesData: profRes.data,
              loadingUserProfiles: false,
              ...(profRes.rateLimit ? { rateLimit: profRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              userProfilesData: null,
              loadingUserProfiles: false,
              userProfilesError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect workstation user profiles.'
                  : 'خطا در دریافت لیست پروفایل‌های کاربران و حجم آن‌ها.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'hardware',
      labelEn: 'Hardware & Peripherals',
      labelFa: 'سخت‌افزار و تجهیزات متصل',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingHardware: true, hardwareError: null });
        try {
          const hwRes = await fetchHelpdeskHardwareInventory(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              hardwareData: hwRes.data,
              loadingHardware: false,
              ...(hwRes.rateLimit ? { rateLimit: hwRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              hardwareData: null,
              loadingHardware: false,
              hardwareError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect hardware inventory.'
                  : 'خطا در دریافت مشخصات کامل سخت‌افزاری سیستم کاربر.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'network',
      labelEn: 'Network, VPN, Hosts & Routing',
      labelFa: 'شبکه، VPN، Hosts و روتینگ',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingNetwork: true, networkError: null });
        try {
          const res = await fetchHelpdeskNetworkSnapshot(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              networkData: res.data,
              loadingNetwork: false,
              ...(res.rateLimit ? { rateLimit: res.rateLimit } : {}),
            });
            onNetworkLoaded?.(res.data);
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              networkData: null,
              loadingNetwork: false,
              networkError:
                err?.message ||
                (isEn ? 'Failed to inspect endpoint network.' : 'خطا در دریافت اطلاعات شبکه سیستم کاربر.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'printers',
      labelEn: 'Printers & Print Spooler',
      labelFa: 'پرینترها و Spooler',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingPrinters: true, printerError: null });
        try {
          const res = await fetchHelpdeskPrinterStatus(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              printerData: res.data,
              loadingPrinters: false,
              ...(res.rateLimit ? { rateLimit: res.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              printerData: null,
              loadingPrinters: false,
              printerError:
                err?.message ||
                (isEn ? 'Failed to inspect printers.' : 'خطا در دریافت وضعیت پرینترها و Spooler.'),
            });
          }
        }
        return true;
      },
    },
    ...(canViewEventViewer
      ? [
          {
            id: 'events' as HelpdeskSubTab,
            labelEn: 'Event Viewer Diagnostics',
            labelFa: 'تحلیل خطاهای Event Viewer',
            run: async () => {
              patchHelpdeskRamSnapshot({ loadingEvents: true, eventError: null });
              try {
                const res = await fetchHelpdeskEventLogs({
                  ...payload,
                  channel: eventChannel,
                  hoursBack: eventHoursBack,
                  maxEvents: 50,
                  severity: eventSeverityMode,
                });
                if (!isCancelled()) {
                  patchHelpdeskRamSnapshot({
                    eventData: res.data,
                    loadingEvents: false,
                    ...(res.rateLimit ? { rateLimit: res.rateLimit } : {}),
                  });
                }
              } catch (err: any) {
                if (!isCancelled()) {
                  patchHelpdeskRamSnapshot({
                    eventData: null,
                    loadingEvents: false,
                    eventError:
                      err?.message ||
                      (isEn
                        ? 'Failed to read endpoint Event Viewer logs.'
                        : 'خطا در خواندن لاگ‌های Event Viewer سیستم کاربر.'),
                  });
                }
              }
              return true;
            },
          },
        ]
      : []),
    {
      id: 'programs',
      labelEn: 'Add / Remove Programs',
      labelFa: 'برنامه‌های نصب‌شده (Add / Remove)',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingPrograms: true, programsError: null });
        try {
          const progRes = await fetchHelpdeskPrograms(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              programsData: progRes.data,
              loadingPrograms: false,
              ...(progRes.rateLimit ? { rateLimit: progRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              programsData: null,
              loadingPrograms: false,
              programsError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect installed applications.'
                  : 'خطا در دریافت لیست برنامه‌های نصب‌شده سیستم کاربر.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'region_fonts',
      labelEn: 'Region & Fonts',
      labelFa: 'ریجن و فونت',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingRegionFonts: true, regionFontsError: null });
        try {
          const rfRes = await fetchHelpdeskRegionAndFonts(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              regionFontsData: rfRes.data,
              loadingRegionFonts: false,
              ...(rfRes.rateLimit ? { rateLimit: rfRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              regionFontsData: null,
              loadingRegionFonts: false,
              regionFontsError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect region, time, languages and fonts.'
                  : 'خطا در دریافت تنظیمات زمان، زبان و فونت‌های سیستم کاربر.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'security_av',
      labelEn: 'Firewall & Antivirus',
      labelFa: 'فایروال و آنتی‌ویروس',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingSecurityAv: true, securityAvError: null });
        try {
          const saRes = await fetchHelpdeskSecurityAndAv(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              securityAvData: saRes.data,
              loadingSecurityAv: false,
              ...(saRes.rateLimit ? { rateLimit: saRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              securityAvData: null,
              loadingSecurityAv: false,
              securityAvError:
                (isEn ? err?.message : err?.errorFa || err?.message) ||
                (isEn
                  ? 'Failed to inspect endpoint firewall and antivirus status.'
                  : 'خطا در دریافت وضعیت فایروال و آنتی‌ویروس سیستم کاربر.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'certificates',
      labelEn: 'Certificates & PKI Store',
      labelFa: 'گواهی‌نامه‌های سیستم (PKI)',
      concurrent: true,
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingCertificates: true, certificatesError: null });
        try {
          const certRes = await fetchHelpdeskCertificates(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              certificatesData: certRes.data,
              loadingCertificates: false,
              ...(certRes.rateLimit ? { rateLimit: certRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              certificatesData: null,
              loadingCertificates: false,
              certificatesError:
                (isEn ? err?.message : err?.errorFa || err?.message) ||
                (isEn
                  ? 'Failed to inspect endpoint certificates.'
                  : 'خطا در دریافت لیست گواهی‌نامه‌های سیستم کاربر.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'maintenance',
      labelEn: 'System Repair, GPO & AD Members',
      labelFa: 'تعمیر سیستم، GPO و اعضای AD',
      run: async () => {
        if (isCancelled()) return true;
        patchHelpdeskRamSnapshot({ loadingGpo: true, gpoError: null });
        let detectedGpoUser = '';
        try {
          const gpoRes = await fetchHelpdeskGpoStatus(payload);
          if (!isCancelled()) {
            detectedGpoUser = String(gpoRes.data?.loggedInUser || '').trim();
            patchHelpdeskRamSnapshot({
              gpoData: gpoRes.data,
              loadingGpo: false,
              ...(gpoRes.rateLimit ? { rateLimit: gpoRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              gpoData: null,
              loadingGpo: false,
              gpoError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect Group Policy status.'
                  : 'خطا در دریافت وضعیت Group Policy سیستم کاربر.'),
            });
          }
        }
        if (isCancelled()) return true;
        const rawActiveUser = String(
          detectedGpoUser ||
            ramState.healthData?.loggedInUser ||
            ramState.logonsData?.loggedInUser ||
            ramState.diagnosticsData?.loggedInUser ||
            ''
        ).trim();
        const shortAdUser = rawActiveUser
          .replace(/^.*\\/, '')
          .split('@')[0]
          .trim();
        if (shortAdUser) {
          patchHelpdeskRamSnapshot({
            domainQueryUser: shortAdUser,
            loadingDomainUser: true,
            domainUserError: null,
          });
          try {
            const adRes = await inspectHelpdeskDomainUser({ ...payload, domainUsername: shortAdUser });
            if (!isCancelled()) {
              patchHelpdeskRamSnapshot({
                domainUserData: adRes.data,
                loadingDomainUser: false,
                ...(adRes.rateLimit ? { rateLimit: adRes.rateLimit } : {}),
              });
            }
          } catch (err: any) {
            if (!isCancelled()) {
              patchHelpdeskRamSnapshot({
                domainUserData: null,
                loadingDomainUser: false,
                domainUserError:
                  (isEn ? err?.message : err?.errorFa || err?.message) ||
                  (isEn ? 'Domain user lookup failed.' : 'استعلام وضعیت اکانت دامین با خطا مواجه شد.'),
              });
            }
          }
        }
        if (isCancelled()) return true;
        patchHelpdeskRamSnapshot({ loadingDiskHealth: true, diskHealthError: null });
        try {
          const diskRes = await fetchHelpdeskDiskHealth(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              diskHealthData: diskRes.data,
              loadingDiskHealth: false,
              ...(diskRes.rateLimit ? { rateLimit: diskRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              diskHealthData: null,
              loadingDiskHealth: false,
              diskHealthError:
                err?.message ||
                (isEn ? 'Failed to inspect disk media types.' : 'خطا در شناسایی نوع دیسک‌ها (HDD/SSD).'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'hardware_domain',
      labelEn: 'Battery Health Report',
      labelFa: 'گزارش سلامت باتری',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingBattery: true, batteryError: null });
        try {
          const batRes = await fetchHelpdeskBatteryReport(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              batteryData: batRes.data,
              loadingBattery: false,
              ...(batRes.rateLimit ? { rateLimit: batRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              batteryData: null,
              loadingBattery: false,
              batteryError:
                err?.message ||
                (isEn ? 'Failed to generate battery health report.' : 'خطا در دریافت گزارش سلامت باتری.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'services_startup',
      labelEn: 'Services, Startup, MSConfig & Env Vars',
      labelFa: 'سرویس‌ها، استارت‌آپ، MSConfig و متغیرهای محیطی',
      run: async () => {
        patchHelpdeskRamSnapshot({
          loadingServicesStartup: true,
          servicesStartupError: null,
          loadingMsconfigEnv: true,
          msconfigEnvError: null,
        });
        try {
          const svcRes = await fetchHelpdeskServicesAndStartup(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              servicesStartupData: svcRes.data,
              loadingServicesStartup: false,
              ...(svcRes.rateLimit ? { rateLimit: svcRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              servicesStartupData: null,
              loadingServicesStartup: false,
              servicesStartupError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect Windows services and startup programs.'
                  : 'خطا در دریافت لیست سرویس‌ها و برنامه‌های استارت‌آپ سیستم کاربر.'),
            });
          }
        }
        if (isCancelled()) return true;
        try {
          const msRes = await fetchHelpdeskMsconfigAndEnv(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              msconfigEnvData: msRes.data,
              loadingMsconfigEnv: false,
              ...(msRes.rateLimit ? { rateLimit: msRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              msconfigEnvData: null,
              loadingMsconfigEnv: false,
              msconfigEnvError:
                (isEn ? err?.message : err?.errorFa || err?.message) ||
                (isEn
                  ? 'Failed to inspect MSConfig boot options and environment variables.'
                  : 'خطا در دریافت تنظیمات MSConfig و متغیرهای محیطی سیستم کاربر.'),
            });
          }
        }
        return true;
      },
    },
    {
      id: 'updates',
      labelEn: 'Updates, WSUS & System Info',
      labelFa: 'آپدیت ویندوز، WSUS و مشخصات سیستم',
      run: async () => {
        patchHelpdeskRamSnapshot({ loadingSysInfo: true, sysInfoError: null });
        try {
          const sysRes = await fetchHelpdeskSystemInfo(payload);
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              sysInfoData: sysRes.data,
              loadingSysInfo: false,
              ...(sysRes.rateLimit ? { rateLimit: sysRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              sysInfoData: null,
              loadingSysInfo: false,
              sysInfoError:
                err?.message ||
                (isEn
                  ? 'Failed to collect detailed system info and updates.'
                  : 'خطا در دریافت مشخصات سیستم و لیست آپدیت‌ها.'),
            });
          }
        }
        if (isCancelled()) return true;
        patchHelpdeskRamSnapshot({ loadingUpdateStatus: true, updateStatusError: null });
        try {
          const updRes = await fetchHelpdeskUpdateStatus({
            ...payload,
            sourceMode: 'auto',
            withOnlineScan: true,
          });
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              updateStatusData: updRes.data,
              loadingUpdateStatus: false,
              ...(updRes.rateLimit ? { rateLimit: updRes.rateLimit } : {}),
            });
          }
        } catch (err: any) {
          if (!isCancelled()) {
            patchHelpdeskRamSnapshot({
              updateStatusData: null,
              loadingUpdateStatus: false,
              updateStatusError:
                err?.message ||
                (isEn
                  ? 'Failed to inspect Windows Update & WSUS policy.'
                  : 'خطا در بررسی وضعیت Windows Update و پالیسی WSUS.'),
            });
          }
        }
        return true;
      },
    },
  ];

  const activeSteps = allowedSubTabs
    ? steps.filter((st) => allowedSubTabs[st.id] !== false)
    : steps;

  if (activeSteps.length === 0) {
    patchHelpdeskRamSnapshot({ prefetchProgress: null });
    return true;
  }

  const backgroundTasks: Array<{
    id: HelpdeskSubTab;
    labelEn: string;
    labelFa: string;
    settled: boolean;
    promise: Promise<boolean>;
  }> = [];

  for (let i = 0; i < activeSteps.length; i++) {
    if (isCancelled()) return false;
    const st = activeSteps[i];
    patchHelpdeskRamSnapshot({
      prefetchProgress: {
        active: true,
        step: i + 1,
        total: activeSteps.length,
        currentTab: st.id,
        labelEn: st.labelEn,
        labelFa: st.labelFa,
      },
    });
    if (st.concurrent) {
      // Launch long-running step (e.g. User Profiles disk scan) concurrently in the background
      // so subsequent tabs continue fetching immediately without stalling.
      const bgEntry = {
        id: st.id,
        labelEn: st.labelEn,
        labelFa: st.labelFa,
        settled: false,
        promise: Promise.resolve(true),
      };
      bgEntry.promise = st
        .run()
        .catch(() => true)
        .finally(() => {
          bgEntry.settled = true;
        });
      backgroundTasks.push(bgEntry);
      continue;
    }
    const ok = await st.run();
    if (isCancelled()) return false;
    // If Tab 1 initial auth/connectivity failed, stop so we do not trigger AD account lockout retries
    if (i === 0 && !ok) {
      patchHelpdeskRamSnapshot({ prefetchProgress: null });
      notifyAuditUpdated();
      return false;
    }
  }

  const pendingBg = backgroundTasks.filter((t) => !t.settled);
  if (pendingBg.length > 0 && !isCancelled()) {
    patchHelpdeskRamSnapshot({
      prefetchProgress: {
        active: true,
        step: activeSteps.length,
        total: activeSteps.length,
        currentTab: pendingBg[0].id,
        labelEn: pendingBg[0].labelEn,
        labelFa: pendingBg[0].labelFa,
      },
    });
    await Promise.allSettled(pendingBg.map((t) => t.promise));
  }

  if (!isCancelled()) {
    patchHelpdeskRamSnapshot({ prefetchProgress: null });
    notifyAuditUpdated();
    return true;
  }
  return false;
}
