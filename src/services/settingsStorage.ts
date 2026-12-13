import {
  DeviceGroup,
  ActiveDirectoryConfig,
  AccessPolicy,
  ADTestResult,
  LocalUser,
  LocalGroup,
  ADSecurityGroup,
  ADUser,
  CustomTopologyStickyNote,
  PanelGeneralSettings
} from '../types';
import {
  canUserViewSessionRecordings,
  canUserManageSessionRecordingSettings,
  isUserDomainAdmin,
} from '../utils/rbac';

export const STORAGE_KEYS = {
  DEVICE_GROUPS: 'nettopology_device_groups_v1',
  AD_CONFIG: 'nettopology_ad_config_v1',
  ACCESS_POLICIES: 'nettopology_access_policies_v1',
  ACTIVE_SIMULATED_ROLE: 'nettopology_simulated_role_v1',
  LOCAL_USERS: 'nettopology_local_users_v1',
  LOCAL_GROUPS: 'nettopology_local_groups_v1',
  DEVICE_STICKY_NOTES: 'nettopology_device_sticky_notes_v1',
  GENERAL_SETTINGS: 'nettopology_general_settings_v1',
  LOGIN_VISUAL_MODE: 'nettopology_login_visual_mode_v1',
  LOGIN_ANIMATION_TYPE: 'nettopology_login_anim_type_v1',
  LOGIN_IMAGE_MODE: 'nettopology_login_image_mode_v1',
  LOGIN_SELECTED_IMAGE_ID: 'nettopology_login_selected_image_id_v1',
  LOGIN_ACTIVE_IMAGE_CACHE: 'nettopology_login_active_image_cache_v1',
};

// Initial Seed: Local Groups
export const DEFAULT_LOCAL_GROUPS: LocalGroup[] = [
  {
    id: 'group-admin',
    name: 'مدیران ارشد سیستم (Administrators)',
    description: 'دسترسی کامل و تام به تمام تجهیزات، رایت مموری و تنظیمات امنیتی',
    color: 'indigo',
    memberUserIds: ['admin'],
    createdAt: '2026-03-01 08:00:00',
    updatedAt: '2026-03-09 12:00:00',
    isBuiltin: true,
  },
  {
    id: 'group-helpdesk-ops',
    name: 'تیم هلپ‌دسک و پشتیبانی کاربر (Helpdesk Operators)',
    description: 'مدیریت پورت‌های کلاینت، تغییر ویلن‌ها، نام‌گذاری پورت و پورت‌سکیوریتی',
    color: 'amber',
    memberUserIds: ['helpdesk_local'],
    createdAt: '2026-03-01 08:30:00',
    updatedAt: '2026-03-09 14:00:00',
    isBuiltin: false,
  },
  {
    id: 'group-noc',
    name: 'مرکز عملیات شبکه (NOC Monitoring)',
    description: 'پایش مستمر وضعیت ترافیک، هشدارها، تلمتری و اسکنر همسایگی (Read-Only)',
    color: 'cyan',
    memberUserIds: ['noc_local'],
    createdAt: '2026-03-02 09:15:00',
    updatedAt: '2026-03-09 14:30:00',
    isBuiltin: false,
  },
  {
    id: 'group-field',
    name: 'تکنسین‌های میدانی (Field Technicians)',
    description: 'کارشناسان اعزام در محل جهت کابل‌کشی، بررسی پورت‌های فیزیکی و ریست سوئیچ',
    color: 'emerald',
    memberUserIds: ['field_tech'],
    createdAt: '2026-03-03 10:00:00',
    updatedAt: '2026-03-09 15:00:00',
    isBuiltin: false,
  },
];

// Initial Seed: Local Users
export const DEFAULT_LOCAL_USERS: LocalUser[] = [
  {
    id: 'admin',
    username: 'admin',
    fullName: 'مدیر ارشد شبکه (Network Administrator)',
    email: 'admin@nettopology.internal',
    status: 'active',
    role: 'Super Administrator',
    groupIds: ['group-admin'],
    createdAt: '2026-01-01 00:00:00',
    lastLogin: '2026-09-09 17:15:00',
    isBuiltin: true,
  },
];

// Backward-compatibility export
export const LOCAL_USERS: LocalUser[] = DEFAULT_LOCAL_USERS;


// Initial Seed: Device Groups (Including Helpdesk as explicitly requested)
export const DEFAULT_DEVICE_GROUPS: DeviceGroup[] = [
  {
    id: 'group-helpdesk',
    name: 'هلپ دسک (Helpdesk Support)',
    description: 'تجهیزات و سوئیچ‌های دسترسی کلاینت‌ها، تلفن‌های VoIP و استقرار روزانه تیم پشتیبانی',
    color: 'amber',
    icon: 'Headphones',
    deviceIds: ['dev-dist-bldg-a', 'dev-access-bldg-b'],
    createdAt: '2026-03-01 08:30:00',
    updatedAt: '2026-03-09 14:20:00',
  },
  {
    id: 'group-core',
    name: 'زیرساخت هسته و دیتا سنتر (Core & DC)',
    description: 'سوئیچ‌های لایه هسته و روتر گیت‌وی اصلی دیتاسنتر و پیوندهای ۱۰ گیگابیت فیبر',
    color: 'indigo',
    icon: 'Server',
    deviceIds: ['dev-core-01', 'dev-router-gw'],
    createdAt: '2026-03-01 08:30:00',
    updatedAt: '2026-03-09 14:20:00',
  },
  {
    id: 'group-branch',
    name: 'شعب و لایه دسترسی بی‌سیم (Branch & Wireless)',
    description: 'اکسس‌پوینت‌های اداری، تجهیزات وای‌فای و سوئیچ‌های ساختمانی بلوک B',
    color: 'cyan',
    icon: 'Wifi',
    deviceIds: ['dev-dist-bldg-b', 'dev-ap-bldg-a'],
    createdAt: '2026-03-02 11:00:00',
    updatedAt: '2026-03-09 15:00:00',
  },
];

// Clean Initial State: Active Directory Config & Synced Objects (Authoritative in PostgreSQL)
export const DEFAULT_AD_CONFIG: ActiveDirectoryConfig = {
  enabled: false,
  server: '',
  port: 389,
  useSsl: false,
  domain: '',
  baseDn: '',
  bindUser: '',
  bindPassword: '',
  userSearchBase: '',
  groupSearchBase: '',
  lastSyncStatus: 'idle',
  lastSyncMessage: '',
  lastSyncTime: null,
  syncedGroups: [],
  syncedUsers: [],
};

