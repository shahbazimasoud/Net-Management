import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense } from 'react';
import { Navbar, ThemeType } from './components/Navbar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { HomeDashboardView } from './components/HomeDashboardView';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { wipeHelpdeskRamOnLogout } from './services/helpdeskRamSession';
import {
  patchHelpdeskUserRamSnapshot,
  wipeHelpdeskUserRamOnLogout,
} from './services/helpdeskUserRamSession';
import {
  patchHelpdeskGroupRamSnapshot,
  wipeHelpdeskGroupRamOnLogout,
} from './services/helpdeskGroupRamSession';
import { wipeHelpdeskAdReportRamOnLogout } from './services/helpdeskAdReportRamSession';
import { wipeHelpdeskAdAuditRamOnLogout } from './services/helpdeskAdAuditRamSession';
import {
  handoffAndInvestigateFromAdAudit,
  wipeHelpdeskAdInvestigatorRamOnLogout,
} from './services/helpdeskAdInvestigatorRamSession';
import { wipeHelpdeskAdGpoRamOnLogout } from './services/helpdeskAdGpoRamSession';
import { wipeHelpdeskAdComputersRamOnLogout } from './services/helpdeskAdComputersRamSession';
import { wipeHelpdeskSwitchLocatorRamOnLogout } from './services/helpdeskSwitchLocatorRamSession';
import { wipeHelpdeskFortigateRamOnLogout } from './services/helpdeskFortigateRamSession';
import {
  warmupFortigateMonitorOnLogin,
  wipeFortigateMonitorCacheOnLogout,
} from './services/fortigateMonitorSessionCache';
import {
  warmupImagicleOnLogin,
  wipeImagicleCacheOnLogout,
} from './services/imagicleSessionCache';
import { NetworkToolsMenu } from './components/tools/NetworkToolsMenu';
import { ToolsDock, StandardModalId, MinimizedStandardModal } from './components/tools/ToolsDock';
import { NetworkToolId, ActiveToolState } from './components/tools/types';
import type { ProfileSubTab } from './components/profile/UserProfileSecurityView';

const DashboardView = lazyWithRetry(() => import('./components/DashboardView'), 'DashboardView');
const DeviceListView = lazyWithRetry(() => import('./components/DeviceListView'), 'DeviceListView');
const SchematicTopologyView = lazyWithRetry(() => import('./components/SchematicTopologyView'), 'SchematicTopologyView');
const PortManagementView = lazyWithRetry(() => import('./components/PortManagementView'), 'PortManagementView');
const CdpLldpScannerView = lazyWithRetry(() => import('./components/CdpLldpScannerView'), 'CdpLldpScannerView');
const TemplateManagementView = lazyWithRetry(() => import('./components/TemplateManagementView'), 'TemplateManagementView');
const AddDeviceModal = lazyWithRetry(() => import('./components/AddDeviceModal'), 'AddDeviceModal');
const EditDeviceModal = lazyWithRetry(() => import('./components/EditDeviceModal'), 'EditDeviceModal');
const MultiTerminalWorkspace = lazyWithRetry(() => import('./components/terminal/MultiTerminalWorkspace'), 'MultiTerminalWorkspace');
const MultiPortWorkspace = lazyWithRetry(() => import('./components/ports/MultiPortWorkspace'), 'MultiPortWorkspace');
const ApplyTemplateModal = lazyWithRetry(() => import('./components/ApplyTemplateModal'), 'ApplyTemplateModal');
const ReleaseNotesModal = lazyWithRetry(() => import('./components/ReleaseNotesModal'), 'ReleaseNotesModal');
const TopologyDiscoveryModal = lazyWithRetry(() => import('./components/TopologyDiscoveryModal'), 'TopologyDiscoveryModal');
const BulkDeviceConfigModal = lazyWithRetry(() => import('./components/BulkDeviceConfigModal'), 'BulkDeviceConfigModal');
const SettingsView = lazyWithRetry(() => import('./components/settings/SettingsView'), 'SettingsView');
const ActiveDirectoryTab = lazyWithRetry(() => import('./components/settings/ActiveDirectoryTab'), 'ActiveDirectoryTab');
const GeneralSettingsView = lazyWithRetry(() => import('./components/settings/GeneralSettingsView'), 'GeneralSettingsView');
const PanelServicesView = lazyWithRetry(() => import('./components/settings/PanelServicesView'), 'PanelServicesView');
const LdapConnectionSettingsView = lazyWithRetry(() => import('./components/settings/LdapConnectionSettingsView'), 'LdapConnectionSettingsView');
const PanelUpdateSettingsView = lazyWithRetry(() => import('./components/settings/PanelUpdateSettingsView'), 'PanelUpdateSettingsView');
const EmailSettingsView = lazyWithRetry(() => import('./components/settings/EmailSettingsView'), 'EmailSettingsView');
const TelegramAlertsSettingsView = lazyWithRetry(() => import('./components/settings/TelegramAlertsSettingsView'), 'TelegramAlertsSettingsView');
const LogRetentionSettingsView = lazyWithRetry(() => import('./components/settings/LogRetentionSettingsView'), 'LogRetentionSettingsView');
const SessionRecordingSettingsView = lazyWithRetry(() => import('./components/settings/SessionRecordingSettingsView'), 'SessionRecordingSettingsView');
const AuditLogsView = lazyWithRetry(() => import('./components/logs/AuditLogsView'), 'AuditLogsView');
const CommunicationsCenterView = lazyWithRetry(() => import('./components/comms/CommunicationsCenterView'), 'CommunicationsCenterView');
const UserProfileSecurityView = lazyWithRetry(() => import('./components/profile/UserProfileSecurityView'), 'UserProfileSecurityView');
const RemoteServersView = lazyWithRetry(() => import('./components/servers/RemoteServersView'), 'RemoteServersView');
const LicensesView = lazyWithRetry(() => import('./components/licenses/LicensesView'), 'LicensesView');
const ContractsView = lazyWithRetry(() => import('./components/licenses/ContractsView'), 'ContractsView');
const SslCertificatesView = lazyWithRetry(() => import('./components/licenses/SslCertificatesView'), 'SslCertificatesView');
const HelpDeskView = lazyWithRetry(() => import('./components/HelpDeskView'), 'HelpDeskView');
const HelpDeskUsersView = lazyWithRetry(() => import('./components/HelpDeskUsersView'), 'HelpDeskUsersView');
const HelpDeskGroupsView = lazyWithRetry(() => import('./components/HelpDeskGroupsView'), 'HelpDeskGroupsView');
const HelpDeskAdReportView = lazyWithRetry(() => import('./components/HelpDeskAdReportView'), 'HelpDeskAdReportView');
const HelpDeskAdAuditView = lazyWithRetry(() => import('./components/HelpDeskAdAuditView'), 'HelpDeskAdAuditView');
const HelpDeskAdInvestigatorView = lazyWithRetry(() => import('./components/HelpDeskAdInvestigatorView'), 'HelpDeskAdInvestigatorView');
const HelpDeskAdGpoView = lazyWithRetry(() => import('./components/HelpDeskAdGpoView'), 'HelpDeskAdGpoView');
const HelpDeskAdComputersView = lazyWithRetry(() => import('./components/HelpDeskAdComputersView'), 'HelpDeskAdComputersView');
const HelpDeskSwitchLocatorView = lazyWithRetry(() => import('./components/HelpDeskSwitchLocatorView'), 'HelpDeskSwitchLocatorView');
const HelpDeskFortigateView = lazyWithRetry(() => import('./components/HelpDeskFortigateView'), 'HelpDeskFortigateView');
const HelpDeskFortigateMonitorView = lazyWithRetry(() => import('./components/HelpDeskFortigateMonitorView'), 'HelpDeskFortigateMonitorView');
const ManageEngineSdpView = lazyWithRetry(() => import('./components/ManageEngineSdpView'), 'ManageEngineSdpView');
const ManageEngineSdpReportsView = lazyWithRetry(() => import('./components/ManageEngineSdpReportsView'), 'ManageEngineSdpReportsView');
const ManageEngineAssetsView = lazyWithRetry(() => import('./components/ManageEngineAssetsView'), 'ManageEngineAssetsView');
const VoipImagicleView = lazyWithRetry(() => import('./components/VoipImagicleView'), 'VoipImagicleView');
const IpSubnetModal = lazyWithRetry(() => import('./components/tools/IpSubnetModal'), 'IpSubnetModal');
const PasswordGeneratorModal = lazyWithRetry(() => import('./components/tools/PasswordGeneratorModal'), 'PasswordGeneratorModal');
const PortScannerModal = lazyWithRetry(() => import('./components/tools/PortScannerModal'), 'PortScannerModal');
const DnsUtilitiesModal = lazyWithRetry(() => import('./components/tools/DnsUtilitiesModal'), 'DnsUtilitiesModal');
const TracerouteModal = lazyWithRetry(() => import('./components/tools/TracerouteModal'), 'TracerouteModal');
const CertLookupModal = lazyWithRetry(() => import('./components/tools/CertLookupModal'), 'CertLookupModal');
const HeaderAnalyzerModal = lazyWithRetry(() => import('./components/tools/HeaderAnalyzerModal'), 'HeaderAnalyzerModal');
const UpsCalculatorModal = lazyWithRetry(() => import('./components/tools/UpsCalculatorModal'), 'UpsCalculatorModal');
const HostCheckerModal = lazyWithRetry(() => import('./components/tools/HostCheckerModal'), 'HostCheckerModal');
const PasswordVaultModal = lazyWithRetry(() => import('./components/vault/PasswordVaultModal'), 'PasswordVaultModal');
const MacIpTrackerModal = lazyWithRetry(() => import('./components/tools/MacIpTrackerModal'), 'MacIpTrackerModal');
import { updateDocumentFavicon } from './utils/favicon';
import { Wrench, ChevronUp } from 'lucide-react';
import { APP_VERSION } from './appVersion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Device, TopologyData, isMikroTikDevice } from './types';
import {
  fetchDevices,
  fetchTopology,
  addDevice,
  updateDevice,
  deleteDevice,
  pingAllDevices,
  pingDevice,
  runCdpLldpScan,
  resetDemoData,
  fetchDevicePorts,
  fetchRemoteServers,
  fetchRemoteServerTags,
  fetchLicensesApi,
  fetchContractsApi,
  writeMemory,
  fetchUserSidebarPreferences,
  saveUserSidebarPreferences,
} from './services/api';
import { appDataCache } from './services/dataCache';
import { connectCommsWebSocket, fetchUnreadCommsCounts } from './services/commsApi';
import {
  applyCommsPresenceSnapshot,
  applyCommsPresenceUpdate,
  resetCommsPresenceStore,
} from './services/commsPresence';
import {
  logDeviceAddition,
  logDeviceDeletion,
  logDeviceUpdate,
  logDeviceCommand
} from './services/auditLogger';
import { useLanguage } from './i18n';
import { useAuth } from './context/AuthContext';
import { useModalDock } from './context/ModalDockContext';
import { LoginPage } from './components/login/LoginPage';
import { NetworkSocketLoader } from './components/common/NetworkSocketLoader';
import {
  getEffectiveUserPolicy,
  isTabAllowed,
  syncAccessPoliciesFromDatabase,
  syncLocalGroupsFromDatabase,
  syncDeviceGroupsFromDatabase,
  loadAccessPolicies,
  loadLocalGroups,
  loadDeviceGroups,
  loadSimulatedRoleId,
  loadActiveDirectoryConfig,
  saveActiveDirectoryConfig,
  syncActiveDirectoryConfigFromDatabase,
  loadGeneralSettings,
  syncGeneralSettingsFromDatabase,
} from './services/settingsStorage';
import { AccessPolicy, LocalGroup, DeviceGroup, ActiveDirectoryConfig, PanelGeneralSettings, ApprovalGatePayload } from './types';
import {
  isDeviceActionPermitted,
  evaluateDeviceActionDecision,
  isUserDomainAdmin,
  isUserSuperAdmin,
  isTemplateApplyPermitted,
  canUserManageSessionRecordingSettings,
} from './utils/rbac';
import { ApprovalGateModal } from './components/common/ApprovalGateModal';
import {
  ApprovalGateResolution,
  installGlobalApprovalFetchInterceptor,
  preflightActionApproval,
  registerApprovalGateHandler,
} from './utils/approvalGateBridge';
import { FooterTeamChatDock } from './components/comms/FooterTeamChatDock';
const ShareToChatModal = lazyWithRetry(() => import('./components/comms/ShareToChatModal'), 'ShareToChatModal');
const ChannelHandoverModal = lazyWithRetry(() => import('./components/comms/ChannelHandoverModal'), 'ChannelHandoverModal');
const ManageChannelMembersModal = lazyWithRetry(() => import('./components/comms/ManageChannelMembersModal'), 'ManageChannelMembersModal');
import { HttpErrorPage } from './components/common/HttpErrorPage';

const TAB_PRELOADERS: Partial<Record<ActiveTab, () => Promise<any>>> = {
  dashboard: () => DashboardView.preload(),
  devices: () => DeviceListView.preload(),
  schematic: () => SchematicTopologyView.preload(),
  templates: () => TemplateManagementView.preload(),
  'remote-servers': () => RemoteServersView.preload(),
  'remote-linux': () => RemoteServersView.preload(),
  'remote-windows': () => RemoteServersView.preload(),
  'remote-tags': () => RemoteServersView.preload(),
  ports: () => PortManagementView.preload(),
  scanner: () => CdpLldpScannerView.preload(),
  logs: () => AuditLogsView.preload(),
  communications: () => CommunicationsCenterView.preload(),
  'profile-security': () => UserProfileSecurityView.preload(),
  licenses: () => LicensesView.preload(),
  contracts: () => ContractsView.preload(),
  'ssl-certificates': () => SslCertificatesView.preload(),
  helpdesk: () => HelpDeskView.preload(),
  'helpdesk-users': () => HelpDeskUsersView.preload(),
  'helpdesk-groups': () => HelpDeskGroupsView.preload(),
  'helpdesk-ad-report': () => HelpDeskAdReportView.preload(),
  'helpdesk-ad-audit': () => HelpDeskAdAuditView.preload(),
  'helpdesk-ad-investigator': () => HelpDeskAdInvestigatorView.preload(),
  'helpdesk-ad-gpo': () => HelpDeskAdGpoView.preload(),
  'helpdesk-ad-computers': () => HelpDeskAdComputersView.preload(),
  'helpdesk-switch-locator': () => HelpDeskSwitchLocatorView.preload(),
  'helpdesk-fortigate': () => HelpDeskFortigateView.preload(),
  'helpdesk-fortigate-monitor': () => HelpDeskFortigateMonitorView.preload(),
  'manageengine-sdp': () => ManageEngineSdpView.preload(),
  'manageengine-sdp-reports': () => ManageEngineSdpReportsView.preload(),
  'manageengine-assets': () => ManageEngineAssetsView.preload(),
  'voip-imagicle': () => VoipImagicleView.preload(),
  settings: () => GeneralSettingsView.preload(),
  'general-settings': () => GeneralSettingsView.preload(),
  'settings-groups': () => SettingsView.preload(),
  'settings-users': () => SettingsView.preload(),
  'settings-rbac': () => SettingsView.preload(),
  'settings-backup': () => SettingsView.preload(),
  'settings-ad': () => ActiveDirectoryTab.preload(),
  'settings-log-retention': () => LogRetentionSettingsView.preload(),
  'settings-session-recording': () => SessionRecordingSettingsView.preload(),
  'settings-services': () => PanelServicesView.preload(),
  'settings-ldap': () => LdapConnectionSettingsView.preload(),
  'settings-update': () => PanelUpdateSettingsView.preload(),
  'settings-email': () => EmailSettingsView.preload(),
  'settings-alerts': () => TelegramAlertsSettingsView.preload(),
};