// Initial Seed: Granular Access Policies (RBAC)
export const DEFAULT_ACCESS_POLICIES: AccessPolicy[] = [
  {
    id: 'policy-helpdesk',
    name: 'سطح دسترسی تیم هلپ‌دسک (Helpdesk Operator Policy)',
    description: 'دسترسی محدود به سوئیچ‌های گروه هلپ‌دسک جهت تغییر ویلن، دیسکریپشن و بازنشانی پورت‌ها بدون دسترسی به کنسول CLI یا خاموش کردن پورت‌های حساس',
    isBuiltin: true,
    priority: 10,
    subjectType: 'ad_group',
    subjectId: 'CN=Helpdesk-Admins,OU=SecurityGroups,DC=corp,DC=internal',
    subjectName: 'Helpdesk-Admins (اکتیو دایرکتوری)',
    targetScope: 'groups',
    targetGroupIds: ['group-helpdesk'],
    targetDeviceIds: [],
    // Page Access
    canViewHomeDashboard: true,
    canViewDashboard: true,
    canViewTopology: true,
    canViewDevices: true,
    canViewPorts: true,
    canViewScanner: false,
    canViewTemplates: false,
    canViewSettings: false,
    canViewServers: false,
    canViewLogs: false,
    canCheckUpdate: false,
    canPerformUpdate: false,
    // Device & Port Actions (Cisco)
    terminalAccess: 'none',            // No CLI access
    canToggleAdminStatus: false,        // Cannot shutdown core ports
    canChangeVlan: true,                // CAN assign VLAN
    canEditDescription: true,           // CAN edit port description
    canTogglePortSecurity: true,        // CAN inspect/enable port security
    canWriteMemory: false,              // Cannot write NVRAM
    // MikroTik RouterOS
    mikrotikTerminalAccess: 'none',
    canMikrotikToggleInterface: false,
    canMikrotikBridgeVlan: true,
    canMikrotikComment: true,
    canMikrotikIpPool: false,
    canMikrotikFirewall: false,
    canMikrotikBackup: false,
    canMikrotikSafeMode: true,
    // Generic & Linux
    genericTerminalAccess: 'none',
    canGenericToggleLink: false,
    canGenericDiagnostics: true,
    canGenericConfigBackup: false,
    // Global
    canManageDevices: false,            // Cannot add/delete switch
    canApplyTemplates: false,           // Cannot push CLI templates
    canBatchOperate: false,             // Cannot execute mass bulk edits
    canExportBackup: false,             // Cannot export backup
    canImportBackup: false,             // Cannot import backup
    canExportSchematic: false,          // Cannot export visual schematic HTML
    // Licenses & Contracts RBAC
    canViewLicenses: true,
    canManageLicenses: false,
    canDeleteLicenses: false,
    canViewContracts: true,
    canManageContracts: false,
    canDeleteContracts: false,
    canViewSslCertificates: false,
    canManageSslCertificates: false,
    canAddSslCertificates: false,
    canEditSslCertificates: false,
    canDeleteSslCertificates: false,
    canCheckSslCertificates: false,
    targetSslScope: 'all',
    targetSslIds: [],
    // HelpDesk RBAC
    canViewHelpdesk: true,
    canViewHelpdeskUsers: true,
    canViewHelpdeskGroups: true,
    canViewHelpdeskAdReport: true,
    canViewHelpdeskAdAudit: true,
    canViewHelpdeskAdInvestigator: true,
    canViewHelpdeskAdGpo: true,
    canViewHelpdeskAdComputers: true,
    canViewHelpdeskAdGroupChanges: true,
    canViewHelpdeskSwitchLocator: true,
    canViewHelpdeskFortigate: true,
    canViewHelpdeskFortigateMonitor: true,
    canExportHelpdeskFortigateReports: false,
    canViewManageEngineSdp: true,
    canViewManageEngineAssets: true,
    canManageManageEngineSdpTickets: true,
    canViewVoipImagicle: true,
    canExportVoipImagicleReports: false,
    canRunHelpdeskDiagnostics: true,
    canExecuteHelpdeskActions: true,
    canViewHelpdeskEventViewer: true,
    canTerminateHelpdeskProcesses: true,
    canCleanHelpdeskTemp: true,
    canRunHelpdeskGpupdate: true,
    canRunHelpdeskSystemRepair: true,
    canInspectHelpdeskDomainUsers: true,
    canUnlockHelpdeskDomainUsers: true,
    canPowerControlHelpdeskEndpoints: false,
    canManageHelpdeskExceptions: false,
    canSendHelpdeskMessage: false,
    canViewAllHelpdeskHistory: false,
    canViewHelpdeskBrowserHistory: false,
    canViewHelpdeskCredentials: true,
    canManageHelpdeskCredentials: true,
    canExecuteHelpdeskCommands: false,
    canInstallHelpdeskSoftware: true,
    canManageHelpdeskCertificates: true,
    canViewHelpdeskHealthTab: true,
    canViewHelpdeskLoginsTab: true,
    canViewHelpdeskDisksSharesTab: true,
    canViewHelpdeskUserProfilesTab: true,
    canViewHelpdeskHardwareTab: true,
    canViewHelpdeskNetworkTab: true,
    canViewHelpdeskSwitchPortTab: true,
    canViewHelpdeskPrintersTab: true,
    canViewHelpdeskProgramsTab: true,
    canViewHelpdeskRegionFontsTab: true,
    canViewHelpdeskSecurityAvTab: true,
    canViewHelpdeskCertificatesTab: true,
    canViewHelpdeskBrowserManageTab: true,
    canViewHelpdeskMaintenanceTab: true,
    canViewHelpdeskBatteryTab: true,
    canViewHelpdeskServicesStartupTab: true,
    canViewHelpdeskDiagnosticsTab: true,
    canViewHelpdeskUpdatesTab: true,
    canViewHelpdeskHistoryTab: true,
    targetHelpdeskIpScope: 'all',
    allowedHelpdeskIps: [],
    blockedHelpdeskIps: [],
    targetHelpdeskAdScope: 'all',
    allowedHelpdeskAdGroups: [],
    allowedHelpdeskAdUsers: [],
    blockedHelpdeskAdUsers: [],
    blockedHelpdeskAdGroups: [],
    blockedHelpdeskLocalUsers: [],
    // Communications & Approvals RBAC
    canViewCommunications: true,
    canSendCommunications: true,
    canSendAnnouncements: false,
    canApproveActions: false,
    // Session Recording RBAC
    canViewSessionRecordings: false,
    canPlaybackSessionRecordings: false,
    canDownloadSessionRecordings: false,
    canDeleteSessionRecordings: false,
    canManageSessionRecordingLegalHold: false,
    canManageSessionRecordingSettings: false,
  },
  {
    id: 'policy-noc-observer',
    name: 'تیم پایش و مانیتورینگ NOC (Read-Only Observer)',
    description: 'دسترسی فقط خواندنی به تمام تجهیزات، توپولوژی، تلمتری پورت‌ها و اسکنر همسایگی همراه با دسترسی کنسول فقط خواندنی',
    isBuiltin: true,
    priority: 20,
    subjectType: 'ad_group',
    subjectId: 'CN=NOC-Monitoring,OU=SecurityGroups,DC=corp,DC=internal',
    subjectName: 'NOC-Monitoring (اکتیو دایرکتوری)',
    targetScope: 'all',
    targetGroupIds: [],
    targetDeviceIds: [],
    // Page Access
    canViewHomeDashboard: true,
    canViewDashboard: true,
    canViewTopology: true,
    canViewDevices: true,
    canViewPorts: true,
    canViewScanner: true,
    canViewTemplates: true,
    canViewSettings: false,
    canViewServers: true,
    canViewLogs: true,
    canCheckUpdate: false,
    canPerformUpdate: false,
    // Device & Port Actions (Cisco)
    terminalAccess: 'view_only',        // View logs only
    canToggleAdminStatus: false,
    canChangeVlan: false,
    canEditDescription: false,
    canTogglePortSecurity: false,
    canWriteMemory: false,
    // MikroTik RouterOS
    mikrotikTerminalAccess: 'view_only',
    canMikrotikToggleInterface: false,
    canMikrotikBridgeVlan: false,
    canMikrotikComment: false,
    canMikrotikIpPool: false,
    canMikrotikFirewall: false,
    canMikrotikBackup: false,
    canMikrotikSafeMode: false,
    // Generic & Linux
    genericTerminalAccess: 'view_only',
    canGenericToggleLink: false,
    canGenericDiagnostics: true,
    canGenericConfigBackup: false,
    // Global
    canManageDevices: false,
    canApplyTemplates: false,
    canBatchOperate: false,
    canExportBackup: false,
    canImportBackup: false,
    canExportSchematic: false,
    // Licenses & Contracts RBAC
    canViewLicenses: true,
    canManageLicenses: false,
    canDeleteLicenses: false,
    canViewContracts: true,
    canManageContracts: false,
    canDeleteContracts: false,
    canViewSslCertificates: true,
    canManageSslCertificates: false,
    canAddSslCertificates: false,
    canEditSslCertificates: false,
    canDeleteSslCertificates: false,
    canCheckSslCertificates: true,
    targetSslScope: 'all',
    targetSslIds: [],
    // HelpDesk RBAC (Read-Only for NOC Observer)
    canViewHelpdesk: true,
    canViewHelpdeskUsers: false,
    canViewHelpdeskGroups: false,
    canViewHelpdeskAdReport: false,
    canViewHelpdeskAdAudit: false,
    canViewHelpdeskAdInvestigator: false,
    canViewHelpdeskAdGpo: false,
    canViewHelpdeskAdComputers: false,
    canViewHelpdeskAdGroupChanges: false,
    canViewHelpdeskSwitchLocator: false,
    canViewHelpdeskFortigate: false,
    canViewHelpdeskFortigateMonitor: false,
    canExportHelpdeskFortigateReports: false,
    canViewManageEngineSdp: false,
    canViewManageEngineAssets: false,
    canManageManageEngineSdpTickets: false,
    canViewVoipImagicle: false,
    canExportVoipImagicleReports: false,
    canRunHelpdeskDiagnostics: true,
    canExecuteHelpdeskActions: false,
    canViewHelpdeskEventViewer: true,
    canTerminateHelpdeskProcesses: false,
    canCleanHelpdeskTemp: false,
    canRunHelpdeskGpupdate: false,
    canRunHelpdeskSystemRepair: false,
    canInspectHelpdeskDomainUsers: false,
    canUnlockHelpdeskDomainUsers: false,
    canPowerControlHelpdeskEndpoints: false,
    canManageHelpdeskExceptions: false,
    canSendHelpdeskMessage: false,
    canViewAllHelpdeskHistory: false,
    canViewHelpdeskBrowserHistory: false,
    canViewHelpdeskCredentials: false,
    canManageHelpdeskCredentials: false,
    canExecuteHelpdeskCommands: false,
    canInstallHelpdeskSoftware: false,
    canManageHelpdeskCertificates: false,
    canViewHelpdeskHealthTab: true,
    canViewHelpdeskLoginsTab: true,
    canViewHelpdeskDisksSharesTab: true,
    canViewHelpdeskUserProfilesTab: true,
    canViewHelpdeskHardwareTab: true,
    canViewHelpdeskNetworkTab: true,
    canViewHelpdeskSwitchPortTab: true,
    canViewHelpdeskPrintersTab: true,
    canViewHelpdeskProgramsTab: true,
    canViewHelpdeskRegionFontsTab: true,
    canViewHelpdeskSecurityAvTab: true,
    canViewHelpdeskCertificatesTab: true,
    canViewHelpdeskBrowserManageTab: true,
    canViewHelpdeskMaintenanceTab: true,
    canViewHelpdeskBatteryTab: true,
    canViewHelpdeskServicesStartupTab: true,
    canViewHelpdeskDiagnosticsTab: true,
    canViewHelpdeskUpdatesTab: true,
    canViewHelpdeskHistoryTab: true,
    targetHelpdeskIpScope: 'all',
    allowedHelpdeskIps: [],
    blockedHelpdeskIps: [],
    targetHelpdeskAdScope: 'all',
    allowedHelpdeskAdGroups: [],
    allowedHelpdeskAdUsers: [],
    blockedHelpdeskAdUsers: [],
    blockedHelpdeskAdGroups: [],
    blockedHelpdeskLocalUsers: [],
    // Communications & Approvals RBAC
    canViewCommunications: true,
    canSendCommunications: false,
    canSendAnnouncements: false,
    canApproveActions: false,
    // Session Recording RBAC
    canViewSessionRecordings: false,
    canPlaybackSessionRecordings: false,
    canDownloadSessionRecordings: false,
    canDeleteSessionRecordings: false,
    canManageSessionRecordingLegalHold: false,
    canManageSessionRecordingSettings: false,
  },
  {
    id: 'policy-super-admin',
    name: 'مدیر ارشد زیرساخت شبکه (Super Administrator)',
    description: 'دسترسی نامحدود به تمامی تجهیزات، کنسول‌های تعاملی SSH، رایت مموری، اعمال تمپلیت و تنظیمات امنیتی',
    isBuiltin: true,
    priority: 100,
    subjectType: 'local_user',
    subjectId: 'admin',
    subjectName: 'مدیر اصلی سیستم (Local Admin / NetOps)',
    targetScope: 'all',
    targetGroupIds: [],
    targetDeviceIds: [],
    // Page Access
    canViewHomeDashboard: true,
    canViewDashboard: true,
    canViewTopology: true,
    canViewDevices: true,
    canViewPorts: true,
    canViewScanner: true,
    canViewTemplates: true,
    canViewSettings: true,
    canViewServers: true,
    canViewLogs: true,
    canCheckUpdate: true,
    canPerformUpdate: true,
    // Device & Port Actions (Cisco)
    terminalAccess: 'full',
    canToggleAdminStatus: true,
    canChangeVlan: true,
    canEditDescription: true,
    canTogglePortSecurity: true,
    canWriteMemory: true,
    // MikroTik RouterOS
    mikrotikTerminalAccess: 'full',
    canMikrotikToggleInterface: true,
    canMikrotikBridgeVlan: true,
    canMikrotikComment: true,
    canMikrotikIpPool: true,
    canMikrotikFirewall: true,
    canMikrotikBackup: true,
    canMikrotikSafeMode: true,
    // Generic & Linux
    genericTerminalAccess: 'full',
    canGenericToggleLink: true,
    canGenericDiagnostics: true,
    canGenericConfigBackup: true,
    // Global
    canManageDevices: true,
    canApplyTemplates: true,
    canBatchOperate: true,
    canExportBackup: true,
    canImportBackup: true,
    canExportDevices: true,
    canImportDevices: true,
    canExportServers: true,
    canImportServers: true,
    canExportSchematic: true,
    // Licenses & Contracts RBAC
    canViewLicenses: true,
    canManageLicenses: true,
    canDeleteLicenses: true,
    canViewContracts: true,
    canManageContracts: true,
    canDeleteContracts: true,
    canViewSslCertificates: true,
    canManageSslCertificates: true,
    canAddSslCertificates: true,
    canEditSslCertificates: true,
    canDeleteSslCertificates: true,
    canCheckSslCertificates: true,
    targetSslScope: 'all',
    targetSslIds: [],
    // HelpDesk RBAC
    canViewHelpdesk: true,
    canViewHelpdeskUsers: true,
    canViewHelpdeskGroups: true,
    canViewHelpdeskAdReport: true,
    canViewHelpdeskAdAudit: true,
    canViewHelpdeskAdInvestigator: true,
    canViewHelpdeskAdGpo: true,
    canViewHelpdeskAdComputers: true,
    canViewHelpdeskAdGroupChanges: true,
    canViewHelpdeskSwitchLocator: true,
    canViewHelpdeskFortigate: true,
    canViewHelpdeskFortigateMonitor: true,
    canExportHelpdeskFortigateReports: true,
    canViewManageEngineSdp: true,
    canViewManageEngineAssets: true,
    canManageManageEngineSdpTickets: true,
    canViewVoipImagicle: true,
    canExportVoipImagicleReports: true,
    canRunHelpdeskDiagnostics: true,
    canExecuteHelpdeskActions: true,
    canViewHelpdeskEventViewer: true,
    canTerminateHelpdeskProcesses: true,
    canCleanHelpdeskTemp: true,
    canRunHelpdeskGpupdate: true,
    canRunHelpdeskSystemRepair: true,
    canInspectHelpdeskDomainUsers: true,
    canUnlockHelpdeskDomainUsers: true,
    canPowerControlHelpdeskEndpoints: true,
    canManageHelpdeskExceptions: true,
    canSendHelpdeskMessage: true,
    canViewAllHelpdeskHistory: true,
    canViewHelpdeskBrowserHistory: true,
    canViewHelpdeskCredentials: true,
    canManageHelpdeskCredentials: true,
    canExecuteHelpdeskCommands: true,
    canInstallHelpdeskSoftware: true,
    canManageHelpdeskCertificates: true,
    canViewHelpdeskHealthTab: true,
    canViewHelpdeskLoginsTab: true,
    canViewHelpdeskDisksSharesTab: true,
    canViewHelpdeskUserProfilesTab: true,
    canViewHelpdeskHardwareTab: true,
    canViewHelpdeskNetworkTab: true,
    canViewHelpdeskSwitchPortTab: true,
    canViewHelpdeskPrintersTab: true,
    canViewHelpdeskProgramsTab: true,
    canViewHelpdeskRegionFontsTab: true,
    canViewHelpdeskSecurityAvTab: true,
    canViewHelpdeskCertificatesTab: true,
    canViewHelpdeskBrowserManageTab: true,
    canViewHelpdeskMaintenanceTab: true,
    canViewHelpdeskBatteryTab: true,
    canViewHelpdeskServicesStartupTab: true,
    canViewHelpdeskDiagnosticsTab: true,
    canViewHelpdeskUpdatesTab: true,
    canViewHelpdeskHistoryTab: true,
    targetHelpdeskIpScope: 'all',
    allowedHelpdeskIps: [],
    blockedHelpdeskIps: [],
    targetHelpdeskAdScope: 'all',
    allowedHelpdeskAdGroups: [],
    allowedHelpdeskAdUsers: [],
    blockedHelpdeskAdUsers: [],
    blockedHelpdeskAdGroups: [],
    blockedHelpdeskLocalUsers: [],
    // Communications & Approvals RBAC
    canViewCommunications: true,
    canSendCommunications: true,
    canSendAnnouncements: true,
    canApproveActions: true,
    // Session Recording RBAC
    canViewSessionRecordings: true,
    canPlaybackSessionRecordings: true,
    canDownloadSessionRecordings: true,
    canDeleteSessionRecordings: true,
    canManageSessionRecordingLegalHold: true,
    canManageSessionRecordingSettings: true,
  },
];

// ==========================================
// Persistence & Data Access Functions
// ==========================================

export function getAuthHeaders(): HeadersInit {
  const token =
    typeof window !== 'undefined'
      ? (sessionStorage.getItem('nettopology_auth_token_v1') || localStorage.getItem('nettopology_auth_token_v1'))
      : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

let inMemoryUsers: LocalUser[] = [];

export function loadLocalUsers(): LocalUser[] {
  if (inMemoryUsers.length > 0) return inMemoryUsers;
  return DEFAULT_LOCAL_USERS;
}

export function saveLocalUsers(users: LocalUser[]): void {
  inMemoryUsers = users;
  fetch('/api/settings/users', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(users),
  }).catch(() => {});
}

export function updateInMemoryLocalUsers(users: LocalUser[]): void {
  inMemoryUsers = users;
}

export async function saveUserToDatabase(
  userPayload: Partial<LocalUser> & { password?: string }
): Promise<{ success: boolean; user?: LocalUser; error?: string }> {
  try {
    const res = await fetch('/api/settings/users', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(userPayload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.user) {
      const current = loadLocalUsers().slice();
      const idx = current.findIndex(
        (u) =>
          (data.user.id && u.id === data.user.id) ||
          u.username.toLowerCase() === data.user.username.toLowerCase()
      );
      if (idx >= 0) {
        current[idx] = { ...current[idx], ...data.user };
      } else {
        current.push(data.user);
      }
      inMemoryUsers = current;
      return { success: true, user: data.user };
    }
    return {
      success: false,
      error: data.message || data.error || 'Failed to save user in database',
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Connection error to backend database' };
  }
}

export async function deleteUserFromDatabase(
  userId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/settings/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      inMemoryUsers = loadLocalUsers().filter(
        (u) => u.id !== userId && u.username.toLowerCase() !== userId.toLowerCase()
      );
      return { success: true };
    }
    return {
      success: false,
      error: data.message || data.error || 'Failed to delete user',
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Connection error' };
  }
}

export async function syncLocalUsersFromDatabase(): Promise<LocalUser[]> {
  try {
    const res = await fetch('/api/settings/users', {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.users)
        ? data.users
        : [];
      if (list.length > 0) {
        inMemoryUsers = list;
        return list;
      }
    }
  } catch (e) {
    // Offline or fallback
  }
  return loadLocalUsers();
}

export async function syncCustomMapsFromDatabase(): Promise<any[]> {
  try {
    const res = await fetch('/api/settings/maps');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        localStorage.setItem('nettopology_custom_maps_v2', JSON.stringify(data));
        return data;
      }
    }
  } catch (e) {}
  try {
    const raw = localStorage.getItem('nettopology_custom_maps_v2');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function persistCustomMapsToDatabase(maps: any[]): Promise<void> {
  try {
    localStorage.setItem('nettopology_custom_maps_v2', JSON.stringify(maps));
    await fetch('/api/settings/maps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(maps),
    });
  } catch (e) {}
}

export async function syncHierarchyFromDatabase(): Promise<any | null> {
  try {
    const res = await fetch('/api/settings/hierarchy');
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data === 'object') {
        localStorage.setItem('nettopology_physical_hierarchy_v2', JSON.stringify(data));
        return data;
      }
    }
  } catch (e) {}
  try {
    const raw = localStorage.getItem('nettopology_physical_hierarchy_v2');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function persistHierarchyToDatabase(hierarchy: any): Promise<void> {
  try {
    localStorage.setItem('nettopology_physical_hierarchy_v2', JSON.stringify(hierarchy));
    await fetch('/api/settings/hierarchy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(hierarchy),
    });
  } catch (e) {}
}

let inMemoryGroups: LocalGroup[] = [];

export function loadLocalGroups(): LocalGroup[] {
  if (inMemoryGroups.length > 0) return inMemoryGroups;
  return DEFAULT_LOCAL_GROUPS;
}

export function saveLocalGroups(groups: LocalGroup[]): void {
  inMemoryGroups = groups;
  fetch('/api/settings/user-groups', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ groups }),
  }).catch(() => {});
}

export async function saveLocalGroupsToDatabase(
  groups: LocalGroup[]
): Promise<{ success: boolean; error?: string }> {
  try {
    inMemoryGroups = groups;
    const res = await fetch('/api/settings/user-groups', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ groups }),
    });
    if (res.ok) {
      return { success: true };
    }
    const data = await res.json().catch(() => ({}));
    return { success: false, error: data.error || 'Failed to persist groups in database' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Connection error to backend database' };
  }
}

export async function syncLocalGroupsFromDatabase(): Promise<LocalGroup[]> {
  try {
    const res = await fetch('/api/settings/user-groups', {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.groups)
        ? data.groups
        : [];
      if (list.length > 0) {
        const normalized = list.map((g: any) => ({
          ...g,
          memberUserIds: Array.isArray(g.memberUserIds)
            ? g.memberUserIds
            : Array.isArray(g.member_user_ids)
            ? g.member_user_ids
            : [],
        }));
        inMemoryGroups = normalized;
        return normalized;
      }
    }
  } catch (e) {
    // Offline or fallback
  }
  return loadLocalGroups();
}

let inMemoryDeviceGroups: DeviceGroup[] = [];

export function loadDeviceGroups(): DeviceGroup[] {
  if (inMemoryDeviceGroups.length > 0) return inMemoryDeviceGroups;
  return DEFAULT_DEVICE_GROUPS;
}

export function saveDeviceGroups(groups: DeviceGroup[]): void {
  inMemoryDeviceGroups = groups;
  localStorage.removeItem(STORAGE_KEYS.DEVICE_GROUPS);
  fetch('/api/settings/device-groups', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ groups }),
  }).catch(() => {});

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nettopology_device_groups_changed', { detail: { groups } }));
  }
}

let inMemoryAdConfig: ActiveDirectoryConfig | null = null;

export function loadActiveDirectoryConfig(): ActiveDirectoryConfig {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.AD_CONFIG);
    }
  } catch {}
  return inMemoryAdConfig || DEFAULT_AD_CONFIG;
}

export function updateInMemoryAdConfig(config: ActiveDirectoryConfig): void {
  inMemoryAdConfig = config;
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.AD_CONFIG);
      window.dispatchEvent(new CustomEvent('nettopology_ad_config_changed', { detail: { config } }));
    }
  } catch {}
}

export function saveActiveDirectoryConfig(
  config: ActiveDirectoryConfig,
  options?: { skipBackendPost?: boolean; replaceSyncedObjects?: boolean }
): void {
  updateInMemoryAdConfig(config);
  if (options?.skipBackendPost) return;

  fetch('/api/settings/active-directory', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      config,
      replaceSyncedObjects: options?.replaceSyncedObjects === true,
    }),
  }).catch((e) => {
    console.error('Failed to persist AD config to PostgreSQL backend:', e);
  });
}

export async function syncActiveDirectoryConfigFromDatabase(): Promise<ActiveDirectoryConfig> {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.AD_CONFIG);
    }
  } catch {}

  try {
    const res = await fetch('/api/settings/active-directory', {
      headers: getAuthHeaders(),
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      const cfg = data?.config;
      if (cfg && typeof cfg === 'object') {
        const users = Array.isArray(cfg.syncedUsers) ? cfg.syncedUsers : [];
        const groups = Array.isArray(cfg.syncedGroups) ? cfg.syncedGroups : [];
        const merged: ActiveDirectoryConfig = {
          ...DEFAULT_AD_CONFIG,
          ...cfg,
          syncedUsers: users,
          syncedGroups: groups,
        };
        inMemoryAdConfig = merged;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('nettopology_ad_config_changed', { detail: { config: merged } }));
        }
        return merged;
      }
    }
  } catch (e) {
    console.warn('Could not sync Active Directory config from PostgreSQL:', e);
  }
  return loadActiveDirectoryConfig();
}

// ----------------------------------------------------------------------------
// General Panel Configuration Storage
// ----------------------------------------------------------------------------
export const DEFAULT_PANEL_GENERAL_SETTINGS: PanelGeneralSettings = {
  panelPort: 3000,
  panelTitle: 'NetTopology Pro',
  panelSubtitle: 'Enterprise Network Discovery & Infrastructure Management',
  logoType: 'default',
  logoPreset: 'network',
  logoCustomUrl: '',
  faviconType: 'default',
  faviconCustomUrl: '',
  faviconPreset: 'network',
  defaultTheme: 'obsidian',
  defaultLanguage: 'fa',
  telemetryRefreshIntervalSec: 0,
  sessionInactivityTimeoutMin: 60,
  sessionTimeoutMode: 'idle',
  allowUserSessionTimeoutOverride: true,
  maxUserSessionTimeoutMin: 10080,
  defaultDeviceProtocol: 'ssh',
  systemDebugLogging: false,
  twoFactorEnabled: false,
  twoFactorRememberDeviceEnabled: true,
  allowedAuthMethods: 'both',
  loginVisualMode: 'animation',
  loginAnimationType: 'globe',
  loginImageMode: 'selected',
  loginSelectedImageId: '',
  loginUploadedImages: [],
  serverTimezone: 'Asia/Tehran',
  serverNtpServer: 'ir.pool.ntp.org',
  serverNtpEnabled: true,
  timeFormat: '24h',
  updatedAt: '2026-10-06 00:00:00',
  updatedBy: 'admin',
};