export default function App() {
  const { t, isRtl, isEn, language, setLanguage } = useLanguage();
  const {
    isAuthenticated,
    isLoading: isAuthLoading,
    user,
    effectivePolicy: authEffectivePolicy,
    sessionTimeoutMinutes,
    sessionTimeoutMode,
    sessionExpiresAt,
    logout,
  } = useAuth();
  const {
    dockedModals,
    restoreAllModals,
    closeAllModals,
    setActiveTabContext,
    registerTabNavigator,
  } = useModalDock();
  const MAX_CACHED_TABS = 4;
  const [activeTab, setActiveTabState] = useState<ActiveTab>('home');
  const [visitedTabs, setVisitedTabs] = useState<ActiveTab[]>(() => ['home']);
  const [lastRemoteFilter, setLastRemoteFilter] = useState<'all' | 'linux' | 'windows' | 'tags'>('all');

  const preloadTab = useCallback((tab: ActiveTab) => {
    TAB_PRELOADERS[tab]?.().catch(() => {});
  }, []);

  const setActiveTab = useCallback((nextTab: ActiveTab) => {
    TAB_PRELOADERS[nextTab]?.().catch(() => {});
    setActiveTabState(nextTab);
  }, []);

  useEffect(() => {
    setVisitedTabs((prev) => {
      const filtered = prev.filter((tab) => tab !== activeTab && tab !== 'home');
      const next: ActiveTab[] = ['home'];
      if (activeTab !== 'home') {
        next.push(activeTab);
      }
      for (const tab of filtered) {
        if (next.length >= MAX_CACHED_TABS) break;
        next.push(tab);
      }
      if (next.length === prev.length && next.every((tab, idx) => tab === prev[idx])) {
        return prev;
      }
      return next;
    });
  }, [activeTab]);

  useEffect(() => {
    setActiveTabContext(activeTab);
    if (
      activeTab === 'remote-servers' ||
      activeTab === 'remote-linux' ||
      activeTab === 'remote-windows' ||
      activeTab === 'remote-tags'
    ) {
      setLastRemoteFilter(
        activeTab === 'remote-linux'
          ? 'linux'
          : activeTab === 'remote-windows'
          ? 'windows'
          : activeTab === 'remote-tags'
          ? 'tags'
          : 'all'
      );
    }
  }, [activeTab, setActiveTabContext]);

  useEffect(() => {
    registerTabNavigator((tab) => setActiveTab(tab as ActiveTab));
  }, [registerTabNavigator, setActiveTab]);

  const hasDockedForTabs = useCallback(
    (tabs: ActiveTab[]) => dockedModals.some((m) => !!m.ownerTab && tabs.includes(m.ownerTab as ActiveTab)),
    [dockedModals]
  );

  const shouldKeepTabMounted = useCallback(
    (tabs: ActiveTab | ActiveTab[]) => {
      const list = Array.isArray(tabs) ? tabs : [tabs];
      return list.some((tab) => activeTab === tab || visitedTabs.includes(tab)) || hasDockedForTabs(list);
    },
    [activeTab, visitedTabs, hasDockedForTabs]
  );

  const [devices, setDevices] = useState<Device[]>([]);
  const [topology, setTopology] = useState<TopologyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPathname, setCurrentPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [gatewayBootError, setGatewayBootError] = useState<{
    code: 502 | 503 | 504;
    message?: string;
    details?: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncPath = () => setCurrentPathname(window.location.pathname);
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [unreadCommsCount, setUnreadCommsCount] = useState<number>(0);
  const [commsLiveRevision, setCommsLiveRevision] = useState<number>(0);
  const [focusedCommsNotificationId, setFocusedCommsNotificationId] = useState<string | null>(null);
  const [focusedCommsViewMode, setFocusedCommsViewMode] = useState<'inbox' | 'channels' | 'tracker' | 'approvals' | null>(null);
  const [focusedApprovalId, setFocusedApprovalId] = useState<string | null>(null);
  const [focusedCommsChannelId, setFocusedCommsChannelId] = useState<string | null>(null);
  const [focusedProfileSubTab, setFocusedProfileSubTab] = useState<ProfileSubTab | null>(null);
  const [focusedAuditSection, setFocusedAuditSection] = useState<'recordings' | 'logins' | 'blocked' | null>(null);
  const [focusedAuditServerId, setFocusedAuditServerId] = useState<string>('');
  const [focusedAuditApprovalId, setFocusedAuditApprovalId] = useState<string>('');
  const openServerRecordings = useCallback((serverId?: string, approvalRequestId?: string) => {
    setFocusedAuditSection('recordings');
    setFocusedAuditServerId(serverId || '');
    setFocusedAuditApprovalId(approvalRequestId || '');
    setActiveTab('logs');
  }, []);
  const openAuditSectionFromHome = useCallback((section: 'logins' | 'blocked') => {
    setFocusedAuditSection(section);
    setActiveTab('logs');
  }, []);
  useEffect(() => {
    if (activeTab !== 'logs' && focusedAuditApprovalId) {
      setFocusedAuditApprovalId('');
    }
  }, [activeTab, focusedAuditApprovalId]);
  const openNotificationSettings = useCallback(() => {
    setFocusedProfileSubTab('notifications');
    setActiveTab('profile-security');
  }, []);
  const [approvalGateState, setApprovalGateState] = useState<{
    isOpen: boolean;
    payload: ApprovalGatePayload | null;
    resolveFn: ((resolution: ApprovalGateResolution) => void) | null;
  }>({ isOpen: false, payload: null, resolveFn: null });

  // RBAC Access Control States (Synchronized directly with PostgreSQL database via Bearer Token)
  const [policies, setPolicies] = useState<AccessPolicy[]>([]);
  const [localGroups, setLocalGroups] = useState<LocalGroup[]>([]);
  const [deviceGroups, setDeviceGroups] = useState<DeviceGroup[]>([]);
  const [simulatedRoleId, setSimulatedRoleId] = useState<string>('actual-user');
  const [adConfig, setAdConfig] = useState<ActiveDirectoryConfig>(() => loadActiveDirectoryConfig());

  // Synchronize policies & groups from database
  useEffect(() => {
    if (isAuthenticated) {
      syncAccessPoliciesFromDatabase().then((p) => {
        if (Array.isArray(p) && p.length > 0) setPolicies(p);
      }).catch(() => {});
      syncLocalGroupsFromDatabase().then((g) => {
        if (Array.isArray(g) && g.length > 0) setLocalGroups(g);
      }).catch(() => {});
      syncDeviceGroupsFromDatabase().then((dg) => {
        if (Array.isArray(dg) && dg.length > 0) setDeviceGroups(dg);
      }).catch(() => {});
      syncActiveDirectoryConfigFromDatabase().then((cfg) => {
        if (cfg) setAdConfig(cfg);
      }).catch(() => {});
    }
  }, [isAuthenticated]);

  // Live Communications & Notifications WebSocket subscription
  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCommsCount(0);
      resetCommsPresenceStore();
      return;
    }

    let cancelled = false;
    fetchUnreadCommsCounts(true)
      .then((res) => {
        if (!cancelled) {
          setUnreadCommsCount(res.unreadCount ?? 0);
        }
      })
      .catch(() => {});

    const conn = connectCommsWebSocket((evt) => {
      if (cancelled) return;
      if (evt.type === 'ping' || evt.type === 'pong') return;
      if (evt.type === 'presence:snapshot') {
        applyCommsPresenceSnapshot(evt.statuses);
        return;
      }
      if (evt.type === 'presence:updated') {
        applyCommsPresenceUpdate(evt);
        window.dispatchEvent(new CustomEvent('nettop-comms-ws-event', { detail: evt }));
        return;
      }
      window.dispatchEvent(new CustomEvent('nettop-comms-ws-event', { detail: evt }));

      const nextUnread = 'unreadCount' in evt && typeof evt.unreadCount === 'number' ? evt.unreadCount : undefined;
      if (nextUnread !== undefined) {
        setUnreadCommsCount(nextUnread);
      }

      if (
        evt.type === 'channel:message' ||
        evt.type === 'channel:created' ||
        evt.type === 'channel:updated' ||
        evt.type === 'channel:removed'
      ) {
        appDataCache.invalidate('comms:unread');
        appDataCache.invalidate('comms:channels');
        if ('channelId' in evt && evt.channelId) {
          appDataCache.invalidate(`comms:channel:${evt.channelId}`);
        } else if ('channel' in evt && evt.channel?.id) {
          appDataCache.invalidate(`comms:channel:${evt.channel.id}`);
        }
        return;
      }

      if (
        evt.type === 'notification:created' ||
        evt.type === 'notification:updated' ||
        evt.type === 'notification:read_all' ||
        evt.type === 'approval:updated' ||
        evt.type === 'jit_grant:updated'
      ) {
        appDataCache.invalidate('comms:');
        if (
          evt.type === 'approval:updated' ||
          evt.type === 'jit_grant:updated' ||
          evt.type === 'notification:created'
        ) {
          appDataCache.invalidate('approvals:');
        }
        setCommsLiveRevision((r) => r + 1);
        if (evt.type === 'approval:updated' || evt.type === 'jit_grant:updated') {
          window.dispatchEvent(
            new CustomEvent('nettop-jit-grants-updated', { detail: evt })
          );
        }
        if (nextUnread === undefined && evt.type !== 'jit_grant:updated') {
          fetchUnreadCommsCounts(true)
            .then((res) => {
              if (!cancelled) setUnreadCommsCount(res.unreadCount ?? 0);
            })
            .catch(() => {});
        }
      }
    });

    return () => {
      cancelled = true;
      conn.close();
      resetCommsPresenceStore();
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && (activeTab === 'settings-ldap' || activeTab === 'settings-ad' || activeTab === 'settings-rbac')) {
      syncActiveDirectoryConfigFromDatabase().then((cfg) => {
        if (cfg) setAdConfig(cfg);
      }).catch(() => {});
    }
  }, [isAuthenticated, activeTab]);

  const handleSaveAdConfig = (updated: ActiveDirectoryConfig, skipBackendPost = false) => {
    setAdConfig(updated);
    saveActiveDirectoryConfig(updated, { skipBackendPost });
  };

  // Listen for real-time RBAC policy and simulated role events
  useEffect(() => {
    const handlePoliciesChanged = (e: any) => {
      if (e.detail?.policies) {
        setPolicies(e.detail.policies);
      } else {
        setPolicies(loadAccessPolicies());
      }
    };
    const handleSimRoleChanged = (e: any) => {
      setSimulatedRoleId(loadSimulatedRoleId());
    };
    const handleDeviceGroupsChanged = (e: any) => {
      if (e.detail?.groups) {
        setDeviceGroups(e.detail.groups);
      } else {
        setDeviceGroups(loadDeviceGroups());
      }
    };
    const handleAdConfigChanged = (e: any) => {
      if (e.detail?.config) {
        setAdConfig(e.detail.config);
      } else {
        syncActiveDirectoryConfigFromDatabase().then((cfg) => {
          if (cfg) setAdConfig(cfg);
        }).catch(() => {});
      }
    };
    window.addEventListener('nettopology_access_policies_changed', handlePoliciesChanged);
    window.addEventListener('nettopology_simulated_role_changed', handleSimRoleChanged);
    window.addEventListener('nettopology_device_groups_changed', handleDeviceGroupsChanged);
    window.addEventListener('nettopology_ad_config_changed', handleAdConfigChanged);
    return () => {
      window.removeEventListener('nettopology_access_policies_changed', handlePoliciesChanged);
      window.removeEventListener('nettopology_simulated_role_changed', handleSimRoleChanged);
      window.removeEventListener('nettopology_device_groups_changed', handleDeviceGroupsChanged);
      window.removeEventListener('nettopology_ad_config_changed', handleAdConfigChanged);
    };
  }, []);

  // Compute live effective policy for logged-in user:
  // Primary authority is PostgreSQL database returned via Bearer Token (authEffectivePolicy).
  // Only an authorized Administrator can temporarily preview simulated policies in the simulator.
  const effectivePolicy = useMemo(() => {
    const isSuperAdmin =
      user &&
      ((user.username || '').toLowerCase() === 'admin' ||
        (user.role || '').toLowerCase().includes('super admin'));

    if (isSuperAdmin && simulatedRoleId && simulatedRoleId !== 'actual-user') {
      const simPolicy = policies.find((p) => p.id === simulatedRoleId);
      if (simPolicy) return simPolicy;
    }

    // Default to the authoritative policy verified and provided by PostgreSQL
    if (authEffectivePolicy) return authEffectivePolicy;

    // In-memory calculation if server policy is pending
    return getEffectiveUserPolicy(user, policies, localGroups, simulatedRoleId);
  }, [authEffectivePolicy, user, policies, localGroups, simulatedRoleId]);

  // Database-authoritative authorized devices for current user session
  const authorizedDevices = useMemo(() => {
    if (!effectivePolicy || effectivePolicy.targetScope === 'all') {
      return devices;
    }

    // 1. Authoritative IDs calculated by PostgreSQL backend in effectivePolicy
    if (Array.isArray(effectivePolicy.allowedDeviceIds)) {
      const allowedSet = new Set(effectivePolicy.allowedDeviceIds);
      return devices.filter((d) => allowedSet.has(d.id));
    }

    // 2. Client-side evaluation fallback based on database-loaded groups
    if (effectivePolicy.targetScope === 'groups') {
      const targetGroupSet = new Set(
        (effectivePolicy.targetGroupIds || []).map((id) => (id || '').trim().toLowerCase())
      );
      const allowedDevIds = new Set<string>();
      for (const g of deviceGroups) {
        const gid = (g.id || '').trim().toLowerCase();
        const gname = (g.name || '').trim().toLowerCase();
        if (targetGroupSet.has(gid) || targetGroupSet.has(gname)) {
          const ids = g.deviceIds || (g as any).device_ids || [];
          ids.forEach((id: string) => allowedDevIds.add(id));
        }
      }
      return devices.filter((d) => allowedDevIds.has(d.id));
    }

    if (effectivePolicy.targetScope === 'specific') {
      const targetDevIds = new Set(effectivePolicy.targetDeviceIds || []);
      return devices.filter((d) => targetDevIds.has(d.id));
    }

    return devices;
  }, [devices, effectivePolicy, deviceGroups]);

  // Database-authoritative authorized topology graph
  const authorizedTopology = useMemo(() => {
    if (!topology) return null;
    if (!effectivePolicy || effectivePolicy.targetScope === 'all') {
      return topology;
    }
    const allowedSet = new Set(authorizedDevices.map((d) => d.id));
    const filteredNodes = (topology.nodes || []).filter((n) => allowedSet.has(n.id));
    const filteredLinks = (topology.links || []).filter(
      (l) => allowedSet.has(l.source) && allowedSet.has(l.target)
    );
    return {
      ...topology,
      nodes: filteredNodes,
      links: filteredLinks,
      summary: {
        ...topology.summary,
        total_nodes: filteredNodes.length,
        total_links: filteredLinks.length,
        core_switches: filteredNodes.filter((d: any) => d.type === 'switch' && (d.role || '').includes('Core')).length,
        access_switches: filteredNodes.filter((d: any) => d.type === 'switch' && (d.role || '').includes('Access')).length,
        routers: filteredNodes.filter((d: any) => d.type === 'router').length,
        access_points: filteredNodes.filter((d: any) => d.type === 'access_point').length,
      },
    };
  }, [topology, authorizedDevices, effectivePolicy]);

  const isSuperAdmin = isUserSuperAdmin(user, effectivePolicy);
  const wasAuthenticatedRef = useRef<boolean>(isAuthenticated);

  // Ensure every fresh login and logout cleanly initializes on the Home Dashboard landing page
  useEffect(() => {
    const wasAuth = wasAuthenticatedRef.current;
    wasAuthenticatedRef.current = isAuthenticated;
    if (isAuthenticated !== wasAuth) {
      setActiveTabState('home');
      setVisitedTabs(['home']);
    }
  }, [isAuthenticated]);

  // Enforce access control: Automatically route authenticated user to an accessible tab only if current tab is denied
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (effectivePolicy && !isTabAllowed(activeTab, effectivePolicy, user)) {
      const candidateTabs: ActiveTab[] = [
        'home',
        'dashboard',
        'schematic',
        'devices',
        'remote-servers',
        'licenses',
        'contracts',
        'ssl-certificates',
        'helpdesk',
        'helpdesk-users',
        'helpdesk-groups',
        'helpdesk-ad-report',
        'helpdesk-ad-audit',
        'helpdesk-ad-investigator',
        'helpdesk-ad-gpo',
        'helpdesk-ad-computers',
        'helpdesk-switch-locator',
        'helpdesk-fortigate',
        'helpdesk-fortigate-monitor',
        'manageengine-sdp',
        'manageengine-sdp-reports',
        'manageengine-assets',
        'ports',
        'scanner',
        'templates',
        'logs',
        'communications',
        'profile-security',
      ];
      const firstAllowed = candidateTabs.find((t) => isTabAllowed(t, effectivePolicy, user)) || 'home';
      if (firstAllowed !== activeTab) {
        setActiveTab(firstAllowed);
      }
    }
  }, [isAuthenticated, effectivePolicy, activeTab, user]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 5000);
  }, []);

  // Install global Phase 3 same-origin /api/* fetch interceptor & Approval Gate host handler
  useEffect(() => {
    installGlobalApprovalFetchInterceptor();
    const unregister = registerApprovalGateHandler(
      (payload) =>
        new Promise<ApprovalGateResolution>((resolve) => {
          setApprovalGateState({
            isOpen: true,
            payload,
            resolveFn: resolve,
          });
        })
    );
    const onApprovalNotice = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail) {
        showToast(isEn ? detail.textEn : detail.textFa);
      }
    };
    window.addEventListener('nettop-approval-notice', onApprovalNotice);
    return () => {
      unregister();
      window.removeEventListener('nettop-approval-notice', onApprovalNotice);
    };
  }, [isEn, showToast]);

  // General Panel Configuration State
  const [generalSettings, setGeneralSettings] = useState<PanelGeneralSettings>(() => loadGeneralSettings());

  // Helper to determine if a theme is light
  const isThemeLight = (t: ThemeType) => t === 'light';

  // Theme State (User personal preference takes priority, falling back to Super Admin system default)
  const [panelTheme, setPanelTheme] = useState<ThemeType>(() => {
    try {
      const userCustomized = localStorage.getItem('user_customized_theme') === 'true';
      const saved = (localStorage.getItem('panel_theme') as ThemeType);
      if (userCustomized && saved) {
        if (typeof document !== 'undefined') {
          if (isThemeLight(saved)) {
            document.documentElement.classList.remove('dark');
            document.documentElement.classList.add('light');
            document.body?.classList.remove('dark');
            document.body?.classList.add('light');
          } else {
            document.documentElement.classList.add('dark');
            document.documentElement.classList.remove('light');
            document.body?.classList.add('dark');
            document.body?.classList.remove('light');
          }
          ['theme-obsidian', 'theme-emerald', 'theme-cobalt', 'theme-rose', 'theme-amber', 'theme-light', 'theme-google-dark'].forEach((c) => {
            document.documentElement.classList.remove(c);
            document.body?.classList.remove(c);
          });
          document.documentElement.classList.add(`theme-${saved}`);
          document.body?.classList.add(`theme-${saved}`);
        }
        return saved;
      }
      const initialSettings = loadGeneralSettings();
      const activeTheme = initialSettings?.defaultTheme || saved || 'obsidian';
      if (typeof document !== 'undefined') {
        if (isThemeLight(activeTheme)) {
          document.documentElement.classList.remove('dark');
          document.documentElement.classList.add('light');
          document.body?.classList.remove('dark');
          document.body?.classList.add('light');
        } else {
          document.documentElement.classList.add('dark');
          document.documentElement.classList.remove('light');
          document.body?.classList.add('dark');
          document.body?.classList.remove('light');
        }
        ['theme-obsidian', 'theme-emerald', 'theme-cobalt', 'theme-rose', 'theme-amber', 'theme-light', 'theme-google-dark'].forEach((c) => {
          document.documentElement.classList.remove(c);
          document.body?.classList.remove(c);
        });
        document.documentElement.classList.add(`theme-${activeTheme}`);
        document.body?.classList.add(`theme-${activeTheme}`);
      }
      return activeTheme;
    } catch {
      return 'obsidian';
    }
  });

  const changeTheme = useCallback((newTheme: ThemeType, isUserAction: boolean = true) => {
    setPanelTheme(newTheme);
    const isLight = newTheme === 'light';
    try {
      localStorage.setItem('panel_theme', newTheme);
      localStorage.setItem('theme_mode', isLight ? 'light' : 'dark');
      if (isUserAction) {
        localStorage.setItem('user_customized_theme', 'true');
      }
    } catch {}
    if (typeof document !== 'undefined') {
      if (isLight) {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
        document.body?.classList.remove('dark');
        document.body?.classList.add('light');
      } else {
        document.documentElement.classList.add('dark');
        document.documentElement.classList.remove('light');
        document.body?.classList.add('dark');
        document.body?.classList.remove('light');
      }
      ['theme-obsidian', 'theme-emerald', 'theme-cobalt', 'theme-rose', 'theme-amber', 'theme-light', 'theme-google-dark'].forEach((c) => {
        document.documentElement.classList.remove(c);
        document.body?.classList.remove(c);
      });
      document.documentElement.classList.add(`theme-${newTheme}`);
      document.body?.classList.add(`theme-${newTheme}`);
    }
  }, []);

  // Central theme watchdog: always keep document.documentElement and document.body synchronized with panelTheme
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isLight = isThemeLight(panelTheme);
    if (isLight) {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.body?.classList.remove('dark');
      document.body?.classList.add('light');
    } else {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
      document.body?.classList.add('dark');
      document.body?.classList.remove('light');
    }
    ['theme-obsidian', 'theme-emerald', 'theme-cobalt', 'theme-rose', 'theme-amber', 'theme-light', 'theme-google-dark'].forEach((c) => {
      document.documentElement.classList.remove(c);
      document.body?.classList.remove(c);
    });
    document.documentElement.classList.add(`theme-${panelTheme}`);
    document.body?.classList.add(`theme-${panelTheme}`);
  }, [panelTheme]);

  const resetThemeToDefault = useCallback(() => {
    try {
      localStorage.removeItem('user_customized_theme');
    } catch {}
    const defaultTheme = generalSettings?.defaultTheme || 'obsidian';
    changeTheme(defaultTheme, false);
  }, [generalSettings, changeTheme]);

  // Apply settings to entire panel (Super Admin default configuration for new sessions)
  // Apply settings to entire panel (Super Admin default configuration for new sessions)
  const applyGlobalSettings = useCallback((settings: PanelGeneralSettings) => {
    setGeneralSettings(settings);
    if (settings.panelTitle && typeof document !== 'undefined') {
      document.title = settings.panelTitle;
    }
    // Update browser tab favicon dynamically
    updateDocumentFavicon(settings);
    // Only apply default theme if user has NOT explicitly chosen a personal theme preference
    const userHasCustomTheme = localStorage.getItem('user_customized_theme') === 'true';
    if (!userHasCustomTheme && settings.defaultTheme) {
      changeTheme(settings.defaultTheme, false);
    }
    // Only apply default language if user has NOT explicitly chosen a personal language preference
    const userHasCustomLanguage = localStorage.getItem('user_customized_language') === 'true';
    if (!userHasCustomLanguage && settings.defaultLanguage && (settings.defaultLanguage === 'fa' || settings.defaultLanguage === 'en')) {
      if (settings.defaultLanguage !== language) {
        setLanguage(settings.defaultLanguage, false);
      }
    }
  }, [changeTheme, setLanguage, language]);

  const applyGlobalSettingsRef = useRef(applyGlobalSettings);
  applyGlobalSettingsRef.current = applyGlobalSettings;

  // Gate initial screen rendering until client either has valid localStorage settings
  // or fetches the authoritative Appearance & Themes defaults from the database (prevents FOUC/flicker)
  const [isInitialSettingsResolved, setIsInitialSettingsResolved] = useState<boolean>(() => {
    try {
      const cached = localStorage.getItem('nettopology_general_settings_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          return true;
        }
      }
    } catch {}
    return false;
  });

  useEffect(() => {
    let isCancelled = false;

    // Safety timeout: unblock quickly (800ms) so initial screen never stalls on slow links
    const timeoutId = setTimeout(() => {
      if (!isCancelled) {
        setIsInitialSettingsResolved(true);
      }
    }, 800);

    syncGeneralSettingsFromDatabase()
      .then((settings) => {
        if (!isCancelled && settings) {
          applyGlobalSettingsRef.current(settings);
        }
      })
      .catch((err) => {
        console.warn('Initial general settings sync notice:', err);
      })
      .finally(() => {
        if (!isCancelled) {
          clearTimeout(timeoutId);
          setIsInitialSettingsResolved(true);
        }
      });

    return () => {
      isCancelled = true;
      clearTimeout(timeoutId);
    };
  }, []);

  // Listen for real-time global settings changes broadcast across the panel
  useEffect(() => {
    const handleSettingsChanged = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const updated = detail?.settings as PanelGeneralSettings | undefined;
      if (updated) {
        applyGlobalSettingsRef.current(updated);
      }
    };
    window.addEventListener('nettopology_general_settings_changed', handleSettingsChanged);
    return () => {
      window.removeEventListener('nettopology_general_settings_changed', handleSettingsChanged);
    };
  }, []);

  // Continuously sync document title to active panel title
  useEffect(() => {
    if (generalSettings?.panelTitle && typeof document !== 'undefined') {
      document.title = generalSettings.panelTitle;
    }
  }, [generalSettings?.panelTitle]);

  // Cross-tab synchronization via local storage event (zero network overhead, active across all states)
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'nettopology_general_settings_v1' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed) applyGlobalSettingsRef.current(parsed);
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Periodic and focus-based general settings re-sync from PostgreSQL database
  // Strictly gated to authenticated sessions: NEVER runs on LoginPage to eliminate repetitive network calls
  useEffect(() => {
    if (!isAuthenticated) return;

    const handleFocus = () => {
      syncGeneralSettingsFromDatabase().then((settings) => {
        if (settings) applyGlobalSettingsRef.current(settings);
      }).catch(() => {});
    };

    // Periodic synchronization from PostgreSQL database (propagates Super Admin changes to active sessions)
    // Relaxed to 5 minutes (300,000ms) for authenticated session background sync to eliminate aggressive traffic
    const pollTimer = setInterval(() => {
      syncGeneralSettingsFromDatabase().then((settings) => {
        if (settings) applyGlobalSettingsRef.current(settings);
      }).catch(() => {});
    }, 300000);

    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(pollTimer);
    };
  }, [isAuthenticated]);

  // Wipe volatile HelpDesk RAM sessions on logout & prefetch FortiGate Live Monitor on login
  useEffect(() => {
    if (!isAuthenticated || !user) {
      wipeHelpdeskRamOnLogout();
      wipeHelpdeskUserRamOnLogout();
      wipeHelpdeskGroupRamOnLogout();
      wipeHelpdeskAdReportRamOnLogout();
      wipeHelpdeskAdAuditRamOnLogout();
      wipeHelpdeskAdInvestigatorRamOnLogout();
      wipeHelpdeskAdGpoRamOnLogout();
      wipeHelpdeskAdComputersRamOnLogout();
      wipeHelpdeskSwitchLocatorRamOnLogout();
      wipeHelpdeskFortigateRamOnLogout();
      wipeFortigateMonitorCacheOnLogout();
      wipeImagicleCacheOnLogout();
      return;
    }

    const canMonitor =
      isUserSuperAdmin(user, effectivePolicy) ||
      isUserDomainAdmin(user) ||
      (Boolean(effectivePolicy) &&
        ((effectivePolicy.canViewHelpdeskFortigateMonitor !== undefined
          ? effectivePolicy.canViewHelpdeskFortigateMonitor === true
          : effectivePolicy.canViewHelpdeskFortigate === true) ||
          isTabAllowed('helpdesk-fortigate-monitor', effectivePolicy, user)));

    if (canMonitor) {
      void warmupFortigateMonitorOnLogin(
        String(user.id || user.username || ''),
        true
      );
    }

    const canVoipImagicle =
      isUserSuperAdmin(user, effectivePolicy) ||
      isUserDomainAdmin(user) ||
      (Boolean(effectivePolicy) &&
        (effectivePolicy.canViewVoipImagicle === true ||
          isTabAllowed('voip-imagicle', effectivePolicy, user)));

    if (canVoipImagicle) {
      void warmupImagicleOnLogin(
        String(user.id || user.username || ''),
        true
      );
    }
  }, [isAuthenticated, user, effectivePolicy]);

  // Effective Session Timeout Auto-Logout (per-user custom duration or org default; supports idle & fixed modes and 0=unlimited)
  useEffect(() => {
    if (!isAuthenticated) return;
    const rawTimeoutMin = sessionTimeoutMinutes ?? generalSettings.sessionInactivityTimeoutMin ?? 60;
    if (!Number.isFinite(rawTimeoutMin) || rawTimeoutMin <= 0) {
      return;
    }
    const mode: 'idle' | 'fixed' = sessionTimeoutMode || generalSettings.sessionTimeoutMode || 'idle';
    const timeoutMs = rawTimeoutMin * 60 * 1000;

    let timer: ReturnType<typeof setTimeout>;

    if (mode === 'fixed') {
      const parsedExp = sessionExpiresAt ? Date.parse(sessionExpiresAt) : NaN;
      const delayMs = Number.isFinite(parsedExp)
        ? Math.max(1000, parsedExp - Date.now())
        : timeoutMs;
      timer = setTimeout(() => {
        showToast(
          isEn
            ? 'Maximum session duration reached. Logging out...'
            : 'حداکثر مدت مجاز باز ماندن نشست به پایان رسید. در حال خروج...'
        );
        logout();
      }, delayMs);
      return () => clearTimeout(timer);
    }

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        showToast(
          isEn
            ? 'Session timed out due to inactivity. Logging out...'
            : 'نشست کاربری به دلیل عدم فعالیت منقضی شد. در حال خروج...'
        );
        logout();
      }, timeoutMs);
    };

    resetTimer();

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    activityEvents.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));

    return () => {
      clearTimeout(timer);
      activityEvents.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [
    isAuthenticated,
    sessionTimeoutMinutes,
    sessionTimeoutMode,
    sessionExpiresAt,
    generalSettings.sessionInactivityTimeoutMin,
    generalSettings.sessionTimeoutMode,
    logout,
    isEn,
    showToast,
  ]);

  const sidebarUserScopeKey = useMemo(() => {
    const rawId = String(user?.id || user?.username || 'default').trim().toLowerCase();
    return rawId.replace(/[^a-z0-9_.:-]/g, '_') || 'default';
  }, [user?.id, user?.username]);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [sidebarWidthPx, setSidebarWidthPx] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem('sidebar_width_px'));
      if (Number.isFinite(raw) && raw >= 160 && raw <= 600) {
        return Math.round(raw);
      }
    } catch {}
    return 256;
  });

  // Load & hydrate per-user sidebar width and collapse state from local cache + PostgreSQL
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    let active = true;
    const widthKey = `sidebar_width_px:${sidebarUserScopeKey}`;
    const collapseKey = `sidebar_collapsed:${sidebarUserScopeKey}`;
    try {
      const cachedWidth = Number(localStorage.getItem(widthKey));
      if (Number.isFinite(cachedWidth) && cachedWidth >= 160 && cachedWidth <= 600) {
        setSidebarWidthPx(Math.round(cachedWidth));
      } else {
        setSidebarWidthPx(256);
      }
      const cachedCollapsed = localStorage.getItem(collapseKey);
      if (cachedCollapsed === 'true' || cachedCollapsed === 'false') {
        setIsSidebarCollapsed(cachedCollapsed === 'true');
      }
    } catch {}

    fetchUserSidebarPreferences()
      .then((resp) => {
        if (!active || !resp?.preferences) return;
        const dbWidth = Number(resp.preferences.sidebarWidthPx);
        if (Number.isFinite(dbWidth) && dbWidth >= 160 && dbWidth <= 600) {
          const rounded = Math.round(dbWidth);
          setSidebarWidthPx(rounded);
          try {
            localStorage.setItem(widthKey, String(rounded));
          } catch {}
        }
        if (typeof resp.preferences.isCollapsed === 'boolean') {
          setIsSidebarCollapsed(resp.preferences.isCollapsed);
          try {
            localStorage.setItem(collapseKey, String(resp.preferences.isCollapsed));
          } catch {}
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isAuthenticated, user, sidebarUserScopeKey]);

  const toggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sidebar_collapsed', String(next));
        localStorage.setItem(`sidebar_collapsed:${sidebarUserScopeKey}`, String(next));
      } catch {}
      if (isAuthenticated && user) {
        saveUserSidebarPreferences({ sidebarWidthPx, isCollapsed: next }).catch(() => {});
      }
      return next;
    });
  };

  const handleSidebarResizeCommit = useCallback(
    (nextWidthPx: number, shouldExpand = false) => {
      const clamped = Math.min(600, Math.max(160, Math.round(nextWidthPx)));
      setSidebarWidthPx(clamped);
      const nextCollapsed = shouldExpand ? false : isSidebarCollapsed;
      if (shouldExpand && isSidebarCollapsed) {
        setIsSidebarCollapsed(false);
      }
      try {
        localStorage.setItem('sidebar_width_px', String(clamped));
        localStorage.setItem(`sidebar_width_px:${sidebarUserScopeKey}`, String(clamped));
        if (shouldExpand) {
          localStorage.setItem('sidebar_collapsed', 'false');
          localStorage.setItem(`sidebar_collapsed:${sidebarUserScopeKey}`, 'false');
        }
      } catch {}
      if (isAuthenticated && user) {
        saveUserSidebarPreferences({
          sidebarWidthPx: clamped,
          isCollapsed: nextCollapsed,
        }).catch(() => {});
      }
    },
    [isAuthenticated, user, isSidebarCollapsed, sidebarUserScopeKey]
  );

  // Mobile & tablet (< lg) navigation drawer state (always starts closed so content fills screen)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleResize = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        setIsMobileMenuOpen(false);
      }
    };
    handleResize(mq);
    mq.addEventListener('change', handleResize);
    return () => mq.removeEventListener('change', handleResize);
  }, []);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [activePortDevices, setActivePortDevices] = useState<(Device | null)[]>([]);
  const portInspectorDevice = activePortDevices[0] || null;
  const setPortInspectorDevice = useCallback((dev: Device | null | ((prev: Device | null) => Device | null)) => {
    setActivePortDevices((prevList) => {
      if (dev === null) {
        return [];
      }
      if (typeof dev === 'function') {
        const current = prevList[0] || null;
        const next = dev(current);
        if (!next) {
          if (prevList.length <= 1) return [];
          const nextList = [...prevList];
          nextList[0] = null;
          return nextList;
        }
        if (prevList.length <= 1) return [next];
        const nextList = [...prevList];
        nextList[0] = next;
        return nextList;
      }
      if (prevList.length <= 1) {
        return [dev];
      }
      const nextList = [...prevList];
      nextList[0] = dev;
      return nextList;
    });
  }, []);
  const [activeTerminals, setActiveTerminals] = useState<(Device | null)[]>([]);
  const [applyTemplateDevice, setApplyTemplateDevice] = useState<Device | null>(null);
  const [applyPreselectedTemplateId, setApplyPreselectedTemplateId] = useState<string | undefined>(undefined);
  const [isReleaseNotesOpen, setIsReleaseNotesOpen] = useState(false);
  const [isDiscoveryModalOpen, setIsDiscoveryModalOpen] = useState(false);
  const [isBulkConfigOpen, setIsBulkConfigOpen] = useState(false);
  const [bulkConfigDevices, setBulkConfigDevices] = useState<Device[]>([]);

  // Network Tools Suite State
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const [activeTools, setActiveTools] = useState<ActiveToolState[]>([]);

  const handleOpenTool = (id: NetworkToolId) => {
    setActiveTools((prev) => {
      const existing = prev.find((t) => t.id === id);
      if (existing) {
        return prev.map((t) => (t.id === id ? { ...t, isMinimized: false } : t));
      }
      const labelMap: Record<NetworkToolId, { en: string; fa: string; badge?: string }> = {
        ip_subnetting: { en: 'IP Subnetting', fa: 'ساب‌نتینگ آی‌پی', badge: 'IPv4/v6' },
        password_gen: { en: 'Password Gen', fa: 'تولید پسورد', badge: 'Crypto' },
        port_scanner: { en: 'Port Scanner', fa: 'اسکنر پورت', badge: 'TCP' },
        net_utils: { en: 'DNS & Ping', fa: 'ابزارهای DNS و پینگ', badge: 'DNS' },
        trace_tools: { en: 'Traceroute', fa: 'ردیابی مسیر', badge: 'Trace' },
        cert_lookup: { en: 'SSL Inspector', fa: 'بررسی گواهی', badge: 'TLS' },
        header_analyzer: { en: 'Header Analyzer', fa: 'تحلیل هدرها', badge: 'HTTP' },
        ups_calculator: { en: 'UPS & Battery Sizing', fa: 'محاسبه‌گر باتری یوپی‌اس', badge: 'Power' },
        host_checker: { en: 'Global Host Checker', fa: 'هاست چکر بین‌المللی', badge: 'Multi-Country' },
        password_vault: { en: 'Password Vault', fa: 'کیف امن گذرواژه', badge: 'AES-256' },
        mac_ip_tracker: { en: 'MAC & IP Tracker', fa: 'ردیاب مک و آی‌پی', badge: 'CAM/ARP' }
      };
      const meta = labelMap[id];
      return [
        ...prev,
        {
          id,
          isMinimized: false,
          labelEn: meta.en,
          labelFa: meta.fa,
          badge: meta.badge
        }
      ];
    });
  };

  const handleMinimizeTool = (id: NetworkToolId) => {
    setActiveTools((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isMinimized: true } : t))
    );
  };

  const handleCloseTool = (id: NetworkToolId) => {
    setActiveTools((prev) => prev.filter((t) => t.id !== id));
  };

  const isToolOpen = (id: NetworkToolId) => {
    const tool = activeTools.find((t) => t.id === id);
    return !!tool && !tool.isMinimized;
  };
  const isToolMounted = (id: NetworkToolId) => activeTools.some((t) => t.id === id);

  // Standard Modals Minimized State
  const [minimizedModals, setMinimizedModals] = useState<MinimizedStandardModal[]>([]);
  const [attentionModalId, setAttentionModalId] = useState<string | null>(null);
  const attentionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerDockAttention = useCallback((modalId: string, messageEn: string, messageFa: string) => {
    setAttentionModalId(modalId);
    showToast(isEn ? messageEn : messageFa);
    if (attentionTimerRef.current) {
      clearTimeout(attentionTimerRef.current);
    }
    attentionTimerRef.current = setTimeout(() => {
      setAttentionModalId(null);
    }, 4500);
  }, [isEn, showToast]);

  const handleClearAttention = useCallback(() => {
    setAttentionModalId(null);
    if (attentionTimerRef.current) {
      clearTimeout(attentionTimerRef.current);
    }
  }, []);

  const handleMinimizeStandardModal = (modal: MinimizedStandardModal) => {
    setMinimizedModals((prev) => {
      if (prev.some((m) => m.id === modal.id)) return prev;
      return [...prev, modal];
    });
  };

  const handleRestoreStandardModal = (id: StandardModalId) => {
    setMinimizedModals((prev) => prev.filter((m) => m.id !== id));
    if (id === 'add_device') setIsAddModalOpen(true);
    if (id === 'release_notes') setIsReleaseNotesOpen(true);
    if (id === 'topology_discovery') setIsDiscoveryModalOpen(true);
    if (id === 'bulk_device_config') {
      if (!effectivePolicy || effectivePolicy.canBulkConfigureDevices !== false) {
        setIsBulkConfigOpen(true);
      }
    }
    handleClearAttention();
  };

  const handleCloseStandardModal = (id: StandardModalId) => {
    setMinimizedModals((prev) => prev.filter((m) => m.id !== id));
    if (id === 'add_device') setIsAddModalOpen(false);
    if (id === 'edit_device') setEditingDevice(null);
    if (id === 'port_inspector') setPortInspectorDevice(null);
    if (id === 'terminal') setActiveTerminals([]);
    if (id === 'apply_template') {
      setApplyTemplateDevice(null);
      setApplyPreselectedTemplateId(undefined);
    }
    if (id === 'release_notes') setIsReleaseNotesOpen(false);
    if (id === 'topology_discovery') setIsDiscoveryModalOpen(false);
    if (id === 'bulk_device_config') {
      setIsBulkConfigOpen(false);
      setBulkConfigDevices([]);
    }
    handleClearAttention();
  };

  const handleCloseAllMinimized = useCallback(() => {
    setMinimizedModals([]);
    setActiveTools((prev) => prev.filter((t) => !t.isMinimized));
    setIsAddModalOpen(false);
    setEditingDevice(null);
    setPortInspectorDevice(null);
    setActiveTerminals([]);
    setApplyTemplateDevice(null);
    setApplyPreselectedTemplateId(undefined);
    setIsReleaseNotesOpen(false);
    setIsDiscoveryModalOpen(false);
    setIsBulkConfigOpen(false);
    setBulkConfigDevices([]);
    closeAllModals();
    handleClearAttention();
  }, [closeAllModals, handleClearAttention]);

  const handleRestoreAllMinimized = useCallback(() => {
    const modalIds = minimizedModals.map((m) => m.id);
    setMinimizedModals([]);
    if (modalIds.includes('add_device')) setIsAddModalOpen(true);
    if (modalIds.includes('release_notes')) setIsReleaseNotesOpen(true);
    if (modalIds.includes('topology_discovery')) setIsDiscoveryModalOpen(true);
    if (modalIds.includes('bulk_device_config')) {
      if (!effectivePolicy || effectivePolicy.canBulkConfigureDevices !== false) {
        setIsBulkConfigOpen(true);
      }
    }
    setActiveTools((prev) => prev.map((t) => ({ ...t, isMinimized: false })));
    restoreAllModals();
    handleClearAttention();
  }, [minimizedModals, effectivePolicy, restoreAllModals, handleClearAttention]);

  const isModalMinimized = useCallback(
    (id: StandardModalId) => minimizedModals.some((m) => m.id === id),
    [minimizedModals]
  );

  // Safe Modal Opening Handlers with Attention Trigger when modal already exists (Issue 5)
  const handleOpenAddModal = useCallback(() => {
    const isSuperAdmin = Boolean(
      user &&
      ((user.username || '').toLowerCase() === 'admin' ||
        (user.role || '').toLowerCase().includes('super admin'))
    );

    const canIntroduce = isSuperAdmin || !effectivePolicy || (
      effectivePolicy.canAddDevice !== undefined
        ? Boolean(effectivePolicy.canAddDevice)
        : effectivePolicy.defaultDevicePermissions?.add_device !== undefined
        ? Boolean(effectivePolicy.defaultDevicePermissions.add_device)
        : effectivePolicy.canManageDevices !== false
    );

    if (!canIntroduce) {
      showToast(
        isEn
          ? 'Access Denied: You do not have permission to introduce new network devices.'
          : 'عدم دسترسی: شما مجوز معرفی و ثبت تجهیز جدید در شبکه را ندارید.'
      );
      return;
    }

    if (isModalMinimized('add_device')) {
      triggerDockAttention(
        'add_device',
        'Add Device window is already minimized in the dock. Click to restore.',
        'پنجره افزودن تجهیز در نوار پایین باز است. جهت بازگشت روی آن کلیک کنید.'
      );
      return;
    }
    setIsAddModalOpen(true);
  }, [user, effectivePolicy, isEn, isModalMinimized, triggerDockAttention, showToast]);

  const handleOpenEditDevice = useCallback((dev: Device) => {
    if (isModalMinimized('edit_device')) {
      const name = editingDevice?.name || (isEn ? 'Device' : 'تجهیز');
      triggerDockAttention(
        'edit_device',
        `Edit modal for ${name} is already open in the dock.`,
        `پنجره ویرایش برای ${name} در نوار پایین باز است.`
      );
      return;
    }
    setEditingDevice(dev);
  }, [isModalMinimized, editingDevice, isEn, triggerDockAttention]);

  const handleInspectPorts = useCallback((dev: Device) => {
    if (isModalMinimized('port_inspector')) {
      const firstDev = activePortDevices.find((d) => d !== null);
      const currentName = firstDev ? firstDev.name : (isEn ? 'Device' : 'تجهیز');
      triggerDockAttention(
        'port_inspector',
        `Port Inspector for ${currentName} is already minimized in the dock. Click to restore or close it.`,
        `پنجره مدیریت پورت (${currentName}) در نوار پایین باز است. لطفاً ابتدا روی آن کلیک کنید یا آن را ببندید.`
      );
      return;
    }
    setActivePortDevices((prev) => {
      if (prev.length === 0) return [dev];
      const emptyIdx = prev.indexOf(null);
      if (emptyIdx !== -1) {
        const next = [...prev];
        next[emptyIdx] = dev;
        return next;
      }
      if (prev.length === 1 && prev[0]?.id === dev.id) return prev;
      const alreadyPresent = prev.some((d) => d?.id === dev.id);
      if (!alreadyPresent && prev.length < 4) {
        return [...prev, dev];
      }
      return [dev];
    });
    // Fetch fresh authoritative device ports in background to eliminate stale memory props
    fetchDevicePorts(dev.id).then((res) => {
      if (res?.ports && Array.isArray(res.ports)) {
        setActivePortDevices((prevList) =>
          prevList.map((d) => (d && d.id === dev.id ? { ...d, ports: res.ports } : d))
        );
        setDevices((prevDevs) =>
          prevDevs.map((d) => (d.id === dev.id ? { ...d, ports: res.ports } : d))
        );
      }
    }).catch(() => {});
  }, [isModalMinimized, activePortDevices, isEn, triggerDockAttention]);

  const openTerminal = useCallback(async (dev: Device | null, initialPort?: string) => {
    if (!dev) {
      setActiveTerminals([]);
      return;
    }
    // Strict tri-state RBAC check: allow | require_approval | deny
    const terminalDecision = evaluateDeviceActionDecision(authEffectivePolicy, dev.id, 'terminal');
    if (terminalDecision === 'deny') {
      showToast(
        isEn
          ? `Access Denied: You do not have permission to access terminal on ${dev.name || dev.ip || 'this device'}.`
          : `عدم دسترسی: شما مجوز دسترسی به ترمینال خط فرمان در تجهیز ${dev.name || dev.ip || 'این دستگاه'} را ندارید.`
      );
      return;
    }
    let approvalRequestId: string | undefined;
    if (terminalDecision === 'require_approval') {
      const pre = await preflightActionApproval({
        entityType: 'device',
        entityId: dev.id,
        entityName: dev.name || dev.ip || dev.id,
        actionKey: 'terminal',
        requestedAction: `Open Interactive CLI Terminal (${dev.name || dev.ip || dev.id})`,
        commandPreview: `ssh ${dev.ssh_username || 'admin'}@${dev.ssh_host || dev.ip}:${dev.ssh_port || 22}`,
        actionParams: {
          protocol: 'ssh',
          host: dev.ssh_host || dev.ip,
          port: dev.ssh_port || 22,
          ...(initialPort ? { initialPort } : {}),
        },
      });
      if (!pre.proceed) {
        if (pre.denied) {
          showToast(isEn ? pre.error || 'Access denied' : pre.errorFa || 'عدم دسترسی');
        }
        return;
      }
      approvalRequestId = pre.approvalRequestId;
    }
    if (isModalMinimized('terminal')) {
      handleRestoreStandardModal('terminal');
    }
    const devWithPort = {
      ...dev,
      ...(initialPort ? { initial_port: initialPort } : {}),
      ...(approvalRequestId ? { approval_request_id: approvalRequestId } : {}),
    };
    setActiveTerminals([devWithPort]);
  }, [isModalMinimized, handleRestoreStandardModal, authEffectivePolicy, isEn, showToast]);

  // Phase 1 Team Chat: Handle RBAC-checked jumps from live Device / Port / Server chat cards
  useEffect(() => {
    const onOpenMentionedEntity = (e: Event) => {
      const detail = (e as CustomEvent<{
        entityType?: 'device' | 'server' | 'port';
        entityId?: string;
        portId?: string;
        action?: 'ports' | 'terminal' | 'view' | 'logs';
        name?: string;
      }>)?.detail;
      if (!detail?.entityType || !detail?.entityId) return;

      if (detail.entityType === 'server') {
        if (detail.action === 'logs') {
          if (
            !isSuperAdmin &&
            (effectivePolicy?.canViewLogs === false ||
              !isTabAllowed('logs', effectivePolicy, user))
          ) {
            showToast(
              isEn
                ? 'Access Denied (RBAC): Audit Logs module is restricted in your policy.'
                : 'عدم دسترسی (RBAC): ماژول لاگ‌های ممیزی در پالیسی کاربری شما مجاز نیست.'
            );
            return;
          }
          setActiveTab('logs');
          return;
        }
        if (
          !isSuperAdmin &&
          (effectivePolicy?.canViewServers === false ||
            !isTabAllowed('remote-servers', effectivePolicy, user))
        ) {
          showToast(
            isEn
              ? 'Access Denied (RBAC): Remote Servers module is restricted in your policy.'
              : 'عدم دسترسی (RBAC): ماژول سرورهای ریموت در پالیسی کاربری شما مجاز نیست.'
          );
          return;
        }
        setActiveTab('remote-servers');
        return;
      }

      if (!isSuperAdmin && effectivePolicy?.canViewDevices === false) {
        showToast(
          isEn
            ? 'Access Denied (RBAC): Network Devices module is restricted in your policy.'
            : 'عدم دسترسی (RBAC): ماژول تجهیزات شبکه در پالیسی کاربری شما غیرفعال است.'
        );
        return;
      }

      const targetDev = authorizedDevices.find(
        (d) => d.id.toLowerCase() === detail.entityId!.trim().toLowerCase()
      );
      if (!targetDev) {
        showToast(
          isEn
            ? 'Access Denied (RBAC): This device is outside your authorized scope or no longer exists.'
            : 'عدم دسترسی (RBAC): این تجهیز خارج از محدوده دسترسی مجاز شما است یا حذف شده است.'
        );
        return;
      }

      if (detail.action === 'terminal') {
        void openTerminal(targetDev, detail.portId);
        return;
      }

      if (detail.action === 'logs') {
        if (!isSuperAdmin && effectivePolicy?.canViewLogs === false) {
          showToast(
            isEn
              ? 'Access Denied (RBAC): Audit & Device Logs are restricted in your policy.'
              : 'عدم دسترسی (RBAC): مشاهده لاگ‌های تجهیز در پالیسی کاربری شما غیرفعال است.'
          );
          return;
        }
        const portDecision = evaluateDeviceActionDecision(
          authEffectivePolicy || effectivePolicy,
          targetDev.id,
          'inspect_ports'
        );
        if (isSuperAdmin || (portDecision !== 'deny' && effectivePolicy?.canViewPorts !== false)) {
          handleInspectPorts(targetDev);
          return;
        }
        if (isTabAllowed('logs', effectivePolicy, user)) {
          setActiveTab('logs');
          return;
        }
        showToast(
          isEn
            ? `Access Denied (RBAC): Cannot open logs for ${targetDev.name || targetDev.ip}.`
            : `عدم دسترسی (RBAC): امکان باز کردن لاگ‌های تجهیز ${targetDev.name || targetDev.ip} وجود ندارد.`
        );
        return;
      }

      if (detail.action === 'ports') {
        const portDecision = evaluateDeviceActionDecision(
          authEffectivePolicy || effectivePolicy,
          targetDev.id,
          'inspect_ports'
        );
        if (
          !isSuperAdmin &&
          (effectivePolicy?.canViewPorts === false || portDecision === 'deny')
        ) {
          showToast(
            isEn
              ? `Access Denied (RBAC): You do not have permission to inspect ports on ${targetDev.name || targetDev.ip}.`
              : `عدم دسترسی (RBAC): شما مجوز مشاهده پورت‌های تجهیز ${targetDev.name || targetDev.ip} را ندارید.`
          );
          return;
        }
        handleInspectPorts(targetDev);
        return;
      }

      if (isTabAllowed('devices', effectivePolicy, user)) {
        setActiveTab('devices');
      } else if (isTabAllowed('schematic', effectivePolicy, user)) {
        setActiveTab('schematic');
      }
    };

    const onOpenApprovalTicket = (e: Event) => {
      const detail = (e as CustomEvent<{ approvalId?: string }>).detail;
      if (!detail?.approvalId) return;
      if (!isTabAllowed('communications', effectivePolicy, user)) {
        showToast(
          isEn
            ? 'Access denied by RBAC policy.'
            : 'عدم دسترسی به مرکز ارتباطات و تاییدیه‌ها مطابق پالیسی کاربری.'
        );
        return;
      }
      setFocusedCommsViewMode('approvals');
      setFocusedApprovalId(detail.approvalId);
      setActiveTab('communications');
    };

    window.addEventListener('nettop-comms-open-entity', onOpenMentionedEntity as EventListener);
    window.addEventListener('nettop-comms-open-approval', onOpenApprovalTicket as EventListener);
    return () => {
      window.removeEventListener('nettop-comms-open-entity', onOpenMentionedEntity as EventListener);
      window.removeEventListener('nettop-comms-open-approval', onOpenApprovalTicket as EventListener);
    };
  }, [
    authorizedDevices,
    effectivePolicy,
    authEffectivePolicy,
    isSuperAdmin,
    user,
    isEn,
    showToast,
    openTerminal,
    handleInspectPorts,
  ]);

  const handleOpenApplyTemplate = useCallback((dev: Device, templateId?: string) => {
    if (isModalMinimized('apply_template')) {
      triggerDockAttention(
        'apply_template',
        'Apply Template modal is already open in the dock.',
        'پنجره اعمال تمپلت در نوار پایین باز است.'
      );
      return;
    }
    setApplyTemplateDevice(dev);
    setApplyPreselectedTemplateId(templateId);
  }, [isModalMinimized, triggerDockAttention]);

  const handleOpenReleaseNotes = useCallback(() => {
    if (isModalMinimized('release_notes')) {
      triggerDockAttention(
        'release_notes',
        'Release Notes modal is already open in the dock.',
        'پنجره گزارش تغییرات در نوار پایین باز است.'
      );
      return;
    }
    setIsReleaseNotesOpen(true);
  }, [isModalMinimized, triggerDockAttention]);

  const handleOpenDiscoveryModal = useCallback(() => {
    if (isModalMinimized('topology_discovery')) {
      triggerDockAttention(
        'topology_discovery',
        'CDP & LLDP Discovery window is already open in the dock.',
        'پنجره کشف توپولوژی در نوار پایین باز است.'
      );
      return;
    }
    setIsDiscoveryModalOpen(true);
  }, [isModalMinimized, triggerDockAttention]);

  // Fullscreen Topology Mode (Hides Navbar header, sidebar, and footer for 100% canvas view)
  const [isTopologyFullscreen, setIsTopologyFullscreen] = useState(false);

  const toggleTopologyFullscreen = useCallback(() => {
    setIsTopologyFullscreen((prev) => {
      const next = !prev;
      if (next) {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      } else {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
      return next;
    });
  }, []);

  // Listen for Escape key and browser fullscreen changes
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopologyFullscreen) {
        setIsTopologyFullscreen(false);
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && isTopologyFullscreen) {
        setIsTopologyFullscreen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isTopologyFullscreen]);

  // Initial load
  const loadData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [devRes, topoRes] = await Promise.all([
        fetchDevices(),
        fetchTopology(),
      ]);
      setDevices(devRes.devices);
      setTopology(topoRes);
      setGatewayBootError(null);
      // Synchronize all open port inspector panes with fresh telemetry without collapsing split panes
      if (devRes?.devices && Array.isArray(devRes.devices)) {
        setActivePortDevices((prevList) => {
          if (!prevList || prevList.length === 0) return prevList;
          return prevList.map((d) => {
            if (!d) return null;
            const fresh = devRes.devices.find((item: Device) => item.id === d.id);
            return fresh ? { ...d, ...fresh } : d;
          });
        });
        setActiveTerminals((prevList) => {
          if (!prevList || prevList.length === 0) return prevList;
          return prevList.map((d) => {
            if (!d) return null;
            const fresh = devRes.devices.find((item: Device) => item.id === d.id);
            return fresh ? { ...d, ...fresh } : d;
          });
        });
      }
    } catch (err) {
      console.warn('[Initial Load] Backend starting up, retrying initial data fetch in 800ms...', err);
      try {
        await new Promise((resolve) => setTimeout(resolve, 800));
        if (!isAuthenticated) return;
        const [devRes, topoRes] = await Promise.all([
          fetchDevices(),
          fetchTopology(),
        ]);
        setDevices(devRes.devices);
        setTopology(topoRes);
        setGatewayBootError(null);
        if (devRes?.devices && Array.isArray(devRes.devices)) {
          setActivePortDevices((prevList) => {
            if (!prevList || prevList.length === 0) return prevList;
            return prevList.map((d) => {
              if (!d) return null;
              const fresh = devRes.devices.find((item: Device) => item.id === d.id);
              return fresh ? { ...d, ...fresh } : d;
            });
          });
          setActiveTerminals((prevList) => {
            if (!prevList || prevList.length === 0) return prevList;
            return prevList.map((d) => {
              if (!d) return null;
              const fresh = devRes.devices.find((item: Device) => item.id === d.id);
              return fresh ? { ...d, ...fresh } : d;
            });
          });
        }
      } catch (retryErr: any) {
        console.warn('Initial data load retry deferred to background polling:', retryErr);
        const st = Number(retryErr?.status);
        if (st === 502 || st === 503 || st === 504) {
          setGatewayBootError((prev) =>
            prev || {
              code: st,
              message: retryErr?.message,
              details: retryErr?.stack || String(retryErr),
            }
          );
        }
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  const portRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (portRefreshTimerRef.current) clearTimeout(portRefreshTimerRef.current);
    };
  }, []);

  // Lightweight debounced refresh after port mutations (skips full topology re-fetch)
  const handleLightweightPortUpdated = useCallback(() => {
    if (!isAuthenticated) return;
    if (portRefreshTimerRef.current) {
      clearTimeout(portRefreshTimerRef.current);
    }
    portRefreshTimerRef.current = setTimeout(async () => {
      try {
        const devRes = await fetchDevices();
        if (devRes?.devices && Array.isArray(devRes.devices)) {
          setDevices(devRes.devices);
          setActivePortDevices((prevList) => {
            if (!prevList || prevList.length === 0) return prevList;
            return prevList.map((d) => {
              if (!d) return null;
              const fresh = devRes.devices.find((item: Device) => item.id === d.id);
              return fresh ? { ...d, ...fresh } : d;
            });
          });
          setActiveTerminals((prevList) => {
            if (!prevList || prevList.length === 0) return prevList;
            return prevList.map((d) => {
              if (!d) return null;
              const fresh = devRes.devices.find((item: Device) => item.id === d.id);
              return fresh ? { ...d, ...fresh } : d;
            });
          });
        }
      } catch (e) {
        console.warn('[Lightweight Port Refresh] Background sync skipped:', e);
      }
    }, 350);
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      loadData();

      // Gentle background pre-fetching for secondary modules (SWR cache warm-up)
      // This guarantees instant zero-delay opening when user navigates to Servers, Licenses, or Contracts
      const prefetchTimer = setTimeout(() => {
        Promise.allSettled([
          appDataCache.query('remote_servers_fleet_full', () => fetchRemoteServers(), { ttlMs: 60_000 }).then((res) => {
            if (res?.servers) appDataCache.set('remote_servers_fleet', res.servers);
          }),
          appDataCache.query('remote_servers_tags_full', () => fetchRemoteServerTags(), { ttlMs: 60_000 }).then((res) => {
            if (res?.tags) appDataCache.set('remote_servers_tags', res.tags);
          }),
          appDataCache.query('licenses_list_full', () => fetchLicensesApi(), { ttlMs: 60_000 }).then((res) => {
            if (res?.licenses) appDataCache.set('licenses_list', res.licenses);
          }),
          appDataCache.query('contracts_list_full', () => fetchContractsApi(), { ttlMs: 60_000 }).then((res) => {
            if (res?.contracts) appDataCache.set('contracts_list', res.contracts);
          }),
        ]);
      }, 3500);

      return () => clearTimeout(prefetchTimer);
    }
  }, [isAuthenticated, loadData]);

  // Periodic reachability polling dynamically driven by general settings (disabled when 0 / Off)
  const isPollingRef = useRef(false);
  useEffect(() => {
    if (!isAuthenticated) return;
    const intervalSec = Number(generalSettings?.telemetryRefreshIntervalSec ?? 0);
    if (!intervalSec || intervalSec <= 0) return; // Completely disabled when 0 or not configured

    const intervalMs = Math.max(10, intervalSec) * 1000;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      refreshStatusesQuietly();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isAuthenticated, generalSettings?.telemetryRefreshIntervalSec]);

  const refreshStatusesQuietly = async () => {
    if (!isAuthenticated || isPollingRef.current) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      isPollingRef.current = true;
      const devRes = await fetchDevices();
      setDevices(devRes.devices);
      if (devRes?.devices && Array.isArray(devRes.devices)) {
        setActivePortDevices((prevList) => {
          if (!prevList || prevList.length === 0) return prevList;
          return prevList.map((d) => {
            if (!d) return null;
            const fresh = devRes.devices.find((item: Device) => item.id === d.id);
            return fresh ? { ...d, ...fresh } : d;
          });
        });
        setActiveTerminals((prevList) => {
          if (!prevList || prevList.length === 0) return prevList;
          return prevList.map((d) => {
            if (!d) return null;
            const fresh = devRes.devices.find((item: Device) => item.id === d.id);
            return fresh ? { ...d, ...fresh } : d;
          });
        });
      }
    } catch (e) {
      // Quiet fail on periodic ping
    } finally {
      isPollingRef.current = false;
    }
  };

  // Full manual refresh (Ping All network devices)
  const handleRefreshAll = async () => {
    try {
      setIsRefreshing(true);
      const pingRes = await pingAllDevices();
      const resultMap = new Map<string, any>();
      if (pingRes && Array.isArray(pingRes.results)) {
        for (const r of pingRes.results) {
          if (r && r.id) resultMap.set(String(r.id).trim(), r);
        }
      }

      const applyPingResults = (list: Device[]) =>
        list.map((d) => {
          const match = resultMap.get(String(d.id).trim());
          if (!match) return d;
          return {
            ...d,
            is_online: Boolean(match.is_online),
            latency_ms: match.is_online ? match.latency_ms : null,
            packet_loss: match.packet_loss,
            last_seen: match.last_seen ?? d.last_seen,
          };
        });

      if (resultMap.size > 0) {
        setDevices((prev) => applyPingResults(prev));
        setTopology((prev) =>
          prev
            ? {
                ...prev,
                nodes: (prev.nodes || []).map((n: any) => {
                  const match = resultMap.get(String(n.id).trim());
                  if (!match) return n;
                  return {
                    ...n,
                    is_online: Boolean(match.is_online),
                    latency_ms: match.is_online ? match.latency_ms : null,
                  };
                }),
              }
            : prev
        );
      }

      // Sync latest catalog from backend while preserving fresh ping results as authoritative
      try {
        const devRes = await fetchDevices();
        if (devRes?.devices && Array.isArray(devRes.devices)) {
          const mergedDevices = resultMap.size > 0 ? applyPingResults(devRes.devices) : devRes.devices;
          setDevices(mergedDevices);
          setActivePortDevices((prevList) => {
            if (!prevList || prevList.length === 0) return prevList;
            return prevList.map((d) => {
              if (!d) return null;
              const fresh = mergedDevices.find((item: Device) => item.id === d.id);
              return fresh ? { ...d, ...fresh } : d;
            });
          });
          setActiveTerminals((prevList) => {
            if (!prevList || prevList.length === 0) return prevList;
            return prevList.map((d) => {
              if (!d) return null;
              const fresh = mergedDevices.find((item: Device) => item.id === d.id);
              return fresh ? { ...d, ...fresh } : d;
            });
          });
        }
      } catch (syncErr) {
        console.warn('[handleRefreshAll] Post-ping device catalog sync skipped:', syncErr);
      }

      const summaryToast = isEn
        ? pingRes?.message_en || t('toast_refresh_success')
        : pingRes?.message || t('toast_refresh_success');
      showToast(summaryToast);
    } catch (err: any) {
      showToast(t('toast_refresh_error', { error: err?.message || 'Ping failed' }));
    } finally {
      setIsRefreshing(false);
    }
  };

  // Ping single device
  const handlePingDevice = async (id: string) => {
    try {
      const res = await pingDevice(id);
      const patchedDevice = res?.device;
      const pr = res?.ping_result;
      if (patchedDevice || pr) {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  ...(patchedDevice || {}),
                  is_online: pr ? Boolean(pr.is_online) : Boolean(patchedDevice?.is_online),
                  latency_ms: pr
                    ? pr.is_online
                      ? pr.latency_ms
                      : null
                    : patchedDevice?.latency_ms ?? null,
                  packet_loss: pr ? pr.packet_loss : patchedDevice?.packet_loss ?? d.packet_loss,
                }
              : d
          )
        );
      }
      const isOnline = pr ? Boolean(pr.is_online) : Boolean(patchedDevice?.is_online);
      const latency = pr ? pr.latency_ms : patchedDevice?.latency_ms;
      const devName = patchedDevice?.name || devices.find((d) => d.id === id)?.name || id;
      if (isOnline) {
        const statusLabel = isEn ? 'Online' : 'آنلاین';
        showToast(
          t('toast_ping_result', {
            name: devName,
            status: statusLabel,
            latency: latency !== null && latency !== undefined ? latency : '<1',
          })
        );
      } else {
        showToast(
          isEn
            ? `Device ${devName} pinged: Offline (100% packet loss)`
            : `تجهیز ${devName} پایش شد: آفلاین (۱۰۰٪ پکت‌لاس)`
        );
      }
    } catch (err: any) {
      if (!err?.approvalHandled && !err?.cancelled) {
        showToast(t('toast_ping_error', { error: err?.message || 'Ping failed' }));
      }
    }
  };

  // Run CDP/LLDP scan
  const handleRunScan = async () => {
    try {
      setIsScanning(true);
      const res = await runCdpLldpScan();
      await loadData();
      showToast(isEn ? ((res as any).message_en || t('toast_scan_done')) : (res.message || t('toast_scan_done')));
    } catch (err: any) {
      showToast(t('toast_scan_error', { error: err.message }));
    } finally {
      setIsScanning(false);
    }
  };

  // Add new device
  const handleAddDevice = async (newDev: Partial<Device>) => {
    const res = await addDevice(newDev);
    await loadData();
    if (res.device) {
      logDeviceAddition(res.device);
      if (effectivePolicy && effectivePolicy.targetScope === 'specific') {
        if (!effectivePolicy.targetDeviceIds) effectivePolicy.targetDeviceIds = [];
        if (!effectivePolicy.targetDeviceIds.includes(res.device.id)) {
          effectivePolicy.targetDeviceIds.push(res.device.id);
        }
        if (effectivePolicy.allowedDeviceIds && !effectivePolicy.allowedDeviceIds.includes(res.device.id)) {
          effectivePolicy.allowedDeviceIds.push(res.device.id);
        }
      }
    }
    showToast(t('toast_device_added', { name: newDev.name || '' }));
    return res.device;
  };

  // Update existing device
  const handleUpdateDevice = async (id: string, updates: Partial<Device>) => {
    try {
      const oldDev = devices.find((d) => d.id === id);
      const res = await updateDevice(id, updates);
      await loadData();
      if (res.device) {
        logDeviceUpdate(id, oldDev, res.device);
      }
      showToast(isEn ? `Device "${res.device.name}" updated successfully.` : `مشخصات تجهیز «${res.device.name}» با موفقیت ویرایش و ذخیره شد.`);
      return res.device;
    } catch (err: any) {
      showToast(isEn ? `Error updating device: ${err.message}` : `خطا در به‌روزرسانی مشخصات تجهیز: ${err.message}`);
      throw err;
    }
  };

  // Delete device
  const handleDeleteDevice = async (id: string) => {
    try {
      const targetDev = devices.find((d) => d.id === id);
      await deleteDevice(id);
      if (targetDev) {
        logDeviceDeletion(targetDev);
      }
      await loadData();
      showToast(t('toast_device_deleted'));
    } catch (err: any) {
      if (err?.approvalHandled) return;
      showToast(t('toast_device_delete_error', { error: err.message }));
    }
  };

  // Reset to corporate seed
  const handleResetDemo = async () => {
    if (window.confirm(t('toast_reset_confirm'))) {
      try {
        await resetDemoData();
        await loadData();
        showToast(t('toast_reset_done'));
      } catch (err: any) {
        showToast(t('toast_reset_error', { error: err.message }));
      }
    }
  };

  // Write running-config to startup-config (NVRAM)
  const handleWriteMemory = async (deviceId: string) => {
    try {
      const dev = devices.find((d) => d.id === deviceId);
      const res = await writeMemory(deviceId);
      await loadData();
      if (dev) {
        logDeviceCommand({
          deviceId: dev.id,
          deviceName: dev.name,
          deviceIp: dev.ip,
          deviceVendor: dev.model.toLowerCase().includes('mikrotik') ? 'mikrotik' : 'cisco',
          deviceModel: dev.model,
          deviceLocation: [dev.building, dev.floor, dev.unit, dev.rack ? `رک ${dev.rack}` : ''].filter(Boolean).join(' > '),
          channel: 'port_context_menu',
          command: 'write memory',
          riskLevel: 'medium',
          status: 'success',
          outputSummary: 'Building configuration...\n[OK]',
          notes: 'ذخیره Running-Config در Startup-Config از طریق کنترل پنل پورتال',
        });
      }
      showToast(isEn ? ((res as any).message_en || t('toast_write_mem_success')) : (res.message || t('toast_write_mem_success')));
    } catch (err: any) {
      if (err?.approvalHandled) return;
      showToast(t('toast_write_mem_error', { error: err.message }));
    }
  };

  const onlineCount = authorizedDevices.filter((d) => d.is_online).length;
  const offlineCount = authorizedDevices.filter((d) => !d.is_online).length;

  const normalizedPath = (currentPathname || '/').replace(/\/+$/, '') || '/';
  const isKnownSpaPath = normalizedPath === '/' || normalizedPath === '/index.html';

  if (isAuthLoading || !isInitialSettingsResolved) {
    return (
      <div className="h-screen w-screen bg-[#060911] flex flex-col items-center justify-center text-slate-300 font-sans select-none overflow-hidden">
        <NetworkSocketLoader
          isEn={isEn}
          message={isEn ? 'Loading Page...' : 'در حال بارگذاری صفحه...'}
          subMessage={isEn ? 'Please wait, loading system data and workspace...' : 'لطفاً شکیبا باشید، در حال آماده‌سازی و دریافت اطلاعات سامانه...'}
        />
      </div>
    );
  }

  if (!isKnownSpaPath) {
    return (
      <HttpErrorPage
        statusCode={404}
        requestedPath={currentPathname}
        isLightMode={panelTheme === 'light'}
        onGoHome={() => {
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/');
          }
          setCurrentPathname('/');
        }}
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginPage
        currentTheme={panelTheme}
        onThemeChange={changeTheme}
        initialSettings={generalSettings}
      />
    );
  }

  if (gatewayBootError && devices.length === 0 && !topology) {
    return (
      <HttpErrorPage
        statusCode={gatewayBootError.code}
        requestedPath={currentPathname}
        errorMessage={gatewayBootError.message}
        errorDetails={gatewayBootError.details}
        isLightMode={panelTheme === 'light'}
        onRetry={async () => {
          setLoading(true);
          await loadData();
        }}
        onGoHome={() => {
          setGatewayBootError(null);
        }}
      />
    );
  }

  const isLightMode = panelTheme === 'light';

  return (
    <div
      className={`h-[100dvh] min-h-[100dvh] max-h-[100dvh] relative flex flex-col justify-between theme-${panelTheme} ${
        isRtl ? 'dir-rtl text-right' : 'dir-ltr text-left'
      } font-sans selection:bg-indigo-500 selection:text-white transition-colors duration-300 overflow-hidden`}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Dynamic Ambient Glow Background */}
      <div className="ambient-glow-background" />

      {/* Navbar Header (Hidden in Full Mode) */}
      {!isTopologyFullscreen && (
        <Navbar
          onQuickScan={handleRunScan}
          isScanning={isScanning}
          onResetDemo={handleResetDemo}
          onlineCount={onlineCount}
          totalDevices={authorizedDevices.length}
          panelTheme={panelTheme}
          onChangeTheme={changeTheme}
          onResetThemeToDefault={resetThemeToDefault}
          onOpenReleaseNotes={handleOpenReleaseNotes}
          onOpenSettings={() => setActiveTab('settings')}
          onOpenPasswordVault={() => handleOpenTool('password_vault')}
          onOpenUpdateSettings={() => setActiveTab('settings-update')}
          customTitle={generalSettings.panelTitle}
          customSubtitle={generalSettings.panelSubtitle}
          logoType={generalSettings.logoType}
          logoPreset={generalSettings.logoPreset}
          logoCustomUrl={generalSettings.logoCustomUrl}
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
          unreadCommsCount={unreadCommsCount}
          commsLiveRevision={commsLiveRevision}
          onOpenCommunications={(notificationId) => {
            setIsTopologyFullscreen(false);
            if (notificationId) {
              setFocusedCommsNotificationId(notificationId);
            }
            setActiveTab('communications');
          }}
          onOpenProfileSecurity={() => {
            setIsTopologyFullscreen(false);
            setActiveTab('profile-security');
          }}
          onUnreadCountSync={setUnreadCommsCount}
        />
      )}

      {/* Main Layout (Sidebar + Content View) */}
      <div className={`flex-1 flex flex-col lg:flex-row overflow-hidden relative min-h-0 ${isTopologyFullscreen ? 'z-50 h-full w-full p-0 m-0' : 'z-10'}`}>
        {/* Sidebar (Hidden in Full Mode; Drawer on < lg, Docked Rail on >= lg) */}
        {!isTopologyFullscreen && (
          <Sidebar
            activeTab={activeTab}
            setActiveTab={(tab) => {
              setIsTopologyFullscreen(false);
              setActiveTab(tab);
            }}
            onPreloadTab={preloadTab}
            devicesCount={authorizedDevices.length}
            offlineCount={authorizedDevices.filter((d) => !d.is_online).length}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={toggleSidebarCollapse}
            sidebarWidthPx={sidebarWidthPx}
            onSidebarResizeCommit={handleSidebarResizeCommit}
            isMobileOpen={isMobileMenuOpen}
            onCloseMobile={() => setIsMobileMenuOpen(false)}
            onOpenReleaseNotes={handleOpenReleaseNotes}
            effectivePolicy={effectivePolicy}
            user={user}
            isLightMode={isLightMode}
            unreadCommsCount={unreadCommsCount}
          />
        )}

        {/* View Port */}
        <main className={`relative flex-1 min-h-0 min-w-0 ${isTopologyFullscreen ? 'overflow-hidden h-full w-full p-0 m-0' : 'overflow-y-auto overflow-x-hidden custom-scrollbar'}`}>
          <div className={activeTab === 'home' ? 'contents' : 'hidden'}>
            <ErrorBoundary key="home-view-boundary" compactMode={true} isEn={isEn}>
              <HomeDashboardView
                key={`home-view-${user?.id || user?.username || 'anon'}`}
                isActive={activeTab === 'home'}
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateTab={(tab) => setActiveTab(tab)}
                onNavigateAuditSection={openAuditSectionFromHome}
                onInvestigateAdUser={
                  isTabAllowed('helpdesk-ad-investigator', effectivePolicy, user)
                    ? (username) => {
                        setActiveTab('helpdesk-ad-investigator');
                        handoffAndInvestigateFromAdAudit(username);
                      }
                    : undefined
                }
              />
            </ErrorBoundary>
          </div>

          <ErrorBoundary key={`tab-boundary-${activeTab}`} compactMode={true} isEn={isEn}>
          <Suspense
            fallback={
              <div className="w-full h-full min-h-[260px] flex items-center justify-center p-6">
                <div className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border text-xs font-medium ${isLightMode ? 'bg-white border-slate-200 text-slate-700 shadow-sm' : 'bg-slate-900/90 border-slate-800 text-slate-200'}`}>
                  <span className={`w-4 h-4 rounded-full border-2 border-t-transparent animate-spin ${isLightMode ? 'border-indigo-600' : 'border-cyan-400'}`} />
                  <span>{isEn ? 'Loading view...' : 'در حال بارگذاری صفحه...'}</span>
                </div>
              </div>
            }
          >
          {shouldKeepTabMounted('dashboard') && (
            <div className={activeTab === 'dashboard' ? 'contents' : 'hidden'}>
              <DashboardView
                devices={authorizedDevices}
                topology={authorizedTopology || topology}
                onNavigate={(tab) => setActiveTab(tab)}
                onOpenAddModal={handleOpenAddModal}
                onScanCdpLldp={handleRunScan}
                isScanning={isScanning}
                onInspectPorts={handleInspectPorts}
                onRefreshAll={handleRefreshAll}
                onPingDevice={handlePingDevice}
                isRefreshing={isRefreshing}
                isLightMode={isLightMode}
              />
            </div>
          )}

          {shouldKeepTabMounted('devices') && (
            <div className={activeTab === 'devices' ? 'contents' : 'hidden'}>
              <DeviceListView
                devices={authorizedDevices}
                onOpenAddModal={handleOpenAddModal}
                onPingDevice={handlePingDevice}
                onDeleteDevice={handleDeleteDevice}
                onEditDevice={handleOpenEditDevice}
                onInspectPorts={handleInspectPorts}
                onConnectTerminal={openTerminal}
                onApplyTemplate={handleOpenApplyTemplate}
                onWriteMemory={handleWriteMemory}
                onRefreshAll={handleRefreshAll}
                isRefreshing={isRefreshing}
                isLightMode={isLightMode}
                onOpenBulkConfig={(selected) => {
                  if (effectivePolicy && effectivePolicy.canBulkConfigureDevices === false) {
                    return;
                  }
                  setBulkConfigDevices(selected);
                  setIsBulkConfigOpen(true);
                }}
              />
            </div>
          )}

          {shouldKeepTabMounted('templates') && (
            <div className={activeTab === 'templates' ? 'contents' : 'hidden'}>
              <TemplateManagementView
                devices={authorizedDevices}
                effectivePolicy={effectivePolicy}
                onDeviceUpdated={loadData}
                onOpenTerminal={openTerminal}
                isLightMode={isLightMode}
              />
            </div>
          )}

          {shouldKeepTabMounted('schematic') && (
            <div className={activeTab === 'schematic' ? 'contents' : 'hidden'}>
              <SchematicTopologyView
                topology={authorizedTopology || topology}
                inventoryDevices={authorizedDevices}
                loading={loading}
                onRefresh={loadData}
                onScanCdpLldp={handleRunScan}
                onOpenDiscoveryModal={handleOpenDiscoveryModal}
                isScanning={isScanning}
                onInspectDevice={handleInspectPorts}
                onInspectPorts={handleInspectPorts}
                onConnectTerminal={openTerminal}
                isFullMode={isTopologyFullscreen}
                onToggleFullMode={toggleTopologyFullscreen}
                panelTheme={panelTheme}
              />
            </div>
          )}

          {shouldKeepTabMounted('ports') && (
            <div className={activeTab === 'ports' ? 'contents' : 'hidden'}>
              <PortManagementView devices={authorizedDevices} onConnectTerminal={openTerminal} />
            </div>
          )}

          {shouldKeepTabMounted('scanner') && (
            <div className={activeTab === 'scanner' ? 'contents' : 'hidden'}>
              <CdpLldpScannerView onNavigateToTopology={() => setActiveTab('schematic')} />
            </div>
          )}

          {shouldKeepTabMounted('logs') && (
            <div className={activeTab === 'logs' ? 'contents' : 'hidden'}>
              <AuditLogsView
                isLightMode={isLightMode}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToRetentionSettings={() => setActiveTab('settings-log-retention')}
                onNavigateToRecordingSettings={() => setActiveTab('settings-session-recording')}
                initialSection={focusedAuditSection}
                initialServerFilter={focusedAuditServerId}
                initialApprovalRequestId={focusedAuditApprovalId}
                onConsumeInitialFilter={() => {
                  setFocusedAuditSection(null);
                  setFocusedAuditServerId('');
                }}
              />
            </div>
          )}

          {shouldKeepTabMounted('communications') && (
            <div className={activeTab === 'communications' ? 'contents' : 'hidden'}>
              <CommunicationsCenterView
                isLightMode={isLightMode}
                onNavigateToTab={(tab) => setActiveTab(tab)}
                onOpenNotificationSettings={openNotificationSettings}
                onUnreadCountSync={(cnt) => setUnreadCommsCount(cnt)}
                liveRevision={commsLiveRevision}
                initialSelectedId={focusedCommsNotificationId}
                onConsumeInitialSelectedId={() => setFocusedCommsNotificationId(null)}
                initialViewMode={focusedCommsViewMode}
                initialApprovalId={focusedApprovalId}
                initialChannelId={focusedCommsChannelId}
                onConsumeInitialApprovalView={() => {
                  setFocusedCommsViewMode(null);
                  setFocusedApprovalId(null);
                  setFocusedCommsChannelId(null);
                }}
              />
            </div>
          )}

          {shouldKeepTabMounted('profile-security') && (
            <div className={activeTab === 'profile-security' ? 'contents' : 'hidden'}>
              <UserProfileSecurityView
                isLightMode={isLightMode}
                onNavigateToCommunications={() => setActiveTab('communications')}
                initialSubTab={focusedProfileSubTab}
                onConsumeInitialSubTab={() => setFocusedProfileSubTab(null)}
              />
            </div>
          )}

          {shouldKeepTabMounted(['remote-servers', 'remote-linux', 'remote-windows', 'remote-tags']) && (
            <div
              className={
                activeTab === 'remote-servers' ||
                activeTab === 'remote-linux' ||
                activeTab === 'remote-windows' ||
                activeTab === 'remote-tags'
                  ? 'contents'
                  : 'hidden'
              }
            >
              <RemoteServersView
                initialFilter={lastRemoteFilter}
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                onOpenServerRecordings={openServerRecordings}
              />
            </div>
          )}

          {shouldKeepTabMounted('licenses') && (
            <div className={activeTab === 'licenses' ? 'contents' : 'hidden'}>
              <LicensesView
                devices={authorizedDevices}
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                onOpenTerminal={openTerminal}
              />
            </div>
          )}

          {shouldKeepTabMounted('contracts') && (
            <div className={activeTab === 'contracts' ? 'contents' : 'hidden'}>
              <ContractsView
                devices={authorizedDevices}
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                onNavigateToLicenses={() => setActiveTab('licenses')}
              />
            </div>
          )}

          {shouldKeepTabMounted('ssl-certificates') && (
            <div className={activeTab === 'ssl-certificates' ? 'contents' : 'hidden'}>
              <SslCertificatesView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk') && (
            <div className={activeTab === 'helpdesk' ? 'contents' : 'hidden'}>
              <HelpDeskView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToDevices={
                  isTabAllowed('devices', effectivePolicy, user)
                    ? () => setActiveTab('devices')
                    : undefined
                }
                onInspectSwitchPorts={(switchId) => {
                  const targetDev = authorizedDevices.find(
                    (d) => d.id.toLowerCase() === switchId.trim().toLowerCase()
                  );
                  if (targetDev) {
                    handleInspectPorts(targetDev);
                  } else if (isTabAllowed('devices', effectivePolicy, user)) {
                    setActiveTab('devices');
                  }
                }}
                onConnectSwitchTerminal={(switchId, port) => {
                  const targetDev = authorizedDevices.find(
                    (d) => d.id.toLowerCase() === switchId.trim().toLowerCase()
                  );
                  if (targetDev) {
                    void openTerminal(targetDev, port);
                  }
                }}
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-users') && (
            <div className={activeTab === 'helpdesk-users' ? 'contents' : 'hidden'}>
              <HelpDeskUsersView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToEndpointHelpdesk={() => setActiveTab('helpdesk')}
                onNavigateToGroupHelpdesk={() => setActiveTab('helpdesk-groups')}
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-groups') && (
            <div className={activeTab === 'helpdesk-groups' ? 'contents' : 'hidden'}>
              <HelpDeskGroupsView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToEndpointHelpdesk={() => setActiveTab('helpdesk')}
                onNavigateToUserHelpdesk={() => setActiveTab('helpdesk-users')}
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-ad-report') && (
            <div className={activeTab === 'helpdesk-ad-report' ? 'contents' : 'hidden'}>
              <HelpDeskAdReportView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToUserHelpdesk={
                  isTabAllowed('helpdesk-users', effectivePolicy, user)
                    ? (username) => {
                        if (username) {
                          patchHelpdeskUserRamSnapshot({ targetUsername: username });
                        }
                        setActiveTab('helpdesk-users');
                      }
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-ad-audit') && (
            <div className={activeTab === 'helpdesk-ad-audit' ? 'contents' : 'hidden'}>
              <HelpDeskAdAuditView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToEndpointHelpdesk={
                  isTabAllowed('helpdesk', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk')
                    : undefined
                }
                onNavigateToUserHelpdesk={
                  isTabAllowed('helpdesk-users', effectivePolicy, user)
                    ? (username) => {
                        if (username) {
                          patchHelpdeskUserRamSnapshot({ targetUsername: username });
                        }
                        setActiveTab('helpdesk-users');
                      }
                    : undefined
                }
                onNavigateToAdInvestigator={
                  isTabAllowed('helpdesk-ad-investigator', effectivePolicy, user)
                    ? (username) => {
                        setActiveTab('helpdesk-ad-investigator');
                        if (username !== undefined) {
                          handoffAndInvestigateFromAdAudit(username);
                        }
                      }
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-ad-investigator') && (
            <div className={activeTab === 'helpdesk-ad-investigator' ? 'contents' : 'hidden'}>
              <HelpDeskAdInvestigatorView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToAdAudit={
                  isTabAllowed('helpdesk-ad-audit', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-ad-audit')
                    : undefined
                }
                onNavigateToUserHelpdesk={
                  isTabAllowed('helpdesk-users', effectivePolicy, user)
                    ? (username) => {
                        if (username) {
                          patchHelpdeskUserRamSnapshot({ targetUsername: username });
                        }
                        setActiveTab('helpdesk-users');
                      }
                    : undefined
                }
                onNavigateToGroupHelpdesk={
                  isTabAllowed('helpdesk-groups', effectivePolicy, user)
                    ? (groupName) => {
                        if (groupName) {
                          patchHelpdeskGroupRamSnapshot({ targetGroup: groupName });
                        }
                        setActiveTab('helpdesk-groups');
                      }
                    : undefined
                }
                onNavigateToEndpointHelpdesk={
                  isTabAllowed('helpdesk', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk')
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-ad-gpo') && (
            <div className={activeTab === 'helpdesk-ad-gpo' ? 'contents' : 'hidden'}>
              <HelpDeskAdGpoView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToAdAudit={
                  isTabAllowed('helpdesk-ad-audit', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-ad-audit')
                    : undefined
                }
                onNavigateToAdInvestigator={
                  isTabAllowed('helpdesk-ad-investigator', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-ad-investigator')
                    : undefined
                }
                onNavigateToAdComputers={
                  isTabAllowed('helpdesk-ad-computers', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-ad-computers')
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-ad-computers') && (
            <div className={activeTab === 'helpdesk-ad-computers' ? 'contents' : 'hidden'}>
              <HelpDeskAdComputersView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToAdAudit={
                  isTabAllowed('helpdesk-ad-audit', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-ad-audit')
                    : undefined
                }
                onNavigateToAdInvestigator={
                  isTabAllowed('helpdesk-ad-investigator', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-ad-investigator')
                    : undefined
                }
                onNavigateToAdGpo={
                  isTabAllowed('helpdesk-ad-gpo', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-ad-gpo')
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-switch-locator') && (
            <div className={activeTab === 'helpdesk-switch-locator' ? 'contents' : 'hidden'}>
              <HelpDeskSwitchLocatorView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToDevices={
                  isTabAllowed('devices', effectivePolicy, user)
                    ? () => setActiveTab('devices')
                    : undefined
                }
                onInspectSwitchPorts={(switchId) => {
                  const targetDev = authorizedDevices.find(
                    (d) => d.id.toLowerCase() === switchId.trim().toLowerCase()
                  );
                  if (targetDev) {
                    handleInspectPorts(targetDev);
                  } else if (isTabAllowed('devices', effectivePolicy, user)) {
                    setActiveTab('devices');
                  }
                }}
                onConnectSwitchTerminal={(switchId, port) => {
                  const targetDev = authorizedDevices.find(
                    (d) => d.id.toLowerCase() === switchId.trim().toLowerCase()
                  );
                  if (targetDev) {
                    void openTerminal(targetDev, port);
                  }
                }}
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-fortigate') && (
            <div className={activeTab === 'helpdesk-fortigate' ? 'contents' : 'hidden'}>
              <HelpDeskFortigateView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToApiSettings={
                  isSuperAdmin ? () => setActiveTab('general-settings') : undefined
                }
                onNavigateToEndpointHelpdesk={
                  isTabAllowed('helpdesk', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk')
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('helpdesk-fortigate-monitor') && (
            <div className={activeTab === 'helpdesk-fortigate-monitor' ? 'contents' : 'hidden'}>
              <HelpDeskFortigateMonitorView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToApiSettings={
                  isSuperAdmin ? () => setActiveTab('general-settings') : undefined
                }
                onNavigateToEndpointHelpdesk={
                  isTabAllowed('helpdesk', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk')
                    : undefined
                }
                onNavigateToFortigateInspector={
                  isTabAllowed('helpdesk-fortigate', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-fortigate')
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('manageengine-sdp') && (
            <div className={activeTab === 'manageengine-sdp' ? 'contents' : 'hidden'}>
              <ManageEngineSdpView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToApiSettings={
                  isSuperAdmin ? () => setActiveTab('general-settings') : undefined
                }
                onNavigateToReports={
                  isTabAllowed('manageengine-sdp-reports', effectivePolicy, user)
                    ? () => setActiveTab('manageengine-sdp-reports')
                    : undefined
                }
                onNavigateToHelpdeskUsers={
                  isTabAllowed('helpdesk-users', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-users')
                    : undefined
                }
                onInvestigateAdUser={
                  isTabAllowed('helpdesk-ad-investigator', effectivePolicy, user)
                    ? (username) => {
                        setActiveTab('helpdesk-ad-investigator');
                        handoffAndInvestigateFromAdAudit(username);
                      }
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('manageengine-sdp-reports') && (
            <div className={activeTab === 'manageengine-sdp-reports' ? 'contents' : 'hidden'}>
              <ManageEngineSdpReportsView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToApiSettings={
                  isSuperAdmin ? () => setActiveTab('general-settings') : undefined
                }
                onNavigateToTicketing={
                  isTabAllowed('manageengine-sdp', effectivePolicy, user)
                    ? () => setActiveTab('manageengine-sdp')
                    : undefined
                }
                onNavigateToHelpdeskUsers={
                  isTabAllowed('helpdesk-users', effectivePolicy, user)
                    ? () => setActiveTab('helpdesk-users')
                    : undefined
                }
                onInvestigateAdUser={
                  isTabAllowed('helpdesk-ad-investigator', effectivePolicy, user)
                    ? (username) => {
                        setActiveTab('helpdesk-ad-investigator');
                        handoffAndInvestigateFromAdAudit(username);
                      }
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('manageengine-assets') && (
            <div className={activeTab === 'manageengine-assets' ? 'contents' : 'hidden'}>
              <ManageEngineAssetsView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToApiSettings={
                  isSuperAdmin ? () => setActiveTab('general-settings') : undefined
                }
                onNavigateToTicketing={
                  isTabAllowed('manageengine-sdp', effectivePolicy, user)
                    ? () => setActiveTab('manageengine-sdp')
                    : undefined
                }
                onInvestigateAdUser={
                  isTabAllowed('helpdesk-ad-investigator', effectivePolicy, user)
                    ? (username) => {
                        setActiveTab('helpdesk-ad-investigator');
                        handoffAndInvestigateFromAdAudit(username);
                      }
                    : undefined
                }
              />
            </div>
          )}

          {shouldKeepTabMounted('voip-imagicle') && (
            <div className={activeTab === 'voip-imagicle' ? 'contents' : 'hidden'}>
              <VoipImagicleView
                isLightMode={isLightMode}
                isEn={isEn}
                effectivePolicy={effectivePolicy}
                currentUser={user}
                onNavigateToApiSettings={
                  isSuperAdmin ? () => setActiveTab('general-settings') : undefined
                }
              />
            </div>
          )}

          {/* Strict RBAC Guard: Settings menu and its sub-items are reserved for Super Admin (except delegated Session Recording Settings) */}
          {!isSuperAdmin &&
            !(activeTab === 'settings-session-recording' && canUserManageSessionRecordingSettings(user, effectivePolicy)) &&
            (activeTab.startsWith('settings') || activeTab === 'general-settings' || activeTab === 'settings') && (
              <HttpErrorPage
                statusCode={403}
                compactMode={true}
                isLightMode={isLightMode}
                requestedPath={`/panel/${activeTab}`}
                errorMessage={
                  isEn
                    ? 'Only a Super Administrator can access System Settings and global configuration.'
                    : 'منوی تنظیمات و پیکربندی سراسری سیستم منحصراً برای مدیر ارشد (Super Admin) قابل دسترسی است.'
                }
                onGoHome={() => setActiveTab('home')}
                onGoBack={() => setActiveTab('home')}
              />
            )}

          {shouldKeepTabMounted(['general-settings', 'settings']) && isSuperAdmin && (
            <div className={activeTab === 'general-settings' || activeTab === 'settings' ? 'contents' : 'hidden'}>
              <GeneralSettingsView
                isLightMode={isLightMode}
                panelTheme={panelTheme}
                onChangeTheme={changeTheme}
                onNavigateToTab={(tab) => setActiveTab(tab as any)}
                onSettingsSaved={(newSettings) => {
                  applyGlobalSettings(newSettings);
                }}
              />
            </div>
          )}

          {shouldKeepTabMounted('settings-services') && isSuperAdmin && (
            <div className={activeTab === 'settings-services' ? 'contents' : 'hidden'}>
              <PanelServicesView isLightMode={isLightMode} />
            </div>
          )}

          {shouldKeepTabMounted('settings-ldap') && isSuperAdmin && (
            <div className={activeTab === 'settings-ldap' ? 'contents' : 'hidden'}>
              <LdapConnectionSettingsView
                config={adConfig}
                onSaveConfig={handleSaveAdConfig}
                onNavigateToDirectory={() => setActiveTab('settings-ad')}
                isLightMode={isLightMode}
              />
            </div>
          )}

          {shouldKeepTabMounted('settings-update') && isSuperAdmin && (
            <div className={activeTab === 'settings-update' ? 'contents' : 'hidden'}>
              <PanelUpdateSettingsView isLightMode={isLightMode} />
            </div>
          )}

          {shouldKeepTabMounted('settings-email') && isSuperAdmin && (
            <div className={activeTab === 'settings-email' ? 'contents' : 'hidden'}>
              <EmailSettingsView isLightMode={isLightMode} />
            </div>
          )}

          {shouldKeepTabMounted('settings-alerts') && isSuperAdmin && (
            <div className={activeTab === 'settings-alerts' ? 'contents' : 'hidden'}>
              <TelegramAlertsSettingsView isLightMode={isLightMode} />
            </div>
          )}

          {shouldKeepTabMounted('settings-log-retention') && isSuperAdmin && (
            <div className={activeTab === 'settings-log-retention' ? 'contents' : 'hidden'}>
              <LogRetentionSettingsView
                isLightMode={isLightMode}
                onNavigateToLogs={() => setActiveTab('logs')}
              />
            </div>
          )}

          {shouldKeepTabMounted('settings-session-recording') &&
            (isSuperAdmin || canUserManageSessionRecordingSettings(user, effectivePolicy)) && (
              <div className={activeTab === 'settings-session-recording' ? 'contents' : 'hidden'}>
                <SessionRecordingSettingsView
                  isLightMode={isLightMode}
                  onOpenRecordingsArchive={() => openServerRecordings('')}
                />
              </div>
            )}

          {shouldKeepTabMounted('settings-ad') && isSuperAdmin && (
            <div className={activeTab === 'settings-ad' ? 'contents' : 'hidden'}>
              <div className="max-w-7xl mx-auto px-2 sm:px-4 py-3">
                <ActiveDirectoryTab
                  config={adConfig}
                  onSaveConfig={handleSaveAdConfig}
                  onNavigateToConnectionSettings={() => setActiveTab('settings-ldap')}
                  isLightMode={isLightMode}
                />
              </div>
            </div>
          )}

          {shouldKeepTabMounted(['settings-groups', 'settings-users', 'settings-rbac', 'settings-backup']) && isSuperAdmin && (
            <div
              className={
                activeTab === 'settings-groups' ||
                activeTab === 'settings-users' ||
                activeTab === 'settings-rbac' ||
                activeTab === 'settings-backup'
                  ? 'contents'
                  : 'hidden'
              }
            >
              <SettingsView
                devices={devices}
                isLightMode={isLightMode}
                onNavigateToLdapSettings={() => setActiveTab('settings-ldap')}
                activeSubTab={
                  activeTab === 'settings-users'
                    ? 'users'
                    : activeTab === 'settings-rbac'
                    ? 'rbac'
                    : activeTab === 'settings-backup'
                    ? 'backup'
                    : 'groups'
                }
                onSelectSubTab={(sub) => {
                  const targetMap: Record<string, ActiveTab> = {
                    groups: 'settings-groups',
                    users: 'settings-users',
                    rbac: 'settings-rbac',
                    backup: 'settings-backup',
                    alerts: 'settings-alerts',
                  };
                  setActiveTab(targetMap[sub] || 'settings-groups');
                }}
                onRefreshAllData={loadData}
              />
            </div>
          )}
          </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* High Density Cyber Spatial Footer Status Bar (Hidden in Full Mode) */}
      {!isTopologyFullscreen && (
        <footer className="h-8 spatial-glass text-slate-300 flex items-center px-2.5 sm:px-4 lg:px-6 gap-2 shrink-0 justify-between text-[11px] border-t border-white/10 select-none relative z-[10000] backdrop-blur-xl">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 truncate">
            <span className="flex items-center gap-1.5 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse"></span>
              <span className="hidden xs:inline sm:inline">{t('footer_network_status')}</span> <b className="text-emerald-400 font-mono font-bold">{t('footer_status_nominal')}</b>
            </span>
            <span className="hidden sm:inline text-slate-400 shrink-0">
              {t('footer_core_latency')} <b className="text-cyan-400 font-mono">1.2ms</b>
            </span>
            <span className="shrink-0">
              {t('footer_connected_devices')} <b className="text-indigo-400 font-mono font-bold">{onlineCount}</b>/{authorizedDevices.length}
            </span>
            <span className="hidden md:inline text-slate-400 shrink-0">
              {t('footer_neighbor_engine')} <b className="text-purple-400 font-mono">CDP v2 / LLDP Matrix</b>
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Tools Menu Button */}
            <div className="relative">
              <button
                id="footer-tools-menu-button"
                onClick={() => setIsToolsMenuOpen(!isToolsMenuOpen)}
                className={`px-2 py-0.5 rounded flex items-center gap-1.5 font-mono text-[11px] transition cursor-pointer border ${
                  isToolsMenuOpen
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-[0_0_10px_rgba(6,182,212,0.3)]'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300 hover:text-cyan-300 border-white/10'
                }`}
                title={isEn ? 'Network Engineering Tools Suite' : 'مجموعه ابزارهای کمکی شبکه'}
              >
                <Wrench className="w-3 h-3 text-cyan-400" />
                <span className="font-bold tracking-wide">tools</span>
                <ChevronUp className={`w-3 h-3 transition-transform duration-200 ${isToolsMenuOpen ? 'rotate-180 text-cyan-300' : 'text-slate-400'}`} />
              </button>

              <NetworkToolsMenu
                isOpen={isToolsMenuOpen}
                onClose={() => setIsToolsMenuOpen(false)}
                onSelectTool={handleOpenTool}
                isEn={isEn}
                isLightMode={isLightMode}
              />
            </div>

            {/* LinkedIn-style Quick Team Chat & Channels Footer Trigger & Floating Dock */}
            <FooterTeamChatDock
              isEn={isEn}
              isLightMode={isLightMode}
              isRtl={isRtl}
              liveRevision={commsLiveRevision}
              onOpenInCenter={(channelId) => {
                setFocusedCommsViewMode('channels');
                setFocusedCommsChannelId(channelId || null);
                setActiveTab('communications');
              }}
              onOpenNotificationSettings={openNotificationSettings}
              onUnreadChanged={() => {
                fetchUnreadCommsCounts(true)
                  .then((res) => setUnreadCommsCount(res.unreadCount ?? 0))
                  .catch(() => {});
              }}
            />

            <button
              onClick={() => setIsReleaseNotesOpen(true)}
              className="font-mono text-slate-400 hover:text-cyan-300 text-[10px] hidden sm:flex items-center gap-1.5 transition cursor-pointer"
              title={t('footer_view_release')}
            >
              <span>{generalSettings.panelTitle || 'NetTopology'}</span>
              <span className="text-cyan-400 font-bold bg-white/5 hover:bg-white/10 px-1.5 py-0.2 rounded border border-white/10">
                v{APP_VERSION}
              </span>
            </button>
          </div>
        </footer>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed bottom-10 ${isRtl ? 'left-3 sm:left-6' : 'right-3 sm:right-6'} max-w-[calc(100vw-1.5rem)] z-50 spatial-glass border border-indigo-500/50 text-indigo-100 px-4 py-2.5 rounded-xl shadow-[0_0_30px_rgba(99,102,241,0.4)] text-xs flex items-center gap-3 backdrop-blur-2xl animate-fadeIn`}>
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white mr-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Lazy-mounted Modals & Workspaces (only downloaded/mounted when active or minimized) */}
      <Suspense fallback={null}>
      {/* Add Device Modal */}
      {isAddModalOpen && (
        <AddDeviceModal
          isOpen={isAddModalOpen && !isModalMinimized('add_device')}
          onClose={() => handleCloseStandardModal('add_device')}
          onMinimize={() =>
            handleMinimizeStandardModal({
              id: 'add_device',
              labelEn: 'Add Device',
              labelFa: 'افزودن تجهیز جدید',
              badge: 'Hardware',
              category: 'device',
            })
          }
          onAdd={handleAddDevice}
          onOpenTerminal={(dev) => openTerminal(dev as any)}
          effectivePolicy={effectivePolicy}
          isSuperAdmin={isSuperAdmin}
          onDeviceCreatedWithTemplate={(createdDevice, templateId) => {
            if (!isTemplateApplyPermitted(effectivePolicy, isSuperAdmin)) {
              console.warn('[RBAC Veto] User lacks canApplyTemplates authority. Initial template application suppressed.');
              return;
            }
            setApplyTemplateDevice(createdDevice);
            setApplyPreselectedTemplateId(templateId);
          }}
        />
      )}

      {/* Edit Device Modal */}
      {editingDevice && (
        <EditDeviceModal
          isOpen={!!editingDevice && !isModalMinimized('edit_device')}
          device={editingDevice}
          onClose={() => handleCloseStandardModal('edit_device')}
          onMinimize={() =>
            handleMinimizeStandardModal({
              id: 'edit_device',
              labelEn: `Edit ${editingDevice.name}`,
              labelFa: `ویرایش ${editingDevice.name}`,
              badge: editingDevice.ip || 'Config',
              category: 'device',
            })
          }
          onSave={async (deviceId, updates) => {
            await handleUpdateDevice(deviceId, updates);
            setEditingDevice(null);
          }}
        />
      )}

      {/* Apply Template Interactive Modal */}
      {applyTemplateDevice && (
        <ApplyTemplateModal
          isOpen={!!applyTemplateDevice && !isModalMinimized('apply_template')}
          onClose={() => handleCloseStandardModal('apply_template')}
          onMinimize={() =>
            handleMinimizeStandardModal({
              id: 'apply_template',
              labelEn: applyTemplateDevice ? `Template (${applyTemplateDevice.name})` : 'Apply Template',
              labelFa: applyTemplateDevice ? `تمپلت (${applyTemplateDevice.name})` : 'اعمال تمپلت',
              badge: 'CLI',
              category: 'config',
            })
          }
          targetDevice={applyTemplateDevice}
          allDevices={devices}
          preselectedTemplateId={applyPreselectedTemplateId}
          onBackupCreated={() => {
            loadData();
          }}
          onApplied={(updatedDevice) => {
            loadData();
            showToast(t('toast_template_applied', { name: updatedDevice.name }));
          }}
        />
      )}

      {/* Multi-Port Workspace & Split Port Inspector (Cisco, Generic & MikroTik) */}
      {activePortDevices.length > 0 && (
        <MultiPortWorkspace
          activePortDevices={activePortDevices}
          isOpen={activePortDevices.length > 0 && !isModalMinimized('port_inspector')}
          onClose={() => handleCloseStandardModal('port_inspector')}
          onMinimize={() => {
            const firstDev = activePortDevices.find((d) => d !== null);
            const devName = firstDev ? firstDev.name : 'Device';
            handleMinimizeStandardModal({
              id: 'port_inspector',
              labelEn: activePortDevices.length > 1 ? `Ports (${activePortDevices.length} panes)` : `Ports (${devName})`,
              labelFa: activePortDevices.length > 1 ? `پورت‌ها (${activePortDevices.length} پنل)` : `پورت‌های ${devName}`,
              badge: firstDev?.ip || 'Ports',
              category: 'device',
            });
          }}
          onDevicesChange={setActivePortDevices}
          allDevices={topology?.devices || devices}
          onPortUpdated={handleLightweightPortUpdated}
          onConnectTerminal={(dev, initPort) => openTerminal(dev, initPort)}
          onWriteMemory={handleWriteMemory}
          onDeviceUpdated={handleLightweightPortUpdated}
          isLightMode={isLightMode}
        />
      )}

      {/* Multi-Terminal Workspace & Split CLI System (Cisco & MikroTik) */}
      {activeTerminals.length > 0 && (
        <MultiTerminalWorkspace
          activeTerminalDevices={activeTerminals}
          isOpen={activeTerminals.length > 0 && !isModalMinimized('terminal')}
          onClose={() => handleCloseStandardModal('terminal')}
          onMinimize={() => {
            const firstDev = activeTerminals.find((d) => d !== null);
            const devName = firstDev ? firstDev.name : 'Device';
            handleMinimizeStandardModal({
              id: 'terminal',
              labelEn: activeTerminals.length > 1 ? `Terminal (${activeTerminals.length} panes)` : `CLI (${devName})`,
              labelFa: activeTerminals.length > 1 ? `ترمینال (${activeTerminals.length} پنل)` : `ترمینال (${devName})`,
              badge: firstDev?.ip || 'CLI',
              category: 'terminal',
            });
          }}
          onDevicesChange={setActiveTerminals}
          allDevices={topology?.devices || devices}
          onDeviceUpdated={loadData}
          isLightMode={isLightMode}
        />
      )}

      {/* Release Notes & Version History Modal */}
      {isReleaseNotesOpen && (
        <ReleaseNotesModal
          isOpen={isReleaseNotesOpen && !isModalMinimized('release_notes')}
          onClose={() => handleCloseStandardModal('release_notes')}
          onMinimize={() =>
            handleMinimizeStandardModal({
              id: 'release_notes',
              labelEn: `Release Notes v${APP_VERSION}`,
              labelFa: `گزارش تغییرات v${APP_VERSION}`,
              badge: `v${APP_VERSION}`,
              category: 'system',
            })
          }
        />
      )}

      {/* CDP & LLDP Topology Discovery Modal */}
      {isDiscoveryModalOpen && (
        <TopologyDiscoveryModal
          isOpen={isDiscoveryModalOpen && !isModalMinimized('topology_discovery')}
          onClose={() => handleCloseStandardModal('topology_discovery')}
          onMinimize={() =>
            handleMinimizeStandardModal({
              id: 'topology_discovery',
              labelEn: 'CDP/LLDP Discovery',
              labelFa: 'کشف هوشمند توپولوژی',
              badge: 'CDP/LLDP',
              category: 'config',
            })
          }
          devices={topology?.devices || authorizedDevices}
          onApplyToMap={() => {
            loadData();
          }}
          isLightMode={isLightMode}
        />
      )}

      {/* Bulk Device Configuration Modal (Cisco & MikroTik Real Execution) */}
      {isBulkConfigOpen && (!effectivePolicy || effectivePolicy.canBulkConfigureDevices !== false) && (
        <BulkDeviceConfigModal
          isOpen={isBulkConfigOpen && !isModalMinimized('bulk_device_config')}
          devices={bulkConfigDevices}
          allDevices={devices}
          onClose={() => handleCloseStandardModal('bulk_device_config')}
          onMinimize={() =>
            handleMinimizeStandardModal({
              id: 'bulk_device_config',
              labelEn: `Bulk Config (${bulkConfigDevices.length})`,
              labelFa: `پیکربندی گروهی (${bulkConfigDevices.length})`,
              badge: `${bulkConfigDevices.length}`,
              category: 'config',
            })
          }
          onDeviceUpdated={loadData}
          isEn={isEn}
          isLightMode={isLightMode}
        />
      )}
      </Suspense>

      {/* Minimized Tools & Modals Dock (Shows all minimized tool & modal pills at bottom) */}
      <ToolsDock
        activeTools={activeTools}
        onRestoreTool={handleOpenTool}
        onCloseTool={handleCloseTool}
        minimizedModals={minimizedModals}
        onRestoreModal={handleRestoreStandardModal}
        onCloseModal={handleCloseStandardModal}
        onRestoreAll={handleRestoreAllMinimized}
        onCloseAll={handleCloseAllMinimized}
        attentionModalId={attentionModalId}
        onClearAttention={handleClearAttention}
        isEn={isEn}
        isLightMode={isLightMode}
        isRtl={isRtl}
      />

      <Suspense fallback={null}>
      {/* 1. IP Subnetting & VLSM Calculator Modal */}
      {isToolMounted('ip_subnetting') && (
        <IpSubnetModal
          isOpen={isToolOpen('ip_subnetting')}
          onClose={() => handleCloseTool('ip_subnetting')}
          onMinimize={() => handleMinimizeTool('ip_subnetting')}
          isEn={isEn}
          isLightMode={isLightMode}
        />
      )}

      {/* 2. Device Password Generator Modal */}
      {isToolMounted('password_gen') && (
        <PasswordGeneratorModal
          isOpen={isToolOpen('password_gen')}
          onClose={() => handleCloseTool('password_gen')}
          onMinimize={() => handleMinimizeTool('password_gen')}
          isEn={isEn}
          isLightMode={isLightMode}
          onOpenVault={() => handleOpenTool('password_vault')}
        />
      )}

      {/* 3. TCP Port Scanner Modal */}
      {isToolMounted('port_scanner') && (
        <PortScannerModal
          isOpen={isToolOpen('port_scanner')}
          onClose={() => handleCloseTool('port_scanner')}
          onMinimize={() => handleMinimizeTool('port_scanner')}
          allDevices={devices}
          isEn={isEn}
          isLightMode={isLightMode}
        />
      )}

      {/* 4. DNS & Ping Utilities Modal */}
      {isToolMounted('net_utils') && (
        <DnsUtilitiesModal
          isOpen={isToolOpen('net_utils')}
          onClose={() => handleCloseTool('net_utils')}
          onMinimize={() => handleMinimizeTool('net_utils')}
          isEn={isEn}
          isLightMode={isLightMode}
        />
      )}

      {/* 5. Traceroute & Hop Analysis Modal */}
      {isToolMounted('trace_tools') && (
        <TracerouteModal
          isOpen={isToolOpen('trace_tools')}
          onClose={() => handleCloseTool('trace_tools')}
          onMinimize={() => handleMinimizeTool('trace_tools')}
          isEn={isEn}
          isLightMode={isLightMode}
        />
      )}

      {/* 6. SSL / TLS Certificate Inspector Modal */}
      {isToolMounted('cert_lookup') && (
        <CertLookupModal
          isOpen={isToolOpen('cert_lookup')}
          onClose={() => handleCloseTool('cert_lookup')}
          onMinimize={() => handleMinimizeTool('cert_lookup')}
          isEn={isEn}
          isLightMode={isLightMode}
        />
      )}

      {/* 7. HTTP Header & Security Analyzer Modal */}
      {isToolMounted('header_analyzer') && (
        <HeaderAnalyzerModal
          isOpen={isToolOpen('header_analyzer')}
          onClose={() => handleCloseTool('header_analyzer')}
          onMinimize={() => handleMinimizeTool('header_analyzer')}
          isEn={isEn}
          isLightMode={isLightMode}
        />
      )}

      {/* 8. UPS Capacity & Battery Bank Sizing Modal */}
      {isToolMounted('ups_calculator') && (
        <UpsCalculatorModal
          isOpen={isToolOpen('ups_calculator')}
          onClose={() => handleCloseTool('ups_calculator')}
          onMinimize={() => handleMinimizeTool('ups_calculator')}
          isEn={isEn}
          isLightMode={isLightMode}
          devices={devices}
        />
      )}

      {/* 9. Global Host Checker Modal */}
      {isToolMounted('host_checker') && (
        <HostCheckerModal
          isOpen={isToolOpen('host_checker')}
          onClose={() => handleCloseTool('host_checker')}
          onMinimize={() => handleMinimizeTool('host_checker')}
          isEn={isEn}
          isLightMode={isLightMode}
          devices={devices}
        />
      )}

      {/* 10. Personal Encrypted Password Vault Modal */}
      {isToolMounted('password_vault') && (
        <PasswordVaultModal
          isOpen={isToolOpen('password_vault')}
          onClose={() => handleCloseTool('password_vault')}
          onMinimize={() => handleMinimizeTool('password_vault')}
          isEn={isEn}
          isLightMode={isLightMode}
          devices={devices}
        />
      )}

      {/* 11. Global MAC & IP Address Tracker Modal */}
      {isToolMounted('mac_ip_tracker') && (
        <MacIpTrackerModal
          isOpen={isToolOpen('mac_ip_tracker')}
          onClose={() => handleCloseTool('mac_ip_tracker')}
          onMinimize={() => handleMinimizeTool('mac_ip_tracker')}
          isEn={isEn}
          isLightMode={isLightMode}
          allDevices={devices}
          onOpenTerminal={(dev) => openTerminal(dev)}
          onOpenPortInspector={(dev) => handleInspectPorts(dev)}
        />
      )}
      </Suspense>

      {/* 12. Global Policy-Driven Multi-Stage Approval Gate Host */}
      <ApprovalGateModal
        isOpen={approvalGateState.isOpen}
        payload={approvalGateState.payload}
        onResolve={(res) => {
          approvalGateState.resolveFn?.(res);
          setApprovalGateState((prev) => ({ ...prev, resolveFn: null }));
        }}
        onCloseVisual={() =>
          setApprovalGateState((prev) => ({ ...prev, isOpen: false }))
        }
        onRestoreVisual={() =>
          setApprovalGateState((prev) => ({ ...prev, isOpen: true }))
        }
        onNavigateToApprovals={(approvalId) => {
          setFocusedCommsViewMode('approvals');
          if (approvalId) setFocusedApprovalId(approvalId);
          setActiveTab('communications');
        }}
        isLightMode={isLightMode}
      />

      {/* 13. Global Secret-Scrubbed Share-to-Chat & Shift Handover Modal Hosts */}
      {isAuthenticated && (
        <Suspense fallback={null}>
          <ShareToChatModal
            isEn={isEn}
            isLightMode={isLightMode}
            isRtl={isRtl}
            onShared={(channelName) =>
              showToast(
                isEn
                  ? `Shared securely to ${channelName}`
                  : `با فیلتر امنیتی در کانال ${channelName} ارسال شد`
              )
            }
          />
          <ChannelHandoverModal
            isEn={isEn}
            isLightMode={isLightMode}
            isRtl={isRtl}
          />
          <ManageChannelMembersModal
            isEn={isEn}
            isLightMode={isLightMode}
            isRtl={isRtl}
          />
        </Suspense>
      )}
    </div>
  );
}