let inMemoryGeneralSettings: PanelGeneralSettings | null = null;

// Synchronously cache high-priority login visual keys to avoid any flicker/flashing on refresh
function persistLoginVisualQuickCache(settings: Partial<PanelGeneralSettings>): void {
  if (typeof window === 'undefined') return;
  try {
    if (settings.loginVisualMode) {
      localStorage.setItem(STORAGE_KEYS.LOGIN_VISUAL_MODE, settings.loginVisualMode);
    }
    if (settings.loginAnimationType) {
      localStorage.setItem(STORAGE_KEYS.LOGIN_ANIMATION_TYPE, settings.loginAnimationType);
    }
    if (settings.loginImageMode) {
      localStorage.setItem(STORAGE_KEYS.LOGIN_IMAGE_MODE, settings.loginImageMode);
    }
    if (settings.loginSelectedImageId !== undefined) {
      localStorage.setItem(STORAGE_KEYS.LOGIN_SELECTED_IMAGE_ID, settings.loginSelectedImageId);
    }
    // Cache the active showcase image so it can be rendered instantly from cache on mount
    if (settings.loginVisualMode === 'image' && Array.isArray(settings.loginUploadedImages) && settings.loginUploadedImages.length > 0) {
      const validImages = settings.loginUploadedImages.filter((i) => i && i.dataUrl);
      if (validImages.length > 0) {
        let activeImg = validImages[0];
        if (settings.loginSelectedImageId) {
          const matched = validImages.find((i) => i.id === settings.loginSelectedImageId);
          if (matched) activeImg = matched;
        }
        // Save to dedicated key if within reasonable single-image quota limit
        if (activeImg && activeImg.dataUrl && activeImg.dataUrl.length < 2500000) {
          localStorage.setItem(STORAGE_KEYS.LOGIN_ACTIVE_IMAGE_CACHE, JSON.stringify(activeImg));
        }
      }
    }
  } catch (e) {
    // Ignore non-fatal storage errors
  }
}

// Save general settings to localStorage safely without failing if base64 images exceed browser storage quota
function saveGeneralSettingsToLocalStorageSafely(settings: PanelGeneralSettings): void {
  if (typeof window === 'undefined') return;
  persistLoginVisualQuickCache(settings);
  try {
    localStorage.setItem(STORAGE_KEYS.GENERAL_SETTINGS, JSON.stringify(settings));
  } catch (quotaErr) {
    // If browser localStorage quota (5MB) is exceeded by multiple uploaded images,
    // preserve all settings, themes, and image metadata with stripped dataUrl so settings are never lost
    try {
      const pruned: PanelGeneralSettings = {
        ...settings,
        loginUploadedImages: (settings.loginUploadedImages || []).map((img) => ({
          ...img,
          dataUrl: '', // strip bulky base64 dataUrl so general settings never exceed localStorage quota
        })),
      };
      localStorage.setItem(STORAGE_KEYS.GENERAL_SETTINGS, JSON.stringify(pruned));
    } catch (e) {
      console.warn('LocalStorage fallback save warning:', e);
    }
  }
}

export function loadGeneralSettings(): PanelGeneralSettings {
  let settings: PanelGeneralSettings = DEFAULT_PANEL_GENERAL_SETTINGS;
  if (inMemoryGeneralSettings) {
    settings = {
      ...DEFAULT_PANEL_GENERAL_SETTINGS,
      ...inMemoryGeneralSettings,
    };
  } else {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.GENERAL_SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        settings = {
          ...DEFAULT_PANEL_GENERAL_SETTINGS,
          ...parsed,
        };
      }
    } catch (err) {
      console.error('Error loading general settings from localStorage', err);
    }
  }

  // Prevent legacy unconfigured defaults (5s, 10s) from automatically polling GET /api/devices in the background
  if (settings.telemetryRefreshIntervalSec === 10 || settings.telemetryRefreshIntervalSec === 5) {
    settings.telemetryRefreshIntervalSec = 0;
  }
  if (settings.sessionInactivityTimeoutMin === null || settings.sessionInactivityTimeoutMin === undefined || !Number.isFinite(Number(settings.sessionInactivityTimeoutMin))) {
    settings.sessionInactivityTimeoutMin = 60;
  }
  if (settings.maxUserSessionTimeoutMin === null || settings.maxUserSessionTimeoutMin === undefined || !Number.isFinite(Number(settings.maxUserSessionTimeoutMin))) {
    settings.maxUserSessionTimeoutMin = 10080;
  }
  if (settings.sessionTimeoutMode !== 'fixed' && settings.sessionTimeoutMode !== 'idle') {
    settings.sessionTimeoutMode = 'idle';
  }
  if (typeof settings.allowUserSessionTimeoutOverride !== 'boolean') {
    settings.allowUserSessionTimeoutOverride = true;
  }

  // Synchronously overlay persistent dedicated login visual keys so frame 0 has exact user choice
  if (typeof window !== 'undefined') {
    try {
      const quickVisualMode = localStorage.getItem(STORAGE_KEYS.LOGIN_VISUAL_MODE) as 'animation' | 'image' | null;
      const quickAnimType = localStorage.getItem(STORAGE_KEYS.LOGIN_ANIMATION_TYPE) as 'globe' | 'milky_way' | 'matrix' | null;
      const quickImgMode = localStorage.getItem(STORAGE_KEYS.LOGIN_IMAGE_MODE) as 'selected' | 'random' | null;
      const quickSelectedId = localStorage.getItem(STORAGE_KEYS.LOGIN_SELECTED_IMAGE_ID);

      if (quickVisualMode) {
        settings.loginVisualMode = quickVisualMode;
      }
      if (quickAnimType) {
        settings.loginAnimationType = quickAnimType;
      }
      if (quickImgMode) {
        settings.loginImageMode = quickImgMode;
      }
      if (quickSelectedId !== null && quickSelectedId !== undefined) {
        settings.loginSelectedImageId = quickSelectedId;
      }

      // If in image mode and images array is empty or lacks dataUrl, hydrate from cached active image
      if (settings.loginVisualMode === 'image') {
        const hasValidImg = Array.isArray(settings.loginUploadedImages) && settings.loginUploadedImages.some((i) => i && i.dataUrl);
        if (!hasValidImg) {
          const cachedActiveRaw = localStorage.getItem(STORAGE_KEYS.LOGIN_ACTIVE_IMAGE_CACHE);
          if (cachedActiveRaw) {
            try {
              const cachedActive = JSON.parse(cachedActiveRaw);
              if (cachedActive && cachedActive.dataUrl) {
                settings.loginUploadedImages = [cachedActive];
              }
            } catch (e) {}
          }
        }
      }
    } catch (e) {}
  }

  return settings;
}

export async function saveGeneralSettings(settings: Partial<PanelGeneralSettings>): Promise<PanelGeneralSettings> {
  const current = loadGeneralSettings();
  const merged: PanelGeneralSettings = {
    ...current,
    ...settings,
    updatedAt: new Date().toISOString(),
  };

  // Immediate synchronous optimistic update to eliminate any race condition on page refresh or navigation
  inMemoryGeneralSettings = merged;
  saveGeneralSettingsToLocalStorageSafely(merged);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('nettopology_general_settings_changed', { detail: { settings: merged } })
    );
  }

  let finalSettings = merged;

  try {
    const res = await fetch('/api/settings/general', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ settings: merged }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.settings) {
        finalSettings = data.settings;
        inMemoryGeneralSettings = finalSettings;
        saveGeneralSettingsToLocalStorageSafely(finalSettings);
      }
    }
  } catch (err) {
    console.warn('Network sync warning for general settings:', err);
  }

  return finalSettings;
}

export function areSettingsEqual(a: PanelGeneralSettings | null | undefined, b: PanelGeneralSettings | null | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.defaultTheme === b.defaultTheme &&
    a.defaultLanguage === b.defaultLanguage &&
    a.panelTitle === b.panelTitle &&
    a.panelSubtitle === b.panelSubtitle &&
    a.faviconType === b.faviconType &&
    a.faviconCustomUrl === b.faviconCustomUrl &&
    a.faviconPreset === b.faviconPreset &&
    a.loginVisualMode === b.loginVisualMode &&
    a.loginAnimationType === b.loginAnimationType &&
    a.loginImageMode === b.loginImageMode &&
    a.loginSelectedImageId === b.loginSelectedImageId &&
    a.allowedAuthMethods === b.allowedAuthMethods &&
    a.sessionInactivityTimeoutMin === b.sessionInactivityTimeoutMin &&
    a.sessionTimeoutMode === b.sessionTimeoutMode &&
    a.allowUserSessionTimeoutOverride === b.allowUserSessionTimeoutOverride &&
    a.maxUserSessionTimeoutMin === b.maxUserSessionTimeoutMin &&
    a.telemetryRefreshIntervalSec === b.telemetryRefreshIntervalSec
  );
}

let inFlightSyncPromise: Promise<PanelGeneralSettings> | null = null;
let lastSyncTimestamp = 0;

export async function syncGeneralSettingsFromDatabase(): Promise<PanelGeneralSettings> {
  const previousSettings = inMemoryGeneralSettings || loadGeneralSettings();

  // If a sync request is already in-flight, return the existing promise to eliminate parallel duplicate calls
  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }

  // Throttle rapid calls within 10 seconds to prevent unnecessary network chatter
  const now = Date.now();
  if (now - lastSyncTimestamp < 10000 && inMemoryGeneralSettings) {
    return inMemoryGeneralSettings;
  }

  // If index.html already started fetching initial settings, reuse the promise to eliminate latency
  if (typeof window !== 'undefined' && (window as any).__INITIAL_SETTINGS_PROMISE__) {
    try {
      const earlySettings = await (window as any).__INITIAL_SETTINGS_PROMISE__;
      (window as any).__INITIAL_SETTINGS_PROMISE__ = null;
      if (earlySettings) {
        lastSyncTimestamp = Date.now();
        const isChanged = !areSettingsEqual(previousSettings, earlySettings);
        inMemoryGeneralSettings = earlySettings;
        saveGeneralSettingsToLocalStorageSafely(earlySettings);
        if (isChanged && typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nettopology_general_settings_changed', { detail: { settings: earlySettings } })
          );
        }
        return earlySettings;
      }
    } catch {}
  }

  inFlightSyncPromise = (async () => {
    try {
      const headers = new Headers(getAuthHeaders());
      if (previousSettings?.updatedAt) {
        headers.set('If-None-Match', `"${previousSettings.updatedAt}"`);
      }

      const res = await fetch('/api/settings/general', { headers });

      lastSyncTimestamp = Date.now();

      // If server returned 304 Not Modified, cached settings are still 100% current
      if (res.status === 304) {
        return previousSettings;
      }

      if (res.ok) {
        const data = await res.json();
        if (data?.settings) {
          const isChanged = !areSettingsEqual(previousSettings, data.settings);
          inMemoryGeneralSettings = data.settings;
          saveGeneralSettingsToLocalStorageSafely(data.settings);
          if (isChanged && typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nettopology_general_settings_changed', { detail: { settings: data.settings } })
            );
          }
          return data.settings;
        }
      }
    } catch (err) {
      console.warn('Failed to fetch general settings from database, using cached:', err);
    } finally {
      inFlightSyncPromise = null;
    }
    return inMemoryGeneralSettings || loadGeneralSettings();
  })();

  return inFlightSyncPromise;
}

let inMemoryPolicies: AccessPolicy[] = [];

export function loadAccessPolicies(): AccessPolicy[] {
  if (inMemoryPolicies.length > 0) return inMemoryPolicies;
  return DEFAULT_ACCESS_POLICIES;
}

export function saveAccessPolicies(policies: AccessPolicy[]): void {
  inMemoryPolicies = policies;
  fetch('/api/access-policies', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ policies }),
  }).catch(() => {});

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nettopology_access_policies_changed', { detail: { policies } }));
  }
}

export async function saveAccessPoliciesToDatabase(
  policies: AccessPolicy[]
): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const res = await fetch('/api/access-policies', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ policies }),
    });
    if (res.ok) {
      inMemoryPolicies = policies;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nettopology_access_policies_changed', { detail: { policies } }));
      }
      return { success: true };
    }
    const data = await res.json().catch(() => ({}));
    return {
      success: false,
      error: data.error || 'Failed to save access policies in database',
      message: data.message || data.error || 'Failed to save access policies in database',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Connection error to backend database',
      message: err?.message || 'Connection error to backend database',
    };
  }
}

export async function syncAccessPoliciesFromDatabase(): Promise<AccessPolicy[]> {
  try {
    const res = await fetch('/api/access-policies', {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data?.policies)
        ? data.policies
        : Array.isArray(data)
        ? data
        : [];
      if (list.length > 0) {
        inMemoryPolicies = list;
        return list;
      }
    }
  } catch (e) {
    // Offline or fallback
  }
  return loadAccessPolicies();
}

export async function syncDeviceGroupsFromDatabase(): Promise<DeviceGroup[]> {
  try {
    const res = await fetch('/api/device-groups', {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data?.groups)
        ? data.groups
        : Array.isArray(data)
        ? data
        : [];
      if (list.length > 0) {
        const normalized = list.map((g: any) => ({
          ...g,
          deviceIds: Array.isArray(g.deviceIds) ? g.deviceIds : (Array.isArray(g.device_ids) ? g.device_ids : []),
          serverIds: Array.isArray(g.serverIds) ? g.serverIds : (Array.isArray(g.server_ids) ? g.server_ids : []),
        }));
        inMemoryDeviceGroups = normalized;
        localStorage.removeItem(STORAGE_KEYS.DEVICE_GROUPS);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('nettopology_device_groups_changed', { detail: { groups: normalized } }));
        }
        return normalized;
      }
    }
  } catch (e) {
    // Offline or fallback
  }
  return loadDeviceGroups();
}

export function enrichClientPolicyScope(pol: AccessPolicy): AccessPolicy {
  if (!pol) return pol;
  if (pol.allowedDeviceIds !== undefined && pol.allowedServerIds !== undefined) return pol;

  let allowedDeviceIds: string[] | null = null;
  let allowedServerIds: string[] | null = null;

  if (pol.id === 'policy-super-admin') {
    return { ...pol, allowedDeviceIds: null, allowedServerIds: null };
  }

  // 1. Device Scope
  if (pol.targetScope === 'all') {
    allowedDeviceIds = null;
  } else if (pol.targetScope === 'groups') {
    const grps = loadDeviceGroups();
    const targetGroupSet = new Set((pol.targetGroupIds || []).map((id) => (id || '').trim().toLowerCase()));
    const devSet = new Set<string>();
    for (const g of grps) {
      const gid = (g.id || '').trim().toLowerCase();
      const gname = (g.name || '').trim().toLowerCase();
      if (targetGroupSet.has(gid) || targetGroupSet.has(gname)) {
        const dIds: string[] = Array.isArray(g.deviceIds) ? g.deviceIds : (Array.isArray((g as any).device_ids) ? (g as any).device_ids : []);
        dIds.forEach((d) => devSet.add(d));
      }
    }
    allowedDeviceIds = Array.from(devSet);
  } else if (pol.targetScope === 'specific') {
    allowedDeviceIds = Array.isArray(pol.targetDeviceIds) ? pol.targetDeviceIds : [];
  } else {
    allowedDeviceIds = [];
  }

  // 2. Server Fleet Scope (Unified Target Scope Architecture)
  if (pol.targetScope === 'all') {
    allowedServerIds = null;
  } else if (pol.targetScope === 'groups') {
    const grps = loadDeviceGroups();
    const targetGroupSet = new Set((pol.targetGroupIds || []).map((id) => (id || '').trim().toLowerCase()));
    const srvSet = new Set<string>();
    for (const g of grps) {
      const gid = (g.id || '').trim().toLowerCase();
      const gname = (g.name || '').trim().toLowerCase();
      if (targetGroupSet.has(gid) || targetGroupSet.has(gname)) {
        const sIds: string[] = Array.isArray(g.serverIds) ? g.serverIds : (Array.isArray((g as any).server_ids) ? (g as any).server_ids : []);
        sIds.forEach((s) => srvSet.add(s));
      }
    }
    allowedServerIds = Array.from(srvSet);
  } else if (pol.targetScope === 'specific') {
    allowedServerIds = Array.isArray(pol.targetServerIds) ? pol.targetServerIds : [];
  } else if (pol.targetServerScope === 'all') {
    allowedServerIds = null;
  } else if (pol.targetServerScope === 'specific' || Array.isArray(pol.targetServerIds)) {
    allowedServerIds = Array.isArray(pol.targetServerIds) ? pol.targetServerIds : [];
  } else {
    allowedServerIds = [];
  }

  return { ...pol, allowedDeviceIds, allowedServerIds };
}

export function getEffectiveUserPolicy(
  user: { id?: string; username?: string; role?: string; userType?: string; groupIds?: string[] } | null,
  policies: AccessPolicy[] = loadAccessPolicies(),
  localGroups: LocalGroup[] = loadLocalGroups(),
  simulatedRoleId?: string
): AccessPolicy {
  // If simulated role is explicitly set and not 'none', use it for preview
  if (simulatedRoleId && simulatedRoleId !== 'none' && simulatedRoleId !== 'actual-user') {
    const simPolicy = policies.find((p) => p.id === simulatedRoleId);
    if (simPolicy) return enrichClientPolicyScope(simPolicy);
  }

  // If no user is logged in
  if (!user) {
    return enrichClientPolicyScope({
      id: 'policy-guest',
      name: 'Guest / Unauthenticated',
      description: 'Default guest permissions',
      priority: 0,
      subjectType: 'local_user',
      subjectId: 'guest',
      subjectName: 'Guest',
      targetScope: 'all',
      targetGroupIds: [],
      targetDeviceIds: [],
      canViewHomeDashboard: false,
      canViewDashboard: false,
      canViewTopology: false,
      canViewDevices: false,
      canViewPorts: false,
      canViewScanner: false,
      canViewTemplates: false,
      canViewSettings: false,
      canViewServers: false,
      canViewLogs: false,
      canCheckUpdate: false,
      canPerformUpdate: false,
      terminalAccess: 'none',
      canToggleAdminStatus: false,
      canChangeVlan: false,
      canEditDescription: false,
      canTogglePortSecurity: false,
      canWriteMemory: false,
      canManageDevices: false,
      canApplyTemplates: false,
      canBatchOperate: false,
    });
  }

  const cleanUsername = (user.username || '').trim().toLowerCase();
  const userId = (user.id || '').trim();
  const isSuperAdmin = cleanUsername === 'admin' || (user.role || '').toLowerCase().includes('super admin');

  // Find candidate policies that match this user
  const matchingPolicies: AccessPolicy[] = [];

  for (const p of policies) {
    const policySubjectIds = [p.subjectId, ...(Array.isArray(p.subjectIds) ? p.subjectIds : [])]
      .filter((s) => s && typeof s === 'string' && s.trim() !== '');

    // 1. Direct user match
    if (p.subjectType === 'local_user' || p.subjectType === 'ad_user') {
      const isDirectMatch = policySubjectIds.some((sId) => {
        const sSub = sId.toLowerCase();
        return (
          sId === userId ||
          sSub === cleanUsername ||
          cleanUsername.startsWith(sSub)
        );
      });
      if (isDirectMatch) {
        matchingPolicies.push(p);
        continue;
      }
    }

    // 2. Group match
    if (p.subjectType === 'local_group' || p.subjectType === 'ad_group') {
      const userGroupIds = new Set(user.groupIds || []);

      // Check if user object has this group ID
      const hasGroup = policySubjectIds.some((sId) => userGroupIds.has(sId));
      if (hasGroup) {
        matchingPolicies.push(p);
        continue;
      }

      // Check if localGroup members include this user
      const matchingGroups = localGroups.filter((g) => policySubjectIds.includes(g.id));
      let isMember = false;
      for (const mg of matchingGroups) {
        const members = (mg.memberUserIds || []).map((m) => m.toLowerCase());
        if (members.includes(userId.toLowerCase()) || members.includes(cleanUsername)) {
          isMember = true;
          break;
        }
      }
      if (isMember) {
        matchingPolicies.push(p);
        continue;
      }
    }
  }

  // Sort by priority descending (highest priority wins)
  if (matchingPolicies.length > 0) {
    matchingPolicies.sort((a, b) => (b.priority || 0) - (a.priority || 0));
    return enrichClientPolicyScope(matchingPolicies[0]);
  }

  // Fallback: If superadmin/admin and no explicit restrictive policy found, give full access
  if (isSuperAdmin) {
    return enrichClientPolicyScope(
      policies.find((p) => p.id === 'policy-super-admin') || {
        id: 'policy-super-admin',
        name: 'Super Administrator',
        description: 'Full unconstrained access',
        priority: 100,
        subjectType: 'local_user',
        subjectId: 'admin',
        subjectName: 'Super Admin',
        targetScope: 'all',
        targetGroupIds: [],
        targetDeviceIds: [],
        canViewHomeDashboard: true,
        canViewDashboard: true,
        canViewTopology: true,
        canViewDevices: true,
        canViewPorts: true,
        canViewScanner: true,
        canViewTemplates: true,
        canViewSettings: true,
        canViewServers: true,
        canViewLogs: true,
        canCheckUpdate: true,
        canPerformUpdate: true,
        terminalAccess: 'full',
        canToggleAdminStatus: true,
        canChangeVlan: true,
        canEditDescription: true,
        canTogglePortSecurity: true,
        canWriteMemory: true,
        canManageDevices: true,
        canApplyTemplates: true,
        canBatchOperate: true,
        canExportSchematic: true,
        canViewHelpdesk: true,
        canViewHelpdeskUsers: true,
        canViewHelpdeskGroups: true,
        canViewHelpdeskAdReport: true,
        canViewHelpdeskAdAudit: true,
        canViewHelpdeskAdInvestigator: true,
        canViewHelpdeskAdGpo: true,
        canViewHelpdeskAdComputers: true,
        canViewHelpdeskAdGroupChanges: true,
        canViewHelpdeskSwitchLocator: true,
        canViewHelpdeskFortigate: true,
        canViewHelpdeskFortigateMonitor: true,
        canExportHelpdeskFortigateReports: true,
        canViewManageEngineSdp: true,
        canViewManageEngineAssets: true,
        canManageManageEngineSdpTickets: true,
        canViewVoipImagicle: true,
        canExportVoipImagicleReports: true,
        canRunHelpdeskDiagnostics: true,
        canExecuteHelpdeskActions: true,
        canViewHelpdeskEventViewer: true,
        canTerminateHelpdeskProcesses: true,
        canCleanHelpdeskTemp: true,
        canRunHelpdeskGpupdate: true,
        canRunHelpdeskSystemRepair: true,
        canInspectHelpdeskDomainUsers: true,
        canUnlockHelpdeskDomainUsers: true,
        canPowerControlHelpdeskEndpoints: true,
        canManageHelpdeskExceptions: true,
        canSendHelpdeskMessage: true,
        canViewAllHelpdeskHistory: true,
        canViewHelpdeskBrowserHistory: true,
        canViewHelpdeskCredentials: true,
        canManageHelpdeskCredentials: true,
        canExecuteHelpdeskCommands: true,
        canInstallHelpdeskSoftware: true,
        canManageHelpdeskCertificates: true,
        canViewHelpdeskHealthTab: true,
        canViewHelpdeskLoginsTab: true,
        canViewHelpdeskDisksSharesTab: true,
        canViewHelpdeskUserProfilesTab: true,
        canViewHelpdeskHardwareTab: true,
        canViewHelpdeskNetworkTab: true,
        canViewHelpdeskSwitchPortTab: true,
        canViewHelpdeskPrintersTab: true,
        canViewHelpdeskProgramsTab: true,
        canViewHelpdeskRegionFontsTab: true,
        canViewHelpdeskSecurityAvTab: true,
        canViewHelpdeskCertificatesTab: true,
        canViewHelpdeskBrowserManageTab: true,
        canViewHelpdeskMaintenanceTab: true,
        canViewHelpdeskBatteryTab: true,
        canViewHelpdeskServicesStartupTab: true,
        canViewHelpdeskDiagnosticsTab: true,
        canViewHelpdeskUpdatesTab: true,
        canViewHelpdeskHistoryTab: true,
        targetHelpdeskIpScope: 'all',
        allowedHelpdeskIps: [],
        blockedHelpdeskIps: [],
        targetHelpdeskAdScope: 'all',
        allowedHelpdeskAdGroups: [],
        allowedHelpdeskAdUsers: [],
        blockedHelpdeskAdUsers: [],
        blockedHelpdeskAdGroups: [],
        blockedHelpdeskLocalUsers: [],
      }
    );
  }

  // Default non-admin fallback
  return enrichClientPolicyScope({
    id: 'policy-default-restricted',
    name: 'Restricted User',
    description: 'Default safe view access',
    priority: 1,
    subjectType: 'local_user',
    subjectId: userId,
    subjectName: user.username || 'User',
    targetScope: 'all',
    targetGroupIds: [],
    targetDeviceIds: [],
    canViewHomeDashboard: true,
    canViewDashboard: true,
    canViewTopology: true,
    canViewDevices: true,
    canViewPorts: false,
    canViewScanner: false,
    canViewTemplates: false,
    canViewSettings: false,
    canViewServers: false,
    canViewLogs: false,
    canCheckUpdate: false,
    canPerformUpdate: false,
    terminalAccess: 'none',
    canToggleAdminStatus: false,
    canChangeVlan: false,
    canEditDescription: false,
    canTogglePortSecurity: false,
    canWriteMemory: false,
    canManageDevices: false,
    canApplyTemplates: false,
    canBatchOperate: false,
    canExportSchematic: false,
    canViewHelpdesk: false,
    canViewHelpdeskUsers: false,
    canViewHelpdeskGroups: false,
    canViewHelpdeskAdReport: false,
    canViewHelpdeskAdAudit: false,
    canViewHelpdeskAdInvestigator: false,
    canViewHelpdeskAdGpo: false,
    canViewHelpdeskAdComputers: false,
    canViewHelpdeskAdGroupChanges: false,
    canViewHelpdeskSwitchLocator: false,
    canViewHelpdeskFortigate: false,
    canViewHelpdeskFortigateMonitor: false,
    canExportHelpdeskFortigateReports: false,
    canViewManageEngineSdp: false,
    canViewManageEngineAssets: false,
    canManageManageEngineSdpTickets: false,
    canViewVoipImagicle: false,
    canExportVoipImagicleReports: false,
    canRunHelpdeskDiagnostics: false,
    canExecuteHelpdeskActions: false,
    canViewHelpdeskEventViewer: false,
    canTerminateHelpdeskProcesses: false,
    canCleanHelpdeskTemp: false,
    canRunHelpdeskGpupdate: false,
    canRunHelpdeskSystemRepair: false,
    canInspectHelpdeskDomainUsers: false,
    canUnlockHelpdeskDomainUsers: false,
    canPowerControlHelpdeskEndpoints: false,
    canManageHelpdeskExceptions: false,
    canSendHelpdeskMessage: false,
    canViewAllHelpdeskHistory: false,
    canViewHelpdeskBrowserHistory: false,
    canViewHelpdeskCredentials: false,
    canManageHelpdeskCredentials: false,
    canExecuteHelpdeskCommands: false,
    canInstallHelpdeskSoftware: false,
    canManageHelpdeskCertificates: false,
    canViewHelpdeskHealthTab: false,
    canViewHelpdeskLoginsTab: false,
    canViewHelpdeskDisksSharesTab: false,
    canViewHelpdeskUserProfilesTab: false,
    canViewHelpdeskHardwareTab: false,
    canViewHelpdeskNetworkTab: false,
    canViewHelpdeskSwitchPortTab: false,
    canViewHelpdeskPrintersTab: false,
    canViewHelpdeskProgramsTab: false,
    canViewHelpdeskRegionFontsTab: false,
    canViewHelpdeskSecurityAvTab: false,
    canViewHelpdeskCertificatesTab: false,
    canViewHelpdeskBrowserManageTab: false,
    canViewHelpdeskMaintenanceTab: false,
    canViewHelpdeskBatteryTab: false,
    canViewHelpdeskServicesStartupTab: false,
    canViewHelpdeskDiagnosticsTab: false,
    canViewHelpdeskUpdatesTab: false,
    canViewHelpdeskHistoryTab: false,
    targetHelpdeskIpScope: 'all',
    allowedHelpdeskIps: [],
    blockedHelpdeskIps: [],
    targetHelpdeskAdScope: 'all',
    allowedHelpdeskAdGroups: [],
    allowedHelpdeskAdUsers: [],
    blockedHelpdeskAdUsers: [],
    blockedHelpdeskAdGroups: [],
    blockedHelpdeskLocalUsers: [],
  });
}

export function isTabAllowed(tabId: string, policy?: AccessPolicy | any | null, user?: any): boolean {
  if (!policy && !user) {
    if (tabId.startsWith('settings') || tabId === 'system') return false;
    return true;
  }

  const isSuperAdmin =
    policy?.id === 'policy-super-admin' ||
    ((policy?.priority || 0) >= 100 && policy?.targetScope === 'all') ||
    (user && (
      (user.username || '').toLowerCase() === 'admin' ||
      (user.role || '').toLowerCase().includes('super admin') ||
      (user.role || '').toLowerCase().includes('administrator')
    ));

  if (isSuperAdmin) return true;

  switch (tabId) {
    case 'home':
      return policy?.canViewHomeDashboard !== undefined ? Boolean(policy.canViewHomeDashboard) : true;
    case 'dashboard':
      return Boolean(policy?.canViewDashboard);
    case 'schematic':
      return Boolean(policy?.canViewTopology);
    case 'devices':
      return Boolean(policy?.canViewDevices);
    case 'templates':
      return Boolean(policy?.canViewTemplates);
    case 'remote-servers':
    case 'remote-linux':
    case 'remote-windows':
    case 'remote-tags':
      return policy?.canViewServers !== undefined ? Boolean(policy?.canViewServers) : Boolean(policy?.canViewDevices);
    case 'ports':
      return Boolean(policy?.canViewPorts);
    case 'scanner':
      return Boolean(policy?.canViewScanner);
    case 'logs':
      return (
        (policy?.canViewLogs !== undefined ? Boolean(policy?.canViewLogs) : false) ||
        canUserViewSessionRecordings(user, policy)
      );
    case 'licenses-contracts':
    case 'licenses':
      return policy?.canViewLicenses !== undefined ? Boolean(policy?.canViewLicenses) : true;
    case 'contracts':
      return policy?.canViewContracts !== undefined ? Boolean(policy?.canViewContracts) : true;
    case 'ssl-certificates':
      return policy?.canViewSslCertificates !== undefined ? Boolean(policy?.canViewSslCertificates) : true;
    case 'helpdesk':
      return (policy?.canViewHelpdesk !== undefined ? Boolean(policy?.canViewHelpdesk) : false) || isUserDomainAdmin(user);
    case 'helpdesk-users':
      return (
        (policy?.canViewHelpdeskUsers !== undefined
          ? Boolean(policy.canViewHelpdeskUsers)
          : Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canInspectHelpdeskDomainUsers)) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-groups':
      return (
        (policy?.canViewHelpdeskGroups !== undefined
          ? Boolean(policy.canViewHelpdeskGroups)
          : Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canInspectHelpdeskDomainUsers)) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-ad-report':
      return (
        (policy?.canViewHelpdeskAdReport !== undefined
          ? Boolean(policy.canViewHelpdeskAdReport)
          : Boolean(policy?.canViewHelpdeskUsers) ||
            Boolean(policy?.canViewHelpdeskGroups) ||
            Boolean(policy?.canViewHelpdeskAdAudit) ||
            (Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canInspectHelpdeskDomainUsers))) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-ad-audit':
      return (
        (policy?.canViewHelpdeskAdAudit !== undefined
          ? Boolean(policy.canViewHelpdeskAdAudit)
          : Boolean(policy?.canViewHelpdeskUsers) ||
            Boolean(policy?.canViewHelpdeskGroups) ||
            (Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canInspectHelpdeskDomainUsers))) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-ad-investigator':
      return (
        (policy?.canViewHelpdeskAdInvestigator !== undefined
          ? Boolean(policy.canViewHelpdeskAdInvestigator)
          : Boolean(policy?.canViewHelpdeskAdAudit) ||
            Boolean(policy?.canViewHelpdeskUsers) ||
            Boolean(policy?.canViewHelpdeskGroups) ||
            (Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canInspectHelpdeskDomainUsers))) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-ad-gpo':
      return (
        (policy?.canViewHelpdeskAdGpo !== undefined
          ? Boolean(policy.canViewHelpdeskAdGpo)
          : Boolean(policy?.canViewHelpdeskAdAudit) ||
            Boolean(policy?.canViewHelpdeskUsers) ||
            Boolean(policy?.canViewHelpdeskGroups) ||
            (Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canInspectHelpdeskDomainUsers))) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-ad-computers':
      return (
        (policy?.canViewHelpdeskAdComputers !== undefined
          ? Boolean(policy.canViewHelpdeskAdComputers)
          : Boolean(policy?.canViewHelpdeskAdAudit) ||
            Boolean(policy?.canViewHelpdeskUsers) ||
            Boolean(policy?.canViewHelpdeskGroups) ||
            (Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canInspectHelpdeskDomainUsers))) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-switch-locator':
      return (
        (policy?.canViewHelpdeskSwitchLocator !== undefined
          ? Boolean(policy.canViewHelpdeskSwitchLocator)
          : Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canRunHelpdeskDiagnostics)) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-fortigate':
      return (
        (policy?.canViewHelpdeskFortigate !== undefined
          ? Boolean(policy.canViewHelpdeskFortigate)
          : Boolean(policy?.canViewHelpdesk) && Boolean(policy?.canRunHelpdeskDiagnostics)) ||
        isUserDomainAdmin(user)
      );
    case 'helpdesk-fortigate-monitor':
      return (
        (policy?.canViewHelpdeskFortigateMonitor !== undefined
          ? Boolean(policy.canViewHelpdeskFortigateMonitor)
          : Boolean(policy?.canViewHelpdeskFortigate)) ||
        isUserDomainAdmin(user)
      );
    case 'manageengine-sdp':
    case 'manageengine-sdp-reports':
      return (
        (policy?.canViewManageEngineSdp !== undefined
          ? Boolean(policy.canViewManageEngineSdp)
          : Boolean(policy?.canViewHelpdesk) ||
            Boolean(policy?.canViewHelpdeskFortigate) ||
            Boolean(policy?.canViewHelpdeskUsers)) ||
        isUserDomainAdmin(user)
      );
    case 'manageengine-assets':
      return (
        (policy?.canViewManageEngineAssets !== undefined
          ? Boolean(policy.canViewManageEngineAssets)
          : policy?.canViewManageEngineSdp !== undefined
          ? Boolean(policy.canViewManageEngineSdp)
          : Boolean(policy?.canViewHelpdesk) ||
            Boolean(policy?.canViewHelpdeskFortigate) ||
            Boolean(policy?.canViewHelpdeskUsers)) ||
        isUserDomainAdmin(user)
      );
    case 'voip-imagicle':
      return (
        (policy?.canViewVoipImagicle !== undefined
          ? Boolean(policy.canViewVoipImagicle)
          : false) ||
        isUserDomainAdmin(user)
      );
    case 'communications':
      return policy?.canViewCommunications !== undefined ? Boolean(policy?.canViewCommunications) : true;
    case 'profile-security':
      return true;
    case 'settings-session-recording':
      return canUserManageSessionRecordingSettings(user, policy);
    case 'settings':
    case 'general-settings':
    case 'settings-services':
    case 'settings-ldap':
    case 'settings-update':
    case 'settings-groups':
    case 'settings-users':
    case 'settings-ad':
    case 'settings-rbac':
    case 'settings-backup':
    case 'settings-log-retention':
    case 'settings-email':
      // STRICT RBAC RULE: Settings menu and all its sub-menu items are exclusively reserved for Super Admin!
      return false;
    default:
      return true;
  }
}

let inMemorySimulatedRoleId: string = 'actual-user';

export function loadSimulatedRoleId(): string {
  return inMemorySimulatedRoleId;
}

export function saveSimulatedRoleId(policyId: string): void {
  inMemorySimulatedRoleId = policyId;
  localStorage.removeItem(STORAGE_KEYS.ACTIVE_SIMULATED_ROLE);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nettopology_simulated_role_changed', { detail: { policyId } }));
  }
}

// ==========================================
// Simulation & Diagnostic Helpers
// ==========================================

export async function simulateTestADConnection(cfg: ActiveDirectoryConfig): Promise<ADTestResult> {
  const startTime = Date.now();
  // Simulate network probe
  await new Promise((res) => setTimeout(res, 900));
  const latency = Math.floor(Math.random() * 4) + 1.2;

  const logs = [
    `[LDAP Probe] Initiating TCP handshake to ${cfg.server}:${cfg.port}...`,
    `[LDAP Probe] Socket connection established in ${latency}ms.`,
    cfg.useSsl
      ? `[TLS/SSL] Handshake validated with Certificate Authority (Subject: CN=${cfg.server}).`
      : `[LDAP] Cleartext LDAP connection active (Port ${cfg.port}).`,
    `[Kerberos/Bind] Attempting simple bind for account "${cfg.bindUser}"...`,
    `[Kerberos/Bind] Credentials accepted. Bind status: SUCCESS (0x0).`,
    `[RootDSE] Querying Directory BaseDN "${cfg.baseDn}"...`,
    `[Search] Root container accessible: ${cfg.groupSearchBase}`,
    `[Search] User container accessible: ${cfg.userSearchBase}`,
    `[Summary] Domain Controller "${cfg.domain}" is HEALTHY & SYNCHRONIZED.`,
  ];

  return {
    success: true,
    latency_ms: latency,
    message: `ارتباط با اکتیو دایرکتوری ${cfg.domain} روی سرور ${cfg.server} با موفقیت برقرار شد.`,
    serverBanner: `Microsoft Windows Server 2022 Active Directory Domain Controller (Domain: ${cfg.domain})`,
    sslValid: cfg.useSsl,
    bindSuccess: true,
    logs,
  };
}

// ==========================================
// Device Sticky Notes Persistence (DB & Local)
// ==========================================

export async function syncDeviceNotesFromDatabase(): Promise<CustomTopologyStickyNote[]> {
  try {
    const token = localStorage.getItem('nettopology_auth_token_v1') || sessionStorage.getItem('nettopology_auth_token_v1');
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/settings/device-notes', { headers });
    if (res.ok) {
      const data = await res.json();
      const notes: CustomTopologyStickyNote[] = Array.isArray(data?.notes)
        ? data.notes
        : Array.isArray(data)
        ? data
        : [];
      if (Array.isArray(notes)) {
        localStorage.setItem(STORAGE_KEYS.DEVICE_STICKY_NOTES, JSON.stringify(notes));
        return notes;
      }
    }
  } catch (e) {
    console.warn('[Sync Device Notes Error]', e);
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEVICE_STICKY_NOTES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function syncNoteIntoLocalMaps(note: CustomTopologyStickyNote): void {
  const mapKeys = ['nettopology_custom_maps_v2', 'net_topology_custom_maps_v2'];
  const targetDevId = note.linkedDeviceId;
  const cleanTargetDevId = targetDevId?.replace(/^hw-/, '');
  const hwTargetDevId = cleanTargetDevId ? 'hw-' + cleanTargetDevId : undefined;

  mapKeys.forEach((key) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const maps = JSON.parse(raw);
      if (!Array.isArray(maps)) return;

      let hasChanges = false;
      const updatedMaps = maps.map((m: any) => {
        if (!m) return m;
        const currentNotes: CustomTopologyStickyNote[] = Array.isArray(m.stickyNotes) ? m.stickyNotes : [];
        const exists = currentNotes.some(
          (sn) =>
            sn.id === note.id ||
            (targetDevId &&
              (sn.linkedDeviceId === targetDevId ||
                sn.linkedDeviceId === cleanTargetDevId ||
                sn.linkedDeviceId === hwTargetDevId))
        );

        let newNotes: CustomTopologyStickyNote[];
        if (exists) {
          hasChanges = true;
          newNotes = currentNotes.map((sn) => {
            if (
              sn.id === note.id ||
              (targetDevId &&
                (sn.linkedDeviceId === targetDevId ||
                  sn.linkedDeviceId === cleanTargetDevId ||
                  sn.linkedDeviceId === hwTargetDevId))
            ) {
              return {
                ...sn,
                id: note.id,
                title: note.title,
                content: note.content,
                color: note.color || sn.color,
                updatedAt: note.updatedAt || new Date().toISOString(),
              };
            }
            return sn;
          });
        } else {
          // Check if map contains this device
          const hasDevice =
            (Array.isArray(m.deviceIds) &&
              (m.deviceIds.includes(targetDevId) ||
                (cleanTargetDevId && m.deviceIds.includes(cleanTargetDevId)) ||
                (hwTargetDevId && m.deviceIds.includes(hwTargetDevId)))) ||
            (m.devicePositions &&
              (m.devicePositions[targetDevId!] ||
                (cleanTargetDevId && m.devicePositions[cleanTargetDevId]) ||
                (hwTargetDevId && m.devicePositions[hwTargetDevId])));

          if (hasDevice) {
            hasChanges = true;
            const devPos =
              (m.devicePositions &&
                (m.devicePositions[targetDevId!] ||
                  (cleanTargetDevId && m.devicePositions[cleanTargetDevId]) ||
                  (hwTargetDevId && m.devicePositions[hwTargetDevId]))) ||
              { x: 200, y: 150 };
            newNotes = [
              ...currentNotes,
              {
                ...note,
                x: (devPos.x || 200) + 80,
                y: (devPos.y || 150) + 40,
              },
            ];
          } else {
            newNotes = currentNotes;
          }
        }

        return {
          ...m,
          stickyNotes: newNotes,
        };
      });

      if (hasChanges) {
        localStorage.setItem(key, JSON.stringify(updatedMaps));
      }
    } catch (e) {}
  });

  // Also sync default map sticky notes in localStorage
  try {
    const rawDefault = localStorage.getItem('nettopology_default_sticky_notes_v1');
    const defaultNotes: CustomTopologyStickyNote[] = rawDefault ? JSON.parse(rawDefault) : [];
    const exists = defaultNotes.some(
      (sn) =>
        sn.id === note.id ||
        (targetDevId &&
          (sn.linkedDeviceId === targetDevId ||
            sn.linkedDeviceId === cleanTargetDevId ||
            sn.linkedDeviceId === hwTargetDevId))
    );

    let updatedDefault: CustomTopologyStickyNote[];
    if (exists) {
      updatedDefault = defaultNotes.map((sn) => {
        if (
          sn.id === note.id ||
          (targetDevId &&
            (sn.linkedDeviceId === targetDevId ||
              sn.linkedDeviceId === cleanTargetDevId ||
              sn.linkedDeviceId === hwTargetDevId))
        ) {
          return {
            ...sn,
            id: note.id,
            title: note.title,
            content: note.content,
            color: note.color || sn.color,
            updatedAt: note.updatedAt || new Date().toISOString(),
          };
        }
        return sn;
      });
    } else {
      updatedDefault = [...defaultNotes, note];
    }
    localStorage.setItem('nettopology_default_sticky_notes_v1', JSON.stringify(updatedDefault));
  } catch (e) {}
}

function removeNoteFromLocalMaps(noteId: string, deviceId?: string): void {
  const mapKeys = ['nettopology_custom_maps_v2', 'net_topology_custom_maps_v2'];
  const cleanTargetDevId = deviceId?.replace(/^hw-/, '');
  const hwTargetDevId = cleanTargetDevId ? 'hw-' + cleanTargetDevId : undefined;

  mapKeys.forEach((key) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const maps = JSON.parse(raw);
      if (!Array.isArray(maps)) return;

      const updatedMaps = maps.map((m: any) => {
        if (!m || !Array.isArray(m.stickyNotes)) return m;
        return {
          ...m,
          stickyNotes: m.stickyNotes.filter((sn: any) => {
            if (noteId && sn.id === noteId) return false;
            if (deviceId && (sn.linkedDeviceId === deviceId || sn.linkedDeviceId === cleanTargetDevId || sn.linkedDeviceId === hwTargetDevId)) return false;
            return true;
          }),
        };
      });
      localStorage.setItem(key, JSON.stringify(updatedMaps));
    } catch (e) {}
  });

  try {
    const rawDefault = localStorage.getItem('nettopology_default_sticky_notes_v1');
    if (rawDefault) {
      const defaultNotes: CustomTopologyStickyNote[] = JSON.parse(rawDefault);
      if (Array.isArray(defaultNotes)) {
        const updatedDefault = defaultNotes.filter((sn) => {
          if (noteId && sn.id === noteId) return false;
          if (deviceId && (sn.linkedDeviceId === deviceId || sn.linkedDeviceId === cleanTargetDevId || sn.linkedDeviceId === hwTargetDevId)) return false;
          return true;
        });
        localStorage.setItem('nettopology_default_sticky_notes_v1', JSON.stringify(updatedDefault));
      }
    }
  } catch (e) {}
}

/**
 * Handle unlinking or reassigning a sticky note from one device to another.
 * Ensures the previous device immediately loses the note across local storage,
 * memory, and database, and attaches it cleanly to the new device (if specified).
 */
export async function handleDeviceNoteLinkChange(
  noteId: string,
  previousDeviceId?: string,
  newDeviceId?: string,
  updatedNote?: CustomTopologyStickyNote
): Promise<void> {
  const cleanPrev = previousDeviceId ? previousDeviceId.replace(/^hw-/, '') : undefined;
  const hwPrev = cleanPrev ? 'hw-' + cleanPrev : undefined;

  const cleanNew = newDeviceId ? newDeviceId.replace(/^hw-/, '') : undefined;
  const hwNew = cleanNew ? 'hw-' + cleanNew : undefined;

  // 1. Update localStorage DEVICE_STICKY_NOTES
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEVICE_STICKY_NOTES);
    let notes: CustomTopologyStickyNote[] = raw ? JSON.parse(raw) : [];
    if (Array.isArray(notes)) {
      // Remove any existing note bound to previousDeviceId or matching this noteId
      notes = notes.filter((n) => {
        if (!n) return false;
        if (n.id === noteId && !newDeviceId) return false;
        if (n.id === noteId && newDeviceId && n.linkedDeviceId !== newDeviceId) return false;
        if (previousDeviceId && (n.linkedDeviceId === previousDeviceId || n.linkedDeviceId === cleanPrev || n.linkedDeviceId === hwPrev)) {
          return false;
        }
        return true;
      });

      // If newDeviceId is specified, add or update note for new device
      if (newDeviceId && updatedNote) {
        const fullNote: CustomTopologyStickyNote = {
          ...updatedNote,
          id: noteId,
          linkedDeviceId: newDeviceId,
          updatedAt: new Date().toISOString(),
        };
        const existingIdx = notes.findIndex(
          (n) =>
            n.id === noteId ||
            n.linkedDeviceId === newDeviceId ||
            n.linkedDeviceId === cleanNew ||
            n.linkedDeviceId === hwNew
        );
        if (existingIdx >= 0) {
          notes[existingIdx] = fullNote;
        } else {
          notes.unshift(fullNote);
        }
      }

      localStorage.setItem(STORAGE_KEYS.DEVICE_STICKY_NOTES, JSON.stringify(notes));
    }
  } catch (e) {}

  // 2. Update default notes & custom maps in localStorage so unlinked note retains note info but drops linkedDeviceId
  try {
    const defaultRaw = localStorage.getItem('nettopology_default_sticky_notes_v1');
    if (defaultRaw) {
      const defaultNotes = JSON.parse(defaultRaw);
      if (Array.isArray(defaultNotes)) {
        const updatedDefault = defaultNotes.map((n) => {
          if (n && n.id === noteId) {
            const next = { ...n, updatedAt: new Date().toISOString() };
            if (newDeviceId) {
              next.linkedDeviceId = newDeviceId;
            } else {
              delete next.linkedDeviceId;
            }
            return next;
          }
          return n;
        });
        localStorage.setItem('nettopology_default_sticky_notes_v1', JSON.stringify(updatedDefault));
      }
    }
  } catch (e) {}

  ['nettopology_custom_maps_v2', 'net_topology_custom_maps_v2'].forEach((key) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const maps = JSON.parse(raw);
      if (!Array.isArray(maps)) return;
      const updatedMaps = maps.map((m: any) => {
        if (!m || !Array.isArray(m.stickyNotes)) return m;
        return {
          ...m,
          stickyNotes: m.stickyNotes.map((sn: any) => {
            if (sn && sn.id === noteId) {
              const next = { ...sn, updatedAt: new Date().toISOString() };
              if (newDeviceId) {
                next.linkedDeviceId = newDeviceId;
              } else {
                delete next.linkedDeviceId;
              }
              return next;
            }
            return sn;
          }),
        };
      });
      localStorage.setItem(key, JSON.stringify(updatedMaps));
    } catch (e) {}
  });

  // 3. Sync with backend API
  try {
    const token = localStorage.getItem('nettopology_auth_token_v1') || sessionStorage.getItem('nettopology_auth_token_v1');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    if (!newDeviceId) {
      // Unlink: delete note from device notes database (pass previousDeviceId to clear device binding)
      const qp = new URLSearchParams();
      if (previousDeviceId) qp.set('deviceId', previousDeviceId);
      qp.set('keepInMap', 'true');
      await fetch(`/api/settings/device-notes/${encodeURIComponent(noteId)}?${qp.toString()}`, {
        method: 'DELETE',
        headers,
      });
    } else if (updatedNote) {
      // Reassign or Link: save new note with newDeviceId and pass previousDeviceId for atomic cleanup
      await fetch('/api/settings/device-notes', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          note: { ...updatedNote, id: noteId, linkedDeviceId: newDeviceId },
          previousDeviceId,
        }),
      }).catch(() => {});
    }
  } catch (e) {
    console.warn('[Sync Link Change Error]', e);
  }

  // 4. Dispatch events so DeviceListView immediately updates
  window.dispatchEvent(
    new CustomEvent('nettopology_device_notes_updated', {
      detail: {
        id: noteId,
        previousDeviceId,
        newDeviceId,
        unlinked: !newDeviceId,
        note: updatedNote && newDeviceId ? { ...updatedNote, linkedDeviceId: newDeviceId } : undefined,
      },
    })
  );
  window.dispatchEvent(new CustomEvent('nettopology_custom_maps_updated'));
}

export async function persistDeviceNoteToDatabase(note: CustomTopologyStickyNote): Promise<CustomTopologyStickyNote> {
  // Clear any tombstone for this device or note in sessionStorage so it is never suppressed
  try {
    const targetDevId = note.linkedDeviceId;
    const cleanTargetDevId = targetDevId?.replace(/^hw-/, '');
    const hwTargetDevId = cleanTargetDevId ? 'hw-' + cleanTargetDevId : undefined;

    const rawDevs = sessionStorage.getItem('nettopology_deleted_devices_tombstone');
    if (rawDevs) {
      const devs: string[] = JSON.parse(rawDevs);
      if (Array.isArray(devs)) {
        const filteredDevs = devs.filter(
          (d) => d !== targetDevId && d !== cleanTargetDevId && d !== hwTargetDevId
        );
        sessionStorage.setItem('nettopology_deleted_devices_tombstone', JSON.stringify(filteredDevs));
      }
    }

    const rawNotes = sessionStorage.getItem('nettopology_deleted_notes_tombstone');
    if (rawNotes) {
      const notes: string[] = JSON.parse(rawNotes);
      if (Array.isArray(notes)) {
        const filteredNotes = notes.filter((id) => id !== note.id);
        sessionStorage.setItem('nettopology_deleted_notes_tombstone', JSON.stringify(filteredNotes));
      }
    }

    // Ensure notes display toggle is enabled so added note is immediately visible
    localStorage.setItem('nettopology_show_sticky_notes', 'true');
  } catch (e) {}

  // Update local cache immediately
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEVICE_STICKY_NOTES);
    const existing: CustomTopologyStickyNote[] = raw ? JSON.parse(raw) : [];
    const targetDevId = note.linkedDeviceId;
    const cleanTargetDevId = targetDevId?.replace(/^hw-/, '');
    // Filter out any prior records that had this noteId or this target device to prevent stale links
    const filtered = existing.filter(
      (n) =>
        n &&
        n.id !== note.id &&
        (!targetDevId ||
          (n.linkedDeviceId !== targetDevId &&
            n.linkedDeviceId !== cleanTargetDevId &&
            n.linkedDeviceId !== 'hw-' + cleanTargetDevId))
    );
    const updated = [note, ...filtered];
    localStorage.setItem(STORAGE_KEYS.DEVICE_STICKY_NOTES, JSON.stringify(updated));
  } catch (e) {}

  // Synchronize local custom maps & default map notes
  syncNoteIntoLocalMaps(note);

  try {
    const token = localStorage.getItem('nettopology_auth_token_v1') || sessionStorage.getItem('nettopology_auth_token_v1');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/settings/device-notes', {
      method: 'POST',
      headers,
      body: JSON.stringify({ note }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.note) {
        syncNoteIntoLocalMaps(data.note);
        window.dispatchEvent(new CustomEvent('nettopology_device_notes_updated', { detail: data.note }));
        window.dispatchEvent(new CustomEvent('nettopology_custom_maps_updated'));
        return data.note;
      }
    }
  } catch (e) {
    console.warn('[Persist Device Note Error]', e);
  }

  window.dispatchEvent(new CustomEvent('nettopology_device_notes_updated', { detail: note }));
  window.dispatchEvent(new CustomEvent('nettopology_custom_maps_updated'));
  return note;
}

export async function deleteDeviceNoteFromDatabase(noteId: string, deviceId?: string): Promise<void> {
  const cleanDevId = deviceId?.replace(/^hw-/, '');
  const hwDevId = cleanDevId ? 'hw-' + cleanDevId : undefined;

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEVICE_STICKY_NOTES);
    const existing: CustomTopologyStickyNote[] = raw ? JSON.parse(raw) : [];
    const updated = existing.filter((n) => {
      if (noteId && n.id === noteId) return false;
      if (deviceId && (n.linkedDeviceId === deviceId || n.linkedDeviceId === cleanDevId || n.linkedDeviceId === hwDevId)) return false;
      return true;
    });
    localStorage.setItem(STORAGE_KEYS.DEVICE_STICKY_NOTES, JSON.stringify(updated));
  } catch (e) {}

  // Clean from local maps and default notes
  removeNoteFromLocalMaps(noteId, deviceId);

  try {
    const token = localStorage.getItem('nettopology_auth_token_v1') || sessionStorage.getItem('nettopology_auth_token_v1');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const queryParams = new URLSearchParams();
    if (deviceId) queryParams.set('deviceId', deviceId);
    const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';

    await fetch(`/api/settings/device-notes/${encodeURIComponent(noteId)}${queryString}`, {
      method: 'DELETE',
      headers,
    });
  } catch (e) {
    console.warn('[Delete Device Note Error]', e);
  }

  window.dispatchEvent(
    new CustomEvent('nettopology_device_notes_updated', {
      detail: { id: noteId, deviceId, deleted: true },
    })
  );
  window.dispatchEvent(new CustomEvent('nettopology_custom_maps_updated'));
}

export function getDeviceNote(
  deviceId: string,
  notes?: CustomTopologyStickyNote[]
): CustomTopologyStickyNote | undefined {
  if (!deviceId) return undefined;
  if (Array.isArray(notes)) {
    return notes.find((n) => n && n.linkedDeviceId === deviceId);
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEVICE_STICKY_NOTES);
    if (!raw) return undefined;
    const list: CustomTopologyStickyNote[] = JSON.parse(raw);
    return Array.isArray(list) ? list.find((n) => n && n.linkedDeviceId === deviceId) : undefined;
  } catch {
    return undefined;
  }
}

